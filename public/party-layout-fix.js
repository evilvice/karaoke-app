/* Staging-only Party page layout: one document scroll, sticky stage, inline search. */
(function () {
  'use strict';
  function init() {
    if (document.getElementById('sb-party-layout-style')) return;
    var stageView = document.getElementById('view-stage');
    if (!stageView) return;
    var style = document.createElement('style');
    style.id = 'sb-party-layout-style';
    style.textContent = `
      #view-stage, #view-stage #host-view, #view-stage #host-sidebar,
      #view-stage #mobile-view, #view-stage #remote-box { overflow: visible !important; min-height: 0 !important; }
      #view-stage #host-search-results, #view-stage #search-results,
      #view-stage .sb-suggestion-list, #view-stage .results-list,
      #view-stage .song-results { height: auto !important; max-height: none !important; overflow: visible !important; overscroll-behavior: auto !important; contain: none !important; }
      #view-stage #host-search-results, #view-stage #search-results { position: static !important; padding-top: 6px; }
      #view-stage .result-item { scroll-margin-top: calc(var(--sb-stage-sticky-top, 70px) + 12px); }
      #view-stage #host-view { align-items: flex-start; }
      #view-stage .stage-column { position: sticky !important; top: var(--sb-stage-sticky-top, 70px) !important; z-index: 20 !important; align-self: flex-start !important; margin-top: 0 !important; min-width: 0; }
      #view-stage #stage { margin-top: 0 !important; padding-top: 0 !important; }
      #view-stage #yt-player-container iframe { max-width: 100%; }
      #view-stage form.sb-inline-search { display: block !important; position: relative !important; min-width: 0 !important; }
      #view-stage form.sb-inline-search .search-input-wrap { position: relative !important; width: 100% !important; min-width: 0 !important; }
      #view-stage form.sb-inline-search input { width: 100% !important; min-width: 0 !important; box-sizing: border-box !important; padding-right: 62px !important; }
      #view-stage form.sb-inline-search .sb-search-icon { position: absolute !important; right: 6px !important; top: 50% !important; transform: translateY(-50%) !important; display: flex !important; align-items: center !important; justify-content: center !important; width: 44px !important; height: 44px !important; min-width: 44px !important; padding: 0 !important; border-radius: 12px !important; font-size: 23px !important; line-height: 1 !important; z-index: 4 !important; }
      @media (max-width: 900px) {
        #view-stage #host-view { display: block; }
        #view-stage #host-view.hidden { display: none !important; }
        #view-stage .stage-column { width: 100% !important; }
      }
    `;
    document.head.appendChild(style);
    function updateStickyOffset() {
      var nav = document.querySelector('.top-nav');
      var height = nav ? Math.ceil(nav.getBoundingClientRect().height) : 0;
      stageView.style.setProperty('--sb-stage-sticky-top', Math.max(0, height + 4) + 'px');
    }
    updateStickyOffset();
    window.addEventListener('resize', updateStickyOffset, { passive: true });
    if (window.ResizeObserver) {
      var nav = document.querySelector('.top-nav');
      if (nav) new ResizeObserver(updateStickyOffset).observe(nav);
    }
    ['host-search-form', 'search-form'].forEach(function (id) {
      var form = document.getElementById(id);
      if (!form || !form.closest('#view-stage')) return;
      var wrap = form.querySelector('.search-input-wrap');
      var button = form.querySelector('button[type="submit"]');
      if (!wrap || !button) return;
      form.classList.add('sb-inline-search');
      button.classList.add('sb-search-icon');
      button.setAttribute('aria-label', 'Search karaoke songs');
      button.setAttribute('title', 'Search karaoke songs');
      button.textContent = '\uD83D\uDD0D';
      wrap.appendChild(button);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
