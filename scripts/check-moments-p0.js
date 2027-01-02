'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('public/moments-wall.html','utf8'),js=fs.readFileSync('public/moments-wall.js','utf8'),store=fs.readFileSync('lib/moments-upstash.js','utf8');
for(const text of ['maxlength="150"','id="previousPage"','id="nextPage"','Share your moment'])assert.ok(html.includes(text),text);
for(const text of ["$('shout').value.slice(0,150)",'galleryItems.slice(galleryPage*10,(galleryPage+1)*10)','Number(a.submittedAt)','Your moment was shared!'])assert.ok(js.includes(text),text);
assert.ok(!html.includes('admin approval'));assert.ok(!js.includes('Submitting for admin approval'));
for(const text of ['normalizeJpeg(data)','WEEK_MS','MAX_MOMENTS','featured).length>=10'])assert.ok(store.includes(text),text);
console.log('P0 source checks passed');
