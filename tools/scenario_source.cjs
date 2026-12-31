const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const context={};
vm.runInNewContext(read('scenarios/catalog.js'),context,{filename:'scenarios/catalog.js'});
const files=['scenarios/catalog.js','scenarios/live.js',...context.scenarioIds.map(id=>'scenarios/'+id+'.js'),'game-data.js'];
const providerFiles=['grain.js','place-name.js','asia-grid.js','asia-strategic.js','asia-map-crop.js','maps/asia-hanzhong.js','officer-history.js','officer-history-sources.js','hanzhong-roster.js','hanzhong-v2.js','hanzhong-v2-studio.js'];
const providerSource=()=>providerFiles.map(file=>(file==='officer-history.js'?'globalThis.HanzhongMap=globalThis.AsiaV03Map;\n':'')+read(file)).join('\n;\n');
module.exports={files,source:()=>files.map(read).join('\n;\n'),providerSource};
