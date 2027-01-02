const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('public/index.html','utf8');
const menu = fs.readFileSync('public/karaoke-public-menu.js','utf8');
const focus = fs.readFileSync('public/staging-navigation-fix.js','utf8');
test('staging loads public menu script once', () => {
  assert.equal((html.match(/<script src="\/karaoke-public-menu\.js\?v=[12]" defer><\/script>/g)||[]).length,1);
});
test('homepage assets and legal notices remain visible without Moments UI', () => {
  assert.doesNotMatch(html, /id="nav-moments"|id="moments-page"/);
  assert.doesNotMatch(menu, /#home-slides|#nav-moments|Barkada Moments/);
  assert.ok(html.includes('id="home-slides"'));
  assert.ok(html.includes('id="view-privacy"'));
  assert.ok(focus.includes("body.classList.toggle('on-home'"));
});
test('drawer stays right-side, full-height and borderless', () => {
  for(const rule of ['right:0!important','height:100dvh!important','border:0!important','translateX(105%)']) assert.ok(menu.includes(rule),rule);
});
test('scrim is a drawer sibling and its hit area excludes the panel', () => {
  assert.match(menu,/drawer\.before\(backdrop\)/);
  assert.match(menu,/#sb-drawer-backdrop\s*\{[^}]*inset:0 var\(--sb-menu-width\) 0 0/);
  assert.match(menu,/#nav-drawer\s*\{[^}]*width:var\(--sb-menu-width\)/);
});
test('menu keeps X, backdrop and Escape handlers', () => {
  for(const text of ['MutationObserver','Close menu','aria-expanded','sb-drawer-backdrop','Escape','window.toggleDrawer(false)']) assert.ok(menu.includes(text),text);
});
test('stage, ads and search markup remain present', () => {
  for(const id of ['id="stage"','id="host-status-ticker"','id="fs-btn"','id="host-search-form"','id="search-form"','id="host-search-ad"','id="joiner-search-ad"','id="footer-native-ad-slot"']) assert.ok(html.includes(id),id);
});
