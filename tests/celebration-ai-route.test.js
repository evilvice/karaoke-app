'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {registerCelebrationAI}=require('../lib/celebration-ai-route');
test('AI endpoint is opt-in and never calls provider without configuration',async()=>{
 const originalEnabled=process.env.BARKADA_AI_ENABLED,originalKey=process.env.OPENAI_API_KEY;
 const originalFetch=global.fetch;
 try{
  delete process.env.BARKADA_AI_ENABLED;delete process.env.OPENAI_API_KEY;
  global.fetch=()=>{throw Error('Provider should not be called');};
  let handler;registerCelebrationAI({post:(route,fn)=>{assert.equal(route,'/api/moments/ai-background');handler=fn;}});
  let code=200,response;const res={status(n){code=n;return this;},json(v){response=v;return this;}};
  await handler({body:{occasion:'Fiesta'},ip:'127.0.0.1'},res);
  assert.equal(code,503);assert.match(response.error,/not configured/);
 }finally{
  global.fetch=originalFetch;
  if(originalEnabled===undefined)delete process.env.BARKADA_AI_ENABLED;else process.env.BARKADA_AI_ENABLED=originalEnabled;
  if(originalKey===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=originalKey;
 }
});
