'use strict';
const crypto=require('node:crypto');
const {MAX_MOMENTS,WEEK_MS}=require('./moments-policy');
function isApproved(item){const approvedAt=Number(item&&item.approvedAt);return !!item&&item.ok===true&&Number.isSafeInteger(approvedAt)&&approvedAt>0;}
function createMomentsStore({command,now=Date.now,prefix='sb:moment:v2:'}){
 if(typeof command!=='function')throw new TypeError('command is required');
 const indexKey=prefix+'index',photoKey=id=>prefix+'photo:'+id;
 let pending=Promise.resolve();
 function exclusive(fn){const next=pending.then(fn,fn);pending=next.catch(()=>{});return next;}
 async function readIndex(){const raw=await command(['GET',indexKey]);if(!raw)return [];const ids=JSON.parse(raw);if(!Array.isArray(ids))throw Error('Invalid Moments index');return [...new Set(ids.filter(id=>typeof id==='string'&&/^[a-zA-Z0-9-]{8,80}$/.test(id)))];}
 async function writeIndex(ids){await command(['SET',indexKey,JSON.stringify(ids)]);}
 async function read(id){if(typeof id!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(id))return null;const raw=await command(['GET',photoKey(id)]);return raw?JSON.parse(raw):null;}
 function expired(item){const start=isApproved(item)?Number(item.approvedAt):0;return !!start&&now()-start>=WEEK_MS;}
 async function prune(){const ids=await readIndex(),kept=[],items=[];for(const id of ids){const item=await read(id);if(!item)continue;if(expired(item)){await command(['DEL',photoKey(id)]);continue;}kept.push(id);items.push(item);}if(kept.length!==ids.length)await writeIndex(kept);return items;}
 // Existing browser uploads send data:image/jpeg;base64,...; storage uses raw base64.
 // Reject other MIME types and malformed base64 instead of silently storing bad images.
 function normalizeJpeg(data){
  if(typeof data!=='string')throw Error('Invalid photo or consent');
  const raw=data.startsWith('data:image/jpeg;base64,')?data.slice('data:image/jpeg;base64,'.length):data;
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)||raw.length<100||raw.length>95000||raw.length%4!==0)throw Error('Invalid photo or consent');
  const bytes=Buffer.from(raw,'base64');
  if(bytes.length<4||bytes[0]!==0xff||bytes[1]!==0xd8||bytes[bytes.length-2]!==0xff||bytes[bytes.length-1]!==0xd9||bytes.toString('base64')!==raw)throw Error('Invalid JPEG photo');
  return raw;
 }
 async function submit({data,caption='',shoutout='',consent}){return exclusive(async()=>{
  if(consent!==true)throw Error('Invalid photo or consent');
  const jpeg=normalizeJpeg(data);
  const records=await prune();if(records.length>=MAX_MOMENTS)throw Error('Moments wall is full (100 photos).');
  const time=now(),id=`${time}-${crypto.randomBytes(8).toString('hex')}`;
  const item={id,data:jpeg,caption:String(caption).slice(0,100),shoutout:String(shoutout).slice(0,150),ok:false,featured:false,submittedAt:time,approvedAt:null};
  await command(['SET',photoKey(id),JSON.stringify(item)]);
  try{await writeIndex([...records.map(x=>x.id),id]);}catch(e){await command(['DEL',photoKey(id)]);throw e;}
  return {id,ok:true,public:false};
 });}
 async function approveId(id){return exclusive(async()=>{const item=await read(id);if(!item||expired(item))return null;if(isApproved(item))return item;const approvedAt=now(),updated={...item,ok:true,approvedAt};await command(['SET',photoKey(id),JSON.stringify(updated),'EX',Math.ceil(WEEK_MS/1000)]);return updated;});}
 async function featureId(id,featured){return exclusive(async()=>{
  const items=await prune(),item=items.find(x=>x.id===id);
  if(!item||!isApproved(item))return null;
  if(featured&&!item.featured&&items.filter(x=>isApproved(x)&&x.featured).length>=10)throw Error('Homepage highlights are full (10 photos).');
  const updated={...item,featured:!!featured};
  const ttl=Math.max(1,Math.ceil((Number(item.approvedAt)+WEEK_MS-now())/1000));
  await command(['SET',photoKey(id),JSON.stringify(updated),'EX',ttl]);return updated;
 });}
 async function deleteId(id){return exclusive(async()=>{const ids=await readIndex();if(!ids.includes(id))return false;await command(['DEL',photoKey(id)]);await writeIndex(ids.filter(x=>x!==id));return true;});}
 async function list({publicOnly=false}={}){const items=await exclusive(prune);return items.filter(x=>!publicOnly||isApproved(x)).sort((a,b)=>(Number(a.submittedAt)||0)-(Number(b.submittedAt)||0)).map(x=>publicOnly?({id:x.id,caption:x.caption,shoutout:x.shoutout,featured:!!x.featured,submittedAt:x.submittedAt}):x);}
 return {submit,approveId,featureId,deleteId,list,read,prune};
}
module.exports={createMomentsStore,isApproved};