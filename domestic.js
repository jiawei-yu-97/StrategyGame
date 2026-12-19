'use strict';
// V0.4 试玩参数。所有库存以本城为单位。
const economy={
 buildings:['兵器厂','马厩','市场','农田','粮仓','军营'],
 price:1800,work:400,slots:8,storage:30000,capacity:200000,
 taxMax:50,draftMax:20,budgetMax:2000,cost:[1,2,1],
 governor:{growth:.009,draft:.006,income:.006,craft:.012,work:.015,prosper:.03},
 transfer:2
};
const actingGovernor='代理太守';
const politicsOf=c=>officers[c.gov]?.politics??50;
const politicsDelta=c=>politicsOf(c)-50;
const trainingNames=['全训练','多训练','均衡','多休整','全休整'];
function rulerPosition(s){
 const name=scenario?scenario.troops[s].split(' ')[0]:s?'曹操':'刘备';
 const leader=army.find(u=>u.hp&&u.s===s&&generals[u.id]===name);
 if(leader)return leader.p;
 for(const c of towns.values())if(c.s===s&&(c.gov===name||c.free.includes(name)))return c.p;
 return capital(s)??living(s)[0]?.p
}
function setArmyTraining(s,mode){
 policies[s].training=mode;
 for(const u of army)if(u.hp&&u.s===s)u.train=mode
}
const toCity=[],frontier=[...outskirts];
for(const i of frontier)toCity[i]=1;
for(const i of frontier)for(const j of near[i])if(!toCity[j]){
 toCity[j]=toCity[i]+1;frontier.push(j)
}
let towns,policies,transfers,caps;
const stationed=c=>army.filter(u=>u.hp&&u.home===c.p);
const localUnits=c=>living(c.s).filter(u=>perimeter(c.p).includes(u.p));
const storage=c=>economy.storage*(1+c.build[4]);
const capability=kind=>({reorganize:['城市','关隘'].includes(kind),appoint:['城市','关隘'].includes(kind),production:kind==='城市',transfer:['城市','关隘','独立粮仓'].includes(kind)});
function assign(u,name){
 generals[u.id]=name;
 const v=officers[name];
 Object.assign(u,{t:v?.command||0,w:v?.strength||0,int:v?.intelligence||0,poli:v?.politics||0})
}
function startRealm(human,difficulty){
 towns=new Map();transfers=[];generals.length=roster.length;
 policies=[0,1].map(()=>({tax:20,draft:5,training:2}));
 caps=[0,1].map(s=>difficulties[s===human?1:difficulty].cap);
 for(const [p,s,gov,free] of scenario?[...sources,city].map((p,i)=>[p,i?1:0,scenario.governors[i],scenario.free[i]]):[[sources[0],0,'诸葛亮','法正 黄权 刘巴 马岱 陈到 孟达'],[sources[1],1,'曹操','曹真 许褚'],[city,1,'司马懿','']]){
  const poor=p===city;
  towns.set(p,{p,s,gov,reserveOrg:caps[s],free:free?free.split(' '):[],pop:poor?16000:120000,pros:poor?14:72,
   cash:poor?1200:7000,grain:poor?3000:18000,res:poor?300:4000,gear:poor?[300,0,200]:[3500,2000,2500],
   budget:[300,300,300],build:poor?[0,0,0,1,0,0]:[1,1,1,1,0,1],queue:[],report:'尚未结算'})
 }
 for(const u of army){
  assign(u,roster[u.id][0]);u.home=u.p;
  u.train=2;u.credit=0
 }
 historyLog=[scenario?.intro??'汉中迁民 · 杜袭守南郑，刘军自成都北进'];settle(0)
}
function settle(s){
 for(const t of transfers.filter(t=>t.s===s))if(!--t.left){
  const c=towns.get(t.dest);
  (c.s===s?c:towns.get(capital(s)))?.free.push(t.name)
 }
 transfers=transfers.filter(t=>t.left);
 for(const c of towns.values())if(c.s===s){
  const oldRes=c.res;
  const {growth,n,income,grain,made}=economyStep(c,policies[s]);
  if(c.res)c.reserveOrg=(oldRes*c.reserveOrg+n*caps[s])/c.res;
  for(const u of stationed(c)){u.used=u.moved=false;trainUnit(c,u)}
  const work=policyWork(c);
  const job=c.queue[0];
  if(job&&(job.left-=work)<=0){c.build[job.k]++;c.queue.shift()}
  c.report='第 '+round+' 轮 · 自增 '+growth+'　征兵 '+n+'　税金 '+income+'　征粮 '+grain+'　产出（步/骑/弓）'+made.join('/');
  historyLog.unshift(place(c.p)+' · '+c.report)
 }
}
function buildHouse(c,k){
 if(!economy.buildings[k]||c.buildRound===round||c.cash<economy.price||occupied(c)>=economy.slots)return false;
 c.buildRound=round;
 c.cash-=economy.price;c.queue.push({k,left:economy.work});return true
}
const occupied=c=>c.build.reduce((a,b)=>a+b,0)+c.queue.length;
function recruit(c,k,n,u){
 if(!Number.isInteger(k)||k<0||k>=types.length||!Number.isInteger(n)||n<=0||c.res<n||c.gear[k]<n||u&&(!stationed(c).includes(u)||u.k!==k))return false;
 c.res-=n;c.gear[k]-=n;
 if(u)reinforce(u,n);
 else{
  u={id:army.length,s:c.s,k,hp:n,max:n,xp:0,org:caps[c.s],cap:caps[c.s],p:c.p,home:c.p,train:policies[c.s].training??2,credit:0,hungry:0,used:false,moved:false};
  army.push(u);assign(u,'')
 }
 return true
}
function changeOffice(c,name,u){
 if((!u&&!name)||(name&&!c.free.includes(name)))return;
 const old=u?generals[u.id]:c.gov;
 if(name)c.free.splice(c.free.indexOf(name),1);
 if(old&&old!==actingGovernor)c.free.push(old);
 if(u)assign(u,name);else c.gov=name
}
function splitUnit(c,u,n){
 if(!Number.isInteger(n)||n<1||n>=u.hp||u.s!==c.s||!stationed(c).includes(u))return false;
 const part={...u,id:army.length,hp:n,max:n};
 u.hp-=n;u.max-=n;
 army.push(part);assign(part,'');
 return part
}
function disband(c,u){
 if(!stationed(c).includes(u))return;
 changeOffice(c,'',u);c.pop+=u.hp;c.gear[u.k]+=u.hp;u.hp=u.xp=0
}
function deploymentTiles(c){return perimeter(c.p).filter(i=>!at(i))}
function exitTile(c){
 return deploymentTiles(c).sort((a,b)=>toCity[a]-toCity[b])[0]
}
function deploy(c,u,p=exitTile(c)){
 if(!deploymentTiles(c).includes(p)||!generals[u.id]||u.used||!stationed(c).includes(u))return false;
 u.home=null;u.p=p;u.moved=false;refresh();return true
}
function trainUnit(c,u){
 const b=c.build;
   const factor=1+u.t/250+b[5]*.15;
   u.credit=Math.min(7,u.credit+4-u.train);
   if(u.train===0||u.train<4&&u.credit>=4&&u.org>=60&&u.xp<rules.training){
    u.credit-=4;
    if(u.xp<rules.training){u.xp=Math.min(rules.training,u.xp+factor/3);u.org=Math.max(0,u.org-5);u.last='训练'}
    else u.last='训练已满'
   }else{u.org=Math.min(u.cap,u.org+Math.round(20*factor));u.last='休整'}
}
function trainingForecast(c,u){
 const sample={...u};
 for(let i=0;i<4;i++)trainUnit(c,sample);
 return {xp:(sample.xp-u.xp)/4,org:(sample.org-u.org)/4}
}
function combine(c,target,source){
 const units=stationed(c);
 if(!source||!target||target===source||source.k!==target.k||!units.includes(target)||!units.includes(source))return false;
 target.org=Math.round((target.hp*target.org+source.hp*source.org)/(target.hp+source.hp));
 target.used||=source.used;
 changeOffice(c,'',source);
 merge(target,source);return true
}
function musterAI(s){
 for(const c of towns.values())if(c.s===s){
  if(!c.queue.length)buildHouse(c,c.build[0]?2:0);
  if(!army.some(u=>u.hp&&u.s===s)&&c.res&&c.free.length){
   const k=c.gear.indexOf(Math.max(...c.gear));
   if(recruit(c,k,Math.min(c.res,c.gear[k])))changeOffice(c,c.free[0],army.at(-1))
  }
  for(const u of stationed(c)){
   recruit(c,u.k,Math.min(c.res,c.gear[u.k],Math.max(0,8000-u.hp)),u);
   deploy(c,u)
  }
 }
}

// 城务界面
const objective=objectiveText||'刘军连续占领南郑三个完整轮次，或占领长安并全歼曹军。曹军攻占成都即胜。消灭城内驻军和预备役即可夺城。';
function mountRealm(){
 document.title=(scenario?.title??'汉中之战')+'（完全版）';
 for(const e of document.querySelectorAll('h1,#setup h2'))e.textContent=document.title;
 $('sheet').querySelectorAll('details')[1].innerHTML='<summary>战略目标</summary><p>'+objective+'</p><p>点城池或内政管理驻军，出征时点选城外高亮格，出城后可继续行军。选中部队后点可达的友城或「回城」，确认行军后自动进城。选中部队后点金框城池攻城，守军只会反击。各城库存独立，粮草运输与维持费待定。</p>';
 $('menu').insertAdjacentHTML('afterend','<button id="government">内政</button>');
 document.body.insertAdjacentHTML('beforeend','<dialog id="court"></dialog>');
 $('government').onclick=()=>deployment?cancelDeployment():openCity(selected&&selected.s===player?[...towns.values()].find(c=>localUnits(c).includes(selected))?.p??capital(player):capital(player))
}
function realmBrief(){
 $('brief').textContent=(scenario?.intro??'曹军迁民，南郑仅余杜袭一军。双方从城内整备出征。')+objective+' 敌方初始兵力系数 ×'+difficulties[$('difficulty').selectedIndex].troops
}
function realmStatus(){
 $('government').disabled=busy||finished||capital(player)==null;
 $('hold').textContent=scenario?(invasion?'目标 · '+scenario.bases[1-player]:scenario.target+' · '+names[cityOwner()]+' '+held+'/'+rules.hold+(scenario.limit?'　限 '+scenario.limit+' 轮':'')):'南郑 · '+names[cityOwner()]+(secured?'　战略胜利 · 进攻长安':'　刘军稳守 '+held+'/3')+'　曹军目标 · 成都'
}
