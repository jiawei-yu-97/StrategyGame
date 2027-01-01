'use strict';
// The palette classes used by the East Asia game renderer.
module.exports = function terrainCover(cell, surface, baseTerrain, inside) {
 if (!inside) return 0;
 if (cell.water || (surface === 210 && cell.terrain === baseTerrain)) return 80;
 if (cell.terrain === 2) return 50;
 if (cell.terrain === 4 || cell.cover === 4) return 10;
 if (cell.terrain === 6 || cell.terrain === 8 || surface >= 200 && surface < 210) return 40;
 if (surface === 220) return 70;
 if (surface >= 160 && surface <= 180) return 90;
 return cell.terrain === 1 || cell.terrain === 7 ? 20 : 30;
};
