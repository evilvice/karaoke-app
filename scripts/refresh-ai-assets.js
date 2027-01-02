'use strict';
const fs=require('fs');const p='public/index.html';let html=fs.readFileSync(p,'utf8');
const versions={'/home.js':'13','/staging-critical-ui.js':'2','/celebration-ai-editor.js':'2'};
for(const [asset,version] of Object.entries(versions)){
 const escaped=asset.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const re=new RegExp('('+escaped+'\\?v=)\\d+','g');
 if(!re.test(html))throw Error('Missing script '+asset);
 html=html.replace(re,'$1'+version);
}
fs.writeFileSync(p,html);console.log('Staging AI assets versioned');
