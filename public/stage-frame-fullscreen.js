(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const stage = byId('stage');
  const entry = byId('fs-btn');
  const qr = byId('stage-mini-qr-btn');
  const modal = byId('large-qr-modal');
  if (!stage || !entry || !qr || !modal || byId('sb-frame-exit')) return;
  const home = document.createComment('room QR modal location');
  modal.before(home);
  const exit = document.createElement('button');
  exit.id = 'sb-frame-exit';
  exit.type = 'button';
  exit.textContent = '⤢';
  exit.setAttribute('aria-label', 'Exit fullscreen');
  exit.title = 'Exit fullscreen';
  exit.hidden = true;
  stage.append(exit);
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  status.className = 'sb-frame-status';
  entry.after(status);
  const css = document.createElement('style');
  css.textContent = `
    .sb-frame-status:empty, #sb-frame-exit[hidden] { display:none!important; }
    body #view-stage #host-view > .stage-column > #stage.sb-frame-fullscreen:fullscreen {
      display:grid!important; place-items:center; position:relative!important;
      inset:0!important; transform:none!important; margin:0!important; padding:0!important;
      width:100%!important; height:100%!important; max-width:none!important; max-height:none!important;
      border:0!important; border-radius:0!important; background:#000!important; box-sizing:border-box;
    }
    body #view-stage #host-view > .stage-column > #stage.sb-frame-fullscreen:fullscreen #yt-player-container {
      display:block!important; position:absolute!important; inset:0!important; width:100%!important;
      height:100%!important; max-width:none!important; max-height:none!important; margin:0!important;
    }
    #stage.sb-frame-fullscreen:fullscreen #party-welcome-art { display:none!important; }
    #stage.sb-frame-fullscreen:fullscreen #sb-frame-exit {
      position:absolute; z-index:2147483646; top:max(12px, env(safe-area-inset-top));
      left:max(12px, env(safe-area-inset-left)); width:48px; height:48px;
      display:grid; place-items:center; padding:0; border:1px solid currentColor;
      border-radius:12px; color:#fff; background:#141322; font-size:24px; cursor:pointer;
    }
    #stage.sb-frame-fullscreen:fullscreen #stage-mini-qr-btn { z-index:2147483645; }
    #stage.sb-frame-fullscreen:fullscreen.sb-frame-room #stage-mini-qr-btn { display:grid!important; visibility:visible!important; opacity:1!important; }
    #stage.sb-frame-fullscreen:fullscreen #large-qr-modal:not(.hidden) {
      position:absolute!important; inset:0!important; z-index:2147483647!important;
      overflow:auto; padding:12px; box-sizing:border-box;
    }
    #stage.sb-frame-fullscreen:fullscreen #large-qr-canvas {
      max-width:min(58vw, 45vh); max-height:45vh; height:auto;
    }
  `;
  document.head.append(css);
  const track = () => typeof currentTrackId === 'undefined' ? null : currentTrackId;
  const room = () => typeof activeRoomId === 'undefined' ? null : activeRoomId;
  const hostRoom = () => typeof isHostDevice !== 'undefined' && isHostDevice && Boolean(room());
  const qrOpen = () => !modal.classList.contains('hidden');
  const open = window.openLargeQrModal;
  const close = window.closeLargeQrModal;
  let openedFor = null;
  if (typeof open === 'function' && typeof close === 'function') {
    window.openLargeQrModal = function (...args) {
      if (qrOpen()) return;
      openedFor = { room: room(), track: track() };
      return open.apply(this, args);
    };
    window.closeLargeQrModal = function (...args) {
      if (!openedFor || openedFor.room !== room() || openedFor.track !== track()) {
        if (typeof wasPausedByQrModal !== 'undefined') wasPausedByQrModal = false;
      }
      openedFor = null;
      return close.apply(this, args);
    };
  }
  function sync() {
    const full = document.fullscreenElement === stage;
    const wasFull = stage.classList.contains('sb-frame-fullscreen');
    document.body.classList.remove('stage-fullscreen');
    stage.classList.toggle('sb-frame-fullscreen', full);
    stage.classList.toggle('sb-frame-room', full && hostRoom());
    exit.hidden = !full;
    if (full && modal.parentNode !== stage) stage.append(modal);
    if (!full && modal.parentNode === stage && home.parentNode) home.after(modal);
    if (full && !wasFull && !qrOpen()) exit.focus({ preventScroll: true });
    if (!full && wasFull && !qrOpen()) entry.focus({ preventScroll: true });
  }
  let pending = false;
  async function toggle(event) {
    event?.preventDefault();
    if (pending) return;
    status.textContent = '';
    pending = true;
    try {
      if (document.fullscreenElement === stage) await document.exitFullscreen();
      else if (document.fullscreenElement) return;
      else if (!track()) status.textContent = 'Start a song to use fullscreen.';
      else if (typeof stage.requestFullscreen !== 'function') status.textContent = 'Fullscreen is not available in this browser.';
      else await stage.requestFullscreen();
    } catch {
      status.textContent = 'Could not change fullscreen. Try again from the Stage.';
    } finally {
      pending = false;
      sync();
    }
  }
  window.toggleFullscreen = toggle;
  entry.onclick = toggle;
  exit.onclick = toggle;
  document.addEventListener('fullscreenchange', sync);
  window.addEventListener('pageshow', sync);
  new MutationObserver(() => {
    if (document.fullscreenElement === stage) stage.classList.toggle('sb-frame-room', hostRoom());
  }).observe(qr, { attributes: true, attributeFilter: ['class', 'hidden'] });
  sync();
})();
