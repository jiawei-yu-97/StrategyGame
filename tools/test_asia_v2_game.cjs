'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const ctx={};
for(const f of ['officers.js',...require('./scenario_source.cjs').files,'maps/asia-v03.js','asia-strategic.js'])vm.runInNewContext(read(f),ctx,{filename:f});
const original=ctx.AsiaV03Map;
vm.runInNewContext(read('maps/asia-v2.js'),ctx,{filename:'maps/asia-v2.js'});
const map=ctx.AsiaV03Map,rules=vm.runInNewContext('rules',ctx);
const sourceFile=fs.readdirSync(path.join(root,'maps')).find(f=>f.endsWith('V2.asia'));
assert.ok(sourceFile);
const source=JSON.parse(read('maps/'+sourceFile));
const editor=require('../asia-editor.js'),grid=require('../asia-grid.js');
const sourceState=structuredClone(source);
sourceState.sites=[];editor.reconcileWater(sourceState,grid);
const siteTiles=new Set(map.sites.flatMap(s=>Array.from(s.tiles)));
assert.equal(map.n,original.n);assert.equal(map.m,original.m);
const originalIds=new Set(Array.from(original.sites,s=>s.id)),sourceIds=new Set(source.sites.map(s=>s.id));
assert.ok(Array.from(map.sites,s=>s.id).every(id=>sourceIds.has(id)),'游戏站点必须来自主图');
assert.ok([...originalIds].every(id=>map.sites.some(s=>s.id===id)),'旧站点不得丢失');
let checked=0,terrainChecked=0;
for(let i=0;i<map.localLookup.length;i++){
 const k=map.localLookup[i];
 if(source.access[k]!==undefined){assert.equal(map.access[i]??1,source.access[k],String(k));checked++}
 if(!siteTiles.has(i)&&grid.inside(k)){
  const v=editor.cell(sourceState,source.base,k);
  const land=v.water?'水域':v.terrain===6?'平原':editor.landNames[v.terrain]||'平原';
  assert.equal(map.land[i],land,String(k));assert.equal(map.height[i],v.height,String(k));
  assert.equal(map.cover[i],v.cover,String(k));terrainChecked++;
 }
}
assert.ok(checked>0);
assert.deepEqual(Array.from(ctx.AsiaStrategic.validate(map,rules,map.strategicGeography)),[]);
const footprints=new Set(map.sites.filter(s=>s.type==='city').flatMap(s=>Array.from(s.tiles)));
let routes=0;
for(const edge of map.strategicGeography.edges)for(const route of edge.routes){
 routes++;
 for(const tile of route.tiles){
  assert.ok(!footprints.has(tile),String(tile));
  assert.ok(map.access[tile]!==0||map.land[tile]==='水域',String(tile));
 }
}
assert.ok(routes>0);
assert.notEqual(map.strategicGeography.revision,original.strategicGeography.revision);
console.log(JSON.stringify({checked,terrainChecked,routes,blocked:Object.values(map.access).filter(v=>v===0).length,
 isolated:map.strategicGeography.diagnostics.isolatedCities,revision:map.strategicGeography.revision}));
async function browserTest(){
 const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'../dist/lib/playwright/driver/package');
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const url=require('node:url').pathToFileURL(path.join(root,'battle.html'));
   url.search='?scenario=asia-v03&map=v2';
   await page.goto(url.href);await page.locator('#setup[open]').waitFor();
   await page.locator('#launch').click({timeout:60000});
   await page.waitForFunction(()=>round===1&&!document.getElementById('setup').open,null,{timeout:60000});
   assert.equal(await page.evaluate(()=>activeMap.strategicGeography.revision),map.strategicGeography.revision);
   const plan=page.locator('#enemyPlan[open]');if(await plan.count())await plan.locator('button').click();
   await page.locator('#end').click();
   if(await page.locator('#popup[open]').count())await page.locator('#yes').click();
   await page.waitForFunction(()=>round>=2&&side===player&&!busy,null,{timeout:180000});
   assert.deepEqual(errors,[]);console.log('Browser passed',viewport);await page.close();
  }
 }finally{await browser.close()}
}
if(process.argv.includes('--browser'))browserTest().catch(e=>{console.error(e);process.exitCode=1});
