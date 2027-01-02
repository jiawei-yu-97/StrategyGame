'use strict';
// Shared by the browser editor and the command-line tests.
globalThis.AsiaEditor = (() => {
 // Code 3 remains readable in old maps and retains its default blocked access.
 const landNames=['平原','丘陵','山地','山地','林地','水域','沙漠','草地','戈壁'];
 const displayTerrain=code=>code===3?2:code;
 const terrainChoices=landNames.map((name,code)=>({name,code})).filter(({code})=>code!==3);
 const clone=o=>JSON.parse(JSON.stringify(o));
 const valid=(k,g)=>Number.isInteger(k)&&k>=0&&k<g.n*g.m;
 function fromEditor({land,cover}){
  if(!Number.isInteger(land)||land<0||land>5)return;
  if(land===0&&cover===0)return landNames.indexOf('林地');
  return land<4?land:landNames.indexOf(land===4?'草地':'戈壁');
 }
 function initial(g,t,q){
  const edits={};
  for(const [k,e] of Object.entries(q.edits||{})){
   if(!valid(+k,g))continue;
   const v={};
   if(Number.isInteger(e.z))v.height=e.z;
   const terrain=fromEditor(e);if(terrain!==undefined)v.terrain=terrain;
   if(Object.keys(v).length)edits[k]=v;
  }
  const s={version:1,n:g.n,m:g.m,edits,access:clone(q.access||{}),waters:clone(q.waters||{}),
   sites:clone(q.sites||[]),mapNames:clone(q.mapNames||[]),review:clone(q.review||[]),
   profiles:[{name:'默认',data:{siteNames:{}}}],coveredWaters:clone(q.coveredWaters||{}),
   edges:clone(q.edges||{}),streams:clone(q.streams||{}),
   credits:t.credits||'地形来源见底图数据说明。'};
  reconcileWater(s,g);return s;
 }
 function reconcileWater(s,g){
  s.coveredWaters??={};
  const occupied=new Set(s.sites.filter(x=>valid(x.k,g)).flatMap(x=>footprint(x,g)));
  for(const [k,v] of Object.entries(s.coveredWaters||{}))if(!occupied.has(+k)){s.waters[k]=v;delete s.coveredWaters[k]}
  for(const k of occupied)if(s.waters[k]){s.coveredWaters[k]=s.waters[k];delete s.waters[k]}
 }
 function cell(s,t,k){
  const e=s.edits[k]||{},storedTerrain=e.terrain??t.terrain[k],terrain=displayTerrain(storedTerrain),height=e.height??t.height[k];
  const water=s.waters[k]??(terrain===5?'水域':null);
  const access=s.access[k]??(water||storedTerrain===3?0:1);
  return {terrain,height,water,access,cover:t.cover?.[k]??0};
 }
 function setTerrain(s,t,k,terrain,occupied=false){
  if(terrain===5){
   if(!s.waters[k])s.waters[k]='水域';
   return;
  }
  const edit={...(s.edits[k]||{})};
  const previous=cell(s,t,k);
  // Preserve the effective access of legacy peaks when changing their terrain.
  if((edit.terrain??t.terrain[k])===3&&s.access[k]===undefined)s.access[k]=previous.access;
  edit.terrain=terrain;s.edits[k]=edit;
  delete s.waters[k];
  // Water beneath a site is restored when that site moves or is removed.
  if(!occupied&&s.coveredWaters)delete s.coveredWaters[k];
 }
 function footprint(site,g){
  if(site.type!=='city')return [site.k];
  return [site.k,...g.neighbors(site.k)];
 }
 function validateSite(site,s,g){
  if(!valid(site.k,g)||!g.inside(site.k)||!['city','pass','fort'].includes(site.type)||!site.name?.trim())throw Error('城关数据无效');
  const parts=footprint(site,g);
  if(site.type==='city'&&(parts.length!==7||parts.some(k=>!g.inside(k))))throw Error('城市必须有六个有效相邻格');
  const used=new Set(s.sites.filter(x=>x.k!==site.k).flatMap(x=>footprint(x,g)));
  if(parts.some(k=>used.has(k)))throw Error('城关占地重叠');
  if(site.port!==undefined){
   const p=site.port,adj=new Set(parts.flatMap(k=>g.neighbors(k)).filter(k=>!parts.includes(k)));
   if(!p||!['port','ferry'].includes(p.kind)||typeof p.water!=='string'||!p.water.trim()||
    !Array.isArray(p.waterTiles)||!p.waterTiles.length||new Set(p.waterTiles).size!==p.waterTiles.length||
    p.waterTiles.some(k=>!valid(k,g)||!adj.has(k)))throw Error('港口或渡口须连接相邻水格');
  }
 }
 function bounds(a,b,g){
  if(!valid(a,g)||!valid(b,g))throw Error('裁切范围无效');
  const ax=a%g.n, bx=b%g.n, ay=Math.floor(a/g.n), by=Math.floor(b/g.n);
  const left=Math.min(ax,bx),top=Math.min(ay,by);
  return {left:left-(left&1),top,right:Math.max(ax,bx),bottom:Math.max(ay,by)};
 }
 function crop(s,t,g,box,name,profileIndex=0,options={}){
  const {left,top,right,bottom}=box;
  if(![left,top,right,bottom].every(Number.isInteger)||left<0||top<0||right>=g.n||bottom>=g.m||right<left||bottom<top||(left&1))throw Error('裁切范围无效');
  const n=right-left+1,m=bottom-top+1,localLookup=[],globalLookup={},land=[],access={},waters={},height=[],cover=[];
  for(let r=top;r<=bottom;r++)for(let c=left;c<=right;c++){
   const k=r*g.n+c,i=localLookup.length,v=cell(s,t,k);
   localLookup.push(k);globalLookup[k]=i;
   // Preserve legacy sand's open-ground conversion while exporting new terrain by name.
   const battleTerrain=v.terrain===3?'山地':v.terrain===6?'平原':landNames[v.terrain]||'平原';
   land.push(!g.inside(k)?'平原':v.water?'水域':battleTerrain);height.push(v.height);cover.push(v.cover);
   if(!g.inside(k))access[i]=0;
   else if(!v.water&&!v.access)access[i]=0;
   else if(s.access[k]!==undefined)access[i]=s.access[k];
   if(v.water)waters[i]=v.water;
  }
  const sites=[],omitted=[],siteFragments=[];
  const usedNames=new Set();
  for(const site of s.sites){
   if(!valid(site.k,g))continue;
   const parts=footprint(site,g);
   const included=parts.filter(k=>globalLookup[k]!==undefined&&g.inside(k));
   if(!included.length)continue;
   if(included.length!==parts.length||(site.type==='city'&&parts.length!==7)){
    omitted.push(site.name);siteFragments.push({id:site.id||'legacy:'+site.k,name:site.name,type:site.type,
     centerIncluded:globalLookup[site.k]!==undefined,tiles:included.map(k=>globalLookup[k])});continue;
   }
   const i=globalLookup[site.k],c=i%n,r=Math.floor(i/n);
   const {k,...rest}=site,profile=s.profiles[profileIndex]||s.profiles[0];
   const renamed=profile.data?.siteNames?.[site.name];
   const name=typeof renamed==='string'&&renamed.trim()?renamed.trim():site.name;
   if(usedNames.has(name))throw Error('裁切城关名称重复 · '+name);
   usedNames.add(name);
   const cropped={...rest,id:site.id||'legacy:'+site.k,name,displayName:name!==site.name?name:(site.displayName||site.name),...(name!==site.name?{displayOverride:name}:{}),x:c+.5,y:r+.5+(c&1)/2,tiles:parts.map(k=>globalLookup[k])};
   if(site.port){
    const waterTiles=site.port.waterTiles.filter(k=>globalLookup[k]!==undefined).map(k=>globalLookup[k]);
    if(waterTiles.length)cropped.port={...site.port,waterTiles};else delete cropped.port;
   }
   sites.push(cropped);
  }
  const labels=[];
  for(const item of s.mapNames){
   const k=Number.isInteger(item.k)?item.k:g.at(item.lon,item.lat);
   if(globalLookup[k]!==undefined)labels.push({name:item.text||item.name,i:globalLookup[k]});
  }
  const edges={};
  for(const [key,v] of Object.entries(s.edges||{})){
   const [a,b]=key.split('-').map(Number),x=globalLookup[a],y=globalLookup[b];
   if(x!==undefined&&y!==undefined)edges[Math.min(x,y)+'-'+Math.max(x,y)]=v;
  }
  const map={n,m,sites,labels,land,credits:s.credits||'东亚主地图裁切',height,cover,access,waters,edges,
   localLookup,globalLookup,profile:clone(s.profiles[profileIndex]||s.profiles[0]),title:name,omitted,siteFragments};
  if(options.strategic&&options.rules&&globalThis.AsiaStrategic){
   const cityIds=new Set(sites.filter(site=>site.type==='city').map(site=>site.id));
   const overrides=(s.routeOverrides||[]).filter(r=>cityIds.has(r.from)&&cityIds.has(r.to)&&r.tiles.every(k=>globalLookup[k]!==undefined))
    .map(r=>({...r,tiles:r.tiles.map(k=>globalLookup[k])}));
   map.strategicGeography=globalThis.AsiaStrategic.build(map,options.rules,{
    mapId:options.mapId||'asia:'+ [left,top,right,bottom].join(','),overrides
   });
  }
  return map;
 }
 function validateSave(s,g){
  const dict=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  if(!s||s.version!==1||s.n!==g.n||s.m!==g.m||!s.edits||!s.access||!s.waters||
   !Array.isArray(s.sites)||!Array.isArray(s.mapNames)||!Array.isArray(s.review)||!Array.isArray(s.profiles)||!s.profiles.length)throw Error('主图文件格式或尺寸不匹配');
  for(const key of ['edits','access','waters','coveredWaters'])if(s[key]!==undefined){
   if(!dict(s[key]))throw Error('格子记录格式无效');
   for(const k of Object.keys(s[key]))if(String(+k)!==k||!valid(+k,g))throw Error('格子编号无效');
  }
  for(const [k,e] of Object.entries(s.edits))if(!dict(e)||e.terrain!==undefined&&(!Number.isInteger(e.terrain)||e.terrain<0||e.terrain>=landNames.length)||e.height!==undefined&&(!Number.isInteger(e.height)||e.height< -500||e.height>9000))throw Error('格子属性无效');
  for(const v of Object.values(s.access))if(v!==0&&v!==1)throw Error('通行属性无效');
  for(const v of [...Object.values(s.waters),...Object.values(s.coveredWaters||{})])if(typeof v!=='string'||!v.length||v.length>100)throw Error('水域记录无效');
  for(const p of s.profiles){
   if(!dict(p)||typeof p.name!=='string'||!p.name.trim()||p.name.length>40||!dict(p.data)||
    p.data.siteNames!==undefined&&(!dict(p.data.siteNames)||Object.values(p.data.siteNames).some(v=>typeof v!=='string'||!v.trim()||v.length>30)))
    throw Error('朝代配置无效');
  }
  for(const p of s.mapNames)if(!dict(p)||typeof (p.text||p.name)!=='string'||
   !(valid(p.k,g)||Number.isFinite(p.lon)&&Number.isFinite(p.lat)))throw Error('地名记录无效');
  for(const r of s.review)if(!dict(r)||(!valid(r.k,g)&&r.k!==-1)||typeof r.reason!=='string')throw Error('检查记录无效');
  // Migration can contain overlapping or unmapped sites. Keep them available
  // for repair in the editor when reopening a saved map.
  for(const site of s.sites){
   if(!site||(!valid(site.k,g)&&site.k!==-1)||!['city','pass','fort'].includes(site.type)||typeof site.name!=='string'||!site.name.trim())throw Error('城关数据无效');
   if(site.port!==undefined){
    const parts=footprint(site,g),p=site.port,adj=new Set(parts.flatMap(k=>g.neighbors(k)).filter(k=>!parts.includes(k)));
    if(!p||!['port','ferry'].includes(p.kind)||typeof p.water!=='string'||!p.water.trim()||
     !Array.isArray(p.waterTiles)||!p.waterTiles.length||new Set(p.waterTiles).size!==p.waterTiles.length||
     p.waterTiles.some(k=>!valid(k,g)||!adj.has(k)))throw Error('港口或渡口须连接相邻水格');
   }
  }
  if(s.routeOverrides!==undefined&&(!Array.isArray(s.routeOverrides)||s.routeOverrides.some(r=>!dict(r)||
   typeof r.from!=='string'||typeof r.to!=='string'||!Array.isArray(r.tiles)||!r.tiles.length||r.tiles.some(k=>!valid(k,g)))))throw Error('校订路线无效');
  return s;
 }
 return {landNames,terrainChoices,displayTerrain,fromEditor,initial,cell,setTerrain,footprint,reconcileWater,validateSite,bounds,crop,validateSave};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaEditor;

if(typeof document!=='undefined') (() => {
 const E=globalThis.AsiaEditor,g=globalThis.AsiaGrid,$=id=>document.getElementById(id);
 if(!g||!globalThis.AsiaTerrain||!globalThis.AsiaQinchuan){$('status').textContent='主地图数据未加载，请检查脚本文件。';return}
 let t=globalThis.AsiaTerrain,s=E.initial(g,t,globalThis.AsiaQinchuan);
 const canvas=$('map'),ctx=canvas.getContext('2d');
 const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
 const colors=['#a2ae70','#bc995d','#856b58','#5b6472','#638561','#508b9c','#d4b57b','#7eae62','#b99a72'];
 const borderColors=['#d8e582','#f6a840','#e57b62','#e5deeb','#62d998','#57c8ff','#ffe080','#9df460','#e4a865'];
 E.terrainChoices.forEach(({name,code:i})=>{
  const item=document.createElement('span'),chip=document.createElement('i');
  chip.style.borderColor=borderColors[i];item.append(chip,name);$('terrainKey').append(item);
 });
 function ink(hex,factor=1){
  const rgb=[1,3,5].map(i=>limit(Math.round(parseInt(hex.slice(i,i+2),16)*factor),0,255));
  const css='#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('');
  const word=new Uint32Array(Uint8Array.from([...rgb,255]).buffer)[0];
  return {css,word};
 }
 const tones=colors.map(c=>Array.from({length:9},(_,i)=>ink(c,1+(i-4)*.045)));
 const dark=ink('#263c36'),open=ink('#789f73'),closed=ink('#a65e51'),wet=ink('#4b9cb4'),
  dry=ink('#899578'),marked=ink('#f8bb55'),unmarked=ink('#62766a');
 const coverColors={0:dry,4:ink('#638561'),6:ink('#d4b57b')};
 const elevationStops=[[0,118,157,132],[500,165,183,120],[1000,209,187,128],[2000,181,134,96],[3500,136,104,89],[5500,239,238,229]];
 const elevation=Array.from({length:91},(_,i)=>{
  const z=i*100;let j=1;while(j<5&&elevationStops[j][0]<z)j++;
  const a=elevationStops[j-1],b=elevationStops[j],f=limit((z-a[0])/(b[0]-a[0]),0,1);
  return ink('#'+[1,2,3].map(c=>Math.round(a[c]+(b[c]-a[c])*f).toString(16).padStart(2,'0')).join(''));
 });
 const surfaceColors={0:'#899578',10:'#e3c47a',11:'#e3c47a',12:'#e3c47a',20:'#d9ac66',30:'#afbe72',40:'#e3c47a',50:'#327154',60:'#327154',61:'#327154',62:'#327154',70:'#327154',71:'#327154',72:'#327154',80:'#327154',81:'#327154',82:'#327154',90:'#327154',100:'#849958',110:'#afbe72',120:'#849958',121:'#849958',122:'#849958',130:'#afbe72',140:'#b4a697',150:'#b4a697',151:'#b4a697',152:'#b4a697',153:'#b4a697',160:'#327154',170:'#327154',180:'#52aea2',190:'#c08776',200:'#b4a697',201:'#b4a697',202:'#d4b57b',210:'#408dc1',220:'#ffffff'};
 const surfaceInks=Object.fromEntries(Object.entries(surfaceColors).map(([k,v])=>[k,ink(v)]));
 const slopeInks=['#86bf9a','#d5ce85','#dd884a','#b94839'].map(c=>ink(c));
 const flatInks=['#956657','#bf965d','#b8c679','#5ab99b'].map(c=>ink(c));
 const passInks=['#4dd49c','#ffb94a','#e95444'].map(c=>ink(c));
 const shaded=new Map();
 function lit(base,k){
  if(!$('shade').checked)return base;
  if(!shaded.has(base.css))shaded.set(base.css,Array.from({length:9},(_,i)=>ink(base.css,1+(i-4)*.045)));
  return shaded.get(base.css)[shade[k]];
 }
 let shade=new Uint8Array(g.n*g.m);
 function computeShade(){
  shade=new Uint8Array(g.n*g.m);
  for(let k=0;k<shade.length;k++){
   const x=k%g.n,r=Math.floor(k/g.n),z=t.height[k];
   const left=x?t.height[k-1]:z,up=r?t.height[k-g.n]:z;
   shade[k]=limit(4+Math.round((2*z-left-up)/180),0,8);
  }
 }
 const dx=Math.sqrt(3)/2,rx=dx/2,past=[],future=[],selection=new Set();
 let scale=1,ox=0,oy=0,w=0,h=0,view='full',mode='pan',selected=-1,box=null,drag=null,pinch=null,cache=null,frame=0,profile=0,reviewSet=new Set(),reviewIndex=-1;
 let geographyMap=null,draftRoute=null,borderCache=null,buildings=null,buildingHover=-1;
 const borderWords=borderColors.map(c=>ink(c).word);
 const blockedInk=ink('#a82970');
 const pointers=new Map();
 const status=msg=>$('status').textContent=msg;
 const center=k=>[(k%g.n)*dx,Math.floor(k/g.n)+(k%g.n&1)*.5];
 const world=(x,y)=>[(x-ox)/scale,(y-oy)/scale];
 const screen=(x,y)=>[x*scale+ox,y*scale+oy];
 function hit(x,y){
  const [a,b]=world(x,y),c=Math.floor(a/dx+.5),r=Math.floor(b-(c&1)*.5+.5);
  if(c<0||c>=g.n||r<0||r>=g.m)return -1;
  const k=r*g.n+c;return g.inside(k)?k:-1;
 }
 function selectBox(drag,x,y){
  const [left,top]=world(Math.min(drag.x,x),Math.min(drag.y,y));
  const [right,bottom]=world(Math.max(drag.x,x),Math.max(drag.y,y));
  if(!drag.add){selection.clear();selected=-1}
  for(let c=Math.max(0,Math.ceil(left/dx-.5));c<=Math.min(g.n-1,Math.floor(right/dx+.5));c++){
   const offset=(c&1)*.5;
   const first=Math.max(0,Math.ceil(top-offset-.5)),last=Math.min(g.m-1,Math.floor(bottom-offset+.5));
   for(let row=first;row<=last;row++){
    const k=row*g.n+c;
    if(g.inside(k)){selection.add(k);selected=k}
   }
  }
  const end=hit(x,y);
  if(selection.has(end))selected=end;
  showCell();request();
 }
 function color(k){
  if(!g.inside(k))return dark;
  const v=E.cell(s,t,k),layer=$('layer').value;
  if(layer==='height'){
   return lit(elevation[limit(Math.round(t.height[k]/100),0,90)],k);
  }
  const slope=t.slope?.[k],flat=t.flat?.[k];
  if(layer==='surface')return lit(surfaceInks[t.surface?.[k]]||dry,k);
  if(layer==='slope')return lit(slope==null?dry:slopeInks[slope<5?0:slope<15?1:slope<25?2:3],k);
  if(layer==='flat')return lit(flat==null?dry:flatInks[flat<10?0:flat<30?1:flat<60?2:3],k);
  if(layer==='suggest')return lit(passInks[!v.access?2:slope!=null&&slope>=15?1:0],k);
  if(layer==='landform')return lit(tones[E.displayTerrain(t.terrain[k])]?.[4]||dry,k);
  if(layer==='access')return v.access?open:closed;
  if(layer==='cover')return coverColors[v.cover]||dry;
  if(layer==='water')return v.water?wet:dry;
  if(layer==='review')return reviewSet.has(k)?marked:unmarked;
  return tones[v.water?5:v.terrain][$('shade').checked?shade[k]:4]||tones[0][4];
 }
 function polygon(x,y){
  ctx.beginPath();ctx.rect(x-rx,y-.5,dx,1);
 }
 function paintOverviewCell(pixels,edges,width,left,right,top,word,kind,above,previous,blocked){
  for(let y=top;y<top+2;y++)pixels.fill(word,y*width+left,y*width+right);
  if(kind===null)return;
  const borderWord=borderWords[kind];
  if(above!==null&&above!==kind)edges.fill(borderWord,top*width+left,top*width+right);
  if(previous!==null&&previous!==kind)for(let y=top;y<top+2;y++)edges[y*width+left]=borderWord;
  if(blocked)edges[top*width+Math.floor((left+right)/2)]=blockedInk.word;
 }
 function rebuild(){
  cache=null;
  reviewSet=new Set(s.review.map(r=>r.k));
  // Overview is drawn once per change. Detailed hexes are drawn when zoomed in.
  const c=document.createElement('canvas'),f=2;
  c.width=Math.ceil((g.n*dx+2)*f);c.height=Math.ceil((g.m+2)*f);
  const p=c.getContext('2d'),image=p.createImageData(c.width,c.height),pixels=new Uint32Array(image.data.buffer);
  const border=document.createElement('canvas');border.width=c.width;border.height=c.height;
  const bp=border.getContext('2d'),borderImage=bp.createImageData(c.width,c.height),borderPixels=new Uint32Array(borderImage.data.buffer);
  const terrain=new Uint8Array(g.n*g.m);
  for(let r=0;r<g.m;r++)for(let x=0;x<g.n;x++){
   const k=r*g.n+x,word=color(k).word,left=Math.floor((x*dx+1-dx/2)*f),
    right=Math.floor(((x+1)*dx+1-dx/2)*f),top=(r+(x&1)*.5+.5)*f;
   const cell=E.cell(s,t,k),kind=cell.water?5:cell.terrain;
   terrain[k]=kind;
   paintOverviewCell(pixels,borderPixels,c.width,left,right,top,word,g.inside(k)?kind:null,
    r?terrain[k-g.n]:null,x?terrain[k-1]:null,!cell.access&&!cell.water);
  }
  p.putImageData(image,0,0);bp.putImageData(borderImage,0,0);
  cache=c;borderCache=border;
 }
 function updateCells(keys){
  if(!cache||!borderCache)return;
  const affected=new Set(keys);
  for(const k of keys){
   if(k%g.n<g.n-1)affected.add(k+1);
   if(k+g.n<g.n*g.m)affected.add(k+g.n);
  }
  const base=cache.getContext('2d'),edges=borderCache.getContext('2d'),f=2;
  const kind=k=>{const cell=E.cell(s,t,k);return cell.water?5:cell.terrain};
  for(const k of affected){
   const x=k%g.n,r=Math.floor(k/g.n),left=Math.floor((x*dx+1-dx/2)*f),
    right=Math.floor(((x+1)*dx+1-dx/2)*f),top=(r+(x&1)*.5+.5)*f;
   const width=right-left,image=base.createImageData(width,f),edgeImage=edges.createImageData(width,f);
   const cell=E.cell(s,t,k);
   paintOverviewCell(new Uint32Array(image.data.buffer),new Uint32Array(edgeImage.data.buffer),width,0,width,0,
    color(k).word,g.inside(k)?kind(k):null,r?kind(k-g.n):null,x?kind(k-1):null,!cell.access&&!cell.water);
   base.putImageData(image,left,top);edges.putImageData(edgeImage,left,top);
  }
 }
 function draw(){
  frame=0;if(!w||!h)return;
  const dpr=window.devicePixelRatio||1;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  if(scale<4){
   if(!cache)rebuild();
   ctx.imageSmoothingEnabled=false;
   ctx.drawImage(cache,ox-scale,oy-scale,cache.width/2*scale,cache.height/2*scale);
  }else{
   ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);
   const [l,top]=world(0,0),[r,bot]=world(w,h);
   for(let c=Math.max(0,Math.floor(l/dx)-1);c<Math.min(g.n,Math.ceil(r/dx)+2);c++)
    for(let row=Math.max(0,Math.floor(top)-2);row<Math.min(g.m,Math.ceil(bot)+2);row++){
     const k=row*g.n+c,[x,y]=center(k);
     polygon(x,y);ctx.fillStyle=color(k).css;ctx.fill();
    }
   ctx.restore();
  }
  const interval=+$('contour').value;
  if(interval&&scale>=4){
   ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);ctx.strokeStyle='#55422b99';ctx.lineWidth=1/scale;ctx.beginPath();
   const [l,top]=world(0,0),[r,bot]=world(w,h);
   for(let c=Math.max(0,Math.floor(l/dx)-1);c<Math.min(g.n,Math.ceil(r/dx)+2);c++)
    for(let row=Math.max(1,Math.floor(top)-2);row<Math.min(g.m,Math.ceil(bot)+2);row++){
     const k=row*g.n+c,[x,y]=center(k);
     if(!g.inside(k))continue;
     const z=Math.floor(t.height[k]/interval),above=Math.floor(t.height[k-g.n]/interval);
     if(z!==above){ctx.moveTo(x-rx,y-.5);ctx.lineTo(x+rx,y-.5)}
     if(c){const side=Math.floor(t.height[k-1]/interval);
      if(z!==side){ctx.moveTo(x-rx,y-.5);ctx.lineTo(x-rx,y+.5)}}
    }
   ctx.stroke();ctx.restore();
  }
  globalThis.AsiaDetail?.draw({ctx,g,ox,oy,scale,dx,w,h,layer:$('layer').value,shade:$('shade').checked,contour:+$('contour').value,showGrid:$('showGrid').checked,request});
  if(scale<3&&borderCache){
   ctx.imageSmoothingEnabled=true;ctx.drawImage(borderCache,ox-scale,oy-scale,borderCache.width/2*scale,borderCache.height/2*scale);
  }
  if(scale>=3){
   const [l,top]=world(0,0),[r,bot]=world(w,h),paths=borderColors.map(()=>new Path2D()),blocked=new Path2D();
   for(let c=Math.max(0,Math.floor(l/dx)-1);c<Math.min(g.n,Math.ceil(r/dx)+2);c++)
    for(let row=Math.max(0,Math.floor(top)-2);row<Math.min(g.m,Math.ceil(bot)+2);row++){
     const k=row*g.n+c;if(!g.inside(k))continue;
     const v=E.cell(s,t,k),[x,y]=center(k),[a,b]=screen(x,y),path=paths[v.water?5:v.terrain];
     if(path)path.rect(a-rx*scale,b-.5*scale,dx*scale,scale);
     if(!v.access&&!v.water){
      const size=scale*.4;blocked.rect(a-size/2,b-size/2,size,size);
     }
    }
   ctx.lineWidth=1.2;paths.forEach((path,i)=>{ctx.strokeStyle=borderColors[i];ctx.stroke(path)});
   ctx.fillStyle=blockedInk.css;ctx.fill(blocked);
  }
  if($('showGrid').checked&&scale>=4){
   ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);ctx.strokeStyle='#263c3666';ctx.lineWidth=.6/scale;ctx.beginPath();
   const [l,top]=world(0,0),[r,bot]=world(w,h);
   for(let c=Math.max(0,Math.floor(l/dx)-1);c<Math.min(g.n,Math.ceil(r/dx)+2);c++)
    for(let row=Math.max(0,Math.floor(top)-2);row<Math.min(g.m,Math.ceil(bot)+2);row++){
     const k=row*g.n+c;if(g.inside(k)){const [x,y]=center(k);ctx.rect(x-rx,y-.5,dx,1)}
    }
   ctx.stroke();ctx.restore();
  }
  function mark(k,fill,stroke){
   if(k<0||k>=g.n*g.m)return;
   const [x,y]=center(k);ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);
   polygon(x,y);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=2/scale;ctx.stroke();ctx.restore();
  }
  if($('showReview').checked)for(const r of s.review)mark(r.k,'#ffb94588','#ffcf72');
  const history=globalThis.AsiaHistory;
  if(history){
   const year=+$('historyYear').value,dated=v=>(v.from==null||year>=v.from)&&(v.to==null||year<=v.to);
   function lines(items,color,dash){
    ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash(dash);
    for(const item of items)if(dated(item)){
     ctx.beginPath();let active=false;
     for(const k of historyPath(item)){
      if(k<0){active=false;continue}
      const [x,y]=screen(...center(k));
      if(active)ctx.lineTo(x,y);else ctx.moveTo(x,y);active=true;
     }
     ctx.stroke();
    }
    ctx.setLineDash([]);
   }
   if($('showRivers').checked)lines(history.rivers,'#62d8edaa',[]);
   if($('showRoads').checked)lines(history.roads,'#ffe09c', [5,4]);
   if($('showHistory').checked)for(const site of history.sites)if(dated(site)&&site.k>=0){
    const [x,y]=screen(...center(site.k));ctx.strokeStyle='#ffe099';ctx.lineWidth=2;ctx.strokeRect(x-4,y-4,8,8);
   }
  }
  drawGeography();
  const buildingPreview=buildings?.preview();
  if(buildingPreview&&$('showSites').checked){
   for(const k of buildingPreview.waterOptions||[])mark(k,'#50da6a55','#73f38b');
   for(const k of buildingPreview.waterSelected||[])mark(k,'#35d5ef88','#a1f7ff');
   for(const k of buildingPreview.footprint||[])mark(k,buildingPreview.valid?'#f5d57977':'#f0444488',buildingPreview.valid?'#ffe7a1':'#ff6767');
   const selectedBuilding=s.sites[buildingPreview.selectedIndex];
   if(selectedBuilding&&selectedBuilding.k>=0)for(const k of E.footprint(selectedBuilding,g))mark(k,'#ffe3a322','#ffe2a0');
  }
  if($('showSites').checked){
   ctx.font='bold 12px system-ui';ctx.textBaseline='middle';
   const labels=[];
   function place(text,a,b){
    if(!text)return;
    const width=ctx.measureText(text).width+5,height=15;
    for(const [x,y] of [[a+6,b],[a-width-6,b],[a-width/2,b-13],[a-width/2,b+13]]){
     const rect={x,y:y-height/2,w:width,h:height};
     if(x<1||x+width>w-1||rect.y<1||rect.y+height>h-1)continue;
     if(labels.some(p=>rect.x<p.x+p.w&&rect.x+rect.w>p.x&&rect.y<p.y+p.h&&rect.y+rect.h>p.y))continue;
     labels.push(rect);ctx.strokeText(text,x+2,y);ctx.fillText(text,x+2,y);return;
    }
   }
   for(const site of s.sites){
    if(site.k<0||site.k>=g.n*g.m)continue;
    if($('siteFilter').value&&site.type!==$('siteFilter').value&&site.port?.kind!==$('siteFilter').value)continue;
    const [x,y]=center(site.k),[a,b]=screen(x,y);
    if(a< -80||a>w+80||b< -20||b>h+20)continue;
    ctx.fillStyle='#f4d19a';ctx.strokeStyle='#4a2d1e';ctx.lineWidth=2;
    ctx.beginPath();
    if(site.type==='pass')ctx.rect(a-4,b-4,8,8);
    else if(site.type==='fort'){ctx.moveTo(a,b-5);ctx.lineTo(a+5,b+4);ctx.lineTo(a-5,b+4);ctx.closePath()}
    else ctx.arc(a,b,4,0,Math.PI*2);
    ctx.fill();ctx.stroke();
    if(site.port){
     ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
     ctx.fillStyle='#116a98';ctx.strokeStyle='#d9f6ff';ctx.lineWidth=1.5;
     ctx.beginPath();ctx.arc(a+9,b-7,7,0,Math.PI*2);ctx.fill();ctx.stroke();
     ctx.fillStyle='#fff';ctx.fillText(site.port.kind==='ferry'?'渡':'港',a+9,b-7);
     ctx.textAlign='start';ctx.font='bold 12px system-ui';
    }
    if(scale>3){ctx.strokeStyle='#1d3029';ctx.lineWidth=3;place(PlaceName.format(site),a,b)}
   }
   for(const label of s.mapNames){
    const k=Number.isInteger(label.k)?label.k:g.at(label.lon,label.lat);
    if(!Number.isInteger(k)||k<0||k>=g.n*g.m||scale<10)continue;
    const [a,b]=screen(...center(k));
    if(a< -80||a>w+80||b< -20||b>h+20)continue;
    ctx.fillStyle='#ead9ad';ctx.strokeStyle='#24382c';ctx.lineWidth=3;
    place(label.text||label.name,a,b);
   }
  }
  if(box){
   const [a,b]=screen(box.left*dx-rx,box.top-.5),[c,d]=screen(box.right*dx+rx,box.bottom+1);
   ctx.fillStyle='#efc66a33';ctx.fillRect(a,b,c-a,d-b);ctx.strokeStyle='#ffdf91';ctx.lineWidth=2;ctx.strokeRect(a,b,c-a,d-b);
  }
  // Corner markers leave terrain borders and the access square visible at editing zoom.
  const halfWidth=rx*scale,halfHeight=.5*scale;
  if(scale<3)ctx.fillStyle='#ffdf91aa';
  for(const k of selection){
   const [x,y]=screen(...center(k));
   if(x+halfWidth<0||x-halfWidth>w||y+halfHeight<0||y-halfHeight>h)continue;
   if(scale<3){ctx.fillRect(x-halfWidth,y-halfHeight,halfWidth*2,halfHeight*2);continue}
   const cell=E.cell(s,t,k);
   ctx.strokeStyle=borderColors[cell.water?5:cell.terrain];ctx.lineWidth=1.5;
   ctx.strokeRect(x-halfWidth,y-halfHeight,halfWidth*2,halfHeight*2);
   if(!cell.access&&!cell.water){
    const size=Math.max(2,scale*.4);ctx.fillStyle=blockedInk.css;
    ctx.fillRect(x-size/2,y-size/2,size,size);
   }
   const arm=Math.min(5,halfWidth*.6,halfHeight*.6);
   ctx.strokeStyle='#ffdf91';ctx.lineWidth=1.5;ctx.beginPath();
   for(const sx of [-1,1])for(const sy of [-1,1]){
    const a=x+sx*halfWidth,b=y+sy*halfHeight;
    ctx.moveTo(a-sx*arm,b);ctx.lineTo(a,b);ctx.lineTo(a,b-sy*arm);
   }
   ctx.stroke();
  }
  if(drag?.end){
   const [x,y]=drag.end;
   const left=Math.min(drag.x,x),top=Math.min(drag.y,y);
   const width=Math.abs(x-drag.x),height=Math.abs(y-drag.y);
   ctx.fillStyle='#64dcf040';ctx.fillRect(left,top,width,height);
   ctx.strokeStyle='#aaf5ff';ctx.lineWidth=2;ctx.strokeRect(left,top,width,height);
  }
 }
 function drawGeography(){
  if(!geographyMap&&!draftRoute)return;
  const map=geographyMap,geo=map?.strategicGeography;
  if(geo&&$('showRegions').checked){
   const colorsById=new Map();
   for(let i=0;i<geo.regionByTile.length;i++){
    const id=geo.regionByTile[i];if(id==null)continue;
    const k=map.localLookup[i],[x,y]=center(k),[a,b]=screen(x,y);
    if(a< -scale||a>w+scale||b< -scale||b>h+scale)continue;
    if(!colorsById.has(id)){
     let hash=0;for(const char of String(id))hash=(hash*31+char.charCodeAt(0))>>>0;
     colorsById.set(id,'hsla('+hash%360+',75%,55%,.24)');
    }
    ctx.fillStyle=colorsById.get(id);ctx.fillRect(a-rx*scale,b-.5*scale,dx*scale,scale);
   }
  }
  function path(keys,color){
   if(!keys?.length)return;
   ctx.beginPath();keys.forEach((k,i)=>{
    const [a,b]=screen(...center(k));if(i)ctx.lineTo(a,b);else ctx.moveTo(a,b);
   });ctx.lineWidth=3;ctx.strokeStyle=color;ctx.stroke();
  }
  if(draftRoute)path(draftRoute.tiles,'#ffe382');
  else if(geo&&$('showRoutes').checked){
   const route=currentRoute();if(route)path(route.tiles.map(i=>map.localLookup[i]),'#ffda76');
  }
 }
 function request(){if(!frame)frame=requestAnimationFrame(draw)}
 function resize(){
  const rect=canvas.getBoundingClientRect(),d=window.devicePixelRatio||1;
  w=rect.width;h=rect.height;canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);request();
 }
 function fit(){
  view='full';if(w<=0||h<=0)return;
  const width=g.n*dx,height=g.m+.5,padding=Math.min(18,w*.04,h*.04);
  scale=Math.min((w-2*padding)/width,(h-2*padding)/height);
  ox=(w-(g.n-1)*dx*scale)/2;oy=(h-(g.m-.5)*scale)/2;request();
 }
 function zoom(f,x=w/2,y=h/2){
  view='custom';
  const next=limit(scale*f,.02,100),ratio=next/scale;
  ox=x-(x-ox)*ratio;oy=y-(y-oy)*ratio;scale=next;request();
 }
 function snapshot(){past.push(JSON.stringify(s));if(past.length>20)past.shift();future.length=0;$('undo').disabled=false;$('redo').disabled=true}
 function clearGeography(){
  geographyMap=null;
  for(const id of ['geoFrom','geoTo','geoRoute'])$(id).replaceChildren();
  $('geoInfo').textContent='地图已修改，请重新计算交通。';$('geoDiagnostics').textContent='';
 }
 function changed(message,keys){
  clearGeography();reviewSet=new Set(s.review.map(r=>r.k));
  if(keys)updateCells(keys);else cache=null;
  refresh();request();status(message);
 }
 function refresh(){
  $('credits').textContent=s.credits||t.credits||'';
  buildings?.refresh();
  const rename=$('renameSite'),previous=rename.value;
  rename.replaceChildren(new Option('选择城关',''));
  s.sites.forEach((site,i)=>rename.add(new Option(PlaceName.format(site),i)));
  if(previous!==''&&+previous<s.sites.length)rename.value=previous;
  for(const id of ['profile','cropProfile']){
   const old=$(id).value;
   $(id).replaceChildren();s.profiles.forEach((p,i)=>$(id).add(new Option(p.name,i)));
   if(+old<s.profiles.length)$(id).value=old||'0';
  }
  profile=+$('profile').value;showProfile();showCell();
  updateTrialSites();
  $('undo').disabled=!past.length;
  $('redo').disabled=!future.length;
 }
 function showCell(){
  if(selected<0){$('cell').textContent='点击地图查看格子。';return}
  const v=E.cell(s,t,selected),ll=g.lonLat(selected),r=s.review.find(r=>r.k===selected);
  const local=geographyMap?.globalLookup[selected],region=local===undefined?null:geographyMap.strategicGeography.regionByTile[local];
  const city=region?geographyMap.sites.find(site=>site.id===region):null;
  $('cell').textContent='已选 '+selection.size+' 格 · 格 '+selected+' · '+ll.map(x=>x.toFixed(3)).join(' / ')+' · '+(v.water?'水域':E.landNames[v.terrain])+' · '+v.height+' 米 · '+(v.access?'可进入':'不可进入')+
   (t.slope?' · 坡度 '+t.slope[selected]+'°':'')+(t.flat?' · 平坦 '+t.flat[selected]+'%':'')+
   (t.surfaceNames&&t.surface?' · '+(t.surfaceNames[t.surface[selected]]||'未知'):'')+
   (v.water&&v.water!=='水域'?' · '+v.water:'')+(r?' · '+r.reason:'')+(city?' · 交通辖城 '+PlaceName.format(city):'');
  $('position').textContent='格 '+selected+' · '+ll.map(x=>x.toFixed(2)).join(' / ');
 }
 function select(k,add=false){
  if(k<0)return;
  if(!add)selection.clear();
  if(add&&selection.has(k)){selection.delete(k);selected=[...selection].at(-1)??-1}
  else{selection.add(k);selected=k}
  showCell();request();
 }
 $('clearSelection').onclick=()=>{selection.clear();selected=-1;showCell();request()};
 function showProfile(){
  const p=s.profiles[profile];if(!p)return;
  $('profileName').value=p.name;$('profileData').value=JSON.stringify(p.data,null,2);
  $('dynastyName').value='';$('renameSite').value='';
 }
 function setBox(a,b){
  const next=E.bounds(a,b,g);
  if(box&&Object.keys(next).some(k=>next[k]!==box[k])){
   clearGeography();if(draftRoute)endRoute();
  }
  box=next;
  $('bounds').textContent='列 '+(box.left+1)+'–'+(box.right+1)+' · 行 '+(box.top+1)+'–'+(box.bottom+1)+' · '+(box.right-box.left+1)+' × '+(box.bottom-box.top+1);
  updateTrialSites();
 }
 const historyPaths=new WeakMap();
 function historyPath(item){
  if(!historyPaths.has(item))historyPaths.set(item,(item.points||[]).map(([lon,lat])=>g.at(lon,lat)));
  return historyPaths.get(item);
 }
 function fitBox(){
  if(!box)return;
  view='custom';
  const left=box.left*dx-rx,right=box.right*dx+rx,top=box.top-.5,bottom=box.bottom+1;
  scale=limit(Math.min((w-24)/(right-left),(h-24)/(bottom-top)),.02,100);
  ox=w/2-(left+right)/2*scale;oy=h/2-(top+bottom)/2*scale;request();
 }
 function boxForSites(sites){
  const keys=sites.flatMap(site=>E.footprint(site,g));
  let left=g.n-1,right=0,top=g.m-1,bottom=0;
  for(const k of keys){const c=k%g.n,r=Math.floor(k/g.n);left=Math.min(left,c);right=Math.max(right,c);top=Math.min(top,r);bottom=Math.max(bottom,r)}
  const a=Math.max(0,top-5)*g.n+Math.max(0,left-5);
  const b=Math.min(g.m-1,bottom+5)*g.n+Math.min(g.n-1,right+5);
  setBox(a,b);fitBox();
 }
 function locate(k){
  view='custom';select(k);scale=Math.max(scale,14);const [x,y]=center(k);
  ox=w/2-x*scale;oy=h/2-y*scale;request();
 }
 function hoverBuilding(k){if(k!==buildingHover){buildingHover=k;buildings?.hover(k)}}
 function pointer(e){const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
 function gesture(){
  const [a,b]=[...pointers.values()];
  return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))};
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  const [x,y]=pointer(e),k=hit(x,y);
  pointers.set(e.pointerId,[x,y]);canvas.setPointerCapture(e.pointerId);
  if(pointers.size>1){buildings?.cancelDrag();buildingHover=-1;drag=null;pinch=gesture();request();return}
  let action=mode==='box'||(e.shiftKey&&mode!=='crop'&&!draftRoute)?'box':mode;
  if(action==='pan'&&!draftRoute&&$('showSites').checked&&e.pointerType!=='touch'&&buildings?.startDrag(k))action='building';
  drag={id:e.pointerId,x,y,ox,oy,k,action,moved:false,add:e.ctrlKey||e.metaKey};
  if(action==='crop'&&k>=0){setBox(k,k);request()}
 };
 canvas.onpointermove=e=>{
  if(pointers.has(e.pointerId))pointers.set(e.pointerId,pointer(e));
  if(pinch&&pointers.size>=2){
   const next=gesture();zoom(next.d/pinch.d,pinch.x,pinch.y);
   ox+=next.x-pinch.x;oy+=next.y-pinch.y;pinch=next;request();return;
  }
  const [x,y]=pointer(e);
  if(!drag){hoverBuilding(hit(x,y));return}
  if(drag.id!==e.pointerId)return;
  if(drag.action==='building')hoverBuilding(hit(x,y));
  if(Math.hypot(x-drag.x,y-drag.y)>3)drag.moved=true;
  if(drag.action==='pan'&&drag.moved){view='custom';ox=drag.ox+x-drag.x;oy=drag.oy+y-drag.y;request()}
  if(drag.action==='box'&&drag.moved){drag.end=[x,y];request()}
  if(drag.action==='crop'&&drag.k>=0){const k=hit(x,y);if(k>=0){setBox(drag.k,k);request()}}
 };
 canvas.onpointerup=e=>{
  pointers.delete(e.pointerId);
  if(pinch){if(pointers.size<2)pinch=null;return}
  if(!drag||drag.id!==e.pointerId)return;
  const finished=drag;
  drag=null;
  if(finished.action==='building'){
   const [x,y]=pointer(e);
   if(finished.moved)buildings?.endDrag(hit(x,y));else{buildings?.cancelDrag();buildingHover=-1;buildings?.click(finished.k)}
  }else if(finished.action==='box'){
   const [x,y]=pointer(e);
   if(finished.moved||Math.hypot(x-finished.x,y-finished.y)>3)selectBox(finished,x,y);
   else select(finished.k,finished.add);
  }else if(!finished.moved&&finished.action!=='crop'){
   if(draftRoute&&finished.k>=0)appendRoute(finished.k);else if(finished.action==='pan'&&$('showSites').checked&&buildings?.accepts(finished.k))buildings.click(finished.k);else select(finished.k,finished.add);
  }
 };
 canvas.onpointercancel=e=>{pointers.delete(e.pointerId);buildings?.cancelDrag();buildingHover=-1;drag=null;pinch=null;request()};
 canvas.onpointerleave=()=>{if(!drag)hoverBuilding(-1)};
 canvas.addEventListener('wheel',e=>{e.preventDefault();if(drag?.action==='box')return;const [x,y]=pointer(e);zoom(Math.exp(-e.deltaY*.0015),x,y)},{passive:false});
 $('plus').onclick=()=>zoom(1.5);$('minus').onclick=()=>zoom(1/1.5);$('fit').onclick=()=>{fit();status('已显示完整主图。')};
 $('qin').onclick=()=>{
  const keys=(globalThis.AsiaQinchuan.lookup||[]).filter(k=>k>=0&&k<g.n*g.m);
  if(!keys.length)return status('没有秦川定位数据。');
  let l=Infinity,r=-Infinity,top=Infinity,bot=-Infinity;
  for(const k of keys){const [x,y]=center(k);l=Math.min(l,x);r=Math.max(r,x);top=Math.min(top,y);bot=Math.max(bot,y)}
  view='custom';scale=Math.min((w-30)/Math.max(1,r-l+2),(h-30)/Math.max(1,bot-top+2));
  ox=w/2-(l+r)/2*scale;oy=h/2-(top+bot)/2*scale;request();status('已定位秦川。');
 };
 $('central').onclick=()=>{
  const k=g.at(112.65,34.73);if(k<0)return status('中原不在底图内。');
  const a=g.at(108.89,36),b=g.at(115,32);
  if(a<0||b<0)return status('无法定位中原。');
  setBox(a,b);fitBox();$('showHistory').checked=true;
  const luoyang=globalThis.AsiaHistory?.sites.findIndex(s=>s.name==='洛阳');
  if(luoyang>=0){$('historyYear').value='220';historySelect();$('historySite').value=String(luoyang);historyNote()}
  request();status('已定位中原，可在历史地理参考中设置双方基地。');
 };
 function setMode(value){
  if(mode!==value&&drag){drag=null;request()}
  mode=value;
  for(const el of $('modes').children){
   const active=el.dataset.mode===value;
   el.classList.toggle('active',active);el.setAttribute('aria-pressed',active);
  }
  canvas.style.cursor=mode==='pan'?'grab':'crosshair';
 }
 $('modes').onclick=e=>{
  const b=e.target.closest('[data-mode]');if(!b)return;
  setMode(b.dataset.mode);
  if(mode==='crop')panel('crop');
 };
 E.terrainChoices.forEach(({name,code})=>$('terrain').add(new Option(name,code)));
 function applyEdit({z='',terrain='',access=''}){
  if(!selection.size)return status('请先选择格子。');
  if(z===''&&terrain===''&&access==='')return status('没有待应用的属性。');
  if(z!==''&&(!Number.isInteger(+z)||+z< -500||+z>9000))return status('海拔须为 -500 至 9000 的整数。');
  const occupied=new Set(s.sites.filter(x=>x.k>=0).flatMap(x=>E.footprint(x,g)));
  snapshot();let skipped=0;
  for(const k of selection){
   if(z!=='')s.edits[k]={...(s.edits[k]||{}),height:+z};
   const blockedTerrain=terrain==='5'&&occupied.has(k);
   if(terrain!==''&&!blockedTerrain)E.setTerrain(s,t,k,+terrain,occupied.has(k));
   if(access==='auto')delete s.access[k];else if(access!=='')s.access[k]=+access;
   if(blockedTerrain)skipped++;
  }
  changed('已应用 '+selection.size+' 格'+(skipped?'，跳过城关水域 '+skipped+' 格':'')+'。',selection);
 }
 $('terrain').onchange=()=>{
  const terrain=$('terrain').value;
  if(terrain!==''&&selection.size)applyEdit({terrain});
  $('terrain').value='';
 };
 $('access').onchange=()=>{
  const access=$('access').value;
  if(access!==''&&selection.size)applyEdit({access});
  $('access').value='';
 };
 $('apply').onclick=()=>{
  applyEdit({z:$('height').value});
 };
 $('mark').onclick=()=>{
  if(selected<0)return status('请先选择格子。');
  snapshot();s.review=s.review.filter(r=>r.k!==selected);s.review.push({k:selected,reason:$('reason').value.trim()||'待检查'});changed('已标记待检查。');
 };
 $('unmark').onclick=()=>{if(selected<0)return;snapshot();s.review=s.review.filter(r=>r.k!==selected);changed('已移除检查标记。')};
 function reviewStep(delta){
  if(!s.review.length){$('reviewInfo').textContent='没有待检查项。';return}
  reviewIndex=(reviewIndex+delta+s.review.length)%s.review.length;
  const item=s.review[reviewIndex];
  $('showReview').checked=true;
  if(item.k>=0&&item.k<g.n*g.m)locate(item.k);
  $('reviewInfo').textContent=(reviewIndex+1)+' / '+s.review.length+' · '+item.reason+(item.k<0?' · 无对应格':'');
  request();
 }
 $('nextReview').onclick=()=>reviewStep(1);
 $('previousReview').onclick=()=>{if(reviewIndex<0)reviewIndex=0;reviewStep(-1)};
 $('undo').onclick=()=>{if(!past.length)return;future.push(JSON.stringify(s));s=JSON.parse(past.pop());buildings?.reset();changed('已撤销。')};
 $('redo').onclick=()=>{if(!future.length)return;past.push(JSON.stringify(s));s=JSON.parse(future.pop());buildings?.reset();changed('已重做。')};
 const legend={terrain:'平原 · 丘陵 · 山地 · 林地 · 水域 · 沙漠 · 草地 · 戈壁',height:'低地绿青，随海拔升高转为赭褐和雪白。',surface:'ESA CCI 地表覆盖主类别，现代覆盖仅供参考。',landform:'按高程和起伏估计的格子地貌。',slope:'绿色 <5° · 黄绿 5–15° · 橙色 15–25° · 红色 ≥25°',flat:'棕色 <10% · 黄褐 10–30% · 浅绿 30–60% · 青绿 ≥60%。统计坡度小于 5° 的采样比例。',suggest:'绿为易行，橙为困难，红为险阻。按当前通行与坡度估计。',access:'绿色可进入，填色方块表示不可进入',water:'蓝色表示水域',review:'黄色表示待检查'};
 function layer(){
  cache=null;reviewSet=new Set(s.review.map(r=>r.k));
  const value=$('layer').value,el=$('legend');el.replaceChildren();
  const swatches=value==='terrain'||value==='landform'?E.terrainChoices.map(({name,code})=>[name,colors[code]]):
   value==='slope'?[['<5°','#86bf9a'],['5–15°','#d5ce85'],['15–25°','#dd884a'],['≥25°','#b94839']]:
   value==='flat'?[['<10%','#956657'],['10–30%','#bf965d'],['30–60%','#b8c679'],['≥60%','#5ab99b']]:
   value==='suggest'?[['易行','#4dd49c'],['困难','#ffb94a'],['险阻','#e95444']]:
   value==='surface'?Object.entries(surfaceColors).filter(([k])=>t.surfaceNames?.[k]&&t.surfaceNames[k]!=='未知').map(([k,c])=>[t.surfaceNames[k],c]):null;
  if(swatches){
   swatches.forEach(([name,color])=>{
    const item=document.createElement('span'),chip=document.createElement('i');
    chip.style.background=color;item.append(chip,name);el.append(item);
   });
  }else el.textContent=legend[value]||'';
  $('quickLayer').value=value;
  request();
 }
 for(const opt of $('layer').options)$('quickLayer').add(new Option(opt.textContent,opt.value));
 $('quickLayer').onchange=()=>{$('layer').value=$('quickLayer').value;layer();panel('layers')};
 $('layer').onchange=layer;$('showSites').onchange=request;$('showReview').onchange=request;
 $('shade').onchange=()=>{cache=null;request()};
 $('showGrid').onchange=$('contour').onchange=request;
 function panel(name){
  if(name!=='sites')buildings?.reset();
  document.querySelectorAll('[data-panel-body]').forEach(el=>el.hidden=el.dataset.panelBody!==name||(el.id==='renderPanel'&&!(location.protocol==='http:'&&location.hostname==='127.0.0.1')));
  document.querySelectorAll('#panelTabs button').forEach(el=>{el.classList.toggle('active',el.dataset.panel===name);el.setAttribute('aria-pressed',String(el.dataset.panel===name))});
  setMode(name==='crop'?'crop':'pan');
 }
 $('panelTabs').onclick=e=>{const b=e.target.closest('[data-panel]');if(b)panel(b.dataset.panel)};
 document.querySelector('a[href="#credits"]').onclick=e=>{
  e.preventDefault();panel('layers');$('credits').scrollIntoView({block:'nearest'});
 };
 panel('edit');
 buildings=globalThis.AsiaBuildings?.create({getState:()=>s,getTerrain:()=>t,grid:g,terrain:t,editor:E,snapshot,changed,request,locate,status,getBox:()=>box,openPanel:()=>panel('sites'),setMapMode:()=>setMode('pan')});
 function currentRoute(){
  const edge=geographyMap?.strategicGeography?.edges.find(e=>e.from===$('geoFrom').value&&e.to===$('geoTo').value);
  return edge?.routes.find(r=>r.id===$('geoRoute').value);
 }
 function updateRoutes(){
  const geo=geographyMap?.strategicGeography,from=$('geoFrom').value;
  const edge=geo?.edges.find(e=>e.from===from&&e.to===$('geoTo').value);
  $('geoRoute').replaceChildren();
  for(const [i,route] of (edge?.routes||[]).entries())$('geoRoute').add(new Option('路线 '+(i+1),route.id));
  const route=currentRoute();
  const names=new Map((geographyMap?.sites||[]).map(site=>[site.id,PlaceName.format(site)]));
  $('geoInfo').textContent=route?'格数 '+route.tiles.length+' · 静态移动成本 '+JSON.stringify(route.costByKind)+
   ' · 经过 '+(route.via.map(id=>names.get(id)||id).join('、')||'无'):'没有可用通道。';
  request();
 }
 function updateNeighbors(){
  const from=$('geoFrom').value,geo=geographyMap?.strategicGeography;
  const names=new Map((geographyMap?.sites||[]).map(site=>[site.id,PlaceName.format(site)]));
  const to=$('geoTo');to.replaceChildren();
  for(const edge of geo?.edges||[])if(edge.from===from)to.add(new Option(names.get(edge.to)||edge.to,edge.to));
  updateRoutes();
 }
 function makeGeography(state=s){
  if(!box)return null;
  if(typeof rules==='undefined'||!globalThis.AsiaStrategic)throw Error('交通规则未加载');
  return E.crop(state,t,g,box,'交通地图',+$('cropProfile').value,{strategic:true,rules});
 }
 function installGeography(map){
  geographyMap=map;
  const geo=map.strategicGeography,from=$('geoFrom');from.replaceChildren();
  for(const site of map.sites)if(site.type==='city')from.add(new Option(PlaceName.format(site),site.id));
  $('geoDiagnostics').textContent=JSON.stringify(geo.diagnostics||{},null,2);
  updateNeighbors();showCell();
 }
 function buildGeography(){
  if(!box)return status('请先裁切范围或使用 V0.3 范围。');
  status('正在计算交通辖区与通道…');
  setTimeout(()=>{
   try{
    const map=makeGeography();installGeography(map);s.strategicEnabled=true;
    status('交通辖区与通道已计算。');
   }catch(e){status('交通计算失败 · '+e.message)}
  },0);
 }
 $('geoBuild').onclick=buildGeography;
 $('geoFrom').onchange=updateNeighbors;$('geoTo').onchange=updateRoutes;
 $('geoRoute').onchange=()=>{const r=currentRoute();if(r)$('geoInfo').textContent='格数 '+r.tiles.length+' · 静态移动成本 '+JSON.stringify(r.costByKind);request()};
 $('showRegions').onchange=$('showRoutes').onchange=request;
 function endRoute(){
  draftRoute=null;$('routeHint').hidden=true;$('routeActions').hidden=true;request();
 }
 $('routeEdit').onclick=()=>{
  if(!$('geoFrom').value||!$('geoTo').value)return status('请先计算并选择两座相邻城市。');
  draftRoute={from:$('geoFrom').value,to:$('geoTo').value,tiles:[]};
  $('routeHint').hidden=false;$('routeActions').hidden=false;status('请从起城外缘开始依次选择通行格。');request();
 };
 $('routeCancel').onclick=endRoute;
 $('routeUndo').onclick=()=>{draftRoute?.tiles.pop();request()};
 $('routeSave').onclick=()=>{
  if(!draftRoute||!draftRoute.tiles.length)return status('请先选择路线格。');
  const {from,to,tiles}=draftRoute;
  const overrides=(s.routeOverrides||[]).filter(r=>!(r.from===from&&r.to===to)&&!(r.from===to&&r.to===from));
  overrides.push({from,to,tiles:tiles.slice()});
  try{
   const map=makeGeography({...s,routeOverrides:overrides});
   const rejection=map.strategicGeography.diagnostics?.rejectedOverrides?.find(r=>r.from===from&&r.to===to);
   if(rejection)throw Error(rejection.reason);
   snapshot();s.routeOverrides=overrides;s.strategicEnabled=true;endRoute();changed('路线校订已保存。');installGeography(map);
   $('geoFrom').value=from;updateNeighbors();$('geoTo').value=to;updateRoutes();
  }catch(e){status('路线未保存 · '+e.message)}
 };
 $('routeRemove').onclick=()=>{
  const from=$('geoFrom').value,to=$('geoTo').value;
  const overrides=(s.routeOverrides||[]).filter(r=>!(r.from===from&&r.to===to)&&!(r.from===to&&r.to===from));
  if(overrides.length===(s.routeOverrides||[]).length)return status('所选城市间没有校订路线。');
  snapshot();s.routeOverrides=overrides;changed('已移除路线校订。');buildGeography();
 };
 function appendRoute(k){
  const tiles=draftRoute.tiles,last=tiles.at(-1);
  if(last===k){tiles.pop();request();return}
  if(!geographyMap?.globalLookup||geographyMap.globalLookup[k]===undefined)return status('请选择裁切范围内的格子。');
  if(last!==undefined&&!g.neighbors(last).includes(k))return status('路线须逐格相邻，退一格后可重新选择。');
  tiles.push(k);select(k);request();
 }
 function loadV03(){
  if(!globalThis.AsiaV03Editor){status('正在加载 V0.3 地图范围…');
   const script=document.createElement('script');script.src=new URL('maps/asia-v03-editor.js?v=03c',document.baseURI).href;
   script.onload=()=>{script.remove();loadV03()};script.onerror=()=>{script.remove();status('V0.3 地图加载失败。')};document.head.append(script);return;
  }
  try{
   const preset=globalThis.AsiaV03Editor;E.validateSave(preset.state,g);
   snapshot();s=JSON.parse(JSON.stringify(preset.state));s.strategicEnabled=true;
   buildings?.reset();box={...preset.box};selection.clear();selected=-1;endRoute();
   $('bounds').textContent='列 '+(box.left+1)+'–'+(box.right+1)+' · 行 '+(box.top+1)+'–'+(box.bottom+1)+' · '+(box.right-box.left+1)+' × '+(box.bottom-box.top+1);
   changed('已载入 V0.3 范围 · '+preset.year);fitBox();panel('geography');buildGeography();
  }catch(e){status('V0.3 地图加载失败 · '+e.message)}
 }
 $('v03').onclick=$('geoPreset').onclick=loadV03;
 $('profile').onchange=()=>{profile=+$('profile').value;showProfile()};
 $('renameSite').onchange=()=>{
  try{
   const data=JSON.parse($('profileData').value),site=s.sites[+$('renameSite').value];
   $('dynastyName').value=$('renameSite').value!==''&&site?(data.siteNames?.[site.name]||''):'';
  }catch(e){status('配置 JSON 格式错误。')}
 };
 $('dynastyName').oninput=()=>{
  const index=$('renameSite').value;if(index==='')return;
  try{
   const data=JSON.parse($('profileData').value),key=s.sites[+index].name,value=$('dynastyName').value.trim();
   data.siteNames??={};
   if(!data.siteNames||Array.isArray(data.siteNames)||typeof data.siteNames!=='object')throw Error();
   if(value)data.siteNames[key]=value;else delete data.siteNames[key];
   $('profileData').value=JSON.stringify(data,null,2);
  }catch(e){status('配置 JSON 格式错误。')}
 };
 $('profileSave').onclick=()=>{
  try{
   const name=$('profileName').value.trim(),data=JSON.parse($('profileData').value);
   if(!name||!data||Array.isArray(data)||typeof data!=='object')throw Error('请填写名称和 JSON 对象');
   if(data.siteNames!==undefined&&(!data.siteNames||Array.isArray(data.siteNames)||typeof data.siteNames!=='object'||
    Object.values(data.siteNames).some(v=>typeof v!=='string'||!v.trim())))throw Error('siteNames 应为名称对象');
   if(s.profiles.some((p,i)=>i!==profile&&p.name===name))throw Error('配置名称已存在');
   snapshot();s.profiles[profile]={name,data};changed('朝代配置已保存。');
  }catch(e){status('配置未保存 · '+e.message)}
 };
 $('profileCopy').onclick=()=>{
  snapshot();const p=s.profiles[profile];let name=p.name+' 副本',i=2;
  while(s.profiles.some(x=>x.name===name))name=p.name+' 副本 '+i++;
  s.profiles.push({name,data:JSON.parse(JSON.stringify(p.data))});changed('已复制配置。');
  $('profile').value=String(s.profiles.length-1);profile=+$('profile').value;showProfile();
 };
 $('clearCrop').onclick=()=>{box=null;clearGeography();if(draftRoute)endRoute();$('bounds').textContent='选择裁切后，在地图拖出范围。';updateTrialSites();request()};
 const trialBases=[],trialUnits=[];
 function updateTrialSites(){
  if(!trialBases.length)return;
  const p=s.profiles[+$('cropProfile').value]||s.profiles[0];
  const cities=box?s.sites.filter(site=>site.type==='city'&&site.k>=0&&E.footprint(site,g).every(k=>{
   const c=k%g.n,r=Math.floor(k/g.n);return c>=box.left&&c<=box.right&&r>=box.top&&r<=box.bottom&&g.inside(k);
  })).map(site=>p.data?.siteNames?.[site.name]?.trim()||site.name):[];
  const assigned=new Set();
  trialBases.forEach((el,i)=>{
   const old=el.value;el.replaceChildren(new Option('选择基地',''));
   cities.forEach(name=>el.add(new Option(PlaceName.format(name),name)));
   const selected=cities.includes(old)&&!assigned.has(old)?old:cities.find(name=>!assigned.has(name))||'';
   el.value=selected;if(selected)assigned.add(selected);
  });
 }
 function createTrialControls(){
  if(typeof officers==='undefined'||!globalThis.AsiaTrialTools)return;
  for(let side=0;side<2;side++){
   const group=document.createElement('div');group.className='trialSide';
   const title=document.createElement('h3');title.textContent=side?'第二方':'第一方';group.append(title);
   const label=(text,element)=>{const el=document.createElement('label');el.append(text,element);group.append(el)};
   const name=document.createElement('input');name.id='trialName'+side;name.value=side?'守备军':'进攻军';name.maxLength=30;label('势力',name);
   const base=document.createElement('select');trialBases.push(base);label('基地',base);
   const units=[];
   for(let j=0;j<2;j++){
    const row=document.createElement('div');row.className='row trialUnit';group.append(row);
    const officer=document.createElement('select');officer.add(new Option(j?'不设置第二队':'选择武将',''));
    Object.keys(officers).sort((a,b)=>a.localeCompare(b,'zh-CN')).forEach(n=>officer.add(new Option(n,n)));
    const defaults=[['刘备','魏延'],['曹操','张郃']];officer.value=defaults[side][j];
    const kind=document.createElement('select');['步兵','骑兵','弓兵','运输'].forEach((n,k)=>kind.add(new Option(n,k)));
    kind.value=String(j);const hp=document.createElement('input');hp.type='number';hp.min=100;hp.max=20000;hp.step=100;hp.value=String(j?4500:6000);
    officer.setAttribute('aria-label','武将');kind.setAttribute('aria-label','兵种');hp.setAttribute('aria-label','兵力');
    row.append(officer,kind,hp);units.push({officer,kind,hp});
   }
   trialUnits.push(units);$('trialSides').append(group);
  }
 }
 createTrialControls();
 $('cropProfile').onchange=updateTrialSites;
 $('trialLaunch').onclick=()=>{
  if(!box)return status('请先裁切包含两座城市的范围。');
  try{
   if((box.right-box.left+1)*(box.bottom-box.top+1)>40000)throw Error('试玩范围请缩小到四万格以内');
   const title=$('cropName').value.trim()||'新战役',map=E.crop(s,t,g,box,title,+$('cropProfile').value,
    {strategic:!!s.strategicEnabled,rules});
   const config={title,names:[0,1].map(i=>$('trialName'+i).value.trim()),bases:trialBases.map(el=>el.value),
    mode:$('trialMode').value,limit:+$('trialLimit').value,
    rosters:trialUnits.map(units=>units.filter(u=>u.officer.value).map(u=>({name:u.officer.value,kind:+u.kind.value,hp:+u.hp.value})))};
   AsiaTrialTools.build(map,config,officers);
   const win=window.open('about:blank','_blank');if(!win)throw Error('浏览器阻止了新窗口');
   win.name='asia-trial:'+JSON.stringify({map,config});
   win.location.href=new URL('battle.html?asiaTrial=1',location.href).href;
   status('已打开战斗试玩。');
  }catch(e){status('无法开始试玩 · '+e.message)}
 };
 const history=globalThis.AsiaHistory,historyChosen=[null,null];
 function historySelect(){
  const el=$('historySite'),old=el.value,year=+$('historyYear').value;
  el.replaceChildren(new Option('选择参考城关',''));
  if(history)history.sites.forEach((site,i)=>{
   if((site.from==null||year>=site.from)&&(site.to==null||year<=site.to))el.add(new Option(PlaceName.format(site),i));
  });
  if([...el.options].some(o=>o.value===old))el.value=old;
  historyNote();
 }
 function historyNote(){
  const i=$('historySite').value,site=i!==''?history?.sites[+i]:null;
  $('historyNote').textContent=site?PlaceName.format(site)+' · '+site.note+' · '+site.source:'请选择参考城关。';
 }
 function historySite(){
  const i=$('historySite').value,site=i!==''?history?.sites[+i]:null;
  if(!site||!Number.isInteger(site.k)||!g.inside(site.k))throw Error('请选择地图内的参考城关');
  return site;
 }
 function useHistory(site){
  const existing=s.sites.find(x=>x.name===site.name);
  if(existing)return existing;
  const next={...site};E.validateSite(next,s,g);
  snapshot();s.sites.push(next);E.reconcileWater(s,g);changed('已加入参考城关 · '+PlaceName.format(site));
  return next;
 }
 $('historyYear').onchange=()=>{historySelect();request()};
 $('historySite').onchange=historyNote;
 for(const id of ['showHistory','showRoads','showRivers'])$(id).onchange=request;
 $('historyLocate').onclick=()=>{
  try{const site=historySite();$('showHistory').checked=true;locate(site.k);status('已定位参考城关 · '+PlaceName.format(site))}
  catch(e){status(e.message)}
 };
 $('historyAdd').onclick=()=>{
  try{const site=useHistory(historySite());locate(site.k);status('城关可用于裁切 · '+PlaceName.format(site))}
  catch(e){status('无法加入 · '+e.message)}
 };
 for(const side of [0,1])$('historyBase'+side).onclick=()=>{
  try{
   const source=historySite();if(source.type!=='city')throw Error('基地需要选择城市');
   const site=useHistory(source),p=s.profiles[+$('cropProfile').value]||s.profiles[0];
   const display=p.data?.siteNames?.[site.name]?.trim()||site.name;
   historyChosen[side]=site;
   const other=historyChosen[1-side]?.k!==site.k?historyChosen[1-side]:null;
   boxForSites(other?[site,other]:[site]);trialBases[side].value=display;
   if(other)trialBases[1-side].value=p.data?.siteNames?.[other.name]?.trim()||other.name;
   status('已设置'+(side?'第二方':'第一方')+'基地 · '+PlaceName.format(site));
  }catch(e){status('无法设置基地 · '+e.message)}
 };
 historySelect();
 function download(name,body,type){
  const url=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function currentSource(){
  const base={height:Array.from(t.height),terrain:Array.from(t.terrain)};
  for(const key of ['cover','slope','flat','surface'])if(t[key])base[key]=Array.from(t[key]);
  if(t.surfaceNames)base.surfaceNames=Array.from(t.surfaceNames);
  return {...s,base,editorView:{box}};
 }
 $('save').onclick=()=>{
  download('东亚主地图.asia',JSON.stringify(currentSource()),'application/json');status('已下载主图和配置。');
 };
 const renderPanel=$('renderPanel'),renderStatus=$('renderStatus'),renderResult=$('renderResult');
 const canRender=location.protocol==='http:'&&location.hostname==='127.0.0.1';
 if(canRender){
  renderPanel.hidden=false;
  const renderButton=$('renderMap');
  async function api(url,options){
   const response=await fetch(url,options),body=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(body.message||body.error||('HTTP '+response.status));
   return body;
  }
  function fileUrl(value){
   if(typeof value!=='string')throw Error('结果文件路径无效');
   const url=new URL(value,location.origin+'/');
   if(url.origin!==location.origin||!url.pathname.startsWith('/maps/versions/'))throw Error('结果文件路径无效');
   return url.href;
  }
  renderButton.onclick=async()=>{
   renderButton.disabled=true;renderResult.hidden=true;renderStatus.textContent='正在提交当前地图…';
   try{
    const job=await api('/api/maps/render',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source:currentSource()})});
    if(typeof job.jobId!=='string'||!job.jobId)throw Error('服务未返回任务编号');
    let state;
    do{
     await new Promise(resolve=>setTimeout(resolve,1000));
     state=await api('/api/jobs/'+encodeURIComponent(job.jobId));
     renderStatus.textContent=state.message||'正在渲染，请稍候…';
     if(!['running','done','error'].includes(state.status))throw Error('未知任务状态');
    }while(state.status==='running');
    if(state.status==='error')throw Error(state.message||'渲染失败');
    const result=state.result;if(!result?.files)throw Error('渲染结果不完整');
    const urls={};for(const key of ['source','data','full','image'])urls[key]=fileUrl(result.files[key]);
    $('renderInfo').textContent='版本 '+result.version+' · '+result.rows+' 行 × '+result.cols+' 列 · '+result.createdAt;
    const links=$('renderLinks');links.replaceChildren();
    for(const [key,label] of [['source','主图存档'],['data','地图数据'],['full','完整数据'],['image','游戏底图']]){
     const a=document.createElement('a');a.href=urls[key];a.textContent=label;a.target='_blank';a.rel='noopener';links.append(a);
    }
    $('renderImageLink').href=urls.image;$('renderPreview').src=urls.image;renderResult.hidden=false;
    renderStatus.textContent=state.message||'渲染完成。';
   }catch(e){renderStatus.textContent='渲染失败 · '+e.message}
   finally{renderButton.disabled=false}
  };
 }
 $('open').onclick=()=>$('file').click();
 $('file').onchange=async()=>{
  const file=$('file').files[0];$('file').value='';if(!file)return;
  try{
   const raw=JSON.parse(await file.text()),base=raw.base,savedBox=raw.editorView?.box;
   if(savedBox&&(!['left','top','right','bottom'].every(key=>Number.isInteger(savedBox[key]))||
    savedBox.left<0||(savedBox.left&1)||savedBox.top<0||savedBox.right<savedBox.left||savedBox.bottom<savedBox.top||
    savedBox.right>=g.n||savedBox.bottom>=g.m))throw Error('裁切范围无效');
   if(!base||!Array.isArray(base.height)||!Array.isArray(base.terrain)||base.height.length!==g.n*g.m||base.terrain.length!==g.n*g.m||
    base.height.some(v=>!Number.isInteger(v)||v< -500||v>9000)||base.terrain.some(v=>!Number.isInteger(v)||v<0||v>=E.landNames.length))throw Error('底图数据无效');
   E.validateSave(raw,g);
   if(base.cover&&(!Array.isArray(base.cover)||base.cover.length!==g.n*g.m||base.cover.some(v=>![0,4,6].includes(v))))throw Error('地表覆盖数据无效');
   const metrics={},original=globalThis.AsiaTerrain;
   for(const key of ['slope','flat','surface'])if(base[key]!=null){
    if(!Array.isArray(base[key])||base[key].length!==g.n*g.m||base[key].some(v=>!Number.isInteger(v)||v<0||v>(key==='flat'?100:key==='slope'?90:255)))throw Error('地表分析数据无效');
    metrics[key]=Uint8Array.from(base[key]);
   }else if(original[key]?.length===g.n*g.m)metrics[key]=original[key];
   if(base.surfaceNames!=null&&(!Array.isArray(base.surfaceNames)||base.surfaceNames.length>256||base.surfaceNames.some(v=>typeof v!=='string'||v.length>100)))throw Error('地表类别名称无效');
   delete raw.base;delete raw.editorView;t={height:Int16Array.from(base.height),terrain:Uint8Array.from(base.terrain),cover:base.cover?Uint8Array.from(base.cover):original.cover,...metrics,surfaceNames:base.surfaceNames||original.surfaceNames,credits:raw.credits||original.credits};s=raw;computeShade();
   buildings?.reset();past.length=0;future.length=0;selection.clear();selected=-1;reviewIndex=-1;box=null;
   $('reviewInfo').textContent='';layer();changed('已打开 '+file.name);
   if(savedBox){setBox(savedBox.top*g.n+savedBox.left,savedBox.bottom*g.n+savedBox.right);fitBox()}else fit();
  }catch(e){status('打开失败 · '+e.message)}
 };
 $('export').onclick=()=>{
  if(!box)return status('请先拖出裁切范围。');
  try{
   const name=$('cropName').value.trim()||'新战役',data=E.crop(s,t,g,box,name,+$('cropProfile').value,
    {strategic:!!s.strategicEnabled,rules});
   download(name.replace(/[\\/:*?"<>|]/g,'_')+'.js','const battleMap='+JSON.stringify(data)+';\n','text/javascript');
   status('已导出战役'+(data.omitted.length?' · 边缘城关未导出：'+data.omitted.join('、'):''));
  }catch(e){status('导出失败 · '+e.message)}
 };
 computeShade();refresh();layer();resize();fit();
 new ResizeObserver(()=>{
  const oldW=w,oldH=h,rect=canvas.getBoundingClientRect();
  if(oldW===rect.width&&oldH===rect.height)return;
  resize();
  if(view==='full'||!oldW||!oldH)fit();
  else{ox+=(w-oldW)/2;oy+=(h-oldH)/2;request()}
 }).observe(canvas);
 status('主图已载入 · 完整范围');
})();
