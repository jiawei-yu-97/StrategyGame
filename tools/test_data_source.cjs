// 数据与规则只在一个文件里定义（AGENTS.md「数据单一来源」，D60）。其他文件不得另存这些表的副本。
// 来源：game-data.js（规则、剧本、城市、关隘守军、太守与开局名单），maps/ 下的地图，docs/ai/benchmark-history.js（版本评测历史）。
// 武将属性见 tools/test_officer_source.cjs；粮草常数用 grain.js 的 Grain.config。
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..');
const skipDirs=new Set(['.git','node_modules','.venv','venv','__pycache__','ai-baselines','dist']);
const self=path.basename(__filename);
// 声明形式：const/let/var 名称 = ，或解构。关键字放在字符串拼接里，避免本文件自身命中。
const decl=name=>new RegExp('(?:const|let|var)\\s+'+name+'\\s*=\\s*[\\[{]');
const destructure=name=>new RegExp('(?:const|let|var)\\s*\\{[^}]*\\b'+name+'\\b[^}]*\\}\\s*=');
const copies=[
 ['rules',decl('rules'),['game-data.js']],
 ['actingGovernor',decl('actingGovernor'),['game-data.js']],
 ['extraScenarios',decl('extraScenarios'),['game-data.js']],
 ['scenarios',decl('scenarios'),['game-data.js']],
 ['cityFigures',decl('cityFigures'),['game-data.js']],
 ['cityData',decl('cityData'),['game-data.js']],
 ['gateGuards',decl('gateGuards'),['game-data.js']],
 ['districts',decl('districts'),['game-data.js']],
 ['difficulties',decl('difficulties'),['game-data.js']],
 ['tactics',decl('tactics'),['game-data.js']],
 ['officerExtras',decl('officerExtras'),['game-data.js']],
 ['grainConfig',decl('grainConfig'),[]],
 ['roster literal',new RegExp('(?:const|let|var)\\s+roster\\s*=\\s*\\['),['game-data.js']],
 ['roster destructure',destructure('roster'),[]],
 ['battleMap literal',new RegExp('(?:const|let|var)\\s+battleMap\\s*=\\s*\\{'),['maps/qinchuan-10km-v2.js']],
 ['aiHistory',decl('aiHistory'),['docs/ai/benchmark-history.js','tools/record_ai.cjs']], // record_ai.cjs writes the source file
];
const files=[];
(function walk(dir){
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  if(entry.isDirectory()){if(!skipDirs.has(entry.name)&&!entry.name.startsWith('.'))walk(path.join(dir,entry.name));continue}
  if(/\.(js|html|cjs|py)$/.test(entry.name)&&entry.name!==self)files.push(path.relative(root,path.join(dir,entry.name)));
 }
})(root);
const found=[];
for(const f of files){
 const s=fs.readFileSync(path.join(root,f),'utf8');
 // 已停用的文件在第一行标注 RETIRED (D60)，不再生成或读取数据，不参与检查。
 if(s.split('\n',1)[0].includes('RETIRED (D60)'))continue;
 for(const [label,re,allowed] of copies){
  if(allowed.includes(f.split(path.sep).join('/')))continue;
  if(re.test(s))found.push(f+' defines '+label);
 }
}
// 选择页的剧本名是手写的卡片，须与 game-data.js 的 title 一致（年份为展示用短写，不核对）。
const scenarioSource=require('fs').readFileSync(path.join(root,'game-data.js'),'utf8');
const menu=fs.readFileSync(path.join(root,'index.html'),'utf8');
const titles=[...scenarioSource.matchAll(/\n\s*(\w+):\{[^\n]*?title:'([^']+)'/g)].map(m=>[m[1],m[2]]);
assert(titles.length>=6,'game-data.js scenario titles not found');
for(const [id,title] of titles)assert(menu.includes('<h3>'+title+' <span>'),'index.html menu title for '+id+' is not "'+title+'"');
assert.deepEqual(found,[],'data copies found; read the source file instead:\n'+found.join('\n'));
console.log('data source ok:',files.length,'files checked');
