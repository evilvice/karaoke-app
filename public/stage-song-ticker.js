(() => {
  'use strict';
  const source = document.getElementById('host-status-ticker');
  if (!source || source.dataset.sbSlowTicker) return;
  source.dataset.sbSlowTicker = '2';
  const footer = document.getElementById('sb-frame-ticker');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const MIN = 12000, RISE = 900, SPEED = 30, GAP = SPEED * 2;
  const style = document.createElement('style');
  style.textContent = `
    .sb-song-shell { position:relative; display:grid; grid-template-columns:minmax(0,1fr); flex:1 1 auto; min-width:0; }
    #host-status-ticker.sb-song-source, #host-status-ticker.sb-song-source *, #sb-frame-ticker.sb-song-source { color:transparent!important; text-shadow:none!important; }
    .sb-song-overlay { position:absolute; inset:0; overflow:hidden; pointer-events:none; color:#f1edf9; }
    .sb-song-overlay[hidden] { display:none!important; }
    #stage.sb-frame-fullscreen:fullscreen .sb-song-fs { inset:auto 0 0; height:var(--sb-fullscreen-footer,36px); z-index:11; box-sizing:border-box; padding:0 max(16px,env(safe-area-inset-right)) env(safe-area-inset-bottom) max(16px,env(safe-area-inset-left)); color:#e0dbe9; font-size:clamp(13px,2.4vmin,16px); }
    .sb-song-row { height:100%; display:flex; align-items:center; gap:.6em; white-space:nowrap; text-align:left; }
    .sb-song-label { flex:none; font-weight:700; font-size:.88em; color:#cbe8ff; }
    .sb-song-fs .sb-song-label { color:#c7bdde; }
    .sb-song-window { flex:1 1 auto; min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
    .sb-song-train { display:inline-flex; width:max-content; align-items:center; }
    .sb-song-train > span { display:block; flex:none; }
    .sb-song-still .sb-song-train, .sb-song-still .sb-song-train > span { display:inline; }
  `;
  document.head.append(style);
  function span(className) { return Object.assign(document.createElement('span'), { className }); }
  const shell = span('sb-song-shell');
  source.before(shell);
  shell.append(source);
  function row(host, original, full) {
    const overlay = span('sb-song-overlay' + (full ? ' sb-song-fs' : ''));
    overlay.hidden = true;
    overlay.setAttribute('aria-hidden', 'true');
    const panel = span('sb-song-row'), label = span('sb-song-label'), viewport = span('sb-song-window');
    const train = span('sb-song-train'), title = span('');
    train.append(title); viewport.append(train); panel.append(label, viewport); overlay.append(panel); host.append(overlay);
    return { original, overlay, panel, label, viewport, train, title, full };
  }
  const normal = row(shell, source, false);
  const full = footer?.parentElement ? row(footer.parentElement, footer, true) : null;
  const rows = [normal, full].filter(Boolean);
  const songs = { current:'', next:'' };
  let active, timer, slide, crawl, version = 0, ready = false, pendingFrame = 0, resizeTimer;
  function parse(text) {
    const m = String(text).match(/^\s*[^\p{L}\p{N}]*(now singing|now playing|current song|next song|up next)\s*[:\u2013\u2014-]?\s*(.*)$/iu);
    return m && m[2].trim() ? { kind:/^(next|up)/i.test(m[1]) ? 'next' : 'current', text:m[2].trim() } : null;
  }
  function advance() {
    if (!active || !ready) return;
    const other = active.kind === 'current' ? 'next' : 'current';
    if (songs[other]) show(other, true);
  }
  function show(kind, enter) {
    const ticket = ++version;
    clearTimeout(timer); slide?.cancel(); crawl?.cancel(); ready = false;
    const text = songs[kind];
    active = text ? { kind, text } : null;
    for (const r of rows) {
      r.original.classList.toggle('sb-song-source', Boolean(active));
      r.overlay.hidden = !active || (r.full && footer.hidden);
      r.label.textContent = kind === 'next' ? 'Next Song' : 'Current Song';
      r.title.textContent = text || '';
      r.train.replaceChildren(r.title);
      r.title.style.marginInlineEnd = '';
      r.viewport.classList.remove('sb-song-still');
    }
    if (!active) return;
    const r = full && !footer.hidden ? full : normal;
    const started = performance.now();
    const animate = !motion.matches && typeof r.panel.animate === 'function';
    const rise = animate && enter ? RISE : 0;
    if (rise) slide = r.panel.animate([{ transform:'translateY(100%)' }, { transform:'translateY(0)' }], { duration:rise, easing:'cubic-bezier(.2,.65,.3,1)' });
    const width = r.title.getBoundingClientRect().width;
    const scroll = animate && r.viewport.clientWidth > 0 && width > r.viewport.clientWidth + 2;
    function finish() {
      if (ticket !== version) return;
      timer = setTimeout(() => {
        if (ticket !== version) return;
        ready = true;
        advance();
        if (ready && scroll) show(kind, false);
      }, Math.max(0, MIN - (performance.now() - started)));
    }
    if (!scroll) { r.viewport.classList.add('sb-song-still'); finish(); return; }
    r.title.style.marginInlineEnd = `${GAP}px`;
    const copy = r.title.cloneNode(true);
    r.train.append(copy);
    const step = width + GAP;
    crawl = r.train.animate([{ transform:'translateX(0)' }, { transform:`translateX(-${step}px)` }], { duration:step * 1000 / SPEED, delay:rise + 600, easing:'linear', fill:'forwards' });
    crawl.finished.then(() => {
      if (ticket !== version) return;
      // The second copy is now exactly where the first one started.
      crawl.cancel(); copy.remove(); r.title.style.marginInlineEnd = ''; finish();
    }, () => {});
  }
  function sync() {
    pendingFrame = 0;
    const raw = source.textContent.trim(), item = parse(raw);
    if (item) songs[item.kind] = item.text;
    else if (/idle|waiting/i.test(raw)) songs.current = '';
    if (typeof upNextText === 'string') songs.next = parse(upNextText)?.text || '';
    const first = songs.current ? 'current' : songs.next ? 'next' : null;
    if (!first) { if (active) show(null, false); return; }
    if (!active || !songs[active.kind]) { show(first, true); return; }
    if (songs[active.kind] !== active.text) { show(active.kind, true); return; }
    advance();
  }
  new MutationObserver(() => { if (!pendingFrame) pendingFrame = requestAnimationFrame(sync); })
    .observe(source, { childList:true, subtree:true, characterData:true });
  function relayout() { if (active) show(active.kind, false); }
  document.addEventListener('fullscreenchange', () => requestAnimationFrame(relayout));
  motion.addEventListener?.('change', relayout);
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(relayout, 120); }, { passive:true });
  sync();
})();
