'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {convertLegacyRecord}=require('../scripts/migrate-moments-v2');
const {WEEK_MS}=require('../lib/moments-policy');

const image=Buffer.concat([Buffer.from([255,216]),Buffer.alloc(80,42),Buffer.from([255,217])]).toString('base64');

test('migration preserves pending status and does not add an expiry',()=>{
 const started=1700000000000;
 const result=convertLegacyRecord({data:image,submittedAt:started-30*WEEK_MS,ok:false,approvedAt:null,featured:true},'100',started);
 assert.equal(result.item.ok,false);
 assert.equal(result.item.approvedAt,null);
 assert.equal(result.item.featured,false);
 assert.equal(result.ttl,null);
});

test('migration retains approved photos until seven days after approval',()=>{
 const started=1700000000000,approvedAt=started-2*24*60*60*1000;
 const result=convertLegacyRecord({data:image,submittedAt:started-30*WEEK_MS,approvedAt,ok:true,featured:true},'100',started);
 assert.equal(result.item.ok,true);
 assert.equal(result.item.approvedAt,approvedAt);
 assert.equal(result.item.featured,true);
 assert.equal(result.ttl,Math.ceil((approvedAt+WEEK_MS-started)/1000));
});

test('migration skips approved photos whose approval retention has elapsed',()=>{
 const started=1700000000000;
 const result=convertLegacyRecord({data:image,submittedAt:started-20*WEEK_MS,approvedAt:started-WEEK_MS,ok:true},'100',started);
 assert.deepEqual(result,{expired:true});
});
