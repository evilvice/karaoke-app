/* Staging repair: preserve stage status and fullscreen without altering playback. */
(function () {
  'use strict';
  function init() {
    var view = document.getElementById('view-stage');
    var column = view && view.querySelector('#host-view .stage-column');
    var player = document.getElementById('yt-player-container');
    var bar = document.querySelector('#host-view .below-stage-bar');
    var ticker = document.getElementById('host-status-ticker');
    var button = document.getElementById('fs-btn');
    if (!column || !bar || !button) return;
    var style = document.createElement('style');
    style.id = 'sb-party-stage-repair';
    style.textContent = `
      #view-stage #host-view .stage-column { position: relative !important; top: auto !important; z-index: 2 !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; border-radius: 0 !important; background: transparent !important; }
      #view-stage #host-view .stage-column::before { display: none !important; content: none !important; }
      #view-stage #host-view .stage-column.sb-player-active { position: sticky !important; top: var(--sb-repair-top, 72px) !important; z-index: 30 !important; background: #080511 !important; }
      #view-stage #host-view #stage { margin: 0 !important; padding: 0 !important; }
      #view-stage #host-view { padding-top: 0 !important; margin-top: 0 !important; }
      #view-stage #host-view .stage-column { padding-top: 0 !important; }
      #view-stage #host-view .below-stage-bar { clear: both !important; }
      #view-stage #host-view #stage, #view-stage #host-view .below-stage-bar { transform: none !important; }
      #view-stage #host-view .below-stage-bar { display: flex !important; position: relative !important; align-items: center !important; gap: 8px !important; width: 100% !important; box-sizing: border-box !important; margin: 0 !important; min-height: 54px !important; padding: 8px 12px !important; background: #10091e !important; z-index: 3 !important; }
      #view-stage #host-view #host-status-ticker { display: block !important; flex: 1 1 auto !important; min-width: 0 !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; }
      #view-stage #host-view #stage-eq { flex: 0 0 auto !important; }
      #view-stage #host-view #fs-btn { flex: 0 0 44px !important; width: 44px !important; height: 44px !important; min-width: 44px !important; padding: 0 !important; display: inline-flex !important; justify-content: center !important; align-items: center !important; font-size: 25px !important; line-height: 1 !important; }
      #view-stage #host-view .stage-column.sb-player-active .below-stage-bar { border-bottom: 2px solid rgba(0,240,255,.6); }
    `;
    document.head.appendChild(style);
    function sync() {
      var playing = !!player && !player.classList.contains('hidden');
      column.classList.toggle('sb-player-active', playing);
      var nav = document.querySelector('.top-nav');
      var navBottom = nav ? Math.max(0, Math.ceil(nav.getBoundingClientRect().bottom)) : 0;
      view.style.setProperty('--sb-repair-top', (navBottom + 4) + 'px');
    }
    function icon() {
      var exiting = document.body.classList.contains('stage-fullscreen');
      var label = exiting ? 'Exit fullscreen' : 'Fullscreen';
      if (button.textContent !== (exiting ? '✕' : '⛶')) button.textContent = exiting ? '✕' : '⛶';
      button.setAttribute('aria-label', label);
      button.title = label;
    }
    sync(); icon();
    if (player) new MutationObserver(sync).observe(player, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(icon).observe(button, { childList: true, characterData: true, subtree: true });
    new MutationObserver(icon).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('scroll', sync, { passive: true });
    if (ticker && !ticker.textContent.trim()) ticker.textContent = 'Host Device Idle';

    // The original inline room:state handler updates the ticker before setting
    // the next track. This listener runs after it and refreshes both values.
    // Keep the original 3.8-second alternation timer and playback logic intact.
    var roomSocket = window.__sbSocket;
    if (roomSocket && typeof roomSocket.on === 'function') {
      roomSocket.on('room:state', function (state) {
        if (!state || document.body.getAttribute('data-role') !== 'host') return;
        var queue = Array.isArray(state.queue) ? state.queue : [];
        var current = state.nowPlaying;
        nowSingingText = current
          ? (state.isPaused ? '⏸ Paused: ' : '🎤 Now Singing: ') + current.title + ' (' + (current.nickname || 'Singer') + ')'
          : 'Host Device Idle';
        upNextText = queue.length && queue[0] && queue[0].title
          ? '🔥 Next Song: ' + queue[0].title + ' (' + (queue[0].nickname || 'Singer') + ')'
          : '';
        tickerStep = 0;
        updateStatusTicker(true);
      });
      roomSocket.on('host:roleChanged', function (state) {
        if (!state || state.role !== 'host') return;
        var queue = Array.isArray(state.queue) ? state.queue : [];
        upNextText = queue.length && queue[0] && queue[0].title
          ? '🔥 Next Song: ' + queue[0].title + ' (' + (queue[0].nickname || 'Singer') + ')'
          : '';
        tickerStep = 0;
        updateStatusTicker(true);
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
