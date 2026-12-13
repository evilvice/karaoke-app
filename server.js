const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const yts = require('yt-search');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const HTML_LINES = [
  '<!DOCTYPE html>',
  '<html lang="en">',
  '<head>',
  '  <meta charset="UTF-8" />',
  '  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />',
  '  <title>Karaoke Web Player</title>',
  '  <script src="/socket.io/socket.io.js"></script>',
  '  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>',
  '  <script src="https://www.youtube.com/iframe_api"></script>',
  '  <style>',
  '    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }',
  '    html, body { margin: 0; padding: 0; width: 100%; min-height: 100dvh; background: #090d16; color: #f8fafc; overflow-x: hidden; }',
  '    .hidden { display: none !important; }',
  '    .btn { background: #2563eb; color: #fff; border: none; padding: 10px 14px; border-radius: 8px; font-weight: 600; font-size: clamp(0.85rem, 2.5vw, 1rem); cursor: pointer; white-space: nowrap; }',
  '    .btn:active { opacity: 0.85; }',
  '    .btn-danger { background: #dc2626; }',
  '    .card { background: #1e293b; padding: clamp(12px, 3vw, 18px); border-radius: 12px; margin-bottom: 12px; width: 100%; }',
  '    input { width: 100%; padding: 11px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #fff; font-size: 1rem; min-width: 0; }',
  '    #tv-view { display: flex; flex-direction: column; min-height: 100dvh; gap: 12px; padding: 12px; }',
  '    #stage { background: #000; border-radius: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; width: 100%; aspect-ratio: 16 / 9; flex-shrink: 0; }',
  '    #tv-sidebar { display: flex; flex-direction: column; flex: 1; min-width: 0; }',
  '    #yt-player-container { width: 100%; height: 100%; }',
  '    #qr-box { background: #fff; padding: 10px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; margin: 8px 0; max-width: 100%; }',
  '    #qr-box img, #qr-box canvas { max-width: 140px; height: auto !important; }',
  '    @media (min-width: 768px) {',
  '      #tv-view { display: grid; grid-template-columns: minmax(0, 1fr) clamp(280px, 28vw, 360px); height: 100dvh; gap: 16px; padding: 16px; overflow: hidden; }',
  '      #stage { aspect-ratio: auto; height: 100%; }',
  '      #tv-sidebar { height: 100%; overflow-y: auto; }',
  '    }',
  '    .queue-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid #334155; }',
  '    .queue-row:last-child { border-bottom: none; }',
  '    .queue-text { flex: 1; min-width: 0; word-break: break-word; }',
  '    #mobile-view { width: 100%; max-width: 540px; margin: 0 auto; padding: clamp(12px, 3vw, 20px); }',
  '    .controls-row { display: flex; flex-wrap: wrap; gap: 8px; }',
  '    .controls-row .btn { flex: 1; min-width: 80px; }',
  '    .search-bar { display: flex; gap: 8px; margin-bottom: 12px; }',
  '    .result-item { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid #334155; }',
  '    .result-item img { width: clamp(64px, 18vw, 84px); aspect-ratio: 16 / 9; object-fit: cover; border-radius: 6px; flex-shrink: 0; }',
  '    .result-info { flex: 1; min-width: 0; }',
  '    .result-title { font-size: 0.9rem; font-weight: 600; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }',
  '  </style>',
  '</head>',
  '<body>',
  '  <div id="tv-view" class="hidden">',
  '    <div id="stage">',
  '      <button id="start-tv-btn" class="btn" style="font-size:clamp(1rem, 2.5vw, 1.3rem);padding:16px 28px;">Start TV Karaoke Host</button>',
  '      <div id="idle-screen" class="hidden" style="text-align:center;padding:20px;"><h2 style="margin:0 0 8px;">Waiting for Songs...</h2><p style="color:#94a3b8;margin:0;">Scan the QR code to reserve songs.</p></div>',
  '      <div id="yt-player-container" class="hidden"><div id="yt-player"></div></div>',
  '    </div>',
  '    <div id="tv-sidebar">',
  '      <div class="card" style="text-align:center;">',
  '        <div style="font-size:0.8rem;color:#94a3b8;">SCAN TO RESERVE SONGS</div>',
  '        <div id="tv-room-code" style="font-size:clamp(1.6rem, 4vw, 2.2rem);font-weight:800;letter-spacing:4px;">----</div>',
  '        <div id="qr-box"></div>',
  '        <div id="tv-now-playing" style="font-size:0.9rem;color:#38bdf8;margin-top:6px;word-break:break-word;"></div>',
  '      </div>',
  '      <div class="card" style="flex:1;"><h3 style="margin-top:0;">Reserved Lineup (FIFO)</h3><div id="tv-queue-list"></div></div>',
  '    </div>',
  '  </div>',
  '  <div id="mobile-view" class="hidden">',
  '    <h2 style="margin-top:0;">Room: <span id="mob-room-code"></span></h2>',
  '    <div id="join-box" class="card">',
  '      <input type="text" id="nickname-input" placeholder="Enter your name" style="margin-bottom:10px;" />',
  '      <button id="join-btn" class="btn" style="width:100%;">Join Room</button>',
  '    </div>',
  '    <div id="remote-box" class="hidden">',
  '      <div class="card">',
  '        <div style="font-size:0.8rem;color:#94a3b8;">NOW PLAYING ON TV</div>',
  '        <div id="mob-now-playing" style="font-weight:700;margin:6px 0 12px;word-break:break-word;">Idle</div>',
  '        <div class="controls-row">',
  '          <button class="btn" onclick="sendCmd(\'pause\')">Pause</button>',
  '          <button class="btn" onclick="sendCmd(\'resume\')">Resume</button>',
  '          <button class="btn btn-danger" onclick="sendCmd(\'skip\')">Skip Song</button>',
  '        </div>',
  '      </div>',
  '      <div class="card">',
  '        <h3 style="margin-top:0;">Search & Reserve Songs</h3>',
  '        <form id="search-form" class="search-bar"><input type="text" id="search-input" placeholder="Song or artist..." /><button type="submit" class="btn">Search</button></form>',
  '        <div id="search-results"></div>',
  '      </div>',
  '      <div class="card"><h3 style="margin-top:0;">Reserved Lineup (FIFO)</h3><div id="mob-queue-list"></div></div>',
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
  '    let searchCache = [];',
  '    if (roomParam) { initMobile(roomParam.toUpperCase()); } else { initTv(); }',
  '    function initTv() {',
  '      document.getElementById("tv-view").classList.remove("hidden");',
  '      document.getElementById("start-tv-btn").onclick = function() {',
  '        this.classList.add("hidden");',
  '        document.getElementById("idle-screen").classList.remove("hidden");',
  '        ytPlayer = new YT.Player("yt-player", {',
  '          width: "100%", height: "100%",',
  '          playerVars: { autoplay: 1, controls: 1, rel: 0, playsinline: 1 },',
  '          events: {',
  '            onStateChange: function(e) { if (e.data === YT.PlayerState.ENDED) socket.emit("player:ended", { roomId: activeRoomId }); },',
  '            onError: function() { socket.emit("player:ended", { roomId: activeRoomId }); }',
  '          }',
  '        });',
  '        socket.emit("room:create", {}, function(res) {',
  '          activeRoomId = res.roomId;',
  '          document.getElementById("tv-room-code").textContent = activeRoomId;',
  '          new QRCode(document.getElementById("qr-box"), { text: window.location.origin + "?room=" + activeRoomId, width: 150, height: 150 });',
  '        });',
  '      };',
  '      socket.on("player:load", function(track) {',
  '        const box = document.getElementById("yt-player-container");',
  '        const idle = document.getElementById("idle-screen");',
  '        if (!track) {',
  '          if (ytPlayer && ytPlayer.stopVideo) ytPlayer.stopVideo();',
  '          box.classList.add("hidden"); idle.classList.remove("hidden");',
  '          document.getElementById("tv-now-playing").textContent = "";',
  '          return;',
  '        }',
  '        idle.classList.add("hidden"); box.classList.remove("hidden");',
  '        document.getElementById("tv-now-playing").textContent = "Now: " + track.title + " (" + track.nickname + ")";',
  '        if (ytPlayer && ytPlayer.loadVideoById) ytPlayer.loadVideoById(track.youtubeId);',
  '      });',
  '      socket.on("player:command", function(d) {',
  '        if (!ytPlayer) return;',
  '        if (d.action === "pause") ytPlayer.pauseVideo();',
  '        if (d.action === "resume") ytPlayer.playVideo();',
  '      });',
  '      socket.on("room:state", function(d) {',
  '        document.getElementById("tv-queue-list").innerHTML = d.queue.length ? d.queue.map(function(item, i) { return "<div class=\\"queue-row\\"><div class=\\"queue-text\\"><strong>#" + (i+1) + " " + item.title + "</strong><br/><small style=\\"color:#94a3b8;\\">" + item.nickname + "</small></div></div>"; }).join("") : "<small style=\\"color:#94a3b8;\\">No reserved songs</small>";',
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
  '        div.innerHTML = "<small style=\\"color:#94a3b8;\\">Searching...</small>";',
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
  '    function renderMobile(d) {',
  '      document.getElementById("mob-now-playing").textContent = d.nowPlaying ? d.nowPlaying.title + " - " + d.nowPlaying.nickname : "Nothing playing";',
  '      document.getElementById("mob-queue-list").innerHTML = d.queue.length ? d.queue.map(function(item, i) { return "<div class=\\"queue-row\\"><div class=\\"queue-text\\"><strong>#" + (i+1) + " " + item.title + "</strong><br/><small style=\\"color:#94a3b8;\\">" + item.nickname + "</small></div>" + (item.userId === userId ? "<button class=\\"btn btn-danger\\" onclick=\\"removeItem(\'" + item.id + "\')\\">Remove</button>" : "") + "</div>"; }).join("") : "<small style=\\"color:#94a3b8;\\">No songs reserved</small>";',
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
  socket.on('room:create', (_, cb) => {
    const roomId = generateRoomCode();
    rooms.set(roomId, { roomId, tvSocketId: socket.id, nowPlaying: null, queue: [] });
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
  socket.on('player:ended', ({ roomId }) => playNextFifo(roomId));
  socket.on('player:command', ({ roomId, action }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    if (action === 'skip') playNextFifo(roomId);
    else if (room.tvSocketId) io.to(room.tvSocketId).emit('player:command', { action });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log('Running on port ' + PORT));
