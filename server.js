const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Server } = require('socket.io');
const cors = require('cors');
const yts = require('yt-search');

let compression = null;
try {
  compression = require('compression');
} catch (e) {
  console.warn('Optional dependency "compression" not installed. Run "npm install compression" for gzip/brotli support.');
}

// A single bad request must never take the whole server (and every room) down
process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));

const app = express();
app.set('trust proxy', 1);

if (compression) {
  app.use(compression());
}

const ALLOWED_ORIGINS = [
  'https://singbarkada.online',
  'https://www.singbarkada.online',
  (process.env.APP_URL || '').trim().replace(/\/+$/, ''),
  (process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, ''),
  /^https?:\/\/localhost(:\d+)?$/
].filter(Boolean);

const corsOptions = { origin: ALLOWED_ORIGINS };

app.use(cors(corsOptions));
app.use(express.json({ limit: '100kb' }));
// Optional AI celebration backgrounds; disabled without staging configuration.
require('./lib/celebration-ai-route').registerCelebrationAI(app);

// Ensure strict-origin-when-cross-origin Referrer-Policy for YouTube IFrame Player API compliance
app.use((req, res, next) => {
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve static assets with caching for non-HTML files
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: '7d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));

const server = http.createServer(app);
const io = new Server(server, {
  cors: corsOptions,
  pingTimeout: 60000,
  pingInterval: 25000
});

// --- UPSTASH REDIS + LOCAL FALLBACK STORAGE ---
const UPSTASH_URL = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const UPSTASH_TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || '').trim();
const REDIS_KEY = 'singbarkada_stats_v3';
const STATS_FILE = path.join(__dirname, 'visitor-stats.json');

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const PH_OFFSET_MS = 8 * 60 * 60 * 1000; // Asia/Manila (UTC+8)
const MAX_GEO_CACHE = 5000;
const MAX_TOP_SONGS = 500;
const MAX_TOP_SEARCHES = 500;
const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Performance caches
const SEARCH_CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes
const MAX_SEARCH_CACHE = 300;
const searchCache = new Map();

const EMBED_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_EMBED_CACHE = 2000;
const embeddableCache = new Map();

let cachedStatsSummary = null;
let cachedStatsSummaryAt = 0;
const STATS_SUMMARY_TTL_MS = 10 * 1000; // 10 seconds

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
let saveQueue = Promise.resolve();
let saveTimer = null;
let statsDirty = false;
const ipGeoCache = new Map();

// --- LIGHTWEIGHT IN-MEMORY RATE LIMITER ---
const rateBuckets = new Map();
function checkRateLimit(key, maxHits, windowMs) {
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (rateBuckets.size > 10000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (now > v.resetAt) rateBuckets.delete(k);
    }
  }
  return bucket.count <= maxHits;
}

function getHttpIp(req) {
  return String(req.ip || req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}

function rateLimitMiddleware(prefix, maxHits, windowMs) {
  return (req, res, next) => {
    const ip = getHttpIp(req);
    if (!checkRateLimit(`${prefix}:${ip}`, maxHits, windowMs)) {
      return res.status(429).json({ error: 'Too many requests. Please slow down.' });
    }
    next();
  };
}

function safeEqualPassword(input, expected) {
  const a = Buffer.from(String(input || ''), 'utf8');
  const b = Buffer.from(String(expected || ''), 'utf8');
  if (a.length !== b.length) {
    crypto.timingSafeEqual(b, b);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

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
    lastDbError = 'Missing UPSTASH_REDIS_REST_URL or UPSTASH_REDIS_REST_TOKEN in Environment';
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

  const songEntries = Object.entries(statsData.topSongs || {});
  if (songEntries.length > MAX_TOP_SONGS) {
    songEntries.sort((a, b) => (b[1].count || 0) - (a[1].count || 0));
    statsData.topSongs = Object.fromEntries(songEntries.slice(0, MAX_TOP_SONGS));
    pruned = true;
  }

  const searchEntries = Object.entries(statsData.topSearches || {});
  if (searchEntries.length > MAX_TOP_SEARCHES) {
    searchEntries.sort((a, b) => (b[1].count || 0) - (a[1].count || 0));
    statsData.topSearches = Object.fromEntries(searchEntries.slice(0, MAX_TOP_SEARCHES));
    pruned = true;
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

async function loadStats() {
  // Single server instance: once loaded, memory is the source of truth
  if (statsLoadedFromCloud) {
    if (pruneExpiredData()) scheduleSaveStats();
    return;
  }
  const useCloud = Boolean(UPSTASH_URL && UPSTASH_TOKEN);
  if (useCloud) {
    const raw = await upstashCmd(['GET', REDIS_KEY]);
    if (raw) {
      try {
        statsData = normalizeLoadedStats(JSON.parse(raw));
        statsLoadedFromCloud = true;
      } catch (e) {
        lastDbError = 'Invalid JSON in Redis key';
      }
      return;
    }
    if (!lastDbError) statsLoadedFromCloud = true; // key does not exist yet
  }
  try {
    if (fs.existsSync(STATS_FILE)) {
      statsData = normalizeLoadedStats(JSON.parse(await fs.promises.readFile(STATS_FILE, 'utf8')));
      pruneExpiredData();
    }
  } catch (e) {}
  if (!useCloud) statsLoadedFromCloud = true;
}

function flushSaveStats() {
  if (!statsDirty) return saveQueue;
  statsDirty = false;
  saveQueue = saveQueue.then(async () => {
    pruneExpiredData();
    const serialized = JSON.stringify(statsData);
    try { await fs.promises.writeFile(STATS_FILE, serialized, 'utf8'); } catch (e) {}
    if (statsLoadedFromCloud && UPSTASH_URL && UPSTASH_TOKEN) {
      await upstashCmd(['SET', REDIS_KEY, serialized]);
    }
  }).catch(() => {});
  return saveQueue;
}

function scheduleSaveStats(immediate = false) {
  statsDirty = true;
  cachedStatsSummaryAt = 0; // invalidate summary cache on mutation
  if (immediate) {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    return flushSaveStats();
  }
  if (!saveTimer) {
    saveTimer = setTimeout(() => {
      saveTimer = null;
      flushSaveStats();
    }, 5000);
  }
  return Promise.resolve();
}

async function mutateStats(mutatorFn) {
  await loadStats(true);
  await mutatorFn(statsData);
  await scheduleSaveStats(true);
}

function extractClientIp(socket) {
  const reqIp = socket.request && socket.request.ip;
  if (reqIp) return String(reqIp).replace(/^::ffff:/, '');
  const xff = socket.handshake.headers['x-forwarded-for'];
  if (xff) {
    const parts = String(xff).split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1].replace(/^::ffff:/, '');
  }
  const addr = socket.handshake.address || '';
  return String(addr).replace(/^::ffff:/, '');
}

function setGeoCache(ip, nation) {
  if (ipGeoCache.size >= MAX_GEO_CACHE) {
    const oldestKey = ipGeoCache.keys().next().value;
    if (oldestKey) ipGeoCache.delete(oldestKey);
  }
  ipGeoCache.set(ip, nation);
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

  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip.startsWith('10.') || ip.startsWith('192.168.') || /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) {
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
        setGeoCache(ip, nation);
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
        setGeoCache(ip, nation);
        return nation;
      }
    }
  } catch (e) {}

  return null;
}

async function recordVisitor(visitorId, socket, clientIp) {
  const cleanVid = String(visitorId || '').trim().slice(0, 64);
  if (!cleanVid) return;
  await loadStats();
  const now = Date.now();
  const existing = statsData.visitors[cleanVid];
  let nation = (existing && existing.countryCode && existing.countryName)
    ? { countryCode: existing.countryCode, countryName: existing.countryName, flag: existing.flag || countryCodeToFlag(existing.countryCode) }
    : null;

  if (!nation) {
    nation = await resolveIpNation(socket, clientIp);
  }

  statsData.visitors[cleanVid] = {
    lastSeen: now,
    countryCode: nation ? nation.countryCode : '',
    countryName: nation ? nation.countryName : 'Unknown Nation',
    flag: nation ? nation.flag : '🌍'
  };

  scheduleSaveStats();
}

async function recordPlayedSong(song) {
  if (!song || !YT_ID_REGEX.test(song.youtubeId)) return;
  await loadStats();
  const cleanTitle = String(song.title || 'Karaoke Track').trim().slice(0, 150);
  const entry = statsData.topSongs[song.youtubeId] || { title: cleanTitle, count: 0 };
  entry.title = cleanTitle;
  entry.count += 1;
  statsData.topSongs[song.youtubeId] = entry;
  scheduleSaveStats();
}

function recordSearchQueryAsync(rawQuery) {
  const clean = String(rawQuery || '').trim().replace(/\s+/g, ' ').slice(0, 100);
  if (!clean || clean.length < 2) return;
  const key = clean.toLowerCase();
  if (key in Object.prototype) return; // e.g. "__proto__" would corrupt every object
  const entry = statsData.topSearches[key] || { query: clean, count: 0, lastSearched: 0 };
  entry.query = clean;
  entry.count += 1;
  entry.lastSearched = Date.now();
  statsData.topSearches[key] = entry;
  scheduleSaveStats();
}

function getStatsSummary(force = false) {
  const now = Date.now();
  if (!force && cachedStatsSummary && (now - cachedStatsSummaryAt) < STATS_SUMMARY_TTL_MS) {
    return { ...cachedStatsSummary, online: io.engine.clientsCount };
  }

  pruneExpiredData();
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

  cachedStatsSummary = {
    daily,
    weekly,
    monthly,
    online: io.engine.clientsCount,
    topSongs: topList,
    locations,
    stageNews: (statsData.stageNews || '').trim()
  };
  cachedStatsSummaryAt = now;
  return cachedStatsSummary;
}

async function markVideoBlocked(youtubeId) {
  if (!YT_ID_REGEX.test(youtubeId)) return;
  embeddableCache.set(youtubeId, { ok: false, ts: Date.now() });
  await mutateStats((data) => {
    if (!data.blockedVideos.includes(youtubeId)) {
      data.blockedVideos.push(youtubeId);
      if (data.blockedVideos.length > 500) {
        data.blockedVideos = data.blockedVideos.slice(-500);
      }
    }
  });
}

async function isEmbeddable(youtubeId) {
  if (!YT_ID_REGEX.test(youtubeId)) return false;
  if (statsData.blockedVideos.includes(youtubeId)) return false;

  const cached = embeddableCache.get(youtubeId);
  if (cached && (Date.now() - cached.ts) < EMBED_CACHE_TTL_MS) {
    return cached.ok;
  }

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
    const ok = res.ok;
    if (embeddableCache.size >= MAX_EMBED_CACHE) {
      const oldestKey = embeddableCache.keys().next().value;
      if (oldestKey) embeddableCache.delete(oldestKey);
    }
    embeddableCache.set(youtubeId, { ok, ts: Date.now() });
    return ok;
  } catch (e) {
    return true;
  }
}

// --- HIDDEN ADMIN ROUTES & API ---
function requireAdminAuth(req, res, next) {
  const pass = (req.headers['x-admin-password'] || '').toString().trim();
  if (!pass || !safeEqualPassword(pass, ADMIN_PASSWORD)) {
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

app.post('/api/contact', rateLimitMiddleware('contact', 5, 10 * 60 * 1000), async (req, res) => {
  const name = String((req.body && req.body.name) || '').trim().slice(0, 80);
  const rawEmail = String((req.body && req.body.email) || '').trim().slice(0, 120);
  const email = EMAIL_REGEX.test(rawEmail) ? rawEmail : '';
  const topic = String((req.body && req.body.topic) || 'General').trim().slice(0, 80);
  const message = String((req.body && req.body.message) || '').trim().slice(0, 1500);

  if (!name || !message) {
    return res.status(400).json({ error: 'Name and message are required.' });
  }

  const item = {
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    name,
    email,
    topic,
    message,
    createdAt: Date.now()
  };

  await mutateStats((data) => {
    data.messages.unshift(item);
    if (data.messages.length > 200) {
      data.messages = data.messages.slice(0, 200);
    }
  });

  res.json({ ok: true });
});

app.get('/api/admin/overview', rateLimitMiddleware('admin', 30, 60 * 1000), requireAdminAuth, async (req, res) => {
  await loadStats(true);
  const ping = await upstashCmd(['PING']);
  const summary = getStatsSummary(true);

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

app.post('/api/admin/news', rateLimitMiddleware('admin', 30, 60 * 1000), requireAdminAuth, async (req, res) => {
  const newsText = String((req.body && req.body.news) || '').trim().slice(0, 300);
  await mutateStats((data) => {
    data.stageNews = newsText;
  });
  io.emit('news:update', { news: newsText });
  io.emit('stats:update', getStatsSummary(true));
  res.json({ ok: true, news: newsText });
});

app.delete('/api/admin/messages/:id', rateLimitMiddleware('admin', 30, 60 * 1000), requireAdminAuth, async (req, res) => {
  const targetId = req.params.id;
  await mutateStats((data) => {
    if (targetId === 'all') {
      data.messages = [];
    } else {
      data.messages = (data.messages || []).filter(m => m.id !== targetId);
    }
  });
  res.json({ ok: true });
});

// --- SEO (ROBOTS.TXT & SITEMAP.XML) + HEALTH / KEEP-ALIVE ENDPOINTS ---
function getBaseUrl(req) {
  const configured = (process.env.APP_URL || 'https://singbarkada.online').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.get('host');
  return `${proto}://${host}`;
}

// Home page: top songs and admin-managed slideshow
const memSlides = new Map();
const useRedis = () => Boolean(UPSTASH_URL && UPSTASH_TOKEN);
const kvGet = async (k) => (useRedis() ? upstashCmd(['GET', k]) : memSlides.get(k));
const kvSet = async (k, v) => {
  if (!useRedis()) { memSlides.set(k, v); return true; }
  return (await upstashCmd(['SET', k, v])) !== null;
};
const slideIds = async () => JSON.parse((await kvGet('sb:slides')) || '[]');
const adminLimit = rateLimitMiddleware('admin', 30, 60 * 1000);

app.get('/api/home', async (req, res) => {
  await loadStats();
  const top = Object.values(statsData.topSongs || {}).sort((a, b) => b.count - a.count).slice(0, 6).map((s) => s.title);
  res.json({ top, slides: await slideIds() });
});
app.get('/api/slide/:id', async (req, res) => {
  const data = /^\d+$/.test(req.params.id) && (await kvGet('sb:slide:' + req.params.id));
  if (!data) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=86400').type('jpeg').send(Buffer.from(data, 'base64'));
});
app.post('/api/admin/slides', adminLimit, requireAdminAuth, async (req, res) => {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body.data || ''));
  const ids = await slideIds();
  if (!m || ids.length >= 8) return res.status(400).json({ error: 'JPEG only, 8 photos max' });
  const id = String(Date.now());
  const ok = (await kvSet('sb:slide:' + id, m[1])) && (await kvSet('sb:slides', JSON.stringify([...ids, id])));
  if (ok) io.emit('photos:changed');
  res.status(ok ? 200 : 500).json({ ok });
});
app.delete('/api/admin/slides/:id', adminLimit, requireAdminAuth, async (req, res) => {
  const ids = await slideIds();
  if (!ids.includes(req.params.id)) return res.sendStatus(404);
  await kvSet('sb:slides', JSON.stringify(ids.filter((i) => i !== req.params.id)));
  if (useRedis()) await upstashCmd(['DEL', 'sb:slide:' + req.params.id]);
  else memSlides.delete('sb:slide:' + req.params.id);
  io.emit('photos:changed');
  res.json({ ok: true });
});

// BEGIN MOMENTS UPLOAD MAINTENANCE GUARD
// Applied before V2 and legacy photo routes; karaoke and advertisements unaffected.
const { createUploadMaintenanceGuard } = require('./lib/moments-upload-maintenance');
app.use(createUploadMaintenanceGuard(async (args) => {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) throw Error('Upstash unavailable');
  const response = await fetch(UPSTASH_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + UPSTASH_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  });
  if (!response.ok) throw Error('Upstash HTTP ' + response.status);
  const body = await response.json();
  if (body.error) throw Error('Upstash command error');
  return body.result;
}));
// END MOMENTS UPLOAD MAINTENANCE GUARD

// BEGIN BARKADA MOMENTS ROUTER MOUNT
// Opt-in on staging only until legacy Moments data has been migrated.
// Mounted BEFORE legacy routes; production defaults to the existing implementation.
const momentsV2Requested = process.env.BARKADA_MOMENTS_V2 === 'true';
const momentsV2MigrationConfirmed = process.env.BARKADA_MOMENTS_V2_MIGRATION_CONFIRMED === 'true';
if (momentsV2Requested && !momentsV2MigrationConfirmed) {
  console.error('BARKADA_MOMENTS_V2 is disabled until the legacy-data migration is verified.');
}
if (momentsV2Requested && momentsV2MigrationConfirmed) {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) throw new Error('Moments V2 requires Upstash Redis');
  const { createMomentsRouter } = require('./lib/moments-router');
  const strictMomentsCommand = async (args) => {
    const response = await fetch(UPSTASH_URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + UPSTASH_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify(args)
    });
    if (!response.ok) throw new Error('Upstash HTTP ' + response.status);
    const data = await response.json();
    if (data.error) throw new Error('Upstash command failed');
    return data.result;
  };
  const { router } = createMomentsRouter({
    command: strictMomentsCommand,
    requireAdminAuth,
    uploadLimiter: rateLimitMiddleware('moment', 3, 60 * 60 * 1000),
    adminLimiter: rateLimitMiddleware('admin', 30, 60 * 1000),
    notify: () => io.emit('photos:changed')
  });
  app.use(router);
}
// END BARKADA MOMENTS ROUTER MOUNT

// MOMENTS RETENTION V2: preserve legacy keys and existing admin/client API.
const WEEK = 7 * 24 * 3600;
const MOMENTS_MAX = 100;
let momentLock = Promise.resolve();
const locked = fn => { const task = momentLock.then(fn, fn); momentLock = task.catch(() => {}); return task; };
const delKey = async k => useRedis() ? upstashCmd(['DEL',k]) : memSlides.delete(k);
const momentExpiry = m => m.ok && Number(m.approvedAt || m.submittedAt || m.id || 0) + WEEK * 1000;
const putMoment = async (id,m) => {
  const key = 'sb:moment:' + id;
  if (!useRedis()) { memSlides.set(key,JSON.stringify(m)); return true; }
  const expireAt = momentExpiry(m);
  const args = ['SET',key,JSON.stringify(m)];
  if (expireAt) {
    const ttl = Math.ceil((expireAt - Date.now()) / 1000);
    if (ttl <= 0) return false;
    args.push('EX',ttl);
  }
  return (await upstashCmd(args)) !== null;
};
const getMoment = async id => {
  if (!/^\d+$/.test(String(id))) return null;
  const raw = await kvGet('sb:moment:' + id);
  if (!raw) return null;
  const m = JSON.parse(raw);
  const expiry = momentExpiry({...m,id});
  if (expiry && expiry <= Date.now()) { await delKey('sb:moment:' + id); return null; }
  return m;
};
const allMoments = async () => {
  const ids = JSON.parse((await kvGet('sb:moments')) || '[]');
  const entries = await Promise.all(ids.map(async id => ({id,...(await getMoment(id))})));
  const active = entries.filter(m => m.data);
  if (active.length !== ids.length) await kvSet('sb:moments',JSON.stringify(active.map(m=>m.id)));
  return active.sort((a,b)=>Number(a.id)-Number(b.id));
};
// Legacy admin highlight controls. V2 router handles its own routes when enabled.
app.post('/api/admin/moments/:id/feature',adminLimit,requireAdminAuth,async(req,res)=>{
 if(process.env.BARKADA_MOMENTS_V2==='true')return res.status(404).json({error:'Use V2 highlight API'});
 await locked(async()=>{const id=req.params.id,m=await getMoment(id);if(!m)return res.status(404).json({error:'Photo not found'});if(!m.ok)return res.status(400).json({error:'Approve photo first'});const all=await allMoments();if(!m.featured&&all.filter(x=>x.ok&&x.featured).length>=10)return res.status(409).json({error:'Maximum 10 featured photos'});const ok=await putMoment(id,{...m,featured:true});if(!ok)return res.status(500).json({error:'Could not save highlight'});io.emit('photos:changed');res.json({ok:true,featured:true});}).catch(()=>{if(!res.headersSent)res.status(500).json({error:'Could not update highlight'})});
});
app.delete('/api/admin/moments/:id/feature',adminLimit,requireAdminAuth,async(req,res)=>{
 if(process.env.BARKADA_MOMENTS_V2==='true')return res.status(404).json({error:'Use V2 highlight API'});
 await locked(async()=>{const id=req.params.id,m=await getMoment(id);if(!m)return res.status(404).json({error:'Photo not found'});const ok=await putMoment(id,{...m,featured:false});if(!ok)return res.status(500).json({error:'Could not save highlight'});io.emit('photos:changed');res.json({ok:true,featured:false});}).catch(()=>{if(!res.headersSent)res.status(500).json({error:'Could not update highlight'})});
});
app.post('/api/moments',rateLimitMiddleware('moment',3,60*60*1000),async(req,res)=>{
  const {data,caption,consent} = req.body || {};
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(data||''));
  if (!match || consent !== true) return res.status(400).json({error:'Photo and consent are required.'});
  await locked(async()=>{
    const items = await allMoments();
    if (items.length >= MOMENTS_MAX) return res.status(429).json({error:'The wall is full. Try again later.'});
    const id = String(Date.now());
    const item = {data:match[1],caption:String(caption||'').slice(0,100),shoutout:String(req.body.shoutout||'').slice(0,140),ok:false,submittedAt:Date.now(),approvedAt:null};
    const ok = await putMoment(id,item);
    if (ok) await kvSet('sb:moments',JSON.stringify([...items.map(m=>m.id),id]));
    res.status(ok?200:500).json({ok,error:ok?undefined:'Could not save.'});
  }).catch(()=>res.headersSent || res.sendStatus(500));
});
app.get('/api/moments',async(req,res)=>{
  res.json((await allMoments()).filter(m=>m.ok).map(m=>({id:m.id,caption:m.caption,shoutout:m.shoutout,approvedAt:m.approvedAt||null,featured:Boolean(m.featured)})));
});
app.get('/api/moments/:id',async(req,res)=>{
  const m = await getMoment(req.params.id);
  if (!m || !m.ok) return res.sendStatus(404);
  res.set('Cache-Control','public, max-age=3600').type('jpeg').send(Buffer.from(m.data,'base64'));
});
app.get('/api/admin/moments',adminLimit,requireAdminAuth,async(req,res)=>res.json(await allMoments()));
app.post('/api/admin/moments/:id',adminLimit,requireAdminAuth,async(req,res)=>{
  const m = await getMoment(req.params.id);
  if (!m) return res.sendStatus(404);
  const ok = await putMoment(req.params.id,{...m,ok:true,approvedAt:m.approvedAt||Date.now()});
  if (ok) io.emit('photos:changed');
  res.status(ok?200:500).json({ok});
});
app.delete('/api/admin/moments/:id',adminLimit,requireAdminAuth,async(req,res)=>{
  if (!/^\d+$/.test(req.params.id)) return res.sendStatus(404);
  await delKey('sb:moment:'+req.params.id);
  const ids = JSON.parse((await kvGet('sb:moments'))||'[]');
  await kvSet('sb:moments',JSON.stringify(ids.filter(id=>id!==req.params.id)));
  io.emit('photos:changed');res.json({ok:true});
});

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
const hostElectionTimers = new Map();
const HOST_DISCONNECT_GRACE_MS = 12000;
const HOST_ELECTION_TIMEOUT_MS = 20000;
const HOST_ALONE_GRACE_MS = 10 * 60 * 1000; // host switched apps or locked phone before anyone joined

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

function clearRoomTimers(roomId) {
  if (hostGraceTimers.has(roomId)) {
    clearTimeout(hostGraceTimers.get(roomId));
    hostGraceTimers.delete(roomId);
  }
  if (hostElectionTimers.has(roomId)) {
    clearTimeout(hostElectionTimers.get(roomId));
    hostElectionTimers.delete(roomId);
  }
}

function sendPendingTrack(room) {
  if (!room.pendingHostLoad) return;
  room.pendingHostLoad = false;
  io.to(room.hostSocketId).emit('player:load', { track: room.nowPlaying, startPaused: false });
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
  clearRoomTimers(roomId);
  const room = rooms.get(roomId);
  if (!room) return;
  io.to(roomId).emit('room:closed', { reason: reason || 'The Host Device ended the party session.' });
  rooms.delete(roomId);
}

function promoteGuestToHost(roomId, room, targetSocketId, autoPromoted) {
  clearRoomTimers(roomId);
  room.election = null;
  const newHostInfo = room.participants.get(targetSocketId);
  if (!newHostInfo) return false;

  room.isPaused = true;
  room.hostSocketId = targetSocketId;
  room.hostUserId = newHostInfo.userId;

  io.to(roomId).emit('host:electionClosed', {
    roomId: room.roomId,
    newHostSocketId: targetSocketId,
    newHostName: newHostInfo.nickname
  });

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

function startHostElectionOrFailover(roomId, previousHostName) {
  const room = rooms.get(roomId);
  if (!room) return;

  const guests = getConnectedGuestsList(room);
  if (guests.length === 0) {
    closeRoomPermanently(roomId, 'Host Device disconnected.');
    return;
  }

  if (guests.length === 1) {
    promoteGuestToHost(roomId, room, guests[0].socketId, true);
    return;
  }

  const candidateIds = new Set(guests.map(g => g.socketId));
  room.election = {
    candidateIds,
    declinedIds: new Set()
  };

  for (const g of guests) {
    io.to(g.socketId).emit('host:electionPrompt', {
      roomId: room.roomId,
      previousHostName: previousHostName || 'The Host',
      timeoutSec: Math.round(HOST_ELECTION_TIMEOUT_MS / 1000)
    });
  }

  if (hostElectionTimers.has(roomId)) clearTimeout(hostElectionTimers.get(roomId));
  const timer = setTimeout(() => {
    hostElectionTimers.delete(roomId);
    const currentRoom = rooms.get(roomId);
    if (!currentRoom || !currentRoom.election) return;
    const availableGuests = getConnectedGuestsList(currentRoom);
    if (availableGuests.length === 0) {
      closeRoomPermanently(roomId, 'All participants left the room.');
    } else {
      const randomGuest = availableGuests[Math.floor(Math.random() * availableGuests.length)];
      promoteGuestToHost(roomId, currentRoom, randomGuest.socketId, true);
    }
  }, HOST_ELECTION_TIMEOUT_MS);

  hostElectionTimers.set(roomId, timer);
}

function handleParticipantDeparture(socket, roomId, immediateFailover) {
  const room = rooms.get(roomId);
  if (!room) return;

  if (socket.data.roomId === roomId) {
    socket.data.roomId = null;
  }
  socket.leave(roomId);

  if (room.hostSocketId === socket.id) {
    const oldInfo = room.participants.get(socket.id);
    const prevHostName = (oldInfo && oldInfo.nickname) || 'Host Device';
    room.participants.delete(socket.id);
    const remainingGuestsNow = getConnectedGuestsList(room);

    if (remainingGuestsNow.length === 0 && immediateFailover) {
      closeRoomPermanently(roomId, 'Host Device closed the room.');
      return;
    }

    if (immediateFailover) {
      room.hostSocketId = null;
      room.hostUserId = null;
      startHostElectionOrFailover(roomId, prevHostName);
      return;
    }

    if (hostGraceTimers.has(roomId)) clearTimeout(hostGraceTimers.get(roomId));
    const timer = setTimeout(() => {
      hostGraceTimers.delete(roomId);
      const currentRoom = rooms.get(roomId);
      if (currentRoom && currentRoom.hostSocketId === socket.id) {
        currentRoom.hostSocketId = null;
        currentRoom.hostUserId = null;
        startHostElectionOrFailover(roomId, prevHostName);
      }
    }, remainingGuestsNow.length === 0 ? HOST_ALONE_GRACE_MS : HOST_DISCONNECT_GRACE_MS);
    hostGraceTimers.set(roomId, timer);
  } else if (room.participants.has(socket.id)) {
    room.participants.delete(socket.id);

    if (room.election) {
      room.election.candidateIds.delete(socket.id);
      room.election.declinedIds.delete(socket.id);
      const remaining = getConnectedGuestsList(room);
      if (remaining.length === 0) {
        closeRoomPermanently(roomId, 'All participants left the room.');
        return;
      }
      if (remaining.length === 1) {
        promoteGuestToHost(roomId, room, remaining[0].socketId, true);
        return;
      }
    }

    broadcastRoomState(roomId);
  }
}

async function playNextFifo(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;

  room.lastAdvanceAt = Date.now();
  room.isPaused = false;
  room.nowPlaying = room.queue.length > 0 ? room.queue.shift() : null;
  if (room.nowPlaying) recordPlayedSong(room.nowPlaying);

  broadcastRoomState(roomId);
  io.emit('stats:update', getStatsSummary());

  // Host is away: remember to load this song when they come back
  room.pendingHostLoad = !room.participants.has(room.hostSocketId);
  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit('player:load', {
      track: room.nowPlaying,
      startPaused: false
    });
  }
}

app.get('/api/search', rateLimitMiddleware('search', 120, 60 * 1000), async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (!q) return res.json([]);
  try {
    recordSearchQueryAsync(q);
    const cacheKey = q.toLowerCase();
    const cached = searchCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < SEARCH_CACHE_TTL_MS) {
      const filtered = cached.data.filter(v => !statsData.blockedVideos.includes(v.youtubeId));
      return res.json(filtered);
    }

    const result = await yts(q.toLowerCase().includes('karaoke') ? q : q + ' karaoke');
    const candidates = result.videos
      .filter(v => YT_ID_REGEX.test(v.videoId) && !statsData.blockedVideos.includes(v.videoId))
      .slice(0, 14);

    const checks = await Promise.all(
      candidates.map(async (v) => ((await isEmbeddable(v.videoId)) ? v : null))
    );

    const playable = checks
      .filter(Boolean)
      .slice(0, 10)
      .map(v => ({
        youtubeId: v.videoId,
        title: String(v.title || '').slice(0, 150),
        duration: String(v.timestamp || '').slice(0, 20),
        thumbnail: String(v.thumbnail || '')
      }));

    if (searchCache.size >= MAX_SEARCH_CACHE) {
      const oldestKey = searchCache.keys().next().value;
      if (oldestKey) searchCache.delete(oldestKey);
    }
    searchCache.set(cacheKey, { data: playable, ts: Date.now() });

    res.json(playable);
  } catch (err) {
    res.status(500).json({ error: 'Search failed' });
  }
});

function isSocketInRoom(socket, roomId) {
  const room = rooms.get(roomId);
  if (!room) return null;
  if (socket.data.roomId !== roomId) return null;
  if (!room.participants.has(socket.id) && room.hostSocketId !== socket.id) return null;
  return room;
}

io.on('connection', (socket) => {
  const clientIp = extractClientIp(socket);

  // Clients can send anything: force an object payload and a real callback, and contain errors
  const rawOn = socket.on.bind(socket);
  socket.on = (event, handler) => rawOn(event, async (...args) => {
    const payload = args[0] && typeof args[0] === 'object' ? args[0] : {};
    const last = args[args.length - 1];
    try {
      await handler(payload, typeof last === 'function' ? last : undefined);
    } catch (err) {
      console.error('Socket event failed:', event, err.message);
    }
  });

  socket.on('visitor:register', async ({ visitorId } = {}) => {
    await recordVisitor(visitorId, socket, clientIp);
    const summary = getStatsSummary();
    io.emit('stats:update', summary);
    socket.emit('news:update', { news: summary.stageNews });
  });

  socket.on('stats:get', async () => {
    await loadStats();
    socket.emit('stats:update', getStatsSummary());
  });

  socket.on('video:blocked', async ({ roomId, youtubeId } = {}) => {
    if (!YT_ID_REGEX.test(youtubeId)) return;
    const room = rooms.get(roomId);
    if (!room || room.hostSocketId !== socket.id) return;

    await markVideoBlocked(youtubeId);
    io.emit('video:blocked', { youtubeId });
    if (room.nowPlaying && room.nowPlaying.youtubeId === youtubeId) {
      await playNextFifo(roomId);
    }
  });

  socket.on('disconnect', () => {
    for (const [roomId, room] of rooms.entries()) {
      if (room.hostSocketId === socket.id || room.participants.has(socket.id)) {
        handleParticipantDeparture(socket, roomId, false);
      }
    }
    io.emit('stats:update', getStatsSummary());
  });

  socket.on('room:leave', ({ roomId, immediate } = {}, cb) => {
    const code = String(roomId || socket.data.roomId || '').toUpperCase().trim();
    if (code && rooms.has(code)) {
      handleParticipantDeparture(socket, code, Boolean(immediate));
    }
    if (cb) cb({ ok: true });
  });

  socket.on('room:create', ({ userId, nickname } = {}, cb) => {
    const cleanUserId = String(userId || socket.id).trim().slice(0, 64);
    const cleanNick = String(nickname || 'Host Device').trim().slice(0, 32) || 'Host Device';

    if (socket.data.roomId && rooms.has(socket.data.roomId)) {
      const prevRoom = rooms.get(socket.data.roomId);
      if (prevRoom && prevRoom.hostUserId !== cleanUserId) {
        handleParticipantDeparture(socket, socket.data.roomId, true);
      }
    }

    for (const [existingId, existingRoom] of rooms.entries()) {
      if (existingRoom.hostUserId === cleanUserId) {
        clearRoomTimers(existingId);
        existingRoom.election = null;
        existingRoom.participants.delete(existingRoom.hostSocketId);
        existingRoom.hostSocketId = socket.id;
        existingRoom.participants.set(socket.id, {
          userId: cleanUserId,
          nickname: cleanNick
        });
        socket.data.roomId = existingId;
        socket.join(existingId);
        if (cb) cb({ roomId: existingId, reclaimed: true });
        broadcastRoomState(existingId);
        sendPendingTrack(existingRoom);
        return;
      }
    }

    const roomId = generateRoomCode();
    const participants = new Map();
    participants.set(socket.id, { userId: cleanUserId, nickname: cleanNick });
    rooms.set(roomId, {
      roomId,
      hostSocketId: socket.id,
      hostUserId: cleanUserId,
      participants,
      nowPlaying: null,
      isPaused: false,
      queue: [],
      lastAdvanceAt: 0,
      election: null
    });
    socket.data.roomId = roomId;
    socket.join(roomId);
    if (cb) cb({ roomId });
    broadcastRoomState(roomId);
  });

  socket.on('room:reclaimHost', ({ roomId, userId } = {}, cb) => {
    const code = String(roomId || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return cb && cb({ error: 'Room not found' });
    if (room.hostUserId !== userId) return cb && cb({ error: 'Not authorized as Host' });

    clearRoomTimers(code);
    room.election = null;
    const oldInfo = room.participants.get(room.hostSocketId);
    room.participants.delete(room.hostSocketId);
    room.hostSocketId = socket.id;
    room.participants.set(socket.id, {
      userId,
      nickname: (oldInfo && oldInfo.nickname) || 'Host Device'
    });
    socket.data.roomId = code;
    socket.join(code);
    broadcastRoomState(code);
    sendPendingTrack(room);
    if (cb) cb({ ok: true, roomId: code });
  });

  socket.on('room:refresh', ({ roomId } = {}, cb) => {
    const room = rooms.get(roomId);
    if (!room) return cb && cb({ error: 'Room not found' });
    if (room.hostSocketId === socket.id) {
      socket.data.roomId = roomId;
      socket.join(roomId);
      broadcastRoomState(roomId);
      if (cb) cb({ roomId });
    }
  });

  socket.on('room:join', ({ roomId, userId, nickname } = {}, cb) => {
    const code = String(roomId || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return cb && cb({ error: 'Room not found or already closed.' });

    if (socket.data.roomId && socket.data.roomId !== code && rooms.has(socket.data.roomId)) {
      handleParticipantDeparture(socket, socket.data.roomId, true);
    }

    const cleanUserId = String(userId || socket.id).trim().slice(0, 64);
    const cleanNick = String(nickname || 'Guest').trim().slice(0, 32) || 'Guest';

    for (const [oldSockId, info] of room.participants.entries()) {
      if (info.userId === cleanUserId && oldSockId !== socket.id && oldSockId !== room.hostSocketId) {
        room.participants.delete(oldSockId);
      }
    }

    socket.data.roomId = code;
    socket.join(code);
    room.participants.set(socket.id, {
      userId: cleanUserId,
      nickname: cleanNick
    });

    if (!room.hostSocketId) {
      const guests = getConnectedGuestsList(room);
      if (guests.length === 1) {
        promoteGuestToHost(code, room, socket.id, true);
      }
    }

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

  socket.on('host:electionResponse', ({ roomId, accept } = {}, cb) => {
    const code = String(roomId || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room || !room.election) return cb && cb({ error: 'No active host election.' });
    if (!room.participants.has(socket.id)) return cb && cb({ error: 'Not a room participant.' });

    if (accept) {
      promoteGuestToHost(code, room, socket.id, false);
      if (cb) cb({ ok: true, becameHost: true });
      return;
    }

    room.election.declinedIds.add(socket.id);
    const remainingCandidates = getConnectedGuestsList(room).filter(
      g => !room.election.declinedIds.has(g.socketId)
    );

    if (remainingCandidates.length === 0) {
      const allGuests = getConnectedGuestsList(room);
      if (allGuests.length === 0) {
        closeRoomPermanently(code, 'All participants left the room.');
      } else {
        const chosen = allGuests[Math.floor(Math.random() * allGuests.length)];
        promoteGuestToHost(code, room, chosen.socketId, true);
      }
    } else if (remainingCandidates.length === 1) {
      promoteGuestToHost(code, room, remainingCandidates[0].socketId, true);
    }

    if (cb) cb({ ok: true, becameHost: false });
  });

  socket.on('room:transferHost', ({ roomId, targetSocketId } = {}, cb) => {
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

  socket.on('queue:add', async ({ roomId, song } = {}) => {
    const room = isSocketInRoom(socket, roomId);
    if (!room || !song || !YT_ID_REGEX.test(song.youtubeId)) return;

    await loadStats();
    if (statsData.blockedVideos.includes(song.youtubeId)) return;
    if (room.nowPlaying && room.nowPlaying.youtubeId === song.youtubeId) return;
    if (room.queue.some(item => item.youtubeId === song.youtubeId)) return;

    const participant = room.participants.get(socket.id);
    const cleanSong = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      youtubeId: song.youtubeId,
      title: String(song.title || 'Karaoke Track').trim().slice(0, 150),
      userId: (participant && participant.userId) || String(song.userId || socket.id).slice(0, 64),
      nickname: (participant && participant.nickname) || String(song.nickname || 'Guest').trim().slice(0, 32) || 'Guest'
    };

    room.queue.push(cleanSong);
    if (!room.nowPlaying) await playNextFifo(roomId);
    else broadcastRoomState(roomId);
  });

  socket.on('queue:remove', ({ roomId, itemId, userId } = {}) => {
    const room = isSocketInRoom(socket, roomId);
    if (!room) return;
    const isHost = room.hostSocketId === socket.id;
    const participant = room.participants.get(socket.id);
    const effectiveUserId = (participant && participant.userId) || userId;
    room.queue = room.queue.filter(i => {
      if (i.id !== itemId) return true;
      return !(isHost || i.userId === effectiveUserId);
    });
    broadcastRoomState(roomId);
  });

  socket.on('player:ended', async ({ roomId, endedTrackId } = {}) => {
    const room = rooms.get(roomId);
    if (!room || room.hostSocketId !== socket.id) return;
    if (Date.now() - (room.lastAdvanceAt || 0) < 2000) return;
    if (endedTrackId && room.nowPlaying && room.nowPlaying.id !== endedTrackId) return;
    await playNextFifo(roomId);
  });

  socket.on('player:command', async ({ roomId, action } = {}) => {
    const room = isSocketInRoom(socket, roomId);
    if (!room) return;
    if (action === 'skip') {
      await playNextFifo(roomId);
    } else if (action === 'reload') {
      if (room.hostSocketId) io.to(room.hostSocketId).emit('player:command', { action: 'reload' });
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

  socket.on('party:reaction', ({ roomId, emoji } = {}) => {
    const room = isSocketInRoom(socket, roomId);
    const cleanEmoji = String(emoji || '').trim().slice(0, 8);
    if (room && room.hostSocketId && cleanEmoji) {
      io.to(room.hostSocketId).emit('party:reaction', { emoji: cleanEmoji });
    }
  });

  socket.on('party:sfx', ({ roomId, sfx } = {}) => {
    const room = isSocketInRoom(socket, roomId);
    const allowedSfx = new Set(['drumroll', 'airhorn', 'cheer', 'ding']);
    if (room && room.hostSocketId && allowedSfx.has(sfx)) {
      io.to(room.hostSocketId).emit('party:sfx', { sfx });
    }
  });
});

// --- RENDER KEEP-ALIVE SELF-PING ---
function startKeepAlive() {
  const selfUrl = (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || 'https://singbarkada.online').trim().replace(/\/+$/, '');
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
