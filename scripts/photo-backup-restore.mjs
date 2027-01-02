#!/usr/bin/env node
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const WEEK=604800000;
const schemas=[
  ['sb:moments','sb:moment:',/^\d+$/,100],
  ['sb:moment:v2:index','sb:moment:v2:photo:',/^[A-Za-z0-9-]{8,80}$/,100],
  ['sb:slides','sb:slide:',/^\d+$/,8]
];
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const positive=n=>Number.isSafeInteger(n)&&n>0;
const requireThat=(ok,message)=>{if(!ok)throw new Error(message);};
function parseIndex(raw,[index,,pattern,limit]){
  const ids=JSON.parse(raw);
  requireThat(Array.isArray(ids)&&ids.length<=limit&&ids.every(id=>typeof id==='string'&&pattern.test(id))&&new Set(ids).size===ids.length,'Invalid index: '+index);
  return ids;
}
function validatePhoto(raw,id,index){
  const entry=index==='sb:slides'?{data:raw}:JSON.parse(raw);
  requireThat(entry&&typeof entry.data==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(entry.data)&&Buffer.from(entry.data,'base64').length>0,'Invalid photo data: '+index);
  if(index==='sb:moment:v2:index'){
    const start=Number(entry.submittedAt||entry.approvedAt);
    requireThat(entry.id===id&&positive(start)&&positive(start+WEEK),'Invalid V2 photo identity or timestamp');
    return start+WEEK;
  }
  if(index==='sb:moments'&&entry.ok){
    const start=Number(entry.approvedAt||entry.submittedAt||id);
    requireThat(positive(start)&&positive(start+WEEK),'Invalid legacy expiry timestamp');
    return start+WEEK;
  }
  return null;
}
export function verify(snapshot){
  const {body,sha256}=snapshot;
  requireThat(body?.format===2&&/^[a-f0-9]{64}$/.test(body.source)&&positive(body.createdAt)&&Array.isArray(body.groups)&&body.groups.length===schemas.length&&hash(body)===sha256,'Invalid snapshot or checksum (format 2 required)');
  for(const [i,schema] of schemas.entries()){
    const [index]=schema, group=body.groups[i];
    requireThat(group?.index===index&&Array.isArray(group.records),'Invalid schema group');
    requireThat(group.raw===null||typeof group.raw==='string','Invalid index value');
    const ids=group.raw===null?[]:parseIndex(group.raw,schema);
    requireThat(ids.length===group.records.length,'Incomplete snapshot index');
    for(const [j,id] of ids.entries()){
      const r=group.records[j];
      requireThat(r?.id===id&&typeof r.value==='string'&&(r.expiresAt===null||positive(r.expiresAt)),'Invalid photo record');
      const policy=validatePhoto(r.value,id,index);
      requireThat(policy===null||(r.expiresAt!==null&&r.expiresAt<=policy),'Photo expiry would exceed storage policy');
    }
  }
  return body;
}
export async function backup(command,source,now=Date.now){
  const observed=[];
  async function read(key){const value=await command('GET',key);requireThat(value===null||typeof value==='string','Unexpected Redis value');observed.push([key,value]);return value;}
  const groups=[];
  for(const schema of schemas){
    const [index,prefix]=schema, raw=await read(index), records=[];
    if(raw!==null)for(const id of parseIndex(raw,schema)){
      const key=prefix+id,value=await read(key);
      requireThat(value!==null,'Index references a missing photo: '+index);
      const deadline=await command('PEXPIRETIME',key);
      requireThat(deadline===-1||positive(deadline),'Photo changed or expiry unavailable: '+index);
      const policy=validatePhoto(value,id,index);
      const expiresAt=deadline===-1?policy:Math.min(deadline,policy??Infinity);
      records.push({id,value,expiresAt});
    }
    groups.push({index,raw,records});
  }
  for(const [key,value] of observed) requireThat(await command('GET',key)===value,'Photo storage changed during backup; retry with photo writes paused');
  const body={format:2,source,createdAt:now(),groups};
  const snapshot={body,sha256:hash(body)};
  verify(snapshot);
  return snapshot;
}
export async function restore(command,snapshot,destination,{apply=false,now=Date.now}={}){
  const body=verify(snapshot);
  requireThat(body.source!==destination,'Restore to the source endpoint is blocked');
  const plan=[];
  for(const [i,[index,prefix]] of schemas.entries()){
    requireThat(await command('EXISTS',index)===0,'Destination already has a photo index; use an empty isolated database');
    const group=body.groups[i];
    for(const r of group.records) requireThat(await command('EXISTS',prefix+r.id)===0,'Destination already has a matching photo key; no overwrite allowed');
    if(group.raw!==null)plan.push({index,prefix,records:group.records});
  }
  const report={planned:0,expired:0,restored:0};
  const active=r=>r.expiresAt===null||r.expiresAt>now();
  for(const {index,prefix,records} of plan){
    const ids=[];
    for(const r of records){
      if(!active(r)){report.expired++;continue;}
      report.planned++;
      if(!apply)continue;
      const key=prefix+r.id,args=['SET',key,r.value,'NX'];
      if(r.expiresAt!==null)args.push('PXAT',r.expiresAt);
      requireThat(await command(...args)==='OK','Photo write rejected; discard this incomplete isolated restore');
      const value=await command('GET',key);
      if(!active(r)&&value===null){report.expired++;continue;}
      requireThat(value===r.value&&await command('PEXPIRETIME',key)===(r.expiresAt??-1),'Photo read-back failed; discard this incomplete isolated restore');
      if(active(r)){ids.push(r.id);report.restored++;}
    }
    if(apply){
      const value=JSON.stringify(ids.filter(id=>active(records.find(r=>r.id===id))));
      requireThat(await command('SET',index,value,'NX')==='OK'&&await command('GET',index)===value,'Index publish failed; discard this incomplete isolated restore');
    }
  }
  return report;
}
function endpoint(value){
  const u=new URL(value);
  requireThat(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname==='/'&&!u.search&&!u.hash&&u.hostname.endsWith('.upstash.io'),'Use the HTTPS Upstash REST origin from the console');
  return u.origin;
}
function connect(url,token){
  requireThat(typeof token==='string'&&token.trim(),'Missing Redis token');
  return async (...args)=>{
    const r=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args)});
    requireThat(r.ok,'Upstash HTTP '+r.status);
    const data=await r.json();
    requireThat(!data.error&&Object.hasOwn(data,'result'),'Upstash rejected '+args[0]);
    return data.result;
  };
}
async function main(){
  const [action,file,...flags]=process.argv.slice(2);
  const apply=flags[0]==='--apply';
  requireThat(['backup','verify','restore'].includes(action)&&file&&(!flags.length||(action==='restore'&&flags.length===1&&apply)),'Usage: photo-backup-restore.mjs backup|verify|restore FILE [--apply for restore only]');
  if(action==='backup'){
    const url=endpoint(process.env.UPSTASH_REDIS_REST_URL);
    const snapshot=await backup(connect(url,process.env.UPSTASH_REDIS_REST_TOKEN),hash(url));
    await writeFile(file,JSON.stringify(snapshot),{flag:'wx',mode:0o600,flush:true});
    console.log('Verified snapshot groups:',snapshot.body.groups.map(g=>[g.index,g.raw===null?'absent':g.records.length]));
    return;
  }
  const snapshot=JSON.parse(await readFile(file,'utf8'));
  const body=verify(snapshot);
  if(action==='verify'){console.log('Checksum and schema valid. Indexed photos:',body.groups.map(g=>[g.index,g.raw===null?'absent':g.records.length]));return;}
  const url=endpoint(process.env.PHOTO_RESTORE_STAGING_URL);
  requireThat(hash(url)!==body.source,'Restore to the source endpoint is blocked');
  if(apply)requireThat(process.env.PHOTO_RESTORE_CONFIRM_HOST===new URL(url).hostname,'Set PHOTO_RESTORE_CONFIRM_HOST to the isolated staging hostname');
  const report=await restore(connect(url,process.env.PHOTO_RESTORE_STAGING_TOKEN),snapshot,hash(url),{apply});
  console.log(apply?'Staging restore:':'Dry run (no writes):',report);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) main().catch(e=>{console.error('Photo utility failed:',e.message);process.exitCode=1;});
