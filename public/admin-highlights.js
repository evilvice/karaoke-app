/* Admin-only UI; API enforces authentication and 10-highlight cap. */
(()=>{'use strict';
const list=document.getElementById('mo-list'),load=document.getElementById('mo-load');if(!list||!load)return;
const status=document.createElement('p');status.id='mo-highlight-status';status.setAttribute('role','status');load.after(status);
let latest=[];
async function fetchList(){const password=sessionStorage.getItem('sb_admin_pass');if(!password)return;try{const res=await fetch('/api/admin/moments',{headers:{'x-admin-password':password},cache:'no-store'});if(!res.ok)throw Error('Unable to load highlights');latest=await res.json();if(!Array.isArray(latest))throw Error('Invalid response');decorate();}catch(e){status.textContent=e.message;}}
function decorate(){const count=latest.filter(m=>m.ok&&m.featured).length;status.textContent=`⭐ ${count} / 10 homepage highlights selected`;
 const boxes=Array.from(list.children).filter(el=>el.tagName==='DIV');
 boxes.forEach((box,i)=>{const m=latest[i];if(!m||!m.ok||box.querySelector('[data-feature-action]'))return;
  const button=document.createElement('button');button.type='button';button.className='btn '+(m.featured?'btn-dark':'btn-cyan');button.dataset.featureAction='true';button.textContent=m.featured?'☆ Unfeature':'⭐ Feature';
  button.disabled=!m.featured&&count>=10;
  button.addEventListener('click',async()=>{const password=sessionStorage.getItem('sb_admin_pass');if(!password)return;button.disabled=true;
   const method=m.featured?'DELETE':'POST';try{const res=await fetch('/api/admin/moments/'+encodeURIComponent(m.id)+'/feature',{method,headers:{'x-admin-password':password}});if(!res.ok){const data=await res.json().catch(()=>({}));throw Error(data.error||'Could not update highlight');}load.click();}catch(e){status.textContent=e.message;button.disabled=false;}});
  box.append(button);
 });}
// The existing admin list is rendered asynchronously; decorate after its load.
load.addEventListener('click',()=>{setTimeout(fetchList,350);});
const observer=new MutationObserver(()=>{if(latest.length)decorate();});observer.observe(list,{childList:true});
})();