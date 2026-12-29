(function () {
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;

  function show(page) {
    body.classList.toggle('on-home', page === 'home');
    body.classList.toggle('on-moments', page === 'moments');
    document.querySelectorAll('.sb-tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === (page || 'stage'));
    });
    loadAds();
  }

  if (!location.search) {
    if (location.hash === '#moments') show('moments');
    else if (location.hash !== '#sing') show('home');
  }

  window.goHome = function (section) {
    if ($('nav-drawer') && !$('nav-drawer').classList.contains('hidden')) window.toggleDrawer(false);
    window.navigateTo('stage');
    show(section === 'moments' ? 'moments' : 'home');
    window.scrollTo(0, 0);
  };

  function closeMenu() {
    if ($('nav-drawer') && !$('nav-drawer').classList.contains('hidden')) window.toggleDrawer(false);
  }
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.top-nav')) closeMenu(); }, true);
  window.addEventListener('blur', closeMenu);

  var startBtn = $('start-singing');
  if (startBtn) startBtn.onclick = function () { show(); window.scrollTo(0, 0); };

  document.addEventListener('click', function (e) {
    if (e.target.closest('.site-footer button, .drawer-item:not(#nav-home):not(#nav-moments)')) show();
    if (e.target.closest('.top-nav .brand-emblem, .top-nav .brand-text-stack')) window.goHome();
  });

  // Top two-tab switcher inside #home and #moments-page
  document.querySelectorAll('.sb-tab-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-tab');
      if (target === 'home') window.goHome();
      else if (target === 'moments') window.goHome('moments');
      else { show(); window.scrollTo(0, 0); }
    });
  });

  // Adsterra lazy iframe
  var ad = '<body style="margin:0;text-align:center"><script>atOptions={key:"59024e7268d4a5f7f7fa204a4dbc13a8",format:"iframe",height:50,width:320,params:{}}<\/script><script data-cfasync="false" src="https://czernik.org/22/59024e7268d4a5f7f7fa204a4dbc13a8"><\/script>';
  function loadAds() {
    if (!ad) return;
    document.querySelectorAll('.home-ad').forEach(function (f) {
      if (!f.srcdoc && f.offsetParent !== null) f.srcdoc = ad;
    });
  }
  loadAds();

  function formatTimeLeft(expiresAt) {
    var diff = Math.max(0, Number(expiresAt) - Date.now());
    var totalHours = Math.floor(diff / 3600000);
    var days = Math.floor(totalHours / 24);
    var hours = totalHours % 24;
    if (days > 0) return days + 'd ' + hours + 'h left';
    var mins = Math.floor((diff % 3600000) / 60000);
    return hours + 'h ' + mins + 'm left';
  }

  function renderMomentCard(m, compact) {
    var card = document.createElement('figure');
    card.className = 'sb-moment-card';
    var imgWrap = document.createElement('div');
    imgWrap.className = 'sb-moment-img-wrap';
    var pic = new Image();
    pic.src = '/api/moments/' + m.id;
    pic.alt = m.caption || 'Barkada moment';
    pic.loading = 'lazy';
    imgWrap.appendChild(pic);

    var wm = document.createElement('span');
    wm.className = 'sb-photo-wm';
    wm.textContent = 'singbarkada.online';
    imgWrap.appendChild(wm);
    card.appendChild(imgWrap);

    var meta = document.createElement('div');
    meta.className = 'sb-moment-meta';

    var topRow = document.createElement('div');
    topRow.className = 'sb-moment-top';
    var tag = document.createElement('span');
    tag.className = 'sb-moment-tag';
    tag.textContent = m.template || 'KARAOKE STAGE';
    var timer = document.createElement('span');
    timer.className = 'sb-moment-timer';
    timer.textContent = '⏳ ' + formatTimeLeft(m.expiresAt || (Number(m.id) + 7 * 86400000));
    topRow.append(tag, timer);
    meta.appendChild(topRow);

    if (m.caption) {
      var cap = document.createElement('b');
      cap.className = 'sb-moment-cap';
      cap.textContent = m.caption;
      meta.appendChild(cap);
    }
    if (m.shoutout && !compact) {
      var sh = document.createElement('p');
      sh.className = 'sb-moment-shout';
      sh.textContent = m.shoutout;
      meta.appendChild(sh);
    }

    var reactRow = document.createElement('div');
    reactRow.className = 'sb-moment-reacts';
    var heartBtn = document.createElement('button');
    heartBtn.type = 'button';
    heartBtn.textContent = '❤️ ' + Number(m.hearts || 0);
    heartBtn.onclick = async function () {
      heartBtn.disabled = true;
      var r = await fetch('/api/moments/' + m.id + '/react', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'heart' }) });
      if (r.ok) { var d = await r.json(); heartBtn.textContent = '❤️ ' + d.hearts; }
      heartBtn.disabled = false;
    };
    var likeBtn = document.createElement('button');
    likeBtn.type = 'button';
    likeBtn.textContent = '👍 ' + Number(m.likes || 0);
    likeBtn.onclick = async function () {
      likeBtn.disabled = true;
      var r = await fetch('/api/moments/' + m.id + '/react', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'like' }) });
      if (r.ok) { var d = await r.json(); likeBtn.textContent = '👍 ' + d.likes; }
      likeBtn.disabled = false;
    };
    reactRow.append(heartBtn, likeBtn);
    meta.appendChild(reactRow);

    card.appendChild(meta);
    return card;
  }

  var get = function (url) { return fetch(url).then(function (r) { return r.json(); }); };
  var photos = [], slide = 0;

  function load() {
    Promise.all([get('/api/home').catch(function () { return {}; }), get('/api/moments').catch(function () { return { items: [], totalQueued: 0, maxCapacity: 100 }; })]).then(function (res) {
      var d = res[0];
      var payload = Array.isArray(res[1]) ? { items: res[1], totalQueued: res[1].length, maxCapacity: 100 } : (res[1] || { items: [], totalQueued: 0, maxCapacity: 100 });
      var list = payload.items || [];

      if ($('sb-capacity-badge')) {
        $('sb-capacity-badge').textContent = 'Server capacity: ' + payload.totalQueued + '/' + (payload.maxCapacity || 100) + ' moments';
      }

      if ($('home-top')) {
        $('home-top').textContent = '';
        (d.top || []).forEach(function (t) {
          var li = document.createElement('li'); li.textContent = t; $('home-top').appendChild(li);
        });
        if ($('home-top-box')) $('home-top-box').hidden = !(d.top || []).length;
      }

      photos = (d.slides || []).map(function (id) { return '/api/slide/' + id; })
        .concat(list.map(function (m) { return '/api/moments/' + m.id; }));
      if ($('home-slides') && $('home-slides').firstElementChild) {
        slide = 0; $('home-slides').firstElementChild.src = photos[0] || '/logo.webp';
      }

      ['home-moments-showcase', 'moments'].forEach(function (targetId, idx) {
        var box = $(targetId);
        if (!box) return;
        box.textContent = '';
        if (!list.length) {
          var empty = document.createElement('div');
          empty.className = 'sb-empty-moments';
          empty.textContent = 'No approved moments yet. Be the first to share your barkada moment!';
          box.appendChild(empty);
          return;
        }
        list.forEach(function (m) {
          box.appendChild(renderMomentCard(m, idx === 0));
        });
      });
    });
  }

  load();
  setInterval(function () {
    if (photos.length > 1 && $('home-slides') && $('home-slides').firstElementChild) {
      slide = (slide + 1) % photos.length;
      $('home-slides').firstElementChild.src = photos[slide];
    }
  }, 4000);

  var socket = window.__sbSocket;
  if (socket) { socket.on('photos:changed', load); socket.on('connect', load); }
  setInterval(load, 5 * 60 * 1000);

  // --- CELEBRATION TEMPLATES + PRO PHOTO EDITOR ---
  var templates = [
    { name: 'Karaoke & Singing', c1: '#4c1d95', c2: '#be185d', icon: '🎤' },
    { name: 'Christmas', c1: '#b91c1c', c2: '#065f46', icon: '🎄' },
    { name: 'New Year', c1: '#0f172a', c2: '#6d28d9', icon: '🎆' },
    { name: "Valentine's", c1: '#e11d48', c2: '#f472b6', icon: '❤️' },
    { name: 'Birthday', c1: '#ec4899', c2: '#0284c7', icon: '🎂' },
    { name: 'Fiesta / Party', c1: '#f97316', c2: '#db2777', icon: '🎊' },
    { name: 'Graduation', c1: '#1e3a8a', c2: '#0f766e', icon: '🎓' }
  ];

  var quickFilters = [
    { name: 'Stage Glow', css: 'contrast(1.08) saturate(1.18) brightness(1.05)' },
    { name: 'Party Vibe', css: 'saturate(1.35) contrast(1.12) hue-rotate(-8deg)' },
    { name: 'Warm Gold', css: 'sepia(0.28) saturate(1.2) brightness(1.06)' },
    { name: 'Retro Mic', css: 'sepia(0.45) contrast(0.95) brightness(0.98)' },
    { name: 'Crisp HD', css: 'contrast(1.18) brightness(1.04) saturate(1.05)' },
    { name: 'B&W', css: 'grayscale(1) contrast(1.2)' }
  ];

  var chosenTpl = 0;
  var chosenFilter = 0;
  var bmp = null, cut = null, segmenter = null;
  var canvas = $('m-preview');
  var tplSelect = $('m-template-select');

  if (tplSelect) {
    templates.forEach(function (t, i) {
      var opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = t.icon + ' ' + t.name + (i === 0 ? ' (Default)' : '');
      tplSelect.appendChild(opt);
    });
    tplSelect.onchange = function () {
      chosenTpl = Number(this.value) || 0;
      draw();
    };
  }

  var filterRow = $('m-quick-filters');
  if (filterRow) {
    quickFilters.forEach(function (f, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sb-filter-chip' + (i === 0 ? ' on' : '');
      b.textContent = f.name;
      b.onclick = function () {
        chosenFilter = i;
        Array.from(filterRow.children).forEach(function (c) { c.classList.toggle('on', c === b); });
        draw();
      };
      filterRow.appendChild(b);
    });
  }

  function buildFilterString() {
    var br = Number(($('m-brightness') && $('m-brightness').value) || 100);
    var ct = Number(($('m-contrast') && $('m-contrast').value) || 100);
    var sa = Number(($('m-saturation') && $('m-saturation').value) || 100);
    if ($('m-smooth') && $('m-smooth').checked) { ct -= 4; br += 4; }
    if ($('m-brighten') && $('m-brighten').checked) { br += 10; }
    if ($('m-glow') && $('m-glow').checked) { sa += 14; br += 5; }
    return quickFilters[chosenFilter].css + ' brightness(' + (br / 100).toFixed(2) + ') contrast(' + (ct / 100).toFixed(2) + ') saturate(' + (sa / 100).toFixed(2) + ')';
  }

  function draw() {
    if (!bmp || !canvas) return;
    var t = templates[chosenTpl] || templates[0];
    var g = canvas.getContext('2d');
    canvas.width = 800; canvas.height = 800; canvas.hidden = false;

    var bg = g.createLinearGradient(0, 0, 800, 800);
    bg.addColorStop(0, t.c1); bg.addColorStop(1, t.c2);
    g.fillStyle = bg; g.fillRect(0, 0, 800, 800);

    g.textAlign = 'center';
    for (var i = 0; i < 20; i++) {
      g.font = (32 + (i % 3) * 16) + 'px sans-serif';
      g.globalAlpha = 0.28;
      g.fillText(t.icon, (i * 307) % 760 + 20, (i * 173) % 740 + 50);
    }
    g.globalAlpha = 1;

    var photo = cut || bmp;
    var k = Math.min((cut ? 780 : 680) / photo.width, (cut ? 700 : 580) / photo.height);
    var w = photo.width * k, h = photo.height * k;

    g.save();
    g.filter = buildFilterString();
    if (cut) {
      g.drawImage(cut, 400 - w / 2, 748 - h, w, h);
    } else {
      g.fillStyle = '#fff';
      g.fillRect(400 - w / 2 - 8, 390 - h / 2 - 8, w + 16, h + 16);
      g.drawImage(bmp, 400 - w / 2, 390 - h / 2, w, h);
    }
    g.restore();

    // Template Title Top
    g.font = 'bold 42px sans-serif';
    g.fillStyle = '#fde047';
    g.strokeStyle = 'rgba(0,0,0,0.8)';
    g.lineWidth = 6;
    g.strokeText(t.icon + ' ' + t.name, 400, 58);
    g.fillText(t.icon + ' ' + t.name, 400, 58);

    // Bottom watermark: singbarkada.online
    g.fillStyle = 'rgba(0,0,0,0.58)';
    g.fillRect(0, 748, 800, 52);
    g.font = 'bold 26px sans-serif';
    g.fillStyle = '#fde047';
    g.fillText('singbarkada.online', 400, 783);
  }

  ['m-brightness', 'm-contrast', 'm-saturation', 'm-smooth', 'm-brighten', 'm-glow'].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener('input', draw);
    if (el) el.addEventListener('change', draw);
  });

  async function removeBackground() {
    var msg = $('m-msg'), source = bmp;
    cut = null; draw();
    if (!source || !($('m-remove') && $('m-remove').checked)) return;
    if (msg) msg.textContent = '✨ Removing background on your device…';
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
      cut = c;
      if (msg) msg.textContent = '✨ AI background removed — people layered in front!';
      draw();
    } catch (e) {
      if (msg) msg.textContent = 'Could not remove background — photo framed cleanly instead.';
    }
  }

  if ($('m-remove')) $('m-remove').onchange = removeBackground;
  if ($('m-file')) {
    $('m-file').onchange = async function () {
      if (!this.files || !this.files[0]) return;
      try { bmp = await createImageBitmap(this.files[0]); removeBackground(); }
      catch (e) { bmp = null; if (canvas) canvas.hidden = true; if ($('m-msg')) $('m-msg').textContent = 'That file is not a photo I can open.'; }
    };
  }

  async function doUpload() {
    var msg = $('m-msg');
    if (msg) msg.textContent = 'Uploading to admin queue…';
    var q = 0.82, data;
    do { data = canvas.toDataURL('image/jpeg', q); q -= 0.1; } while (data.length > 130000 && q > 0.25);
    try {
      var r = await fetch('/api/moments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: data,
          caption: $('m-caption') ? $('m-caption').value : '',
          shoutout: $('m-shout') ? $('m-shout').value : '',
          template: (templates[chosenTpl] && templates[chosenTpl].name) || 'Karaoke & Singing',
          consent: true
        })
      });
      var d = await r.json().catch(function () { return {}; });
      if (r.ok) {
        if (msg) msg.textContent = '✅ Sent! Waiting for admin approval (' + (d.count || '') + '/' + (d.max || 100) + ').';
        if ($('m-file')) $('m-file').value = '';
        if ($('m-caption')) $('m-caption').value = '';
        if ($('m-shout')) $('m-shout').value = '';
        if ($('m-ok')) $('m-ok').checked = false;
        bmp = null; cut = null;
        if (canvas) canvas.hidden = true;
      } else {
        if (msg) msg.textContent = d.error || 'Server capacity reached or upload failed.';
      }
    } catch (e) {
      if (msg) msg.textContent = 'Could not send. Check your internet.';
    }
  }

  // Share to Social Media prompt before upload
  if ($('m-send')) {
    $('m-send').onclick = function () {
      var msg = $('m-msg');
      if (!bmp || !($('m-ok') && $('m-ok').checked)) {
        if (msg) msg.textContent = 'Choose a photo and tick the consent box first.';
        return;
      }
      if ($('sb-share-modal')) $('sb-share-modal').classList.remove('hidden');
      else doUpload();
    };
  }
  if ($('sb-share-close')) $('sb-share-close').onclick = function () { $('sb-share-modal').classList.add('hidden'); };
  if ($('sb-skip-submit')) $('sb-skip-submit').onclick = function () { $('sb-share-modal').classList.add('hidden'); doUpload(); };
  if ($('sb-share-fb-tiktok')) {
    $('sb-share-fb-tiktok').onclick = function () {
      $('sb-share-modal').classList.add('hidden');
      window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent('https://singbarkada.online'), '_blank', 'noopener,noreferrer');
      doUpload();
    };
  }
})();
