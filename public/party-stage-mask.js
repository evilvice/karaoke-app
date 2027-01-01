/* Staging-only opaque boundary for the sticky karaoke stage. */
(function () {
  function init() {
    if (document.getElementById('sb-party-stage-mask-style')) return;
    var style = document.createElement('style');
    style.id = 'sb-party-stage-mask-style';
    style.textContent = `
      #view-stage #host-view .stage-column {
        isolation: isolate !important;
        background: #080511 !important;
        border-radius: 0 0 18px 18px;
        box-shadow: 0 10px 0 #080511, 0 13px 0 rgba(0,240,255,.5), 0 22px 22px rgba(0,0,0,.65) !important;
      }
      #view-stage #host-view .stage-column::before {
        content: '';
        position: absolute;
        left: -2px;
        right: -2px;
        bottom: 100%;
        height: calc(var(--sb-stage-sticky-top, 70px) + 8px);
        background: #080511;
        pointer-events: none;
        z-index: -1;
      }
      #view-stage #host-view .stage-column #stage {
        background: #080511 !important;
        margin-top: 0 !important;
        padding-top: 0 !important;
      }
      #view-stage #host-sidebar, #view-stage #host-search-results {
        position: relative;
        z-index: 0;
      }
    `;
    document.head.appendChild(style);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
