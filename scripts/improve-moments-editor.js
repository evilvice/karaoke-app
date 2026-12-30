// Idempotent, narrowly scoped editor patch. Fails rather than overwriting unexpected code.
const fs = require('node:fs');
const path = require('node:path');
const home = path.join(__dirname, '../public/home.js');
const index = path.join(__dirname, '../public/index.html');
let js = fs.readFileSync(home, 'utf8');
let html = fs.readFileSync(index, 'utf8');
const marker = '// Moments cutout refinement v1';
if (!js.includes(marker)) {
  const old = "        var input = document.createElement('canvas'), k = Math.min(1, 800 / Math.max(source.width, source.height));";
  const replacement = "        // Moments cutout refinement v1: larger segmentation input for cleaner boundaries.\n        var input = document.createElement('canvas'), k = Math.min(1, 1280 / Math.max(source.width, source.height));";
  if (!js.includes(old)) throw Error('Expected segmentation input not found');
  js = js.replace(old, replacement);
  const oldMask = "      g.drawImage(result.segmentationMask, 0, 0, c.width, c.height);\n      g.globalCompositeOperation = 'source-in';\n      g.drawImage(result.image, 0, 0);";
  const newMask = "      // Refine only the alpha edge; keep original RGB pixels unblurred.\n      var mask = document.createElement('canvas'); mask.width = c.width; mask.height = c.height;\n      var mg = mask.getContext('2d');\n      mg.filter = 'blur(1.2px)';\n      mg.drawImage(result.segmentationMask, 0, 0, c.width, c.height);\n      g.drawImage(result.image, 0, 0, c.width, c.height);\n      g.globalCompositeOperation = 'destination-in';\n      g.drawImage(mask, 0, 0);\n      g.globalCompositeOperation = 'source-over';";
  if (!js.includes(oldMask)) throw Error('Expected mask composition not found');
  js = js.replace(oldMask, newMask);
  const oldTitle = "    g.strokeText(t[0], 400, 66); g.fillText(t[0], 400, 66);";
  const newTitle = oldTitle + "\n    // Brand the exported canvas itself, not just the HTML preview.\n    g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(0, 757, 800, 43);\n    g.font = 'bold 25px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff';\n    g.fillText('singbarkada.online', 400, 785);";
  if (!js.includes(oldTitle)) throw Error('Expected title draw not found');
  js = js.replace(oldTitle, newTitle);
  if (!html.includes('/home.js?v=11')) throw Error('Expected home.js cache reference not found');
  html = html.replace('/home.js?v=11', '/home.js?v=12');
  fs.writeFileSync(home, js); fs.writeFileSync(index, html);
}
console.log('Moments editor refinement verified');
