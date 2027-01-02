const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),assert=require('node:assert/strict');
const root=process.argv[2]||require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'..')+'/').href;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:850}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root+'index.html');
  const catalog=await page.evaluate(()=>StudioScenarioRuntime.catalog());
  const firstLive=await page.evaluate(()=>liveScenarios[0]);
  const cards=page.locator('section > a:not([href*="art=han-v2"])');
  const art=page.locator('section > a[href*="art=han-v2"]');
  assert.equal(await art.count(),catalog.some(row=>row.id==='hanzhong-donghan')?1:0);
  if(await art.count()) assert.match(await art.innerText(),/汉中之战（美术v2）/);
  assert.equal(await cards.count(),catalog.length);
  assert(await cards.evaluateAll(a=>a.every((d,i)=>!i||d.offsetTop>a[i-1].offsetTop)));
  for(const [i,card] of (await cards.all()).entries()){
   const row=catalog[i];
   assert.equal((await card.locator('small').innerText()).trim(),String(row.year).match(/\d+(?:[–-]\d+)?\s*年/)?.[0]||String(row.year));
   assert.equal((await card.locator('h3').innerText()).trim(),row.title);
   assert.equal((await card.locator('b').innerText()).trim(),row.mode==='battle'?'战斗版':'完全版');
   const url=new URL(await card.getAttribute('href'),page.url());
   assert.equal(url.pathname.split('/').pop(),'battle.html');
   assert.equal(url.searchParams.get('scenario'),row.id==='hanzhong'?null:row.id);
   assert(!url.searchParams.has('full'))
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const links=await cards.evaluateAll(list=>list.map(a=>a.href));
  await page.goto(root+'battle.html');
  assert.equal(await page.evaluate(()=>scenarioId),firstLive,'无参数开局应使用首个上架剧本');
  await page.locator('#launch').click({timeout:4000});
  assert(await page.evaluate(()=>army.length>0),'默认开局应能实际初始化');
  assert.deepEqual(errors,[]);
  for(const [i,url] of links.entries()){
   await page.goto(root+'index.html');
   await page.evaluate(()=>sessionStorage.clear());
   const target=url+(url.includes('?')?'&':'?')+'release'+(catalog[i].mode==='battle'?'&full':'');
   await Promise.all([page.waitForURL(target),page.evaluate(href=>{const a=document.createElement('a');a.href=href;document.body.append(a);a.click()},target)]);assert.deepEqual(errors,[]);
   assert.equal(await page.evaluate(()=>campaign),catalog[i].mode==='full');
   await page.locator('#launch').click({timeout:4000});assert.deepEqual(errors,[]);
   assert(await page.evaluate(()=>towns.size>=9&&army.length>0));
   if(new URL(url).searchParams.get('scenario')==='shu'){
    await page.evaluate(()=>openCity(city,3));assert.deepEqual(errors,[]);
    await page.evaluate(()=>document.getElementById('court').close());
    await page.locator('#menu').click();await page.locator('#saveGame').click();
    await page.waitForFunction(()=>document.getElementById('saveStatus').textContent.includes('已保存'),null,{timeout:4000});
    await page.goto(root+'index.html');await page.evaluate(()=>sessionStorage.clear());
    await Promise.all([page.waitForURL(target),page.evaluate(href=>{const a=document.createElement('a');a.href=href;document.body.append(a);a.click()},target)]);
    await page.locator('#resumeGame').click();assert.deepEqual(errors,[]);
    assert(await page.evaluate(()=>towns.get(anchor('南郑')).s===2))
   }
  }
  await page.goto(root+'design.html#scenario/playable');await page.waitForTimeout(300);
  assert.deepEqual(errors,[]);assert.equal(await page.locator('#playable table a').count(),catalog.length);
  await page.locator('#search').fill('刘备入蜀');
  await page.locator('#results a[href="#scenario/playable"]').first().click({timeout:3500});
  await page.goto(root+'design.html#talent');await page.locator('#cast').selectOption({label:'刘备入蜀'});
  await page.locator('#group').selectOption({label:'张鲁军'});
  assert((await page.locator('#list').innerText()).includes('张鲁'));
  assert.deepEqual(errors,[]);console.log(width,'passed');await page.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
