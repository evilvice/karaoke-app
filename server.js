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

// --- VISITOR STATS STORAGE (Daily / Weekly / Monthly) ---
const STATS_FILE = path.join(__dirname, 'visitor-stats.json');
let statsData = { daily: {}, weekly: {}, monthly: {} };
try {
  if (fs.existsSync(STATS_FILE)) {
    statsData = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
  }
} catch (e) {}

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

  if (changed) {
    try { fs.writeFileSync(STATS_FILE, JSON.stringify(statsData)); } catch (e) {}
  }
}

function getVisitorSummary() {
  const { dayKey, weekKey, monthKey } = getPeriodKeys();
  return {
    daily: (statsData.daily[dayKey] || []).length,
    weekly: (statsData.weekly[weekKey] || []).length,
    monthly: (statsData.monthly[monthKey] || []).length,
    online: io.engine.clientsCount
  };
}

const HTML_LINES = [
  '<!DOCTYPE html>',
  '<html lang="en">',
  '<head>',
  '  <meta charset="UTF-8" />',
  '  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />',
  '  <title>Party Karaoke Club</title>',
  '  <script src="/socket.io/socket.io.js"></script>',
  '  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>',
  '  <script src="https://www.youtube.com/iframe_api"></script>',
  '  <style>',
  '    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }',
  '    html, body { margin: 0; padding: 0; width: 100%; min-height: 100dvh; color: #f8fafc; overflow-x: hidden; background: radial-gradient(circle at 15% 20%, #2a0845 0%, #090617 45%, #050814 100%); }',
  '    body::before { content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 0; background: radial-gradient(circle at 85% 15%, rgba(255,0,127,0.18), transparent 40%), radial-gradient(circle at 20% 85%, rgba(0,240,255,0.16), transparent 45%); animation: pulseLights 6s ease-in-out infinite alternate; }',
  '    @keyframes pulseLights { 0% { opacity: 0.65; transform: scale(1); } 100% { opacity: 1; transform: scale(1.06); } }',
  '    .hidden { display: none !important; }',
  '    .app-wrap { position: relative; z-index: 1; width: 100%; min-height: 100dvh; display: flex; flex-direction: column; }',
  '    .top-nav { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 16px; background: rgba(15, 12, 41, 0.85); backdrop-filter: blur(12px); border-bottom: 1px solid rgba(255, 0, 127, 0.35); flex-wrap: wrap; }',
  '    .brand { font-weight: 900; font-size: clamp(1rem, 2.8vw, 1.3rem); letter-spacing: 1px; background: linear-gradient(90deg, #ff007f, #00f0ff); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }',
  '    .tab-group { display: flex; gap: 8px; }',
  '    .tab-btn { background: rgba(255,255,255,0.08); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.15); padding: 8px 14px; border-radius: 999px; font-weight: 700; font-size: 0.85rem; cursor: pointer; transition: 0.2s; }',
  '    .tab-btn.active { background: linear-gradient(90deg, #ff007f, #7000ff); color: #fff; border-color: #ff4da6; box-shadow: 0 0 14px rgba(255, 0, 127, 0.55); }',
  '    .btn { background: linear-gradient(90deg, #ff007f, #7928ca); color: #fff; border: none; padding: 10px 14px; border-radius: 10px; font-weight: 700; font-size: clamp(0.85rem, 2.5vw, 0.95rem); cursor: pointer; white-space: nowrap; box-shadow: 0 4px 14px rgba(255, 0, 127, 0.35); }',
  '    .btn:active { transform: scale(0.97); }',
  '    .btn-cyan { background: linear-gradient(90deg, #00c6ff, #0072ff); box-shadow: 0 4px 14px rgba(0, 198, 255, 0.35); }',
  '    .btn-danger { background: linear-gradient(90deg, #ef4444, #b91c1c); box-shadow: none; }',
  '    .card { background: rgba(20, 18, 48, 0.82); backdrop-filter: blur(10px); border: 1px solid rgba(0, 240, 255, 0.22); padding: clamp(12px, 3vw, 18px); border-radius: 16px; margin-bottom: 12px; width: 100%; box-shadow: 0 8px 24px rgba(0,0,0,0.4); }',
  '    input { width: 100%; padding: 11px 14px; border-radius: 10px; border: 1px solid rgba(0, 240, 255, 0.35); background: rgba(9, 13, 28, 0.9); color: #fff; font-size: 1rem; min-width: 0; outline: none; }',
  '    input:focus { border-color: #ff007f; box-shadow: 0 0 10px rgba(255, 0, 127, 0.35); }',
  '    .eq-bars { display: inline-flex; align-items: flex-end; gap: 3px; height: 16px; margin-right: 6px; vertical-align: middle; }',
  '    .eq-bars span { width: 3px; background: #00f0ff; border-radius: 2px; animation: eqBounce 0.6s infinite alternate; }',
  '    .eq-bars span:nth-child(2) { animation-delay: 0.2s; background: #ff007f; }',
  '    .eq-bars span:nth-child(3) { animation-delay: 0.4s; background: #a855f7; }',
  '    @keyframes eqBounce { 0% { height: 4px; } 100% { height: 16px; } }',
  '    #tv-view { display: flex; flex-direction: column; flex: 1; gap: 12px; padding: 12px; }',
  '    #stage { position: relative; background: #000; border-radius: 16px; border: 2px solid rgba(255, 0, 127, 0.45); box-shadow: 0 0 28px rgba(255, 0, 127, 0.25); display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; width: 100%; aspect-ratio: 16 / 9; flex-shrink: 0; }',
  '    #tv-sidebar { display: flex; flex-direction: column; flex: 1; min-width: 0; }',
  '    #yt-player-container { width: 100%; height: 100%; }',
  '    #qr-box { background: #fff; padding: 10px; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; margin: 8px 0; box-shadow: 0 0 18px rgba(0, 240, 255, 0.45); }',
  '    #qr-box img, #qr-box canvas { max-width: 135px; height: auto !important; }',
  '    @media (min-width: 768px) {',
  '      #tv-view { display: grid; grid-template-columns: minmax(0, 1fr) clamp(280px, 28vw, 360px); height: calc(100dvh - 56px); gap: 16px; padding: 16px; overflow: hidden; }',
  '      #stage { aspect-ratio: auto; height: 100%; }',
  '      #tv-sidebar { height: 100%; overflow-y: auto; }',
  '    }',
  '    #reaction-layer { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 20; }',
  '    .floater { position: absolute; bottom: 10px; font-size: clamp(1.8rem, 4vw, 3rem); animation: floatUp 2.6s ease-out forwards; filter: drop-shadow(0 0 8px rgba(255,0,127,0.8)); }',
  '    @keyframes floatUp { 0% { transform: translateY(0) scale(0.7); opacity: 1; } 100% { transform: translateY(-280px) scale(1.35); opacity: 0; } }',
  '    .queue-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.1); }',
  '    .queue-row:last-child { border-bottom: none; }',
  '    .queue-text { flex: 1; min-width: 0; word-break: break-word; }',
  '    #mobile-view { width: 100%; max-width: 540px; margin: 0 auto; padding: clamp(12px, 3vw, 20px); }',
  '    .controls-row { display: flex; flex-wrap: wrap; gap: 8px; }',
  '    .controls-row .btn { flex: 1; min-width: 80px; }',
  '    .emoji-bar { display: flex; justify-content: space-between; gap: 6px; margin-top: 10px; }',
  '    .emoji-btn { flex: 1; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); border-radius: 10px; padding: 8px 0; font-size: 1.35rem; cursor: pointer; }',
  '    .emoji-btn:active { transform: scale(1.18); background: rgba(255,0,127,0.3); }',
  '    .search-bar { display: flex; gap: 8px; margin-bottom: 12px; }',
  '    .result-item { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.1); }',
  '    .result-item img { width: clamp(64px, 18vw, 84px); aspect-ratio: 16 / 9; object-fit: cover; border-radius: 8px; flex-shrink: 0; }',
  '    .result-info { flex: 1; min-width: 0; }',
  '    .result-title { font-size: 0.9rem; font-weight: 600; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }',
  '    #stats-view { width: 100%; max-width: 720px; margin: 0 auto; padding: clamp(16px, 4vw, 28px); }',
  '    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 14px; margin-top: 12px; }',
  '    .stat-box { background: rgba(12, 10, 32, 0.9); border: 1px solid rgba(255, 0, 127, 0.35); border-radius: 14px; padding: 18px; text-align: center; }',
  '    .stat-num { font-size: clamp(1.8rem, 5vw, 2.6rem); font-weight: 900; background: linear-gradient(90deg, #00f0ff, #ff007f); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }',
  '    .stat-label { font-size: 0.85rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px; }',
  '  </style>',
  '</head>',
  '<body>',
  '  <div class="app-wrap">',
  '    <nav class="top-nav">',
  '      <div class="brand">🎤 NEON PARTY KARAOKE</div>',
  '      <div class="tab-group">',
  '        <button id="tab-main" class="tab-btn active" onclick="switchTab(\'main\')">🎉 Stage & Queue</button>',
  '        <button id="tab-stats" class="tab-btn" onclick="switchTab(\'stats\')">📊 Visitors (<span id="nav-online">1</span>)</button>',
  '      </div>',
  '    </nav>',
  '    <div id="main-tab-content" style="display:flex;flex-direction:column;flex:1;">',
  '      <div id="tv-view" class="hidden">',
  '        <div id="stage">',
  '          <div id="reaction-layer"></div>',
  '          <button id="start-tv-btn" class="btn" style="font-size:clamp(1rem, 2.5vw, 1.3rem);padding:16px 28px;">✨ Start Party TV Host</button>',
  '          <div id="idle-screen" class="hidden" style="text-align:center;padding:20px;"><h2 style="margin:0 0 8px;color:#00f0ff;">🎶 Ready for the Next Singer!</h2><p style="color:#cbd5e1;margin:0;">Scan the QR code to reserve songs & send party reactions.</p></div>',
  '          <div id="yt-player-container" class="hidden"><div id="yt-player"></div></div>',
  '        </div>',
  '        <div id="tv-sidebar">',
  '          <div class="card" style="text-align:center;">',
  '            <div style="font-size:0.8rem;color:#00f0ff;font-weight:700;letter-spacing:1px;">SCAN TO JOIN PARTY</div>',
  '            <div id="tv-room-code" style="font-size:clamp(1.6rem, 4vw, 2.2rem);font-weight:900;letter-spacing:4px;color:#ff4da6;">----</div>',
  '            <div id="qr-box"></div>',
  '            <div id="tv-now-playing" style="font-size:0.9rem;color:#38bdf8;margin-top:6px;word-break:break-word;"></div>',
  '          </div>',
  '          <div class="card" style="flex:1;"><h3 style="margin-top:0;color:#ff4da6;">🔥 Reserved Lineup (FIFO)</h3><div id="tv-queue-list"></div></div>',
  '        </div>',
  '      </div>',
  '      <div id="mobile-view" class="hidden">',
  '        <h2 style="margin-top:0;">🎉 Party Room: <span id="mob-room-code" style="color:#ff4da6;"></span></h2>',
  '        <div id="join-box" class="card">',
  '          <input type="text" id="nickname-input" placeholder="Enter your singer name..." style="margin-bottom:10px;" />',
  '          <button id="join-btn" class="btn" style="width:100%;">Join Party Room</button>',
  '        </div>',
  '        <div id="remote-box" class="hidden">',
  '          <div class="card">',
  '            <div style="font-size:0.8rem;color:#00f0ff;font-weight:700;">ON STAGE NOW</div>',
  '            <div id="mob-now-playing" style="font-weight:700;margin:6px 0 12px;word-break:break-word;">Idle</div>',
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
  '            <h3 style="margin-top:0;color:#00f0ff;">Search & Reserve Songs</h3>',
  '            <form id="search-form" class="search-bar"><input type="text" id="search-input" placeholder="Song title or artist..." /><button type="submit" class="btn">Search</button></form>',
  '            <div id="search-results"></div>',
  '          </div>',
  '          <div class="card"><h3 style="margin-top:0;color:#ff4da6;">Reserved Lineup (FIFO)</h3><div id="mob-queue-list"></div></div>',
  '        </div>',
  '      </div>',
  '    </div>',
  '    <div id="stats-view" class="hidden">',
  '      <div class="card">',
  '        <h2 style="margin-top:0;color:#00f0ff;">📊 Party Visitor Counter</h2>',
  '        <p style="color:#cbd5e1;font-size:0.9rem;margin-top:0;">Live count of unique karaoke hosts & guests joining your app.</p>',
  '        <div class="stats-grid">',
  '          <div class="stat-box"><div class="stat-num" id="stat-daily">0</div><div class="stat-label">Today (Daily)</div></div>',
  '          <div class="stat-box"><div class="stat-num" id="stat-weekly">0</div><div class="stat-label">This Week</div></div>',
  '          <div class="stat-box"><div class="stat-num" id="stat-monthly">0</div><div class="stat-label">This Month</div></div>',
  '          <div class="stat-box"><div class="stat-num" id="stat-online">1</div><div class="stat-label">Online Now</div></div>',
  '        </div>',
  '      </div>',
  '    </div>',
  '  </div>',
  '  <script>',
  '    const socket = io();',
  '    const roomParam = new URLSearchParams(window.location.search).get("room");',
  '    let userId = localStorage.getItem("k_uid") || ("u_" + Math.random().toString(36).slice(2, 10));',
  '    localStorage.setItem("k_uid", userId);',
  '    let nickname = localStorage.getItem("k_nick") || "";',
  '    let activeRoomId = null;',
  '    let joined = false;',
  '    let ytPlayer = null;',
  '    let currentTrackId = null;',
  '    let isLoadingTrack = false;',
  '    let searchCache = [];',
  '    socket.emit("visitor:register", { visitorId: userId });',
  '    socket.on("stats:update", function(s) {',
  '      document.getElementById("stat-daily").textContent = s.daily;',
  '      document.getElementById("stat-weekly").textContent = s.weekly;',
  '      document.getElementById("stat-monthly").textContent = s.monthly;',
  '      document.getElementById("stat-online").textContent = s.online;',
  '      document.getElementById("nav-online").textContent = s.online;',
  '    });',
  '    function switchTab(tab) {',
  '      const mainEl = document.getElementById("main-tab-content");',
  '      const statsEl = document.getElementById("stats-view");',
  '      document.getElementById("tab-main").classList.toggle("active", tab === "main");',
  '      document.getElementById("tab-stats").classList.toggle("active", tab === "stats");',
  '      if (tab === "stats") { mainEl.classList.add("hidden"); statsEl.classList.remove("hidden"); socket.emit("stats:get"); }',
  '      else { statsEl.classList.add("hidden"); mainEl.classList.remove("hidden"); }',
  '    }',
  '    if (roomParam) { initMobile(roomParam.toUpperCase()); } else { initTv(); }',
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
  '    function initTv() {',
  '      document.getElementById("tv-view").classList.remove("hidden");',
  '      document.getElementById("start-tv-btn").onclick = function() {',
  '        this.classList.add("hidden");',
  '        document.getElementById("idle-screen").classList.remove("hidden");',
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
  '              document.getElementById("tv-now-playing").innerHTML = "<span style=\\"color:#f87171;\\">⚠️ Video blocked by YouTube embed — tap Skip Song to play next!</span>";',
  '            }',
  '          }',
  '        });',
  '        socket.emit("room:create", {}, function(res) {',
  '          activeRoomId = res.roomId;',
  '          document.getElementById("tv-room-code").textContent = activeRoomId;',
  '          new QRCode(document.getElementById("qr-box"), { text: window.location.origin + "?room=" + activeRoomId, width: 145, height: 145 });',
  '        });',
  '      };',
  '      socket.on("player:load", function(track) {',
  '        const box = document.getElementById("yt-player-container");',
  '        const idle = document.getElementById("idle-screen");',
  '        if (!track) {',
  '          currentTrackId = null;',
  '          isLoadingTrack = false;',
  '          if (ytPlayer && ytPlayer.stopVideo) ytPlayer.stopVideo();',
  '          box.classList.add("hidden"); idle.classList.remove("hidden");',
  '          document.getElementById("tv-now-playing").textContent = "";',
  '          return;',
  '        }',
  '        currentTrackId = track.id;',
  '        isLoadingTrack = true;',
  '        setTimeout(function() { isLoadingTrack = false; }, 2500);',
  '        idle.classList.add("hidden"); box.classList.remove("hidden");',
  '        document.getElementById("tv-now-playing").innerHTML = "<span class=\\"eq-bars\\"><span></span><span></span><span></span></span>Now Singing: " + track.title + " (" + track.nickname + ")";',
  '        if (ytPlayer && ytPlayer.loadVideoById) ytPlayer.loadVideoById(track.youtubeId);',
  '      });',
  '      socket.on("player:command", function(d) {',
  '        if (!ytPlayer) return;',
  '        if (d.action === "pause") ytPlayer.pauseVideo();',
  '        if (d.action === "resume") ytPlayer.playVideo();',
  '      });',
  '      socket.on("party:reaction", function(d) { spawnFloater(d.emoji); });',
  '      socket.on("room:state", function(d) {',
  '        document.getElementById("tv-queue-list").innerHTML = d.queue.length ? d.queue.map(function(item, i) { return "<div class=\\"queue-row\\"><div class=\\"queue-text\\"><strong>#" + (i+1) + " " + item.title + "</strong><br/><small style=\\"color:#00f0ff;\\">🎤 " + item.nickname + "</small></div></div>"; }).join("") : "<small style=\\"color:#94a3b8;\\">No songs reserved yet</small>";',
  '      });',
  '    }',
  '    function initMobile(roomId) {',
  '      activeRoomId = roomId;',
  '      document.getElementById("mobile-view").classList.remove("hidden");',
  '      document.getElementById("mob-room-code").textContent = roomId;',
  '      document.getElementById("nickname-input").value = nickname;',
  '      document.getElementById("join-btn").onclick = function() {',
  '        const val = document.getElementById("nickname-input").value.trim();',
  '        if (!val) return alert("Enter your name");',
  '        nickname = val; localStorage.setItem("k_nick", nickname);',
  '        socket.emit("room:join", { roomId: roomId }, function(res) {',
  '          if (res.error) return alert("Room expired. Please rescan the TV QR code.");',
  '          joined = true;',
  '          document.getElementById("join-box").classList.add("hidden");',
  '          document.getElementById("remote-box").classList.remove("hidden");',
  '          renderMobile(res);',
  '        });',
  '      };',
  '      socket.on("connect", function() {',
  '        socket.emit("visitor:register", { visitorId: userId });',
  '        if (joined && activeRoomId) {',
  '          socket.emit("room:join", { roomId: activeRoomId }, function(res) {',
  '            if (res.error) { alert("Room ended on TV. Please rescan QR code."); location.reload(); }',
  '            else renderMobile(res);',
  '          });',
  '        }',
  '      });',
  '      document.getElementById("search-form").onsubmit = async function(e) {',
  '        e.preventDefault();',
  '        const q = document.getElementById("search-input").value.trim();',
  '        if (!q) return;',
  '        const div = document.getElementById("search-results");',
  '        div.innerHTML = "<small style=\\"color:#00f0ff;\\">Searching karaoke tracks...</small>";',
  '        const res = await fetch("/api/search?q=" + encodeURIComponent(q));',
  '        searchCache = await res.json();',
  '        div.innerHTML = searchCache.map(function(v, idx) { return "<div class=\\"result-item\\"><img src=\\"" + v.thumbnail + "\\" /><div class=\\"result-info\\"><div class=\\"result-title\\">" + v.title + "</div><small style=\\"color:#94a3b8;\\">" + v.duration + "</small></div><button class=\\"btn\\" onclick=\\"queueSong(" + idx + ", this)\\">+ Reserve</button></div>"; }).join("");',
  '      };',
  '      socket.on("room:state", renderMobile);',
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
  '      document.getElementById("mob-now-playing").innerHTML = d.nowPlaying ? "<span class=\\"eq-bars\\"><span></span><span></span><span></span></span>" + d.nowPlaying.title + " — " + d.nowPlaying.nickname : "Nothing playing";',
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
  for (let i = 0; i < 4; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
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
  broadcastRoomState(roomId);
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
    io.emit('stats:update', getVisitorSummary());
  });
  socket.on('stats:get', () => {
    socket.emit('stats:update', getVisitorSummary());
  });
  socket.on('disconnect', () => {
    io.emit('stats:update', getVisitorSummary());
  });
  socket.on('room:create', (_, cb) => {
    const roomId = generateRoomCode();
    rooms.set(roomId, { roomId, tvSocketId: socket.id, nowPlaying: null, queue: [], lastAdvanceAt: 0 });
    socket.join(roomId);
    cb({ roomId });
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
