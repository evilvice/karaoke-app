(function () {
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;
  function show(page) {
    body.classList.toggle('on-home', page === 'home');
    loadAds();
  }
  function showHome() { show('home'); }
  if (!location.search && location.hash !== '#sing') showHome();

  window.goHome = function () {
    if (!$('nav-drawer').classList.contains('hidden')) window.toggleDrawer(false);
    window.navigateTo('stage');
    showHome();
    window.scrollTo(0, 0);
  };
  function closeMenu() {
    if (!$('nav-drawer').classList.contains('hidden')) window.toggleDrawer(false);
  }
  document.addEventListener('pointerdown', function (e) {
    if (!e.target.closest('.top-nav, #nav-drawer')) closeMenu();
  }, true);
  window.addEventListener('blur', closeMenu);
  $('start-singing').onclick = function () {
    show();
    window.scrollTo(0, 0);
  };
  document.addEventListener('click', function (e) {
    if (e.target.closest('.site-footer button, .drawer-item:not(#nav-home)')) show();
    if (e.target.closest('.top-nav .brand-emblem, .top-nav .brand-text-stack')) window.goHome();
  });

  var drawer = $('nav-drawer'), items = drawer.querySelectorAll('.drawer-item');
  var anchor = items[items.length - 1].nextElementSibling;
  ['home', 'stage', 'topsongs', 'howto', 'visitors', 'about', 'contact', 'privacy', 'terms'].forEach(function (name) {
    var item = $('nav-' + name);
    if (item) drawer.insertBefore(item, anchor);
  });
  [['stage', '🎤 Start Singing'], ['howto', '📖 How It Works'], ['contact', '💬 Contact Us']].forEach(function (pair) {
    var item = $('nav-' + pair[0]);
    if (item) (item.querySelector('span') || item).textContent = pair[1];
  });

  var ad = '<body style="margin:0;text-align:center"><script>atOptions={key:"59024e7268d4a5f7f7fa204a4dbc13a8",format:"iframe",height:50,width:320,params:{}}<\/script><script data-cfasync="false" src="https://czernik.org/22/59024e7268d4a5f7f7fa204a4dbc13a8"><\/script>';
  function loadAds() {
    document.querySelectorAll('.home-ad').forEach(function (frame) {
      if (!frame.srcdoc && frame.offsetParent !== null) frame.srcdoc = ad;
    });
  }
  loadAds();

  var get = function (url) { return fetch(url).then(function (response) { return response.json(); }); };
  var slides = [], slide = 0;
  function load() {
    get('/api/home').then(function (data) {
      var songs = Array.isArray(data.top) ? data.top : [];
      var list = $('home-top');
      list.replaceChildren();
      songs.slice(0, 6).forEach(function (song) {
        var item = document.createElement('li');
        item.textContent = typeof song === 'string' ? song : String(song.title || '');
        list.appendChild(item);
      });
      $('home-top-box').hidden = !songs.length;
      slides = (Array.isArray(data.slides) ? data.slides : []).map(function (id) {
        return '/api/slide/' + encodeURIComponent(id);
      });
      var image = $('home-slides').firstElementChild;
      slide = 0;
      image.src = slides[0] || '/logo.webp';
    }).catch(function () {
      $('home-top-box').hidden = true;
    });
  }
  load();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
  window.addEventListener('focus', load);
  setInterval(function () {
    if (slides.length > 1) {
      slide = (slide + 1) % slides.length;
      $('home-slides').firstElementChild.src = slides[slide];
    }
  }, 4000);
  var socket = window.__sbSocket;
  if (socket) {
    socket.on('photos:changed', load);
    socket.on('connect', load);
  }
  setInterval(load, 5 * 60 * 1000);
})();
