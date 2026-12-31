'use strict';
const $=id=>document.getElementById(id), canvas=$('map'), ctx=canvas.getContext('2d');
const W=2448,H=2160, aspect=Math.cos(32*Math.PI/180), km=111.2/360;
const region=[0,0,W,H], places=window.PLACES||[], credits='produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. CC BY 4.0 https://creativecommons.org/licenses/by/4.0/';
$('credits').textContent=credits;
const vegetation=['森林','灌丛','草地','农田','建成区','裸地','冰雪','水域','湿地','苔藓'],
 codes=[10,20,30,40,50,60,70,80,90,100], colors=['#327154','#849958','#afbe72','#e3c47a','#c08776','#b4a697','#ffffff','#408dc1','#52aea2','#908553'],
 lands=['平原','丘陵','山地','险峰','草地','戈壁'], rock=['#c9cf8b','#bc995d','#856b58','#5b6472','#79a65a','#b69b7d'], rules=['自动','普通','困难','禁止'], ink=['','#f6faf1','#ffb436','#e22f24'];
vegetation.forEach(v=>$('cover').add(new Option(v,v)));
places.forEach(([n],i)=>$('locate').add(new Option(PlaceName.format(n),i)));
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
const layerKeys=[
 heightKey,
 swatches(vegetation,colors),
 swatches(lands,rock),
 swatches(lands,rock)+'<br><small>地貌底色 · 覆盖纹理 · 金角为已修改</small>',
 swatches(['< 5°','5–15°','15–25°','≥ 25°'],['#86bf9a','#d5ce85','#dd884a','#b94839']),
 swatches(['< 10%','10–30%','30–60%','≥ 60%'],['#956657','#bf965d','#b8c679','#5ab99b'])+'<br><small>格内坡度小于 5° 的采样点比例</small>',
 swatches(['易行','困难','险阻'],['#4dd49c','#ffb94a','#e95444'])+'<br><small>放大查看共边建议。人工设置优先，谷道以浅青色标记。</small>',
 '<small>金框为城，棕牌为关。蓝色整格为水道。绿框可进，红框禁入。选格后可手动开路。</small>'
];
function swatches(names,c){
 return names.map((s,i)=>'<small><span style="color:'+c[i]+'">■</span> '+s+'　</small>').join('');
}
const slopeColors=[[134,191,154],[213,206,133],[221,136,74],[185,72,57]];
const flatColors=['#956657','#bf965d','#b8c679','#5ab99b'];
const passageColors=['#4dd49c','#ffb94a','#e95444'];
const titles={namePanel:'地名示意',inspect:'格子检查',routePanel:'河道',layers:'地理图层',create:'战场范围'};
function openTab(id){
 if(id!=='inspect'&&movingSite){movingSite=null;siteControls()}
 for(const btn of $('tabs').children){
  const active=btn.dataset.tab===id;
  btn.classList.toggle('on',active);
  btn.setAttribute('aria-pressed',active);
  $(btn.dataset.tab).hidden=!active;
 }
 $('pageTitle').textContent=titles[id];
 if(id!=='inspect'&&preview){preview=false;update()}
 $('quick').hidden=id==='layers';
 document.querySelector('aside').scrollTop=0;
}
$('tabs').onclick=e=>{
 const id=e.target.dataset.tab;
 if(!id||!grid)return;
 if(id==='namePanel'){choose('names');return}
 if(mode!=='pan'&&id!==(mode==='route'?'routePanel':mode==='box'?'create':'inspect'))choose('pan');
 openTab(id);
};
$('view').innerHTML=$('layer').innerHTML;
$('view').onchange=()=>{$('layer').selectedIndex=$('view').selectedIndex;render()};
let preview=false;
const selectedCells=new Set();
function selectCell(k,toggle=false){
 if(!toggle)selectedCells.clear();
 if(k>=0&&(!toggle||!selectedCells.delete(k)))selectedCells.add(k);
 selection=selectedCells.size?[...selectedCells].at(-1):-1;
}
function draft(cell){
 const z=$('height'),land=$('land').selectedIndex,cover=$('cover').selectedIndex;
 return {z:z.value===''||!z.validity.valid?cell.z:+z.value,land:land?land-1:cell.land,cover:cover?cover-1:cell.cover};
}
function gameView(){
 if(![3,7].includes($('layer').selectedIndex)){$('layer').selectedIndex=3;render()}
}
function refreshPreview(){
 if(!grid)return;
 preview=selection>=0&&mode!=='paint'&&!!($('land').value||$('cover').value||$('height').value);
 gameView();update();
}
for(const id of ['land','cover','height'])$(id).oninput=refreshPreview;
for(const [id,names,swatch] of [['land',lands,rock],['cover',vegetation,colors]]){
 names.forEach((name,i)=>{
  const btn=document.createElement('button');
  btn.innerHTML='<i style="background:'+swatch[i]+'"></i>'+name;
  btn.title='选择'+name+'，再点一次取消此项。应用或落笔后生效。';
  btn.dataset.field=id;btn.dataset.index=i+1;
  btn.onclick=()=>{$(id).selectedIndex=$(id).selectedIndex===i+1?0:i+1;refreshPreview()};
  $('chips').append(btn);
 });
}
function paintCell(x,y,w,h,cell,changed,context=ctx){
 const ctx=context;
 // Keep hillshade visible beneath landform and cover. Patterns scale with the grid.
 const {land,cover,z}=cell;
 if(changed){
  ctx.fillStyle='rgb('+palette[Math.max(0,z)].join(',')+')';
  ctx.fillRect(x,y,w,h);
 }
 ctx.globalAlpha=land>=4?.85:.33;
 ctx.fillStyle=rock[land];ctx.fillRect(x,y,w,h);
 ctx.globalAlpha=land>=4?.12:cover===7?.85:changed?.64:.35;
 ctx.fillStyle=colors[cover];ctx.fillRect(x,y,w,h);
 ctx.globalAlpha=1;
 if(Math.min(w,h)<16&&!changed)return;
 const size=Math.min(w,h,48);
 ctx.save();ctx.globalAlpha=changed?1:.78;ctx.translate(x+w/2,y+h/2);ctx.scale(size/24,size/24);
 if(land===3){
  // 险峰: a tall, narrow spire with a pale summit, so it reads apart from the broad 山地 glyph.
  ctx.fillStyle='#2b3340d9';ctx.beginPath();ctx.moveTo(-11,7);ctx.lineTo(-4,-10);ctx.lineTo(-1,-3);ctx.lineTo(2,-12);ctx.lineTo(11,7);ctx.fill();
  ctx.fillStyle='#eef4fbd9';ctx.beginPath();ctx.moveTo(2,-12);ctx.lineTo(0,-6);ctx.lineTo(4,-6);ctx.fill();
 }
 else if(land===2||land===1){
  ctx.fillStyle=land===2?'#51342299':'#9a682563';ctx.beginPath();
  if(land===2){ctx.moveTo(-10,6);ctx.lineTo(-3,-8);ctx.lineTo(1,-1);ctx.lineTo(4,-5);ctx.lineTo(10,6)}
  else ctx.ellipse(0,3,9,4,0,Math.PI,Math.PI*2);
  ctx.fill();
  if(land===2){ctx.fillStyle=z>=2700?'#fff7dd':'#f5d59fba';ctx.beginPath();ctx.moveTo(-3,-8);ctx.lineTo(-7,0);ctx.lineTo(-3,-3);ctx.lineTo(0,-2);ctx.fill()}
 }
 ctx.fillStyle='#104f39';ctx.strokeStyle='#164735a8';ctx.lineWidth=1;
 if(cover===0||cover===1){
  for(const [a,b] of [[-6,6],[0,4],[6,7]]){
   ctx.beginPath();
   if(cover===0){ctx.moveTo(a,b-8);ctx.lineTo(a-3,b);ctx.lineTo(a+3,b)}
   else ctx.arc(a,b-2,2.5,0,2*Math.PI);
   ctx.fill();
  }
 }else if(cover===3){
  ctx.strokeStyle='#72501c';for(let i=-6;i<=6;i+=4){ctx.beginPath();ctx.moveTo(i-2,7);ctx.lineTo(i+2,-3);ctx.stroke()}
 }else if(cover===4){ctx.fillStyle='#833f30';ctx.fillRect(-6,0,5,6);ctx.fillRect(1,-3,5,9)}
 else if(cover===7||cover===8){
  ctx.strokeStyle='#cefcff';for(const y of [1,5]){ctx.beginPath();ctx.moveTo(-8,y);ctx.quadraticCurveTo(-4,y-3,0,y);ctx.quadraticCurveTo(4,y+3,8,y);ctx.stroke()}
 }else{
  ctx.fillStyle=['','','#577437','','','#79634b','#fcfaff','','','#526b4d'][cover];
  for(const i of [-6,0,5])ctx.fillRect(i,3+i%3,2,2);
 }
 ctx.restore();
}
function drawPassages(){
 const [left,top]=grid.bounds,{dx,dy,n,m}=grid;
 const width=dx*scale*aspect,height=dy*scale;
 if(Math.min(width,height)<6){msg('放大至格宽 6 像素以上查看通行建议');return}
 const paths=passageColors.map(()=>new Path2D());
 for(let j=Math.max(0,Math.floor(-Y(top)/height)-1);j<m&&Y(top)+j*height<vh;j++){
  for(let i=Math.max(0,Math.floor(-X(left)/width)-1);i<n&&X(left)+i*width<vw;i++){
   const k=j*n+i;
   for(const [other] of neighbors(k)){
    if(other<=k||grid.edges[edgeKey(k,other)])continue;
    const [a,b,c,d]=segment(k,other),path=paths[Terrain.passage(k,other,grid)];
    path.moveTo(X(a),Y(b));path.lineTo(X(c),Y(d));
   }
  }
 }
 ctx.lineWidth=clamp(width/14,1,3);
 paths.forEach((p,i)=>{ctx.strokeStyle=passageColors[i];ctx.stroke(p)});
}

function render(){
 if(!pixels)return;
 const layer=$('layer').selectedIndex, interval=+$('contour').value, shade=$('shade').checked;
 if(layer!==6)Corridors.reset();
 $('view').selectedIndex=layer;
 $('key').innerHTML=layerKeys[layer];
 $('quickKey').innerHTML=layerKeys[layer].replace('id="legend"','class="gradient"');
 const image=sc.createImageData(W,H), d=image.data;
 for(let i=0;i<W*H;i++){
  const z=elev(i),l=i%W?elev(i-1):z,u=i>=W?elev(i-W):z;
  if(layer===7){Atlas.terrain(d,i,z,pixels[4*i+2],shade);continue}
  const angle=layer===4?Terrain.slope(i):0;
  const c=layer===4?slopeColors[angle<5?0:angle<15?1:angle<25?2:3]:layer===1?rgbColors[codes.indexOf(pixels[4*i+2])]:palette[z];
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
 Terrain.prepare(p);
 const cells=[],freq=new Uint32Array(101);
 for(let j=0;j<m;j++)for(let i=0;i<n;i++){
  const a=x+i*dx,t=y+(j+(i&1)/2)*dy;
  let sum=0,lo=Infinity,hi=0,total=0;freq.fill(0);
  for(let v=Math.round(t);v<Math.round(t+dy);v++)for(let u=Math.round(a);u<Math.round(a+dx);u++){
   const k=v*W+u,z=elev(k,p);sum+=z;lo=Math.min(lo,z);hi=Math.max(hi,z);freq[p[4*k+2]]++;total++;
  }
  const code=codes.reduce((a,b)=>freq[a]>=freq[b]?a:b);
  cells.push({z:Math.round(sum/total),...Terrain.sample(Math.round(a),Math.round(t),Math.round(a+dx),Math.round(t+dy),lo,hi),cover:codes.indexOf(code),lo,hi,water:freq[80]/total});
 }
 return {bounds,n,m,dx,dy,cells,edits:{},edges:{},waters:{},streams:{}};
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
const valleyMask=document.createElement('canvas');
valleyMask.width=W;valleyMask.height=H;
function mapValleys(){
 const c=valleyMask.getContext('2d'),d=c.createImageData(W,H);
 const [l,t,r,b]=grid.bounds;
 for(let y=t;y<b;y++)for(let x=l;x<r;x++){
  const i=y*W+x;
  if(Terrain.channel(i)&&hit(x+.5,y+.5)>=0)d.data.set([119,248,228,215],4*i);
 }
 c.putImageData(d,0,0);
}
const waterMask=document.createElement('canvas');
waterMask.width=W;waterMask.height=H;
function mapWater(){
 const c=waterMask.getContext('2d'),d=c.createImageData(W,H);
 for(let i=0;i<W*H;i++)if(pixels[4*i+2]===80)d.data.set([20,186,222,245],4*i);
 c.putImageData(d,0,0);
}
function draw(){
 if(!grid||!vw||!vh)return;
 // Clear every backing pixel regardless of the previous frame's transform.
 ctx.resetTransform();
 ctx.clearRect(0,0,canvas.width,canvas.height);
 ctx.setTransform(canvas.width/vw,0,0,canvas.height/vh,0,0);
 ctx.drawImage(surface,ox,oy,W*aspect*scale,H*scale);
 const {dx,dy,n,m,bounds:[a,b]}=grid,w=dx*aspect*scale,h=dy*scale,layer=$('layer').selectedIndex;
 const show=$('lines').checked&&Math.min(w,h)>5;
 const i0=Math.max(0,Math.floor(-X(a)/w)),j0=Math.max(0,Math.floor(-Y(b)/h)-1);
 const lattice=new Path2D(),frames=[new Path2D(),new Path2D()];
 for(let j=j0;j<m&&Y(b)+j*h<vh;j++)for(let i=i0;i<n&&X(a)+i*w<vw;i++){
  const k=j*n+i,x=X(a)+i*w,y=Y(b)+(j+(i&1)/2)*h,e=grid.edits[k];
  const raw=grid.cells[k],chosen=preview&&selectedCells.has(k),cell=chosen?draft(e||raw):e||raw;
  if(layer===3||layer===7&&(e||chosen))paintCell(x,y,w,h,cell,chosen||!!e);
  else if(layer===2||layer===5||layer===6||e&&layer<2){
   ctx.fillStyle=layer===5?flatColors[raw.flat<10?0:raw.flat<30?1:raw.flat<60?2:3]:
    layer===6?'#303634':layer===2?rock[cell.land]:layer===1?colors[cell.cover]:'rgb('+palette[Math.max(0,cell.z)].join(',')+')';
   ctx.globalAlpha=layer===6?.55:.82;ctx.fillRect(x,y,w+.2,h+.2);ctx.globalAlpha=1;
  }
  if(e||chosen){ctx.fillStyle=chosen?'#fff':'#ffdf78';ctx.fillRect(x,y,Math.min(w,4),Math.min(h,4))}
  if($('riparian').checked&&grid.rivers.has(k)&&[...grid.rivers.get(k).values()].some(t=>t<=+$('rivers').value)){
   ctx.fillStyle='#008fff50';ctx.fillRect(x,y,w,h);
   ctx.strokeStyle='#004882';ctx.lineWidth=1;ctx.strokeRect(x,y,w,h);
  }
  if(show&&layer===7){
   const pad=Math.min(1.5,w*.1,h*.1);
   frames[+canEnter(k,cell)].rect(x+pad,y+pad,w-2*pad,h-2*pad);
  }else if(show)lattice.rect(x,y,w,h);
 }
 ctx.strokeStyle='#142d3342';ctx.lineWidth=.8;ctx.stroke(lattice);
 if(layer===6){
  ctx.drawImage(valleyMask,ox,oy,W*aspect*scale,H*scale);
  drawPassages();
 }
 if(layer===7)Atlas.gameWater();else drawRivers();
 if(layer===7&&show){
  ctx.lineWidth=Math.min(1.8,Math.min(w,h)*.085);
  frames.forEach((path,i)=>{ctx.strokeStyle=i?'#73f3aece':'#ff7567df';ctx.stroke(path)});
 }
 Routes.draw(layer===7);
 Atlas.siteLayer(layer===7);Corridors.drawAudit();
 function rect([x,y,r,t],color){
  ctx.lineWidth=2;ctx.strokeStyle=color;ctx.strokeRect(X(x),Y(y),(r-x)*scale*aspect,(t-y)*scale);
 }
 if(selectedCells.size===1&&cityTile(selection)){
  for(const [k] of Atlas.footprint(grid.occupied.get(selection).site,grid)){
   const [x,y]=origin(k);
   rect([x,y,x+dx,y+dy],'#ffbb47');
  }
 }
 for(const k of selectedCells){
  const [x,y]=origin(k);
  if(selectedCells.size>1){ctx.fillStyle='#ffdc6433';ctx.fillRect(X(x),Y(y),w,h)}
  rect([x,y,x+dx,y+dy],k===selection?'#fff39c':'#ffbb47');
 }
 for(const [key,v] of Object.entries(grid.edges)){
  const [x,y,u,t]=segment(...key.split('-').map(Number));
  ctx.beginPath();ctx.moveTo(X(x),Y(y));ctx.lineTo(X(u),Y(t));ctx.strokeStyle='#18322c';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle=ink[v];ctx.lineWidth=3;ctx.stroke();
 }
 if(pending)rect(pending,'#ffe09a');
 const used=[];
 if($('labels').checked&&!grid.sites.length&&!$('corridor').value){
  for(const [name,lon,lat,type] of places){
   if(type===3)continue;
   const x=X((lon-103)*360),y=Y((35-lat)*360);
   if(x<0||x>vw||y<0||y>vh||used.some(([u,v])=>Math.abs(x-u)<60&&Math.abs(y-v)<21))continue;
   used.push([x,y]);ctx.font=type===0?'bold 15px serif':'13px serif';ctx.lineWidth=3;ctx.strokeStyle='#162b2aea';ctx.fillStyle=['#fff5d5','#fff','#f4cd95','#a9eaff'][type];
   const text=(type<2?'• ':'')+PlaceName.format(name);const tx=Math.min(x,vw-ctx.measureText(text).width-4);ctx.strokeText(text,tx,y);ctx.fillText(text,tx,y);
  }
 }
 if($('labels').checked&&+$('rivers').value&&layer!==7&&!$('corridor').value){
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
 MapNames.draw();
 const len=[.1,.2,.5,1,2,5,10,20,50,100,200,500].filter(v=>v*scale/km<110).pop()||.1;
 $('scale').textContent='↑ 北　约 '+len+' km';$('scale').style.borderBottom='2px solid #eee';$('scale').style.width=len*scale/km+'px';$('scale').style.whiteSpace='nowrap';
}
const past=[],future=[];
let movingSite=null;
function siteControls(){
 $('buildings').hidden=selectedCells.size>1;
 if(selectedCells.size>1){
  $('siteHint').textContent='已选 '+selectedCells.size+' 格 · 详情显示最后选中的格子。批量修改通行时跳过水格。';
  return;
 }
 const site=grid.occupied.get(selection)?.site;
 if(document.documentElement.classList.contains('embedded')&&window.parent!==window){
  window.dispatchEvent(new CustomEvent('site-selected',{detail:site?.name}))
 }
 $('addCity').disabled=$('addPass').disabled=selection<0||!!site||!!movingSite;
 $('deleteSite').disabled=!site||!!movingSite;
 $('moveSite').disabled=!site&&!movingSite;
 $('moveSite').textContent=movingSite?'取消移动':'移动';
 $('siteHint').textContent=movingSite?'移动「'+PlaceName.format(movingSite)+'」 · '+(movingSite.type==='city'?'点选新城心':'点选目标格'):site?'已选「'+PlaceName.format(site)+'」 · 可移动或删除':'选格添加城关。选格为城心，六个邻格为城墙。';
}
function editSite(action,k){
 const source=movingSite||grid.occupied.get(selection)?.site;
 let list=grid.sites.filter(s=>s!==source),site;
 if(action!=='delete'){
  const type=source?.type||action,c=k%grid.n,r=Math.floor(k/grid.n);
  const name=source?.name||prompt(type==='city'?'城市名称（最多 30 字）':'关隘名称（最多 30 字）')?.trim();
  if(!name)return;
  if(name.length>30)return msg('名称最多 30 字');
  const x=c+.5,y=r+(c&1)/2+.5;
  site={...(source||{name,type,lon:103+(grid.bounds[0]+x*grid.dx)/360,lat:35-(grid.bounds[1]+y*grid.dy)/360,note:'手动添加，参考点为初始位置。'}),x,y};
  if(source)list=grid.sites.map(s=>s===source?site:s);
  else list.push(site);
 }
 try{Atlas.sites({n:grid.n,m:grid.m},list)}catch(e){$('siteHint').textContent=e.message+'，请换一个位置';return}
 const batch=[['sites',0,grid.sites,list]];
 setValue('sites',0,list);
 for(const [key,value] of Object.entries(grid.coveredWaters)){
  if(grid.occupied.has(+key))continue;
  batch.push(['coveredWaters',key,value,undefined],['waters',key,grid.waters[key],value]);
  delete grid.coveredWaters[key];grid.waters[key]=value;
 }
 Routes.maskSites(grid,batch);
 record(batch);selection=k;choose('pan');
 msg((action==='delete'?'已删除':source?'已移动':'已添加')+'「'+(site||source).name+'」 · 可撤销');
}
$('addCity').onclick=()=>editSite('city',selection);
$('addPass').onclick=()=>editSite('pass',selection);
$('deleteSite').onclick=()=>editSite('delete',selection);
$('moveSite').onclick=()=>{
 const site=movingSite?null:grid.occupied.get(selection)?.site;
 choose('pan');movingSite=site;siteControls();
 if(site)msg('点击目标格移动「'+PlaceName.format(site)+'」'+(site.type==='city'?'，选格为新城心':''));
};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&movingSite)choose('pan')});
function update(){
 siteControls();
 const dry=[...selectedCells].filter(k=>!grid.waters[k]&&!cityTile(k));
 $('addWater').disabled=!dry.some(k=>!grid.occupied.has(k));
 $('removeWater').disabled=![...selectedCells].some(k=>grid.waters[k]);
 for(const btn of $('access').children){
  btn.disabled=!dry.length;
  btn.classList.toggle('on',dry.length>0&&dry.every(k=>+btn.dataset.access===(grid.access[k]??-1)));
 }
 const g=grid,k=selection,e=g.edits[k]||g.cells[k];
 $('stats').textContent=g.n+' × '+g.m+' 格 · '+(g.dx*km*aspect).toFixed(1)+' × '+(g.dy*km).toFixed(1)+' km / 格';
 $('undo').disabled=!past.length;$('redo').disabled=!future.length;
 $('apply').disabled=k<0;$('reset').disabled=![...selectedCells].some(j=>g.edits[j]);
 $('apply').textContent=selectedCells.size>1?'应用到 '+selectedCells.size+' 格':'应用到选格';
 $('details').textContent=e?'列 '+(k%g.n+1)+' · 行 '+(Math.floor(k/g.n)+1)+'　'+(g.edits[k]?'已修改':'采样')+'\n'+e.z+' m · '+lands[e.land]+' · '+vegetation[e.cover]+'\n原始范围 '+g.cells[k].lo+' – '+g.cells[k].hi+' m':'点选查看采样，按住 Ctrl 点击可多选或取消';
 if(e){
  $('details').textContent+='\n陆行 '+(canEnter(k,e)?'可进入':'不可进入')+' · '+(cityTile(k)?'城池':g.waters[k]?'水道':g.access[k]===undefined?'自动':'手动');
  const raw=g.cells[k];
  $('details').textContent+='\n平均坡度 '+raw.slope.toFixed(1)+'° · 平坦 '+raw.flat.toFixed(0)+'%'+(raw.valley?' · 候选谷道':'');
  $('details').textContent+=Atlas.describe(k);
  const route=Routes.describe(k);
  if(route)$('details').textContent+='\n'+route;
  const names=[...(g.rivers.get(k)||[])].filter(([,t])=>t<=+$('rivers').value).map(([name])=>name);
  $('details').textContent+='\n水面采样 '+(100*g.cells[k].water).toFixed(1)+'%';
  if(+$('rivers').value)$('details').textContent+=' · '+(names.join('、')||'当前图层无河线');
 }
 for(const chip of $('chips').children){
  const active=$(chip.dataset.field).selectedIndex===+chip.dataset.index;
  chip.classList.toggle('on',active);chip.setAttribute('aria-pressed',active);
 }
 const next=preview&&e?draft(e):null;
 $('livePreview').hidden=!next;
 if(next)$('livePreview').textContent='预览 · '+next.z+' m / '+lands[next.land]+' / '+vegetation[next.cover];
 $('preview').textContent=next?'预览中 · '+next.z+' m · '+lands[next.land]+' · '+vegetation[next.cover]+'，尚未应用':mode==='paint'?'拖动涂绘，整笔可撤销。':'选属性可预览，再点一次色块取消选择。';
 $('edges').replaceChildren();
 if(k>=0&&mode==='edge')for(const [j,name] of neighbors(k)){
  const btn=document.createElement('button'),v=g.edges[edgeKey(k,j)]||0;
  const o=Terrain.outlet(k,j,g);
  btn.title=o?.width?'本段低缓出口宽约 '+Math.round(o.width)+' 米，最大高差 '+o.maxHeightDifference+' 米，最大坡度 '+o.maxSlope.toFixed(1)+'°。点击设置双向通行。':'未找到连续低缓出口。可点击手动指定双向通行。';
  btn.textContent=name+' · '+(v?rules[v]:'建议'+['易行','困难','险阻'][Terrain.passage(k,j,g)]);btn.style.borderColor=ink[v];btn.onclick=()=>changeEdge(k,j);$('edges').append(btn);
 }
 const [a,b,r,t]=pending||g.bounds;
 $('bounds').textContent=(pending?'待生成 ':'当前 ')+(103+a/360).toFixed(2)+'–'+(103+r/360).toFixed(2)+'°E · '+(35-t/360).toFixed(2)+'–'+(35-b/360).toFixed(2)+'°N';
 draw();
}
function cityTile(k){return grid.occupied.get(k)?.site.type==='city'}
function canEnter(k,cell){
 return !cityTile(k)&&!grid.waters[k]&&!!(grid.access[k]??(grid.occupied.has(k)||cell.land<2||cell.land>=4));
}
function editSelectedWater(add){
 const batch=[];
 for(const k of selectedCells)Routes.setWater(k,add,batch);
 record(batch);
 preview=false;
 if($('layer').selectedIndex!==7){$('layer').selectedIndex=7;render()}
 update();
 msg((add?'已增加':'已移除')+'水域 '+batch.length+' 格');
}
$('addWater').onclick=()=>editSelectedWater(true);
$('removeWater').onclick=()=>editSelectedWater(false);
$('access').onclick=event=>{
 const code=event.target.dataset.access,batch=[];
 if(code===undefined)return;
 for(const k of selectedCells){
  if(grid.waters[k]||cityTile(k))continue;
  const old=grid.access[k],value=code==='-1'?undefined:+code;
  if(old!==value){batch.push(['access',k,old,value]);setValue('access',k,value)}
 }
 record(batch);
 preview=false;
 if($('layer').selectedIndex!==7){$('layer').selectedIndex=7;render()}
 update();
};
function record(batch){
 if(!batch.length)return;
 // A brush may revisit a cell. Preserve the first value for undo.
 if(batch.length>1){
  const unique=new Map();
  for(const change of batch){
   const index=change[0]+':'+change[1],first=unique.get(index);
   if(first)first[3]=change[3];else unique.set(index,change);
  }
  batch=[...unique.values()];
 }
 past.push(batch);if(past.length>100)past.shift();future.length=0;dirty=true;
}
function setValue(group,key,value){
 if(group==='mapNames'){grid.mapNames=value;MapNames.refresh();return}
 if(group==='sites'){Atlas.sites(grid,value);Atlas.locate(grid);return}
 if(value===undefined)delete grid[group][key];else grid[group][key]=value;
}
function travel(from,to){
 movingSite=null;
 preview=false;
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
for(const id of ['apply','reset'])$(id).onclick=()=>{const batch=[];for(const k of selectedCells)paint(k,batch,id==='reset');record(batch);preview=false;gameView();update()};
function choose(name){
 selectCell(selection);
 movingSite=null;
 preview=false;
 if(mode==='names'||name==='names')MapNames.refresh();
 openTab(name==='names'?'namePanel':name==='route'?'routePanel':name==='box'?'create':'inspect');
 if(name==='paint'||name==='route')gameView();
 mode=name;
 $('startRoute').textContent=mode==='route'?'结束手绘':'开始手绘';
 $('startRoute').classList.toggle('on',mode==='route');
 document.querySelectorAll('[data-mode]').forEach(el=>el.classList.toggle('on',el.dataset.mode===mode));
 $('edgePanel').hidden=mode!=='edge';$('brush').hidden=mode==='edge';
 canvas.style.cursor=mode==='pan'?'grab':'crosshair';
 msg({names:'点击选中地名 · 拖动文字移动 · 拖动空白平移地图',route:'在格子之间拖动绘制，点击浏览结束',pan:'拖动平移 · 滚轮或双指缩放 · Ctrl＋点击多选或取消',edge:'点格中心选格，点边界修改双向通行',paint:'设置属性后拖动涂绘，每笔可撤销',box:'在地图上拖出矩形，再生成格网'}[mode]);update();
}
$('modes').onclick=e=>{if(grid&&e.target.dataset.mode)choose(e.target.dataset.mode)};
function install(g){
 grid=g;grid.mapNames??=[];MapNames.refresh();grid.coveredWaters??={};grid.access??={};Corridors.reset();if(!grid.occupied)Atlas.sites(grid);Atlas.locate(grid);grid.rivers=riverIndex(g);Routes.refresh();mapWater();mapValleys();selection=-1;pending=null;past.length=future.length=0;dirty=false;
 $('height').value='';$('land').selectedIndex=$('cover').selectedIndex=0;
 $('cols').value=g.n;$('rows').value=g.m;
 choose('pan');fit(g.bounds);
}
function preset(bounds){
 pending=bounds;fit(bounds);update();msg('已预览范围，点击生成格网替换当前地图');
}
$('region').onclick=()=>{ $('unit').selectedIndex=0;$('unit').onchange();$('km').value=10;preset(region) };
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
 install(make(b,n,m));dirty=true;msg('已生成格网 · 已分析坡度、平坦占比和谷道');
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
function point(e){
 const r=canvas.getBoundingClientRect();
 return [(e.clientX-r.left)*vw/r.width,(e.clientY-r.top)*vh/r.height];
}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),...point(e))};
const fingers=new Map(),span=()=>{const [[a,b],[c,d]]=fingers.values();return Math.hypot(a-c,b-d)};
let drag;
function stroke(p){
 const k=hit(...world(p));if(k<0||k===drag.last)return;
 if(mode==='route')Routes.stroke(drag.last??-1,k,drag.changes);else paint(k,drag.changes);
 selectCell(drag.last=k);
}
canvas.onpointerdown=e=>{
 if(!grid)return;
 canvas.setPointerCapture(e.pointerId);
 const p=point(e);fingers.set(e.pointerId,p);
 if(fingers.size>1){if(mode==='names'&&drag?.label>=0)MapNames.refresh();if(drag)for(const [group,key,old] of drag.changes.reverse())setValue(group,key,old);drag=null;update();return}
 drag={p,ox,oy,label:mode==='names'?MapNames.start(p):-1,toggle:e.ctrlKey||e.metaKey,changes:[],moved:false};if(mode==='paint'||mode==='route'){stroke(p);update()}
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
 if(mode==='paint'||mode==='route'){
  const start=drag.previous||drag.p;
  const steps=Math.max(1,Math.ceil(Math.max(Math.abs(p[0]-start[0])/(grid.dx*aspect*scale),Math.abs(p[1]-start[1])/(grid.dy*scale))));
  for(let i=1;i<=steps;i++)stroke(start.map((v,j)=>v+(p[j]-v)*i/steps));
  drag.previous=p;
  update();
 }
 else if(mode==='names'&&drag.label>=0&&drag.moved)MapNames.move(drag,dx,dy);
 else if((mode==='pan'||mode==='names')&&drag.moved){ox=drag.ox+dx;oy=drag.oy+dy;draw()}
 else if(mode==='box'){
  const [a,b]=world(drag.p);
  pending=[Math.min(x,a),Math.min(y,b),Math.max(x,a),Math.max(y,b)].map((v,i)=>clamp(Math.round(v),0,i%2?H:W));draw();
 }
};
canvas.onpointerup=canvas.onpointercancel=e=>{
 fingers.delete(e.pointerId);if(!drag)return;
 // A small release jitter must not move a tap across a narrow cell boundary.
 const [x,y]=world(drag.p),k=hit(x,y);
 if(mode==='names'){MapNames.finish(drag,x,y,e.type==='pointercancel');drag=null;return}
 record(drag.changes);
 if(mode==='box'&&pending)msg('已框选，设置格子尺度后生成');
 if(e.type==='pointerup'&&!drag.moved&&['edge','pan'].includes(mode)){
  if(movingSite){drag=null;if(k>=0)editSite('move',k);return}
  selectCell(k,mode==='pan'&&drag.toggle);preview=false;openTab('inspect');
  if(mode==='edge'&&k>=0)for(const [j] of neighbors(k)){
   const [a,b,r,t]=segment(k,j);
   if(Math.hypot((x-clamp(x,a,r))*aspect,y-clamp(y,b,t))*scale<Math.min(8,grid.dx*aspect*scale*.2,grid.dy*scale*.2)){changeEdge(k,j);break}
  }
 }
 drag=null;update();
};
function save(full){
 const {bounds,n,m,edits,edges,streams,waters}=grid;
 const file={version:3,mapNames:grid.mapNames,coveredWaters:grid.coveredWaters,access:grid.access,sites:grid.sites,title:grid.title||'',base:base.id,bounds,n,m,edits,edges,streams,waters,credits:credits+' River geometry © OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright'};
 if(full)file.png=base.png;
 const blob=new Blob([JSON.stringify(file)]),link=document.createElement('a');
 link.download=(grid.title||'秦蜀')+'-'+n+'x'+m+(full?'-完整':'')+'.map';link.href=URL.createObjectURL(blob);
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 dirty=false;msg('已请求下载 · '+(blob.size/1024).toFixed(1)+' KB');
}
$('save').onclick=()=>save(false);$('full').onclick=()=>save(true);
$('openMap').onclick=()=>$('file').click();
function validate(f){
 const valid=(v,max)=>Number.isInteger(v)&&v>=0&&v<max;
 if(![1,2,3].includes(f.version)||!Array.isArray(f.bounds)||f.bounds.length!==4||typeof f.base!=='string')throw Error('不支持的地图格式');
 if(!Number.isInteger(f.n)||!Number.isInteger(f.m)||f.n<1||f.m<1||f.n*f.m>500000)throw Error('无效的格网尺寸');
 for(const o of [f.edits,f.edges])if(!o||o.constructor!==Object)throw Error('缺少地图记录');
 if(f.access!==undefined&&(f.access?.constructor!==Object||Object.entries(f.access).some(([k,v])=>String(+k)!==k||!valid(+k,f.n*f.m)||![0,1].includes(v))))throw Error('通行记录错误');
 for(const [k,v] of Object.entries(f.edits)){
  if(String(+k)!==k||!valid(+k,f.n*f.m)||!Number.isInteger(v.z)||!valid(v.z+500,9501)||!valid(v.land,lands.length)||!valid(v.cover,10))throw Error('格子记录错误');
 }
}
$('file').onchange=async()=>{
 const input=$('file'),file=input.files[0];input.value='';if(!file)return;
 try{
  if(file.size>100*1024*1024)throw Error('文件超过 100 MB');
  await importMap(JSON.parse(await file.text()),file.name);
 }catch(e){msg('打开失败 · '+e.message)}
};
async function importMap(f,name){
  validate(f);MapNames.validate(f.mapNames);
  const data=f.png?{id:f.base,png:f.png}:[base,window.QINSHU].find(b=>b?.id===f.base);
  if(!data)throw Error('底图版本不同，请使用完整导出文件');
  const p=data===base?pixels:await decode(data);
  const g={n:f.n,m:f.m,cells:{length:f.n*f.m}};
  Routes.validate(f,g);
  // 旧版城市的横坐标在列界上。吸附到相邻两列中距离最近的格心。
  const legacy=f.sites?.some(s=>s.type==='city'&&Number.isInteger(s.x));
  if(legacy){
   const list=f.sites.map(s=>{
    if(s.type!=='city'||!Number.isInteger(s.x))return s;
    const c=[s.x-1,s.x].find(c=>Number.isInteger(s.y-.5-(c&1)/2));
    return {...s,x:c+.5};
   });
   Atlas.sites(g,list);
   g.waters={...g.waters,...g.coveredWaters};g.coveredWaters={};
   for(const k of g.occupied.keys())if(g.waters[k]){
    g.coveredWaters[k]=g.waters[k];delete g.waters[k];
   }
  }else Atlas.sites(g,f.sites);
  for(const key of Object.keys(g.coveredWaters))if(!g.occupied.has(+key)||g.waters[key])throw Error('城下水域记录错误');
  for(const [key,v] of Object.entries(f.edges)){
   const [a,b]=key.split('-').map(Number);
   if(!Number.isInteger(a)||a<0||b>=g.cells.length||edgeKey(a,b)!==key||!neighbors(a,g).some(([j])=>b===j)||!Number.isInteger(v)||v<1||v>4)throw Error('格边记录错误');
  }
  if(!discard())return;
  // Legacy road edges become ordinary crossings.
  for(const key of Object.keys(f.edges))if(f.edges[key]===4)f.edges[key]=1;
  const next=make(f.bounds,f.n,f.m,p);
  pixels=p;base=data;
  Object.assign(next,{mapNames:f.mapNames||[],sites:g.sites,occupied:g.occupied,title:typeof f.title==='string'?f.title.slice(0,40):'',access:f.access||{},edges:f.edges,edits:f.edits,streams:g.streams,coveredWaters:g.coveredWaters,waters:g.waters});
  if(next.sites.length)$('layer').selectedIndex=7;
  install(next);render();msg('已打开 '+name+(f.version===1?' · 未修改地貌已按新版重算':''));
}
function openQinchuan(){
 return importMap(structuredClone(window.QINCHUAN),'秦川 · 六城五关').catch(e=>msg('载入失败 · '+e.message));
}
$('qinchuan').onclick=openQinchuan;
function resize(){
 const {width,height}=canvas.getBoundingClientRect();
 if(!width||!height)return;
 if(vw&&vh){ox+=(width-vw)/2;oy+=(height-vh)/2}
 vw=width;vh=height;
 const d=Math.min(devicePixelRatio,2),w=Math.round(vw*d),h=Math.round(vh*d);
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h;
 draw();
}
canvas.addEventListener('contextrestored',resize);
window.addEventListener('resize',resize);
$('corridor').onchange=Corridors.select;
Routes.init();MapNames.init();Guide.init();openTab('inspect');
resize();new ResizeObserver(resize).observe(canvas);
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}};
async function start(){
 base=window.QINSHU;pixels=await decode(base);
 if(new URLSearchParams(location.search).get('map')==='qinchuan'&&window.QINCHUAN)return openQinchuan();
 install(make(region,64,66));render();
}
start().catch(e=>msg('底图加载失败，可打开完整文件 · '+e.message));
