/* Public Moments gallery and homepage preview. Keep slideshow and ads separate. */
(()=>{'use strict';
const byId=id=>document.getElementById(id);
const home=byId('home'),gallery=byId('moments');
if(!home||!gallery||byId('sb-featured-moments'))return;
const PAGE_SIZE=10;
const section=document.createElement('section');section.id='sb-featured-moments';
section.setAttribute('aria-labelledby','sb-latest-moments-title');
section.innerHTML='<h2 id="sb-latest-moments-title">Latest Barkada Moments</h2><div id="sb-featured-cards" class="sb-moment-grid"></div><button type="button" id="sb-view-moments" class="btn wide">Explore All Barkada Moments</button>';
const homeTop=byId('home-top-box');if(homeTop)homeTop.before(section);else home.append(section);
const preview=byId('sb-featured-cards');
byId('sb-view-moments').addEventListener('click',()=>{if(typeof window.goHome==='function')window.goHome('moments');});
const controls=document.createElement('nav');controls.className='sb-moment-pager';controls.setAttribute('aria-label','Moments gallery pages');
controls.innerHTML='<button type="button" id="sb-m-prev">← Previous</button><span id="sb-m-page" aria-live="polite"></span><button type="button" id="sb-m-next">Next →</button>';
gallery.after(controls);
let items=[],page=0,inFlight=false,refreshQueued=false,previewKey=null;
function timestamp(m){
 for(const value of [m.submittedAt,m.createdAt]){
  if(typeof value!=='number'&&typeof value!=='string')continue;
  if(!String(value).trim())continue;
  const n=Number(value);if(Number.isFinite(n)&&n>0)return n;
  if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)){
   const parsed=Date.parse(value);if(Number.isFinite(parsed))return parsed;
  }
 }
 const match=String(m.id).match(/^(\d{13})(?:-|$)/);
 return match?Number(match[1]):0;
}
function newestFirst(list){
 // The public API excludes pending and expired photos. Do not require 'featured'.
 return list.filter(m=>m&&m.id!=null&&m.ok!==false)
  .sort((a,b)=>timestamp(b)-timestamp(a)||String(b.id).localeCompare(String(a.id)));
}
function card(m){
 const fig=document.createElement('figure');const img=document.createElement('img');img.loading='lazy';img.alt=String(m.caption||'Barkada celebration');img.src='/api/moments/'+encodeURIComponent(m.id);fig.append(img);
 const cap=document.createElement('figcaption');const title=document.createElement('strong');title.textContent=m.caption||'Barkada Moment';cap.append(title);
 if(m.shoutout){const p=document.createElement('p');p.textContent=String(m.shoutout).slice(0,150);cap.append(p);}fig.append(cap);return fig;
}
function render(){
 const max=Math.max(1,Math.ceil(items.length/PAGE_SIZE));page=Math.min(page,max-1);
 gallery.replaceChildren(...items.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map(card));
 const latest=items.slice(0,PAGE_SIZE),key=JSON.stringify(latest.map(m=>[m.id,m.caption,m.shoutout]));
 if(key!==previewKey){
  preview.replaceChildren(...latest.map(card));previewKey=key;
  if(!latest.length){const p=document.createElement('p');p.textContent='No approved moments yet.';preview.append(p);}
 }
 byId('sb-m-page').textContent=`Page ${page+1} of ${max}`;byId('sb-m-prev').disabled=page===0;byId('sb-m-next').disabled=page>=max-1;
}
byId('sb-m-prev').addEventListener('click',()=>{if(page>0){page--;render();}});
byId('sb-m-next').addEventListener('click',()=>{if((page+1)*PAGE_SIZE<items.length){page++;render();}});
async function load(){
 if(inFlight){refreshQueued=true;return;}
 inFlight=true;
 try{const r=await fetch('/api/moments',{cache:'no-store'});if(!r.ok)throw Error('unavailable');const list=await r.json();if(!Array.isArray(list))throw Error('invalid');items=newestFirst(list);render();}
 catch(e){byId('sb-m-page').textContent='Gallery unavailable';if(previewKey===null)preview.textContent='Could not load the latest moments.';}
 finally{inFlight=false;if(refreshQueued){refreshQueued=false;void load();}}
}
const shout=byId('m-shout');if(shout)shout.maxLength=150;
const style=document.createElement('style');style.textContent=`
#home #sb-featured-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:start;min-width:0}
#home #sb-featured-cards>p{grid-column:1/-1}
#moments{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:12px}
#sb-featured-cards figure,#moments figure{margin:0;min-width:0;background:#27153d;border:1px solid #a950be;border-radius:14px;overflow:hidden}
#sb-featured-cards img,#moments img{width:100%;aspect-ratio:1;object-fit:contain}
#sb-featured-cards img{display:block}
#sb-featured-cards figcaption,#moments figcaption{padding:10px;overflow-wrap:anywhere}
#sb-featured-cards figcaption{font-size:.78rem}#sb-featured-cards figcaption p{margin:4px 0}
.sb-moment-pager{display:flex;justify-content:center;align-items:center;gap:12px;padding:18px}.sb-moment-pager button{min-height:44px;padding:9px;border-radius:10px}`;document.head.append(style);
const socket=window.__sbSocket;
if(socket&&typeof socket.on==='function')socket.on('photos:changed',load);
const refreshVisible=()=>{if(!document.hidden)void load();};
document.addEventListener('visibilitychange',refreshVisible);
window.addEventListener('focus',refreshVisible);
void load();setInterval(refreshVisible,30000);
})();
