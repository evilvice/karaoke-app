/* Non-destructive integration with the existing Moments API and homepage. */
(()=>{'use strict';
const byId=id=>document.getElementById(id);
const home=byId('home'),gallery=byId('moments');
if(!home||!gallery)return;
const section=document.createElement('section');section.id='sb-featured-moments';
section.innerHTML='<h2>🌟 Latest Barkada Moments</h2><div id="sb-featured-cards" class="sb-moment-grid"></div><button type="button" id="sb-view-moments" class="btn wide">🌍 Explore All Barkada Moments</button>';
const homeTop=byId('home-top-box');if(homeTop)homeTop.before(section);else home.append(section);
byId('sb-view-moments').addEventListener('click',()=>{if(typeof window.goHome==='function')window.goHome('moments');});
const controls=document.createElement('nav');controls.className='sb-moment-pager';controls.setAttribute('aria-label','Moments gallery pages');
controls.innerHTML='<button type="button" id="sb-m-prev">← Previous</button><span id="sb-m-page" aria-live="polite"></span><button type="button" id="sb-m-next">Next →</button>';
gallery.after(controls);
let items=[],page=0;
function card(m){const fig=document.createElement('figure');const img=document.createElement('img');img.loading='lazy';img.alt=String(m.caption||'Barkada celebration');img.src='/api/moments/'+encodeURIComponent(m.id);fig.append(img);const cap=document.createElement('figcaption');const title=document.createElement('strong');title.textContent=m.caption||'Barkada Moment';cap.append(title);if(m.shoutout){const p=document.createElement('p');p.textContent=String(m.shoutout).slice(0,150);cap.append(p);}fig.append(cap);return fig;}
function render(){const max=Math.max(1,Math.ceil(items.length/10));page=Math.min(page,max-1);gallery.replaceChildren(...items.slice(page*10,(page+1)*10).map(card));const highlights=byId('sb-featured-cards');highlights.replaceChildren(...items.slice(0,10).map(card));if(!highlights.children.length){const p=document.createElement('p');p.textContent='No approved moments yet.';highlights.append(p);}byId('sb-m-page').textContent=`Page ${page+1} of ${max}`;byId('sb-m-prev').disabled=page===0;byId('sb-m-next').disabled=page>=max-1;}
byId('sb-m-prev').addEventListener('click',()=>{if(page>0){page--;render();}});
byId('sb-m-next').addEventListener('click',()=>{if((page+1)*10<items.length){page++;render();}});
async function load(){try{const r=await fetch('/api/moments',{cache:'no-store'});if(!r.ok)throw Error('unavailable');const list=await r.json();if(!Array.isArray(list))throw Error('invalid');items=list.sort((a,b)=>(Number(b.createdAt||b.id)||0)-(Number(a.createdAt||a.id)||0));render();}catch(e){byId('sb-m-page').textContent='Gallery unavailable';}}
// Keep the original uploader and moderation behavior until the backend migration is verified.
const shout=byId('m-shout');if(shout)shout.maxLength=150;
const style=document.createElement('style');style.textContent='.sb-moment-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.sb-moment-grid figure{min-width:0}#moments{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:12px}.sb-moment-grid figure,#moments figure{margin:0;min-width:0;background:#27153d;border:1px solid #a950be;border-radius:14px;overflow:hidden}.sb-moment-grid img,#moments img{width:100%;aspect-ratio:1;object-fit:contain}.sb-moment-grid img{display:block}.sb-moment-grid figcaption{font-size:.78rem;padding:6px}.sb-moment-grid figcaption p{margin:4px 0}.sb-moment-grid figcaption,#moments figcaption{padding:10px;overflow-wrap:anywhere}.sb-moment-pager{display:flex;justify-content:center;align-items:center;gap:12px;padding:18px}.sb-moment-pager button{min-height:44px;padding:9px;border-radius:10px}';document.head.append(style);
load();setInterval(load,300000);
})();