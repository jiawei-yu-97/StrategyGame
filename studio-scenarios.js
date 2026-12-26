// 剧本编辑面板。所有改动保存为相对原剧本的差异。
(function(root){
 'use strict';
 let selected='hanzhong',mode='full',site='',unit='',checked=new Set(),mapPick=false,announced=false;
 let separate=false;
 const R=()=>root.StudioScenarioRuntime;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const option=(value,label,active)=>'<option value="'+esc(value)+'"'+(String(value)===String(active)?' selected':'')+'>'+esc(label)+'</option>';
 const field=(label,key,value,type='text',extra='')=>'<label>'+esc(label)+' <input data-field="'+esc(key)+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
 const select=(label,key,options)=>'<label>'+esc(label)+' <select data-field="'+esc(key)+'">'+options+'</select></label>';
 const list=(values,active)=>values.map(x=>option(x,x,active)).join('');
 function render(rootNode,api){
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
   '<p><label>剧本 <select data-action="scenario">'+ids.map(id=>option(id,rt.resolve(id,patches[id]).scenario.title,id===selected?selected:'')).join('')+'</select></label> '+
   '<button data-action="copy">复制剧本</button> <button data-action="new">新建剧本</button></p>'+
   '<p><label>模式 <select data-action="mode">'+option('full','完全版',mode)+option('battle','战斗版',mode)+'</select></label> <button data-action="play">试玩当前剧本</button></p>'+
   '<p><label><input type="checkbox" data-action="separate" '+(separate?'checked':'')+'> 只修改'+modeLabel+'</label> · '+(separate?'修改会覆盖共用开局':'正在编辑两种模式共用的开局')+
   (patches[selected]?.$modes?.[mode]?' <button data-action="inherit">清除'+modeLabel+'独立设置</button>':'')+'</p>'+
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
   '<h3>批量加入武将</h3><p><select data-action="addOfficer" multiple size="6" aria-label="选择多名武将">'+officers.filter(n=>!v.roster.some(r=>r[0]===n)).map(n=>option(n,n,'')).join('')+'</select></p>'+
   '<p><label>方式 <select data-action="addRole">'+option('troop','带兵部队','troop')+option('station','驻城待命','troop')+'</select></label> <label>势力 <select data-action="addSide">'+armySides(0)+'</select></label> <label>城市 <select data-action="addCity">'+siteOptions(s.bases[0])+'</select></label> <button data-action="add">加入所选</button></p>'+
   '<p><label>兵种 <select data-action="addKind">'+['步兵','骑兵','弓兵','运输'].map((n,i)=>option(i,n,0)).join('')+'</select></label> <label>每队兵力 <input data-action="addHp" type="number" min="1" max="'+rules.unitCap+'" value="'+rules.unitCap+'"></label> <label>经验 <input data-action="addXp" type="number" min="0" value="0"></label></p>'+
   '<h3>驻城待命</h3><p>'+Object.entries(v.stationed||{}).map(([n,[side,home]])=>esc(n)+' · '+esc(sides[side])+' · '+esc(home)+' <button data-unstation="'+esc(n)+'">移除</button>').join('　')+'</p>'+
   '<h3>初始部队</h3><p><select data-action="bulkSide">'+armySides(0)+'</select> <button data-action="bulk">分配所选武将</button> <button data-action="remove">移除所选</button></p>'+
   '<div style="overflow:auto"><table><thead><tr><th>选</th><th>武将</th><th>势力</th><th>出发城</th><th>兵种</th><th>兵力</th><th>经验</th><th>定位</th></tr></thead><tbody>'+
   v.roster.map(([n,side,home,k,hp,xp])=>'<tr><td><input type="checkbox" data-check="'+esc(n)+'" '+(checked.has(n)?'checked':'')+'></td><td>'+esc(n)+'</td>'+
    '<td><select data-unit="'+esc(n)+'" data-col="1">'+armySides(side)+'</select></td><td><select data-unit="'+esc(n)+'" data-col="2">'+siteOptions(home)+'</select></td>'+
    '<td><select data-unit="'+esc(n)+'" data-col="3">'+['步兵','骑兵','弓兵','运输'].map((t,i)=>option(i,t,k)).join('')+'</select></td>'+
    '<td><input type="number" min="1" data-unit="'+esc(n)+'" data-col="4" value="'+hp+'"></td><td><input type="number" min="0" data-unit="'+esc(n)+'" data-col="5" value="'+xp+'"></td>'+
    '<td><button data-locate="'+esc(n)+'">定位</button></td></tr>').join('')+'</tbody></table></div>'+
   (row?'<p>当前定位 '+esc(unit)+'，'+(Number.isInteger(v.deployment?.battle?.[unit])?'格 '+v.deployment.battle[unit]:'自动部署')+' <button data-action="auto">恢复自动部署</button></p>':'')+
   '<h3>校验</h3><div role="status">'+(rt.validate(v).length?rt.validate(v).map(x=>'<p>'+esc(x)+'</p>').join(''):'配置校验通过')+'</div></section>';
  rootNode.onchange=e=>{
   const t=e.target,action=t.dataset.action,k=t.dataset.field;
   if(action==='scenario'){selected=t.value;site='';unit='';checked.clear();api.selectScenario?.(selected,mode==='full');repaint();return}
   if(action==='mode'){mode=t.value;api.selectScenario?.(selected,mode==='full');repaint();return}
   if(action==='separate'){separate=t.checked;repaint();return}
   if(action==='site'){site=t.value;repaint();return}
   if(action==='addSide'||action==='addRole'){
    const role=rootNode.querySelector('[data-action="addRole"]').value;
    const sideSelect=rootNode.querySelector('[data-action="addSide"]');
    const previous=+sideSelect.value;
    sideSelect.innerHTML=role==='station'?sideOptions(previous):armySides(previous);
    if(role==='troop'&&previous>1)sideSelect.value='0';
    const side=+sideSelect.value;
    const target=rootNode.querySelector('[data-action="addCity"]');
    target.innerHTML=role==='station'?cityOptions(side):siteOptions(s.bases[side]||s.bases[0]);
    if(role==='troop'&&side>1)target.innerHTML='';
    return
   }
   if(t.dataset.check){t.checked?checked.add(t.dataset.check):checked.delete(t.dataset.check);return}
   if(t.dataset.unit){const n=t.dataset.unit,col=+t.dataset.col;edit(x=>{const r=x.roster.find(a=>a[0]===n);if(r)r[col]=col===2?t.value:+t.value},false);return}
   if(!k)return;
   const value=t.type==='checkbox'?t.checked:t.type==='number'?(t.value===''?null:+t.value):t.value;
   edit(x=>{
    const a=x.scenario;
    if(k==='name0'||k==='name1')a.names[+k[4]]=value;
    else if(k==='base0'||k==='base1')a.bases[+k[4]]=value;
    else if(k==='districtSide'||k==='governor'){const d=x.districts[site]||[-1,'代理太守'];d[k==='districtSide'?0:1]=k==='districtSide'?value*1:(value||'代理太守');x.districts[site]=d}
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
   if(act==='map'){mapPick=!mapPick;repaint();return}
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
    if(!names.length||!home||role==='troop'&&(side>1||!Number.isInteger(hp)||hp<1||hp>rules.unitCap||!Number.isInteger(xp)||xp<0)){root.alert('请选择武将、有效势力与城市，并检查部队数值。');return}
    edit(x=>{
     for(const n of names){
      if(x.roster.some(r=>r[0]===n))continue;
      x.scenario.free=(x.scenario.free||[]).map(f=>String(f).split(/\s+/).includes(n)?String(f).split(/\s+/).filter(t=>t&&t!==n).join(' '):f);
      x.stationed??={};delete x.stationed[n];
      if(role==='station')x.stationed[n]=[side,home];
      else x.roster.push([n,side,home,kind,hp,xp])
     }
    });return
   }
   if(act==='bulk'){const side=+read('bulkSide');edit(x=>{for(const r of x.roster)if(checked.has(r[0])){r[1]=side;r[2]=x.scenario.bases[side]||r[2]}});return}
   if(act==='remove'){edit(x=>{x.roster=x.roster.filter(r=>!checked.has(r[0]));for(const n of checked)if(x.deployment?.battle)delete x.deployment.battle[n]});checked.clear();return}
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
