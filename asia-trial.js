'use strict';
// A self-contained battle configuration for a cropped map.
globalThis.AsiaTrialTools=(()=>{
 const safeName=v=>typeof v==='string'&&v.length>0&&v.length<=40&&v.trim()===v&&/^[\p{L}\p{N} ·_-]+$/u.test(v);
 function neighbors(k,n,m){
  const c=k%n,r=Math.floor(k/n),s=(c&1)-1;
  return [[0,-1],[1,s],[1,s+1],[0,1],[-1,s+1],[-1,s]]
   .filter(([x,y])=>c+x>=0&&c+x<n&&r+y>=0&&r+y<m)
   .map(([x,y])=>k+x+y*n);
 }
 function validateMap(map){
  if(!map||!Number.isInteger(map.n)||!Number.isInteger(map.m)||map.n<1||map.m<1||
   map.n*map.m>40000||!Array.isArray(map.land)||map.land.length!==map.n*map.m||
   !Array.isArray(map.sites)||!Array.isArray(map.labels))throw Error('请选择不超过四万格的有效战场');
  const size=map.n*map.m,valid=i=>Number.isInteger(i)&&i>=0&&i<size;
  const terrain=new Set(['平原','草地','戈壁','丘陵','山地','险峰','林地','水域']);
  if(map.land.some(v=>!terrain.has(v)))throw Error('地图地形无效');
  if(map.height!==undefined&&(!Array.isArray(map.height)||map.height.length!==size||
   map.height.some(v=>!Number.isInteger(v)||v< -500||v>9000)))throw Error('地图高程无效');
  const names=new Set(),occupied=new Set();
  for(const site of map.sites){
   if(!site||!safeName(site.name)||(site.displayName!==undefined&&!safeName(site.displayName))||
    !['city','pass','fort'].includes(site.type)||!Array.isArray(site.tiles)||
    !site.tiles.length||site.tiles.some(i=>!valid(i)))throw Error('城关数据无效');
   if(names.has(site.name))throw Error('城关名称重复 · '+site.name);
   names.add(site.name);
   const expected=site.type==='city'?[site.tiles[0],...neighbors(site.tiles[0],map.n,map.m)]:[site.tiles[0]];
   if(site.type==='city'&&expected.length!==7||site.tiles.length!==expected.length||
    new Set(site.tiles).size!==site.tiles.length||site.tiles.some(i=>!expected.includes(i)))throw Error('城关占地无效 · '+site.name);
   for(const i of site.tiles){
    if(occupied.has(i))throw Error('城关占地重叠 · '+site.name);
    occupied.add(i);
   }
  }
  if(map.labels.some(v=>!v||!safeName(v.name)||!valid(v.i)))throw Error('地图地名无效');
  for(const key of ['access','waters','edges']){
   const values=map[key];
   if(values===undefined)continue;
   if(!values||Array.isArray(values)||typeof values!=='object')throw Error('地图附加数据无效');
   for(const [k,v] of Object.entries(values)){
    if(key==='edges'){
     const [a,b]=k.split('-').map(Number);
     if(!valid(a)||!valid(b)||k!==a+'-'+b||a>=b||!neighbors(a,map.n,map.m).includes(b)||
      !Number.isInteger(v)||v<1||v>4)throw Error('格边数据无效');
    }else if(String(+k)!==k||!valid(+k)||(key==='access'?(v!==0&&v!==1):typeof v!=='string'))throw Error('地图附加数据无效');
   }
  }
 }
 function build(map,config,officers){
  validateMap(map);
  const c=config;
  if(!safeName(c?.title)||!Array.isArray(c.names)||c.names.length!==2||c.names.some(v=>!safeName(v))||c.names[0]===c.names[1])throw Error('请填写不同的有效势力名称');
  if(!Array.isArray(c.bases)||c.bases.length!==2||c.bases[0]===c.bases[1])throw Error('请选择两座不同的基地');
  const bases=c.bases.map(name=>map.sites.find(s=>s.name===name&&s.type==='city'));
  if(bases.some(v=>!v))throw Error('双方基地必须是裁切范围内的城市');
  if(!['capture','elimination'].includes(c.mode)||!Number.isInteger(c.limit)||c.limit<1||c.limit>200)throw Error('胜负条件或期限无效');
  if(!Array.isArray(c.rosters)||c.rosters.length!==2||c.rosters.some(r=>!Array.isArray(r)||!r.length||r.length>6))throw Error('双方各需一至六名武将');
  if(!officers||typeof officers!=='object')throw Error('武将数据未加载');
  const seen=new Set(),units={};
  for(const roster of c.rosters)for(const unit of roster){
   if(!unit||!Object.hasOwn(officers,unit.name)||seen.has(unit.name)||!Number.isInteger(unit.kind)||unit.kind<0||unit.kind>3||
    !Number.isInteger(unit.hp)||unit.hp<100||unit.hp>20000)throw Error('武将重复或兵种、兵力无效');
   seen.add(unit.name);units[unit.name]=[unit.kind,unit.hp,0];
  }
  const occupied=new Set(map.sites.flatMap(s=>s.tiles));
  const passable=new Set(['平原','草地','戈壁','林地','丘陵','山地']);
  const canEnter=k=>!occupied.has(k)&&map.access?.[k]!==0&&passable.has(map.land[k]);
  const exit=bases.map(s=>[...new Set(s.tiles.flatMap(k=>neighbors(k,map.n,map.m)))].filter(canEnter));
  if(exit.some(x=>x.length<c.rosters[0].length||x.length<c.rosters[1].length))throw Error('基地周边可通行格不足');
  const seenCells=new Set(exit[0]),queue=[...exit[0]];
  for(const k of queue)for(const j of neighbors(k,map.n,map.m))if(!seenCells.has(j)&&canEnter(j)){
   seenCells.add(j);queue.push(j);
  }
  if(!exit[1].some(k=>seenCells.has(k)))throw Error('双方基地之间没有可通行路线');
  const scenario={title:c.title,year:'自定义战役',intro:'自定义地图战斗试玩。',names:c.names,bases:c.bases,
   target:c.bases[1],hold:3,limit:c.limit,objectiveMode:c.mode==='capture'?'asiaCapture':'elimination',
   objectiveText:c.mode==='capture'?'攻占对方基地或全歼敌军获胜，期限届满由第二方获胜。':'全歼对方军队获胜，期限届满由第二方获胜。',
   troops:c.rosters.map(r=>r.map(u=>u.name).join(' ')),units,defenders:[],
   governors:['代理太守','代理太守','代理太守'],free:['','','']};
  const districts=Object.fromEntries(c.bases.map((name,i)=>[name,[i,'代理太守']]));
  return {map,scenario,districts};
 }
 function load(){
  if(typeof location==='undefined'||!new URLSearchParams(location.search).has('asiaTrial'))return null;
  let raw='';
  try{
   if(window.name.startsWith('asia-trial:')){
    raw=window.name.slice(11);window.name='';
    try{sessionStorage.setItem('asia-trial',raw)}catch{}
   }else raw=sessionStorage.getItem('asia-trial')||'';
   if(!raw)throw Error('试玩数据不存在，请从主地图重新启动。');
   const data=JSON.parse(raw);
   return build(data.map,data.config,officers);
  }catch(e){throw Error('无法加载东亚试玩 · '+e.message)}
 }
 return {neighbors,validateMap,build,load,safeName};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaTrialTools;
