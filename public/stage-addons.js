(function () {
  // 1. Inject Stage News Banner + Right-to-Left Marquee + Bright Floating Note Bubbles CSS
  const style = document.createElement('style');
  style.textContent = `
    .stage-news-wrap {
      width: 100%;
      padding: 8px 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
    }
    .stage-news-wrap.hidden { display: none !important; }
    body.has-stage-news .stage-column {
      padding-top: 0 !important;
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
    body.stage-fullscreen .stage-news-wrap { display: none !important; }

    .stage-news-banner {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      width: 100%;
      padding: 8px 12px; border-radius: 12px;
      background: linear-gradient(90deg, rgba(255, 0, 127, 0.22), rgba(0, 240, 255, 0.18));
      border: 1px solid rgba(253, 224, 71, 0.55);
      box-shadow: 0 4px 18px rgba(255, 0, 127, 0.25);
      color: #fef08a; font-size: 0.88rem; font-weight: 700;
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
      background: rgba(255, 255, 255, 0.14); border: none; color: #fff;
      border-radius: 6px; width: 24px; height: 24px;
      display: inline-flex; align-items: center; justify-content: center;
      font-weight: 900; font-size: 0.8rem; cursor: pointer;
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
  `;
  document.head.appendChild(style);

  // 2. Inject Aligned Stage News Wrapper at the top of #view-stage
  const viewStage = document.getElementById('view-stage');
  let newsWrap = document.getElementById('stage-news-wrap');
  if (viewStage && !newsWrap) {
    newsWrap = document.createElement('div');
    newsWrap.id = 'stage-news-wrap';
    newsWrap.className = 'stage-news-wrap hidden';
    newsWrap.innerHTML = `
      <div id="stage-news-banner" class="stage-news-banner">
        <span style="flex-shrink:0;display:inline-flex;align-items:center;line-height:1;">📢</span>
        <div id="stage-news-viewport" class="stage-news-viewport">
          <span id="stage-news-text" class="stage-news-track"></span>
        </div>
        <button type="button" class="stage-news-close" title="Dismiss">✕</button>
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
    const wrap = document.getElementById('stage-news-wrap');
    if (!wrap || wrap.classList.contains('hidden')) return;

    wrap.style.marginTop = '0px';
    const headerEl = document.querySelector('header, .topbar, .navbar');
    if (!headerEl) return;

    const headerBottom = headerEl.getBoundingClientRect().bottom;
    const wrapTop = wrap.getBoundingClientRect().top;
    const extraTopGap = wrapTop - headerBottom;

    if (extraTopGap > 1) {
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
    const newWidth = window.innerWidth;
    if (newWidth === lastViewportWidth) return;
    lastViewportWidth = newWidth;
    const wrap = document.getElementById('stage-news-wrap');
    if (wrap && !wrap.classList.contains('hidden')) {
      centerNewsVerticalGap();
      updateMarqueeState();
    }
  });

  // 3. Add Bright Light-Colored Floating Music-Note Bubbles to Karaoke Search Boxes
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
    // Bright, high-contrast light colors for dark background
    const colors = ['#ffffff', '#fef08a', '#67e8f9', '#f9a8d4', '#e9d5ff'];

    setInterval(() => {
      if (document.hidden) return;
      const boxW = layer.clientWidth;
      if (!boxW) return;

      // Travel from right corner toward the middle (~45% to 52% of box width) and fade out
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
      '#search-input, #guest-search-input, input[placeholder*="Search" i], input[placeholder*="karaoke" i]'
    );
    candidates.forEach(bindNoteEmitterToInput);
  }
  attachAllSearchNoteBubbles();
  setTimeout(attachAllSearchNoteBubbles, 600);

  // 4. Inject Email Field into the "Message Us" form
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

  // 5. Fetch initial news & listen for live updates from /admin
  fetch('/api/news')
    .then(r => r.json())
    .then(d => applyStageNews(d && d.news))
    .catch(() => {});

  if (typeof socket !== 'undefined' && socket) {
    socket.on('news:update', d => applyStageNews(d && d.news));
    socket.on('stats:update', s => {
      if (s && typeof s.stageNews === 'string') applyStageNews(s.stageNews);
    });
  }

  // 6. Wire Message Us form (with Email) to POST /api/contact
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
