'use strict';
// Run from the repository root: node tools/test_hanzhong_ui.cjs (requires Playwright and Chrome).
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{for(const width of [1366,375]){
  const page=await browser.newPage({viewport:{width,height:850}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(pathToFileURL(process.cwd()+'/battle.html').href+'?scenario=hanzhong-donghan');
  await page.locator('#launch').click();
  await page.locator('#enemyPlan').evaluate(el=>el.close()).catch(()=>{});
  const map=await page.locator('#map [data-town] text:first-child, #map [data-town] rect + text').allTextContents();
  assert(map.includes('成都（蜀郡）'),JSON.stringify(map));
  assert(map.includes('南郑（汉中郡）'),JSON.stringify(map));
  assert(!map.some(s=>/[郡国尹]([-－])/.test(s)),JSON.stringify(map));
  // SVG text must have rendered glyph extents and no own clipping; off-screen labels are expected on a pannable map.
  const badText=await page.locator('#map [data-town] text').evaluateAll(nodes=>nodes.filter(n=>!n.getBBox().width||getComputedStyle(n).clipPath!=='none').map(n=>n.textContent));
  assert.deepEqual(badText,[]);
  await page.locator('#government').click();
  const prosperity=await page.locator('.courtStats > span').nth(1).innerText();
  assert.match(prosperity,/\d+(?:\.\d{1,2})?$/);
  await page.locator('.cityPickerOpen').click();
  const dialog=page.locator('dialog.cityPicker');await dialog.waitFor({state:'visible'});
  for(const key of ['county','commandery','type']){
   const button=dialog.locator(`.cityPickerSort[data-sort="${key}"]`);
   let previous=await button.locator('..').getAttribute('aria-sort');
   for(let i=0;i<2;i++){
    await button.click();
    const direction=await button.locator('..').getAttribute('aria-sort');
    assert.notEqual(direction,previous);assert(['ascending','descending'].includes(direction));previous=direction;
    const values=await dialog.locator('.cityPickerRow').evaluateAll((rows,key)=>rows.map(row=>row.children[{county:0,commandery:1,type:2}[key]].querySelector('button')?.textContent||row.children[{county:0,commandery:1,type:2}[key]].textContent),key);
    const expected=[...values].sort((a,b)=>a.localeCompare(b,'zh')*(direction==='ascending'?1:-1));
    assert.deepEqual(values,expected,`${key} ${direction}`);
   }
  }
  const bounds=await dialog.boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=width+1,JSON.stringify(bounds));
  await dialog.locator('.cityPickerClose').click();await dialog.waitFor({state:'hidden'});
  await page.locator('.courtTabs').getByRole('button',{name:'政策'}).click();
  await page.locator('.cityPickerOpen').click();
  const other=dialog.locator('.cityPickerRow').filter({has:page.locator('td:nth-child(3)',{hasText:'城池'})}).locator('.cityPickerChoose:not([aria-current])').first();
  const otherName=await other.innerText();await other.click();await dialog.waitFor({state:'hidden'});
  assert((await page.locator('.courtHead h2').innerText()).includes(otherName));
  assert((await page.locator('.courtTabs .on').innerText()).includes('政策'));
  await page.locator('.cityPickerOpen').click();
  await dialog.locator('.cityPickerChoose').filter({hasText:'成都'}).click();await dialog.waitFor({state:'hidden'});
  assert((await page.locator('.courtHead h2').innerText()).includes('成都'));
  assert((await page.locator('.courtTabs .on').innerText()).includes('政策'));
  const price=page.locator('.grainPanel .gpStat').filter({has:page.locator('small',{hasText:'粮价'})});
  const label=await price.innerText();
  const actual=await page.evaluate(()=>Math.round(1/Grain.marketPrice([...towns.values()].find(c=>place(c.p).includes('成都')))).toLocaleString());
  assert(label.includes('1 贯 = '+actual+' 粮'),label);
  for(const label of ['税金','净收入']){
   const value=await page.locator('.pchip').filter({has:page.locator('small',{hasText:label})}).first().locator('b').first().innerText();
   assert.match(value,/^[+-]?[\d,]+(?:\.\d{1,2})?(?: 贯)?$/,`${label}: ${value}`);
  }
  assert.deepEqual(errors,[]);console.log(`OK · 汉中地图、城池排序、粮价和小数 · ${width}px`);
  await page.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
