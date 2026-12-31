'use strict';
// Recreate the coverage report from the same source and compiled map.
const fs=require('node:fs'),path=require('node:path');
const vm=require('node:vm');
const {buildState}=require('./build_asia_v03.cjs');
const grid=require('../asia-grid.js');
const strategic=require('../asia-strategic.js');
require('../maps/asia-v03.js');
require('../maps/asia-v03-longyou.js');
const map=globalThis.AsiaV03Map,sample=globalThis.AsiaV03LongyouMap;
const preset=buildState(190),later=buildState(228);
const geo=map.strategicGeography;
const cityNames=new Map(map.sites.map(s=>[s.id,s.name]));
const count=(m,type)=>m.sites.filter(s=>s.type===type).length;
const context={};
vm.runInNewContext(['officers.js',...require('./scenario_source.cjs').files].map(file=>
 fs.readFileSync(path.join(__dirname,'..',file),'utf8')).join('\n;')+'\n;globalThis.rulesData=rules;',context);
const rules=context.rulesData;
function disconnectedComponents(m){
 const pending=new Set();
 for(let k=0;k<m.land.length;k++){
  if(m.strategicGeography.regionByTile[k]===null&&rules.terrain[m.land[k]]?.[0]?.[0]>0)pending.add(k);
 }
 const components=[];
 while(pending.size){
  const start=pending.values().next().value,queue=[start],boundary={water:0,blocked:0,edge:0};
  pending.delete(start);
  for(let i=0;i<queue.length;i++){
   const neighbors=strategic.neighbors(m.n,m.m,queue[i]);
   boundary.edge+=6-neighbors.length;
   for(const next of neighbors){
    if(pending.delete(next)){queue.push(next);continue}
    if(m.strategicGeography.regionByTile[next]!==null)continue;
    if(m.land[next]==='水域')boundary.water++;
    else if(!(rules.terrain[m.land[next]]?.[0]?.[0]>0))boundary.blocked++;
   }
  }
  components.push({size:queue.length,globalIds:queue.map(k=>m.localLookup[k]),boundary});
 }
 return components.sort((a,b)=>b.size-a.size);
}
const lines=[
 '# 地图 V0.3 地理覆盖与核验',
 '',
 '主图以 190 年附近的郡级建制为参照。郡国志所记制度早于汉末，表中按郡级单位选取治所候选。点位为遗址范围或区域参考，精确度见各行。低置信度点需要继续考证。郡属保存在地点记录中，交通辖区由地形成本计算。后续剧本应按年代复核分郡、迁治与名称。',
 '',
 '城与城寨统一按「郡级单位-县名」显示，例如「蜀郡-成都县」。郡治为城市，其他县为城寨。河南尹、国、属国保留实际建制名称，历史上的道保留道名。关隘保留关名。地点标识保持稳定，军事地标另存为 landmark。',
 '',
 '主图 '+map.n+' × '+map.m+'，全局列 '+preset.box.left+'–'+preset.box.right+'、行 '+preset.box.top+'–'+preset.box.bottom+'，均含端点。共 '+count(map,'city')+' 城、'+count(map,'pass')+' 关、'+count(map,'fort')+' 寨。地图版本 '+geo.revision+'，'+geo.edges.length+' 条有向边、'+geo.diagnostics.routeCount+' 条有向路线，孤立城市 '+geo.diagnostics.isolatedCities.length+'，无中心可达的可通行格 '+geo.diagnostics.unassignedLand+'。这些数字以生成时的规则为准。',
 '',
 '运行 node tools/build_asia_v03.cjs 重建地图，再运行 node tools/report_asia_v03.cjs 更新本报告。源点至格心的偏差按球面距离计算，包含秦川校订位置的继承。被占地、水域或不可通行格阻挡的点按邻格搜索贴格。',
 '',
 '## 州郡覆盖',
 ''
];
const groups=new Map();
for(const s of map.sites.filter(s=>s.type==='city')){
 if(!groups.has(s.zhou))groups.set(s.zhou,[]);
 groups.get(s.zhou).push(s);
}
for(const [zhou,sites] of groups){
 lines.push('### '+zhou,'','| 郡级单位 | 治所 | 原经纬度 | 偏差 | 地望与置信度 | 依据 |',
  '| --- | --- | --- | --- | --- | --- |');
 for(const s of sites){
  const source=s.locationSource||s.source;
  lines.push('| '+s.unitName+' | '+s.name+' | '+s.lon+', '+s.lat+' | '+s.snapKm+' km | '+s.note+'，'+
   (s.confidence==='low'?'低':'区域参考')+' | [资料]('+source+') |');
 }
 lines.push('');
}
function edgeSummary(s){
 return geo.edges.filter(e=>e.from===s.id).map(e=>cityNames.get(e.to)+'（'+e.routes.length+'）').join('、');
}
function gridDistance(a,b){
 const [x,y]=grid.xy(a),[u,v]=grid.xy(b);
 return Math.round(Math.hypot(x-u,y-v));
}
lines.push('## 通道核验','','下表按当前静态图的辖区边界与可通行规则统计，括号为该方向选出的路线数。路线表示可重放的格网通行方案，历史道路的具体走向仍需复核。','',
 '| 地点 | 相邻交通辖区或经过地点 |','| --- | --- |');
for(const name of ['南郑','冀县','成都','郫县','长安','洛阳']){
 const s=map.sites.find(p=>p.landmark===name||p.name===name);
 if(!s)continue;
 if(s.type==='city')lines.push('| '+name+' | '+edgeSummary(s)+' |');
 else {
  const city=map.sites.find(p=>p.id==='city:shu');
  const distance=gridDistance(map.localLookup[s.tiles[0]],map.localLookup[city.tiles[0]]);
  lines.push('| '+name+' | 一格城寨，距成都中心格约 '+distance+' km，足迹不重叠。 |');
 }
}
for(const name of ['剑门关','阳平关','武关','潼关','街亭','子午关']){
 const s=map.sites.find(p=>p.landmark===name||p.name===name)||sample.sites.find(p=>p.landmark===name||p.name===name);
 if(!s)continue;
 const sourceMap=map.sites.some(p=>p.id===s.id)?map:sample;
 const matches=sourceMap.strategicGeography.edges.filter(e=>e.routes.some(r=>r.via.includes(s.id)));
 const names=new Map(sourceMap.sites.map(p=>[p.id,p.name]));
 const pairs=[...new Set(matches.map(e=>names.get(e.from)+' → '+names.get(e.to)))];
 lines.push('| '+name+' | '+(sourceMap===sample?'228 年样本':'190 年主图')+'选中经过路线 '+pairs.length+
  ' 条'+(pairs.length?'，'+pairs.slice(0,6).join('、'):'，需要继续校核通道与旁路')+'。 |');
}
lines.push('','## 缺口与争议','',
 '| 地点或问题 | 当前处理与待核内容 |','| --- | --- |',
 '| 冀县、街亭 | 冀县沿用秦川校订，治址有甘谷及其他候选。街亭取陇城附近战场候选点，228 年暂以街泉县对应作城寨，地名对应和两侧绕行待核。 [街亭考察](https://story.gscn.com.cn/system/2025/02/19/013282665.shtml)、[街泉县考证](https://www.cne3online.com/culture/view/13620672/136357302023371.shtml) |',
 '| 樊城、襄阳 | 樊城以邓县候选标记，县属及格位待核。襄阳 208 年后按襄阳郡治设城市，190 年为南郡属县。 [襄阳建置](https://www.shidianguji.com/mid-page/7516656880321249289)、[邓县地望](https://tgaz.fudan.edu.cn/tgaz/placename/hvd_45654) |',
 '| 北地 | 111 年内迁池阳，129 年复迁，汉末是否再次内迁有争议。当前以富平候选位置标绘。 [边疆史地研究](https://www.nopss.gov.cn/NMediaFile/2013/0402/MAIN201304021557000480494521470.pdf#page=2) |',
 '| 武都、金城、江夏 | 下辨、允吾、西陵均为区域候选，治址与断代尚需复核。江夏郡治另有安陆等说。 [西陵地望](https://news.hubeidaily.net/pc/c_3605367.html) |',
 '| 广汉、郫县、涪县、上庸 | 雒为郡治，郫与涪按县级城寨处理，上庸、房陵在 190 年仅作县级地点。后期建置变化须按剧本核对。 [广汉地望](https://tgaz.fudan.edu.cn/tgaz/placename/hvd_44430) |',
 '| 阴平 | 广汉属国都尉治的记载见水经注疏，具体格位仍为候选。 [水经注疏](https://ctext.org/wiki.pl?chapter=231952&if=en&remap=gb) |',
 '| 子午关 | 关址位于秦岭北口的候选区域。格网中存在长安至南郑的山地通路，旧秦川剧本另有子午谷封闭及绕道配置，主图通路是否对应真实谷道待人工复核。 |',
 '| 潼关 | 211 年以后样本使用，汉关与后世关址不同。所选路线未必经过关格，须检查东西向旁路。 [历代潼关设防](https://m.fx361.com/news/2018/0307/18419729.html) |',
 '| 秦岭、巴蜀与荆襄 | 秦川迁移的河道、格边和校订继续保留。其他区域以全图地形估算通行，山口、渡口、河道断口及绕关缺少逐格实地校验。现代河线仅作参考。 |',
 '| 年代及范围 | 未覆盖完整河西、河北、江东、南中。未逐年重建全部分郡与迁治。后期郡治仅有局部记录，使用前应核实。 |',
 '',
 '## 无中心可达的陆地',
 ''
);
const components=disconnectedComponents(map);
lines.push('按六向邻接统计可通行且无辖区的格子，共 '+components.length+' 个连通块、'+
 components.reduce((sum,c)=>sum+c.size,0)+' 格。边界计数按格边统计，同一邻格可能重复出现。全局格号对应东亚主图。',
 '', '| 格数 | 代表全局格号 | 邻接水域格边 | 邻接阻断格边 | 裁切边界格边 |',
 '| --- | --- | --- | --- | --- |');
for(const c of components){
 lines.push('| '+c.size+' | '+c.globalIds.slice(0,5).join('、')+' | '+c.boundary.water+
  ' | '+c.boundary.blocked+' | '+c.boundary.edge+' |');
}
lines.push('',
 '这些连通块没有可通行路径到已标绘城市。格网阻断与裁切边界可由上表定位，实际地理原因需结合局部地图核查。',
 '',
 '## 裁切与复核',
 '',
 '228 年陇右至关中样本为 '+sample.n+' × '+sample.m+'，'+count(sample,'city')+' 城、'+count(sample,'pass')+' 关、'+count(sample,'fort')+' 寨，'+sample.strategicGeography.diagnostics.routeCount+' 条有向路线，版本 '+sample.strategicGeography.revision+'。对应 maps/asia-v03-longyou.js。裁切后重新生成辖区与路线，边界残缺城关记录在 siteFragments。',
 '',
 '190 年来源点未贴格 '+preset.report.filter(s=>s.status!=='已贴格').length+' 项，228 年来源点未贴格 '+later.report.filter(s=>s.status!=='已贴格').length+' 项。秦川迁移保留 '+preset.state.review.length+' 条非城关复核记录。路线计算只能确认规则中的相邻和成本，不能证明古道和关址准确。每次地形、城关或规则变化后重建并校验。',
 '',
 '历史建制依据 [后汉书郡国一](https://www.shidianguji.com/book/LS0003/chapter/1j7lpp6k02wbp_286)、[郡国五](https://www.chinakongzi.org/content/2865_35846.html) 与相关郡国志。原始地点、年代和参考资料由 asia-v03-places.js 维护。'
);
fs.writeFileSync(path.join(__dirname,'..','docs','map-v03-geography.md'),lines.join('\n')+'\n');
