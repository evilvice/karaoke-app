(() => {
  'use strict';
  const drawer = document.getElementById('nav-drawer');
  const home = document.getElementById('home');
  const stage = document.getElementById('view-stage');
  if (!drawer || !home || !stage) return;
  const css = document.createElement('style');
  css.textContent = `
    #nav-drawer[data-sb-home-view="true"] .drawer-item[data-sb-home-link] {
      background:linear-gradient(90deg,rgba(255,0,128,.24),rgba(0,214,244,.16))!important;
      color:var(--text-primary,#fff)!important;
    }
    #nav-drawer[data-sb-home-view="true"] .drawer-item[data-sb-stage-link]:not(:hover):not(:focus-visible) {
      background:transparent!important; color:inherit!important;
    }
    #sb-featured-moments,[data-sb-hidden-home-highlight] { display:none!important; }
  `;
  document.head.append(css);
  const text = el => el.textContent.trim().replace(/^[^\p{L}]+/u, '').replace(/\s+/g, ' ');
  function visible(el) {
    return !el.closest('[hidden],.hidden') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  }
  const set = (el, key, value) => {
    if (!el) return;
    if (value === null) { if (el.hasAttribute(key)) el.removeAttribute(key); }
    else if (el.getAttribute(key) !== value) el.setAttribute(key, value);
  };
  function sync() {
    const items = [...drawer.querySelectorAll('.drawer-item')];
    const homeLink = items.find(el => /^home$/i.test(text(el)));
    const stageLink = items.find(el => /^start singing$/i.test(text(el)));
    const onHome = visible(home) && !visible(stage);
    const onStage = visible(stage) && !onHome;
    set(drawer, 'data-sb-home-view', String(onHome));
    set(homeLink, 'data-sb-home-link', '');
    set(stageLink, 'data-sb-stage-link', '');
    set(homeLink, 'aria-current', onHome ? 'page' : null);
    if (onHome || onStage) set(stageLink, 'aria-current', onStage ? 'page' : null);
    else if (stageLink?.getAttribute('aria-current') === 'page') set(stageLink, 'aria-current', null);
    for (const heading of home.querySelectorAll('h1,h2,h3,h4')) {
      if (/barkada moments highlights/i.test(heading.textContent)) {
        set(heading, 'data-sb-hidden-home-highlight', '');
      }
    }
  }
  let frame = 0;
  function schedule() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; sync(); }); }
  const observer = new MutationObserver(schedule);
  for (const el of [home, stage, drawer]) {
    observer.observe(el, { attributes:true, attributeFilter:['class','style','hidden'], childList:el !== stage, subtree:false });
    if (el !== drawer && el.parentElement) observer.observe(el.parentElement, { attributes:true, attributeFilter:['class','style','hidden'] });
  }
  window.addEventListener('pageshow', schedule);
  window.addEventListener('popstate', schedule);
  window.addEventListener('hashchange', schedule);
  sync();
})();
