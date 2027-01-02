#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.join(__dirname,'../public/index.html');
let html=fs.readFileSync(file,'utf8');
const original=html;
function removeOnce(re,label){const matches=[...html.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];assert.equal(matches.length,1,`${label}: expected exactly one occurrence, found ${matches.length}`);html=html.replace(re,'');}
removeOnce(/\s*<button id="nav-moments"[^>]*>.*?<\/button>/s,'Moments navigation');
removeOnce(/^\s*<div class="features">[^\r\n]*<\/div>\s*\r?\n/m,'old feature cards');
removeOnce(/\s*<button type="button" class="btn wide" onclick="goHome\('moments'\)">.*?<\/button>/s,'Moments homepage button');
removeOnce(/\s*<li>Share a photo and caption under <b>Barkada Moments<\/b>.*?<\/li>/s,'Moments tutorial');
removeOnce(/\s*<main id="moments-page" class="page">[\s\S]*?<\/main>/,'Moments page');
removeOnce(/\s*<p><b>Barkada Moments:<\/b> Photos and captions.*?<\/p>/s,'Moments privacy');
removeOnce(/\s*<p><b>Barkada Moments:<\/b> Only share photos.*?<\/p>/s,'Moments terms');
assert(!/Barkada Moments|id="moments-page"|id="nav-moments"|goHome\('moments'\)/.test(html),'Moments source references remain');
const cards='<section class="sb-feature-carousel" aria-label="Karaoke features"><div class="sb-feature-viewport"><div class="sb-home-features"><article><h2>No app needed</h2><p>Sing karaoke online directly from your browser.</p></article><article><h2>Phone as remote</h2><p>Scan the room QR code, search and reserve songs.</p></article><article><h2>Shared song queue</h2><p>Take turns singing with friends using a shared queue.</p></article></div></div><div class="sb-feature-controls"><button type="button" class="sb-feature-prev" aria-label="Previous feature">&#8249;</button><button type="button" class="sb-feature-next" aria-label="Next feature">&#8250;</button><button type="button" class="sb-feature-dot" aria-label="Feature 1"></button><button type="button" class="sb-feature-dot" aria-label="Feature 2"></button><button type="button" class="sb-feature-dot" aria-label="Feature 3"></button></div></section>';
const marker='<div id="home-slides">';assert.equal(html.split(marker).length,2,'home slides anchor must occur once');html=html.replace(marker,cards+'\n      '+marker);
assert.equal(html.split('</head>').length,2,'head must occur once');html=html.replace('</head>','  <link rel="stylesheet" href="/home-polish.css?v=2" />\n</head>');
assert.equal(html.split('</body>').length,2,'body must occur once');html=html.replace('</body>','  <script src="/home-polish.js?v=2" defer></script>\n</body>');
for(const id of ['stage','host-view','mobile-view','host-search-ad','joiner-search-ad','footer-native-ad-slot','home-top','home-top-box','start-singing'])assert(html.includes(`id="${id}"`),`protected element missing: ${id}`);
assert(html.includes('/home.js?v=7'),'homepage script mount changed');
assert(html.includes(['https:','//singbarkada.online/'].join('')),'canonical URL missing');
assert(html!==original,'no cleanup occurred');
fs.writeFileSync(file,html);
console.log('Updated actual public/index.html: removed Moments UI, mounted carousel and retained protected anchors');
