'use strict';
const assert=require('node:assert/strict');
const E=require('../asia-editor.js');
const n=10,m=8;
const grid={n,m,inside:k=>k>=0&&k<n*m&&k!==0,
 lonLat:k=>[k%n,Math.floor(k/n)],at:(x,y)=>y*n+x,
 neighbors(k){
  const c=k%n,r=Math.floor(k/n),s=(c&1)-1;
  return [[0,-1],[1,s],[1,s+1],[0,1],[-1,s+1],[-1,s]]
   .filter(([x,y])=>c+x>=0&&c+x<n&&r+y>=0&&r+y<m)
   .map(([x,y])=>k+x+y*n);
 }};
const terrain={height:new Int16Array(n*m).fill(100),terrain:new Uint8Array(n*m)};
terrain.terrain[12]=3;terrain.terrain[13]=5;terrain.terrain[14]=3;
const source={sites:[{k:44,name:'城',type:'city'},{k:25,name:'关',type:'pass'}],
 waters:{24:'河'},coveredWaters:{44:'旧河',79:'远河'},access:{14:1,15:0},
 edits:{17:{land:4},18:{land:5},16:{z:321,land:0,cover:0}},mapNames:[{text:'山',lon:3,lat:3}],
 review:[{k:12,reason:'检查'}],edges:{'24-25':2}};
const state=E.initial(grid,terrain,source);
assert.equal(E.landNames[E.cell(state,terrain,17).terrain],'草地');
assert.equal(E.landNames[E.cell(state,terrain,18).terrain],'戈壁');
assert.equal(E.cell(state,terrain,16).terrain,4);
assert.equal(E.cell(state,terrain,16).height,321);
assert.equal(state.waters[79],'远河');
assert.equal(state.waters[44],undefined);
assert.equal(E.cell(state,terrain,14).access,1);
assert.equal(E.cell(state,terrain,15).access,0);
assert.equal(E.cell(state,terrain,12).terrain,2);
assert.equal(E.cell(state,terrain,12).access,0);
assert.equal(E.cell(state,terrain,14).terrain,2);
assert.ok(E.terrainChoices.every(({code})=>code!==3));
assert.equal(E.cell(state,terrain,24).water,'河');
E.setTerrain(state,terrain,24,1);
assert.equal(E.cell(state,terrain,24).terrain,1);
assert.equal(E.cell(state,terrain,24).water,null);
assert.equal(E.cell(state,terrain,24).access,1);
const reopenedWaterEdit=E.validateSave(JSON.parse(JSON.stringify(state)),grid);
const waterEditCrop=E.crop(reopenedWaterEdit,terrain,grid,{left:2,top:1,right:7,bottom:3},'水陆');
const formerRiver=waterEditCrop.globalLookup[24];
assert.equal(waterEditCrop.land[formerRiver],'丘陵');
assert.equal(waterEditCrop.waters[formerRiver],undefined);
// Editing terrain under a city preserves its covered water for a later move.
E.setTerrain(state,terrain,44,1,true);
assert.equal(state.coveredWaters[44],'旧河');
E.setTerrain(state,terrain,13,4);
assert.equal(E.cell(state,terrain,13).water,null);
E.setTerrain(state,terrain,13,5);
assert.equal(E.cell(state,terrain,13).water,'水域');
// New water retains its underlying terrain when a site covers and releases it.
E.setTerrain(state,terrain,65,2);E.setTerrain(state,terrain,65,5);
state.sites.push({k:65,name:'临时关',type:'pass'});E.reconcileWater(state,grid);
assert.equal(E.cell(state,terrain,65).water,null);
assert.equal(E.cell(state,terrain,65).terrain,2);
state.sites.pop();E.reconcileWater(state,grid);
assert.equal(E.cell(state,terrain,65).water,'水域');
// Restore the fixture used by the crop assertions below.
delete state.edits[24];state.waters[24]='河';delete state.edits[13];delete state.waters[13];
delete state.edits[65];delete state.waters[65];
assert.deepEqual(E.bounds(23,56,grid),{left:2,top:2,right:6,bottom:5});
assert.deepEqual(E.bounds(56,23,grid),E.bounds(23,56,grid));
state.profiles.push({name:'蜀',data:{siteNames:{城:'成都'}}});
state.edits[19]={terrain:6};
assert.equal(E.validateSave(JSON.parse(JSON.stringify(state)),grid).edits[18].terrain,8);
const cut=E.crop(state,terrain,grid,{left:2,top:1,right:7,bottom:6},'测试',1);
assert.equal(cut.n,6);assert.equal(cut.m,6);
for(let i=0;i<cut.localLookup.length;i++){
 const k=cut.localLookup[i];assert.equal(cut.globalLookup[k],i);
}
assert.equal(cut.land[cut.globalLookup[12]],'山地');
assert.equal(cut.access[cut.globalLookup[12]],0);
assert.equal(cut.land[cut.globalLookup[13]],'水域');
assert.equal(cut.land[cut.globalLookup[14]],'山地');
assert.equal(cut.land[cut.globalLookup[15]],'平原');
assert.equal(cut.access[cut.globalLookup[15]],0);
assert.equal(cut.land[cut.globalLookup[17]],'草地');
const newTerrain=E.crop(state,terrain,grid,{left:6,top:1,right:9,bottom:1},'地形');
assert.equal(newTerrain.land[newTerrain.globalLookup[18]],'戈壁');
assert.equal(newTerrain.land[newTerrain.globalLookup[19]],'平原');
assert.equal(cut.sites.find(s=>s.type==='city').name,'成都');
assert.equal(state.sites[0].name,'城');
assert.equal(cut.sites[0].tiles.length,7);
assert.equal(cut.labels[0].name,'山');
assert.equal(cut.edges['8-9'],2);
const edge=E.crop(state,terrain,grid,{left:4,top:4,right:4,bottom:4},'小图');
assert.deepEqual(edge.omitted,['城']);
assert.throws(()=>E.crop(state,terrain,grid,{left:3,top:0,right:5,bottom:1},'错误'));
assert.equal(E.validateSave(JSON.parse(JSON.stringify(state)),grid).version,1);
assert.throws(()=>E.validateSite({k:0,name:'边界',type:'city'},state,grid));
assert.throws(()=>E.validateSite({k:43,name:'重叠',type:'pass'},state,grid));
state.sites=[];E.reconcileWater(state,grid);assert.equal(state.waters[44],'旧河');

// Check the actual generated inputs. A mock browser run is useful while
// the terrain generator is still producing its output.
const fs=require('node:fs'),path=require('node:path');
const mock=process.argv.includes('--mock-browser');
if(!mock){
for(const file of ['asia-grid.js','asia-terrain.js','asia-qinchuan.js'])
 assert.ok(fs.existsSync(path.join(__dirname,'..',file)),file+' 缺失');
require('../asia-grid.js');require('../asia-terrain.js');require('../asia-qinchuan.js');
const g=globalThis.AsiaGrid,t=globalThis.AsiaTerrain,q=globalThis.AsiaQinchuan;
assert.equal(t.height.length,g.n*g.m);assert.equal(t.terrain.length,g.n*g.m);
const real=E.initial(g,t,q);E.validateSave(real,g);
const k=q.lookup.find(x=>x>=0);assert.ok(k>=0);
const b=E.bounds(k,k,g),one=E.crop(real,t,g,b,'秦川');
assert.equal(one.localLookup[one.globalLookup[k]],k);
console.log('东亚主图裁切、映射、配置、城关、水域测试通过');
}

if(process.argv.includes('--browser')||mock) (async()=>{
 const {chromium}=require('../dist/lib/playwright/driver/package');
 const browser=await chromium.launch({channel:'chrome'});
 const url=require('node:url').pathToFileURL(path.join(__dirname,'..','asia.html')).href;
 try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const mobile=viewport.width<=760;
   const page=await browser.newPage({viewport,acceptDownloads:true,hasTouch:mobile,isMobile:mobile});
   if(mock)await page.addInitScript(()=>{
    globalThis.AsiaTerrain={height:new Int16Array(642005),terrain:new Uint8Array(642005),
     slope:new Uint8Array(642005).fill(12),flat:new Uint8Array(642005).fill(45),
     surface:new Uint8Array(642005).fill(10),surfaceNames:Array.from({length:11},(_,i)=>i===10?'耕地测试':'未知')};
    globalThis.AsiaQinchuan={lookup:[300000,300001],sites:[{k:300000,name:'城',type:'pass'}],
     review:[{k:300000,reason:'检查'}],mapNames:[]};
   });
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const start=Date.now();
   await page.goto(url);await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('主图已载入'));
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   console.log(viewport.width+'px 主图首帧 '+(Date.now()-start)+' ms');
   await page.locator('#panelTabs [data-panel="layers"]').click();
   await page.locator('#quickLayer').selectOption('slope');
   assert.equal(await page.locator('#layer').inputValue(),'slope');
   await page.locator('#quickLayer').selectOption('flat');
   await page.locator('#contour').selectOption('250');
   await page.locator('#shade').uncheck();await page.locator('#shade').check();
   await page.locator('#showGrid').uncheck();await page.locator('#showGrid').check();
   await page.locator('#quickLayer').selectOption('terrain');
   await page.locator('#nextReview').click();
   await page.locator('#panelTabs [data-panel="edit"]').click();
   if(process.argv.includes('--visual')){
    const dest=path.join(__dirname,'..','dist',viewport.width>760?'asia-desktop.png':'asia-mobile.png');
    await page.screenshot({path:dest});console.log('全图截图 '+dest);
   }
   await page.locator('#qin').click();
   if(process.argv.includes('--qin-visual')){
    const dest=path.join(__dirname,'..','dist',viewport.width>760?'asia-desktop.png':'asia-mobile.png');
    await page.screenshot({path:dest});console.log('秦川截图 '+dest);
   }
   if(mobile){
    const r=await page.locator('#map').boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
    const cdp=await page.context().newCDPSession(page);
    const points=d=>[{x:x-d,y,id:1},{x:x+d,y,id:2}];
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(20)});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(35)});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
   }
   assert.ok((await page.locator('#reviewInfo').textContent()).length);
   const mapRect=await page.locator('#map').boundingBox();
   await page.mouse.click(mapRect.x+mapRect.width/2,mapRect.y+mapRect.height/2);
   assert.ok((await page.locator('#cell').textContent()).includes('格 '));
   await page.locator('#height').fill('1234');await page.locator('#apply').click();
   assert.ok((await page.locator('#cell').textContent()).includes('1234'));
   await page.locator('#undo').click();assert.match(await page.locator('#status').textContent(),/已撤销/);
   await page.locator('#redo').click();assert.match(await page.locator('#status').textContent(),/已重做/);
   await page.locator('#panelTabs [data-panel="sites"]').click();
   await page.locator('#fit').click();
   await page.locator('#siteList').selectOption('0');
   await page.locator('#panelTabs [data-panel="edit"]').click();
   const multi=await page.locator('#map').boundingBox();
   const cx=multi.x+multi.width/2,cy=multi.y+multi.height/2;
   const boxMode=page.locator('[data-mode="box"]');
   await boxMode.click();
   assert.equal(await boxMode.getAttribute('aria-pressed'),'true');
   if(mobile){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx+5,y:cy+1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx+10,y:cy+4}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
   }else{
    await page.mouse.move(cx+5,cy+1);
    await page.mouse.down();
    await page.mouse.move(cx+10,cy+4);
    await page.mouse.up();
   }
   // The strip crosses a column boundary at 14px zoom without covering either cell center.
   await page.waitForFunction(()=>document.querySelector('#cell').textContent.includes('已选 2 格'));
   await page.locator('[data-mode="pan"]').click();
   if(!mobile){
    await page.keyboard.down('Shift');
    await page.keyboard.down('Control');
    await page.mouse.move(cx-10,cy+4);
    await page.mouse.down();
    await page.mouse.move(cx-5,cy+1);
    await page.keyboard.up('Shift');
    await page.mouse.up();
    await page.keyboard.up('Control');
    assert.match(await page.locator('#cell').textContent(),/已选 3 格/);
   }
   await page.mouse.click(cx,cy);
   await page.keyboard.down('Control');
   await page.mouse.click(multi.x+multi.width/2+20,multi.y+multi.height/2);
   await page.keyboard.up('Control');
   assert.match(await page.locator('#cell').textContent(),/已选 2 格/);
   assert.equal(await page.locator('#water').count(),0);
   assert.equal(await page.locator('#waterName').count(),0);
   await page.locator('#terrain').selectOption('5');
   assert.match(await page.locator('#status').textContent(),/跳过城关水域/);
   await page.locator('#undo').click();
   assert.equal(await page.locator('#redo').isEnabled(),true);
   await page.locator('#clearSelection').click();
   await page.mouse.click(multi.x+multi.width/2+20,multi.y+multi.height/2);
   await page.locator('#terrain').selectOption('5');
   assert.match(await page.locator('#cell').textContent(),/水域/);
   await page.locator('#terrain').selectOption('1');
   assert.match(await page.locator('#cell').textContent(),/丘陵/);
   assert.doesNotMatch(await page.locator('#cell').textContent(),/水域/);
   assert.equal(await page.locator('#terrain').inputValue(),'');
   await page.locator('#undo').click();
   await page.locator('#access').selectOption('0');
   assert.match(await page.locator('#cell').textContent(),/不可进入/);
   assert.equal(await page.locator('#access').inputValue(),'');
   await page.locator('#quickLayer').selectOption('surface');
   await page.waitForFunction(()=>{
    const canvas=document.querySelector('#map'),pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    for(let i=0;i<pixels.length;i+=4)if(pixels[i]===168&&pixels[i+1]===41&&pixels[i+2]===112)return true;
    return false;
   });
   // Sparse overview updates must render identically to a complete rebuild.
   await page.locator('#fit').click();
   await page.locator('#panelTabs [data-panel="edit"]').click();
   await page.locator('#terrain').selectOption('1');
   await page.locator('#access').selectOption('1');
   await page.locator('#access').selectOption('0');
   const nextPaint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await nextPaint();
   await page.evaluate(()=>{
    const canvas=document.querySelector('#map');
    window.overviewBefore=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
   });
   await page.locator('#quickLayer').selectOption('terrain');await nextPaint();
   await page.locator('#quickLayer').selectOption('surface');await nextPaint();
   assert.equal(await page.evaluate(()=>{
    const canvas=document.querySelector('#map'),after=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    return after.every((value,i)=>value===window.overviewBefore[i]);
   }),true);
   const saved=page.waitForEvent('download');await page.locator('#save').click();
   const savedPath=await (await saved).path(),body=fs.readFileSync(savedPath);
   assert.ok(Object.values(JSON.parse(body.toString()).access).includes(0));
   await page.locator('#file').setInputFiles({name:'test.asia',mimeType:'application/json',buffer:body});
   await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已打开'));
   assert.equal(await page.locator('#undo').isDisabled(),true);
   assert.equal(await page.locator('#redo').isDisabled(),true);
   assert.match(await page.locator('#cell').textContent(),/点击地图/);
   const legacy=JSON.parse(body.toString());
   assert.ok(legacy.base.surfaceNames);
   for(const key of ['slope','flat','surface','surfaceNames'])delete legacy.base[key];
   await page.locator('#file').setInputFiles({name:'legacy.asia',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
   await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已打开 legacy'));
   await page.locator('#panelTabs [data-panel="layers"]').click();
   await page.locator('#quickLayer').selectOption('surface');
   assert.ok((await page.locator('#legend').textContent()).length>10);
   await page.locator('#panelTabs [data-panel="edit"]').click();
   const reopened=await page.locator('#map').boundingBox();
   await page.mouse.click(reopened.x+reopened.width/2,reopened.y+reopened.height/2);
   assert.match(await page.locator('#cell').textContent(),/坡度 \d+°.*平坦 \d+%/);
   await page.locator('#panelTabs [data-panel="profiles"]').click();
   await page.locator('#profileCopy').click();
   await page.locator('#renameSite').selectOption('0');
   await page.locator('#dynastyName').fill('新名');await page.locator('#profileSave').click();
   await page.locator('#panelTabs [data-panel="edit"]').click();
   await page.locator('[data-mode="crop"]').click();
   const rect=await page.locator('#map').boundingBox();
   await page.mouse.move(rect.x+rect.width*.45,rect.y+rect.height*.45);
   await page.mouse.down();
   await page.mouse.move(rect.x+rect.width*.55,rect.y+rect.height*.55,{steps:5});
   await page.mouse.up();
   assert.ok((await page.locator('#bounds').textContent()).includes('列'));
   await page.locator('#panelTabs [data-panel="crop"]').click();
   const download=page.waitForEvent('download');await page.locator('#export').click();
   assert.match((await download).suggestedFilename(),/\.js$/);
   if(!mock){
    await page.locator('#central').click();
    await page.locator('#panelTabs [data-panel="history"]').click();
    await page.locator('#historyBase0').click();
    await page.locator('#historySite').selectOption({label:'许'});
    await page.locator('#historyBase1').click();
    assert.match(await page.locator('#status').textContent(),/已设置第二方基地/);
    const popup=page.waitForEvent('popup',{timeout:5000}).catch(()=>null);
    await page.locator('#panelTabs [data-panel="trial"]').click();
    await page.locator('#trialLaunch').click();
    const battle=await popup;
    assert.ok(battle,'试玩未打开 · '+await page.locator('#status').textContent());
    const battleErrors=[];battle.on('pageerror',e=>battleErrors.push(e.message));
    await battle.waitForSelector('#setup[open]',{timeout:30000});
    await battle.locator('#launch').click();
    await battle.waitForFunction(()=>document.querySelector('#setup')&&!document.querySelector('#setup').open);
    assert.equal(await battle.evaluate(()=>!!globalThis.AsiaTrial),true);
    assert.equal(await battle.evaluate(()=>activeMap.sites.some(s=>s.name==='洛阳')&&activeMap.sites.some(s=>s.name==='许')),true);
    if(await battle.locator('#enemyPlan[open]').count())await battle.locator('#enemyPlan button').click();
    await battle.locator('#queue button').first().click();
    assert.equal(await battle.evaluate(()=>!!selected),true);
    const move=await battle.evaluate(()=>options(selected).find(a=>a.path&&a.enter==null&&!cityCells.has(a.to)&&a.to!==selected.p)?.to);
    assert.equal(Number.isInteger(move),true);
    await battle.evaluate(i=>tap(i),move);
    await battle.evaluate(i=>tap(i),move);
    await battle.waitForFunction(()=>!busy);
    assert.equal(await battle.evaluate(()=>army[0].p),move);
    const winners=await battle.evaluate(()=>{
     const a=towns.get(sources[0]),b=towns.get(sources[1]),oldA=a.s,oldB=b.s;
     b.s=0;const first=result()?.[0];b.s=oldB;a.s=1;const second=result()?.[0];a.s=oldA;
     return [first,second];
    });
    assert.deepEqual(winners,[0,1]);
    assert.deepEqual(battleErrors,[]);await battle.close();
   }
   assert.deepEqual(errors,[]);await page.close();
  }
  console.log('桌面与手机浏览器测试通过');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
