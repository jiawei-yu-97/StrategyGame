'use strict';
// Export the East Asia editor save through the game terrain shader.
const fs = require('node:fs');
const path = require('node:path');
const grid = require('../asia-grid.js');
const editor = require('../asia-editor.js');
require('../asia-history.js');

const root = path.resolve(__dirname, '..');
const input = path.resolve(process.argv[2] || path.join(root, 'maps', '东亚地图V2.asia'));
const output = path.resolve(process.argv[3] || path.join(root, 'maps', 'asia-v2-game.webp'));
const source = JSON.parse(fs.readFileSync(input, 'utf8'));
editor.validateSave(source, grid);
const base = source.base;
const size = grid.n * grid.m;
if (source.n !== grid.n || source.m !== grid.m ||
    base?.height?.length !== size || base?.terrain?.length !== size) {
 throw new Error('东亚主图底图或行列数无效');
}
editor.reconcileWater(source, grid);
const height = [], slope = [], cover = [];
for (let k = 0; k < size; k++) {
 const cell = editor.cell(source, base, k);
 const surface = base.surface?.[k];
 height.push(Math.max(0, cell.height));
 slope.push(base.slope?.[k] || 0);
 if (!grid.inside(k)) cover.push(0);
 else if (cell.water || (surface === 210 && cell.terrain === base.terrain[k])) cover.push(80);
 else if (cell.terrain === 2) cover.push(50);
 else if (cell.terrain === 4 || cell.cover === 4) cover.push(10);
 else if (cell.terrain === 6 || cell.terrain === 8 || surface >= 200 && surface < 210) cover.push(40);
 else if (surface === 220) cover.push(70);
 else if (surface >= 160 && surface <= 180) cover.push(90);
 else cover.push(cell.terrain === 1 || cell.terrain === 7 ? 20 : 30);
}

const rivers = globalThis.AsiaHistory.rivers.map(river => river.points.map(point => {
 const [x, y] = grid.project(...point);
 return [(x - grid.origin[0]) / grid.dx + .5, (grid.origin[1] - y) / grid.dy + .5];
}));
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || '../dist/lib/playwright/driver/package');

async function render() {
 const browser = await chromium.launch({channel:'chrome'});
 try {
  const page = await browser.newPage();
  await page.addScriptTag({content:'const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));'});
  await page.addScriptTag({path:path.join(root, 'editor-atlas.js')});
  const result = await page.evaluate(({n, m, height, slope, cover, rivers}) => {
   const cells = document.createElement('canvas');
   cells.width = n;
   cells.height = m;
   const cellContext = cells.getContext('2d');
   const pixels = cellContext.createImageData(n, m);
   const raster = {width:n, heightAt:i => height[i], slopeAt:i => slope[i]};
   for (let i = 0; i < height.length; i++) {
    if (cover[i] === 80) pixels.data.set([56, 136, 157, 255], i * 4);
    else if (cover[i]) Atlas.terrain(pixels.data, i, height[i], cover[i], true, raster);
   }
   cellContext.putImageData(pixels, 0, 0);

   const image = document.createElement('canvas');
   const cellWidth = 6, cellHeight = 7;
   image.width = n * cellWidth;
   image.height = Math.ceil((m + .5) * cellHeight);
   const ctx = image.getContext('2d');
   ctx.fillStyle = '#17282b';
   ctx.fillRect(0, 0, image.width, image.height);
   for (let col = 0; col < n; col++) {
    ctx.drawImage(cells, col, 0, 1, m,
     col * cellWidth, (col & 1) * cellHeight / 2, cellWidth, m * cellHeight);
   }
   ctx.lineCap = ctx.lineJoin = 'round';
   ctx.beginPath();
   for (const points of rivers) {
    points.forEach(([x, y], index) => {
     if (index === 0) ctx.moveTo(x * cellWidth, y * cellHeight);
     else ctx.lineTo(x * cellWidth, y * cellHeight);
    });
   }
   ctx.lineWidth = 2.4;
   ctx.strokeStyle = '#defbffb0';
   ctx.stroke();
   ctx.lineWidth = 1.4;
   ctx.strokeStyle = '#0069ab';
   ctx.stroke();

   const url = image.toDataURL('image/webp', .92);
   if (!url.startsWith('data:image/webp;base64,')) throw new Error('WebP 编码失败');
   return {width:image.width, height:image.height, data:url.split(',')[1]};
  }, {n:grid.n, m:grid.m, height, slope, cover, rivers});
  fs.writeFileSync(output, Buffer.from(result.data, 'base64'));
  console.log(`${grid.n} × ${grid.m} cells → ${result.width} × ${result.height} WebP · ${output}`);
 } finally {
  await browser.close();
 }
}

render().catch(error => { console.error(error); process.exitCode = 1; });
