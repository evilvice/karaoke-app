// Run: node --test tests/moments-regression.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const home = fs.readFileSync(path.join(root, 'public/home.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const admin = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');

test('existing home advertising integration is preserved', () => {
  assert.match(home, /\.home-ad/);
  assert.match(home, /loadAds\(\)/);
  assert.match(home, /59024e7268d4a5f7f7fa204a4dbc13a8/);
});
test('Moments keeps submission and consent', () => {
  assert.ok(home.includes("fetch('/api/moments'"));
  assert.ok(home.includes('m-ok'));
  assert.ok(home.includes('after approval'));
});
test('image editing and background-removal fallback remain', () => {
  assert.ok(home.includes('SelfieSegmentation'));
  assert.ok(home.includes('Could not remove the background'));
  assert.ok(home.includes('m-preview'));
});
test('existing backend and admin page remain present', () => {
  assert.ok(server.length > 0);
  assert.ok(admin.length > 0);
});