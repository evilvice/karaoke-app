'use strict';
const fs=require('node:fs');
const file='public/index.html';let html=fs.readFileSync(file,'utf8');
const marker='<script src="/fiesta-home-bootstrap.js?v=1" defer></script>';
if(html.includes(marker)){console.log('Homepage integration already wired');process.exit(0)}
for(const token of ['id="menu-btn"','id="nav-drawer"','id="stage"','id="host-search-form"','id="search-form"','id="host-search-ad"','id="joiner-search-ad"','id="footer-native-ad-slot"','function openLargeQrModal()','function closeLargeQrModal()']){
 if(!html.includes(token))throw Error('Refusing to modify homepage: missing '+token);
}
const anchor='<script src="/home.js?v=7"></script>';
if(!html.includes(anchor))throw Error('Homepage script anchor missing');
html=html.replace(anchor,anchor+'\n  '+marker);
fs.writeFileSync(file,html);
console.log('Integrated progressive homepage script; karaoke and ad handlers unchanged');