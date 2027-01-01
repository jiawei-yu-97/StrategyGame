'use strict';
// 所有库存以本城为单位。经济参数来自 game-data.js。
const politicsOf=c=>officers[c.gov]?.politics??50;
const politicsDelta=c=>politicsOf(c)-50;
const trainingNames=['全训练','多训练','均衡','多休整','全休整'];
function rulerPosition(s){
 const name=scenario?.rulers?.[s]??(scenario?scenario.troops?.[s]?.split(' ')[0]:['刘备','曹操'][s]);
 const leader=army.find(u=>u.hp&&u.s===s&&generals[u.id]===name);
 if(leader)return leader.p;
 for(const c of towns.values())if(c.s===s&&(c.gov===name||c.free.includes(name)))return c.p;
 return capital(s)??living(s)[0]?.p
}
// Training policy belongs to each city (Charlie, 2026-12-23): it sets the units stationed there,
// new units raised there, and units that enter the city. A unit can still be set on its own.
function setCityTraining(c,mode){
 c.training=mode;
 for(const u of stationed(c))u.train=mode
}
const toCity=[],frontier=[...outskirts];
for(const i of frontier)toCity[i]=1;
for(const i of frontier)for(const j of near[i])if(!toCity[j]){
 toCity[j]=toCity[i]+1;frontier.push(j)
}
let transfers;
const stationed=c=>army.filter(u=>u.hp&&u.home===c.p);
const localUnits=c=>living(c.s).filter(u=>perimeter(c.p).includes(u.p));
const storage=c=>Grain.cap(c);
const storageLimit=(c,item)=>item==='grain'?storage(c):isGate(c.p)?(item==='cash'?rules.siteStorage.cash:rules.siteStorage.gear):Infinity;
const capability=kind=>({reorganize:['城市','关隘','城寨'].includes(kind),appoint:['城市','关隘','城寨'].includes(kind),production:kind==='城市',transfer:['城市','关隘','城寨','独立粮仓'].includes(kind)});
function transferTurns(from,to,s){
 const costs=[],queue=[from];costs[from]=0;
 while(queue.length){
  queue.sort((a,b)=>costs[a]-costs[b]);const p=queue.shift();
  for(const j of roadLinks(p,s)){
   if(at(j)?.s===1-s)continue;
   const cost=costs[p]+rules.terrain[land[j]][0][0];
   if(costs[j]!=null&&costs[j]<=cost)continue;
   costs[j]=cost;queue.push(j)
  }
 }
 const cost=Math.min(...exits.get(to).map(p=>(costs[p]??Infinity)+1));
 return Number.isFinite(cost)?Math.max(1,Math.ceil(cost/(rules.move[0]*economy.transfer))):null
}
function assign(u,name){
 generals[u.id]=name;
 const v=officers[name];
 Object.assign(u,{t:v?.command||0,w:v?.strength||0,int:v?.intelligence||0,poli:v?.politics||0})
}
function startRealm(player=0,difficulty=1){
 transfers=[];generals.length=roster.length;
 // Each city sets its own tax, draft and grain sharing (Charlie, 2026-12-23). Old saves get these in campaign-save.js.
 for(const c of towns.values()){c.tax??=domesticRules.taxNeutral;c.draft??=domesticRules.draftDefault;c.grainShare??=Grain.config.shareDefault}
 for(const u of army){
  assign(u,roster[u.id][0]);u.home=cities.has(u.p)?u.p:null;u.defendedSite=u.home;
  u.train=2;u.credit=0
 }
 const guards=gateGuards[scenario?scenarioId:'hanzhong']||{};
 for(const c of towns.values())if(isGate(c.p)){
  const base=guards[siteAt.get(c.p).name];
  if(!base||c.s<0)continue;
  const d=difficulties[c.s===player?1:difficulty],hp=Math.round(base*d.troops);
  const u={id:army.length,s:c.s,k:0,hp,max:hp,xp:Math.max(0,d.xp),org:d.cap,cap:d.cap,p:c.p,home:c.p,defendedSite:c.p,train:2,credit:0,hungry:0,used:false,moved:false};
  if(campaign&&!exits.get(c.p).length){
   const refuge=[...towns.values()].filter(v=>v.s===c.s&&!isGate(v.p)).sort((a,b)=>dist(c.p,a.p)-dist(c.p,b.p))[0];
   if(refuge)u.p=u.home=u.defendedSite=refuge.p
  }
  army.push(u);assign(u,c.gov===actingGovernor?'':c.gov);c.gov=actingGovernor
 }
}
// Defeated officers regroup by hex distance, independently of army pathfinding.
function regroupOfficer(s,name,origin,unit){
 if(!name||name===actingGovernor||s<0||predicting)return;
 const dest=[...towns.values()].filter(c=>c.s===s&&!isGate(c.p))
  .sort((a,b)=>dist(origin,a.p)-dist(origin,b.p)||a.p-b.p)[0];
 if(dest){
  if(!dest.free.includes(name))dest.free.push(name);
  historyLog.unshift(name+' · 归队于'+place(dest.p))
 }else{
  transfers.push({s,name,origin,unit,regroup:true});
  historyLog.unshift(name+' · 等待归队')
 }
 globalThis.BattleLog?.trace({type:'regroup',side:s,round,name,unit,origin,dest:dest?.p??null})
}
function releaseCommander(u){
 if(predicting||u.hp>0||!generals[u.id])return;
 const name=generals[u.id];
 u.formerCommander=name;
 assign(u,'');
 regroupOfficer(u.s,name,u.home??u.p,u.id)
}
function resumeRegroup(s){
 if(predicting||![...towns.values()].some(c=>c.s===s&&!isGate(c.p)))return;
 const waiting=transfers.filter(t=>t.regroup&&t.s===s);
 transfers=transfers.filter(t=>!t.regroup||t.s!==s);
 for(const t of waiting)regroupOfficer(s,t.name,t.origin,t.unit)
}
function settle(s){
 resumeRegroup(s);
 for(const t of transfers.filter(t=>t.s===s&&!t.regroup))if(!--t.left){
  const c=towns.get(t.dest);
  if(c.s===s)c.free.push(t.name);
  else regroupOfficer(s,t.name,t.dest)
 }
 transfers=transfers.filter(t=>t.regroup||t.left);
 for(const c of towns.values())if(c.s===s){
  if(isGate(c.p)){
   for(const u of stationed(c)){u.used=u.moved=false;trainUnit(c,u)}
   continue
  }
  const oldRes=c.res;
  const {growth,n,income,made}=economyStep(c,c,campaign);
  if(c.res)c.reserveOrg=(oldRes*c.reserveOrg+n*caps[s])/c.res;
  for(const u of stationed(c)){u.used=u.moved=false;trainUnit(c,u)}
  const work=campaign?policyWork(c):0;
  const job=c.queue[0];
  if(job&&(job.left-=work)<=0){c.build[job.k]++;c.queue.shift()}
  c.report='第 '+round+' 轮 · 自增 '+growth+'　征兵 '+n+'　税金 '+Number(income.toFixed(2))+'　产出（步/骑/弓）'+made.join('/');
  historyLog.unshift(place(c.p)+' · '+c.report)
 }
}
function buildHouse(c,k){
 if(!campaign||isGate(c.p)||!economy.buildings[k]||c.buildRound===round||c.cash<economy.price||occupied(c)>=economy.slots)return false;
 c.buildRound=round;
 c.cash-=economy.price;c.queue.push({k,left:economy.work});return true
}
const occupied=c=>c.build.reduce((a,b)=>a+b,0)+c.queue.length;
function recruit(c,k,n,u){
 if(isGate(c.p)||!Number.isInteger(k)||k<0||k>3||!Number.isInteger(n)||n<=0||c.res<n||(k!==3&&c.gear[k]<n)||(u?u.hp:0)+n>rules.unitCap||u&&(!stationed(c).includes(u)||u.k!==k))return false;
 c.res-=n;if(k!==3)c.gear[k]-=n;
 if(u){u.org=(u.hp*u.org+n*c.reserveOrg)/(u.hp+n);reinforce(u,n);}
 else{
  u={id:army.length,s:c.s,k,hp:n,max:n,xp:0,org:c.reserveOrg,cap:caps[c.s],p:c.p,home:c.p,train:c.training??2,credit:0,hungry:0,used:false,moved:false};
  if(k===3){u.carriedGrain=0;u.carriedCash=0;u.carriedGear=[0,0,0]}
  army.push(u);assign(u,'')
 }
 return true
}
// A governor is an idle officer or the commander of a unit stationed in the city (Charlie, 2026-12-23).
// A commander who is also governor keeps both posts until the unit leaves the city.
const commandersIn=c=>stationed(c).map(u=>generals[u.id]).filter(Boolean);
const governorCandidates=c=>[...c.free,...commandersIn(c)];
function changeStaff(c,key,name){
 if(!['financeOfficer','worksOfficer'].includes(key))return false;
 const old=c[key]||'';
 if(name===old)return true;
 if(name&&(!c.free.includes(name)||name===c.gov||commandersIn(c).includes(name)))return false;
 if(old&&!c.free.includes(old))c.free.push(old);
 if(name)c.free.splice(c.free.indexOf(name),1);
 c[key]=name||'';return true
}
const commanderCandidates=c=>[...new Set([...c.free,c.gov])].filter(n=>n&&n!==actingGovernor&&!commandersIn(c).includes(n));
function changeOffice(c,name,u){
 const commanding=n=>commandersIn(c).includes(n);
 if(name&&!c.free.includes(name)&&!(u?commanderCandidates(c).includes(name):commanding(name)))return;
 if(u&&name&&commanding(name)&&generals[u.id]!==name)return;
 const old=u?generals[u.id]:c.gov;
 if(name&&c.free.includes(name))c.free.splice(c.free.indexOf(name),1);
 if(old&&old!==actingGovernor&&(u?old!==c.gov:!commanding(old)))c.free.push(old);
 if(u){assign(u,name);if(!name)delete u.delegation;}else c.gov=name||actingGovernor
}
function leaveCity(c,u){if(c&&generals[u.id]&&c.gov===generals[u.id])c.gov=actingGovernor}
// Transfer one officer from city c to friendly city dest (Charlie, 2026-12-23). The officer leaves every post in c:
// an idle officer leaves c.free, a commander is unassigned like an empty unit (assign(u,'')) and the unit stays in c,
// a governor hands c.gov to actingGovernor. The transfers entry records the turns to dest.
// Returns {unit, gov} (which posts were lost) or null when the officer holds no post in c or dest cannot be reached.
function transferOfficer(c,name,dest){
 const target=towns.get(dest);
 if(!c||!name||!target||target.s!==c.s||dest===c.p)return null;
 const turns=transferTurns(c.p,dest,c.s);
 const free=c.free.includes(name),u=stationed(c).find(x=>generals[x.id]===name),gov=c.gov===name,staff=['financeOfficer','worksOfficer'].find(k=>c[k]===name);
 if(turns==null||(!free&&!u&&!gov&&!staff))return null;
 if(staff)c[staff]='';
 if(free)c.free.splice(c.free.indexOf(name),1);
 if(u){leaveCity(c,u);assign(u,'');delete u.delegation}
 if(gov)c.gov=actingGovernor;
 transfers.push({s:c.s,name,dest,left:turns});
 return {unit:!!u,gov}
}
function splitUnit(c,u,n){
 if(!Number.isInteger(n)||n<1||n>=u.hp||u.s!==c.s||!stationed(c).includes(u))return false;
 const part={...u,id:army.length,hp:n,max:n};part.carriedGrain=(u.carriedGrain||0)*n/u.hp;u.carriedGrain=(u.carriedGrain||0)-part.carriedGrain;part.carriedCash=(u.carriedCash||0)*n/u.hp;u.carriedCash=(u.carriedCash||0)-part.carriedCash;part.carriedGear=(u.carriedGear||[0,0,0]).map(x=>x*n/u.hp);u.carriedGear=(u.carriedGear||[0,0,0]).map((x,i)=>x-part.carriedGear[i]);delete part.delegation;
 u.hp-=n;u.max-=n;
 army.push(part);assign(part,'');
 return part
}
function disband(c,u){
 if(!stationed(c).includes(u))return;
 // 运输队须卸空才能解散，兵员返回预备役；其他兵种归还人口和兵装。
  if(u.k===3&&hasCargo(u))return;
  changeOffice(c,'',u);
  if(u.k===3){
   c.reserveOrg=(c.res*c.reserveOrg+u.hp*u.org)/(c.res+u.hp);c.res+=u.hp
  }else{c.pop+=u.hp;c.gear[u.k]+=u.hp}
  u.hp=u.xp=0
}
function canDeploy(c,u){
 return !!generals[u.id]&&!u.used&&stationed(c).includes(u)&&moves(sortiePreview(u)).some(a=>a.enter==null)
}
// 改编（城中，花费本队本轮行动）：战斗兵种转运输队归还对应装备；转回步兵须卸空并消耗步装。
function convertUnit(c,u,k){
  if(isGate(c.p)||!stationed(c).includes(u)||u.s!==side||u.used||!(u.hp>0))return false;
  if(k===3&&Number.isInteger(u.k)&&u.k>=0&&u.k<=2){c.gear[u.k]+=u.hp;u.k=3;u.carriedGrain??=0;u.carriedCash??=0;u.carriedGear??=[0,0,0]}
  else if(k===0&&u.k===3&&!hasCargo(u)&&c.gear[0]>=u.hp){c.gear[0]-=u.hp;u.k=0}
  else return false;
  u.used=true;return true
}
// 装卸（城中）：item 为 'grain'、'cash' 或兵装编号 0、1、2；dir 为 'in'（城到车）或 'out'（车到城）。
const cargoHeld=(u,item)=>Number.isInteger(item)?(u.carriedGear?.[item]||0):item==='grain'?(u.carriedGrain||0):(u.carriedCash||0);
function cargoRoom(c,u,item,dir){
  if(!c||u.k!==3||u.s!==c.s||!stationed(c).includes(u))return 0;
  const held=cargoHeld(u,item);
  if(dir==='in'){
    const stock=Number.isInteger(item)?c.gear[item]:item==='grain'?c.grain:c.cash;
    const limit=item==='cash'?Infinity:cargoLimit(u)-held;
    return Math.max(0,Math.floor(Math.min(stock,limit)))
  }
  const stock=Number.isInteger(item)?c.gear[item]:item==='grain'?c.grain:c.cash;
  return Math.max(0,Math.min(held,storageLimit(c,item)-stock))
}
function validCargoMove(c,u,item,dir,amount){
 const max=cargoRoom(c,u,item,dir);
 return amount>0&&amount<=max&&(Number.isInteger(amount)||(dir==='out'&&amount===max))
}
function moveCargo(c,u,item,dir,amount){
  if(!validCargoMove(c,u,item,dir,amount))return false;
  const sign=dir==='in'?1:-1;
  if(Number.isInteger(item)){u.carriedGear??=[0,0,0];c.gear[item]-=sign*amount;u.carriedGear[item]+=sign*amount}
  else if(item==='grain'){c.grain-=sign*amount;u.carriedGrain=(u.carriedGrain||0)+sign*amount}
  else{c.cash-=sign*amount;u.carriedCash=(u.carriedCash||0)+sign*amount}
  return true
}
const cargoItems=['grain','cash',0,1,2];
function applyCargo(c,u,deltas){
 const moves=cargoItems.map(item=>[item,deltas[item]??0]);
 if(moves.some(([item,n])=>n!==0&&!validCargoMove(c,u,item,n>0?'in':'out',Math.abs(n))))return false;
 for(const [item,n] of moves)if(n)moveCargo(c,u,item,n>0?'in':'out',Math.abs(n));
 return true
}
function receiveCargo(c,u){
 if(!c||c.s!==u.s)return;
 const items=u.k===3?cargoItems:['grain'];
 for(const item of items){
  const held=cargoHeld(u,item),stock=Number.isInteger(item)?c.gear[item]:item==='grain'?c.grain:c.cash;
  const amount=Math.max(0,Math.min(held,storageLimit(c,item)-stock));
  if(Number.isInteger(item)){u.carriedGear??=[0,0,0];c.gear[item]+=amount;u.carriedGear[item]-=amount}
  else if(item==='grain'){c.grain+=amount;u.carriedGrain=held-amount}
  else{c.cash+=amount;u.carriedCash=held-amount}
 }
 const remaining=items.map(item=>[item,cargoHeld(u,item)]).filter(([,n])=>n>1e-9);
 if(remaining.length&&!predicting)historyLog.unshift(place(c.p)+' · 仓储已满，部队 '+u.id+' 留存 '+remaining.map(([item,n])=>(item==='grain'?'粮':item==='cash'?'钱':['步装','战马','弓装'][item])+Math.round(n)).join('、'));
}
function trainUnit(c,u){
 const fraction=Math.max(0,1-(Grain.info(u).shortage||0));
 const b=c.build;
   const factor=1+u.t/250+b[5]*.15;
   u.credit=Math.min(7,u.credit+4-u.train);
   if(u.train===0||u.train<4&&u.credit>=4&&u.org>=60&&u.xp<rules.training){
    if(fraction<1-1e-9){u.last='缺粮，暂停训练';return}
    u.credit-=4;
    if(u.xp<rules.training){u.xp=Math.min(rules.training,u.xp+factor/3);u.org=Math.max(0,u.org-5);u.last='训练'}
    else u.last='训练已满'
   }else{u.org=Math.min(u.cap,u.org+Math.round(20*factor*fraction));u.last='休整'}
}
function trainingForecast(c,u){
 const sample={...u,grainInfo:Grain.preview(u)};
 for(let i=0;i<4;i++)trainUnit(c,sample);
 return {xp:(sample.xp-u.xp)/4,org:(sample.org-u.org)/4}
}
function combine(c,target,source){
 const units=stationed(c);
 if(!source||!target||target===source||source.k!==target.k||target.hp+source.hp>rules.unitCap||!units.includes(target)||!units.includes(source))return false;
 target.org=(target.hp*target.org+source.hp*source.org)/(target.hp+source.hp);
 target.used||=source.used;
 changeOffice(c,'',source);
 merge(target,source);return true
}
function musterAI(s){
 for(const c of towns.values())if(c.s===s){
  if(!c.queue.length)buildHouse(c,c.build[0]?2:0);
  if(!army.some(u=>u.hp&&u.s===s)&&c.res&&c.free.length){
   const k=c.gear.indexOf(Math.max(...c.gear));
   if(recruit(c,k,Math.min(c.res,c.gear[k],rules.unitCap)))changeOffice(c,c.free[0],army.at(-1))
  }
  for(const u of stationed(c)){
   recruit(c,u.k,Math.min(c.res,u.k===3?Infinity:c.gear[u.k],Math.max(0,8000-u.hp)),u);
   if(!generals[u.id]||u.used||scenario?.defenders.includes(generals[u.id])&&c.p===u.defendedSite)continue;
   const preview=sortiePreview(u),goal=campaignGoal(u);
   const distance=cityRoutes.get(goal)??toCity;
   const score=a=>(distance[a.to]??100)+a.kind;
   const step=moves(preview).filter(a=>a.enter==null).sort((a,b)=>score(a)-score(b))[0];
   if(step)act(u,step)
  }
 }
}

// 城务界面
const objective=campaign?'战役目标可分别达成，失守或到期仍可继续。占领全部城市并消灭所有其他势力的部队后自动结束。':objectiveText||'刘军连续占领南郑三个完整轮次，或占领长安并全歼曹军。曹军攻占成都即胜。消灭城内驻军和预备役即可夺城。';
function mountRealm(){
 document.title=(scenario?.title??'汉中之战')+(globalThis.HanzhongV2?'':campaign?'（完全版）':'（战斗版）');
 for(const e of document.querySelectorAll('h1,#setup h2'))e.textContent=document.title;
 $('sheet').querySelectorAll('details')[1].innerHTML='<summary>战略目标</summary><p>'+objective+'</p><p>点城池或内政管理驻军，出征直接从城关中心选择行动。点远处格子可委托普通行军，结束回合时自动执行。选中部队后点可达的友城或「回城」，确认行军后自动进城。选中部队后点金框城池攻城，守军只会反击。各城储粮独立，野战军由可达城市供粮；敌军临城封锁产粮和购粮。黄「缺」和红「断」实时预计下轮部分或完全缺粮，回合开始结算损失。</p>';
 $('menu').insertAdjacentHTML('afterend','<button id="government">内政</button>');
 document.body.insertAdjacentHTML('beforeend','<dialog id="court"></dialog>');
 $('government').onclick=()=>deployment?cancelDeployment():openCity(selected&&selected.s===player?[...towns.values()].find(c=>localUnits(c).includes(selected))?.p??capital(player):capital(player))
}
function realmBrief(){
 $('brief').textContent=((campaign?'双方从城关内出发。':'')+(scenario?.intro??(campaign?'':'金牛道进攻阳平关，米仓道直取南郑。')))+objective+(campaign?' 本局战役条件仅作阶段目标。'+(objectiveText||'刘备守南郑三轮或夺长安，曹军夺成都。').replaceAll('即胜','').replaceAll('获胜','').replace('仍未分胜负则魏军胜','结算守备目标'):'')
}
function realmStatus(){
 $('government').disabled=busy||finished||capital(player)==null;
 $('hold').textContent=scenario?.status??(scenario?(invasion?'目标 · '+scenario.bases[1-player]:scenario.target+' · '+names[cityOwner()]+' '+held+'/'+rules.hold+(scenario.limit?'　限 '+scenario.limit+' 轮':'')):'南郑 · '+names[cityOwner()]+(secured?'　战略胜利 · 进攻长安':'　刘军稳守 '+held+'/3')+'　曹军目标 · 成都')
}
