/* SingBarkada fiesta search enhancement. Opt-in: FiestaSearch.enhance(inputElement).
   Does not intercept search, change the input value, or move existing ad slots. */
(function () {
  'use strict';
  const style = document.createElement('style');
  style.textContent = `
    .sb-fiesta-wrap{position:relative;isolation:isolate;border-radius:16px;padding:3px;overflow:hidden;background:linear-gradient(110deg,#ff2d95,#ffc247,#00e5ff,#a44aff,#ff2d95);background-size:300% 300%;animation:sb-fiesta-flow 5s linear infinite;box-shadow:0 0 15px #ed39ad66}
    .sb-fiesta-inner{position:relative;border-radius:13px;background:#17142c;overflow:hidden;min-width:0}
    .sb-fiesta-inner input{position:relative;z-index:2;width:100%;box-sizing:border-box;background:transparent!important;border:0!important;box-shadow:none!important;outline-offset:-3px;color:#fff!important}
    .sb-fiesta-inner input::placeholder{color:#e6d5f1;opacity:1}
    .sb-fiesta-notes{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1}
    .sb-fiesta-note{position:absolute;left:var(--x);top:var(--y);font-size:var(--size);color:var(--color);opacity:0;animation:sb-note-fade var(--duration) ease-out forwards;text-shadow:0 0 8px currentColor;user-select:none}
    @keyframes sb-fiesta-flow{0%{background-position:0% 50%}100%{background-position:300% 50%}}
    @keyframes sb-note-fade{0%{opacity:0;transform:translate(0,0) scale(.65)}25%{opacity:.8}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(1.2)}}
    @media(prefers-reduced-motion:reduce){.sb-fiesta-wrap{animation:none}.sb-fiesta-note{animation:none;display:none}}
  `;
  document.head.appendChild(style);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  function enhance(input) {
    if (!(input instanceof HTMLInputElement) || input.dataset.fiestaEnhanced) return;
    input.dataset.fiestaEnhanced = 'true';
    if (!input.getAttribute('placeholder')) input.placeholder = 'Search your song';
    const outer = document.createElement('div'); outer.className = 'sb-fiesta-wrap';
    const inner = document.createElement('div'); inner.className = 'sb-fiesta-inner';
    const notes = document.createElement('div'); notes.className = 'sb-fiesta-notes'; notes.setAttribute('aria-hidden','true');
    input.parentNode.insertBefore(outer,input); outer.appendChild(inner); inner.appendChild(notes); inner.appendChild(input);
    const symbols = ['♪','♫','♬','♩'];
    const colors = ['#ff9ed8','#ffe48a','#8df6ff','#c5a6ff'];
    let timer;
    function spawn() {
      if (!outer.isConnected) { clearInterval(timer); return; }
      if (reduce.matches || document.hidden) return;
      const n = document.createElement('span'); n.className = 'sb-fiesta-note';
      n.textContent = symbols[Math.floor(Math.random()*symbols.length)];
      n.style.setProperty('--x', (8+Math.random()*84)+'%');
      n.style.setProperty('--y', (18+Math.random()*62)+'%');
      n.style.setProperty('--dx', ((Math.random()-.5)*70)+'px');
      n.style.setProperty('--dy', ((Math.random()-.5)*42)+'px');
      n.style.setProperty('--size', (12+Math.random()*12)+'px');
      n.style.setProperty('--color',colors[Math.floor(Math.random()*colors.length)]);
      n.style.setProperty('--duration',(1.5+Math.random()*1.2)+'s');
      notes.appendChild(n); n.addEventListener('animationend',()=>n.remove(),{once:true});
    }
    timer = setInterval(spawn,650);
    spawn();
  }
  window.FiestaSearch = {enhance};
})();