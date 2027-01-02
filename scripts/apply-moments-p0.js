'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
function patch(name,replacements){const file=path.join(root,'public',name);let s=fs.readFileSync(file,'utf8');for(const [before,after] of replacements){if(s.includes(after))continue;if(!s.includes(before))throw Error(name+': expected source missing: '+before.slice(0,65));s=s.replace(before,after);}fs.writeFileSync(file,s);console.log('Verified '+name);}
patch('moments-wall.html',[
 ['submit it for approval before it appears on the public wall.','share it directly on the public wall.'],
 ['maxlength="120"','maxlength="150"'],
 ['worldwide after admin approval.','worldwide after uploading.'],
 ['Submit for approval</button>','Share your moment</button>'],
 ['Photo uploads are subject to admin review.','Photos are shared publicly after uploading.'],
 ['Approved memories, oldest first. New celebrations appear at the bottom.','Shared memories, oldest first. New celebrations appear at the bottom.'],
 ['<p class="notice" id="galleryStatus"></p>','<p class="notice" id="galleryStatus"></p><nav class="buttons" aria-label="Gallery pages"><button type="button" id="previousPage">Previous</button><span id="pageStatus" role="status" aria-live="polite"></span><button type="button" id="nextPage">Next</button></nav>']
]);
patch('moments-wall.js',[
 ["let theme=0, photo=null, cut=null, task=0, busy=false;","let theme=0, photo=null, cut=null, task=0, busy=false, galleryItems=[], galleryPage=0;"],
 ["message('Submitting for admin approval…');","message('Sharing your moment…');"],
 ["$('shout').value.slice(0,120)","$('shout').value.slice(0,150)"],
 ["message('Submitted! Your moment will appear only after admin approval.');$('consent').checked=false;","message('Your moment was shared!');$('consent').checked=false;galleryPage=0;await gallery();"],
 ["async function gallery(){try{","function renderGallery(){const total=Math.max(1,Math.ceil(galleryItems.length/10));galleryPage=Math.min(Math.max(0,galleryPage),total-1);const list=galleryItems.slice(galleryPage*10,(galleryPage+1)*10);$('gallery').replaceChildren();for(const m of list){const fig=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption');img.src='/api/moments/'+encodeURIComponent(m.id);img.alt=String(m.caption||'Barkada celebration');img.loading='lazy';fig.append(img);const title=document.createElement('strong');title.textContent=m.caption||'Barkada Moment';cap.append(title);if(m.shoutout){const p=document.createElement('p');p.textContent=m.shoutout;cap.append(p)}fig.append(cap);$('gallery').append(fig)}$('previousPage').disabled=galleryPage===0;$('nextPage').disabled=galleryPage>=total-1;$('pageStatus').textContent='Page '+(galleryPage+1)+' of '+total;$('galleryStatus').textContent=galleryItems.length?'Showing '+list.length+' of '+galleryItems.length+' shared moments.':'No shared moments yet. Be the first!'}\n$('previousPage').addEventListener('click',()=>{galleryPage--;renderGallery()});$('nextPage').addEventListener('click',()=>{galleryPage++;renderGallery()});\nasync function gallery(){try{"],
 ["list.sort((a,b)=>Number(a.id)-Number(b.id));$('gallery').replaceChildren();for(const m of list){const fig=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption');img.src='/api/moments/'+encodeURIComponent(m.id);img.alt=String(m.caption||'Barkada celebration');img.loading='lazy';fig.append(img);const title=document.createElement('strong');title.textContent=m.caption||'Barkada Moment';cap.append(title);if(m.shoutout){const p=document.createElement('p');p.textContent=m.shoutout;cap.append(p)}fig.append(cap);$('gallery').append(fig)}$('galleryStatus').textContent=list.length?'Showing '+list.length+' approved moments.':'No approved moments yet. Be the first to share!'","galleryItems=list.sort((a,b)=>(Number(a.submittedAt)||Number(a.approvedAt)||Number(a.id)||0)-(Number(b.submittedAt)||Number(b.approvedAt)||Number(b.id)||0));renderGallery()"]
]);
