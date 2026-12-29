/* Opt-in drawer enhancement for original SingBarkada #menu-btn and #nav-drawer.
   Activate after original navigation initializes: FiestaNavigation.attach().
   Does not add admin navigation or alter original navigation links. */
(function(){'use strict';
function attach(){
 const button=document.getElementById('menu-btn'),drawer=document.getElementById('nav-drawer');
 if(!button||!drawer||drawer.dataset.fiestaDrawer)return false;
 drawer.dataset.fiestaDrawer='true';
 const backdrop=document.createElement('div');backdrop.className='sb-drawer-backdrop';backdrop.hidden=true;document.body.append(backdrop);
 const style=document.createElement('style');style.textContent=`
 #nav-drawer.sb-slide-drawer{position:fixed!important;left:0!important;top:0!important;bottom:0!important;width:min(82vw,320px)!important;height:100dvh!important;max-height:100dvh!important;overflow-y:auto!important;z-index:10002!important;transform:translateX(-105%);transition:transform .22s ease;visibility:visible!important;display:block!important;background:#211137!important;box-shadow:10px 0 30px #0009;padding:64px 16px 24px!important}
 #nav-drawer.sb-slide-drawer.sb-open{transform:translateX(0)}
 .sb-drawer-backdrop:not([hidden]){position:fixed;inset:0;z-index:10001;background:#000a;touch-action:pan-y}
 @media(prefers-reduced-motion:reduce){#nav-drawer.sb-slide-drawer{transition:none}}
 `;document.head.append(style);drawer.classList.add('sb-slide-drawer');
 button.setAttribute('aria-controls','nav-drawer');button.setAttribute('aria-expanded','false');
 let opened=false;
 function close(){if(!opened)return;opened=false;drawer.classList.remove('sb-open');backdrop.hidden=true;button.setAttribute('aria-expanded','false')}
 function open(){opened=true;drawer.classList.add('sb-open');backdrop.hidden=false;button.setAttribute('aria-expanded','true')}
 button.addEventListener('click',e=>{e.stopPropagation();opened?close():open()});
 backdrop.addEventListener('click',close);backdrop.addEventListener('wheel',close,{passive:true});backdrop.addEventListener('touchmove',close,{passive:true});
 drawer.addEventListener('click',e=>{if(e.target.closest('a,[data-nav]'))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
 window.addEventListener('popstate',close);
 return true;
}
window.FiestaNavigation={attach};
})();