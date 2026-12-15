(function () {
  // 0. KADA MOONWALK SPLASH SCREEN (0% Left -> 100% Right)
  (function initKadaMoonwalkSplash() {
    if (document.getElementById('sb-kada-splash')) return;

    // Skip splash if joining directly via QR/room link or already shown this session
    const params = new URLSearchParams(window.location.search);
    if (params.get('room') || params.get('mode') === 'join') return;
    if (sessionStorage.getItem('sb_splash_shown') === '1') return;
    sessionStorage.setItem('sb_splash_shown', '1');

    const splashStyle = document.createElement('style');
    splashStyle.textContent = `
      #sb-kada-splash {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: radial-gradient(circle at 50% 40%, #1b0a38 0%, #070312 75%);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        transition: opacity 0.45s ease, visibility 0.45s ease;
      }
      #sb-kada-splash.is-done {
        opacity: 0;
        visibility: hidden;
        pointer-events: none;
      }
      .sb-splash-logo {
        width: 88px;
        height: 88px;
        border-radius: 50%;
        object-fit: cover;
        object-position: center 42%;
        border: 2px solid #ff007f;
        box-shadow: 0 0 24px rgba(255, 0, 127, 0.6), 0 0 40px rgba(0, 240, 255, 0.35);
        margin-bottom: 12px;
        animation: sbLogoPulse 1.4s ease-in-out infinite alternate;
      }
      @keyframes sbLogoPulse {
        0% { transform: scale(0.95); }
        100% { transform: scale(1.04); }
      }
      .sb-splash-title {
        font-size: 1.55rem;
        font-weight: 900;
        letter-spacing: 1px;
        color: #fff;
        text-shadow: 0 0 14px rgba(255, 0, 127, 0.7);
      }
      .sb-splash-title span {
        background: linear-gradient(90deg, #ff2a85, #c084fc, #38bdf8);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
      }
      .sb-splash-sub {
        font-size: 0.78rem;
        font-weight: 700;
        color: #94a3b8;
        letter-spacing: 1.6px;
        text-transform: uppercase;
        margin: 4px 0 34px;
      }

      /* Full-width stage floor track for Kada's Moonwalk */
      .sb-moonwalk-stage {
        position: relative;
        width: 100%;
        height: 150px;
        display: flex;
        align-items: flex-end;
      }
      .sb-moonwalk-floor {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 16px;
        height: 6px;
        background: rgba(255, 255, 255, 0.12);
        box-shadow: 0 0 14px rgba(0, 240, 255, 0.25);
      }
      .sb-moonwalk-fill {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #ff007f, #a855f7, #00f0ff);
        box-shadow: 0 0 16px #00f0ff;
        transition: width 0.08s linear;
      }

      /* Kada Mover Container: starts at 0% left, glides backward to right */
      #sb-kada-walker {
        position: absolute;
        bottom: 18px;
        left: 0%;
        transform: translateX(-15%);
        width: 112px;
        height: 132px;
        pointer-events: none;
        will-change: left;
      }
      .sb-kada-body-rig {
        width: 100%;
        height: 100%;
        transform-origin: bottom center;
        animation: sbMoonwalkBounce 0.42s ease-in-out infinite alternate;
      }
      @keyframes sbMoonwalkBounce {
        0%   { transform: translateY(0px) rotate(-6deg); }
        100% { transform: translateY(-6px) rotate(-2deg); }
      }
      .sb-leg-front {
        transform-origin: 54px 86px;
        animation: sbMoonwalkLegA 0.42s ease-in-out infinite alternate;
      }
      .sb-leg-back {
        transform-origin: 68px 86px;
        animation: sbMoonwalkLegB 0.42s ease-in-out infinite alternate;
      }
      @keyframes sbMoonwalkLegA {
        0%   { transform: rotate(22deg) translateY(-2px); }
        100% { transform: rotate(-18deg) translateY(0px); }
      }
      @keyframes sbMoonwalkLegB {
        0%   { transform: rotate(-20deg) translateY(0px); }
        100% { transform: rotate(20deg) translateY(-3px); }
      }
      .sb-sparkle-trail {
        position: absolute;
        bottom: 24px;
        font-size: 1rem;
        font-weight: 900;
        color: #fde047;
        text-shadow: 0 0 8px #ff007f;
        pointer-events: none;
        animation: sbTrailFade 0.9s ease-out forwards;
      }
      @keyframes sbTrailFade {
        0%   { opacity: 1; transform: translate(0, 0) scale(0.8); }
        100% { opacity: 0; transform: translate(-28px, -26px) scale(1.25); }
      }
      .sb-splash-pct {
        margin-top: 10px;
        font-size: 0.95rem;
        font-weight: 900;
        letter-spacing: 1.5px;
        color: #00f0ff;
      }
    `;
    document.head.appendChild(splashStyle);

    const splash = document.createElement('div');
    splash.id = 'sb-kada-splash';
    splash.innerHTML = `
      <img src="/logo.webp" alt="SingBarkada" class="sb-splash-logo" />
      <div class="sb-splash-title">SING <span>BARKADA</span></div>
      <div class="sb-splash-sub">Warming Up The Stage...</div>

      <div class="sb-moonwalk-stage" id="sb-moonwalk-stage">
        <div class="sb-moonwalk-floor">
          <div class="sb-moonwalk-fill" id="sb-moonwalk-fill"></div>
        </div>

        <!-- Kada facing LEFT while gliding backward to the RIGHT -->
        <div id="sb-kada-walker">
          <svg class="sb-kada-body-rig" viewBox="0 0 120 140" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="kadaMicHead" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#e2e8f0"/>
                <stop offset="100%" stop-color="#64748b"/>
              </linearGradient>
              <linearGradient id="kadaBody" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#f8fafc"/>
                <stop offset="100%" stop-color="#94a3b8"/>
              </linearGradient>
              <linearGradient id="kadaJacket" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#ff007f"/>
                <stop offset="100%" stop-color="#ec4899"/>
              </linearGradient>
            </defs>

            <!-- Back Arm (pointing left / Smooth Criminal pose) -->
            <path d="M46 66 Q24 62 14 54" stroke="#1e293b" stroke-width="8" stroke-linecap="round" fill="none"/>
            <circle cx="13" cy="53" r="6" fill="#ffffff"/>

            <!-- Back Leg + Yellow Sneaker -->
            <g class="sb-leg-back">
              <path d="M68 88 L74 114" stroke="#0f172a" stroke-width="9" stroke-linecap="round"/>
              <rect x="58" y="110" width="22" height="11" rx="5" fill="#facc15" stroke="#ffffff" stroke-width="1.5"/>
            </g>

            <!-- Front Leg + Yellow Sneaker -->
            <g class="sb-leg-front">
              <path d="M54 88 L48 114" stroke="#1e293b" stroke-width="9" stroke-linecap="round"/>
              <rect x="33" y="110" width="22" height="11" rx="5" fill="#fde047" stroke="#ffffff" stroke-width="1.5"/>
            </g>

            <!-- Microphone Torso + Pink/Cyan Varsity Jacket -->
            <rect x="42" y="42" width="38" height="48" rx="14" fill="url(#kadaBody)"/>
            <path d="M40 54 Q61 50 82 54 L84 86 Q61 90 38 86 Z" fill="url(#kadaJacket)" stroke="#00f0ff" stroke-width="2"/>
            <rect x="56" y="54" width="10" height="33" fill="#0f172a"/>

            <!-- Mic Grille Head + Party Hat -->
            <rect x="40" y="16" width="42" height="30" rx="15" fill="url(#kadaMicHead)" stroke="#334155" stroke-width="1.5"/>
            <line x1="40" y1="31" x2="82" y2="31" stroke="#00f0ff" stroke-width="2.5"/>
            <polygon points="62,16 74,2 78,18" fill="#a855f7" stroke="#fde047" stroke-width="1.5"/>
            <circle cx="75" cy="2" r="3" fill="#fde047"/>

            <!-- Cute Eyes Looking Left -->
            <circle cx="51" cy="56" r="5" fill="#0f172a"/>
            <circle cx="49.5" cy="54.5" r="1.8" fill="#ffffff"/>
            <circle cx="65" cy="56" r="5" fill="#0f172a"/>
            <circle cx="63.5" cy="54.5" r="1.8" fill="#ffffff"/>
            <path d="M53 65 Q58 70 63 65" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round" fill="none"/>

            <!-- Front Arm Holding "Cheer me!" Neon Placard -->
            <path d="M76 66 Q90 62 92 48" stroke="#1e293b" stroke-width="8" stroke-linecap="round" fill="none"/>
            <rect x="90" y="34" width="4" height="18" rx="2" fill="#334155"/>
            <rect x="68" y="12" width="48" height="24" rx="7" fill="#0f0722" stroke="#ff007f" stroke-width="2"/>
            <text x="92" y="27" text-anchor="middle" fill="#fde047" font-size="8.5" font-weight="900" font-family="sans-serif">Cheer me!</text>
          </svg>
        </div>
      </div>

      <div class="sb-splash-pct" id="sb-splash-pct">0%</div>
    `;
    document.body.appendChild(splash);

    const walker = document.getElementById('sb-kada-walker');
    const fill = document.getElementById('sb-moonwalk-fill');
    const pctEl = document.getElementById('sb-splash-pct');
    const stage = document.getElementById('sb-moonwalk-stage');
    const notes = ['♪', '♫', '✨', '♬'];

    let pct = 0;
    let lastSparklePct = 0;

    const timer = setInterval(() => {
      pct += 2;
      if (pct > 100) pct = 100;

      const visualLeft = (pct * 0.82).toFixed(1) + '%';
      if (walker) walker.style.left = visualLeft;
      if (fill) fill.style.width = pct + '%';
      if (pctEl) pctEl.textContent = pct + '%';

      if (stage && pct - lastSparklePct >= 10 && pct < 98) {
        lastSparklePct = pct;
        const spark = document.createElement('span');
        spark.className = 'sb-sparkle-trail';
        spark.textContent = notes[Math.floor(Math.random() * notes.length)];
        spark.style.left = visualLeft;
        stage.appendChild(spark);
        setTimeout(() => spark.remove(), 900);
      }

      if (pct >= 100) {
        clearInterval(timer);
        setTimeout(() => {
          splash.classList.add('is-done');
          setTimeout(() => splash.remove(), 500);
        }, 250);
      }
    }, 38);
  })();

  // 1. Inject Stage News Banner + Sticky Video Stage + Search Notes + Stage QR CSS
  const style = document.createElement('style');
  style.textContent = `
    :root {
      --sb-header-h: 58px;
    }

    .stage-news-wrap {
      width: 100%;
      padding: 8px 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      position: relative;
      z-index: 10;
    }
    .stage-news-wrap.hidden {
      display: none !important;
    }

    /* Fix ancestor overflow & flex-stretch so .stage-column stays pinned below header on mobile */
    @media (max-width: 819px) {
      html, body, #view-stage, #host-view, .main-container {
        overflow: visible !important;
        overflow-x: clip !important;
      }
      #host-view {
        display: flex !important;
        flex-direction: column !important;
        align-items: stretch !important;
        height: auto !important;
        min-height: 0 !important;
      }
      body.has-stage-news .stage-column {
        padding-top: 0 !important;
      }
      .stage-column {
        position: -webkit-sticky !important;
        position: sticky !important;
        top: var(--sb-header-h, 58px) !important;
        align-self: flex-start !important;
        width: 100% !important;
        z-index: 25 !important;
        background: #070312 !important;
        padding-bottom: 6px;
      }
    }

    @media (min-width: 820px) {
      .stage-news-wrap {
        padding: 10px 14px;
      }
      body.has-stage-news #host-view {
        height: calc(100dvh - 116px) !important;
        padding-top: 0 !important;
      }
    }

    body.stage-fullscreen .stage-news-wrap {
      display: none !important;
    }

    .stage-news-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      padding: 8px 12px;
      border-radius: 12px;
      background: linear-gradient(90deg, rgba(255, 0, 127, 0.22), rgba(0, 240, 255, 0.18));
      border: 1px solid rgba(253, 224, 71, 0.55);
      box-shadow: 0 4px 18px rgba(255, 0, 127, 0.25);
      color: #fef08a;
      font-size: 0.88rem;
      font-weight: 700;
      line-height: 1.25;
    }
    .stage-news-viewport {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      position: relative;
      display: flex;
      align-items: center;
    }
    .stage-news-track {
      display: inline-block;
      white-space: nowrap;
      line-height: 1.25;
      will-change: transform;
    }
    .stage-news-track.is-scrolling {
      padding-left: 100%;
      animation: sbNewsMarquee var(--marquee-dur, 14s) linear infinite;
    }
    .stage-news-banner:hover .stage-news-track.is-scrolling {
      animation-play-state: paused;
    }
    @keyframes sbNewsMarquee {
      0%   { transform: translateX(0); }
      100% { transform: translateX(-100%); }
    }
    .stage-news-close {
      background: rgba(255, 255, 255, 0.14);
      border: none;
      color: #fff;
      border-radius: 6px;
      width: 24px;
      height: 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 0.8rem;
      cursor: pointer;
      flex-shrink: 0;
    }

    /* Bright Floating Music Note Bubbles inside Search Input Box */
    .sb-search-note-wrap {
      position: relative;
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
    }
    .sb-search-note-wrap > input {
      width: 100%;
      position: relative;
      z-index: 1;
    }
    .sb-search-note-layer {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      border-radius: 10px;
      z-index: 5;
    }
    .sb-note-bubble {
      position: absolute;
      right: 10px;
      font-weight: 900;
      user-select: none;
      pointer-events: none;
      opacity: 0;
      will-change: transform, opacity;
      animation: sbNoteDrift var(--note-dur, 3.4s) ease-out forwards;
    }
    @keyframes sbNoteDrift {
      0% {
        opacity: 0;
        transform: translate3d(0, 6px, 0) scale(0.75) rotate(0deg);
      }
      15% {
        opacity: 1;
      }
      55% {
        opacity: 0.65;
        transform: translate3d(calc(var(--note-travel, -110px) * 0.6), var(--note-wobble, -7px), 0) scale(1.05) rotate(-10deg);
      }
      100% {
        opacity: 0;
        transform: translate3d(var(--note-travel, -110px), calc(var(--note-wobble, -7px) * -0.8), 0) scale(1.2) rotate(12deg);
      }
    }

    /* Stage QR Badge (Visible on BOTH Mobile & Wide Screens when room is active & idle/paused) */
    #stage #stage-qr-badge {
      display: flex !important;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      position: absolute;
      top: 50%;
      right: 12px;
      transform: translateY(-50%);
      z-index: 22;
      background: rgba(12, 5, 24, 0.90);
      backdrop-filter: blur(10px);
      border: 1.5px solid #00f0ff;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.78), 0 0 14px rgba(0, 240, 255, 0.32);
      border-radius: 12px;
      padding: 7px 8px;
      width: 104px;
      text-align: center;
      transition: opacity 0.25s ease, transform 0.25s ease;
    }
    #stage #stage-qr-badge.hidden,
    #stage #stage-qr-badge.sb-qr-playing-hidden {
      display: none !important;
      opacity: 0;
      pointer-events: none;
    }
    #stage #stage-qr-badge .stage-qr-header {
      justify-content: center;
      margin-bottom: 4px;
      font-size: 0.6rem;
    }
    #stage #stage-qr-badge .stage-qr-canvas {
      padding: 4px;
    }
    #stage #stage-qr-badge .stage-qr-canvas img,
    #stage #stage-qr-badge .stage-qr-canvas canvas {
      width: 78px !important;
      height: 78px !important;
    }
    #stage #stage-qr-badge .stage-qr-code {
      margin-top: 4px;
      font-size: 0.76rem;
      letter-spacing: 1.8px;
    }
    @media (min-width: 820px) {
      #stage #stage-qr-badge {
        top: 16px;
        right: 16px;
        transform: none;
        width: 122px;
        padding: 9px;
      }
      #stage #stage-qr-badge .stage-qr-canvas img,
      #stage #stage-qr-badge .stage-qr-canvas canvas {
        width: 94px !important;
        height: 94px !important;
      }
    }

    /* Shift idle stage logo to the left when the QR badge is visible on the right */
    #stage.sb-stage-has-qr #party-welcome-art {
      padding-right: 118px;
      max-width: 100%;
    }
    #stage.sb-stage-has-qr #party-welcome-art .stage-logo-hero {
      width: clamp(86px, 20vw, 175px);
    }
    @media (min-width: 820px) {
      #stage.sb-stage-has-qr #party-welcome-art {
        padding-right: 0;
        max-width: 420px;
      }
    }
  `;
  document.head.appendChild(style);

  // Sync exact top navbar bottom offset so sticky video stage locks right below it
  function syncHeaderHeightVar() {
    const headerEl = document.querySelector('header, .top-nav, .topbar, .navbar');
    if (headerEl) {
      const rect = headerEl.getBoundingClientRect();
      const offset = Math.round(rect.height || rect.bottom);
      if (offset > 30) {
        document.documentElement.style.setProperty('--sb-header-h', offset + 'px');
      }
    }
  }
  syncHeaderHeightVar();

  // 2. Rename "QR & Room Code" menu item to "Join Room Here"
  function renameQrNavItems() {
    const navQr = document.getElementById('nav-qr');
    if (navQr) {
      navQr.innerHTML = '<span>📱 Join Room Here</span>';
    }
    document.querySelectorAll('.footer-editorial-link').forEach(btn => {
      if (btn.textContent.trim().toLowerCase().includes('qr & room code')) {
        btn.textContent = 'Join Room Here';
      }
    });
  }
  renameQrNavItems();

  // 3. Control Stage QR Visibility Based on Playback State (Show on Create/Idle/Pause, Hide on Playing)
  let stageHasActiveRoom = false;
  let stageHasTrack = false;
  let stageIsPaused = false;

  function syncStageQrVisibility() {
    const stageEl = document.getElementById('stage');
    const badge = document.getElementById('stage-qr-badge');
    const miniCodeEl = document.getElementById('host-mini-code');
    if (!stageEl || !badge) return;

    const codeText = miniCodeEl ? miniCodeEl.textContent.trim() : '';
    if (codeText && codeText !== '------') {
      stageHasActiveRoom = true;
    }

    const shouldShow = stageHasActiveRoom && (!stageHasTrack || stageIsPaused);
    badge.classList.toggle('sb-qr-playing-hidden', !shouldShow);
    if (shouldShow) {
      badge.classList.remove('hidden');
    }
    stageEl.classList.toggle('sb-stage-has-qr', shouldShow);
  }

  const miniCodeNode = document.getElementById('host-mini-code');
  if (miniCodeNode) {
    const codeObs = new MutationObserver(() => syncStageQrVisibility());
    codeObs.observe(miniCodeNode, { childList: true, characterData: true, subtree: true });
  }

  const stageEqNode = document.getElementById('stage-eq');
  if (stageEqNode) {
    const eqObs = new MutationObserver(() => {
      const isEqPlaying = stageEqNode.classList.contains('playing');
      if (isEqPlaying) {
        stageHasTrack = true;
        stageIsPaused = false;
      } else if (stageHasTrack) {
        stageIsPaused = true;
      }
      syncStageQrVisibility();
    });
    eqObs.observe(stageEqNode, { attributes: true, attributeFilter: ['class'] });
  }

  // 4. Inject Aligned Stage News Wrapper at the top of #view-stage
  const viewStage = document.getElementById('view-stage');
  let newsWrap = document.getElementById('stage-news-wrap');
  if (viewStage && !newsWrap) {
    newsWrap = document.createElement('div');
    newsWrap.id = 'stage-news-wrap';
    newsWrap.className = 'stage-news-wrap hidden';
    newsWrap.innerHTML = `
      <div class="stage-news-banner" role="status" aria-live="polite">
        <div id="stage-news-viewport" class="stage-news-viewport">
          <span id="stage-news-text" class="stage-news-track"></span>
        </div>
        <button type="button" class="stage-news-close" title="Dismiss banner" aria-label="Dismiss banner">✕</button>
      </div>
    `;
    newsWrap.querySelector('button').onclick = () => {
      newsWrap.classList.add('hidden');
      document.body.classList.remove('has-stage-news');
    };
    viewStage.insertBefore(newsWrap, viewStage.firstChild);
  }

  let currentNewsText = '';
  let lastViewportWidth = window.innerWidth;

  function centerNewsVerticalGap() {
    syncHeaderHeightVar();
    const wrap = document.getElementById('stage-news-wrap');
    if (!wrap || wrap.classList.contains('hidden')) return;
    wrap.style.marginTop = '0px';
    const headerEl = document.querySelector('header, .top-nav, .topbar, .navbar');
    if (!headerEl) return;
    const headerBottom = headerEl.getBoundingClientRect().bottom;
    const wrapTop = wrap.getBoundingClientRect().top;
    const extraTopGap = wrapTop - headerBottom;
    if (extraTopGap > 1 && window.scrollY === 0) {
      wrap.style.marginTop = (-Math.round(extraTopGap)) + 'px';
    }
  }

  function updateMarqueeState() {
    const viewport = document.getElementById('stage-news-viewport');
    const track = document.getElementById('stage-news-text');
    if (!viewport || !track) return;

    track.classList.remove('is-scrolling');
    track.style.removeProperty('--marquee-dur');

    const textWidth = track.scrollWidth;
    const boxWidth = viewport.clientWidth;
    if (boxWidth > 0 && textWidth > boxWidth) {
      const durationSec = Math.max(10, Math.min(45, (textWidth + boxWidth) / 55));
      track.style.setProperty('--marquee-dur', durationSec.toFixed(1) + 's');
      track.classList.add('is-scrolling');
    }
  }

  function applyStageNews(newsText) {
    const wrap = document.getElementById('stage-news-wrap');
    const textEl = document.getElementById('stage-news-text');
    if (!wrap || !textEl) return;

    const clean = (newsText || '').trim();
    if (!clean) {
      currentNewsText = '';
      textEl.textContent = '';
      wrap.classList.add('hidden');
      document.body.classList.remove('has-stage-news');
      return;
    }

    if (clean === currentNewsText && !wrap.classList.contains('hidden')) {
      return;
    }

    currentNewsText = clean;
    textEl.textContent = clean;
    wrap.classList.remove('hidden');
    document.body.classList.add('has-stage-news');
    requestAnimationFrame(() => {
      centerNewsVerticalGap();
      updateMarqueeState();
    });
  }

  window.addEventListener('resize', () => {
    syncHeaderHeightVar();
    const newWidth = window.innerWidth;
    if (newWidth === lastViewportWidth) return;
    lastViewportWidth = newWidth;
    const wrap = document.getElementById('stage-news-wrap');
    if (wrap && !wrap.classList.contains('hidden')) {
      centerNewsVerticalGap();
      updateMarqueeState();
    }
  });

  // 5. Add Bright Light-Colored Floating Music-Note Bubbles to Karaoke Search Boxes
  function bindNoteEmitterToInput(inputEl) {
    if (!inputEl || inputEl.dataset.noteBubblesAttached) return;
    inputEl.dataset.noteBubblesAttached = '1';

    const wrap = document.createElement('div');
    wrap.className = 'sb-search-note-wrap';
    inputEl.parentNode.insertBefore(wrap, inputEl);
    wrap.appendChild(inputEl);

    const layer = document.createElement('div');
    layer.className = 'sb-search-note-layer';
    wrap.appendChild(layer);

    const symbols = ['♪', '♫', '♬', '♩'];
    const colors = ['#ffffff', '#fef08a', '#67e8f9', '#f9a8d4', '#e9d5ff'];

    setInterval(() => {
      if (document.hidden) return;
      const boxW = layer.clientWidth;
      if (!boxW) return;

      const travelPx = -Math.round(boxW * (0.45 + Math.random() * 0.08));
      const startTop = 16 + Math.round(Math.random() * 46);
      const wobble = (Math.random() > 0.5 ? -1 : 1) * (5 + Math.round(Math.random() * 5));
      const dur = (2.9 + Math.random() * 1.1).toFixed(2) + 's';
      const size = (14 + Math.round(Math.random() * 4)) + 'px';
      const color = colors[Math.floor(Math.random() * colors.length)];
      const sym = symbols[Math.floor(Math.random() * symbols.length)];

      const note = document.createElement('span');
      note.className = 'sb-note-bubble';
      note.textContent = sym;
      note.style.top = startTop + '%';
      note.style.fontSize = size;
      note.style.color = color;
      note.style.textShadow = '0 0 6px #ffffff, 0 0 12px ' + color;
      note.style.setProperty('--note-travel', travelPx + 'px');
      note.style.setProperty('--note-wobble', wobble + 'px');
      note.style.setProperty('--note-dur', dur);

      layer.appendChild(note);
      setTimeout(() => note.remove(), 4200);
    }, 750);
  }

  function attachAllSearchNoteBubbles() {
    const candidates = document.querySelectorAll(
      '#search-input, #host-search-input, input[placeholder*="Search" i], input[placeholder*="karaoke" i]'
    );
    candidates.forEach(bindNoteEmitterToInput);
  }
  attachAllSearchNoteBubbles();
  setTimeout(attachAllSearchNoteBubbles, 600);

  // 6. Inject Email Field into the "Message Us" form
  const contactForm = document.getElementById('contact-form');
  if (contactForm && !document.getElementById('contact-email')) {
    const nameInput = document.getElementById('contact-name');
    const nameFieldWrapper = nameInput ? nameInput.parentElement : null;
    if (nameFieldWrapper) {
      const emailWrapper = document.createElement('div');
      emailWrapper.innerHTML = `
        <label style="font-size:0.8rem;color:#cbd5e1;">Your Email Address (Optional — for reply)</label>
        <input type="email" id="contact-email" placeholder="e.g. alex@email.com" style="margin-top:4px;" />
      `;
      nameFieldWrapper.insertAdjacentElement('afterend', emailWrapper);
    }
  }

  // 7. Fetch initial news & listen for Socket.IO room/player/news events
  fetch('/api/news')
    .then(r => r.json())
    .then(d => applyStageNews(d && d.news))
    .catch(() => {});

  if (typeof socket !== 'undefined' && socket) {
    socket.on('news:update', d => applyStageNews(d && d.news));

    socket.on('room:state', d => {
      if (!d) return;
      if (d.roomId) stageHasActiveRoom = true;
      stageHasTrack = Boolean(d.nowPlaying);
      stageIsPaused = Boolean(d.isPaused);
      syncStageQrVisibility();
    });

    socket.on('player:load', payload => {
      const track = payload && payload.track !== undefined ? payload.track : payload;
      stageHasTrack = Boolean(track);
      stageIsPaused = Boolean(payload && payload.startPaused);
      syncStageQrVisibility();
    });

    socket.on('player:command', d => {
      if (!d) return;
      if (d.action === 'pause') {
        stageIsPaused = true;
        syncStageQrVisibility();
      } else if (d.action === 'resume') {
        stageIsPaused = false;
        syncStageQrVisibility();
      }
    });

    socket.on('host:roleChanged', d => {
      if (d && d.role === 'host') {
        stageHasActiveRoom = true;
        stageHasTrack = Boolean(d.nowPlaying);
        stageIsPaused = true;
        syncStageQrVisibility();
      }
    });
  }

  // 8. Wire Message Us form (with Email) to POST /api/contact
  window.submitContactMessage = async function (e) {
    e.preventDefault();
    const nameEl = document.getElementById('contact-name');
    const emailEl = document.getElementById('contact-email');
    const topicEl = document.getElementById('contact-topic');
    const msgEl = document.getElementById('contact-msg');
    if (!nameEl || !msgEl) return;

    const name = nameEl.value.trim();
    const email = emailEl ? emailEl.value.trim() : '';
    const topic = topicEl ? topicEl.value : 'General';
    const message = msgEl.value.trim();
    if (!name || !message) return;

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, topic, message })
      });
      if (res.ok) {
        const form = document.getElementById('contact-form');
        const sent = document.getElementById('contact-sent-banner');
        if (form) form.reset();
        if (sent) sent.classList.remove('hidden');
      } else {
        alert('Could not send message. Please try again.');
      }
    } catch (err) {
      alert('Network error sending message.');
    }
  };
})();
