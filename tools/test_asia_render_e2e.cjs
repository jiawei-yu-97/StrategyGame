'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');const root=path.resolve(__dirname,'..'),port=18872;
const server=spawn(process.execPath,['tools/studio.cjs'],{cwd:root,env:{...process.env,STUDIO_PORT:String(port)},windowsHide:true});
let logs='';server.stdout.on('data',d=>logs+=d);server.stderr.on('data',d=>logs+=d);
(async()=>{let browser,job;try{
 for(let i=0;i<100&&!logs.includes('本地编辑器');i++)await new Promise(r=>setTimeout(r,100));if(!logs.includes('本地编辑器'))throw Error('server failed: '+logs);
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}});let post,states=[];
 page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/maps/render'))post=JSON.parse(r.postData())});
 page.on('response',async r=>{if(r.url().includes('/api/jobs/'))try{states.push(await r.json())}catch{}});
 await page.goto('http://127.0.0.1:'+port+'/asia.html');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('主图已载入'),null,{timeout:120000});
 const input=path.join(root,'maps','东亚地图V2.asia'),original=JSON.parse(fs.readFileSync(input,'utf8'));await page.locator('#file').setInputFiles(input);await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已打开'),null,{timeout:120000});
 await page.locator('#renderMap').click();await page.waitForFunction(()=>{const t=document.querySelector('#renderStatus').textContent;return !document.querySelector('#renderResult').hidden||t.startsWith('渲染失败')},null,{timeout:600000});
 const status=await page.locator('#renderStatus').textContent();if(status.startsWith('渲染失败'))throw Error(status);assert(post?.source);assert.equal(post.source.n,original.n);assert.equal(post.source.m,original.m);assert.deepEqual(post.source.base,original.base);assert.deepEqual(post.source.sites,original.sites);
 const done=states.find(x=>x.status==='done');assert(done,JSON.stringify(states));job=done.result;assert.equal(job.rows,original.m);assert.equal(job.cols,original.n);assert.equal(await page.locator('#renderLinks a').count(),4);
 await page.waitForFunction(()=>{const i=document.querySelector('#renderPreview');return i.complete&&i.naturalWidth>0},null,{timeout:120000});const image=await page.locator('#renderPreview').evaluate(i=>({width:i.naturalWidth,height:i.naturalHeight,src:i.currentSrc}));
 const dir=path.join(root,'maps','versions',job.version),manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));for(const [key,file] of Object.entries(job.files)){const hash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');assert.equal(hash,manifest.hashes[key]);}
 assert.deepEqual(require('./studio-map-render.cjs').verify(root,job.version),manifest);
 console.log(JSON.stringify({status,version:job.version,rows:job.rows,cols:job.cols,progress:states.map(x=>({status:x.status,message:x.message})),image,files:job.files},null,2));
 }finally{if(browser)await browser.close();server.kill();if(job?.version&&/^[a-f0-9]{16}$/.test(job.version))fs.rmSync(path.join(root,'maps','versions',job.version),{recursive:true,force:true})}})().catch(e=>{console.error(e);server.kill();process.exitCode=1});
