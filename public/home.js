(function () {
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;
  function show(page) {
    var moments = page === 'moments';
    body.classList.toggle('on-home', !moments);
    body.classList.toggle('on-moments', moments);
    $('tab-home').classList.toggle('active', !moments);
    $('tab-moments').classList.toggle('active', moments);
    loadAds();
  }
  if (!location.search) {
    if (location.hash === '#moments') show('moments');
    else if (location.hash !== '#sing') show('home');
  }
  window.goHome = function (section) {
    if (!$('nav-drawer').classList.contains('hidden')) window.toggleDrawer(false);
    window.navigateTo('stage'); show(section === 'moments' ? 'moments' : 'home');
    history.replaceState(null, '', section === 'moments' ? '#moments' : '#home');
    window.scrollTo(0, 0);
  };
  function closeMenu() { if (!$('nav-drawer').classList.contains('hidden')) window.toggleDrawer(false); }
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.top-nav')) closeMenu(); }, true);
  window.addEventListener('blur', closeMenu);
  $('start-singing').onclick = function () { body.classList.remove('on-home'); body.classList.remove('on-moments'); window.navigateTo('stage'); window.scrollTo(0, 0); };
  document.addEventListener('click', function (e) {
    if (e.target.closest('.site-footer button, .drawer-item:not(#nav-home):not(#nav-moments)')) { body.classList.remove('on-home', 'on-moments'); }
    if (e.target.closest('.top-nav .brand-emblem, .top-nav .brand-text-stack')) window.goHome();
  });
  var drawer = $('nav-drawer'), items = drawer.querySelectorAll('.drawer-item');
  var anchor = items[items.length - 1].nextElementSibling;
  ['home', 'stage', 'moments', 'topsongs', 'howto', 'visitors', 'about', 'contact', 'privacy', 'terms'].forEach(function (n) { var el = $('nav-' + n); if (el) drawer.insertBefore(el, anchor); });
  [['stage', '🎤 Start Singing'], ['moments', '📸 Barkada Moments'], ['howto', '📖 How It Works'], ['contact', '💬 Contact Us']].forEach(function (p) { var el = $('nav-' + p[0]); if (el) (el.querySelector('span') || el).textContent = p[1]; });
  var ad = '<body style="margin:0;text-align:center"><script>atOptions={key:"59024e7268d4a5f7f7fa204a4dbc13a8",format:"iframe",height:50,width:320,params:{}}<\/script><script data-cfasync="false" src="https://czernik.org/22/59024e7268d4a5f7f7fa204a4dbc13a8"><\/script>';
  function loadAds() { document.querySelectorAll('.home-ad').forEach(function (f) { if (!f.srcdoc && f.offsetParent !== null) f.srcdoc = ad; }); }
  loadAds();
  var get = function (url) { return fetch(url).then(function (r) { return r.json(); }); };
  var photos = [], slide = 0;
  var celebrationNames = ['Karaoke & Singing Stage', 'Christmas Celebration', 'New Year Celebration', "Valentine's Day", 'Easter Celebration', 'Eid Celebration', 'Halloween Party', 'Birthday Celebration', 'Fiesta Celebration', 'Anniversary', 'Graduation'];
  function leftTime(id) { var ms = 7 * 86400000 - (Date.now() - Number(id)); if (ms <= 0) return 'Expired'; var d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000); return (d ? d + 'd ' : '') + h + 'h left'; }
  function load() {
    Promise.all([get('/api/home').catch(function () { return {}; }), get('/api/moments').catch(function () { return []; })]).then(function (res) {
      var d = res[0], list = res[1] || [];
      $('home-top').textContent = ''; (d.top || []).forEach(function (t) { var li = document.createElement('li'); li.textContent = t; $('home-top').appendChild(li); });
      $('home-top-box').hidden = !(d.top || []).length;
      photos = (d.slides || []).map(function (id) { return '/api/slide/' + id; });
      var hostSlides = $('home-slides'); if (hostSlides) { var img = hostSlides.firstElementChild; if (img) img.src = photos[0] || '/logo.webp'; }
      var grid = $('moments'); grid.textContent = '';
      list.slice(0, 10).forEach(function (m) {
        var fig = document.createElement('article'); fig.className = 'sb-moment-card';
        var media = document.createElement('div'); media.className = 'sb-moment-media';
        var pic = new Image(); pic.src = '/api/moments/' + encodeURIComponent(m.id); pic.alt = m.caption || 'Barkada moment'; pic.loading = 'lazy'; media.appendChild(pic);
        fig.appendChild(media);
        var meta = document.createElement('div'); meta.className = 'sb-card-meta';
        var tag = document.createElement('span'); tag.className = 'sb-celebration-tag'; tag.textContent = '✨ ' + (m.template || 'Karaoke & Singing'); meta.appendChild(tag);
        var timer = document.createElement('span'); timer.className = 'sb-countdown'; timer.textContent = '⌛ ' + leftTime(m.id); meta.appendChild(timer); fig.appendChild(meta);
        if (m.caption) { var title = document.createElement('b'); title.className = 'sb-card-title'; title.textContent = m.caption; fig.appendChild(title); }
        if (m.shoutout) { var shout = document.createElement('p'); shout.className = 'sb-card-shout'; shout.textContent = m.shoutout; fig.appendChild(shout); }
        var reacts = document.createElement('div'); reacts.className = 'sb-reactions';
        [['heart','❤️'],['laugh','😂'],['fire','🔥'],['clap','👏']].forEach(function (r) { var b = document.createElement('button'); b.type = 'button'; b.textContent = r[1] + ' ' + Number((m.reactions || {})[r[0]] || 0); b.setAttribute('aria-label', 'React ' + r[0]); b.onclick = function () { b.disabled = true; fetch('/api/moments/' + encodeURIComponent(m.id) + '/react', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: r[0] }) }).then(function (x) { return x.json(); }).then(function (x) { if (x.reactions) b.textContent = r[1] + ' ' + x.reactions[r[0]]; }).catch(function () {}).finally(function () { b.disabled = false; }); }; reacts.appendChild(b); });
        fig.appendChild(reacts); grid.appendChild(fig);
      });
      if (!list.length) { var empty = document.createElement('p'); empty.className = 'sb-empty-moments'; empty.textContent = 'No approved Barkada Moments yet. Be the first to share one!'; grid.appendChild(empty); }
    });
  }
  function loadStageNews(){ get('/api/news').then(function(d){ var n=$('home-stage-news'); if(!n)return; n.textContent=d.news||''; n.hidden=!d.news; }).catch(function(){}); }
  loadStageNews();
  load(); setInterval(function () { if (photos.length > 1) { slide = (slide + 1) % photos.length; var img = $('home-slides') && $('home-slides').firstElementChild; if (img) img.src = photos[slide]; } }, 4000);
  var socket = window.__sbSocket; if (socket) { socket.on('photos:changed', load); socket.on('news:update', function(d){ var n=$('home-stage-news'); if(n){n.textContent=(d&&d.news)||'';n.hidden=!n.textContent;} }); socket.on('connect', function(){load();loadStageNews();}); } setInterval(load, 60000);

  // Mobile-first celebration editor. The celebration art is always drawn first; the group cutout is layered above it.
  var templates = [
    ['Karaoke & Singing Stage','#080b24','#552080','🎤','♪'],['Christmas','#5a101c','#0d513d','🎄','✦'],['New Year','#101b45','#7134a4','🎆','✧'],["Valentine's Day",'#6d173d','#ed719a','❤️','♡'],['Easter','#4c3a91','#f2a9c8','🐣','✿'],['Eid','#102d39','#b68a35','🌙','✦'],['Halloween','#171326','#b64c14','🎃','✧'],['Birthday','#76204c','#e28caa','🎂','✦'],['Fiesta / Party','#9a351b','#d69b24','🎊','✧'],['Anniversary','#561d3c','#c58a55','💞','♡'],['Graduation','#102a55','#b58c42','🎓','✦']
  ];
  var canvas = $('m-preview'), ctx = canvas.getContext('2d'), original = null, cutout = null, segmenter = null, activeFilter = 'none', busy = false;
  var sliders = ['m-bright','m-contrast','m-saturation','m-sharp'];
  function draw() {
    if (!original) return;
    var t = templates[Number($('m-template').value) || 0], w = canvas.width = 1000, h = canvas.height = 1000;
    ctx.clearRect(0,0,w,h); var grad = ctx.createLinearGradient(0,0,w,h); grad.addColorStop(0,t[1]); grad.addColorStop(1,t[2]); ctx.fillStyle = grad; ctx.fillRect(0,0,w,h);
    // Decorative stage/celebration backdrop.
    for (var i=0;i<34;i++) { var x=(i*283+73)%w, y=(i*197+42)%h; ctx.globalAlpha=.16+(i%3)*.07; ctx.fillStyle=i%2?'#f8d78b':'#ffffff'; ctx.font=(20+i%4*9)+'px sans-serif'; ctx.fillText(t[4],x,y); }
    ctx.globalAlpha=1; ctx.strokeStyle='rgba(255,220,150,.8)'; ctx.lineWidth=8; ctx.strokeRect(22,22,956,956);
    ctx.strokeStyle='rgba(255,220,150,.28)'; ctx.lineWidth=2; ctx.strokeRect(36,36,928,928);
    ctx.textAlign='center'; ctx.font='bold 48px system-ui'; ctx.fillStyle='#ffe2a1'; ctx.shadowColor='#ffbf54'; ctx.shadowBlur=18; ctx.fillText(t[0].toUpperCase(),500,92); ctx.shadowBlur=0;
    var photo = cutout || original, maxW=cutout?900:840, maxH=cutout?730:690, scale=Math.min(maxW/photo.width,maxH/photo.height), pw=photo.width*scale, ph=photo.height*scale;
    ctx.save();
    var sharpBoost=100+Math.max(0,Number($('m-sharp').value)-20)*.18; var filter='brightness('+ $('m-bright').value +'%) contrast('+ (Number($('m-contrast').value)*sharpBoost/100) +'%) saturate('+ $('m-saturation').value +'%)';
    if(activeFilter==='gold') filter+=' sepia(18%)'; if(activeFilter==='bw') filter+=' grayscale(100%)'; if(activeFilter==='crisp') filter+=' contrast(112%) saturate(112%)'; if(activeFilter==='retro') filter+=' sepia(30%)'; if(activeFilter==='party') filter+=' saturate(125%)'; if(activeFilter==='stage') filter+=' saturate(120%)';
    if($('m-warm').checked) filter+=' sepia(12%)'; if($('m-brighten').checked) filter+=' brightness(108%)'; ctx.filter=filter;
    if(cutout){ ctx.shadowColor='rgba(0,0,0,.55)'; ctx.shadowBlur=24; ctx.drawImage(photo,(w-pw)/2,190+(700-ph)/2,pw,ph); }
    else { var x=(w-pw)/2,y=190+(700-ph)/2; ctx.fillStyle='rgba(255,255,255,.92)'; ctx.fillRect(x-8,y-8,pw+16,ph+16); ctx.drawImage(photo,x,y,pw,ph); }
    ctx.restore();
    if($('m-smooth').checked && cutout){ ctx.globalAlpha=.12; ctx.filter='blur(2px)'; ctx.drawImage(cutout,(w-pw)/2,190+(700-ph)/2,pw,ph); ctx.filter='none'; ctx.globalAlpha=1; }
    ctx.fillStyle='rgba(0,0,0,.55)'; ctx.fillRect(0,930,1000,70); ctx.fillStyle='#fff'; ctx.font='600 27px system-ui'; ctx.fillText('singbarkada.online',500,974);
    $('m-empty-preview').hidden=true; canvas.hidden=false;
  }
  async function removeBackground() {
    if(!original) return; cutout=null; draw(); if(!$('m-remove').checked) { $('m-ai-status').textContent='Original background retained.'; return; }
    $('m-ai-status').textContent='✨ AI is separating the people from the background…';
    try {
      // Prefer premium remove.bg matting when the site owner has configured its server key.
      try {
        var srcCanvas=document.createElement('canvas'), srcScale=Math.min(1,1600/Math.max(original.width,original.height));
        srcCanvas.width=Math.round(original.width*srcScale); srcCanvas.height=Math.round(original.height*srcScale); srcCanvas.getContext('2d').drawImage(original,0,0,srcCanvas.width,srcCanvas.height);
        var premium=await fetch('/api/moments/remove-background',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:srcCanvas.toDataURL('image/jpeg',.9)})});
        if(premium.ok){ var premiumData=await premium.json(); var premiumBlob=await (await fetch(premiumData.data)).blob(); cutout=await createImageBitmap(premiumBlob); $('m-ai-status').textContent='✨ High-detail AI background removal complete. People are layered in front.'; draw(); return; }
      } catch(premiumError) { /* Premium service is optional; continue with local AI. */ }
      var base='https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation@0.1.1675465747/';
      if(!window.SelfieSegmentation) await new Promise(function(ok,fail){ var sc=document.createElement('script'); sc.src=base+'selfie_segmentation.js'; sc.onload=ok; sc.onerror=fail; document.head.appendChild(sc); });
      if(!segmenter){ segmenter=new window.SelfieSegmentation({locateFile:function(f){return base+f;}}); segmenter.setOptions({modelSelection:1}); }
      var input=document.createElement('canvas'), scale=Math.min(1,1200/Math.max(original.width,original.height)); input.width=Math.round(original.width*scale); input.height=Math.round(original.height*scale); input.getContext('2d').drawImage(original,0,0,input.width,input.height);
      var result=await new Promise(function(ok,fail){ var timer=setTimeout(function(){fail(new Error('AI timeout'));},45000); segmenter.onResults(function(r){clearTimeout(timer);ok(r);}); segmenter.send({image:input}).catch(fail); });
      var matte=document.createElement('canvas'); matte.width=result.image.width; matte.height=result.image.height; var mg=matte.getContext('2d'); mg.filter='blur(1.2px)'; mg.drawImage(result.segmentationMask,0,0,matte.width,matte.height); mg.filter='none';
      var fg=document.createElement('canvas'); fg.width=matte.width; fg.height=matte.height; var fgx=fg.getContext('2d'); fgx.drawImage(result.image,0,0); fgx.globalCompositeOperation='destination-in'; fgx.drawImage(matte,0,0);
      cutout=fg; $('m-ai-status').textContent='✨ Background removed. People are layered in front of the celebration template.'; draw();
    } catch(e){ $('m-ai-status').textContent='AI cutout could not finish on this device. Your original photo is preserved; try a smaller photo or keep the background.'; }
  }
  $('m-template').onchange=draw; $('m-remove').onchange=removeBackground;
  $('m-file').onchange=async function(){ var f=this.files&&this.files[0]; if(!f)return; if(!/^image\//.test(f.type)){ $('m-ai-status').textContent='Please choose an image file.'; return; } try{ var bmp=await createImageBitmap(f); var c=document.createElement('canvas'), sc=Math.min(1,1800/Math.max(bmp.width,bmp.height)); c.width=Math.round(bmp.width*sc); c.height=Math.round(bmp.height*sc); c.getContext('2d').drawImage(bmp,0,0,c.width,c.height); original=c; cutout=null; await removeBackground(); }catch(e){ $('m-ai-status').textContent='Could not open this photo.'; } };
  sliders.forEach(function(id){ $(id).addEventListener('input',draw); }); ['m-smooth','m-brighten','m-warm'].forEach(function(id){ $(id).onchange=draw; });
  document.querySelectorAll('.sb-filter-list button').forEach(function(b){ b.onclick=function(){ activeFilter=b.dataset.filter; document.querySelectorAll('.sb-filter-list button').forEach(function(x){x.classList.toggle('on',x===b);}); draw(); }; });
  function exportPhoto(){ var out=document.createElement('canvas'); out.width=1200; out.height=1200; out.getContext('2d').drawImage(canvas,0,0,1200,1200); return out.toDataURL('image/jpeg',.84); }
  var modal=$('m-share-modal'); function closeShare(){modal.hidden=true;} $('m-share-close').onclick=closeShare;
  $('m-send').onclick=function(){ var msg=$('m-msg'); if(!original || !$('m-ok').checked){msg.textContent='Choose a photo and confirm that everyone shown agreed to share it.';return;} if(busy)return; modal.hidden=false; };
  $('m-download').onclick=function(){ var a=document.createElement('a'); a.href=exportPhoto(); a.download='singbarkada-moment.jpg'; a.click(); };
  $('m-share-native').onclick=async function(){ try{ var blob=await (await fetch(exportPhoto())).blob(), file=new File([blob],'singbarkada-moment.jpg',{type:'image/jpeg'}); if(navigator.canShare && navigator.canShare({files:[file]})) await navigator.share({files:[file],title:'My Barkada Moment',text:'Made with singbarkada.online'}); else $('m-msg').textContent='Use Download photo to save your finished image.'; }catch(e){} };
  async function submitMoment(){ var msg=$('m-msg'), btn=$('m-send'); if(busy)return; busy=true; btn.disabled=true; closeShare(); msg.textContent='Submitting for admin approval…'; try{ var data=exportPhoto(), q=.86; while(data.length>95000 && q>.25){q-=.1; data=canvas.toDataURL('image/jpeg',q);} var r=await fetch('/api/moments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:data,caption:$('m-caption').value,shoutout:$('m-shout').value,template:templates[Number($('m-template').value)][0],consent:true})}); var result=await r.json().catch(function(){return{};}); if(r.status===429 && result.code==='CAPACITY_REACHED'){msg.textContent=''; alert(result.error || 'Server Capacity Reached — Barkada Moments has reached the maximum capacity of 100 photos. Please try again after older moments expire or are cleared.');} else if(r.ok){msg.textContent='Your Barkada Moment was submitted! It will appear after admin approval.'; $('m-file').value=''; $('m-caption').value=''; $('m-shout').value=''; $('m-ok').checked=false; original=null;cutout=null;canvas.hidden=true;$('m-empty-preview').hidden=false;$('m-ai-status').textContent='✨ Your next celebration photo is ready.';} else {msg.textContent=result.error || 'Could not submit your photo. Please try again.';} }catch(e){msg.textContent='Could not submit. Check your internet connection.';} finally{busy=false;btn.disabled=false;} }
  $('m-skip').onclick=submitMoment;
})();
