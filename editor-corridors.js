'use strict';
// Approximate checkpoints along documented historical routes, not an ancient road survey.
window.Corridors=(()=>{
 const roads={"陈仓道": [["陈仓", 107.22, 34.36], ["大散关", 107.01, 34.27], ["凤州", 106.65, 33.97], ["两当", 106.3, 33.91], ["徽县", 106.09, 33.77], ["略阳", 106.15, 33.33], ["勉县", 106.67, 33.15]], "褒斜道": [["斜谷口", 107.67, 34.19], ["桃川", 107.55, 34.056], ["太白", 107.32, 34.06], ["江口", 107.054, 33.726], ["马道", 106.99, 33.4], ["褒谷口", 106.97, 33.19]]};
 let current;
 // Vertices represent distinct low-ground components, never whole grid cells.
 function assess(points,g,radius){
 const {n,m}=g,graph=new Map();
 const coords=points.map(([s,x,y])=>[(x-103)*360*km*aspect,(35-y)*360*km]);
 const dist=(x,y,[a,b])=>Math.hypot(x-a,y-b);
 const inside=new Map();
 for(let k=0;k<n*m;k++){
  const [u,v]=origin(k,g),x=(u+g.dx/2)*km*aspect,y=(v+g.dy/2)*km;
  const inBand=coords.slice(1).some(([a,b],i)=>{
   const [c,d]=coords[i],vx=a-c,vy=b-d,t=clamp(((x-c)*vx+(y-d)*vy)/(vx*vx+vy*vy),0,1);
   return dist(x,y,[c+t*vx,d+t*vy])<=radius;
  });
  if(inBand)inside.set(k,coords.map(pt=>dist(x,y,pt)));
 }
 for(const k of inside.keys())for(const [j] of neighbors(k,g)){
  if(j<=k||!inside.has(j))continue;
  for(const {components:[a,b]} of Terrain.outlet(k,j,g).runs){
   for(const [id,other,cell] of [[a,b,k],[b,a,j]]){
    if(!graph.has(id))graph.set(id,{links:new Set(),cell});
    graph.get(id).links.add(other);
   }
  }
 }
 const seen=new Set(),groups=[];
 for(const id of graph.keys()){
  if(seen.has(id))continue;
  const queue=[id],range=coords.map(()=>Infinity);seen.add(id);
  for(const node of queue){
   const {links,cell}=graph.get(node);
   inside.get(cell).forEach((d,i)=>range[i]=Math.min(range[i],d));
   for(const other of links)if(!seen.has(other)){seen.add(other);queue.push(other)}
  }
  groups.push(range.map(d=>d<=10));
 }
 return {all:groups.some(row=>row.every(Boolean)),
   gaps:points.slice(1).flatMap(([s],i)=>groups.some(r=>r[i]&&r[i+1])?[]:[points[i][0]+'—'+s]),
   longest:Math.max(0,...groups.map(row=>row.filter(Boolean).length))};
}
 function reset(){
  current=null;
  $('corridor').value='';
  $('report').textContent='';
 }
 function select(){
  const name=$('corridor').value;
  reset();
  if(!name){draw();return}
  $('corridor').value=name;
  const points=roads[name];
  const path=points.map(([s,x,y])=>[s,(x-103)*360,(35-y)*360]);
  const [l,t,r,b]=grid.bounds;
  if(path.some(([,x,y])=>x<l||x>r||y<t||y>b)){
   $('report').textContent='当前范围没有覆盖完整线路。请先载入秦川或秦蜀全图。';
   draw();return;
  }
  const result=assess(points,grid,15);
  current={path,result};
  const Xs=path.map(p=>p[1]),Ys=path.map(p=>p[2]);
  $('layer').selectedIndex=6;
  render();
  fit([Math.min(...Xs)-115,Math.min(...Ys)-90,Math.max(...Xs)+115,Math.max(...Ys)+90]);
  $('report').textContent=(result.all?'全线连通。':'未全线连通。')+
    (result.gaps.length?'未连通区段为 '+result.gaps.join('、')+'。':'')+
    '连线只示意核验区段。橙虚线未通过，青线通过。仅检查自然地形，不计栈道与人工格边。';
 }
 function drawAudit(){
  if(!current||$('layer').selectedIndex!==6)return;
  const {path,result}=current;
  ctx.save();
  for(let i=1;i<path.length;i++){
   const [a,x,y]=path[i-1],[b,u,v]=path[i],fail=result.gaps.includes(a+'—'+b);
   ctx.beginPath();ctx.moveTo(X(x),Y(y));ctx.lineTo(X(u),Y(v));
   ctx.lineWidth=5;ctx.strokeStyle='#132f34';ctx.setLineDash([]);ctx.stroke();
   ctx.setLineDash(fail?[7,5]:[]);ctx.strokeStyle=fail?'#ff9b54':'#71fff2';ctx.lineWidth=3;ctx.stroke();
  }
  ctx.setLineDash([]);ctx.font='bold 13px serif';
  for(const [n,x,y] of path){
   ctx.fillStyle='#132f34';ctx.fillRect(X(x)-4,Y(y)-4,8,8);
   ctx.fillStyle='#ffe8a8';ctx.fillRect(X(x)-2,Y(y)-2,4,4);
   ctx.strokeStyle='#142d30';ctx.lineWidth=4;ctx.strokeText(n,X(x)+6,Y(y)-5);ctx.fillText(n,X(x)+6,Y(y)-5);
  }
  ctx.restore();
 }
 return {roads,assess,reset,select,drawAudit};
})();
