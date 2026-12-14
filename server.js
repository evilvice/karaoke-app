const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Server } = require('socket.io');
const cors = require('cors');
const yts = require('yt-search');

const app = express();
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// --- UPSTASH REDIS + LOCAL FALLBACK STORAGE ---
const UPSTASH_URL = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const UPSTASH_TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const REDIS_KEY = 'kantabay_stats_v2';
const STATS_FILE = path.join(__dirname, 'visitor-stats.json');

// Rolling 30-day storage: visitors are array of { id, ts, city, country }
let statsData = {
  visitors: [], // [{ id, ts, city, country }]
  topSongs: {}, // { youtubeId: { title, count } }
  blockedVideos: [] // [youtubeId]
};
let statsLoadedFromCloud = false;
let lastDbError = null;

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

function pruneOldData() {
  const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
  if (Array.isArray(statsData.visitors)) {
    statsData.visitors = statsData.visitors.filter(v => v && v.ts && v.ts >= thirtyDaysAgo);
  } else {
    statsData.visitors = [];
  }
  if (!Array.isArray(statsData.blockedVideos)) {
    statsData.blockedVideos = [];
  }
}

async function loadStats(force = false) {
  if (statsLoadedFromCloud && !force) return;
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    const raw = await upstashCmd(['GET', REDIS_KEY]);
    if (raw !== null) {
      statsLoadedFromCloud = true;
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          statsData = {
            visitors: Array.isArray(parsed.visitors) ? parsed.visitors : [],
            topSongs: parsed.topSongs || {},
            blockedVideos: Array.isArray(parsed.blockedVideos) ? parsed.blockedVideos : []
          };
          pruneOldData();
        } catch (e) {
          lastDbError = 'Invalid JSON in Redis';
        }
      }
      return;
    }
  }
  try {
    if (fs.existsSync(STATS_FILE)) {
      const loaded = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
      statsData = {
        visitors: Array.isArray(loaded.visitors) ? loaded.visitors : [],
        topSongs: loaded.topSongs || {},
        blockedVideos: Array.isArray(loaded.blockedVideos) ? loaded.blockedVideos : []
      };
      pruneOldData();
    }
  } catch (e) {}
}

async function saveStats() {
  pruneOldData();
  try { fs.writeFileSync(STATS_FILE, JSON.stringify(statsData)); } catch (e) {}
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    await upstashCmd(['SET', REDIS_KEY, JSON.stringify(statsData)]);
  }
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
    const timer = setTimeout(() => controller.abort(), 2000);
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

async function getIpLocation(ip) {
  if (!ip || ip === '::1' || ip === '127.0.0.1' || ip.startsWith('192.168.') || ip.startsWith('10.')) {
    return { city: 'Local Host', country: 'Philippines' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}`, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.status === 'success') {
        return { city: data.city || 'Unknown City', country: data.country || 'Philippines' };
      }
    }
  } catch (e) {}
  return { city: 'Guest City', country: 'Philippines' };
}

async function recordVisitor(visitorId, clientIp) {
  if (!visitorId) return;
  await loadStats();
  const now = Date.now();
  
  // Update timestamp if visitor already exists, or record fresh
  let existing = statsData.visitors.find(v => v.id === visitorId);
  if (existing) {
    existing.ts = now;
  } else {
    const loc = await getIpLocation(clientIp);
    statsData.visitors.push({
      id: visitorId,
      ts: now,
      city: loc.city,
      country: loc.country
    });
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
  pruneOldData();
  const now = Date.now();
  const dayAgo = now - (24 * 60 * 60 * 1000);
  const weekAgo = now - (7 * 24 * 60 * 60 * 1000);
  const monthAgo = now - (30 * 24 * 60 * 60 * 1000);

  const dailySet = new Set();
  const weeklySet = new Set();
  const monthlySet = new Set();

  const locationCounts = {}; // "City, Country": count

  statsData.visitors.forEach(v => {
    if (!v || !v.ts) return;
    if (v.ts >= dayAgo) dailySet.add(v.id);
    if (v.ts >= weekAgo) weeklySet.add(v.id);
    if (v.ts >= monthAgo) monthlySet.add(v.id);

    const locKey = `${v.city}, ${v.country}`;
    locationCounts[locKey] = (locationCounts[locKey] || 0) + 1;
  });

  // Top 20 Songs sorted by count
  const topList = Object.entries(statsData.topSongs || {})
    .map(([youtubeId, info]) => ({ youtubeId, title: info.title, count: info.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  // Ranked Location List
  const locList = Object.entries(locationCounts)
    .map(([loc, count]) => ({ location: loc, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);

  return {
    daily: dailySet.size,
    weekly: weeklySet.size,
    monthly: monthlySet.size,
    online: io.engine.clientsCount,
    topSongs: topList,
    locations: locList
  };
}

app.get('/api/db-status', async (req, res) => {
  await loadStats(true);
  const ping = await upstashCmd(['PING']);
  res.json({
    hasUrl: Boolean(UPSTASH_URL),
    hasToken: Boolean(UPSTASH_TOKEN),
    connected: ping === 'PONG',
    error: lastDbError,
    savedTopSongsCount: Object.keys(statsData.topSongs || {}).length,
    thirtyDayVisitorsCount: (statsData.visitors || []).length
  });
});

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
    io.to(room.hostSocketId).emit('player:load', { track: room.nowPlaying, startPaused: false });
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
  const rawIp = socket.handshake.headers['x-forwarded-for'] || socket.handshake.address;
  const ip = (rawIp || '').split(',')[0].trim();

  socket.on('visitor:register', async ({ visitorId }) => {
    await recordVisitor(visitorId, ip);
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
        await playNextFifo(roomId);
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

  socket.on('room:close', ({ roomId }) => {
    const room = rooms.get(roomId);
    if (room && room.hostSocketId === socket.id) {
      closeRoomPermanently(roomId, 'The Host ended the party session.');
    }
  });

  socket.on('queue:add', async ({ roomId, song }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    await loadStats();
    if (statsData.blockedVideos.includes(song.youtubeId)) return;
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

  socket.on('party:sfx', ({ roomId, sfxName }) => {
    const room = rooms.get(roomId);
    if (room && room.hostSocketId) {
      io.to(room.hostSocketId).emit('party:sfx', { sfxName });
    }
  });
});

const PORT = process.env.PORT || 3000;
loadStats().then(() => {
  server.listen(PORT, '0.0.0.0', () => console.log('Running on port ' + PORT));
});
