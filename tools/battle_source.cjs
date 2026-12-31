const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const map=read('battle.html').match(/<script id="scenario-map" src="([^"]+)"/)[1];
module.exports=(prepare='')=>read(map.split('?')[0])+'\n'+require('./scenario_source.cjs').source()+'\n'+read('place-name.js')+'\n'+read('battle-water.js')+'\n'+prepare+'\n'+read('battle.js');
