/* Staging karaoke focus: keep existing theme, ads, playback and Moments data. */
(function () {
  'use strict';
  function init() {
    const body = document.body;
    const drawer = document.getElementById('nav-drawer');
    const views = ['stage','qr','topsongs','visitors','howto','about','privacy','terms','contact'];
    const originalNavigate = window.navigateTo;
    const originalGoHome = window.goHome;
    if (typeof originalNavigate !== 'function' || typeof originalGoHome !== 'function') return;
    const style = document.createElement('style');
    style.id = 'sb-karaoke-focus-style';
    style.textContent = '#nav-moments,#moments-page,#home-slides,#home .features>div:nth-child(3),#home button[onclick*="moments"],#home-moments,#home-latest-moments,#home-moments-grid,#home-moments-highlights{display:none!important}.search-bar input{min-width:0}.search-bar button{white-space:nowrap}.result-item{min-width:0}.result-title{overflow-wrap:anywhere}.sb-suggestion-heading{font-size:.78rem;color:#00f0ff;font-weight:700;padding:9px 2px}.sb-suggestion-list{max-height:440px;overflow-y:auto;overscroll-behavior:contain}.sb-suggestion-list .result-item{border-radius:9px}.sb-suggestion-list .result-item:focus-within{outline:2px solid #00f0ff;outline-offset:-2px}.sb-suggestion-more{display:block;margin:9px 0;color:#cbd5e1;font-size:.78rem}@media(max-width:480px){.search-bar{gap:8px}.search-bar button{padding:10px 12px}.result-item .btn{flex-shrink:0}}';
    document.head.appendChild(style);
    function sync(mode) {
      body.classList.toggle('on-home',mode==='home');
      body.classList.remove('on-moments');
      for (const id of ['home','moments-page']) { const el=document.getElementById(id); if(el) el.hidden=id!=='home'||mode!=='home'; }
      for (const name of views) { const el=document.getElementById('view-'+name); if(el) el.classList.toggle('hidden',mode!==name); }
      if(drawer&&!drawer.classList.contains('hidden')&&typeof window.toggleDrawer==='function') window.toggleDrawer(false);
    }
    window.navigateTo=function(name){const target=views.includes(name)?name:'stage';const result=originalNavigate.call(this,target);sync(target);return result;};
    window.goHome=function(section){const result=originalGoHome.call(this,section==='moments'?undefined:section);sync('home');return result;};
    const start=document.getElementById('start-singing');
    if(start) start.addEventListener('click',function(){sync('stage');});
    document.addEventListener('click',function(event){
      const button=event.target.closest('.drawer-item,.site-footer button');
      if(!button)return;
      if(button.id==='nav-home')sync('home');
      else if(button.id==='nav-moments'){event.preventDefault();sync('home');}
      else if(button.id==='nav-join')sync('stage');
      else {const view=button.id&&button.id.startsWith('nav-')?button.id.slice(4):null;if(views.includes(view))sync(view);}
    });
    const initial=new URLSearchParams(location.search).get('view');
    sync(body.classList.contains('on-home')?'home':views.includes(initial)?initial:'stage');

    const cache=new Map(),ttl=60000;
    function rank(items,query){
      const q=query.toLocaleLowerCase().replace(/\s+/g,' ').trim();
      const seen=new Set();
      return items.filter(x=>x&&typeof x.title==='string'&&typeof x.youtubeId==='string'&&!seen.has(x.youtubeId)&&seen.add(x.youtubeId))
        .map((x,i)=>{const title=x.title.toLocaleLowerCase();const stripped=title.replace(/^[^\p{L}\p{N}]+/u,'');const words=stripped.split(/\s+/);const terms=q.split(/\s+/);let score=0;
          if(stripped===q)score=1000;
          else if(stripped.startsWith(q+' '))score=900;
          else if(stripped.startsWith(q))score=850;
          else if(terms.every((w,j)=>words[j]===w))score=800;
          else if(words.some((w,j)=>terms.every((term,k)=>words[j+k]===term)))score=650;
          else if(terms.every((w,j)=>words[j]&&words[j].startsWith(w)))score=500;
          else if(stripped.includes(q))score=250;
          else score=0;
          return {x,i,score};
        }).sort((a,b)=>b.score-a.score||a.i-b.i).map(v=>v.x);
    }
    function wireSearch(formId,inputId,resultsId,handlerName,host){
      const form=document.getElementById(formId),input=document.getElementById(inputId),output=document.getElementById(resultsId);
      if(!form||!input||!output||typeof window.renderSearchResultsHtml!=='function')return;
      let timer,controller,sequence=0,selected=-1,shown=[];
      input.setAttribute('aria-label',host?'Host song search':'Guest song search');
      input.setAttribute('aria-autocomplete','list');
      output.setAttribute('aria-live','polite');
      function render(items,query,full,ticket){
        if(ticket!==sequence)return;
        const ordered=rank(items,query);
        // The reserve handlers read these original arrays by YouTube ID.
        if(host)hostSearchCache=items;else searchCache=items;
        shown=full?ordered:ordered.slice(0,8);
        selected=-1;
        output.innerHTML=(full?'':'<div class="sb-suggestion-heading">Suggested karaoke songs</div>')+
          '<div class="sb-suggestion-list">'+window.renderSearchResultsHtml(shown,handlerName)+'</div>'+
          (!full&&ordered.length>8?'<small class="sb-suggestion-more">Press Search to see all results</small>':'');
        const buttons=output.querySelectorAll('.sb-suggestion-list button[data-ytid]');
        buttons.forEach((button,index)=>{button.setAttribute('aria-label','Reserve '+shown[index].title);});
      }
      async function search(full){
        const q=input.value.trim();
        const ticket=++sequence;
        if(controller)controller.abort();
        if(!q){output.innerHTML='';shown=[];return;}
        const key=q.toLocaleLowerCase().replace(/\s+/g,' ');
        const saved=cache.get(key);
        if(saved&&Date.now()-saved.time<ttl){render(saved.items,q,full,ticket);return;}
        controller=new AbortController();
        output.textContent='Searching karaoke songs...';
        try{
          const response=await fetch('/api/search?q='+encodeURIComponent(q),{signal:controller.signal});
          if(!response.ok)throw new Error('Search unavailable');
          const items=await response.json();
          if(!Array.isArray(items))throw new Error('Invalid response');
          cache.set(key,{items,time:Date.now()});
          if(cache.size>30)cache.delete(cache.keys().next().value);
          render(items,q,full,ticket);
        }catch(error){if(ticket===sequence&&error.name!=='AbortError')output.textContent='Search unavailable. Please try again.';}
      }
      form.onsubmit=function(event){event.preventDefault();clearTimeout(timer);search(true);};
      input.addEventListener('input',function(){
        clearTimeout(timer);++sequence;
        if(controller)controller.abort();
        const q=input.value.trim();
        if(q.length<2){output.innerHTML='';shown=[];return;}
        output.textContent='';
        // Search immediately after a word boundary; otherwise wait for typing to settle.
        // Every new keystroke cancels the previous request and pending timer.
        const completedWord=/\s$/.test(input.value);
        timer=setTimeout(()=>search(false),completedWord?180:850);
      });
      input.addEventListener('keydown',function(event){
        if(event.key==='Escape'){clearTimeout(timer);output.innerHTML='';shown=[];return;}
        if(event.key==='ArrowDown'&&shown.length){event.preventDefault();const first=output.querySelector('button[data-ytid]:not(:disabled)');if(first)first.focus();}
      });
      output.addEventListener('keydown',function(event){
        if(!['ArrowDown','ArrowUp','Escape'].includes(event.key))return;
        event.preventDefault();
        if(event.key==='Escape'){input.focus();return;}
        const buttons=Array.from(output.querySelectorAll('button[data-ytid]:not(:disabled)'));
        const idx=buttons.indexOf(document.activeElement);
        const next=buttons[idx+(event.key==='ArrowDown'?1:-1)];
        if(next)next.focus();else input.focus();
      });
    }
    wireSearch('host-search-form','host-search-input','host-search-results','hostReserveSong',true);
    wireSearch('search-form','search-input','search-results','queueSong',false);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
