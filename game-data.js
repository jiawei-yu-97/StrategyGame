'use strict';
// 数据与规则的唯一来源（D60）。游戏、设计工作台、测试和工具都读取此文件，不另存副本。
// 只含常数与数据表，不访问页面或战斗状态。依赖 officers.js，须先加载。
// 3 是运输队，4 为水军适性。水上作战使用弓兵战斗参数。
const aptitudeTypes=['步兵','骑兵','弓兵',null,'水军'];
function aptitudeMultiplier(name,k,r=rules,people=officers){
 const type=aptitudeTypes[k], grade=type&&people[name]?.aptitude?.[type];
 return r.aptitude?.[grade]??1
}
const rules={
 intelligence:{neutral:50,scale:50,amplitude:.5,defenseWeight:1},
 governorCommand:{neutral:50,rate:.006},
 aptitude:{C:1,B:1.1,A:1.2,S:1.3},
 commandRate:.01, experienceRate:.04, guardRate:.5,
 hold:3,damage:.16, troopReference:5000, troopExponent:.6, march:[2,3,2,2], fatigue:10, assault:1.3, training:6, aura:[75,85], guards:[1000,2000,.5], unitCap:20000,
 // 运输队（k=3）每人载粮 cargo，兵装每种每人 cargo，载钱不限。
 cargo:100,
 // 非城市据点各资源独立上限，兵装按种类分别计算。
 siteStorage:{grain:100000,cash:200,gear:10000},
 hunger:[[10,0],[15,.01],[20,.03],[20,.05]],
 // 暴击：普攻掷骰。几率 = base + top × ((武力 − from) / span)^power，上限 cap；无武将为 base。暴击伤害 ×mult。
 crit:{base:.05,top:.2,from:50,span:50,power:3,mult:1.3,cap:.3},
 // k=3 运输队：基础攻防与未编组预备役共用，地形消耗同步兵，对所有地形攻击倍率为 1，无克制。
 move:[10,15,10,8], range:[1,1,2,1], attack:[1,1.2,.9,.7], defense:[1,1.2,.9,.7],
 // 所有地形均按攻守双方兵种匹配，另乘受击格地形修正。
 match:[[1,1,1,1],[1.15,1,1.15,1],[.9,1.15,1,1],[1,1,1,1]], costs:{2:10,4:20,5:15},
 org:{attack:[.65,.0035],defence:[.8,.002],recover:[.8,.004],rest:25},
 disrupt:{base:12,loss:70,damage:.8,politics:[1.1,.002]},
 // 移动消耗（三兵种相同）、守方防御、攻方攻击、可选的分兵种防御修正（运输队随步兵）
 terrain:{
 平原:[[2,2,2,2],1,[1,1,1,1]],
 草地:[[2,2,2,2],.95,[1,1.1,1,1],{1:1.05}],
 林地:[[3,3,3,3],1.2,[1,.9,.9,1],{0:1.1}],丘陵:[[3,3,3,3],1.1,[1,.9,1,1]],
 山地:[[4,4,4,4],1.25,[1,.8,1,1]],渡口:[[3,3,3,3],.9,[1,1,1,1]],
 关隘:[[2,2,2,2],1.4,[1,1,1,1]],城池:[[2,2,2,2],1.4,[1,1,1,1]],营垒:[[2,2,2,2],1.2,[1,1,1,1]]}
};
// 内政政策基准供结算和界面共同读取。现金以贯为单位。
const domesticRules={
 populationGrowth:.002,populationRecruitImpact:4,politicsEffect:.01,
 taxNeutral:15,taxMax:40,draftDefault:5,draftMax:50,legacyCashDivisor:50,
 taxProsperity:.05,politicsProsperity:.005,
 draftProsperityPoints:[[0,.05],[5,0],[10,-.05],[15,-.1],[20,-.2],[25,-.3],[30,-.5],[40,-.9],[50,-1.5]],
 civilGrainEffects:[[10/3,1,0],[5/3,.75,-.05],[1,.5,-.15],[1/3,.25,-.3],[0,0,-.5]],
 salaryPerSoldier:.001,growthDraftUnits:10000,
 cityPopulationCaps:{small:300000,medium:800000,large:2000000},
};
const economy={
 buildings:['兵器厂','马厩','市场','农田','粮仓','军营'],
 price:36,work:400,slots:8,
 // 依次为步装、战马、弓装的每件成本，单位为贯。
 taxMax:domesticRules.taxMax,draftMax:domesticRules.draftMax,budgetMax:Infinity,cost:[.5,1,.5],
 governor:{craft:.012},transfer:3
};
// 剧本可直接指定 populationTier；未指定的城市默认小型。
function cityPopulationCap(c){
 const site=typeof siteAt!=='undefined'?siteAt.get(c.p):null;
 const named={成都:'large',长安:'large',南郑:'medium',汉中:'medium',江州:'medium',
  'city:shu':'large','city:jingzhao':'large','city:hanzhong':'medium','city:ba':'medium'};
 const tier=c.populationTier||named[site?.id]||named[site?.name]||'small';
 return domesticRules.cityPopulationCaps[tier]??domesticRules.cityPopulationCaps.small
}
// 城寨（街亭、雒城）的移动、防御与攻入修正与城池相同。
rules.terrain.戈壁=rules.terrain.草地;
rules.terrain.城寨=rules.terrain.城池;
// 水面采用中性地形倍率，移动和作战兵种由 BattleWater 决定。
rules.terrain.水域=rules.terrain.平原;
function terrainDefense(tile,k){
 return tile[3]?.[k===3?0:k]??tile[1]
}
const actingGovernor='代理太守';
// 汉中 V2 试验场。征调为玩法指定，非参战史实。其余人选由当年履历补足。
const hanzhongV2Config={
 year:217,
 // 218 年郡级推估，依据和计算见 docs/hanzhong-population.md。
 mapPopulation:{'city:shu':{pop:1148000},'city:ba':{pop:923000},'fort:fuxian':{pop:433000},
  'city:hanzhong':{pop:150000},'city:jingzhao':{pop:191000},'city:hanyang':{pop:124000},
  'city:fufeng':{pop:62000},'city:longxi':{pop:28000},'city:wudu':{pop:78000},'city:anding':{pop:28000},
  'city:jincheng':{pop:18000},'city:beidi':{pop:18000},'city:qianwei':{pop:350000,populationTier:'medium'},'city:guanghan-suguo':{pop:175000}},
 places:{成都:'city:shu',长安:'city:jingzhao',南郑:'city:hanzhong',冀县:'city:hanyang',涪县:'fort:fuxian',江州:'city:ba'},
 callups:['简雍 吴懿 关平 蒋琬 李严 马良 伊籍 董和 陈震 许靖 秦宓 麋竺 孙乾 彭羕 廖立 刘琰 向朗 张裔 杨洪 费诗 李恢',
  '曹仁 夏侯惇 满宠 贾诩 程昱 刘晔 董昭 陈群 华歆 王朗 蒋济 桓阶 臧霸 乐进 于禁 庞德 曹彰 曹丕 钟繇 贾逵 杜畿 文聘 辛毗 杨阜 牵招 徐邈 苏则']
};
// 地图 V0.3 完全版验证配置，独立于正式剧本目录。
const asiaV03Scenario={
 title:'地图 V0.3 · 验证场景',year:'约 190 年地理截面',intro:'使用后期武将配置验证陇右、汉中与关中的城务、补给和作战。',
 bases:['city:hanzhong','city:jingzhao'],target:'city:jingzhao',names:['蜀军','魏军'],hold:3,mode:'full',
 governors:['诸葛亮','曹真',actingGovernor],free:['','', ''],
 rulers:['诸葛亮','曹真'],troops:['诸葛亮 魏延 王平','曹真 张郃 郭淮'],defenders:[],
 garrisons:{诸葛亮:'city:hanzhong',魏延:'city:hanzhong',王平:'city:hanzhong',曹真:'city:jingzhao',张郃:'city:jingzhao',郭淮:'city:hanyang'},
 units:{诸葛亮:[0,12000,6],魏延:[1,10000,3],王平:[0,8000,3],曹真:[0,12000,6],张郃:[1,10000,3],郭淮:[2,8000,3]},
 districts:{'city:hanzhong':[0,'诸葛亮'],'city:shu':[0,'费祎'],'city:ba':[0,'李严'],'city:jingzhao':[1,'曹真'],'city:hanyang':[1,'郭淮'],'city:henan':[1,actingGovernor]},
 status:'地图 V0.3 · 完全版验证'
};
// 剧本数据由 scenarios/*.js 注册，须在本文件之前加载。
const scenarioDefinitions=globalThis.scenarioDefinitions||{};
const scenarios={},cityData={},districts={},gateGuards={};
for(const [id,v] of Object.entries(scenarioDefinitions)){scenarios[id]=v.scenario;cityData[id]=v.cities;districts[id]=v.districts||{};gateGuards[id]=v.guards||{}}
// 保留旧存档与旧工具所用的汉中 ID。
if(scenarioDefinitions['hanzhong-legacy']){const v=scenarioDefinitions['hanzhong-legacy'];scenarios.hanzhong=v.scenario;cityData.hanzhong=v.cities;districts.hanzhong=v.districts;gateGuards.hanzhong=v.guards}
const roster=(scenarioDefinitions['hanzhong-legacy']?.roster||[]).map(([n,side,home,k,hp,xp])=>{const o=officers[n];return [n,side,home,k,hp,o.command,o.strength,o.intelligence,o.politics,xp]});
const defaultCityData=()=>({pop:16000,pros:14,cash:0,res:1000,gear:[0,0,0]});
const cityFigures=s=>({pop:s.pop,pros:s.pros,cash:s.cash,gear:[...s.gear],res:s.res,grainStart:s.grain,...(s.populationTier?{populationTier:s.populationTier}:{})});
const difficulties=[
 {name:'初级',troops:.8,xp:-2,cap:85},
 {name:'中级',troops:1,xp:0,cap:100},
 {name:'高级',troops:1.2,xp:3,cap:115}
];
// 运输队（k=3）没有战法，tactics[3] 为空。
// 战法名称，按兵种与行动类别（kind 4、5）索引；运输队没有战法。
const tactics=[['奋击','震慑'],['突击','冲阵'],['强射','扰射'],[]];
// 图鉴分组：不在开局名单中、但属于某方的武将。来源与 docs/03-characters.md 的「增补」一致。
const officerExtras={"刘备军": ["诸葛亮", "法正", "黄权", "刘巴", "马岱", "陈到", "孟达", "高翔", "陈式"], "曹军": ["曹操", "曹真", "许褚", "司马懿", "张既", "夏侯尚"]};
// 兼容标记：旧场景依赖人物保留在 officers.js，但从新的历史名录入口排除。
const legacyOfficerNames=new Set(["张卫","韩遂","关兴","张苞","夏侯霸","马谡","吴懿","费曜","郝昭","戴陵","游楚","马遵","卓膺","刘璝","冷苞","邓贤","费观","吴兰","雷铜","胡济","句扶","柳隐","王经","陈骞","刘循","张任","司马师","司马昭","司马孚","文鸯","王双","徐质","严颜","高翔","陈式","马岱","关平","廖化","霍弋","罗宪","傅佥","陈到","孟达","张承"]);
const historicalOfficerNames=Object.keys(officers).filter(name=>!legacyOfficerNames.has(name));

// 战场和工作台共用的交战计算。地形、光环位置由调用方提供。
const CombatFormula={
 unitIntelligence(r,u){return Number.isFinite(u?.int)?u.int:r.intelligence.neutral},
 intelligence(r,i){
  const c=r.intelligence;
  return c.amplitude*Math.tanh(((Number.isFinite(i)?i:c.neutral)-c.neutral)/c.scale)
 },
 modifier(r,base,i){
  const delta=base===0?0:Math.abs(base-1)*CombatFormula.intelligence(r,i);
  return {base,delta,value:base+delta}
 },
 stats(r,u,t,p,l,multiplier=1,intelligence=CombatFormula.unitIntelligence(r,u)){
  const [g,res,b]=r.guards;
  const bonus=u.w/100*(Math.min(u.hp,g)+b*Math.min(res,Math.max(0,u.hp-g)));
  const commandFactor=1+(t-50)*r.commandRate,experienceFactor=1+(l-1)*r.experienceRate;
  const guardFactor=1+bonus*r.guardRate/Math.max(1,u.hp);
  const orgAttackFactor=r.org.attack[0]+r.org.attack[1]*u.org;
  const orgDefenseFactor=r.org.defence[0]+r.org.defence[1]*u.org;
  const quality=commandFactor*experienceFactor*guardFactor*multiplier;
  return {t,p,l,intelligence:Number.isFinite(intelligence)?intelligence:r.intelligence.neutral,bonus,commandFactor,experienceFactor,guardFactor,aptitudeFactor:multiplier,
   orgAttackFactor,orgDefenseFactor,atk:r.attack[u.k]*quality*orgAttackFactor,def:r.defense[u.k]*quality*orgDefenseFactor}
 },
 field(r,st,k,tile,enemyK,enemyTile){
  const i=Number.isFinite(st.intelligence)?st.intelligence:r.intelligence.neutral;
  const f=CombatFormula.intelligence(r,i);
  const modifier=base=>CombatFormula.modifier(r,base,i);
  const incoming=enemyK!=null?r.match[enemyK][k]:null;
  const modifiers={
   matchAttack:enemyK!=null?modifier(r.match[k][enemyK]):null,
   matchDefense:null,
   terrainAttack:enemyTile?modifier(enemyTile[2][k]):null,
   terrainDefense:modifier(terrainDefense(tile,k))
  };
  // 兵种防御的基准为 1，增量来自本次来袭的矩阵偏离量。
  if(incoming!=null){
   const delta=r.intelligence.defenseWeight*Math.abs(incoming-1)*f;
   modifiers.matchDefense={base:1,delta,value:1+delta}
  }
  const match=modifiers.matchAttack?.value??1,attackTerrain=modifiers.terrainAttack?.value??1;
  const defenseTerrain=modifiers.terrainDefense.value,matchDefense=modifiers.matchDefense?.value??1;
  return {...st, intelligence:i,atk:st.atk*attackTerrain*match,def:st.def*defenseTerrain*matchDefense,
   match,attackTerrain,defenseTerrain,matchDefense,modifiers}
 },
 troops(r,n){return !(n>0)?0:r.troopExponent===1?n:r.troopReference*(n/r.troopReference)**r.troopExponent},
 hit(r,u,v,a,b,kind=2,crit=1){
  if(!(u.hp>0)||!(v.hp>0))return [0,0];
  const n=Math.min(v.hp,Math.max(0,Math.round(r.damage*CombatFormula.troops(r,u.hp)*a.atk/b.def*(kind===4?r.assault:kind===5?r.disrupt.damage:1)*crit)));
  const loss=kind===5?(r.disrupt.base+r.disrupt.loss*n/v.hp)*(r.disrupt.politics[0]-r.disrupt.politics[1]*b.p):0;
  return [n,Math.min(v.org,Math.round(loss))]
 }
};

// 本地编辑器保存的剧本差异。
const studioScenarios=globalThis.studioScenarios ||= {};

// 剧本覆盖只保存相对来源数据的变化。数组作为整体替换。
(function(root){
 'use strict';
 const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
 function modeFor(id,patch){
  return patch?.scenario?.mode||scenarios[patch?.$base||id]?.mode||'full'
 }
 const providers={};
 function registerBase(id,provider){providers[id]=provider}
 function allCatalog(patches=studioScenarios){
  return [...new Set([...(globalThis.scenarioIds||[]),...Object.keys(patches)])].filter(id=>providers[id]||scenarioDefinitions[id]||patches[id]).map(id=>{const {title,year}=resolve(id,patches[id]).scenario;return {id,title,year,mode:modeFor(id,patches[id])}})
 }
 function catalog(patches=studioScenarios){
  const rows=new Map(allCatalog(patches).map(row=>[row.id,row]));return (globalThis.liveScenarios||[]).map(id=>rows.get(id)).filter(Boolean)
 }
 function validateCatalog(patches=studioScenarios){
  const errors=[],seen=new Set();
  for(const row of allCatalog(patches)){
   const title=String(row.title??'').trim();
   if(!title)errors.push('剧本名称不能为空');
   else if(seen.has(title))errors.push('剧本名称重复：'+title);
   seen.add(title)
  }
  return errors
 }
 function uniqueScenarioTitle(title,patches=studioScenarios){
  const used=new Set(allCatalog(patches).map(row=>String(row.title??'').trim()));
  const name=String(title??'').trim()||'新剧本';let result=name,n=2;
  while(used.has(result))result=name+'（'+n+++'）';
  return result
 }
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const factionNames=s=>[...(s.names||[]),...(s.locals||[])];
 const level=xp=>Math.floor((1+Math.sqrt(1+8*Math.max(0,xp)+1e-10))/2);
 const xpForLevel=n=>n*(n-1)/2;
 function districtAt(v,name){
  if(v.districts?.[name])return copy(v.districts[name]);
  const s=v.scenario,i=[...(s.bases||[]),s.target].indexOf(name);
  return i<0?[-1,actingGovernor]:[i?1:0,s.governors?.[i]||actingGovernor]
 }
 function diff(base,value){
  if(same(base,value))return undefined;
  if(!base||!value||typeof base!=='object'||typeof value!=='object'||Array.isArray(base)||Array.isArray(value))return copy(value);
  const out={};
  for(const k of Object.keys(value)){const d=diff(base[k],value[k]);if(d!==undefined)out[k]=d}
  for(const k of Object.keys(base))if(!Object.hasOwn(value,k))out[k]={$delete:true};
  return out
 }
 function merge(base,patch){
  if(patch===undefined)return copy(base);
  if(patch&&typeof patch==='object'&&!Array.isArray(patch)){
   const out=base&&typeof base==='object'&&!Array.isArray(base)?copy(base):{};
   for(const [k,v] of Object.entries(patch)){
    if(v&&v.$delete===true)delete out[k];
    else out[k]=merge(out[k],v)
   }
   return out
  }
  return copy(patch)
 }
 function base(id){
  if(providers[id])return copy(providers[id]());
  const legacy=id==='hanzhong'||id==='hanzhong-legacy';
  const s=scenarios[id];
  const definition=scenarioDefinitions[id];
  if(!legacy&&definition?.roster)return {deployment:{},stationed:{},unaffiliated:{},...copy(definition)};
  if(!s)throw Error('未知剧本 '+id);
  let rows;
  if(legacy)rows=roster.map(([n,side,home,k,hp,,,,,xp])=>[n,side,home,k,hp,xp]);
  else rows=s.troops.flatMap((list,side)=>list.split(' ').filter(Boolean).map(n=>{
   const home=s.garrisons?.[n]??(s.fronts?.[n]==='江州'&&side===1?'江州':s.defenders.includes(n)?s.target:s.bases[side]);
   const [k,hp,xp]=s.units[n];return [n,side,home,k,hp,xp]
  }));
  const scenario={mode:"full",...copy(s)};
  scenario.rulers=factionNames(scenario).map((_,i)=>legacy?['刘备','曹操'][i]||'':s.troops?.[i]?.split(' ')[0]||'');
  return {scenario,districts:copy(districts[id]||{}),guards:copy(gateGuards[id]||{}),
   cities:copy(cityData[id]||{}),roster:rows,deployment:{},stationed:{},unaffiliated:{}}
 }
 // 旧工作台的 grain 是人口倍数。先在旧单位下应用共享与模式差异，
 // 再按各自最终人口换算，避免仅修改人口的旧补丁丢失原有粮量。
 function normalizePatch(id,patch){
  if(!patch||patch.$grainUnits==='total')return copy(patch);
  const source=patch.$base||id,original=base(source),legacy=copy(original);
  for(const c of Object.values(legacy.cities))c.grain=c.pop?c.grain/c.pop:0;
  const changes=copy(patch);delete changes.$base;delete changes.$modes;delete changes.$grainUnits;delete changes.mapVersion;
  const shared=merge(legacy,changes);
  const totals=v=>{
   const out=copy(v);
   for(const c of Object.values(out.cities||{}))if(Number.isFinite(c.grain)&&Number.isFinite(c.pop))c.grain*=c.pop;
   return out
  };
  const converted=totals(shared),out=diff(original,converted)||{};
  if(patch.$base)out.$base=patch.$base;
  if(patch.mapVersion)out.mapVersion=patch.mapVersion;
  if(patch.$modes){
   out.$modes={};
   for(const [mode,override] of Object.entries(patch.$modes)){
    const d=diff(converted,totals(merge(shared,override)));
    if(d!==undefined)out.$modes[mode]=d
   }
  }
  out.$grainUnits='total';return out
 }
 function resolve(id,patch,mode=modeFor(id,patch)){
  patch=normalizePatch(id,patch);
  const source=patch?.$base||id, changes=copy(patch);
  if(changes){delete changes.$base;delete changes.$modes;delete changes.$grainUnits;delete changes.mapVersion}
  const shared=merge(base(source),changes);
  const result=mode?merge(shared,patch?.$modes?.[mode]):shared;
  if(!result.scenario.rulers){
   const s=result.scenario;
   s.rulers=[...factionNames(s)].map((_,i)=>i<2?(id==='hanzhong'&&i===0?'刘备':s.troops?.[i]?.split(' ')[0]||(i?'曹操':'刘备')):'')
  }
  return result
 }
 function apply(id,patch,mode){
  const v=resolve(id,patch,mode);
  scenarios[id]=copy(v.scenario);
  districts[id]=copy(v.districts);gateGuards[id]=copy(v.guards);cityData[id]=copy(v.cities);
  return v
 }
 function validate(v){
  const errors=[],s=v.scenario||{};
  // 剧本副本保留 scenario.map，校验必须使用该地图而非当前页面的默认地图。
  const map=s.map==='hanzhong-donghan'?globalThis.HanzhongMap:
   s.map==='hanzhong-v2'?globalThis.AsiaV03Map:
   typeof battleMap!=='undefined'?battleMap:null;
  if(s.map&&!map)errors.push('剧本地图未加载：'+s.map);
  const sites=map?new Set(map.sites.map(x=>x.name)):null;
  // 两座城寨由战斗初始化时按剧本添加。
  if(sites){sites.add('雒城');sites.add('街亭')}
  const checkSite=n=>{if(!n||sites&&!sites.has(n))errors.push('未知城关：'+(n||'空'))};
  [...(s.bases||[]),s.target].forEach(checkSite);
  if(!Number.isInteger(s.hold)||s.hold<1)errors.push('连续轮次必须为正整数');
  if(s.limit!=null&&(!Number.isInteger(s.limit)||s.limit<1))errors.push('期限必须为正整数');
  const seen=new Set();
  for(const [n,side,home,k,hp,xp] of v.roster){
   if(seen.has(n))errors.push('重复武将：'+n);seen.add(n);
   if(typeof officers!=='undefined'&&!officers[n])errors.push('未知武将：'+n);
   if(!Number.isInteger(side)||side<0||side>1)errors.push('部队势力无效：'+n);
   checkSite(home);
   if(!Number.isInteger(k)||k<0||k>3||!Number.isInteger(hp)||hp<1||hp>rules.unitCap||!Number.isInteger(xp)||xp<0)errors.push('部队数据无效：'+n)
  }
  for(const group of s.free||[])for(const n of String(group).split(/\s+/).filter(Boolean)){
   if(seen.has(n))errors.push('重复武将：'+n);seen.add(n);
   if(typeof officers!=='undefined'&&!officers[n])errors.push('未知武将：'+n)
  }
  for(const [n,entry] of Object.entries(v.stationed||{})){
   if(seen.has(n))errors.push('重复武将：'+n);seen.add(n);
   if(typeof officers!=='undefined'&&!officers[n])errors.push('未知武将：'+n);
   if(!Array.isArray(entry)||!Number.isInteger(entry[0])||entry[0]<0||entry[0]>=factionNames(s).length){errors.push('驻城势力无效：'+n);continue}
   checkSite(entry[1]);
  }
  for(const [n,home] of Object.entries(v.unaffiliated||{})){
   if(seen.has(n))errors.push('重复武将：'+n);seen.add(n);
   if(typeof officers!=='undefined'&&!officers[n])errors.push('未知武将：'+n);
   checkSite(home);
   if(Object.values(v.districts||{}).some(d=>d[1]===n)||
      (s.governors||[]).some((g,i)=>g===n&&!v.districts?.[[...(s.bases||[]),s.target][i]]))errors.push('在野武将兼任太守：'+n)
  }
  for(const [n,p] of Object.entries(v.deployment?.battle||{})){
   if(!v.roster.some(r=>r[0]===n))errors.push('部署武将不存在：'+n);
   if(!Number.isInteger(p)||p<0||map&&(p>=map.n*map.m||
     !rules.terrain[map.land[p]]||map.sites.some(site=>site.tiles.includes(p))))errors.push('部署格无效：'+n)
  }
  const deployed=Object.values(v.deployment?.battle||{});
  if(new Set(deployed).size!==deployed.length)errors.push('部署格重复');
  for(const [n,d] of Object.entries(v.districts)){
   checkSite(n);
   if(!Number.isInteger(d[0])||d[0]<-1||d[0]>=2+(s.locals?.length||0))errors.push('城关归属无效：'+n);
   if(d[1]&&d[1]!==actingGovernor&&!officers[d[1]])errors.push('太守不存在：'+d[1])
  }
  if(s.rulers){
   if(s.rulers.length!==factionNames(s).length)errors.push('君主数量与势力不符');
   const rulers=new Set(),membership=new Map();
   const member=(n,side)=>{if(n&&n!==actingGovernor&&side>=0){if(!membership.has(n))membership.set(n,new Set());membership.get(n).add(side)}};
   for(const [n,side] of v.roster)member(n,side);
   for(const [n,[side]] of Object.entries(v.stationed||{}))member(n,side);
   for(const [i,group] of (s.free||[]).entries()){
    const home=[...(s.bases||[]),s.target][i],side=districtAt(v,home)[0];
    for(const n of String(group).split(/\s+/).filter(Boolean))member(n,side)
   }
   for(const home of new Set([...(s.bases||[]),s.target,...Object.keys(v.districts||{})])){
    const [side,gov]=districtAt(v,home);member(gov,side)
   }
   for(const [side,n] of s.rulers.entries()){
    if(!n)continue;
    if(typeof officers!=='undefined'&&!officers[n])errors.push('君主不存在：'+n);
    if(!membership.get(n)?.has(side))errors.push('君主所属势力不符：'+n);
    if(rulers.has(n))errors.push('重复君主：'+n);rulers.add(n)
   }
  }
  for(const [n,c] of Object.entries(v.cities)){
   checkSite(n);
   for(const k of ['pop','pros','cash','res','grain'])if(!Number.isFinite(c[k])||c[k]<0)errors.push(n+' 的 '+k+' 无效');
   if(c.pros>100||!Array.isArray(c.gear)||c.gear.length!==3||c.gear.some(x=>!Number.isFinite(x)||x<0))errors.push(n+' 的资源数据无效')
  }
  for(const [n,hp] of Object.entries(v.guards)){checkSite(n);if(!Number.isFinite(hp)||hp<0)errors.push('驻军无效：'+n)}
  return [...new Set(errors)]
 }
 root.StudioScenarioRuntime={ids:globalThis.scenarioIds||[],catalog,allCatalog,validateCatalog,uniqueScenarioTitle,registerBase,modeFor,base,resolve,apply,diff,merge,validate,copy,level,xpForLevel,districtAt,factionNames,normalizePatch}
})(globalThis);
