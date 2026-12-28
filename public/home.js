(function () {
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;
  function show(page) {
    body.classList.toggle('on-home', page === 'home');
    body.classList.toggle('on-moments', page === 'moments');
    loadAds();
  }
  if (!location.search) {
    if (location.hash === '#moments') show('moments');
    else if (location.hash !== '#sing') show('home');
  }
  window.goHome = function (section) {
    if (!$('nav-drawer').classList.contains('hidden')) window.toggleDrawer(false);
    window.navigateTo('stage');
    show(section === 'moments' ? 'moments' : 'home');
    window.scrollTo(0, 0);
  };
  function closeMenu() { if (!$('nav-drawer').classList.contains('hidden')) window.toggleDrawer(false); }
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.top-nav')) closeMenu(); }, true);
  window.addEventListener('blur', closeMenu);
  $('start-singing').onclick = function () { show(); window.scrollTo(0, 0); };
  document.addEventListener('click', function (e) {
    if (e.target.closest('.site-footer button, .drawer-item:not(#nav-home):not(#nav-moments)')) show();
    if (e.target.closest('.top-nav .brand-emblem, .top-nav .brand-text-stack')) window.goHome();
  });

  // Professional menu order and names
  var drawer = $('nav-drawer'), items = drawer.querySelectorAll('.drawer-item');
  var anchor = items[items.length - 1].nextElementSibling;
  ['home', 'stage', 'moments', 'topsongs', 'howto', 'visitors', 'about', 'contact', 'privacy', 'terms'].forEach(function (n) {
    var el = $('nav-' + n);
    if (el) drawer.insertBefore(el, anchor);
  });
  [['stage', '🎤 Start Singing'], ['moments', '📸 Barkada Moments'], ['howto', '📖 How It Works'], ['contact', '💬 Contact Us']].forEach(function (p) {
    var el = $('nav-' + p[0]);
    if (el) (el.querySelector('span') || el).textContent = p[1];
  });

  var ad = '<body style="margin:0;text-align:center"><script>atOptions={key:"59024e7268d4a5f7f7fa204a4dbc13a8",format:"iframe",height:50,width:320,params:{}}<\/script><script data-cfasync="false" src="https://czernik.org/22/59024e7268d4a5f7f7fa204a4dbc13a8"><\/script>';
  // Load a banner only once it is actually on screen, so hidden pages don't request ads
  function loadAds() {
    if (!ad) return;
    document.querySelectorAll('.home-ad').forEach(function (f) {
      if (!f.srcdoc && f.offsetParent !== null) f.srcdoc = ad;
    });
  }
  loadAds();

  var get = function (url) { return fetch(url).then(function (r) { return r.json(); }); };
  Promise.all([get('/api/home').catch(function () { return {}; }), get('/api/moments').catch(function () { return []; })]).then(function (res) {
    var d = res[0], list = res[1];
    (d.top || []).forEach(function (t) {
      var li = document.createElement('li'); li.textContent = t; $('home-top').appendChild(li);
    });
    $('home-top-box').hidden = !(d.top || []).length;
    var photos = (d.slides || []).map(function (id) { return '/api/slide/' + id; })
      .concat(list.map(function (m) { return '/api/moments/' + m.id; }));
    if (photos.length) {
      var i = 0, img = $('home-slides').firstElementChild;
      img.src = photos[0];
      setInterval(function () { i = (i + 1) % photos.length; img.src = photos[i]; }, 4000);
    }
    list.sort(function (a, b) { return b.id - a.id; }).slice(0, 20).forEach(function (m) {
      var fig = document.createElement('figure'), pic = new Image();
      pic.src = '/api/moments/' + m.id; pic.alt = m.caption || 'Barkada moment'; pic.loading = 'lazy';
      fig.appendChild(pic);
      [['b', m.caption], ['p', m.shoutout], ['small', new Date(Number(m.id)).toLocaleString()]].forEach(function (x) {
        if (!x[1]) return;
        var el = document.createElement(x[0]); el.textContent = x[1]; fig.appendChild(el);
      });
      $('moments').appendChild(fig);
    });
    if (!list.length) $('moments').textContent = 'No moments yet. Be the first to share!';
  });

  // Photo templates drawn on a canvas
  var templates = [['Neon', '#ff007f', '#2a0a5e', '🎤'], ['Christmas', '#b91c1c', '#065f46', '🎄'], ['Gold', '#fbbf24', '#3b2502', '⭐'], ['Retro', '#06b6d4', '#7c3aed', '🎵']];
  var chosen = 0, bmp = null, canvas = $('m-preview');
  function draw() {
    if (!bmp) return;
    var t = templates[chosen], g = canvas.getContext('2d');
    canvas.width = canvas.height = 800; canvas.hidden = false;
    var bg = g.createLinearGradient(0, 0, 800, 800);
    bg.addColorStop(0, t[1]); bg.addColorStop(1, t[2]);
    g.fillStyle = bg; g.fillRect(0, 0, 800, 800);
    g.font = '52px sans-serif'; g.textAlign = 'center';
    for (var x = 60; x < 800; x += 136) { g.fillText(t[3], x, 70); g.fillText(t[3], x, 765); }
    var k = Math.min(680 / bmp.width, 600 / bmp.height), w = bmp.width * k, h = bmp.height * k;
    g.fillStyle = '#fff'; g.fillRect(400 - w / 2 - 10, 400 - h / 2 - 10, w + 20, h + 20);
    g.drawImage(bmp, 400 - w / 2, 400 - h / 2, w, h);
  }
  templates.forEach(function (t, n) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = t[3] + ' ' + t[0];
    b.style.background = 'linear-gradient(135deg,' + t[1] + ',' + t[2] + ')';
    if (!n) b.className = 'on';
    b.onclick = function () {
      chosen = n; draw();
      Array.from($('m-templates').children).forEach(function (c) { c.className = c === b ? 'on' : ''; });
    };
    $('m-templates').appendChild(b);
  });
  $('m-file').onchange = async function () {
    try { bmp = await createImageBitmap(this.files[0]); draw(); }
    catch (e) { bmp = null; canvas.hidden = true; $('m-msg').textContent = 'That file is not a photo I can open.'; }
  };
  $('m-send').onclick = async function () {
    var msg = $('m-msg'), btn = this;
    if (!bmp || !$('m-ok').checked) { msg.textContent = 'Choose a photo and tick the consent box.'; return; }
    btn.disabled = true; msg.textContent = 'Sending…';
    var q = 0.8, data;
    do { data = canvas.toDataURL('image/jpeg', q); q -= 0.1; } while (data.length > 95000 && q > 0.2);
    try {
      var r = await fetch('/api/moments', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: data, caption: $('m-caption').value, shoutout: $('m-shout').value, consent: true }) });
      msg.textContent = r.ok ? 'Sent! It will appear after approval.' : 'Could not send. The wall may be full, or try again later.';
      if (r.ok) { $('m-file').value = $('m-caption').value = $('m-shout').value = ''; $('m-ok').checked = false; bmp = null; canvas.hidden = true; }
    } catch (e) { msg.textContent = 'Could not send. Check your internet.'; }
    btn.disabled = false;
  };
})();
