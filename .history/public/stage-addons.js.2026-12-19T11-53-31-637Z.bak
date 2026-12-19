/* SingBarkada stage-addons.js (fixed client addon) */
(function () {
  'use strict';

  var BANNER_ID = 'sb-stage-news-banner';

  function ensureBannerElement() {
    var existing = document.getElementById(BANNER_ID);
    if (existing) return existing;

    var host =
      document.querySelector('#host-view .stage-column') ||
      document.getElementById('stage') ||
      document.getElementById('mobile-view') ||
      document.body;

    var el = document.createElement('div');
    el.id = BANNER_ID;
    el.className = 'sb-stage-news-banner hidden';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.style.cssText = [
      'margin:6px 0 8px',
      'padding:8px 12px',
      'border-radius:10px',
      'border:1px solid rgba(253,224,71,0.55)',
      'background:rgba(24,12,46,0.92)',
      'color:#fde047',
      'font-size:0.84rem',
      'font-weight:700',
      'overflow:hidden',
      'white-space:nowrap',
      'text-overflow:ellipsis'
    ].join(';');

    if (host.firstChild) {
      host.insertBefore(el, host.firstChild);
    } else {
      host.appendChild(el);
    }
    return el;
  }

  function renderNews(text) {
    var clean = String(text || '').trim();
    var el = ensureBannerElement();
    if (!clean) {
      el.textContent = '';
      el.classList.add('hidden');
      return;
    }
    el.textContent = clean;
    el.classList.remove('hidden');
  }

  function attachSocketListener() {
    if (typeof window.io !== 'function') return false;
    var socket = window.__sbSocket || window.socket || null;
    if (!socket || typeof socket.on !== 'function') return false;
    if (socket.__sbNewsBound) return true;
    socket.__sbNewsBound = true;
    socket.on('news:update', function (payload) {
      renderNews(payload && payload.news);
    });
    return true;
  }

  async function fetchInitialNews() {
    try {
      var res = await fetch('/api/news', { cache: 'no-store' });
      if (!res.ok) return;
      var data = await res.json();
      renderNews(data && data.news);
    } catch (_) {}
  }

  function init() {
    ensureBannerElement();
    fetchInitialNews();
    if (!attachSocketListener()) {
      var attempts = 0;
      var timer = setInterval(function () {
        attempts += 1;
        if (attachSocketListener() || attempts >= 20) {
          clearInterval(timer);
        }
      }, 500);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
