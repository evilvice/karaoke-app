const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Server } = require('socket.io');
const cors = require('cors');
const yts = require('yt-search');

const app = express();
app.use(cors());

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
        console.log('Loaded stats from Upstash Redis');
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

const HTML_LINES = [
  '<!DOCTYPE html>',
  '<html lang="en">',
  '<head>',
  '  <meta charset="UTF-8" />',
  '  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />',
  '  <title>Neon Party Karaoke</title>',
  '  <script src="/socket.io/socket.io.js"></script>',
  '  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>',
  '  <script src="https://www.youtube.com/iframe_api"></script>',
  '  <style>',
  '    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }',
  '    html, body { margin: 0; padding: 0; width: 100%; min-height: 100dvh; color: #f8fafc; overflow-x: hidden; background: radial-gradient(circle at 50% 0%, #2b0948 0%, #090617 55%, #040610 100%); }',
  '    .hidden { display: none !important; }',
  '    .app-wrap { position: relative; z-index: 1; width: 100%; min-height: 100dvh; display: flex; flex-direction: column; }',
  '    .stage-lights { position: fixed; inset: 0; pointer-events: none; overflow: hidden; z-index: 0; }',
  '    .beam { position: absolute; top: -20%; width: 220px; height: 150%; transform-origin: top center; filter: blur(28px); opacity: 0.32; }',
  '    .beam-1 { left: 15%; background: linear-gradient(180deg, #ff007f, transparent 80%); animation: sweepLeft 5s ease-in-out infinite alternate; }',
  '    .beam-2 { right: 15%; background: linear-gradient(180deg, #00f0ff, transparent 80%); animation: sweepRight 6s ease-in-out infinite alternate; }',
  '    .beam-3 { left: 45%; background: linear-gradient(180deg, #a855f7, transparent 80%); animation: sweepCenter 7s ease-in-out infinite alternate; }',
  '    @keyframes sweepLeft { 0% { transform: rotate(-28deg); } 100% { transform: rotate(22deg); } }',
  '    @keyframes sweepRight { 0% { transform: rotate(28deg); } 100% { transform: rotate(-22deg); } }',
  '    @keyframes sweepCenter { 0% { transform: rotate(-18deg); } 100% { transform: rotate(18deg); } }',
  '    .top-nav { position: relative; z-index: 50; display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; background: rgba(12, 10, 34, 0.9); backdrop-filter: blur(12px); border-bottom: 1px solid rgba(255, 0, 127, 0.35); }',
  '    .brand { font-weight: 900; font-size: clamp(1rem, 2.8vw, 1.3rem); letter-spacing: 0.5px; background: linear-gradient(90deg, #ff007f, #00f0ff); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }',
  '    .menu-toggle { background: rgba(255,255,255,0.1); border: 1px solid rgba(0, 240, 255, 0.4); color: #fff; font-size: 1.35rem; line-height: 1; padding: 7px 12px; border-radius: 10px; cursor: pointer; }',
  '    .nav-drawer { position: absolute; top: 100%; right: 12px; width: min(280px, 90vw); background: rgba(16, 13, 44, 0.97); backdrop-filter: blur(16px); border: 1px solid rgba(255, 0, 127, 0.5); border-radius: 14px; padding: 10px; box-shadow: 0 14px 34px rgba(0,0,0,0.65); display: flex; flex-direction: column; gap: 6px; z-index: 60; }',
  '    .drawer-item { width: 100%; text-align: left; background: rgba(255,255,255,0.06); color: #f8fafc; border: 1px solid transparent; padding: 11px 14px; border-radius: 10px; font-weight: 700; font-size: 0.9rem; cursor: pointer; display: flex; align-items: center; justify-content: space-between; }',
  '    .drawer-item.active { background: linear-gradient(90deg, #ff007f, #7000ff); border-color: #ff4da6; }',
  '    .btn { background: linear-gradient(90deg, #ff007f, #7928ca); color: #fff; border: none; padding: 9px 13px; border-radius: 10px; font-weight: 700; font-size: 0.85rem; cursor: pointer; white-space: nowrap; }',
  '    .btn:active { transform: scale(0.97); }',
  '    .btn-cyan { background: linear-gradient(90deg, #00c6ff, #0072ff); }',
  '    .btn-dark { background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.2); }',
  '    .btn-danger { background: linear-gradient(90deg, #ef4444, #b91c1c); }',
  '    .card { background: rgba(20, 18, 48, 0.85); backdrop-filter: blur(10px); border: 1px solid rgba(0, 240, 255, 0.22); padding: 14px; border-radius: 16px; margin-bottom: 12px; width: 100%; }',
  '    input { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(0, 240, 255, 0.35); background: rgba(9, 13, 28, 0.92); color: #fff; font-size: 0.95rem; min-width: 0; outline: none; }',
  '    #host-view { display: flex; flex-direction: column; flex: 1; gap: 12px; padding: 12px; }',
  '    .stage-column { display: flex; flex-direction: column; gap: 8px; flex: 1; min-width: 0; }',
  '    #stage { position: relative; background: #05030e; border-radius: 16px; border: 2px solid rgba(255, 0, 127, 0.45); display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; width: 100%; aspect-ratio: 16 / 9; flex-shrink: 0; }',
  '    #yt-player-container { position: relative; width: 100%; height: 100%; }',
  '    #yt-player { width: 100%; height: 100%; pointer-events: none; }',
  '    .video-click-shield { position: absolute; inset: 0; z-index: 12; background: transparent; cursor: default; }',
  '    #plain-queue-overlay { position: absolute; top: 8px; left: 10px; right: 10px; z-index: 22; pointer-events: none; text-align: center; }',
  '    .pq-line { font-size: clamp(0.75rem, 2vw, 0.95rem); font-weight: 800; color: #fff; text-shadow: 0 2px 6px #000, 0 0 12px #ff007f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; letter-spacing: 0.3px; }',
  '    .pq-sub { font-size: clamp(0.68rem, 1.7vw, 0.82rem); font-weight: 700; color: #00f0ff; text-shadow: 0 2px 6px #000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }',
  '    .below-stage-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }',
  '    #host-sidebar { display: flex; flex-direction: column; flex: 1; min-width: 0; }',
  '    @media (min-width: 820px) {',
  '      #host-view { display: grid; grid-template-columns: minmax(0, 1fr) 340px; height: calc(100dvh - 54px); gap: 14px; padding: 14px; overflow: hidden; }',
  '      #stage { aspect-ratio: auto; height: calc(100% - 46px); }',
  '      #host-sidebar { height: 100%; overflow-y: auto; }',
  '    }',
  '    body.stage-fullscreen .top-nav, body.stage-fullscreen #host-sidebar { display: none !important; }',
  '    body.stage-fullscreen #host-view { display: block !important; padding: 0 !important; width: 100vw !important; height: 100dvh !important; }',
  '    body.stage-fullscreen .stage-column { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100dvh !important; z-index: 100 !important; background: #000 !important; gap: 0 !important; }',
  '    body.stage-fullscreen #stage { flex: 1 !important; width: 100% !important; height: calc(100% - 44px) !important; aspect-ratio: auto !important; border-radius: 0 !important; border: none !important; }',
  '    body.stage-fullscreen .below-stage-bar { height: 44px; padding: 4px 12px; background: rgba(10, 8, 26, 0.92); justify-content: center; }',
  '    @media (max-width: 900px) and (orientation: portrait) {',
  '      body.stage-fullscreen .stage-column {',
  '        width: 100dvh !important; height: 100vw !important;',
  '        transform: rotate(90deg); transform-origin: top left;',
  '        left: 100vw !important; top: 0 !important;',
  '      }',
  '    }',
  '    .party-stage-art { text-align: center; padding: 14px; max-width: 420px; }',
  '    .singer-svg { width: clamp(130px, 28vw, 210px); height: auto; filter: drop-shadow(0 0 16px rgba(255, 0, 127, 0.7)); }',
  '    #reaction-layer { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 20; }',
  '    .floater { position: absolute; bottom: 10px; font-size: clamp(1.8rem, 4vw, 3rem); animation: floatUp 2.6s ease-out forwards; }',
  '    @keyframes floatUp { 0% { transform: translateY(0) scale(0.7); opacity: 1; } 100% { transform: translateY(-280px) scale(1.35); opacity: 0; } }',
  '    .controls-row { display: flex; flex-wrap: wrap; gap: 6px; }',
  '    .controls-row .btn { flex: 1; min-width: 72px; }',
  '    .queue-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.1); }',
  '    .queue-row:last-child { border-bottom: none; }',
  '    .queue-text { flex: 1; min-width: 0; word-break: break-word; font-size: 0.88rem; }',
  '    .search-bar { display: flex; gap: 6px; margin-bottom: 10px; }',
  '    .result-item { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.1); }',
  '    .result-item img { width: 64px; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 6px; flex-shrink: 0; }',
  '    .result-info { flex: 1; min-width: 0; }',
  '    .result-title { font-size: 0.84rem; font-weight: 600; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }',
  '    .page-container { width: 100%; max-width: 680px; margin: 0 auto; padding: 14px; }',
  '    #qr-box { background: #fff; padding: 12px; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; margin: 10px 0; }',
  '    #qr-box img, #qr-box canvas { max-width: 175px; height: auto !important; }',
  '    .emoji-bar { display: flex; justify-content: space-between; gap: 6px; margin-top: 10px; }',
  '    .emoji-btn { flex: 1; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); border-radius: 10px; padding: 8px 0; font-size: 1.3rem; cursor: pointer; }',
  '    #qr-video { width: 100%; border-radius: 12px; background: #000; margin-top: 8px; max-height: 240px; object-fit: cover; }',
  '    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 10px; margin-top: 10px; }',
  '    .stat-box { background: rgba(12, 10, 32, 0.9); border: 1px solid rgba(255, 0, 127, 0.35); border-radius: 14px; padding: 14px; text-align: center; }',
  '    .stat-num { font-size: clamp(1.6rem, 4.5vw, 2.3rem); font-weight: 900; background: linear-gradient(90deg, #00f0ff, #ff007f); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }',
  '    .stat-label { font-size: 0.78rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.8px; margin-top: 4px; }',
  '  </style>',
  '</head>',
  '<body>',
  '  <div class="stage-lights"><div class="beam beam-1"></div><div class="beam beam-2"></div><div class="beam beam-3"></div></div>',
  '  <div class="app-wrap">',
  '    <nav class="top-nav">',
  '      <div class="brand">🎤 NEON PARTY KARAOKE</div>',
  '      <button id="menu-btn" class="menu-toggle" onclick="toggleDrawer()">☰</button>',
  '      <div id="nav-drawer" class="nav-drawer hidden">',
  '        <button id="nav-stage" class="drawer-item active" onclick="navigateTo(\'stage\')"><span>🎉 Stage (Home)</span></button>',
  '        <button id="nav-qr" class="drawer-item" onclick="navigateTo(\'qr\')"><span>📱 QR & Manual Code</span></button>',
  '        <button id="nav-stats" class="drawer-item" onclick="navigateTo(\'stats\')"><span>🏆 Top Songs & Visitors</span><span style="color:#00f0ff;font-size:0.8rem;" id="nav-online">1 online</span></button>',
  '        <button id="nav-howto" class="drawer-item" onclick="navigateTo(\'howto\')"><span>📖 How to Join</span></button>',
  '      </div>',
  '    </nav>',
  '    <div id="view-stage" style="display:flex;flex-direction:column;flex:1;">',
  '      <div id="host-view" class="hidden">',
  '        <div class="stage-column">',
  '          <div id="stage">',
  '            <div id="reaction-layer"></div>',
  '            <div id="plain-queue-overlay" class="hidden">',
  '              <div id="pq-next-1" class="pq-line"></div>',
  '              <div id="pq-next-2" class="pq-sub"></div>',
  '            </div>',
  '            <div id="party-welcome-art" class="party-stage-art">',
  '              <svg class="singer-svg" viewBox="0 0 240 160" fill="none" xmlns="http://www.w3.org/2000/svg">',
  '                <ellipse cx="120" cy="146" rx="105" ry="12" fill="url(#stageGlow)" />',
  '                <circle cx="85" cy="52" r="16" fill="#ff007f" />',
  '                <path d="M60 135 C60 95, 110 95, 110 135 Z" fill="#ff007f" />',
  '                <line x1="108" y1="62" x2="124" y2="138" stroke="#00f0ff" stroke-width="4" stroke-linecap="round" />',
  '                <circle cx="107" cy="60" r="6" fill="#fff" />',
  '                <circle cx="155" cy="58" r="15" fill="#00f0ff" />',
  '                <path d="M132 135 C132 98, 178 98, 178 135 Z" fill="#7928ca" />',
  '                <path d="M40 28 L46 38 L56 40 L48 48 L50 58 L40 52 L30 58 L32 48 L24 40 L34 38 Z" fill="#fde047" />',
  '                <path d="M198 22 L203 30 L212 32 L205 38 L207 47 L198 42 L189 47 L191 38 L184 32 L193 30 Z" fill="#00f0ff" />',
  '                <defs><radialGradient id="stageGlow"><stop offset="0%" stop-color="#ff007f" stop-opacity="0.9"/><stop offset="100%" stop-color="#00f0ff" stop-opacity="0"/></radialGradient></defs>',
  '              </svg>',
  '              <div id="idle-message" style="color:#e2e8f0;font-size:0.9rem;margin:6px 0 12px;font-weight:600;">Ready to light up the party stage!</div>',
  '              <button id="start-host-btn" class="btn" style="font-size:1.05rem;padding:13px 24px;">✨ Start Host Device</button>',
  '            </div>',
  '            <div id="yt-player-container" class="hidden">',
  '              <div id="yt-player"></div>',
  '              <div class="video-click-shield"></div>',
  '            </div>',
  '          </div>',
  '          <div class="below-stage-bar">',
  '            <div id="host-now-playing" style="font-size:0.85rem;color:#38bdf8;font-weight:700;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Host Device Idle</div>',
  '            <button id="fs-btn" class="btn btn-cyan" onclick="toggleFullscreen()">⛶ Fullscreen</button>',
  '          </div>',
  '        </div>',
  '        <div id="host-sidebar">',
  '          <div class="card">',
  '            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">',
  '              <span style="font-size:0.78rem;color:#00f0ff;font-weight:800;">HOST DEVICE CONTROLS</span>',
  '              <span id="host-mini-code" style="font-size:0.85rem;font-weight:900;color:#ff4da6;letter-spacing:2px;">------</span>',
  '            </div>',
  '            <div class="controls-row">',
  '              <button class="btn btn-cyan" onclick="hostCmd(\'resume\')">▶ Play</button>',
  '              <button class="btn btn-cyan" onclick="hostCmd(\'pause\')">⏸ Pause</button>',
  '              <button class="btn btn-danger" onclick="hostCmd(\'skip\')">⏭ Skip</button>',
  '            </div>',
  '          </div>',
  '          <div class="card">',
  '            <h4 style="margin:0 0 8px;color:#00f0ff;">🔍 Search & Reserve (Host Device)</h4>',
  '            <form id="host-search-form" class="search-bar">',
  '              <input type="text" id="host-search-input" placeholder="Search karaoke song..." />',
  '              <button type="submit" class="btn">Search</button>',
  '            </form>',
  '            <div id="host-search-results"></div>',
  '          </div>',
  '          <div class="card" style="flex:1;">',
  '            <h4 style="margin:0 0 8px;color:#ff4da6;">🔥 Reserved Lineup (FIFO)</h4>',
  '            <div id="host-queue-list"></div>',
  '          </div>',
  '        </div>',
  '      </div>',
  '      <div id="mobile-view" class="hidden">',
  '        <div id="join-box" class="card">',
  '          <h3 style="margin-top:0;color:#ff4da6;">🎤 Join Host Device Party</h3>',
  '          <label style="font-size:0.8rem;color:#94a3b8;">Your Singer Name</label>',
  '          <input type="text" id="nickname-input" placeholder="Enter your name..." style="margin:4px 0 10px;" />',
  '          <label style="font-size:0.8rem;color:#94a3b8;">6-Character Room Code (Manual Entry)</label>',
  '          <input type="text" id="manual-code-input" maxlength="6" placeholder="e.g. K9X4M2" style="margin:4px 0 10px;text-transform:uppercase;letter-spacing:3px;font-weight:800;" />',
  '          <div style="display:flex;gap:8px;flex-wrap:wrap;">',
  '            <button id="join-btn" class="btn" style="flex:1;">Join Room</button>',
  '            <button class="btn btn-cyan" type="button" onclick="startQrScanner()">📷 Scan QR</button>',
  '          </div>',
  '          <div id="rejoin-old-wrap" class="hidden" style="margin-top:10px;">',
  '            <button id="rejoin-old-btn" class="btn btn-dark" style="width:100%;"></button>',
  '          </div>',
  '          <div id="scanner-wrap" class="hidden" style="margin-top:10px;">',
  '            <video id="qr-video" playsinline></video>',
  '            <button class="btn btn-danger" style="width:100%;margin-top:6px;" onclick="stopQrScanner()">Close Camera</button>',
  '          </div>',
  '        </div>',
  '        <div id="remote-box" class="hidden">',
  '          <div class="card">',
  '            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">',
  '              <span style="font-size:0.8rem;color:#00f0ff;font-weight:700;">ROOM: <span id="mob-room-code"></span></span>',
  '              <button class="btn btn-dark" style="padding:5px 10px;font-size:0.75rem;" onclick="switchRoomPrompt()">Switch / Re-scan Code</button>',
  '            </div>',
  '            <div id="mob-now-playing" style="font-weight:700;margin:6px 0 10px;word-break:break-word;">Idle</div>',
  '            <div class="controls-row">',
  '              <button class="btn btn-cyan" onclick="sendCmd(\'resume\')">▶ Play</button>',
  '              <button class="btn btn-cyan" onclick="sendCmd(\'pause\')">⏸ Pause</button>',
  '              <button class="btn btn-danger" onclick="sendCmd(\'skip\')">⏭ Skip</button>',
  '            </div>',
  '            <div class="emoji-bar">',
  '              <button class="emoji-btn" onclick="sendReaction(\'🔥\')">🔥</button>',
  '              <button class="emoji-btn" onclick="sendReaction(\'👏\')">👏</button>',
  '              <button class="emoji-btn" onclick="sendReaction(\'🎤\')">🎤</button>',
  '              <button class="emoji-btn" onclick="sendReaction(\'❤️\')">❤️</button>',
  '              <button class="emoji-btn" onclick="sendReaction(\'🎉\')">🎉</button>',
  '            </div>',
  '          </div>',
  '          <div class="card">',
  '            <h4 style="margin:0 0 8px;color:#00f0ff;">Search & Reserve Songs</h4>',
  '            <form id="search-form" class="search-bar"><input type="text" id="search-input" placeholder="Song title or artist..." /><button type="submit" class="btn">Search</button></form>',
  '            <div id="search-results"></div>',
  '          </div>',
  '          <div class="card"><h4 style="margin:0 0 8px;color:#ff4da6;">Reserved Lineup (FIFO)</h4><div id="mob-queue-list"></div></div>',
  '        </div>',
  '      </div>',
  '    </div>',
  '    <div id="view-qr" class="page-container hidden">',
  '      <div class="card" style="text-align:center;">',
  '        <h3 style="margin-top:0;color:#00f0ff;">📱 Scan QR or Enter Manual Code</h3>',
  '        <p style="color:#cbd5e1;font-size:0.88rem;">Share this QR code or 6-character manual code so guests can reserve songs on the Host Device.</p>',
  '        <div style="font-size:0.75rem;color:#94a3b8;letter-spacing:1px;">MANUAL ROOM CODE</div>',
  '        <div id="qr-tab-code" style="font-size:2.2rem;font-weight:900;letter-spacing:5px;color:#ff4da6;margin:4px 0;">------</div>',
  '        <div id="qr-box"></div>',
  '        <div style="margin-top:10px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">',
  '          <button id="refresh-qr-btn" class="btn btn-cyan" onclick="refreshHostQr()">🔄 Refresh QR (Keep Songs & Guests)</button>',
  '          <button class="btn btn-dark" onclick="navigateTo(\'stage\')">Back to Stage</button>',
  '        </div>',
  '      </div>',
  '    </div>',
  '    <div id="view-stats" class="page-container hidden">',
  '      <div class="card">',
  '        <h3 style="margin-top:0;color:#00f0ff;">📊 Party Visitor Counter</h3>',
  '        <div class="stats-grid">',
  '          <div class="stat-box"><div class="stat-num" id="stat-daily">0</div><div class="stat-label">Daily Visitors</div></div>',
  '          <div class="stat-box"><div class="stat-num" id="stat-weekly">0</div><div class="stat-label">Weekly Visitors</div></div>',
  '          <div class="stat-box"><div class="stat-num" id="stat-monthly">0</div><div class="stat-label">Monthly Visitors</div></div>',
  '          <div class="stat-box"><div class="stat-num" id="stat-online">1</div><div class="stat-label">Online Now</div></div>',
  '        </div>',
  '      </div>',
  '      <div class="card">',
  '        <h3 style="margin-top:0;color:#ff4da6;">🏆 Top Sung Songs</h3>',
  '        <div id="top-songs-list"><small style="color:#94a3b8;">No songs played yet</small></div>',
  '      </div>',
  '    </div>',
  '    <div id="view-howto" class="page-container hidden">',
  '      <div class="card">',
  '        <h3 style="margin-top:0;color:#00f0ff;">📖 How to Scan QR & Join</h3>',
  '        <ol style="padding-left:20px;line-height:1.7;color:#e2e8f0;font-size:0.92rem;">',
  '          <li><strong>Start the Host Device:</strong> On the Stage screen, tap <em>Start Host Device</em> to activate your 6-character Room Code and QR code.</li>',
  '          <li><strong>Open the QR Menu:</strong> Tap the <strong>☰</strong> menu icon in the top-right corner and select <strong>QR & Manual Code</strong> to show the scannable QR code on screen.</li>',
  '          <li><strong>Join from Any Phone:</strong> Scan the QR code with your phone camera—or open this link, tap <strong>☰ → QR & Manual Code</strong> (or open with <code>?mode=join</code>), type the <strong>6-character code</strong>, and tap <em>Join Room</em>.</li>',
  '          <li><strong>Reserve & Control:</strong> Tap <em>+ Reserve</em> to add songs to the First-In, First-Out lineup, or use Play, Pause, and Skip from either the Host Device or guest phone.</li>',
  '        </ol>',
  '        <button class="btn" style="width:100%;margin-top:8px;" onclick="navigateTo(\'stage\')">🎉 Back to Stage</button>',
  '      </div>',
  '    </div>',
  '  </div>',
  '  <script>',
  '    const socket = io();',
  '    const params = new URLSearchParams(window.location.search);',
  '    const roomParam = (params.get("room") || "").toUpperCase().trim();',
  '    const modeParam = params.get("mode");',
  '    let userId = localStorage.getItem("k_uid") || ("u_" + Math.random().toString(36).slice(2, 10));',
  '    localStorage.setItem("k_uid", userId);',
  '    let nickname = localStorage.getItem("k_nick") || "";',
  '    let savedLastRoom = localStorage.getItem("k_last_room") || "";',
  '    let activeRoomId = null;',
  '    let isHostDevice = !(roomParam || modeParam === "join");',
  '    let joined = false;',
  '    let ytPlayer = null;',
  '    let currentTrackId = null;',
  '    let isLoadingTrack = false;',
  '    let searchCache = [];',
  '    let hostSearchCache = [];',
  '    let qrStream = null;',
  '    socket.emit("visitor:register", { visitorId: userId });',
  '    socket.on("stats:update", function(s) {',
  '      document.getElementById("stat-daily").textContent = s.daily;',
  '      document.getElementById("stat-weekly").textContent = s.weekly;',
  '      document.getElementById("stat-monthly").textContent = s.monthly;',
  '      document.getElementById("stat-online").textContent = s.online;',
  '      document.getElementById("nav-online").textContent = s.online + " online";',
  '      const topDiv = document.getElementById("top-songs-list");',
  '      topDiv.innerHTML = (s.topSongs && s.topSongs.length)',
  '        ? s.topSongs.map(function(item, idx) { return "<div class=\\"queue-row\\"><div class=\\"queue-text\\"><strong>#" + (idx + 1) + " " + item.title + "</strong></div><span style=\\"color:#00f0ff;font-weight:800;white-space:nowrap;\\">" + item.count + "x sung</span></div>"; }).join("")',
  '        : "<small style=\\"color:#94a3b8;\\">No songs played yet</small>";',
  '    });',
  '    function toggleDrawer(forceState) {',
  '      const drawer = document.getElementById("nav-drawer");',
  '      if (typeof forceState === "boolean") drawer.classList.toggle("hidden", !forceState);',
  '      else drawer.classList.toggle("hidden");',
  '    }',
  '    document.addEventListener("click", function(e) {',
  '      const nav = document.querySelector(".top-nav");',
  '      if (nav && !nav.contains(e.target)) toggleDrawer(false);',
  '    });',
  '    function navigateTo(viewName) {',
  '      toggleDrawer(false);',
  '      ["stage", "qr", "stats", "howto"].forEach(function(v) {',
  '        document.getElementById("view-" + v).classList.toggle("hidden", v !== viewName);',
  '        document.getElementById("nav-" + v).classList.toggle("active", v === viewName);',
  '      });',
  '      if (viewName === "stats") socket.emit("stats:get");',
  '      if (viewName === "qr" && activeRoomId) renderQrGraphic(activeRoomId);',
  '    }',
  '    async function toggleFullscreen() {',
  '      const entering = !document.body.classList.contains("stage-fullscreen");',
  '      document.body.classList.toggle("stage-fullscreen", entering);',
  '      document.getElementById("fs-btn").textContent = entering ? "✕ Exit Fullscreen" : "⛶ Fullscreen";',
  '      const isMobileOrTablet = window.innerWidth <= 900 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);',
  '      if (entering) {',
  '        try {',
  '          if (document.documentElement.requestFullscreen && !document.fullscreenElement) {',
  '            await document.documentElement.requestFullscreen();',
  '          }',
  '          if (isMobileOrTablet && screen.orientation && screen.orientation.lock) {',
  '            await screen.orientation.lock("landscape");',
  '          }',
  '        } catch (e) {}',
  '      } else {',
  '        try {',
  '          if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();',
  '          if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen();',
  '        } catch (e) {}',
  '      }',
  '    }',
  '    if (isHostDevice) { initHostDevice(); } else { initJoinerDevice(roomParam); }',
  '    function spawnFloater(emoji) {',
  '      const layer = document.getElementById("reaction-layer");',
  '      if (!layer) return;',
  '      const el = document.createElement("div");',
  '      el.className = "floater";',
  '      el.textContent = emoji;',
  '      el.style.left = (10 + Math.random() * 75) + "%";',
  '      layer.appendChild(el);',
  '      setTimeout(function() { el.remove(); }, 2600);',
  '    }',
  '    function renderQrGraphic(code) {',
  '      document.getElementById("qr-tab-code").textContent = code;',
  '      document.getElementById("host-mini-code").textContent = code;',
  '      const box = document.getElementById("qr-box");',
  '      box.innerHTML = "";',
  '      const url = window.location.origin + "?room=" + code + "&t=" + Date.now();',
  '      new QRCode(box, { text: url, width: 170, height: 170 });',
  '    }',
  '    function refreshHostQr() {',
  '      if (!activeRoomId) return alert("Start the Host Device on the Stage tab first.");',
  '      socket.emit("room:refresh", { roomId: activeRoomId }, function(res) {',
  '        if (res && res.roomId) {',
  '          renderQrGraphic(res.roomId);',
  '          const btn = document.getElementById("refresh-qr-btn");',
  '          btn.textContent = "✅ Refreshed!";',
  '          setTimeout(function() { btn.textContent = "🔄 Refresh QR (Keep Songs & Guests)"; }, 1500);',
  '        }',
  '      });',
  '    }',
  '    function hostCmd(action) {',
  '      if (activeRoomId) socket.emit("player:command", { roomId: activeRoomId, action: action });',
  '    }',
  '    function initHostDevice() {',
  '      document.getElementById("host-view").classList.remove("hidden");',
  '      const savedHostRoom = sessionStorage.getItem("k_host_room");',
  '      document.getElementById("start-host-btn").onclick = function() {',
  '        this.classList.add("hidden");',
  '        document.getElementById("idle-message").textContent = "🎶 Waiting for songs — open ☰ menu for QR code or search below!";',
  '        document.getElementById("plain-queue-overlay").classList.remove("hidden");',
  '        ytPlayer = new YT.Player("yt-player", {',
  '          width: "100%", height: "100%",',
  '          playerVars: { autoplay: 1, controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1 },',
  '          events: {',
  '            onStateChange: function(e) {',
  '              if (e.data === YT.PlayerState.PLAYING) { isLoadingTrack = false; }',
  '              if (e.data === YT.PlayerState.ENDED && !isLoadingTrack && currentTrackId) {',
  '                socket.emit("player:ended", { roomId: activeRoomId, endedTrackId: currentTrackId });',
  '              }',
  '            },',
  '            onError: function() {',
  '              document.getElementById("host-now-playing").innerHTML = "<span style=\\"color:#f87171;\\">⚠️ Video blocked by YouTube — tap Skip!</span>";',
  '            }',
  '          }',
  '        });',
  '        socket.emit("room:create", { existingRoomId: savedHostRoom }, function(res) {',
  '          activeRoomId = res.roomId;',
  '          sessionStorage.setItem("k_host_room", activeRoomId);',
  '          renderQrGraphic(activeRoomId);',
  '        });',
  '      };',
  '      document.getElementById("host-search-form").onsubmit = async function(e) {',
  '        e.preventDefault();',
  '        if (!activeRoomId) return alert("Tap Start Host Device first!");',
  '        const q = document.getElementById("host-search-input").value.trim();',
  '        if (!q) return;',
  '        const div = document.getElementById("host-search-results");',
  '        div.innerHTML = "<small style=\\"color:#00f0ff;\\">Searching...</small>";',
  '        const res = await fetch("/api/search?q=" + encodeURIComponent(q));',
  '        hostSearchCache = await res.json();',
  '        div.innerHTML = hostSearchCache.map(function(v, idx) { return "<div class=\\"result-item\\"><img src=\\"" + v.thumbnail + "\\" /><div class=\\"result-info\\"><div class=\\"result-title\\">" + v.title + "</div><small style=\\"color:#94a3b8;\\">" + v.duration + "</small></div><button class=\\"btn\\" onclick=\\"hostReserveSong(" + idx + ", this)\\">+ Reserve</button></div>"; }).join("");',
  '      };',
  '      socket.on("player:load", function(track) {',
  '        const box = document.getElementById("yt-player-container");',
  '        const art = document.getElementById("party-welcome-art");',
  '        if (!track) {',
  '          currentTrackId = null; isLoadingTrack = false;',
  '          if (ytPlayer && ytPlayer.stopVideo) ytPlayer.stopVideo();',
  '          box.classList.add("hidden"); art.classList.remove("hidden");',
  '          document.getElementById("host-now-playing").textContent = "Host Device Idle";',
  '          return;',
  '        }',
  '        currentTrackId = track.id; isLoadingTrack = true;',
  '        setTimeout(function() { isLoadingTrack = false; }, 2500);',
  '        art.classList.add("hidden"); box.classList.remove("hidden");',
  '        document.getElementById("host-now-playing").textContent = "Now Singing: " + track.title + " (" + track.nickname + ")";',
  '        if (ytPlayer && ytPlayer.loadVideoById) ytPlayer.loadVideoById(track.youtubeId);',
  '      });',
  '      socket.on("player:command", function(d) {',
  '        if (!ytPlayer) return;',
  '        if (d.action === "pause") ytPlayer.pauseVideo();',
  '        if (d.action === "resume") ytPlayer.playVideo();',
  '      });',
  '      socket.on("party:reaction", function(d) { spawnFloater(d.emoji); });',
  '      socket.on("room:state", function(d) {',
  '        const line1 = document.getElementById("pq-next-1");',
  '        const line2 = document.getElementById("pq-next-2");',
  '        if (d.queue.length > 0) {',
  '          line1.textContent = "NEXT #1: " + d.queue[0].title + " — " + d.queue[0].nickname;',
  '          line2.textContent = d.queue.length > 1 ? ("#2: " + d.queue[1].title + (d.queue.length > 2 ? "  (+" + (d.queue.length - 2) + " more reserved)" : "")) : "";',
  '        } else {',
  '          line1.textContent = "";',
  '          line2.textContent = "";',
  '        }',
  '        document.getElementById("host-queue-list").innerHTML = d.queue.length',
  '          ? d.queue.map(function(item, i) { return "<div class=\\"queue-row\\"><div class=\\"queue-text\\"><strong>#" + (i+1) + " " + item.title + "</strong><br/><small style=\\"color:#00f0ff;\\">🎤 " + item.nickname + "</small></div></div>"; }).join("")',
  '          : "<small style=\\"color:#94a3b8;\\">No songs reserved</small>";',
  '      });',
  '    }',
  '    function hostReserveSong(idx, btn) {',
  '      const s = hostSearchCache[idx];',
  '      socket.emit("queue:add", { roomId: activeRoomId, song: { title: s.title, youtubeId: s.youtubeId, userId: userId, nickname: "Host Device" } });',
  '      btn.textContent = "Reserved!"; btn.disabled = true;',
  '      setTimeout(function() { btn.textContent = "+ Reserve"; btn.disabled = false; }, 1200);',
  '    }',
  '    function initJoinerDevice(prefillCode) {',
  '      document.getElementById("mobile-view").classList.remove("hidden");',
  '      document.getElementById("nickname-input").value = nickname;',
  '      document.getElementById("manual-code-input").value = prefillCode || savedLastRoom || "";',
  '      if (savedLastRoom && savedLastRoom !== prefillCode) {',
  '        const wrap = document.getElementById("rejoin-old-wrap");',
  '        const btn = document.getElementById("rejoin-old-btn");',
  '        wrap.classList.remove("hidden");',
  '        btn.textContent = "↩ Rejoin Previous Room (" + savedLastRoom + ")";',
  '        btn.onclick = function() { document.getElementById("manual-code-input").value = savedLastRoom; attemptJoin(); };',
  '      }',
  '      function attemptJoin() {',
  '        const val = document.getElementById("nickname-input").value.trim();',
  '        const code = document.getElementById("manual-code-input").value.toUpperCase().trim();',
  '        if (!val) return alert("Enter your singer name first.");',
  '        if (code.length !== 6) return alert("Enter the 6-character Room Code from the Host Device.");',
  '        nickname = val; localStorage.setItem("k_nick", nickname);',
  '        socket.emit("room:join", { roomId: code }, function(res) {',
  '          if (res.error) return alert("Room " + code + " not found or expired. Scan the latest QR code or enter the new 6-character code.");',
  '          activeRoomId = code; joined = true;',
  '          localStorage.setItem("k_last_room", code);',
  '          document.getElementById("mob-room-code").textContent = code;',
  '          document.getElementById("join-box").classList.add("hidden");',
  '          document.getElementById("remote-box").classList.remove("hidden");',
  '          stopQrScanner();',
  '          renderMobile(res);',
  '        });',
  '      }',
  '      document.getElementById("join-btn").onclick = attemptJoin;',
  '      socket.on("connect", function() {',
  '        socket.emit("visitor:register", { visitorId: userId });',
  '        if (joined && activeRoomId) {',
  '          socket.emit("room:join", { roomId: activeRoomId }, function(res) { if (!res.error) renderMobile(res); });',
  '        }',
  '      });',
  '      document.getElementById("search-form").onsubmit = async function(e) {',
  '        e.preventDefault();',
  '        const q = document.getElementById("search-input").value.trim();',
  '        if (!q) return;',
  '        const div = document.getElementById("search-results");',
  '        div.innerHTML = "<small style=\\"color:#00f0ff;\\">Searching...</small>";',
  '        const res = await fetch("/api/search?q=" + encodeURIComponent(q));',
  '        searchCache = await res.json();',
  '        div.innerHTML = searchCache.map(function(v, idx) { return "<div class=\\"result-item\\"><img src=\\"" + v.thumbnail + "\\" /><div class=\\"result-info\\"><div class=\\"result-title\\">" + v.title + "</div><small style=\\"color:#94a3b8;\\">" + v.duration + "</small></div><button class=\\"btn\\" onclick=\\"queueSong(" + idx + ", this)\\">+ Reserve</button></div>"; }).join("");',
  '      };',
  '      socket.on("room:state", renderMobile);',
  '    }',
  '    function switchRoomPrompt() {',
  '      joined = false;',
  '      document.getElementById("remote-box").classList.add("hidden");',
  '      document.getElementById("join-box").classList.remove("hidden");',
  '    }',
  '    async function startQrScanner() {',
  '      if (!("BarcodeDetector" in window)) {',
  '        return alert("Your browser does not support in-page camera QR scanning. Open your phone Camera app to scan the QR code, or enter the 6-character code manually.");',
  '      }',
  '      try {',
  '        qrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });',
  '        const video = document.getElementById("qr-video");',
  '        video.srcObject = qrStream; await video.play();',
  '        document.getElementById("scanner-wrap").classList.remove("hidden");',
  '        const detector = new BarcodeDetector({ formats: ["qr_code"] });',
  '        const scanLoop = async function() {',
  '          if (!qrStream) return;',
  '          try {',
  '            const codes = await detector.detect(video);',
  '            if (codes.length > 0) {',
  '              const raw = codes[0].rawValue;',
  '              const u = new URL(raw);',
  '              const r = (u.searchParams.get("room") || "").toUpperCase();',
  '              if (r.length === 6) { document.getElementById("manual-code-input").value = r; stopQrScanner(); }',
  '            }',
  '          } catch (e) {}',
  '          requestAnimationFrame(scanLoop);',
  '        };',
  '        scanLoop();',
  '      } catch (e) { alert("Camera permission denied. Please enter the 6-character code manually."); }',
  '    }',
  '    function stopQrScanner() {',
  '      if (qrStream) { qrStream.getTracks().forEach(function(t) { t.stop(); }); qrStream = null; }',
  '      document.getElementById("scanner-wrap").classList.add("hidden");',
  '    }',
  '    function queueSong(idx, btn) {',
  '      const s = searchCache[idx];',
  '      socket.emit("queue:add", { roomId: activeRoomId, song: { title: s.title, youtubeId: s.youtubeId, userId: userId, nickname: nickname } });',
  '      btn.textContent = "Reserved!"; btn.disabled = true;',
  '      setTimeout(function() { btn.textContent = "+ Reserve"; btn.disabled = false; }, 1200);',
  '    }',
  '    function removeItem(id) { socket.emit("queue:remove", { roomId: activeRoomId, itemId: id, userId: userId }); }',
  '    function sendCmd(action) { socket.emit("player:command", { roomId: activeRoomId, action: action }); }',
  '    function sendReaction(emoji) { socket.emit("party:reaction", { roomId: activeRoomId, emoji: emoji }); }',
  '    function renderMobile(d) {',
  '      document.getElementById("mob-now-playing").textContent = d.nowPlaying ? d.nowPlaying.title + " — " + d.nowPlaying.nickname : "Nothing playing";',
  '      document.getElementById("mob-queue-list").innerHTML = d.queue.length ? d.queue.map(function(item, i) { return "<div class=\\"queue-row\\"><div class=\\"queue-text\\"><strong>#" + (i+1) + " " + item.title + "</strong><br/><small style=\\"color:#00f0ff;\\">🎤 " + item.nickname + "</small></div>" + (item.userId === userId ? "<button class=\\"btn btn-danger\\" onclick=\\"removeItem(\'" + item.id + "\')\\">Remove</button>" : "") + "</div>"; }).join("") : "<small style=\\"color:#94a3b8;\\">No songs reserved</small>";',
  '    }',
  '  </script>',
  '</body>',
  '</html>'
].join('\n');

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

app.get('/', (req, res) => res.type('html').send(HTML_LINES));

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
