'use strict';
// Shared by the browser editor and the command-line tests.
globalThis.AsiaEditor = (() => {
 const landNames=['平原','丘陵','山地','险峰','林地','水域','沙漠'];
 const clone=o=>JSON.parse(JSON.stringify(o));
 const valid=(k,g)=>Number.isInteger(k)&&k>=0&&k<g.n*g.m;
 function initial(g,t,q){
  const edits={};
  for(const [k,e] of Object.entries(q.edits||{})){
   if(!valid(+k,g))continue;
   const v={};
   if(Number.isInteger(e.z))v.height=e.z;
   if(Number.isInteger(e.land)&&e.land>=0&&e.land<4)v.terrain=e.land===0&&e.cover===0?4:e.land;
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
  const e=s.edits[k]||{},terrain=e.terrain??t.terrain[k],height=e.height??t.height[k];
  const water=s.waters[k]??(terrain===5?'水域':null);
  const access=s.access[k]??(water||terrain===3?0:1);
  return {terrain,height,water,access};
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
 }
 function bounds(a,b,g){
  if(!valid(a,g)||!valid(b,g))throw Error('裁切范围无效');
  const ax=a%g.n, bx=b%g.n, ay=Math.floor(a/g.n), by=Math.floor(b/g.n);
  const left=Math.min(ax,bx),top=Math.min(ay,by);
  return {left:left-(left&1),top,right:Math.max(ax,bx),bottom:Math.max(ay,by)};
 }
 function crop(s,t,g,box,name,profileIndex=0){
  const {left,top,right,bottom}=box;
  if(![left,top,right,bottom].every(Number.isInteger)||left<0||top<0||right>=g.n||bottom>=g.m||right<left||bottom<top||(left&1))throw Error('裁切范围无效');
  const n=right-left+1,m=bottom-top+1,localLookup=[],globalLookup={},land=[],access={},waters={},height=[];
  for(let r=top;r<=bottom;r++)for(let c=left;c<=right;c++){
   const k=r*g.n+c,i=localLookup.length,v=cell(s,t,k);
   localLookup.push(k);globalLookup[k]=i;
   // The battle engine recognizes five traversable terrain types. Sand is
   // represented as plains, matching the old compiler's open-ground rule.
   const battleTerrain=v.terrain===3?'山地':v.terrain===6?'平原':landNames[v.terrain]||'平原';
   land.push(!g.inside(k)?'险峰':v.water?'水域':!v.access?'险峰':battleTerrain);height.push(v.height);
   if(s.access[k]!==undefined)access[i]=s.access[k];
   if(v.water)waters[i]=v.water;
  }
  const sites=[],omitted=[];
  for(const site of s.sites){
   if(globalLookup[site.k]===undefined)continue;
   const parts=footprint(site,g);
   if(parts.some(k=>globalLookup[k]===undefined||!g.inside(k))||(site.type==='city'&&parts.length!==7)){omitted.push(site.name);continue}
   const i=globalLookup[site.k],c=i%n,r=Math.floor(i/n);
   const {k,...rest}=site,profile=s.profiles[profileIndex]||s.profiles[0];
   const renamed=profile.data?.siteNames?.[site.name];
   const name=typeof renamed==='string'&&renamed.trim()?renamed.trim():site.name;
   sites.push({...rest,name,displayName:name!==site.name?name:(site.displayName||site.name),x:c+.5,y:r+.5+(c&1)/2,tiles:parts.map(k=>globalLookup[k])});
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
  return {n,m,sites,labels,land,credits:s.credits||'东亚主地图裁切',height,access,waters,edges,
   localLookup,globalLookup,profile:clone(s.profiles[profileIndex]||s.profiles[0]),title:name,omitted};
 }
 function validateSave(s,g){
  if(!s||s.version!==1||s.n!==g.n||s.m!==g.m||!s.edits||!s.access||!s.waters||
   !Array.isArray(s.sites)||!Array.isArray(s.mapNames)||!Array.isArray(s.review)||!Array.isArray(s.profiles)||!s.profiles.length)throw Error('主图文件格式或尺寸不匹配');
  for(const key of ['edits','access','waters'])for(const k of Object.keys(s[key]))if(String(+k)!==k||!valid(+k,g))throw Error('格子编号无效');
  for(const [k,e] of Object.entries(s.edits))if(!e||e.terrain!==undefined&&(!Number.isInteger(e.terrain)||e.terrain<0||e.terrain>6)||e.height!==undefined&&(!Number.isInteger(e.height)||e.height< -500||e.height>9000))throw Error('格子属性无效');
  for(const v of Object.values(s.access))if(v!==0&&v!==1)throw Error('通行属性无效');
  // Migration can contain overlapping or unmapped sites. Keep them available
  // for repair in the editor when reopening a saved map.
  for(const site of s.sites)if(!site||(!valid(site.k,g)&&site.k!==-1)||!['city','pass','fort'].includes(site.type)||typeof site.name!=='string'||!site.name.trim())throw Error('城关数据无效');
  return s;
 }
 return {landNames,initial,cell,footprint,reconcileWater,validateSite,bounds,crop,validateSave};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaEditor;

if(typeof document!=='undefined') (() => {
 const E=globalThis.AsiaEditor,g=globalThis.AsiaGrid,$=id=>document.getElementById(id);
 if(!g||!globalThis.AsiaTerrain||!globalThis.AsiaQinchuan){$('status').textContent='主地图数据未加载，请检查脚本文件。';return}
 let t=globalThis.AsiaTerrain,s=E.initial(g,t,globalThis.AsiaQinchuan);
 const canvas=$('map'),ctx=canvas.getContext('2d');
 const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
 const colors=['#a2ae70','#bc995d','#856b58','#5b6472','#638561','#508b9c','#d4b57b'];
 function ink(hex,factor=1){
  const rgb=[1,3,5].map(i=>limit(Math.round(parseInt(hex.slice(i,i+2),16)*factor),0,255));
  const css='#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('');
  const word=new Uint32Array(Uint8Array.from([...rgb,255]).buffer)[0];
  return {css,word};
 }
 const tones=colors.map(c=>Array.from({length:9},(_,i)=>ink(c,1+(i-4)*.045)));
 const dark=ink('#263c36'),open=ink('#789f73'),closed=ink('#a65e51'),wet=ink('#4b9cb4'),
  dry=ink('#899578'),marked=ink('#f8bb55'),unmarked=ink('#62766a');
 const elevation=Array.from({length:65},(_,i)=>{
  const t=i/64,h=110-100*t,l=(58+20*t)/100,sat=.32;
  const a=sat*Math.min(l,1-l);
  const channel=n=>{const k=(n+h/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1))))};
  const hex='#'+[channel(0),channel(8),channel(4)].map(v=>v.toString(16).padStart(2,'0')).join('');
  return ink(hex);
 });
 let shade=new Uint8Array(g.n*g.m);
 function computeShade(){
  shade=new Uint8Array(g.n*g.m);
  for(let k=0;k<shade.length;k++){
   const x=k%g.n,r=Math.floor(k/g.n),z=t.height[k];
   const left=x?t.height[k-1]:z,up=r?t.height[k-g.n]:z;
   shade[k]=limit(4+Math.round((2*z-left-up)/180),0,8);
  }
 }
 const dx=Math.sqrt(3)/2,rx=1/Math.sqrt(3),past=[];
 let scale=1,ox=0,oy=0,w=0,h=0,mode='pan',selected=-1,selectedSite=-1,box=null,drag=null,pinch=null,cache=null,frame=0,profile=0,reviewSet=new Set(),reviewIndex=-1;
 const pointers=new Map();
 const status=msg=>$('status').textContent=msg;
 const center=k=>[(k%g.n)*dx,Math.floor(k/g.n)+(k%g.n&1)*.5];
 const world=(x,y)=>[(x-ox)/scale,(y-oy)/scale];
 const screen=(x,y)=>[x*scale+ox,y*scale+oy];
 function hit(x,y){
  const [a,b]=world(x,y),c0=Math.round(a/dx);let best=-1,d=Infinity;
  for(let c=c0-1;c<=c0+1;c++){
   if(c<0||c>=g.n)continue;
   const r0=Math.round(b-(c&1)*.5);
   for(let r=r0-1;r<=r0+1;r++){
    if(r<0||r>=g.m)continue;
    const dd=(a-c*dx)**2+(b-r-(c&1)*.5)**2;
    if(dd<d){d=dd;best=r*g.n+c}
   }
  }
  return d<=rx*rx&&g.inside(best)?best:-1;
 }
 function color(k){
  if(!g.inside(k))return dark;
  const v=E.cell(s,t,k),layer=$('layer').value;
  if(layer==='height'){
   const z=limit((v.height+200)/6500,0,1);
   return elevation[Math.round(z*64)];
  }
  if(layer==='access')return v.access?open:closed;
  if(layer==='water')return v.water?wet:dry;
  if(layer==='review')return reviewSet.has(k)?marked:unmarked;
  return tones[v.water?5:v.terrain] [shade[k]]||tones[0][4];
 }
 function polygon(x,y){
  ctx.beginPath();
  for(let j=0;j<6;j++){
   const a=j*Math.PI/3,X=x+Math.cos(a)*rx,Y=y+Math.sin(a)*rx;
   if(j)ctx.lineTo(X,Y);else ctx.moveTo(X,Y);
  }
  ctx.closePath();
 }
 function rebuild(){
  cache=null;
  reviewSet=new Set(s.review.map(r=>r.k));
  // Overview is drawn once per change. Detailed hexes are drawn when zoomed in.
  const c=document.createElement('canvas'),f=2;
  c.width=Math.ceil((g.n*dx+2)*f);c.height=Math.ceil((g.m+2)*f);
  const p=c.getContext('2d'),image=p.createImageData(c.width,c.height),pixels=new Uint32Array(image.data.buffer);
  for(let r=0;r<g.m;r++)for(let x=0;x<g.n;x++){
   const k=r*g.n+x,word=color(k).word,left=Math.floor((x*dx+1-dx/2)*f),
    right=Math.floor(((x+1)*dx+1-dx/2)*f),top=(r+(x&1)*.5+.5)*f;
   for(let y=top;y<top+f;y++)pixels.fill(word,y*c.width+left,y*c.width+right);
  }
  p.putImageData(image,0,0);
  cache=c;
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
     if(scale>=8){ctx.strokeStyle='#263c3666';ctx.lineWidth=.6/scale;ctx.stroke()}
    }
   ctx.restore();
  }
  function mark(k,fill,stroke){
   if(k<0||k>=g.n*g.m)return;
   const [x,y]=center(k);ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);
   polygon(x,y);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=2/scale;ctx.stroke();ctx.restore();
  }
  if($('showReview').checked)for(const r of s.review)mark(r.k,'#ffb94588','#ffcf72');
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
    const [x,y]=center(site.k),[a,b]=screen(x,y);
    if(a< -80||a>w+80||b< -20||b>h+20)continue;
    ctx.fillStyle='#f4d19a';ctx.strokeStyle='#4a2d1e';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(a,b,4,0,Math.PI*2);ctx.fill();ctx.stroke();
    if(scale>3){ctx.strokeStyle='#1d3029';ctx.lineWidth=3;place(site.name,a,b)}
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
  if(selected>=0)mark(selected,'#ffe19b55','#ffdf91');
 }
 function request(){if(!frame)frame=requestAnimationFrame(draw)}
 function resize(){
  const rect=canvas.getBoundingClientRect(),d=window.devicePixelRatio||1;
  w=rect.width;h=rect.height;canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);request();
 }
 function fit(){
  scale=Math.max(.01,Math.min((w-18)/(g.n*dx+1),(h-18)/(g.m+1)));
  ox=(w-(g.n-1)*dx*scale)/2;oy=(h-(g.m-.5)*scale)/2;request();
 }
 function zoom(f,x=w/2,y=h/2){
  const next=limit(scale*f,.02,100),ratio=next/scale;
  ox=x-(x-ox)*ratio;oy=y-(y-oy)*ratio;scale=next;request();
 }
 function snapshot(){past.push(JSON.stringify(s));if(past.length>20)past.shift();$('undo').disabled=false}
 function changed(message){cache=null;reviewSet=new Set(s.review.map(r=>r.k));refresh();request();status(message)}
 function refresh(){
  $('credits').textContent=s.credits||t.credits||'';
  $('siteList').replaceChildren(new Option('选择城关',''));
  s.sites.forEach((site,i)=>$('siteList').add(new Option(site.name,i)));
  if(selectedSite>=0&&selectedSite<s.sites.length)$('siteList').value=String(selectedSite);
  const rename=$('renameSite'),previous=rename.value;
  rename.replaceChildren(new Option('选择城关',''));
  s.sites.forEach((site,i)=>rename.add(new Option(site.name,i)));
  if(previous!==''&&+previous<s.sites.length)rename.value=previous;
  for(const id of ['profile','cropProfile']){
   const old=$(id).value;
   $(id).replaceChildren();s.profiles.forEach((p,i)=>$(id).add(new Option(p.name,i)));
   if(+old<s.profiles.length)$(id).value=old||'0';
  }
  profile=+$('profile').value;showProfile();showCell();
  $('undo').disabled=!past.length;
 }
 function showCell(){
  if(selected<0){$('cell').textContent='点击地图查看格子。';return}
  const v=E.cell(s,t,selected),ll=g.lonLat(selected),r=s.review.find(r=>r.k===selected);
  $('cell').textContent='格 '+selected+' · '+ll.map(x=>x.toFixed(3)).join(' / ')+' · '+E.landNames[v.terrain]+' · '+v.height+' 米 · '+(v.access?'可通行':'不可通行')+(v.water?' · '+v.water:'')+(r?' · '+r.reason:'');
  $('position').textContent='格 '+selected+' · '+ll.map(x=>x.toFixed(2)).join(' / ');
 }
 function select(k){if(k<0)return;selected=k;showCell();request()}
 function showProfile(){
  const p=s.profiles[profile];if(!p)return;
  $('profileName').value=p.name;$('profileData').value=JSON.stringify(p.data,null,2);
  $('dynastyName').value='';$('renameSite').value='';
 }
 function setBox(a,b){
  box=E.bounds(a,b,g);
  $('bounds').textContent='列 '+(box.left+1)+'–'+(box.right+1)+' · 行 '+(box.top+1)+'–'+(box.bottom+1)+' · '+(box.right-box.left+1)+' × '+(box.bottom-box.top+1);
 }
 function locate(k){
  select(k);scale=Math.max(scale,14);const [x,y]=center(k);
  ox=w/2-x*scale;oy=h/2-y*scale;request();
 }
 function pointer(e){const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
 function gesture(){
  const [a,b]=[...pointers.values()];
  return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,d:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))};
 }
 canvas.onpointerdown=e=>{
  const [x,y]=pointer(e),k=hit(x,y);
  pointers.set(e.pointerId,[x,y]);canvas.setPointerCapture(e.pointerId);
  if(pointers.size>1){drag=null;pinch=gesture();return}
  drag={id:e.pointerId,x,y,ox,oy,k,moved:false};
  if(mode==='crop'&&k>=0){setBox(k,k);request()}
 };
 canvas.onpointermove=e=>{
  if(pointers.has(e.pointerId))pointers.set(e.pointerId,pointer(e));
  if(pinch&&pointers.size>=2){
   const next=gesture();zoom(next.d/pinch.d,pinch.x,pinch.y);
   ox+=next.x-pinch.x;oy+=next.y-pinch.y;pinch=next;request();return;
  }
  if(!drag||drag.id!==e.pointerId)return;
  const [x,y]=pointer(e);
  if(Math.hypot(x-drag.x,y-drag.y)>3)drag.moved=true;
  if(mode==='pan'&&drag.moved){ox=drag.ox+x-drag.x;oy=drag.oy+y-drag.y;request()}
  if(mode==='crop'&&drag.k>=0){const k=hit(x,y);if(k>=0){setBox(drag.k,k);request()}}
 };
 canvas.onpointerup=e=>{
  pointers.delete(e.pointerId);
  if(pinch){if(pointers.size<2)pinch=null;return}
  if(!drag||drag.id!==e.pointerId)return;
  if(!drag.moved&&mode!=='crop')select(drag.k);
  drag=null;
 };
 canvas.onpointercancel=e=>{pointers.delete(e.pointerId);drag=null;pinch=null};
 canvas.addEventListener('wheel',e=>{e.preventDefault();const [x,y]=pointer(e);zoom(Math.exp(-e.deltaY*.0015),x,y)},{passive:false});
 $('plus').onclick=()=>zoom(1.5);$('minus').onclick=()=>zoom(1/1.5);$('fit').onclick=fit;
 $('qin').onclick=()=>{
  const keys=(globalThis.AsiaQinchuan.lookup||[]).filter(k=>k>=0&&k<g.n*g.m);
  if(!keys.length)return status('没有秦川定位数据。');
  let l=Infinity,r=-Infinity,top=Infinity,bot=-Infinity;
  for(const k of keys){const [x,y]=center(k);l=Math.min(l,x);r=Math.max(r,x);top=Math.min(top,y);bot=Math.max(bot,y)}
  scale=Math.min((w-30)/Math.max(1,r-l+2),(h-30)/Math.max(1,bot-top+2));
  ox=w/2-(l+r)/2*scale;oy=h/2-(top+bot)/2*scale;request();status('已定位秦川。');
 };
 $('modes').onclick=e=>{
  const b=e.target.closest('[data-mode]');if(!b)return;
  mode=b.dataset.mode;for(const el of $('modes').children)el.classList.toggle('active',el===b);
  canvas.style.cursor=mode==='pan'?'grab':'crosshair';
 };
 E.landNames.forEach((v,i)=>$('terrain').add(new Option(v,i)));
 $('apply').onclick=()=>{
  if(selected<0)return status('请先选择格子。');
  const z=$('height').value,terrain=$('terrain').value,access=$('access').value,water=$('water').value;
  if(z!==''&&(!Number.isInteger(+z)||+z< -500||+z>9000))return status('海拔须为 -500 至 9000 的整数。');
  if(water!==''&&s.sites.filter(x=>x.k>=0).some(x=>E.footprint(x,g).includes(selected)))return status('城关占地内请先移除或移动城关。');
  snapshot();const k=selected,e={...(s.edits[k]||{})};
  if(z!=='')e.height=+z;if(terrain!=='')e.terrain=+terrain;s.edits[k]=e;
  if(access==='auto')delete s.access[k];else if(access!=='')s.access[k]=+access;
  if(water==='remove'){delete s.waters[k];if(E.cell(s,t,k).terrain===5){e.terrain=0;s.edits[k]=e}}
  if(water==='set')s.waters[k]=$('waterName').value.trim()||'水域';
  changed('格子已更新。');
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
 $('undo').onclick=()=>{if(!past.length)return;s=JSON.parse(past.pop());changed('已撤销。')};
 const legend={terrain:'平原 · 丘陵 · 山地 · 险峰 · 林地 · 水域 · 沙漠',height:'由绿到褐表示海拔升高',access:'绿色可通行，红色不可通行',water:'蓝色表示水域',review:'黄色表示待检查'};
 function layer(){
  cache=null;reviewSet=new Set(s.review.map(r=>r.k));
  const value=$('layer').value,el=$('legend');el.replaceChildren();
  if(value==='terrain'){
   E.landNames.forEach((name,i)=>{
    const item=document.createElement('span'),chip=document.createElement('i');
    chip.style.background=colors[i];item.append(chip,name);el.append(item);
   });
  }else el.textContent=legend[value];
  request();
 }
 $('layer').onchange=layer;$('showSites').onchange=request;$('showReview').onchange=request;
 $('siteList').onchange=()=>{
  if($('siteList').value===''){selectedSite=-1;return}
  selectedSite=+$('siteList').value;const site=s.sites[selectedSite];if(site.k>=0)locate(site.k);
  $('siteName').value=site.name;$('siteType').value=site.type;
 };
 $('siteSave').onclick=()=>{
  if(selected<0)return status('请先选择格子。');
  const index=selectedSite>=0?selectedSite:s.sites.findIndex(x=>x.k===selected);
  const old=s.sites[index],site={...old,k:selected,name:$('siteName').value.trim(),type:$('siteType').value};
  try{E.validateSite(site,{sites:s.sites.filter((_,i)=>i!==index)},g)}catch(e){return status(e.message)}
  snapshot();if(old)s.sites[index]=site;else s.sites.push(site);
  E.reconcileWater(s,g);selectedSite=-1;changed('城关已保存。');
 };
 $('siteDelete').onclick=()=>{
  const i=selectedSite>=0?selectedSite:s.sites.findIndex(x=>x.k===selected);if(i<0)return status('请选择城关中心格。');
  snapshot();s.sites.splice(i,1);E.reconcileWater(s,g);selectedSite=-1;changed('城关已删除。');
 };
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
 $('clearCrop').onclick=()=>{box=null;$('bounds').textContent='选择裁切后，在地图拖出范围。';request()};
 function download(name,body,type){
  const url=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 $('save').onclick=()=>{
  const file={...s,base:{height:Array.from(t.height),terrain:Array.from(t.terrain)}};
  download('东亚主地图.asia',JSON.stringify(file),'application/json');status('已下载主图和配置。');
 };
 $('open').onclick=()=>$('file').click();
 $('file').onchange=async()=>{
  const file=$('file').files[0];$('file').value='';if(!file)return;
  try{
   const raw=JSON.parse(await file.text()),base=raw.base;
   if(!base||!Array.isArray(base.height)||!Array.isArray(base.terrain)||base.height.length!==g.n*g.m||base.terrain.length!==g.n*g.m||
    base.height.some(v=>!Number.isInteger(v)||v< -500||v>9000)||base.terrain.some(v=>!Number.isInteger(v)||v<0||v>6))throw Error('底图数据无效');
   E.validateSave(raw,g);
   delete raw.base;t={height:Int16Array.from(base.height),terrain:Uint8Array.from(base.terrain),credits:raw.credits};s=raw;computeShade();
   past.length=0;selected=-1;box=null;changed('已打开 '+file.name);fit();
  }catch(e){status('打开失败 · '+e.message)}
 };
 $('export').onclick=()=>{
  if(!box)return status('请先拖出裁切范围。');
  try{
   const name=$('cropName').value.trim()||'新战役',data=E.crop(s,t,g,box,name,+$('cropProfile').value);
   download(name.replace(/[\\/:*?"<>|]/g,'_')+'.js','const battleMap='+JSON.stringify(data)+';\n','text/javascript');
   status('已导出战役'+(data.omitted.length?' · 边缘城关未导出：'+data.omitted.join('、'):''));
  }catch(e){status('导出失败 · '+e.message)}
 };
 computeShade();refresh();layer();resize();fit();new ResizeObserver(()=>{const oldW=w,oldH=h;resize();if(oldW!==w||oldH!==h)fit()}).observe(canvas);
 status('主图已载入。浏览时拖动平移，滚轮缩放。');
})();
