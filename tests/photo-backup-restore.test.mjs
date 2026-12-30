import test from 'node:test';
import assert from 'node:assert/strict';
import {backup,verify,restore} from '../scripts/photo-backup-restore.mjs';
const week=604800000,t=1800000000000,id=String(t),v2=id+'-0000000000000001';
const photo=JSON.stringify({data:'/9j/2Q==',submittedAt:t,approvedAt:t+100,caption:'Fiesta',shoutout:'Hi',ok:true,featured:true});
const legacyPending=String(t+1),pending=JSON.stringify({data:'/9j/2Q==',submittedAt:t+1,approvedAt:null,ok:false});
function redis(values=[],expires=[],now=()=>t){
  const keys=new Map(values),ttl=new Map(expires),writes=[];
  return {keys,ttl,writes,cmd:async(op,key,value,nx,pxat,deadline)=>{
    const present=keys.has(key)&&(!ttl.has(key)||ttl.get(key)>now());
    if(op==='GET')return present?keys.get(key):null;
    if(op==='EXISTS')return Number(present);
    if(op==='PEXPIRETIME')return present?(ttl.get(key)??-1):-2;
    if(op==='SET'){assert.equal(nx,'NX');if(present)return null;writes.push(key);keys.set(key,value);if(pxat){assert.equal(pxat,'PXAT');ttl.set(key,deadline);}else ttl.delete(key);return 'OK';}
    throw Error('Unexpected command');
  }};
}
const source=()=>redis([
  ['sb:moments',JSON.stringify([id,legacyPending])],['sb:moment:'+id,photo],['sb:moment:'+legacyPending,pending],
  ['sb:moment:v2:index',JSON.stringify([v2])],['sb:moment:v2:photo:'+v2,JSON.stringify({...JSON.parse(photo),id:v2})],
  ['sb:slides',JSON.stringify([id])],['sb:slide:'+id,'/9j/2Q=='],['singbarkada_stats_v3','not photo data']
],[['sb:moment:'+id,t+week+100],['sb:moment:v2:photo:'+v2,t+week-50]]);
const snapshot=()=>backup(source().cmd,'a'.repeat(64),()=>t);
test('read-only snapshot captures all three indexes and exact photo values',async()=>{
  const db=source(),s=await backup(db.cmd,'a'.repeat(64),()=>t);
  assert.deepEqual(verify(s).groups.map(g=>g.records.length),[2,1,1]);
  assert.equal(s.body.groups[0].records[0].value,photo);
  assert.equal(s.body.groups[0].records[1].value,pending);
  assert.deepEqual(db.writes,[]);
  assert.equal(JSON.stringify(s).includes('singbarkada_stats_v3'),false);
});
test('restore dry-run makes no writes; apply preserves values and absolute deadlines',async()=>{
  const s=await snapshot(),now=()=>t+1000,db=redis([],[],now);
  assert.equal((await restore(db.cmd,s,'target',{now})).planned,4);
  assert.deepEqual(db.writes,[]);
  assert.equal((await restore(db.cmd,s,'target',{apply:true,now})).restored,4);
  assert.equal(db.ttl.get('sb:moment:'+id),t+week+100);
  assert.equal(db.ttl.get('sb:moment:v2:photo:'+v2),t+week-50);
  assert.equal(db.ttl.has('sb:moment:'+legacyPending),false);
  assert.equal(db.keys.get('sb:moment:'+id),photo);
});
test('expired photos are not restored or indexed',async()=>{
  const now=()=>t+week+100,db=redis([],[],now);
  const result=await restore(db.cmd,await snapshot(),'target',{apply:true,now});
  assert.equal(result.expired,2);
  assert.deepEqual(JSON.parse(db.keys.get('sb:moments')),[legacyPending]);
  assert.equal(db.keys.get('sb:moment:v2:index'),'[]');
  assert.equal(db.keys.has('sb:moment:'+id),false);
});
test('tampered snapshots, same source, and destination conflicts fail before writing',async()=>{
  const s=await snapshot(),db=redis([['sb:slides','[]']]);
  await assert.rejects(restore(db.cmd,s,s.body.source,{apply:true}),/source endpoint/);
  await assert.rejects(restore(db.cmd,s,'target',{apply:true}),/already has a photo index/);
  s.body.groups[0].records[0].value='tampered';
  assert.throws(()=>verify(s),/checksum/);
  assert.deepEqual(db.writes,[]);
});
test('dangling index fails closed instead of publishing a partial backup',async()=>{
  const db=source();db.keys.delete('sb:moment:'+id);
  await assert.rejects(backup(db.cmd,'a'.repeat(64),()=>t),/missing photo/);
});
