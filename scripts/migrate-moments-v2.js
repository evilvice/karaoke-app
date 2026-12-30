'use strict';
// Dry-run by default. To apply: node scripts/migrate-moments-v2.js --apply
// Requires UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.
// Keeps every legacy key intact. Writes a local backup before any V2 mutation.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const LEGACY_INDEX = 'sb:moments';
const NEW_PREFIX = 'sb:moment:v2:';
const NEW_INDEX = NEW_PREFIX + 'index';
const apply = process.argv.includes('--apply');
const url = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
const token = process.env.UPSTASH_REDIS_REST_TOKEN || '';
if (!url || !token) { console.error('Missing Upstash REST credentials'); process.exit(2); }
async function cmd(args) {
  const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!response.ok) throw new Error(`Upstash HTTP ${response.status}`);
  const body = await response.json();
  if (body.error) throw new Error(`Upstash error: ${body.error}`);
  return body.result;
}
function parseIndex(raw, label) {
  if (!raw) return [];
  const result = JSON.parse(raw);
  if (!Array.isArray(result) || result.some(id => !/^[a-zA-Z0-9-]{1,80}$/.test(String(id)))) throw new Error(`Invalid ${label} index`);
  return [...new Set(result.map(String))];
}
function normalizeImage(value) {
  if (typeof value !== 'string') throw new Error('Photo missing image data');
  const data = value.startsWith('data:image/jpeg;base64,') ? value.slice(23) : value;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length % 4 !== 0 || data.length > 95000 || data.length < 100) throw new Error('Invalid image encoding/size');
  const bytes = Buffer.from(data, 'base64');
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217 || bytes.toString('base64') !== data) throw new Error('Not a valid JPEG');
  return data;
}
async function main() {
  const started = Date.now();
  const legacyIds = parseIndex(await cmd(['GET', LEGACY_INDEX]), 'legacy');
  const newIds = parseIndex(await cmd(['GET', NEW_INDEX]), 'V2');
  const newSet = new Set(newIds);
  const snapshot = { capturedAt: new Date(started).toISOString(), legacyIndex: legacyIds, v2Index: newIds, legacy: {}, v2Existing: {} };
  for (const id of legacyIds) snapshot.legacy[id] = await cmd(['GET', 'sb:moment:' + id]);
  for (const id of newIds) snapshot.v2Existing[id] = await cmd(['GET', NEW_PREFIX + 'photo:' + id]);
  const candidates = [], skipped = [], failures = [];
  for (const legacyId of legacyIds) {
    try {
      const raw = snapshot.legacy[legacyId];
      if (!raw) { skipped.push({ id: legacyId, reason: 'missing legacy photo' }); continue; }
      const old = JSON.parse(raw);
      const submittedAt = Number(old.submittedAt || legacyId);
      if (!Number.isSafeInteger(submittedAt) || submittedAt <= 0 || submittedAt > started + 60000) throw Error('Invalid upload timestamp');
      const remainingMs = submittedAt + WEEK_MS - started;
      if (remainingMs <= 0) { skipped.push({ id: legacyId, reason: 'expired under upload-based 7-day policy' }); continue; }
      const data = normalizeImage(old.data);
      const id = `legacy-${legacyId}`;
      if (newSet.has(id)) {
        const existing = snapshot.v2Existing[id] && JSON.parse(snapshot.v2Existing[id]);
        if (!existing || existing.legacyId !== legacyId || existing.data !== data) throw Error('V2 ID collision or differing migrated image');
        skipped.push({ id: legacyId, reason: 'already migrated' }); continue;
      }
      const item = { id, legacyId, data, caption: String(old.caption || '').slice(0,100), shoutout: String(old.shoutout || '').slice(0,150), ok: true, featured: false, submittedAt, approvedAt: old.approvedAt || null };
      candidates.push({ id, item, ttl: Math.max(1, Math.ceil(remainingMs / 1000)) });
    } catch (err) { failures.push({ id: legacyId, error: err.message }); }
  }
  console.log(JSON.stringify({ mode: apply ? 'APPLY' : 'DRY RUN', legacy: legacyIds.length, v2: newIds.length, candidates: candidates.length, skipped, failures }, null, 2));
  if (failures.length) throw Error('Migration blocked: inspect invalid legacy records');
  if (newIds.length + candidates.length > 100) throw Error('Migration blocked: V2 would exceed 100-photo limit');
  if (!apply) { console.log('No changes made. Run with --apply after reviewing.'); return; }
  const backupDir = path.join(process.cwd(), 'moments-migration-backups');
  fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  const backupFile = path.join(backupDir, `moments-backup-${started}-${crypto.randomBytes(4).toString('hex')}.json`);
  fs.writeFileSync(backupFile, JSON.stringify(snapshot), { flag: 'wx', mode: 0o600 });
  console.log('Local backup created:', backupFile, '(contains private photo data; do not commit)');
  const nextIds = [...newIds];
  for (const { id, item, ttl } of candidates) {
    const key = NEW_PREFIX + 'photo:' + id;
    // NX ensures we never overwrite a concurrent record.
    const inserted = await cmd(['SET', key, JSON.stringify(item), 'EX', ttl, 'NX']);
    if (inserted !== 'OK') throw Error(`V2 key already exists: ${id}; stopped without modifying legacy keys`);
    const verify = await cmd(['GET', key]);
    if (!verify || JSON.parse(verify).legacyId !== item.legacyId) throw Error(`Verification failed for ${id}`);
    nextIds.push(id);
    // Persist the index after each verified record so a failed run can resume.
    await cmd(['SET', NEW_INDEX, JSON.stringify(nextIds)]);
    console.log('Migrated', id);
  }
  console.log(`Completed: ${candidates.length} migrated. Legacy records untouched.`);
}
main().catch(err => { console.error('Migration stopped:', err.message); process.exitCode = 1; });
