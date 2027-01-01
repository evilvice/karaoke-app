/* Staging Party page: continuous scrolling and compact inline search. */
(function(){
'use strict';
function init(){
 if(document.getElementById('sb-party-layout-style'))return;
 const style=document.createElement('style');style.id='sb-party-layout-style';
 style.textContent=`
 #view-stage .sb-suggestion-list,#view-stage #host-search-results,#view-stage #search-results,#view-stage .results-list,#view-stage .song-results{max-height:none!important;height:auto!important;overflow:visible!important;overscroll-behavior:auto!important;contain:none!important;}
 #view-stage .sb-suggestion-list{display:block!important;}
 #view-stage #host-search-results,#view-stage #search-results{scroll-margin-top:110px;}
 #view-stage .result-item{scroll-margin-top:110px;}
 #view-stage form.sb-inline-search{position:relative!important;display:flex!important;align-items:center!important;gap:0!important;min-width:0!important;}
 #view-stage form.sb-inline-search .search-input-wrap{flex:1 1 auto!important;width:100%!important;min-width:0!important;}
 #view-stage form.sb-inline-search input{width:100%!important;min-width:0!important;padding-right:62px!important;box-sizing:border-box!important;}
 #view-stage form.sb-inline-search button.sb-search-icon{position:absolute!important;right:7px!important;top:50%!important;transform:translateY(-50%)!important;width:44px!important;height:44px!important;min-width:44px!important;padding:0!important;border-radius:12px!important;display:flex!important;align-items:center!important;justify-content:center!important;z-index:2!important;font-size:23px!important;line-height:1!important;}
 #view-stage #host-view{overflow:visible!important;}
 #view-stage #host-sidebar{overflow:visible!important;min-height:0!important;}
 #view-stage .stage-column{position:sticky!important;top:var(--sb-stage-sticky-top,70px)!important;z-index:20!important;align-self:flex-start!important;margin-top:0!important;}
 #view-stage #stage{margin-top:0!important;}
 #view-stage #yt-player-container iframe{max-width:100%;}
 #view-stage{min-height:0!important;}
 @media(max-width:900px){#view-stage .stage-column{top:var(--sb-stage-sticky-top,66px)!important;width:100%!important;}}
 `;
 document.head.appendChild(style);
 for(const id of ['host-search-form','search-form']){
  const form=document.getElementById(id);if(!form||!form.closest('#view-stage'))continue;
  const input=form.querySelector('input[type="search"],input[type="text"],input:not([type])');
  const button=form.querySelector('button[type="submit"]');if(!input||!button)continue;
  form.classList.add('sb-inline-search');button.classList.add('sb-search-icon');
  button.setAttribute('aria-label','Search karaoke songs');button.title='Search';button.textContent='🔍';
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
