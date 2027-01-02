/* SingBarkada progressive stage enhancements. Safe to include only after checking selectors.
   Activate with FiestaStage.enhanceSearch(input); never alters existing karaoke handlers. */
(function(){'use strict';
const active = new WeakMap();
function enhanceSearch(input){
 if(!(input instanceof HTMLInputElement)||active.has(input)) return;
 const state={timer:0,notes:new Set()};active.set(input,state);
 const wrapper=input.closest('.sb-fiesta-inner')||input.parentElement;
 if(!wrapper)return;
 const layer=wrapper.querySelector('.sb-fiesta-notes');
 // Existing fiesta-search.js may already own animation. Never start another timer.
 if(layer){return;}
 const noteLayer=document.createElement('span');noteLayer.className='sb-stage-notes';noteLayer.setAttribute('aria-hidden','true');
 noteLayer.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:1';
 wrapper.style.position='relative';wrapper.insertBefore(noteLayer,input);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function spawn(){
  if(!input.isConnected){clearInterval(state.timer);return;}
  if(document.hidden||reduced.matches||!input.getClientRects().length||state.notes.size>=3)return;
  const note=document.createElement('span');note.textContent=['♪','♫','♬'][Math.floor(Math.random()*3)];
  note.style.cssText='position:absolute;opacity:0;animation:sb-stage-note 1700ms ease-out forwards;color:#ffe16e;text-shadow:0 0 8px #e34bff';
  note.style.left=(8+Math.random()*80)+'%';note.style.top=(15+Math.random()*60)+'%';
  noteLayer.appendChild(note);state.notes.add(note);
  const cleanup=()=>{note.remove();state.notes.delete(note)};
  note.addEventListener('animationend',cleanup,{once:true});setTimeout(cleanup,1900);
 }
 if(!document.getElementById('sb-stage-note-style')){
  const style=document.createElement('style');style.id='sb-stage-note-style';
  style.textContent='@keyframes sb-stage-note{0%{opacity:0;transform:translateY(6px)}25%{opacity:.75}100%{opacity:0;transform:translateY(-18px)}}@media(prefers-reduced-motion:reduce){.sb-stage-notes{display:none}}';document.head.appendChild(style);
 }
 state.timer=setInterval(spawn,850);
 function reveal(){
  const doScroll=()=>{
   if(document.activeElement!==input)return;
   const viewport=window.visualViewport;
   const bottom=viewport?viewport.offsetTop+viewport.height:innerHeight;
   const rect=input.getBoundingClientRect();
   if(rect.bottom>bottom-14||rect.top<10) input.scrollIntoView({block:'center',behavior:'smooth'});
  };
  setTimeout(doScroll,150);setTimeout(doScroll,450);
 }
 input.addEventListener('focus',reveal);
 if(window.visualViewport)visualViewport.addEventListener('resize',()=>{if(document.activeElement===input)reveal()});
}
window.FiestaStage={enhanceSearch};
})();