'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
(async()=>{
 const timing=process.argv[2]==='--timing',root=process.argv[3]?path.resolve(process.argv[3]):path.resolve(__dirname,'..');
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:timing?'no-preference':'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.stack||e.message));
  if(!timing)await page.addInitScript(()=>{const original=window.setTimeout;window.setTimeout=(fn,ms,...args)=>original(fn,Math.min(ms||0,5),...args)});
  const url=pathToFileURL(path.join(root,'battle.html'));url.search='?map=hanzhong&full';await page.goto(url.href);
  await page.locator('#faction').selectOption({index:0});await page.locator('#launch').click();
  await page.evaluate(()=>{$('showEnemyPlan').checked=false;if($('enemyPlan').open)$('enemyPlan').close()});
  assert.deepEqual(await page.evaluate(()=>({scenarioId,player,round,side})),{scenarioId:'hanzhong-donghan',player:0,round:1,side:0});
  const initial=await page.evaluate(()=>({enemy:living(1).length,army:army.filter(u=>u.hp>0).length}));
  for(let previous=1;previous<(timing?2:14);previous++){
   await page.locator('#end').click({timeout:20000});
   const start=Date.now();if(await page.locator('#popup[open]').count())await page.locator('#yes').click();
   await page.waitForFunction(previous=>round>previous&&!busy&&side===player,previous,{timeout:180000});
   const elapsed=Date.now()-start,state=await page.evaluate(()=>({round,side,busy,finished,army:army.filter(u=>u.hp>0).length}));
   assert.equal(state.round,previous+1);assert.equal(state.finished,false);assert.deepEqual(errors,[]);
   console.log(JSON.stringify({root,initial,elapsedMs:elapsed,...state}));
  }
  assert.deepEqual(errors,[]);console.log(timing?'Normal playback timing completed':'Hanzhong UI reached round 14 without page errors');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
