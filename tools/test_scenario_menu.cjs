const {chromium}=require('playwright'),assert=require('node:assert/strict');
const root=process.argv[2]||require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'..')+'/').href;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:850}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root+'index.html');
  const cards=page.locator('section details');
  assert.equal(await cards.count(),7);
  assert(await cards.evaluateAll(a=>a.every((d,i)=>!i||d.offsetTop>a[i-1].offsetTop)));
  for(const card of await cards.all()){
   await card.locator('summary').click();
   assert.equal(await card.locator('a:visible').count(),2)
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const links=await cards.locator('a').evaluateAll(list=>list.map(a=>a.href));
  for(const url of links){
   await page.goto(url+(url.includes('?')?'&':'?')+'release');assert.deepEqual(errors,[]);
   await page.locator('#launch').click({timeout:4000});assert.deepEqual(errors,[]);
   assert(await page.evaluate(()=>towns.size>=9&&army.length>0));
   if(url.includes('shu')&&url.includes('full')){
    await page.evaluate(()=>openCity(city,3));assert.deepEqual(errors,[]);
    await page.evaluate(()=>document.getElementById('court').close());
    await page.locator('#menu').click();await page.locator('#saveGame').click();
    await page.waitForFunction(()=>document.getElementById('saveStatus').textContent.includes('已保存'),null,{timeout:4000});
    await page.reload();await page.locator('#resumeGame').click();assert.deepEqual(errors,[]);
    assert(await page.evaluate(()=>towns.get(anchor('南郑')).s===2))
   }
  }
  await page.goto(root+'design.html#scenario/playable');await page.waitForTimeout(300);
  assert.deepEqual(errors,[]);assert.equal(await page.locator('#playable table a').count(),14);
  await page.locator('#search').fill('街亭');
  await page.locator('#results a[href="#scenario/playable"]').first().click({timeout:3500});
  await page.goto(root+'design.html#talent');await page.locator('#cast').selectOption({label:'刘备入蜀'});
  await page.locator('#group').selectOption({label:'张鲁军'});
  assert((await page.locator('#list').innerText()).includes('张鲁'));
  assert.deepEqual(errors,[]);console.log(width,'passed');await page.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
