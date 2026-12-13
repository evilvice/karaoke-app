const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const yts = require('yt-search');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// ================= EMBEDDED FRONTEND HTML =================
const HTML_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Karaoke Web Player</title>
  <script src="/socket.io/socket.io.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
  <script src="https://www.youtube.com/iframe_api"></script>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #090d16; color: #f8fafc; }
    .hidden { display: none !important; }
    .btn { background: #2563eb; color: #fff; border: none; padding: 10px 14px; border-radius: 8px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .btn:active { opacity: 0.85; }
    .btn-danger { background: #dc2626; }
    .card { background: #1e293b; padding: 16px; border-radius: 12px; margin-bottom: 12px; }
    input { width: 100%; padding: 11px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #fff; font-size: 1rem; }

    /* TV Host Layout */
    #tv-view { display: grid; grid-template-columns: 1fr 340px; height: 100vh; gap: 16px; padding: 16px; }
    #stage { background: #000; border-radius: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; overflow: hidden; }
    #yt-player-container { width: 100%; height: 100%; }
    #qr-box { background: #fff; padding: 12px; border-radius: 8px; display: inline-block; margin: 10px 0; }
    .queue-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid #334155; }
    .queue-row:last-child { border-bottom: none; }

    /* Mobile Search Results */
    #mobile-view { max-width: 480px; margin: 0 auto; padding: 16px; }
    .search-bar { display: flex; gap: 8px; margin-bottom: 12px; }
    .result-item { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid #334155; }
    .result-item img { width: 72px; height: 42px; object-fit: cover; border-radius: 6px; background: #0f172a; flex-shrink: 0; }
    .result-info { flex: 1; min-width: 0; }
    .result-title { font-size: 0.9rem; font-weight: 600; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  </style>
</head>
<body>

  <!-- TV HOST VIEW -->
  <div id="tv-view" class="hidden">
    <div id="stage">
      <button id="start-tv-btn" class="btn" style="font-size: 1.3rem; padding: 18px 32px;">
        Start TV Karaoke Host
      </button>
      <div id="idle-screen" class="hidden" style="text-align: center; padding: 24px;">
        <h1>Waiting for Songs...</h1>
        <p style="color: #94a3b8;">Scan the QR code on the right to search and queue songs.</p>
      </div>
      <div id="yt-player-container" class="hidden">
        <div id="yt-player"></div>
      </div>
    </div>

    <div style="display: flex; flex-direction: column; overflow-y: auto;">
      <div class="card" style="text-align: center;">
        <div style="font-size: 0.85rem; color: #94a3b8;">SCAN TO QUEUE SONGS</div>
        <div id="tv-room-code" style="font-size: 2.2rem; font-weight: 800; letter-spacing: 4px;">----</div>
        <div id="qr-box"></div>
        <div id="tv-now-playing" style="font-size: 0.9rem; color: #38bdf8; margin-top: 6px;"></div>
      </div>

      <div class="card" style="flex: 1;">
        <h3 style="margin-top: 0;">Up Next (FIFO)</h3>
        <div id="tv-queue-list"></div>
      </div>
    </div>
  </div>

  <!-- GUEST MOBILE REMOTE VIEW -->
  <div id="mobile-view" class="hidden">
    <h2>🎤 Room: <span id="mob-room-code"></span></h2>

    <div id="join-box" class="card">
      <label style="display:block; margin-bottom:6px;">Your Name</label>
      <input type="text" id="nickname-input" placeholder="Enter your name" style="margin-bottom:10px;" />
      <button id="join-btn" class="btn" style="width: 100%;">Join Room</button>
    </div>

    <div id="remote-box" class="hidden">
      <div class="card">
        <div style="font-size: 0.8rem; color: #94a3b8;">NOW PLAYING ON TV</div>
        <div id="mob-now-playing" style="font-weight: 700; margin: 6px 0 12px;">Idle</div>
        <div style="display: flex; gap: 8px;">
          <button class="btn" onclick="sendCmd('pause')">Pause</button>
          <button class="btn" onclick="sendCmd('resume')">Play</button>
          <button class="btn btn-danger" onclick="sendCmd('skip')">Skip</button>
        </div>
      </div>

      <div class="card">
        <h3 style="margin-top: 0;">Search Karaoke Songs</h3>
        <form id="search-form" class="search-bar">
          <input type="text" id="search-input" placeholder="Song title or artist..." />
          <button type="submit" class="btn" id="search-btn">Search</button>
        </form>
        <div id="search-results"></div>
      </div>

      <div class="card">
        <h3 style="margin-top: 0;">Queue (First-In, First-Out)</h3>
        <div id="mob-queue-list"></div>
      </div>
    </div>
  </div>

  <script>
    const socket = io();
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');

    let userId = localStorage.getItem('k_uid') || ('u_' + Math.random().toString(36).slice(2, 10));
    localStorage.setItem('k_uid', userId);
    let nickname = localStorage.getItem('k_nick') || '';
    let activeRoomId = null;
    let ytPlayer = null;
    let searchCache = [];

    if (roomParam) {
      initMobileRemote(roomParam.toUpperCase());
    } else {
      initTvHost();
    }

    function initTvHost() {
      document.getElementById('tv-view').classList.remove('hidden');
      const startBtn = document.getElementById('start-tv-btn');
      const idleScreen = document.getElementById('idle-screen');
      const playerContainer = document.getElementById('yt-player-container');

      startBtn.onclick = () => {
        startBtn.classList.add('hidden');
        idleScreen.classList.remove('hidden');

        ytPlayer = new YT.Player('yt-player', {
          width: '100%',
          height: '100%',
          playerVars: { autoplay: 1, controls: 1, rel: 0, playsinline: 1 },
          events: {
            onStateChange: (event) => {
              if (event.data === YT.PlayerState.ENDED) {
                socket.emit('player:ended', { roomId: activeRoomId });
              }
            },
            onError: () => {
              socket.emit('player:ended', { roomId: activeRoomId });
            }
          }
        });

        socket.emit('room:create', {}, ({ roomId }) => {
          activeRoomId = roomId;
          document.getElementById('tv-room-code').textContent = roomId;
          const joinUrl = window.location.origin + window.location.pathname + '?room=' + roomId;
          new QRCode(document.getElementById('qr-box'), { text: joinUrl, width: 170, height: 170 });
        });
      };

      socket.on('player:load', (track) => {
        if (!track) {
          if (ytPlayer && ytPlayer.stopVideo) ytPlayer.stopVideo();
          playerContainer.classList.add('hidden');
          idleScreen.classList.remove('hidden');
          document.getElementById('tv-now-playing').textContent = '';
          return;
        }

        idleScreen.classList.add('hidden');
        playerContainer.classList.remove('hidden');
        document.getElementById('tv-now-playing').textContent = 'Now Singing: ' + track.title + ' (' + track.nickname + ')';

        if (ytPlayer && ytPlayer.loadVideoById) {
          ytPlayer.loadVideoById(track.youtubeId);
        }
      });

      socket.on('player:command', ({ action }) => {
        if (!ytPlayer) return;
        if (action === 'pause') ytPlayer.pauseVideo();
        if (action === 'resume') ytPlayer.playVideo();
      });

      socket.on('room:state', ({ queue }) => {
        document.getElementById('tv-queue-list').innerHTML = queue.length
          ? queue.map((item, i) => '<div class="queue-row"><div><strong>#' + (i + 1) + ' ' + item.title + '</strong><br/><small style="color:#94a3b8;">Added by ' + item.nickname + '</small></div></div>').join('')
          : '<small style="color:#94a3b8;">Queue is empty</small>';
      });
    }

    function initMobileRemote(roomId) {
      activeRoomId = roomId;
      document.getElementById('mobile-view').classList.remove('hidden');
      document.getElementById('mob-room-code').textContent = roomId;
      document.getElementById('nickname-input').value = nickname;

      document.getElementById('join-btn').onclick = () => {
        const val = document.getElementById('nickname-input').value.trim();
        if (!val) return alert('Enter your name first');
        nickname = val;
        localStorage.setItem('k_nick', nickname);

        socket.emit('room:join', { roomId }, (res) => {
          if (res.error) return alert(res.error);
          document.getElementById('join-box').classList.add('hidden');
          document.getElementById('remote-box').classList.remove('hidden');
          renderMobileState(res);
        });
      };

      document.getElementById('search-form').onsubmit = async (e) => {
        e.preventDefault();
        const query = document.getElementById('search-input').value.trim();
        if (!query) return;

        const resultsDiv = document.getElementById('search-results');
        resultsDiv.innerHTML = '<small style="color:#94a3b8;">Searching...</small>';

        try {
          const res = await fetch('/api/search?q=' + encodeURIComponent(query));
          searchCache = await res.json();
          resultsDiv.innerHTML = searchCache.length
            ? searchCache.map((v, idx) => '<div class="result-item"><img src="' + v.thumbnail + '" alt="" /><div class="result-info"><div class="result-title">' + v.title + '</div><small style="color:#94a3b8;">' + v.duration + ' • ' + v.channel + '</small></div><button class="btn" onclick="queueResult(' + idx + ', this)">+ Queue</button></div>').join('')
            : '<small style="color:#94a3b8;">No results found</small>';
        } catch {
          resultsDiv.innerHTML = '<small style="color:#ef4444;">Search failed. Try again.</small>';
        }
      };

      socket.on('room:state', renderMobileState);
    }

    function queueResult(index, btnEl) {
      const song = searchCache[index];
      if (!song) return;

      socket.emit('queue:add', {
        roomId: activeRoomId,
        song: {
          title: song.title,
          youtubeId: song.youtubeId,
          userId,
          nickname
        }
      });

      btnEl.textContent = 'Added!';
      btnEl.disabled = true;
      setTimeout(() => {
        btnEl.textContent = '+ Queue';
        btnEl.disabled = false;
      }, 1200);
    }

    function removeItem(itemId) {
      socket.emit('queue:remove', { roomId: activeRoomId, itemId, userId });
    }

    function sendCmd(action) {
      socket.emit('player:command', { roomId: activeRoomId, action });
    }

    function renderMobileState({ nowPlaying, queue }) {
      document.getElementById('mob-now-playing').textContent = nowPlaying
        ? nowPlaying.title + ' — ' + nowPlaying.nickname
        : 'Nothing playing';

      document.getElementById('mob-queue-list').innerHTML = queue.length
        ? queue.map((item, i) => '<div class="queue-row"><div><strong>#' + (i + 1) + ' ' + item.title + '</strong><br/><small style="color:#94a3b8;">' + item.nickname + '</small></div>' + (item.userId === userId ? '<button class="btn btn-danger" onclick="removeItem(\'' + item.id + '\')">Remove</button>' : '') + '</div>').join('')
        : '<small style="color:#94a3b8;">No songs waiting</small>';
    }
  </script>
</body>
</html>`;

// ================= BACKEND ROUTES & SOCKET.IO =================
const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function broadcastRoomState(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  io.to(roomId).emit('room:state', {
    roomId: room.roomId,
    nowPlaying: room.nowPlaying,
    queue: room.queue
  });
}

function playNextFifo(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  room.nowPlaying = room.queue.length > 0 ? room.queue.shift() : null;
  broadcastRoomState(roomId);
  if (room.tvSocketId) {
    io.to(room.tvSocketId).emit('player:load', room.nowPlaying);
  }
}

// Serve the embedded HTML on root path
app.get('/', (req, res) => {
  res.type('html').send(HTML_PAGE);
});

// YouTube Scraper Search Endpoint
app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json([]);
  try {
    const searchQuery = q.toLowerCase().includes('karaoke') ? q : `${q} karaoke`;
    const result = await yts(searchQuery);
    const videos = result.videos.slice(0, 10).map((v) => ({
      youtubeId: v.videoId,
      title: v.title,
      duration: v.timestamp,
      thumbnail: v.thumbnail,
      channel: v.author.name
    }));
    res.json(videos);
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Failed to search YouTube' });
  }
});

io.on('connection', (socket) => {
  socket.on('room:create', (_, callback) => {
    const roomId = generateRoomCode();
    rooms.set(roomId, { roomId, tvSocketId: socket.id, nowPlaying: null, queue: [] });
    socket.join(roomId);
    callback({ roomId });
  });

  socket.on('room:join', ({ roomId }, callback) => {
    const code = roomId?.toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return callback({ error: 'Room not found' });
    socket.join(code);
    callback({ roomId: code, nowPlaying: room.nowPlaying, queue: room.queue });
  });

  socket.on('queue:add', ({ roomId, song }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    room.queue.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: song.title,
      youtubeId: song.youtubeId,
      userId: song.userId,
      nickname: song.nickname
    });
    if (!room.nowPlaying) {
      playNextFifo(roomId);
    } else {
      broadcastRoomState(roomId);
    }
  });

  socket.on('queue:remove', ({ roomId, itemId, userId }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    room.queue = room.queue.filter((item) => !(item.id === itemId && item.userId === userId));
    broadcastRoomState(roomId);
  });

  socket.on('player:ended', ({ roomId }) => {
    playNextFifo(roomId);
  });

  socket.on('player:command', ({ roomId, action }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    if (action === 'skip') {
      playNextFifo(roomId);
    } else if (room.tvSocketId) {
      io.to(room.tvSocketId).emit('player:command', { action });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Karaoke app running on http://localhost:${PORT}`);
});
