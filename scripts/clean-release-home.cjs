#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const file = path.join(__dirname, '../public/index.html');
let html = fs.readFileSync(file, 'utf8');
const original = html;
function removeOnce(re, label) {
  const matches = [...html.matchAll(new RegExp(re.source, 'g' + (re.flags.includes('i') ? 'i' : '') + (re.flags.includes('s') ? 's' : ''))];
  assert.equal(matches.length, 1, `${label}: expected exactly one occurrence, found ${matches.length}`);
  html = html.replace(re, '');
}
removeOnce(/\s*<button id="nav-moments"[^>]*>.*?<\/button>/s, 'Moments navigation');
// This row is one line containing three nested cards. The former non-greedy
// pattern stopped at the second closing div and left the Moments card behind.
removeOnce(/^\s*<div class="features">[^\r\n]*<\/div>\s*\r?\n/m, 'old feature cards');
removeOnce(/\s*<button type="button" class="btn wide" onclick="goHome\('moments'\)">.*?<\/button>/s, 'Moments homepage button');
removeOnce(/\s*<li>Share a photo and caption under <b>Barkada Moments<\/b>.*?<\/li>/s, 'Moments tutorial');
removeOnce(/\s*<main id="moments-page" class="page">[\s\S]*?<\/main>/, 'Moments page');
removeOnce(/\s*<p><b>Barkada Moments:<\/b> Photos and captions.*?<\/p>/s, 'Moments privacy');
removeOnce(/\s*<p><b>Barkada Moments:<\/b> Only share photos.*?<\/p>/s, 'Moments terms');
assert(!/Barkada Moments|id="moments-page"|id="nav-moments"|goHome\('moments'\)/.test(html), 'Moments source references remain');
for (const id of ['stage','host-view','mobile-view','host-search-ad','joiner-search-ad','footer-native-ad-slot','home-top','home-top-box','start-singing']) {
  assert(html.includes(`id="${id}"`), `protected element missing: ${id}`);
}
assert(html.includes('/home.js?v=7'), 'homepage script mount changed');
assert(html.includes('https://<scrubbed-url-domain>'), 'canonical URL missing');
assert(html.length < original.length, 'no cleanup occurred');
fs.writeFileSync(file, html);
console.log(`Cleaned ${file}: ${original.length - html.length} characters removed; protected elements preserved`);
