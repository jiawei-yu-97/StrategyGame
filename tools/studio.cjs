// Local file editor. Only fixed project data paths are writable.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {randomUUID,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'), port=Number(process.env.STUDIO_PORT||8792);
const host='127.0.0.1:'+port, base='http://'+host;
const files=['officers.js','game-data.js','grain.js'];
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const scenarioFiles=()=>{const dir=path.join(root,'scenarios');return fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>f.endsWith('.js')).sort().map(f=>'scenarios/'+f):[]};
const source=()=>Object.fromEntries([...files,...scenarioFiles()].map(f=>[f,read(f)]));
const revision=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');
const json=JSON.stringify, same=(a,b)=>json(a)===json(b);
const previews=new Map();
function check(ok,msg){if(!ok)throw Error(msg)}
function inspect(src){
 const context=vm.createContext({});
 const run=code=>vm.runInContext(code,context,{timeout:3000});
 for(const f of Object.keys(src).filter(f=>f.startsWith('scenarios/')&&!f.endsWith('/load.js')).sort())run(src[f]);
 for(const f of files)run(src[f]);
 run(read('maps/qinchuan-10km-v2.js'));
 for(const f of ['asia-grid.js','asia-strategic.js','asia-map-crop.js','maps/asia-hanzhong.js'])run(read(f));
 run('globalThis.HanzhongMap=globalThis.AsiaV03Map');
 for(const f of ['officer-history.js','officer-history-sources.js','hanzhong-roster.js','hanzhong-v2.js','hanzhong-v2-studio.js'])run(read(f));
 return {data:run('({officers,rules,domesticRules,grain:Grain.config,scenarios:studioScenarios})'),run}
}
function numeric(a,b,k){
 if(typeof b==='number'){
  const signed=/^内政\.draftProsperityPoints\.\d+\.1$/.test(k)||/^内政\.civilGrainEffects\.\d+\.2$/.test(k);
  check(Number.isFinite(a)&&a>=(signed?-1e9:0)&&a<=1e9,k+' 数值无效');return
 }
 check(a&&typeof a==='object'&&Array.isArray(a)===Array.isArray(b)&&same(Object.keys(a),Object.keys(b)),k+' 结构不符');
 for(const key of Object.keys(b))numeric(a[key],b[key],k+'.'+key)
}
// Replace only the changed fields in a numeric JS data table. Keep comments
// and formatting of every untouched field. Re-evaluation below checks the result.
function updateTable(text,variable,before,after){
 const start=text.indexOf('const '+variable+'={');
 check(start>=0,'无法定位 '+variable);
 for(const [key,value] of Object.entries(after)){
  if(same(value,before[key]))continue;
  const begin=text.indexOf('{',start)+1;
  let depth=0,field=-1,i=begin;
  for(;i<text.length;i++){
   const c=text[i];
   if(text.startsWith('//',i)){i=text.indexOf('\n',i);if(i<0)break;continue}
   if(!depth&&field<0&&text.startsWith(key+':',i)&&!/[\w$]/.test(text[i-1])){
    field=i+key.length+1;i=field-1;continue
   }
   if(!depth&&(c===','||c==='}')){
    if(field>=0||c==='}')break
   }
   if(c==='['||c==='{')depth++;
   if(c===']'||c==='}')depth--
  }
  check(field>=0&&i>field,'无法更新 '+key);
  text=text.slice(0,field)+json(value)+text.slice(i)
 }
 return text
}
function compile(src,d){
 const {data:old,run}=inspect(src);
 const types=run('aptitudeTypes.filter(Boolean)');
 const out={...src};
 for(const n of Object.keys(old.officers))check(Object.hasOwn(d.officers,n),'不能移除已有武将');
 for(const [n,o] of Object.entries(d.officers)){
  if(same(o,old.officers[n]))continue;
  check(o.aptitude&&Object.keys(o.aptitude).length===types.length&&types.every(t=>typeof o.aptitude[t]==='string'&&Object.hasOwn(old.rules.aptitude,o.aptitude[t])),n+' 兵种适性无效');
  check(/^[\p{L}\p{N}·_-]{1,30}$/u.test(n)&&typeof o.faction==='string'&&!/[<>&]/.test(o.faction),'武将姓名或势力无效');
  for(const k of ['command','strength','intelligence','politics'])check(Number.isInteger(o[k])&&o[k]>=0&&o[k]<=100,n+' 能力须为 0 至 100 的整数')
 }
 if(!same(old.officers,d.officers)){
  const text=src['officers.js'], newline=text.includes('\r\n')?'\r\n':'\n';
  const lines=new Map(text.split(/\r?\n/).filter(s=>s.startsWith('"')).map(s=>[s.split('"')[1],s.replace(/,\s*$/,'')]));
  const rows=Object.entries(d.officers).map(([n,o])=>same(o,old.officers[n])&&lines.has(n)?lines.get(n):json(n)+':'+json(o)).join(','+newline);
  out['officers.js']=text.replace(/const officers=\{[\s\S]*?\n\};/,()=> 'const officers={'+newline+rows+newline+'};')
 }
 let game=src['game-data.js'];
 if(!same(d.rules,old.rules)){
  d.rules.terrain.城寨=d.rules.terrain.城池;d.rules.terrain.戈壁=d.rules.terrain.草地;d.rules.terrain.水域=d.rules.terrain.平原;
  const r=structuredClone(d.rules),ref=structuredClone(old.rules);
  delete r.terrain.城寨;delete ref.terrain.城寨;delete r.terrain.戈壁;delete ref.terrain.戈壁;delete r.terrain.水域;delete ref.terrain.水域;
  for(const [t,tile] of Object.entries(r.terrain)){
   if(tile[3])for(const [k,v] of Object.entries(tile[3]))check(/^[012]$/.test(k)&&Number.isFinite(v)&&v>0,'分兵种防御无效');
   check(tile[0].every(x=>Number.isInteger(x)&&x>0)&&tile[1]>0&&tile.length<=4,'地形消耗或防御无效');
   ref.terrain[t]=ref.terrain[t].slice(0,3);
   if(tile[3])ref.terrain[t].push(tile[3])
  }
  numeric(r,ref,'规则');
  check(r.commandRate<.02,'统帅每点加成须小于 0.02');
  check(r.guardRate<=1,'亲兵贡献比例须为 0 至 1');
  check(r.intelligence.scale>0&&r.intelligence.neutral<=100&&r.intelligence.amplitude<=1,'智力参数无效');
  const formula=run('CombatFormula');
  for(const i of [0,100]){
   for(const tile of Object.values(r.terrain)){
    const defenses=[tile[1],...Object.values(tile[3]||{})];
    for(const base of defenses)check(formula.modifier(r,base,i).value>0,'智力修正后的地形防御须为正');
    for(const base of tile[2])check(base===0||formula.modifier(r,base,i).value>0,'智力修正后的地形攻击须为正');
   }
   for(const base of r.match.flat()){
    check(base===0||formula.modifier(r,base,i).value>0,'智力修正后的兵种攻击须为正');
    check(1+r.intelligence.defenseWeight*Math.abs(base-1)*formula.intelligence(r,i)>0,'智力修正后的兵种防御须为正');
   }
  }
  check(Object.values(r.aptitude).every(x=>x>0),'兵种适性倍率须为正');
  check([r.troopReference,r.unitCap,r.crit.span,...r.defense,...r.move].every(x=>x>0),'兵力基准、上限、暴击跨度、防御和移动力须为正');
  delete old.rules.terrain.城寨;delete old.rules.terrain.戈壁;delete old.rules.terrain.水域;
  game=updateTable(game,'rules',old.rules,r)
 }
 if(!same(d.scenarios,old.scenarios)){
  const ids=run('globalThis.scenarioIds').slice();
  for(const id of Object.keys(d.scenarios))if(!ids.includes(id))ids.push(id);
  out['scenarios/catalog.js']='globalThis.scenarioIds = '+json(ids)+';\n';
  for(const [id,patch] of Object.entries(d.scenarios)){
   check(/^[a-z0-9_-]{1,80}$/.test(id),'剧本 ID 无效');
   const name='scenarios/'+id+'.js';out[name]=setScenarioPatch(out[name]||'',id,patch)
  }
 }
 if(!same(d.domesticRules,old.domesticRules)){
  numeric(d.domesticRules,old.domesticRules,'内政');
  const effects=d.domesticRules.civilGrainEffects;
  check(effects.at(-1)[0]===0&&effects.every(([threshold],i)=>i===0||threshold<effects[i-1][0]),'民粮影响阈值须严格递减且末项为零');
  game=updateTable(game,'domesticRules',old.domesticRules,d.domesticRules)
 }
 out['game-data.js']=game;
 if(!same(d.grain,old.grain)){
  numeric(d.grain,old.grain,'粮草');
  check(d.grain.price>0&&d.grain.capacity>0,'粮价与容量须为正');
  check(d.grain.civilLoss<=1&&d.grain.grainTax<=40,'民粮损耗率或征粮率无效');
  check(d.grain.priceCurve.every(([turns,price],i,a)=>price>0&&(i===0||turns>a[i-1][0])),'粮价曲线的储粮回合须递增，价格须为正');
  out['grain.js']=updateTable(src['grain.js'],'config',old.grain,d.grain)
 }
 const next=inspect(out);
 for(const k of Object.keys(old)){
  const actual=next.data[k], expected=d[k];
  const equal=k==='scenarios'?same(Object.keys(actual).sort(),Object.keys(expected).sort())&&Object.keys(expected).every(id=>same(actual[id],expected[id])):same(actual,expected);
  check(equal,k+' 写入校验失败')
 }
 next.run(`for(const [id,patch] of Object.entries(studioScenarios)){
   const value=StudioScenarioRuntime.resolve(id,patch);
   const errors=StudioScenarioRuntime.validate(value);
   if(errors.length)throw Error(errors.join('、'))
 }`);
 return out
}
function setScenarioPatch(text,id,patch){
 const marker='// STUDIO PUBLISHED PATCH', i=text.indexOf(marker);
 if(i>=0)text=text.slice(0,i).trimEnd()+'\n';
 return text+'\n'+marker+'\n(globalThis.studioScenarios ||= {})['+json(id)+'] = '+json(patch)+';\n'
}
function commit(entries){
 const dir=path.join(root,'.studio-backups',new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,6));
 const pending=[];
 try{
  for(const [name,data] of entries){
   const dest=path.join(root,name),backup=path.join(dir,name),tmp=dest+'.'+randomUUID()+'.tmp';
   fs.mkdirSync(path.dirname(backup),{recursive:true});
   fs.mkdirSync(path.dirname(dest),{recursive:true});
   if(fs.existsSync(dest))fs.copyFileSync(dest,backup);
   pending.push({dest,tmp,backup});fs.writeFileSync(tmp,data)
  }
  for(const item of pending){fs.renameSync(item.tmp,item.dest);item.done=true}
 }catch(e){
  for(const {dest,tmp,backup,done} of pending){
   if(done){if(fs.existsSync(backup))fs.copyFileSync(backup,dest);else fs.unlinkSync(dest)}
   if(fs.existsSync(tmp))fs.unlinkSync(tmp)
  }
  throw e
 }
}
const mapRenderer=()=>require('./studio-map-render.cjs');
function releaseWorker(method,args,progress=()=>{}){
 return new Promise((resolve,reject)=>{
  const {Worker}=require('node:worker_threads');
  const worker=new Worker(`const {parentPort,workerData}=require('node:worker_threads');
   (async()=>{try{const mod=require(workerData.file);const result=await mod[workerData.method](...workerData.args,...(workerData.method==='release'?[message=>parentPort.postMessage({message})]:[]));parentPort.postMessage({result})}catch(e){parentPort.postMessage({error:e.message||String(e)})}})()`,
   {eval:true,workerData:{file:path.join(__dirname,'studio-release.cjs'),method,args}});
  let settled=false;
  worker.on('message',m=>{if(Object.hasOwn(m,'message'))progress(m.message);else{settled=true;m.error?reject(Error(m.error)):resolve(m.result)}});
  worker.on('error',reject);worker.on('exit',code=>{if(!settled)reject(Error('发布工作线程退出：'+code))})
 })
}
async function checkMapVersion(patch,id,src){
 const version=patch?.mapVersion;
 if(version===undefined||version===null||version==='')return;
 check(typeof version==='string'&&/^[a-f0-9]{16}$/.test(version),'地图版本无效');
 const {run}=inspect(src);
 run('globalThis.__mapVersionCheck = '+JSON.stringify({id,patch}));
 check(run("['full','battle'].every(mode=>StudioScenarioRuntime.resolve(__mapVersionCheck.id,__mapVersionCheck.patch,mode).scenario.map==='hanzhong-donghan')"),'地图版本仅适用于东亚 V2 汉中剧本');
 await mapRenderer().verify(root,version)
}
const scenarioStore=require('./studio-scenarios-store.cjs')({root,read,source,inspect,revision,commit,setScenarioPatch,check,checkMapVersion});
const jobs=new Map();let activeJob=null;
function startJob(work){
 check(!activeJob,'已有任务正在运行，请等待完成');
 const id=randomUUID(),job={status:'running',message:'准备中',result:null};
 jobs.set(id,job);activeJob=id;
 if(jobs.size>50)for(const [key,value] of jobs)if(key!==id&&value.status!=='running'){jobs.delete(key);break}
 setImmediate(async()=>{
  try{job.result=await work(message=>{job.message=String(message)});job.status='done';job.message='完成'}
  catch(e){job.status='error';job.message=e.message||String(e)}
  finally{activeJob=null}
 });
 return {jobId:id}
}
const types={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2',ttf:'font/ttf',json:'application/json',map:'application/octet-stream'};
const server=require('node:http').createServer(async(req,res)=>{
 const send=(data,type='application/json',status=200)=>{
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});
  res.end(type==='application/json'&&!Buffer.isBuffer(data)?json(data):data)
 };
 try{
  // Canonicalize only public entry pages. API requests still require the
  // exact 127.0.0.1 Host and Origin checks below.
  if(req.method==='GET'&&req.headers.host==='localhost:'+port){
   const entry=new URL(req.url,base);
   if(['/','/studio.html','/editor.html','/asia.html','/index.html'].includes(entry.pathname)){
    res.writeHead(302,{'Location':base+entry.pathname+entry.search,'Cache-Control':'no-store'});
    return res.end()
   }
  }
  check(req.headers.host===host,'请从本地地址打开');
  const url=new URL(req.url,base),p=decodeURIComponent(url.pathname);
  if(req.method==='POST'){
   check(req.headers.origin===base&&req.headers['content-type']==='application/json','仅允许本地编辑器写入');
   let body='';req.setEncoding('utf8');
   const limit=p==='/api/maps/render'?50000000:5000000;
   for await(const chunk of req){body+=chunk;check(body.length<limit,'数据过大')}
   const payload=JSON.parse(body,(k,v)=>{
    check(!['__proto__','constructor','prototype'].includes(k),'非法字段');
    if(typeof v==='string')check(!/[<>]/.test(v),'文字中不能包含尖括号');
    return v
   });
   check(!activeJob,'已有任务正在运行，请等待完成');
   if(p==='/api/maps/render'){
    check(payload.source&&typeof payload.source==='object'&&!Array.isArray(payload.source),'地图存档无效');
    return send(startJob(progress=>mapRenderer().render(root,payload.source,progress)))
   }
   if(p==='/api/release'){
    const {id,action,sha,revision:rev,data}=payload;
    check(typeof id==='string'&&/^[a-z0-9_-]{1,80}$/.test(id),'剧本 ID 无效');
    check(['publish','unpublish','rollback'].includes(action),'发布操作无效');
    if(action==='rollback')check(typeof sha==='string'&&/^[a-f0-9]{40}$/.test(sha),'版本无效');
    return send(startJob(async progress=>{
     if(action!=='rollback'){
      progress('保存本地剧本');
      await scenarioStore.write('/api/scenario/'+action,{id,revision:rev,data})
     }
     try{return await releaseWorker('release',[root,{id,action,sha}],progress)}
     catch(e){throw Error((action==='rollback'?'回退失败：':'本地更改已保存，发布失败：')+(e.message||String(e)))}
    }))
   }
   if(p.startsWith('/api/scenario/'))return send(await scenarioStore.write(p,payload));
   const src=source();
   if(p==='/api/portrait'){
    const {name,small,full}=payload;
    check(Object.hasOwn(inspect(src).data.officers,name)&&/^[\p{L}\p{N}·_-]+$/u.test(name),'请先保存武将');
    const jpeg=x=>{check(/^data:image\/jpeg;base64,\/9j\//.test(x),'仅接受 JPEG');return Buffer.from(x.split(',')[1],'base64')};
    commit([['assets/portraits/'+name+'.jpg',jpeg(small)],['assets/portraits/full/'+name+'.jpg',jpeg(full)]]);
    return send({ok:true})
   }
   check(payload.revision===revision(src),'数据文件已改变，请导出草稿后刷新');
   let data=payload.data;
   if(p==='/api/preview'&&typeof payload.scenario==='string'){
    const id=payload.scenario;
    check(/^[a-z0-9_-]{1,80}$/.test(id),'剧本 ID 无效');
    const patches={...inspect(src).data.scenarios};
    if(Object.hasOwn(data.scenarios,id)){await checkMapVersion(data.scenarios[id],id,src);patches[id]=data.scenarios[id]}
    data={...data,scenarios:patches}
   }
   const out=compile(src,data);
   if(p==='/api/preview'){
    const id=randomUUID();previews.set(id,out);
    if(previews.size>12)previews.delete(previews.keys().next().value);
    return send({id})
   }
   check(p==='/api/save','未知操作');
   commit(files.filter(f=>src[f]!==out[f]).map(f=>[f,out[f]]));
   return send({revision:revision(source())})
  }
  check(req.method==='GET','请求无效');
  if(p==='/api/maps')return send({versions:await mapRenderer().list(root)});
  if(p.startsWith('/api/jobs/')){const id=p.slice('/api/jobs/'.length);check(jobs.has(id),'任务不存在');return send(jobs.get(id))}
  if(p.startsWith('/api/releases/')){const id=p.slice('/api/releases/'.length);check(/^[a-z0-9_-]{1,80}$/.test(id),'剧本 ID 无效');return send({history:await releaseWorker('history',[root,id])})}
  if(p==='/api/scenarios')return send(scenarioStore.state());
  if(p==='/api/state'){
   const src=source(),dir=path.join(root,'assets','portraits');
   const portraitNames=fs.existsSync(dir)?fs.readdirSync(dir).filter(f=>f.endsWith('.jpg')).map(f=>f.slice(0,-4)):[];
   return send({revision:revision(src),data:inspect(src).data,portraitNames})
  }
  const file=p==='/'?'studio.html':p.slice(1),ext=file.split('.').pop();
  check(!file.includes('\\')&&!file.includes(':')&&!file.split('/').some(s=>s.startsWith('.'))&&Object.hasOwn(types,ext)&&(!file.includes('/')||/^(maps|assets|fonts|scenarios)\//.test(file)),'文件未开放');
  const token=url.searchParams.get('studio');
  if(token){
   check(previews.has(token),'试玩已过期，请重新启动');
   if(Object.hasOwn(previews.get(token),file))return send(previews.get(token)[file],types.js);
   if(file==='battle.html')return send(read(file).replace(/src="((?:(?:officers|game-data|grain)\.js)[^"]*)"/g,(_,s)=>'src="'+s.split('?')[0]+'?studio='+token+'"'),types.html)
  }
  fs.readFile(path.join(root,file),(err,b)=>err?send({error:'文件不存在'},'application/json',404):send(b,types[ext]))
 }catch(e){send({error:e.message},'application/json',400)}
});
if(require.main===module){
 const open=()=>{
  const url=base+'/studio.html';
  console.log('山河志 · 本地编辑器 '+url);
  if(process.argv.includes('--open')&&process.platform==='win32')
   require('node:child_process').execFile('rundll32.exe',['url.dll,FileProtocolHandler',url])
 };
 server.on('error',e=>{if(e.code==='EADDRINUSE'&&process.argv.includes('--open'))open();else throw e});
 server.listen(port,'127.0.0.1',open)
}
module.exports={compile,source,inspect,server};
