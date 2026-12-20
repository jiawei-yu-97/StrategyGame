'use strict';
let courtAscending=false,courtSort='level',courtOfficerSort='name',courtDesc=true;
const courtForms=new Map();
function openCity(p,tab=0,keep=false){
 if(busy||finished||side!==player)return;
 const c=towns.get(p),box=$('court');if(!c)return;
 const left=keep?box.querySelector('.courtBody')?.scrollLeft||0:0,scroll=keep?box.scrollTop:0,again=()=>{paint();openCity(p,tab,true)};
 if(!courtForms.has(p))courtForms.set(p,{kind:0,amount:'1000',counts:{}});
 const formState=courtForms.get(p);
 box.replaceChildren();
 const add=(parent,type,html='',cls='')=>{const e=document.createElement(type);e.className=cls;e.innerHTML=html;parent.append(e);return e};
 const button=(parent,label,fn,disabled=false,cls='')=>{const e=add(parent,'button',label,cls);e.disabled=disabled;e.onclick=fn;return e};
 const select=(parent,label,items,value,fn)=>{parent.append(gameSelect(label,items,value,v=>{fn(v);again()}))};
 const offices=n=>{
  const names=[n,...c.free].filter(Boolean).sort((a,b)=>officers[b].command-officers[a].command);
  return [...names.map(x=>{
   const o=officers[x];
   return [x,x+' · 统'+o.command+' 政'+o.politics+' 武'+o.strength]
  }),[n?'':n,n?'卸任':'空缺']]
 };
 const head=add(box,'div','','courtHead');head.append(gameSelect('本方地点',[...towns.values()].filter(t=>t.s===player).map(t=>[t.p,place(t.p)]),c.s===player?c.p:capital(player),v=>openCity(v)));
 button(head,'返回地图 ×',()=>{box.close();focusCell=p;clearSelection();center(p)});
 const g=stationed(c),field=localUnits(c);
 add(box,'h2',place(p)+' <small>'+(names[c.s]??'中立')+(isGate(p)?' · 守军 '+cityStrength(c)+'（含关防 '+c.res+'）':' · 守军 '+cityStrength(c)+'（含预备役 '+c.res+'）')+' · 城外 '+field.reduce((a,u)=>a+u.hp,0)+'</small>');
 if(!isGate(p))add(box,'div',([['pop',c.pop],['pros',c.pros.toFixed(1)],['cash',c.cash],['grain',c.grain+'/'+storage(c)],['res',c.res],...[0,1,2].map(k=>[k,c.gear[k]])]).map(([k,v])=>'<span>'+resourceIcon(k)+' '+v+'</span>').join(''),'ledger');
 const enemyCity=c.s!==player;
 if(enemyCity&&tab!==2)tab=3;
 const tabs=add(box,'nav','','courtTabs');
 if(enemyCity){add(tabs,'strong',c.s<0?'无主 · 可派兵占领':'敌方 · 仅供查看');button(tabs,'武将',()=>openCity(p,3));if(!isGate(p))button(tabs,'建筑',()=>openCity(p,2));}
 else (campaign&&!isGate(p)?[['驻军',0],['政策',1],['营建',2],['武将',3]]:[['驻军',0],['武将',3]]).forEach(([s,i])=>button(tabs,s,()=>openCity(p,i),false,i===tab?'on':''));
 const root=add(box,'div','','courtBody');
 if(tab===1)renderPolicy(c,root,again);else if(tab===2){if(enemyCity)add(root,'p','建筑 '+occupied(c)+' / '+economy.slots+' · '+economy.buildings.map((n,i)=>n+' '+c.build[i]).join(' · '));else renderBuilding(c,root,again);}
 else if(tab===0){
 add(root,'p','出征后从城关中心开始行军。');
 for(const u of field)button(root,tag(u)+' 入城',()=>{delete u.delegation;u.home=u.p=p;u.hungry=0;u.used=true;refresh();clearSelection();again()},u.used||u.moved);
 if(!isGate(p)){const form=add(root,'div','','panel');select(form,'兵种',types.map((t,i)=>[i,t+'兵']),formState.kind,v=>formState.kind=v);
 const amount=add(form,'input');amount.type='number';amount.min=1;amount.value=formState.amount;amount.oninput=()=>formState.amount=amount.value;amount.setAttribute('aria-label','组建人数');
 const msg=add(form,'small','每人消耗一份装备');button(form,'组建',()=>{if(recruit(c,formState.kind,+amount.value))again();else msg.textContent='请检查人数、预备役及装备。'});}
 const sort=add(root,'div','','strip');
 const own=army.filter(u=>u.hp&&u.s===player);
 const mode=policies[player].training;
 select(sort,'全军方针 · '+own.length+' 队',trainingNames.map((t,i)=>[i,t]),mode,v=>setArmyTraining(player,v));
 const overrides=own.filter(u=>u.train!==mode).length;
 if(overrides)add(sort,'small',overrides+' 队单独设置');
 const table=add(root,'table','','troopTable'),tr=add(add(table,'thead'),'tr');
 add(tr,'th','部队');
 for(const [key,title] of [['hp','兵力'],['level','等级'],['org','组织度'],['train','方针']]){
  const active=courtSort===key,th=add(tr,'th');
  if(active)th.setAttribute('aria-sort',courtAscending?'ascending':'descending');
  button(th,title+(active?(courtAscending?' ↑':' ↓'):' ↕'),()=>{
   courtAscending=active?!courtAscending:false;courtSort=key;again()
  });
 }
 function splitDialog(u){
  const d=add(document.body,'dialog','','splitDialog');
  d.setAttribute('aria-label','拆分部队');
  add(d,'h2','拆分部队');
  add(d,'p',(generals[u.id]||'未任命')+' · '+types[u.k]+'兵 '+u.hp+' 人');
  const label=add(d,'label','拆出人数'),amount=add(label,'input'),slider=add(d,'input');
  const max=u.hp-1;
  for(const input of [amount,slider]){
   Object.assign(input,{type:input===amount?'number':'range',min:1,max,step:1,value:Math.floor(u.hp/2)});
  }
  amount.inputMode='numeric';amount.required=true;
  slider.setAttribute('aria-label','调整拆出人数');
  const preview=add(d,'p','','splitPreview');
  const actions=add(d,'div','','row');
  button(actions,'取消',()=>d.close());
  const ok=button(actions,'确认拆分',()=>{
   const part=splitUnit(c,u,amount.valueAsNumber);
   if(!part)return;
   d.close();again();
   box.querySelector('[data-troop="'+part.id+'"]')?.scrollIntoView({block:'nearest'})
  },false,'gold');
  function update(){
   ok.disabled=!amount.validity.valid;
   if(ok.disabled){preview.textContent='请输入 1 至 '+max+' 的整数';return}
   slider.value=amount.value;
   preview.textContent='原队 '+(u.hp-amount.valueAsNumber)+' 人 · 新队 '+amount.value+' 人（无主将）';
  }
  amount.oninput=update;
  slider.oninput=()=>{amount.value=slider.value;update()};
  d.onclose=()=>d.remove();
  update();d.showModal();amount.focus();amount.select()
 }
 const sorted=[...g].sort((a,b)=>(courtSort==='level'?b.xp-a.xp:b[courtSort]-a[courtSort])*(courtAscending?-1:1));
 for(const u of sorted){
 const n=generals[u.id],body=add(table,'tbody','','unitCard'),row=add(body,'tr');
 body.dataset.troop=u.id;
 const identity=add(row,'td',(n?'<img src="assets/portraits/'+n+'.jpg" alt="'+n+'">':'')+'<b>'+types[u.k]+'兵</b><br>'+(n||'未任命')+'<br><small>攻 '+stats(u).atk.toFixed(2)+' · 防 '+stats(u).def.toFixed(2)+'</small>','identity');if(n)identity.onclick=()=>showOfficer(n);
 add(row,'td','<b>'+u.hp+'</b>');
 add(row,'td','Lv.'+level(u.xp)+'<br>'+xpMeter(u));add(row,'td',orgMeter(u));
 const plan=add(row,'td');
 const choices=trainingNames.map((t,i)=>{const f=trainingForecast(c,{...u,train:i});return [i,t+' · 经验 +'+f.xp.toFixed(2)+' / 组 '+(f.org>0?'+':'')+f.org.toFixed(1)]});
 plan.textContent=trainingNames[u.train];
 const cell=add(add(body,'tr'),'td');cell.colSpan=5;
 const card=add(cell,'div','','strip orders');
 select(card,'主将',offices(n),n,v=>changeOffice(c,v,u));
 button(card,'整编',()=>{
 const d=add(box,'dialog','','splitDialog reform');
 d.onclose=()=>d.remove();
 const head=add(d,'div','','row');
 add(head,'b',(n||'未任命')+' · '+types[u.k]+'兵整编');
 button(head,'关闭',()=>d.close());
 d.addEventListener('click',e=>{if(e.target===d&&!d.matches(':hover'))d.close()});
 add(d,'p','兵力 '+u.hp+' · Lv.'+level(u.xp)+xpMeter(u)+orgMeter(u));add(d,'p','预备役 '+c.res+' · 装备 '+c.gear.map((v,k)=>resourceNames[k]+' '+v).join(' · '));
 const ops=add(d,'div','','strip');
 select(ops,'方针 · 每轮预计',choices,u.train,v=>u.train=v);
 if(!isGate(p)){const limit=Math.min(c.res,c.gear[u.k]);
 add(ops,'small','预备役 '+c.res+' · '+resourceNames[u.k]+' '+c.gear[u.k]);
 const count=add(ops,'input');count.type='number';count.min=1;count.value=formState.counts[u.id]??Math.min(1000,c.res,c.gear[u.k]);count.setAttribute('aria-label','补兵人数');
 count.max=limit;
 const preview=add(ops,'strong','','reinforcement');
 const updatePreview=()=>{
  const amount=count.valueAsNumber,valid=amount>=1&&amount<=limit&&Number.isInteger(amount);
  preview.textContent=valid?u.hp+' + '+amount+' → '+(u.hp+amount)+' 人':'可补 '+limit+' 人';
  fill.disabled=!valid
 };
 const fill=button(ops,'补兵',()=>{if(recruit(c,u.k,+count.value,u))again();else {count.setCustomValidity('请检查人数、预备役及装备');count.reportValidity()}});count.oninput=()=>{formState.counts[u.id]=count.value;count.setCustomValidity('');updatePreview()};
 updatePreview();}
 const describe=v=>(generals[v.id]||'无主将')+' · '+types[v.k]+'兵 '+v.hp+' 人';
 const others=g.filter(v=>v!==u&&v.k===u.k);
 if(others.length)select(ops,'合并',[['','选择同兵种'],...others.map(v=>[v.id,describe(v)])],'',id=>{
  const source=others.find(v=>v.id===id);
  if(!source)return;
  const officer=generals[source.id];
  ask('合并部队','将「'+describe(source)+'」并入「'+describe(u)+'」？合并后共 '+(u.hp+source.hp)+' 人。'+(officer?officer+' 将转为待命。':''),'确认合并',()=>{
   combine(c,u,source);again()
  })
 });
 button(ops,'拆分',()=>{d.close();splitDialog(u)},u.hp<2);
 button(ops,'解散',()=>ask('解散部队','解散「'+describe(u)+'」？兵员归民，装备入库，经验清零。','确认解散',()=>{
  disband(c,u);again()
 }));
 d.showModal()
 },false,'reorganize');
 const ready=canDeploy(c,u);
 const march=button(card,!n?'待任命':u.used?'已行动':!ready?'无通路':u.delegation?'委 · 改令':'出征',()=>beginDeployment(c,u),!ready,'gold');
 if(u.delegation){
  march.style.color='#85c7ff';
  button(card,'解除委托',()=>{delete u.delegation;again()})
 }
 }
 }else if(tab===3){
 add(root,'p','点击头像查看详情。特技为候选，尚未生效。');const table=add(root,'table','','officerTable'),thead=add(table,'thead'),tr=add(thead,'tr');
 const cols=[['name','武将'],['role','职务'],['command','统帅'],['strength','武力'],['intelligence','智力'],['politics','政治'],['skill','特技']];
 cols.forEach(([key,label])=>button(add(tr,'th'),label+(key===courtOfficerSort?(courtDesc?' ↓':' ↑'):''),()=>{courtDesc=courtOfficerSort===key?!courtDesc:true;courtOfficerSort=key;again()}));
 if(!enemyCity)select(root,'太守',offices(c.gov===actingGovernor?'':c.gov),c.gov===actingGovernor?'':c.gov,v=>changeOffice(c,v));
 if(c.s>=0&&c.gov===actingGovernor)add(root,'p',isGate(p)?'太守空缺':'代理太守 · 政治 50');
 const rows=[c.gov===actingGovernor?null:c.gov,...g.map(u=>generals[u.id]),...c.free].filter(Boolean).map(n=>({name:n,role:c.free.includes(n)?'待命':n===c.gov?'太守':'主将',...officers[n],skill:traits(n)}));
 rows.sort((a,b)=>{const x=a[courtOfficerSort],y=b[courtOfficerSort];return (typeof x==='number'?x-y:String(x).localeCompare(String(y),'zh'))*(courtDesc?-1:1)});
 const body=add(table,'tbody');for(const v of rows){const r=add(body,'tr');const face=add(r,'td','<img src="assets/portraits/'+v.name+'.jpg" alt=""> '+v.name);face.onclick=()=>showOfficer(v.name);add(r,'td',v.role);for(const k of ['command','strength','intelligence','politics'])add(r,'td',rating(v[k]));add(r,'td',traits(v.name,true))}
 if(!enemyCity){const panel=add(root,'div');panel.hidden=true;button(root,'调动',()=>panel.hidden=!panel.hidden);add(panel,'p','闲置武将可跨城调动，需两轮。');for(const t of transfers.filter(t=>t.s===player))add(panel,'p',t.name+' → '+place(t.dest)+' · 余 '+t.left+' 轮');for(const n of c.free){const card=add(panel,'div','','panel');button(card,n,()=>showOfficer(n));for(const t of towns.values())if(t.s===player&&t!==c)button(card,'调往'+place(t.p),()=>{c.free.splice(c.free.indexOf(n),1);transfers.push({s:player,name:n,dest:t.p,left:economy.transfer});again()})}}}
 if(!box.open)box.showModal();box.scrollTop=scroll;const body=box.querySelector('.courtBody');if(body)body.scrollLeft=left;
}
