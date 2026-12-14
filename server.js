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
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// --- UPSTASH REDIS + LOCAL FALLBACK STORAGE ---
const UPSTASH_URL = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const UPSTASH_TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const REDIS_KEY = 'singbarkada_stats_v2';
const STATS_FILE = path.join(__dirname, 'visitor-stats.json');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// visitors: { [visitorId]: { lastSeen: number, location: string } }
// locations: { [locationLabel]: { count: number, lastSeen: number } }
let statsData = {
  visitors: {},
  locations: {},
  topSongs: {},
  blockedVideos: []
};
let statsLoadedFromCloud = false;
let lastDbError = null;
const ipGeoCache = new Map();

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

  if (!statsData.locations || typeof statsData.locations !== 'object') {
    statsData.locations = {};
  }
  for (const [loc, info] of Object.entries(statsData.locations)) {
    const ts = (info && info.lastSeen) || 0;
    if (ts < cutoff) {
      delete statsData.locations[loc];
      pruned = true;
    }
  }

  return pruned;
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
          const parsed = JSON.parse(raw);
          statsData = {
            visitors: parsed.visitors || {},
            locations: parsed.locations || {},
            topSongs: parsed.topSongs || {},
            blockedVideos: Array.isArray(parsed.blockedVideos) ? parsed.blockedVideos : []
          };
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
      const loaded = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
      statsData = {
        visitors: loaded.visitors || {},
        locations: loaded.locations || {},
        topSongs: loaded.topSongs || {},
        blockedVideos: Array.isArray(loaded.blockedVideos) ? loaded.blockedVideos : []
      };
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

async function resolveIpLocation(ip) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip.startsWith('10.') || ip.startsWith('192.168.')) {
    return null;
  }
  if (ipGeoCache.has(ip)) return ipGeoCache.get(ip);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.success) {
      const parts = [data.city, data.region, data.country].filter(Boolean);
      const label = parts.length ? parts.join(', ') : (data.country || 'Unknown Location');
      ipGeoCache.set(ip, label);
      return label;
    }
  } catch (e) {}
  return null;
}

async function recordVisitor(visitorId, clientIp) {
  if (!visitorId) return;
  await loadStats();
  const now = Date.now();
  const existing = statsData.visitors[visitorId];
  const isNewVisitor = !existing;
  let locationLabel = (existing && existing.location) || null;

  if (!locationLabel && clientIp) {
    locationLabel = await resolveIpLocation(clientIp);
  }

  statsData.visitors[visitorId] = {
    lastSeen: now,
    location: locationLabel || 'Unknown Location'
  };

  if (locationLabel) {
    const locEntry = statsData.locations[locationLabel] || { count: 0, lastSeen: now };
    if (isNewVisitor) locEntry.count += 1;
    else if (!locEntry.count) locEntry.count = 1;
    locEntry.lastSeen = now;
    statsData.locations[locationLabel] = locEntry;
  }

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

function getStatsSummary() {
  pruneExpiredData();
  const now = Date.now();
  let daily = 0;
  let weekly = 0;
  let monthly = 0;

  for (const info of Object.values(statsData.visitors || {})) {
    const ts = typeof info === 'number' ? info : (info && info.lastSeen) || 0;
    const age = now - ts;
    if (age <= THIRTY_DAYS_MS) {
      monthly += 1;
      if (age <= SEVEN_DAYS_MS) weekly += 1;
      if (age <= ONE_DAY_MS) daily += 1;
    }
  }

  const topList = Object.entries(statsData.topSongs || {})
    .map(([youtubeId, info]) => ({ youtubeId, title: info.title, count: info.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  const locationList = Object.entries(statsData.locations || {})
    .map(([location, info]) => ({
      location,
      count: info.count || 1,
      lastSeen: info.lastSeen || now
    }))
    .sort((a, b) => b.lastSeen - a.lastSeen)
    .slice(0, 50);

  return {
    daily,
    weekly,
    monthly,
    online: io.engine.clientsCount,
    topSongs: topList,
    locations: locationList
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

// --- ROOM & HOST TRANSFER MANAGEMENT ---
const rooms = new Map();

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
  const room = rooms.get(roomId);
  if (!room) return;
  io.to(roomId).emit('room:closed', { reason: reason || 'The Host Device ended the party session.' });
  rooms.delete(roomId);
}

async function playNextFifo(roomId, showScore = false) {
  const room = rooms.get(roomId);
  if (!room) return;
  const previousSinger = room.nowPlaying ? room.nowPlaying.nickname : null;
  room.lastAdvanceAt = Date.now();
  room.isPaused = false;
  room.nowPlaying = room.queue.length > 0 ? room.queue.shift() : null;
  if (room.nowPlaying) await recordPlayedSong(room.nowPlaying);
  broadcastRoomState(roomId);
  io.emit('stats:update', getStatsSummary());
  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit('player:load', {
      track: room.nowPlaying,
      startPaused: false,
      showScore: Boolean(showScore && previousSinger),
      previousSinger
    });
  }
}

app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json([]);
  try {
    await loadStats();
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
    await recordVisitor(visitorId, clientIp);
    io.emit('stats:update', getStatsSummary());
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
        await playNextFifo(roomId, false);
      }
    }
  });

  socket.on('disconnect', () => {
    for (const [roomId, room] of rooms.entries()) {
      if (room.hostSocketId === socket.id) {
        closeRoomPermanently(roomId, 'Host Device disconnected without transferring host.');
      } else if (room.participants.has(socket.id)) {
        room.participants.delete(socket.id);
        broadcastRoomState(roomId);
      }
    }
    io.emit('stats:update', getStatsSummary());
  });

  socket.on('room:create', ({ userId, nickname } = {}, cb) => {
    const roomId = generateRoomCode();
    const participants = new Map();
    participants.set(socket.id, { userId: userId || socket.id, nickname: nickname || 'Host Device' });
    rooms.set(roomId, {
      roomId,
      hostSocketId: socket.id,
      participants,
      nowPlaying: null,
      isPaused: false,
      queue: [],
      lastAdvanceAt: 0
    });
    socket.join(roomId);
    cb({ roomId });
    broadcastRoomState(roomId);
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
    if (!room) return cb({ error: 'Room not found or already closed.' });
    socket.join(code);
    room.participants.set(socket.id, {
      userId: userId || socket.id,
      nickname: (nickname || 'Guest').trim()
    });
    broadcastRoomState(code);
    cb({
      roomId: code,
      nowPlaying: room.nowPlaying,
      isPaused: room.isPaused,
      queue: room.queue,
      guests: getConnectedGuestsList(room)
    });
  });

  socket.on('room:transferHost', ({ roomId, targetSocketId }, cb) => {
    const room = rooms.get(roomId);
    if (!room) return cb && cb({ error: 'Room not found' });
    if (room.hostSocketId !== socket.id) return cb && cb({ error: 'Only the current Host Device can transfer host.' });
    if (!room.participants.has(targetSocketId)) return cb && cb({ error: 'Selected device is no longer connected.' });

    const oldHostSocketId = room.hostSocketId;
    const newHostInfo = room.participants.get(targetSocketId);

    room.isPaused = true;
    room.hostSocketId = targetSocketId;

    io.to(oldHostSocketId).emit('player:command', { action: 'pause' });
    io.to(oldHostSocketId).emit('host:roleChanged', {
      role: 'guest',
      roomId: room.roomId,
      nowPlaying: room.nowPlaying,
      isPaused: true,
      queue: room.queue
    });

    io.to(targetSocketId).emit('host:roleChanged', {
      role: 'host',
      roomId: room.roomId,
      nowPlaying: room.nowPlaying,
      isPaused: true,
      queue: room.queue,
      newHostName: newHostInfo.nickname
    });

    broadcastRoomState(roomId);
    if (cb) cb({ success: true, newHostName: newHostInfo.nickname });
  });

  socket.on('queue:add', async ({ roomId, song }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    await loadStats();
    if (statsData.blockedVideos.includes(song.youtubeId)) return;
    room.queue.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), ...song });
    if (!room.nowPlaying) await playNextFifo(roomId, false);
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
    await playNextFifo(roomId, true);
  });

  socket.on('player:command', async ({ roomId, action }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    if (action === 'skip') {
      await playNextFifo(roomId, false);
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

const PORT = process.env.PORT || 3000;
loadStats().then(() => {
  server.listen(PORT, '0.0.0.0', () => console.log('SingBarkada running on port ' + PORT));
});
