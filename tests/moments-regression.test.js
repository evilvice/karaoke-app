// Run: node --test tests/moments-regression.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const home = fs.readFileSync(path.join(root, 'public/home.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const admin = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');

test('existing home advertising integration is preserved', () => {
  assert.match(home, /\.home-ad/);
  assert.match(home, /loadAds\(\)/);
  assert.match(home, /59024e7268d4a5f7f7fa204a4dbc13a8/);
});
test('public homepage no longer mounts the Moments gallery or photo editor', () => {
  assert.doesNotMatch(index, /moments-page|nav-moments|moments-integration\.js|moments-wall\.js|celebration-ai-editor\.js/);
  assert.doesNotMatch(home, /\/api\/moments|SelfieSegmentation|m-preview/);
  for (const asset of ['moments-wall.html', 'moments-wall.js', 'moments-preview.html', 'moments-integration.js', 'moments-gallery-pagination.js']) {
    assert.equal(fs.existsSync(path.join(root, 'public', asset)), false, `${asset} should not be shipped`);
  }
  assert.match(admin, /admin-photo-manager\.js/);
});
test('existing backend and admin page remain present', () => {
  assert.ok(server.length > 0);
  assert.ok(admin.length > 0);
});