'use strict';
// Export the East Asia editor save through the game terrain shader.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const grid = require('../asia-grid.js');
const editor = require('../asia-editor.js');
require('../asia-history.js');

const root = path.resolve(__dirname, '..');
const detailed = process.argv.includes('--hanzhong');
const master = process.argv.includes('--master');
const art = process.argv.includes('--art');
const tiled = process.argv.includes('--tile');
const [inputArg, outputArg, leftArg, topArg, nArg, mArg] = process.argv.slice(2).filter(arg => !['--hanzhong','--art','--master','--tile'].includes(arg));
const tileBounds = tiled ? {left:Number(leftArg),top:Number(topArg),n:Number(nArg),m:Number(mArg)} : null;
if (tiled && (!art || !master || !Object.values(tileBounds).every(Number.isInteger) || tileBounds.left < 0 || tileBounds.top < 0 || tileBounds.n <= 0 || tileBounds.m <= 0 || tileBounds.left + tileBounds.n > grid.n || tileBounds.top + tileBounds.m > grid.m || tileBounds.left % 2)) throw Error('--tile requires --master --art and valid bounds with an even left column');
if (art && !outputArg?.endsWith('.png')) throw Error('--art 需要独立的 PNG 输出路径');
const input = path.resolve(inputArg || path.join(root, 'maps', '东亚地图V2.asia'));
const output = path.resolve(outputArg || path.join(root, 'maps', detailed ? 'asia-v2-hanzhong-game.webp' : 'asia-v2-game.webp'));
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

function hanzhongBounds() {
 const context = vm.createContext({});
 for (const file of master ? ['maps/asia-hanzhong.js'] : ['officers.js', ...require('./scenario_source.cjs').files, 'maps/asia-v2.js', 'asia-strategic.js', 'asia-map-crop.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, {filename:file});
 }
 const map = vm.runInContext(master ? 'AsiaV03Map' : 'AsiaMapCrop.hanzhong(AsiaV03Map, rules)', context);
 const first = map.localLookup[0];
 if (art) {
  const waters = {};
  map.localLookup.forEach((k, i) => {
   const water = editor.cell(source, base, k).water;
   if (water) waters[i] = water;
  });
  fs.writeFileSync(output + '.json', JSON.stringify({n:map.n, m:map.m, waters}));
 }
 return {left:first % grid.n, top:Math.floor(first / grid.n), n:map.n, m:map.m};
}

function detailTiles({left, top, n, m}) {
 const keys = new Set();
 for (let row = top; row <= top + m; row++) {
  for (let col = left; col <= left + n; col++) {
   const [lon, lat] = grid.unproject(grid.origin[0] + col * grid.dx, grid.origin[1] - row * grid.dy);
   keys.add(Math.floor((lon - 60) / 2) + '_' + Math.floor((57 - lat) / 2));
  }
 }
 return Array.from(keys).filter(key => {
  if (!tiled || fs.existsSync(path.join(root, 'maps/asia-tiles', key + '.js'))) return true;
  const [x,y] = key.split('_').map(Number);
  if (x >= 0 && x < 43 && y >= 0 && y < 24) throw Error('缺少东亚精细地形瓦片 ' + key);
  return false; // Outside the geographic extent of the supplied detailed raster.
 }).map(key => {
  const text = fs.readFileSync(path.join(root, 'maps/asia-tiles', key + '.js'), 'utf8');
  const data = text.match(/'([A-Za-z0-9+/=]+)'/)[1];
  return [key, data];
 });
}

async function render() {
 const browser = await chromium.launch({channel:'chrome'});
 try {
  const page = await browser.newPage();
  await page.addScriptTag({content:'const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));'});
  await page.addScriptTag({path:path.join(root, 'editor-atlas.js')});
  await page.addScriptTag({path:path.join(root, 'asia-grid.js')});
  const bounds = tiled ? tileBounds : detailed ? hanzhongBounds() : {left:0, top:0, n:grid.n, m:grid.m};
  if (tiled) {
   const waters = {};
   for (let row=0; row<bounds.m; row++) for (let col=0; col<bounds.n; col++) { const k=(bounds.top+row)*grid.n+bounds.left+col; const water=editor.cell(source,base,k).water; if (water) waters[row*bounds.n+col]=water; }
   fs.writeFileSync(output+'.json', JSON.stringify({n:bounds.n,m:bounds.m,waters}));
  }
  const tiles = detailed || tiled ? detailTiles(bounds) : [];
  const result = await page.evaluate(async ({bounds:{left, top, n, m}, height, slope, cover, rivers, tiles, art, master, tiled, edits}) => {
   const {n:columns, dx, dy, origin, unproject} = AsiaGrid;
   const cells = document.createElement('canvas');
   cells.width = n;
   cells.height = m;
   const cellContext = cells.getContext('2d');
   const pixels = cellContext.createImageData(n, m);
   const globalIndex = i => (top + Math.floor(i / n)) * columns + left + i % n;
   const raster = {width:n, heightAt:i => height[globalIndex(i)], slopeAt:i => slope[globalIndex(i)]};
   for (let i = 0; i < n * m; i++) {
    const k = globalIndex(i);
    if (cover[k] === 80 && tiled) Atlas.terrain(pixels.data, i, height[k], 30, true, raster);
    else if (cover[k] === 80) pixels.data.set([56, 136, 157, 255], i * 4);
    else if (cover[k]) Atlas.terrain(pixels.data, i, height[k], cover[k], true, raster);
   }
   cellContext.putImageData(pixels, 0, 0);

   const image = document.createElement('canvas');
   const cellWidth = tiled ? 42 : tiles.length ? (art ? 42 : 31) : 6;
   const cellHeight = tiled ? 36 : tiles.length ? (art ? 36 : 27) : 7;
   image.width = n * cellWidth;
   image.height = Math.ceil((m + .5) * cellHeight);
   const ctx = image.getContext('2d');
   ctx.fillStyle = '#17282b';
   ctx.fillRect(0, 0, image.width, image.height);
   for (let col = 0; col < n; col++) {
    ctx.drawImage(cells, col, 0, 1, m,
     col * cellWidth, (col & 1) * cellHeight / 2, cellWidth, m * cellHeight);
   }
   if (tiles.length) {
    const detail = new Map();
    const decode = document.createElement('canvas');
    decode.width = decode.height = 722;
    const decoder = decode.getContext('2d', {willReadFrequently:true});
    for (const [key, data] of tiles) {
     const tile = new Image();
     tile.src = 'data:image/webp;base64,' + data;
     await tile.decode();
     decoder.drawImage(tile, 0, 0);
     detail.set(key, decoder.getImageData(0, 0, 722, 722).data);
    }
    const surface = ctx.getImageData(0, 0, image.width, image.height);
    const elevations = new Int16Array(image.width * image.height);
    const classes = new Uint8Array(elevations.length);
    const slopes = new Uint8Array(elevations.length);
    const sampleHeight = (data, index) => data[index] * 256 + data[index + 1] - 1024;
    for (let y = 0; y < image.height; y++) {
     for (let x = 0; x < image.width; x++) {
      const [lon, lat] = unproject(origin[0] + (left + (x + .5) / cellWidth - .5) * dx,
       origin[1] - (top + (y + .5) / cellHeight - .5) * dy);
      const gx = (lon - 60) * 360, gy = (57 - lat) * 360;
      const tx = Math.floor(gx / 720), ty = Math.floor(gy / 720);
      const data = detail.get(tx + '_' + ty);
      if (!data) { if (tiled) continue; throw new Error('缺少汉中精细地形瓦片 ' + tx + '_' + ty); }
      const p = 4 * ((Math.floor(gy - ty * 720) + 1) * 722 + Math.floor(gx - tx * 720) + 1);
      const i = y * image.width + x;
      elevations[i] = Math.max(0, sampleHeight(data, p));
      classes[i] = data[p + 2];
      slopes[i] = Math.atan(Math.hypot(
       (sampleHeight(data, p + 4) - sampleHeight(data, p - 4)) / (618 * Math.cos(lat * Math.PI / 180)),
       (sampleHeight(data, p + 2888) - sampleHeight(data, p - 2888)) / 618)) * 180 / Math.PI;
     }
    }
    const detailRaster = {width:image.width, heightAt:i => elevations[i], slopeAt:i => slopes[i]};
    for (let i = 0; i < elevations.length; i++) {
     const p = i * 4;
     if (tiled && !classes[i]) continue;
     if (art || master) {
      const col = Math.floor(i % image.width / cellWidth);
      const row = Math.floor(Math.floor(i / image.width) / cellHeight - (col & 1) / 2);
      const k = (top + row) * columns + left + col;
      if (row >= 0 && row < m && edits[k]) {
       if (edits[k].height != null) elevations[i] = height[k];
       if (edits[k].terrain != null) classes[i] = cover[k];
      }
     }
     if (tiled && classes[i] === 80) classes[i] = 30;
     if (!tiled && (classes[i] === 80 || surface.data[p] === 56 && surface.data[p + 1] === 136 && surface.data[p + 2] === 157)) {
      surface.data.set([56, 136, 157, 255], p);
     } else {
      Atlas.terrain(surface.data, i, elevations[i], classes[i], true, detailRaster);
     }
    }
    ctx.putImageData(surface, 0, 0);
   }
   ctx.lineCap = ctx.lineJoin = 'round';
   ctx.beginPath();
   for (const points of rivers) {
    points.forEach(([x, y], index) => {
     if (index === 0) ctx.moveTo((x - left) * cellWidth, (y - top) * cellHeight);
     else ctx.lineTo((x - left) * cellWidth, (y - top) * cellHeight);
    });
   }
   ctx.lineWidth = tiles.length ? 4 : 2.4;
   ctx.strokeStyle = '#defbffb0';
   ctx.stroke();
   ctx.lineWidth = tiles.length ? 2.5 : 1.4;
   ctx.strokeStyle = '#0069ab';
   ctx.stroke();

   const url = art ? image.toDataURL('image/png') : image.toDataURL('image/webp', .92);
   if (art && url.startsWith('data:image/png')) return {width:image.width,height:image.height,data:url.split(',')[1]};
   if (!url.startsWith('data:image/webp;base64,')) throw new Error('WebP 编码失败');
   return {width:image.width, height:image.height, data:url.split(',')[1]};
  }, {bounds, height, slope, cover, rivers, tiles, art, master, tiled, edits:art || master ? source.edits : {}});
  fs.writeFileSync(output, Buffer.from(result.data, 'base64'));
  console.log(`${bounds.n} × ${bounds.m} cells → ${result.width} × ${result.height} · ${output}`);
 } finally {
  await browser.close();
 }
}

render().catch(error => { console.error(error); process.exitCode = 1; });
