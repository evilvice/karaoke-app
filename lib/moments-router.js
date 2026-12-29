'use strict';
const express = require('express');
const { createMomentsStore } = require('./moments-upstash');
// Mount before legacy /api/moments routes. Caller supplies existing admin auth,
// rate limiter, and Redis REST command function. Errors are handled explicitly.
function createMomentsRouter({ command, requireAdminAuth, uploadLimiter, adminLimiter, notify = () => {} }) {
  if (typeof requireAdminAuth !== 'function') throw new TypeError('Admin auth required');
  const store = createMomentsStore({ command });
  const router = express.Router();
  const upload = uploadLimiter || ((_req,_res,next)=>next());
  const admin = adminLimiter || ((_req,_res,next)=>next());
  const safe = fn => (req,res,next)=>Promise.resolve().then(()=>fn(req,res)).catch(next);
  router.post('/api/moments', upload, safe(async(req,res)=>{
    try { const result=await store.submit(req.body||{});res.json(result); }
    catch(e){ if(/full/.test(e.message))return res.status(429).json({error:e.message});if(/Invalid/.test(e.message))return res.status(400).json({error:e.message});throw e; }
  }));
  router.get('/api/moments',safe(async(_req,res)=>res.json(await store.list({publicOnly:true}))));
  router.get('/api/moments/:id',safe(async(req,res)=>{
    const item=await store.read(req.params.id);
    if(!item||!item.ok)return res.sendStatus(404);
    res.set('Cache-Control','private, no-store').type('jpeg').send(Buffer.from(item.data,'base64'));
  }));
  router.get('/api/admin/moments',admin,requireAdminAuth,safe(async(_req,res)=>res.json(await store.list())));
  router.post('/api/admin/moments/:id',admin,requireAdminAuth,safe(async(req,res)=>{
    const item=await store.approveId(req.params.id);
    if(!item)return res.sendStatus(404);
    notify();res.json({ok:true});
  }));
  router.delete('/api/admin/moments/:id',admin,requireAdminAuth,safe(async(req,res)=>{
    const deleted=await store.deleteId(req.params.id);
    if(!deleted)return res.sendStatus(404);
    notify();res.json({ok:true});
  }));
  return { router, store };
}
module.exports={createMomentsRouter};
