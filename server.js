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

// --- PERSISTENT STATS & TOP SONGS STORAGE ---
const STATS_FILE = path.join(__dirname, 'visitor-stats.json');
let statsData = { daily: {}, weekly: {}, monthly: {}, topSongs: {} };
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

function saveStats() {
  try { fs.writeFileSync(STATS_FILE, JSON.stringify(statsData)); } catch (e) {}
}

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
  '    html, body { margin: 0; padding: 0; width: 100%; min-height: 100dvh; color: #f8fafc; overflow-x: hidden; background: radial-gradient(circle at 15% 20%, #2a0845 0%, #090617 45%, #050814 100%); }',
  '    body::before { content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 0; background: radial-gradient(circle at 85% 15%, rgba(255,0,127,0.18), transparent 40%), radial-gradient(circle at 20% 85%, rgba(0,240,255,0.16), transparent 45%); }',
  '    .hidden { display: none !important; }',
  '    .app-wrap { position: relative; z-index: 1; width: 100%; min-height: 100dvh; display: flex; flex-direction: column; }',
  '',
  '    /* Top Navigation */',
  '    .top-nav { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 14px; background: rgba(15, 12, 41, 0.9); backdrop-filter: blur(12px); border-bottom: 1px solid rgba(255, 0, 127, 0.35); flex-wrap: wrap; }',
  '    .brand { font-weight: 900; font-size: clamp(0.95rem, 2.5vw, 1.25rem); letter-spacing: 0.5px; background: linear-gradient(90deg, #ff007f, #00f0ff); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }',
  '    .tab-group { display: flex; gap: 6px; flex-wrap: wrap; }',
  '    .tab-btn { background: rgba(255,255,255,0.08); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.15); padding: 7px 12px; border-radius: 999px; font-weight: 700; font-size: 0.8rem; cursor: pointer; }',
  '    .tab-btn.active { background: linear-gradient(90deg, #ff007f, #7000ff); color: #fff; border-color: #ff4da6; box-shadow: 0 0 12px rgba(255, 0, 127, 0.5); }',
  '',
  '    /* Buttons & Inputs */',
  '    .btn { background: linear-gradient(90deg, #ff007f, #7928ca); color: #fff; border: none; padding: 9px 13px; border-radius: 10px; font-weight: 700; font-size: 0.85rem; cursor: pointer; white-space: nowrap; }',
  '    .btn:active { transform: scale(0.97); }',
  '    .btn-cyan { background: linear-gradient(90deg, #00c6ff, #0072ff); }',
  '    .btn-dark { background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.2); }',
  '    .btn-danger { background: linear-gradient(90deg, #ef4444, #b91c1c); }',
  '    .card { background: rgba(20, 18, 48, 0.85); backdrop-filter: blur(10px); border: 1px solid rgba(0, 240, 255, 0.22); padding: 14px; border-radius: 16px; margin-bottom: 12px; width: 100%; }',
  '    input { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(0, 240, 255, 0.35); background: rgba(9, 13, 28, 0.92); color: #fff; font-size: 0.95rem; min-width: 0; outline: none; }',
  '    input:focus { border-color: #ff007f; }',
  '',
  '    /* TV Host Layout + Floating Queue Layer */',
  '    #tv-view { display: flex; flex-direction: column; flex: 1; gap: 12px; padding: 12px; }',
  '    #stage { position: relative; background: #000; border-radius: 16px; border: 2px solid rgba(255, 0, 127, 0.45); display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; width: 100%; aspect-ratio: 16 / 9; flex-shrink: 0; }',
  '    #yt-player-container { width: 100%; height: 100%; }',
  '    #tv-sidebar { display: flex; flex-direction: column; flex: 1; min-width: 0; }',
  '    #qr-box { background: #fff; padding: 8px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; margin: 6px 0; }',
  '    #qr-box img, #qr-box canvas { max-width: 125px; height: auto !important; }',
  '    @media (min-width: 820px) {',
  '      #tv-view { display: grid; grid-template-columns: minmax(0, 1fr) 340px; height: calc(100dvh - 54px); gap: 14px; padding: 14px; overflow: hidden; }',
  '      #stage { aspect-ratio: auto; height: 100%; }',
  '      #tv-sidebar { height: 100%; overflow-y: auto; }',
  '    }',
  '',
  '    /* Stage Floating Queue Overlay & Fullscreen Mode */',
  '    #stage-hud-controls { position: absolute; top: 10px; left: 10px; z-index: 25; display: flex; gap: 6px; flex-wrap: wrap; }',
  '    .hud-pill { background: rgba(9, 13, 28, 0.78); backdrop-filter: blur(8px); color: #fff; border: 1px solid rgba(0, 240, 255, 0.4); border-radius: 999px; padding: 6px 11px; font-size: 0.75rem; font-weight: 700; cursor: pointer; }',
  '    #floating-queue-layer { position: absolute; top: 10px; right: 10px; z-index: 24; width: clamp(190px, 32vw, 290px); max-height: 55%; overflow-y: auto; background: rgba(12, 10, 32, 0.78); backdrop-filter: blur(10px); border: 1px solid rgba(255, 0, 127, 0.45); border-radius: 12px; padding: 8px 10px; font-size: 0.78rem; pointer-events: auto; }',
  '    #floating-queue-layer h4 { margin: 0 0 6px; color: #ff4da6; font-size: 0.78rem; display: flex; justify-content: space-between; }',
  '    .fq-item { padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.1); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
  '    .fq-item:last-child { border-bottom: none; }',
  '',
  '    /* Fullscreen Stage Mode (Adapts to Small Mobile & TV Screens) */',
  '    body.stage-fullscreen .top-nav, body.stage-fullscreen #tv-sidebar { display: none !important; }',
  '    body.stage-fullscreen #tv-view { display: block !important; padding: 0 !important; height: 100dvh !important; width: 100vw !important; }',
  '    body.stage-fullscreen #stage { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100dvh !important; aspect-ratio: auto !important; border-radius: 0 !important; border: none !important; z-index: 100 !important; }',
  '    body.stage-fullscreen #floating-queue-layer { display: block !important; width: clamp(165px, 42vw, 310px); max-height: 36dvh; }',
  '',
  '    /* Floating Emoji Reactions */',
  '    #reaction-layer { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 20; }',
  '    .floater { position: absolute; bottom: 10px; font-size: clamp(1.8rem, 4vw, 3rem); animation: floatUp 2.6s ease-out forwards; }',
  '    @keyframes floatUp { 0% { transform: translateY(0) scale(0.7); opacity: 1; } 100% { transform: translateY(-280px) scale(1.35); opacity: 0; } }',
  '',
  '    /* Search & Queue Lists */',
  '    .queue-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.1); }',
  '    .queue-row:last-child { border-bottom: none; }',
  '    .queue-text { flex: 1; min-width: 0; word-break: break-word; font-size: 0.88rem; }',
  '    .search-bar { display: flex; gap: 6px; margin-bottom: 10px; }',
  '    .result-item { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.1); }',
  '    .result-item img { width: 64px; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 6px; flex-shrink: 0; }',
  '    .result-info { flex: 1; min-width: 0; }',
  '    .result-title { font-size: 0.84rem; font-weight: 600; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }',
  '',
  '    /* Mobile Remote & QR Scanner */',
  '    #mobile-view { width: 100%; max-width: 540px; margin: 0 auto; padding: 14px; }',
  '    .controls-row { display: flex; flex-wrap: wrap; gap: 6px; }',
  '    .controls-row .btn { flex: 1; min-width: 75px; }',
  '    .emoji-bar { display: flex; justify-content: space-between; gap: 6px; margin-top: 10px; }',
  '    .emoji-btn { flex: 1; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); border-radius: 10px; padding: 8px 0; font-size: 1.3rem; cursor: pointer; }',
  '    #qr-video { width: 100%; border-radius: 12px; background: #000; margin-top: 8px; max-height: 240px; object-fit: cover; }',
  '',
  '    /* Stats & Top Songs Tab */',
  '    #stats-view { width: 100%; max-width: 760px; margin: 0 auto; padding: 16px; }',
  '    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-top: 10px; }',
  '    .stat-box { background: rgba(12, 10, 32, 0.9); border: 1px solid rgba(255, 0, 127, 0.35); border-radius: 14px; padding: 14px; text-align: center; }',
  '    .stat-num { font-size: clamp(1.6rem, 4.5vw, 2.3rem); font-weight: 900; background: linear-gradient(90deg, #00f0ff, #ff007f); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }',
  '    .stat-label { font-size: 0.78rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.8px; margin-top: 4px; }',
  '',
  '    /* Tutorial Modal */',
  '    .modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.78); backdrop-filter: blur(6px); z-index: 200; display: flex; align-items: center; justify-content: center; padding: 16px; }',
  '    .modal-box { background: #141230; border: 1px solid #00f0ff; border-radius: 16px; max-width: 460px; width: 100%; padding: 20px; }',
  '  </style>',
  '</head>',
  '<body>',
  '  <div class="app-wrap">',
  '    <nav class="top-nav">',
  '      <div class="brand">🎤 NEON PARTY KARAOKE</div>',
  '      <div class="tab-group">',
  '        <button id="tab-main" class="tab-btn active" onclick="switchTab(\'main\')">🎉 Stage</button>',
  '        <button id="tab-stats" class="tab-btn" onclick="switchTab(\'stats\')">📊 Top Songs & Visitors (<span id="nav-online">1</span>)</button>',
  '        <button class="tab-btn" onclick="toggleTutorial(true)">❓ How to Join</button>',
  '      </div>',
  '    </nav>',
  '',
  '    <!-- TAB 1: STAGE & REMOTE -->',
  '    <div id="main-tab-content" style="display:flex;flex-direction:column;flex:1;">',
  '      <div id="tv-view" class="hidden">',
  '        <div id="stage">',
  '          <div id="reaction-layer"></div>',
  '          <div id="stage-hud-controls" class="hidden">',
  '            <button class="hud-pill" onclick="toggleFullscreen()">⛶ Fullscreen</button>',
  '            <button class="hud-pill" onclick="toggleFloatingQueue()">📋 Queue Layer</button>',
  '          </div>',
  '          <div id="floating-queue-layer" class="hidden">',
  '            <h4><span>🔥 UP NEXT</span><span id="fq-count">0</span></h4>',
  '            <div id="fq-list"><small style="color:#94a3b8;">Queue empty</small></div>',
  '          </div>',
  '          <button id="start-tv-btn" class="btn" style="font-size:1.15rem;padding:15px 26px;">✨ Start Party TV Host</button>',
  '          <div id="idle-screen" class="hidden" style="text-align:center;padding:20px;"><h2 style="margin:0 0 8px;color:#00f0ff;">🎶 Ready for Singers!</h2><p style="color:#cbd5e1;margin:0;font-size:0.9rem;">Scan the QR code, enter the 6-digit code, or search directly below.</p></div>',
  '          <div id="yt-player-container" class="hidden"><div id="yt-player"></div></div>',
  '        </div>',
  '',
  '        <div id="tv-sidebar">',
  '          <div class="card" style="text-align:center;">',
  '            <div style="font-size:0.75rem;color:#00f0ff;font-weight:700;letter-spacing:1px;">6-DIGIT PARTY ROOM CODE</div>',
  '            <div id="tv-room-code" style="font-size:1.85rem;font-weight:900;letter-spacing:4px;color:#ff4da6;">------</div>',
  '            <div id="qr-box"></div>',
  '            <div style="display:flex;gap:6px;justify-content:center;margin-top:6px;flex-wrap:wrap;">',
  '              <button id="refresh-qr-btn" class="btn btn-dark" onclick="refreshHostQr()">🔄 Refresh QR (Keep Songs)</button>',
  '              <button class="btn btn-danger" onclick="hostCmd(\'skip\')">⏭ Skip</button>',
  '            </div>',
  '            <div id="tv-now-playing" style="font-size:0.85rem;color:#38bdf8;margin-top:8px;word-break:break-word;"></div>',
  '          </div>',
  '',
  '          <!-- SOLO HOST SONG SEARCH -->',
  '          <div class="card">',
  '            <h4 style="margin:0 0 8px;color:#00f0ff;">🔍 Solo Host Song Search</h4>',
  '            <form id="host-search-form" class="search-bar">',
  '              <input type="text" id="host-search-input" placeholder="Search song on host..." />',
  '              <button type="submit" class="btn">Search</button>',
  '            </form>',
  '            <div id="host-search-results"></div>',
  '          </div>',
  '',
  '          <div class="card" style="flex:1;">',
  '            <h4 style="margin:0 0 8px;color:#ff4da6;">🔥 Reserved Lineup (FIFO)</h4>',
  '            <div id="tv-queue-list"></div>',
  '          </div>',
  '        </div>',
  '      </div>',
  '',
  '      <!-- GUEST MOBILE REMOTE -->',
  '      <div id="mobile-view" class="hidden">',
  '        <div id="join-box" class="card">',
  '          <h3 style="margin-top:0;color:#ff4da6;">🎤 Join Karaoke Party</h3>',
  '          <label style="font-size:0.8rem;color:#94a3b8;">Your Singer Name</label>',
  '          <input type="text" id="nickname-input" placeholder="Enter your name..." style="margin:4px 0 10px;" />',
  '          <label style="font-size:0.8rem;color:#94a3b8;">6-Character Room Code (Manual Entry)</label>',
  '          <input type="text" id="manual-code-input" maxlength="6" placeholder="e.g. K9X4M2" style="margin:4px 0 10px;text-transform:uppercase;letter-spacing:3px;font-weight:800;" />',
  '          <div style="display:flex;gap:8px;flex-wrap:wrap;">',
  '            <button id="join-btn" class="btn" style="flex:1;">Join Room</button>',
  '            <button id="scan-qr-btn" class="btn btn-cyan" type="button" onclick="startQrScanner()">📷 Scan QR</button>',
  '          </div>',
  '          <div id="rejoin-old-wrap" class="hidden" style="margin-top:10px;">',
  '            <button id="rejoin-old-btn" class="btn btn-dark" style="width:100%;"></button>',
  '          </div>',
  '          <div id="scanner-wrap" class="hidden" style="margin-top:10px;">',
  '            <video id="qr-video" playsinline></video>',
  '            <button class="btn btn-danger" style="width:100%;margin-top:6px;" onclick="stopQrScanner()">Close Camera</button>',
  '          </div>',
  '        </div>',
  '',
  '        <div id="remote-box" class="hidden">',
  '          <div class="card">',
  '            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">',
  '              <span style="font-size:0.8rem;color:#00f0ff;font-weight:700;">ROOM: <span id="mob-room-code"></span></span>',
  '              <button class="btn btn-dark" style="padding:5px 10px;font-size:0.75rem;" onclick="switchRoomPrompt()">Switch / Re-scan Code</button>',
  '            </div>',
  '            <div id="mob-now-playing" style="font-weight:700;margin:6px 0 10px;word-break:break-word;">Idle</div>',
  '            <div class="controls-row">',
  '              <button class="btn btn-cyan" onclick="sendCmd(\'pause\')">Pause</button>',
  '              <button class="btn btn-cyan" onclick="sendCmd(\'resume\')">Resume</button>',
  '              <button class="btn btn-danger" onclick="sendCmd(\'skip\')">Skip Song</button>',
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
  '',
  '    <!-- TAB 2: VISITOR COUNTER & TOP SUNG SONGS -->',
  '    <div id="stats-view" class="hidden">',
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
  '  </div>',
  '',
  '  <!-- HOW TO JOIN TUTORIAL MODAL -->',
  '  <div id="tutorial-modal" class="modal-backdrop hidden" onclick="if(event.target===this)toggleTutorial(false)">',
  '    <div class="modal-box">',
  '      <h3 style="margin-top:0;color:#00f0ff;">📖 How to Scan & Join the Party</h3>',
  '      <ol style="padding-left:20px;line-height:1.6;color:#e2e8f0;font-size:0.9rem;">',
  '        <li><strong>Open the TV Host:</strong> On your TV or laptop, tap <em>Start Party TV Host</em> to generate a <strong>6-character Room Code</strong> and QR code.</li>',
  '        <li><strong>Scan the QR Code:</strong> Point your phone camera at the QR code on the TV screen and tap the link—or tap <em>📷 Scan QR</em> on the join screen.</li>',
  '        <li><strong>Or Enter Code Manually:</strong> Open this website on your phone, type the <strong>6-character code</strong> shown on the TV (e.g., <code>K9X4M2</code>), enter your name, and tap <em>Join Room</em>.</li>',
  '        <li><strong>Reserve Songs:</strong> Search any song and tap <em>+ Reserve</em>. Songs play strictly in First-In, First-Out order.</li>',
  '      </ol>',
  '      <button class="btn" style="width:100%;margin-top:10px;" onclick="toggleTutorial(false)">Got It!</button>',
  '    </div>',
  '  </div>',
  '',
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
  '    let joined = false;',
  '    let ytPlayer = null;',
  '    let currentTrackId = null;',
  '    let isLoadingTrack = false;',
  '    let searchCache = [];',
  '    let hostSearchCache = [];',
  '    let qrStream = null;',
  '',
  '    socket.emit("visitor:register", { visitorId: userId });',
  '    socket.on("stats:update", function(s) {',
  '      document.getElementById("stat-daily").textContent = s.daily;',
  '      document.getElementById("stat-weekly").textContent = s.weekly;',
  '      document.getElementById("stat-monthly").textContent = s.monthly;',
  '      document.getElementById("stat-online").textContent = s.online;',
  '      document.getElementById("nav-online").textContent = s.online;',
  '      const topDiv = document.getElementById("top-songs-list");',
  '      topDiv.innerHTML = (s.topSongs && s.topSongs.length)',
  '        ? s.topSongs.map(function(item, idx) { return "<div class=\\"queue-row\\"><div class=\\"queue-text\\"><strong>#" + (idx + 1) + " " + item.title + "</strong></div><span style=\\"color:#00f0ff;font-weight:800;white-space:nowrap;\\">" + item.count + "x sung</span></div>"; }).join("")',
  '        : "<small style=\\"color:#94a3b8;\\">No songs played yet</small>";',
  '    });',
  '',
  '    function switchTab(tab) {',
  '      const mainEl = document.getElementById("main-tab-content");',
  '      const statsEl = document.getElementById("stats-view");',
  '      document.getElementById("tab-main").classList.toggle("active", tab === "main");',
  '      document.getElementById("tab-stats").classList.toggle("active", tab === "stats");',
  '      if (tab === "stats") { mainEl.classList.add("hidden"); statsEl.classList.remove("hidden"); socket.emit("stats:get"); }',
  '      else { statsEl.classList.add("hidden"); mainEl.classList.remove("hidden"); }',
  '    }',
  '',
  '    function toggleTutorial(show) {',
  '      document.getElementById("tutorial-modal").classList.toggle("hidden", !show);',
  '    }',
  '',
  '    function toggleFullscreen() {',
  '      document.body.classList.toggle("stage-fullscreen");',
  '      if (document.body.classList.contains("stage-fullscreen")) {',
  '        document.getElementById("floating-queue-layer").classList.remove("hidden");',
  '        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {',
  '          document.documentElement.requestFullscreen().catch(function(){});',
  '        }',
  '      } else if (document.fullscreenElement && document.exitFullscreen) {',
  '        document.exitFullscreen().catch(function(){});',
  '      }',
  '    }',
  '',
  '    function toggleFloatingQueue() {',
  '      document.getElementById("floating-queue-layer").classList.toggle("hidden");',
  '    }',
  '',
  '    if (roomParam || modeParam === "join") { initMobile(roomParam); } else { initTv(); }',
  '',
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
  '',
  '    function renderQrGraphic(code) {',
  '      const box = document.getElementById("qr-box");',
  '      box.innerHTML = "";',
  '      const url = window.location.origin + "?room=" + code + "&t=" + Date.now();',
  '      new QRCode(box, { text: url, width: 130, height: 130 });',
  '    }',
  '',
  '    function refreshHostQr() {',
  '      if (!activeRoomId) return;',
  '      socket.emit("room:refresh", { roomId: activeRoomId }, function(res) {',
  '        if (res && res.roomId) {',
  '          renderQrGraphic(res.roomId);',
  '          const btn = document.getElementById("refresh-qr-btn");',
  '          btn.textContent = "✅ QR Refreshed!";',
  '          setTimeout(function() { btn.textContent = "🔄 Refresh QR (Keep Songs)"; }, 1500);',
  '        }',
  '      });',
  '    }',
  '',
  '    function hostCmd(action) {',
  '      if (activeRoomId) socket.emit("player:command", { roomId: activeRoomId, action: action });',
  '    }',
  '',
  '    function initTv() {',
  '      document.getElementById("tv-view").classList.remove("hidden");',
  '      const savedHostRoom = sessionStorage.getItem("k_host_room");',
  '      document.getElementById("start-tv-btn").onclick = function() {',
  '        this.classList.add("hidden");',
  '        document.getElementById("idle-screen").classList.remove("hidden");',
  '        document.getElementById("stage-hud-controls").classList.remove("hidden");',
  '        document.getElementById("floating-queue-layer").classList.remove("hidden");',
  '        ytPlayer = new YT.Player("yt-player", {',
  '          width: "100%", height: "100%",',
  '          playerVars: { autoplay: 1, controls: 1, rel: 0, playsinline: 1 },',
  '          events: {',
  '            onStateChange: function(e) {',
  '              if (e.data === YT.PlayerState.PLAYING) { isLoadingTrack = false; }',
  '              if (e.data === YT.PlayerState.ENDED && !isLoadingTrack && currentTrackId) {',
  '                socket.emit("player:ended", { roomId: activeRoomId, endedTrackId: currentTrackId });',
  '              }',
  '            },',
  '            onError: function() {',
  '              document.getElementById("tv-now-playing").innerHTML = "<span style=\\"color:#f87171;\\">⚠️ Video blocked by YouTube embed — tap Skip!</span>";',
  '            }',
  '          }',
  '        });',
  '        socket.emit("room:create", { existingRoomId: savedHostRoom }, function(res) {',
  '          activeRoomId = res.roomId;',
  '          sessionStorage.setItem("k_host_room", activeRoomId);',
  '          document.getElementById("tv-room-code").textContent = activeRoomId;',
  '          renderQrGraphic(activeRoomId);',
  '        });',
  '      };',
  '',
  '      document.getElementById("host-search-form").onsubmit = async function(e) {',
  '        e.preventDefault();',
  '        if (!activeRoomId) return alert("Tap Start Party TV Host first!");',
  '        const q = document.getElementById("host-search-input").value.trim();',
  '        if (!q) return;',
  '        const div = document.getElementById("host-search-results");',
  '        div.innerHTML = "<small style=\\"color:#00f0ff;\\">Searching...</small>";',
  '        const res = await fetch("/api/search?q=" + encodeURIComponent(q));',
  '        hostSearchCache = await res.json();',
  '        div.innerHTML = hostSearchCache.map(function(v, idx) { return "<div class=\\"result-item\\"><img src=\\"" + v.thumbnail + "\\" /><div class=\\"result-info\\"><div class=\\"result-title\\">" + v.title + "</div><small style=\\"color:#94a3b8;\\">" + v.duration + "</small></div><button class=\\"btn\\" onclick=\\"hostQueueSong(" + idx + ", this)\\">+ Add</button></div>"; }).join("");',
  '      };',
  '',
  '      socket.on("player:load", function(track) {',
  '        const box = document.getElementById("yt-player-container");',
  '        const idle = document.getElementById("idle-screen");',
  '        if (!track) {',
  '          currentTrackId = null; isLoadingTrack = false;',
  '          if (ytPlayer && ytPlayer.stopVideo) ytPlayer.stopVideo();',
  '          box.classList.add("hidden"); idle.classList.remove("hidden");',
  '          document.getElementById("tv-now-playing").textContent = "";',
  '          return;',
  '        }',
  '        currentTrackId = track.id; isLoadingTrack = true;',
  '        setTimeout(function() { isLoadingTrack = false; }, 2500);',
  '        idle.classList.add("hidden"); box.classList.remove("hidden");',
  '        document.getElementById("tv-now-playing").textContent = "Now: " + track.title + " (" + track.nickname + ")";',
  '        if (ytPlayer && ytPlayer.loadVideoById) ytPlayer.loadVideoById(track.youtubeId);',
  '      });',
  '      socket.on("player:command", function(d) {',
  '        if (!ytPlayer) return;',
  '        if (d.action === "pause") ytPlayer.pauseVideo();',
  '        if (d.action === "resume") ytPlayer.playVideo();',
  '      });',
  '      socket.on("party:reaction", function(d) { spawnFloater(d.emoji); });',
  '      socket.on("room:state", function(d) {',
  '        document.getElementById("fq-count").textContent = d.queue.length;',
  '        document.getElementById("fq-list").innerHTML = d.queue.length',
  '          ? d.queue.map(function(item, i) { return "<div class=\\"fq-item\\"><strong>#" + (i+1) + "</strong> " + item.title + " <span style=\\"color:#00f0ff;\\">(" + item.nickname + ")</span></div>"; }).join("")',
  '          : "<small style=\\"color:#94a3b8;\\">Queue empty</small>";',
  '        document.getElementById("tv-queue-list").innerHTML = d.queue.length',
  '          ? d.queue.map(function(item, i) { return "<div class=\\"queue-row\\"><div class=\\"queue-text\\"><strong>#" + (i+1) + " " + item.title + "</strong><br/><small style=\\"color:#00f0ff;\\">🎤 " + item.nickname + "</small></div></div>"; }).join("")',
  '          : "<small style=\\"color:#94a3b8;\\">No songs reserved</small>";',
  '      });',
  '    }',
  '',
  '    function hostQueueSong(idx, btn) {',
  '      const s = hostSearchCache[idx];',
  '      socket.emit("queue:add", { roomId: activeRoomId, song: { title: s.title, youtubeId: s.youtubeId, userId: userId, nickname: "Host (Solo)" } });',
  '      btn.textContent = "Added!"; btn.disabled = true;',
  '      setTimeout(function() { btn.textContent = "+ Add"; btn.disabled = false; }, 1200);',
  '    }',
  '',
  '    function initMobile(prefillCode) {',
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
  '        if (code.length !== 6) return alert("Enter the 6-character Room Code from the TV.");',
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
  '',
  '    function switchRoomPrompt() {',
  '      joined = false;',
  '      document.getElementById("remote-box").classList.add("hidden");',
  '      document.getElementById("join-box").classList.remove("hidden");',
  '    }',
  '',
  '    async function startQrScanner() {',
  '      if (!("BarcodeDetector" in window)) {',
  '        return alert("Your browser does not support in-page camera QR scanning. Open your phone Camera app to scan the TV QR code, or type the 6-character code manually.");',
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
  '',
  '    function stopQrScanner() {',
  '      if (qrStream) { qrStream.getTracks().forEach(function(t) { t.stop(); }); qrStream = null; }',
  '      document.getElementById("scanner-wrap").classList.add("hidden");',
  '    }',
  '',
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
  socket.on('visitor:register', ({ visitorId }) => {
    recordVisitor(visitorId);
    io.emit('stats:update', getStatsSummary());
  });
  socket.on('stats:get', () => {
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
