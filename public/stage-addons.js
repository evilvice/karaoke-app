  // 0. KADA MOONWALK SPLASH SCREEN (Minimum 2 Seconds, 0% Left -> 100% Right)
  (function initKadaMoonwalkSplash() {
    if (document.getElementById('sb-kada-splash')) return;

    // Skip splash if joining directly via QR/room link or already shown this session
    const params = new URLSearchParams(window.location.search);
    if (params.get('room') || params.get('mode') === 'join') return;
    if (sessionStorage.getItem('sb_splash_shown') === '1') return;
    sessionStorage.setItem('sb_splash_shown', '1');

    const MIN_DURATION_MS = 2000; // Minimum 2 seconds even if page loads faster
    const startTime = performance.now();
    let pageLoaded = document.readyState === 'complete';
    if (!pageLoaded) {
      window.addEventListener('load', () => { pageLoaded = true; }, { once: true });
    }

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

            <path d="M46 66 Q24 62 14 54" stroke="#1e293b" stroke-width="8" stroke-linecap="round" fill="none"/>
            <circle cx="13" cy="53" r="6" fill="#ffffff"/>

            <g class="sb-leg-back">
              <path d="M68 88 L74 114" stroke="#0f172a" stroke-width="9" stroke-linecap="round"/>
              <rect x="58" y="110" width="22" height="11" rx="5" fill="#facc15" stroke="#ffffff" stroke-width="1.5"/>
            </g>

            <g class="sb-leg-front">
              <path d="M54 88 L48 114" stroke="#1e293b" stroke-width="9" stroke-linecap="round"/>
              <rect x="33" y="110" width="22" height="11" rx="5" fill="#fde047" stroke="#ffffff" stroke-width="1.5"/>
            </g>

            <rect x="42" y="42" width="38" height="48" rx="14" fill="url(#kadaBody)"/>
            <path d="M40 54 Q61 50 82 54 L84 86 Q61 90 38 86 Z" fill="url(#kadaJacket)" stroke="#00f0ff" stroke-width="2"/>
            <rect x="56" y="54" width="10" height="33" fill="#0f172a"/>

            <rect x="40" y="16" width="42" height="30" rx="15" fill="url(#kadaMicHead)" stroke="#334155" stroke-width="1.5"/>
            <line x1="40" y1="31" x2="82" y2="31" stroke="#00f0ff" stroke-width="2.5"/>
            <polygon points="62,16 74,2 78,18" fill="#a855f7" stroke="#fde047" stroke-width="1.5"/>
            <circle cx="75" cy="2" r="3" fill="#fde047"/>

            <circle cx="51" cy="56" r="5" fill="#0f172a"/>
            <circle cx="49.5" cy="54.5" r="1.8" fill="#ffffff"/>
            <circle cx="65" cy="56" r="5" fill="#0f172a"/>
            <circle cx="63.5" cy="54.5" r="1.8" fill="#ffffff"/>
            <path d="M53 65 Q58 70 63 65" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round" fill="none"/>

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
    let lastSparklePct = 0;

    function tick(now) {
      const elapsed = now - startTime;
      // Time-based progress guarantees a full 2.0s moonwalk even on instant loads
      let pct = Math.min(100, Math.floor((elapsed / MIN_DURATION_MS) * 100));

      // Hold at 99% only if network assets haven't finished loading after 2 seconds
      if (pct >= 100 && !pageLoaded) {
        pct = 99;
      }

      const visualLeft = (pct * 0.82).toFixed(2) + '%';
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

      if (pct >= 100 && pageLoaded) {
        setTimeout(() => {
          splash.classList.add('is-done');
          setTimeout(() => splash.remove(), 450);
        }, 150);
      } else {
        requestAnimationFrame(tick);
      }
    }

    requestAnimationFrame(tick);
  })();
