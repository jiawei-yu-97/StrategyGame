'use strict';
// 使用本机 Chrome 的调试协议检查离线设计台。
const {spawn}=require('node:child_process');
const {mkdtempSync,existsSync,readFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const chrome=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>p&&existsSync(p));
if(!chrome)throw Error('请通过 CHROME_PATH 指定 Chrome 或 Chromium');
const profile=mkdtempSync(path.join(tmpdir(),'officer-history-'));
const browser=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe'],windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let socket;
async function main(){
 const portFile=path.join(profile,'DevToolsActivePort');
 browser.stderr.resume();
 for(let i=0;i<150&&!existsSync(portFile);i++)await sleep(100);
 if(!existsSync(portFile))throw Error('Chrome 启动超时');
 const endpoint='127.0.0.1:'+readFileSync(portFile,'utf8').split(/\r?\n/)[0];
 const tabs=await (await fetch('http://'+endpoint+'/json/list')).json();
 socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j});
 let id=0;const pending=new Map();
 socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const [r,j]=pending.get(m.id);pending.delete(m.id);m.error?j(Error(m.error.message)):r(m.result)}};
 const send=(method,params={})=>new Promise((r,j)=>{const n=++id;pending.set(n,[r,j]);socket.send(JSON.stringify({id:n,method,params}))});
 const evaluate=async expression=>{const v=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(v.exceptionDetails)throw Error(v.exceptionDetails.text);return v.result.value};
 await send('Page.enable');
 await send('Page.navigate',{url:pathToFileURL(path.resolve(__dirname,'../design.html')).href+'#scenario'});
 for(let i=0;i<100;i++){if(await evaluate("!!document.querySelector('.history-card')"))break;await sleep(100)}
 assert.equal(await evaluate("!!document.querySelector('.history-card')"),true,'剧本页应显示档案');
 for(const width of [1280,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<500});
  const result=await evaluate(`(()=>{
   const q=document.querySelector('#history-query'),list=document.querySelector('#history-list');
   q.value='诸葛亮';q.dispatchEvent(new Event('input'));
   const found=list.textContent.includes('诸葛亮');
   q.value='不存在的武将测试';q.dispatchEvent(new Event('input'));
   const empty=list.textContent.includes('未找到');
   q.value='';q.dispatchEvent(new Event('input'));
   document.querySelector('#history-next').click();
   const next=document.querySelector('#history-page').textContent;
   document.querySelector('#history-prev').click();
   const status=document.querySelector('#history-status');
   status.value='unknown';status.dispatchEvent(new Event('change'));
   const unknown=list.textContent.includes('未知')||list.textContent.includes('候选，待核');
   status.value='verified';status.dispatchEvent(new Event('change'));
   const verified=list.textContent.includes('已核履历')&&[...list.querySelectorAll('summary')].some(s=>/已核履历（[1-9]/.test(s.textContent));
   const linked=!!list.querySelector('a[href^="https://"]');
   status.value='pending';status.dispatchEvent(new Event('change'));
   const pending=list.textContent.includes('待核史料摘录')||list.textContent.includes('未找到匹配档案');
   const records=OfficerHistory.list(officers),phasePerson=records.find(p=>p.career.some(c=>c.status==='verified'&&c.phase));
   status.value='';status.dispatchEvent(new Event('change'));
   q.value=phasePerson.name;q.dispatchEvent(new Event('input'));
   const phase=list.textContent.includes('阶段：'+phasePerson.career.find(c=>c.status==='verified'&&c.phase).phase);
   const candidate=records.find(p=>p.fieldStatus&&Object.entries(p.fieldStatus).some(([k,v])=>v==='pending'&&p[k]!=null));
   q.value=candidate.name;q.dispatchEvent(new Event('input'));
   const candidateMarked=list.textContent.includes('候选，待核');
   q.value='';q.dispatchEvent(new Event('input'));
   status.value='';status.dispatchEvent(new Event('change'));
   return {found,empty,next,unknown,verified,linked,pending,phase,candidateMarked,overflow:document.documentElement.scrollWidth>innerWidth}
  })()`);
  assert.equal(result.found,true,JSON.stringify(result));assert.equal(result.empty,true,JSON.stringify(result));assert.match(result.next,/^2 /);assert.equal(result.unknown,true,JSON.stringify(result));
  assert.equal(result.verified,true);assert.equal(result.linked,true);assert.equal(result.pending,true);
  assert.equal(result.phase,true);assert.equal(result.candidateMarked,true);assert.equal(result.overflow,false);
  console.log(width+'px：搜索、分页、未知筛选和布局通过');
 }
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{socket?.close();browser.kill();browser.once('exit',()=>{try{rmSync(profile,{recursive:true,force:true})}catch{}})});
