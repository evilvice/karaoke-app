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
      .concat(list.map(function (m) { return '/api/moments/' + m.id; }));
    var img = $('home-slides').firstElementChild;
    slide = 0; img.src = photos[0] || '/logo.webp';
    list.sort(function (a, b) { return b.id - a.id; }).slice(0, 100).forEach(function (m) {
      var fig = document.createElement('figure'), pic = new Image();
      pic.src = '/api/moments/' + m.id; pic.alt = m.caption || 'Barkada moment'; pic.loading = 'lazy';
      fig.appendChild(pic);
      var meta = document.createElement('figcaption');
      if (m.caption) { var b = document.createElement('b'); b.textContent = m.caption; meta.appendChild(b); }
      if (m.shoutout) { var p = document.createElement('p'); p.className = 'moment-shout'; p.textContent = '📣 ' + m.shoutout; meta.appendChild(p); }
      var sm = document.createElement('small'); sm.textContent = new Date(Number(m.id)).toLocaleString(); meta.appendChild(sm);
      fig.appendChild(meta);
      $('moments').appendChild(fig);
    });
    if (!list.length) $('moments').textContent = 'No moments yet. Be the first to share!';
  });
  }
  load();
  setInterval(function () {
    if (photos.length > 1) { slide = (slide + 1) % photos.length; $('home-slides').firstElementChild.src = photos[slide]; }
  }, 4000);
  // Live updates: admin changes, reconnects, and expired photos
  var socket = window.__sbSocket;
  if (socket) { socket.on('photos:changed', load); socket.on('connect', load); }
  setInterval(load, 5 * 60 * 1000);

  // Beauty filters, photo adjustments, celebration templates & shout-out studio
  var templates = [
    { name: 'Fiesta', c1: '#f97316', c2: '#db2777', accent: '#fde047', icon: '🎊', banner: 'FIESTA NIGHT' },
    { name: 'Christmas', c1: '#991b1b', c2: '#065f46', accent: '#fef08a', icon: '🎄', banner: 'MERRY CHRISTMAS' },
    { name: 'New Year', c1: '#090d16', c2: '#6d28d9', accent: '#38bdf8', icon: '🎆', banner: 'HAPPY NEW YEAR' },
    { name: 'Birthday', c1: '#db2777', c2: '#0284c7', accent: '#fde68a', icon: '🎂', banner: 'HAPPY BIRTHDAY' },
    { name: 'Anniversary', c1: '#881337', c2: '#d97706', accent: '#fecdd3', icon: '💞', banner: 'ANNIVERSARY' },
    { name: 'Graduation', c1: '#1e3a8a', c2: '#0f766e', accent: '#fde047', icon: '🎓', banner: 'CONGRATS GRAD' },
    { name: 'Valentines', c1: '#be123c', c2: '#f472b6', accent: '#fff1f2', icon: '❤️', banner: 'BARKADA LOVE' },
    { name: 'Halloween', c1: '#111827', c2: '#ea580c', accent: '#a855f7', icon: '🎃', banner: 'SPOOKY BARKADA' },
    { name: 'Neon Stage', c1: '#ff007f', c2: '#240b4c', accent: '#22d3ee', icon: '🎤', banner: 'SINGBARKADA LIVE' }
  ];
  var presets = {
    natural: { smooth: 25, glow: 15, brightness: 103, contrast: 103, saturate: 106, warmth: 8 },
    studio:  { smooth: 55, glow: 35, brightness: 108, contrast: 106, saturate: 112, warmth: 14 },
    golden:  { smooth: 35, glow: 42, brightness: 106, contrast: 104, saturate: 122, warmth: 38 },
    pop:     { smooth: 20, glow: 25, brightness: 105, contrast: 118, saturate: 132, warmth: 5 }
  };
  var chosen = 0, bmp = null, cut = null, segmenter = null, canvas = $('m-preview');

  function getAdj() {
    var val = function (id, d) { var el = $(id); return el ? Number(el.value) : d; };
    return {
      smooth: val('m-smooth', 30),
      glow: val('m-glow', 20),
      brightness: val('m-bright', 104),
      contrast: val('m-contrast', 104),
      saturate: val('m-sat', 110),
      warmth: val('m-warm', 10),
      includeShout: $('m-shout-card') ? $('m-shout-card').checked : true
    };
  }

  function buildAdjustedSubject(src, adj) {
    var w = src.width, h = src.height;
    var base = document.createElement('canvas');
    base.width = w; base.height = h;
    var bg = base.getContext('2d');
    bg.filter = 'brightness(' + adj.brightness + '%) contrast(' + adj.contrast + '%) saturate(' + adj.saturate + '%)';
    bg.drawImage(src, 0, 0, w, h);
    bg.filter = 'none';

    if (adj.smooth > 0) {
      var soft = document.createElement('canvas');
      soft.width = w; soft.height = h;
      var sg = soft.getContext('2d');
      sg.filter = 'blur(' + (adj.smooth * 0.14).toFixed(1) + 'px) brightness(106%)';
      sg.drawImage(base, 0, 0, w, h);
      bg.save();
      bg.globalAlpha = Math.min(0.45, adj.smooth / 180);
      bg.drawImage(soft, 0, 0, w, h);
      bg.restore();
    }

    if (adj.glow > 0) {
      var bloom = document.createElement('canvas');
      bloom.width = w; bloom.height = h;
      var lg = bloom.getContext('2d');
      lg.filter = 'blur(' + (adj.glow * 0.22).toFixed(1) + 'px) brightness(115%)';
      lg.drawImage(base, 0, 0, w, h);
      bg.save();
      bg.globalCompositeOperation = 'screen';
      bg.globalAlpha = Math.min(0.35, adj.glow / 220);
      bg.drawImage(bloom, 0, 0, w, h);
      bg.restore();
    }

    if (adj.warmth !== 0) {
      bg.save();
      bg.globalCompositeOperation = adj.warmth > 0 ? 'soft-light' : 'overlay';
      bg.globalAlpha = Math.min(0.35, Math.abs(adj.warmth) / 140);
      bg.fillStyle = adj.warmth > 0 ? '#ff9e44' : '#38bdf8';
      bg.fillRect(0, 0, w, h);
      bg.restore();
    }
    return base;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw() {
    if (!bmp || !canvas) return;
    var t = templates[chosen], adj = getAdj(), g = canvas.getContext('2d');
    var W = 800, H = 880;
    canvas.width = W; canvas.height = H; canvas.hidden = false;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';

    // Celebration backdrop
    var grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, t.c1);
    grad.addColorStop(0.55, t.c2);
    grad.addColorStop(1, '#090714');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    // Radial spotlight behind subject
    var spot = g.createRadialGradient(W / 2, 430, 40, W / 2, 430, 420);
    spot.addColorStop(0, 'rgba(255,255,255,0.28)');
    spot.addColorStop(0.6, 'rgba(255,255,255,0.06)');
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = spot;
    g.fillRect(0, 0, W, H);

    // Subtle celebration confetti & sparkles
    g.save();
    g.textAlign = 'center';
    for (var i = 0; i < 24; i++) {
      var px = ((i * 293 + chosen * 71) % (W - 60)) + 30;
      var py = ((i * 197 + chosen * 43) % 640) + 95;
      g.globalAlpha = i % 3 === 0 ? 0.36 : 0.18;
      g.font = (26 + (i % 3) * 14) + 'px sans-serif';
      g.fillText(t.icon, px, py);
    }
    g.restore();

    // Inner decorative border frame
    g.save();
    g.strokeStyle = t.accent;
    g.lineWidth = 4;
    g.globalAlpha = 0.72;
    roundRect(g, 24, 24, W - 48, H - 48, 32);
    g.stroke();
    g.restore();

    // Top celebration ribbon
    g.save();
    roundRect(g, 150, 44, W - 300, 68, 34);
    g.fillStyle = 'rgba(10, 8, 22, 0.72)';
    g.fill();
    g.strokeStyle = t.accent;
    g.lineWidth = 2.5;
    g.stroke();
    g.fillStyle = '#fff';
    g.font = '800 30px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t.icon + '  ' + t.banner + '  ' + t.icon, W / 2, 79);
    g.restore();

    // Subject (background-removed cutout or framed photo) with beauty adjustments
    var rawSub = cut || bmp;
    var editedSub = buildAdjustedSubject(rawSub, adj);
    var hasShoutFooter = adj.includeShout && (($('m-caption') && $('m-caption').value.trim()) || ($('m-shout') && $('m-shout').value.trim()));
    var maxBoxH = hasShoutFooter ? 560 : 660;
    var maxBoxW = cut ? 730 : 640;
    var scale = Math.min(maxBoxW / editedSub.width, maxBoxH / editedSub.height);
    var pw = editedSub.width * scale, ph = editedSub.height * scale;
    var px = (W - pw) / 2;
    var py = cut ? (hasShoutFooter ? 715 - ph : 815 - ph) : (145 + (maxBoxH - ph) / 2);

    g.save();
    if (!cut) {
      g.shadowColor = 'rgba(0,0,0,0.55)';
      g.shadowBlur = 28;
      g.shadowOffsetY = 12;
      roundRect(g, px - 14, py - 14, pw + 28, ph + 28, 24);
      g.fillStyle = '#fff';
      g.fill();
      g.shadowColor = 'transparent';
      roundRect(g, px, py, pw, ph, 16);
      g.clip();
      g.drawImage(editedSub, px, py, pw, ph);
    } else {
      g.shadowColor = 'rgba(0,0,0,0.65)';
      g.shadowBlur = 26;
      g.shadowOffsetY = 8;
      g.drawImage(editedSub, px, py, pw, ph);
    }
    g.restore();

    // Shout-out & caption card overlay at bottom of exported image
    if (hasShoutFooter) {
      var cap = ($('m-caption') ? $('m-caption').value.trim() : '');
      var shout = ($('m-shout') ? $('m-shout').value.trim() : '');
      g.save();
      roundRect(g, 48, 728, W - 96, 114, 22);
      g.fillStyle = 'rgba(11, 9, 24, 0.84)';
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.22)';
      g.lineWidth = 2;
      g.stroke();
      g.textAlign = 'left';
      g.fillStyle = t.accent;
      g.font = '700 24px system-ui, -apple-system, sans-serif';
      g.fillText(cap || (t.name + ' Moment'), 74, 766);
      g.fillStyle = '#fff';
      g.font = '500 26px system-ui, -apple-system, sans-serif';
      g.fillText(shout ? '📣 "' + shout + '"' : 'SingBarkada.online', 74, 810);
      g.restore();
    }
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
        var input = document.createElement('canvas'), k = Math.min(1, 800 / Math.max(source.width, source.height));
        input.width = source.width * k; input.height = source.height * k;
        input.getContext('2d').drawImage(source, 0, 0, input.width, input.height);
        segmenter.send({ image: input }).catch(fail);
      });
      if (source !== bmp) return;
      var c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = result.image.width; c.height = result.image.height;
      g.drawImage(result.segmentationMask, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-in';
      g.drawImage(result.image, 0, 0);
      cut = c; msg.textContent = 'Background removed! Pick a celebration template and tune your beauty filters.';
      draw();
    } catch (e) { msg.textContent = 'Could not remove the background, so your photo is framed instead.'; }
  }
  $('m-remove').onchange = removeBackground;

  document.querySelectorAll('[data-preset]').forEach(function (btn) {
    btn.onclick = function () {
      var p = presets[btn.getAttribute('data-preset')];
      if (!p) return;
      if ($('m-smooth')) $('m-smooth').value = p.smooth;
      if ($('m-glow')) $('m-glow').value = p.glow;
      if ($('m-bright')) $('m-bright').value = p.brightness;
      if ($('m-contrast')) $('m-contrast').value = p.contrast;
      if ($('m-sat')) $('m-sat').value = p.saturate;
      if ($('m-warm')) $('m-warm').value = p.warmth;
      document.querySelectorAll('[data-preset]').forEach(function (b) { b.classList.toggle('on', b === btn); });
      draw();
    };
  });
  ['m-smooth', 'm-glow', 'm-bright', 'm-contrast', 'm-sat', 'm-warm'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', draw);
  });
  ['m-caption', 'm-shout', 'm-shout-card'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', draw), el.addEventListener('change', draw);
  });

  templates.forEach(function (t, n) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = t.icon + ' ' + t.name;
    b.style.background = 'linear-gradient(135deg,' + t.c1 + ',' + t.c2 + ')';
    if (!n) b.className = 'on';
    b.onclick = function () {
      chosen = n; draw();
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
    var q = 0.92, data;
    do { data = canvas.toDataURL('image/jpeg', q); q -= 0.05; } while (data.length > 95000 && q > 0.35);
    try {
      var r = await fetch('/api/moments', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: data, caption: $('m-caption').value, shoutout: $('m-shout').value, consent: true }) });
      msg.textContent = r.ok ? 'Sent! It will appear on the homepage after approval.' : 'Could not send. The wall may be full, or try again later.';
      if (r.ok) { $('m-file').value = $('m-caption').value = $('m-shout').value = ''; $('m-ok').checked = false; bmp = null; cut = null; canvas.hidden = true; }
    } catch (e) { msg.textContent = 'Could not send. Check your internet.'; }
    btn.disabled = false;
  };    btn.disabled = false;
  };
})();
