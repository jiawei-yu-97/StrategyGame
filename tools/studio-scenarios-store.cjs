const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
module.exports=({root,source,inspect,revision,commit,setScenarioPatch,check,checkMapVersion})=>{
 const draftDir=path.join(root,'.studio-drafts');
 const draftFiles=()=>fs.existsSync(draftDir)?fs.readdirSync(draftDir).filter(f=>/^[a-z0-9_-]+\.json$/.test(f)).sort():[];
 const snapshot=()=>{
  const src=source(),drafts={};
  for(const f of draftFiles())drafts[f.slice(0,-5)]=JSON.parse(fs.readFileSync(path.join(draftDir,f),'utf8'));
  const ctx=vm.createContext({});
  for(const f of Object.keys(src).filter(f=>f.startsWith('scenarios/')&&!f.endsWith('/load.js')).sort())vm.runInContext(src[f],ctx,{timeout:3000});
  const published=JSON.parse(JSON.stringify(ctx.studioScenarios||{})),live=Array.from(ctx.liveScenarios||[]),ids=Array.from(ctx.scenarioIds||[]);
  return {src,drafts,published,live,ids,revision:revision({src,drafts})}
 };
 const result=s=>({revision:s.revision,projectRevision:revision(s.src),drafts:s.drafts,published:s.published,live:s.live});
 const state=()=>result(snapshot());
 const write=async(route,p)=>{
  const s=snapshot();check(p.revision===s.revision,'剧本数据已改变，请导出草稿后刷新');
  const entries=[];
  if(route==='/api/scenario/order'){
   check(Array.isArray(p.ids)&&p.ids.length===s.live.length&&new Set(p.ids).size===p.ids.length&&p.ids.every(id=>s.live.includes(id)),'上架顺序无效');
   entries.push(['scenarios/live.js','globalThis.liveScenarios = '+JSON.stringify(p.ids)+';\n']);
  }else{
   const id=p.id;check(typeof id==='string'&&/^[a-z0-9_-]{1,80}$/.test(id)&&!['catalog','live','load','__proto__','constructor','prototype','hanzhong'].includes(id),'未知剧本');
   if(route==='/api/scenario/save'||route==='/api/scenario/publish'){
    check(p.data&&typeof p.data==='object'&&!Array.isArray(p.data),'剧本草稿无效');
    await checkMapVersion(p.data,id,s.src);
    if(typeof p.data.scenario?.title==='string')p.data.scenario.title=p.data.scenario.title.trim();
    const {run:validateRun}=inspect(s.src);
    validateRun('globalThis.__catalogPatches = '+JSON.stringify({...s.published,...s.drafts,[id]:p.data}));
    const catalogErrors=validateRun('StudioScenarioRuntime.validateCatalog(__catalogPatches)');
    check(!catalogErrors.length,catalogErrors.join('、'));
    validateRun('globalThis.__catalogPatches = '+JSON.stringify({...s.published,[id]:p.data}));
    const publishedErrors=validateRun('StudioScenarioRuntime.validateCatalog(__catalogPatches)');
    check(!publishedErrors.length,publishedErrors.join('、'));
    entries.push(['.studio-drafts/'+id+'.json',JSON.stringify(p.data,null,2)+'\n']);
    if(route==='/api/scenario/publish'){
     const {run}=inspect(s.src);
     run('globalThis.__studioValidation = '+JSON.stringify({id,patch:p.data}));
     run(`{const {id,patch}=globalThis.__studioValidation; for(const mode of ['full','battle']) {const errors=StudioScenarioRuntime.validate(StudioScenarioRuntime.resolve(id,patch,mode)); if(errors.length)throw Error(errors.join('、'))}}`);
     const name='scenarios/'+id+'.js';
     if(!s.ids.includes(id)){
      check(!Object.hasOwn(s.src,name),'剧本文件已存在，请先刷新并检查');
      const full=run("StudioScenarioRuntime.resolve(__studioValidation.id,__studioValidation.patch,'full')");
      const battle=run("StudioScenarioRuntime.resolve(__studioValidation.id,__studioValidation.patch,'battle')");
      const diff=run("StudioScenarioRuntime.diff(StudioScenarioRuntime.resolve(__studioValidation.id,__studioValidation.patch,'full'),StudioScenarioRuntime.resolve(__studioValidation.id,__studioValidation.patch,'battle'))");
      let text='(globalThis.scenarioDefinitions ||= {})['+JSON.stringify(id)+'] = '+JSON.stringify(full)+';\n';
      const rebased={$grainUnits:'total',...(p.data.mapVersion?{mapVersion:p.data.mapVersion}:{}),...(diff?{$modes:{battle:diff}}:{})};
      if(diff||rebased.mapVersion)text=setScenarioPatch(text,id,rebased);
      entries[entries.findIndex(([name])=>name==='.studio-drafts/'+id+'.json')]=['.studio-drafts/'+id+'.json',JSON.stringify(rebased,null,2)+'\n'];
      entries.push([name,text]);s.ids.push(id);
      entries.push(['scenarios/catalog.js','globalThis.scenarioIds = '+JSON.stringify(s.ids)+';\n']);
     }else entries.push([name,setScenarioPatch(s.src[name]||'',id,p.data)]);
     if(!s.live.includes(id))s.live.push(id);
     entries.push(['scenarios/live.js','globalThis.liveScenarios = '+JSON.stringify(s.live)+';\n']);
    }
   }else if(route==='/api/scenario/unpublish'){
    check(!s.live.includes(id)||s.live.length>1,'至少保留一个已发布剧本');
    entries.push(['scenarios/live.js','globalThis.liveScenarios = '+JSON.stringify(s.live.filter(x=>x!==id))+';\n']);
   }else check(false,'未知操作');
  }
  check(snapshot().revision===s.revision,'剧本数据已改变，请导出草稿后刷新');
  commit(entries);return state()
 };
 return {state,write}
};
