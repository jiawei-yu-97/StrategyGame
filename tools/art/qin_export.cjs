'use strict';
// Export a small experimental region using the same editor data and class mapping as render_asia_game.cjs.
const fs = require('node:fs');
const grid = require('../../asia-grid.js');
const editor = require('../../asia-editor.js');
const terrainCover = require('../asia-render-cover.cjs');
const src = JSON.parse(fs.readFileSync(process.argv[2] || 'maps/东亚主地图.asia', 'utf8'));
editor.validateSave(src, grid);
if (src.n !== grid.n || src.m !== grid.m || src.base?.height?.length !== grid.n * grid.m || src.base?.terrain?.length !== grid.n * grid.m) throw Error('invalid source dimensions');
editor.reconcileWater(src, grid);
const left=584, top=300, width=48, height=32, pad=4;
const out={left,top,width,height,pad,gridWidth:grid.n,heightData:[],cover:[],water:[]};
for(let y=top-pad;y<top+height+pad;y++) {
 const hr=[], cr=[], wr=[];
 for(let x=left-pad;x<left+width+pad;x++) {
  const k=y*grid.n+x, cell=editor.cell(src,src.base,k), surface=src.base.surface?.[k];
  hr.push(Math.max(0,cell.height));
  const c = terrainCover(cell, surface, src.base.terrain[k], grid.inside(k));
  cr.push(c); wr.push(c===80 ? 1 : 0);
 }
 out.heightData.push(hr);out.cover.push(cr);out.water.push(wr);
}
const positions = [...(src.sites || []).map(s => ({name:s.displayName || s.name, k:s.k, kind:'site'})), ...(src.mapNames || []).map(s => ({name:s.text, k:grid.at(s.lon,s.lat), kind:'label'}))];
out.sites=positions.filter(s=>Number.isInteger(s.k) && s.k>=0).map(s=>{const x=s.k%grid.n,y=Math.floor(s.k/grid.n); return {name:s.name,kind:s.kind,col:x,row:y,pixelX:(x-left+.5)*48,pixelY:(y-top+.5+(x&1)*.5)*48};}).filter(s=>s.col>=left && s.col<left+width && s.row>=top && s.row<top+height);
process.stdout.write(JSON.stringify(out));
