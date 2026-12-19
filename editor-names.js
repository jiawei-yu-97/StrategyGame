'use strict';
window.MapNames=(()=>{
 let active=-1,adding=false,boxes=[],ghost=null;
 const el=id=>document.getElementById(id);
 function validate(list=[]){
  if(!Array.isArray(list)||list.length>1000||list.some(p=>!p||typeof p.text!=='string'||!p.text.trim()||p.text.length>30||!Number.isFinite(p.lon)||!Number.isFinite(p.lat)||p.lon<103||p.lon>109.8||p.lat<29||p.lat>35))throw Error('地名示意数据错误');
  return list;
 }
 function refresh(i=-1){
  active=i;adding=false;ghost=null;
  const select=el('nameList');
  select.replaceChildren(new Option('定位地名示意…',''));
  grid.mapNames.forEach((p,j)=>select.add(new Option(p.text,j)));
  select.value=i<0?'':String(i);
  el('nameText').value=grid.mapNames[i]?.text||'';
  el('renameName').disabled=el('removeName').disabled=i<0;
  el('placeName').textContent='添加';
 }
 function change(list,i){
  const old=grid.mapNames;
  grid.mapNames=list;record([['mapNames',0,old,list]]);refresh(i);update();
 }
 function input(){
  const text=el('nameText').value.trim();
  if(!text){el('nameText').focus();msg('请先填写地名')}
  return text;
 }
 function init(){
  el('showNames').onchange=()=>{if(!el('showNames').checked)refresh();draw()};
  el('nameList').onchange=e=>{
   const i=e.target.value===''?-1:+e.target.value;
   refresh(i);
   if(i>=0){
    const p=grid.mapNames[i];el('showNames').checked=true;
    scale=Math.max(scale,Math.min(vw/(grid.dx*16*aspect),vh/(grid.dy*12)));
    ox=vw/2-(p.lon-103)*360*scale*aspect;oy=vh/2-(35-p.lat)*360*scale;
   }
   draw();
  };
  el('placeName').onclick=()=>{
   if(adding){refresh();draw();return}
   if(!input())return;
   if(grid.mapNames.length>=1000)return msg('最多添加 1000 个地名');
   adding=true;el('showNames').checked=true;el('placeName').textContent='取消';
   el('renameName').disabled=el('removeName').disabled=true;
   msg('点击地图放置地名，Esc 取消');draw();
  };
  el('renameName').onclick=()=>{
   const text=input();if(!text||active<0)return;
   change(grid.mapNames.map((p,i)=>i===active?{...p,text}:p),active);
  };
  el('removeName').onclick=()=>change(grid.mapNames.filter((_,i)=>i!==active),-1);
  document.addEventListener('keydown',e=>{if(mode==='names'&&e.key==='Escape'){refresh();draw()}});
  document.fonts.load('18px MapBrush').then(()=>draw()).catch(()=>msg('地名字体未能载入'));
 }
 function drawNames(){
  boxes=[];
  if(!el('showNames').checked)return;
  const editing=mode==='names',size=clamp(13+scale*4,15,23);
  ctx.save();ctx.font=size+'px MapBrush,serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  const reserved=Atlas.labelBoxes().slice();
  for(const s of grid.sites){
   const w=grid.dx*aspect*scale*(s.type==='city'?2:1),h=grid.dy*scale*(s.type==='city'?2:1);
   reserved.push({x:X(grid.bounds[0]+s.x*grid.dx)-w/2,y:Y(grid.bounds[1]+s.y*grid.dy)-h/2,w,h});
  }
  function paint(p,i,focus){
   const x=X((p.lon-103)*360),y=Y((35-p.lat)*360),w=ctx.measureText(p.text).width+10,h=size+7;
   if(x<-w/2||x>vw+w/2||y<-h/2||y>vh+h/2)return;
   const b={x:x-w/2,y:y-h/2,w,h,i};
   if(!focus&&reserved.some(r=>b.x<r.x+r.w&&b.x+w>r.x&&b.y<r.y+r.h&&b.y+h>r.y))return;
   if(focus){ctx.fillStyle='#18312df2';ctx.fillRect(b.x,b.y,w,h);ctx.strokeStyle='#ffd780';ctx.lineWidth=1;ctx.strokeRect(b.x,b.y,w,h)}
   ctx.lineWidth=3.5;ctx.strokeStyle='#16261ef5';ctx.fillStyle='#ffedbe';
   ctx.strokeText(p.text,x,y);ctx.fillText(p.text,x,y);
   boxes.push(b);reserved.push(b);
  }
  grid.mapNames.forEach((p,i)=>{if(!editing||active!==i)paint(p,i,false)});
  if(editing&&active>=0)paint(ghost||grid.mapNames[active],active,true);
  ctx.restore();
 }
 function start([x,y]){
  if(adding)return -1;
  return boxes.slice().reverse().find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)?.i??-1;
 }
 function move(d,dx,dy){
  const p=grid.mapNames[d.label];active=d.label;
  ghost={text:p.text,lon:clamp(p.lon+dx/(scale*aspect*360),103,109.8),lat:clamp(p.lat-dy/(scale*360),29,35)};
  draw();
 }
 function finish(d,x,y,cancel){
  if(cancel){refresh();draw();return}
  if(d.label>=0&&ghost){
   change(grid.mapNames.map((p,i)=>i===d.label?ghost:p),d.label);
  }else if(!d.moved&&adding){
   if(x<0||x>W||y<0||y>H)return msg('请点击底图范围内的位置');
   const text=input();if(text)change([...grid.mapNames,{text,lon:103+x/360,lat:35-y/360}],grid.mapNames.length);
  }else if(!d.moved)refresh(d.label);
  draw();
 }
 return {init,validate,refresh,draw:drawNames,start,move,finish};
})();
