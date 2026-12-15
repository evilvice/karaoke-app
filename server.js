const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Server } = require('socket.io');
const cors = require('cors');
const yts = require('yt-search');

const app = express();
app.set('trust proxy', true);
app.use(cors());
app.use(express.json({ limit: '100kb' }));

// Ensure strict-origin-when-cross-origin Referrer-Policy for YouTube IFrame Player API compliance
app.use((req, res, next) => {
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingTimeout: 60000,
  pingInterval: 25000
});

// --- UPSTASH REDIS + LOCAL FALLBACK STORAGE ---
const UPSTASH_URL = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const UPSTASH_TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || 'barkada2026').trim();
const REDIS_KEY = 'singbarkada_stats_v3';
const STATS_FILE = path.join(__dirname, 'visitor-stats.json');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const PH_OFFSET_MS = 8 * 60 * 60 * 1000; // Asia/Manila (UTC+8)

let statsData = {
  visitors: {},
  topSongs: {},
  topSearches: {},
  messages: [],
  stageNews: '',
  blockedVideos: []
};
let statsLoadedFromCloud = false;
let lastDbError = null;
const ipGeoCache = new Map();

function getManilaDayStartMs(nowMs = Date.now()) {
  const shifted = nowMs + PH_OFFSET_MS;
  const startOfShiftedDay = Math.floor(shifted / ONE_DAY_MS) * ONE_DAY_MS;
  return startOfShiftedDay - PH_OFFSET_MS;
}

function getManilaMondayStartMs(nowMs = Date.now()) {
  const todayStart = getManilaDayStartMs(nowMs);
  const shiftedDayIndex = Math.floor((todayStart + PH_OFFSET_MS) / ONE_DAY_MS);
  const mondayBasedDow = (shiftedDayIndex + 3) % 7;
  return todayStart - mondayBasedDow * ONE_DAY_MS;
}

function countryCodeToFlag(code) {
  if (!code || typeof code !== 'string' || code.length !== 2) return '🌍';
  const upper = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '🌍';
  return String.fromCodePoint(127397 + upper.charCodeAt(0), 127397 + upper.charCodeAt(1));
}

function getCountryNameFromCode(code) {
  if (!code || code.length !== 2) return null;
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    return dn.of(code.toUpperCase()) || code.toUpperCase();
  } catch (e) {
    return code.toUpperCase();
  }
}

async function upstashCmd(commandArray) {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) {
    lastDbError = 'Missing UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN in Render Environment';
    return null;
  }
  try {
    const res = await fetch(UPSTASH_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${UPSTASH_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(commandArray)
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      lastDbError = data.error || ('HTTP ' + res.status);
      return null;
    }
    lastDbError = null;
    return data.result;
  } catch (e) {
    lastDbError = e.message;
    return null;
  }
}

function pruneExpiredData() {
  const cutoff = Date.now() - THIRTY_DAYS_MS;
  let pruned = false;

  if (!statsData.visitors || typeof statsData.visitors !== 'object') {
    statsData.visitors = {};
  }
  for (const [vid, info] of Object.entries(statsData.visitors)) {
    const ts = typeof info === 'number' ? info : (info && info.lastSeen) || 0;
    if (ts < cutoff) {
      delete statsData.visitors[vid];
      pruned = true;
    }
  }
  return pruned;
}

function normalizeLoadedStats(parsed) {
  return {
    visitors: parsed.visitors || {},
    topSongs: parsed.topSongs || {},
    topSearches: parsed.topSearches || {},
    messages: Array.isArray(parsed.messages) ? parsed.messages : [],
    stageNews: typeof parsed.stageNews === 'string' ? parsed.stageNews : '',
    blockedVideos: Array.isArray(parsed.blockedVideos) ? parsed.blockedVideos : []
  };
}

async function loadStats(force = false) {
  if (statsLoadedFromCloud && !force) {
    if (pruneExpiredData()) await saveStats();
    return;
  }
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    const raw = await upstashCmd(['GET', REDIS_KEY]);
    if (raw !== null) {
      statsLoadedFromCloud = true;
      if (raw) {
        try {
          statsData = normalizeLoadedStats(JSON.parse(raw));
        } catch (e) {
          lastDbError = 'Invalid JSON in Redis key';
        }
      }
      if (pruneExpiredData()) await saveStats();
      return;
    }
  }
  try {
    if (fs.existsSync(STATS_FILE)) {
      statsData = normalizeLoadedStats(JSON.parse(fs.readFileSync(STATS_FILE, 'utf8')));
      pruneExpiredData();
    }
  } catch (e) {}
}

async function saveStats() {
  pruneExpiredData();
  try { fs.writeFileSync(STATS_FILE, JSON.stringify(statsData)); } catch (e) {}
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    await upstashCmd(['SET', REDIS_KEY, JSON.stringify(statsData)]);
  }
}

function extractClientIp(socket) {
  const xff = socket.handshake.headers['x-forwarded-for'];
  if (xff) {
    const first = String(xff).split(',')[0].trim();
    if (first) return first.replace(/^::ffff:/, '');
  }
  const addr = socket.handshake.address || '';
  return String(addr).replace(/^::ffff:/, '');
}

async function resolveIpNation(socket, ip) {
  const headerCode = (
    socket.handshake.headers['cf-ipcountry'] ||
    socket.handshake.headers['x-vercel-ip-country'] ||
    socket.handshake.headers['x-country-code'] ||
    ''
  ).toString().trim().toUpperCase();

  if (/^[A-Z]{2}$/.test(headerCode) && headerCode !== 'XX' && headerCode !== 'T1') {
    return {
      countryCode: headerCode,
      countryName: getCountryNameFromCode(headerCode),
      flag: countryCodeToFlag(headerCode)
    };
  }

  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip.startsWith('10.') || ip.startsWith('192.168.')) {
    return null;
  }
  if (ipGeoCache.has(ip)) return ipGeoCache.get(ip);

  try {
    const c1 = new AbortController();
    const t1 = setTimeout(() => c1.abort(), 2500);
    const r1 = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {
      signal: c1.signal,
      headers: { 'User-Agent': 'SingBarkada/1.0' }
    });
    clearTimeout(t1);
    if (r1.ok) {
      const d1 = await r1.json();
      if (d1 && d1.country_code && !d1.error) {
        const code = String(d1.country_code).toUpperCase();
        const nation = {
          countryCode: code,
          countryName: d1.country_name || getCountryNameFromCode(code),
          flag: countryCodeToFlag(code)
        };
        ipGeoCache.set(ip, nation);
        return nation;
      }
    }
  } catch (e) {}

  try {
    const c2 = new AbortController();
    const t2 = setTimeout(() => c2.abort(), 2500);
    const r2 = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: c2.signal });
    clearTimeout(t2);
    if (r2.ok) {
      const d2 = await r2.json();
      if (d2 && d2.success && d2.country_code) {
        const code = String(d2.country_code).toUpperCase();
        const nation = {
          countryCode: code,
          countryName: d2.country || getCountryNameFromCode(code),
          flag: countryCodeToFlag(code)
        };
        ipGeoCache.set(ip, nation);
        return nation;
      }
    }
  } catch (e) {}

  return null;
}

async function recordVisitor(visitorId, socket, clientIp) {
  if (!visitorId) return;
  await loadStats();
  const now = Date.now();
  const existing = statsData.visitors[visitorId];
  let nation = (existing && existing.countryCode && existing.countryName)
    ? { countryCode: existing.countryCode, countryName: existing.countryName, flag: existing.flag || countryCodeToFlag(existing.countryCode) }
    : null;

  if (!nation) {
    nation = await resolveIpNation(socket, clientIp);
  }

  statsData.visitors[visitorId] = {
    lastSeen: now,
    countryCode: nation ? nation.countryCode : '',
    countryName: nation ? nation.countryName : 'Unknown Nation',
    flag: nation ? nation.flag : '🌍'
  };

  await saveStats();
}

async function recordPlayedSong(song) {
  if (!song || !song.youtubeId) return;
  await loadStats();
  const entry = statsData.topSongs[song.youtubeId] || { title: song.title, count: 0 };
  entry.title = song.title;
  entry.count += 1;
  statsData.topSongs[song.youtubeId] = entry;
  await saveStats();
}

async function recordSearchQuery(rawQuery) {
  const clean = (rawQuery || '').trim().replace(/\s+/g, ' ');
  if (!clean || clean.length < 2) return;
  await loadStats();
  const key = clean.toLowerCase();
  const entry = statsData.topSearches[key] || { query: clean, count: 0, lastSearched: 0 };
  entry.query = clean;
  entry.count += 1;
  entry.lastSearched = Date.now();
  statsData.topSearches[key] = entry;
  await saveStats();
}

function getStatsSummary() {
  pruneExpiredData();
  const now = Date.now();
  const dayStart = getManilaDayStartMs(now);
  const mondayStart = getManilaMondayStartMs(now);
  const monthCutoff = now - THIRTY_DAYS_MS;

  let daily = 0;
  let weekly = 0;
  let monthly = 0;
  const nationMap = new Map();

  for (const info of Object.values(statsData.visitors || {})) {
    const ts = typeof info === 'number' ? info : (info && info.lastSeen) || 0;
    if (ts >= monthCutoff) {
      monthly += 1;
      if (ts >= mondayStart) weekly += 1;
      if (ts >= dayStart) daily += 1;

      const countryName = (info && info.countryName) || 'Unknown Nation';
      const flag = (info && info.flag) || '🌍';
      const prev = nationMap.get(countryName) || { nation: countryName, flag, count: 0, lastSeen: 0 };
      prev.count += 1;
      if (ts > prev.lastSeen) prev.lastSeen = ts;
      nationMap.set(countryName, prev);
    }
  }

  const topList = Object.entries(statsData.topSongs || {})
    .map(([youtubeId, info]) => ({ youtubeId, title: info.title, count: info.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  const locations = Array.from(nationMap.values())
    .sort((a, b) => b.count - a.count || b.lastSeen - a.lastSeen);

  return {
    daily,
    weekly,
    monthly,
    online: io.engine.clientsCount,
    topSongs: topList,
    locations,
    stageNews: (statsData.stageNews || '').trim()
  };
}

async function markVideoBlocked(youtubeId) {
  if (!youtubeId) return;
  await loadStats();
  if (!statsData.blockedVideos.includes(youtubeId)) {
    statsData.blockedVideos.push(youtubeId);
    if (statsData.blockedVideos.length > 500) {
      statsData.blockedVideos = statsData.blockedVideos.slice(-500);
    }
    await saveStats();
  }
}

async function isEmbeddable(youtubeId) {
  if (statsData.blockedVideos.includes(youtubeId)) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}&format=json`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      await markVideoBlocked(youtubeId);
      return false;
    }
    return res.ok;
  } catch (e) {
    return true;
  }
}

// --- HIDDEN ADMIN ROUTES & API ---
function requireAdminAuth(req, res, next) {
  const pass = (req.headers['x-admin-password'] || req.query.pass || '').toString().trim();
  if (!pass || pass !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized: Invalid admin password' });
  }
  next();
}

app.get('/admin', (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/api/news', async (req, res) => {
  await loadStats();
  res.json({ news: (statsData.stageNews || '').trim() });
});

app.post('/api/contact', async (req, res) => {
  const name = String((req.body && req.body.name) || '').trim().slice(0, 80);
  const email = String((req.body && req.body.email) || '').trim().slice(0, 120);
  const topic = String((req.body && req.body.topic) || 'General').trim().slice(0, 80);
  const message = String((req.body && req.body.message) || '').trim().slice(0, 1500);

  if (!name || !message) {
    return res.status(400).json({ error: 'Name and message are required.' });
  }

  await loadStats();
  const item = {
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    name,
    email,
    topic,
    message,
    createdAt: Date.now()
  };
  statsData.messages.unshift(item);
  if (statsData.messages.length > 200) {
    statsData.messages = statsData.messages.slice(0, 200);
  }
  await saveStats();
  res.json({ ok: true });
});

app.get('/api/admin/overview', requireAdminAuth, async (req, res) => {
  await loadStats(true);
  const ping = await upstashCmd(['PING']);
  const summary = getStatsSummary();

  const topSearches = Object.values(statsData.topSearches || {})
    .sort((a, b) => b.count - a.count || (b.lastSearched || 0) - (a.lastSearched || 0))
    .slice(0, 30);

  res.json({
    dbConnected: ping === 'PONG',
    dbError: lastDbError,
    activeRooms: rooms.size,
    stats: summary,
    topSearches,
    messages: statsData.messages || [],
    stageNews: (statsData.stageNews || '').trim()
  });
});

app.post('/api/admin/news', requireAdminAuth, async (req, res) => {
  const newsText = String((req.body && req.body.news) || '').trim().slice(0, 300);
  await loadStats();
  statsData.stageNews = newsText;
  await saveStats();
  io.emit('news:update', { news: newsText });
  io.emit('stats:update', getStatsSummary());
  res.json({ ok: true, news: newsText });
});

app.delete('/api/admin/messages/:id', requireAdminAuth, async (req, res) => {
  await loadStats();
  const targetId = req.params.id;
  if (targetId === 'all') {
    statsData.messages = [];
  } else {
    statsData.messages = (statsData.messages || []).filter(m => m.id !== targetId);
  }
  await saveStats();
  res.json({ ok: true });
});

// --- SEO (ROBOTS.TXT & SITEMAP.XML) + HEALTH / KEEP-ALIVE ENDPOINTS ---
function getBaseUrl(req) {
  const configured = (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.get('host');
  return `${proto}://${host}`;
}

app.get('/robots.txt', (req, res) => {
  const baseUrl = getBaseUrl(req);
  res.type('text/plain');
  res.send(
`User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin
Disallow: /socket.io/

Sitemap: ${baseUrl}/sitemap.xml`
  );
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = getBaseUrl(req);
  const lastMod = new Date().toISOString().split('T')[0];
  res.type('application/xml');
  res.send(
`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${baseUrl}/?view=about</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/?view=howto</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${baseUrl}/?view=topsongs</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>${baseUrl}/?view=privacy</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>${baseUrl}/?view=terms</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
</urlset>`
  );
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptimeSec: Math.floor(process.uptime()),
    activeRooms: rooms.size,
    onlineClients: io.engine.clientsCount
  });
});

app.get('/api/db-status', async (req, res) => {
  await loadStats(true);
  const ping = await upstashCmd(['PING']);
  res.json({
    hasUrl: Boolean(UPSTASH_URL),
    hasToken: Boolean(UPSTASH_TOKEN),
    connected: ping === 'PONG',
    error: lastDbError,
    active30DayVisitors: Object.keys(statsData.visitors || {}).length,
    savedTopSongsCount: Object.keys(statsData.topSongs || {}).length
  });
});

// --- ROOM & AUTO-HOST FAILOVER MANAGEMENT ---
const rooms = new Map();
const hostGraceTimers = new Map();
const HOST_DISCONNECT_GRACE_MS = 12000;

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
  return rooms.has(code) ? generateRoomCode() : code;
}

function getConnectedGuestsList(room) {
  const list = [];
  for (const [sockId, info] of room.participants.entries()) {
    if (sockId !== room.hostSocketId) {
      list.push({ socketId: sockId, userId: info.userId, nickname: info.nickname });
    }
  }
  return list;
}

function broadcastRoomState(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  io.to(roomId).emit('room:state', {
    roomId: room.roomId,
    nowPlaying: room.nowPlaying,
    isPaused: room.isPaused,
    queue: room.queue,
    guests: getConnectedGuestsList(room)
  });
}

function closeRoomPermanently(roomId, reason) {
  if (hostGraceTimers.has(roomId)) {
    clearTimeout(hostGraceTimers.get(roomId));
    hostGraceTimers.delete(roomId);
  }
  const room = rooms.get(roomId);
  if (!room) return;
  io.to(roomId).emit('room:closed', { reason: reason || 'The Host Device ended the party session.' });
  rooms.delete(roomId);
}

function promoteGuestToHost(roomId, room, targetSocketId, autoPromoted) {
  const newHostInfo = room.participants.get(targetSocketId);
  if (!newHostInfo) return false;

  room.isPaused = true;
  room.hostSocketId = targetSocketId;
  room.hostUserId = newHostInfo.userId;

  io.to(targetSocketId).emit('host:roleChanged', {
    role: 'host',
    roomId: room.roomId,
    nowPlaying: room.nowPlaying,
    isPaused: true,
    queue: room.queue,
    newHostName: newHostInfo.nickname,
    autoPromoted: Boolean(autoPromoted)
  });

  broadcastRoomState(roomId);
  return true;
}

async function playNextFifo(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;

  room.lastAdvanceAt = Date.now();
  room.isPaused = false;
  room.nowPlaying = room.queue.length > 0 ? room.queue.shift() : null;
  if (room.nowPlaying) await recordPlayedSong(room.nowPlaying);

  broadcastRoomState(roomId);
  io.emit('stats:update', getStatsSummary());

  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit('player:load', {
      track: room.nowPlaying,
      startPaused: false
    });
  }
}

app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json([]);
  try {
    await recordSearchQuery(q);
    const result = await yts(q.toLowerCase().includes('karaoke') ? q : q + ' karaoke');
    const candidates = result.videos
      .filter(v => !statsData.blockedVideos.includes(v.videoId))
      .slice(0, 14);

    const checks = await Promise.all(
      candidates.map(async (v) => ((await isEmbeddable(v.videoId)) ? v : null))
    );

    const playable = checks
      .filter(Boolean)
      .slice(0, 10)
      .map(v => ({
        youtubeId: v.videoId,
        title: v.title,
        duration: v.timestamp,
        thumbnail: v.thumbnail
      }));

    res.json(playable);
  } catch (err) {
    res.status(500).json({ error: 'Search failed' });
  }
});

io.on('connection', (socket) => {
  const clientIp = extractClientIp(socket);

  socket.on('visitor:register', async ({ visitorId }) => {
    await recordVisitor(visitorId, socket, clientIp);
    const summary = getStatsSummary();
    io.emit('stats:update', summary);
    socket.emit('news:update', { news: summary.stageNews });
  });

  socket.on('stats:get', async () => {
    await loadStats();
    socket.emit('stats:update', getStatsSummary());
  });

  socket.on('video:blocked', async ({ roomId, youtubeId }) => {
    await markVideoBlocked(youtubeId);
    io.emit('video:blocked', { youtubeId });
    if (roomId) {
      const room = rooms.get(roomId);
      if (room && room.nowPlaying && room.nowPlaying.youtubeId === youtubeId) {
        await playNextFifo(roomId);
      }
    }
  });

  socket.on('disconnect', () => {
    for (const [roomId, room] of rooms.entries()) {
      if (room.hostSocketId === socket.id) {
        room.participants.delete(socket.id);
        const remainingGuestsNow = getConnectedGuestsList(room);

        if (remainingGuestsNow.length === 0) {
          closeRoomPermanently(roomId, 'Host Device closed the room.');
          continue;
        }

        if (hostGraceTimers.has(roomId)) clearTimeout(hostGraceTimers.get(roomId));
        const timer = setTimeout(() => {
          const currentRoom = rooms.get(roomId);
          if (currentRoom && currentRoom.hostSocketId === socket.id) {
            const guests = getConnectedGuestsList(currentRoom);
            if (guests.length === 0) {
              closeRoomPermanently(roomId, 'Host Device disconnected.');
            } else {
              const chosen =
                guests.length === 1
                  ? guests[0]
                  : guests[Math.floor(Math.random() * guests.length)];
              promoteGuestToHost(roomId, currentRoom, chosen.socketId, true);
            }
          }
          hostGraceTimers.delete(roomId);
        }, HOST_DISCONNECT_GRACE_MS);
        hostGraceTimers.set(roomId, timer);
      } else if (room.participants.has(socket.id)) {
        room.participants.delete(socket.id);
        broadcastRoomState(roomId);
      }
    }
    io.emit('stats:update', getStatsSummary());
  });

  socket.on('room:create', ({ userId, nickname } = {}, cb) => {
    const cleanUserId = userId || socket.id;
    for (const [existingId, existingRoom] of rooms.entries()) {
      if (existingRoom.hostUserId === cleanUserId) {
        if (hostGraceTimers.has(existingId)) {
          clearTimeout(hostGraceTimers.get(existingId));
          hostGraceTimers.delete(existingId);
        }
        existingRoom.participants.delete(existingRoom.hostSocketId);
        existingRoom.hostSocketId = socket.id;
        existingRoom.participants.set(socket.id, {
          userId: cleanUserId,
          nickname: nickname || 'Host Device'
        });
        socket.join(existingId);
        if (cb) cb({ roomId: existingId, reclaimed: true });
        broadcastRoomState(existingId);
        return;
      }
    }

    const roomId = generateRoomCode();
    const participants = new Map();
    participants.set(socket.id, { userId: cleanUserId, nickname: nickname || 'Host Device' });
    rooms.set(roomId, {
      roomId,
      hostSocketId: socket.id,
      hostUserId: cleanUserId,
      participants,
      nowPlaying: null,
      isPaused: false,
      queue: [],
      lastAdvanceAt: 0
    });
    socket.join(roomId);
    if (cb) cb({ roomId });
    broadcastRoomState(roomId);
  });

  socket.on('room:reclaimHost', ({ roomId, userId }, cb) => {
    const code = (roomId || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return cb && cb({ error: 'Room not found' });
    if (room.hostUserId !== userId) return cb && cb({ error: 'Not authorized as Host' });

    if (hostGraceTimers.has(code)) {
      clearTimeout(hostGraceTimers.get(code));
      hostGraceTimers.delete(code);
    }
    const oldInfo = room.participants.get(room.hostSocketId);
    room.participants.delete(room.hostSocketId);
    room.hostSocketId = socket.id;
    room.participants.set(socket.id, {
      userId,
      nickname: (oldInfo && oldInfo.nickname) || 'Host Device'
    });
    socket.join(code);
    broadcastRoomState(code);
    if (cb) cb({ ok: true, roomId: code });
  });

  socket.on('room:refresh', ({ roomId }, cb) => {
    const room = rooms.get(roomId);
    if (!room) return cb && cb({ error: 'Room not found' });
    if (room.hostSocketId === socket.id) {
      socket.join(roomId);
      broadcastRoomState(roomId);
      if (cb) cb({ roomId });
    }
  });

  socket.on('room:join', ({ roomId, userId, nickname }, cb) => {
    const code = (roomId || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return cb && cb({ error: 'Room not found or already closed.' });

    const cleanUserId = userId || socket.id;
    for (const [oldSockId, info] of room.participants.entries()) {
      if (info.userId === cleanUserId && oldSockId !== socket.id && oldSockId !== room.hostSocketId) {
        room.participants.delete(oldSockId);
      }
    }

    socket.join(code);
    room.participants.set(socket.id, {
      userId: cleanUserId,
      nickname: (nickname || 'Guest').trim()
    });
    broadcastRoomState(code);
    if (cb) {
      cb({
        roomId: code,
        nowPlaying: room.nowPlaying,
        isPaused: room.isPaused,
        queue: room.queue,
        guests: getConnectedGuestsList(room)
      });
    }
  });

  socket.on('room:transferHost', ({ roomId, targetSocketId }, cb) => {
    const room = rooms.get(roomId);
    if (!room) return cb && cb({ error: 'Room not found' });
    if (room.hostSocketId !== socket.id) return cb && cb({ error: 'Only the current Host Device can transfer host.' });
    if (!room.participants.has(targetSocketId) || targetSocketId === socket.id) {
      return cb && cb({ error: 'Selected device is no longer connected.' });
    }

    const oldHostSocketId = socket.id;
    const newHostInfo = room.participants.get(targetSocketId);

    io.to(oldHostSocketId).emit('player:command', { action: 'pause' });
    io.to(oldHostSocketId).emit('host:roleChanged', {
      role: 'guest',
      roomId: room.roomId,
      nowPlaying: room.nowPlaying,
      isPaused: true,
      queue: room.queue
    });

    promoteGuestToHost(roomId, room, targetSocketId, false);
    if (cb) cb({ success: true, newHostName: newHostInfo.nickname });
  });

  socket.on('queue:add', async ({ roomId, song }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    await loadStats();
    if (statsData.blockedVideos.includes(song.youtubeId)) return;
    if (room.nowPlaying && room.nowPlaying.youtubeId === song.youtubeId) return;
    if (room.queue.some(item => item.youtubeId === song.youtubeId)) return;

    room.queue.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), ...song });
    if (!room.nowPlaying) await playNextFifo(roomId);
    else broadcastRoomState(roomId);
  });

  socket.on('queue:remove', ({ roomId, itemId, userId }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    room.queue = room.queue.filter(i => !(i.id === itemId && i.userId === userId));
    broadcastRoomState(roomId);
  });

  socket.on('player:ended', async ({ roomId, endedTrackId }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    if (Date.now() - (room.lastAdvanceAt || 0) < 2000) return;
    if (endedTrackId && room.nowPlaying && room.nowPlaying.id !== endedTrackId) return;
    await playNextFifo(roomId);
  });

  socket.on('player:command', async ({ roomId, action }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    if (action === 'skip') {
      await playNextFifo(roomId);
    } else if (action === 'pause') {
      room.isPaused = true;
      broadcastRoomState(roomId);
      if (room.hostSocketId) io.to(room.hostSocketId).emit('player:command', { action: 'pause' });
    } else if (action === 'resume') {
      room.isPaused = false;
      broadcastRoomState(roomId);
      if (room.hostSocketId) io.to(room.hostSocketId).emit('player:command', { action: 'resume' });
    }
  });

  socket.on('party:reaction', ({ roomId, emoji }) => {
    const room = rooms.get(roomId);
    if (room && room.hostSocketId) {
      io.to(room.hostSocketId).emit('party:reaction', { emoji });
    }
  });

  socket.on('party:sfx', ({ roomId, sfx }) => {
    const room = rooms.get(roomId);
    if (room && room.hostSocketId) {
      io.to(room.hostSocketId).emit('party:sfx', { sfx });
    }
  });
});

// --- RENDER KEEP-ALIVE SELF-PING ---
function startKeepAlive() {
  const selfUrl = (process.env.RENDER_EXTERNAL_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (!selfUrl) return;
  const TEN_MINUTES_MS = 10 * 60 * 1000;
  setInterval(async () => {
    try {
      await fetch(`${selfUrl}/health`);
    } catch (e) {}
  }, TEN_MINUTES_MS);
}

const PORT = process.env.PORT || 3000;
loadStats().then(() => {
  server.listen(PORT, '0.0.0.0', () => {
    console.log('SingBarkada running on port ' + PORT);
    startKeepAlive();
  });
});
