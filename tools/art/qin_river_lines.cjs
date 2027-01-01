'use strict';
// Project the authoritative Natural Earth reference lines through the map grid.
const grid = require('../../asia-grid.js');
require('../../asia-history.js');
const [left, top, width, height] = process.argv.slice(2).map(Number);
const lines = [];
for (const river of globalThis.AsiaHistory.rivers) {
  if (river.kind !== 'modern-reference') continue;
  const points = river.points.map(([lon, lat]) => {
    const [x, y] = grid.project(lon, lat);
    return [(x-grid.origin[0])/grid.dx-left+0.5,
            (grid.origin[1]-y)/grid.dy-top+0.5];
  });
  if (points.some(([x,y]) => x >= -2 && x <= width+2 && y >= -2 && y <= height+2))
    lines.push({name: river.name, points});
}
process.stdout.write(JSON.stringify(lines));
