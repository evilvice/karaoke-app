'use strict';
// Opt-in API: disabled until staging is explicitly configured. Never expose provider keys.
const perIp=new Map();let day='',daily=0;
function registerCelebrationAI(app){
 if(typeof app.get==='function')app.get('/api/moments/ai-status',(req,res)=>{
  res.set('Cache-Control','no-store').json({configured:process.env.BARKADA_AI_ENABLED==='true'&&Boolean(process.env.OPENAI_API_KEY),generationEnabled:process.env.BARKADA_AI_ENABLED==='true'});
 });
 app.post('/api/moments/ai-background',async(req,res)=>{
  if(process.env.BARKADA_AI_ENABLED!=='true'||!process.env.OPENAI_API_KEY)return res.status(503).json({error:'AI backgrounds are not configured.'});
  const occasion=String(req.body?.occasion||'').trim();
  if(occasion.length<2||occasion.length>80||/[<>\r\n]/.test(occasion))return res.status(400).json({error:'Invalid occasion.'});
  const now=Date.now(),ip=String(req.ip||'unknown');const recent=(perIp.get(ip)||[]).filter(t=>now-t<3600000);
  if(recent.length>=2)return res.status(429).json({error:'Hourly generation limit reached.'});
  const today=new Date(now).toISOString().slice(0,10);if(day!==today){day=today;daily=0;}
  if(daily>=30)return res.status(429).json({error:'Daily generation limit reached.'});
  perIp.set(ip,[...recent,now]);daily++;
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),90000);
  try{
   const response=await fetch('https://<scrubbed-url-domain>/v1/images/generations',{method:'POST',signal:controller.signal,headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.BARKADA_AI_MODEL||'gpt-image-2.6-flare',size:'1024x1024',quality:'low',n:1,output_format:'png',prompt:'Square celebration background for '+occasion+'. Festive, culturally respectful, high-quality decorative illustration suitable for compositing a personal portrait. No people, no faces, no text, no numbers, no logos.'})});
   if(!response.ok)return res.status(502).json({error:'Image provider could not generate a background.'});
   const result=await response.json();const image=result.data?.[0]?.b64_json;
   if(typeof image!=='string'||!image.startsWith('iVBOR'))return res.status(502).json({error:'Unexpected provider image response.'});
   res.set('Cache-Control','no-store').json({image:'data:image/png;base64,'+image,occasion});
  }catch(e){res.status(502).json({error:'Image generation unavailable.'});}finally{clearTimeout(timer);}
 });
}
module.exports={registerCelebrationAI};
