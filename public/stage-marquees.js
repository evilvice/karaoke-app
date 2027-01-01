(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const css = document.createElement('style');
  css.textContent = `
    #view-stage #host-view #fs-btn[data-sb-word-label] {
      flex:0 0 auto!important; width:auto!important; min-width:0!important;
      height:44px!important; padding:0 9px!important; font-size:12px!important;
      font-weight:700; line-height:1!important; white-space:nowrap;
    }
    #host-status-ticker { position:relative; }
    #host-status-ticker.sb-title-moving { color:transparent!important; text-shadow:none!important; }
    #host-status-ticker.sb-title-moving > :not(.sb-title-motion) { color:transparent!important; text-shadow:none!important; }
    #host-status-ticker > .sb-title-motion {
      position:absolute; inset:0 auto 0 0; display:flex; align-items:center;
      width:max-content; color:var(--sb-song-ink); white-space:nowrap; pointer-events:none;
    }
    #sb-stage-news-banner .sb-news-track.sb-news-loop {
      display:inline-flex!important; width:max-content!important; min-width:0!important;
      padding:0!important; animation:none!important; vertical-align:top;
    }
    .sb-news-loop > span { display:block; flex:none; }
    .sb-news-loop > span::after { content:' '; display:inline-block; width:20px; }
  `;
  document.head.append(css);
  function watch(el, update, mutationOptions) {
    let frame = 0;
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); });
    };
    new MutationObserver(schedule).observe(el, mutationOptions);
    if (window.ResizeObserver) new ResizeObserver(schedule).observe(el);
    window.addEventListener('resize', schedule, { passive:true });
    reduced.addEventListener?.('change', schedule);
    document.fonts?.ready.then(schedule);
    schedule();
  }
  const ticker = document.getElementById('host-status-ticker');
  if (ticker) {
    const visual = document.createElement('span');
    visual.className = 'sb-title-motion';
    visual.setAttribute('aria-hidden', 'true');
    let animation, last = '';
    watch(ticker, () => {
      const text = [...ticker.childNodes].filter(node => node !== visual).map(node => node.textContent).join('').trim();
      const width = ticker.clientWidth;
      const key = JSON.stringify([text, width, reduced.matches]);
      if (key === last && (!ticker.classList.contains('sb-title-moving') || visual.parentNode === ticker)) return;
      last = key;
      animation?.cancel();
      visual.remove();
      ticker.classList.remove('sb-title-moving');
      if (!text || !width || reduced.matches || typeof visual.animate !== 'function') return;
      const distance = ticker.scrollWidth - width;
      if (distance <= 2) return;
      visual.style.setProperty('--sb-song-ink', getComputedStyle(ticker).color);
      visual.textContent = text;
      ticker.append(visual);
      ticker.classList.add('sb-title-moving');
      const travel = Math.max(distance, Math.ceil(visual.getBoundingClientRect().width) - width);
      const duration = Math.max(1600, Math.min(3600, travel * 18 + 750));
      animation = visual.animate([
        { transform:'translateX(0)', offset:0 }, { transform:'translateX(0)', offset:.14 },
        { transform:`translateX(-${travel}px)`, offset:.87 }, { transform:`translateX(-${travel}px)`, offset:1 }
      ], { duration, easing:'linear', fill:'forwards' });
    }, { childList:true, subtree:true, characterData:true });
  }
  function bindNews() {
    const banner = document.getElementById('sb-stage-news-banner');
    if (!banner) return false;
    let lastTrack, lastKey, animation;
    watch(banner, () => {
      const track = banner.querySelector('.sb-news-track');
      const text = banner.getAttribute('data-news');
      if (!track || !text) {
        animation?.cancel(); lastTrack = null; lastKey = null; return;
      }
      const width = banner.clientWidth;
      const key = JSON.stringify([text, width, reduced.matches]);
      if (lastTrack === track && lastKey === key) return;
      lastTrack = track;
      lastKey = key;
      animation?.cancel();
      track.classList.add('sb-news-loop');
      track.textContent = text;
      if (!width || reduced.matches || typeof track.animate !== 'function') return;
      const first = document.createElement('span');
      first.textContent = text;
      track.replaceChildren(first);
      const step = first.getBoundingClientRect().width;
      if (!(step > 0)) return;
      const copies = Math.min(256, Math.ceil(width / step) + 2);
      for (let i = 1; i < copies; i++) {
        const copy = first.cloneNode(true);
        copy.setAttribute('aria-hidden', 'true');
        track.append(copy);
      }
      animation = track.animate([{ transform:'translateX(0)' }, { transform:`translateX(-${step}px)` }],
        { duration:step * 1000 / 48, iterations:Infinity, easing:'linear' });
    }, { childList:true, subtree:true, attributes:true, attributeFilter:['data-news'], characterData:true });
    return true;
  }
  if (!bindNews()) {
    const arrival = new MutationObserver(() => { if (bindNews()) arrival.disconnect(); });
    arrival.observe(document.body, { childList:true, subtree:true });
  }
})();
