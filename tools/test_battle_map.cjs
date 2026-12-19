const assert=require('node:assert/strict'),fs=require('node:fs');
const load=require('./battle_source.cjs');
const libs=['officers','domestic','siege','policy'].map(f=>fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
function check(){
 init();
 assert.equal(new Set(army.map(u=>u.p)).size,campaign?3:army.length);
 assert.equal(locations[city],'南郑');
 assert.equal(locations[gate],'阳平关');
 assert.equal(land[gate],'关隘');
 assert(sources.every(i=>distances(exits.get(i))[gate]!=null));
 if(campaign)assert(army.every(u=>u.home===anchor(roster[u.id][2])));
 else assert(army.every(u=>pass(u.p)&&lines[u.s][u.p]));
 return [city,gate]
}
for(const search of ['','?full']){
 const run=prep=>new Function('location','assert',load(prep)+'\n'+libs+'\nreturn ('+check.toString()+')()')({search},assert);
 const original=run('');
 const moved=run(`
  battleMap.sites.reverse();
  for(const site of battleMap.sites){
   if(['南郑','阳平关'].includes(site.name)){
    site.x+=2;site.tiles=site.tiles.map(i=>i+2);
   }
  }
 `);
 assert.deepEqual(moved,original.map(i=>i+2))
}
console.log('OK: both scenarios follow relocated sites');
