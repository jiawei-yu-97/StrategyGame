const assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../domestic.js'),'utf8');
const office=source.slice(source.indexOf('const commandersIn='),source.indexOf('function leaveCity('));
new Function('assert',`
 const actingGovernor='代理太守',generals=['甲',''],units=[{id:0},{id:1}];
 const stationed=()=>units,assign=(u,n)=>{generals[u.id]=n};
 const c={gov:'乙',free:['丙']};
 ${office}
 assert.deepEqual(commanderCandidates(c),['丙','乙']);
 changeOffice(c,'乙',units[1]);
 assert.deepEqual(generals,['甲','乙']);assert.equal(c.gov,'乙');assert.deepEqual(c.free,['丙']);
 changeOffice(c,'甲',units[1]);
 assert.deepEqual(generals,['甲','乙']);
 changeOffice(c,'丙',units[1]);
 assert.deepEqual(generals,['甲','丙']);assert.equal(c.gov,'乙');assert.deepEqual(c.free,[]);
 changeOffice(c,'乙',units[1]);
 changeOffice(c,'甲');
 assert.equal(c.gov,'甲');assert.deepEqual(c.free,['丙']);
 changeOffice(c,'');
 assert.equal(c.gov,actingGovernor);assert.deepEqual(c.free,['丙']);
 changeOffice(c,'',units[0]);assert.deepEqual(c.free,['丙','甲']);
 assert(!commanderCandidates(c).includes(actingGovernor));
`)(assert);
console.log('太守兼任主将及职务交接测试通过');
