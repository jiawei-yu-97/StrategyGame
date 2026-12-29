'use strict';
// 粮草数值均为每人每轮，参数为尚待平衡的首版建议值。
const Grain=(()=>{
 // 一轮为一日。departure: 部队离城时每人领取的行粮。骑兵的驻军与野战口粮按两倍计。
 const config={production:.5,civilian:.25,garrison:.5,field:1,departure:2,capacity:10,granary:.25,initial:2.5,price:50,buyLimit:.5,cavalry:2,carryDays:3,shareDefault:50,lossPerStep:.01,lossCap:.4};
 // 骑兵耗粮加倍（驻军与野战）。
 const rations=u=>(typeof unitKind==='function'?unitKind(u):u.k)===1?config.cavalry:1;
  // 载粮上限（粮草的携带量）。野战军为三日口粮；运输队（k=3）为每人 rules.cargo，装在车上，不从城市领行粮。
  const carryLimit=u=>u.k===3?u.hp*rules.cargo:u.hp*config.field*rations(u)*config.carryDays;
 const cap=c=>isGate(c.p)?rules.siteStorage.grain:Math.max(0,c.pop*config.capacity*(1+(c.build?.[4]||0)*config.granary));
 const besieged=c=>!isGate(c.p)&&army.some(u=>u.hp>0&&u.s!==c.s&&u.home==null&&perimeter(c.p).includes(u.p));
 function distances(c,s){
  const d=new Map([[c.p,0]]),queue=[c.p];
  for(const p of queue)for(const q of roadLinks(p,s))if(!d.has(q)&&area[q]?.owner!==1-s){d.set(q,d.get(p)+1);queue.push(q)}
  return d
 }
 function init(){
  settle.last=[];
  for(const c of towns.values())if(!isGate(c.p)){c.grain=c.grainStart!=null?Math.max(0,c.grainStart):Math.min(cap(c),Math.max(0,c.pop*config.initial));c.grainHunger=0;c.grainBought=0;c.grainBuyRound=-1;delete c.grainReport}
  for(const u of army){u.grainInfo=null;u.hungry=0;u.carriedGrain=0}
 }
 function forecast(s){
  const cities=[...towns.values()].filter(c=>c.s===s&&!isGate(c.p)).sort((a,b)=>a.p-b.p);
  const results=new Map(),units=new Map();
  for(const c of cities){
   const g=stationed(c),production=besieged(c)||c.grain>cap(c)?0:c.pop*config.production;
   const civilian=c.pop*config.civilian,garrison=(c.res+g.reduce((n,u)=>n+u.hp*rations(u),0))*config.garrison;
   const available=Math.max(0,c.grain+production);
   const local=civilian+garrison,localSupplied=Math.min(available,local);
   results.set(c.p,{city:c,production,civilian,garrison,local,localSupplied,field:0,fieldSupplied:0,remaining:available-localSupplied,besieged:besieged(c),distance:distances(c,s)})
  }
  // 各来源的运量只核定一次。调入只冲抵缺口，不能在同轮转手。
  const reports=[...results.values()];
  for(const r of reports){
   // 外调上限: the share of this city's surplus that friendly cities may draw this round (default 50%).
   r.transferBudget=r.remaining*(r.city.grainShare??config.shareDefault)/100;
   r.imports=[];r.exports=[];r.blocked=false
  }
  for(const dest of reports){
   let need=dest.local-dest.localSupplied;
   if(need<=1e-9)continue;
   const rim=perimeter(dest.city.p);
   const paths=reports.filter(r=>r!==dest).map(src=>({
    src,distance:Math.min(...rim.map(p=>(src.distance.get(p)??Infinity)+1))
   })).filter(x=>Number.isFinite(x.distance));
   dest.blocked=!paths.length;
   paths.sort((a,b)=>a.distance-b.distance||a.src.city.p-b.src.city.p);
   for(const {src,distance} of paths){
    if(need<=1e-9)break;
    if(src.transferBudget<=0)continue;
    const rate=1-Math.min(config.lossCap,distance*config.lossPerStep);
    const sent=Math.min(src.transferBudget,need/rate),received=sent*rate;
    src.transferBudget-=sent;src.remaining-=sent;
    dest.localSupplied+=received;need-=received;
    const transfer={from:src.city.p,to:dest.city.p,sent,received,loss:sent-received,distance};
    src.exports.push(transfer);dest.imports.push(transfer)
   }
  }
  const demands=[];
  for(const u of army.filter(u=>u.hp>0&&u.s===s)){
   const site=u.home==null?null:towns.get(u.home);
   if(site&&!isGate(site.p)){
    const r=results.get(site.p),fraction=r&&r.local?r.localSupplied/r.local:1;
    units.set(u.id,{demand:u.hp,supplied:u.hp*fraction,sources:r?[{city:site.p,amount:u.hp*fraction}]:[],shortage:1-fraction,reachable:!!r});continue
   }
   const demand=u.hp*(site?config.garrison:config.field)*rations(u);
   demands.push({id:u.id,unit:u,demand,left:demand,sources:[],candidates:[...results.values()].filter(r=>r.distance.has(site?site.p:u.p)).sort((a,b)=>a.distance.get(site?site.p:u.p)-b.distance.get(site?site.p:u.p)||a.city.p-b.city.p)})
  }
  // 关隘预备役也从城市获得补给。
  for(const c of towns.values())if(c.s===s&&isGate(c.p)&&c.res>0)demands.push({id:'gate:'+c.p,gate:c,demand:c.res*config.garrison,left:c.res*config.garrison,sources:[],candidates:[...results.values()].filter(r=>r.distance.has(c.p)).sort((a,b)=>a.distance.get(c.p)-b.distance.get(c.p)||a.city.p-b.city.p)});
  // 非城市据点库存优先按驻军和预备役需求比例分配，缺口再向城市请求。
  const siteRemaining=new Map();
  for(const c of towns.values())if(c.s===s&&isGate(c.p)){
   const local=demands.filter(d=>d.gate===c||d.unit?.home===c.p);
   const total=local.reduce((n,d)=>n+d.left,0),available=Math.max(0,c.grain||0);
   const fraction=total?Math.min(1,available/total):0;
   for(const d of local){const amount=d.left*fraction;d.left-=amount;d.localUsed=amount;if(amount>0)d.sources.push({city:c.p,amount})}
   siteRemaining.set(c.p,Math.max(0,available-total*fraction))
  }
  // 每轮按最近仍有粮的城市聚合，城市内按需求比例分配，再尝试次近粮源。
  for(let step=0;step<cities.length;step++){
   const groups=new Map();
   for(const d of demands){if(d.left<=1e-9)continue;const r=d.candidates.find(x=>x.remaining>1e-9);if(r){if(!groups.has(r))groups.set(r,[]);groups.get(r).push(d)}}
   if(!groups.size)break;
   for(const [r,group] of groups){const total=group.reduce((n,d)=>n+d.left,0),fraction=Math.min(1,r.remaining/total);for(const d of group){const amount=d.left*fraction;d.left-=amount;r.remaining-=amount;r.fieldSupplied+=amount;d.sources.push({city:r.city.p,amount})}}
  }
  for(const d of demands){
   const carried=d.unit?Math.max(0,d.unit.carriedGrain||0):0,used=Math.min(d.left,carried);
   d.left-=used;
   const info={carriedUsed:used,carriedAfter:carried-used,demand:d.demand,
    supplied:d.demand-d.left,sources:d.sources,shortage:d.demand?d.left/d.demand:0,reachable:d.localUsed>0||d.candidates.length>0};
   if(d.unit)units.set(d.id,info);else d.gateInfo=info;
   for(const source of d.sources){const r=results.get(source.city);if(r)r.field+=source.amount}
   if(d.left>1e-9&&d.candidates.length)d.candidates[0].field+=d.left
  }
  // 所有部队吃过当轮口粮后，野战军才能领取行粮。
  for(const d of demands){
   if(!d.unit||d.unit.home!=null||d.unit.k===3)continue;
   const info=units.get(d.id),limit=carryLimit(d.unit);
   for(const r of d.candidates){
    const amount=Math.min(r.remaining,Math.max(0,limit-info.carriedAfter));
    r.remaining-=amount;r.fieldSupplied+=amount;info.carriedAfter+=amount;
    if(amount>0)(info.carriedSources??=[]).push({city:r.city.p,amount});
    if(info.carriedAfter>=limit)break
   }
  }
  for(const r of results.values()){const consumed=r.localSupplied+r.fieldSupplied;r.remaining=Math.max(0,Math.min(r.remaining,Math.max(cap(r.city),r.city.grain-consumed)))}
  return {cities:results,units,demands,siteRemaining}
 }
 function suffer(u,f){
  if(f<=1e-9){u.hungry=0;return}
  u.hungry=(u.hungry||0)+1;const [org,rate]=rules.hunger[Math.min(u.hungry-1,rules.hunger.length-1)];u.org=Math.max(0,u.org-org*f);u.hp=Math.max(0,u.hp-Math.ceil(u.hp*rate*f));
 }
 function settle(s){
  if(settle.last?.[s]===round)return null;
  (settle.last??=[])[s]=round;
  const result=forecast(s);
  for(const r of result.cities.values()){
   const c=r.city;if(c.grainSettledRound===round&&c.grainSettledSide===s)continue;
   c.grainSettledRound=round;c.grainSettledSide=s;c.grain=Math.max(0,r.remaining);const f=r.local?1-r.localSupplied/r.local:0;c.grainHunger=f>1e-9?(c.grainHunger||0)+1:0;
   if(f>1e-9){const [org,rate]=rules.hunger[Math.min(c.grainHunger-1,rules.hunger.length-1)];c.pop=Math.max(0,c.pop-Math.ceil(c.pop*rate*f));c.res=Math.max(0,c.res-Math.ceil(c.res*rate*f));c.reserveOrg=Math.max(0,c.reserveOrg-org*f)}
   c.grainReport={production:r.production,civilian:r.civilian,garrison:r.garrison,field:r.fieldSupplied,shortage:f,besieged:r.besieged,imports:r.imports,exports:r.exports,blocked:r.blocked};
   historyLog.unshift(place(c.p)+' · 粮草 '+Math.round(c.grain)+' · '+(r.besieged?'遭封锁 · ':'')+'本地缺粮 '+Math.round(f*100)+'%')
  }
  for(const u of army.filter(u=>u.hp>0&&u.s===s)){const info=result.units.get(u.id);if(!info||u.grainSettledRound===round)continue;u.grainSettledRound=round;u.grainInfo=info;if(info.carriedAfter!=null)u.carriedGrain=info.carriedAfter;suffer(u,info.shortage);if(info.shortage>1e-9)historyLog.unshift('部队 '+u.id+' · 缺粮 '+Math.round(info.shortage*100)+'% · 连续 '+u.hungry+' 轮')}
  for(const [p,remaining] of result.siteRemaining)towns.get(p).grain=remaining;
  for(const d of result.demands)if(d.gate){const c=d.gate;if(c.grainSettledRound===round&&c.grainSettledSide===s)continue;c.grainSettledRound=round;c.grainSettledSide=s;const f=d.gateInfo.shortage;c.grainHunger=f>1e-9?(c.grainHunger||0)+1:0;if(f>1e-9){const [org,rate]=rules.hunger[Math.min(c.grainHunger-1,rules.hunger.length-1)];c.res=Math.max(0,c.res-Math.ceil(c.res*rate*f));c.reserveOrg=Math.max(0,c.reserveOrg-org*f)}}
  return result
 }
 function buy(c,n){
  if(!c||towns.get(c.p)!==c||c.s!==side||isGate(c.p)||besieged(c)||!Number.isFinite(n)||n<=0)return false;
  const bought=c.grainBuyRound===round?c.grainBought||0:0;
  const amount=Math.floor(Math.min(n,c.pop*config.buyLimit-bought,cap(c)-c.grain,c.cash*config.price));
  if(amount<=0)return false;c.cash-=amount/config.price;c.grain+=amount;c.grainBought=bought+amount;c.grainBuyRound=round;return amount
 }
 const info=u=>u.grainInfo||{demand:0,supplied:0,sources:[],shortage:0};
 const fed=u=>info(u).shortage<=1e-9;
 const preview=u=>forecast(u.s).units.get(u.id)||{demand:0,supplied:0,sources:[],shortage:0,reachable:false};
 return {config,cap,init,settle,forecast,buy,fed,info,preview,besieged,carryLimit}
})();
