'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const api=require('../hanzhong-roster.js');
const career=(from,to,faction,status='verified')=>({from,to,faction,status});
const profiles=[
 {name:'甲',career:[career(215,219,'刘备集团')]},
 {name:'乙',career:[career(215,219,'曹操')]},
 {name:'丙',career:[career(215,219,'刘备'),career(217,218,'曹操')]},
 {name:'丁',career:[career(null,null,'刘备')]},
 {name:'戊',career:[career(215,219,'曹操','pending')]},
 {name:'己',birth:180,death:216,fieldStatus:{birth:'verified',death:'verified'},career:[career(215,219,'刘备')]},
 {name:'庚',birth:180,death:230,fieldStatus:{birth:'verified',death:'verified'},career:[career(210,215,'刘备'),career(220,225,'刘备'),career(null,null,'刘备')]},
 {name:'辛',birth:180,death:230,fieldStatus:{birth:'pending',death:'verified'},career:[career(210,215,'刘备'),career(220,225,'刘备')]}
];
assert.deepEqual(api.assign(217,{profiles}),[['甲','庚','辛'],['乙']]);
assert.deepEqual(api.details(217,{profiles}).inferred,[['庚','辛'],[]]);
assert.deepEqual(api.assign(217,{profiles,assigned:[['乙'],['甲']]}),[['乙','庚','辛'],['甲']]);
assert.throws(()=>api.assign(217,{profiles,assigned:[['甲'],['甲']]}));
assert.throws(()=>api.assign('217',{profiles}));
assert.deepEqual(api.assign(220,{profiles}),[['庚','辛'],[]]);
const root=path.resolve(__dirname,'..'),context=vm.createContext({});
for(const file of ['officers.js',...require('./scenario_source.cjs').files,'officer-history.js','officer-history-sources.js','hanzhong-roster.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const result=vm.runInContext('HanzhongRoster.details(217)',context);
assert.equal(new Set(result.lists.flat()).size,result.lists.flat().length);
console.log('汉中履历分配测试通过：217 年刘方 '+result.lists[0].length+' 人，曹方 '+result.lists[1].length+' 人；推定 '+result.inferred.flat().length+' 人。');

for(const file of ['maps/asia-v2.js','asia-strategic.js','asia-map-crop.js','hanzhong-v2.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const opening=vm.runInContext(`(()=>{
 const s=HanzhongV2,people=[...s.troops,...s.free].join(' ').split(/\\s+/).filter(Boolean);
 for(const [,gov] of Object.values(districts['hanzhong-v2']))if(gov!==actingGovernor)people.push(gov);
 return [people.length,new Set(people).size,people.every(n=>!!officers[n]),s.free.slice(0,2).map(row=>row.split(' ').length),s.bases.every(n=>AsiaV03Map.sites.some(site=>site.name===n))]
})()`,context);
assert.equal(opening[0],opening[1]);assert.ok(opening[2]&&opening[4]);assert.ok(opening[3].every(count=>count>10));
