(function(root){
 'use strict';
 let selected='hanzhong-donghan', cityFilter='', armyFilter='', officerSearch='', officerSide='', officerHome='', mapCity='', armyDraft='', factionDraft='';
 let checked=new Set(), bulkSide='', bulkHome='', deploymentArmy='', officerDrafts=[];
 let maps=null, mapError='', histories={}, historyErrors={}, loadingMaps=false, loadingHistory=false, busy=false, notice='';
 async function loadMaps(el,api){
  if(loadingMaps)return;loadingMaps=true;
  try{const r=await fetch('/api/maps');if(!r.ok)throw Error('地图版本读取失败');maps=(await r.json()).versions||[];mapError='';}catch(e){mapError=e.message;maps??=[];}finally{loadingMaps=false;if(el.isConnected)render(el,api);}
 }
 async function loadHistory(el,api,id){
  if(loadingHistory)return;loadingHistory=true;delete historyErrors[id];render(el,api);
  try{const r=await fetch('/api/releases/'+encodeURIComponent(id));if(!r.ok)throw Error('发布历史读取失败');histories[id]=(await r.json()).history||[];}catch(e){historyErrors[id]=e.message;}finally{loadingHistory=false;if(el.isConnected)render(el,api);}
 }
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const opt=(v,n,a)=>'<option value="'+esc(v)+'"'+(String(v)===String(a)?' selected':'')+'>'+esc(n)+'</option>';
 const options=(arr,a)=>arr.map(([v,n])=>opt(v,n,a)).join('');
 const kinds=['步兵','骑兵','弓兵','运输'];
 const rt=()=>root.StudioScenarioRuntime;
 const sec=(id,title,body)=>'<section class="scenario-section" data-section="'+id+'"><h3>'+title+'</h3>'+body+'</section>';
 const inp=(type,id,key,val,extra='')=>'<input data-edit="'+type+'" data-id="'+esc(id)+'" data-key="'+key+'" value="'+esc(val)+'" '+extra+'>';
 const sel=(type,id,key,opts)=>'<select data-edit="'+type+'" data-id="'+esc(id)+'" data-key="'+key+'" aria-label="'+esc(key)+'">'+opts+'</select>';
 const btn=(act,id,label)=>'<button type="button" data-act="'+act+'" data-id="'+esc(id)+'">'+label+'</button>';
 const table=(heads,rows)=>'<div class="scenario-table-wrap"><table class="scenario-table"><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
 const tr=(attr,id,cells)=>'<tr '+attr+'="'+esc(id)+'">'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
 const num='type="number" min="0" step="1"';
 const level=x=>rt().level(x);
 const xp=l=>rt().xpForLevel(l);
 function render(el,api){
  const R=rt(), patches=api.data.scenarios, catalog=R.allCatalog(patches);
  if(!catalog.some(x=>x.id===selected))selected=catalog[0].id;
  const source=patches[selected]?.$base||selected;
  const current=()=>R.resolve(selected,patches[selected]);
  const v=current(),s=v.scenario;
  const factions=[...(s.names||[]),...(s.locals||[])];
  const mapData=(v.scenario.map==='hanzhong-donghan'||source==='hanzhong-donghan')?root.AsiaV03Map:(typeof battleMap!=='undefined'?battleMap:null);
  const sites=(mapData?.sites||[]).map(x=>({...x,p:x.tiles[0]}));
  if(source==='shu'&&!sites.some(x=>x.name==='雒城'))sites.push({name:'雒城',type:'fort',p:43*64+12});
  if(source==='jieting'&&!sites.some(x=>x.name==='街亭'))sites.push({name:'街亭',type:'fort',p:4*64+28});
  const names=sites.map(x=>x.name), officers=Object.keys(api.data.officers).sort((a,b)=>a.localeCompare(b,'zh-CN'));
  const owner=n=>v.districts[n]?.[0]??(s.bases.includes(n)?s.bases.indexOf(n):n===s.target?1:-1);
  const gov=n=>v.districts[n]?.[1]??(s.governors||[])[[...s.bases,s.target].indexOf(n)]??'代理太守';
  const sideOpts=(a,neutral=true)=>options([...(neutral?[[-1,'无']]:[]),...factions.map((n,i)=>[i,n])],a);
  const siteLabels=new Map(sites.map(x=>[x.name,PlaceName.format(x)]));
  const siteLabel=n=>siteLabels.get(n)||n;
  const siteOpts=a=>options(names.map(n=>[n,siteLabel(n)]),a);
  const officerOpts=(a,side,empty='代理太守',home='')=>options([['',empty],...officers.filter(n=>{
   if(n===a)return true;
   const person=assigned.get(n);
   if(home&&(side<0||names.some(h=>h!==home&&gov(h)===n)))return false;
   return !person||person.side===-1||(person.side===side&&(!home||person.home===home));
  }).map(n=>[n,n])],a);
  const rulers=s.rulers||[];
  const assigned=new Map();
  for(const [n,i,h] of v.roster)assigned.set(n,{side:i,home:h,role:'主将'});
  for(const [n,[i,h]] of Object.entries(v.stationed||{}))assigned.set(n,{side:i,home:h,role:'驻城'});
  const freeHomes=[...s.bases,s.target];
  for(const [i,g] of (s.free||[]).entries())for(const n of String(g).split(/\s+/).filter(Boolean))if(!assigned.has(n)&&freeHomes[i])assigned.set(n,{side:owner(freeHomes[i]),home:freeHomes[i],role:'待命'});
  for(const [n,h] of Object.entries(v.unaffiliated||{}))assigned.set(n,{side:-1,home:h,role:'在野'});
  for(const n of names){const g=gov(n);if(g&&g!=='代理太守'&&!assigned.has(g))assigned.set(g,{side:owner(n),home:n,role:'太守'});}
  for(let i=0;i<rulers.length;i++){const n=rulers[i];if(n&&!assigned.has(n))assigned.set(n,{side:i,home:s.bases[i]||names.find(h=>owner(h)===i)||s.target,role:'君主'});}
  const position=n=>[rulers.includes(n)?'君主':'',names.some(h=>gov(h)===n)?'太守':'',v.roster.some(r=>r[0]===n)?'主将':''].filter(Boolean).join('、')||assigned.get(n)?.role||'未配属';
  function save(next){
   const p=R.diff(R.base(source),next)||{};
   if(patches[selected]?.mapVersion)p.mapVersion=patches[selected].mapVersion;
   if(selected!==source)p.$base=source;
   if(Object.keys(p).length){p.$grainUnits='total';patches[selected]=p;}else delete patches[selected];
   api.changed();
  }
  function change(fn){const next=current();fn(next);save(next);render(el,api);}
  function clearPerson(x,n){
   x.roster=x.roster.filter(r=>r[0]!==n);
   if(x.deployment?.battle)delete x.deployment.battle[n];
   if(x.stationed)delete x.stationed[n];
   if(x.unaffiliated)delete x.unaffiliated[n];
   x.scenario.free=(x.scenario.free||[]).map(g=>String(g).split(/\s+/).filter(t=>t&&t!==n).join(' '));
  }
  function place(x,n,side,home){
   const r=x.roster.find(a=>a[0]===n);
   if(r&&side>=0&&side<2){r[1]=side;r[2]=home;return;}
   clearPerson(x,n);
   if(side<0)x.unaffiliated[n]=home;else x.stationed[n]=[side,home];
  }
  const totals=factions.map((_,i)=>{
   const rows=v.roster.filter(r=>r[1]===i);
   return {cities:names.filter(n=>owner(n)===i).length, officers:[...assigned.values()].filter(a=>a.side===i).length,rows};
  });
  const summary='<div class="scenario-summary">'+totals.map((t,i)=>'<div><strong>'+esc(factions[i])+'</strong><small>'+(i<2?'交战方':'地方势力')+' · 城关 '+t.cities+' · 武将 '+t.officers+' · 部队 '+t.rows.length+' · 兵力 '+t.rows.reduce((a,r)=>a+r[4],0)+'</small></div>').join('')+'</div>';
  const errors=[...R.validate(v),...R.validateCatalog(patches)];
  const factionRows=factions.map((n,i)=>tr('data-faction-row',i,[
   i<2?'交战方 '+(i+1):'地方势力',inp('faction',i,'name',n,'aria-label="势力名称"'),
   sel('faction',i,'ruler',officerOpts(rulers[i]||'',i,'未任命')),
   '城关 '+totals[i].cities+' · 武将 '+totals[i].officers+' · 部队 '+totals[i].rows.length,
   i<2?'<small>固定交战方</small>':btn('faction-remove',i,'删除')
  ]));
  const factionBody=table(['类型','名称','君主','汇总','操作'],factionRows)+
   '<p><input data-draft="faction" placeholder="地方势力名称" value="'+esc(factionDraft)+'"> '+btn('faction-add','','添加地方势力')+'</p><small>前两方参与胜负判定。地方势力可拥有城关和武将，当前不支持独立带兵。</small>';
  const cityRows=sites.filter(x=>!cityFilter||x.name===cityFilter).map(({name:n,type})=>{
   const c=v.cities[n],rows=v.roster.filter(r=>r[2]===n),counts=[0,1,2,3].map(k=>rows.filter(r=>r[3]===k).reduce((a,r)=>a+r[4],0));
   const value=k=>c?inp('city',n,k,c[k],(k==='cash'?'type="number" min="0" step="0.001"':num)+(k==='pros'?' max="100"':'')):'—';
   const gears=[0,1,2].map(i=>c?inp('city',n,'gear'+i,c.gear[i],num):'—').join('');
   return tr('data-city-row',n,[esc(siteLabel(n))+'<small>'+(type==='city'?'城市':'关寨')+'</small>',
    sel('city',n,'owner',sideOpts(owner(n))),sel('city',n,'governor',officerOpts(gov(n)==='代理太守'?'':gov(n),owner(n),'代理太守',n)),
    value('cash'),value('grain'),
    '<small>武将 '+[...assigned.values()].filter(a=>a.home===n).length+' · 部队 '+rows.length+'</small>兵力 '+counts.reduce((a,b)=>a+b,0)+'<small>步 '+counts[0]+' · 骑 '+counts[1]+' · 弓 '+counts[2]+(counts[3]?' · 运 '+counts[3]:'')+'</small>',
    value('pop'),value('pros'),value('res'),'<div class="scenario-gears">'+gears+'</div>',
    c?'—':inp('city',n,'guard',v.guards[n]||0,num),
    btn('city-map',n,'定位')+' '+btn('city-armies',n,'部队')]);
  });
  const map=mapCity&&mapData?(()=>{
   const w=mapData.n,h=mapData.m;
   return '<div class="scenario-map"><strong>'+esc(siteLabel(mapCity))+'</strong> '+btn('map-close','','收起')+
    '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="城关位置">'+sites.map(x=>'<circle data-act="city-map" data-id="'+esc(x.name)+'" cx="'+(x.p%w+.5)+'" cy="'+(Math.floor(x.p/w)+.5)+'" r="'+(x.name===mapCity?1.5:.9)+'" fill="'+(x.name===mapCity?'#f5c66e':'#83b7aa')+'"><title>'+esc(siteLabel(x.name))+'</title></circle>').join('')+'</svg></div>';
  })():'';
  const cityBody='<p><label>城关筛选 <select data-filter="city">'+opt('','全部城关',cityFilter)+siteOpts(cityFilter)+'</select></label></p>'+map+
   table(['城关','归属','太守','资金（贯）','粮食总量','驻地统计','人口','繁荣','预备役','步 / 骑 / 弓装备','固定守军','操作'],cityRows)+
   '<small>关寨无城市经济配置，固定守军独立于野外部队。统计按部队所在城关计算。</small>';
  const visible=[...assigned.entries()].filter(([n,a])=>(!officerSearch||n.includes(officerSearch))&&(!officerSide||String(a.side)===officerSide)&&(!officerHome||a.home===officerHome)).sort(([a],[b])=>a.localeCompare(b,'zh-CN'));
  const officerRows=visible.map(([n,a])=>tr('data-officer-row',n,['<input type="checkbox" data-check="'+esc(n)+'" aria-label="选择 '+esc(n)+'" '+(checked.has(n)?'checked':'')+'>',esc(n),sel('officer',n,'side',sideOpts(a.side)),
   sel('officer',n,'home',siteOpts(a.home)),a.side>=0&&a.side===owner(a.home)?'是':'否',esc(position(n)),btn('officer-remove',n,'移除配属')]));
  const unassigned=officers.filter(n=>!assigned.has(n));
  const officerBody='<div class="scenario-filters"><label>搜索 <input data-action="rosterSearch" data-filter="officerSearch" value="'+esc(officerSearch)+'"></label>'+
   '<label>势力 <select data-filter="officerSide">'+opt('','全部',officerSide)+sideOpts(officerSide,true)+'</select></label>'+
   '<label>所在城关 <select data-filter="officerHome">'+opt('','全部',officerHome)+siteOpts(officerHome)+'</select></label></div>'+
   '<p><label>选择未配属武将 <select data-draft="officers" multiple size="5">'+unassigned.map(n=>'<option value="'+esc(n)+'" '+(officerDrafts.includes(n)?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label> '+btn('officer-add','','加入配属')+'</p>'+
   '<div class="scenario-filters">'+btn('check-visible','','选择筛选结果')+' '+btn('check-clear','','取消选择')+' <small>已选 '+checked.size+' 人</small> '+
   '<label>批量势力 <select data-draft="bulkSide">'+opt('','保持不变',bulkSide)+sideOpts(bulkSide)+'</select></label> '+
   '<label>批量城关 <select data-draft="bulkHome">'+opt('','保持不变',bulkHome)+siteOpts(bulkHome)+'</select></label> '+btn('bulk-apply','','应用')+'</div>'+
   table(['选','武将','势力','所在城关','归属该城势力','职务','操作'],officerRows);
  const armyRows=v.roster.filter(r=>!armyFilter||r[2]===armyFilter).map(r=>tr('data-army-row',r[0],[esc(r[0]),
   sel('army',r[0],'side',options(factions.slice(0,2).map((n,i)=>[i,n]),r[1])),
   sel('army',r[0],'home',siteOpts(r[2])),sel('army',r[0],'kind',options(kinds.map((n,i)=>[i,n]),r[3])),
   inp('army',r[0],'hp',r[4],'type="number" min="1" max="'+rules.unitCap+'" step="1"'),
   inp('army',r[0],'level',level(r[5]),'type="number" min="1" step="1" list="scenario-level-options"')+'<small>级内经验 '+(r[5]-xp(level(r[5])))+'</small>',btn('army-remove',r[0],'删除部队')+
    (R.modeFor(selected,patches[selected])==='battle'?' '+btn('army-deploy',r[0],'集结定位'):'')]));
  const candidates=officers.filter(n=>assigned.has(n)&&assigned.get(n).side>=0&&assigned.get(n).side<2&&!v.roster.some(r=>r[0]===n));
  const armyBody='<p><label>城关筛选 <select data-filter="army">'+opt('','全部',armyFilter)+siteOpts(armyFilter)+'</select></label></p>'+
   '<p><select data-draft="army">'+opt('','选择主将',armyDraft)+options(candidates.map(n=>[n,n]),armyDraft)+'</select> '+btn('army-add','','创建部队')+'</p>'+
   '<datalist id="scenario-level-options">'+Array.from({length:30},(_,i)=>'<option value="'+(i+1)+'"></option>').join('')+'</datalist>'+
   table(['主将','势力','所在城关','兵种','兵力','等级','操作'],armyRows)+'<small>仅可选已配属交战方且尚未领兵的武将。等级变化后级内经验归零。保持原等级时保留原经验。</small>'+
   (deploymentArmy&&mapData?(()=>{
    const w=mapData.n,h=mapData.m,p=v.deployment?.battle?.[deploymentArmy];
    const towns=sites.map(z=>'<circle cx="'+(z.p%w+.5)+'" cy="'+(Math.floor(z.p/w)+.5)+'" r=".75" fill="#83b7aa"><title>'+esc(siteLabel(z.name))+'</title></circle>').join('');
    return '<div class="scenario-map"><strong>'+esc(deploymentArmy)+' 的集结格</strong> '+btn('deploy-auto',deploymentArmy,'恢复自动部署')+' '+btn('deploy-close','','收起')+
     '<p>点击可通行的野外格指定集结位置。'+(Number.isInteger(p)?' 当前格 '+p:' 当前自动部署')+'</p>'+
     '<svg data-act="deploy-map" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" role="img" aria-label="集结格地图">'+towns+
     (Number.isInteger(p)?'<circle cx="'+(p%w+.5)+'" cy="'+(Math.floor(p/w)+.5)+'" r="1.2" fill="#f77"/>':'')+'</svg></div>';
   })():'');
  const setting=(k,label,value,extra='')=>'<label>'+label+' '+inp('settings','',k,value,extra)+'</label>';
  const settingSelect=(k,label,o)=>'<label>'+label+' '+sel('settings','',k,o)+'</label>';
  const settings='<div class="studio-fields">'+setting('title','名称',s.title)+setting('year','年份',s.year)+
   settingSelect('base0','第一方基地',siteOpts(s.bases[0]))+settingSelect('base1','第二方基地',siteOpts(s.bases[1]))+
   settingSelect('target','目标城关',siteOpts(s.target))+
   settingSelect('objectiveMode','目标类型',options([['','连续占领'],['elimination','全歼'],['captureDefense','攻占或守至期限'],['reliefDefense','阻援防守']],s.objectiveMode||''))+
   setting('hold','连续轮次',s.hold,'type="number" min="1" step="1"')+setting('limit','期限（空为不限）',s.limit??'','type="number" min="1" step="1"')+
   ['captureBase','requireBase','holdVictory'].map((k,i)=>'<label><input type="checkbox" data-edit="settings" data-key="'+k+'" '+((k==='holdVictory'?s[k]!==false:s[k])?'checked':'')+'> '+['可攻占敌方基地获胜','保持己方基地','连续占领可获胜'][i]+'</label>').join('')+
   '</div>'+['intro','objectiveText'].map((k,i)=>'<p><label>'+['介绍','目标说明'][i]+'<textarea data-edit="settings" data-key="'+k+'">'+esc(s[k]||'')+'</textarea></label></p>').join('');
  if(maps===null&&!loadingMaps)loadMaps(el,api);
  const applicable=s.map==='hanzhong-donghan'||source==='hanzhong-donghan';
  const versions=[...(maps||[])].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
  const currentVersion=patches[selected]?.mapVersion||'', chosen=versions.find(x=>x.version===currentVersion), latest=versions[0];
  const defaultFiles=applicable?{data:'maps/asia-hanzhong.js',image:'maps/asia-hanzhong-game.webp'}:{data:'maps/qinchuan-10km-v2.js',image:'maps/qinchuan-10km-v2.webp'};
  const fileList=Object.entries(chosen?.files||(!currentVersion?defaultFiles:{})).map(([k,v])=>'<li>'+esc(k)+'：'+esc(v)+'</li>').join('');
  const image=chosen?.files?.image||(!currentVersion&&applicable?defaultFiles.image:'');
  const mapPanel=applicable?'<p>当前版本：'+esc(currentVersion||'未锁定（沿用原地图）')+'；最新版本：'+esc(latest?.version||'暂无')+'</p>'+
   '<p>一致性：'+(currentVersion?(chosen?'版本文件已登记，保存与试玩时由服务端校验':'所选版本缺失，请选择可用版本'):'未锁定版本')+'</p>'+
   btn('maps-refresh','','刷新地图版本')+' <span role="status">'+esc(loadingMaps?'正在读取地图版本…':mapError)+'</span><p><label>切换地图版本 <select data-action="map-version">'+options([['','未锁定（原地图）'],...versions.map(x=>[x.version,x.version+' · '+(x.createdAt||'')])],currentVersion)+'</select></label></p>'+
   (fileList?'<ul class="scenario-version-files">'+fileList+'</ul>':'')+
   (image?'<a href="'+esc(image)+'" target="_blank" rel="noopener">打开地图预览</a><img class="scenario-version-preview" src="'+esc(image)+'" alt="所选地图版本预览">':''):
   '<p>当前剧本使用秦川地图。</p><ul class="scenario-version-files">'+fileList+'</ul><a href="'+esc(defaultFiles.image)+'" target="_blank" rel="noopener">打开地图预览</a><img class="scenario-version-preview" src="'+esc(defaultFiles.image)+'" alt="默认地图预览">';
  const history=histories[selected];
  const releasePanel='<p>本地目录：'+(api.isPublished(selected)?'已发布':'未发布')+'。线上操作会同步本地目录；发布历史以服务器返回为准。</p>'+
   '<div class="scenario-release-actions">'+btn('online-publish','','线上发布')+' '+btn('online-unpublish','','线上撤回')+'</div>'+
   '<p role="status">'+esc(notice)+'</p>'+
   btn('history-load','',loadingHistory?'正在读取历史…':'加载发布历史')+' <span role="status">'+esc(historyErrors[selected]||'')+'</span>'+
   (history?.length?'<ul class="scenario-release-history">'+history.map(h=>'<li><span>'+esc(h.date||'')+' · '+esc(h.subject||'')+' · '+esc(h.sha)+'</span> '+btn('online-rollback',h.sha,'回退到此版本')+'</li>').join('')+'</ul>':history?'<p>暂无发布历史。</p>':'');
  const lastPublished=api.isPublished(selected)&&catalog.filter(x=>api.isPublished(x.id)).length<=1;
  el.innerHTML='<section class="studio-scenarios"><h2>剧本编辑</h2><div class="studio-roster-header"><label>剧本 <select data-action="scenario">'+options(catalog.map(x=>[x.id,x.title]),selected)+'</select></label> '+
   '<label>类型 <select data-action="mode" '+(R.ids.includes(selected)?'disabled':'')+'>'+options([['full','完全版'],['battle','战斗版']],R.modeFor(selected,patches[selected]))+'</select></label> '+
   btn('copy','','另存为')+' '+btn('new','','新建空白剧本')+' '+btn('save-draft','','保存草稿')+' '+btn('play','','试玩当前剧本')+' '+btn('publish','',api.isPublished(selected)?'更新发布':'发布')+' '+(api.isPublished(selected)?(lastPublished?'<button type="button" disabled title="至少保留一个已发布剧本">下架</button>':btn('unpublish','','下架')):'')+' '+btn('order-up','','上移')+' '+btn('order-down','','下移')+' <span class="scenario-release-status">'+(api.isPublished(selected)?'已发布':'未发布')+(api.scenarioDirty(selected)?' · 有未保存修改':'')+'</span>'+'</div>'+
   sec('map-version','地图版本',mapPanel)+sec('online-release','线上发布与历史',releasePanel)+summary+'<div role="status" class="scenario-validation">'+(errors.length?errors.map(e=>'<p>'+esc(e)+'</p>').join(''):'配置校验通过')+'</div>'+
   sec('factions','势力',factionBody)+sec('cities','城关',cityBody)+sec('officers','武将配属',officerBody)+sec('armies','部队',armyBody)+sec('settings','基本信息与胜利条件',settings)+'</section>';
  el.onchange=e=>{
   const t=e.target;
   if(t.dataset.action==='scenario'){selected=t.value;cityFilter=armyFilter=officerHome=officerSide=officerSearch=mapCity='';checked.clear();api.selectScenario?.(selected,R.modeFor(selected,patches[selected])==='full');render(el,api);return;}
   if(t.dataset.action==='map-version'){const p=patches[selected]||(patches[selected]={});if(t.value)p.mapVersion=t.value;else delete p.mapVersion;api.changed();render(el,api);return;}
   if(t.dataset.action==='mode'){change(x=>{x.scenario.mode=t.value;});api.selectScenario?.(selected,t.value==='full');return;}
   if(t.dataset.check){t.checked?checked.add(t.dataset.check):checked.delete(t.dataset.check);render(el,api);return;}
   if(t.dataset.filter){const k=t.dataset.filter;if(k==='city')cityFilter=t.value;else if(k==='army')armyFilter=t.value;else if(k==='officerSearch')officerSearch=t.value.trim();else if(k==='officerSide')officerSide=t.value;else if(k==='officerHome')officerHome=t.value;render(el,api);return;}
   if(t.dataset.draft){if(t.dataset.draft==='faction')factionDraft=t.value;if(t.dataset.draft==='officers')officerDrafts=[...t.selectedOptions].map(o=>o.value);if(t.dataset.draft==='army')armyDraft=t.value;if(t.dataset.draft==='bulkSide')bulkSide=t.value;if(t.dataset.draft==='bulkHome')bulkHome=t.value;return;}
   const type=t.dataset.edit,k=t.dataset.key,id=t.dataset.id;if(!type)return;
   const val=t.type==='checkbox'?t.checked:t.type==='number'?(t.value===''?null:Number(t.value)):t.value;
   if(t.type==='number'&&(!t.checkValidity()||val===null&&!(type==='settings'&&k==='limit')||val!==null&&!Number.isFinite(val))){render(el,api);return;}
   change(x=>{
    const a=x.scenario;
    if(type==='faction'){
     const i=+id;if(k==='name'){if(!String(val).trim()||factions.some((n,j)=>j!==i&&n===val)){root.alert('势力名称不能为空或重复。');return;}if(i<2)a.names[i]=val;else a.locals[i-2]=val;}
     if(k==='ruler'){
      a.rulers??=[];while(a.rulers.length<factions.length)a.rulers.push('');
      const previous=a.rulers[i];
      if(previous&&previous!==val&&!x.roster.some(r=>r[0]===previous)&&!x.stationed[previous]&&!x.unaffiliated[previous]&&!names.some(h=>gov(h)===previous)){
       x.stationed[previous]=[i,s.bases[i]||names.find(h=>owner(h)===i)||s.target];
      }
      a.rulers[i]=val;
      if(val&&(!assigned.has(val)||assigned.get(val).side===-1)){clearPerson(x,val);x.stationed[val]=[i,assigned.get(val)?.home||s.bases[i]||names.find(h=>owner(h)===i)||s.target];}
     }
    }else if(type==='city'){
     if(k==='owner'||k==='governor'){
      // 将旧名单中的待命人员显式保存，避免改变城关归属时随之改变势力。
      if(k==='owner')for(const [n,a] of assigned)if(a.home===id&&a.role==='待命'&&a.side>=0){clearPerson(x,n);x.stationed[n]=[a.side,a.home];}
      const previous=gov(id);
      if(k==='owner'&&+val!==owner(id)&&previous!=='代理太守'){
       if(!x.roster.some(r=>r[0]===previous)&&!x.stationed[previous]&&!x.unaffiliated[previous]){
        if(owner(id)>=0)x.stationed[previous]=[owner(id),id];else x.unaffiliated[previous]=id;
       }
      }
      if(k==='governor'&&previous!=='代理太守'&&previous!==val&&!x.roster.some(r=>r[0]===previous)&&!x.stationed[previous]&&!x.unaffiliated[previous]){
       if(owner(id)>=0)x.stationed[previous]=[owner(id),id];else x.unaffiliated[previous]=id;
      }
      const d=x.districts[id]||[owner(id),gov(id)];d[k==='owner'?0:1]=k==='owner'?+val:(val||'代理太守');
      if(k==='owner'&&+val!==owner(id))d[1]='代理太守';x.districts[id]=d;
      if(k==='governor'&&val&&(!assigned.has(val)||assigned.get(val).side===-1)&&owner(id)>=0){clearPerson(x,val);x.stationed[val]=[owner(id),id];}
     }
     else if(k==='guard'){if(val)x.guards[id]=val;else delete x.guards[id];}
     else if(k.startsWith('gear'))x.cities[id].gear[+k.slice(4)]=val;
     else x.cities[id][k]=val;
    }else if(type==='officer'){
     const a=assigned.get(id);if(!a)return;
     if(k==='side'&&+val>=2&&x.roster.some(r=>r[0]===id)){root.alert('请先删除该武将的部队，再调整为地方势力。');return;}
     if(k==='side'&&+val!==a.side&&(rulers.includes(id)||names.some(n=>gov(n)===id))){root.alert('请先解除君主或太守任命。');return;}
     place(x,id,k==='side'?+val:a.side,k==='home'?val:a.home);
    }else if(type==='army'){
     const r=x.roster.find(r=>r[0]===id);if(!r)return;
     if(k==='side'&&+val!==r[1]&&(rulers.includes(id)||names.some(n=>gov(n)===id))){root.alert('请先解除君主或太守任命。');return;}
     if(k==='side')r[1]=+val;if(k==='home')r[2]=val;if(k==='kind')r[3]=+val;if(k==='hp')r[4]=val;
     if(k==='level'&&val!==level(r[5]))r[5]=xp(val);
    }else if(type==='settings'){
     if(k==='base0'||k==='base1')a.bases[+k[4]]=val;
     else if(k==='objectiveMode'){delete a.legacyHanzhong;if(val)a[k]=val;else delete a[k];}
     else if(k==='limit'&&val===null)delete a[k];else a[k]=k==='title'?String(val).trim():val;
    }
   });
  };
  el.onclick=e=>{
   const t=e.target.closest('[data-act]');if(!t)return;const act=t.dataset.act,id=t.dataset.id;
   if(act==='maps-refresh'){loadMaps(el,api);return;}
   if(act==='history-load'){loadHistory(el,api,selected);return;}
   if(['online-publish','online-unpublish','online-rollback'].includes(act)){
    if(busy)return;const action=act.slice(7),target=selected;
    if(!root.confirm(action==='rollback'?'确认将线上剧本回退到 '+id+'？':action==='unpublish'?'确认从线上撤回该剧本？':'确认发布当前剧本到线上？'))return;
    busy=true;notice='线上操作进行中…';render(el,api);
    api.release(action,target,id||undefined,message=>{notice=message;if(selected===target)render(el,api);}).then(state=>{notice='线上操作已完成 · '+(state.result?.sha||'')+' '+(state.result?.url||'');delete histories[target];}).catch(e=>{notice=e.message;}).finally(()=>{busy=false;if(selected===target)render(el,api);});return;
   }
   if(['save-draft','publish','unpublish','order-up','order-down'].includes(act)){api.scenarioAction(act,selected).then(()=>render(el,api));return;}
   if(act==='play'){api.selectScenario?.(selected,R.modeFor(selected,patches[selected])==='full');api.play?.();return;}
   if(act==='check-visible'){for(const [n] of visible)checked.add(n);render(el,api);return;}
   if(act==='check-clear'){checked.clear();render(el,api);return;}
   if(act==='bulk-apply'){
    const people=[...checked].filter(n=>assigned.has(n));
    if(bulkSide!==''&&((+bulkSide>=2&&people.some(n=>v.roster.some(r=>r[0]===n)))||
      people.some(n=>assigned.get(n).side!==+bulkSide&&(rulers.includes(n)||names.some(h=>gov(h)===n))))){root.alert('请先解除相关部队、君主或太守任命。');return;}
    change(x=>{for(const n of people){const a=assigned.get(n);place(x,n,bulkSide===''?a.side:+bulkSide,bulkHome||a.home);}});return;
   }
   if(act==='city-map'){mapCity=id;render(el,api);el.querySelector('.scenario-map')?.scrollIntoView({block:'nearest'});return;}
   if(act==='map-close'){mapCity='';render(el,api);return;}
   if(act==='city-armies'){armyFilter=id;render(el,api);el.querySelector('[data-section="armies"]')?.scrollIntoView({block:'start'});return;}
   if(act==='copy'||act==='new'){
    let i=1,n;do{n='custom'+i++}while(catalog.some(x=>x.id===n));
    const x=current();if(act==='copy')x.scenario.title=R.uniqueScenarioTitle(x.scenario.title+' 副本',patches);else{
     const previous=x.scenario;
     x.scenario={title:R.uniqueScenarioTitle('新剧本',patches),year:'',intro:'',objectiveText:'',mode:'full',
      ...(previous.map?{map:previous.map}:{}),bases:[...previous.bases],target:previous.target,
      names:['势力一','势力二'],locals:[],rulers:['',''],hold:1,
      governors:[],free:[],troops:['',''],units:{},defenders:[]};
     x.roster=[];x.stationed={};x.unaffiliated={};x.districts={};x.guards={};x.deployment={};
     for(const c of Object.values(x.cities)){c.cash=0;c.grain=0;c.pop=0;c.pros=0;c.res=0;c.gear=[0,0,0];}
    }
    patches[n]={$base:source,$grainUnits:'total',...(patches[selected]?.mapVersion?{mapVersion:patches[selected].mapVersion}:{}),...(R.diff(R.base(source),x)||{})};selected=n;api.changed();api.selectScenario?.(n,R.modeFor(n,patches[n])==='full');render(el,api);return;
   }
   if(act==='faction-add'){const n=factionDraft.trim();if(!n||factions.includes(n)){root.alert('请输入不重复的势力名称。');return;}factionDraft='';change(x=>{x.scenario.locals??=[];x.scenario.locals.push(n);x.scenario.rulers??=[];while(x.scenario.rulers.length<factions.length)x.scenario.rulers.push('');x.scenario.rulers.push('');});return;}
   if(act==='faction-remove'){
    const i=+id;if(i<2)return;
    change(x=>{
     x.scenario.locals.splice(i-2,1);x.scenario.rulers?.splice(i,1);
     const remap=n=>n===i?-1:n>i?n-1:n;
     for(const d of Object.values(x.districts)){d[0]=remap(d[0]);if(d[0]<0)d[1]='代理太守';}
     for(const [n,a] of Object.entries(x.stationed)){const side=remap(a[0]);if(side<0){x.unaffiliated[n]=a[1];delete x.stationed[n];}else a[0]=side;}
     for(const [n,a] of assigned)if(a.side===i&&!x.stationed[n]&&!x.roster.some(r=>r[0]===n)){clearPerson(x,n);x.unaffiliated[n]=a.home;}
    });return;
   }
   if(act==='officer-add'){if(!officerDrafts.length)return;const people=officerDrafts.slice(),home=officerHome||s.bases[0];officerDrafts=[];officerSide=officerSearch='';change(x=>{for(const n of people)x.unaffiliated[n]=home;});return;}
   if(act==='officer-remove'){
    if(rulers.includes(id)||names.some(n=>gov(n)===id)){root.alert('请先解除君主或太守任命。');return;}
    checked.delete(id);change(x=>clearPerson(x,id));return;
   }
   if(act==='army-add'){
    if(!armyDraft||!candidates.includes(armyDraft))return;const n=armyDraft,a=assigned.get(n),side=a.side,home=a.home;armyDraft='';armyFilter='';
    change(x=>{clearPerson(x,n);x.roster.push([n,side,home,0,rules.unitCap,0]);});return;
   }
   if(act==='army-deploy'){deploymentArmy=id;render(el,api);el.querySelector('.scenario-map')?.scrollIntoView({block:'nearest'});return;}
   if(act==='deploy-close'){deploymentArmy='';render(el,api);return;}
   if(act==='deploy-auto'){change(x=>{if(x.deployment?.battle)delete x.deployment.battle[id];});return;}
   if(act==='deploy-map'){
    const rect=t.getBoundingClientRect(),w=mapData.n,h=mapData.m;
    const x=Math.max(0,Math.min(w-1,Math.floor((e.clientX-rect.left)/rect.width*w)));
    const y=Math.max(0,Math.min(h-1,Math.floor((e.clientY-rect.top)/rect.height*h))),p=y*w+x;
    if(!rules.terrain[mapData.land[p]]||mapData.sites.some(z=>z.tiles.includes(p))||
       Object.entries(v.deployment?.battle||{}).some(([n,q])=>n!==deploymentArmy&&q===p)){root.alert('请选择未被占用的可通行野外格。');return;}
    change(a=>{a.deployment??={};a.deployment.battle??={};a.deployment.battle[deploymentArmy]=p;});return;
   }
   if(act==='army-remove'){if(deploymentArmy===id)deploymentArmy='';change(x=>{const r=x.roster.find(r=>r[0]===id);if(r){const [,side,home]=r;clearPerson(x,id);x.stationed[id]=[side,home];}});}
  };
  if(!el._scenarioAnnounced){el._scenarioAnnounced=true;api.selectScenario?.(selected,R.modeFor(selected,patches[selected])==='full');}
 }
 root.renderScenarios=render;
})(globalThis);
