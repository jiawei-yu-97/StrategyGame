// 剧本编辑面板。所有改动保存为相对原剧本的差异。
(function(root){
 'use strict';
 let selected='hanzhong',mode='full',site='',unit='',checked=new Set(),mapPick=false,announced=false;
 let separate=false;
 let rosterCity='',rosterRole='',rosterSearch='';
 const R=()=>root.StudioScenarioRuntime;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const option=(value,label,active)=>'<option value="'+esc(value)+'"'+(String(value)===String(active)?' selected':'')+'>'+esc(label)+'</option>';
 const field=(label,key,value,type='text',extra='')=>'<label>'+esc(label)+' <input data-field="'+esc(key)+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
 const select=(label,key,options)=>'<label>'+esc(label)+' <select data-field="'+esc(key)+'">'+options+'</select></label>';
 const list=(values,active)=>values.map(x=>option(x,x,active)).join('');
 function render(rootNode,api){
  if(!rootNode._scenarioMedia && root.matchMedia){
   rootNode._scenarioMedia=root.matchMedia('(max-width: 700px)');
   const resize=()=>render(rootNode,api);
   rootNode._scenarioMedia.addEventListener('change',resize);
   rootNode.dispose=()=>rootNode._scenarioMedia.removeEventListener('change',resize);
  }
  const openCards=new Set([...rootNode.querySelectorAll('.scenario-card[open]')].map(el=>el.dataset.officer));
  const previousWrap=rootNode.querySelector('.studio-roster-wrap');
  const rosterScroll=previousWrap?{top:previousWrap.scrollTop,left:previousWrap.scrollLeft}:null;
  const rt=R(), patches=api.data.scenarios;
  const ids=[...rt.ids,...Object.keys(patches).filter(k=>!rt.ids.includes(k))];
  if(!ids.includes(selected))selected='hanzhong';
  const source=patches[selected]?.$base||selected;
  const current=()=>rt.resolve(selected,patches[selected],separate?mode:null);
  let v=current(),s=v.scenario;
  const sites=(typeof battleMap!=='undefined'?battleMap.sites:[]).map(x=>({name:x.name,type:x.type,p:x.tiles[0]}));
  if(source==='shu'&&!sites.some(x=>x.name==='雒城'))sites.push({name:'雒城',type:'fort',p:43*64+12});
  if(source==='jieting'&&!sites.some(x=>x.name==='街亭'))sites.push({name:'街亭',type:'fort',p:4*64+28});
  const names=sites.map(x=>x.name);
  if(!site||!names.includes(site))site=s.target;
  const officers=Object.keys(api.data.officers).sort((a,b)=>a.localeCompare(b,'zh-CN'));
  const sides=[...(s.names||[]),...(s.locals||[])];
  function save(next){
   const previous=patches[selected],modes={...previous?.$modes};
   const shared=separate?rt.resolve(selected,previous):next;
   if(separate){
    const delta=rt.diff(shared,next);
    if(delta)modes[mode]=delta;else delete modes[mode]
   }
   const patch=rt.diff(rt.base(source),shared)||{};
   if(selected!==source)patch.$base=source;
   if(Object.keys(modes).length)patch.$modes=modes;
   if(Object.keys(patch).length)patches[selected]=patch;else delete patches[selected];
   api.changed();
  }
  function repaint(){render(rootNode,api)}
  function edit(fn,paint=true){const next=current();fn(next);save(next);if(paint)repaint()}
  const sideOptions=(active,neutral=false)=>(neutral?option(-1,'无主',active):'')+sides.map((n,i)=>option(i,n,active)).join('');
  const armySides=active=>s.names.map((n,i)=>option(i,n,active)).join('');
  const siteOptions=active=>list(names,active);
  const cityOwner=n=>v.districts[n]?.[0]??(s.bases.includes(n)?s.bases.indexOf(n):n===s.target?1:-1);
  const cityOptions=side=>Object.keys(v.cities).filter(n=>cityOwner(n)===side).map(n=>option(n,n,'')).join('');
  const homeOptions=active=>names.map(n=>option(n,n,active)).join('');
  const roleNames={troop:'带兵部队',station:'驻城待命',free:'城内待命',unaffiliated:'在野（预留）',governor:'太守'};
  const freeHomes=[...s.bases,s.target];
  const governors=new Map();
  for(const name of names){
   const i=freeHomes.indexOf(name);
   const gov=v.districts[name]?.[1]??(i>=0?s.governors[i]:null);
   if(gov&&gov!=='代理太守')governors.set(gov,[...(governors.get(gov)||[]),name]);
  }
  const assignments=new Map();
  for(const r of v.roster)assignments.set(r[0],{role:'troop',side:r[1],home:r[2],row:r});
  for(const [n,[side,home]] of Object.entries(v.stationed||{}))assignments.set(n,{role:'station',side,home});
  for(const [i,group] of (s.free||[]).entries())for(const n of String(group).split(/\s+/).filter(Boolean)){
   const home=freeHomes[i];if(home)assignments.set(n,{role:'free',side:cityOwner(home),home});
  }
  for(const [n,home] of Object.entries(v.unaffiliated||{}))assignments.set(n,{role:'unaffiliated',side:-1,home});
  for(const [n,homes] of governors)if(!assignments.has(n))assignments.set(n,{role:'governor',side:cityOwner(homes[0]),home:homes[0]});
  function clearAssignment(x,n){
   x.roster=x.roster.filter(r=>r[0]!==n);
   if(x.deployment?.battle)delete x.deployment.battle[n];
   if(x.stationed)delete x.stationed[n];
   if(x.unaffiliated)delete x.unaffiliated[n];
   x.scenario.free=(x.scenario.free||[]).map(g=>String(g).split(/\s+/).filter(t=>t&&t!==n).join(' '));
  }
  function moveAssignment(x,n,home,side){
   const a=assignments.get(n);if(!a||a.role==='governor')return;
   if(a.role==='troop'){const r=x.roster.find(r=>r[0]===n);r[2]=home;if(side!=null)r[1]=side;return}
   if(a.role==='station'){x.stationed[n]=[cityOwner(home),home];return}
   if(a.role==='free'){
    const i=freeHomes.indexOf(home);
    if(i<0){
     if(!Object.hasOwn(x.cities,home)||cityOwner(home)<0){root.alert('请选择有归属且有资源配置的城市。');return}
     clearAssignment(x,n);x.stationed??={};x.stationed[n]=[cityOwner(home),home];return
    }
    clearAssignment(x,n);while(x.scenario.free.length<=i)x.scenario.free.push('');
    x.scenario.free[i]=[x.scenario.free[i],n].filter(Boolean).join(' ');return;
   }
   x.unaffiliated[n]=home;
  }
  function changeRole(x,n,role){
   const a=assignments.get(n);if(!a||a.role===role||a.role==='governor')return;
   if(role==='unaffiliated'&&governors.has(n)){root.alert('请先解除该武将的太守任命。');return}
   if(role==='station'&&(!Object.hasOwn(x.cities,a.home)||cityOwner(a.home)<0)){
    root.alert('驻城待命需要有归属且有资源配置的城市。');return
   }
   const row=a.row?.slice();clearAssignment(x,n);
   if(role==='troop'){
    const side=a.side===0||a.side===1?a.side:cityOwner(a.home);
    x.roster.push([n,side===1?1:0,a.home,row?.[3]??0,row?.[4]??rules.unitCap,row?.[5]??0]);
   }else if(role==='station'){x.stationed??={};x.stationed[n]=[cityOwner(a.home),a.home]}
   else if(role==='unaffiliated'){x.unaffiliated??={};x.unaffiliated[n]=a.home}
  }
  const visibleAssignments=[...assignments].filter(([n,a])=>
   (!rosterCity||a.home===rosterCity||governors.get(n)?.includes(rosterCity))&&
   (!rosterRole||a.role===rosterRole)&&(!rosterSearch||n.includes(rosterSearch)))
   .sort(([a,x],[b,y])=>x.home.localeCompare(y.home,'zh-CN')||a.localeCompare(b,'zh-CN'));
  const visibleNames=new Set(visibleAssignments.map(([n])=>n));
  for(const n of checked)if(!visibleNames.has(n))checked.delete(n);
  const rosterRows=()=>
   visibleAssignments.map(([n,a])=>{
    const gov=governors.get(n)||[],side=a.side,owner=cityOwner(a.home);
    const homes=a.role==='station'?names.filter(n=>Object.hasOwn(v.cities,n)&&cityOwner(n)>=0):names;
    const city=a.role==='governor'?esc(a.home):'<select data-move="'+esc(n)+'" aria-label="'+esc(n)+'的城市">'+homes.map(h=>option(h,h,a.home)).join('')+'</select>';
    const sideCell=a.role==='troop'?'<select data-unit="'+esc(n)+'" data-col="1">'+armySides(side)+'</select>':esc(sides[side]||'无');
    const r=a.row;
    const detail=r?'<select data-unit="'+esc(n)+'" data-col="3" aria-label="兵种">'+['步兵','骑兵','弓兵','运输'].map((t,i)=>option(i,t,r[3])).join('')+'</select> '+
     '<label>兵力 <input type="number" min="1" data-unit="'+esc(n)+'" data-col="4" aria-label="兵力" value="'+r[4]+'"></label> '+
     '<label>经验 <input type="number" min="0" data-unit="'+esc(n)+'" data-col="5" aria-label="经验" value="'+r[5]+'"></label> <button data-locate="'+esc(n)+'">定位</button>':'—';
    const roleCell=a.role==='governor'?esc(roleNames[a.role]):'<select data-role="'+esc(n)+'" aria-label="开局安排">'+
     (a.role==='free'?option('free',roleNames.free,'free'):'')+['troop','station','unaffiliated'].map(k=>option(k,roleNames[k],a.role)).join('')+'</select>';
    return {n,a,gov,side,owner,city,sideCell,detail,roleCell};
   });
  const rosterTable=()=>rootNode._scenarioMedia?.matches ?
   '<div class="scenario-cards">'+rosterRows().map(({n,a,gov,side,owner,city,sideCell,detail,roleCell})=>'<details class="scenario-card" data-officer="'+esc(n)+'" '+(openCards.has(n)?'open':'')+'><summary><span class="scenario-card-name">'+esc(n)+(gov.length?' <small>太守 '+esc(gov.join('、'))+'</small>':'')+'</span><span class="scenario-card-meta">'+esc(a.home)+' · '+esc(roleNames[a.role])+'</span></summary><div class="scenario-card-body"><label class="scenario-card-check"><input type="checkbox" data-check="'+esc(n)+'" '+(checked.has(n)?'checked':'')+(a.role==='governor'?' disabled':'')+'> 选择武将</label><div class="scenario-card-fields"><label>城市 / 城关 '+city+'</label><label>归属势力 '+sideCell+'</label><label>归属该城势力 <span>'+(side>=0&&side===owner?'是':'否')+'</span></label><label>开局安排 '+roleCell+'</label></div><div class="scenario-card-detail"><strong>部队设置</strong> '+detail+'</div></div></details>').join('')+'</div>' :
   '<div class="studio-roster-wrap"><table class="studio-roster-table"><thead><tr><th>选</th><th>武将</th><th>城市 / 城关</th><th>归属势力</th><th>归属该城势力</th><th>开局安排</th><th>部队设置</th></tr></thead><tbody>'+
   rosterRows().map(({n,a,gov,side,owner,city,sideCell,detail,roleCell})=>'<tr><td><input type="checkbox" data-check="'+esc(n)+'" '+(checked.has(n)?'checked':'')+(a.role==='governor'?' disabled':'')+'></td><td>'+esc(n)+(gov.length?' <small>太守 '+esc(gov.join('、'))+'</small>':'')+'</td><td>'+city+'</td><td>'+sideCell+'</td><td>'+(side>=0&&side===owner?'是':'否')+'</td><td>'+roleCell+'</td><td>'+detail+'</td></tr>').join('')+'</tbody></table></div>';
  const officerOptions=active=>option('','代理太守',active==='代理太守'?'':active)+list(officers,active);
  const initialIndex=[...s.bases,s.target].indexOf(site);
  const d=v.districts[site]||(initialIndex>=0?[initialIndex?1:0,s.governors[initialIndex]||'代理太守']:[-1,'代理太守']);
  const c=v.cities[site];
  const row=v.roster.find(x=>x[0]===unit);
  const modeLabel=mode==='full'?'完全版':'战斗版';
  const map=(()=>{
   if(typeof battleMap==='undefined')return '';
   const w=battleMap.n,h=battleMap.m;
   const markers=sites.map(x=>'<circle cx="'+(x.p%w+.5)+'" cy="'+(Math.floor(x.p/w)+.5)+'" r="'+(x.name===site?1.1:.65)+'" fill="'+(x.name===site?'#eab95b':'#83b7aa')+'"><title>'+esc(x.name)+'</title></circle>').join('');
   const p=v.deployment?.battle?.[unit];
   return '<svg data-map viewBox="0 0 '+w+' '+h+'" style="display:block;width:100%;max-width:440px;max-height:440px;background:#263d36;cursor:crosshair" role="img" aria-label="城关定位地图">'+markers+(Number.isInteger(p)?'<circle cx="'+(p%w+.5)+'" cy="'+(Math.floor(p/w)+.5)+'" r="1.1" fill="#f77"/>':'')+'</svg>'
  })();
  rootNode.innerHTML='<section class="studio-scenarios"><h2>剧本编辑</h2>'+
   '<div class="studio-roster-header">'+
   '<span><label>剧本 <select data-action="scenario">'+ids.map(id=>option(id,rt.resolve(id,patches[id]).scenario.title,id===selected?selected:'')).join('')+'</select></label> '+
   '<button data-action="copy">复制剧本</button> <button data-action="new">新建剧本</button></span>'+
   '<span><label>模式 <select data-action="mode">'+option('full','完全版',mode)+option('battle','战斗版',mode)+'</select></label> <button data-action="play">试玩当前剧本</button></span>'+
   '<span><label><input type="checkbox" data-action="separate" '+(separate?'checked':'')+'> 只修改'+modeLabel+'</label>'+
   (patches[selected]?.$modes?.[mode]?' <button data-action="inherit">清除'+modeLabel+'独立设置</button>':'')+'</span>'+
   '</div>'+
   '<div class="studio-roster-header scenario-section-heading"><div><span class="scenario-eyebrow">战役部署</span><h3>武将配属</h3><small>共 '+visibleAssignments.length+' 人 · 按城关布置开局</small></div><button data-action="openAdd">加入武将</button></div><div class="studio-roster-tools"><p><label>城市 / 城关 <select data-action="rosterCity">'+option('','全部',rosterCity)+names.map(n=>option(n,n,rosterCity)).join('')+'</select></label> '+
   '<label>开局安排 <select data-action="rosterRole">'+option('','全部',rosterRole)+Object.entries(roleNames).map(([k,n])=>option(k,n,rosterRole)).join('')+'</select></label> '+
   '<label>武将 <input data-action="rosterSearch" value="'+esc(rosterSearch)+'"></label></p>'+
   '<p><button data-action="checkVisible">选择筛选结果</button> '+(checked.size?'<button data-action="uncheck">取消选择</button> · 已选 '+checked.size+' 人':'')+'</p>'+
   (checked.size?'<p>'+
   '<label>批量城市 <select data-action="bulkCity">'+option('','请选择','')+homeOptions('')+'</select></label> <button data-action="bulkCityApply">调整城市</button> '+
   '<label>部队势力 <select data-action="bulkSide">'+armySides(0)+'</select></label> <button data-action="bulk">调整所选部队势力与基地</button> <button data-action="remove">移除所选</button></p>':'')+'</div>'+
   rosterTable()+'<p>在野仅保存位置，不进入部队或驻城名单。太守可兼任主将，在城关设置中任命。</p>'+
   '<details class="studio-roster-add"><summary>加入武将</summary><p><select data-action="addOfficer" multiple size="6" aria-label="选择多名武将">'+officers.filter(n=>!assignments.has(n)||['free','governor'].includes(assignments.get(n).role)).map(n=>option(n,n,'')).join('')+'</select></p>'+
   '<p><label>方式 <select data-action="addRole">'+option('troop','带兵部队','troop')+option('station','驻城待命','troop')+option('unaffiliated','在野（预留）','troop')+'</select></label> <label>势力 <select data-action="addSide">'+armySides(0)+'</select></label> <label>城市 <select data-action="addCity">'+siteOptions(rosterCity||s.bases[0])+'</select></label> <button data-action="add">加入所选</button></p>'+
   '<p><label>兵种 <select data-action="addKind">'+['步兵','骑兵','弓兵','运输'].map((n,i)=>option(i,n,0)).join('')+'</select></label> <label>每队兵力 <input data-action="addHp" type="number" min="1" max="'+rules.unitCap+'" value="'+rules.unitCap+'"></label> <label>经验 <input data-action="addXp" type="number" min="0" value="0"></label></p></details>'+
   '<h3>基本信息与胜利条件</h3><div class="studio-fields">'+
   field('名称','title',s.title)+field('年份','year',s.year)+field('第一方','name0',s.names[0])+field('第二方','name1',s.names[1])+
   select('第一方基地','base0',siteOptions(s.bases[0]))+select('第二方基地','base1',siteOptions(s.bases[1]))+select('目标城关','target',siteOptions(s.target))+
   select('目标类型','objectiveMode',[['','连续占领'],['elimination','全歼'],['captureDefense','攻占或守至期限'],['reliefDefense','阻援防守']].map(([k,n])=>option(k,n,s.objectiveMode||'')).join(''))+
   field('连续轮次','hold',s.hold,'number','min="1"')+field('期限（空为不限）','limit',s.limit??'','number','min="1"')+
   '</div><p><label><input type="checkbox" data-field="captureBase" '+(s.captureBase?'checked':'')+'> 可攻占敌方基地获胜</label> <label><input type="checkbox" data-field="requireBase" '+(s.requireBase?'checked':'')+'> 保持己方基地</label> <label><input type="checkbox" data-field="holdVictory" '+(s.holdVictory!==false?'checked':'')+'> 连续占领可获胜</label></p>'+
   '<p><label>介绍 <textarea data-field="intro">'+esc(s.intro)+'</textarea></label></p><p><label>目标说明 <textarea data-field="objectiveText">'+esc(s.objectiveText||'')+'</textarea></label></p>'+
   '<h3>城关与地图定位</h3><p><select data-action="site">'+siteOptions(site)+'</select> <button data-action="map">'+(mapPick?'收起地图':'显示地图')+'</button></p>'+
   (mapPick?map+'<p>点击城关附近定位。选择武将后可切换战斗版并指定集结格。</p>':'')+
   '<div class="studio-fields">'+select('归属','districtSide',sideOptions(d[0],true))+select('太守','governor',officerOptions(d[1]))+
   (sites.find(x=>x.name===site)?.type==='city'?'':field('固定守军','guard',v.guards[site]||0,'number','min="0"'))+'</div>'+
   (c?'<div class="studio-fields">'+[['人口','pop'],['繁荣','pros'],['钱','cash'],['预备役','res'],['粮食倍数','grain']].map(([n,k])=>field(n,'city.'+k,c[k],'number','min="0" step="any"')).join('')+
    [0,1,2].map((i)=>field(['步兵装备','骑兵装备','弓兵装备'][i],'gear.'+i,c.gear[i],'number','min="0"')).join('')+'</div>':
    '<p>此城关未配置城市资源。'+(sites.find(x=>x.name===site)?.type==='city'?' <button data-action="cityAdd">添加资源配置</button>':'')+'</p>')+
   (row?'<p>当前定位 '+esc(unit)+'，'+(Number.isInteger(v.deployment?.battle?.[unit])?'格 '+v.deployment.battle[unit]:'自动部署')+' <button data-action="auto">恢复自动部署</button></p>':'')+
   '<h3>校验</h3><div role="status">'+(rt.validate(v).length?rt.validate(v).map(x=>'<p>'+esc(x)+'</p>').join(''):'配置校验通过')+'</div></section>';
  if(rosterScroll){
   const wrap=rootNode.querySelector('.studio-roster-wrap');
   if(wrap){wrap.scrollTop=rosterScroll.top;wrap.scrollLeft=rosterScroll.left}
  }
  rootNode.onchange=e=>{
   const t=e.target,action=t.dataset.action,k=t.dataset.field;
   if(action==='scenario'){selected=t.value;site='';unit='';checked.clear();rosterCity='';rosterRole='';rosterSearch='';api.selectScenario?.(selected,mode==='full');repaint();return}
   if(action==='mode'){mode=t.value;api.selectScenario?.(selected,mode==='full');repaint();return}
   if(action==='separate'){separate=t.checked;repaint();return}
   if(action==='site'){site=t.value;repaint();return}
   if(action==='rosterCity'){rosterCity=t.value;repaint();return}
   if(action==='rosterRole'){rosterRole=t.value;repaint();return}
   if(action==='rosterSearch'){rosterSearch=t.value.trim();repaint();return}
   if(action==='addSide'||action==='addRole'){
    const role=rootNode.querySelector('[data-action="addRole"]').value;
    const sideSelect=rootNode.querySelector('[data-action="addSide"]');
    const previous=+sideSelect.value;
    sideSelect.innerHTML=role==='station'?sideOptions(previous):armySides(previous);
    sideSelect.disabled=role==='unaffiliated';
    if(role==='troop'&&previous>1)sideSelect.value='0';
    const side=+sideSelect.value;
    const target=rootNode.querySelector('[data-action="addCity"]');
    target.innerHTML=role==='unaffiliated'?homeOptions(rosterCity):role==='station'?cityOptions(side):siteOptions(s.bases[side]||s.bases[0]);
    if(rosterCity&&[...target.options].some(o=>o.value===rosterCity))target.value=rosterCity;
    if(role==='troop'&&side>1)target.innerHTML='';
    return
   }
   if(t.dataset.check){t.checked?checked.add(t.dataset.check):checked.delete(t.dataset.check);repaint();return}
   if(t.dataset.move){edit(x=>moveAssignment(x,t.dataset.move,t.value));return}
   if(t.dataset.role){edit(x=>changeRole(x,t.dataset.role,t.value));return}
   if(t.dataset.unit){const n=t.dataset.unit,col=+t.dataset.col;edit(x=>{const r=x.roster.find(a=>a[0]===n);if(r)r[col]=col===2?t.value:+t.value},col===1);return}
   if(!k)return;
   const value=t.type==='checkbox'?t.checked:t.type==='number'?(t.value===''?null:+t.value):t.value;
   edit(x=>{
    const a=x.scenario;
    if(k==='name0'||k==='name1')a.names[+k[4]]=value;
    else if(k==='base0'||k==='base1')a.bases[+k[4]]=value;
    else if(k==='districtSide'||k==='governor'){
     if(k==='governor'&&Object.hasOwn(x.unaffiliated||{},value)){root.alert('请先调整该在野武将的开局安排。');return}
     const district=x.districts[site]||d.slice();
     district[k==='districtSide'?0:1]=k==='districtSide'?value*1:(value||'代理太守');x.districts[site]=district
    }
    else if(k==='guard'){if(value)x.guards[site]=value;else delete x.guards[site]}
    else if(k.startsWith('city.'))x.cities[site][k.slice(5)]=value;
    else if(k.startsWith('gear.'))x.cities[site].gear[+k.slice(5)]=value;
    else if(k==='limit'&&value===null)delete a.limit;
    else if(k==='objectiveMode'){delete a.legacyHanzhong;if(value)a.objectiveMode=value;else delete a.objectiveMode}
    else a[k]=value
   },false)
  };
  rootNode.onclick=e=>{
   const t=e.target.closest('button,[data-map]');if(!t)return;
   const act=t.dataset.action;
   const read=a=>rootNode.querySelector('[data-action="'+a+'"]')?.value;
   if(act==='play'){api.selectScenario?.(selected,mode==='full');api.play?.();return}
   if(act==='inherit'){separate=true;save(rt.resolve(selected,patches[selected]));repaint();return}
   if(act==='openAdd'){const panel=rootNode.querySelector('.studio-roster-add');panel.open=true;panel.scrollIntoView({block:'nearest'});return}
   if(act==='map'){mapPick=!mapPick;repaint();return}
   if(act==='checkVisible'){for(const [n,a] of visibleAssignments)if(a.role!=='governor')checked.add(n);repaint();return}
   if(act==='uncheck'){checked.clear();repaint();return}
   if(act==='bulkCityApply'){
    const home=read('bulkCity');if(!home||!checked.size)return;
    const selectedRows=[...checked].map(n=>[n,assignments.get(n)]).filter(([,a])=>a&&a.role!=='governor');
    if(selectedRows.some(([,a])=>(a.role==='station'||a.role==='free'&&!freeHomes.includes(home))&&
      (!Object.hasOwn(v.cities,home)||cityOwner(home)<0))){root.alert('驻城待命需要有归属且有资源配置的城市。');return}
    edit(x=>{for(const [n] of selectedRows)moveAssignment(x,n,home)});return
   }
   if(act==='copy'||act==='new'){
    let i=1,id;do{id='custom'+i++}while(ids.includes(id));
    const next=rt.resolve(selected,patches[selected]);if(act==='copy')next.scenario.title+=' 副本';
    else next.scenario.title='新剧本';
    const base=rt.base(source);patches[id]={'$base':source,...(rt.diff(base,next)||{})};
    if(patches[selected]?.$modes)patches[id].$modes=rt.copy(patches[selected].$modes);
    separate=false;selected=id;api.changed();api.selectScenario?.(id,mode==='full');repaint();return
   }
   if(act==='cityAdd'){edit(x=>{const template=Object.values(x.cities)[0];if(template)x.cities[site]=rt.copy(template)});return}
   if(t.dataset.unstation){edit(x=>{delete x.stationed[t.dataset.unstation]});return}
   if(act==='add'){
    const names=[...rootNode.querySelector('[data-action="addOfficer"]').selectedOptions].map(o=>o.value);
    const side=+read('addSide'),home=read('addCity'),role=read('addRole');
    const kind=+read('addKind'),hp=+read('addHp'),xp=+read('addXp');
    if(!names.length||!home||role==='troop'&&(side>1||!Number.isInteger(hp)||hp<1||hp>rules.unitCap||!Number.isInteger(xp)||xp<0)||
     role==='unaffiliated'&&names.some(n=>governors.has(n))){root.alert('请选择有效武将与城市，并检查部队数值。太守须先解除任命才能设为在野。');return}
    edit(x=>{
     for(const n of names){
      if(x.roster.some(r=>r[0]===n))continue;
      x.scenario.free=(x.scenario.free||[]).map(f=>String(f).split(/\s+/).includes(n)?String(f).split(/\s+/).filter(t=>t&&t!==n).join(' '):f);
      x.stationed??={};delete x.stationed[n];x.unaffiliated??={};delete x.unaffiliated[n];
      if(role==='station')x.stationed[n]=[side,home];
      else if(role==='unaffiliated')x.unaffiliated[n]=home;
      else x.roster.push([n,side,home,kind,hp,xp])
     }
    });return
   }
   if(act==='bulk'){const side=+read('bulkSide');edit(x=>{for(const r of x.roster)if(checked.has(r[0])){r[1]=side;r[2]=x.scenario.bases[side]||r[2]}});return}
   if(act==='remove'){edit(x=>{for(const n of checked)clearAssignment(x,n);checked.clear()});return}
   if(t.dataset.locate){unit=t.dataset.locate;mode='battle';mapPick=true;api.selectScenario?.(selected,false);repaint();return}
   if(act==='auto'){edit(x=>{if(x.deployment?.battle)delete x.deployment.battle[unit]});return}
   if(t.hasAttribute('data-map')){
    const rect=t.getBoundingClientRect(),w=battleMap.n,h=battleMap.m;
    const x=Math.max(0,Math.min(w-1,Math.floor((e.clientX-rect.left)/rect.width*w)));
    const y=Math.max(0,Math.min(h-1,Math.floor((e.clientY-rect.top)/rect.height*h)));
    const p=y*w+x;
    if(mode==='battle'&&unit){
     const occupied=sites.some(s=>s.p===p)||battleMap.sites.some(s=>s.tiles.includes(p));
     if(occupied||!rules.terrain[battleMap.land[p]]){root.alert('请选择可通行的野外格。');return}
     edit(v=>{v.deployment??={};v.deployment.battle??={};v.deployment.battle[unit]=p});return
    }
    const nearest=sites.slice().sort((a,b)=>Math.hypot(a.p%w-x,Math.floor(a.p/w)-y)-Math.hypot(b.p%w-x,Math.floor(b.p/w)-y))[0];
    if(nearest){site=nearest.name;repaint()}
   }
  };
  if(!announced){announced=true;api.selectScenario?.(selected,mode==='full')}
 }
 root.renderScenarios=render
})(globalThis);
