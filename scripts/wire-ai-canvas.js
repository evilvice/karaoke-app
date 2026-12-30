'use strict';
const fs=require('fs');
const path='public/home.js';
let s=fs.readFileSync(path,'utf8');
const patches=[
 ["var chosen = 0, bmp = null, cut = null, segmenter = null, canvas = $('m-preview');", "var chosen = 0, bmp = null, cut = null, segmenter = null, canvas = $('m-preview');\n  var aiBackground = null, aiOccasion = '';\n  document.addEventListener('sb:ai-background-ready', function (event) {\n    var detail = event.detail || {};\n    if (!detail.image || !detail.occasion) return;\n    aiBackground = detail.image; aiOccasion = detail.occasion; draw();\n  });\n  document.addEventListener('sb:occasion-reset', function () { aiBackground = null; aiOccasion = ''; draw(); });"],
 ["var t = templates[chosen], g = canvas.getContext('2d');", "var t = templates[chosen], g = canvas.getContext('2d');"],
 ["g.fillStyle = bg; g.fillRect(0, 0, 800, 800);\n    g.textAlign = 'center';\n    for (var i = 0; i < 26; i++) {", "g.fillStyle = bg; g.fillRect(0, 0, 800, 800);\n    if (aiBackground) {\n      var scale = Math.max(800 / aiBackground.width, 800 / aiBackground.height);\n      var iw = aiBackground.width * scale, ih = aiBackground.height * scale;\n      g.drawImage(aiBackground, (800 - iw) / 2, (800 - ih) / 2, iw, ih);\n    }\n    g.textAlign = 'center';\n    for (var i = 0; !aiBackground && i < 26; i++) {"],
 ["g.strokeText(t[0], 400, 66); g.fillText(t[0], 400, 66);", "g.strokeText(aiBackground ? aiOccasion : t[0], 400, 66); g.fillText(aiBackground ? aiOccasion : t[0], 400, 66);"],
 ["chosen = n; draw();", "chosen = n; aiBackground = null; aiOccasion = ''; draw();"]
];
let changed=false;
for(const [before,after] of patches){if(s.includes(after))continue;if(!s.includes(before))throw Error('Unexpected home.js structure: '+before.slice(0,50));s=s.replace(before,after);changed=true;}
if(changed)fs.writeFileSync(path,s);
console.log(changed?'AI canvas integration installed':'AI canvas integration already installed');
