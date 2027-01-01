'use strict';
(function(root){
 let record,provider,pending;
 const copy=value=>structuredClone(value);
 const totals=state=>[0,1].map(s=>state.army.filter(u=>u.s===s).reduce((n,u)=>n+u.hp,0));
 const unit=u=>u&&({id:u.id,p:u.p,home:u.home,hp:u.hp,org:u.org,xp:u.xp,used:u.used});
 function outcome(state,a){
  if(a.siege!=null){
   const c=state.towns.find(([p])=>p===a.siege)?.[1];
   return {city:a.siege,side:c?.s,res:c?.res,garrison:state.army.filter(u=>u.home===a.siege).map(unit)}
  }
  return a.label?unit(state.army.find(u=>u.p===a.to&&u.home==null)):null
 }
 const api={
  configure(fn){provider=fn},
  start(metadata,state){
   const initial=state??provider?.();pending=null;
   record={version:1,metadata:copy(metadata??{game:'0.4',rules:'grain-4.1',map:'qinchuan-10km-v2',scenarioVersion:'7',
    scenarioId:initial?.scenarioId,campaign:initial?.campaign,player:initial?.player,aiVersion:initial?.legacy?'legacy':initial?.ai?.version,
    difficulty:initial?.ai?.difficulty,aggression:initial?.ai?.aggression,seed:null}),snapshots:[],events:[]};
   if(initial)api.snapshot(initial,'initial')
  },
  snapshot(state,phase='turn'){
   if(!record)return;
   const ai=state.ai&&{...state.ai,sides:state.ai.sides.map(({trace,...plan})=>plan)};
   record.snapshots.push(copy({...state,ai,phase,eventOffset:record.events.length,historyLog:[]}))
  },
  turn(side,grain){
   if(!record)return;
   const state=provider(),round=state.round;
   const cities=[...grain.cities].map(([p,{distance,city,...report}])=>({p,...report}));
   const gates=grain.demands.filter(x=>x.gate).map(x=>({site:x.gate.p,...x.gateInfo}));
   api.trace({type:'turn',round,side,cities,gates});
   for(const [id,info] of grain.units){
    const u=state.army[id],sources=info.sources.map(x=>{
     const distance=grain.cities.get(x.city)?.distance,path=[u.home??u.p];
     while(distance?.get(path[0])>0){
      const p=path[0],next=roadLinks(p,side).find(i=>distance.get(i)===distance.get(p)-1);
      if(distance.get(p)===1){path.unshift(x.city);break}
      if(next==null)break;
      path.unshift(next)
     }
     return {...x,path}
    });
    api.trace({type:'ration',round,side,unit:id,...info,sources,streak:u.hungry,
     reason:info.shortage<=1e-9?'足额':info.reachable?'粮源不足':'路线阻断'})
   }
   api.snapshot(state)
  },
  beforeAction(u,a,delegated){
   if(!record)return;
   const state=provider();
   pending={type:'action',round:state.round,side:u.s,unit:u.id,...state.ai?.sides[u.s]?.pending,
    action:copy(a),delegated:!!delegated,before:unit(u),targetBefore:outcome(state,a),description:describe(u,a)}
  },
  afterAction(u,a){
   if(!pending)return;
   const state=provider();
   api.trace({...pending,after:unit(u),targetAfter:outcome(state,a)});pending=null
  },
  trace(event){
   if(!record)return;
   if(event.type==='result'){
    const final=provider();
    const remaining=totals(final),initial=totals(record.snapshots[0]);
    record.result={...event,remaining,initial,netLosses:initial.map((v,i)=>v-remaining[i])};
    record.finalState=copy({...final,ai:undefined})
   }
   record.events.push(copy({eventId:record.events.length+1,type:event.event,...event}))
  },
  export(){return record?copy(record):null},
  restore(data){record=data?copy(data):null;pending=null},
  filter({round,side,unit}={}){return (record?.events||[]).filter(e=>(round==null||e.round===round)&&(side==null||e.side===side)&&(unit==null||e.unit===unit)).map(copy)}
 };
 root.BattleLog=api;
})(globalThis);
