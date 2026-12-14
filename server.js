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
const io = new Server(server, {
  cors: { origin: '*' },
  pingTimeout: 60000,
  pingInterval: 25000
});

// --- UPSTASH REDIS + LOCAL FALLBACK STORAGE ---
const UPSTASH_URL = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const UPSTASH_TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const REDIS_KEY = 'singbarkada_stats_v3';
const STATS_FILE = path.join(__dirname, 'visitor-stats.json');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// visitors: { [visitorId]: { lastSeen: number, countryCode: string, countryName: string, flag: string } }
let statsData = {
  visitors: {},
  topSongs: {},
  blockedVideos: []
};
let statsLoadedFromCloud = false;
let lastDbError = null;
const ipGeoCache = new Map();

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

  // Primary lookup: ipapi.co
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

  // Secondary fallback: ipwho.is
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

function getStatsSummary() {
  pruneExpiredData();
  const now = Date.now();
  let daily = 0;
  let weekly = 0;
  let monthly = 0;
  const nationMap = new Map();

  for (const info of Object.values(statsData.visitors || {})) {
    const ts = typeof info === 'number' ? info : (info && info.lastSeen) || 0;
    const age = now - ts;
    if (age <= THIRTY_DAYS_MS) {
      monthly += 1;
      if (age <= SEVEN_DAYS_MS) weekly += 1;
      if (age <= ONE_DAY_MS) daily += 1;

      const countryName = (info && info.countryName) || 'Unknown Nation';
      const flag = (info && info.flag) || '🌍';
      const key = countryName;
      const prev = nationMap.get(key) || { nation: countryName, flag, count: 0, lastSeen: 0 };
      prev.count += 1;
      if (ts > prev.lastSeen) prev.lastSeen = ts;
      nationMap.set(key, prev);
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
    locations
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

// --- ROOM, SCORING & LEADERBOARD MANAGEMENT ---
const rooms = new Map();
const hostGraceTimers = new Map();
const HOST_DISCONNECT_GRACE_MS = 90000; // Keep room alive 90s during Host slow-internet drops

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

function getSortedLeaderboard(room) {
  return Array.from(room.leaderboard.values()).sort(
    (a, b) => b.bestScore - a.bestScore || b.totalPoints - a.totalPoints || b.songsSung - a.songsSung
  );
}

function broadcastRoomState(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  io.to(roomId).emit('room:state', {
    roomId: room.roomId,
    nowPlaying: room.nowPlaying,
    isPaused: room.isPaused,
    scoringEnabled: room.scoringEnabled,
    queue: room.queue,
    guests: getConnectedGuestsList(room),
    leaderboard: getSortedLeaderboard(room)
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

function computeAndRecordSongScore(room, finishedSong) {
  if (!room || !room.scoringEnabled || !finishedSong) return null;
  // Base 91 + crowd hype bonus (up to +9 from reactions/soundboard cheers)
  const hypeBonus = Math.min(9, Math.floor((room.currentSongHype || 0) / 2) + Math.floor(Math.random() * 4));
  const score = Math.min(100, 91 + hypeBonus);

  const singerKeys = [{ key: finishedSong.userId || finishedSong.nickname, name: finishedSong.nickname }];
  if (finishedSong.duetPartner) {
    singerKeys.push({ key: 'duet_' + finishedSong.duetPartner.toLowerCase(), name: finishedSong.duetPartner });
  }

  for (const s of singerKeys) {
    const prev = room.leaderboard.get(s.key) || {
      name: s.name,
      songsSung: 0,
      bestScore: 0,
      totalPoints: 0,
      lastSong: ''
    };
    prev.name = s.name;
    prev.songsSung += 1;
    prev.totalPoints += score;
    if (score > prev.bestScore) prev.bestScore = score;
    prev.lastSong = finishedSong.title;
    room.leaderboard.set(s.key, prev);
  }

  return {
    singerName: finishedSong.duetPartner
      ? `${finishedSong.nickname} & ${finishedSong.duetPartner}`
      : finishedSong.nickname,
    score
  };
}

async function playNextFifo(roomId, completedNaturally = false) {
  const room = rooms.get(roomId);
  if (!room) return;

  const finishedSong = room.nowPlaying;
  const scoreResult = completedNaturally ? computeAndRecordSongScore(room, finishedSong) : null;

  room.currentSongHype = 0;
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
      scoreResult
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
    await recordVisitor(visitorId, socket, clientIp);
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
        room.participants.delete(socket.id);
        if (hostGraceTimers.has(roomId)) clearTimeout(hostGraceTimers.get(roomId));
        const timer = setTimeout(() => {
          const currentRoom = rooms.get(roomId);
          if (currentRoom && currentRoom.hostSocketId === socket.id) {
            closeRoomPermanently(roomId, 'Host Device disconnected without transferring host.');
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
    // Reclaim existing room if Host reconnected after slow internet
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
      scoringEnabled: false,
      currentSongHype: 0,
      leaderboard: new Map(),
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

  socket.on('room:toggleScoring', ({ roomId, enabled }, cb) => {
    const room = rooms.get(roomId);
    if (!room) return cb && cb({ error: 'Room not found' });
    if (room.hostSocketId !== socket.id) return cb && cb({ error: 'Only the Host Device can toggle scoring.' });
    room.scoringEnabled = Boolean(enabled);
    broadcastRoomState(roomId);
    if (cb) cb({ scoringEnabled: room.scoringEnabled });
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
    // Remove stale socket entry if the same userId refreshed their browser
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
        scoringEnabled: room.scoringEnabled,
        queue: room.queue,
        guests: getConnectedGuestsList(room),
        leaderboard: getSortedLeaderboard(room)
      });
    }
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
    room.hostUserId = newHostInfo.userId;

    io.to(oldHostSocketId).emit('player:command', { action: 'pause' });
    io.to(oldHostSocketId).emit('host:roleChanged', {
      role: 'guest',
      roomId: room.roomId,
      nowPlaying: room.nowPlaying,
      isPaused: true,
      scoringEnabled: room.scoringEnabled,
      queue: room.queue,
      leaderboard: getSortedLeaderboard(room)
    });

    io.to(targetSocketId).emit('host:roleChanged', {
      role: 'host',
      roomId: room.roomId,
      nowPlaying: room.nowPlaying,
      isPaused: true,
      scoringEnabled: room.scoringEnabled,
      queue: room.queue,
      leaderboard: getSortedLeaderboard(room),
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
    if (room) {
      if (room.nowPlaying) room.currentSongHype = (room.currentSongHype || 0) + 1;
      if (room.hostSocketId) io.to(room.hostSocketId).emit('party:reaction', { emoji });
    }
  });

  socket.on('party:sfx', ({ roomId, sfx }) => {
    const room = rooms.get(roomId);
    if (room) {
      if (room.nowPlaying) room.currentSongHype = (room.currentSongHype || 0) + 2;
      if (room.hostSocketId) io.to(room.hostSocketId).emit('party:sfx', { sfx });
    }
  });
});

const PORT = process.env.PORT || 3000;
loadStats().then(() => {
  server.listen(PORT, '0.0.0.0', () => console.log('SingBarkada running on port ' + PORT));
});
