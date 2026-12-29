'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'../dist/lib/playwright/driver/package');
async function run(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   const url=pathToFileURL(path.resolve(__dirname,'../battle.html'));url.search='?scenario=asia-v03&map=v2';
   await page.goto(url.href);await page.locator('#setup[open]').waitFor();await page.locator('#launch').click({timeout:60000});
   await page.waitForFunction(()=>round===1&&!document.getElementById('setup').open,null,{timeout:60000});
   const plan=page.locator('#enemyPlan[open]');if(await plan.count())await plan.locator('button').click();
   const result=await page.evaluate(()=>{
    const port=[...siteAt.entries()].find(([,s])=>s.port),u=army.find(u=>u.s===player&&u.hp>0&&u.k!==3);
    if(!port||!u)return {port:!!port,unit:!!u};
    const water=port[1].port.waterTiles[0];u.home=null;u.p=water;selected=u;focusCell=water;showCard=true;paint();
    return {port:true,unit:true,water:BattleWater.isWater(activeMap,water),ship:!!document.querySelector('.unit-ship'),
     marker:!!document.querySelector('.port-mark'),apt:document.getElementById('combatBreakdown').textContent.includes('水军适性'),
     label:document.getElementById('who').textContent.includes('舟行')};
   });
   for(const [key,value] of Object.entries(result))assert.equal(value,true,key);
   assert.deepEqual(errors,[]);console.log('水军界面通过',viewport);await page.close();
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
