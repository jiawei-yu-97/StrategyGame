// 保存服务在临时项目副本中运行，测试不会写入项目数据。
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict'),net=require('node:net'),vm=require('node:vm');
const {spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const files=['tools/studio.cjs','tools/studio-scenarios-store.cjs','officers.js','game-data.js','grain.js','maps/qinchuan-10km-v2.js','battle.html','studio-rules.js','asia-grid.js','asia-strategic.js','asia-map-crop.js','maps/asia-hanzhong.js','officer-history.js','officer-history-sources.js','hanzhong-roster.js','hanzhong-v2.js','hanzhong-v2-studio.js',...fs.readdirSync(path.join(root,'scenarios')).map(f=>'scenarios/'+f)];
if(process.argv.includes('--browser'))files.push('studio.html','studio.css','studio-scenarios.css','studio-ridges.svg','studio.js','studio-officers.js','studio-scenarios.js','place-name.js');
if(process.argv.includes('--browser'))for(const dir of ['','maps'])for(const name of fs.readdirSync(path.join(root,dir)))if(/\.(?:js|css|html)$/.test(name)){const file=dir?dir+'/'+name:name;if(!files.includes(file))files.push(file)}
const clone=x=>JSON.parse(JSON.stringify(x));
async function main(){
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'strategy-studio-test-'));
 let child;
 try{
  for(const f of files){const dest=path.join(temp,f);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,f),dest)}
  fs.writeFileSync(path.join(temp,'tools/studio-map-render.cjs'),"exports.verify=(root,v)=>{if(v!=='0123456789abcdef')throw Error('地图版本不存在')};\n");
  const port=await new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})});
  const base='http://127.0.0.1:'+port;
  child=spawn(process.execPath,[path.join(temp,'tools/studio.cjs')],{env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});
  let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
  let state;
  for(let i=0;i<100;i++){
   try{state=await (await fetch(base+'/api/state')).json();break}catch{}
   if(child.exitCode!==null)throw Error(logs);
   await new Promise(r=>setTimeout(r,50));
  }
  assert(state?.data,'服务启动失败：'+logs);
  const post=async(route,payload,origin=base)=>{
   const res=await fetch(base+route,{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify(payload)});
   return {status:res.status,body:await res.json()};
  };
  const get=async p=>(await fetch(base+p)).text();
  let scenarios=await (await fetch(base+'/api/scenarios')).json();
  const mapPatch={$base:'hanzhong-donghan',mapVersion:'0123456789abcdef',scenario:{title:'地图版本测试'}};
  let mapResult=await post('/api/scenario/save',{id:'test-map-version',data:mapPatch,revision:scenarios.revision});
  assert.equal(mapResult.status,200,JSON.stringify(mapResult.body));scenarios=mapResult.body;
  mapResult=await post('/api/scenario/publish',{id:'test-map-version',data:mapPatch,revision:scenarios.revision});
  assert.equal(mapResult.status,200,JSON.stringify(mapResult.body));scenarios=mapResult.body;
  assert.equal(scenarios.drafts['test-map-version'].mapVersion,mapPatch.mapVersion);
  assert.equal(scenarios.published['test-map-version'].mapVersion,mapPatch.mapVersion);
  assert.equal((await post('/api/scenario/save',{id:'bad-map',data:{$base:'guanzhong',mapVersion:mapPatch.mapVersion},revision:scenarios.revision})).status,400);
  assert.equal((await post('/api/scenario/save',{id:'bad-map',data:{...mapPatch,mapVersion:'ffffffffffffffff'},revision:scenarios.revision})).status,400);
  const originalLive=[...scenarios.live],id='test-lifecycle';
  const patch={$base:'guanzhong',$grainUnits:'total',scenario:{title:'测试生命周期'},cities:{长安:{pop:123456}}};
  const initialGame=await get('/game-data.js');
  const saveDraft=await post('/api/scenario/save',{id,data:patch,revision:scenarios.revision});
  assert.equal(saveDraft.status,200,JSON.stringify(saveDraft.body));
  scenarios=await (await fetch(base+'/api/scenarios')).json();
  assert.deepEqual(scenarios.drafts[id],patch,'重开后应读取独立草稿');
  assert.deepEqual(scenarios.live,originalLive,'保存草稿不得改变上架列表');
  assert.equal(await get('/game-data.js'),initialGame,'保存草稿不得改写正式数据');
  assert.equal((await post('/api/scenario/publish',{id,data:patch,revision:'stale'})).status,400);
  let result=await post('/api/scenario/publish',{id,data:patch,revision:scenarios.revision});
  assert.equal(result.status,200,JSON.stringify(result.body));scenarios=result.body;
  assert(scenarios.live.includes(id),'发布后应上架');
  assert.equal((await get('/scenarios/'+id+'.js')).includes('123456'),true,'正式文件应保存开局快照');
  const updated=clone(patch);updated.cities.长安.pop=123457;
  result=await post('/api/scenario/publish',{id,data:updated,revision:scenarios.revision});
  assert.equal(result.status,200,JSON.stringify(result.body));scenarios=result.body;
  assert.equal((await get('/scenarios/'+id+'.js')).includes('123457'),true,'更新发布应更新正式数据');
  result=await post('/api/scenario/unpublish',{id,revision:scenarios.revision});
  assert.equal(result.status,200,JSON.stringify(result.body));scenarios=result.body;
  assert(!scenarios.live.includes(id),'下架后不再列入正式目录');
  assert.deepEqual(scenarios.drafts[id],updated,'下架应保留草稿');
  assert.equal((await fetch(base+'/scenarios/'+id+'.js')).status,200,'下架应保留剧本文件');
  // 草稿与正式剧本共用名称空间；服务端也必须拒绝绕过界面的重复名称。
  const duplicate=clone(patch);duplicate.scenario.title='  测试生命周期  ';
  assert.equal((await post('/api/scenario/save',{id:'test-duplicate',data:duplicate,revision:scenarios.revision})).status,400,'草稿名称去除首尾空格后不得重复');
  assert.equal((await post('/api/scenario/publish',{id:'test-duplicate',data:duplicate,revision:scenarios.revision})).status,400,'发布名称去除首尾空格后不得重复');
  const trimmed=clone(patch);trimmed.scenario.title='  测试空格  ';
  result=await post('/api/scenario/save',{id:'test-trim',data:trimmed,revision:scenarios.revision});
  assert.equal(result.status,200,JSON.stringify(result.body));scenarios=result.body;
  assert.equal(scenarios.drafts['test-trim'].scenario.title,'测试空格','保存名称应去除首尾空格');
  const definitions={};vm.runInNewContext(await get('/scenarios/guanzhong.js'),definitions);
  const publishedTitle=definitions.scenarioDefinitions.guanzhong.scenario.title;
  result=await post('/api/scenario/save',{id:'guanzhong',data:{scenario:{title:'测试改名草稿'}},revision:scenarios.revision});
  assert.equal(result.status,200,JSON.stringify(result.body));scenarios=result.body;
  const reserved=clone(patch);reserved.scenario.title=publishedTitle;
  assert.equal((await post('/api/scenario/save',{id:'test-reserved',data:reserved,revision:scenarios.revision})).status,400,'改名草稿不得释放原正式名称');
  result=await post('/api/scenario/save',{id:'guanzhong',data:{},revision:scenarios.revision});
  assert.equal(result.status,200,JSON.stringify(result.body));scenarios=result.body;
  // 旧版汉中当前不在目录中：先发布，再验证可以下架。
  result=await post('/api/scenario/publish',{id:'hanzhong-legacy',data:{},revision:scenarios.revision});
  assert.equal(result.status,200,JSON.stringify(result.body));scenarios=result.body;
  assert(scenarios.live.includes('hanzhong-legacy'));
  result=await post('/api/scenario/unpublish',{id:'hanzhong-legacy',revision:scenarios.revision});
  assert.equal(result.status,200,JSON.stringify(result.body));scenarios=result.body;
  assert(!scenarios.live.includes('hanzhong-legacy'));
  for(const liveId of scenarios.live.slice(1)){
   result=await post('/api/scenario/unpublish',{id:liveId,revision:scenarios.revision});
   assert.equal(result.status,200,JSON.stringify(result.body));scenarios=result.body;
  }
  assert.equal(scenarios.live.length,1);
  assert.equal((await post('/api/scenario/unpublish',{id:scenarios.live[0],revision:scenarios.revision})).status,400,'最后一个上架剧本不能下架');
  if(process.argv.includes('--browser'))await testLastPublishedButton(base,scenarios.live[0]);
  // 恢复上架列表以继续浏览器流程。
  for(const liveId of originalLive.slice(1)){
   const data=scenarios.drafts[liveId]||{};
   result=await post('/api/scenario/publish',{id:liveId,data,revision:scenarios.revision});
   assert.equal(result.status,200,JSON.stringify(result.body));scenarios=result.body;
  }
  state=await (await fetch(base+'/api/state')).json();
  const original=await get('/game-data.js');
  const draft=clone(state.data);draft.rules.damage+=.05;draft.grain.production+=.1;
  draft.domesticRules.populationGrowth+=.001;
  draft.domesticRules.civilGrainEffects[1][2]=-.12;
  draft.grain.priceCurve[0][1]+=1;
  draft.rules.commandRate=.012;draft.rules.experienceRate=.045;draft.rules.guardRate=.6;
  draft.rules.intelligence.amplitude=.45;
  draft.rules.terrain.林地[1]+=.1;
  draft.rules.terrain.平原[3]={'0':1.05};
  draft.rules.terrain.草地[1]+=.1;
  draft.rules.terrain.戈壁=draft.rules.terrain.草地;
  draft.rules.terrain.城池[1]+=.1;
  draft.rules.terrain.城寨=draft.rules.terrain.城池;
  const officerName=Object.keys(draft.officers)[0];
  const grades=Object.keys(draft.rules.aptitude);
  for(const o of Object.values(draft.officers)){
   assert.deepEqual(Object.keys(o.aptitude),['步兵','骑兵','弓兵','水军']);
   assert(Object.values(o.aptitude).every(g=>grades.includes(g)));
  }
  draft.officers[officerName].aptitude.水军=grades.find(g=>g!==draft.officers[officerName].aptitude.水军);
  draft.rules.aptitude.S+=.02;
  draft.officers[officerName].command=draft.officers[officerName].command===100?99:100;
  const payload={revision:state.revision,data:draft};
  const preview=await post('/api/preview',payload);
  assert.equal(preview.status,200,JSON.stringify(preview.body));
  const token=preview.body.id;assert(token);
  const previewSource=await get('/game-data.js?studio='+token);
  assert.notEqual(previewSource,original);
  assert.equal(await get('/game-data.js'),original,'试玩不得覆盖正式文件');
  assert.equal((await (await fetch(base+'/api/state')).json()).revision,state.revision);
  assert.match(await get('/battle.html?studio='+token),new RegExp('game-data\\.js\\?studio='+token));
  assert.equal((await fetch(base+'/game-data.js?studio=missing')).status,400);
  assert.equal((await post('/api/save',payload,'https://example.com')).status,400);
  assert.equal((await post('/api/save',{...payload,revision:'stale'})).status,400);
  const invalid=clone(draft);invalid.rules.damage=-1;
  assert.equal((await post('/api/save',{...payload,data:invalid})).status,400);
  const invalidPrice=clone(draft);invalidPrice.grain.priceCurve[1][0]=invalidPrice.grain.priceCurve[0][0];
  assert.equal((await post('/api/save',{...payload,data:invalidPrice})).status,400);
  const invalidEffectOrder=clone(draft);invalidEffectOrder.domesticRules.civilGrainEffects[1][0]=invalidEffectOrder.domesticRules.civilGrainEffects[0][0];
  assert.equal((await post('/api/save',{...payload,data:invalidEffectOrder})).status,400);
  const invalidEffectLast=clone(draft);invalidEffectLast.domesticRules.civilGrainEffects.at(-1)[0]=.01;
  assert.equal((await post('/api/save',{...payload,data:invalidEffectLast})).status,400);
  for(const [key,value] of [['commandRate',-1],['commandRate',.02],['experienceRate',-1],['guardRate',1.01]]){
   const bad=clone(draft);bad.rules[key]=value;
   assert.equal((await post('/api/save',{...payload,data:bad})).status,400);
  }
  const invalidOfficer=clone(draft);Object.values(invalidOfficer.officers)[0].command=101;
  const invalidDefense=clone(draft);invalidDefense.rules.intelligence={neutral:100,scale:1,amplitude:1,defenseWeight:1};invalidDefense.rules.terrain.草地[1]=.1;
  invalidDefense.rules.terrain.戈壁=invalidDefense.rules.terrain.草地;
  assert.equal((await post('/api/save',{...payload,data:invalidDefense})).status,400);
  assert.equal((await post('/api/save',{...payload,data:invalidOfficer})).status,400);
  const invalidShape=clone(draft);invalidShape.rules.move.pop();
  for(const mutate of [d=>d.rules.aptitude.A=0,d=>d.officers[officerName].aptitude.步兵='X',d=>delete d.officers[officerName].aptitude.水军]){
   const bad=clone(draft);mutate(bad);
   assert.equal((await post('/api/save',{...payload,data:bad})).status,400);
  }
  assert.equal((await post('/api/save',{...payload,data:invalidShape})).status,400);
  assert.equal(await get('/game-data.js'),original);
  const saved=await post('/api/save',payload);
  assert.equal(saved.status,200,JSON.stringify(saved.body));
  const reread=await (await fetch(base+'/api/state')).json();
  assert.equal(reread.revision,saved.body.revision);
  assert.equal(reread.data.rules.damage,draft.rules.damage);
  for(const key of ['commandRate','experienceRate','guardRate'])assert.equal(reread.data.rules[key],draft.rules[key]);
  assert.deepEqual(reread.data.rules.intelligence,draft.rules.intelligence);
  assert.deepEqual(reread.data.rules.aptitude,draft.rules.aptitude);
  assert.deepEqual(reread.data.officers[officerName].aptitude,draft.officers[officerName].aptitude);
  assert.equal(reread.data.grain.production,draft.grain.production);
  assert.deepEqual(reread.data.grain.priceCurve,draft.grain.priceCurve);
  assert.equal(reread.data.domesticRules.populationGrowth,draft.domesticRules.populationGrowth);
  assert.deepEqual(reread.data.domesticRules.civilGrainEffects,draft.domesticRules.civilGrainEffects);
  assert.deepEqual(reread.data.domesticRules.cityPopulationCaps,state.data.domesticRules.cityPopulationCaps);
  assert.equal(reread.data.officers[officerName].command,draft.officers[officerName].command);
  assert.equal(reread.data.rules.terrain.林地[1],draft.rules.terrain.林地[1]);
  assert.equal(reread.data.rules.terrain.平原[3][0],1.05);
  assert.deepEqual(reread.data.rules.terrain.城寨,reread.data.rules.terrain.城池);
  assert.deepEqual(reread.data.rules.terrain.戈壁,reread.data.rules.terrain.草地);
  const second=clone(reread.data);second.rules.terrain.平原[3]={};second.rules.damage+=.01;
  const savedAgain=await post('/api/save',{revision:reread.revision,data:second});
  assert.equal(savedAgain.status,200,JSON.stringify(savedAgain.body));
  const rereadAgain=await (await fetch(base+'/api/state')).json();
  assert.equal(rereadAgain.data.rules.damage,second.rules.damage);
  assert.deepEqual(rereadAgain.data.rules.terrain.平原[3],{});
  assert.equal((await post('/api/save',payload)).status,400,'旧版本不得覆盖新版本');
  assert.equal(await get('/game-data.js?studio='+token),previewSource,'试玩快照应保持独立');
  testPanel();
  if(process.argv.includes('--browser'))await testBrowser(base,temp);
  console.log('studio ok · 保存重读、试玩隔离、非法值、冲突、跨源与规则试算');
 }finally{
  if(child&&child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r))}
  fs.rmSync(temp,{recursive:true,force:true});
 }
}
async function testLastPublishedButton(base,id){
 let playwright;
 try{playwright=require('playwright')}catch{playwright=require(process.env.PLAYWRIGHT_MODULE||'../dist/lib/playwright/driver/package')}
 const browser=await playwright.chromium.launch({channel:'chrome',headless:true});
 try{
  for(const width of [390,1280]){
   const page=await browser.newPage({viewport:{width,height:850}});
   await page.goto(base+'/studio.html?tab=scenarios');
   await page.locator('[data-page="scenarios"]').click();
   await page.locator('[data-action="scenario"]').selectOption(id);
   assert(await page.getByRole('button',{name:'下架',exact:true}).isDisabled(),'最后一个剧本的下架按钮应禁用');
   await page.close();
  }
 }finally{await browser.close()}
}
async function testBrowser(base,temp){
 let playwright;
 try{playwright=require('playwright')}catch{playwright=require(process.env.PLAYWRIGHT_MODULE||'../dist/lib/playwright/driver/package')}
 const {chromium}=playwright;
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({acceptDownloads:true}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/studio.html?tab=scenarios');
  await page.locator('[data-page="scenarios"]').click();
  const chooser=page.locator('[data-action="scenario"]');
  await chooser.selectOption('hanzhong-donghan');
  await page.locator('[data-act="city-map"]').first().click();
  assert(await page.locator('.scenario-map svg circle').count()>0,'新版汉中应显示城关地图');
  await page.locator('[data-act="copy"]').click();
  const copyId=await chooser.inputValue();assert.match(copyId,/^custom/);
  await page.locator('[data-act="save-draft"]').click();
  await page.waitForFunction(async id=>!!(await (await fetch('/api/scenarios')).json()).drafts[id],copyId);
  await page.reload();await page.locator('[data-page="scenarios"]').click();
  await chooser.selectOption(copyId);
  await page.locator('[data-act="new"]').click();
  const blankId=await chooser.inputValue();assert.notEqual(blankId,copyId);
  await page.locator('[data-act="save-draft"]').click();
  await page.waitForFunction(async id=>!!(await (await fetch('/api/scenarios')).json()).drafts[id],blankId);
  const blank=(await (await page.request.get(base+'/api/scenarios')).json()).drafts[blankId];
  assert.equal(blank.scenario.title,'新剧本');assert.deepEqual(blank.roster,[],'新建应清空部队');
  await chooser.selectOption(copyId);
  async function playScenario(){
   const popup=page.waitForEvent('popup',{timeout:7000});await page.locator('[data-act="play"]').click();
   const trial=await popup,trialErrors=[];trial.on('pageerror',e=>trialErrors.push(e.stack||e.message));
   try{await trial.waitForURL(/studio=/,{timeout:7000});await trial.waitForLoadState('domcontentloaded')}catch(e){console.error('试玩状态：',await page.locator('[role="status"]').allTextContents(),'页面错误：',errors);throw e}
   await trial.locator('#launch').click({timeout:5000}).catch(e=>{console.error('试玩页面错误：',trialErrors);throw e});
   assert(await trial.evaluate(()=>typeof army!=='undefined'&&army.length>0),'试玩应实际初始化部队');
   assert.deepEqual(trialErrors,[],'试玩页面不能有脚本异常');await trial.close();
  }
  await playScenario();
  for(const size of [{width:1280,height:800},{width:390,height:844}]){
   await page.setViewportSize(size);
   assert(await chooser.isVisible(),'桌面和手机应可选择剧本');
  }
  await page.locator('[data-act="publish"]').click();
  await page.waitForFunction(async id=>(await (await fetch('/api/scenarios')).json()).live.includes(id),copyId);
  await playScenario();
  await page.locator('[data-act="unpublish"]').click();
  await page.waitForFunction(async id=>!(await (await fetch('/api/scenarios')).json()).live.includes(id),copyId);
  await page.setViewportSize({width:1280,height:800});
  await page.goto(base+'/studio.html?tab=rules');
  const damage=page.locator('input[data-group="rules"][data-path=\'["damage"]\']');
  await damage.waitFor();
  const before=await page.locator('.sr-results').innerText();
  await damage.fill('0.456');
  assert.notEqual(await page.locator('.sr-results').innerText(),before);
  const state=await (await page.request.get(base+'/api/state')).json();
  const name=Object.keys(state.data.officers)[0];
  await page.locator('select[data-officer="0"]').selectOption(name);
  const grade=state.data.officers[name].aptitude.步兵;
  const trialBefore=await page.locator('.sr-results').innerText();
  await page.getByLabel('aptitude '+grade,{exact:true}).fill('1.567');
  assert.notEqual(await page.locator('.sr-results').innerText(),trialBefore);
  assert.equal(await page.locator('input[data-trial="0:t"]').inputValue(),String(state.data.officers[name].command));
  await page.locator('[data-swap]').click();
  assert.equal(await page.locator('select[data-officer="1"]').inputValue(),name);
  await page.keyboard.press('Control+f');
  assert(await page.locator('.sr-search').evaluate(el=>el===document.activeElement));
  await page.locator('.sr-search').fill('伤害系数');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.sr-match').innerText(),'伤害系数');
  await page.keyboard.press('Control+s');
  await page.locator('#write').click();
  await page.waitForLoadState('networkidle');
  const saved=await (await page.request.get(base+'/api/state')).json();
  assert.equal(saved.data.rules.damage,.456);
  await page.locator('[data-page="officers"]').click();
  const officer=await page.locator('.oe-detail h2').innerText();
   assert.equal(await page.locator('.oe-detail [data-prompt]').count(),4);
   const single=await page.getByLabel('有参考图 · 一段版提示词').inputValue();
   assert.match(single,/保留演员.*一次完成改绘和头肩取景/);
   assert.doesNotMatch(single,/第一步|\n/);
  for(const field of await page.locator('.oe-detail [data-prompt]').all()){
   assert((await field.inputValue()).includes(officer));
   assert.match(await field.inputValue(),/600 × 800.*240 × 320/);
  }
  assert((await page.locator('.oe-prompts').innerText()).includes('240 × 320'));
   assert((await page.locator('.oe-prompts').innerText()).includes('有参考图'));
   assert((await page.locator('.oe-prompts').innerText()).includes('无参考图'));
   const desktop=page.viewportSize();
   for(const viewport of [desktop,{width:390,height:844}]){
    await page.setViewportSize(viewport);
    const grades=page.locator('.oe-detail [data-aptitude]');
    assert.equal(await grades.count(),4);
    for(const select of await grades.all()){
     const rect=await select.boundingBox();
     assert(rect.x>=0&&rect.x+rect.width<=viewport.width);
    }
    await page.locator('[data-aptitude="水军"]').selectOption('S');
    for(const tab of await page.locator('.oe-tabs button').all()){
     await tab.click();
     for(const button of await page.locator('.oe-prompt-copy:visible').all()){
     await button.click();
     const rect=await button.boundingBox();
     assert(rect.x>=0 && rect.x+rect.width<=viewport.width);
     await page.locator('.oe-prompt-status').getByText(/提示词已复制|已选中提示词/).waitFor();
     }
    }
   }
   await page.setViewportSize(desktop);
  await page.locator('.oe-view').click();
  assert.equal(await page.locator('.oe-row').first().locator('meter').count(),4);
  await page.locator('.oe-view').click();
  await page.locator('.oe-row').first().click();await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('.oe-row').nth(1).getAttribute('aria-pressed'),'true');
  await page.locator('.oe-search').fill(officer);await page.locator('.oe-row').first().click();
  await page.locator('.oe-bulk summary').click();await page.locator('.oe-select-visible').click();
  await page.locator('.oe-bulk-stat').selectOption('command');await page.locator('.oe-bulk-value').fill('87');
  await page.locator('.oe-apply').click();assert.equal(await page.locator('[data-num="command"]').inputValue(),'87');
  const jpeg=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=900;canvas.height=1200;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#9b6032';ctx.fillRect(0,0,900,1200);
   return canvas.toDataURL('image/jpeg',.9).split(',')[1];
  });
  const image=Buffer.from(jpeg,'base64');
  const small=path.join(temp,'assets','portraits',officer+'.jpg'),full=path.join(temp,'assets','portraits','full',officer+'.jpg');
  for(const dest of [small,full]){fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,image)}
  await page.locator('.oe-drop').evaluate((el,base64)=>{
   const data=new DataTransfer();
   data.items.add(new File([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],'test.jpg',{type:'image/jpeg'}));
   el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,clipboardData:data}));
  },jpeg);
  await page.locator('.oe-crop-controls').waitFor();
  await page.locator('.oe-file').setInputFiles({name:'portrait.jpg',mimeType:'image/jpeg',buffer:image});
  await page.locator('.oe-tabs button').first().click();
  await page.locator('.oe-upload').click();
  await page.locator('.oe-upload-status').getByText('头像已保存。').waitFor();
  for(const [dest,w,h] of [[small,240,320],[full,600,800]]){
   const current=fs.readFileSync(dest);assert.notDeepEqual(current,image);
   const dimensions=await page.evaluate(async b64=>{
    const img=new Image();img.src='data:image/jpeg;base64,'+b64;await img.decode();return [img.naturalWidth,img.naturalHeight];
   },current.toString('base64'));
   assert.deepEqual(dimensions,[w,h]);
  }
  const backups=path.join(temp,'.studio-backups');
  const portraitBackup=fs.readdirSync(backups).map(d=>path.join(backups,d,'assets','portraits')).find(d=>fs.existsSync(path.join(d,'full',officer+'.jpg')));
  assert(portraitBackup,'应备份两种头像');
  assert.deepEqual(fs.readFileSync(path.join(portraitBackup,officer+'.jpg')),image);
  assert.deepEqual(fs.readFileSync(path.join(portraitBackup,'full',officer+'.jpg')),image);
  for(const [key,value] of Object.entries({command:81,strength:82,intelligence:83,politics:84})){
   const input=page.locator('[data-num="'+key+'"]');await input.fill(String(value));await input.blur();
  }
  const skill=page.locator('[data-skill="military_skill"]');
  const choices=await skill.locator('option').evaluateAll(els=>els.map(e=>e.value).filter(Boolean));
  assert(choices.length);await skill.selectOption(choices[0]);await page.locator('[data-level="military_skill"]').selectOption('2');
  page.once('dialog',d=>d.accept('验收测试复制武将'));await page.locator('.oe-copy').click();
  assert.equal(await page.locator('.oe-detail h2').innerText(),'验收测试复制武将');
  await page.locator('#review').click();
  const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();
  const draft=JSON.parse(fs.readFileSync(await (await downloadPromise).path(),'utf8'));
  assert.equal(draft.data.officers['验收测试复制武将'].strength,82);
  assert.equal(draft.data.officers['验收测试复制武将'].military_skill.level,2);
  await page.locator('#changes button').first().click();
  await page.locator('#undo').click();
  await page.locator('#file').setInputFiles({name:'draft.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(draft))});
  await page.waitForFunction(()=>!!JSON.parse(localStorage.getItem('studio.draft.v1')||'{}').data?.officers['验收测试复制武将']);
  const popupPromise=page.waitForEvent('popup');await page.locator('#play').click();
  const popup=await popupPromise;await popup.waitForURL('**/battle.html?studio=*');
  const token=new URL(popup.url()).searchParams.get('studio');
  const preview=await (await page.request.get(base+'/officers.js?studio='+token)).text();
  assert(preview.includes('验收测试复制武将'));await popup.close();
  const after=await (await page.request.get(base+'/api/state')).json();
  assert(after.portraitNames.includes(officer));
  assert(!after.data.officers['验收测试复制武将']);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
function testPanel(){
 const context=vm.createContext({window:{}});
 const read=f=>fs.readFileSync(path.join(root,f),'utf8');
 for(const f of ['officers.js','game-data.js','grain.js','studio-rules.js'])vm.runInContext(read(f),context);
 const data=clone(vm.runInContext('({rules,domesticRules,grain:Grain.config,officers})',context));
 const result={innerHTML:''},rootEl={innerHTML:'',querySelector:()=>result};
 let changes=0;
 context.window.renderRules(rootEl,{data,changed:()=>changes++});
 assert(rootEl.innerHTML.includes('基础人口增长率'));
 const before=result.innerHTML;
 rootEl.oninput({target:{dataset:{group:'rules',path:'["damage"]'},value:'0.32',valueAsNumber:.32,validity:{valid:true}}});
 assert.equal(data.rules.damage,.32);assert.equal(changes,1);
 assert.notEqual(result.innerHTML,before,'试算应随伤害系数实时变化');
 const expected=vm.runInContext(`(()=>{const r=rules,a={k:0,hp:10000,org:100,t:80,w:75,p:75,l:1},b={...a,k:1};
 const tile=r.terrain.平原,st=u=>CombatFormula.field(r,CombatFormula.stats(r,u,u.t,u.p,u.l),u.k,tile,1,tile);
 return CombatFormula.hit({...r,damage:.32},a,b,st(a),st(b))[0]})()`,context);
 const row=result.innerHTML.match(/<tr><th>目标减兵<\/th><td>[^<]*<\/td><td>([^<]*)<\/td><\/tr>/);
 assert(row);assert.equal(Number(row[1]),expected);
 rootEl.oninput({target:{dataset:{group:'rules',path:'["damage"]'},value:'-1',valueAsNumber:-1,validity:{valid:false},hasAttribute:()=>false}});
 assert.equal(data.rules.damage,.32);
 const name=Object.keys(data.officers)[0];
 rootEl.oninput({target:{dataset:{officer:'0'},value:name}});
 assert(rootEl.innerHTML.includes('value="'+name+'" selected'),'武将选择应保留');
 assert(rootEl.innerHTML.includes('data-trial="0:t" value="'+data.officers[name].command+'"'),'应填入武将统率');
 rootEl.onclick({target:{closest:()=>({dataset:{reset:'rules'}})}});
 assert.equal(data.rules.damage,vm.runInContext('rules.damage',context));
}
main().catch(e=>{console.error(e);process.exitCode=1});
