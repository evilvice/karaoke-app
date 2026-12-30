/* Optional AI artwork for confirmed occasions. Does not touch upload or approval code. */
(()=>{'use strict';function init(){const root=document.getElementById('sb-critical-occasion');if(!root||document.getElementById('sb-ai-generate'))return;
 const button=document.createElement('button');button.type='button';button.id='sb-ai-generate';button.textContent='✨ Generate AI background';button.disabled=true;
 const result=document.createElement('p');result.setAttribute('role','status');result.textContent='Confirm an occasion before generating.';
 const preview=document.createElement('img');preview.alt='Generated celebration background';preview.hidden=true;preview.style.cssText='max-width:100%;width:320px;aspect-ratio:1;object-fit:contain;border-radius:12px';
 root.append(button,result,preview);let occasion='';
 const confirm=root.querySelector('button:not(#sb-ai-generate)');const query=root.querySelector('input');
 if(!confirm||!query)return;
 root.addEventListener('click',e=>{if(e.target===confirm){occasion=query.value.trim();button.disabled=!occasion;result.textContent=occasion?'Generate artwork for '+occasion+'. AI generation may incur a provider charge.':'Confirm an occasion first.';}else if(e.target!==button&&e.target.closest('#sb-critical-matches')){button.disabled=true;occasion='';}});
 query.addEventListener('input',()=>{button.disabled=true;occasion='';preview.hidden=true;});
 button.addEventListener('click',async()=>{if(!occasion)return;button.disabled=true;result.textContent='Requesting AI artwork...';try{const response=await fetch('/api/moments/ai-background',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({occasion})});const data=await response.json();if(!response.ok)throw Error(data.error||'Generation failed');if(typeof data.image!=='string'||!data.image.startsWith('data:image/png;base64,'))throw Error('Invalid generated image');preview.src=data.image;preview.hidden=false;result.textContent='AI background generated. Preview only; photo composition is not connected yet.';}catch(e){result.textContent=e.message||'Generation unavailable';}finally{button.disabled=false;}});
}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();})();
