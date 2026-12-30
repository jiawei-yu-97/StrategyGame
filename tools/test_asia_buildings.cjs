'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('../dist/lib/playwright/driver/package');
const url=require('node:url').pathToFileURL(path.join(__dirname,'..','asia.html')).href;
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const mobile=viewport.width<760,page=await browser.newPage({viewport,acceptDownloads:true,hasTouch:mobile,isMobile:mobile});
  await page.route('**/asia-terrain.js',route=>route.fulfill({contentType:'application/javascript',body:'globalThis.AsiaTerrain={height:new Int16Array(642005),terrain:new Uint8Array(642005)};'}));
  await page.route('**/asia-qinchuan.js',route=>route.fulfill({contentType:'application/javascript',body:"globalThis.AsiaQinchuan={sites:[{k:300000,name:'测试关',type:'pass'}],waters:{301105:'测试河',301106:'测试河'},mapNames:[],review:[]};"}));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('主图已载入'));
  await page.locator('#panelTabs [data-panel="sites"]').click();
  await page.locator('#siteList').selectOption({label:'测试关'});
  const rect=await page.locator('#map').boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
  const click=async(dx,dy)=>page.mouse.click(x+dx,y+dy);
  const history=async(id)=>{await page.locator('#panelTabs [data-panel="edit"]').click();await page.locator('#'+id).click();await page.locator('#panelTabs [data-panel="sites"]').click()};
  const save=async()=>{const dl=page.waitForEvent('download');await page.locator('#save').click();return JSON.parse(fs.readFileSync(await (await dl).path(),'utf8'))};
  await page.locator('[data-building-tool="fort"]').click();await click(60,0);
  let data=await save();assert.equal(data.sites.length,2);assert.equal(data.sites[1].type,'fort');
  await page.locator('#siteName').fill('测试寨');await page.locator('#siteSave').click();
  await page.locator('#siteCopy').click();await click(100,0);
  data=await save();assert.ok(data.sites.some(s=>s.name==='测试寨副本'));
  await history('undo');data=await save();assert.ok(!data.sites.some(s=>s.name==='测试寨副本'));
  await history('redo');data=await save();assert.ok(data.sites.some(s=>s.name==='测试寨副本'));
  await page.locator('#siteSearch').fill('测试寨');assert.equal(await page.locator('#siteList option').count(),3);
  await page.locator('#siteFilter').selectOption('city');assert.equal(await page.locator('#siteList option').count(),1);
  await page.locator('#siteFilter').selectOption('');await page.locator('#siteSearch').fill('');
  await page.locator('#siteList').selectOption({label:'测试寨'});
  const before=(await save()).sites.find(s=>s.name==='测试寨').k;
  if(mobile){await page.locator('#siteMove').click();await click(42,0)}else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+42,y,{steps:5});await page.mouse.up()}
  data=await save();assert.notEqual(data.sites.find(s=>s.name==='测试寨').k,before);
  await page.locator('#siteDelete').click();data=await save();assert.ok(!data.sites.some(s=>s.name==='测试寨'));
  await history('undo');data=await save();assert.ok(data.sites.some(s=>s.name==='测试寨'));
  // Attach a port to an existing land site and edit its actual adjacent water cells.
  await page.locator('#siteList').selectOption({label:'测试关'});
  await page.locator('[data-building-tool="port"]').click();await click(0,0);
  data=await save();let port=data.sites.find(s=>s.name==='测试关').port;
  assert.equal(port.kind,'port');assert.ok(port.waterTiles.includes(301105));assert.ok(port.waterTiles.includes(301106));
  const water=page.locator('#siteWaterTiles input');assert.ok(await water.count()>=2);
  await water.first().uncheck();await page.locator('#siteSave').click();
  data=await save();port=data.sites.find(s=>s.name==='测试关').port;assert.equal(port.waterTiles.length,1);
  await water.last().uncheck();await page.locator('#siteSave').click();
  assert.match(await page.locator('#status').textContent(),/水格/);assert.equal((await save()).sites.find(s=>s.name==='测试关').port.waterTiles.length,1);
  await water.last().check();
  await page.locator('#sitePortKind').selectOption('ferry');await page.locator('#siteSave').click();
  data=await save();assert.equal(data.sites.find(s=>s.name==='测试关').port.kind,'ferry');
  // Restrict the list to a rectangle around the original site.
  await page.locator('#panelTabs [data-panel="edit"]').click();await page.locator('[data-mode="crop"]').click();
  await page.mouse.move(x-20,y-20);await page.mouse.down();await page.mouse.move(x+20,y+20,{steps:5});await page.mouse.up();
  await page.locator('#panelTabs [data-panel="sites"]').click();await page.locator('#siteCropOnly').check();
  const names=await page.locator('#siteList option').allTextContents();assert.ok(names.includes('测试关'));assert.ok(!names.includes('测试寨副本'));
  await page.locator('#siteCropOnly').uncheck();
  await page.locator('#panelTabs [data-panel="crop"]').click();
  const exported=page.waitForEvent('download');await page.locator('#export').click();
  const cropText=fs.readFileSync(await (await exported).path(),'utf8');assert.match(cropText,/测试关/);assert.match(cropText,/waterTiles/);
  await page.locator('#panelTabs [data-panel="sites"]').click();
  await page.locator('#file').setInputFiles({name:'test.asia',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已打开 test'));
  assert.ok((await save()).sites.some(s=>s.name==='测试寨'));
  await page.locator('#siteList').selectOption({label:'测试关'});
  await page.locator('[data-building-tool="select"]').click();await click(0,0);
  assert.equal(await page.locator('#siteName').inputValue(),'测试关');
  const legacy=await save();for(const site of legacy.sites){delete site.id;delete site.port}
  await page.locator('#file').setInputFiles({name:'legacy.asia',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已打开 legacy'));
  assert.ok((await save()).sites.some(s=>s.name==='测试关'));
  assert.deepEqual(errors,[]);console.log(`${viewport.width}px 建筑编辑通过`);await page.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
