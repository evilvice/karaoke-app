(() => {
  'use strict';
  const source = document.getElementById('host-status-ticker');
  if (!source || source.dataset.sbSlowTicker) return;
  source.dataset.sbSlowTicker = '1';
  const footer = document.getElementById('sb-frame-ticker');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const HOLD = 6000, RISE = 850;
  const css = document.createElement('style');
  css.textContent = `
    #host-status-ticker.sb-song-present, #sb-frame-ticker.sb-song-present { color:transparent!important; text-shadow:none!important; }
    #host-status-ticker.sb-song-present { position:relative; }
    .sb-song-present > :not(.sb-song-card) { color:transparent!important; text-shadow:none!important; }
    .sb-song-card { position:absolute; inset:0; display:flex; align-items:center; gap:.55em; overflow:hidden; color:#f1edf9!important; text-shadow:none; text-align:left; pointer-events:none; }
    #sb-frame-ticker .sb-song-card { inset:0 max(16px, env(safe-area-inset-right)) env(safe-area-inset-bottom) max(16px, env(safe-area-inset-left)); color:#e0dbe9!important; }
    .sb-song-label { flex:none; font-weight:700; font-size:.88em; color:#cbe8ff; white-space:nowrap; }
    #sb-frame-ticker .sb-song-label { color:#c7bdde; }
    .sb-song-viewport { flex:1 1 auto; min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
    .sb-song-content { display:inline-block; white-space:nowrap; }
  `;
  document.head.append(css);
  const rows = new Map();
  for (const node of [source, footer].filter(Boolean)) {
    const card = Object.assign(document.createElement('span'), { className:'sb-song-card' });
    card.setAttribute('aria-hidden', 'true');
    const label = Object.assign(document.createElement('span'), { className:'sb-song-label' });
    const viewport = Object.assign(document.createElement('span'), { className:'sb-song-viewport' });
    const title = Object.assign(document.createElement('span'), { className:'sb-song-content' });
    viewport.append(title);
    card.append(label, viewport);
    rows.set(node, { node, card, label, viewport, title });
  }
  const entries = { current:'', next:'' };
  let active, timer, slide, crawl, frame = 0, resizeTimer;
  function parse(text) {
    const match = String(text).match(/^\s*[^\p{L}\p{N}]*(now singing|now playing|current song|next song|up next)\s*[:\u2013\u2014-]?\s*(.*)$/iu);
    return match && match[2].trim() ? { kind:/^(next|up)/i.test(match[1]) ? 'next' : 'current', text:match[2].trim() } : null;
  }
  function attach(row) {
    row.node.classList.toggle('sb-song-present', Boolean(active));
    if (!active) row.card.remove();
    else if (row.card.parentNode !== row.node) row.node.append(row.card);
  }
  function show(kind, enter) {
    clearTimeout(timer);
    slide?.cancel(); crawl?.cancel();
    const text = entries[kind];
    active = text ? { kind, text } : null;
    for (const row of rows.values()) {
      row.label.textContent = kind === 'next' ? 'Next Song:' : 'Current Song:';
      row.title.textContent = text || '';
      attach(row);
    }
    if (!active) return;
    const row = rows.get(footer && !footer.hidden ? footer : source);
    const motion = !reduce.matches && typeof row.card.animate === 'function';
    const rise = motion && enter ? RISE : 0;
    if (rise) slide = row.card.animate([{ transform:'translateY(100%)', opacity:.15 }, { transform:'translateY(0)', opacity:1 }], { duration:rise, easing:'cubic-bezier(.2,.65,.3,1)' });
    const width = row.viewport.clientWidth;
    const overflow = Math.ceil(row.title.getBoundingClientRect().width - width);
    const travel = motion && width > 0 && overflow > 2 ? overflow : 0;
    let cycle = rise;
    if (travel) {
      const duration = Math.max(1600, Math.round(travel * 1000 / 30));
      const delay = rise + 750;
      crawl = row.title.animate([
        { transform:'translateX(0)', offset:0 },
        { transform:`translateX(-${travel}px)`, offset:.85 },
        { transform:'translateX(0)', offset:1 }
      ], { duration:duration / .85, delay, easing:'linear', fill:'forwards' });
      cycle = delay + duration / .85;
    }
    timer = setTimeout(() => {
      const other = kind === 'current' ? 'next' : 'current';
      if (entries[other]) show(other, true);
      else if (travel) show(kind, false);
    }, cycle + HOLD);
  }
  function sync() {
    frame = 0;
    const raw = [...source.childNodes].filter(node => node !== rows.get(source).card).map(node => node.textContent || '').join('').trim();
    const item = parse(raw);
    if (item) entries[item.kind] = item.text;
    else if (/idle|waiting/i.test(raw)) entries.current = '';
    if (typeof upNextText === 'string') entries.next = parse(upNextText)?.text || '';
    const first = entries.current ? 'current' : entries.next ? 'next' : null;
    if (!first) { if (active) show(null, false); return; }
    if (!active || !entries[active.kind]) { show(first, Boolean(active)); return; }
    if (entries[active.kind] !== active.text) { show(active.kind, false); return; }
    for (const row of rows.values()) attach(row);
    // If this was a short title with no queue, wake its rotation when a second entry arrives.
    if (!timer && entries.current && entries.next) timer = setTimeout(() => show(active.kind === 'current' ? 'next' : 'current', true), HOLD);
  }
  for (const row of rows.values()) {
    new MutationObserver(records => {
      if (!frame && records.some(record => !row.card.contains(record.target))) frame = requestAnimationFrame(sync);
    }).observe(row.node, { childList:true, subtree:true, characterData:true });
  }
  function relayout() { if (active) show(active.kind, false); }
  document.addEventListener('fullscreenchange', () => requestAnimationFrame(relayout));
  reduce.addEventListener?.('change', relayout);
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(relayout, 120); }, { passive:true });
  sync();
})();
