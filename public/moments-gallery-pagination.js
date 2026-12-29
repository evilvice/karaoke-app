/* Optional progressive enhancement for Barkada Moments gallery.
   Activate with MomentsPagination.mount({gallery, previous, next, status, items, render}).
   Does not modify existing routes or ad placements. */
(function(){'use strict';
const PAGE_SIZE=10;
function mount({gallery,previous,next,status,items,render}){
 if(!gallery||!previous||!next||!status||!Array.isArray(items)||typeof render!=='function')throw new TypeError('Invalid gallery pagination setup');
 let page=0;
 const sorted=items.slice().sort((a,b)=>Number(a.id)-Number(b.id));
 const pages=Math.max(1,Math.ceil(sorted.length/PAGE_SIZE));
 function show(){
  page=Math.min(Math.max(0,page),pages-1);
  gallery.replaceChildren();
  sorted.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).forEach(item=>gallery.append(render(item)));
  previous.disabled=page===0;next.disabled=page===pages-1;
  status.textContent=sorted.length?`Page ${page+1} of ${pages}. Showing ${page*PAGE_SIZE+1}–${Math.min(sorted.length,(page+1)*PAGE_SIZE)} of ${sorted.length} moments.`:'No moments yet.';
 }
 previous.addEventListener('click',()=>{page--;show();gallery.scrollIntoView({block:'start',behavior:'smooth'})});
 next.addEventListener('click',()=>{page++;show();gallery.scrollIntoView({block:'start',behavior:'smooth'})});
 show();
 return {show};
}
window.MomentsPagination={mount,PAGE_SIZE};
})();