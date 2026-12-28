'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('../dist/lib/playwright/driver/package');
const url=pathToFileURL(path.join(__dirname,'..','asia.html')).href;

async function checkPan(page){
 for(const layer of ['height','surface','slope']){
  const result=await page.evaluate(async layer=>{
   const g=globalThis.AsiaGrid,d=globalThis.AsiaDetail,scale=40,dx=Math.sqrt(3)/2,w=96,h=96;
   const [x,y]=g.project(120.5,50.5);
   const ox=w/2-(x-g.origin[0])/g.dx*dx*scale,oy=h/2-(g.origin[1]-y)/g.dy*scale;
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   return await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('底图加载超时')),30000);
    function attempt(){
     ctx.clearRect(0,0,w,h);
     if(!d.draw({ctx,g,ox,oy,scale,dx,w,h,layer,shade:false,contour:0,request:attempt}))return;
     const before=ctx.getImageData(24,24,32,32).data;
     ctx.clearRect(0,0,w,h);
     const exact=d.draw({ctx,g,ox:ox+8,oy,scale,dx,w,h,layer,shade:false,contour:0,request:()=>{}});
     const after=ctx.getImageData(32,24,32,32).data;
     clearTimeout(timeout);resolve({exact,matching:before.every((v,i)=>v===after[i]),opaque:after.some((v,i)=>i%4===3&&v>0)});
    }
    attempt();
   });
  },layer);
  assert.equal(result.exact,false);assert.equal(result.matching,true,layer+' 平移应保留底图');assert.equal(result.opaque,true);
 }
}

async function checkBordersAndDrag(page){
 async function coloredBorders(){
  return await page.locator('#map').evaluate(canvas=>{
   const ctx=canvas.getContext('2d'),pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   const colors=[[216,229,130],[246,168,64],[229,123,98],[229,222,235],[98,217,152],[87,200,255],[255,224,128],[157,244,96],[228,168,101]];
   let count=0;
   for(let i=0;i<pixels.length;i+=4)if(colors.some(c=>Math.abs(c[0]-pixels[i])+Math.abs(c[1]-pixels[i+1])+Math.abs(c[2]-pixels[i+2])<16))count++;
   return count;
  });
 }
 for(const layer of ['surface','height','slope']){
  await page.locator('#quickLayer').selectOption(layer);
  await page.locator('#map').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const rect=await page.locator('#map').boundingBox();
  const x=rect.x+rect.width*.5,y=Math.max(20,rect.y)+Math.min(rect.height*.5,200);
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+35,y+8,{steps:4});
  const count=await coloredBorders();await page.mouse.up();
  assert.ok(count>0,layer+' 拖动时应显示游戏地形格边');
 }
}

async function checkRouteEdit(page){
 const download=page.waitForEvent('download');
 await page.locator('#panelTabs [data-panel="crop"]').click();await page.locator('#export').click();
 const text=fs.readFileSync(await (await download).path(),'utf8');
 const map=JSON.parse(text.slice('const battleMap='.length,-2));
 const edge=map.strategicGeography.edges.find(e=>e.routes[0].tiles.length<=4);
 assert.ok(edge,'应有可重放的短通道');
 const site=map.sites.find(s=>s.id===edge.from),globalCenter=map.localLookup[site.tiles[0]];
 await page.locator('#panelTabs [data-panel="sites"]').click();await page.locator('#siteFilter').selectOption('city');
 await page.locator('#siteList').selectOption({label:site.name});
 await page.locator('#panelTabs [data-panel="geography"]').click();
 await page.locator('#geoFrom').selectOption(edge.from);await page.locator('#geoTo').selectOption(edge.to);
 await page.locator('#routeEdit').click();
 await page.locator('#map').evaluate(el=>el.scrollIntoView({block:'center'}));
 const rect=await page.locator('#map').boundingBox(),n=1105,dx=Math.sqrt(3)/2,scale=14;
 const center=k=>[(k%n)*dx,Math.floor(k/n)+(k%n&1)*.5];
 const [cx,cy]=center(globalCenter);
 for(const tile of edge.routes[0].tiles){
  const [x,y]=center(map.localLookup[tile]);
  await page.mouse.click(rect.x+rect.width/2+(x-cx)*scale,rect.y+rect.height/2+(y-cy)*scale);
 }
 await page.locator('#routeSave').click();
 assert.match(await page.locator('#status').textContent(),/路线校订已保存/);
}

async function checkStudio(browser,viewport){
 const page=await browser.newPage({viewport});
 const studio='http://127.0.0.1:18792/studio.html?tab=map';
 await page.goto(studio);
 const map=page.frameLocator('#frame-map').locator('#map');await map.waitFor();
 const rect=await map.boundingBox();
 const frameBox=await page.locator('#frame-map').boundingBox();
 const sizes=await page.evaluate(()=>({height:document.documentElement.scrollHeight,viewport:innerHeight}));
 const embedded=await map.evaluate(el=>({height:el.ownerDocument.documentElement.scrollHeight,viewport:el.ownerDocument.defaultView.innerHeight}));
 assert.ok(rect.width>150&&rect.height>viewport.height*.4,'工作台地图应占据足够纵向空间');
 assert.ok(rect.y>=0&&rect.y+rect.height<=viewport.height+1,'地图应完整显示在首屏');
 assert.ok(sizes.height<=sizes.viewport+1&&embedded.height<=embedded.viewport+1,'工作台和地图页面应适配首屏');
 const frame=page.frameLocator('#frame-map');
 await frame.locator('#open').click({trial:true});await frame.locator('#save').click({trial:true});
 await frame.locator('#panelTabs [data-panel="edit"]').click({trial:true});
 console.log(viewport.width+'×'+viewport.height+' 工作台画布 '+Math.round(rect.width)+'×'+Math.round(rect.height)+'，面板高 '+Math.round(frameBox.height));
 await page.close();
}

(async()=>{
 process.env.STUDIO_PORT='18792';
 const server=require('./studio.cjs').server;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18792,'127.0.0.1',resolve)});
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport,acceptDownloads:true});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url);await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('主图已载入'));
   await page.locator('.terrainKey summary').click();
   assert.equal(await page.locator('#terrainKey span').count(),await page.evaluate(()=>AsiaEditor.terrainChoices.length));
   assert.equal(await page.locator('.accessBlockedKey').textContent(),'不可进入');
   await checkPan(page);
   await page.locator('#v03').click();
   await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('交通辖区与通道已计算'),{},{timeout:90000});
   assert.ok(await page.locator('#geoFrom option').count()>20);
   assert.ok(await page.locator('#geoTo option').count()>0);
   await page.locator('#showRegions').check();await page.locator('#showRoutes').check();
   assert.match(await page.locator('#geoInfo').textContent(),/静态移动成本/);
   await page.locator('#panelTabs [data-panel="sites"]').click();await page.locator('#siteFilter').selectOption('city');
   await page.locator('#siteList').selectOption({index:1});assert.ok((await page.locator('#siteInfo').textContent()).length);
   if(viewport.width>760){await checkBordersAndDrag(page);await checkRouteEdit(page)}
   const save=page.waitForEvent('download');await page.locator('#save').click();
   const saved=await save,body=fs.readFileSync(await saved.path());
   const state=JSON.parse(body);assert.ok(state.editorView.box);assert.equal(state.strategicEnabled,true);
   await page.locator('#file').setInputFiles({name:'v03.asia',mimeType:'application/json',buffer:body});
   await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已打开 v03'));
   assert.match(await page.locator('#bounds').textContent(),/列/);
   await page.locator('#panelTabs [data-panel="crop"]').click();
   const exported=page.waitForEvent('download');await page.locator('#export').click();
   const mapText=fs.readFileSync(await (await exported).path(),'utf8');
   const map=JSON.parse(mapText.slice('const battleMap='.length,-2));
   assert.equal(map.strategicGeography.version,1);assert.equal(map.strategicGeography.regionByTile.length,map.n*map.m);
   assert.ok(map.strategicGeography.edges.length);assert.deepEqual(errors,[]);
   console.log(viewport.width+'px V0.3 图层平移、交通、保存重开与裁切通过');await page.close();
   await checkStudio(browser,viewport);
  }
  for(const viewport of [{width:320,height:568},{width:844,height:390}])await checkStudio(browser,viewport);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1});
