'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createMomentsStore}=require('../lib/moments-upstash');
const {WEEK_MS}=require('../lib/moments-policy');
const fs=require('node:fs');
function fixture(){const b=Buffer.concat([Buffer.from([255,216]),Buffer.alloc(80,42),Buffer.from([255,217])]);return 'data:image/jpeg;base64,'+b.toString('base64');}
function setup(){let time=1700000000000;const db=new Map();let fail=false;const command=async args=>{if(fail)throw Error('Redis offline');const [verb,key,...rest]=args;switch(verb){case 'GET':return db.get(key)||null;case 'SET':db.set(key,rest[0]);return 'OK';case 'DEL':return db.delete(key)?1:0;default:throw Error('unexpected '+verb)}};return {store:createMomentsStore({command,now:()=>time}),db,clock(ms){time+=ms},fail(on){fail=on}};}
const payload=()=>({data:fixture(),caption:'Birthday',shoutout:'S'.repeat(150),consent:true});
test('JPEG data URI is accepted and stored as raw JPEG base64',async()=>{const x=setup(),r=await x.store.submit(payload()),item=await x.store.read(r.id);assert.equal(r.ok,true);assert.ok(!item.data.startsWith('data:'));assert.equal(Buffer.from(item.data,'base64')[0],255)});
test('new uploads are public without approval',async()=>{const x=setup(),r=await x.store.submit(payload());assert.equal(r.public,true);assert.equal((await x.store.list({publicOnly:true}))[0].id,r.id)});
test('shoutout is limited to 150 characters at storage boundary',async()=>{const x=setup(),p=payload();p.shoutout+='extra';const r=await x.store.submit(p);assert.equal((await x.store.read(r.id)).shoutout.length,150)});
test('consent is mandatory',async()=>{const x=setup(),p=payload();p.consent=false;await assert.rejects(x.store.submit(p),/Invalid/);assert.equal((await x.store.list()).length,0)});
test('malformed base64 and non-JPEG are rejected',async()=>{const x=setup();for(const data of ['bad','data:image/png;base64,'+fixture().split(',')[1],Buffer.alloc(100).toString('base64')])await assert.rejects(x.store.submit({...payload(),data}),/Invalid/);assert.equal((await x.store.list()).length,0)});
test('oldest-first list ordering uses submittedAt',async()=>{const x=setup();const first=await x.store.submit(payload());x.clock(2000);const second=await x.store.submit(payload());assert.deepEqual((await x.store.list()).map(v=>v.id),[first.id,second.id])});
test('100 active photo capacity rejects 101st',async()=>{const x=setup();for(let i=0;i<100;i++)await x.store.submit(payload());assert.equal((await x.store.list()).length,100);await assert.rejects(x.store.submit(payload()),/full/)});
test('seven-day expiration removes record from public list',async()=>{const x=setup(),r=await x.store.submit(payload());x.clock(WEEK_MS);assert.equal((await x.store.list({publicOnly:true})).length,0);assert.equal(await x.store.read(r.id),null)});
test('delete removes record and index entry',async()=>{const x=setup(),r=await x.store.submit(payload());assert.equal(await x.store.deleteId(r.id),true);assert.equal(await x.store.read(r.id),null);assert.equal((await x.store.list()).length,0)});
test('only ten photos can be featured',async()=>{const x=setup(),ids=[];for(let i=0;i<11;i++)ids.push((await x.store.submit(payload())).id);for(const id of ids.slice(0,10))assert.equal((await x.store.featureId(id,true)).featured,true);await assert.rejects(x.store.featureId(ids[10],true),/full/);await x.store.featureId(ids[0],false);assert.equal((await x.store.featureId(ids[10],true)).featured,true)});
test('Redis failure does not report successful upload',async()=>{const x=setup();x.fail(true);await assert.rejects(x.store.submit(payload()),/offline/)});
test('editor source includes P0 UI contracts',()=>{const html=fs.readFileSync('public/moments-wall.html','utf8'),js=fs.readFileSync('public/moments-wall.js','utf8');for(const token of ['maxlength="150"','id="previousPage"','id="nextPage"'])assert.ok(html.includes(token));assert.ok(js.includes("$('shout').value.slice(0,150)"));assert.ok(js.includes('galleryItems.slice(galleryPage*10,(galleryPage+1)*10)'));assert.ok(js.includes('Number(a.submittedAt)'));assert.ok(!html.includes('admin approval'))});
