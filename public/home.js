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
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.top-nav, #nav-drawer')) closeMenu(); }, true);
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
  var photos = [], slide = 0;
  function load() {
  Promise.all([get('/api/home').catch(function () { return {}; }), get('/api/moments').catch(function () { return []; })]).then(function (res) {
    var d = res[0], list = res[1];
    $('home-top').textContent = ''; $('moments').textContent = '';
    (d.top || []).forEach(function (t) {
      var li = document.createElement('li'); li.textContent = t; $('home-top').appendChild(li);
    });
    $('home-top-box').hidden = !(d.top || []).length;
    photos = (d.slides || []).map(function (id) { return '/api/slide/' + id; })
      .concat(list.filter(function(m){return m.featured;}).map(function (m) { return '/api/moments/' + m.id; }));
    var img = $('home-slides').firstElementChild;
    slide = 0; img.src = photos[0] || '/logo.webp';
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
  }
  load();
  // Refresh the gallery and featured slideshow without reloading the page.
  document.addEventListener('visibilitychange',function(){if(!document.hidden)load();});
  window.addEventListener('focus',load);
  setInterval(function(){if(!document.hidden)load();},30000);
  setInterval(function () {
    if (photos.length > 1) { slide = (slide + 1) % photos.length; $('home-slides').firstElementChild.src = photos[slide]; }
  }, 4000);
  // Live updates: admin changes, reconnects, and expired photos
  var socket = window.__sbSocket;
  if (socket) { socket.on('photos:changed', load); socket.on('connect', load); }
  setInterval(load, 5 * 60 * 1000);

  // Photo templates drawn on a canvas
  var templates = [['Fiesta', '#f97316', '#db2777', '🎊'], ['Christmas', '#b91c1c', '#065f46', '🎄'], ['New Year', '#0f172a', '#6d28d9', '🎆'],
    ['Birthday', '#ec4899', '#38bdf8', '🎂'], ['Anniversary', '#9f1239', '#f59e0b', '💞'], ['Graduation', '#1e3a8a', '#0f766e', '🎓'],
    ['Valentines', '#e11d48', '#f9a8d4', '❤️'], ['Halloween', '#111827', '#ea580c', '🎃'], ['Neon', '#ff007f', '#2a0a5e', '🎤']];
  var chosen = 0, bmp = null, cut = null, segmenter = null, canvas = $('m-preview');
  var aiBackground = null, aiOccasion = '';
  document.addEventListener('sb:ai-background-ready', function (event) {
    var detail = event.detail || {};
    if (!detail.image || !detail.occasion) return;
    aiBackground = detail.image; aiOccasion = detail.occasion; draw();
  });
  document.addEventListener('sb:occasion-reset', function () { aiBackground = null; aiOccasion = ''; draw(); });
  function draw() {
    if (!bmp) return;
    var t = templates[chosen], g = canvas.getContext('2d');
    canvas.width = canvas.height = 800; canvas.hidden = false;
    var bg = g.createLinearGradient(0, 0, 800, 800);
    bg.addColorStop(0, t[1]); bg.addColorStop(1, t[2]);
    g.fillStyle = bg; g.fillRect(0, 0, 800, 800);
    if (aiBackground) {
      var scale = Math.max(800 / aiBackground.width, 800 / aiBackground.height);
      var iw = aiBackground.width * scale, ih = aiBackground.height * scale;
      g.drawImage(aiBackground, (800 - iw) / 2, (800 - ih) / 2, iw, ih);
    }
    g.textAlign = 'center';
    for (var i = 0; !aiBackground && i < 26; i++) {
      g.font = (34 + (i % 3) * 18) + 'px sans-serif';
      g.fillText(t[3], (i * 307) % 780 + 10, (i * 173) % 760 + 50);
    }
    var photo = cut || bmp;
    var k = Math.min((cut ? 800 : 680) / photo.width, (cut ? 720 : 600) / photo.height), w = photo.width * k, h = photo.height * k;
    if (cut) g.drawImage(cut, 400 - w / 2, 800 - h, w, h);
    else {
      g.fillStyle = '#fff'; g.fillRect(400 - w / 2 - 10, 400 - h / 2 - 10, w + 20, h + 20);
      g.drawImage(bmp, 400 - w / 2, 400 - h / 2, w, h);
    }
    g.font = 'bold 54px sans-serif'; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 6;
    g.strokeText(aiBackground ? aiOccasion : t[0], 400, 66); g.fillText(aiBackground ? aiOccasion : t[0], 400, 66);
    // Brand the exported canvas itself, not just the HTML preview.
    g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(0, 757, 800, 43);
    g.font = 'bold 25px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff';
    g.fillText('singbarkada.online', 400, 785);
  }
  // Background removal runs on the user's own device
  async function removeBackground() {
    var msg = $('m-msg'), source = bmp;
    cut = null; draw();
    if (!source || !$('m-remove').checked) return;
    msg.textContent = 'Removing background…';
    try {
      var base = 'https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation@0.1.1675465747/';
      if (!window.SelfieSegmentation) {
        await new Promise(function (ok, fail) {
          var el = document.createElement('script');
          el.src = base + 'selfie_segmentation.js'; el.onload = ok; el.onerror = fail;
          document.head.appendChild(el);
        });
      }
      if (!segmenter) {
        segmenter = new window.SelfieSegmentation({ locateFile: function (f) { return base + f; } });
        segmenter.setOptions({ modelSelection: 1 });
      }
      var result = await new Promise(function (ok, fail) {
        var timer = setTimeout(fail, 30000);
        segmenter.onResults(function (r) { clearTimeout(timer); ok(r); });
        // Moments cutout refinement v1: larger segmentation input for cleaner boundaries.
        var input = document.createElement('canvas'), k = Math.min(1, 1280 / Math.max(source.width, source.height));
        input.width = source.width * k; input.height = source.height * k;
        input.getContext('2d').drawImage(source, 0, 0, input.width, input.height);
        segmenter.send({ image: input }).catch(fail);
      });
      if (source !== bmp) return;
      var c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = result.image.width; c.height = result.image.height;
      // Refine only the alpha edge; keep original RGB pixels unblurred.
      var mask = document.createElement('canvas'); mask.width = c.width; mask.height = c.height;
      var mg = mask.getContext('2d');
      mg.filter = 'blur(1.2px)';
      mg.drawImage(result.segmentationMask, 0, 0, c.width, c.height);
      g.drawImage(result.image, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(mask, 0, 0);
      g.globalCompositeOperation = 'source-over';
      cut = c; msg.textContent = 'Check the preview. Untick "Remove background" if anyone is cut off.';
      draw();
    } catch (e) { msg.textContent = 'Could not remove the background, so your photo is framed instead.'; }
  }
  $('m-remove').onchange = removeBackground;
  templates.forEach(function (t, n) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = t[3] + ' ' + t[0];
    b.style.background = 'linear-gradient(135deg,' + t[1] + ',' + t[2] + ')';
    if (!n) b.className = 'on';
    b.onclick = function () {
      chosen = n; aiBackground = null; aiOccasion = ''; draw();
      Array.from($('m-templates').children).forEach(function (c) { c.className = c === b ? 'on' : ''; });
    };
    $('m-templates').appendChild(b);
  });
  $('m-file').onchange = async function () {
    try { bmp = await createImageBitmap(this.files[0]); removeBackground(); }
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
