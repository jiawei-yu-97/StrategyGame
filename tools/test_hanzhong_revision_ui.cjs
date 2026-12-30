// Browser regression checks using Chrome's DevTools protocol and Node's WebSocket.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-hanzhong-ui-'));
const processChrome = spawn(chrome, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--remote-debugging-port=0', '--user-data-dir='+profile, 'about:blank'], {stdio:'ignore'});
let socket;
async function main(){
  let port;
  for(let i=0;i<100;i++){
    try{port=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);break}catch{}
    await sleep(100);
  }
  assert(port,'Chrome DevTools did not start');
  const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
  let id=0;const pending=new Map(), errors=[];
  socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}
    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text)};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}))});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
  await send('Page.enable');await send('Runtime.enable');
  for(const width of [390,1440]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<600});
    for(const [file,probe] of [
      ['index.html',`!!document.querySelector('a[href="battle.html?map=hanzhong"]')`],
      ['studio.html',`typeof StudioScenarioRuntime!=='undefined' && typeof PlaceName!=='undefined'`],
      ['design.html',`typeof StudioScenarioRuntime!=='undefined' && typeof cashDisplay==='function'`]
    ]){
      await send('Page.navigate',{url:pathToFileURL(path.resolve(__dirname,'..',file)).href});
      let ready=false;
      for(let i=0;i<150;i++){try{ready=await evaluate(`document.readyState==='complete' && (${probe})`);if(ready)break}catch{}await sleep(100)}
      assert(ready,file+' failed to load');
      assert(await evaluate('document.documentElement.scrollWidth<=innerWidth'),file+' horizontal overflow');
    }
  }
  const url=pathToFileURL(path.resolve(__dirname,'../battle.html')).href+'?map=hanzhong&full&release';
  for(const width of [390,1440]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<600});
    await send('Page.navigate',{url});
    let ready=false;for(let i=0;i<150;i++){try{ready=await evaluate("document.readyState==='complete' && !!document.querySelector('#launch')");if(ready)break}catch{}await sleep(100)}
    assert(ready,'battle page failed to load');
    const scripts=await evaluate("[...document.scripts].map(s=>s.getAttribute('src')).filter(Boolean)");
    for(const file of ['maps/asia-hanzhong','asia-map-crop','hanzhong-v2'])
      assert(scripts.includes(file+'.js?v=donghan2'),file+' cache version');
    await evaluate("document.querySelector('#launch').click()");
    await sleep(350);
    const state=await evaluate(`(()=>{const c=[...towns.values()].find(c=>c.s===player&&!isGate(c.p));if(!c)throw Error('No player city');
      const enemy=document.querySelector('#enemyPlan');if(enemy?.open)enemy.close();openCity(c.p,1);
      return {p:c.p,scroll:document.documentElement.scrollWidth,viewport:innerWidth,policy:document.querySelector('.courtBody').textContent}})()`);
    assert(state.scroll<=state.viewport,'horizontal document overflow');
    const names=await evaluate(`(()=>{const examples=[...siteAt.entries()].filter(([,s])=>s.type==='city');
      const pair=examples.find(([,s])=>s.unitName&&s.county)||examples.find(([,s])=>/[-－]/.test(s.name));
      return {example:pair?{raw:pair[1].name,shown:place(pair[0]),expected:PlaceName.format(pair[1])}:null,
        header:document.querySelector('.courtHead h2').textContent,city:place(${state.p})}})()`);
    assert(names.header.includes(names.city),'city header must use formatted name');
    if(names.example){assert.equal(names.example.shown,names.example.expected);assert(names.example.shown.includes('（'),'administrative name should include commandery')}
    const map=await evaluate(`(async()=>{const site=[...siteAt.entries()].find(([,s])=>s.unitName==='汉中郡'&&s.county==='南郑县');
      const image=document.querySelector('#map #asiaSurface');
      let loaded=false;if(image){const probe=new Image();probe.src=image.getAttribute('href');await probe.decode();loaded=probe.naturalWidth>0}
      return {newMap:activeMap===globalThis.HanzhongMap&&scenarioId==='hanzhong-donghan',land:activeMap.land.length,expected:W*H,
        name:site?place(site[0]):null,href:image?.getAttribute('href')||'',loaded};})()`);
    assert(map.newMap,'battle did not load the new Han map');
    assert.equal(map.land,map.expected,'terrain grid size');
    assert.equal(map.name,'南郑（汉中郡）','actual Nanzheng display');
    assert(map.href&&map.loaded,'rendered Hanzhong terrain image failed to load');
    assert(state.policy.includes('生产'));
    assert(!state.policy.includes('工曹'),'works appointment remains in policy');
    const building=await evaluate(`(()=>{openCity(${state.p},2);const body=document.querySelector('.courtBody');return {text:body.textContent,scroll:document.documentElement.scrollWidth,viewport:innerWidth}})()`);
    assert(building.text.includes('工曹'),'works appointment missing in building');
    assert(building.scroll<=building.viewport,'building horizontal overflow');
    const office=await evaluate(`(()=>{const c=towns.get(${state.p});const select=[...document.querySelectorAll('.courtBody .gui-select')].find(x=>x.textContent.includes('工曹'));
      if(!select)throw Error('No works selector');select.querySelector('button').click();
      const options=[...document.querySelectorAll('[role=option]')];const option=options.find(x=>x.textContent!=='空缺'&& !x.textContent.startsWith(c.worksOfficer||'\\u0000'));
      if(!option)throw Error('No available works officer');const name=option.textContent.split(' · ')[0];option.click();
      const confirm=[...document.querySelectorAll('.courtBody button')].find(x=>x.textContent==='确认任命');if(!confirm||confirm.disabled)throw Error('Cannot confirm appointment');confirm.click();
      return {name,actual:c.worksOfficer,locked:c.worksRound===round}})()`);
    assert.equal(office.actual,office.name);assert(office.locked,'appointment should lock this round');
    const budget=await evaluate(`(()=>{const c=towns.get(${state.p});c.cash=12.6;openCity(c.p,1);
      for(const [label,value] of [['步装预算','3'],['战马预算','4'],['弓装预算','2']]){
        const input=document.querySelector('input[aria-label="'+label+'"]');if(!input)throw Error('Missing '+label);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));
      }
      const confirm=[...document.querySelectorAll('.courtBody button')].find(x=>x.textContent==='确认更改');if(!confirm||confirm.disabled)throw Error('Cannot confirm budget');confirm.click();
      return {budget:c.budget,rounded:[...document.querySelectorAll('.courtStats > span')].map(x=>x.textContent)};})()`);
    assert.deepEqual(budget.budget,[3,4,2]);
    assert(budget.rounded.some(x=>x.includes('13'))&&!budget.rounded.some(x=>x.includes('12.6')),'cash should round to integer');
    assert.deepEqual(errors,[]);
    console.log(width+'px passed');
  }
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{socket?.close();processChrome.kill()});
