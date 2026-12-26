// 在独立 VM 内验证剧本差异、保存重读及双模式开局，不写游戏数据。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const sources=['officers.js','game-data.js','maps/qinchuan-10km-v2.js'];
function context(search='',trial=null,saved=null,game=false){
 const c=vm.createContext({URLSearchParams,location:{search},studioTrial:trial});
 for(const file of sources){
  let code=read(file);
  if(file==='game-data.js'&&saved){
   const marker='const studioScenarios={};';
   assert.ok(code.includes(marker));
   code=code.replace(marker,'const studioScenarios='+JSON.stringify(saved)+';');
  }
  vm.runInContext(code,c,{filename:file});
 }
 if(game)vm.runInContext(read('battle.js'),c,{filename:'battle.js'});
 return c;
}
const run=(c,code)=>vm.runInContext(code,c);
const plain=x=>JSON.parse(JSON.stringify(x));
const ref=context();
const ids=plain(run(ref,'StudioScenarioRuntime.ids'));
assert.deepEqual(ids,plain(run(ref,'Object.keys(cityData)')));
{
 const invalid=plain(run(ref,'StudioScenarioRuntime.base("hanzhong")'));
 const n=invalid.roster[0][0];
 invalid.stationed[n]=[0,Object.keys(invalid.cities)[0]];
 invalid.deployment.battle={[n]:-1};
 invalid.scenario.free[0]+=' '+n;
 const errors=plain(run(ref,'StudioScenarioRuntime.validate('+JSON.stringify(invalid)+')'));
 assert.ok(errors.some(e=>e.includes('重复武将')));
 assert.ok(errors.some(e=>e.includes('部署格无效')));
 const free=plain(run(ref,'Object.keys(officers)')).find(name=>
  !invalid.roster.some(r=>r[0]===name)&&!(invalid.scenario.free||[]).some(g=>String(g).split(/\s+/).includes(name))&&
  !Object.values(invalid.districts).some(d=>d[1]===name)&&!invalid.scenario.governors.includes(name));
 const reserved=plain(run(ref,'StudioScenarioRuntime.base("hanzhong")'));
 reserved.unaffiliated[free]=reserved.scenario.bases[0];
 const patch=plain(run(ref,'StudioScenarioRuntime.diff(StudioScenarioRuntime.base("hanzhong"),'+JSON.stringify(reserved)+')'));
 const resolved=plain(run(ref,'StudioScenarioRuntime.resolve("hanzhong",'+JSON.stringify(patch)+')'));
 assert.equal(resolved.unaffiliated[free],reserved.scenario.bases[0]);
 assert.deepEqual(plain(run(ref,'StudioScenarioRuntime.validate('+JSON.stringify(resolved)+')')),[]);
 resolved.unaffiliated[resolved.roster[0][0]]='不存在的城';
 const bad=plain(run(ref,'StudioScenarioRuntime.validate('+JSON.stringify(resolved)+')'));
 assert.ok(bad.some(e=>e.includes('重复武将')));
 assert.ok(bad.some(e=>e.includes('未知城关')));
}
let count=0;
for(const id of ids){
 const base=plain(run(ref,'StudioScenarioRuntime.base('+JSON.stringify(id)+')'));
 assert.deepEqual(plain(run(ref,'StudioScenarioRuntime.validate(StudioScenarioRuntime.base('+JSON.stringify(id)+'))')),[],id);
 const city=Object.keys(base.cities)[0], pop=base.cities[city].pop+123;
 const edited=plain(base);
 edited.cities[city].pop=pop;
 // 两名部队武将改为同一己方城市出发。
 const units=edited.roster.filter(r=>r[1]===0).slice(0,2);
 assert.equal(units.length,2);
 const home=Object.keys(edited.cities).find(n=>(edited.districts[n]?.[0]??(edited.scenario.bases.indexOf(n)===0?0:-1))===0&&n!==units[0][2])||units[0][2];
 for(const r of units)r[2]=home;
 const deploy=plain(run(ref,'battleMap.land.map((land,p)=>[land,p]).filter(([land,p])=>!!rules.terrain[land]&&!battleMap.sites.some(s=>s.tiles.includes(p))).slice(0,2).map(x=>x[1])'));
 edited.deployment.battle=Object.fromEntries(units.map((r,i)=>[r[0],deploy[i]]));
 const station=plain(run(ref,'Object.keys(officers)')).find(n=>!edited.roster.some(r=>r[0]===n)&&
  !(edited.scenario.free||[]).some(f=>String(f).split(/\s+/).includes(n))&&!(edited.scenario.governors||[]).includes(n));
 assert.ok(station);
 edited.stationed[station]=[0,home];
 const diff=plain(run(ref,'StudioScenarioRuntime.diff('+JSON.stringify(base)+','+JSON.stringify(edited)+')'));
 const copyId='custom_'+id;
 const patch={$base:id,...diff};
 const modeFull=plain(base),modeBattle=plain(base);
 modeFull.cities[city].pop=pop+10;
 modeBattle.cities[city].pop=pop+20;
 const modePatch={$base:id,$modes:{
  full:plain(run(ref,'StudioScenarioRuntime.diff('+JSON.stringify(base)+','+JSON.stringify(modeFull)+')')),
  battle:plain(run(ref,'StudioScenarioRuntime.diff('+JSON.stringify(base)+','+JSON.stringify(modeBattle)+')'))
 }};
 for(const [mode,expected] of [['full',pop+10],['battle',pop+20]]){
  const c=context('?scenario='+copyId+(mode==='full'?'&full':''),null,{[copyId]:modePatch},true);
  run(c,'initField(0,1)');
  assert.equal(run(c,'towns.get(siteByName.get('+JSON.stringify(city)+').tiles[0]).pop'),expected,id+' '+mode);
 }
 const valid=run(ref,'StudioScenarioRuntime.validate('+JSON.stringify(edited)+')');
 assert.equal(valid.length,0,id+': '+JSON.stringify(valid));
 for(const scenarioId of [id,copyId]){
  const p=scenarioId===id?diff:patch;
  for(const full of [false,true]){
   for(const saved of [false,true]){
    const query='?scenario='+scenarioId+(full?'&full':'');
    const c=context(query,saved?null:{id:scenarioId,patch:p},saved?{[scenarioId]:p}:null,true);
    run(c,'initField(0,1)');
    const result=plain(run(c,'({campaign, pop:towns.get(siteByName.get('+JSON.stringify(city)+').tiles[0]).pop, free:towns.get(siteByName.get('+JSON.stringify(home)+').tiles[0]).free, positions:army.map(u=>[roster[u.id][0],u.p]), homes:roster.map(r=>[r[0],r[2]]), cityPositions:[...siteByName].map(([n,s])=>[n,s.tiles[0]])})'));
    assert.equal(result.campaign,full);
    assert.equal(result.pop,pop,id+' city '+scenarioId);
    assert.ok(result.free.includes(station),id+' stationed');
    const positions=new Map(result.positions), homes=new Map(result.homes), sites=new Map(result.cityPositions);
    for(const r of units){
     assert.equal(homes.get(r[0]),home);
     if(full)assert.equal(positions.get(r[0]),sites.get(home),id+' home');
     else assert.equal(positions.get(r[0]),edited.deployment.battle[r[0]],id+' battle placement');
    }
    count++;
   }
  }
 }
}
console.log('剧本编辑、复制、保存重读及双模式开局通过：'+count+' 组');

async function browserCheck(){
 const {spawn}=require('node:child_process');
 let playwright;
 try{playwright=require('playwright')}catch{playwright=require('../dist/lib/playwright/driver/package')}
 const {chromium}=playwright;
 const port=18792, url='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['tools/studio.cjs'],{cwd:root,env:{...process.env,STUDIO_PORT:String(port)},stdio:'pipe'});
 let browser;
 try {
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('服务器启动超时')),10000);
   server.stdout.on('data',()=>{clearTimeout(timer);resolve()});
   server.once('exit',code=>{clearTimeout(timer);reject(Error('服务器退出 '+code))});
   server.once('error',reject)
  });
  browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'/studio.html?tab=scenarios');
  await page.locator('[data-action="copy"]').click();
  const id=await page.locator('[data-action="scenario"]').inputValue();
  const site=await page.locator('[data-action="site"]').inputValue();
  assert.match(id,/^custom/);
  await page.locator('[data-action="separate"]').check();
  const pop=page.locator('[data-field="city.pop"]');
  await pop.fill('123456');await pop.dispatchEvent('change');
  await page.locator('[data-action="openAdd"]').click();
  const options=await page.locator('[data-action="addOfficer"] option').allTextContents();
  assert.ok(options.length>=2);
  await page.locator('[data-action="addOfficer"]').selectOption(options.slice(0,2));
  await page.locator('[data-action="addHp"]').fill('1000');
  await page.locator('[data-action="add"]').click();
  await page.locator('[data-action="openAdd"]').click();
  const stationNames=(await page.locator('[data-action="addOfficer"] option').allTextContents()).slice(0,2);
  await page.locator('[data-action="addOfficer"]').selectOption(stationNames);
  await page.locator('[data-action="addRole"]').selectOption('station');
  const stationCity=await page.locator('[data-action="addCity"]').inputValue();
  assert.ok(stationCity);
  await page.locator('[data-action="add"]').click();
  const draft=await page.evaluate(()=>JSON.parse(localStorage.getItem('studio.draft.v1')).data.scenarios);
  const resolved=await page.evaluate(id=>StudioScenarioRuntime.resolve(id,JSON.parse(localStorage.getItem('studio.draft.v1')).data.scenarios[id],'full'),id);
  assert.ok(options.slice(0,2).every(n=>resolved.roster.some(r=>r[0]===n)));
  assert.ok(stationNames.every(n=>resolved.stationed[n]?.[1]===stationCity));
  const convertible=options.slice(0,2).find(n=>!Object.values(resolved.districts).some(d=>d[1]===n)&&!resolved.scenario.governors.includes(n));
  assert.ok(convertible);
  await page.locator('[data-role="'+convertible+'"]').selectOption('unaffiliated');
  await page.locator('[data-action="rosterCity"]').selectOption(stationCity);
  await page.locator('[data-move="'+convertible+'"]').selectOption(stationCity);
  const after=await page.evaluate(id=>StudioScenarioRuntime.resolve(id,JSON.parse(localStorage.getItem('studio.draft.v1')).data.scenarios[id],'full'),id);
  assert.equal(after.unaffiliated[convertible],stationCity);
  assert.ok(!after.roster.some(r=>r[0]===convertible));
  assert.equal(await page.locator('[data-role="'+convertible+'"]').count(),1);
  await page.locator('[data-action="rosterCity"]').selectOption('');
  await page.locator('[data-role="'+convertible+'"]').selectOption('troop');
  assert.ok(draft[id].$modes.full);
  await page.locator('[data-action="mode"]').selectOption('battle');
  await page.locator('[data-action="separate"]').check();
  await page.locator('[data-field="city.pop"]').fill('654321');
  await page.locator('[data-field="city.pop"]').dispatchEvent('change');
  const popupPromise=page.waitForEvent('popup');
  await page.locator('[data-action="play"]').click();
  const popup=await popupPromise;
  popup.on('pageerror',e=>errors.push(e.message));
  await popup.waitForURL('**/battle.html?**');
  await popup.waitForLoadState('load');
  assert.ok(popup.url().includes('scenario='+id));
  assert.ok(!popup.url().includes('&full'));
  const battlePop=await popup.evaluate(site=>{initField(0,1);return towns.get(siteByName.get(site).tiles[0]).pop},site);
  assert.equal(battlePop,654321);
  assert.deepEqual(errors,[]);
  await page.reload();
  await page.locator('[data-action="scenario"]').selectOption(id);
  await page.locator('[data-action="mode"]').selectOption('full');
  await page.locator('[data-action="separate"]').check();
  assert.equal(await page.locator('[data-field="city.pop"]').inputValue(),'123456');
  const fullPromise=page.waitForEvent('popup');
  await page.locator('[data-action="play"]').click();
  const full=await fullPromise;
  full.on('pageerror',e=>errors.push(e.message));
  await full.waitForURL('**/battle.html?**');await full.waitForLoadState('load');
  assert.ok(full.url().includes('&full'));
  const fullData=await full.evaluate(({site,stationCity})=>{initField(0,1);return {pop:towns.get(siteByName.get(site).tiles[0]).pop,names:roster.map(r=>r[0]),free:towns.get(siteByName.get(stationCity).tiles[0]).free}},{site,stationCity});
  assert.equal(fullData.pop,123456);
  assert.ok(options.slice(0,2).every(n=>fullData.names.includes(n)));
  assert.ok(stationNames.every(n=>fullData.free.includes(n)));
  assert.deepEqual(errors,[]);
  await page.locator('[data-page="map"]').click();
  assert.ok(await page.locator('header nav').first().isVisible());
  assert.equal(await page.locator('header strong').first().textContent(),'山河志 创作坊');
  assert.ok(await page.locator('[data-map-page="map"]').isVisible());
  const national=page.frameLocator('#frame-map');
  await national.locator('#status').filter({hasText:'主图已载入'}).waitFor({state:'visible',timeout:30000});
  assert.equal(await national.locator('header .bar > strong').isVisible(),false);
  assert.equal(await national.locator('header nav').isVisible(),false);
  await page.locator('[data-map-page="qin"]').click();
  const map=page.frameLocator('#frame-qin');
  const sites=map.locator('#siteList');
  await sites.waitFor({state:'visible',timeout:30000});
  const siteOption=await sites.locator('option').evaluateAll(options=>options.find(o=>o.textContent.startsWith('成都'))?.value);
  assert.ok(siteOption);
  await sites.selectOption(siteOption);
  const frame=page.frames().find(f=>f.url().includes('editor.html?map=qinchuan'));
  assert.ok(frame);
  const linked=frame.getByRole('button',{name:'汉中之战',exact:true});
  await linked.waitFor({state:'visible'});
  await page.locator('[data-page="colors"]').click();
  await page.frameLocator('#frame-colors').locator('#colorView').waitFor({state:'visible'});
  await page.locator('[data-page="map"]').click();
  await page.locator('[data-map-page="qin"]').click();
  assert.ok(await linked.isVisible());
  await linked.click();
  assert.equal(await page.locator('[data-action="site"]').inputValue(),'成都');
  await page.setViewportSize({width:390,height:844});
  const card=page.locator('.scenario-card').filter({has:page.locator('[data-check]:not(:disabled)')}).first();
  await card.locator('summary').click();
  const cardName=await card.getAttribute('data-officer');
  await card.locator('[data-check]').check();
  const selectedCard=page.locator('.scenario-card').filter({has:page.locator('[data-check="'+cardName+'"]')});
  assert.equal(await selectedCard.getAttribute('open'),'');
  assert.ok(await selectedCard.locator('[data-check]').isChecked());
  assert.ok(await page.locator('[data-action="bulkCityApply"]').isVisible());
  await page.locator('[data-action="uncheck"]').click();
  assert.equal(await page.locator('.studio-roster-table').count(),0);
  await page.locator('[data-page="map"]').click();
  await page.locator('[data-map-page="qin"]').click();
  await sites.waitFor({state:'visible'});
  await sites.selectOption(siteOption);
  await linked.waitFor({state:'visible'});
  await page.locator('[data-page="colors"]').click();
  await page.frameLocator('#frame-colors').locator('#colorView').waitFor({state:'visible'});
  await page.locator('[data-page="map"]').click();
  await page.locator('[data-map-page="qin"]').click();
  assert.ok(await linked.isVisible());
  assert.deepEqual(errors,[]);
  console.log('桌面及 390px 地图城关联动、势力切换和地图状态保留通过');
  console.log('Chrome 批量加入、独立模式、复制试玩及草稿重读通过');
 } finally {
  if(browser)await browser.close();
  server.kill();
 }
}
if(process.argv.includes('--browser'))browserCheck().catch(e=>{console.error(e);process.exitCode=1});
