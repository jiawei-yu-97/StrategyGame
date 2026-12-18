'use strict';
// V0.4 试玩参数。所有库存以本城为单位。
const economy={
 buildings:['兵器厂','马厩','市场','农田','粮仓','军营'],
 price:1800,work:400,slots:8,storage:30000,capacity:200000,
 tax:[0,10,20,30,40,50],draft:[0,5,10,15,20],cost:[1,2,1],
 governor:{growth:.003,draft:.002,income:.002,craft:.004,work:.005,prosper:.01},
 deadline:30,transfer:2
};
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
 policies=[0,1].map(()=>({tax:20,draft:5}));
 caps=[0,1].map(s=>difficulties[s===human?1:difficulty].cap);
 for(const [p,s,gov,free] of [[sources[0],0,'诸葛亮','法正 黄权 刘巴 马岱 陈到 孟达'],[sources[1],1,'曹操','曹真 许褚'],[city,1,'司马懿','']]){
  const poor=p===city;
  towns.set(p,{p,s,gov,free:free?free.split(' '):[],pop:poor?16000:120000,pros:poor?14:72,
   cash:poor?1200:7000,grain:poor?3000:18000,res:poor?300:4000,gear:poor?[300,0,200]:[3500,2000,2500],
   budget:[300,300,300],build:poor?[0,0,0,1,0,0]:[1,1,1,1,0,1],queue:[],report:'尚未结算'})
 }
 for(const u of army){
  assign(u,roster[u.id][0]);u.p=u.home=u.id===16?city:sources[u.s];
  u.train=2;u.credit=0
 }
 historyLog=['汉中迁民 · 杜袭守南郑，刘军自成都北进'];settle(0)
}
function settle(s){
 for(const t of transfers.filter(t=>t.s===s))if(!--t.left){
  const c=towns.get(t.dest);
  (c.s===s?c:towns.get(sources[s])).free.push(t.name)
 }
 transfers=transfers.filter(t=>t.left);
 for(const c of towns.values())if(c.s===s){
  const {tax,draft}=policies[s],{pop,pros,build:b}=c,pol=officers[c.gov]?.politics||0;
  const bonus=k=>1+pol*economy.governor[k];
  const growth=Math.round(pop*.012*Math.max(0,1-pop/economy.capacity)*bonus('growth'));
  const n=Math.min(pop,Math.floor(pop*draft/1000*bonus('draft')));
  const income=Math.floor(pop*tax/2000*(.25+pros/100)*(1+b[2]*.2)*bonus('income'));
  const grain=Math.floor(pop*tax/1000*(.7+pros/200)*(1+b[3]*.2)*bonus('income'));
  c.pop+=growth-n;c.res+=n;c.cash+=income;c.grain=Math.min(storage(c),c.grain+grain);
  c.pros=Math.min(100,Math.max(0,pros+3-tax*.18+b[2]*.6+pol*economy.governor.prosper));
  const capacity=[Math.floor(b[0]*700*bonus('craft')),Math.floor(b[1]*300*bonus('craft'))];
  const made=[0,0,0];
  for(const k of [0,2,1]){
   const j=+(k===1),cost=economy.cost[k];
   made[k]=Math.min(capacity[j],Math.floor(Math.min(c.cash,c.budget[k])/cost));
   capacity[j]-=made[k];c.cash-=made[k]*cost;c.gear[k]+=made[k]
  }
  for(const u of stationed(c)){
   u.used=u.moved=false;
   const factor=1+u.t/250+b[5]*.15;
   u.credit=Math.min(7,u.credit+4-u.train);
   if(u.train===0||u.train<4&&u.credit>=4&&u.org>=60&&u.xp<rules.training){
    u.credit-=4;
    if(u.xp<rules.training){u.xp=Math.min(rules.training,u.xp+factor/3);u.org=Math.max(0,u.org-5);u.last='训练'}
    else u.last='训练已满'
   }else{u.org=Math.min(u.cap,u.org+Math.round(20*factor));u.last='休整'}
  }
  const job=c.queue[0];
  if(job&&(job.left-=Math.floor(100*bonus('work')))<=0){b[job.k]++;c.queue.shift()}
  c.report='第 '+round+' 轮 · 自增 '+growth+'　征兵 '+n+'　税金 '+income+'　征粮 '+grain+'　产出（步/骑/弓）'+made.join('/');
  historyLog.unshift(place(c.p)+' · '+c.report)
 }
}
function buildHouse(c,k){
 if(c.cash<economy.price||occupied(c)>=economy.slots)return;
 c.cash-=economy.price;c.queue.push({k,left:economy.work})
}
const occupied=c=>c.build.reduce((a,b)=>a+b,0)+c.queue.length;
function recruit(c,k,n,u){
 if(!Number.isInteger(n)||n<=0||c.res<n||c.gear[k]<n||u&&(!stationed(c).includes(u)||u.k!==k))return false;
 c.res-=n;c.gear[k]-=n;
 if(u)reinforce(u,n);
 else{
  u={id:army.length,s:c.s,k,hp:n,max:n,xp:0,org:caps[c.s],cap:caps[c.s],p:c.p,home:c.p,train:2,credit:0,hungry:0,used:false,moved:false};
  army.push(u);assign(u,'')
 }
 return true
}
function changeOffice(c,name,u){
 if(name&&!c.free.includes(name))return;
 const old=u?generals[u.id]:c.gov;
 if(name)c.free.splice(c.free.indexOf(name),1);
 if(old)c.free.push(old);
 if(u)assign(u,name);else c.gov=name
}
function disband(c,u){
 if(!stationed(c).includes(u))return;
 changeOffice(c,'',u);c.pop+=u.hp;c.gear[u.k]+=u.hp;u.hp=u.xp=0
}
function exitTile(c){
 return perimeter(c.p).filter(i=>!at(i)).sort((a,b)=>toCity[a]-toCity[b])[0]
}
function deploy(c,u){
 const p=exitTile(c);
 if(p==null||!generals[u.id]||u.used||!stationed(c).includes(u))return false;
 u.home=null;u.p=p;u.moved=false;refresh();return true
}
function conquer(){
 const c=towns.get(city),attack=living(1-c.s).filter(u=>cityDistance(u.p)===1).sort((a,b)=>b.hp-a.hp);
 const sum=us=>us.reduce((n,u)=>n+u.hp,0);
 if(sum(attack)<=sum([...localUnits(c),...stationed(c)]))return;
 const back=towns.get(sources[c.s]);
 for(const u of stationed(c))u.home=u.p=back.p;
 back.free.push(...c.free);if(c.gov)back.free.push(c.gov);
 c.gov='';c.free=[];c.s=1-c.s;c.pros*=.6+attack[0].poli*.0025;
 historyLog.unshift(tag(attack[0])+' 攻占南郑 · 原守军撤回'+place(back.p));refresh()
}
function musterAI(s){
 for(const c of towns.values())if(c.s===s){
  if(!c.queue.length)buildHouse(c,c.build[0]?2:0);
  for(const u of stationed(c)){
   recruit(c,u.k,Math.min(c.res,c.gear[u.k],Math.max(0,8000-u.hp)),u);
   deploy(c,u)
  }
 }
}

// 城务界面
const objective='刘军先行。每轮末，攻方在南郑外围的兵力超过守方外围与驻军之和即可夺城。刘军占城并保持邻城部队通粮三个完整轮次即胜。第 30 轮末由南郑归属决胜，也可全歼取胜。';
function mountRealm(){
 document.title='汉中之战（完全版）';
 for(const e of document.querySelectorAll('h1,#setup h2'))e.textContent=document.title;
 $('sheet').querySelectorAll('details')[1].innerHTML='<summary>战略目标 · 汉中迁民</summary><p>'+objective+'</p><p>点城池或内政管理驻军，出征后可继续行军。未行动的邻城友军可入城。成都与长安为固定粮源，南郑易主后原守军撤回本营。各城库存独立，粮草运输与维持费待定。</p>';
 $('setup').insertAdjacentHTML('beforeend','<a href="battle.html">阳平对峙 · 战斗版 →</a>');
 $('menu').insertAdjacentHTML('afterend','<button id="government">内政</button>');
 document.body.insertAdjacentHTML('beforeend','<dialog id="court"></dialog>');
 $('government').onclick=()=>openCity(selected&&selected.s===player?[...towns.values()].find(c=>localUnits(c).includes(selected))?.p??sources[player]:sources[player])
}
function realmBrief(){
 $('brief').textContent='曹军迁民，南郑仅余杜袭一军。双方从城内整备出征。'+objective+' 敌方初始兵力系数 ×'+difficulties[$('difficulty').selectedIndex].troops
}
function realmStatus(){
 $('government').disabled=busy||finished;
 $('hold').textContent='南郑 · '+names[cityOwner()]+'　刘军稳守 '+held+'/3　限 '+economy.deadline+' 轮'
}
function openCity(p,tab=0,keep=false){
 if(busy||finished||side!==player)return;
 const c=towns.get(p),box=$('court'),scroll=keep?box.scrollTop:0;
 const again=()=>{paint();openCity(p,tab,true)};
 box.replaceChildren();
 function add(parent,type,html='',cls=''){
  const e=document.createElement(type);e.innerHTML=html;e.className=cls;parent.append(e);return e
 }
 const row=(parent=box,cls='')=>add(parent,'div','','strip '+cls);
 function button(parent,label,run,disabled=false,cls=''){
  const e=add(parent,'button',label,cls);e.disabled=disabled;e.onclick=run;return e
 }
 function pick(parent,label,items,value,run){
  const e=add(add(parent,'label',label),'select');
  for(const [v,t] of items)e.add(new Option(t,v,false,v===value));
  e.onchange=()=>{run(e.value);again()}
 }
 const head=row(box,'courtHead');
 for(const t of towns.values())button(head,place(t.p)+' · '+(t.s?'曹':'刘'),()=>openCity(t.p),false,t===c?'gold':'');
 button(head,'地图 ×',()=>{box.close();focusCell=p;clearSelection();center(p)});
 const garrison=stationed(c),field=localUnits(c);
 add(box,'h2',place(p)+'　<small>'+names[c.s]+' · 驻军 '+garrison.reduce((n,u)=>n+u.hp,0)+'　城外 '+field.reduce((n,u)=>n+u.hp,0)+'</small>');
 add(box,'p','人口 '+c.pop+'　繁荣 '+c.pros.toFixed(1)+'　钱 '+c.cash+'　粮 '+c.grain+'/'+storage(c)+'　预备役 '+c.res,'ledger');
 if(c.s!==player)add(box,'p','敌方控制，无法下令。'+objective);
 else{
  const tabs=row();
  ['驻军 '+garrison.length,'政务与营建','武将与调动'].forEach((t,i)=>button(tabs,t,()=>openCity(p,i),false,i===tab?'on':''));
  const offices=name=>[[name,name||'空缺'],...(name?[['','卸任']]:[]),...c.free.map(n=>[n,n+' · 统'+officers[n].command+' 政'+officers[n].politics])];
  const face=n=>n?'<img alt="'+n+'" src="assets/portraits/'+n+'.jpg">':'';
  const stocks=['步装','战马','弓装'];
  if(tab===0){
   add(box,'p',stocks.map((t,i)=>t+' '+c.gear[i]).join('　')+'　出征自动选择朝南郑的空格，可继续行动。');
   for(const u of field)button(box,tag(u)+' 入城',()=>{
    u.home=u.p=p;u.hungry=0;u.used=true;refresh();clearSelection();again()
   },u.used||u.moved);
   const form=row(box,'panel');
   let kind=0;
   const select=add(form,'select');types.forEach((t,i)=>select.add(new Option(t+'兵',i)));
   select.onchange=()=>kind=+select.value;
   const amount=add(form,'input');amount.type='number';amount.min=1;amount.value=1000;amount.ariaLabel='组建人数';
   button(form,'组建',()=>{if(recruit(c,kind,+amount.value))again();else msg.textContent='请检查人数、预备役及对应装备。'});
   const msg=add(form,'small','每人消耗 1 份对应装备，组建后请任命主将');
   for(const u of garrison){
    const n=generals[u.id],card=row(box,'panel');
    add(card,'div',face(n)+'<b>'+types[u.k]+'兵 '+u.hp+'</b><br>Lv.'+level(u.xp)+' · 组织 '+u.org+' '+(u.last||'')+'<br><small>经验 '+u.xp.toFixed(2)+'</small>','identity');
    pick(card,'主将',offices(n),n,v=>changeOffice(c,v,u));
    pick(card,'方针',['全训练','多训练','均衡','多休整','全休整'].map((t,i)=>[i,t]),u.train,v=>u.train=+v);
    const count=Math.min(1000,c.res,c.gear[u.k]);
    button(card,'补 '+count,()=>{recruit(c,u.k,count,u);again()},!count);
    button(card,'解散',()=>{if(confirm('解散本队？兵员归民，装备入库，经验清零。')){disband(c,u);again()}});
    button(card,!n?'待任命':u.used?'已行动':exitTile(c)==null?'无空位':'出征',()=>{
     if(deploy(c,u)){box.close();choose(u.id);showCard=true;paint();center(u.p)}
    },!n||u.used||exitTile(c)==null,'gold')
   }
  }else if(tab===1){
   add(box,'p',c.report);
   const policy=row(box,'panel');
   for(const [key,label,unit] of [['tax','全境税率','%'],['draft','全境征兵','‰']])
    pick(policy,label,economy[key].map(v=>[v,v+unit]),policies[player][key],v=>policies[player][key]=+v);
   pick(policy,'太守',offices(c.gov),c.gov,v=>changeOffice(c,v));
   add(box,'h3','每轮预算 · 步弓共用产能，依次生产步装、弓装、战马');
   const budgets=row();
   for(const k of [0,2,1])pick(budgets,stocks[k]+' '+c.gear[k]+' × 单价'+economy.cost[k],[0,100,300,500,1000,2000].map(v=>[v,v+' 钱']),c.budget[k],v=>c.budget[k]=+v);
   add(box,'h3','营建 '+occupied(c)+'/'+economy.slots+' · 每座 '+economy.price+' 钱');
   const works=row();
   economy.buildings.forEach((t,k)=>button(works,t+' ×'+c.build[k]+' ＋ '+['造步弓','育马','增税兴市','增粮','扩容','练兵'][k],()=>{buildHouse(c,k);again()},occupied(c)>=economy.slots||c.cash<economy.price));
   add(box,'p','按序施工 · '+(c.queue.map(j=>economy.buildings[j.k]+' 剩余 '+j.left+' 工').join(' → ')||'空闲')+'　每轮完成 '+Math.floor(100*(1+(officers[c.gov]?.politics||0)*economy.governor.work))+' 工')
  }else{
   add(box,'p','在驻军页任命主将，在政务页任命太守。闲置武将可跨城调动，需两轮。特技为候选，尚未生效。');
   for(const t of transfers.filter(t=>t.s===player))add(box,'p',t.name+' → '+place(t.dest)+' · 余 '+t.left+' 轮');
   for(const n of [c.gov,...garrison.map(u=>generals[u.id]),...c.free].filter(Boolean)){
    const v=officers[n],card=row(box,'panel'),free=c.free.includes(n);
    add(card,'div',face(n)+'<b>'+n+' · '+(free?'待命':n===c.gov?'太守':'主将')+'</b><br>统 '+v.command+'　武 '+v.strength+'　智 '+v.intelligence+'　政 '+v.politics,'identity');
    add(card,'small',[v.domestic_skill,v.military_skill].filter(Boolean).map(a=>a.skill_id+' '+a.level).join(' / '));
    if(free)for(const t of towns.values())if(t.s===player&&t!==c)button(card,'调往'+place(t.p),()=>{
     c.free.splice(c.free.indexOf(n),1);transfers.push({s:player,name:n,dest:t.p,left:economy.transfer});again()
    })
   }
  }
 }
 if(!box.open)box.showModal();box.scrollTop=scroll
}
