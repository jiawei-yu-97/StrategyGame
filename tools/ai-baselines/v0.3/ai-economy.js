// AI local economy. Uses the same actions and per-round locks as the player.
const AIEconomy=(()=>{
 const config={tax:20,lowProsTax:10,draft:5,emergencyDraft:10,lowProsperity:35,grainBuffer:2,reinforceFraction:.8};
 function manage(s,sites){
  const events=[],owned=[...towns.values()].filter(c=>c.s===s);
  const views=new Map((sites||[]).map(v=>[v.p,v]));
  const forecast=Grain.forecast(s);
  if(campaign&&policies[s].changedRound!==round){
   const cities=owned.filter(c=>!isGate(c.p));
   const average=cities.length?cities.reduce((n,c)=>n+c.pros,0)/cities.length:100;
   const threat=owned.some(c=>(views.get(c.p)?.pressure||0)>c.res);
   const tax=average<config.lowProsperity?config.lowProsTax:config.tax;
   const draft=threat?config.emergencyDraft:config.draft;
   if(tax!==policies[s].tax||draft!==policies[s].draft){policies[s].tax=tax;policies[s].draft=draft;policies[s].changedRound=round;events.push({type:'policy',tax,draft})}
  }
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
    const governor=[c.gov,...c.free].sort((a,b)=>(officers[b]?.politics||0)-(officers[a]?.politics||0))[0];
    if(governor&&governor!==c.gov){changeOffice(c,governor);changed=true;events.push({type:'governor',site:c.p,name:governor})}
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
    const target=stationed(c).find(v=>v!==u&&!v.used&&v.k===u.k&&generals[v.id]&&v.hp+u.hp<=v.max);
    if(target&&combine(c,target,u))events.push({type:'combine',from:u.id,to:target.id})
   }
   for(const u of stationed(c))u.train=u.org<55?4:2;
   if(isGate(c.p))continue;
   const reserve=Math.max(0,Math.ceil((view.pressure||0)*.7-stationed(c).reduce((n,u)=>n+u.hp*u.org/100,0)));
   for(const u of stationed(c).filter(u=>generals[u.id]&&!u.used)){
    const missing=Math.max(0,Math.ceil(u.max*config.reinforceFraction-u.hp));
    const amount=Math.floor(Math.min(missing,Math.max(0,c.res-reserve),c.gear[u.k]));
    if(amount>0&&recruit(c,u.k,amount,u))events.push({type:'reinforce',site:c.p,unitId:u.id,amount});
   }
  }
  return events;
 }
 return {config,manage};
})();
