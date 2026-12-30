'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const target=path.join(__dirname,'..','public','index.html');
let html=fs.readFileSync(target,'utf8');
const tag='<script src="/staging-navigation-fix.js?v=1" defer></script>';
if(!html.includes(tag)){
 const anchor='<script src="/fiesta-home-bootstrap.js?v=1" defer></script>';
 if(html.split(anchor).length!==2)throw Error('Unexpected HTML anchor; no edit applied');
 html=html.replace(anchor,anchor+'\n  '+tag);
 fs.writeFileSync(target,html);
}
const js=path.join(__dirname,'..','public','staging-navigation-fix.js');
const result=cp.spawnSync(process.execPath,['--check',js],{encoding:'utf8'});
if(result.status!==0)throw Error(result.stderr);
if(!html.includes(tag))throw Error('Navigation script not mounted');
for(const id of ['nav-moments','nav-home','view-stage','moments-page','host-search-ad','joiner-search-ad','footer-native-ad-slot'])if(!html.includes(id))throw Error('Missing existing UI contract: '+id);
console.log('Navigation script mounted; karaoke and ad hooks retained.');
