const assert=require('node:assert/strict');
const fs=require('node:fs');
const code=['officers','grain','battle','domestic','policy','siege'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
new Function('assert','location','document','cashDisplay',code+'\n('+test.toString()+')()')(assert,{search:'?full'},{createElement:()=>({children:[],classList:{toggle(){}},append(...xs){this.children.push(...xs)}})},n=>String(Math.round(n)));
function test(){
 init();
 const c=[...towns.values()].find(x=>x.s===campaignSide&&!isGate(x.p));
 const name=Object.keys(officers).find(n=>n!==c.gov&&n!==c.financeOfficer&&!commandersIn(c).includes(n));
 if(!c.free.includes(name))c.free.push(name);
 c.policyRound=round;delete c.worksRound;
 assert.equal(changeStaff(c,'worksOfficer',c.gov),false);
 if(c.financeOfficer)assert.equal(changeStaff(c,'worksOfficer',c.financeOfficer),false);
 let choice,options;
 // Supply the selection control without requiring a browser.
 gameSelect=(label,items,value,onChange)=>{choice=onChange;options=items;return {}};
 resourceIcon=()=>'';
 const root={append(x){this.page=x}};
 let refreshed=0;
 renderBuilding(c,root,()=>refreshed++);
 assert(options.some(([n])=>n===name));
 assert(!options.some(([n])=>n&&(n===c.gov||n===c.financeOfficer||commandersIn(c).includes(n))));
 const confirm=root.page.children[1].children[1];
 assert.equal(confirm.disabled,true);
 choice(name);assert.equal(confirm.disabled,false);confirm.onclick();
 assert.equal(c.worksOfficer,name);assert.equal(c.worksRound,round);assert.equal(refreshed,1);
 assert(!c.free.includes(name));
 renderBuilding(c,root,()=>refreshed++);
 assert.equal(root.page.children[1].children[0].disabled,true);
 assert.equal(root.page.children[1].children[1].disabled,true);
}
console.log('Works officer appointment passed');
