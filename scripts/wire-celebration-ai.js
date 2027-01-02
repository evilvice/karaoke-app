'use strict';
const fs=require('node:fs');const path=require('node:path');const file=path.join(__dirname,'..','server.js');const source=fs.readFileSync(file,'utf8');
const marker="require('./lib/celebration-ai-route').registerCelebrationAI(app);";
if(source.includes(marker)){console.log('AI endpoint already mounted');process.exit(0);}
const anchor="app.use(express.json({ limit: '100kb' }));";
if(!source.includes(anchor)||source.split(anchor).length!==2)throw Error('Cannot safely locate JSON middleware; no changes made');
fs.writeFileSync(file,source.replace(anchor,anchor+'\n// Optional AI celebration backgrounds; disabled without staging configuration.\n'+marker));
console.log('Mounted opt-in AI endpoint');
