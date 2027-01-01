'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
let pw;try{pw=require('playwright')}catch{pw=require('package')}
const url=pathToFileURL(path.resolve(__dirname,'../battle.html')).href+'?scenario=hanzhong&release';
const state=()=>({round,side,player,tax:towns.get(capital(player)).tax,zoom,x:$('scroll').scrollLeft,y:$('scroll').scrollTop});
async function launch(page){await page.goto(url);await page.locator('#launch').click();await page.waitForFunction(()=>!$('setup').open&&!busy&&side===player)}
async function policy(page,n){await page.evaluate(()=>openCity(capital(player),1));await page.getByLabel('本城税率 %',{exact:true}).fill(String(n));await page.getByText('确认更改',{exact:true}).click();await page.evaluate(()=>$('court').close())}
async function waitAuto(page){await page.waitForTimeout(1200)}
async function main(){
 const browser=await pw.chromium.launch({channel:'chrome',headless:true});
 try{for(const width of [1440,390]){
  const context=await browser.newContext({viewport:{width,height:850}}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await launch(page);await policy(page,23);await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));delete document.visibilityState});assert.equal(await page.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.endsWith('.auto'));return JSON.parse(localStorage.getItem(k)).towns.find(([p])=>p===capital(player))[1].tax}),23,'后台保存未立即写入');await page.locator('#plus').click();await page.evaluate(()=>$('scroll').scrollTo(180,220));await waitAuto(page);
  const before=await page.evaluate(state);await page.reload();await page.waitForFunction(()=>!$('setup').open&&!busy,null,{timeout:15000});
  const after=await page.evaluate(state);assert.equal(after.tax,23);assert.equal(after.zoom,before.zoom);assert(Math.abs(after.x-before.x)<3&&Math.abs(after.y-before.y)<3,JSON.stringify({before,after}));
  await page.locator('#menu').click();await page.locator('#saveGame').click();await page.waitForFunction(()=>$('saveStatus').textContent.includes('已保存'));const [manualKey,manual]=await page.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('strategy.')&&!k.includes('.auto'));return [k,localStorage.getItem(k)]});assert.ok(manualKey&&manual,'手动存档为空');
  await page.locator('#hideSheet').click();await page.evaluate(()=>{window.__enemyOriginal=enemy;enemy=()=>{busy=true}});await page.locator('#end').click();if(await page.locator('#popup').isVisible())await page.locator('#yes').click();await page.waitForFunction(()=>busy&&side!==player,null,{timeout:15000});await page.reload();await page.waitForFunction(()=>!setup.open&&!busy,null,{timeout:15000});assert.equal(await page.evaluate(()=>round),1);assert.equal(await page.evaluate(()=>side),await page.evaluate(()=>player));assert.equal(await page.evaluate(()=>towns.get(capital(player)).tax),23);await page.goto(new URL('index.html',url).href);await page.evaluate(()=>sessionStorage.clear());await page.goto(url);assert.equal(await page.locator('#setup').evaluate(e=>e.open),true);await page.getByText('继续上次战局',{exact:true}).click();await page.waitForFunction(()=>!setup.open,null,{timeout:15000});assert.equal(await page.evaluate(()=>towns.get(capital(player)).tax),23);await page.locator('#end').click();if(await page.locator('#popup').isVisible())await page.locator('#yes').click();
  await page.waitForFunction(()=>busy||side!==player,null,{timeout:10000}).catch(()=>{});await page.waitForFunction(()=>!busy&&side===player&&round>1,null,{timeout:120000});await waitAuto(page);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),manualKey),manual);const turn=await page.evaluate(()=>round);await page.reload();await page.waitForFunction(()=>!$('setup').open&&!busy,null,{timeout:15000});assert.equal(await page.evaluate(()=>round),turn);
  await page.locator('#menu').click();await page.locator('#reset').click();await page.locator('#yes').click();await page.locator('#launch').click();await waitAuto(page);await page.reload();await page.waitForFunction(()=>!$('setup').open&&!busy,null,{timeout:15000});assert.equal(await page.evaluate(()=>round),1);assert.notEqual(await page.evaluate(()=>towns.get(capital(player)).tax),23);
  assert.deepEqual(errors,[]);console.log(width+'px operation, background, camera, manual save, AI interruption and completion, home resume, restart passed');await context.close();
 }}finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});





