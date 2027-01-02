const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const file = path.join(__dirname, '..', 'server.js');
const original = fs.readFileSync(file, 'utf8');
const start = '// Barkada Moments: shared photos, admin-approved, deleted after 7 days';
const end = "app.get('/robots.txt', (req, res) => {";
assert.equal(original.split(start).length, 2, 'Expected exactly one legacy Moments start marker');
assert.equal(original.split(end).length, 2, 'Expected exactly one robots.txt route marker');
const begin = original.indexOf(start);
const finish = original.indexOf(end);
assert(begin >= 0 && finish > begin, 'Moments block must precede SEO routes');
const block = original.slice(begin, finish);
for (const route of ["app.post('/api/moments'", "app.get('/api/moments'", "app.get('/api/moments/:id'", "app.get('/api/admin/moments'", "app.post('/api/admin/moments/:id'", "app.delete('/api/admin/moments/:id'"]) {
  assert(block.includes(route), `Missing expected legacy route: ${route}`);
}
for (const protectedRoute of ["app.get('/api/home'", "app.post('/api/admin/slides'", "app.get('/api/search'", "app.get('/health'"]) {
  assert(original.includes(protectedRoute), `Missing protected route before cleanup: ${protectedRoute}`);
  assert(!block.includes(protectedRoute), `Refusing to remove protected route: ${protectedRoute}`);
}
const updated = original.slice(0, begin) + '// Legacy Barkada Moments API removed from the clean karaoke release.\n// Existing photo records are intentionally untouched.\n\n' + original.slice(finish);
assert(!/app\.(?:get|post|delete|put|patch)\(['"]\/api\/(?:admin\/)?moments(?:\/|['"])/.test(updated), 'Moments route remains');
assert(updated.includes("app.get('/robots.txt'") && updated.includes("app.get('/sitemap.xml'"), 'SEO route missing');
fs.writeFileSync(file, updated);
console.log('Removed legacy Moments routes and helpers from server.js; preserved karaoke, slideshow, SEO and existing stored data.');
