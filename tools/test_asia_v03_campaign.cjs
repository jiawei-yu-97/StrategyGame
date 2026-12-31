'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const context=vm.createContext({console});
for(const file of ['officers.js',...require('./scenario_source.cjs').files,'maps/asia-v03.js','asia-strategic.js'])vm.runInContext(read(file),context,{filename:file});
const data=vm.runInContext('({map:AsiaV03Map,scenario:asiaV03Scenario,rules,officers})',context);
const {map,scenario}=data;
assert.equal(map.strategicGeography.version,1);
assert.deepEqual(Array.from(context.AsiaStrategic.validate(map,data.rules,map.strategicGeography)),[]);
for(const site of map.sites.filter(site=>site.type!=='pass')){
 assert.equal(site.name,site.unitName+'-'+site.county,site.id);
 assert.equal(site.displayName,site.name,site.id);
 assert.match(site.county,/(县|道)$/,site.id);
}
assert.equal(new Set(map.sites.map(site=>site.name)).size,map.sites.length);
require('../asia-qinchuan.js');
for(const original of globalThis.AsiaQinchuan.sites){
 const site=map.sites.find(candidate=>candidate.landmark===original.name||candidate.name===original.name);
 assert.ok(site,original.name);
 assert.equal(map.localLookup[site.tiles[0]],original.k,original.name);
}
for(const id of [...scenario.bases,scenario.target,...Object.keys(scenario.districts),...Object.values(scenario.garrisons)])
 assert.ok(map.sites.some(s=>s.type==='city'&&s.id===id),id);
for(const list of scenario.troops)for(const name of list.split(' '))assert.ok(data.officers[name],name);
console.log('V0.3 campaign map and configuration passed');
async function browserTest(){
 const {chromium}=require('../dist/lib/playwright/driver/package');
 const browser=await chromium.launch({channel:'chrome'});
 try{
  console.log('Chrome '+browser.version()+' · Node '+process.version);
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport}),errors=[];
   const cdp=await page.context().newCDPSession(page);
   page.on('pageerror',error=>{errors.push(error.message);console.error('Browser error',error.message)});
   const url=new URL('file:///'+path.join(root,'battle.html').replaceAll('\\','/'));url.search='?scenario=asia-v03';
   const start=Date.now();await page.goto(url.href);await page.locator('#setup[open]').waitFor();
   const setupMs=Date.now()-start,launch=Date.now();await page.locator('#launch').click({timeout:60000});
   await page.waitForFunction(()=>document.getElementById('turn').textContent.includes('第 1 轮'),null,{timeout:60000});
   const launchMs=Date.now()-launch,heapAtLaunch=await cdp.send('Runtime.getHeapUsage');
   const enemyPlan=page.locator('#enemyPlan[open]');
   if(await enemyPlan.count())await enemyPlan.locator('button').click();
   const point=await page.evaluate(async()=>{
    await center(sources[0]);
    const p=new DOMPoint(x(sources[0]),y(sources[0])).matrixTransform(document.getElementById('map').getScreenCTM());
    return {x:p.x,y:p.y};
   });
   await page.mouse.click(point.x,point.y);
   await page.locator('#court[open] .courtTabs').getByText('政策',{exact:true}).click();
   await page.locator('#court .backMap').click();
   const turnStart=Date.now();await page.locator('#end').click();
   if(await page.locator('#popup[open]').count())await page.locator('#yes').click();
   await page.waitForFunction(()=>round>=2&&side===player&&!busy,null,{timeout:180000});
   const turnMs=Date.now()-turnStart,heapAfterTurn=await cdp.send('Runtime.getHeapUsage');
   if(await enemyPlan.count())await enemyPlan.locator('button').click();
   const result=await page.evaluate(()=>({n:W,m:H,sites:cities.size,round,full:campaign,
    mapRevision:activeMap.strategicGeography.revision,grain:Grain.forecast(0).cities?.size??[...towns.values()].filter(c=>c.s===0&&!isGate(c.p)).length,
    heap:performance.memory?.usedJSHeapSize??null}));
   assert.equal(result.n,map.n);assert.equal(result.m,map.m);assert.equal(result.full,true);
   assert.ok(result.sites>10&&result.grain>0);assert.deepEqual(errors,[]);
   const blockedCheck=await page.evaluate(()=>{
    const blocked=cells.filter(i=>activeMap.access?.[i]===0&&!cityCells.has(i)&&!!rules.terrain[land[i]]);
    const neighbors=new Set(near.flat());
    return {count:blocked.length,passable:blocked.some(pass),reachable:blocked.some(i=>neighbors.has(i))};
   });
   assert.ok(blockedCheck.count>0);assert.equal(blockedCheck.passable,false);assert.equal(blockedCheck.reachable,false);
   await page.locator('#menu').click();await page.locator('#saveGame').click();
   await page.waitForFunction(()=>document.getElementById('saveStatus').textContent.includes('已保存'),null,{timeout:30000});
   await page.reload();await page.locator('#resumeGame').click();
   try{await page.waitForFunction(()=>!document.getElementById('setup').open,null,{timeout:10000})}
   catch(error){console.error(await page.evaluate(()=>({resume:document.getElementById('resumeGame').textContent,scenarioId,campaign,revision:activeMap.strategicGeography.revision,keys:Object.keys(localStorage)})));throw error}
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>round>=2));
   console.log(JSON.stringify({viewport,setupMs,launchMs,turnMs,heapAtLaunch,heapAfterTurn,elapsedMs:Date.now()-start,...result}));await page.close();
  }
  await trialBenchmark(browser);
 }finally{await browser.close()}
}
async function trialBenchmark(browser){
 const page=await browser.newPage({viewport:{width:1440,height:900}}),cdp=await page.context().newCDPSession(page);
 const mapData={n:map.n,m:map.m,land:map.land,sites:map.sites,labels:map.labels};
 const config={title:'双基地基线',names:['蜀军','魏军'],bases:scenario.bases.map(id=>map.sites.find(site=>site.id===id).name),mode:'capture',limit:30,
  rosters:[[{name:'诸葛亮',kind:0,hp:12000}],[{name:'曹真',kind:0,hp:12000}]]};
 const payload='asia-trial:'+JSON.stringify({map:mapData,config});
 await page.addInitScript(value=>{window.name=value},payload);
 const url=new URL('file:///'+path.join(root,'battle.html').replaceAll('\\','/'));url.search='?asiaTrial=1';
 const start=Date.now();await page.goto(url.href);await page.locator('#setup[open]').waitFor();
 const setupMs=Date.now()-start,launch=Date.now();await page.locator('#launch').click();
 await page.waitForFunction(()=>round===1&&!document.getElementById('setup').open,null,{timeout:60000});
 const launchMs=Date.now()-launch,heapAtLaunch=await cdp.send('Runtime.getHeapUsage');
 const plan=page.locator('#enemyPlan[open]');if(await plan.count())await plan.locator('button').click();
 const turn=Date.now();await page.locator('#end').click();
 if(await page.locator('#popup[open]').count())await page.locator('#yes').click();
 await page.waitForFunction(()=>round>=2&&side===player&&!busy,null,{timeout:180000});
 console.log(JSON.stringify({mode:'two-base battle only',n:map.n,m:map.m,setupMs,launchMs,turnMs:Date.now()-turn,
  heapAtLaunch,heapAfterTurn:await cdp.send('Runtime.getHeapUsage')}));
 await page.close();
}
if(process.argv.includes('--browser'))browserTest().catch(error=>{console.error(error);process.exitCode=1});
