'use strict';
const fs=require('node:fs');const path='public/admin.html';let html=fs.readFileSync(path,'utf8');
const marker='<script src="/admin-highlights.js?v=1" defer></script>';
if(html.includes(marker)){console.log('Admin highlights already wired');process.exit(0);}
for(const token of ['id="mo-list"','id="mo-load"','sb_admin_pass','id="dashboard-area"'])if(!html.includes(token))throw Error('Admin layout changed: '+token);
const pos=html.lastIndexOf('</script>');if(pos<0)throw Error('No admin script anchor');
html=html.slice(0,pos+9)+'\n'+marker+html.slice(pos+9);
fs.writeFileSync(path,html);console.log('Admin highlights wired');