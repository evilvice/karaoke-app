'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const momentsRouter = fs.readFileSync(path.join(root, 'lib', 'moments-router.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const home = fs.readFileSync(path.join(root, 'public', 'home.js'), 'utf8');

test('100-photo limit is integrated into server', () => {
  assert.match(server, /const MOMENTS_MAX = 100;/);
  assert.match(server, /items\.length >= MOMENTS_MAX/);
});
test('approval-based seven-day retention is present', () => {
  assert.match(server, /const WEEK = 7 \* 24 \* 3600;/);
  assert.match(server, /approvedAt:m\.approvedAt\|\|Date\.now\(\)/);
  assert.match(server, /args\.push\('EX',ttl\)/);
});
test('photo IDs validated and admin operations authenticated', () => {
  assert.match(server, /if \(!\/\^\\d\+\$\/\.test\(String\(id\)\)\) return null;/);
  assert.match(server, /app\.get\('\/api\/admin\/moments',adminLimit,requireAdminAuth/);
  assert.match(server, /app\.delete\('\/api\/admin\/moments\/:id',adminLimit,requireAdminAuth/);
});
test('V2 photo bytes remain private until an admin approval timestamp exists', () => {
  assert.match(momentsRouter, /if\(!isApproved\(item\)\)return res\.sendStatus\(404\)/);
});
test('V2 routes require explicit confirmation that legacy data migration is verified', () => {
  assert.match(server, /process\.env\.BARKADA_MOMENTS_V2_MIGRATION_CONFIRMED === 'true'/);
});
test('original karaoke and public navigation preserved', () => {
  for (const name of ['room:create', 'room:join', 'queue:add', 'player:command', 'party:reaction']) assert.ok(server.includes(name), name);
  for (const id of ['menu-btn', 'nav-drawer', 'host-view', 'mobile-view', 'yt-player-container']) assert.ok(page.includes(id), id);
});
test('advertising hooks remain in place', () => {
  for (const hook of ['host-search-ad', 'joiner-search-ad', 'footer-native-ad-slot']) assert.ok(page.includes(hook), hook);
  assert.ok(home.includes('home-ad'));
});
