#!/usr/bin/env node
// Safe Upstash REST snapshot for explicitly scoped photo keys. Node 20+.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
const [action, file, ...flags] = process.argv.slice(2);
const apply = flags.includes('--apply');
const prefix = process.env.PHOTO_BACKUP_KEY_PREFIX;
const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
const sourceId = process.env.PHOTO_BACKUP_SOURCE_ID;
function fail(msg){console.error(msg);process.exit(1);}
if (!['backup','verify','restore'].includes(action) || !file) fail('Usage: node scripts/photo-backup-restore.mjs backup|verify|restore snapshot.json [--apply]');
if (!prefix || prefix.length < 4 || /[*?\[\]]/.test(prefix)) fail('Set PHOTO_BACKUP_KEY_PREFIX to the exact photo namespace prefix (no wildcards, min 4 chars).');
if (!sourceId) fail('Set PHOTO_BACKUP_SOURCE_ID to a stable identifier for this Upstash database.');
if (action !== 'verify' && (!url || !token || !/^https:\/\//.test(url))) fail('Set valid UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.');
async function cmd(...args){const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args)});if(!r.ok)throw Error('Upstash HTTP '+r.status);const j=await r.json();if(j.error)throw Error(j.error);return j.result;}
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
async function readSnapshot(){const snap=JSON.parse(await fs.readFile(file,'utf8'));if(snap.format!==1||snap.prefix!==prefix||!Array.isArray(snap.records)||!snap.sourceId)fail('Invalid snapshot metadata');const seen=new Set();for(const rec of snap.records){if(typeof rec.key!=='string'||!rec.key.startsWith(prefix)||seen.has(rec.key)||typeof rec.value!=='string'||!Number.isInteger(rec.ttlMs)||rec.ttlMs<0)fail('Invalid, duplicate or out-of-scope record');seen.add(rec.key);}if(hash({format:snap.format,prefix:snap.prefix,sourceId:snap.sourceId,records:snap.records})!==snap.sha256)fail('Snapshot checksum mismatch');return snap;}
if(action==='backup'){
 if(!apply)fail('Backup reads live keys: add --apply after verifying the prefix.');
 const records=[];const seen=new Set();let cursor='0';do{const scan=await cmd('SCAN',cursor,'MATCH',prefix+'*','COUNT','100');if(!Array.isArray(scan)||!Array.isArray(scan[1]))throw Error('Unexpected SCAN result');cursor=String(scan[0]);for(const key of scan[1]){if(!key.startsWith(prefix)||seen.has(key))continue;seen.add(key);const type=await cmd('TYPE',key);if(type!=='string')throw Error('Non-string key '+key+'; aborting to avoid incomplete backup');const value=await cmd('GET',key);if(value===null)continue;const ttl=Number(await cmd('PTTL',key));if(ttl===-2)continue;if(!Number.isInteger(ttl)||ttl< -1)throw Error('Bad TTL for '+key);records.push({key,value:String(value),ttlMs:ttl===-1?0:ttl});}}while(cursor!=='0');
 records.sort((a,b)=>a.key.localeCompare(b.key));const core={format:1,prefix,sourceId,records};const snap={...core,sha256:hash(core),createdAt:new Date().toISOString()};await fs.writeFile(file,JSON.stringify(snap,null,2),{flag:'wx',mode:0o600});console.log('Backed up '+records.length+' keys; verify the image data and count before migration.');
}else if(action==='verify'){const s=await readSnapshot();console.log('Checksum valid; '+s.records.length+' keys; source '+s.sourceId);}
else{const s=await readSnapshot();if(s.sourceId===sourceId)fail('Refusing restore to same database ID; use an isolated destination first.');if(!apply){console.log('DRY RUN: would restore '+s.records.length+' keys with SET NX; add --apply to execute.');process.exit(0);}let restored=0,skipped=0;for(const r of s.records){const args=['SET',r.key,r.value,'NX'];if(r.ttlMs>0)args.push('PX',String(r.ttlMs));const result=await cmd(...args);if(result==='OK')restored++;else skipped++;}console.log('Restored '+restored+'; existing keys skipped '+skipped+'. Verify content and counts independently.');}
