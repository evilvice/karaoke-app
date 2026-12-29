/* Progressive homepage integration: preserve original karaoke, QR and ad handlers. */
(function(){'use strict';
function init(){
 const byId=id=>document.getElementById(id);
 for(const id of ['host-search-input','search-input']){
  const input=byId(id);if(!input)continue;
  input.addEventListener('focus',()=>{
   const reveal=()=>{if(document.activeElement!==input)return;const r=input.getBoundingClientRect();const vv=window.visualViewport;const bottom=vv?vv.offsetTop+vv.height:innerHeight;if(r.bottom>bottom-12)window.scrollBy({top:r.bottom-bottom+26,behavior:'smooth'});};
   setTimeout(reveal,180);setTimeout(reveal,450);
  });
 }
 const stage=byId('stage');if(stage)stage.classList.add('sb-sticky-stage');
 // The original sync hides the YouTube iframe on PAUSED, replacing it with the
 // welcome artwork. Keep the existing iframe mounted after it has been shown.
 // Do not interfere with idle (no song), role switches or skip-to-empty.
 const originalSync=window.syncStageQrVisibility;
 if(typeof originalSync==='function'){
  window.syncStageQrVisibility=function(){
   const video=byId('yt-player-container');
   const wasVisible=!!video&&!video.classList.contains('hidden');
   originalSync();
   const welcome=byId('party-welcome-art');
   const host=byId('host-view');
   const status=byId('host-status-ticker');
   const pausedTrack=!!status&&/Paused:/.test(status.textContent||'');
   if(wasVisible&&pausedTrack&&host&&!host.classList.contains('hidden')&&video){
    video.classList.remove('hidden');
    if(welcome)welcome.classList.add('hidden');
    const mini=byId('stage-mini-qr-btn');
    if(mini)mini.classList.remove('hidden');
   }
  };
 }
 const nav=byId('nav-drawer'),btn=byId('menu-btn');
 if(nav&&btn){
  const overlay=document.createElement('div');overlay.id='sb-nav-overlay';overlay.hidden=true;document.body.append(overlay);
  const oldToggle=window.toggleDrawer;
  if(typeof oldToggle==='function'){
   window.toggleDrawer=function(force){const open=typeof force==='boolean'?force:nav.classList.contains('hidden');oldToggle(open);overlay.hidden=!open;btn.setAttribute('aria-expanded',String(open));};
   overlay.addEventListener('click',()=>window.toggleDrawer(false));
   overlay.addEventListener('touchmove',()=>window.toggleDrawer(false),{passive:true});
   overlay.addEventListener('wheel',()=>window.toggleDrawer(false),{passive:true});
   document.addEventListener('keydown',e=>{if(e.key==='Escape')window.toggleDrawer(false)});
   nav.addEventListener('click',e=>{if(e.target.closest('button,a'))window.toggleDrawer(false)});
  }
 }
 for(const [form,ad] of [['host-search-form','host-search-ad'],['search-form','joiner-search-ad']]){
  const f=byId(form),a=byId(ad);if(f&&a&&f.nextElementSibling!==a)f.insertAdjacentElement('afterend',a);
 }
}
const css=document.createElement('style');css.textContent=`
.top-nav{min-height:56px!important;padding-block:6px!important;position:sticky;top:0;z-index:1000}
.top-nav .brand-emblem{max-width:38px;max-height:38px}.top-nav .brand-sub-line{font-size:.55rem}
#nav-drawer{position:fixed!important;left:0;top:0;bottom:0;width:min(82vw,320px);max-height:100dvh;overflow:auto;z-index:1003;background:#211335;box-shadow:10px 0 35px #0009;transform:translateX(0);padding:60px 16px 20px}
#nav-drawer.hidden{display:block!important;visibility:hidden!important;transform:translateX(-105%);pointer-events:none}
#sb-nav-overlay:not([hidden]){position:fixed;inset:0;background:#0009;z-index:1002}
.sb-sticky-stage{position:sticky;top:56px;z-index:100;background:#090a18}
@media(max-width:650px){.sb-sticky-stage{max-height:45dvh}.top-nav .brand-title-line{font-size:1rem}}
@media(prefers-reduced-motion:no-preference){#nav-drawer{transition:transform .22s ease,visibility .22s}}
`;document.head.append(css);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();