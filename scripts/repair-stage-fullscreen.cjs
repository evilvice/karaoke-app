const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const htmlPath = 'public/index.html';
const jsPath = 'public/stage-frame-fullscreen.js';
let html = fs.readFileSync(htmlPath, 'utf8');
let js = fs.readFileSync(jsPath, 'utf8');
const mount = /<script\b[^>]*\bsrc=["']\/stage-frame-fullscreen\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>/gi;
const matches = html.match(mount) || [];
assert(matches.length <= 1, 'Multiple fullscreen scripts: refusing to overwrite');
for (const id of ['stage', 'view-stage', 'host-view', 'fs-btn', 'host-status-ticker', 'yt-player-container']) {
  assert(html.includes(`id="${id}"`), `Missing Stage element: ${id}`);
}
function replaceOne(source, before, after) {
  assert.equal(source.split(before).length, 2, `Expected one hook: ${before}`);
  return source.replace(before, () => after);
}
if (!js.includes('sbFrameRevision')) {
  js = replaceOne(js, '  entry.onclick = toggle;', `  entry.onclick = null;
  entry.removeAttribute('onclick');
  entry.dataset.sbFrameRevision = '2';
  entry.addEventListener('click', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    void toggle(event);
  }, { capture: true });`);
  js = replaceOne(js, "const bar = entry.closest('.below-stage-bar');", "const bar = byId('host-status-ticker') || entry.closest('.below-stage-bar');");
  js = replaceOne(js, "    window.addEventListener('popstate', sync);".trimStart(), "window.addEventListener('popstate', sync);");
  js = replaceOne(js, "  const observer = new MutationObserver(updateDisplay);", `  window.addEventListener('orientationchange', sync, { passive: true });
  const observer = new MutationObserver(updateDisplay);`);
}
assert(!js.includes('Start a song to use fullscreen.'), 'Idle fullscreen is still gated');
assert(js.includes('await stage.requestFullscreen()'), 'Fullscreen target is not the Stage');
assert(js.includes("document.addEventListener('fullscreenchange', sync)"), 'Missing fullscreen exit cleanup');
new vm.Script(js, { filename: jsPath });
const tag = '<script src="/stage-frame-fullscreen.js?v=2"></script>';
html = html.replace(mount, '');
assert.equal((html.match(/<\/body\s*>/gi) || []).length, 1);
html = html.replace(/<\/body\s*>/i, `${tag}\n</body>`);
fs.writeFileSync(jsPath, js);
fs.writeFileSync(htmlPath, html);
