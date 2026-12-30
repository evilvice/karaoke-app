'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createMomentsStore}=require('../lib/moments-upstash');
const {WEEK_MS}=require('../lib/moments-policy');
function setup(){let clock=1000000;const db=new Map();const command=async ([op,key,value,opt,seconds])=>{if(op==='GET'){const e=db.get(key);if(!e)return null;if(e.until!==null&&clock>=e.until){db.delete(key);return null}return e.value}if(op==='SET'){db.set(key,{value,until:opt==='EX'?clock+Number(seconds)*1000:null});return 'OK'}if(op==='DEL')return db.delete(key)?1:0;throw Error('Unexpected command')};return {store:createMomentsStore({command,now:()=>clock}),advance:ms=>clock+=ms,db};}
const jpeg=()=>Buffer.concat([Buffer.from([255,216]),Buffer.alloc(80,42),Buffer.from([255,217])]).toString('base64');
const payload=()=>({data:jpeg(),caption:'Birthday',shoutout:'Hello',consent:true});
test('V2 submission is public immediately and expires seven days after upload',async()=>{const s=setup(),{id}=await s.store.submit(payload());assert.equal((await s.store.list({publicOnly:true})).length,1);s.advance(WEEK_MS+1000);assert.equal((await s.store.list({publicOnly:true})).length,0);assert.equal(await s.store.read(id),null)});
test('V2 no longer requires approval',async()=>{const s=setup(),{id}=await s.store.submit(payload());const item=await s.store.read(id);assert.equal(item.ok,true);assert.equal(item.approvedAt,null)});
test('V2 deletion removes photo and index',async()=>{const s=setup(),a=await s.store.submit(payload()),b=await s.store.submit(payload());assert.equal(await s.store.deleteId(a.id),true);assert.equal(await s.store.deleteId(b.id),true);assert.deepEqual(await s.store.list(),[])});
test('V2 rejects missing consent',async()=>{const s=setup();await assert.rejects(s.store.submit({...payload(),consent:false}),/Invalid/)});
test('V2 rejects non-JPEG data rather than storing corrupt images',async()=>{const s=setup();await assert.rejects(s.store.submit({...payload(),data:'A'.repeat(500)}),/Invalid/)});
