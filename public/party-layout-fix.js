/* Staging-only Party layout: continuous page scroll, sticky player, inline search icon. */
(function(){
  'use strict';
  function init(){
    if(document.getElementById('sb-party-layout-style'))return;
    const style=document.createElement('style');
    style.id='sb-party-layout-style';
    style.textContent=`
      #view-stage .sb-suggestion-list,#view-stage #host-search-results,#view-stage #search-results,
      #view-stage .search-results,#view-stage .results-list,#view-stage .song-results{
        max-height:none!important;height:auto!important;overflow:visible!important;overscroll-behavior:auto!important;
        scroll-snap-type:none!important;contain:none!important;
      }
      #view-stage .sb-suggestion-list{display:block;}
      #view-stage #host-search-results,#view-stage #search-results{scroll-margin-top:110px;}
      #view-stage .result-item:first-child{scroll-margin-top:110px;}
      #view-stage form.sb-inline-search{position:relative!important;display:flex!important;align-items:center!important;gap:0!important;min-width:0;}
      #view-stage form.sb-inline-search input{width:100%!important;min-width:0!important;padding-right:64px!important;box-sizing:border-box!important;}
      #view-stage form.sb-inline-search button.sb-search-icon{position:absolute!important;right:7px!important;top:50%!important;transform:translateY(-50%)!important;
        width:46px!important;height:46px!important;min-width:46px!important;padding:0!important;border-radius:13px!important;
        display:flex!important;align-items:center!important;justify-content:center!important;z-index:2!important;font-size:24px!important;line-height:1!important;}
      #view-stage .sb-party-player{position:sticky!important;top:var(--sb-stage-sticky-top,70px)!important;z-index:20!important;margin-top:0!important;}
      #view-stage .sb-party-player iframe,#view-stage .sb-party-player video{max-width:100%;}
      #view-stage .sb-party-player:empty{display:none!important;}
      #view-stage{min-height:0!important;}
      @media(max-width:640px){#view-stage .sb-party-player{top:var(--sb-stage-sticky-top,66px)!important;}}
    `;
    document.head.appendChild(style);
    for(const id of ['host-search-form','search-form']){
      const form=document.getElementById(id);
      if(!form||!form.closest('#view-stage'))continue;
      const input=form.querySelector('input[type="search"],input[type="text"],input:not([type])');
      const button=form.querySelector('button[type="submit"],button:not([type])');
      if(!input||!button)continue;
      form.classList.add('sb-inline-search');
      button.classList.add('sb-search-icon');
      button.setAttribute('aria-label','Search karaoke songs');
      button.setAttribute('title','Search');
      button.textContent='⌕';
    }
    // Only the player itself is sticky. Do not make the full welcome card or controls sticky.
    const stage=document.getElementById('view-stage');
    if(stage){
      const candidate=stage.querySelector('#video-container,#player-container,#video-player-container,.video-container,.player-container,#video-wrapper,.video-wrapper');
      if(candidate){
        candidate.classList.add('sb-party-player');
        // Clear layout spacers on the player wrapper, not ad or marquee nodes.
        candidate.style.marginTop='0';
      }
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
