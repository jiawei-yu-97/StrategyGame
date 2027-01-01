'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const pw=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const url=pathToFileURL(path.resolve(__dirname,'../battle.html')).href+'?map=hanzhong&full';
async function start(browser){
 const context=await browser.newContext(),page=await context.newPage();
 await page.goto(url);await page.locator('#faction').selectOption({index:0});await page.evaluate(()=>{document.getElementById('showEnemyPlan').checked=false});await page.locator('#launch').click();
 await page.waitForFunction(()=>!$('setup').open&&!busy&&side===player);
 return {context,page};
}
async function end(page){await page.locator('#end').click();if(await page.locator('#popup').isVisible())await page.locator('#yes').click()}
async function completed(page){await page.waitForFunction(()=>!busy&&side===player&&round>1,null,{timeout:120000})}
async function main(){
 const browser=await pw.chromium.launch({channel:'chrome',headless:true}),failures=[];
 try{
  for(const name of ['storage','ai']){
   const {context,page}=await start(browser);
   try{
    if(name==='storage'){
     await page.evaluate(()=>{Storage.prototype.setItem=function(){throw new DOMException('quota','QuotaExceededError')};indexedDB.open=()=>({})});
     await end(page);await page.waitForFunction(()=>side!==player||round>1,null,{timeout:10000});await completed(page);
     assert.equal(await page.evaluate(()=>round),2);
    }else{
     const before=await page.evaluate(()=>JSON.stringify({round,side,towns:[...towns],army,generals,caps,transfers,settled:Grain.settle.last}));
     await page.evaluate(()=>{window.__originalBegin=AIPlan.begin;AIPlan.begin=()=>{throw Error('injected AI failure')}});
     await end(page);
     await page.waitForFunction(()=>!busy&&side===player&&!endingTurn,null,{timeout:10000});
     assert.equal(await page.evaluate(()=>BattleLog.filter().some(e=>e.type==='error'&&e.message.includes('injected AI failure'))),true,'战报应记录注入的错误');
     const after=await page.evaluate(()=>JSON.stringify({round,side,towns:[...towns],army,generals,caps,transfers,settled:Grain.settle.last}));
     if(after!==before){const a=JSON.parse(before),b=JSON.parse(after),diff=[];function walk(x,y,p){if(diff.length>=12)return;if(x&&y&&typeof x==='object'&&typeof y==='object'){for(const k of new Set([...Object.keys(x),...Object.keys(y)]))walk(x[k],y[k],p+'.'+k)}else if(x!==y)diff.push(p+': '+JSON.stringify(x)+' -> '+JSON.stringify(y))}walk(a,b,'');throw Error('回滚差异 '+diff.join('; '))}
     await page.evaluate(()=>{AIPlan.begin=window.__originalBegin});
     await end(page);await page.waitForFunction(()=>side!==player||round>1,null,{timeout:10000});await completed(page);assert.equal(await page.evaluate(()=>round),2);
    }
    console.log(name+' passed');
   }catch(e){failures.push(name+': '+e.message);console.error(name+' failed: '+e.message)}finally{await context.close()}
  }
 }finally{await browser.close()}
 if(failures.length)throw Error(failures.join('\n'));
}
main().catch(e=>{console.error(e);process.exitCode=1});





