'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=pathToFileURL(process.cwd()+'/').href;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:850}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root+'index.html');
  const art=page.getByRole('link',{name:/汉中之战（美术v2）/});
  assert.equal(await art.count(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await art.click(); await page.locator('#launch').click();
  await page.locator('#enemyPlan').evaluate(el=>el.close()).catch(()=>{});
  assert.match(await page.locator('#asiaSurface').getAttribute('href'),/asia-hanzhong-art-v2\.webp/);
  assert(await page.evaluate(async()=>{const image=new Image();image.src=document.querySelector('#asiaSurface').getAttribute('href');await image.decode();return image.naturalWidth===3780&&image.naturalHeight===3690}));
  assert(await page.evaluate(()=>army.length>0&&towns.size>0));
  await page.evaluate(()=>CampaignAutosave.checkpoint());
  await page.locator('#menu').click();await page.locator('#saveGame').click();
  assert(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.includes('hanzhong-donghan')&&k.endsWith('.art-v2'))));
  await page.locator('#sheet').evaluate(el=>el.close());
  assert(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.includes('hanzhong-donghan')&&k.endsWith('.art-v2.auto'))));
  await page.screenshot({path:`../han-v2-battle-${width}.png`});
  await page.goto(root+'battle.html?scenario=hanzhong-donghan');
  assert.match(await page.locator('#asiaSurface').getAttribute('href'),/asia-hanzhong-game\.webp/);
  assert.equal(await page.getByRole('button',{name:'继续上次战局'}).isVisible(),false);
  await page.locator('#launch').click();
  await page.evaluate(()=>CampaignAutosave.checkpoint());
  assert(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.includes('hanzhong-donghan')&&k.endsWith('.1.auto'))));
  assert(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.includes('hanzhong-donghan')&&k.endsWith('.art-v2.auto'))));
  assert.deepEqual(errors,[]);console.log(width,'passed');await context.close();
 }} finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
