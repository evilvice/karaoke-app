(() => {
  'use strict';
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
