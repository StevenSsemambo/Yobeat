// Dev tool: regenerates the PNG app icons from icon-round.svg and icon-full.svg (needs Playwright). Usage: node scripts/make-icons.js
const {chromium}=require('playwright');const fs=require('fs');const SP=__dirname;
(async()=>{const b=await chromium.launch();const pg=await b.newPage();
for(const [src,size,out] of [['icon-round',192,'icon-192'],['icon-round',512,'icon-512'],['icon-full',512,'icon-maskable-512'],['icon-full',180,'apple-touch-icon']]){
 const svg=fs.readFileSync(SP+'/'+src+'.svg','utf8');await pg.setViewportSize({width:size,height:size});
 await pg.setContent(`<body style="margin:0;background:#0B1411">${svg.replace('<svg ','<svg width="'+size+'" height="'+size+'" ')}</body>`);
 await pg.screenshot({path:__dirname+'/../public/icons/'+out+'.png',omitBackground:src==='icon-round'});}
await b.close()})();
