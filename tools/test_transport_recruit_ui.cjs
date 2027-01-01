'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url=pathToFileURL(path.resolve(__dirname,'../battle.html'));url.search='?map=hanzhong&full';await page.goto(url.href);await page.locator('#faction').selectOption({index:0});await page.locator('#launch').click();assert.equal(await page.evaluate(()=>scenarioId),'hanzhong-donghan');assert.equal(await page.evaluate(()=>player),0);
  const plan=page.locator('#enemyPlan[open]');if(await plan.count())await plan.locator('button').click();
  const city=await page.evaluate(()=>{const c=[...towns.values()].find(c=>c.s===player&&!isGate(c.p));c.res=10000;c.gear[0]=10000;for(let i=0;i<20;i++)recruit(c,0,10);openCity(c.p);return c.p});
  async function create(kind){await page.getByRole('button',{name:'组建部队'}).click();const d=page.getByRole('dialog',{name:'组建部队'});await d.locator('.gui-select-button').click();await d.getByRole('option',{name:kind,exact:true}).click();await d.getByLabel('组建人数').fill('20');await d.getByRole('button',{name:'组建',exact:true}).click();return page.evaluate(()=>army.at(-1).id)}
  await page.locator('.troopBar .gui-select').last().locator('.gui-select-button').click();await page.getByRole('option',{name:'兵力',exact:true}).click();
  const direct=await create('运输队');assert.equal(await page.locator('.troopBar .gui-select').last().locator('.gui-select-button').innerText(),'兵力');assert.match(await page.locator(`[data-troop="${direct}"]`).innerText(),/运输 · 20/);assert(await page.locator(`[data-troop="${direct}"]`).evaluate(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return el.classList.contains("on")&&r.left>=p.left-1&&r.right<=p.right+1&&r.top>=-1&&r.bottom<=innerHeight+1}));
  async function checkTransport(id){await page.locator(`[data-troop="${id}"]`).click();const detail=page.getByRole('dialog',{name:'部队详情'});assert(await detail.isVisible());await detail.getByRole('button',{name:'装卸…'}).click();const cargo=page.getByRole('dialog',{name:'装卸'});assert(await cargo.isVisible());await cargo.getByRole('button',{name:'取消'}).click();await detail.getByLabel('关闭部队详情').click()}
  await checkTransport(direct);
  await page.evaluate(id=>{delete army[id].carriedGear},direct);await checkTransport(direct);
  const foot=await create('步兵');await page.locator(`[data-troop="${foot}"]`).click();await page.getByRole('dialog',{name:'部队详情'}).getByRole('button',{name:'转运输队'}).click();
  assert.match(await page.locator(`[data-troop="${foot}"]`).innerText(),/运输 · 20/);
  await page.getByRole('dialog',{name:'部队详情'}).getByLabel('关闭部队详情').click();
  for(const sort of ['兵种','兵力','组织度','方针','等级']){const selector=page.locator('.troopBar .gui-select').last();await selector.locator('.gui-select-button').click();await page.getByRole('option',{name:sort,exact:true}).click();assert.equal(await page.locator(`[data-troop="${direct}"]`).count(),1);assert.equal(await page.locator(`[data-troop="${foot}"]`).count(),1)}
  await page.getByRole('button',{name:'组建部队'}).click();const limitDialog=page.getByRole('dialog',{name:'组建部队'});await limitDialog.getByLabel('组建人数').fill('999999');await limitDialog.getByRole('button',{name:'组建',exact:true}).click();assert.match(await limitDialog.locator('.recruitMsg').innerText(),/上限/);await limitDialog.getByRole('button',{name:'取消'}).click();
  const state=await page.evaluate(({direct,foot,city})=>[direct,foot].map(id=>{const u=army[id];return {id:u.id,k:u.k,hp:u.hp,home:u.home,leader:generals[id],visible:stationed(towns.get(city)).includes(u)}}),{direct,foot,city});
  assert.deepEqual(state.map(({k,hp,home,leader,visible})=>({k,hp,home,leader,visible})),Array(2).fill({k:3,hp:20,home:city,leader:'',visible:true}));assert.deepEqual(errors,[]);await page.close();console.log('Transport recruitment UI passed',viewport);
 }
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
