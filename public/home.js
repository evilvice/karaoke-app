/* Clean SingBarkada homepage. No public photo editor or Moments API calls. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;
  var drawer = $('nav-drawer');
  function closeMenu() { if (drawer && !drawer.classList.contains('hidden') && typeof window.toggleDrawer === 'function') window.toggleDrawer(false); }
  function showHome(enabled) {
    body.classList.toggle('on-home', !!enabled);
    body.classList.remove('on-moments');
    if (enabled) {
      var homeNav = $('nav-home');
      var stageNav = $('nav-stage');
      if (homeNav) homeNav.classList.add('active');
      if (stageNav) stageNav.classList.remove('active');
    }
    loadAds();
  }
  window.goHome = function () {
    closeMenu();
    if (typeof window.navigateTo === 'function') window.navigateTo('stage');
    showHome(true);
    window.scrollTo(0, 0);
  };
  if (!location.search && location.hash !== '#sing') showHome(true);
  var start = $('start-singing');
  if (start) start.addEventListener('click', function () { showHome(false); window.scrollTo(0, 0); });
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.top-nav')) closeMenu(); }, true);
  window.addEventListener('blur', closeMenu);
  document.addEventListener('click', function (e) {
    if (e.target.closest('.site-footer button, .drawer-item:not(#nav-home)')) showHome(false);
    if (e.target.closest('.top-nav .brand-emblem, .top-nav .brand-text-stack')) window.goHome();
  });
  var oldNav = $('nav-moments'); if (oldNav) oldNav.remove();
  var oldPage = $('moments-page'); if (oldPage) oldPage.remove();
  var home = $('home');
  if (home) {
    home.querySelectorAll('[onclick*="moments"], .features').forEach(function (el) { el.remove(); });
    home.querySelectorAll('li').forEach(function (el) { if (/share a photo|barkada moments/i.test(el.textContent)) el.remove(); });
  }
  document.querySelectorAll('#view-privacy p, #view-terms p').forEach(function (el) {
    if (/^\s*Barkada Moments:/i.test(el.textContent)) el.remove();
  });
  var ad = '<body style="margin:0;text-align:center"><script>atOptions={key:"59024e7268d4a5f7f7fa204a4dbc13a8",format:"iframe",height:50,width:320,params:{}}<\/script><script data-cfasync="false" src="https://<scrubbed-url-domain>/22/59024e7268d4a5f7f7fa204a4dbc13a8"><\/script>';
  function loadAds() {
    document.querySelectorAll('.home-ad').forEach(function (f) { if (!f.srcdoc && f.offsetParent !== null) f.srcdoc = ad; });
  }
  loadAds();
  var items = drawer ? drawer.querySelectorAll('.drawer-item') : [];
  var anchor = items.length ? items[items.length - 1].nextElementSibling : null;
  ['home', 'stage', 'topsongs', 'howto', 'visitors', 'about', 'contact', 'privacy', 'terms'].forEach(function (n) {
    var el = $('nav-' + n); if (el && drawer) drawer.insertBefore(el, anchor);
  });
  [['stage', '🎤 Start Singing'], ['howto', '📖 How It Works'], ['contact', '💬 Contact Us']].forEach(function (p) {
    var el = $('nav-' + p[0]); if (el) (el.querySelector('span') || el).textContent = p[1];
  });
  if (home) {
    var features = document.createElement('section');
    features.className = 'sb-feature-carousel';
    features.setAttribute('aria-label', 'SingBarkada karaoke features');
    features.innerHTML = '<div class="sb-feature-viewport"><div class="sb-home-features">' +
      '<article class="sb-home-feature"><span class="sb-home-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="3" y="5" width="26" height="19" rx="3"/><path d="M11 28h10M16 24v4M12 13a4 4 0 0 0 8 0M16 17v4"/></svg></span><div><h3>Sing in your browser</h3><p>Start a karaoke party instantly. No app download or account needed.</p></div></article>' +
      '<article class="sb-home-feature"><span class="sb-home-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="9" y="2" width="14" height="28" rx="3"/><path d="M13 7h6M14 25h4M13 12h6v6h-6zM25 9q6 7 0 14"/></svg></span><div><h3>Your phone is the remote</h3><p>Scan the room QR code, search songs and reserve from your phone.</p></div></article>' +
      '<article class="sb-home-feature"><span class="sb-home-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="3" y="4" width="23" height="7" rx="2"/><rect x="3" y="14" width="23" height="7" rx="2"/><path d="M7 7h3M7 17h3M19 26h10M24 21v10"/></svg></span><div><h3>Shared Song Queue</h3><p>Everyone can reserve songs, take turns and see what plays next.</p></div></article>' +
      '</div></div><div class="sb-feature-controls"><button type="button" class="sb-feature-arrow sb-feature-prev" aria-label="Previous feature">&#x2039;</button><div class="sb-feature-dots"><button type="button" class="sb-feature-dot" aria-label="Feature 1"></button><button type="button" class="sb-feature-dot" aria-label="Feature 2"></button><button type="button" class="sb-feature-dot" aria-label="Feature 3"></button></div><button type="button" class="sb-feature-arrow sb-feature-next" aria-label="Next feature">&#x203A;</button></div>';
    var hero = home.querySelector('.hero');
    if (hero) hero.insertAdjacentElement('afterend', features);
  }
  var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/home-polish.css?v=2'; document.head.appendChild(css);
  function get(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }
  function load() {
    get('/api/home').then(function (d) {
      var top = $('home-top');
      if (top) {
        top.textContent = '';
        (d.top || []).slice(0, 6).forEach(function (title) { var li = document.createElement('li'); li.textContent = String(title); top.appendChild(li); });
        var box = $('home-top-box'); if (box) box.hidden = !(d.top || []).length;
      }
      var img = $('home-slides') && $('home-slides').querySelector('img');
      if (img) img.src = '/logo.webp';
    }).catch(function () {});
  }
  load();
  var socket = window.__sbSocket;
  if (socket) socket.on('connect', load);
  setInterval(load, 5 * 60 * 1000);
  var script = document.createElement('script'); script.src = '/home-polish.js?v=2'; document.body.appendChild(script);
})();
