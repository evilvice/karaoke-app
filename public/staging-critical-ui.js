/* Staging occasion discovery. Preserve existing photo and stage controls. */
(()=>{'use strict';function init(){
const box=document.getElementById('m-templates');
if(box&&!document.getElementById('sb-critical-occasion')){
 const previous=document.getElementById('sb-occasion-search');if(previous){previous.hidden=true;previous.setAttribute('aria-hidden','true');}
 const previousHint=document.getElementById('sb-occasion-hint');if(previousHint)previousHint.hidden=true;
 const choices=[...box.querySelectorAll('button')];const names=choices.map(b=>b.textContent.trim());
 const root=document.createElement('div');root.id='sb-critical-occasion';
 const label=document.createElement('label');label.textContent='Find your celebration';label.htmlFor='sb-critical-query';
 const input=document.createElement('input');input.type='search';input.id='sb-critical-query';input.maxLength=80;input.autocomplete='off';input.placeholder='Type a holiday or occasion...';
 const matches=document.createElement('div');matches.id='sb-critical-matches';
 const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Search for an occasion and confirm what you mean.';
 const confirm=document.createElement('button');confirm.type='button';confirm.textContent='Confirm celebration';confirm.disabled=true;
 root.append(label,input,matches,confirm,status);box.before(root);box.hidden=true;box.style.display='none';
 let selected=null,controller=null,timer=null,serial=0;
 function resetConfirmation(){root.dispatchEvent(new CustomEvent('sb:occasion-reset',{bubbles:true}));}
 function choose(item){selected=item;confirm.disabled=false;resetConfirmation();status.textContent='Selected: '+item.name+'. Confirm to continue.';}
 function option(item){const b=document.createElement('button');b.type='button';b.textContent=item.name+(item.source==='web'?' · Wikipedia':' · Available design');b.addEventListener('click',()=>choose(item));matches.append(b);}
 async function lookup(q,id){controller=new AbortController();const signal=controller.signal;
  try{const url='https://<scrubbed-url-domain>/w/api.php?'+new URLSearchParams({action:'query',list:'search',srsearch:q+' holiday celebration',srlimit:'6',format:'json',origin:'*'});
   const response=await fetch(url,{signal,credentials:'omit'});if(!response.ok)throw Error('lookup unavailable');
   const data=await response.json();if(id!==serial)return;
   const titles=(data.query&&Array.isArray(data.query.search)?data.query.search:[]).map(x=>String(x.title||'').slice(0,100)).filter(Boolean);
   const unique=[...new Set(titles)];unique.forEach(name=>option({name,source:'web'}));
   status.textContent=unique.length?'Select the occasion you meant. Online matches are reference information, not AI artwork.':'No online matches. Try another search.';
  }catch(e){if(id!==serial||e.name==='AbortError')return;status.textContent='Online lookup unavailable. Existing designs remain available.';}
 }
 function search(){clearTimeout(timer);if(controller)controller.abort();const id=++serial;selected=null;confirm.disabled=true;resetConfirmation();matches.replaceChildren();const q=input.value.trim();if(q.length<2){status.textContent='Type at least two characters.';return;}
  names.map((name,i)=>({name,i,source:'preset'})).filter(x=>x.name.toLocaleLowerCase().includes(q.toLocaleLowerCase())).slice(0,6).forEach(option);
  status.textContent='Searching online for matching occasions...';timer=setTimeout(()=>lookup(q,id),350);
 }
 input.addEventListener('input',search);
 confirm.addEventListener('click',()=>{if(!selected)return;
  if(selected.source==='preset'){choices[selected.i].click();status.textContent='Confirmed: '+selected.name+'. Existing design selected; not AI-generated.';}
  else{status.textContent='Confirmed: '+selected.name+'. You can now request AI artwork.';}
  root.dispatchEvent(new CustomEvent('sb:occasion-confirmed',{bubbles:true,detail:{name:selected.name,source:selected.source}}));
 });
 const style=document.createElement('style');style.textContent='#sb-critical-occasion{display:grid;gap:10px;margin:12px 0}#sb-critical-occasion label{font-weight:700}#sb-critical-matches{display:flex;flex-wrap:wrap;gap:8px}#sb-critical-matches button,#sb-critical-occasion>button{min-height:44px;padding:9px 12px;border-radius:10px;border:1px solid #a855f7;background:#25143e;color:white}#sb-critical-occasion button:focus-visible{outline:2px solid #00f0ff}#sb-critical-occasion>button:disabled{opacity:.5}';document.head.append(style);
}
const css=document.createElement('style');css.id='sb-stage-gap-fix';css.textContent='@media(max-width:819px){body:not(.stage-fullscreen) .stage-column{position:relative!important;top:auto!important}body:not(.stage-fullscreen) #stage.sb-sticky-stage{top:56px!important}body:not(.stage-fullscreen) #view-stage{margin-top:0!important;padding-top:0!important}}';document.head.append(css);
}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();})();
