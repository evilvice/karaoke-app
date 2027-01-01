/* Staging public navigation. Keep the scrim outside the drawer hit area. */
(function () {
  'use strict';
  function init() {
    const drawer = document.getElementById('nav-drawer');
    const toggle = document.getElementById('menu-btn');
    if (!drawer || !toggle) return;
    const css = document.createElement('style');
    css.textContent = `
      :root {--sb-menu-width:min(86vw,360px)}
      #nav-moments,#moments-page,#home-slides,#home .features>div:nth-child(3),#home button[onclick*="moments"],#home-moments,#home-latest-moments,#home-moments-grid,#home-moments-highlights {display:none!important}
      #nav-drawer {position:fixed!important;top:0!important;right:0!important;left:auto!important;bottom:0!important;width:var(--sb-menu-width)!important;height:100vh!important;height:100dvh!important;max-height:none!important;box-sizing:border-box!important;padding:86px 16px max(22px,env(safe-area-inset-bottom))!important;margin:0!important;border:0!important;border-radius:0!important;background:#100a21!important;box-shadow:-18px 0 50px #0009!important;z-index:10002!important;display:flex!important;flex-direction:column!important;gap:4px!important;overflow-y:auto!important;overscroll-behavior:contain!important;transition:transform .24s ease,visibility .24s ease!important;transform:translateX(0)!important;visibility:visible!important;pointer-events:auto!important}
      #nav-drawer.hidden {display:flex!important;transform:translateX(105%)!important;visibility:hidden!important;pointer-events:none!important}
      #nav-drawer .drawer-item {width:100%!important;min-height:46px!important;text-align:left!important;border:0!important;border-radius:10px!important;box-shadow:none!important;margin:0!important}
      #nav-drawer .theme-selector-box {flex-shrink:0}
      #menu-btn.sb-menu-open {position:fixed!important;top:calc(14px + env(safe-area-inset-top))!important;right:16px!important;z-index:10004!important;pointer-events:auto!important}
      #sb-drawer-backdrop {position:fixed;inset:0 var(--sb-menu-width) 0 0;background:rgba(0,0,0,.55);z-index:10001;display:none}
      body.sb-drawer-open #sb-drawer-backdrop {display:block}
      @media (prefers-reduced-motion:reduce){#nav-drawer{transition:none!important}}
    `;
    document.head.appendChild(css);
    document.querySelectorAll('#home li,#view-privacy p,#view-terms p').forEach(function (el) {
      if (/Barkada Moments/i.test(el.textContent)) el.hidden = true;
    });
    const backdrop = document.createElement('div');
    backdrop.id = 'sb-drawer-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    drawer.before(backdrop);
    toggle.setAttribute('type','button');
    toggle.setAttribute('aria-controls','nav-drawer');
    function sync() {
      const open = !drawer.classList.contains('hidden');
      document.body.classList.toggle('sb-drawer-open',open);
      toggle.classList.toggle('sb-menu-open',open);
      toggle.textContent = open ? '✕' : '☰';
      toggle.setAttribute('aria-label',open ? 'Close menu' : 'Open menu');
      toggle.setAttribute('aria-expanded',String(open));
      if (!open && drawer.contains(document.activeElement)) toggle.focus({preventScroll:true});
    }
    const observer = new MutationObserver(sync);
    observer.observe(drawer,{attributes:true,attributeFilter:['class']});
    backdrop.addEventListener('click',function(){ if(typeof window.toggleDrawer==='function')window.toggleDrawer(false); });
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!drawer.classList.contains('hidden')){e.preventDefault();window.toggleDrawer(false);}});
    drawer.addEventListener('click',function(e){if(e.target.closest('.drawer-item,.theme-chip'))setTimeout(sync,0);});
    sync();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
