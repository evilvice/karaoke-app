(() => {
  'use strict';
  const carousel = document.querySelector('#home .sb-feature-carousel');
  if (carousel) {
    const track = carousel.querySelector('.sb-home-features');
    const viewport = carousel.querySelector('.sb-feature-viewport');
    if (track && viewport) {
      const slides = [...track.children];
      const dots = [...carousel.querySelectorAll('.sb-feature-dot')];
      const previous = carousel.querySelector('.sb-feature-prev');
      const next = carousel.querySelector('.sb-feature-next');
      const paused = new Set();
      let active = 0;
      let touchStart = null;
      function showFeature(index) {
        if (!slides.length) return;
        active = (index + slides.length) % slides.length;
        track.style.transform = `translate3d(-${active * 100}%, 0, 0)`;
        slides.forEach((slide, position) => slide.setAttribute('aria-hidden', String(position !== active)));
        dots.forEach((dot, position) => dot.setAttribute('aria-current', String(position === active)));
      }
      previous?.addEventListener('click', () => showFeature(active - 1));
      next?.addEventListener('click', () => showFeature(active + 1));
      dots.forEach((dot, index) => dot.addEventListener('click', () => showFeature(index)));
      carousel.addEventListener('pointerenter', () => paused.add('hover'));
      carousel.addEventListener('pointerleave', () => paused.delete('hover'));
      carousel.addEventListener('focusin', () => paused.add('focus'));
      carousel.addEventListener('focusout', event => { if (!carousel.contains(event.relatedTarget)) paused.delete('focus'); });
      viewport.addEventListener('pointerdown', event => { if (event.pointerType === 'touch') touchStart = event.clientX; });
      viewport.addEventListener('pointerup', event => {
        if (touchStart === null) return;
        const distance = event.clientX - touchStart;
        touchStart = null;
        if (Math.abs(distance) >= 40) showFeature(active + (distance < 0 ? 1 : -1));
      });
      viewport.addEventListener('pointercancel', () => { touchStart = null; });
      document.addEventListener('visibilitychange', () => { if (document.hidden) paused.add('hidden'); else paused.delete('hidden'); });
      showFeature(0);
      if (slides.length > 1) setInterval(() => { if (paused.size === 0 && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) showFeature(active + 1); }, 5000);
    }
  }
  const list = document.querySelector('#home #home-top');
  if (!list) return;
  const key = text => text.trim().replace(/^\d+[.)]\s+/, '').trim().toLowerCase();
  let ranked = [];
  function decorate() {
    const used = new Set();
    [...list.children].forEach((item, index) => {
      if (item.tagName !== 'LI') return;
      const title = item.querySelector('.sb-song-name')?.textContent ?? item.textContent;
      const match = ranked.findIndex((track, n) => !used.has(n) && key(track.title) === key(title));
      if (match !== -1) used.add(match);
      const id = match >= 0 ? ranked[match].youtubeId : '';
      if (item.classList.contains('sb-song-card') && item.dataset.videoId === id) return;
      item.classList.add('sb-song-card');
      item.dataset.videoId = id;
      const art = document.createElement('span');
      art.className = 'sb-song-art';
      art.setAttribute('aria-hidden', 'true');
      art.textContent = '♫';
      if (id) {
        const image = document.createElement('img');
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        image.width = 320;
        image.height = 180;
        image.addEventListener('error', () => image.remove(), { once: true });
        image.src = `https://<scrubbed-url-domain>/vi/$%7Bid%7D/mqdefault.jpg%60;
        art.append(image);
      }
      const name = document.createElement('span');
      name.className = 'sb-song-name';
      name.textContent = /^\d+[.)]\s+/.test(title.trim()) ? title.trim() : `${index + 1}. ${title.trim()}`;
      item.replaceChildren(art, name);
    });
  }
  const observer = new MutationObserver(records => {
    if (records.some(record => [...record.addedNodes].some(node => node.nodeName === 'LI'))) decorate();
  });
  observer.observe(list, { childList: true });
  const socket = window.__sbSocket;
  if (socket && typeof socket.on === 'function' && typeof socket.emit === 'function') {
    socket.on('stats:update', payload => {
      if (!Array.isArray(payload?.topSongs)) return;
      ranked = payload.topSongs.filter(track => track && typeof track.title === 'string' && typeof track.youtubeId === 'string' && /^[\w-]{11}$/.test(track.youtubeId));
      decorate();
    });
    socket.on('connect', () => socket.emit('stats:get'));
    if (socket.connected) socket.emit('stats:get');
  }
  decorate();
})();
