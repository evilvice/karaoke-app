const fs=require('node:fs'),path=require('node:path');const root=path.join(__dirname,'../public');function change(file,a,b){const p=path.join(root,file);let s=fs.readFileSync(p,'utf8');if(s.includes(b))return;if(!s.includes(a))throw Error('Unexpected source '+file+': '+a.slice(0,50));fs.writeFileSync(p,s.replace(a,b));}
// Keep the legacy slide upload/delete endpoints, but show one admin tab for both photo systems.
change('admin.html','dash.append(slides, moments);',"var photoManager = document.createElement('div'); photoManager.id = 'admin-photo-manager';\n  photoManager.append(moments, slides); dash.append(photoManager);");
change('admin.html',"['Home Slideshow', slides, 'slide-load'], ['Moments', moments, 'mo-load'],","['Photos & Slideshow', photoManager, 'mo-load'],");
change('admin.html','if (t[2]) $(t[2]).click();',"if (t[2]) $(t[2]).click();\n      if (t[0] === 'Photos & Slideshow') $('slide-load').click();");
// Latest ten approved photos, newest first, in a 2-column mobile grid. No duplicate featured highlights.
change('moments-integration.js','Barkada Moments Highlights','Latest Barkada Moments');
change('moments-integration.js',"items.filter(m=>m.featured===true).slice(0,10).map(card)","items.slice(0,10).map(card)");
change('moments-integration.js','No featured moments selected yet.','No approved moments yet.');
change('moments-integration.js','.sb-moment-grid,#moments{display:grid;', '.sb-moment-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.sb-moment-grid figure{min-width:0}#moments{display:grid;');
change('moments-integration.js','.sb-moment-grid img,#moments img{width:100%;aspect-ratio:1;object-fit:contain}', '.sb-moment-grid img,#moments img{width:100%;aspect-ratio:1;object-fit:contain}.sb-moment-grid img{display:block}.sb-moment-grid figcaption{font-size:.78rem;padding:6px}.sb-moment-grid figcaption p{margin:4px 0}');
console.log('Unified admin photo manager and latest 10 grid patched');
