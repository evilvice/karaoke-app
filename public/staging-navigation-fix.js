/* Staging karaoke focus: Moments UI paused, existing data/routes preserved. */
(function () {
  'use strict';
  function init() {
    const body = document.body;
    const drawer = document.getElementById('nav-drawer');
    const views = ['stage', 'qr', 'topsongs', 'visitors', 'howto', 'about', 'privacy', 'terms', 'contact'];
    const originalNavigate = window.navigateTo;
    const originalGoHome = window.goHome;
    if (typeof originalNavigate !== 'function' || typeof originalGoHome !== 'function') return;
    const style = document.createElement('style');
    style.id = 'sb-karaoke-focus-style';
    style.textContent = '#nav-moments,#moments-page,#home-slides,#home .features>div:nth-child(3),#home button[onclick*="moments"],#home-moments,#home-latest-moments,#home-moments-grid,#home-moments-highlights{display:none!important} .search-bar input{min-width:0} .search-bar button{white-space:nowrap} .result-item{min-width:0} .result-title{overflow-wrap:anywhere} @media(max-width:480px){.search-bar{gap:8px}.search-bar button{padding:10px 12px}.result-item .btn{flex-shrink:0}}';
    document.head.appendChild(style);
    function sync(mode) {
      body.classList.toggle('on-home', mode === 'home');
      body.classList.remove('on-moments');
      for (const id of ['home', 'moments-page']) {
        const el = document.getElementById(id);
        if (el) el.hidden = id !== 'home' || mode !== 'home';
      }
      for (const name of views) {
        const el = document.getElementById('view-' + name);
        if (el) el.classList.toggle('hidden', mode !== name);
      }
      if (drawer && !drawer.classList.contains('hidden') && typeof window.toggleDrawer === 'function') window.toggleDrawer(false);
    }
    window.navigateTo = function (name) {
      const target = views.includes(name) ? name : 'stage';
      const result = originalNavigate.call(this, target);
      sync(target);
      return result;
    };
    window.goHome = function (section) {
      const result = originalGoHome.call(this, section === 'moments' ? undefined : section);
      sync('home');
      return result;
    };
    const start = document.getElementById('start-singing');
    if (start) start.addEventListener('click', function () { sync('stage'); });
    document.addEventListener('click', function (event) {
      const button = event.target.closest('.drawer-item, .site-footer button');
      if (!button) return;
      if (button.id === 'nav-home') sync('home');
      else if (button.id === 'nav-moments') { event.preventDefault(); sync('home'); }
      else if (button.id === 'nav-join') sync('stage');
      else {
        const view = button.id && button.id.startsWith('nav-') ? button.id.slice(4) : null;
        if (views.includes(view)) sync(view);
      }
    });
    const initial = new URLSearchParams(location.search).get('view');
    sync(body.classList.contains('on-home') ? 'home' : views.includes(initial) ? initial : 'stage');

    // Client-side request coalescing and short-lived cache: no API or playback changes.
    const cache = new Map();
    const ttl = 60000;
    function wireSearch(formId, inputId, resultsId, handlerName, host) {
      const form = document.getElementById(formId);
      const input = document.getElementById(inputId);
      const output = document.getElementById(resultsId);
      if (!form || !input || !output || typeof window.renderSearchResultsHtml !== 'function') return;
      let timer, controller, sequence = 0;
      async function search() {
        const q = input.value.trim();
        if (!q) { output.innerHTML = ''; return; }
        if (host && !window.__sbSocket) return;
        const key = q.toLocaleLowerCase().replace(/\s+/g, ' ');
        const ticket = ++sequence;
        if (controller) controller.abort();
        const stored = cache.get(key);
        if (stored && Date.now() - stored.time < ttl) {
          display(stored.items, ticket);
          return;
        }
        controller = new AbortController();
        output.textContent = 'Searching karaoke songs...';
        try {
          const response = await fetch('/api/search?q=' + encodeURIComponent(q), { signal: controller.signal });
          if (!response.ok) throw new Error('Search unavailable');
          const items = await response.json();
          if (!Array.isArray(items)) throw new Error('Invalid search response');
          cache.set(key, { items: items, time: Date.now() });
          if (cache.size > 30) cache.delete(cache.keys().next().value);
          display(items, ticket);
        } catch (err) {
          if (ticket === sequence && err.name !== 'AbortError') output.textContent = 'Search unavailable. Please try again.';
        }
      }
      function display(items, ticket) {
        if (ticket !== sequence) return;
        if (host) hostSearchCache = items;
        else searchCache = items;
        output.innerHTML = window.renderSearchResultsHtml(items, handlerName);
      }
      form.onsubmit = function (event) {
        event.preventDefault();
        clearTimeout(timer);
        search();
      };
      input.addEventListener('input', function () {
        clearTimeout(timer);
        if (!input.value.trim()) {
          ++sequence;
          if (controller) controller.abort();
          output.innerHTML = '';
          return;
        }
        if (input.value.trim().length < 2) return;
        timer = setTimeout(search, 350);
      });
    }
    wireSearch('host-search-form', 'host-search-input', 'host-search-results', 'hostReserveSong', true);
    wireSearch('search-form', 'search-input', 'search-results', 'queueSong', false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
