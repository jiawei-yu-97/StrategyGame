'use strict';
// Geometry is measured in grid units. Store the historical point separately from
// the snapped city wall, whose vertical edges must fall on column boundaries.
window.Atlas=(()=>{
 const colors=[[86,122,86],[131,148,93],[165,166,107],[207,182,115],[194,169,116],
  [170,151,125],[230,226,206],[75,146,153],[118,157,129],[151,156,117]];
 const stone=[[172,173,117],[144,145,110],[126,132,115],[148,136,115],[211,200,170]];
 const labels=[];
 function terrain(d,i,z,code,shade){
  const cover=colors[code===100?9:code/10-1]||colors[2];
  const high=Math.min(3.99,z/1100),low=Math.floor(high),t=high-low;
  const ridges=Terrain.slope(i);
  const blend=Math.min(.88,.22+ridges/62+z/11000);
  const x=i%W,y=(i-x)/W;
  const grain=(Math.imul(i^i>>>11,1597334677)>>>26)/1100;
  const light=shade?1+clamp((2*z-elev(i-(x?1:0))-elev(i-(y?W:0)))/360,-.48,.48):1;
  for(let c=0;c<3;c++){
   const bed=stone[low][c]*(1-t)+stone[low+1][c]*t;
   d[4*i+c]=((1-blend)*cover[c]+blend*bed)*(light+grain-.03);
  }
  d[4*i+3]=255;
 }
 function footprint(s,g){
  const a=[];
  const x0=s.x-(s.type==='city'?1:.5),y0=s.y-(s.type==='city'?1:.5);
  const size=s.type==='city'?2:1;
  if(!Number.isInteger(x0)||!Number.isInteger(y0*2)||x0<0||x0+size>g.n)throw Error('城关列超出范围');
  for(let x=x0;x<x0+size;x++){
   const start=y0-(x&1)/2;
   if(start<0||start+size>g.m||size===1&&!Number.isInteger(start))throw Error('城关行超出范围');
   for(let j=Math.floor(start);j<start+size;j++){
    a.push([j*g.n+x,Math.min(j+1,start+size)-Math.max(start,j)]);
   }
  }
  return a;
 }
 function sites(g,list=[]){
  if(!Array.isArray(list)||list.length>500)throw Error('城关列表错误');
  g.sites=[];g.occupied=new Map();
  for(const s of list){
   if(!Number.isFinite(s.x)||!Number.isFinite(s.y)||!['city','pass'].includes(s.type)||typeof s.name!=='string'||!s.name||s.name.length>30||
      !Number.isFinite(s.lon)||!Number.isFinite(s.lat)||typeof s.note!=='string'||s.note.length>400)throw Error('城关数据错误');
   const parts=footprint(s,g);
   for(const [k,share] of parts){
    if(g.occupied.has(k))throw Error('城关占地重叠');
    g.occupied.set(k,{site:s,share});
   }
   g.sites.push(s);
  }
 }
 function locate(g){
  const el=$('siteList');
  el.replaceChildren(new Option('定位城池与关隘…',''));
  el.hidden=!g.sites.length;
  g.sites.forEach((s,i)=>el.add(new Option(s.name+(s.modern?' · '+s.modern:''),i)));
  el.onchange=()=>{
   if(el.value==='')return;
   const s=g.sites[+el.value];el.value='';
   const x=g.bounds[0]+s.x*g.dx,y=g.bounds[1]+s.y*g.dy;
   scale=Math.max(scale,Math.min(vw/(g.dx*9*aspect),vh/(g.dy*7)));
   ox=vw/2-x*aspect*scale;oy=vh/2-y*scale;
   selection=hit(x,y);choose('pan');msg(s.name+' · '+s.note);
  };
 }
 function describe(k){
  const item=grid.occupied.get(k);
  if(!item)return '';
  const {site:s,share}=item;
  return '\n'+s.name+' · '+(s.type==='city'?'城池':'关隘')+' · 占'+(share===1?'整格':'半格')+
    '\n参考点 '+s.lon.toFixed(3)+'°E '+s.lat.toFixed(3)+'°N\n'+s.note;
 }
 function architecture(city){
  // Paint an original walled settlement or gate tower, in a 100-unit square.
  const fill=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
  const roof=(x,y,w,h)=>{
   fill('#402e22',x-w*.39,y-h*.25,w*.78,h*.86);
   fill('#c08d55',x-w*.31,y,w*.62,h*.46);
   fill('#513626',x-w*.12,y,w*.24,h*.61);
   ctx.beginPath();ctx.moveTo(x-w/2,y);
   ctx.quadraticCurveTo(x-w*.29,y+h*.12,x-w*.19,y-h*.74);
   ctx.lineTo(x+w*.19,y-h*.74);ctx.quadraticCurveTo(x+w*.29,y+h*.12,x+w/2,y);
   ctx.lineTo(x,y+h*.2);ctx.closePath();ctx.fillStyle='#203c42';ctx.fill();
   fill('#edcb84',x-w*.23,y-h*.83,w*.46,h*.15);
   fill('#688078',x-w*.25,y-h*.38,w*.5,h*.13);
  };
  if(!city){
   fill('#272e2bdd',-50,-19,100,47);
   fill('#caa265',-50,-23,100,34);
   for(let x=-49;x<50;x+=11)fill('#e3be79',x,-28,7,7);
   fill('#695337',-26,-10,52,40);
   fill('#25312f',-12,4,24,26);
   roof(0,-9,88,34);
   return;
  }
  fill('#1e2d29aa',-48,-45,98,96);
  fill('#534833',-49,-49,98,96);
  fill('#e4c17f',-46,-47,92,89);
  fill('#907750',-42,-43,84,80);
  fill('#b69a67',-4,-42,8,79);fill('#c6ac75',-42,-2,84,6);
  if(city)for(const i of [-29,-14,14,29])for(const j of [-29,-15,14,26])roof(i,j,14,7);
  fill('#514732',-49,38,98,10);
  for(let t=-45;t<46;t+=7){
   fill('#efd497',t,36,4,5);fill('#efd497',t,-49,4,4);
   fill('#d1b574',-48,t,4,4);fill('#d1b574',44,t,4,4);
  }
  for(const x of [-39,39])for(const y of [-39,36])roof(x,y,21,10);
  roof(0,1,city?45:78,city?19:36);roof(0,city?-10:-18,city?32:56,city?13:24);
  roof(0,36,31,13);fill('#2c2821',-5,40,10,8);
 }
 function siteLayer(game){
  labels.length=0;
  const w=grid.dx*aspect*scale,h=grid.dy*scale;
  for(const s of grid.sites){
   const x=X(grid.bounds[0])+s.x*w,y=Y(grid.bounds[1])+s.y*h;
   const city=s.type==='city',size=city?2:1;
   if(x<-w||x>vw+w||y<-h||y>vh+h)continue;
   ctx.save();ctx.translate(x,y);ctx.scale(w*size/100,h*size/100);
   if(game)architecture(city);
   else{
    ctx.fillStyle=city?'#642d25aa':'#312d20bc';ctx.fillRect(-50,-50,100,100);
    ctx.lineWidth=1.8*100/(w*size);ctx.strokeStyle='#f4d598';ctx.strokeRect(-50,-50,100,100);
   }
   ctx.restore();
   if(!game){
    const ax=X((s.lon-103)*360),ay=Y((35-s.lat)*360);
    ctx.beginPath();ctx.arc(ax,ay,3.5,0,Math.PI*2);ctx.fillStyle='#fff0bd';ctx.fill();
    ctx.strokeStyle='#593e20';ctx.lineWidth=1.5;ctx.stroke();
   }
   if(!$('labels').checked)continue;
   ctx.font=(city?'bold 15px':'12px')+' serif';
   const bw=ctx.measureText(s.name).width+14,bh=city?22:18;
   const lx=clamp(x-bw/2,2,Math.max(2,vw-bw-2)),ly=y-size*h/2-3-bh;
   const slots=[ly,y+size*h/2+3];
   const top=slots.find(v=>v>1&&v+bh<vh&&!labels.some(b=>lx<b.x+b.w&&lx+bw>b.x&&v<b.y+b.h&&v+bh>b.y));
   if(top===undefined)continue;
   labels.push({x:lx,y:top,w:bw,h:bh,s});
   ctx.fillStyle=city?'#172e2df5':'#473a28ed';ctx.fillRect(lx,top,bw,bh);
   ctx.strokeStyle=city?'#edcc89':'#bc9660';ctx.lineWidth=1;ctx.strokeRect(lx,top,bw,bh);
   ctx.fillStyle=city?'#ffe5ae':'#fff2d4';ctx.fillText(s.name,lx+7,top+bh-5);
  }
 }
 function gameWater(){
  // Follow the source meanders. Logical water cells control local weight and
  // hand edits without replacing a river by an angular series of grid edges.
  const weight=clamp(Math.min(grid.dx*scale*aspect,grid.dy*scale),5,75);
  const thin=new Path2D(),large=new Path2D(),wide=new Path2D();
  const level=+$('rivers').value;
  const band=new Set(),patches=new Path2D();
  for(const key of Object.keys(grid.waters)){
   const k=+key,name=grid.waters[k];
   if(name==='手绘'){
    const [u,v]=origin(k);
    patches.moveTo(X(u+grid.dx/2)+weight*.48,Y(v+grid.dy/2));
    patches.arc(X(u+grid.dx/2),Y(v+grid.dy/2),weight*.48,0,2*Math.PI);
   }
   if(neighbors(k).some(([j])=>grid.waters[j]==='手绘'||grid.waters[j]===name&&!grid.rivers.get(j)?.has(name)))band.add(k);
  }
  for(const [tier,name,p] of window.RIVERS){
   const major=Routes.mainName(name,p);
   if(tier>level&&tier!==1&&major!=='岷江')continue;
   let active;
   for(let i=2;i<p.length;i+=2){
    const k=hit(p[i],p[i+1]),stored=grid.waters[k];
    const group=stored&&major===stored?(band.has(k)?wide:large):tier<=level?thin:null;
    if(group){
     if(group!==active)group.moveTo(X(p[i-2]),Y(p[i-1]));
     group.lineTo(X(p[i]),Y(p[i+1]));
    }
    active=group;
   }
  }
  ctx.save();ctx.lineJoin=ctx.lineCap='round';
  ctx.fillStyle='#428999';ctx.fill(patches);
  for(const [path,width] of [[thin,clamp(weight*.065,.85,2.4)],[large,weight*.34],[wide,weight*.64]]){
   for(const [color,factor] of [['#294d4b',1.25],['#c5cba1',1.1],['#357989',1],['#62afad',.62],['#a4d2be',.18]]){
    ctx.lineWidth=width*factor;ctx.strokeStyle=color;ctx.stroke(path);
   }
  }
  ctx.restore();
 }
 return {terrain,sites,locate,describe,footprint,siteLayer,gameWater};
})();
