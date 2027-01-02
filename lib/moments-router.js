'use strict';
const express=require('express');
const {createMomentsStore,isApproved}=require('./moments-upstash');
function createMomentsRouter({command,requireAdminAuth,uploadLimiter,adminLimiter,notify=()=>{}}){
 if(typeof requireAdminAuth!=='function')throw new TypeError('Admin auth required');
 const store=createMomentsStore({command}),router=express.Router();
 const upload=uploadLimiter||((_req,_res,next)=>next()),admin=adminLimiter||((_req,_res,next)=>next());
 const safe=fn=>(req,res,next)=>Promise.resolve().then(()=>fn(req,res)).catch(next);
 router.post('/api/moments',upload,safe(async(req,res)=>{try{const result=await store.submit(req.body||{});notify();res.json(result);}catch(e){if(/full/.test(e.message))return res.status(429).json({error:e.message});if(/Invalid/.test(e.message))return res.status(400).json({error:e.message});throw e;}}));
 router.get('/api/moments',safe(async(_req,res)=>res.json(await store.list({publicOnly:true}))));
 router.get('/api/moments/:id',safe(async(req,res)=>{const item=await store.read(req.params.id);if(!isApproved(item))return res.sendStatus(404);res.set('Cache-Control','private, no-store').type('jpeg').send(Buffer.from(item.data,'base64'));}));
 // Admin HTML uses m.data to render thumbnails. Return it only after admin authentication.
 router.get('/api/admin/moments',admin,requireAdminAuth,safe(async(_req,res)=>{res.set('Cache-Control','private, no-store');res.json(await store.list());}));
 router.post('/api/admin/moments/:id',admin,requireAdminAuth,safe(async(req,res)=>{const item=await store.approveId(req.params.id);if(!item)return res.sendStatus(404);notify();res.json({ok:true});}));
 router.post('/api/admin/moments/:id/feature',admin,requireAdminAuth,safe(async(req,res)=>{try{const item=await store.featureId(req.params.id,true);if(!item)return res.sendStatus(404);notify();res.json({ok:true,featured:true});}catch(e){if(/full/.test(e.message))return res.status(409).json({error:e.message});throw e;}}));
 router.delete('/api/admin/moments/:id/feature',admin,requireAdminAuth,safe(async(req,res)=>{const item=await store.featureId(req.params.id,false);if(!item)return res.sendStatus(404);notify();res.json({ok:true,featured:false});}));
 router.delete('/api/admin/moments/:id',admin,requireAdminAuth,safe(async(req,res)=>{const deleted=await store.deleteId(req.params.id);if(!deleted)return res.sendStatus(404);notify();res.json({ok:true});}));
 return {router,store};
}
module.exports={createMomentsRouter};