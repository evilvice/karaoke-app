'use strict';
// Idempotent, guarded patch. Run only on the development branch.
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, '..', 'server.js');
let s = fs.readFileSync(file, 'utf8');
const start = s.indexOf('// Barkada Moments: shared photos');
const end = s.indexOf("app.get('/robots.txt'", start);
if (start < 0 || end < 0) throw Error('Expected legacy Moments block missing; refusing to edit server');
if (s.includes('// MOMENTS RETENTION V2')) { console.log('Already integrated'); process.exit(0); }
const old = s.slice(start,end);
for (const token of ["app.post('/api/moments'", "app.get('/api/admin/moments'", "app.delete('/api/admin/moments/:id'"]) {
 if (!old.includes(token)) throw Error('Missing '+token+'; refusing to edit');
}
const block = `// MOMENTS RETENTION V2: preserve legacy keys and existing admin/client API.
const WEEK = 7 * 24 * 3600;
const MOMENTS_MAX = 100;
let momentLock = Promise.resolve();
const locked = fn => { const task = momentLock.then(fn, fn); momentLock = task.catch(() => {}); return task; };
const delKey = async k => useRedis() ? upstashCmd(['DEL',k]) : memSlides.delete(k);
const momentExpiry = m => m.ok && Number(m.approvedAt || m.submittedAt || m.id || 0) + WEEK * 1000;
const putMoment = async (id,m) => {
  const key = 'sb:moment:' + id;
  if (!useRedis()) { memSlides.set(key,JSON.stringify(m)); return true; }
  const expireAt = momentExpiry(m);
  const args = ['SET',key,JSON.stringify(m)];
  if (expireAt) {
    const ttl = Math.ceil((expireAt - Date.now()) / 1000);
    if (ttl <= 0) return false;
    args.push('EX',ttl);
  }
  return (await upstashCmd(args)) !== null;
};
const getMoment = async id => {
  if (!/^\\d+$/.test(String(id))) return null;
  const raw = await kvGet('sb:moment:' + id);
  if (!raw) return null;
  const m = JSON.parse(raw);
  const expiry = momentExpiry({...m,id});
  if (expiry && expiry <= Date.now()) { await delKey('sb:moment:' + id); return null; }
  return m;
};
const allMoments = async () => {
  const ids = JSON.parse((await kvGet('sb:moments')) || '[]');
  const entries = await Promise.all(ids.map(async id => ({id,...(await getMoment(id))})));
  const active = entries.filter(m => m.data);
  if (active.length !== ids.length) await kvSet('sb:moments',JSON.stringify(active.map(m=>m.id)));
  return active.sort((a,b)=>Number(a.id)-Number(b.id));
};
app.post('/api/moments',rateLimitMiddleware('moment',3,60*60*1000),async(req,res)=>{
  const {data,caption,consent} = req.body || {};
  const match = /^data:image\\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(data||''));
  if (!match || consent !== true) return res.status(400).json({error:'Photo and consent are required.'});
  await locked(async()=>{
    const items = await allMoments();
    if (items.length >= MOMENTS_MAX) return res.status(429).json({error:'The wall is full. Try again later.'});
    const id = String(Date.now());
    const item = {data:match[1],caption:String(caption||'').slice(0,100),shoutout:String(req.body.shoutout||'').slice(0,140),ok:false,submittedAt:Date.now(),approvedAt:null};
    const ok = await putMoment(id,item);
    if (ok) await kvSet('sb:moments',JSON.stringify([...items.map(m=>m.id),id]));
    res.status(ok?200:500).json({ok,error:ok?undefined:'Could not save.'});
  }).catch(()=>res.headersSent || res.sendStatus(500));
});
app.get('/api/moments',async(req,res)=>{
  res.json((await allMoments()).filter(m=>m.ok).map(m=>({id:m.id,caption:m.caption,shoutout:m.shoutout,approvedAt:m.approvedAt||null})));
});
app.get('/api/moments/:id',async(req,res)=>{
  const m = await getMoment(req.params.id);
  if (!m || !m.ok) return res.sendStatus(404);
  res.set('Cache-Control','public, max-age=3600').type('jpeg').send(Buffer.from(m.data,'base64'));
});
app.get('/api/admin/moments',adminLimit,requireAdminAuth,async(req,res)=>res.json(await allMoments()));
app.post('/api/admin/moments/:id',adminLimit,requireAdminAuth,async(req,res)=>{
  const m = await getMoment(req.params.id);
  if (!m) return res.sendStatus(404);
  const ok = await putMoment(req.params.id,{...m,ok:true,approvedAt:m.approvedAt||Date.now()});
  if (ok) io.emit('photos:changed');
  res.status(ok?200:500).json({ok});
});
app.delete('/api/admin/moments/:id',adminLimit,requireAdminAuth,async(req,res)=>{
  if (!/^\\d+$/.test(req.params.id)) return res.sendStatus(404);
  await delKey('sb:moment:'+req.params.id);
  const ids = JSON.parse((await kvGet('sb:moments'))||'[]');
  await kvSet('sb:moments',JSON.stringify(ids.filter(id=>id!==req.params.id)));
  io.emit('photos:changed');res.json({ok:true});
});

`;
s = s.slice(0,start) + block + s.slice(end);
fs.writeFileSync(file,s);
console.log('Integrated Moments retention with legacy Redis keys');
