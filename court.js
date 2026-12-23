'use strict';
let courtAscending=false,courtSort='level',courtOfficerSort='name',courtDesc=true;
const courtForms=new Map();
const SVG_NS='http://www.w3.org/2000/svg';
const svgEl=(tag,attrs={})=>{const e=document.createElementNS(SVG_NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);return e};
// One advice line for the governor panel. The first rule that applies wins; each rule reads real state.
function courtAdvice(c,r){
 const gate=isGate(c.p),unitName=u=>generals[u.id]||types[u.k]+'兵';
 if(!gate&&(c.grainHunger>0||(r&&r.localSupplied+1e-9<r.local)))return '本城缺粮，宜买粮或调友城余粮。';
 const weak=stationed(c).filter(u=>u.hp&&u.org<60).sort((a,b)=>a.org-b.org)[0];
 if(weak)return unitName(weak)+'组织度 '+Math.round(weak.org)+'，宜多休整一轮再出征。';
 if(!gate&&c.build[4]===0)return '粮仓未建，粮食上限 '+Math.floor(storage(c)).toLocaleString()+'。建粮仓可提高上限。';
 if(c.gov===actingGovernor&&c.free.length)return '本城无太守，待命的 '+c.free[0]+'（政 '+officers[c.free[0]].politics+'）可任本城太守。';
 const empty=[...towns.values()].find(t=>t.s===c.s&&t!==c&&!isGate(t.p)&&t.gov===actingGovernor);
 if(c.free.length&&empty)return '待命的 '+c.free[0]+' 可调往无太守的 '+place(empty.p)+'。';
 if(c.gov===actingGovernor)return '本城无太守，可在武将页选择本城太守。';
 return '本城暂无需处理的事项。';
}
// Transfer panel for idle officers: tick officers, pick one friendly city on the map, confirm once.
function courtTransfer(c,root,formState,again,view){
 const p=c.p,ticks=formState.ticks??=new Set();
 for(const n of [...ticks])if(!c.free.includes(n))ticks.delete(n);
 const turnsTo=new Map();
 for(const t of towns.values())if(t.s===player&&t.p!==p)turnsTo.set(t.p,transferTurns(p,t.p,player));
 if(formState.dest!=null&&turnsTo.get(formState.dest)==null)formState.dest=null;
 const dest=formState.dest;
 const panel=add(root,'section','','panel transfer');
 add(panel,'b','调动 · 批量');
 add(panel,'small','闲置武将可跨城调动，每轮行程为步兵普通移动力的三倍。勾选待命武将，点地图上的友方城池，再确认。');
 const inTransit=transfers.filter(t=>t.s===player);
 const summary=add(panel,'p','','transferSummary');
 const names=[...ticks];
 summary.textContent='已勾选 '+names.length+' 人'+(names.length?'：'+names.join('、'):'')+' · 目的地 '+(dest!=null?place(dest)+'（'+turnsTo.get(dest)+' 轮）':'未选');
 const xs=[...towns.values()].map(t=>col(t.p)),ys=[...towns.values()].map(t=>gridRow(t.p));
 const minX=Math.min(...xs)-1,minY=Math.min(...ys)-1,width=Math.max(...xs)-minX+1.5,height=Math.max(...ys)-minY+1.5,k=Math.max(width,height)/16;
 const svg=svgEl('svg',{viewBox:[0,0,width,height].join(' '),class:'transferMap',role:'group','aria-label':'调动地图'});
 const drops=new Map();
 for(const t of transfers)if(t.s===player&&!t.regroup)drops.set(t.dest,(drops.get(t.dest)||0)+1);
 for(const t of [...towns.values()].sort((a,b)=>a.p-b.p)){
  const x=col(t.p)-minX,y=gridRow(t.p)-minY,mine=t.s===player,me=t.p===p,turns=turnsTo.get(t.p),selectable=mine&&!me&&turns!=null;
  const state=me?'me':!mine?'foe':turns==null?'far':t.p===dest?'pick':'ok';
  const g=svgEl('g',{class:'node '+state+(isGate(t.p)?' gate':''),transform:'translate('+x+' '+y+')','aria-label':place(t.p)});
  if(selectable){g.setAttribute('role','button');g.setAttribute('tabindex','0');g.setAttribute('aria-pressed',String(t.p===dest))}
  g.append(svgEl('circle',{r:isGate(t.p)?k*.32:k*.5}));
  const label=svgEl('text',{y:-k*.7,'font-size':k*.64,'text-anchor':'middle'});label.textContent=place(t.p);g.append(label);
  const sub=me?'出发':mine?(turns==null?'不可达':turns+' 轮'):'';
  if(sub){const tip=svgEl('text',{y:k*1.15,'font-size':k*.56,'text-anchor':'middle'});tip.textContent=sub;g.append(tip)}
  if(drops.has(t.p)){const badge=svgEl('text',{x:k*.7,y:-k*.1,'font-size':k*.62,class:'drop'});badge.textContent='↗'+drops.get(t.p);g.append(badge)}
  if(selectable){
   const choose=()=>{formState.dest=t.p;view()};
   g.onclick=choose;
   g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}};
  }
  svg.append(g);
 }
 panel.append(svg);
 add(panel,'small','金：可选友城，数字为轮数 · 灰：友城不可达 · 蓝：敌城或无主（不可选） · ↗数字：在途武将数','mapLegend');
 const actions=add(panel,'div','','strip');
 const clear=button(actions,'清空',()=>{ticks.clear();formState.dest=null;view()},!ticks.size&&dest==null);
 clear.setAttribute('aria-label','清空调动选择');
 button(actions,'确认调动',()=>{
  const turns=dest!=null?transferTurns(p,dest,player):null;
  if(turns==null)return;
  for(const n of [...ticks]){
   if(!c.free.includes(n))continue;
   c.free.splice(c.free.indexOf(n),1);transfers.push({s:player,name:n,dest,left:turns})
  }
  ticks.clear();formState.dest=null;again()
 },!(ticks.size&&dest!=null),'gold');
 if(inTransit.length){
  add(panel,'b','在途武将');
  const list=add(panel,'ul','','transitList');
  for(const t of inTransit)add(list,'li',t.regroup?t.name+' · 等待归队':t.name+' → '+place(t.dest)+' · 余 '+t.left+' 轮');
 }
}
// Advisor line and governor portrait for the right column.
function button(parent,label,fn,disabled=false,cls=''){const e=document.createElement('button');e.className=cls;e.innerHTML=label;e.disabled=disabled;e.onclick=fn;parent.append(e);return e}
function add(parent,type,html='',cls=''){const e=document.createElement(type);e.className=cls;e.innerHTML=html;parent.append(e);return e}
function openCity(p,tab=0,keep=false){
 if(busy||finished||side!==player)return;
 const c=towns.get(p),box=$('court');if(!c)return;
 const bodyTop=keep?box.querySelector('.courtBody')?.scrollTop||0:0,scroll=keep?box.scrollTop:0,again=()=>{
  globalThis.BattleLog?.trace({type:'city',round,side,site:p,label:document.activeElement?.textContent?.trim().slice(0,20)||'内政调整',
   city:towns.get(p),units:stationed(towns.get(p)),policy:policies[side],transfers});
  paint();openCity(p,tab,true)
 },view=()=>openCity(p,tab,true);
 if(!courtForms.has(p))courtForms.set(p,{kind:0,amount:'1000',counts:{}});
 const formState=courtForms.get(p);
 const enemyCity=c.s!==player,gate=isGate(p);
 const allowed=enemyCity?(gate?[3]:[2,3]):(campaign&&!gate?[0,1,2,3]:[0,3]);
 if(!allowed.includes(tab))tab=enemyCity?3:0;
 box.replaceChildren();
 const select=(parent,label,items,value,fn)=>{parent.append(gameSelect(label,items,value,v=>{fn(v);again()}))};
 const choose=(parent,label,items,value,fn)=>{parent.append(gameSelect(label,items,value,v=>{fn(v);view()}))};
 const offices=n=>{
  const names=[n,...c.free].filter(Boolean).sort((a,b)=>officers[b].command-officers[a].command);
  return [...names.map(x=>{
   const o=officers[x];
   return [x,x+' · 统'+o.command+' 政'+o.politics+' 武'+o.strength]
  }),[n?'':n,n?'卸任':'空缺']]
 };
 const shell=add(box,'div','','court2');
 const cityList=add(shell,'aside','','cityList');
 const main=add(shell,'div','','courtMain');
 const advisor=add(shell,'aside','','courtAdvisor');
 const forecast=Grain.forecast(player);
 const grainForecast=c.s===player&&!gate?forecast:null;
 // City list: selecting a city keeps the current tab. Warnings are real state: grain shortage next round, no governor.
 add(cityList,'div','本方城池 '+[...towns.values()].filter(t=>t.s===player).length,'cityTitle');
 for(const t of [...towns.values()].filter(t=>t.s===player)){
  const r=forecast.cities.get(t.p),warn=[];
  if(!isGate(t.p)){
   if(t.grainHunger>0||(r&&r.localSupplied+1e-9<r.local))warn.push('缺粮');
   if(t.gov===actingGovernor)warn.push('无太守');
  }
  button(cityList,'<b>'+place(t.p)+'</b>'+(isGate(t.p)?' <small>关隘</small>':'')+warn.map(w=>'<span class="warn">'+w+'</span>').join(''),()=>openCity(t.p,tab),false,t.p===p?'city on':'city');
 }
 const head=add(main,'div','','courtHead');
 const field=localUnits(c),g=stationed(c);
 add(head,'h2',place(p)+' <small>'+(names[c.s]??'中立')+(gate?' · 守军 '+cityStrength(c)+'（含关防 '+c.res+'）':' · 守军 '+cityStrength(c)+'（含预备役 '+c.res+'）')+' · 城外 '+field.reduce((a,u)=>a+u.hp,0)+'</small>');
 button(head,'返回地图 ×',()=>{box.close();focusCell=p;clearSelection();center(p)},false,'close');
 if(!gate)add(main,'div',([['pop',c.pop],['pros',c.pros.toFixed(1)],['cash',+c.cash.toFixed(2)],['grain',Math.round(c.grain)+'/'+Math.floor(storage(c))],['res',c.res],...[0,1,2].map(k=>[k,c.gear[k]])]).map(([k,v])=>'<span>'+resourceIcon(k)+' '+v+'</span>').join(''),'courtStats');
 const tabs=add(main,'nav','','courtTabs');
 if(enemyCity){add(tabs,'strong',c.s<0?'无主 · 可派兵占领':'敌方 · 仅供查看');button(tabs,'武将',()=>openCity(p,3),false,tab===3?'on':'');if(!gate)button(tabs,'建筑',()=>openCity(p,2),false,tab===2?'on':'')}
 else (campaign&&!gate?[['驻军',0],['政策',1],['营建',2],['武将',3]]:[['驻军',0],['武将',3]]).forEach(([s,i])=>button(tabs,s,()=>openCity(p,i),false,i===tab?'on':''));
 const body=add(main,'div','','courtBody');
 // The grain block belongs to 政策 when that tab exists; otherwise (battle mode) to 驻军.
 if(grainForecast&&(tab===1||!(campaign&&!gate)&&tab===0)){
  const r=grainForecast.cities.get(c.p), actual=c.grainReport;
  const fmt=n=>Math.round(n).toLocaleString();
  const panel=add(body,'div','','grainPanel');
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
 // Governor side panel (right column; one line on phones).
 if(enemyCity)add(advisor,'p','敌方城池，无法任命太守。','advice');
 else{
  const gov=c.gov!==actingGovernor?c.gov:null;
  const portrait=add(advisor,'div',gov?'<img src="assets/portraits/'+gov+'.jpg" alt="'+gov+'">':'<span>代理太守</span>','portrait'+(gov?'':' none'));
  if(gov)portrait.onclick=()=>showOfficer(gov);
  add(advisor,'b',gov?'太守 · '+gov+' <small>政 '+officers[gov].politics+'</small>':'代理太守 · 政治 50','advName');
  add(advisor,'p',courtAdvice(c,grainForecast?grainForecast.cities.get(c.p):null),'advice');
 }
 if(tab===1)renderPolicy(c,body,again,grainForecast);
 else if(tab===2){if(enemyCity)add(body,'p','建筑 '+occupied(c)+' / '+economy.slots+' · '+economy.buildings.map((n,i)=>n+' '+c.build[i]).join(' · '));else renderBuilding(c,body,again);}
 else if(tab===0){
  add(body,'p','出征后从城关中心开始行军。');
  // City-outside units: pick one row, then the fixed 入城 button acts on it.
  const fieldBox=add(body,'div','','panel');
  add(fieldBox,'b','城外部队 · '+field.length+' 队');
  if(!field.length)add(fieldBox,'small','城外无友军部队。');
  else{
   const list=add(fieldBox,'div','','pickList');
   for(const u of field)button(list,tag(u)+' · '+u.hp+' 人'+(u.used||u.moved?' · 已行动':''),()=>{formState.field=u.id;view()},false,formState.field===u.id?'on':'');
   const fu=field.find(u=>u.id===formState.field);
   button(fieldBox,'入城',()=>{delete fu.delegation;if(!isGate(p)){c.grain+=fu.carriedGrain||0;fu.carriedGrain=0}fu.home=fu.p=p;fu.used=true;refresh();clearSelection();again()},!fu||!!(fu.used||fu.moved),'gold');
  }
  if(!gate){const form=add(body,'div','','panel');select(form,'兵种',types.map((t,i)=>[i,t+'兵']),formState.kind,v=>formState.kind=v);
  const amount=add(form,'input');amount.type='number';amount.min=1;amount.value=formState.amount;amount.oninput=()=>formState.amount=amount.value;amount.setAttribute('aria-label','组建人数');
  const msg=add(form,'small','每人消耗一份装备 · 每队上限 '+rules.unitCap);button(form,'组建',()=>{if(recruit(c,formState.kind,+amount.value))again();else msg.textContent='请检查人数、预备役及装备（每队上限 '+rules.unitCap+'）。'});}
  const strip=add(body,'div','','strip');
  const mode=c.training??2;
  select(strip,'本城方针 · '+g.length+' 队',trainingNames.map((t,i)=>[i,t]),mode,v=>setCityTraining(c,v));
  const overrides=g.filter(u=>u.train!==mode).length;
  if(overrides)add(strip,'small',overrides+' 队单独设置');
  const sorted=[...g].sort((a,b)=>(courtSort==='level'?b.xp-a.xp:b[courtSort]-a[courtSort])*(courtAscending?-1:1));
  // Selected unit: the fixed action bar below acts on it. Default is the first row.
  const pick=g.find(u=>u.id===formState.sel)??sorted[0];
  formState.sel=pick?.id;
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
  if(pick){
   const u=pick,n=generals[u.id];
   const food=Grain.preview(u),fraction=1-food.shortage,base=20*(1+u.t/250+c.build[5]*.15),loss=food.shortage>1e-9?rules.hunger[Math.min(u.hungry||0,rules.hunger.length-1)][0]*food.shortage:0,afterLoss=Math.max(0,u.org-loss),gain=Math.min(u.cap-afterLoss,Math.round(base*fraction));
   const choices=trainingNames.map((t,i)=>{const f=trainingForecast(c,{...u,train:i});return [i,t+' · 经验 +'+f.xp.toFixed(2)+' / 组 '+(f.org>0?'+':'')+f.org.toFixed(1)]});
   const info=add(body,'div','','panel unitPanel');
   add(info,'div',(n?'<img src="assets/portraits/'+n+'.jpg" alt="">':'')+'<div><b>'+types[u.k]+'兵 · '+(n||'未任命')+'</b><br><small>兵力 '+u.hp+' 人 · 攻 '+stats(u).atk.toFixed(2)+' · 防 '+stats(u).def.toFixed(2)+'</small><br>'+xpMeter(u)+' '+orgMeter(u)+'<br><small>方针 '+trainingNames[u.train]+' · 预计休整 · 基础 +'+Math.round(base)+' · 配粮 '+Math.round(fraction*100)+'% · 缺粮组织 -'+loss.toFixed(1)+' · 净 '+(gain+afterLoss-u.org>=0?'+':'')+(gain+afterLoss-u.org).toFixed(1)+'</small></div>','unitInfo');
   const bar=add(body,'div','','strip orders actBar');
   select(bar,'主将',offices(n),n,v=>changeOffice(c,v,u));
   select(bar,'方针',choices,u.train,v=>u.train=v);
   if(!gate){const limit=Math.max(0,Math.min(c.res,c.gear[u.k],rules.unitCap-u.hp));
    const count=add(bar,'input');count.type='number';count.min=1;count.value=formState.counts[u.id]??Math.min(1000,limit);count.setAttribute('aria-label','补兵人数');
    count.max=limit;
    const preview=add(bar,'small','','reinforcement');
    const updatePreview=()=>{
     const amount=count.valueAsNumber,valid=amount>=1&&amount<=limit&&Number.isInteger(amount);
     preview.textContent=valid?u.hp+' + '+amount+' → '+(u.hp+amount)+' 人':'可补 '+limit+' 人（每队上限 '+rules.unitCap+'）';
     fill.disabled=!valid
    };
    const fill=button(bar,'补兵',()=>{if(recruit(c,u.k,+count.value,u))again();else {count.setCustomValidity('请检查人数、预备役及装备');count.reportValidity()}});
    count.oninput=()=>{formState.counts[u.id]=count.value;count.setCustomValidity('');updatePreview()};
    updatePreview();
   }
   button(bar,'拆分',()=>splitDialog(u),u.hp<2);
   const describe=v=>(generals[v.id]||'无主将')+' · '+types[v.k]+'兵 '+v.hp+' 人';
   const others=g.filter(v=>v!==u&&v.k===u.k&&u.hp+v.hp<=rules.unitCap);
   const mergeTarget=others.find(v=>v.id===formState.merge);
   if(others.length)choose(bar,'合并',[['','选择同兵种'],...others.map(v=>[v.id,describe(v)])],mergeTarget?mergeTarget.id:'',id=>formState.merge=id);
   button(bar,'合并',()=>{
    const source=others.find(v=>v.id===formState.merge);
    if(!source)return;
    const officer=generals[source.id];
    ask('合并部队','将「'+describe(source)+'」并入「'+describe(u)+'」？合并后共 '+(u.hp+source.hp)+' 人。'+(officer?officer+' 将转为待命。':''),'确认合并',()=>{
     combine(c,u,source);again()
    })
   },!mergeTarget);
   button(bar,'解散',()=>ask('解散部队','解散「'+describe(u)+'」？兵员归民，装备入库，经验清零。','确认解散',()=>{
    disband(c,u);again()
   }));
   if(u.delegation)button(bar,'解除委托',()=>{delete u.delegation;again()});
   const ready=canDeploy(c,u);
   const march=button(bar,!n?'待任命':u.used?'已行动':!ready?'无通路':u.delegation?'委 · 改令':'出征',()=>beginDeployment(c,u),!ready,'gold');
   if(u.delegation)march.style.color='#85c7ff';
   add(body,'small','预备役 '+c.res+' · 装备 '+c.gear.map((v,k)=>resourceNames[k]+' '+v).join(' · ')+(gate?'':' · 补兵与拆分只作用于选中的部队'),'strip');
  }
  const table=add(body,'table','','troopTable'),tr=add(add(table,'thead'),'tr');
  add(tr,'th','部队');
  for(const [key,title] of [['hp','兵力'],['level','等级'],['org','组织度'],['train','方针']]){
   const active=courtSort===key,th=add(tr,'th');
   if(key==='level'||key==='train')th.className='extra';
   if(active)th.setAttribute('aria-sort',courtAscending?'ascending':'descending');
   button(th,title+(active?(courtAscending?' ↑':' ↓'):' ↕'),()=>{
    courtAscending=active?!courtAscending:false;courtSort=key;again()
   });
  }
  const tbody=add(table,'tbody');
  for(const u of sorted){
   const n=generals[u.id],row=add(tbody,'tr',"",u===pick?'unitRow on':'unitRow');
   row.dataset.troop=u.id;
   row.onclick=()=>{formState.sel=u.id;formState.merge=undefined;view()};
   const identity=add(row,'td',(n?'<img src="assets/portraits/'+n+'.jpg" alt="'+n+'">':'')+'<b>'+types[u.k]+'兵</b><br>'+(n||'未任命')+'<br><small>攻 '+stats(u).atk.toFixed(2)+' · 防 '+stats(u).def.toFixed(2)+'</small>','identity');
   const portrait=identity.querySelector('img');
   if(portrait)portrait.onclick=e=>{e.stopPropagation();showOfficer(n)};
   add(row,'td','<b>'+u.hp+'</b>');
   add(row,'td','Lv.'+level(u.xp)+'<br>'+xpMeter(u),'extra');
   add(row,'td',orgMeter(u));
   add(row,'td',trainingNames[u.train],'extra');
  }
 }else if(tab===3){
  add(body,'p','点击头像查看详情。特技为候选，尚未生效。');
  const ticks=formState.ticks??=new Set();
  if(!enemyCity)select(body,'太守',[['','代理太守'],...[...new Set([c.gov===actingGovernor?'':c.gov,...governorCandidates(c)])].filter(Boolean).map(n=>[n,n+' · 政'+officers[n].politics+(commandersIn(c).includes(n)?' · 驻军主将':'')])],c.gov===actingGovernor?'':c.gov,v=>changeOffice(c,v));
  if(c.s>=0&&c.gov===actingGovernor)add(body,'p',isGate(p)?'太守空缺':'代理太守 · 政治 50');
  const table=add(body,'table','','officerTable'),thead=add(table,'thead'),tr=add(thead,'tr');
  if(!enemyCity)add(tr,'th','调动');
  const cols=[['name','武将'],['role','职务'],['command','统帅'],['strength','武力'],['intelligence','智力'],['politics','政治'],['skill','特技']];
  cols.forEach(([key,label])=>{const th=add(tr,'th');if(key==='intelligence'||key==='skill')th.className='extra';button(th,label+(key===courtOfficerSort?(courtDesc?' ↓':' ↑'):''),()=>{courtDesc=courtOfficerSort===key?!courtDesc:true;courtOfficerSort=key;again()})});
  const rows=[c.gov===actingGovernor?null:c.gov,...g.map(u=>generals[u.id]),...c.free].filter(Boolean).map(n=>({name:n,role:c.free.includes(n)?'待命':n===c.gov?'太守':'主将',...officers[n],skill:traits(n)}));
  rows.sort((a,b)=>{const x=a[courtOfficerSort],y=b[courtOfficerSort];return (typeof x==='number'?x-y:String(x).localeCompare(String(y),'zh'))*(courtDesc?-1:1)});
  const body2=add(table,'tbody');
  for(const v of rows){
   const r=add(body2,'tr');
   if(!enemyCity){
    const cell=add(r,'td');
    if(v.role==='待命'){const cb=add(cell,'input');cb.type='checkbox';cb.checked=ticks.has(v.name);cb.setAttribute('aria-label','调动 '+v.name);cb.onchange=()=>{cb.checked?ticks.add(v.name):ticks.delete(v.name);view()}}
   }
   const face=add(r,'td','<img src="assets/portraits/'+v.name+'.jpg" alt=""> '+v.name);face.onclick=()=>showOfficer(v.name);add(r,'td',v.role);
   for(const k of ['command','strength']){add(r,'td',rating(v[k]))}
   add(r,'td',rating(v.intelligence),'extra');add(r,'td',rating(v.politics));add(r,'td',traits(v.name,true),'extra');
  }
  if(!enemyCity)courtTransfer(c,body,formState,again,view);
 }
 if(!box.open)box.showModal();box.scrollTop=scroll;const scrollBody=box.querySelector('.courtBody');if(scrollBody)scrollBody.scrollTop=bodyTop;
}
