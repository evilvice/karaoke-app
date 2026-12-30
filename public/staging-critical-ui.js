/* Staging-only UI fixes. Preserve uploads, advertisements, and player handlers. */
(()=>{'use strict';function init(){
const box=document.getElementById('m-templates');
if(box&&!document.getElementById('sb-critical-occasion')){
 const previous=document.getElementById('sb-occasion-search');if(previous){previous.hidden=true;previous.setAttribute('aria-hidden','true');}
 const previousHint=document.getElementById('sb-occasion-hint');if(previousHint)previousHint.hidden=true;
 const choices=[...box.querySelectorAll('button')];const names=choices.map(b=>b.textContent.trim());
 const root=document.createElement('div');root.id='sb-critical-occasion';
 const label=document.createElement('label');label.textContent='Search for your celebration';label.htmlFor='sb-critical-query';
 const input=document.createElement('input');input.type='search';input.id='sb-critical-query';input.maxLength=80;input.placeholder='Birthday, Fiesta, Eid, Christmas...';
 const matches=document.createElement('div');matches.id='sb-critical-matches';const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Search and confirm a celebration. Online discovery and AI artwork are not connected yet.';
 const confirm=document.createElement('button');confirm.type='button';confirm.textContent='Use selected celebration';confirm.disabled=true;
 root.append(label,input,matches,confirm,status);box.before(root);box.hidden=true;box.style.display='none';
 let selection=-1;function search(){selection=-1;confirm.disabled=true;matches.replaceChildren();const q=input.value.trim().toLocaleLowerCase();if(!q){status.textContent='Type an occasion to find an available design.';return;}const found=names.map((n,i)=>({n,i})).filter(x=>x.n.toLocaleLowerCase().includes(q)).slice(0,8);if(!found.length){status.textContent='No matching built-in design. Online discovery and AI generation are not yet configured.';return;}status.textContent='Select the celebration you meant.';found.forEach(({n,i})=>{const b=document.createElement('button');b.type='button';b.textContent=n;b.addEventListener('click',()=>{selection=i;confirm.disabled=false;status.textContent='Confirm '+n+' to preview its available design.';});matches.append(b);});}
 input.addEventListener('input',search);confirm.addEventListener('click',()=>{if(selection<0)return;choices[selection].click();status.textContent='Previewing '+names[selection]+'. This is an existing design, not AI-generated artwork.';});
 const style=document.createElement('style');style.textContent='#sb-critical-occasion{display:grid;gap:10px;margin:12px 0}#sb-critical-occasion label{font-weight:700}#sb-critical-matches{display:flex;flex-wrap:wrap;gap:8px}#sb-critical-matches button,#sb-critical-occasion>button{min-height:44px;padding:9px 12px;border-radius:10px;border:1px solid #a855f7;background:#25143e;color:white}#sb-critical-occasion button:focus-visible{outline:2px solid #00f0ff}#sb-critical-occasion>button:disabled{opacity:.5}';document.head.append(style);
}
// The mobile sticky stage was nested inside another sticky column, leaving a displaced strip.
// Only change positioning; do not hide or move the video, marquee, or advertisements.
const css=document.createElement('style');css.id='sb-stage-gap-fix';css.textContent='@media(max-width:819px){body:not(.stage-fullscreen) .stage-column{position:relative!important;top:auto!important}body:not(.stage-fullscreen) #stage.sb-sticky-stage{top:56px!important}body:not(.stage-fullscreen) #view-stage{margin-top:0!important;padding-top:0!important}}';document.head.append(css);
}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();})();