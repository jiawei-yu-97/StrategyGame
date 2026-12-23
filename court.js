'use strict';
let courtAscending=false,courtSort='level',courtOfficerSort='name',courtDesc=true;
const courtForms=new Map();
function openCity(p,tab=0,keep=false){
 if(busy||finished||side!==player)return;
 const c=towns.get(p),box=$('court');if(!c)return;
 const left=keep?box.querySelector('.courtBody')?.scrollLeft||0:0,scroll=keep?box.scrollTop:0,again=()=>{
  globalThis.BattleLog?.trace({type:'city',round,side,site:p,label:document.activeElement?.textContent?.trim().slice(0,20)||'内政调整',
   city:towns.get(p),units:stationed(towns.get(p)),policy:policies[side],transfers});
  paint();openCity(p,tab,true)
 };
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
 if(!isGate(p))add(box,'div',([['pop',c.pop],['pros',c.pros.toFixed(1)],['cash',+c.cash.toFixed(2)],['grain',Math.round(c.grain)+'/'+Math.floor(storage(c))],['res',c.res],...[0,1,2].map(k=>[k,c.gear[k]])]).map(([k,v])=>'<span>'+resourceIcon(k)+' '+v+'</span>').join(''),'ledger');
 const grainForecast=c.s===player&&!isGate(p)?Grain.forecast(c.s):null;
 if(grainForecast){
  const r=grainForecast.cities.get(c.p), actual=c.grainReport;
  const fmt=n=>Math.round(n).toLocaleString();
  const panel=add(box,'div','','grainPanel');
  const all=[...grainForecast.cities.values()];
  add(panel,'strong','粮草 · '+(r.besieged?'封锁中':'未封锁'));
  const shortage=all.reduce((n,x)=>n+x.local-x.localSupplied,0)+grainForecast.demands.reduce((n,d)=>n+d.left,0), suppliedTroops=army.filter(u=>u.hp&&u.s===c.s&&u.home==null).reduce((n,u)=>n+u.hp,0);
  add(panel,'small','全势力库存 '+fmt(all.reduce((n,x)=>n+x.city.grain,0))+' · 野战军 '+fmt(suppliedTroops)+' 人 · 预计缺口 '+fmt(shortage));
  add(panel,'p','下轮预测：产 '+fmt(r.production)+' · 平民 '+fmt(r.civilian)+' · 驻军及预备役 '+fmt(r.garrison)+' · 外供 '+fmt(r.fieldSupplied)+' · 净 '+fmt(r.remaining-c.grain));
  const net=r.production-r.local-r.field;
  const deficits=all.filter(x=>x.local-x.localSupplied+x.field-x.fieldSupplied>1e-8);
  if(deficits.length)add(panel,'small','粮源缺口 · '+deficits.map(x=>place(x.city.p)+' '+fmt(x.local-x.localSupplied+x.field-x.fieldSupplied)).join(' · '));
  add(panel,'small','预计粮源需求满足 '+Math.round((r.local+r.field?(r.localSupplied+r.fieldSupplied)/(r.local+r.field):1)*100)+'% · '+(r.besieged?'封锁停产':'按现有库存与产量配给'));
  add(panel,'small','预计本地缺粮 '+Math.round((r.local?1-r.localSupplied/r.local:0)*100)+'% · 按本次净消耗可维持 '+(net<0?(c.grain/-net).toFixed(1)+' 轮':'持续'));
  if(r.localSupplied+1e-9<r.local)add(panel,'small',r.blocked?'无可达友城':'友城可调余粮不足');
  for(const t of r.imports||[])add(panel,'small','预计调入 '+place(t.from)+' · 运出 '+fmt(t.sent)+' · 损耗 '+fmt(t.loss)+' · 实收 '+fmt(t.received));
  for(const t of r.exports||[])add(panel,'small','预计调出至 '+place(t.to)+' · 运出 '+fmt(t.sent)+' · 损耗 '+fmt(t.loss)+' · 实收 '+fmt(t.received));
  if(actual){add(panel,'small','上次结算：本地缺粮 '+Math.round(actual.shortage*100)+'% · 连续 '+(c.grainHunger||0)+' 轮');for(const t of actual.imports||[])add(panel,'small','上次调入 '+place(t.from)+' · 运出 '+fmt(t.sent)+' · 损耗 '+fmt(t.loss)+' · 实收 '+fmt(t.received));for(const t of actual.exports||[])add(panel,'small','上次调出至 '+place(t.to)+' · 运出 '+fmt(t.sent)+' · 损耗 '+fmt(t.loss)+' · 实收 '+fmt(t.received))}
  const input=add(panel,'input');input.type='number';input.min='1';input.step='1';input.value=Math.floor(c.pop*Grain.config.buyLimit);input.setAttribute('aria-label','购粮数量');
  const message=add(panel,'small');
  button(panel,'购买粮草',()=>{if(Grain.buy(c,+input.value))again();else message.textContent='请检查数量、资金、容量和本轮限额。'},r.besieged);
  add(panel,'small','1 钱购 '+Grain.config.price+' 粮 · 本轮已购 '+fmt(c.grainBuyRound===round?c.grainBought:0)+' / '+fmt(c.pop*Grain.config.buyLimit));
 }
 const enemyCity=c.s!==player;
 if(enemyCity&&tab!==2)tab=3;
 const tabs=add(box,'nav','','courtTabs');
 if(enemyCity){add(tabs,'strong',c.s<0?'无主 · 可派兵占领':'敌方 · 仅供查看');button(tabs,'武将',()=>openCity(p,3));if(!isGate(p))button(tabs,'建筑',()=>openCity(p,2));}
 else (campaign&&!isGate(p)?[['驻军',0],['政策',1],['营建',2],['武将',3]]:[['驻军',0],['武将',3]]).forEach(([s,i])=>button(tabs,s,()=>openCity(p,i),false,i===tab?'on':''));
 const root=add(box,'div','','courtBody');
 if(tab===1)renderPolicy(c,root,again,grainForecast);else if(tab===2){if(enemyCity)add(root,'p','建筑 '+occupied(c)+' / '+economy.slots+' · '+economy.buildings.map((n,i)=>n+' '+c.build[i]).join(' · '));else renderBuilding(c,root,again);}
 else if(tab===0){
 add(root,'p','出征后从城关中心开始行军。');
 for(const u of field)button(root,tag(u)+' 入城',()=>{delete u.delegation;if(!isGate(p)){c.grain+=u.carriedGrain||0;u.carriedGrain=0}u.home=u.p=p;u.used=true;refresh();clearSelection();again()},u.used||u.moved);
 if(!isGate(p)){const form=add(root,'div','','panel');select(form,'兵种',types.map((t,i)=>[i,t+'兵']),formState.kind,v=>formState.kind=v);
 const amount=add(form,'input');amount.type='number';amount.min=1;amount.value=formState.amount;amount.oninput=()=>formState.amount=amount.value;amount.setAttribute('aria-label','组建人数');
 const msg=add(form,'small','每人消耗一份装备 · 每队上限 '+rules.unitCap);button(form,'组建',()=>{if(recruit(c,formState.kind,+amount.value))again();else msg.textContent='请检查人数、预备役及装备（每队上限 '+rules.unitCap+'）。'});}
 const sort=add(root,'div','','strip');
 const own=army.filter(u=>u.hp&&u.s===player);
 const mode=c.training??2;
 select(sort,'本城方针 · '+g.length+' 队',trainingNames.map((t,i)=>[i,t]),mode,v=>setCityTraining(c,v));
 const overrides=g.filter(u=>u.train!==mode).length;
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
 const food=Grain.preview(u),fraction=1-food.shortage,base=20*(1+u.t/250+c.build[5]*.15),loss=food.shortage>1e-9?rules.hunger[Math.min(u.hungry||0,rules.hunger.length-1)][0]*food.shortage:0,afterLoss=Math.max(0,u.org-loss),gain=Math.min(u.cap-afterLoss,Math.round(base*fraction));
 add(plan,'small','预计休整 · 基础 +'+Math.round(base)+' · 配粮 '+Math.round(fraction*100)+'% · 缺粮组织 -'+loss.toFixed(1)+' · 净 '+(gain+afterLoss-u.org>=0?'+':'')+(gain+afterLoss-u.org).toFixed(1));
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
 if(!isGate(p)){const limit=Math.max(0,Math.min(c.res,c.gear[u.k],rules.unitCap-u.hp));
 add(ops,'small','预备役 '+c.res+' · '+resourceNames[u.k]+' '+c.gear[u.k]);
 const count=add(ops,'input');count.type='number';count.min=1;count.value=formState.counts[u.id]??Math.min(1000,limit);count.setAttribute('aria-label','补兵人数');
 count.max=limit;
 const preview=add(ops,'strong','','reinforcement');
 const updatePreview=()=>{
  const amount=count.valueAsNumber,valid=amount>=1&&amount<=limit&&Number.isInteger(amount);
  preview.textContent=valid?u.hp+' + '+amount+' → '+(u.hp+amount)+' 人':'可补 '+limit+' 人（每队上限 '+rules.unitCap+'）';
  fill.disabled=!valid
 };
 const fill=button(ops,'补兵',()=>{if(recruit(c,u.k,+count.value,u))again();else {count.setCustomValidity('请检查人数、预备役及装备');count.reportValidity()}});count.oninput=()=>{formState.counts[u.id]=count.value;count.setCustomValidity('');updatePreview()};
 updatePreview();}
 const describe=v=>(generals[v.id]||'无主将')+' · '+types[v.k]+'兵 '+v.hp+' 人';
 const others=g.filter(v=>v!==u&&v.k===u.k&&u.hp+v.hp<=rules.unitCap);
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
 if(!enemyCity)select(root,'太守',[['','代理太守'],...[...new Set([c.gov===actingGovernor?'':c.gov,...governorCandidates(c)])].filter(Boolean).map(n=>[n,n+' · 政'+officers[n].politics+(commandersIn(c).includes(n)?' · 驻军主将':'')])],c.gov===actingGovernor?'':c.gov,v=>changeOffice(c,v));
 if(c.s>=0&&c.gov===actingGovernor)add(root,'p',isGate(p)?'太守空缺':'代理太守 · 政治 50');
 const rows=[c.gov===actingGovernor?null:c.gov,...g.map(u=>generals[u.id]),...c.free].filter(Boolean).map(n=>({name:n,role:c.free.includes(n)?'待命':n===c.gov?'太守':'主将',...officers[n],skill:traits(n)}));
 rows.sort((a,b)=>{const x=a[courtOfficerSort],y=b[courtOfficerSort];return (typeof x==='number'?x-y:String(x).localeCompare(String(y),'zh'))*(courtDesc?-1:1)});
 const body=add(table,'tbody');for(const v of rows){const r=add(body,'tr');const face=add(r,'td','<img src="assets/portraits/'+v.name+'.jpg" alt=""> '+v.name);face.onclick=()=>showOfficer(v.name);add(r,'td',v.role);for(const k of ['command','strength','intelligence','politics'])add(r,'td',rating(v[k]));add(r,'td',traits(v.name,true))}
 if(!enemyCity){const panel=add(root,'div');panel.hidden=true;button(root,'调动',()=>panel.hidden=!panel.hidden);add(panel,'p','闲置武将可跨城调动，每轮行程为步兵普通移动力的三倍。');for(const t of transfers.filter(t=>t.s===player))add(panel,'p',t.regroup?t.name+' · 等待归队':t.name+' → '+place(t.dest)+' · 余 '+t.left+' 轮');for(const n of c.free){const card=add(panel,'div','','panel');button(card,n,()=>showOfficer(n));for(const t of towns.values())if(t.s===player&&t!==c){const turns=transferTurns(c.p,t.p,player);button(card,'调往'+place(t.p)+(turns?' · '+turns+'轮':' · 不可达'),()=>{if(turns==null)return;c.free.splice(c.free.indexOf(n),1);transfers.push({s:player,name:n,dest:t.p,left:turns});again()},turns==null)}}}}
 if(!box.open)box.showModal();box.scrollTop=scroll;const body=box.querySelector('.courtBody');if(body)body.scrollLeft=left;
}
