'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const context=vm.createContext({});
for(const file of ['officers.js',...require('./scenario_source.cjs').files,'officer-history.js']){
 vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
}
const run=code=>vm.runInContext(code,context);
const result=run('OfficerHistory.list(officers)');
assert.equal(result.length,run('Object.keys(officers).length'));
assert.equal(new Set(result.map(p=>p.id)).size,result.length);
assert(result.every(p=>p.name&&Array.isArray(p.career)&&Array.isArray(p.gameReferences)));
assert(result.some(p=>p.gameReferences.length));
assert(result.find(p=>p.name==='诸葛亮').gameReferences.some(r=>r.scenarioId==='qishan'));
assert(result.every(p=>p.gameReferences.every(r=>r.scenarioId&&r.role)));
const fixture=run(`OfficerHistory.list({甲:{faction:'蜀'},乙:{}},{
 sources:[{甲:{birth:100,origin:'某郡',career:[{from:120,source:'甲传'}]}},
          {甲:{death:160,career:[{from:120,source:'甲传'}]}}],
 gameReferences:{}
})`);
assert.equal(fixture[0].birth,100);
assert.equal(fixture[0].death,160);
assert.equal(fixture[0].faction,'蜀');
assert.equal(fixture[0].career.length,1);
assert.equal(fixture[0].career[0].to,null);
assert.equal(fixture[0].career[0].status,'pending');
assert.equal(fixture[1].origin,null);
assert.equal(fixture[1].faction,null);
const sources=run(`OfficerHistory.list({甲:{}},{gameReferences:{},sources:[
 {甲:{birth:100,source:{birth:'甲书'}}},
 {甲:{origin:'某郡',source:{origin:'乙书'}}}
]})`)[0].source;
assert.equal(sources.birth,'甲书');
assert.equal(sources.origin,'乙书');
const metadata=run(`OfficerHistory.list({甲:{}},{gameReferences:{},sources:[
 {甲:{missingReason:'无生年记载',career:[{from:null,to:null,excerpt:'本传摘录',phase:'早期',missingReason:'无确年'}]}}
]})`)[0];
assert.equal(metadata.missingReason,'无生年记载');
assert.equal(metadata.career[0].from,null);
assert.equal(metadata.career[0].to,null);
assert.equal(metadata.career[0].excerpt,'本传摘录');
assert.equal(metadata.career[0].phase,'早期');
assert.equal(metadata.career[0].missingReason,'无确年');
const statuses=run(`OfficerHistory.list({甲:{}},{gameReferences:{},sources:[
 {甲:{birth:100,fieldStatus:{birth:'pending'}}},
 {甲:{origin:'某郡',fieldStatus:{origin:'verified'}}}
]})`)[0].fieldStatus;
assert.equal(statuses.birth,'pending');
assert.equal(statuses.origin,'verified');
const sourceFile=path.join(root,'officer-history-sources.js');
if(fs.existsSync(sourceFile)){
 vm.runInContext(fs.readFileSync(sourceFile,'utf8'),context,{filename:sourceFile});
 const profiles=run('OfficerHistory.list(officers)');
 assert.equal(profiles.length,result.length);
 const jiang=profiles.find(p=>p.name==='姜维');
 assert(jiang.career.some(c=>c.faction==='曹魏'||c.faction==='魏'));
 assert(jiang.career.some(c=>c.faction==='蜀汉'||c.faction==='蜀'));
 const ju=profiles.find(p=>p.name==='句扶');
 assert(ju.career.some(c=>c.from===null&&c.to===null));
 assert(ju.career.every(c=>c.region===null));
}
console.log('武将档案测试通过，共 '+result.length+' 人，'+result.filter(p=>p.gameReferences.length).length+' 人有游戏参考');
