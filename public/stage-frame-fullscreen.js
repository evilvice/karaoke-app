(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const stage = byId('stage');
  const entry = byId('fs-btn');
  const qr = byId('stage-mini-qr-btn');
  const modal = byId('large-qr-modal');
  if (!stage || !entry || !qr || !modal || byId('sb-frame-exit')) return;
  const bar = byId('host-status-ticker') || entry.closest('.below-stage-bar');
  const home = document.createComment('room QR modal location');
  modal.before(home);
  const exit = document.createElement('button');
  exit.id = 'sb-frame-exit';
  exit.type = 'button';
  exit.textContent = '↙';
  exit.setAttribute('aria-label', 'Exit fullscreen');
  exit.title = 'Exit fullscreen';
  exit.hidden = true;
  const ticker = document.createElement('div');
  ticker.id = 'sb-frame-ticker';
  ticker.hidden = true;
  stage.append(exit, ticker);
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  status.className = 'sb-frame-status';
  entry.after(status);
  const css = document.createElement('style');
  css.textContent = `
    .sb-frame-status:empty, #sb-frame-exit[hidden], #sb-frame-ticker[hidden] { display:none!important; }
    body #view-stage #host-view > .stage-column > #stage.sb-frame-fullscreen:fullscreen {
      --sb-fullscreen-footer: calc(36px + env(safe-area-inset-bottom, 0px));
      display:grid!important; place-items:center; position:relative!important;
      inset:0!important; transform:none!important; margin:0!important; padding:0!important;
      width:100%!important; height:100%!important; max-width:none!important; max-height:none!important;
      border:0!important; border-radius:0!important; background:#000!important; box-sizing:border-box;
    }
    body #view-stage #host-view > .stage-column > #stage.sb-frame-fullscreen:fullscreen #yt-player-container {
      display:none!important;
    }
    body #view-stage #host-view > .stage-column > #stage.sb-frame-fullscreen.sb-frame-track:fullscreen #yt-player-container {
      display:block!important; position:absolute!important; inset:0 0 auto!important; width:100%!important;
      height:calc(100% - var(--sb-fullscreen-footer))!important;
      max-width:none!important; max-height:none!important; margin:0!important;
    }
    #stage.sb-frame-fullscreen.sb-frame-track:fullscreen #party-welcome-art { display:none!important; }
    #stage.sb-frame-fullscreen:not(.sb-frame-track):fullscreen #party-welcome-art {
      display:flex!important; visibility:visible!important; opacity:1!important;
    }
    #stage.sb-frame-fullscreen:fullscreen #sb-frame-exit {
      position:absolute; z-index:2147483646; top:max(12px, env(safe-area-inset-top));
      left:max(12px, env(safe-area-inset-left)); width:48px; height:48px;
      display:grid; place-items:center; padding:0; border:1px solid currentColor;
      border-radius:12px; color:#fff; background:#141322; font-size:24px; cursor:pointer;
    }
    #stage.sb-frame-fullscreen:fullscreen #sb-frame-ticker {
      position:absolute; inset:auto 0 0; z-index:10; box-sizing:border-box;
      height:var(--sb-fullscreen-footer);
      padding:7px max(clamp(16px, 4vw, 40px), env(safe-area-inset-right, 0px))
        env(safe-area-inset-bottom, 0px) max(clamp(16px, 4vw, 40px), env(safe-area-inset-left, 0px));
      border-top:1px solid rgba(187, 168, 218, .13);
      background:linear-gradient(180deg, #09080e, #100e18);
      color:#d9d4e2; text-align:center;
      font-size:clamp(13px, 2.4vmin, 16px); font-weight:500; line-height:21px;
      letter-spacing:.015em; font-variant-emoji:text;
      white-space:nowrap; text-overflow:ellipsis; overflow:hidden; pointer-events:none;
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
  function updateDisplay() {
    if (document.fullscreenElement !== stage) return;
    stage.classList.toggle('sb-frame-track', Boolean(track()));
    stage.classList.toggle('sb-frame-room', hostRoom());
    const parts = [];
    const walk = node => {
      if (node.nodeType === 3) { parts.push(node.textContent); return; }
      if (node.nodeType !== 1 || node === status || node.matches('button, svg, [hidden], .hidden, [aria-hidden="true"]')) return;
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return;
      node.childNodes.forEach(walk);
    };
    bar?.childNodes.forEach(walk);
    const text = parts.join(' ').replace(/\s+/g, ' ').trim() || (track() ? 'Now singing' : 'Waiting for a song');
    if (ticker.textContent !== text) ticker.textContent = text;
  }
  let orientationRequested = false;
  let orientationEpoch = 0;
  function unlock() {
    if (!orientationRequested) return;
    orientationRequested = false;
    ++orientationEpoch;
    try { screen.orientation?.unlock?.(); } catch { /* device does not permit orientation control */ }
  }
  async function lockLandscape() {
    if (!screen.orientation?.lock || document.fullscreenElement !== stage) return;
    const epoch = ++orientationEpoch;
    orientationRequested = true;
    try {
      await screen.orientation.lock('landscape');
      if (epoch !== orientationEpoch && document.fullscreenElement !== stage) screen.orientation.unlock?.();
    } catch { /* fullscreen remains usable with manual rotation */ }
  }
  function sync() {
    const full = document.fullscreenElement === stage;
    const wasFull = stage.classList.contains('sb-frame-fullscreen');
    document.body.classList.remove('stage-fullscreen');
    stage.classList.toggle('sb-frame-fullscreen', full);
    exit.hidden = !full;
    ticker.hidden = !full;
    if (full) {
      if (modal.parentNode !== stage) stage.append(modal);
      updateDisplay();
      if (!wasFull && !qrOpen()) exit.focus({ preventScroll: true });
    } else {
      unlock();
      stage.classList.remove('sb-frame-track', 'sb-frame-room');
      if (modal.parentNode === stage && home.parentNode) home.after(modal);
      if (wasFull && !qrOpen()) entry.focus({ preventScroll: true });
    }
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
      else if (typeof stage.requestFullscreen !== 'function') status.textContent = 'Fullscreen is not available in this browser.';
      else {
        await stage.requestFullscreen();
        void lockLandscape();
      }
    } catch {
      status.textContent = 'Could not change fullscreen. Try again from the Stage.';
    } finally {
      pending = false;
      sync();
    }
  }
  window.toggleFullscreen = toggle;
  entry.onclick = null;
  entry.removeAttribute('onclick');
  entry.dataset.sbFrameRevision = '2';
  entry.addEventListener('click', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    void toggle(event);
  }, { capture: true });
  exit.onclick = toggle;
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', sync);
  window.addEventListener('popstate', sync);
  window.addEventListener('orientationchange', sync, { passive: true });
  const observer = new MutationObserver(updateDisplay);
  if (bar) observer.observe(bar, { subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['class','style','hidden','aria-hidden'] });
  for (const node of [qr, byId('yt-player-container'), byId('party-welcome-art')]) {
    if (node) observer.observe(node, { attributes:true, childList:true, attributeFilter:['class','style','hidden','src'], subtree:node.id === 'yt-player-container' });
  }
  sync();
})();
