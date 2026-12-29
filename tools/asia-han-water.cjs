'use strict';
// The existing Natural Earth reference is modern and approximate at 10 km.
// Rasterize the connected Han River segments into one hex-wide game waterway.
function applyRiverWater(state, grid, history, editor, name, expected) {
  const segments=history.rivers.filter(r=>r.name===name);
  if(segments.length!==expected)throw Error(name+'参考河线段数异常');
  const cells=new Set();
  function connect(a,b) {
    if(a<0||b<0)throw Error('河线超出格网');
    cells.add(a);
    while(a!==b) {
      const [bx,by]=grid.xy(b);
      const next=grid.neighbors(a).sort((u,v)=>{
        const dist=k=>{const [x,y]=grid.xy(k);return (x-bx)**2+(y-by)**2};
        return dist(u)-dist(v)||u-v;
      })[0];
      if(next===undefined||cells.size>10000)throw Error('河线连接失败');
      const [ax,ay]=grid.xy(a),[nx,ny]=grid.xy(next);
      if((nx-bx)**2+(ny-by)**2>=(ax-bx)**2+(ay-by)**2)throw Error('河线未收敛');
      a=next;cells.add(a);
    }
  }
  for(const segment of segments) {
    const pts=segment.points;
    for(let i=1;i<pts.length;i++) {
      const [x0,y0]=grid.project(...pts[i-1]),[x1,y1]=grid.project(...pts[i]);
      const steps=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)));
      let previous=grid.at(...pts[i-1]);
      for(let j=1;j<=steps;j++) {
        const t=j/steps,point=grid.unproject(x0+(x1-x0)*t,y0+(y1-y0)*t);
        const current=grid.at(...point);
        connect(previous,current);previous=current;
      }
    }
  }
  // Keep fortifications on land. At 10 km resolution the river can snap to
  // their center, so route that short stretch around the occupied hex.
  const occupied=new Set(state.sites.flatMap(s=>editor.footprint(s,grid)));
  const conflicts=new Set([...cells].filter(k=>occupied.has(k)));
  for(const k of conflicts)cells.delete(k);
  const handled=new Set();
  for(const k of conflicts) {
    if(handled.has(k))continue;
    const cluster=[k];handled.add(k);
    for(let i=0;i<cluster.length;i++)for(const j of grid.neighbors(cluster[i]))
      if(conflicts.has(j)&&!handled.has(j)){handled.add(j);cluster.push(j)}
    let exits=[...new Set(cluster.flatMap(j=>grid.neighbors(j).filter(n=>cells.has(n))))];
    if(exits.length<2)continue;
    // A line through a multi-hex city can touch several sides of its
    // footprint. Retain the two most distant exits and route one bank-side
    // channel, leaving land access around the other sides of the city.
    let pair=[exits[0],exits[1]],longest=-1;
    for(const a of exits)for(const b of exits)if(a<b){
      const [x,y]=grid.xy(a),[u,v]=grid.xy(b),d=(x-u)**2+(y-v)**2;
      if(d>longest){longest=d;pair=[a,b]}
    }
    for(const exit of exits)if(!pair.includes(exit))cells.delete(exit);
    exits=pair;
    const ring=new Set(cluster);
    for(let i=0,front=[...cluster];i<5;i++){
      const next=[];
      for(const j of front)for(const n of grid.neighbors(j))if(!ring.has(n)){ring.add(n);next.push(n)}
      front=next;
    }
    for(const j of occupied)ring.delete(j);
    for(const target of exits.slice(1)) {
      const queue=[[exits[0]]],seen=new Set([exits[0]]);
      let route;
      for(let i=0;i<queue.length;i++) {
        const p=queue[i],last=p.at(-1);
        if(last===target){route=p;break}
        for(const j of grid.neighbors(last))if(ring.has(j)&&!seen.has(j)) {
          seen.add(j);queue.push([...p,j]);
        }
      }
      if(!route)throw Error('城关附近无法绕行'+name+' '+k);
      for(const j of route)cells.add(j);
    }
  }
  // Preserve existing manually recorded water, including local
  // two-cell bends along the upper course.
  for(const [k,waterName] of Object.entries(state.waters))if(waterName===name||(name==='汉水'&&waterName==='汉江')){
    cells.add(+k);state.waters[k]=name;
  }
  for(const k of cells) {
    if(state.waters[k]&&state.waters[k]!=='水域')continue;
    state.waters[k]=name;
  }
  editor.reconcileWater(state,grid);
  return [...cells];
}
function applyHanWater(state,grid,history,editor){
  const cells=applyRiverWater(state,grid,history,editor,'汉水',4);
  // Widen one hex at the crossing to prevent a land-only shortcut between
  // Fancheng and Xiangyang. This is a schematic game-scale adjustment.
  const crossing=364200;
  if(state.sites.some(s=>editor.footprint(s,grid).includes(crossing)))throw Error('襄樊渡口与城关重叠');
  state.waters[crossing]='汉水';
  if(!cells.includes(crossing))cells.push(crossing);
  return cells;
}
function applyYangtzeWater(state,grid,history,editor){return applyRiverWater(state,grid,history,editor,'长江',5)}
function applyHanSites(state,grid,places) {
  const {fortCounties,mapV2Placements}=places;
  for(const site of state.sites) {
    const override=fortCounties[site.id];
    if(override&&override[0]===null&&site.type==='fort') {
      const [,landmark,caveat]=override;
      Object.assign(site,{county:null,landmark,name:site.unitName+'-'+landmark,
        displayName:site.unitName+'-'+landmark,note:caveat});
    }
    const placement=mapV2Placements[site.id];
    if(placement) {
      if(!grid.inside(placement.k))throw Error('站点越界 '+site.id);
      site.k=placement.k;site.preferredK=placement.k;
      const [lon,lat]=grid.lonLat(placement.k),rad=Math.PI/180;
      const a=Math.sin((lat-site.lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(site.lat*rad)*Math.sin((lon-site.lon)*rad/2)**2;
      site.snapKm=Math.round(2*grid.R*Math.asin(Math.sqrt(a))*10)/10;
      if(!(site.note||'').includes(placement.note))site.note=(site.note||'')+'。'+placement.note;
    }
  }
}
module.exports={applyHanWater,applyHanSites,applyYangtzeWater};
