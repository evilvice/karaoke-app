(function () {
  // 1. Inject Stage News Banner CSS
  const style = document.createElement('style');
  style.textContent = `
    .stage-news-banner {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      margin: 10px 12px 0; padding: 10px 14px; border-radius: 12px;
      background: linear-gradient(90deg, rgba(255, 0, 127, 0.22), rgba(0, 240, 255, 0.18));
      border: 1px solid rgba(253, 224, 71, 0.55);
      box-shadow: 0 4px 18px rgba(255, 0, 127, 0.25);
      color: #fef08a; font-size: 0.88rem; font-weight: 700;
    }
    .stage-news-banner.hidden { display: none !important; }
    .stage-news-close {
      background: rgba(255, 255, 255, 0.14); border: none; color: #fff;
      border-radius: 6px; padding: 2px 7px; font-weight: 900; cursor: pointer;
    }
  `;
  document.head.appendChild(style);

  // 2. Inject Hidden Stage News Banner at top of #view-stage
  const viewStage = document.getElementById('view-stage');
  let banner = document.getElementById('stage-news-banner');
  if (viewStage && !banner) {
    banner = document.createElement('div');
    banner.id = 'stage-news-banner';
    banner.className = 'stage-news-banner hidden';
    banner.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
        <span>📢</span>
        <span id="stage-news-text" style="word-break:break-word;"></span>
      </div>
      <button type="button" class="stage-news-close" title="Dismiss">✕</button>
    `;
    banner.querySelector('button').onclick = () => banner.classList.add('hidden');
    viewStage.insertBefore(banner, viewStage.firstChild);
  }

  function applyStageNews(newsText) {
    const b = document.getElementById('stage-news-banner');
    const t = document.getElementById('stage-news-text');
    if (!b || !t) return;
    const clean = (newsText || '').trim();
    if (!clean) {
      t.textContent = '';
      b.classList.add('hidden');
    } else {
      t.textContent = clean;
      b.classList.remove('hidden');
    }
  }

  // 3. Fetch initial news & listen for live updates from /admin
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

  // 4. Wire Message Us form to POST /api/contact
  window.submitContactMessage = async function (e) {
    e.preventDefault();
    const nameEl = document.getElementById('contact-name');
    const topicEl = document.getElementById('contact-topic');
    const msgEl = document.getElementById('contact-msg');
    if (!nameEl || !msgEl) return;

    const name = nameEl.value.trim();
    const topic = topicEl ? topicEl.value : 'General';
    const message = msgEl.value.trim();
    if (!name || !message) return;

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, topic, message })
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
