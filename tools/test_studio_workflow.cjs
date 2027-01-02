// Isolated local scenario publication and browser verification. Never pushes.
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert/strict'),{spawn}=require('child_process');
const root=path.resolve(__dirname,'..'), version=process.argv[2];
if(!/^[0-9a-f]{16}$/.test(version||''))throw Error('Pass a real map version');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-workflow-')), port=18976,base='http://127.0.0.1:'+port;
const pw=require(process.env.PLAYWRIGHT_MODULE||process.env.PLAYWRIGHT_PACKAGE||'playwright');
(async()=>{let server,browser;try{
 fs.cpSync(root,tmp,{recursive:true,filter:s=>{const r=path.relative(root,s).replaceAll('\\','/');return !/^(\.git|dist|node_modules|local-data|\.studio-drafts|\.studio-backups)(\/|$)/.test(r)&&(!r.startsWith('maps/versions/')||r.startsWith('maps/versions/'+version));}});
 server=spawn(process.execPath,['tools/studio.cjs'],{cwd:tmp,env:{...process.env,STUDIO_PORT:String(port)},stdio:'pipe'});
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('server timeout')),15000);server.stdout.once('data',()=>{clearTimeout(t);resolve()});server.once('exit',c=>reject(Error('server exit '+c)))});
 const get=async p=>{const r=await fetch(base+p);const j=await r.json();if(!r.ok)throw Error(JSON.stringify(j));return j};
 const post=async(p,data)=>{const r=await fetch(base+p,{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(JSON.stringify(j));return j};
 const state=await get('/api/scenarios'),id='qa_map_version',patch={$base:'hanzhong-donghan',mapVersion:version,scenario:{title:'隔离验收地图剧本'}};
 await post('/api/scenario/publish',{id,revision:state.revision,data:patch});
 assert(fs.readFileSync(path.join(tmp,'scenarios',id+'.js'),'utf8').includes(version),'published scenario must retain map version');
 const state2=await get('/api/state');state2.data.scenarios[id]=patch;
 const preview=await post('/api/preview',{revision:state2.revision,data:state2.data,scenario:id});
 browser=await pw.chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage();
 for(const token of [preview.id,null]){
  const errors=[],urls=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>urls.push(r.url()));
  await page.goto(base+'/battle.html?scenario='+id+(token?'&studio='+token:''));await page.waitForLoadState('load');
  assert.equal(await page.evaluate(()=>globalThis.scenarioMapVersion),version);assert(urls.some(u=>u.includes('/maps/versions/'+version+'/map.js')),'versioned map.js requested');
  assert(urls.some(u=>u.includes('/maps/versions/'+version+'/hanzhong.webp')),'versioned WebP requested');
  assert.deepEqual(errors,[]);await page.reload();assert.equal(await page.evaluate(()=>globalThis.scenarioMapVersion),version);
 }
 console.log('isolated publication, preview and reload use versioned map and WebP: ok');
}finally{if(browser)await browser.close();if(server){server.kill();await new Promise(r=>server.once('exit',r))}try{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:5,retryDelay:300})}catch(e){console.error('临时目录清理失败:',e.message)}}})().catch(e=>{console.error(e);process.exitCode=1});
