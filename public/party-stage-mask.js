/* Staging Party stage: opaque sticky boundary without an above-player spacer. */
(function () {
  function init() {
    if (document.getElementById('sb-party-stage-mask-style')) return;
    var style = document.createElement('style');
    style.id = 'sb-party-stage-mask-style';
    style.textContent = `
      #view-stage #host-view .stage-column {
        isolation: isolate !important;
        background: #080511 !important;
        border-radius: 0 0 16px 16px;
        box-shadow: 0 5px 0 #080511, 0 7px 0 rgba(0,240,255,.45), 0 12px 18px rgba(0,0,0,.45) !important;
        margin-top: 0 !important;
        padding-top: 0 !important;
      }
      #view-stage #host-view .stage-column::before { content: none !important; display: none !important; }
      #view-stage #host-view .stage-column #stage {
        background: #080511 !important;
        margin-top: 0 !important;
        padding-top: 0 !important;
      }
      #view-stage #host-sidebar { position: relative; z-index: 0; }
      #view-stage #host-sidebar .controls-row { display: grid !important; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 8px !important; }
      #view-stage #host-sidebar .controls-row .btn {
        box-sizing: border-box !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        text-align: center !important;
        white-space: nowrap !important;
        min-width: 0 !important;
        width: 100% !important;
        padding: 11px 5px !important;
        line-height: 1.25 !important;
        font-size: clamp(11px,2.4vw,15px) !important;
      }
      @media(max-width:600px) {
        #view-stage #host-sidebar .controls-row { grid-template-columns: repeat(2,minmax(0,1fr)) !important; gap: 10px !important; }
        #view-stage #host-sidebar .controls-row .btn { min-height: 48px !important; font-size: 15px !important; padding: 11px 8px !important; }
      }
    `;
    document.head.appendChild(style);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
