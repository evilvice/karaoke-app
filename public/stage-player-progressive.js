/* SingBarkada stage progressive enhancement. No karaoke event handlers are replaced.
 Usage after original stage initialization:
 StageProgressive.attach({player:document.querySelector('#yt-player-container'),
  qrButton:document.querySelector('#view-qr'),qrDialog:document.querySelector('#qr-modal'),
  getPlaying:()=>boolean,pause:()=>{},play:()=>{}});
 This module does not create a QR code; existing real room QR remains source of truth. */
(function(){'use strict';
const attached=new WeakSet();
function attach({player,qrButton,qrDialog,getPlaying,pause,play}={}){
 if(!player||attached.has(player))return false;
 attached.add(player);
 player.classList.add('sb-stage-sticky-player');
 if(!document.getElementById('sb-stage-progressive-style')){
  const style=document.createElement('style');style.id='sb-stage-progressive-style';
  style.textContent='.sb-stage-sticky-player{position:sticky;top:64px;z-index:15;background:#090b18;isolation:isolate}@media(max-width:650px){.sb-stage-sticky-player{top:52px;max-height:45dvh;overflow:hidden}}';document.head.append(style);
 }
 if(!qrButton||!qrDialog||typeof getPlaying!=='function'||typeof pause!=='function'||typeof play!=='function')return true;
 let wasPlaying=false,opened=false;
 function isVisible(){return qrDialog.open||qrDialog.getAttribute('aria-hidden')==='false'||(getComputedStyle(qrDialog).display!=='none'&&!qrDialog.hidden);}
 function onOpen(){if(opened)return;opened=true;wasPlaying=!!getPlaying();if(wasPlaying)pause();}
 function onClose(){if(!opened)return;opened=false;if(wasPlaying)play();wasPlaying=false;}
 qrButton.addEventListener('click',()=>requestAnimationFrame(()=>{if(isVisible())onOpen()}));
 const observer=new MutationObserver(()=>{if(isVisible())onOpen();else onClose()});
 observer.observe(qrDialog,{attributes:true,attributeFilter:['open','style','class','hidden','aria-hidden']});
 qrDialog.addEventListener('close',onClose);
 return true;
}
window.StageProgressive={attach};
})();