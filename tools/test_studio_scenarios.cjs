// 在独立 VM 内验证剧本差异、保存重读及双模式开局，不写游戏数据。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const catalog=vm.createContext({});
vm.runInContext(read('scenarios/catalog.js'),catalog);
const sources=['scenarios/catalog.js','scenarios/live.js',...catalog.scenarioIds.filter(id=>id!=='hanzhong-donghan').map(id=>'scenarios/'+id+'.js'),'officers.js','game-data.js','grain.js','maps/qinchuan-10km-v2.js','battle-water.js'];
function context(search='',trial=null,saved=null,game=false){
 const c=vm.createContext({URLSearchParams,location:{search},studioTrial:trial});
 for(const file of sources){
  let code=read(file);
  if(file==='game-data.js'&&saved){
   const marker='const studioScenarios=globalThis.studioScenarios ||= {};';
   assert.ok(code.includes(marker));
   code=code.replace(marker,'const studioScenarios=globalThis.studioScenarios='+JSON.stringify(saved)+';');
  }
  vm.runInContext(code,c,{filename:file});
 }
 if(game)vm.runInContext(read('battle.js'),c,{filename:'battle.js'});
 return c;
}
const run=(c,code)=>vm.runInContext(code,c);
const plain=x=>JSON.parse(JSON.stringify(x));
const ref=context();
const ids=plain(run(ref,'Object.keys(cityData)')).filter(id=>id!=='hanzhong'&&!run(ref,'StudioScenarioRuntime.base('+JSON.stringify(id)+').scenario.map'));
// 汉中地图剧本需加载地图提供器，不能套用下方秦川战斗地图测试。
const mapIds=plain(run(ref,'Object.keys(cityData)')).filter(id=>id!=='hanzhong'&&run(ref,'StudioScenarioRuntime.base('+JSON.stringify(id)+').scenario.map'));
if(mapIds.length){const studio=require('./studio.cjs'), mapRun=studio.inspect(studio.source()).run;for(const id of mapIds)for(const mode of ['full','battle'])assert.deepEqual(plain(mapRun('StudioScenarioRuntime.validate(StudioScenarioRuntime.resolve('+JSON.stringify(id)+',studioScenarios['+JSON.stringify(id)+'],'+JSON.stringify(mode)+'))')),[],id+' '+mode)}
assert.ok(plain(run(ref,'StudioScenarioRuntime.ids')).filter(id=>id!=='hanzhong-donghan').every(id=>ids.includes(id)||mapIds.includes(id)));
// 等级采用累计经验阈值，边界前后必须正确。
for(let level=1;level<=20;level++){
 const xp=run(ref,'StudioScenarioRuntime.xpForLevel('+level+')');
 assert.equal(xp,level*(level-1)/2);
 assert.equal(run(ref,'StudioScenarioRuntime.level('+xp+')'),level);
 if(level>1)assert.equal(run(ref,'StudioScenarioRuntime.level('+(xp-1)+')'),level-1);
}
{
 const base=plain(run(ref,'StudioScenarioRuntime.base("guanzhong")'));
 assert.equal(base.cities.长安.grain,517200);
 assert.equal(base.cities.冀县.grain,519000);
 const old={cities:{长安:{pop:50000},冀县:{grain:5}}};
 const migrated=plain(run(ref,'StudioScenarioRuntime.resolve("guanzhong",'+JSON.stringify(old)+')'));
 assert.equal(migrated.cities.长安.grain,600000,'旧人口补丁应按旧倍数迁移');
 assert.equal(migrated.cities.冀县.grain,173000,'旧倍数补丁应迁移为总量');
 const total={...old,$grainUnits:'total'};
 const modern=plain(run(ref,'StudioScenarioRuntime.resolve("guanzhong",'+JSON.stringify(total)+')'));
 assert.equal(modern.cities.长安.grain,517200,'新人口补丁不得改变粮食');
 assert.equal(modern.cities.冀县.grain,5);
}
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
 // 粮食是独立总量，修改人口不会改变开局粮。
 const grain=base.cities[city].grain;
 assert.equal(edited.cities[city].grain,grain);
 edited.cities[city].grain=grain+777;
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
 const diff={...plain(run(ref,'StudioScenarioRuntime.diff('+JSON.stringify(base)+','+JSON.stringify(edited)+')')),$grainUnits:'total'};
 const copyId='custom_'+id;
 const patch={$base:id,...diff};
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
    run(c,'Grain.init()');
    assert.equal(run(c,'towns.get(siteByName.get('+JSON.stringify(city)+').tiles[0]).grain'),grain+777,id+' 独立粮量');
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
 const port=18792,url='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['tools/studio.cjs'],{cwd:root,env:{...process.env,STUDIO_PORT:String(port)},stdio:'pipe'});
 let browser;
 try{
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('服务器启动超时')),10000);
   server.stdout.on('data',()=>{clearTimeout(timer);resolve()});
   server.once('exit',code=>{clearTimeout(timer);reject(Error('服务器退出 '+code))});
   server.once('error',reject)
  });
  browser=await playwright.chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const edit=(type,id,key)=>page.locator('[data-edit="'+type+'"][data-id="'+id+'"][data-key="'+key+'"]');
  const act=(action,id='')=>page.locator('[data-act="'+action+'"][data-id="'+id+'"]');
  const fill=async(locator,value)=>{await locator.fill(String(value));await locator.blur()};
  const resolved=()=>page.evaluate(()=>{
   const draft=JSON.parse(localStorage.getItem('studio.draft.v1')).data.scenarios;
   const id=document.querySelector('[data-action="scenario"]').value;
   return StudioScenarioRuntime.resolve(id,draft[id]);
  });
  await page.goto(url+'/studio.html?tab=scenarios');
  await act('copy').click();
  const id=await page.locator('[data-action="scenario"]').inputValue();
  assert.match(id,/^custom/);
  for(const section of ['factions','cities','officers','armies','settings']){
   assert.equal(await page.locator('[data-section="'+section+'"]').count(),1);
  }
  const city=await page.locator('[data-city-row]:has([data-key="pop"])').first().getAttribute('data-city-row');
  const cityRow=page.locator('[data-city-row="'+city+'"]');
  for(const key of ['pop','pros','cash','grain','res','gear0','gear1','gear2','owner','governor']){
   assert.equal(await cityRow.locator('[data-key="'+key+'"]').count(),1,'同一城关表 '+key);
  }
  const initial=await resolved(),grain=initial.cities[city].grain;
  await fill(edit('city',city,'pop'),123456);
  assert.equal((await resolved()).cities[city].grain,grain,'人口变化不得改粮');
  await fill(edit('city',city,'grain'),987654);
  assert.equal((await resolved()).cities[city].pop,123456);
  assert.equal((await resolved()).cities[city].grain,987654);
  await act('city-map',city).click();
  assert.ok(await page.locator('.scenario-map').isVisible());
  await act('map-close').click();
  await act('city-armies',city).click();
  assert.equal(await page.locator('[data-filter="army"]').inputValue(),city);
  await page.locator('[data-filter="army"]').selectOption('');
  const armyRow=page.locator('[data-army-row]').first(),name=await armyRow.getAttribute('data-army-row');
  const previous=(await resolved()).roster.find(r=>r[0]===name);
  const oldLevel=await edit('army',name,'level').inputValue();
  await fill(edit('army',name,'level'),oldLevel);
  assert.equal((await resolved()).roster.find(r=>r[0]===name)[5],previous[5]);
  await fill(edit('army',name,'level'),8);
  assert.equal((await resolved()).roster.find(r=>r[0]===name)[5],28);
  await fill(edit('army',name,'hp'),1234);
  assert.equal((await resolved()).roster.find(r=>r[0]===name)[4],1234);
  await page.locator('[data-draft="faction"]').fill('测试地方势力');
  await act('faction-add').click();
  const added=await resolved();
  assert.ok(added.scenario.locals.includes('测试地方势力'));
  const side=added.scenario.names.length+added.scenario.locals.indexOf('测试地方势力');
  await edit('city',city,'owner').selectOption(String(side));
  assert.equal((await resolved()).districts[city][0],side);
  await act('faction-remove',String(side)).click();
  const removed=await resolved();
  assert.ok(!removed.scenario.locals.includes('测试地方势力'));
  assert.equal(removed.districts[city][0],-1);
  await edit('city',city,'owner').selectOption(String(initial.districts[city]?.[0]??initial.scenario.bases.indexOf(city)));
  const candidate=await page.locator('[data-draft="army"] option').evaluateAll(els=>els.map(e=>e.value).filter(Boolean));
  assert.ok(candidate.length);
  await page.locator('[data-draft="army"]').selectOption(candidate[0]);
  await act('army-add').click();
  assert.ok((await resolved()).roster.some(r=>r[0]===candidate[0]));
  await act('army-remove',candidate[0]).click();
  assert.ok(!(await resolved()).roster.some(r=>r[0]===candidate[0]));
  await edit('officer',candidate[0],'home').selectOption(city);
  const moved=await resolved();
  assert.equal(moved.unaffiliated[candidate[0]]??moved.stationed[candidate[0]]?.[1],city);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.locator('[data-section="cities"] .scenario-table-wrap').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'手机页面不应横向溢出');
  await page.locator('[data-filter="city"]').selectOption(city);
  assert.equal(await page.locator('[data-city-row]').count(),1);
  await fill(edit('city',city,'grain'),1234567);
  assert.equal((await resolved()).cities[city].grain,1234567);
  await page.reload();
  await page.locator('[data-action="scenario"]').selectOption(id);
  assert.equal(await edit('city',city,'grain').inputValue(),'1234567');
  const popupPromise=page.waitForEvent('popup');
  await act('play').click();
  const popup=await popupPromise;
  await popup.waitForURL('**/battle.html?**');
  await popup.waitForLoadState('load');
  const game=await popup.evaluate(n=>{
   initField(0,1);Grain.init();
   const town=towns.get(siteByName.get(n).tiles[0]);
   return [town.pop,town.grain];
  },city);
  assert.deepEqual(game,[123456,1234567]);
  await popup.close();
  await page.setViewportSize({width:1280,height:800});
  const legacyTitle=await page.evaluate(()=>StudioScenarioRuntime.allCatalog(globalThis.studioScenarios||{}).find(x=>x.id==='hanzhong-legacy').title);
  await page.locator('[data-page="map"]').click();
  await page.locator('[data-map-page="qin"]').click();
  const map=page.frameLocator('#frame-qin');
  const sites=map.locator('#siteList');
  await sites.waitFor({state:'visible',timeout:30000});
  const chengdu=await sites.locator('option').evaluateAll(els=>els.find(e=>e.textContent.startsWith('成都'))?.value);
  assert.ok(chengdu);
  await sites.selectOption(chengdu);
  await map.getByRole('button',{name:legacyTitle,exact:true}).click();
  assert.equal(await page.locator('[data-filter="city"]').inputValue(),'成都');
  assert.deepEqual(errors,[]);
  console.log('Chrome 同表经济军事、等级、独立粮量、势力联动和 390px 草稿重读通过');
 }finally{
  if(browser)await browser.close();
  server.kill();
 }
}
if(process.argv.includes('--browser'))browserCheck().catch(e=>{console.error(e);process.exitCode=1});
