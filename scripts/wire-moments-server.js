'use strict';
const fs=require('node:fs');const file='server.js';let src=fs.readFileSync(file,'utf8');
const marker='// BEGIN BARKADA MOMENTS ROUTER MOUNT';
if(src.includes(marker)){console.log('Moments router already mounted');process.exit(0);}
const anchor='// MOMENTS RETENTION V2: preserve legacy keys and existing admin/client API.';
for(const token of [anchor,'function requireAdminAuth(req, res, next)','function rateLimitMiddleware(','async function upstashCmd(','const UPSTASH_URL =','const UPSTASH_TOKEN ='])if(!src.includes(token))throw Error('Server changed; missing '+token);
const patch=`${marker}
// Opt-in on staging only until legacy Moments data has been migrated.
// Mounted BEFORE legacy routes; production defaults to the existing implementation.
if (process.env.BARKADA_MOMENTS_V2 === 'true') {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) throw new Error('Moments V2 requires Upstash Redis');
  const { createMomentsRouter } = require('./lib/moments-router');
  const strictMomentsCommand = async (args) => {
    const response = await fetch(UPSTASH_URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + UPSTASH_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify(args)
    });
    if (!response.ok) throw new Error('Upstash HTTP ' + response.status);
    const data = await response.json();
    if (data.error) throw new Error('Upstash command failed');
    return data.result;
  };
  const { router } = createMomentsRouter({
    command: strictMomentsCommand,
    requireAdminAuth,
    uploadLimiter: rateLimitMiddleware('moment', 3, 60 * 60 * 1000),
    adminLimiter: rateLimitMiddleware('admin', 30, 60 * 1000),
    notify: () => io.emit('photos:changed')
  });
  app.use(router);
}
// END BARKADA MOMENTS ROUTER MOUNT

`;
src=src.replace(anchor,patch+anchor);fs.writeFileSync(file,src);console.log('Mounted opt-in Moments V2 router before legacy routes');