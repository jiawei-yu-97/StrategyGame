'use strict';
const places=require('../asia-water-places.js');
// Attach water access to existing managed sites. The site type and identity
// remain unchanged, so existing garrison and officer management still apply.
function applyWaterSites(state,grid,editor) {
  const occupied=new Set(state.sites.flatMap(s=>editor.footprint(s,grid)));
  const footprint=s=>editor.footprint(s,grid);
  const adjacent=s=>{
    const own=new Set(footprint(s));
    return [...new Set([...own].flatMap(k=>grid.neighbors(k)).filter(k=>!own.has(k)))];
  };
  const wet=(k,rivers)=>rivers.includes(state.waters[k]);
  const land=k=>grid.inside(k)&&!occupied.has(k)&&!editor.cell(state,state.base,k).water&&
    editor.cell(state,state.base,k).access===1;
  const sites=new Map(state.sites.map(s=>[s.id,s]));
  function addSite(def,k,name=def.name,id=def.id) {
    const site={id,name,displayName:name,type:'fort',lon:def.lon,lat:def.lat,k,
      sourceK:grid.at(def.lon,def.lat),preferredK:k,source:def.source,
      unitId:def.unitId,unitName:def.unitName,landmark:def.landmark,
      note:def.note,confidence:'low',adminConfidence:'regional',from:190,to:280,aliases:[]};
    const [x,y]=grid.xy(k),[a,b]=grid.project(def.lon,def.lat);
    site.snapKm=Math.round(Math.hypot(x-a,y-b)*10)/10;
    state.sites.push(site);sites.set(id,site);occupied.add(k);
    return site;
  }
  for(const def of places.regional) {
    if(sites.has(def.id))continue;
    let k=def.k;
    if(k===undefined) {
      const start=grid.at(def.lon,def.lat),seen=new Set([start]),queue=[start];
      let front=[start];
      for(let i=0;i<5;i++){
        const next=[];
        for(const k of front)for(const n of grid.neighbors(k))
          if(!seen.has(n)){seen.add(n);queue.push(n);next.push(n)}
        front=next;
      }
      // Search only the nearby regional reference, not the whole map.
      const [x,y]=grid.project(def.lon,def.lat);
      const candidates=queue.filter(n=>{
        const [a,b]=grid.xy(n);
        return Math.hypot(a-x,b-y)<=35&&land(n)&&grid.neighbors(n).some(j=>wet(j,def.rivers));
      }).sort((a,b)=>{
        const d=k=>{const [u,v]=grid.xy(k);return Math.hypot(u-x,v-y)};
        return d(a)-d(b)||a-b;
      });
      k=candidates[0];
    }
    if(k===undefined||!land(k)||!grid.neighbors(k).some(n=>wet(n,def.rivers)))
      throw Error('港渡岸点不可用 '+def.id+' '+k);
    addSite(def,k);
  }
  const defs=[...places.existing,...places.regional];
  for(const def of defs) {
    const site=sites.get(def.id);
    if(!site)throw Error('缺少港渡站点 '+def.id);
    const waterTiles=adjacent(site).filter(k=>wet(k,def.rivers)).sort((a,b)=>a-b);
    if(!waterTiles.length)throw Error('港渡没有邻接水格 '+def.id);
    site.port={kind:def.kind,water:def.rivers.join('、'),waterTiles,source:def.source,note:def.note};
    if(!def.pair&&!places.paired.includes(def.id))continue;
    const pairId='landing:'+def.id;
    if(sites.has(pairId))continue;
    const [sx,sy]=grid.xy(site.k),candidates=[];
    for(const w of waterTiles) {
      const [wx,wy]=grid.xy(w),vx=sx-wx,vy=sy-wy;
      for(const k of grid.neighbors(w)) {
        if(!land(k)||grid.neighbors(k).some(n=>footprint(site).includes(n)))continue;
        const [x,y]=grid.xy(k),ux=x-wx,uy=y-wy;
        const cosine=(vx*ux+vy*uy)/(Math.hypot(vx,vy)*Math.hypot(ux,uy));
        if(cosine<-.25)candidates.push({k,w,cosine,d:Math.hypot(x-sx,y-sy)});
      }
    }
    candidates.sort((a,b)=>a.cosine-b.cosine||a.d-b.d||a.k-b.k);
    if(!candidates.length)throw Error('找不到对岸示意点 '+def.id);
    const {k,w}=candidates[0],[lon,lat]=grid.lonLat(k);
    const label=(site.landmark||site.name.replace(/^.*-/,'').replace(/县$/,''))+'对岸渡点（示意）';
    const other=addSite({...def,lon,lat,note:'为通行验证设置的对岸示意点，具体古渡位置待核。'},k,label,pairId);
    other.port={kind:'ferry',water:def.rivers.join('、'),waterTiles:[w],source:def.source,
      note:'与对岸通过同一水格连接，位置为游戏示意。'};
  }
  return state;
}
module.exports={applyWaterSites};
