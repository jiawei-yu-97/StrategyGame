'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const root=path.resolve(__dirname,'..');let source,fail=false,polls=0;
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname==='/api/maps/render'){
  let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{source=JSON.parse(body).source;polls=0;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({jobId:'test'}))});return;
 }
 if(url.pathname==='/api/jobs/test'){
  res.setHeader('Content-Type','application/json');polls++;
  res.end(JSON.stringify(fail?{status:'error',message:'测试失败'}:polls===1?{status:'running',message:'正在生成'}:{status:'done',message:'完成',result:{version:'v1',createdAt:'2027-01-01',rows:3,cols:4,files:{source:'maps/versions/v1/a.asia',data:'maps/versions/v1/data.js',full:'maps/versions/v1/full.js',image:'maps/versions/v1/map.webp'}}}));return;
 }
 const file=path.join(root,decodeURIComponent(url.pathname));
 if(!file.startsWith(root)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');fs.createReadStream(file).pipe(res);
});
(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({channel:'chrome',headless:true});try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport});
  await page.route('**/asia-terrain.js',r=>r.fulfill({contentType:'application/javascript',body:'globalThis.AsiaTerrain={height:new Int16Array(642005),terrain:new Uint8Array(642005)};'}));
  await page.route('**/asia-qinchuan.js',r=>r.fulfill({contentType:'application/javascript',body:'globalThis.AsiaQinchuan={sites:[],waters:{},mapNames:[],review:[]};'}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/asia.html');await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('主图已载入'));
  fail=false;await page.locator('#renderMap').click();await page.waitForFunction(()=>!document.querySelector('#renderResult').hidden,{timeout:15000});
  assert.equal(source.base.height.length,642005);assert.equal(source.base.terrain.length,642005);assert.equal(polls,2);assert.equal(await page.locator('#renderLinks a').count(),4);assert.match(await page.locator('#renderPreview').getAttribute('src'),/maps\/versions\/v1\/map.webp$/);
  fail=true;await page.locator('#renderMap').click();await page.waitForFunction(()=>document.querySelector('#renderStatus').textContent.includes('测试失败'));assert.equal(await page.locator('#renderResult').isHidden(),true);assert.equal(await page.locator('#renderMap').isEnabled(),true);
  await page.close();
 }
 const page=await browser.newPage();await page.goto(require('node:url').pathToFileURL(path.join(root,'asia.html')).href);await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('主图已载入'));await page.locator('#panelTabs [data-panel="layers"]').click();await page.locator('#panelTabs [data-panel="edit"]').click();assert.equal(await page.locator('#renderPanel').isHidden(),true);await page.close();
 console.log('map render UI passed: desktop, mobile, error, static');
 }finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
