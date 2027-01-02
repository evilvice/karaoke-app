/* Host stage layout: only the common wrapper sticks; the media and toolbar occupy separate rows. */
(function () {
  'use strict';
  function init() {
    var view = document.getElementById('view-stage');
    var column = view && view.querySelector('#host-view .stage-column');
    var stage = document.getElementById('stage');
    var player = document.getElementById('yt-player-container');
    var button = document.getElementById('fs-btn');
    var nav = document.querySelector('.app-wrap > .top-nav');
    if (!column || !stage || !player || !button || !column.querySelector('.below-stage-bar') || document.getElementById('sb-party-stage-repair')) return;
    var style = document.createElement('style');
    style.id = 'sb-party-stage-repair';
    style.textContent = `
      body:not(.stage-fullscreen):has(#view-stage:not(.hidden) #host-view:not(.hidden)) .app-wrap > .top-nav {
        background-color: #10091e !important; z-index: 1000 !important;
      }
      body:not(.stage-fullscreen) #view-stage #host-view { padding-top: 0 !important; margin-top: 0 !important; }
      body:not(.stage-fullscreen) #view-stage #host-view > .stage-column {
        display: flex !important; flex-direction: column !important; align-items: stretch !important;
        justify-content: flex-start !important; gap: 0 !important; min-width: 0;
        position: relative !important; inset: auto !important; z-index: 2 !important;
        margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; max-height: none !important;
        overflow: visible !important; isolation: isolate !important; box-shadow: none !important;
        border-radius: 0 !important; background: #080511 !important;
      }
      body:not(.stage-fullscreen) #view-stage #host-view > .stage-column.sb-player-active {
        position: sticky !important; top: var(--sb-repair-top, 0px) !important; z-index: 30 !important;
      }
      body:not(.stage-fullscreen) #view-stage #host-view > .stage-column::before,
      body:not(.stage-fullscreen) #view-stage #host-view > .stage-column::after { content: none !important; display: none !important; }
      body:not(.stage-fullscreen) #view-stage #host-view > .stage-column > #stage {
        display: block !important; position: relative !important; inset: auto !important; transform: none !important;
        flex: none !important; margin: 0 !important; padding: 0 !important; width: 100% !important;
        height: auto !important; min-height: 0 !important; max-height: none !important;
        aspect-ratio: auto !important; box-sizing: border-box !important; overflow: hidden !important; z-index: 0 !important;
      }
      body:not(.stage-fullscreen) #view-stage #host-view #stage > #party-welcome-art:not(.hidden) {
        position: relative !important; inset: auto !important; transform: none !important;
        width: 100% !important; height: auto !important; box-sizing: border-box !important; margin: 0 !important;
      }
      body:not(.stage-fullscreen) #view-stage #host-view #stage > #yt-player-container:not(.hidden) {
        display: block !important; position: relative !important; inset: auto !important; transform: none !important;
        width: 100% !important; height: auto !important; min-height: 0 !important; max-height: none !important;
        margin: 0 !important; padding: 0 !important; box-sizing: border-box !important; aspect-ratio: 16 / 9; overflow: hidden;
      }
      body:not(.stage-fullscreen) #view-stage #host-view #yt-player-container > #yt-player,
      body:not(.stage-fullscreen) #view-stage #host-view #yt-player-container iframe {
        position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important;
      }
      body:not(.stage-fullscreen) #view-stage #host-view > .stage-column > .below-stage-bar {
        display: flex !important; position: relative !important; inset: auto !important; transform: none !important;
        align-items: center !important; gap: 8px !important; width: 100% !important; box-sizing: border-box !important;
        flex: none !important; margin: 0 !important; height: auto !important; min-height: 54px !important; max-height: none !important;
        padding: 6px 12px !important; background: #10091e !important; z-index: 1 !important; visibility: visible !important;
      }
      #view-stage #host-view #host-status-ticker { display: block !important; flex: 1 1 auto !important; min-width: 0 !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; }
      #view-stage #host-view #stage-eq { flex: 0 0 auto !important; }
      #view-stage #host-view #fs-btn { flex: 0 0 44px !important; width: 44px !important; height: 44px !important; min-width: 44px !important; padding: 0 !important; display: inline-flex !important; justify-content: center !important; align-items: center !important; font-size: 25px !important; line-height: 1 !important; }
      body:not(.stage-fullscreen) #view-stage #host-view > .stage-column.sb-player-active > .below-stage-bar { border-bottom: 2px solid rgba(0,240,255,.6); }
    `;
    document.head.appendChild(style);
    function sync() {
      // Keep the complete stage and status bar sticky in idle and playback modes.
      column.classList.add('sb-player-active');
      var offset = nav ? Math.max(0, Math.ceil(nav.getBoundingClientRect().bottom)) : 0;
      var value = offset + 'px';
      if (view.style.getPropertyValue('--sb-repair-top') !== value) view.style.setProperty('--sb-repair-top', value);
    }
    function icon() {
      var exiting = document.body.classList.contains('stage-fullscreen');
      var label = exiting ? 'Exit fullscreen' : 'Fullscreen';
      var glyph = exiting ? 'Exit fullscreen' : 'Fullscreen';
      button.dataset.sbWordLabel = 'true';
      if (button.textContent !== glyph) button.textContent = glyph;
      button.setAttribute('aria-label', label);
      button.title = label;
    }
    sync(); icon();
    new MutationObserver(sync).observe(player, {attributes: true, attributeFilter: ['class']});
    new MutationObserver(icon).observe(button, {childList: true, characterData: true, subtree: true});
    new MutationObserver(function () { icon(); sync(); }).observe(document.body, {attributes: true, attributeFilter: ['class']});
    window.addEventListener('resize', sync, {passive: true});
    window.addEventListener('scroll', sync, {passive: true});
    if (nav && window.ResizeObserver) new ResizeObserver(sync).observe(nav);

    var ticker = document.getElementById('host-status-ticker');
    if (ticker && !ticker.textContent.trim()) ticker.textContent = 'Host Device Idle';
    var roomSocket = window.__sbSocket;
    if (!roomSocket || typeof roomSocket.on !== 'function' || typeof updateStatusTicker !== 'function') return;
    function refresh(state) {
      var next = Array.isArray(state.queue) && state.queue[0];
      upNextText = next && next.title ? '🔥 Next Song: ' + next.title + ' (' + (next.nickname || 'Singer') + ')' : '';
      if (!upNextText) tickerStep = 0;
      updateStatusTicker(true);
    }
    roomSocket.on('room:state', function (state) {
      if (state && document.body.getAttribute('data-role') === 'host') refresh(state);
    });
    roomSocket.on('host:roleChanged', function (state) {
      if (state && state.role === 'host') refresh(state);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})();
