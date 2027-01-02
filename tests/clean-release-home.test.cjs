const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
test('release homepage contains no Barkada Moments frontend references', () => {
  assert.doesNotMatch(html, /Barkada Moments|id="moments-page"|id="nav-moments"|goHome\('moments'\)/);
});
test('karaoke, SEO, and ad anchors remain', () => {
  for (const id of ['stage','host-view','mobile-view','host-search-ad','joiner-search-ad','footer-native-ad-slot','home-top','start-singing']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /https:\/\/singbarkada\.online\//);
  assert.match(html, /\/home\.js\?v=7/);
});
