'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('AI endpoint remains opt-in and key stays on server',()=>{
 const route=read('lib/celebration-ai-route.js');
 assert.match(route,/BARKADA_AI_ENABLED/);
 assert.match(route,/OPENAI_API_KEY/);
});
test('public homepage no longer mounts the Moments editor or AI artwork UI',()=>{
 const html=read('public/index.html');
 assert.doesNotMatch(html,/celebration-ai-editor\.js|staging-critical-ui\.js|moments-page/);
 assert.doesNotMatch(read('public/home.js'),/SelfieSegmentation|sb:ai-background-ready|\/api\/moments/);
});
test('ads, thumbnails and karaoke controls remain mounted',()=>{
 const html=read('public/index.html');
 assert.match(html,/class="home-ad"/);
 assert.match(html,/home-polish\.js/);
 assert.match(html,/id="stage"/);
 assert.match(html,/id="fs-btn"/);
});
