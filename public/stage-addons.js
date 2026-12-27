/* SingBarkada stage-addons.js (fixed client addon) */
(function () {
  'use strict';

  var BANNER_ID = 'sb-stage-news-banner';

  function ensureBannerElement() {
    var existing = document.getElementById(BANNER_ID);
    if (existing) return existing;

    var host =
      document.getElementById('view-stage') ||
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
      'white-space:nowrap'
    ].join(';');

    if (host.firstChild) {
      var home = document.getElementById('home');
    if (home) { home.parentNode.insertBefore(el, home); return el; }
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
      el.removeAttribute('data-news');
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    // Same message again: leave the scroll running instead of restarting it
    if (el.getAttribute('data-news') === clean) return;
    el.setAttribute('data-news', clean);
    addMarqueeStyle();
    var track = document.createElement('span');
    track.className = 'sb-news-track';
    track.textContent = clean;
    track.style.animationDuration = Math.max(10, Math.round(clean.length / 6)) + 's';
    el.textContent = '';
    el.appendChild(track);
    // Same scrolling speed on every screen size (about 55px per second)
    if (track.offsetWidth) track.style.animationDuration = Math.max(8, track.offsetWidth / 55) + 's';
  }

  function addMarqueeStyle() {
    if (document.getElementById('sb-news-style')) return;
    var style = document.createElement('style');
    style.id = 'sb-news-style';
    style.textContent =
      '.sb-news-track{display:inline-block;min-width:100%;padding-left:100%;' +
      'box-sizing:content-box;animation:sb-news-scroll linear infinite;will-change:transform;backface-visibility:hidden}' +
      '@keyframes sb-news-scroll{from{transform:translate3d(0,0,0)}to{transform:translate3d(-100%,0,0)}}';
    document.head.appendChild(style);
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
