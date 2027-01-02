const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../public');
function patch(file,oldText,newText){const p=path.join(root,file);let s=fs.readFileSync(p,'utf8');if(s.includes(newText))return;if(!s.includes(oldText))throw Error('Unexpected '+file+' content: '+oldText.slice(0,50));s=s.replace(oldText,newText);fs.writeFileSync(p,s);}
// The photo must stay inside the border radius. Match container and image dimensions.
patch('index.html','#home-slides{width:100%;aspect-ratio:1/1;height:auto!important;max-height:none!important;overflow:hidden;background:#10091f}#home-slides img{display:block;width:100%!important;height:100%!important;object-fit:contain!important;object-position:center!important}', '#home-slides{box-sizing:border-box!important;width:100%;aspect-ratio:1/1;height:auto!important;max-height:none!important;overflow:hidden!important;border-radius:inherit;background:#10091f}#home-slides img{box-sizing:border-box!important;display:block;width:100%!important;height:100%!important;max-width:100%!important;max-height:100%!important;object-fit:contain!important;object-position:center!important;border-radius:inherit;overflow:hidden!important}');
// Sort newest first in the paginated gallery.
patch('moments-integration.js','(Number(a.createdAt||a.id)||0)-(Number(b.createdAt||b.id)||0)','(Number(b.createdAt||b.id)||0)-(Number(a.createdAt||a.id)||0)');
// Keep image corners visible and avoid cropping generated celebration cards.
patch('moments-integration.js','aspect-ratio:1;object-fit:cover','aspect-ratio:1;object-fit:contain');
console.log('Featured frame and newest-first gallery patches applied');
