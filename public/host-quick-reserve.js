/* Staging-only host convenience controls. Does not alter guest controls or player internals. */
(function () {
  'use strict';
  function init() {
    var host = document.getElementById('host-view');
    var form = document.getElementById('host-search-form');
    var socket = window.__sbSocket;
    if (!host || !form || !socket || typeof window.hostReserveSong !== 'function') return;
    var controls = host.querySelector('#host-sidebar .controls-row');
    var play = controls && controls.querySelector('button[onclick="hostCmd(\'resume\')"]');
    var pause = controls && controls.querySelector('button[onclick="hostCmd(\'pause\')"]');
    if (!play || !pause) return;
    var style = document.createElement('style');
    style.id = 'sb-three-host-controls';
    style.textContent = '#view-stage #host-view #host-sidebar .controls-row{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important}#view-stage #host-view #host-sidebar .controls-row .btn{min-width:0!important;width:100%!important;display:flex!important;align-items:center!important;justify-content:center!important;text-align:center!important;padding:10px 4px!important;font-size:clamp(12px,2.8vw,17px)!important;white-space:nowrap!important}';
    document.head.appendChild(style);
    pause.hidden = true;
    pause.style.setProperty('display','none','important');
    play.removeAttribute('onclick');
    var paused = true;
    function showState(playing) {
      paused = !playing;
      play.textContent = playing ? '⏸ Pause' : '▶ Play';
      play.setAttribute('aria-label', playing ? 'Pause current song' : 'Play current song');
      play.title = playing ? 'Pause' : 'Play';
    }
    showState(false);
    play.addEventListener('click', function () {
      if (typeof window.hostCmd === 'function') window.hostCmd(paused ? 'resume' : 'pause');
    });
    socket.on('room:state', function (state) {
      if (!state || document.body.getAttribute('data-role') !== 'host') return;
      showState(Boolean(state.nowPlaying && !state.isPaused));
    });
    // Reflect YouTube's actual state, including buffering and video end.
    setInterval(function () {
      if (document.hidden || document.body.getAttribute('data-role') !== 'host') return;
      try {
        if (typeof ytPlayer !== 'undefined' && ytPlayer && typeof ytPlayer.getPlayerState === 'function' && typeof YT !== 'undefined' && YT.PlayerState) {
          var state = ytPlayer.getPlayerState();
          if (state === YT.PlayerState.PLAYING) showState(true);
          else if (state === YT.PlayerState.PAUSED || state === YT.PlayerState.ENDED || state === YT.PlayerState.CUED) showState(false);
        }
      } catch (_) {}
    }, 900);

    var reserveOriginal = window.hostReserveSong;
    var creating = null;
    function ensureRoom() {
      if (typeof activeRoomId !== 'undefined' && activeRoomId) return Promise.resolve(activeRoomId);
      if (creating) return creating;
      creating = new Promise(function (resolve, reject) {
        function create() {
          socket.emit('room:create', {userId: userId, nickname: nickname || 'Host Device'}, function (res) {
            if (!res || !res.roomId) return reject(new Error('Room creation failed'));
            activeRoomId = res.roomId;
            document.getElementById('stage-entry-buttons').classList.add('hidden');
            document.getElementById('host-transfer-card').classList.remove('hidden');
            document.getElementById('idle-message').textContent = '🎉 Hosting Room ' + activeRoomId + ' — Scan QR or search below!';
            nowSingingText = 'Room ' + activeRoomId + ' Ready — Search or Scan QR';
            updateStatusTicker(true);
            renderQrGraphic(activeRoomId);
            if (!ytPlayer && window.YT && window.YT.Player) createYtPlayerInstance();
            resolve(activeRoomId);
          });
        }
        if (socket.connected) create();
        else socket.once('connect', create);
      }).finally(function () { creating = null; });
      return creating;
    }
    window.hostReserveSong = async function (id, button) {
      if (!button || button.disabled) return;
      if (typeof activeRoomId !== 'undefined' && activeRoomId) return reserveOriginal(id, button);
      button.disabled = true;
      var old = button.textContent;
      button.textContent = 'Starting room…';
      try {
        await ensureRoom();
        button.disabled = false;
        reserveOriginal(id, button);
      } catch (_) {
        button.disabled = false;
        button.textContent = old;
        alert('Could not start the room. Please try reserving again.');
      }
    };
    // Existing live-search handler is already allowed to search before hosting.
    // Keep its autocomplete and cache logic unchanged.
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
