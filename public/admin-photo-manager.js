(()=>{'use strict';
const get=id=>document.getElementById(id);
const list=get('mo-list'),load=get('mo-load'),nav=get('admin-tabs'),dash=get('dashboard-area');
if(!list||!load||!nav||!dash)return;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,handler,cls='sbpm-button')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',handler);return b;};
const style=el('style');style.textContent=`
#admin-tabs{gap:5px;padding:6px;background:#120c24;border:1px solid #382951;border-radius:12px}
#admin-tabs button{background:transparent;color:#e2e0ef;border:1px solid transparent;border-radius:8px;min-height:44px;text-align:left;padding-inline:12px}
#admin-tabs button.on{background:#382259;border-color:#9862c8;color:#fff}
#sbpm-menu summary{cursor:pointer;min-height:44px;padding:12px;background:#1c1231;border-radius:10px;color:#fff;margin-bottom:8px}
#sbpm-menu:not([open]) #admin-tabs{display:none}
#admin-photo-manager section{max-width:none!important;margin:0!important;padding:16px!important;background:#120c24;border:1px solid #382951;border-radius:14px}
#admin-photo-manager h2{margin:0 0 8px}#admin-photo-manager section>p{color:#d4cbe5}
#mo-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin-top:12px}
#mo-list article{min-width:0;padding:12px;border:1px solid #4b3964;border-radius:12px;background:#170e2a;overflow-wrap:anywhere}
#mo-list img{display:block;width:100%;max-height:260px;aspect-ratio:1;object-fit:contain;border-radius:8px;background:#0e081b}
#mo-list h3{margin:8px 0 4px}#mo-list p{margin:4px 0;color:#ded5ee}#mo-list small{color:#d7cbed}
.sbpm-toolbar,.sbpm-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}
.sbpm-toolbar label{flex:1 1 180px}.sbpm-toolbar select,.sbpm-button,#mo-load{min-height:44px;padding:8px 12px;border-radius:8px;background:#31204c;border:1px solid #795b9b;color:#fff;font-weight:700}
.sbpm-button.danger{background:#421a32;border-color:#a54b73}.sbpm-button:disabled{opacity:.55}
#admin-tabs button:focus-visible,#sbpm-menu summary:focus-visible,#admin-photo-manager :is(button,input,select):focus-visible{outline:2px solid #61ecff;outline-offset:2px}
@media(max-width:600px){#admin-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.topbar{flex-wrap:wrap;gap:8px}}
`;document.body.append(style);
const small=matchMedia('(max-width:600px)'),menu=el('details'),summary=el('summary');menu.id='sbpm-menu';menu.open=!small.matches;menu.append(summary);nav.before(menu);menu.append(nav);nav.setAttribute('aria-label','Admin sections');
function sync(){const active=nav.querySelector('button.on');summary.textContent='Admin sections: '+(active?.textContent||'Overview');nav.querySelectorAll('button').forEach(b=>b===active?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current'));}
sync();nav.addEventListener('click',e=>{if(!e.target.closest('button'))return;sync();if(small.matches){menu.open=false;summary.focus();}});small.addEventListener('change',e=>{menu.open=!e.matches;});
const toolbar=el('div','','sbpm-toolbar'),search=el('input'),filter=el('select'),searchLabel=el('label','Search photos'),filterLabel=el('label','Photo status'),status=el('p');
search.type='search';search.maxLength=100;search.placeholder='Caption or shoutout';searchLabel.append(search);filterLabel.append(filter);
for(const [value,label] of [['all','All photos'],['pending','Pending approval'],['approved','Approved'],['featured','Featured']]){const o=el('option',label);o.value=value;filter.append(o);}
status.setAttribute('role','status');load.textContent='Refresh photos';load.classList.add('sbpm-button');load.after(toolbar,status);toolbar.append(searchLabel,filterLabel);
let records=[], serial=0, busy=false, loaded=false;
const password=()=>sessionStorage.getItem('sb_admin_pass');
const timestamp=m=>Number(m.submittedAt)||Number(String(m.id).split('-')[0])||0;
const request=(pass,suffix='',method='GET')=>fetch('/api/admin/moments'+suffix,{method,cache:'no-store',headers:{'x-admin-password':pass}});
function render(){
 if(!loaded)return;
 const q=search.value.trim().toLowerCase(),chosen=filter.value;
 const count=records.filter(m=>m.ok&&m.featured).length;
 const matches=records.filter(m=>(chosen==='all'||(chosen==='pending'&&!m.ok)||(chosen==='approved'&&m.ok)||(chosen==='featured'&&m.ok&&m.featured))&&`${m.caption||''} ${m.shoutout||''}`.toLowerCase().includes(q));
 status.textContent=`${matches.length} of ${records.length} photos. ${count} / 10 featured.`;
 list.replaceChildren();
 if(!matches.length){list.append(el('p',records.length?'No photos match.':'No photos yet.'));return;}
 for(const m of matches){
  const card=el('article'),img=el('img'),actions=el('div','','sbpm-actions'),title=m.caption||'Untitled photo';
  img.loading='lazy';img.alt=title;
  if(typeof m.data==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(m.data))img.src='data:image/jpeg;base64,'+m.data;
  card.append(img,el('h3',title),el('p',m.ok?(m.featured?'Featured':'Approved'):'Pending approval'));
  if(m.shoutout)card.append(el('p',m.shoutout));
  if(timestamp(m))card.append(el('small','Uploaded '+new Date(timestamp(m)).toLocaleString()));
  if(!m.ok)actions.append(button('Approve',()=>update(m,'','POST')));
  else {const b=button(m.featured?'Unfeature':'Feature',()=>update(m,'/feature',m.featured?'DELETE':'POST'));b.disabled=!m.featured&&count>=10;actions.append(b);}
  actions.append(button('Delete',()=>{if(confirm('Permanently delete this photo?'))update(m,'','DELETE');},'sbpm-button danger'));
  card.append(actions);list.append(card);
 }
}
async function refresh(){
 const pass=password(),ticket=++serial;
 if(!pass){records=[];loaded=false;list.replaceChildren();status.textContent='Sign in to manage photos.';return;}
 status.textContent='Loading photos...';
 try{const r=await request(pass);if(!r.ok)throw Error('Could not load photos (HTTP '+r.status+').');const rows=await r.json();if(!Array.isArray(rows))throw Error('Invalid photo response.');if(ticket!==serial||pass!==password())return;records=rows.filter(x=>x&&/^[A-Za-z0-9-]{1,80}$/.test(String(x.id))).sort((a,b)=>timestamp(b)-timestamp(a));loaded=true;render();}
 catch(e){if(ticket===serial&&pass===password())status.textContent=e.message;}
}
async function update(m,suffix,method){
 const pass=password();if(busy||!pass)return;busy=true;
 const buttons=[...list.querySelectorAll('button')].map(b=>[b,b.disabled]);buttons.forEach(([b])=>b.disabled=true);
 try{const r=await request(pass,'/'+encodeURIComponent(m.id)+suffix,method);if(!r.ok){const err=await r.json().catch(()=>({}));throw Error(err.error||'Photo action failed (HTTP '+r.status+').');}if(pass===password())await refresh();}
 catch(e){if(pass===password())status.textContent=e.message;}
 finally{busy=false;buttons.forEach(([b,disabled])=>b.disabled=disabled);}
}
load.addEventListener('click',refresh);search.addEventListener('input',render);filter.addEventListener('change',render);
new MutationObserver(()=>{if(!dash.classList.contains('hidden'))return;serial++;records=[];loaded=false;list.replaceChildren();status.textContent='';}).observe(dash,{attributes:true,attributeFilter:['class']});
})();
