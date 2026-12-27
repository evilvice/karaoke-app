(function () {
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;
  if (!location.search && location.hash !== '#sing') body.classList.add('on-home');
  function leave() { body.classList.remove('on-home'); window.scrollTo(0, 0); }
  $('start-singing').onclick = leave;
  function closeMenu() { if (!$('nav-drawer').classList.contains('hidden')) window.toggleDrawer(false); }
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.top-nav')) closeMenu(); }, true);
  window.addEventListener('blur', closeMenu); // tap on the video or an ad
  document.addEventListener('click', function (e) {
    if (e.target.closest('.site-footer button, .drawer-item:not(#nav-home):not(#nav-moments)')) leave();
    if (e.target.closest('.brand-emblem, .brand-text-stack')) window.goHome();
  });
  window.goHome = function (section) {
    if (!$('nav-drawer').classList.contains('hidden')) window.toggleDrawer();
    window.navigateTo('stage');
    body.classList.add('on-home');
    setTimeout(function () {
      if (section) $(section).parentNode.scrollIntoView();
      else window.scrollTo(0, 0);
    }, 300);
  };
  var ad = '<body style="margin:0;text-align:center"><script>atOptions={key:"59024e7268d4a5f7f7fa204a4dbc13a8",format:"iframe",height:50,width:320,params:{}}<\/script><script data-cfasync="false" src="https://czernik.org/22/59024e7268d4a5f7f7fa204a4dbc13a8"><\/script>';
  document.querySelectorAll('.home-ad').forEach(function (f) { f.srcdoc = ad; });
  fetch('/api/home').then(function (r) { return r.json(); }).then(function (d) {
    (d.top || []).forEach(function (t) {
      var li = document.createElement('li'); li.textContent = t; $('home-top').appendChild(li);
    });
    $('home-top-box').hidden = !(d.top || []).length;
    var ids = d.slides || [], i = 0, img = $('home-slides').firstElementChild;
    if (!ids.length) return;
    img.src = '/api/slide/' + ids[0];
    setInterval(function () { i = (i + 1) % ids.length; img.src = '/api/slide/' + ids[i]; }, 4000);
  }).catch(function () {});
})();

(function () {
  var $ = function (id) { return document.getElementById(id); };
  fetch('/api/moments').then(function (r) { return r.json(); }).then(function (list) {
    list.forEach(function (m) {
      var fig = document.createElement('figure'), img = new Image(), cap = document.createElement('figcaption');
      img.src = '/api/moments/' + m.id; img.alt = m.caption || 'Barkada moment'; img.loading = 'lazy';
      cap.textContent = m.caption;
      fig.append(img, cap); $('moments').appendChild(fig);
    });
  }).catch(function () {});
  $('m-send').onclick = async function () {
    var file = $('m-file').files[0], msg = $('m-msg'), btn = this;
    if (!file || !$('m-ok').checked) { msg.textContent = 'Choose a photo and tick the consent box.'; return; }
    btn.disabled = true; msg.textContent = 'Sending…';
    try {
      var bmp = await createImageBitmap(file), k = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
      var c = document.createElement('canvas'), q = 0.8, data;
      c.width = bmp.width * k; c.height = bmp.height * k;
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      do { data = c.toDataURL('image/jpeg', q); q -= 0.1; } while (data.length > 95000 && q > 0.2);
      var r = await fetch('/api/moments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: data, caption: $('m-caption').value, consent: true }) });
      msg.textContent = r.ok ? 'Sent! It will appear after approval.' : 'Could not send. The wall may be full, or try again later.';
      if (r.ok) { $('m-file').value = ''; $('m-caption').value = ''; $('m-ok').checked = false; }
    } catch (e) { msg.textContent = 'Could not send that photo.'; }
    btn.disabled = false;
  };
})();
