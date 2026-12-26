'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const path=require('node:path');
let playwright;
try{playwright=require('playwright')}catch{playwright=require('../dist/lib/playwright/driver/package')}
const root=path.resolve(__dirname,'..'),port=18793,base='http://127.0.0.1:'+port;
const visibleBase='http://127.0.0.1:8792';
async function main(){
 const server=spawn(process.execPath,['tools/studio.cjs'],{
  cwd:root,env:{...process.env,STUDIO_PORT:String(port)},stdio:'pipe'
 });
 let browser;
 try{
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('服务器启动超时')),10000);
   server.stdout.once('data',()=>{clearTimeout(timer);resolve()});
   server.once('exit',code=>{clearTimeout(timer);reject(Error('服务器退出 '+code))});
   server.once('error',reject);
  });
  browser=await playwright.chromium.launch({channel:'chrome',headless:true});
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   // Exercise the normal local workspace address without occupying its port.
   await page.route(visibleBase+'/**',async route=>{
    const u=new URL(route.request().url());
    const response=await route.fetch({url:base+u.pathname+u.search});
    await route.fulfill({response});
   });
   // Observe the real canvas draw rectangle without adding production hooks.
   await page.addInitScript(()=>{
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(...args){
     if(this.canvas.id==='map'&&args.length===5){
      const r=this.canvas.getBoundingClientRect();
      window.__mapDraw={x:args[1],y:args[2],w:args[3],h:args[4],cw:r.width,ch:r.height};
     }
     return draw.apply(this,args);
    };
   });
   const full=async target=>{
    await target.waitForFunction(()=>window.__mapDraw?.w>0);
    const v=await target.evaluate(()=>window.__mapDraw);
    assert.ok(v.x>=-2&&v.y>=-2&&v.x+v.w<=v.cw+2&&v.y+v.h<=v.ch+2,
      '全图超出画布 '+JSON.stringify(v));
    assert.ok(Math.max(v.w/v.cw,v.h/v.ch)>.85,'全图未充分利用画布');
    return v;
   };
   await page.goto(visibleBase+'/studio.html');
   await page.locator('[data-page="map"]').click();
   await page.locator('[data-map-page="map"]').waitFor({state:'visible'});
   await page.frameLocator('#frame-map').locator('#status').filter({hasText:'主图已载入'}).waitFor({timeout:30000});
   const frame=page.frames().find(f=>f.url().includes('asia.html?embedded=1'));
   assert.ok(frame,'工作台全国地图未打开');
   await full(frame);
   assert.equal(await frame.locator('header nav').isVisible(),false);
   assert.equal(await frame.locator('header .bar > strong').isVisible(),false);
   const header=async target=>target.evaluate(()=>({
    title:document.querySelector('header .bar strong')?.innerText.trim().replace(/\s+/g,' '),
    nav:[...document.querySelectorAll('header .bar nav a,header .bar nav button')].map(e=>e.textContent.trim())
   }));
   const studioHeader=await header(page);
   assert.equal(studioHeader.title,'山河志 本地编辑器');
   assert.deepEqual(studioHeader.nav,['武将','地图','游戏机制','剧本','势力']);
   await page.locator('[data-map-page="qin"]').click();
   await page.frameLocator('#frame-qin').locator('#siteList').waitFor({state:'visible',timeout:30000});
   await page.locator('[data-map-page="map"]').click();
   await frame.locator('#plus').click();
   await frame.locator('#fit').click();
   await frame.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   await full(frame);
   await page.goto(visibleBase+'/asia.html');
   await page.locator('#status').filter({hasText:'主图已载入'}).waitFor({timeout:30000});
   assert.deepEqual(await header(page),studioHeader);
   await full(page);
   await page.locator('header nav a').filter({hasText:'武将'}).click();
   await page.waitForURL('**/studio.html?tab=officers');
   assert.deepEqual(await header(page),studioHeader);
   assert.deepEqual(errors,[]);
   await page.close();
   console.log(viewport.width+'px 全国地图全图、工作台入口及页头通过');
  }
 } finally {
  if(browser)await browser.close();
  server.kill();
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
