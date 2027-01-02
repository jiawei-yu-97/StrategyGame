const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),vm=require('node:vm'),crypto=require('node:crypto');
const SITE='https://jiawei-yu-97.github.io/StrategyGame/';
const validId=id=>{if(!/^[a-z0-9_-]{1,80}$/.test(id)||['catalog','live','load','__proto__','constructor','prototype'].includes(id))throw Error('无效剧本 ID')};
function git(dir,...args){return cp.execFileSync('git',args,{cwd:dir,encoding:'utf8',env:{...process.env,GIT_TERMINAL_PROMPT:'0'},stdio:['ignore','pipe','pipe']}).trim()}
function blob(dir,ref,file){try{return cp.execFileSync('git',['show',`${ref}:${file}`],{cwd:dir,stdio:['ignore','pipe','ignore'],maxBuffer:256*1024*1024})}catch{return null}}
function equal(a,b){return a===null?b===null:b!==null&&a.equals(b)}
function ids(text,name){const c=vm.createContext({});
vm.runInContext(text,c,{timeout:1000});
const a=c[name];
if(!Array.isArray(a)||a.some(x=>typeof x!=='string')||new Set(a).size!==a.length)throw Error('目录数据无效');
return Array.from(a)}
function insertByLocalOrder(remote,local,id){
 const result=remote.filter(x=>x!==id), index=local.indexOf(id);
 if(index<0){result.push(id);
return result}
 for(const next of local.slice(index+1)){const at=result.indexOf(next);
if(at>=0){result.splice(at,0,id);
return result}}
 for(const previous of local.slice(0,index).reverse()){const at=result.indexOf(previous);
if(at>=0){result.splice(at+1,0,id);
return result}}
 result.push(id);
return result
}
function writeIds(dir,file,name,a){fs.writeFileSync(path.join(dir,file),`globalThis.${name} = ${JSON.stringify(a)};\n`)}
function remote(root){const url=git(root,'config','--get','remote.origin.url');
if(!/^git@github\.com:[\w.-]+\/[\w.-]+(?:\.git)?$/.test(url))throw Error('origin 必须使用 GitHub SSH 地址');
return url}
function clone(root){const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-release-'));
try{git(tmp,'clone','--quiet','--single-branch','--branch','main','--reference-if-able',root,'--dissociate','--',remote(root),'repo');
return {tmp,dir:path.join(tmp,'repo')}}catch(e){fs.rmSync(tmp,{recursive:true,force:true});
throw e}}
function statePath(root){return path.join(root,'.studio-release-state.json')}
function readState(root){try{return JSON.parse(fs.readFileSync(statePath(root),'utf8'))}catch(e){if(e.code==='ENOENT')return {};
throw e}}
function saveState(root,s){const f=statePath(root),t=f+'.tmp';
fs.writeFileSync(t,JSON.stringify(s,null,2)+'\n');
fs.renameSync(t,f)}
function localFile(root,f){try{return fs.readFileSync(path.join(root,f))}catch(e){if(e.code==='ENOENT')return null;
throw e}}
function mapVersion(content,id){const c=vm.createContext({});
vm.runInContext(content.toString(),c,{timeout:3000});
const p=c.studioScenarios?.[id];
const v=p?.mapVersion;
if(v!==undefined&&!/^[a-f0-9]{16}$/.test(v))throw Error('地图版本无效');
return v}
async function verifySite(files,progress){const deadline=Date.now()+180000;
let last='';
while(Date.now()<deadline){try{for(const [f,expected] of files){const response=await fetch(SITE+f.split('/').map(encodeURIComponent).join('/')+'?release='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(12000)});
if(!response.ok)throw Error(f+' HTTP '+response.status);
const actual=Buffer.from(await response.arrayBuffer());
if(!actual.equals(expected))throw Error(f+' 线上内容尚未更新')}return}catch(e){last=e.message;
progress('等待 Pages 更新：'+last);
await new Promise(r=>setTimeout(r,10000))}}throw Error('已推送，但线上验证超时：'+last)}
function validateRelease(dir,id,paths,progress){
  const before=new Map(paths.map(file=>[file,localFile(dir,file)]));
  progress('验证发布内容');
  for(const test of ['tools/test_data_source.cjs','tools/test_officer_source.cjs','tools/test_studio_scenarios.cjs']){
    if(fs.existsSync(path.join(dir,test)))cp.execFileSync(process.execPath,[test],{cwd:dir,stdio:'pipe',timeout:120000});
  }
  if(fs.existsSync(path.join(dir,'tools/studio.cjs'))){
    const script=`const s=require('./tools/studio.cjs'), r=s.inspect(s.source()).run;
      const id=${JSON.stringify(id)};
      for(const mode of ['full','battle']){
        const e=r('StudioScenarioRuntime.validate(StudioScenarioRuntime.resolve('+JSON.stringify(id)+',studioScenarios['+JSON.stringify(id)+'], '+JSON.stringify(mode)+'))');
        if(e.length)throw Error(e.join('、'));
      }
      const c=r('StudioScenarioRuntime.validateCatalog(studioScenarios)');
      if(c.length)throw Error(c.join('、'));`;
    try{cp.execFileSync(process.execPath,['-e',script],{cwd:dir,stdio:'pipe',timeout:120000})}
    catch(e){throw Error('远端数据无法验证该剧本及其依赖（如武将或地图），请先检查并发布所需数据：'+String(e.stderr||e.message))}
  }
  for(const file of paths){
    if(!equal(localFile(dir,file),before.get(file)))throw Error('验证过程改变了待发布文件 '+file);
  }
}
async function release(root,{id,action,sha},progress=()=>{}){
 validId(id);
if(!['publish','unpublish','rollback'].includes(action))throw Error('未知发布操作');
if(action==='rollback'&&!/^[a-f0-9]{7,40}$/.test(sha||''))throw Error('回退版本无效');
 progress('从远端 main 创建隔离工作区');
const {tmp,dir}=clone(root);
try{
  const originalLive=localFile(root,'scenarios/live.js');
const file=`scenarios/${id}.js`,head=git(dir,'rev-parse','HEAD'),state=readState(root),base=state[id]?.sha||git(root,'rev-parse','HEAD');
  const upstream=blob(dir,'HEAD',file),baseline=blob(dir,base,file)||blob(root,base,file),local=localFile(root,file);
  const remoteLive=ids(fs.readFileSync(path.join(dir,'scenarios/live.js'),'utf8'),'liveScenarios');
  const baseLiveBlob=blob(dir,base,'scenarios/live.js')||blob(root,base,'scenarios/live.js');
if(!baseLiveBlob)throw Error('无法读取发布基线，请先检查本地版本');
  const baseLive=ids(baseLiveBlob.toString(),'liveScenarios');
  if(!equal(upstream,baseline)||remoteLive.includes(id)!==baseLive.includes(id))throw Error('远端该剧本或上架状态自基线后已改变，请先同步并检查冲突');
  let content=action==='unpublish'?upstream:local,live=action==='publish';
  if(action==='rollback'){content=blob(dir,sha,file);
const historic=blob(dir,sha,'scenarios/live.js');
if(!content||!historic)throw Error('历史版本不包含该剧本');
live=ids(historic.toString(),'liveScenarios').includes(id)}
  if(!content)throw Error('本地剧本文件不存在');
  fs.writeFileSync(path.join(dir,file),content);
  const catalog=ids(fs.readFileSync(path.join(dir,'scenarios/catalog.js'),'utf8'),'scenarioIds');
if(!catalog.includes(id))catalog.push(id);
writeIds(dir,'scenarios/catalog.js','scenarioIds',catalog);
  const localOrder=originalLive?ids(originalLive.toString(),'liveScenarios'):[];
const next=live?insertByLocalOrder(remoteLive,localOrder,id):remoteLive.filter(x=>x!==id);
if(!next.length)throw Error('至少保留一个已发布剧本');
writeIds(dir,'scenarios/live.js','liveScenarios',next);
  const version=mapVersion(content,id),added=[];
if(version&&action!=='unpublish'){const battle=localFile(dir,'battle.html'),game=localFile(dir,'game-data.js');
if(!battle?.includes(Buffer.from('scenarioMapVersion'))||!game?.includes(Buffer.from('patch.mapVersion')))throw Error('远端游戏尚不支持地图版本，请先发布地图版本支持代码');
const names=['source.asia','map.js','full.webp','hanzhong.webp','manifest.json'];
if(action!=='rollback')require('./studio-map-render.cjs').verify(root,version);
for(const name of names){const rel=`maps/versions/${version}/${name}`,data=action==='rollback'?blob(dir,sha,rel):localFile(root,rel);
if(!data)throw Error('缺少地图资源 '+rel);
const localExisting=localFile(root,rel);
if(action==='rollback'&&localExisting&&!localExisting.equals(data))throw Error('本地地图版本资源冲突 '+rel);
const existing=localFile(dir,rel);
if(existing&&!existing.equals(data))throw Error('地图版本资源冲突 '+rel);
fs.mkdirSync(path.dirname(path.join(dir,rel)),{recursive:true});
fs.writeFileSync(path.join(dir,rel),data);
added.push(rel)}}
  const paths=[file,'scenarios/catalog.js','scenarios/live.js',...added];
  validateRelease(dir,id,paths,progress);
  git(dir,'add','--',...paths);
const staged=git(dir,'diff','--cached','--name-only').split(/\r?\n/).filter(Boolean);
  function syncRollback(){if(action!=='rollback')return;for(const rel of added){const data=localFile(dir,rel),old=localFile(root,rel);
if(old&&!old.equals(data))throw Error('已推送回退，但本地地图资源冲突 '+rel);
if(!old){fs.mkdirSync(path.dirname(path.join(root,rel)),{recursive:true});
fs.writeFileSync(path.join(root,rel),data)}}if(!equal(localFile(root,file),local)||!equal(localFile(root,'scenarios/live.js'),originalLive))throw Error('已推送回退，但本地数据在发布期间改变；请手动同步');
fs.writeFileSync(path.join(root,file),content);
const priorLocalLive=ids(originalLive.toString(),'liveScenarios');
const localLive=live?insertByLocalOrder(priorLocalLive,next,id):priorLocalLive.filter(x=>x!==id);
if(!localLive.length)throw Error('已推送回退，但本地至少须保留一个上架剧本');
writeIds(root,'scenarios/live.js','liveScenarios',localLive)}
if(!staged.length){syncRollback();progress('核验 Pages');
const files=paths.map(f=>[f,blob(dir,'HEAD',f)]).filter(([,b])=>b);
await verifySite(files,progress);
return {sha:head,url:SITE}};
  git(dir,'commit','-m',`发布剧本 ${id}`);
const result=git(dir,'rev-parse','HEAD');
progress('推送到 main');
git(dir,'push','origin','HEAD:refs/heads/main');
state[id]={sha:result};
saveState(root,state);
  syncRollback();
  const files=staged.map(f=>[f,blob(dir,'HEAD',f)]);
progress('核验 Pages');
await verifySite(files,progress);
return {sha:result,url:SITE};
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}}
async function history(root,id){validId(id);
const {tmp,dir}=clone(root);
try{const raw=git(dir,'log','--format=%H%x09%cI%x09%s','--',`scenarios/${id}.js`,'scenarios/live.js');
return raw?raw.split(/\r?\n/).map(line=>{const [sha,date,...subject]=line.split('\t');return {sha,date,subject:subject.join('\t')}}).filter(entry=>{const current=blob(dir,entry.sha,`scenarios/${id}.js`);if(!current)return false;const previous=blob(dir,entry.sha+'^',`scenarios/${id}.js`);if(!equal(current,previous))return true;const a=blob(dir,entry.sha,'scenarios/live.js'),b=blob(dir,entry.sha+'^','scenarios/live.js');return !!a&&!!b&&ids(a.toString(),'liveScenarios').includes(id)!==ids(b.toString(),'liveScenarios').includes(id)}):[]}finally{fs.rmSync(tmp,{recursive:true,force:true})}}
module.exports={release,history};
