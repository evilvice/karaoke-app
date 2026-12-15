(function () {
  // 1. Inject Stage News Banner + Right-to-Left Marquee CSS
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

  // Measure actual header bottom vs wrapper top so top and bottom gaps match equally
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

  // 3. Inject Email Field into the "Message Us" form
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

  // 4. Fetch initial news & listen for live updates from /admin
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

  // 5. Wire Message Us form (with Email) to POST /api/contact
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
