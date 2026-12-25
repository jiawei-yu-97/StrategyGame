'use strict';
// 汉中试玩参数
const rules={
 hold:3,damage:.16, troopReference:5000, troopExponent:.75, march:[2,3,2,2], fatigue:10, assault:1.3, training:6, aura:[75,85], guards:[1000,2000,.5], unitCap:20000,
 // 运输队（k=3）每人载粮 cargo，兵装每种每人 cargo，载钱不限。
 cargo:100,
 hunger:[[10,0],[15,.01],[20,.03],[20,.05]],
 // 暴击：普攻掷骰。几率 = base + top × ((武力 − from) / span)^power，上限 cap；无武将为 base。暴击伤害 ×mult。
 crit:{base:.05,top:.2,from:50,span:50,power:3,mult:1.3,cap:.3},
 // k=3 运输队：攻防为步兵的一半，移动与地形同步兵，对所有地形攻击倍率为 1，无克制。
 move:[10,15,10,10], range:[1,1,2,1], attack:[1,1.12,.91,.5], defense:[1.12,1,.88,.56],
 // 兵种匹配只在守方位于平原时生效（见 fieldStats）。
 match:[[1,1.1,1,1],[.9,1,1.3,1],[1.1,.9,1,1],[1,1,1,1]], costs:{2:10,4:20,5:15},
 // 移动消耗（三兵种相同）、守方防御、攻方攻击
 terrain:{
 平原:[[2,2,2,2],1,[1,1.14,1,1]],古道:[[2,2,2,2],1,[1,1,1,1]],
 林地:[[3,3,3,3],1.2,[1.05,.8,1,1]],丘陵:[[3,3,3,3],1.1,[1,.9,1.1,1]],
 山地:[[4,4,4,4],1.25,[1.1,.9,1.2,1]],渡口:[[3,3,3,3],.9,[1,1,1,1]],
 关隘:[[2,2,2,2],1.4,[1,1,1,1]],城池:[[2,2,2,2],1.35,[1,1,1,1]],营垒:[[2,2,2,2],1.2,[1,1,1,1]]}
};
const campaign=typeof location!=='undefined'&&new URLSearchParams(location.search).has('full');
const W=battleMap.n,H=battleMap.m,pos=(c,r)=>r*W+c,cells=Array.from({length:W*H},(_,i)=>i),
 row=i=>Math.floor(i/W),col=i=>i%W,
 // Odd columns sit half a row lower. Each lateral step covers half a row vertically.
 gridRow=i=>row(i)+(col(i)&1)/2,
 dist=(i,j)=>{
  const dx=Math.abs(col(i)-col(j));
  return dx+Math.max(0,Math.abs(gridRow(i)-gridRow(j))-dx/2)
 };
const siteByName=new Map(battleMap.sites.map(s=>[s.name,s]));
function anchor(name,type){
 const site=siteByName.get(name);
 if(!site||type&&site.type!==type)throw Error('汉中之战缺少'+name);
 return site.tiles[0]
}
// 每将配置兵种、兵力、经验；完全版驻城，战斗版按各路集结位置展开。
const actingGovernor='代理太守';
// 关中、陇右与汉中的补充战役。
const extraScenarios={
  guanzhong:{title:'渭南之战',year:'211 年',intro:'借长安至冀县推演潼关战后的渭南西线。张鲁、刘璋各自守土。',bases:['长安','冀县'],target:'长安',names:['曹军','关中联军'],hold:1,objectiveMode:'elimination',status:'全歼对方军队',objectiveText:'全歼对方野战军、驻军及预备役即胜，无需占领都城。',
   districts:{子午关:[0,actingGovernor],南郑:[2,'张鲁'],阳平关:[2,'张卫'],成都:[3,'刘璋'],涪县:[3,'张任'],江州:[3,'严颜'],剑门关:[3,actingGovernor]},guards:{阳平关:1500,剑门关:1000,子午关:1000},locals:['张鲁军','刘璋军'],
   troops:['曹操 曹仁 徐晃 许褚 张郃','马超 韩遂 庞德 马岱'],defenders:[],units:{曹操:[0,15000,6],曹仁:[0,8500,3],徐晃:[0,8500,3],许褚:[0,8500,6],张郃:[1,8500,3],韩遂:[0,11500,6],马超:[1,19500,6],庞德:[1,11500,3],马岱:[1,7500,3]},governors:['张既','代理太守'],free:['','']},
  jieting:{title:'街亭之战',year:'228 年',intro:'马谡、王平扼守街亭，阻击张郃援军。在冀县以东设置一格街亭城寨。',bases:['长安','南郑'],target:'街亭',names:['魏军','蜀军'],hold:1,limit:20,objectiveMode:'reliefDefense',status:'街亭阻援 · 限20轮',objectiveText:'魏军攻下街亭据点即胜。蜀军守至第20轮末或提前全歼魏军即胜。',
   districts:{冀县:[1,actingGovernor],成都:[1,'蒋琬'],江州:[1,'李严'],涪县:[1,'费祎'],阳平关:[1,actingGovernor],剑门关:[1,actingGovernor],子午关:[0,actingGovernor]},guards:{街亭:1200,子午关:1000},
   troops:['张郃 郭淮 费曜','马谡 王平 高翔'],defenders:['马谡','王平'],units:{张郃:[1,14500,6],郭淮:[0,9500,6],费曜:[0,5000,3],马谡:[0,11800,1],王平:[0,10000,3],高翔:[2,7000,1]},governors:['曹真','诸葛亮','代理太守'],free:['','']},
  caozhen:{title:'曹真伐蜀',year:'230 年',intro:'曹真、司马懿分道伐蜀，蜀军据险迎击。',bases:['长安','南郑'],target:'南郑',names:['魏军','蜀军'],hold:1,limit:24,objectiveMode:'captureDefense',status:'争夺南郑 · 限24轮',objectiveText:'魏军攻下南郑即胜。蜀军守至第24轮末或提前全歼魏军即胜。',
   districts:{成都:[1,'费祎'],江州:[1,'李严'],涪县:[1,'董允'],阳平关:[1,actingGovernor],剑门关:[1,actingGovernor],冀县:[0,'游楚'],子午关:[0,actingGovernor]},guards:{阳平关:2000,子午关:1500},
   troops:['曹真 司马懿 张郃 郭淮 费曜','诸葛亮 魏延 吴懿 王平 陈式'],defenders:['诸葛亮','魏延','王平'],units:{曹真:[0,19500,6],司马懿:[0,17000,6],张郃:[1,17000,6],郭淮:[0,14000,6],费曜:[0,11000,3],诸葛亮:[0,19500,6],魏延:[0,19000,6],吴懿:[0,16000,3],王平:[0,13000,3],陈式:[2,10500,1]},governors:['陈群','蒋琬'],free:['','']}
};
const scenarios={
  ...extraScenarios,
  qishan:{captureBase:true,requireBase:true,title:'出师北伐',year:'228 年',intro:'诸葛亮出祁山，赵云、邓芝佯攻褒斜道。关兴、张苞按演义登场。',
   bases:['南郑','长安'],target:'冀县',names:['蜀军','魏军'],hold:3, detours:{'赵云':'褒斜道','邓芝':'褒斜道','曹真':'褒斜道','王双':'褒斜道'},
   troops:["诸葛亮 魏延 赵云 关兴 张苞 马岱 马谡 王平 高翔 邓芝 吴懿","张郃 曹真 郭淮 曹洪 王双 费曜 郝昭 游楚 马遵"],
   defenders:["郭淮","马遵","游楚"],units:{
    诸葛亮:[0,15500,6],魏延:[0,10000,6],赵云:[1,7500,6],关兴:[1,5000,3],张苞:[0,5000,3],马岱:[1,5000,3],马谡:[0,8500,1],王平:[0,6000,3],高翔:[2,5000,1],邓芝:[2,6000,3],吴懿:[0,5000,3],陈式:[2,3500,1],廖化:[0,4000,3],张翼:[2,4000,3],
    张郃:[1,14000,6],曹真:[0,14500,6],郭淮:[0,12000,6],曹洪:[1,7500,3],王双:[1,6000,3],费曜:[0,7500,3],郝昭:[2,7500,6],戴陵:[0,3500,1],孙礼:[0,5000,3],游楚:[2,5000,1],马遵:[2,5000,0]},
   governors:['蒋琬','陈群','梁习'],free:['杨仪 费祎 廖化','司马懿']},
  shu:{captureBase:true,holdVictory:false,title:'刘备入蜀',year:'建安十九年（214 年）',intro:'张鲁据汉中，曹操据关中，两军只守本土。刘备由剑阁南下攻雒城；诸葛亮、张飞、赵云进击江州，严颜拒守。' ,
   bases:['剑门关','成都'],target:'雒城',fronts:{'诸葛亮':'江州','张飞':'江州','赵云':'江州','严颜':'江州'},locals:['张鲁军','曹军'],names:['刘备军','刘璋军'],hold:2,
   // 刘备 212 年已取涪县（三国志·先主传），开局由陈到驻守，免得刘璋一两回合拿下空城。
   garrisons:{陈到:'涪县'},
   troops:["刘备 庞统 黄忠 魏延 刘封 诸葛亮 张飞 赵云 陈到","刘璋 张任 严颜 李严 黄权 刘璝 冷苞 邓贤 吴懿 刘循"],
   defenders:["张任","刘璝","冷苞","邓贤","严颜"],units:{
    刘备:[0,9000,3],庞统:[2,3000,1],黄忠:[2,4500,6],魏延:[0,4500,3],刘封:[1,5000,1],卓膺:[0,2500,1],诸葛亮:[2,4500,3],张飞:[0,7500,6],赵云:[1,6500,6],简雍:[2,2000,0],陈到:[0,3000,3],
    刘璋:[0,1200,0],张任:[0,8500,6],严颜:[2,10000,6],李严:[0,7000,3],黄权:[2,3000,1],刘璝:[0,5500,1],冷苞:[1,4000,3],邓贤:[0,4000,1],吴懿:[0,3000,3],费观:[2,2500,1],吴兰:[1,3000,3],雷铜:[0,3000,3],刘循:[2,2000,1]},
   governors:['法正','许靖','董和'],free:['伊籍','刘巴']},
  jiang:{title:'姜维北伐',year:'254 年',intro:'姜维与徐质交锋。借冀县一带推演襄武战事，夏侯霸为推演增援。',
   bases:['南郑','长安'],target:'冀县',names:['蜀军','魏军'],hold:2,detours:{'夏侯霸':'子午关','张翼':'子午关','邓艾':'子午关','陈泰':'子午关'},limit:24,objectiveText:'蜀军守住冀县连续 2 个完整轮次即胜；魏军攻占南郑，或守至第 24 轮即胜。',
   troops:["姜维 夏侯霸 张嶷 廖化 张翼 胡济 傅佥","郭淮 陈泰 徐质 邓艾 王经 司马昭 钟会"],
   defenders:["徐质","王经"],units:{
    姜维:[0,16500,6],夏侯霸:[1,8500,6],张嶷:[0,7000,6],廖化:[1,5500,3],张翼:[2,5500,3],胡济:[0,4000,3],傅佥:[2,3000,1],句扶:[0,4000,3],柳隐:[2,3500,3],霍弋:[0,3000,3],
    郭淮:[0,11000,6],陈泰:[0,8500,6],徐质:[1,7500,3],邓艾:[0,6000,3],王经:[2,6000,1],陈骞:[2,3500,3],司马昭:[1,6000,3],钟会:[2,3500,1]},
   governors:['罗宪','司马师','王基'],free:['','司马孚']}
};
// 城市数据（真实人口，口数基础）。未列出的城市沿用默认值。grain 为开局粮的人口倍数（2.5 为默认，5 以上为屯粮；粮仓上限为 10 倍人口，超过上限的屯粮只在开局有效）。
const cityFigures=s=>({pop:s.pop,pros:s.pros,cash:s.cash,gear:[...s.gear],res:s.res,grainStart:s.grain});
const cityData={
  guanzhong:{
    长安:{pop:43100,pros:50,cash:6000,gear:[3000,2000,2500],res:4000,grain:12},
    冀县:{pop:34600,pros:40,cash:3000,gear:[1000,3000,1500],res:1000,grain:15},
    南郑:{pop:187200,pros:60,cash:3000,gear:[1000,300,800],res:2000,grain:2.5},
    成都:{pop:176100,pros:72,cash:7000,gear:[3500,2000,2500],res:4000,grain:2.5},
    涪县:{pop:66200,pros:50,cash:3000,gear:[1500,800,1000],res:2000,grain:2.5},
    江州:{pop:141200,pros:60,cash:5000,gear:[3000,1500,2000],res:3500,grain:2.5}},
  shu:{
    // 刘璋资给刘备「米二十万斛」（三国志·先主传）：涪县屯粮按刘备军 50,000 人（每人每日 1 粮）加涪县平民与驻军（每日 0.25 与 0.5 粮）被围 25 天计，约 168 万，取 26 倍人口（约 172 万）。开局屯粮可超过粮仓上限，产粮不能。
    涪县:{pop:66200,pros:50,cash:3000,gear:[1500,800,1000],res:1200,grain:26},
    成都:{pop:176100,pros:72,cash:7000,gear:[3500,2000,2500],res:4000,grain:2.5},
    江州:{pop:141200,pros:60,cash:5000,gear:[3000,1500,2000],res:2000,grain:2.5},
    南郑:{pop:187200,pros:60,cash:3000,gear:[1000,300,800],res:1500,grain:2.5},
    长安:{pop:43100,pros:50,cash:6000,gear:[3000,2000,2500],res:2000,grain:2.5},
    冀县:{pop:34600,pros:40,cash:3000,gear:[1000,3000,1500],res:1000,grain:2.5}},
  hanzhong:{
    成都:{pop:176100,pros:72,cash:7000,gear:[3500,2000,2500],res:1000,grain:2.5},
    江州:{pop:141200,pros:60,cash:5000,gear:[3000,1500,2000],res:1000,grain:2.5},
    涪县:{pop:66200,pros:50,cash:3000,gear:[1500,800,1000],res:1000,grain:2.5},
    南郑:{pop:107200,pros:45,cash:3000,gear:[1000,300,800],res:1000,grain:10},
    长安:{pop:140300,pros:55,cash:6000,gear:[3000,2000,2500],res:1000,grain:2.5},
    冀县:{pop:34600,pros:40,cash:3000,gear:[1000,3000,1500],res:1000,grain:2.5}},
  qishan:{
    南郑:{pop:107200,pros:45,cash:3000,gear:[1000,300,800],res:1000,grain:5},
    成都:{pop:176100,pros:72,cash:7000,gear:[3500,2000,2500],res:3000,grain:2.5},
    江州:{pop:141200,pros:60,cash:5000,gear:[3000,1500,2000],res:2500,grain:2.5},
    涪县:{pop:66200,pros:50,cash:3000,gear:[1500,800,1000],res:1000,grain:2.5},
    长安:{pop:140300,pros:55,cash:6000,gear:[3000,2000,2500],res:4000,grain:5},
    冀县:{pop:34600,pros:40,cash:3000,gear:[1000,3000,1500],res:2000,grain:15}},
  jieting:{
    长安:{pop:140300,pros:55,cash:6000,gear:[3000,2000,2500],res:2000,grain:2.5},
    南郑:{pop:107200,pros:45,cash:3000,gear:[1000,300,800],res:1000,grain:5},
    成都:{pop:176100,pros:72,cash:7000,gear:[3500,2000,2500],res:2000,grain:2.5},
    江州:{pop:141200,pros:60,cash:5000,gear:[3000,1500,2000],res:1500,grain:2.5},
    涪县:{pop:66200,pros:50,cash:3000,gear:[1500,800,1000],res:1000,grain:2.5},
    冀县:{pop:34600,pros:40,cash:3000,gear:[1000,3000,1500],res:1000,grain:5}},
  caozhen:{
    长安:{pop:140300,pros:55,cash:6000,gear:[3000,2000,2500],res:4000,grain:5},
    冀县:{pop:34600,pros:40,cash:3000,gear:[1000,3000,1500],res:2000,grain:10},
    南郑:{pop:107200,pros:45,cash:3000,gear:[1000,300,800],res:1000,grain:5},
    成都:{pop:176100,pros:72,cash:7000,gear:[3500,2000,2500],res:4000,grain:2.5},
    江州:{pop:141200,pros:60,cash:5000,gear:[3000,1500,2000],res:3500,grain:2.5},
    涪县:{pop:66200,pros:50,cash:3000,gear:[1500,800,1000],res:2000,grain:2.5}},
  jiang:{
    南郑:{pop:107200,pros:45,cash:3000,gear:[1000,300,800],res:1000,grain:5},
    成都:{pop:176100,pros:72,cash:7000,gear:[3500,2000,2500],res:2000,grain:2.5},
    江州:{pop:141200,pros:60,cash:5000,gear:[3000,1500,2000],res:1500,grain:2.5},
    涪县:{pop:66200,pros:50,cash:3000,gear:[1500,800,1000],res:1000,grain:2.5},
    长安:{pop:140300,pros:55,cash:6000,gear:[3000,2000,2500],res:3500,grain:2.5},
    冀县:{pop:34600,pros:40,cash:3000,gear:[1000,3000,1500],res:2000,grain:15}}
};
const scenarioId=typeof location==='undefined'?null:new URLSearchParams(location.search).get('scenario');
const scenario=Object.hasOwn(scenarios,scenarioId)?scenarios[scenarioId]:null;
const northern=scenario===scenarios.qishan;
const invasion=scenario===scenarios.shu;
if(invasion){
 // 雒城位于涪县至成都之间，仅在入蜀剧本增设。
 const p=pos(12,43);
 siteByName.set('雒城',{name:'雒城',type:'fort',displayName:'雒城 · 城寨',tiles:[p]})
}
if(scenarioId==='jieting')siteByName.set('街亭',{name:'街亭',type:'fort',displayName:'街亭 · 城寨',tiles:[pos(28,4)]});
if(scenario)rules.hold=scenario.hold;
const city=anchor(scenario?.target??'南郑'),sources=(scenario?.bases??['成都','长安']).map(n=>anchor(n));
const gate=scenario?city:anchor('阳平关','pass');
const names=[...(scenario?.names??['刘备军','曹军']),...(scenario?.locals??[])];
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
const locations=Object.fromEntries(battleMap.labels.map(({i,name})=>[i,name]));
const cities=new Map(),siteAt=new Map(),land=battleMap.land.slice();
for(const site of siteByName.values()){
 const p=site.tiles[0];
 siteAt.set(p,site);locations[p]=site.name;
 cities.set(p,site.tiles);
 for(const i of site.tiles)land[i]=site.type==='city'?'城池':'关隘';
}
const isGate=i=>land[i]==='关隘';
const cityCells=new Set([...cities.values()].flat());
const cityDistances=cells.map(i=>Math.min(...cities.get(city).map(p=>dist(i,p))));
const cityDistance=i=>cityDistances[i];
const pass=i=>!cityCells.has(i)&&!!rules.terrain[land[i]];
const near=cells.map(i=>{
 const c=col(i),r=row(i),d=c%2?1:-1;
 return [[c,r-1],[c,r+1],[c-1,r],[c+1,r],[c-1,r+d],[c+1,r+d]]
 .filter(([a,b])=>a>=0&&a<W&&b>=0&&b<H).map(([a,b])=>pos(a,b)).filter(pass)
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
   const routeCenter=s?null:['马超','魏延','刘封'].includes(roster[id][0])?pos(38,28):pos(29,22);
   const route=routeCenter?distances([routeCenter]):null;
   const available=route?candidates.slice().sort((a,b)=>(route[a]??999)-(route[b]??999)):candidates;
   const i=available.find(i=>!taken.has(i)&&(s||front[i]>=3||front[i]==null)&&
     (s||!near[i].some(j=>opponents.has(j))))??candidates.find(i=>!taken.has(i));
   if(i==null)throw Error('粮源周围可用格不足，无法部署');
   deploymentCells[id]=pick(i)
  }
  const rear=candidates.filter(i=>!taken.has(i)&&land[i]!=='关隘'&&!locations[i]&&home[i]<home[deploymentCells[ids[0]]]);
  for(const i of rear.slice(0,2)){
   depots.push(pick(i));land[i]='营垒';locations[i]=names[s]+'粮栈'
  }
 }
}
// 开局名单：姓名、势力、出发城、兵种、兵力、经验。统帅、武力、智力、政治从 officers.js 读取。
const roster=[
 ['刘备',0,'成都',0,19500,3],['赵云',0,'成都',1,13000,6],
 ['黄忠',0,'成都',2,13000,6],['张飞',0,'成都',0,13500,3],
 ['马超',0,'成都',1,11000,3],['魏延',0,'成都',0,11000,1],
 ['严颜',0,'成都',2,8500,3],['刘封',0,'成都',1,8500,1],
 ['夏侯渊',1,'长安',1,19500,6],['张郃',1,'长安',0,16000,6],
 ['郭淮',1,'长安',2,11000,3],['徐晃',1,'长安',0,13000,3],
 ['曹洪',1,'长安',1,13500,3],['曹休',1,'长安',1,11000,1],
 ['王平',1,'长安',0,13000,1]
].map(([name,s,home,k,hp,xp])=>{const o=officers[name];return [name,s,home,k,hp,o.command,o.strength,o.intelligence,o.politics,xp]});
// 城关配置为战役推演，未参与主战的将领分任地方长官。
// 固定守军以驻军部队表示。未列出的关隘没有固定守军。
const gateGuards={
 hanzhong:{阳平关:3000,剑门关:2000},
 qishan:{阳平关:1500,子午关:1000},
 shu:{剑门关:2500,雒城:1800,阳平关:1800,子午关:1200},
 jiang:{子午关:1500}
};
const districts={
 hanzhong:{江州:[0,'陈式'],涪县:[0,'高翔'],剑门关:[0,'马岱'],南郑:[1,'杜袭'],冀县:[1,'张既'],阳平关:[1,'夏侯尚'],子午关:[1,actingGovernor]},
 qishan:{成都:[0,'董允'],江州:[0,'李严'],涪县:[0,'张翼'],阳平关:[0,'陈式'],剑门关:[0,actingGovernor],子午关:[1,'戴陵']},
 shu:{江州:[1,'费观'],涪县:[0,'简雍'],南郑:[2,'张鲁'],阳平关:[2,'张卫'],长安:[3,'曹操'],冀县:[3,'夏侯渊'],子午关:[3,'张既']},
 jiang:{成都:[0,'霍弋'],江州:[0,'柳隐'],涪县:[0,'句扶'],阳平关:[0,actingGovernor],剑门关:[0,actingGovernor],子午关:[1,'陈骞']}
};
for(const [id,v] of Object.entries(extraScenarios)){
 districts[id]=v.districts;
 gateGuards[id]=v.guards
}
if(scenario){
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
 const supply=sources.map(p=>distances(exits.get(p)));
 for(const [id,[name,s,homeName]] of roster.entries()){
  if(scenario.garrisons?.[name]){deploymentCells[id]=anchor(homeName);taken.add(deploymentCells[id]);continue}
  const east=scenario.fronts?.[name],diversion=scenario.detours?.[name];
  let center;
  if(scenarioId==='guanzhong')center=s?pos(33,5):pos(40,6);
  else if(scenarioId==='jieting')center=s?city:pos(35,5);
  else if(scenarioId==='caozhen')center=s?city:['曹真','张郃'].includes(name)?pos(50,12):pos(39,12);
  else if(s===1&&scenario.defenders.includes(name))center=anchor(homeName);
  else if(invasion)center=east?pos(36,57):s?sources[1]:pos(23,32);
  else if(diversion==='褒斜道')center=s?pos(40,10):pos(37,14);
  else if(diversion)center=s?pos(56,9):pos(50,16);
  else center=s?pos(34,5):pos(26,12);
  const start=exits.get(center)??[center];
  const d=distances(start),home=supply[s];
  const choices=cells.filter(i=>pass(i)&&!taken.has(i)&&home[i]!=null);
  choices.sort((a,b)=>(d[a]??100+dist(a,center))-(d[b]??100+dist(b,center))||home[a]-home[b]||a-b);
  if(!choices.length)throw Error('无法部署'+name);
  deploymentCells[id]=choices[0];taken.add(choices[0])
 }
}
if(scenario)deployColumns();else fieldDeployment();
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
const difficulties=[
 {name:'初级',troops:.8,xp:-2,cap:85},
 {name:'中级',troops:1,xp:0,cap:100},
 {name:'高级',troops:1.2,xp:3,cap:115}
];
const capital=s=>towns.get(sources[s])?.s===s?sources[s]:[...towns.values()].find(c=>c.s===s)?.p;
function init(player=0,difficulty=1){
 initField(player,difficulty);startRealm(player,difficulty);Grain.init();refresh();globalThis.BattleLog?.start();begin(0)
}
let campaignSide=0,achieved=[];
function initField(player=0,difficulty=1){
 campaignSide=player;achieved=[];
 towns=new Map();
 caps=names.map((_,s)=>difficulties[s===player?1:difficulty].cap);
 for(const [p,s,gov,free] of scenario?[...sources,city].map((p,i)=>[p,i?1:0,scenario.governors[i],scenario.free[i]]):[[sources[0],0,'诸葛亮','法正 黄权 刘巴 陈到 孟达'],[sources[1],1,'曹操','许褚 曹真'],[city,1,'司马懿','']]){
  if(towns.has(p))continue;
  const poor=p===city&&!sources.includes(p);
  towns.set(p,{p,s,gov,reserveOrg:caps[s],free:free?free.split(' '):[],pop:poor?16000:120000,pros:poor?14:72,
   cash:poor?1200:7000,grain:0,res:poor?1000:4000,gear:poor?[300,0,200]:[3500,2000,2500],
   budget:[300,300,300],tax:20,draft:5,grainShare:50,build:poor?[0,0,0,0,0,0]:[1,1,1,0,0,1],queue:[],report:'尚未结算'})
 }
 for(const p of cities.keys()){
  if(!towns.has(p))towns.set(p,{p,s:-1,gov:actingGovernor,free:[],reserveOrg:100,pop:16000,pros:14,cash:0,grain:0,res:1000,gear:[0,0,0],budget:[0,0,0],tax:20,draft:5,grainShare:50,build:[0,0,0,0,0,0],queue:[],report:'尚未结算'});
  const c=towns.get(p);
  const key=scenario?scenarioId:'hanzhong',name=siteAt.get(p).name;
  const district=districts[key][name];
  if(district)[c.s,c.gov]=district;
  if(c.s>=0)c.reserveOrg=caps[c.s];
  if(isGate(p))Object.assign(c,{pop:0,pros:0,cash:0,grain:0,res:0,gear:[0,0,0],build:[0,0,0,0,0,0]});
  else if(cityData[key]?.[name])Object.assign(c,cityFigures(cityData[key][name]));
 }
 army=roster.map(([name,s,home,k,hp,t,w,int,poli,xp],id)=>{
  const d=difficulties[s===player?1:difficulty];
  hp=Math.round(hp*d.troops);
  return {id,s,p:campaign?anchor(home):deploymentCells[id],k,hp,max:hp,t,w,int,poli,xp:Math.max(0,xp+d.xp),org:d.cap,cap:d.cap,hungry:0,used:false,moved:false}
 });
 for(const u of army)if(scenario?.garrisons?.[roster[u.id][0]]&&cities.has(u.p))u.home=u.p;
 round=1;side=held=0;secured=continuous=false;historyLog=[scenario?.intro??'金牛道攻阳平关，米仓道直取南郑']
}
function refresh(){
  for(const u of army)if(u.k===3&&!(u.hp>0)&&hasCargo(u))clearCargo(u);
 area=cells.map(()=>({f:[0,0],owner:-1}));
 for(const u of army)if(u.hp&&u.home==null)for(const i of cells){
  const d=dist(i,u.p);if(d<=radius(u)&&pass(i))area[i].f[u.s]+=strength(u)/2**d
 }
 for(const a of area)a.owner=a.f[0]===a.f[1]?-1:+(a.f[1]>a.f[0]);
 for(const u of army)if(u.hp&&u.home==null)area[u.p].owner=u.s;
 lines=sources.map((_,s)=>{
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
const cityOwner=()=>towns.get(city).s;
const controls=()=>cityOwner()===0&&(!scenario?.requireBase||towns.get(sources[0]).s===0);
const level=xp=>Math.floor((1+Math.sqrt(1+8*xp+1e-10))/2),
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
function stats(u){
 const t=effective(u,'t'),p=effective(u,'poli'),l=level(u.xp),[g,r,b]=rules.guards;
 const bonus=u.w/100*(Math.min(u.hp,g)+b*Math.min(r,Math.max(0,u.hp-g)));
 const quality=(.5+t/100+l**Math.log10(1.5))/2+bonus/Math.max(1,u.hp);
 return {t,p,l,bonus,atk:rules.attack[u.k]*quality*(.65+.0035*u.org),def:rules.defense[u.k]*quality*(.8+.002*u.org)}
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
const recover=u=>.8+.004*effective(u,'poli');
function fieldStats(u,v){
 const st=stats(u),tile=rules.terrain[land[u.p]],match=v&&land[v.p]==='平原'?rules.match[u.k][v.k]:1;
 const attackTerrain=v?rules.terrain[land[v.p]][2][u.k]:1;
 return {...st,atk:st.atk*attackTerrain*match,def:st.def*tile[1],match,attackTerrain}
}
function starvation(u){
 const [loss,rate]=rules.hunger[Math.min(u.hungry,rules.hunger.length-1)];
 return {org:Math.min(u.org,loss),hp:Math.ceil(u.hp*rate)}
}
const canCounter=(u,v)=>!(u.k===2&&v.k===2)&&dist(u.p,v.p)<=rules.range[v.k];
function effectiveTroops(n){
 if(!(n>0))return 0;
 if(rules.troopExponent===1)return n;
 return rules.troopReference*(n/rules.troopReference)**rules.troopExponent
}
function hit(u,v,kind=2,crit=1){
 if(!(u.hp>0)||!(v.hp>0))return [0,0];
 const a=fieldStats(u,v),b=fieldStats(v);
 const n=Math.min(v.hp,Math.max(0,Math.round(rules.damage*effectiveTroops(u.hp)*a.atk/b.def*(kind===4?rules.assault:kind===5 ? .8 : 1)*crit)));
 // 只有震慑削减目标组织度；普攻和强攻不削减。
 const loss=kind===5?(12+70*n/v.hp)*(1.1-.002*b.p):0;
 return [n,Math.min(v.org,Math.round(loss))]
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
 return {kind,to:v.p,damage,loss,counter,self:Math.min(u.org,rules.costs[kind]),label:kind===2?'普攻':tactics[u.k][kind-4]}
}
// 运输队（k=3）没有战法，tactics[3] 为空。
const tactics=[['奋击','震慑'],['突击','冲阵'],['强射','扰射'],[]];
function moves(u){
 const budget=rules.move[u.k],extra=u.org>rules.fatigue?rules.march[u.k]:0;
 const best=[],paths=[],queue=[u.p];best[u.p]=0;paths[u.p]=[u.p];
 for(const i of queue){
  if(i!==u.p&&strength(u)<2*zoc(u,i))continue;
  for(const j of roadLinks(i,u.s)){
   const cost=best[i]+rules.terrain[land[j]][0][u.k];
   if(cost>budget+extra||best[j]<=cost||at(j)?.s===1-u.s)continue;
   best[j]=cost;paths[j]=[...paths[i],j];queue.push(j)
  }
 }
 const routes=[...new Set(queue)].filter(i=>i!==u.p&&!isGate(i)&&!at(i)).map(to=>({kind:+(best[to]>budget),to,path:paths[to]}));
 // 友城只作终点，不能借城穿越敌方控制区。
 for(const c of towns.values()){
  if(c.s!==u.s||c.p===u.sortie)continue;
  const gate=exits.get(c.p).filter(i=>best[i]+1<=budget+extra&&(i===u.p||strength(u)>=2*zoc(u,i)))
   .sort((a,b)=>best[a]-best[b])[0];
  if(gate==null)continue;
  const to=cities.get(c.p).find(i=>near[i].includes(gate));
  routes.push({kind:+(best[gate]+1>budget),to,path:[...paths[gate],to],enter:c.p})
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
 for(const v of living(1-u.s))if(dist(u.p,v.p)<=rules.range[u.k])
  for(const k of u.k===3?[2]:[2,4,5])if(u.org>rules.costs[k])acts.push(duel(u,v,k));
 if(u.org>rules.costs[2])for(const c of towns.values()){
  if(c.s!==u.s)for(const i of cities.get(c.p).slice(isGate(c.p)?0:1))
   if(dist(i,u.p)<=rules.range[u.k])acts.push(siege(u,c,i))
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
  return a.kind===3?'休整 +'+Math.min(u.cap-u.org,Math.round(25*recover(u))):a.kind===8?'训练 +⅓ XP':'收兵'
}
const place=i=>locations[i]||land[i];
// 从目的地反推剩余地形消耗。每轮重算敌军阻断，实际落点仍由 moves 校验控制区和占格。
function marchDistances(u,target){
 const blocked=new Set(living(1-u.s).map(v=>v.p));
 const queue=(exits.get(target)??[target]).filter(p=>pass(p)&&!blocked.has(p)),cost=[];
 for(const p of queue)cost[p]=0;
 for(const p of queue){
  const next=cost[p]+rules.terrain[land[p]][0][u.k];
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
  if(origin&&!isGate(origin.p)&&a.enter==null&&u.k!==3){const amount=Math.min(Math.max(0,origin.grain-origin.pop*Grain.config.civilian-(cityStrength(origin)-u.hp)*Grain.config.garrison),Math.max(0,u.hp*Grain.config.departure-(u.carriedGrain||0)));origin.grain-=amount;u.carriedGrain=(u.carriedGrain||0)+amount}
  if(origin&&a.enter!==origin.p)leaveCity(origin,u);
  u.previousCell=u.p;u.home=null;u.moved=true;u.org-=a.kind*rules.fatigue;
  if(a.enter!=null){
   u.home=u.p=a.enter;const depot=towns.get(a.enter);if(depot&&depot.training!=null)u.train=depot.training;if(depot&&!isGate(a.enter)&&u.k!==3){depot.grain+=u.carriedGrain||0;u.carriedGrain=0}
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
  else if(a.kind===3)u.org=Math.min(u.cap,u.org+Math.round(25*recover(u)));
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
  if(a.siege!=null&&!a.hp&&foes.some(v=>exits.get(a.siege).includes(v.p)&&dist(v.p,u.p)<=rules.range[u.k]))return -1;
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
   +Math.min(3,support)*30+power.def*rules.terrain[land[p]][1]*120+power.atk*60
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
