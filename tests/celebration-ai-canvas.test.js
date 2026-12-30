'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('AI endpoint remains opt-in and key stays on server',()=>{
 const route=read('lib/celebration-ai-route.js');
 assert.match(route,/BARKADA_AI_ENABLED/);
 assert.match(route,/OPENAI_API_KEY/);
 assert.doesNotMatch(read('public/celebration-ai-editor.js'),/OPENAI_API_KEY/);
});
test('confirmation supplies selected occasion, not typed search',()=>{
 const search=read('public/staging-critical-ui.js');
 const editor=read('public/celebration-ai-editor.js');
 assert.match(search,/sb:occasion-confirmed/);
 assert.match(search,/name:selected\.name/);
 assert.match(editor,/e\.detail\.name/);
 assert.match(editor,/requestRevision!==revision/);
});
test('generated background enters existing canvas before photo and watermark',()=>{
 const home=read('public/home.js');
 const editor=read('public/celebration-ai-editor.js');
 assert.match(editor,/sb:ai-background-ready/);
 assert.match(home,/addEventListener\('sb:ai-background-ready'/);
 const background=home.indexOf('g.drawImage(aiBackground');
 const portrait=home.indexOf('g.drawImage(bmp,');
 const watermark=home.indexOf("g.fillText('singbarkada.online'");
 assert.ok(background>=0 && background<portrait && portrait<watermark);
 assert.match(home,/canvas\.toDataURL\('image\/jpeg'/);
 assert.match(home,/sb:occasion-reset/);
});
test('ad placement and karaoke are not touched by AI canvas patch',()=>{
 const installer=read('scripts/wire-ai-canvas.js');
 assert.match(installer,/const path='public\/home.js'/);
 assert.doesNotMatch(installer,/server\.js|public\/app\.js|public\/admin\.html/);
});
