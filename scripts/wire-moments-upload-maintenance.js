'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const target = path.resolve(__dirname, '..', 'server.js');
const source = fs.readFileSync(target, 'utf8');
const marker = '// BEGIN MOMENTS UPLOAD MAINTENANCE GUARD';
const anchor = '// BEGIN BARKADA MOMENTS ROUTER MOUNT';
if (source.includes(marker)) { console.log('Upload guard already mounted'); process.exit(0); }
if (source.split(anchor).length !== 2 || !source.includes("app.post('/api/moments'")) throw Error('Unexpected server structure: refusing edit');
const guard = `${marker}
// Applied before V2 and legacy photo routes; karaoke and advertisements unaffected.
const { createUploadMaintenanceGuard } = require('./lib/moments-upload-maintenance');
app.use(createUploadMaintenanceGuard(async (args) => {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) throw Error('Upstash unavailable');
  const response = await fetch(UPSTASH_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + UPSTASH_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  });
  if (!response.ok) throw Error('Upstash HTTP ' + response.status);
  const body = await response.json();
  if (body.error) throw Error('Upstash command error');
  return body.result;
}));
// END MOMENTS UPLOAD MAINTENANCE GUARD

`;
const updated = source.replace(anchor, guard + anchor);
const temporary = target + '.guard-check.tmp.js';
try {
  fs.writeFileSync(temporary, updated);
  const checked = spawnSync(process.execPath, ['--check', temporary], { encoding: 'utf8' });
  if (checked.status !== 0) throw Error('server.js syntax invalid: ' + checked.stderr);
  fs.renameSync(temporary, target);
  console.log('Mounted upload guard before both photo implementations');
} finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
