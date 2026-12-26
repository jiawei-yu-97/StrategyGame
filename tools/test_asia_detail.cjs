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
assert.deepEqual(d.tilePoint(60,57),[0,0,0,0]);
assert.deepEqual(d.tilePoint(62,55),[1,1,0,0]);
assert.equal(d.tilePoint(59.9,57),null);
const tile=new Uint8ClampedArray(722*722*4);
function elevation(x,y,z){const i=4*(y*722+x);tile[i]=z>>8;tile[i+1]=z&255;}
elevation(720,1,100);elevation(721,1,1000);elevation(719,1,0);
assert.deepEqual(d.sampleRaster(tile,719,0,'slope',false,0,720,720,true),[185,72,57]);
assert.equal(d.sampleRaster(tile,720,0,'height',false,0,720,720,true),null);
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
   const tileRequests=[];page.on('request',r=>{if(r.url().includes('/asia-tiles/'))tileRequests.push(r.url())});
   const url=origin?
    new URL('asia.html',origin).href:
    pathToFileURL(path.join(__dirname,'..','asia.html')).href;
   await page.goto(url);
   await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('主图已载入'));
   assert.equal(tileRequests.length,0,'全图预览不应预加载细节瓦片');
   for(const layer of ['height','surface','slope']){
    const before=tileRequests.length;
    const result=await page.evaluate(async layer=>{
     const g=globalThis.AsiaGrid,scale=40,dx=Math.sqrt(3)/2,w=96,h=96;
     const [x,y]=g.project(120.5,50.5);
     const ox=w/2-(x-g.origin[0])/g.dx*dx*scale;
     const oy=h/2-(g.origin[1]-y)/g.dy*scale;
     const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
     const ctx=canvas.getContext('2d');
     return await new Promise((resolve,reject)=>{
      const deadline=Date.now()+30000;
      function attempt(){
       if(Date.now()>deadline){reject(Error('全国瓦片绘制超时: '+layer));return}
       ctx.clearRect(0,0,w,h);
       if(globalThis.AsiaDetail.draw({ctx,g,ox,oy,scale,dx,w,h,layer,shade:false,contour:0,request:attempt})){
        const data=ctx.getImageData(0,0,w,h).data;
        let opaque=0;for(let i=3;i<data.length;i+=4)if(data[i])opaque++;
        if(opaque>w*h*.9){resolve({opaque});return}
       }
       setTimeout(attempt,50);
      }
      attempt();
     });
    },layer);
    assert.ok(result.opaque>96*96*.9,layer+' 瓦片应覆盖视图');
    if(layer==='height'){
     assert.ok(tileRequests.some(u=>u.endsWith('/30_3.js')),'应按需加载 30_3 瓦片');
     assert.ok(tileRequests.length<=4,'局部视图不应加载无关瓦片');
    }else assert.equal(tileRequests.length,before,layer+' 应复用已载入瓦片');
   }
   console.log(viewport.width+'px 全国真实瓦片三图层及按需加载通过');
   await page.evaluate(()=>{
    const original=globalThis.AsiaDetail;
    globalThis.AsiaDetail={...original,draw(...args){
     const drawn=original.draw(...args);if(drawn)globalThis.detailDrawn=true;return drawn;
    }};
   });
   await page.locator('#qin').click();
   await page.locator('[data-panel="layers"]').click();
   await page.locator('#layer').selectOption('height');
   await page.waitForFunction(()=>globalThis.detailDrawn===true&&!!globalThis.QINSHU?.png,{},{timeout:90000});
   assert.equal(await page.evaluate(()=>!!globalThis.QINSHU?.png),true);
   assert.deepEqual(errors,[]);
   console.log(viewport.width+'px 秦川原始海拔底图加载并绘制通过');
   await page.close();
  }
 }finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1});
