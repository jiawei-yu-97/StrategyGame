'use strict';
const assert=require('node:assert/strict');
const d=require('../asia-detail.js'),g=require('../asia-grid.js');
const scale=40,dx=Math.sqrt(3)/2,ox=17,oy=-32;
for(const [lon,lat] of [[103,35],[109.8,29],[106.25,33.4],[108,31]]){
 const [x,y]=g.project(lon,lat);
 const sx=ox+(x-g.origin[0])/g.dx*dx*scale;
 const sy=oy+(g.origin[1]-y)/g.dy*scale;
 const [px,py]=d.screenPixel(sx,sy,g,ox,oy,scale,dx);
 const [ex,ey]=d.pixel(lon,lat);
 assert.ok(Math.abs(px-ex)<1e-7&&Math.abs(py-ey)<1e-7);
}
const p=new Uint8ClampedArray(2448*2160*4);
p[4*(2448+1)]=3;p[4*(2448+1)+1]=232;p[4*(2448+1)+2]=10;
assert.deepEqual(d.sample(p,1,1,'surface',false,0),[50,113,84]);
assert.equal(d.sample(p,-1,0,'height',true,100),null);
assert.ok(d.sample(p,1,1,'slope',true,100).every(Number.isFinite));
console.log('秦川底图投影与采样测试通过');
if(process.argv.includes('--browser'))(async()=>{
 const {chromium}=require('../dist/lib/playwright/driver/package');
 const {pathToFileURL}=require('node:url'),path=require('node:path');
 let server,origin=process.env.ASIA_TEST_ORIGIN;
 if(process.argv.includes('--http')){
  process.env.STUDIO_PORT='18792';
  server=require('../tools/studio.cjs').server;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18792,'127.0.0.1',resolve)});
  origin='http://127.0.0.1:18792/';
 }
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
   const page=await browser.newPage({viewport});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const url=origin?
    new URL('asia.html',origin).href:
    pathToFileURL(path.join(__dirname,'..','asia.html')).href;
   await page.goto(url);
   await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('主图已载入'));
   await page.evaluate(()=>{
    const original=globalThis.AsiaDetail;
    globalThis.AsiaDetail={...original,draw(...args){
     const drawn=original.draw(...args);if(drawn)globalThis.detailDrawn=true;return drawn;
    }};
   });
   await page.locator('#qin').click();
   await page.locator('[data-panel="layers"]').click();
   await page.locator('#layer').selectOption('height');
   await page.waitForFunction(()=>globalThis.detailDrawn===true,{},{timeout:90000});
   assert.equal(await page.evaluate(()=>!!globalThis.QINSHU?.png),true);
   assert.deepEqual(errors,[]);
   console.log(viewport.width+'px 秦川原始海拔底图加载并绘制通过');
   await page.close();
  }
 }finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1});
