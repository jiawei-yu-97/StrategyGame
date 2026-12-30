// AI local economy. Uses the same actions and per-round locks as the player.
const AIEconomy=(()=>{
 const config={lowProsTax:10,emergencyDraft:10,lowProsperity:35,grainBuffer:2,reinforceFraction:.8,grainShare:50};
 function manage(s,sites){
  const events=[],owned=[...towns.values()].filter(c=>c.s===s);
  const views=new Map((sites||[]).map(v=>[v.p,v]));
  const forecast=Grain.forecast(s);
  for(const c of owned){
   const view=views.get(c.p)||{},report=forecast.cities.get(c.p);
   if(report&&!report.besieged){
    const daily=report.local+report.field;
    const net=report.production-daily;
    const desired=Math.max(0,config.grainBuffer*Math.max(0,-net)-c.grain);
    if(desired>0){const amount=Grain.buy(c,desired);if(amount)events.push({type:'buyGrain',site:c.p,amount})}
   }
   if(campaign&&!isGate(c.p)&&c.policyRound!==round){
    let changed=false;
    const threatened=(view.pressure||0)>0||(view.imminent||0)>0;
    const attribute=threatened?'command':'politics';
    const governor=[...new Set([c.gov,...governorCandidates(c)])].filter(name=>officers[name]).sort((a,b)=>(officers[b][attribute]??0)-(officers[a][attribute]??0))[0];
    if(governor&&governor!==c.gov){changeOffice(c,governor);changed=true;events.push({type:'governor',site:c.p,name:governor})}
    // Retain an idle officer for forming or commanding troops.
    for(const key of ['financeOfficer','worksOfficer']){
     if(c[key]||c.free.length<=1||typeof changeStaff!=='function')continue;
     const name=c.free.slice().sort((a,b)=>(officers[b]?.politics||0)-(officers[a]?.politics||0))[0];
     if((officers[name]?.politics??0)<=50)continue;
     changeStaff(c,key,name);
     if(c[key]===name){changed=true;events.push({type:'staff',site:c.p,office:key,name})}
    }
    // Tax, draft and 外调上限 per city (Charlie, 2026-12-23). A city short of grain next round keeps its stock.
    const tax=c.pros<config.lowProsperity?config.lowProsTax:domesticRules.taxNeutral;
    const draft=(view.pressure||0)>c.res?config.emergencyDraft:domesticRules.draftDefault;
    const short=!!report&&report.production-(report.local+report.field)<0;
    const grainShare=short?0:config.grainShare;
    if(tax!==c.tax||draft!==c.draft||grainShare!==(c.grainShare??50)){
     c.tax=tax;c.draft=draft;c.grainShare=grainShare;changed=true;events.push({type:'policy',site:c.p,tax,draft,grainShare})
    }
    const units=stationed(c),needs=[0,1,2].map(k=>units.filter(u=>u.k===k).reduce((n,u)=>n+Math.max(0,u.max-u.hp),0));
    const budget=needs.map((n,k)=>Math.min(economy.budgetMax,Math.ceil(Math.max(0,n-c.gear[k])*economy.cost[k])));
    if(budget.some((n,k)=>n!==c.budget[k])){c.budget=budget;changed=true;events.push({type:'production',site:c.p,budget:budget.slice()})}
    if(changed)c.policyRound=round;
   }
   if(campaign&&!isGate(c.p)&&!c.queue.length&&c.cash>=economy.price*2){
    const shortages=[0,1,2].map(k=>stationed(c).filter(u=>u.k===k).reduce((n,u)=>n+Math.max(0,u.max-u.hp),0)-c.gear[k]);
    const kind=shortages[1]>Math.max(shortages[0],shortages[2])?1:shortages.some(n=>n>0)?0:2;
    if(buildHouse(c,kind))events.push({type:'build',site:c.p,building:kind});
   }
   // Consolidate depleted detachments without taking a second action.
   for(const u of stationed(c)){
    if(!u.hp||u.used||u.hp>=u.max*.25)continue;
    const target=stationed(c).find(v=>v!==u&&!v.used&&v.k===u.k&&generals[v.id]&&v.hp+u.hp<=Math.min(v.max,rules.unitCap));
    if(target&&combine(c,target,u))events.push({type:'combine',from:u.id,to:target.id})
   }
   for(const u of stationed(c))u.train=u.org<55?4:2;
   if(isGate(c.p))continue;
   const reserve=Math.max(0,Math.ceil((view.pressure||0)*.7-stationed(c).reduce((n,u)=>n+u.hp*u.org/100,0)));
   for(const u of stationed(c).filter(u=>generals[u.id]&&!u.used)){
    const missing=Math.max(0,Math.ceil(u.max*config.reinforceFraction-u.hp));
    const amount=Math.floor(Math.min(missing,Math.max(0,c.res-reserve),u.k===3?Infinity:c.gear[u.k],rules.unitCap-u.hp));
    if(amount>0&&recruit(c,u.k,amount,u))events.push({type:'reinforce',site:c.p,unitId:u.id,amount});
   }
   // 城里只剩预备役时也要编成部队，才能出城防守或反击：有闲置武将和装备就编，留 1000 预备役守城。
   while(c.free.length){
    const k=[0,1,2].sort((a,b)=>c.gear[b]-c.gear[a])[0];
    const amount=Math.floor(Math.min(c.res-1000,c.gear[k],8000));
    if(amount<1000)break;
    const name=c.free.slice().sort((a,b)=>(officers[b]?.command||0)-(officers[a]?.command||0))[0];
    if(!recruit(c,k,amount))break;
    const u=army.at(-1);changeOffice(c,name,u);
    events.push({type:'form',site:c.p,unitId:u.id,amount});
   }
  }
  return events;
 }
 // A reserve becomes a real unit only when it can leave without exposing its source.
 function mobilize(s,sites,travel){
  const events=[],used=new Set(),owned=sites.filter(v=>v.s===s);
  const demands=owned.filter(v=>v.enemyETA<=3&&v.imminent>v.garrison).sort((a,b)=>a.enemyETA-b.enemyETA||b.imminent-a.imminent);
  for(const v of demands){
   let need=v.imminent-v.garrison-(v.committed||0);
   const deadline=Math.min(6,Math.max(1,v.enemyETA+Math.floor(v.garrison/(v.imminent*.22))));
   const options=[];
   for(const base of owned){
    const c=towns.get(base.p);
    if(base===v||base.besieged||base.shortage||isGate(c.p)||used.has(c.p)||!c.free.length||!c.grain)continue;
    const spare=Math.floor(c.res-Math.max(0,base.minimum-stationed(c).reduce((n,u)=>n+strength(u),0))*100/Math.max(1,c.reserveOrg));
    for(let k=0;k<3;k++){
     const eta=travel({home:c.p,p:c.p,s,k},v.p);
     const amount=Math.floor(Math.min(spare,c.gear[k],Math.max(1000,Math.ceil(need)),6000));
     if(amount>=1000&&eta<=deadline&&eta<base.enemyETA&&exits.get(c.p).some(i=>pass(i)&&!at(i)&&lines[s][i]))
      options.push({c,k,eta,amount})
    }
   }
   for(const {c,k,eta,amount} of options.sort((a,b)=>a.eta-b.eta||b.amount-a.amount)){
    if(need<=0||used.has(c.p))continue;
    const name=c.free.slice().sort((a,b)=>(officers[b]?.command||0)-(officers[a]?.command||0))[0];
    if(!name||!recruit(c,k,amount))continue;
    const u=army.at(-1);changeOffice(c,name,u);used.add(c.p);need-=strength(u);
    events.push({type:'mobilize',site:c.p,target:v.p,unitId:u.id,eta,amount});
   }
  }
  return events
 }
 return {config,manage,mobilize};
})();
