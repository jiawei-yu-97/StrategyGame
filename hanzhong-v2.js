'use strict';
// 由同一份汉中剧本派生试验场，使用独立存档键。
globalThis.HanzhongV2=(()=>{
 const map=globalThis.AsiaV03Map=globalThis.HanzhongMap||AsiaMapCrop.hanzhong(AsiaV03Map,rules);
 const base=StudioScenarioRuntime.base('hanzhong');
 const s=base.scenario,key=globalThis.HanzhongMap?'hanzhong-donghan':'hanzhong-v2';
 s.map=key;
 const sites=new Map(map.sites.map(v=>[v.id,v.name]));
 const aliases=Object.fromEntries(Object.entries(hanzhongV2Config.places).map(([name,id])=>[name,sites.get(id)]));
 const home=n=>aliases[n]||n;
 const regions=districts[key]={};
 cityData[key]={};gateGuards[key]=base.guards;
 for(const [n,data] of Object.entries(base.cities))cityData[key][home(n)]=data;
 if(globalThis.HanzhongMap){
  const name=home('长安'),data=cityData[key][name];
  // 仅拆分默认三辅合计，工作台自定义人口按用户填写值使用。
  if(data.pop===cityData.hanzhong.长安.pop)cityData[key][name]={...data,pop:data.pop-hanzhongV2Config.mapPopulation['city:fufeng'].pop};
 }
 for(const site of map.sites){
  const side=site.zhou==='益州'||site.id==='pass:jianmen'?0:1;
  regions[site.name]=[side,actingGovernor]
 }
 for(const [n,d] of Object.entries(base.districts))if(Object.hasOwn(regions,home(n)))regions[home(n)]=d;
 s.bases=s.bases.map(home);s.target=home(s.target);
 s.bases.forEach((n,i)=>regions[n]=[i,s.governors[i]]);
 const assigned=[[],[]];
 for(const [side,n] of Object.values(regions))if(n!==actingGovernor)assigned[side].push(n);
 s.troops=['',''];s.garrisons={};
 for(const [n,side,town,k,hp,xp] of base.roster){
  assigned[side].push(n);s.troops[side]+=(s.troops[side]?' ':'')+n;
  s.garrisons[n]=home(town);s.units[n]=[k,hp,xp]
 }
 const occupied=new Set(assigned.flat());
 for(const side of [0,1])assigned[side].push(...(s.free[side]+' '+hanzhongV2Config.callups[side]).split(/\s+/).filter(Boolean));
 const lists=HanzhongRoster.assign(hanzhongV2Config.year,{assigned});
 for(const side of [0,1])s.free[side]=lists[side].filter(n=>!occupied.has(n)).join(' ');
 s.title=map.title;
 const label=n=>{const site=map.sites.find(v=>v.name===home(n));return site?(globalThis.PlaceName?.format(site)||site.name):n};
 s.intro=lists.map((a,i)=>s.names[i]+' '+a.length+' 人').join('，')+'。含剧本征调，增援武将在'+label('成都')+'、'+label('长安')+'待命。';
 s.objectiveText='刘备军稳守'+label('南郑')+s.hold+'轮或夺'+label('长安')+'，曹军夺'+label('成都')+'。';
 // 保留实际开局部队，供工作台读取同一份数据。
 globalThis.HanzhongScenarioSource={id:key,scenario:s,districts:regions,guards:gateGuards[key],cities:cityData[key],
  roster:base.roster.map(([n,side,town,k,hp,xp])=>[n,side,home(town),k,hp,xp]),map};
 return s
})();
