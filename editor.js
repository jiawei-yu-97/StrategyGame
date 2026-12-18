'use strict';
const $=id=>document.getElementById(id), canvas=$('map'), ctx=canvas.getContext('2d');
const W=2448,H=2160, aspect=Math.cos(32*Math.PI/180), km=111.2/360;
const region=[0,0,W,H], places=window.PLACES||[], credits='produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. CC BY 4.0 https://creativecommons.org/licenses/by/4.0/';
$('credits').textContent=credits;
const vegetation=['森林','灌丛','草地','农田','建成区','裸地','冰雪','水域','湿地','苔藓'],
 codes=[10,20,30,40,50,60,70,80,90,100], colors=['#327154','#849958','#afbe72','#e3c47a','#c08776','#b4a697','#ffffff','#408dc1','#52aea2','#908553'],
 lands=['平原','丘陵','山地'], rock=['#c9cf8b','#bc995d','#856b58'], rules=['自动','普通','困难','禁止','道路'], ink=['','#f6faf1','#ffb436','#e22f24','#40eafa'];
vegetation.forEach(v=>$('cover').add(new Option(v,v)));
places.forEach(([n],i)=>$('locate').add(new Option(n,i)));
let base, pixels, grid, selection=-1, pending, mode='pan', scale=1, ox=0,oy=0, vw,vh,dirty=false;
const surface=document.createElement('canvas');surface.width=W;surface.height=H;
const sc=surface.getContext('2d',{willReadFrequently:true});
const clamp=(a,l,h)=>Math.max(l,Math.min(h,a)), msg=s=>$('msg').textContent=s;
const elev=(i,p=pixels)=>p[4*i]*256+p[4*i+1];
async function decode(data){
 const img=new Image();img.src='data:image/png;base64,'+data.png;await img.decode();
 if(img.width!==W||img.height!==H)throw Error('底图尺寸错误');
 const tmp=document.createElement('canvas');tmp.width=W;tmp.height=H;
 const c=tmp.getContext('2d');c.drawImage(img,0,0);
 const raw=c.getImageData(0,0,W,H).data;
 const rgb=new Uint8Array(W*H*3);
 for(let i=0,j=0;i<raw.length;i+=4){rgb[j++]=raw[i];rgb[j++]=raw[i+1];rgb[j++]=raw[i+2]}
 const hash=await crypto.subtle.digest('SHA-256',rgb);
 if('qinshu-'+Array.from(new Uint8Array(hash,0,8),n=>n.toString(16).padStart(2,'0')).join('')!==data.id)throw Error('底图校验失败');
 return raw;
}
const palette=[], stops=[[0,118,157,132],[500,165,183,120],[1000,209,187,128],[2000,181,134,96],[3500,136,104,89],[5500,239,238,229]];
for(let z=0;z<=9000;z++){
 let j=1;while(j<5&&stops[j][0]<z)j++;
 const a=stops[j-1],b=stops[j],t=Math.min(1,(z-a[0])/(b[0]-a[0]));
 palette.push([1,2,3].map(k=>a[k]+(b[k]-a[k])*t));
}
const rgbColors=colors.map(s=>s.slice(1).match(/../g).map(x=>parseInt(x,16)));
const heightKey=$('key').innerHTML;
function render(){
 if(!pixels)return;
 const layer=$('layer').selectedIndex, interval=+$('contour').value, shade=$('shade').checked;
 $('key').innerHTML=layer===0?heightKey:(layer===1?vegetation:lands).map((s,i)=>'<small><span style="color:'+(layer===1?colors:rock)[i]+'">■</span> '+s+' </small>').join('');
 const image=sc.createImageData(W,H), d=image.data;
 for(let i=0;i<W*H;i++){
  const z=elev(i),l=i%W?elev(i-1):z,u=i>=W?elev(i-W):z;
  const c=layer===1?rgbColors[codes.indexOf(pixels[4*i+2])]:palette[z];
  let v=shade?1+clamp((2*z-l-u)/460,-.43,.35):1;
  if(interval&&(Math.floor(z/interval)!==Math.floor(l/interval)||Math.floor(z/interval)!==Math.floor(u/interval)))v*=.53;
  for(let k=0;k<3;k++)d[4*i+k]=c[k]*v;
  d[4*i+3]=255;
 }
 sc.putImageData(image,0,0);draw();
}
// Bounds use pixel edges, with the northwest corner at 103°E, 35°N.
function make(bounds,n,m,p=pixels){
 const [x,y,r,b]=bounds,dx=(r-x)/n,dy=(b-y)/(m+.5);
 if(![...bounds,n,m].every(Number.isInteger)||x<0||y<0||r>W||b>H||n<1||m<1||dx<1||dy<1||n*m>500000)throw Error('请扩大范围或减少行列数（最多 50 万格）');
 const cells=[],freq=new Uint32Array(101);
 for(let j=0;j<m;j++)for(let i=0;i<n;i++){
  const a=x+i*dx,t=y+(j+(i&1)/2)*dy;
  let sum=0,lo=Infinity,hi=0,total=0;freq.fill(0);
  for(let v=Math.round(t);v<Math.round(t+dy);v++)for(let u=Math.round(a);u<Math.round(a+dx);u++){
   const k=v*W+u,z=elev(k,p);sum+=z;lo=Math.min(lo,z);hi=Math.max(hi,z);freq[p[4*k+2]]++;total++;
  }
  const code=codes.reduce((a,b)=>freq[a]>=freq[b]?a:b);
  cells.push({z:Math.round(sum/total),land:hi-lo<100?0:hi-lo<500?1:2,cover:codes.indexOf(code),lo,hi,water:freq[80]/total});
 }
 return {bounds,n,m,dx,dy,cells,edits:{},edges:{}};
}
function origin(k,g=grid){
 const c=k%g.n;return [g.bounds[0]+c*g.dx,g.bounds[1]+(Math.floor(k/g.n)+(c&1)/2)*g.dy];
}
function hit(x,y){
 const {bounds:[a,b],dx,dy,n,m}=grid,i=Math.floor((x-a)/dx),j=Math.floor((y-b)/dy-(i&1)/2);
 return i<0||i>=n||j<0||j>=m?-1:j*n+i;
}
function neighbors(k,g=grid){
 const c=k%g.n,r=Math.floor(k/g.n),s=(c&1)-1;
 return [[0,-1,'北'],[1,s,'东北'],[1,s+1,'东南'],[0,1,'南'],[-1,s+1,'西南'],[-1,s,'西北']]
 .filter(([x,y])=>c+x>=0&&c+x<g.n&&r+y>=0&&r+y<g.m)
 .map(([x,y,name])=>[k+x+y*g.n,name]);
}
const edgeKey=(a,b)=>Math.min(a,b)+'-'+Math.max(a,b);
function segment(a,b){
 const [x,y]=origin(a),[u,v]=origin(b),{dx,dy}=grid;
 return x===u?[x,Math.max(y,v),x+dx,Math.max(y,v)]:[Math.max(x,u),Math.max(y,v),Math.max(x,u),Math.min(y,v)+dy];
}
const X=x=>ox+x*aspect*scale,Y=y=>oy+y*scale;
function fit([x,y,r,b]){
 scale=Math.min((vw-24)/((r-x)*aspect),(vh-36)/(b-y));
 ox=(vw-(r+x)*aspect*scale)/2;oy=(vh-(b+y)*scale)/2;draw();
}
function zoom(f,x=vw/2,y=vh/2){
 const s=clamp(scale*f,Math.min(vw/(W*aspect),vh/H)*.6,80);
 ox=x+(ox-x)*s/scale;oy=y+(oy-y)*s/scale;scale=s;draw();
}
// Intersect each segment with column strips, then account for the half-row offset.
function riverIndex(g){
 const byCell=new Map(),[left,top]=g.bounds;
 for(const [tier,name,points] of window.RIVERS){
  for(let i=2;i<points.length;i+=2){
   let x=(points[i-2]-left)/g.dx,y=(points[i-1]-top)/g.dy,
       u=(points[i]-left)/g.dx,v=(points[i+1]-top)/g.dy;
   if(x>u){[x,u]=[u,x];[y,v]=[v,y]}
   for(let c=Math.max(0,Math.floor(x));c<g.n&&(c<u||u===x&&c===Math.floor(x));c++){
    const at=t=>y+(t-x)*(v-y)/(u-x);
    const a=x===u?y:at(Math.max(c,x)),b=x===u?v:at(Math.min(c+1,u)),shift=(c&1)/2;
    const end=Math.max(a,b)-shift;
    for(let r=Math.max(0,Math.floor(Math.min(a,b)-shift));r<g.m&&(r<end||a===b&&r===Math.floor(end));r++){
     const k=r*g.n+c;
     if(!byCell.has(k))byCell.set(k,new Map());
     byCell.get(k).set(name,tier);
    }
   }
  }
 }
 return byCell;
}
function drawRivers(){
 const level=+$('rivers').value;
 if(!level)return;
 ctx.save();
 ctx.drawImage(waterMask,ox,oy,W*aspect*scale,H*scale);
 ctx.lineCap=ctx.lineJoin='round';
 for(let t=level;t>=1;t--){
  ctx.beginPath();
  for(const [tier,name,p] of window.RIVERS){
   if(tier!==t)continue;
   ctx.moveTo(X(p[0]),Y(p[1]));
   for(let i=2;i<p.length;i+=2)ctx.lineTo(X(p[i]),Y(p[i+1]));
  }
  const width=(t===1?2.1:1.05)*clamp(Math.sqrt(scale),.8,2);
  ctx.lineWidth=width+1;ctx.strokeStyle='#defbffb0';ctx.stroke();
  ctx.lineWidth=width;ctx.strokeStyle=t===1?'#0069ab':'#2089bf';ctx.stroke();
 }
 ctx.restore();
}
const labelRivers=window.RIVERS.filter(([tier])=>tier===1).sort((a,b)=>Number(/^汉[江水]$/.test(b[1]))-Number(/^汉[江水]$/.test(a[1])));
const waterMask=document.createElement('canvas');
waterMask.width=W;waterMask.height=H;
function mapWater(){
 const c=waterMask.getContext('2d'),d=c.createImageData(W,H);
 for(let i=0;i<W*H;i++)if(pixels[4*i+2]===80)d.data.set([20,186,222,245],4*i);
 c.putImageData(d,0,0);
}
function draw(){
 if(!grid||!vw)return;
 ctx.clearRect(0,0,vw,vh);ctx.drawImage(surface,ox,oy,W*aspect*scale,H*scale);
 const {dx,dy,n,m,bounds:[a,b]}=grid,w=dx*aspect*scale,h=dy*scale,layer=$('layer').selectedIndex;
 const show=$('lines').checked&&Math.min(w,h)>5;
 const i0=Math.max(0,Math.floor(-X(a)/w)),j0=Math.max(0,Math.floor(-Y(b)/h)-1);
 ctx.beginPath();
 for(let j=j0;j<m&&Y(b)+j*h<vh;j++)for(let i=i0;i<n&&X(a)+i*w<vw;i++){
  const k=j*n+i,x=X(a)+i*w,y=Y(b)+(j+(i&1)/2)*h,e=grid.edits[k];
  if(layer===2||e){
   const cell=e||grid.cells[k];
   ctx.fillStyle=layer===2?rock[cell.land]:layer===1?colors[cell.cover]:'rgb('+palette[Math.max(0,cell.z)].join(',')+')';
   ctx.globalAlpha=.82;ctx.fillRect(x,y,w+.2,h+.2);ctx.globalAlpha=1;
   if(e){ctx.fillStyle='#fff4ac';ctx.fillRect(x,y,Math.min(w,4),Math.min(h,4))}
  }
  if($('riparian').checked&&grid.rivers.has(k)&&[...grid.rivers.get(k).values()].some(t=>t<=+$('rivers').value)){
   ctx.fillStyle='#008fff50';ctx.fillRect(x,y,w,h);
   ctx.strokeStyle='#004882';ctx.lineWidth=1;ctx.strokeRect(x,y,w,h);
  }
  if(show)ctx.rect(x,y,w,h);
 }
 ctx.strokeStyle='#142d3329';ctx.lineWidth=.8;ctx.stroke();
 drawRivers();
 function rect([x,y,r,t],color){
  ctx.lineWidth=2;ctx.strokeStyle=color;ctx.strokeRect(X(x),Y(y),(r-x)*scale*aspect,(t-y)*scale);
 }
 if(selection>=0){
  const [x,y]=origin(selection);rect([x,y,x+dx,y+dy],'#fff39c');
 }
 for(const [key,v] of Object.entries(grid.edges)){
  const [x,y,u,t]=segment(...key.split('-').map(Number));
  ctx.beginPath();ctx.moveTo(X(x),Y(y));ctx.lineTo(X(u),Y(t));ctx.strokeStyle='#18322c';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle=ink[v];ctx.lineWidth=3;ctx.stroke();
 }
 if(pending)rect(pending,'#ffe09a');
 const used=[];
 if($('labels').checked){
  for(const [name,lon,lat,type] of places){
   if(type===3)continue;
   const x=X((lon-103)*360),y=Y((35-lat)*360);
   if(x<0||x>vw||y<0||y>vh||used.some(([u,v])=>Math.abs(x-u)<60&&Math.abs(y-v)<21))continue;
   used.push([x,y]);ctx.font=type===0?'bold 15px serif':'13px serif';ctx.lineWidth=3;ctx.strokeStyle='#162b2aea';ctx.fillStyle=['#fff5d5','#fff','#f4cd95','#a9eaff'][type];
   const text=(type<2?'• ':'')+name;const tx=Math.min(x,vw-ctx.measureText(text).width-4);ctx.strokeText(text,tx,y);ctx.fillText(text,tx,y);
  }
 }
 if($('labels').checked&&+$('rivers').value){
  const seen=new Set(),anchors=[];
  ctx.font='bold 12px serif';ctx.lineWidth=3;ctx.strokeStyle='#003958';ctx.fillStyle='#cef6ff';
  for(const [tier,name,p] of labelRivers){
   if(tier!==1||seen.has(name))continue;
   for(let i=0;i<p.length;i+=4){
    const x=X(p[i]),y=Y(p[i+1]);
    if(x<10||x>vw-55||y<45||y>vh-32||anchors.some(([a,b])=>Math.abs(x-a)<85&&Math.abs(y-b)<45)||used.some(([a,b])=>Math.abs(a-x)<46&&Math.abs(b-y)<17))continue;
    ctx.strokeText(name,x,y);ctx.fillText(name,x,y);seen.add(name);anchors.push([x,y]);break;
   }
  }
 }
 const len=[.1,.2,.5,1,2,5,10,20,50,100,200,500].filter(v=>v*scale/km<110).pop()||.1;
 $('scale').textContent='↑ 北　约 '+len+' km';$('scale').style.borderBottom='2px solid #eee';$('scale').style.width=len*scale/km+'px';$('scale').style.whiteSpace='nowrap';
}
const past=[],future=[];
function update(){
 const g=grid,k=selection,e=g.edits[k]||g.cells[k];
 $('stats').textContent=g.n+' × '+g.m+' 格 · '+(g.dx*km*aspect).toFixed(1)+' × '+(g.dy*km).toFixed(1)+' km / 格';
 $('undo').disabled=!past.length;$('redo').disabled=!future.length;
 $('apply').disabled=k<0;$('reset').disabled=!g.edits[k];
 $('details').textContent=e?'列 '+(k%g.n+1)+' · 行 '+(Math.floor(k/g.n)+1)+'　'+(g.edits[k]?'已修改':'采样')+'\n'+e.z+' m · '+lands[e.land]+' · '+vegetation[e.cover]+'\n原始范围 '+g.cells[k].lo+' – '+g.cells[k].hi+' m':'点选格子查看采样，拖动浏览地图';
 if(e){
  const names=[...(g.rivers.get(k)||[])].filter(([,t])=>t<=+$('rivers').value).map(([name])=>name);
  $('details').textContent+='\n水面采样 '+(100*g.cells[k].water).toFixed(1)+'%';
  if(+$('rivers').value)$('details').textContent+=' · '+(names.join('、')||'当前图层无河线');
 }
 $('edges').replaceChildren();
 if(k>=0&&mode==='edge')for(const [j,name] of neighbors(k)){
  const btn=document.createElement('button'),v=g.edges[edgeKey(k,j)]||0;
  btn.textContent=name+' · '+rules[v];btn.style.borderColor=ink[v];btn.onclick=()=>changeEdge(k,j);$('edges').append(btn);
 }
 const [a,b,r,t]=pending||g.bounds;
 $('bounds').textContent=(pending?'待生成 ':'当前 ')+(103+a/360).toFixed(2)+'–'+(103+r/360).toFixed(2)+'°E · '+(35-t/360).toFixed(2)+'–'+(35-b/360).toFixed(2)+'°N';
 draw();
}
function record(batch){
 if(!batch.length)return;
 // A brush may revisit a cell. Preserve the first value for undo.
 if(batch.length>1){
  const unique=new Map();
  for(const change of batch){
   const first=unique.get(change[1]);
   if(first)first[3]=change[3];else unique.set(change[1],change);
  }
  batch=[...unique.values()];
 }
 past.push(batch);if(past.length>100)past.shift();future.length=0;dirty=true;
}
function setValue(group,key,value){
 if(value===undefined)delete grid[group][key];else grid[group][key]=value;
}
function travel(from,to){
 const changes=from.pop();if(!changes)return;
 for(const [group,key,before,after] of changes)setValue(group,key,from===past?before:after);
 to.push(changes);dirty=true;update();
}
$('undo').onclick=()=>travel(past,future);$('redo').onclick=()=>travel(future,past);
function changeEdge(a,b){
 const key=edgeKey(a,b),v=$('rule').selectedIndex||undefined,old=grid.edges[key];
 if(old!==v){record([['edges',key,old,v]]);setValue('edges',key,v)}
 msg('共边已设为'+rules[v||0]+'，双向生效');update();
}
function paint(k,changes,reset=false){
 if(k<0)return;
 const old=grid.edits[k],cell=old||grid.cells[k];
 let value;
 if(!reset){
  const z=$('height'),land=$('land').selectedIndex,cover=$('cover').selectedIndex;
  if(!z.validity.valid)return msg('海拔请输入 −500 到 9000 的整数');
  if(!z.value&&!land&&!cover)return msg('请先填写海拔或选择地貌、覆盖类型');
  value={z:z.value===''?cell.z:+z.value,land:land?land-1:cell.land,cover:cover?cover-1:cell.cover};
  if(value.z===cell.z&&value.land===cell.land&&value.cover===cell.cover)return;
 }else if(!old)return;
 changes.push(['edits',k,old,value]);setValue('edits',k,value);
}
for(const id of ['apply','reset'])$(id).onclick=()=>{const batch=[];paint(selection,batch,id==='reset');record(batch);update()};
function choose(name){
 mode=name;document.querySelectorAll('[data-mode]').forEach(el=>el.classList.toggle('on',el.dataset.mode===mode));
 $('edgePanel').hidden=mode!=='edge';$('brush').hidden=mode==='edge';
 canvas.style.cursor=mode==='pan'?'grab':'crosshair';
 msg({pan:'拖动平移 · 滚轮或双指缩放 · 点选查看',edge:'点格中心选格，点边界修改双向通行',paint:'设置属性后拖动涂绘，每笔可撤销',box:'在地图上拖出矩形，再生成格网'}[mode]);update();
}
$('modes').onclick=e=>{if(grid&&e.target.dataset.mode)choose(e.target.dataset.mode)};
function install(g){
 grid=g;grid.rivers=riverIndex(g);mapWater();selection=-1;pending=null;past.length=future.length=0;dirty=false;
 $('height').value='';$('land').selectedIndex=$('cover').selectedIndex=0;
 $('cols').value=g.n;$('rows').value=g.m;
 choose('pan');fit(g.bounds);
}
function preset(bounds){
 pending=bounds;fit(bounds);update();msg('已预览范围，点击生成格网替换当前地图');
}
$('region').onclick=()=>preset(region);
$('hanzhong').onclick=()=>{
 $('unit').selectedIndex=1;$('unit').onchange();$('cols').value=45;$('rows').value=33;
 preset([955,480,1642,907]);
};
$('unit').onchange=()=>{$('km').hidden=!!$('unit').selectedIndex;$('counts').hidden=!$('km').hidden};
const discard=()=>!dirty||confirm('当前有未保存的修改。继续会替换地图，确定继续？');
$('generate').onclick=()=>{
 try{
 const b=pending||grid.bounds,d=+$('km').value;
 let n=+$('cols').value,m=+$('rows').value;
 if(!$('unit').selectedIndex){
  if(!(d>=1&&d<=100))throw Error('每格距离应为 1–100 公里');
  n=Math.max(1,Math.round((b[2]-b[0])*km*aspect/d));m=Math.max(1,Math.round((b[3]-b[1])*km/d-.5));
 }
 if(!discard())return;
 install(make(b,n,m));dirty=true;msg('已生成格网 · 地貌按格内高差粗分');
 }catch(e){msg(e.message)}
};
$('fresh').onclick=()=>{if(discard()){$('unit').selectedIndex=0;$('unit').onchange();$('km').value=10;install(make(region,64,66))}};
$('locate').onchange=()=>{
 if($('locate').value==='')return;
 const [name,x,y]=places[+$('locate').value];scale=Math.max(scale,1.5);
 ox=vw/2-(x-103)*360*aspect*scale;oy=vh/2-(35-y)*360*scale;
 $('locate').value='';msg(name+' · '+x+'°E '+y+'°N');draw();
};
for(const id of ['layer','shade','contour'])$(id).onchange=render;
$('rivers').onchange=()=>{
 $('riparian').disabled=!+$('rivers').value;update();
};
$('riparian').onchange=draw;
for(const id of ['lines','labels'])$(id).onchange=draw;
$('plus').onclick=()=>zoom(1.5);$('minus').onclick=()=>zoom(1/1.5);
$('fit').onclick=()=>fit(region);$('focusGrid').onclick=()=>fit(grid.bounds);
const world=([x,y])=>[(x-ox)/scale/aspect,(y-oy)/scale];
function point(e){const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),...point(e))};
const fingers=new Map(),span=()=>{const [[a,b],[c,d]]=fingers.values();return Math.hypot(a-c,b-d)};
let drag;
function stroke(p){
 const k=hit(...world(p));if(k<0||k===drag.last)return;
 selection=drag.last=k;paint(k,drag.changes);
}
canvas.onpointerdown=e=>{
 if(!grid)return;
 canvas.setPointerCapture(e.pointerId);
 const p=point(e);fingers.set(e.pointerId,p);
 if(fingers.size>1){if(drag)record(drag.changes);drag=null;update();return}
 drag={p,ox,oy,changes:[],moved:false};if(mode==='paint'){stroke(p);update()}
};
canvas.onpointermove=e=>{
 if(!grid)return;
 const p=point(e),[x,y]=world(p);
 $('coord').textContent=x>=0&&y>=0&&x<W&&y<H?(103+x/360).toFixed(3)+'°E '+(35-y/360).toFixed(3)+'°N · '+elev(Math.floor(y)*W+Math.floor(x))+' m':'';
 if(!fingers.has(e.pointerId))return;
 if(fingers.size===2){
  const old=span();fingers.set(e.pointerId,p);if(old)zoom(span()/old,...p);return;
 }
 if(!drag)return;
 const dx=p[0]-drag.p[0],dy=p[1]-drag.p[1];
 if(Math.hypot(dx,dy)>4)drag.moved=true;
 if(mode==='paint'){
  const start=drag.previous||drag.p;
  const steps=Math.max(1,Math.ceil(Math.max(Math.abs(p[0]-start[0])/(grid.dx*aspect*scale),Math.abs(p[1]-start[1])/(grid.dy*scale))));
  for(let i=1;i<=steps;i++)stroke(start.map((v,j)=>v+(p[j]-v)*i/steps));
  drag.previous=p;
  update();
 }
 else if(mode==='pan'&&drag.moved){ox=drag.ox+dx;oy=drag.oy+dy;draw()}
 else if(mode==='box'){
  const [a,b]=world(drag.p);
  pending=[Math.min(x,a),Math.min(y,b),Math.max(x,a),Math.max(y,b)].map((v,i)=>clamp(Math.round(v),0,i%2?H:W));draw();
 }
};
canvas.onpointerup=canvas.onpointercancel=e=>{
 fingers.delete(e.pointerId);if(!drag)return;
 const [x,y]=world(point(e)),k=hit(x,y);
 record(drag.changes);
 if(mode==='box'&&pending)msg('已框选，设置格子尺度后生成');
 if(!drag.moved&&['edge','pan'].includes(mode)){
  selection=k;
  if(mode==='edge'&&k>=0)for(const [j] of neighbors(k)){
   const [a,b,r,t]=segment(k,j);
   if(Math.hypot((x-clamp(x,a,r))*aspect,y-clamp(y,b,t))*scale<Math.min(8,grid.dx*aspect*scale*.2,grid.dy*scale*.2)){changeEdge(k,j);break}
  }
 }
 drag=null;update();
};
function save(full){
 const {bounds,n,m,edits,edges}=grid;
 const file={version:1,base:base.id,bounds,n,m,edits,edges,credits};
 if(full)file.png=base.png;
 const blob=new Blob([JSON.stringify(file)]),link=document.createElement('a');
 link.download='秦蜀-'+n+'x'+m+(full?'-完整':'')+'.map';link.href=URL.createObjectURL(blob);
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 dirty=false;msg('已请求下载 · '+(blob.size/1024).toFixed(1)+' KB');
}
$('save').onclick=()=>save(false);$('full').onclick=()=>save(true);
$('openMap').onclick=()=>$('file').click();
function validate(f){
 const valid=(v,max)=>Number.isInteger(v)&&v>=0&&v<max;
 if(f.version!==1||!Array.isArray(f.bounds)||f.bounds.length!==4||typeof f.base!=='string')throw Error('不支持的地图格式');
 for(const o of [f.edits,f.edges])if(!o||o.constructor!==Object)throw Error('缺少地图记录');
 for(const [k,v] of Object.entries(f.edits)){
  if(String(+k)!==k||!valid(+k,f.n*f.m)||!Number.isInteger(v.z)||!valid(v.z+500,9501)||!valid(v.land,3)||!valid(v.cover,10))throw Error('格子记录错误');
 }
}
$('file').onchange=async()=>{
 const input=$('file'),file=input.files[0];input.value='';if(!file)return;
 try{
  if(file.size>100*1024*1024)throw Error('文件超过 100 MB');
  const f=JSON.parse(await file.text());validate(f);
  const data=f.png?{id:f.base,png:f.png}:[base,window.QINSHU].find(b=>b?.id===f.base);
  if(!data)throw Error('底图版本不同，请使用完整导出文件');
  const p=data===base?pixels:await decode(data);
  const g=make(f.bounds,f.n,f.m,p);
  for(const [key,v] of Object.entries(f.edges)){
   const [a,b]=key.split('-').map(Number);
   if(!Number.isInteger(a)||a<0||b>=g.cells.length||edgeKey(a,b)!==key||!neighbors(a,g).some(([j])=>b===j)||!Number.isInteger(v)||v<1||v>4)throw Error('格边记录错误');
  }
  if(!discard())return;
  pixels=p;base=data;g.edges=f.edges;g.edits=f.edits;install(g);render();msg('已打开 '+file.name);
 }catch(e){msg('打开失败 · '+e.message)}
};
function resize(){
 vw=canvas.clientWidth;vh=canvas.clientHeight;
 const d=Math.min(devicePixelRatio,2);canvas.width=vw*d;canvas.height=vh*d;ctx.setTransform(d,0,0,d,0,0);draw();
}
resize();new ResizeObserver(resize).observe(canvas);
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}};
async function start(){
 base=window.QINSHU;pixels=await decode(base);install(make(region,64,66));render();
}
start().catch(e=>msg('底图加载失败，可打开完整文件 · '+e.message));
