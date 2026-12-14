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
const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const REDIS_KEY = 'neon_karaoke_stats_v1';
const STATS_FILE = path.join(__dirname, 'visitor-stats.json');

let statsData = { daily: {}, weekly: {}, monthly: {}, topSongs: {} };

async function upstashCmd(commandArray) {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) return null;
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
    return data.result;
  } catch (e) {
    console.error('Upstash error:', e.message);
    return null;
  }
}

async function loadStats() {
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    const raw = await upstashCmd(['GET', REDIS_KEY]);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        statsData = {
          daily: parsed.daily || {},
          weekly: parsed.weekly || {},
          monthly: parsed.monthly || {},
          topSongs: parsed.topSongs || {}
        };
        return;
      } catch (e) {}
    }
  }
  try {
    if (fs.existsSync(STATS_FILE)) {
      const loaded = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
      statsData = {
        daily: loaded.daily || {},
        weekly: loaded.weekly || {},
        monthly: loaded.monthly || {},
        topSongs: loaded.topSongs || {}
      };
    }
  } catch (e) {}
}

let saveTimer = null;
function saveStats() {
  try { fs.writeFileSync(STATS_FILE, JSON.stringify(statsData)); } catch (e) {}
  if (UPSTASH_URL && UPSTASH_TOKEN) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      upstashCmd(['SET', REDIS_KEY, JSON.stringify(statsData)]);
    }, 800);
  }
}

loadStats();

function getPeriodKeys() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');

  const tmp = new Date(Date.UTC(y, now.getUTCMonth(), now.getUTCDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);

  return {
    dayKey: `${y}-${m}-${d}`,
    weekKey: `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`,
    monthKey: `${y}-${m}`
  };
}

function recordVisitor(visitorId) {
  if (!visitorId) return;
  const { dayKey, weekKey, monthKey } = getPeriodKeys();
  statsData.daily[dayKey] = statsData.daily[dayKey] || [];
  statsData.weekly[weekKey] = statsData.weekly[weekKey] || [];
  statsData.monthly[monthKey] = statsData.monthly[monthKey] || [];

  let changed = false;
  if (!statsData.daily[dayKey].includes(visitorId)) { statsData.daily[dayKey].push(visitorId); changed = true; }
  if (!statsData.weekly[weekKey].includes(visitorId)) { statsData.weekly[weekKey].push(visitorId); changed = true; }
  if (!statsData.monthly[monthKey].includes(visitorId)) { statsData.monthly[monthKey].push(visitorId); changed = true; }
  if (changed) saveStats();
}

function recordPlayedSong(song) {
  if (!song || !song.youtubeId) return;
  const entry = statsData.topSongs[song.youtubeId] || { title: song.title, count: 0 };
  entry.title = song.title;
  entry.count += 1;
  statsData.topSongs[song.youtubeId] = entry;
  saveStats();
}

function getStatsSummary() {
  const { dayKey, weekKey, monthKey } = getPeriodKeys();
  const topList = Object.entries(statsData.topSongs || {})
    .map(([youtubeId, info]) => ({ youtubeId, title: info.title, count: info.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 15);

  return {
    daily: (statsData.daily[dayKey] || []).length,
    weekly: (statsData.weekly[weekKey] || []).length,
    monthly: (statsData.monthly[monthKey] || []).length,
    online: io.engine.clientsCount,
    topSongs: topList
  };
}

const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
  return rooms.has(code) ? generateRoomCode() : code;
}

function broadcastRoomState(roomId) {
  const room = rooms.get(roomId);
  if (room) io.to(roomId).emit('room:state', { roomId: room.roomId, nowPlaying: room.nowPlaying, queue: room.queue });
}

function playNextFifo(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  room.lastAdvanceAt = Date.now();
  room.nowPlaying = room.queue.length > 0 ? room.queue.shift() : null;
  if (room.nowPlaying) recordPlayedSong(room.nowPlaying);
  broadcastRoomState(roomId);
  io.emit('stats:update', getStatsSummary());
  if (room.tvSocketId) io.to(room.tvSocketId).emit('player:load', room.nowPlaying);
}

app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json([]);
  try {
    const result = await yts(q.toLowerCase().includes('karaoke') ? q : q + ' karaoke');
    res.json(result.videos.slice(0, 10).map(v => ({
      youtubeId: v.videoId, title: v.title, duration: v.timestamp, thumbnail: v.thumbnail
    })));
  } catch (err) {
    res.status(500).json({ error: 'Search failed' });
  }
});

io.on('connection', (socket) => {
  socket.on('visitor:register', async ({ visitorId }) => {
    await loadStats();
    recordVisitor(visitorId);
    io.emit('stats:update', getStatsSummary());
  });
  socket.on('stats:get', async () => {
    await loadStats();
    socket.emit('stats:update', getStatsSummary());
  });
  socket.on('disconnect', () => {
    io.emit('stats:update', getStatsSummary());
  });
  socket.on('room:create', ({ existingRoomId } = {}, cb) => {
    const cleanExisting = (existingRoomId || '').toUpperCase().trim();
    if (cleanExisting && rooms.has(cleanExisting)) {
      const existing = rooms.get(cleanExisting);
      existing.tvSocketId = socket.id;
      socket.join(cleanExisting);
      broadcastRoomState(cleanExisting);
      if (existing.nowPlaying) socket.emit('player:load', existing.nowPlaying);
      return cb({ roomId: cleanExisting });
    }
    const roomId = generateRoomCode();
    rooms.set(roomId, { roomId, tvSocketId: socket.id, nowPlaying: null, queue: [], lastAdvanceAt: 0 });
    socket.join(roomId);
    cb({ roomId });
  });
  socket.on('room:refresh', ({ roomId }, cb) => {
    const room = rooms.get(roomId);
    if (!room) return cb && cb({ error: 'Room not found' });
    room.tvSocketId = socket.id;
    socket.join(roomId);
    broadcastRoomState(roomId);
    if (cb) cb({ roomId });
  });
  socket.on('room:join', ({ roomId }, cb) => {
    const code = (roomId || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return cb({ error: 'Room not found' });
    socket.join(code);
    cb({ roomId: code, nowPlaying: room.nowPlaying, queue: room.queue });
  });
  socket.on('queue:add', ({ roomId, song }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    room.queue.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), ...song });
    if (!room.nowPlaying) playNextFifo(roomId);
    else broadcastRoomState(roomId);
  });
  socket.on('queue:remove', ({ roomId, itemId, userId }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    room.queue = room.queue.filter(i => !(i.id === itemId && i.userId === userId));
    broadcastRoomState(roomId);
  });
  socket.on('player:ended', ({ roomId, endedTrackId }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    if (Date.now() - (room.lastAdvanceAt || 0) < 2000) return;
    if (endedTrackId && room.nowPlaying && room.nowPlaying.id !== endedTrackId) return;
    playNextFifo(roomId);
  });
  socket.on('player:command', ({ roomId, action }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    if (action === 'skip') playNextFifo(roomId);
    else if (room.tvSocketId) io.to(room.tvSocketId).emit('player:command', { action });
  });
  socket.on('party:reaction', ({ roomId, emoji }) => {
    const room = rooms.get(roomId);
    if (room && room.tvSocketId) {
      io.to(room.tvSocketId).emit('party:reaction', { emoji });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log('Running on port ' + PORT));
