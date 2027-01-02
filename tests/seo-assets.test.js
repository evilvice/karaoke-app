'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('public/index.html', 'utf8');
const robots = fs.readFileSync('public/robots.txt', 'utf8');
const sitemap = fs.readFileSync('public/sitemap.xml', 'utf8');

test('homepage targets karaoke search intent with crawlable metadata and content', () => {
  assert.match(html, /<title>Free Online Karaoke with Friends \| SingBarkada<\/title>/);
  assert.match(html, /name="description" content="[^"]*free online karaoke[^"]*QR code or room code/i);
  assert.match(html, /<link rel="canonical" href="https:\/\/singbarkada\.online\/"/);
  assert.match(html, /name="robots" content="index, follow/);
  assert.match(html, /<h1>Free Online Karaoke &amp; Videoke with Friends<\/h1>/);
  assert.match(html, /Sing karaoke online in your browser/);
  assert.match(html, /online videoke for your barkada/);
  assert.match(html, /Can I sing karaoke online with friends\?/);
  assert.match(html, /application\/ld\+json/);
});

test('robots and sitemap advertise only the canonical public homepage', () => {
  assert.match(robots, /^User-agent: \*\nAllow: \/\n/m);
  assert.match(robots, /Sitemap: https:\/\/singbarkada\.online\/sitemap\.xml/);
  assert.match(sitemap, /<loc>https:\/\/singbarkada\.online\/<\/loc>/);
  assert.doesNotMatch(sitemap, /admin|api|feature\/barkada/i);
});
