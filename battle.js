'use strict';
const activeMap=globalThis.AsiaTrial?.map||globalThis.AsiaV03Map||battleMap;
const W=activeMap.n,H=activeMap.m,pos=(c,r)=>r*W+c,cells=Array.from({length:W*H},(_,i)=>i),
 row=i=>Math.floor(i/W),col=i=>i%W,
 // Odd columns sit half a row lower. Each lateral step covers half a row vertically.
 gridRow=i=>row(i)+(col(i)&1)/2,
 dist=(i,j)=>{
  const dx=Math.abs(col(i)-col(j));
  return dx+Math.max(0,Math.abs(gridRow(i)-gridRow(j))-dx/2)
 };
const siteByName=new Map(activeMap.sites.map(s=>[s.name,s]));
const siteById=new Map(activeMap.sites.filter(s=>s.id).map(s=>[s.id,s]));
const findSite=key=>siteByName.get(key)||siteById.get(key);
function anchor(name,type){
 const site=findSite(name);
 if(!site||type&&site.type!==type)throw Error('汉中之战缺少'+name);
 return site.tiles[0]
}
// 每将配置兵种、兵力、经验；完全版驻城，战斗版按各路集结位置展开。
const requestedScenarioId=typeof location==='undefined'?null:new URLSearchParams(location.search).get('scenario');
const asiaValidation=requestedScenarioId==='asia-v03';
const isAsiaV03=asiaValidation||!!globalThis.HanzhongV2;
const studioId=globalThis.AsiaTrial?'asia-trial':requestedScenarioId==='hanzhong'?(globalThis.HanzhongMap?'hanzhong-donghan':'hanzhong-legacy'):requestedScenarioId||globalThis.defaultScenarioId||(globalThis.HanzhongMap?'hanzhong-donghan':globalThis.HanzhongV2?'hanzhong-v2':'hanzhong-legacy');
const studioPatch=typeof studioScenarios!=='undefined'?(globalThis.studioTrial?.id===studioId?globalThis.studioTrial.patch:studioScenarios[studioId]):null;
// 浏览器入口固定玩法，离线模拟器仍可显式对照两种规则。
const campaign=isAsiaV03?true:globalThis.AsiaTrial||typeof document==='undefined'
 ?typeof location!=='undefined'&&new URLSearchParams(location.search).has('full')
 :StudioScenarioRuntime.modeFor(studioId,studioPatch)==='full';
const scenarioFamily=globalThis.AsiaTrial?'asia':studioPatch?.$base||studioId;
const studioSnapshot=!asiaValidation&&!globalThis.AsiaTrial&&typeof globalThis.StudioScenarioRuntime!=='undefined'?globalThis.StudioScenarioRuntime.apply(studioId,studioPatch,campaign?'full':'battle'):null;
if(studioSnapshot&&globalThis.HanzhongMap){
 const mapHome=n=>siteById.get(hanzhongV2Config.places[n])?.name||n;
 for(const row of studioSnapshot.roster)row[2]=mapHome(row[2]);
 for(const entry of Object.values(studioSnapshot.stationed||{}))entry[1]=mapHome(entry[1]);
}
const legacyScenario=globalThis.StudioScenarioRuntime.base('hanzhong').scenario;
const scenarioId=studioId;
const scenario=studioSnapshot?.scenario??(asiaValidation?asiaV03Scenario:globalThis.AsiaTrial?.scenario||(Object.hasOwn(scenarios,scenarioId)?scenarios[scenarioId]:null));
const northern=scenarioFamily==='qishan';
const invasion=scenarioFamily==='shu';
if(invasion){
 // 雒城位于涪县至成都之间，仅在入蜀剧本增设。
 const p=pos(12,43);
 siteByName.set('雒城',{name:'雒城',type:'fort',displayName:'雒城 · 城寨',tiles:[p]})
}
if(scenarioFamily==='jieting')siteByName.set('街亭',{name:'街亭',type:'fort',displayName:'街亭 · 城寨',tiles:[pos(28,4)]});
if(scenario)rules.hold=scenario.hold;
const city=anchor(scenario?.target??legacyScenario.target),sources=(scenario?.bases??legacyScenario.bases).map(n=>anchor(n));
const gate=scenario&&!['hanzhong','hanzhong-legacy','hanzhong-donghan','hanzhong-v2'].includes(scenarioFamily)?city:anchor('阳平关','pass');
const names=[...(scenario?.names??legacyScenario.names),...(scenario?.locals??[])];
const objectiveText=scenario?.objectiveText||scenario&&(invasion?'刘备军攻占成都，或刘璋军攻占剑门关即胜。':
 northern?'蜀军守住南郑并连续占领冀县三个完整轮次，或守住南郑并攻占长安。魏军攻占南郑即胜。':
 '蜀军连续占领冀县'+rules.hold+'个完整轮次获胜，魏军攻占南郑即胜。')+
 (scenario.limit?'第'+scenario.limit+'轮结束仍未分胜负则魏军胜。':'');
// Scenario rules expose roles and live progress. Controllers never need map or scenario names.
function victoryObjectives(){
 const goals=battleObjectives();
 // Field armies can outlive their last garrison. Give both controllers a
 // reachable pursuit objective without changing the victory check.
 for(const s of [0,1])if(!goals.some(g=>g.side===s||g.type==='hold')){
  const enemy=living(1-s);
  if(!enemy.length)continue;
  const range=c=>Math.min(...enemy.map(u=>dist(u.p,c.p)));
  const target=[...towns.values()].sort((a,b)=>range(a)-range(b))[0];
  if(target)goals.push({side:s,type:'clear',p:target.p})
 }
 if(!campaign)return goals;
 // 已达成或逾期的战役目标退出规划，随后拓展至尚未统一的城市与守军。
 const active=goals.filter(g=>g.type==='hold'?held<g.required&&(!g.limit||round<=g.limit):g.type==='defend'?round<=scenario.limit:towns.get(g.p).s!==g.side);
 for(const s of [0,1])if(!active.some(g=>g.side===s)){
  for(const c of towns.values())if(c.s!==s&&(!isGate(c.p)||cityStrength(c)))active.push({side:s,type:'clear',p:c.p});
  if(!active.some(g=>g.side===s)){
   const remaining=army.filter(u=>u.hp&&u.s!==s);
   const range=c=>Math.min(...remaining.map(u=>dist(u.p,c.p)));
   const target=[...towns.values()].sort((a,b)=>range(a)-range(b))[0];
   active.push({side:s,type:'clear',p:target.p})
  }
 }
 return active
}
function battleObjectives(){
 if(globalThis.AsiaTrial&&scenario.objectiveMode==='asiaCapture')return [0,1].map(s=>({side:s,type:'capture',p:sources[1-s]}));
 if(scenario?.objectiveMode==='elimination')return [0,1].flatMap(s=>[...towns.values()].filter(c=>c.s===1-s&&cityStrength(c)).map(c=>({side:s,type:'clear',p:c.p})));
 if(scenario?.objectiveMode)return [{side:0,type:'capture',p:city},{side:1,type:'defend',p:city}];
 const objectives=[{side:1,type:'capture',p:sources[0]}];
 if(scenario?.captureBase||secured)objectives.push({side:0,type:'capture',p:sources[1],requires:scenario?.requireBase?sources[0]:null});
 if(scenario?.holdVictory!==false&&!secured)objectives.push({side:0,type:'hold',p:city,required:rules.hold,progress:held,limit:scenario?.limit,requires:scenario?.requireBase?sources[0]:null});
 if(secured)for(const c of towns.values())if(c.s===1&&cityStrength(c))objectives.push({side:0,type:'clear',p:c.p});
 return objectives
}
function defeated(s){
 return !army.some(u=>u.hp>0&&u.s===s)&&![...towns.values()].some(c=>c.s===s&&c.res>0)
}
function scenarioResult(end){
 if(globalThis.AsiaTrial){
  if(scenario.objectiveMode==='asiaCapture')for(const s of [0,1])if(towns.get(sources[1-s]).s===s)return [s,'攻占'+place(sources[1-s])];
  for(const s of [0,1])if(defeated(1-s))return [s,'全歼'+names[1-s]];
  if(end&&round>=scenario.limit)return [1,'守至期限'];
  return
 }
 if(scenario.objectiveMode){
  if(scenario.objectiveMode!=='elimination'&&cityOwner()===0)return [0,'攻占'+place(city)];
  for(const s of [0,1])if(defeated(1-s))return [s,'全歼'+names[1-s]];
 }
 for(const g of battleObjectives()){
  if(g.requires!=null&&towns.get(g.requires).s!==g.side)continue;
  if(g.type==='capture'&&towns.get(g.p).s===g.side)
   return [g.side,(g.requires==null?'':'守住'+place(g.requires)+'并')+'攻占'+place(g.p)];
  if(end&&g.type==='hold'&&continuous&&controls()&&++held>=g.required)return [g.side,'稳守'+place(g.p)+'达成目标']
 }
 if(end&&round>=scenario.limit)return [1,'守至期限']
}
const locations=Object.fromEntries(activeMap.labels.map(({i,name})=>[i,name]));
const cities=new Map(),siteAt=new Map(),land=activeMap.land.slice();
const waterTerrain={land};
const siteTerrain=site=>site.type==='city'?'城池':site.type==='fort'?'城寨':'关隘';
const unitKind=(u,p=u.p)=>BattleWater.effectiveKind(waterTerrain,p,u.k);
const unitRange=(u,p=u.p)=>rules.range[unitKind(u,p)];
const movementCost=(u,p)=>{
 const k=BattleWater.effectiveKind(waterTerrain,p,u.k);
 return rules.terrain[land[p]][0][k]*rules.move[u.k]/rules.move[k]
};
for(const site of siteByName.values()){
 const p=site.tiles[0];
 siteAt.set(p,site);locations[p]=site.name;
 cities.set(p,site.tiles);
 for(const i of site.tiles)land[i]=siteTerrain(site);
}
const isGate=i=>siteAt.has(i)&&siteAt.get(i).type!=='city';
const cityCells=new Set([...cities.values()].flat());
const cityDistances=cells.map(i=>Math.min(...cities.get(city).map(p=>dist(i,p))));
const cityDistance=i=>cityDistances[i];
const pass=i=>!cityCells.has(i)&&(BattleWater.isWater(activeMap,i)||activeMap.access?.[i]!==0)&&!!rules.terrain[land[i]];
const near=cells.map(i=>{
 const c=col(i),r=row(i),d=c%2?1:-1;
 return [[c,r-1],[c,r+1],[c-1,r],[c+1,r],[c-1,r+d],[c+1,r+d]]
 .filter(([a,b])=>a>=0&&a<W&&b>=0&&b<H).map(([a,b])=>pos(a,b))
 .filter(j=>pass(j)&&BattleWater.canStep(activeMap,i,j))
});
const perimeter=anchor=>[...new Set(cities.get(anchor).flatMap(p=>near[p]))];
const outskirts=perimeter(city);
const exits=new Map([...cities.keys()].map(i=>[i,perimeter(i)]));
// 只让己方关隘衔接两侧道路。行军可经关，选关隘为终点才驻防。
const adjacentGates=new Map();
for(const [p,around] of exits)if(isGate(p))for(const i of around)
 adjacentGates.set(i,[...(adjacentGates.get(i)??[]),p]);
function roadLinks(i,s){
 const roads=exits.get(i)??near[i],gates=adjacentGates.get(i);
 return gates?[...roads,...gates.filter(p=>towns.get(p).s===s)]:roads
}
// 从本方粮源向阳平关搜索，沿实际可通行的格子展开。
function distances(start,blocked=new Set()){
 const q=start.filter(i=>!blocked.has(i)),d=[];
 for(const i of q)d[i]=0;
 for(const i of q)for(const j of near[i])if(d[j]==null&&!blocked.has(j)){d[j]=d[i]+1;q.push(j)}
 return d
}
const depots=[],deploymentCells=[];
function fieldDeployment(){
 const front=distances(exits.get(gate)),taken=new Set();
 const reserved=new Set(Object.values(studioSnapshot?.deployment?.battle||{}));
 for(const s of [1,0]){
  // 后部署的一方不能穿过敌阵到达关隘另一侧。
  const blocked=new Set(deploymentCells.flatMap(i=>[i,...near[i]]));
  let home=distances(exits.get(sources[s]),blocked);
  if(home.filter(Number.isFinite).length<10)home=distances(exits.get(sources[s]));
  if(!s&&siteByName.has('剑门关')){
   const bridge=exits.get(anchor('剑门关'));
   if(bridge.some(i=>home[i]!=null))home=distances([...exits.get(sources[s]),...bridge],blocked)
  }
  const frontWeight=3;
  const score=i=>(front[i]??dist(i,gate))*frontWeight+home[i];
  const candidates=cells.filter(i=>home[i]!=null&&!taken.has(i)&&(s||i!==gate))
    .sort((a,b)=>score(a)-score(b)||a-b);
  const pick=i=>{taken.add(i);return i};
  const ids=roster.map((_,i)=>i).filter(i=>roster[i][1]===s);
  ids.sort((a,b)=>Number(roster[b][0]==='张郃')-Number(roster[a][0]==='张郃'));
  const opponents=new Set(deploymentCells.filter(Number.isInteger));
  for(const id of ids){
   const custom=studioSnapshot?.deployment?.battle?.[roster[id][0]];
   if(Number.isInteger(custom)&&pass(custom)&&!taken.has(custom)){
    deploymentCells[id]=pick(custom);continue
   }
   const routeCenter=s?null:['马超','魏延','刘封'].includes(roster[id][0])?pos(38,28):pos(29,22);
   const route=routeCenter?distances([routeCenter]):null;
   const available=route?candidates.slice().sort((a,b)=>(route[a]??999)-(route[b]??999)):candidates;
   const i=available.find(i=>!taken.has(i)&&!reserved.has(i)&&(s||front[i]>=3||front[i]==null)&&
     (s||!near[i].some(j=>opponents.has(j))))??candidates.find(i=>!taken.has(i)&&!reserved.has(i));
   if(i==null)throw Error('粮源周围可用格不足，无法部署');
   deploymentCells[id]=pick(i)
  }
  const rear=candidates.filter(i=>!taken.has(i)&&!reserved.has(i)&&!isGate(i)&&!locations[i]&&home[i]<home[deploymentCells[ids[0]]]);
  for(const i of rear.slice(0,2)){
   depots.push(pick(i));land[i]='营垒';locations[i]=names[s]+'粮栈'
  }
 }
}
if(studioSnapshot){
 roster.length=0;
 for(const [name,s,home,kind,hp,xp] of studioSnapshot.roster){
  const v=officers[name];
  roster.push([name,s,home,kind,hp,v.command,v.strength,v.intelligence,v.politics,xp])
 }
}else if(scenario){
 roster.length=0;
 scenario.troops.forEach((list,s)=>list.split(' ').forEach(name=>{
  const v=officers[name],home=scenario.garrisons?.[name]??((scenario.fronts?.[name]==='江州'&&s===1)?'江州':scenario.defenders.includes(name)?scenario.target:scenario.bases[s]);
  const [kind,hp,xp]=scenario.units[name];
  roster.push([name,s,home,kind,hp,v.command,v.strength,v.intelligence,v.politics,xp])
 }))
}
// 战斗版各路军团的集结区域，按可通行距离取最近空格。
function deployColumns(){
 const taken=new Set();
 const reserved=new Set(Object.values(studioSnapshot?.deployment?.battle||{}));
 const supply=sources.map(p=>distances(exits.get(p)));
 for(const [id,[name,s,homeName]] of roster.entries()){
  const custom=studioSnapshot?.deployment?.battle?.[name];
  if(Number.isInteger(custom)&&pass(custom)&&!taken.has(custom)){
   deploymentCells[id]=custom;taken.add(custom);continue
  }
  if(scenario.garrisons?.[name]){deploymentCells[id]=anchor(homeName);taken.add(deploymentCells[id]);continue}
  const east=scenario.fronts?.[name],diversion=scenario.detours?.[name];
  let center;
  if(scenarioFamily==='guanzhong')center=s?pos(33,5):pos(40,6);
  else if(scenarioFamily==='jieting')center=s?city:pos(35,5);
  else if(scenarioFamily==='caozhen')center=s?city:['曹真','张郃'].includes(name)?pos(50,12):pos(39,12);
  else if(s===1&&scenario.defenders.includes(name))center=anchor(homeName);
  else if(invasion)center=east?pos(36,57):s?sources[1]:pos(23,32);
  else if(diversion==='褒斜道')center=s?pos(40,10):pos(37,14);
  else if(diversion)center=s?pos(56,9):pos(50,16);
  else center=s?pos(34,5):pos(26,12);
  const start=exits.get(center)??[center];
  const d=distances(start),home=supply[s];
  const choices=cells.filter(i=>pass(i)&&!taken.has(i)&&!reserved.has(i)&&home[i]!=null);
  choices.sort((a,b)=>(d[a]??100+dist(a,center))-(d[b]??100+dist(b,center))||home[a]-home[b]||a-b);
  if(!choices.length)throw Error('无法部署'+name);
  deploymentCells[id]=choices[0];taken.add(choices[0])
 }
}
function deployAsia(){
 const taken=new Set();
 for(const s of [0,1]){
  const distance=distances(exits.get(sources[s])),target=sources[1-s];
  const choices=cells.filter(i=>pass(i)&&distance[i]!=null)
   .sort((a,b)=>distance[a]-distance[b]||dist(a,target)-dist(b,target)||a-b);
  for(const [id] of roster.entries())if(roster[id][1]===s){
   const p=choices.find(i=>!taken.has(i));
   if(p==null)throw Error('基地周围无法部署部队');
   deploymentCells[id]=p;taken.add(p);
  }
 }
}
if(!campaign){
 if(globalThis.AsiaTrial)deployAsia();
 else if(scenario&&!['hanzhong','hanzhong-legacy','hanzhong-donghan','hanzhong-v2'].includes(scenarioFamily))deployColumns();
 else fieldDeployment()
}
const generals=roster.map(a=>a[0]),types=['步','骑','弓','运输'];
// 兵种全称：步、骑、弓加「兵」，运输队为 k=3。
const kindName=k=>k===3?'运输队':types[k]+'兵';
// Colour follows the faction behind each side name, so 蜀 is red in every scenario. Old side colours are the fallback without factions.js.
const colors=names.map((n,i)=>typeof Factions!=='undefined'?Factions.color(n):['#b3241d','#151820','#72532c','#365568'][i]);
// Readable text colour for a side's name on the dark UI (Factions.text), with the old tones as fallback.
const sideText=s=>typeof Factions!=='undefined'?Factions.text(names[s]):['#ff9985','#bfd8ef'][s]||'#f3ead7';
let towns,caps,army,area,lines,round,side,historyLog,held,secured,continuous;
const living=s=>army.filter(u=>u.hp&&u.home==null&&u.s===s),at=i=>army.find(u=>u.hp&&u.home==null&&u.p===i),
 strength=u=>u.hp*u.org/100,radius=u=>strength(u)>=8000?2:strength(u)>=3000?1:0,
 zoc=(u,i)=>living(1-u.s).reduce((n,v)=>n+(near[i].includes(v.p)?strength(v):0),0);
const capital=s=>towns.get(sources[s])?.s===s?sources[s]:[...towns.values()].find(c=>c.s===s)?.p;
function init(player=0,difficulty=1){
 initField(player,difficulty);startRealm(player,difficulty);Grain.init();refresh();globalThis.BattleLog?.start();begin(0)
}
let campaignSide=0,achieved=[];
function initField(player=0,difficulty=1){
 campaignSide=player;achieved=[];
 towns=new Map();
 caps=names.map((_,s)=>difficulties[s===player?1:difficulty].cap);
 for(const [p,s,gov,free] of [...sources,city].map((p,i)=>[p,i?1:0,(scenario??legacyScenario).governors[i],(scenario??legacyScenario).free[i]])){
  if(towns.has(p))continue;
  const poor=p===city&&!sources.includes(p);
  towns.set(p,{p,s,gov,reserveOrg:caps[s],free:free?free.split(' '):[],pop:poor?16000:120000,pros:poor?14:72,
   cash:poor?24:140,grain:0,res:poor?1000:4000,gear:poor?[300,0,200]:[3500,2000,2500],
   budget:[6,6,6],tax:domesticRules.taxNeutral,draft:domesticRules.draftDefault,grainTax:Grain.config.grainTax,grainShare:50,build:poor?[0,0,0,0,0,0]:[1,1,1,0,0,1],queue:[],report:'尚未结算'})
 }
 for(const p of cities.keys()){
  if(!towns.has(p))towns.set(p,{p,s:-1,gov:actingGovernor,free:[],reserveOrg:100,...defaultCityData(),grain:0,budget:[0,0,0],tax:domesticRules.taxNeutral,draft:domesticRules.draftDefault,grainTax:Grain.config.grainTax,grainShare:50,build:[0,0,0,0,0,0],queue:[],report:'尚未结算'});
  const c=towns.get(p);
  const key=scenario?scenarioId:'hanzhong',name=siteAt.get(p).name;
  const district=(asiaValidation?asiaV03Scenario.districts:globalThis.AsiaTrial?.districts||districts[key]||{})[asiaValidation?siteAt.get(p).id:name];
  if(district)[c.s,c.gov]=district;
  if(c.s>=0)c.reserveOrg=caps[c.s];
  if(isGate(p))Object.assign(c,{pop:0,pros:0,cash:0,grain:0,res:0,gear:[0,0,0],build:[0,0,0,0,0,0]});
  else if(cityData[key]?.[name])Object.assign(c,cityFigures(cityData[key][name])); }
 for(const [name,[s,home]] of Object.entries(studioSnapshot?.stationed||{})){
  const p=findSite(home)?.tiles[0],town=towns.get(p);
  if(town){
   (town.postings??={})[name]=s;
   if(town.s===s&&!town.free.includes(name))town.free.push(name)
  }
 }
 army=roster.map(([name,s,home,k,hp,t,w,int,poli,xp],id)=>{
  const d=difficulties[s===player?1:difficulty];
  hp=Math.round(hp*d.troops);
  return {id,s,p:campaign?anchor(home):deploymentCells[id],k,hp,max:hp,t,w,int,poli,xp:Math.max(0,xp+d.xp),org:d.cap,cap:d.cap,hungry:0,used:false,moved:false}
 });
  for(const u of army)if(scenario?.garrisons?.[roster[u.id][0]]&&cities.has(u.p))u.home=u.p;
 round=1;side=held=0;secured=continuous=false;historyLog=[scenario?.intro??legacyScenario.intro]
}
function refresh(){
  for(const u of army)if(u.k===3&&!(u.hp>0)&&hasCargo(u))clearCargo(u);
 area=cells.map(()=>({f:[0,0],owner:-1}));
 for(const u of army)if(u.hp&&u.home==null)for(const i of influenceCells(u)){
  const d=dist(i,u.p);if(d<=radius(u)&&pass(i))area[i].f[u.s]+=strength(u)/2**d
 }
 for(const a of area)a.owner=a.f[0]===a.f[1]?-1:+(a.f[1]>a.f[0]);
 for(const u of army)if(u.hp&&u.home==null)area[u.p].owner=u.s;
 lines=sources.map((_,s)=>{
  if(isAsiaV03)return supplyTree(s);
  const paths=[],queue=[...towns.values()].filter(c=>c.s===s&&!isGate(c.p)).map(c=>c.p).sort((a,b)=>a-b);
  for(const p of queue)paths[p]=[p];
  for(const i of queue)for(const j of roadLinks(i,s)){
   if(paths[j]||area[j].owner===1-s)continue;
   paths[j]=[...paths[i],j];queue.push(j)
  }
  return paths
 });
 if(!controls()){held=0;continuous=false}
}
function influenceCells(u){
 if(!isAsiaV03)return cells;
 const range=radius(u),c=col(u.p),r=row(u.p),result=[];
 for(let y=Math.max(0,r-range-1);y<=Math.min(H-1,r+range+1);y++)
  for(let x=Math.max(0,c-range);x<=Math.min(W-1,c+range);x++)result.push(pos(x,y));
 return result
}
// Store one predecessor per cell. Reconstruct a supply route only when requested.
function supplyTree(s){
 const previous=new Int32Array(W*H).fill(-1),queue=[...towns.values()].filter(c=>c.s===s&&!isGate(c.p)).map(c=>c.p).sort((a,b)=>a-b);
 for(const p of queue)previous[p]=-2;
 for(const i of queue)for(const j of roadLinks(i,s))if(previous[j]===-1&&area[j].owner!==1-s){previous[j]=i;queue.push(j)}
 return new Proxy({}, {get(_,key){
  if(typeof key!=='string'||!/^\d+$/.test(key))return undefined;
  let p=Number(key);if(previous[p]===undefined||previous[p]===-1)return undefined;
  const path=[];while(p>=0){path.push(p);p=previous[p]}return path.reverse()
 }})
}
const cityOwner=()=>towns.get(city).s;
const controls=()=>cityOwner()===0&&(!scenario?.requireBase||towns.get(sources[0]).s===0);
const level=globalThis.StudioScenarioRuntime.level,
 reach=(u,key)=>u.special?.[key]===3?3:rules.aura.filter(n=>u[key]>=n).length;
function auraEffect(u,key){
 let value=u[key],source=null;
 for(const v of living(u.s)){
  const d=dist(u.p,v.p);
  if(v.id===u.id||d>reach(v,key))continue;
  // 光环加成取整（四舍五入）。
  const candidate=u[key]+Math.round((v[key]-u[key])*v.org/100/2**d);
  if(candidate>value){value=candidate;source=v}
 }
 return {value,source}
}
const effective=(u,key)=>auraEffect(u,key).value;
// 无主将的驻军和旧档缺失属性均使用中性智力，真实武将的 0 仍有效。
const unitIntelligence=u=>generals[u.id]?CombatFormula.unitIntelligence(rules,u):rules.intelligence.neutral;
function stats(u){
 const k=unitKind(u),apt=BattleWater.aptitudeKind(waterTerrain,u.p,u.k);
 return CombatFormula.stats(rules,{...u,k},effective(u,'t'),effective(u,'poli'),level(u.xp),aptitudeMultiplier(generals[u.id],apt),unitIntelligence(u))
}
function reinforce(u,n,xp=0){
 u.xp=(u.hp*u.xp+n*xp)/(u.hp+n);u.hp+=n;u.max=Math.max(u.max,u.hp)
}
// 运输队车上货物：粮、钱、三种兵装（步装、战马、弓装）。被消灭后随之清空；兵员减少时不清空（装载上限只在装卸时检查）。
const hasCargo=u=>(u.carriedGrain||0)>0||(u.carriedCash||0)>0||(u.carriedGear||[]).some(n=>n>0);
const cargoLimit=u=>rules.cargo*u.hp;
function clearCargo(u){u.carriedGrain=0;u.carriedCash=0;u.carriedGear=[0,0,0]}
// 补给：友军位于相邻格时，给出的粮不超过对方的载粮上限（同 grain.js 的 carryLimit）。
function handoverAmount(u,v){
  if(!v||v===u||v.s!==u.s||!(u.carriedGrain>0))return 0;
  return Math.max(0,Math.min(u.carriedGrain,Grain.carryLimit(v)-(v.carriedGrain||0)))
}
function merge(u,v){
  u.carriedGrain=(u.carriedGrain||0)+(v.carriedGrain||0);u.carriedCash=(u.carriedCash||0)+(v.carriedCash||0);
  u.carriedGear=(u.carriedGear||[0,0,0]).map((n,i)=>n+((v.carriedGear||[])[i]||0));
  v.carriedGrain=0;v.carriedCash=0;v.carriedGear=[0,0,0];
  reinforce(u,v.hp,v.xp);v.hp=0;refresh()
}
const recover=u=>rules.org.recover[0]+rules.org.recover[1]*effective(u,'poli');
function garrisonStats(u){
 const st=stats(u),[,defense,attack]=rules.terrain[siteTerrain(siteAt.get(u.home))];
 const governor=towns.get(u.home)?.gov,rule=rules.governorCommand;
 const command=governor===actingGovernor?rule.neutral:(officers[governor]?.command??rule.neutral);
 const factor=1+Math.max(0,command-rule.neutral)*rule.rate;
 return {...st,atk:st.atk*attack[u.k]*factor,def:st.def*defense*factor}
}
function fieldStats(u,v){
 if(u.home!=null)return garrisonStats(u);
 return CombatFormula.field(rules,stats(u),unitKind(u),rules.terrain[land[u.p]],v?unitKind(v):null,v?rules.terrain[land[v.p]]:null)
}
function starvation(u){
 const [loss,rate]=rules.hunger[Math.min(u.hungry,rules.hunger.length-1)];
 return {org:Math.min(u.org,loss),hp:Math.ceil(u.hp*rate)}
}
const canCounter=(u,v)=>!(unitKind(u)===2&&unitKind(v)===2)&&dist(u.p,v.p)<=unitRange(v);
function effectiveTroops(n){
 return CombatFormula.troops(rules,n)
}
function hit(u,v,kind=2,crit=1){
 if(!(u.hp>0)||!(v.hp>0))return [0,0];
 return CombatFormula.hit(rules,u,v,fieldStats(u,v),fieldStats(v,u),kind,crit)
}
// 暴击只作用于普攻（攻方对守方的直接伤害）。反击、战法、攻城和行军不掷骰。
// 普攻和战法（奋击、震慑）都可暴击；反击、攻城、行军不暴击。
const canCrit=a=>[2,4,5].includes(a.kind)&&!!a.label&&a.path==null&&a.enter==null&&a.siege==null;
// 几率随武力非线性上升；武力超过 span 后仍受 cap 限制。无武将时为 base。
function critChance(u){
  const {base,top,from,span,power,cap}=rules.crit;
  if(rules.crit.force!=null)return rules.crit.force;
  if(generals[u.id]==null)return base;
  const x=(u.w-from)/span;
  return Math.min(cap,base+top*Math.max(0,x)**power)
}
const critPercent=u=>+(critChance(u)*100).toFixed(1);
// 确定性掷骰：回合、攻守双方和攻方当前兵力相同则结果相同，便于回放和测试。
function critUnit(...ns){
  let h=0x9e3779b9;
  for(const n of ns){h^=n+0x7f4a7c15+(h<<6)+(h>>>2);h=Math.imul(h^(h>>>16),0x85ebca6b)}
  h=Math.imul(h^(h>>>13),0xc2b2ae35);
  return ((h^(h>>>16))>>>0)/4294967296
}
function critRoll(u,v){return critUnit(round,u.id,v.id,Math.trunc(u.hp))<critChance(u)}
// 普攻在执行前确定一次暴击结果。已确定（a.crit 不为 undefined）或预测中不再掷骰。
function withCrit(u,a){
  if(predicting||a.crit!==undefined||!canCrit(a))return a;
  const v=at(a.to);
  if(!v||!(u.hp>0)||!(v.hp>0))return a;
  if(!critRoll(u,v))return {...a,crit:false};
  const [damage,loss]=hit(u,v,a.kind,rules.crit.mult);
  return {...a,crit:true,damage,loss}
}
function duel(u,v,kind){
 const [damage,loss]=hit(u,v,kind),counter=canCounter(u,v)?hit(v,u)[0]:0;
 // 反击不削减攻方组织度；攻方只付出招式费用。
 return {kind,to:v.p,damage,loss,counter,self:Math.min(u.org,rules.costs[kind]),label:kind===2?'普攻':tactics[unitKind(u)][kind-4]}
}
function moves(u){
 const budget=rules.move[u.k],startKind=unitKind(u),
  extra=u.org>rules.fatigue?rules.march[startKind]*budget/rules.move[startKind]:0;
 const best=[],paths=[],queue=[u.p];best[u.p]=0;paths[u.p]=[u.p];
 for(const i of queue){
  if(i!==u.p&&strength(u)<2*zoc(u,i))continue;
  for(const j of roadLinks(i,u.s)){
   const cost=best[i]+movementCost(u,j);
   if(cost>budget+extra+1e-9||best[j]<=cost+1e-9||at(j)?.s===1-u.s)continue;
   best[j]=cost;paths[j]=[...paths[i],j];queue.push(j)
  }
 }
 const routes=[...new Set(queue)].filter(i=>i!==u.p&&!isGate(i)&&!at(i)).map(to=>({kind:+(best[to]>budget+1e-9),to,path:paths[to]}));
 // 友城只作终点，不能借城穿越敌方控制区。
 for(const c of towns.values()){
  if(c.s!==u.s||c.p===u.sortie)continue;
  const gate=exits.get(c.p).filter(i=>best[i]+1<=budget+extra&&(i===u.p||strength(u)>=2*zoc(u,i)))
   .sort((a,b)=>best[a]-best[b])[0];
  if(gate==null)continue;
  const to=cities.get(c.p).find(i=>near[i].includes(gate));
  routes.push({kind:+(best[gate]+1>budget+1e-9),to,path:[...paths[gate],to],enter:c.p})
 }
 return routes
}
function options(u){
 if(u.home!=null||!u.hp||u.used||u.s!==side)return [];
 const acts=u.sortie!=null?[]:[{kind:6,to:u.p}];
 if(!u.moved){
  acts.push(...moves(u));
  if(u.sortie==null&&lines[u.s][u.p]&&Grain.fed(u)){
   if(u.org<u.cap)acts.push({kind:3,to:u.p});
   if(u.xp<rules.training-1e-9)acts.push({kind:8,to:u.p})
  }
 }
 if(u.sortie!=null)return acts;
  // 运输队补给（kind 10）：相邻友军；给出的粮不超过对方载粮上限，花费本队行动。
  if(u.k===3)for(const v of living(u.s))if(near[u.p].includes(v.p)&&handoverAmount(u,v)>0)acts.push({kind:10,to:v.p});
 for(const v of living(1-u.s))if(dist(u.p,v.p)<=unitRange(u))
  for(const k of unitKind(u)===3?[2]:[2,4,5])if(u.org>rules.costs[k])acts.push(duel(u,v,k));
 if(u.org>rules.costs[2])for(const c of towns.values()){
  if(c.s!==u.s)for(const i of cities.get(c.p).slice(isGate(c.p)?0:1))
   if(dist(i,u.p)<=unitRange(u))acts.push(siege(u,c,i))
 }
 return acts
}
const tag=u=>generals[u.id]+'·'+types[u.k];
function describe(u,a){
 if(a.enter!=null)return (a.kind?'急行军 −10 · ':'')+(siteAt.get(a.enter)?.type==='fort'?'入寨':isGate(a.enter)?'入关':'回城')+' → '+place(a.enter)+' · 结束行动';

 if(a.path)return (a.kind?'急行军 −10':'行军')+' → '+place(a.to)+' · 组织 '+Number((u.org-a.kind*rules.fatigue).toFixed(2));
 if(a.siege!=null)return a.label+' · '+place(a.siege)+' 守军 '+a.hp+' → '+(a.hp-a.damage)+' / 我方兵−'+a.counter+' 组−'+a.self;
 if(a.label)return a.label+' → '+generals[at(a.to).id]+' 兵−'+a.damage+(a.loss?' 组−'+a.loss:'')+' / 我方兵−'+a.counter+' 组−'+a.self+(a.crit?' · 暴击！':'');
 if(a.kind===10)return '补给 → '+tag(at(a.to))+' 粮 '+Math.round(handoverAmount(u,at(a.to)));
  return a.kind===3?'休整 +'+Math.min(u.cap-u.org,Math.round(rules.org.rest*recover(u))):a.kind===8?'训练 +⅓ XP':'收兵'
}
const place=i=>siteAt.has(i)?(globalThis.PlaceName?.format(siteAt.get(i))||locations[i]):locations[i]||land[i];
// 从目的地反推剩余地形消耗。每轮重算敌军阻断，实际落点仍由 moves 校验控制区和占格。
function marchDistances(u,target){
 const blocked=new Set(living(1-u.s).map(v=>v.p));
 const queue=(exits.get(target)??[target]).filter(p=>pass(p)&&!blocked.has(p)),cost=[];
 for(const p of queue)cost[p]=0;
 for(const p of queue){
  const next=cost[p]+movementCost(u,p);
  for(const j of roadLinks(p,u.s))if(!blocked.has(j)&&!(cost[j]<=next)){
   cost[j]=next;queue.push(j)
  }
 }
 return cost
}
function marchArrived(u,target){
 return u.p===target||towns.has(target)&&towns.get(target).s!==u.s&&exits.get(target).includes(u.p)
}
function sortiePreview(u){
 return u.home==null?u:{...u,sortie:u.home,home:null}
}
function delegatedMove(unit){
 const u=sortiePreview(unit);
 if(!u.delegation||u.used||u.moved||!u.hp||u.s!==side)return;
 const {target}=u.delegation;
 if(marchArrived(u,target)){delete unit.delegation;return}
 const legal=moves(u).filter(a=>a.kind===0);
 const enter=legal.find(a=>a.enter===target);
 if(enter)return enter;
 const cost=marchDistances(u,target);
 // En route the unit stays outside cities, passes and depots. It enters a pass only when no move outside
 // gets closer (the pass is the only way through), and enters a building only when it is the target.
 const start=cost[u.p]??Infinity,pick=ok=>{let best=start,order;for(const a of legal)if(ok(a)&&cost[a.to]<best){best=cost[a.to];order=a}return order};
 return pick(a=>a.enter==null)||pick(a=>a.enter!=null&&isGate(a.enter))
}
let predicting=0;
function act(u,a,delegated=false){
 a=withCrit(u,a);
 if(!predicting)globalThis.BattleLog?.beforeAction(u,a,delegated);
 if(!delegated)delete u.delegation;
 historyLog.unshift(round+' · '+tag(u)+' '+describe(u,a));
 u.used=true;
 if(a.path){
  const origin=u.home==null?null:towns.get(u.home);
  if(origin)u.payCity=origin.p;
  if(origin&&!isGate(origin.p)&&a.enter==null&&u.k!==3)Grain.depart(origin,u);
  if(origin&&a.enter!==origin.p)leaveCity(origin,u);
  u.previousCell=u.p;u.home=null;u.moved=true;u.org-=a.kind*rules.fatigue;
  if(a.enter!=null){
   u.home=u.p=a.enter;const depot=towns.get(a.enter);if(depot)u.payCity=depot.p;if(depot&&depot.training!=null)u.train=depot.training;receiveCargo(depot,u);if(!predicting&&typeof showCargoNotice==='function')showCargoNotice(depot,u)
  }else{
   u.p=a.to;u.used=false;
   u.used=!options(u).some(b=>b.label||b.kind===10)
  }
  if(delegated){
   u.used=true;
   if(marchArrived(u,u.delegation.target))delete u.delegation
  }
 }else if(a.siege!=null)resolveSiege(u,a);
 else if(a.label){
  const v=at(a.to);
  v.hp-=a.damage;u.hp-=a.counter;v.org-=a.loss;u.org-=a.self;
  v.xp+=u.hp?1:2;u.xp+=v.hp?1:2;
  releaseCommander(v);releaseCommander(u)
 }else if(a.kind===10){const v=at(a.to),give=handoverAmount(u,v);u.carriedGrain-=give;v.carriedGrain=(v.carriedGrain||0)+give}
  else if(a.kind===3)u.org=Math.min(u.cap,u.org+Math.round(rules.org.rest*recover(u)));
 else if(a.kind===8)u.xp=Math.min(rules.training,u.xp+1/3);
 refresh();
 if(!predicting)globalThis.BattleLog?.afterAction(u,a,delegated)
}
function begin(s){
 side=s;
 const fedUnits=army.filter(u=>u.s===s&&u.hp>0);
 const grainResult=Grain.settle(s);if(!grainResult)return;
 for(const u of fedUnits)if(!u.hp)releaseCommander(u);
 settle(s);
 // 组织度不再每轮自然恢复，只能通过休整恢复。
 for(const u of living(s))u.used=u.moved=false;
 refresh();
 if(!s)continuous=controls();
 globalThis.BattleLog?.turn(s,grainResult)
}
// Recompute each action in the branch. Never trust damage or occupancy from a parent node.
function legalAction(u,a){
 if(!u?.hp||u.used||u.s!==side)return null;
 const choices=u.home==null?options(u):canDeploy(towns.get(u.home),u)?moves(sortiePreview(u)):[];
 return choices.find(b=>b.kind===a.kind&&b.to===a.to&&b.enter===a.enter&&b.siege===a.siege)||null
}
function withPrediction(actions,fn,difficulty=2){
 const live={army,towns,area,lines,historyLog,held,continuous,secured};
 predicting++;
 try{
  army=structuredClone(army);towns=structuredClone(towns);historyLog=[];
  if(difficulty<2){
   for(const u of army)if(u.s!==side){
    u.xp=0;u.t=u.int=u.w=u.poli=50;
    if(!difficulty){u.org=100;u.k=0;if(u.hp)u.hp=Math.max(1000,Math.round(u.hp/1000)*1000)}
   }
   for(const c of towns.values())if(c.s!==side){c.gov=actingGovernor;c.grain=c.cash=0;if(!difficulty)c.res=Math.round(c.res/1000)*1000}
   refresh()
  }
  for(const {id,a} of actions){
   const u=army[id],legal=legalAction(u,a);
   if(!legal)return null;
   act(u,legal)
  }
  return fn()
 }finally{
  predicting--;
  ({army,towns,area,lines,historyLog,held,continuous,secured}=live)
 }
}
function campaignGoals(s){
 const owns=p=>towns.get(p).s===s,opponent=1-s;
 const goals=[];
 if(asiaValidation)return [['攻占'+place(sources[opponent]),owns(sources[opponent])],['全歼'+names[opponent],defeated(opponent)]];
 if(scenario?.objectiveMode==='elimination'||invasion){
  goals.push(['攻占'+place(sources[opponent]),owns(sources[opponent])]);
  if(invasion)goals.push([s?'收复涪县':'攻克雒城',owns(s?anchor('涪县'):city)])
 }else if(scenario?.objectiveMode){
  goals.push([s?'守住'+place(city)+'至第'+scenario.limit+'轮':'限期攻占'+place(city),
   s?round===scenario.limit&&owns(city)&&!achieved[0]?.includes('限期攻占'+place(city)):round<=scenario.limit&&owns(city)])
 }else if(s===0){
  goals.push(['稳守'+place(city)+rules.hold+'轮',held>=rules.hold&&(!scenario?.limit||round<=scenario.limit)]);
  goals.push(['攻占'+place(sources[1]),owns(sources[1])])
 }else{
  goals.push(['攻占'+place(sources[0]),owns(sources[0])]);
  if(scenario?.limit)goals.push(['守至第'+scenario.limit+'轮',round===scenario.limit&&held<rules.hold&&!achieved[0]?.includes('稳守'+place(city)+rules.hold+'轮')])
 }
 goals.push(['全歼'+names[opponent],defeated(opponent)]);
 return goals
}
function unified(s){
 return [...towns.values()].every(c=>isGate(c.p)||c.s===s)&&!army.some(u=>u.hp>0&&u.s!==s)&&
  ![...towns.values()].some(c=>c.s>=0&&c.s!==s&&c.res>0)
}
function result(end=false){
 if(campaign){
  if(end&&continuous&&controls()&&(!scenario?.requireBase||towns.get(sources[0]).s===0))held=Math.min(rules.hold,held+1);
  for(const s of [0,1]){
   const done=achieved[s]??=[];
   for(const [label,met] of campaignGoals(s))if(met&&(end||!label.includes('守至')&&!label.includes('至第'))&&!done.includes(label)){
    done.push(label);historyLog.unshift(names[s]+' · 达成目标 · '+label)
   }
   if((campaignSide===s||campaignSide===null)&&unified(s))return [s,'统一全境，敌军尽灭']
  }
  return
 }
 if(scenario?.legacyHanzhong)return campaignResult(end);
 if(scenario)return scenarioResult(end);
 return campaignResult(end)
}
// 局部搜索，先筛选落点，再比较移动后的交锋。
function ai(u){
 const acts=options(u),foes=living(1-u.s),friends=living(u.s).filter(v=>v!==u);
 const nearest=p=>Math.min(99,...foes.map(v=>dist(p,v.p)));
 const goal=campaignGoal(u);
 const value=a=>{
  // 空城旁先清除能立即夺回城池的敌军，避免双方无限交替占领。
  if(a.siege!=null&&!a.hp&&foes.some(v=>exits.get(a.siege).includes(v.p)&&dist(v.p,u.p)<=unitRange(u)))return -1;
  if(a.siege!=null)return 5000+a.damage-a.counter+(a.damage===a.hp?15000:0);
  if(a.label){
   const v=at(a.to);
   return a.damage*(1+level(v.xp)*.04)+a.loss*20-a.counter*(.85+level(u.xp)*.06)-a.self*9+
    (a.damage===v.hp?2600:0)-(a.counter===u.hp?2400:0)+(cityDistance(v.p)===1?4000:0)
  }
  if(a.kind===3)return (u.cap-u.org)*9;
  if(a.kind===8)return 50;
  return 0
 };
 const position=p=>{
  const d=nearest(p),support=friends.filter(v=>dist(v.p,p)<=2).length;
  const pressure=zoc(u,p);
  const probe={...u,p},power=stats(probe);
  const distance=goal===null?0:cityRoutes.get(goal)[p]??100;
  return -d*120-distance*190+(distance===1?1200:0)
   +Math.min(3,support)*30+power.def*CombatFormula.modifier(rules,terrainDefense(rules.terrain[land[p]],unitKind(u,p)),power.intelligence).value*120+power.atk*60
   -Math.max(0,pressure-strength(u))*.035+(lines[u.s][p]?150:0)
 };
 const base=position(u.p);
 const seenSieges=new Set();
 const ranked=acts.filter(a=>!a.path&&(a.siege==null||!seenSieges.has(a.siege)&&seenSieges.add(a.siege))).map(a=>[value(a),a]);
 const moves=acts.filter(a=>a.path&&a.enter==null).map(a=>[position(a.to)-base-a.kind*110,a]).sort((a,b)=>b[0]-a[0]);
 for(const [score,a] of moves.slice(0,10)){
  const probe={...u,p:a.to,moved:true,org:u.org-a.kind*rules.fatigue};
  ranked.push([score+(Math.max(...options(probe).map(value))),a])
 }
 return ranked.sort((a,b)=>b[0]-a[0])[0][1]
}
