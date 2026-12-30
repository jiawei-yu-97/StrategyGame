const {chromium}=require('playwright'),assert=require('node:assert/strict');
const root=process.argv[2]||require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'..')+'/').href;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:850}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root+'battle.html?full');
  await page.locator('#launch').click();
  await page.evaluate(()=>document.getElementById('enemyPlan')?.close());
  const site=await page.evaluate(()=>[...towns.values()].find(c=>c.s===player&&!isGate(c.p)).p);
  await page.evaluate(p=>openCity(p,1),site);
  const input=page.getByLabel('步装预算',{exact:true});
  await input.fill('100');
  assert(await input.evaluate(el=>el.validity.valid),'100 must be accepted');
  assert.equal(await input.getAttribute('max'),null);
  assert.notEqual(await page.getByLabel('本城税率 %',{exact:true}).getAttribute('max'),null);
  await page.getByRole('button',{name:'确认更改'}).click();
  assert.equal(await page.evaluate(p=>towns.get(p).budget[0],site),100);
  await page.evaluate(()=>document.getElementById('court').close());
  await page.locator('#menu').click();await page.locator('#saveGame').click();
  await page.waitForFunction(()=>document.getElementById('saveStatus').textContent.includes('已保存'));
  await page.reload();await page.locator('#resumeGame').click();
  assert.equal(await page.evaluate(p=>towns.get(p).budget[0],site),100);
  const aiBudget=await page.evaluate(p=>{
   const c=towns.get(p),u=army.find(u=>u.home===p&&u.k===0);
   u.max=10000;u.hp=1000;c.gear=[0,0,0];c.res=0;c.cash=0;c.policyRound=-1;
   AIEconomy.manage(c.s,[]);return c.budget[0];
  },site);
  assert(Number.isFinite(aiBudget)&&aiBudget>40,'AI budget must be finite and exceed the old cap');
  assert.deepEqual(errors,[]);
  console.log(width,'production budget passed');await page.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
