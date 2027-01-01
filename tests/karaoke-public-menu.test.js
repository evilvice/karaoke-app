const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('public/index.html','utf8');
const menu = fs.readFileSync('public/karaoke-public-menu.js','utf8');
const focus = fs.readFileSync('public/staging-navigation-fix.js','utf8');
test('staging loads public menu script once', () => {
  assert.equal((html.match(/<script src="\/karaoke-public-menu\.js\?v=1" defer><\/script>/g)||[]).length,1);
});
test('unapproved Moments views and links are hidden', () => {
  for(const id of ['#nav-moments','#moments-page','#home-slides']) assert.ok(menu.includes(id));
  assert.ok(focus.includes('body.classList.remove(\'on-moments\')'));
  assert.ok(menu.includes("'#home li,#view-privacy p,#view-terms p'"));
});
test('drawer has right-side full-height borderless layout', () => {
  for(const rule of ['right:0!important','height:100dvh!important','border:0!important','translateX(105%)']) assert.ok(menu.includes(rule),rule);
});
test('menu close, backdrop and accessibility wired', () => {
  for(const text of ['MutationObserver','Close menu','aria-expanded','sb-drawer-backdrop','Escape','window.toggleDrawer(false)']) assert.ok(menu.includes(text),text);
});
test('working stage, ads and search markup preserved', () => {
  for(const id of ['id="stage"','id="host-status-ticker"','id="fs-btn"','id="host-search-form"','id="search-form"','id="host-search-ad"','id="joiner-search-ad"','id="footer-native-ad-slot"']) assert.ok(html.includes(id),id);
});
