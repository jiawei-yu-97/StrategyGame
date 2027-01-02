(()=>{
 'use strict';
 if(location.hostname!=='127.0.0.1')return;
 const el=id=>document.getElementById(id),json=JSON.stringify,copy=structuredClone;
 const labels={officers:'武将',scenarios:'剧本',rules:'规则',domesticRules:'内政',grain:'粮草',command:'统率',strength:'武力',politics:'政治',intelligence:'智力',attack:'攻击',defense:'防御',terrain:'地形',match:'克制',pop:'人口'};
 let revision,scenarioRevision,live=[],published={},drafts={},original,past=[],future=[],last,page,scenario='hanzhong-donghan',full=true;
 const key='studio.draft.v1';
 const message=s=>el('status').textContent=s;
 const api={changed,play,async release(action,id,sha,onProgress){
  const submitted=json(api.data.scenarios[id]||{}),wasDirty=api.scenarioDirty(id);
  let state;
  try{
   const job=await request('release',{id,action,sha,revision:scenarioRevision,data:JSON.parse(submitted)});
   do{await new Promise(resolve=>setTimeout(resolve,1000));state=await request('jobs/'+encodeURIComponent(job.jobId));onProgress?.(state.message||'处理中');}while(state.status==='running');
   if(state.status!=='done')throw Error(state.message||'线上操作失败');
   return state;
  }finally{
   const latest=await request('scenarios');scenarioRevision=latest.revision;live=latest.live;published=latest.published;drafts=latest.drafts;if(latest.projectRevision)revision=latest.projectRevision;
   const unchanged=json(api.data.scenarios[id]||{})===submitted;
   if(unchanged&&action==='publish'&&json(drafts[id]||{})===submitted){original.scenarios[id]=copy(api.data.scenarios[id]||{});last=json(api.data);}
   if(unchanged&&!wasDirty&&action==='rollback'&&state?.status==='done'&&json(drafts[id]||published[id]||{})===submitted){api.data.scenarios[id]=copy(published[id]||{});original.scenarios[id]=copy(api.data.scenarios[id]);last=json(api.data);}
   sync();
  }
 },isPublished:id=>live.includes(id),scenarioDirty:id=>json(api.data.scenarios[id]||{})!==json(drafts[id]||published[id]||{}),async scenarioAction(action,id){
  try{
   let result,newBase;
   if(action==='order-up'||action==='order-down'){
    const ids=live.slice(),i=ids.indexOf(id),j=i+(action==='order-up'?-1:1);
    if(i<0||j<0||j>=ids.length)return;
    [ids[i],ids[j]]=[ids[j],ids[i]];
    result=await request('scenario/order',{ids,revision:scenarioRevision});
   }else{
    if(action==='publish'){
     if(!StudioScenarioRuntime.ids.includes(id))newBase=StudioScenarioRuntime.resolve(id,api.data.scenarios[id],'full');
     const errors=StudioScenarioRuntime.validate(StudioScenarioRuntime.resolve(id,api.data.scenarios[id]));
     if(errors.length){message('发布失败 · '+errors.join('；'));return;}
    }
    result=await request('scenario/'+({ 'save-draft':'save',publish:'publish',unpublish:'unpublish'}[action]),{id,data:api.data.scenarios[id]||{},revision:scenarioRevision});
   }
   if(newBase){StudioScenarioRuntime.registerBase(id,()=>copy(newBase));StudioScenarioRuntime.ids.push(id);}
   scenarioRevision=result.revision;live=result.live;published=result.published;drafts=result.drafts;if(result.projectRevision)revision=result.projectRevision;
   if(action==='save-draft'||action==='publish'){if(result.drafts[id])api.data.scenarios[id]=copy(result.drafts[id]);original.scenarios[id]=copy(api.data.scenarios[id]||{});last=json(api.data);sync();}
   message(action==='save-draft'?'草稿已保存':action==='unpublish'?'剧本已下架':action.startsWith('order-')?'顺序已更新':'剧本已发布');
  }catch(e){message(e.message);alert(e.message)}
 },selectScenario(id,mode){
  scenario=id;full=mode;
  el('target').textContent='试玩 · '+StudioScenarioRuntime.resolve(id,api.data.scenarios[id]).scenario.title+' / '+(mode?'完全版':'战斗版')
 }};
 function diff(a,b,path=[],out=[]){
  if(a===b)return out;
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
   for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[k],b[k],path.concat(labels[k]||k),out)
  }else out.push(path.join(' / ')+'　'+(json(a)??'未设置')+' → '+(json(b)??'移除'));
  return out
 }
 async function request(action,body){
  const res=await fetch('/api/'+action,body?{method:'POST',headers:{'Content-Type':'application/json'},body:json(body)}:{});
  const result=await res.json();if(!res.ok)throw Error(result.error);return result
 }
 function sync(){
  const count=diff(original,api.data).length;
  el('draftCount').hidden=false;
  el('draftCount').textContent='未保存 '+count;
  el('undo').disabled=!past.length;el('redo').disabled=!future.length;
  el('write').disabled=!count;el('save').disabled=page==='scenarios'?false:!count;
  message(count?count+' 项改动 · 草稿已保存在本机浏览器':'与项目文件一致');
  if(count)localStorage.setItem(key,json({revision,data:api.data}));else localStorage.removeItem(key);
  if(!api.data.scenarios[scenario]&&!StudioScenarioRuntime.ids.includes(scenario))scenario='hanzhong-donghan';
  api.selectScenario(scenario,StudioScenarioRuntime.modeFor(scenario,api.data.scenarios[scenario])==='full')
 }
 function changed(){
  api.data.rules.terrain.城寨=api.data.rules.terrain.城池;api.data.rules.terrain.戈壁=api.data.rules.terrain.草地;
  const next=json(api.data);if(next===last)return;
  past.push(last);if(past.length>80)past.shift();future=[];last=next;sync()
 }
 function linkMap(frame){
  const win=frame.contentWindow,doc=frame.contentDocument;
  const hint=doc.getElementById('siteHint'),links=doc.createElement('div');
  if(!hint)return;
  hint.after(links);
  let matches=[];
  win.addEventListener('site-selected',event=>{
   const name=event.detail;links.replaceChildren();matches=[];
   if(!name)return;
   const rt=StudioScenarioRuntime;
   for(const {id} of rt.allCatalog(api.data.scenarios)){
    const v=rt.resolve(id,api.data.scenarios[id]);
    if(![v.scenario.target,...v.scenario.bases].includes(name)&&
     ![v.cities,v.districts,v.guards].some(table=>Object.hasOwn(table,name))&&
     !v.roster.some(row=>row[2]===name))continue;
    const b=doc.createElement('button');b.textContent=v.scenario.title;
    b.onclick=()=>{
     show('scenarios');
     for(const [selector,value] of [['[data-action="scenario"]',id],['[data-filter="city"]',name]]){
      const field=document.querySelector(selector);
      field.value=value;field.dispatchEvent(new Event('change',{bubbles:true}))
     }
     document.querySelector('[data-section="cities"]').scrollIntoView({block:'start'})
    };
    matches.push(b.textContent);links.append(b)
   }
   if(matches.length)links.prepend('关联剧本 ')
  });
  for(const id of ['deleteSite','moveSite'])doc.getElementById(id).addEventListener('click',e=>{
   if(matches.length&&!confirm('这些剧本引用了该城关：'+matches.join('、')+'。重新编译地图前请检查关联配置。继续操作？'))e.stopImmediatePropagation()
  },true)
 }
 function show(tab){
  const embedded=['colors','map','qin'].includes(tab);
  if(page!==tab)document.documentElement?.scrollTo(0,0);
  page=tab;history.replaceState(null,'','?tab='+tab);
  document.querySelectorAll('[data-page]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.page===(tab==='qin'?'map':tab))));
  el('mapNavigation').hidden=!['map','qin'].includes(tab);
  document.querySelectorAll('[data-map-page]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.mapPage===tab)));
  el('actions').style.visibility=(embedded||tab==='guide')?'hidden':'visible';
  el('actions').inert=embedded||tab==='guide';
  el('target').hidden=embedded;
  const panel=el('panel');panel.firstElementChild?.dispose?.();panel.replaceChildren();sync();
  if(embedded){
   message(tab==='map'?'全国地图 · 使用地图面板保存主图。':tab==='qin'?
    '秦川旧图 · 使用地图面板保存旧图。':'势力颜色 · 使用面板中的保存功能。');
   for(const f of document.querySelectorAll('body > iframe'))f.hidden=true;
   let frame=el('frame-'+tab);
   if(!frame){
    frame=document.createElement('iframe');frame.id='frame-'+tab;
    if(tab==='qin')frame.onload=()=>linkMap(frame);
    frame.src=tab==='map'?'asia.html?embedded=1':
     tab==='qin'?'editor.html?map=qinchuan&tab=map&embedded=1':'editor.html?tab=colors&embedded=1';
    document.body.append(frame)
   }
   frame.hidden=false;panel.hidden=true;return
  }
  panel.hidden=false;
  for(const f of document.querySelectorAll('body > iframe'))f.hidden=true;
  const root=document.createElement('div');panel.append(root);
  if(tab==='guide'){
   message('编辑器指南 · 搜索并查看剧本开发流程。');
   root.innerHTML='<div class="guide-search"><label>搜索指南 <input type="search" placeholder="地图、发布、回退…"></label><div class="guide-results"></div></div>'+EditorGuide.html();
   const input=root.querySelector('input'),results=root.querySelector('.guide-results');
   input.oninput=()=>{const q=input.value.trim();results.replaceChildren();if(!q)return;for(const [id,title,content] of EditorGuide.entries){const text=document.createElement('div');text.innerHTML=content;if((title+text.textContent).includes(q)){const a=document.createElement('a');a.href='#'+id;a.textContent=title;results.append(a)}}if(!results.childElementCount)results.textContent='未找到匹配项'};
   return
  }
  ({officers:renderOfficers,rules:renderRules,scenarios:renderScenarios})[tab](root,api)
 }
 function step(from,to){
  if(!from.length)return;to.push(last);last=from.pop();api.data=JSON.parse(last);show(page)
 }
 async function play(){
  const win=window.open('about:blank','_blank');
  try{
   const {id}=await request('preview',{revision,data:api.data,scenario});
   const url='battle.html?studio='+id+'&scenario='+encodeURIComponent(scenario)+(full?'&full':'');
   if(win)win.location.replace(url);else message('请允许本地编辑器打开试玩窗口')
  }catch(e){win?.close();message(e.message)}
 }
 function downloadDraft(raw,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 function recovery(){
  const box=el('draftRecovery');box.replaceChildren();
  const keys=Object.keys(localStorage).filter(k=>k.startsWith(key+'.previous.'));
  if(!keys.length){box.hidden=true;return}
  box.hidden=false;
  const text=document.createElement('p');text.textContent='发现与当前项目版本不匹配的旧草稿。请先导出备份，再用对应版本打开。';box.append(text);
  keys.forEach((k,i)=>{
   const b=document.createElement('button');b.type='button';b.textContent='导出旧草稿 '+(i+1);
   b.title=k.slice((key+'.previous.').length, (key+'.previous.').length+10);
   b.onclick=()=>downloadDraft(localStorage.getItem(k),'山河志-旧草稿-'+(i+1)+'.json');box.append(b)
  })
 }
 function shortcut(e){
  if(el('changes').open)return;
  if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing)return;
  const k=e.key.toLowerCase(),editable=e.target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if(['map','qin','colors'].includes(page))return;
  if(k==='s'){e.preventDefault();el('save').click();return}
  if(k==='f'){
   const selector=page==='officers'?'.oe-search':page==='scenarios'?'[data-action="rosterSearch"]':page==='rules'?'.sr-search':null;
   const search=selector&&document.querySelector(selector);
   if(search){e.preventDefault();search.focus();search.select()}return
  }
  if(editable)return;
  if(k==='z'||k==='y'){
   e.preventDefault();if(k==='y'||e.shiftKey)step(future,past);else step(past,future)
  }
 }
 async function init(){
  const state=await request('state');revision=state.revision;original=state.data;
  const scenarioState=await request('scenarios');scenarioRevision=scenarioState.revision;live=scenarioState.live;published=scenarioState.published;drafts=scenarioState.drafts;
  original.scenarios={...original.scenarios,...published,...scenarioState.drafts};
  api.portraitNames=state.portraitNames||[];
  const draft=JSON.parse(localStorage.getItem(key)||'null');
  if(draft&&draft.revision!==revision){
   let oldKey=key+'.previous.'+draft.revision, n=1;
   while(localStorage.getItem(oldKey)&&localStorage.getItem(oldKey)!==json(draft))oldKey=key+'.previous.'+draft.revision+'.'+n++;
   localStorage.setItem(oldKey,json(draft))
  }
  recovery();
  api.data=draft?.revision===revision?draft.data:copy(original);
  last=json(api.data);
  document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>show(b.dataset.page));
  document.querySelectorAll('[data-map-page]').forEach(b=>b.onclick=()=>show(b.dataset.mapPage));
  el('undo').onclick=()=>step(past,future);el('redo').onclick=()=>step(future,past);
  el('play').onclick=play;
  el('export').onclick=()=>downloadDraft(json({revision,data:api.data}),'山河志-草稿.json');
  el('import').onclick=()=>el('file').click();
  el('file').onchange=async()=>{
   const file=el('file').files[0];if(!file)return;
   try{
    const draft=JSON.parse(await file.text());
    if(draft.revision!==revision)throw Error('草稿与当前项目版本不同，请用匹配的项目版本打开');
    await request('preview',draft);
    api.data=draft.data;changed();show(page);el('changes').close()
   }catch(e){alert(e.message)}finally{el('file').value=''}
  };
  el('save').onclick=()=>{if(page==='scenarios'){api.scenarioAction('save-draft',scenario).then(()=>show(page));return;}el('review').click()};
  el('review').onclick=()=>{
   el('changes').querySelector('pre').textContent=diff(original,api.data).join('\n')||'没有待保存的修改';
   if(!el('changes').open)el('changes').showModal()
  };
  el('draftCount').onclick=el('review').onclick;
  document.addEventListener('keydown',shortcut);
  el('discard').onclick=()=>{
   if(confirm('放弃所有未保存的武将、规则和剧本修改？')){localStorage.removeItem(key);location.reload()}
  };
  el('write').onclick=async()=>{
   el('write').disabled=true;
   try{const result=await request('save',{revision,data:api.data});revision=result.revision;
    for(const k of Object.keys(original))if(k!=='scenarios')original[k]=copy(api.data[k]);
    const state=await request('scenarios');scenarioRevision=state.revision;live=state.live;published=state.published;drafts=state.drafts;
    el('changes').close();sync();message('项目数据已保存');}
   catch(e){el('changes').close();message(e.message);el('write').disabled=false}
  };
  const t=new URLSearchParams(location.search).get('tab');
  show(['map','qin','colors','rules','scenarios','guide'].includes(t)?t:'officers')
 }
 init().catch(e=>message('启动失败 · '+e.message))
})();
