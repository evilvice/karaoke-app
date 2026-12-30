/* Staging navigation fix: synchronize the existing home/moments body states with stage tabs. */
(function () {
  'use strict';
  function init() {
    const body = document.body;
    const drawer = document.getElementById('nav-drawer');
    const pages = ['home', 'moments-page'];
    const views = ['stage', 'qr', 'topsongs', 'visitors', 'howto', 'about', 'privacy', 'terms', 'contact'];
    const originalNavigate = window.navigateTo;
    const originalGoHome = window.goHome;
    if (typeof originalNavigate !== 'function' || typeof originalGoHome !== 'function') return;
    function sync(mode) {
      body.classList.toggle('on-home', mode === 'home');
      body.classList.toggle('on-moments', mode === 'moments');
      // Preserve CSS visibility rules used by the existing home.js controller.
      for (const id of pages) {
        const el = document.getElementById(id);
        if (el) el.hidden = mode === 'home' ? id !== 'home' : mode === 'moments' ? id !== 'moments-page' : true;
      }
      for (const name of views) {
        const el = document.getElementById('view-' + name);
        if (el) el.classList.toggle('hidden', mode !== name);
      }
      if (drawer && !drawer.classList.contains('hidden') && typeof window.toggleDrawer === 'function') window.toggleDrawer(false);
    }
    window.navigateTo = function (name) {
      const target = views.includes(name) ? name : 'stage';
      const result = originalNavigate.apply(this, arguments);
      sync(target);
      return result;
    };
    window.goHome = function (section) {
      const result = originalGoHome.apply(this, arguments);
      sync(section === 'moments' ? 'moments' : 'home');
      return result;
    };
    const start = document.getElementById('start-singing');
    if (start) start.addEventListener('click', function () { sync('stage'); });
    document.addEventListener('click', function (event) {
      const button = event.target.closest('.drawer-item, .site-footer button');
      if (!button) return;
      if (button.id === 'nav-home') sync('home');
      else if (button.id === 'nav-moments') sync('moments');
      else if (button.id === 'nav-join') sync('stage');
      else {
        const view = button.id && button.id.startsWith('nav-') ? button.id.slice(4) : null;
        if (views.includes(view)) sync(view);
      }
    });
    if (body.classList.contains('on-moments')) sync('moments');
    else if (body.classList.contains('on-home')) sync('home');
    else {
      const initial = new URLSearchParams(location.search).get('view');
      sync(views.includes(initial) ? initial : 'stage');
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
