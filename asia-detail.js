'use strict';
// East Asia overlay. Projection helpers retain pixel-edge coordinates
// in the Qin–Shu raster, whose northwest corner is 103 E, 35 N.
globalThis.AsiaDetail=(()=>{
 const W=2448,H=2160,rad=Math.PI/180;
 const coverColors={10:[50,113,84],20:[132,153,88],30:[175,190,114],
  40:[227,196,122],50:[192,135,118],60:[180,166,151],70:[255,255,255],
  80:[64,141,193],90:[82,174,162],95:[42,128,115],100:[144,133,83]};
 const stops=[[0,118,157,132],[500,165,183,120],[1000,209,187,128],
  [2000,181,134,96],[3500,136,104,89],[5500,239,238,229]];
 const slopeColors=[[134,191,154],[213,206,133],[221,136,74],[185,72,57]];
 function pixel(lon,lat){return [(lon-103)*360,(35-lat)*360]}
 function screenPixel(x,y,g,ox,oy,scale,dx){
  const px=g.origin[0]+(x-ox)/scale/dx*g.dx;
  const py=g.origin[1]-(y-oy)/scale*g.dy;
  return pixel(...g.unproject(px,py));
 }
 function heightColor(z){
  let i=1;while(i<stops.length-1&&z>stops[i][0])i++;
  const a=stops[i-1],b=stops[i],t=Math.max(0,Math.min(1,(z-a[0])/(b[0]-a[0])));
  return [1,2,3].map(k=>a[k]+(b[k]-a[k])*t);
 }
 function sampleRaster(p,x,y,layer,shade,contour,width,height,padded,offset=0,latitude=32){
  x=Math.floor(x);y=Math.floor(y);
  if(x<0||y<0||x>=width||y>=height)return null;
  const stride=width+(padded?2:0);
  const i=4*((y+(padded?1:0))*stride+x+(padded?1:0)),l=(x||padded)?i-4:i,u=(y||padded)?i-4*stride:i;
  const z=p[i]*256+p[i+1]-offset,zl=p[l]*256+p[l+1]-offset,zu=p[u]*256+p[u+1]-offset;
  const r=(x+1<width||padded)?i+4:i,d=(y+1<height||padded)?i+4*stride:i;
  const zr=p[r]*256+p[r+1]-offset,zd=p[d]*256+p[d+1]-offset;
  const angle=layer==='slope'?Math.atan(Math.hypot(
   (zr-zl)/((r===i||l===i?1:2)*111200/360*Math.cos(latitude*rad)),
   (zd-zu)/((d===i||u===i?1:2)*111200/360)))/rad:0;
  const color=layer==='surface'?(coverColors[p[i+2]]||[128,128,128]):
   layer==='slope'?slopeColors[angle<5?0:angle<15?1:angle<25?2:3]:heightColor(z);
  let v=shade?1+Math.max(-.43,Math.min(.35,(2*z-zl-zu)/460)):1;
  if(contour&&(Math.floor(z/contour)!==Math.floor(zl/contour)||
   Math.floor(z/contour)!==Math.floor(zu/contour)))v*=.53;
  return color.map(c=>Math.max(0,Math.min(255,c*v)));
 }
 function sample(p,x,y,layer,shade,contour){return sampleRaster(p,x,y,layer,shade,contour,W,H,false,0,35-(Math.floor(y)+.5)/360)}
 function tilePoint(lon,lat){
  if(lon<60||lon>145||lat>57||lat<10)return null;
  const gx=(lon-60)*360,gy=(57-lat)*360;
  const tx=Math.floor(gx/720),ty=Math.floor(gy/720);
  return [tx,ty,gx-tx*720,gy-ty*720];
 }
 const tiles=new Map(),tileFailures=new Set(),tileLoading=new Set(),MAX_TILES=32;
 const callbacks=new Map();
 let loading=false,failed=false,pixels=null,cache=null,pending='',generation=0,revision=0;
 function loadTile(tx,ty,request){
  const key=tx+'_'+ty;
  if(tiles.has(key)||tileFailures.has(key)||tileLoading.has(key))return;
  tileLoading.add(key);
  const script=document.createElement('script');
  callbacks.set(key,request);
  script.onerror=()=>{script.remove();callbacks.delete(key);tileLoading.delete(key);tileFailures.add(key);request()};
  script.onload=()=>{script.remove();if(callbacks.has(key)){callbacks.delete(key);tileLoading.delete(key);tileFailures.add(key);request()}};
  script.src=new URL('maps/asia-tiles/'+key+'.js',document.baseURI).href;
  document.head.append(script);
 }
 function tile(tx,ty,base64){
  const key=tx+'_'+ty,request=callbacks.get(key);
  if(!request)return;
  callbacks.delete(key);
  const image=new Image();
  image.onload=()=>{
   try{
    if(image.width!==722||image.height!==722)throw Error('Tile size mismatch');
    const canvas=document.createElement('canvas');canvas.width=722;canvas.height=722;
    const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0);
    tiles.set(key,c.getImageData(0,0,722,722).data);
    while(tiles.size>MAX_TILES)tiles.delete(tiles.keys().next().value);
    revision++;cache=null;pending='';generation++;request();
   }catch(e){tileFailures.add(key);request()}
   tileLoading.delete(key);
  };
  image.onerror=()=>{tileLoading.delete(key);tileFailures.add(key);request()};
  image.src='data:image/webp;base64,'+base64;
 }
 function tileSample(lon,lat,layer,shade,contour){
  const point=tilePoint(lon,lat);if(!point)return null;
  const [tx,ty,x,y]=point,key=tx+'_'+ty,p=tiles.get(key);
  if(!p)return null;
  return sampleRaster(p,x,y,layer,shade,contour,720,720,true,1024,57-(720*ty+Math.floor(y)+.5)/360);
 }
 function load(request){
  if(loading||failed||pixels)return;
  loading=true;
  (async()=>{
   if(!globalThis.QINSHU){
    await new Promise((resolve,reject)=>{
     const script=document.createElement('script');
     script.src=new URL('qinshu.js',document.baseURI).href;
     script.onload=resolve;script.onerror=reject;document.head.append(script);
    });
   }
   const image=new Image();image.src='data:image/png;base64,'+globalThis.QINSHU.png;
   await image.decode();
   if(image.width!==W||image.height!==H)throw Error('Raster size mismatch');
   const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
   pixels=ctx.getImageData(0,0,W,H).data;
   request();
  })().catch(()=>{failed=true}).finally(()=>{loading=false});
 }
 function draw(o){
  const {ctx,g,ox,oy,scale,dx,w,h,layer,shade,contour,request}=o;
  const active=['height','surface','slope'].includes(layer);
  const hint=document.getElementById('detailHint');
  if(hint)hint.hidden=!active;
  if(scale<3||!active||!w||!h){
   if(pending){generation++;pending=''}
   if(active&&hint)hint.textContent='放大地图可查看约 300 米精细底图。';
   return false;
  }
  // Latitude peaks at the central meridian in this conic projection.
  const mid=Math.max(0,Math.min(w,ox-g.origin[0]/g.dx*dx*scale));
  const view=[[0,0],[w,0],[0,h],[w,h],[mid,0]].map(([x,y])=>screenPixel(x,y,g,ox,oy,scale,dx));
  const minX=Math.floor((Math.min(...view.map(p=>p[0]))/360+103-60)/2);
  const maxX=Math.floor((Math.max(...view.map(p=>p[0]))/360+103-60)/2);
  const minY=Math.floor((57-(35-Math.min(...view.map(p=>p[1]))/360))/2);
  const maxY=Math.floor((57-(35-Math.max(...view.map(p=>p[1]))/360))/2);
  const tileCount=Math.max(0,Math.min(42,maxX)-Math.max(0,minX)+1)*Math.max(0,Math.min(23,maxY)-Math.max(0,minY)+1);
  const allowTiles=tileCount<=MAX_TILES;
  let missing=0,waiting=0;
  if(allowTiles)for(let ty=Math.max(0,minY);ty<=Math.min(23,maxY);ty++)
   for(let tx=Math.max(0,minX);tx<=Math.min(42,maxX);tx++){
    const k=tx+'_'+ty,p=tiles.get(k);if(p){tiles.delete(k);tiles.set(k,p)}
    else if(tileFailures.has(k))missing++;
    else if(60+tx*2<=145&&57-ty*2>=10){loadTile(tx,ty,request);waiting++}
   }
  if(hint)hint.textContent=!allowTiles?'继续放大可查看全图各地的精细底图。':
   waiting?'正在加载精细底图…':missing?'部分分块加载失败，缺失处显示格网概览。':
   '约 300 米底图 · 格子属性仍显示原格网统计。';
  // Load the original raster when its footprint intersects the view.
  const corners=[[103,35],[109.8,35],[103,29],[109.8,29]].map(p=>{
   const [x,y]=g.project(...p);
   return [ox+(x-g.origin[0])/g.dx*dx*scale,oy+(g.origin[1]-y)/g.dy*scale];
  });
  if(Math.max(...corners.map(p=>p[0]))>=0&&Math.min(...corners.map(p=>p[0]))<=w&&
   Math.max(...corners.map(p=>p[1]))>=0&&Math.min(...corners.map(p=>p[1]))<=h&&!pixels)load(request);
  const key=[ox,oy,scale,dx,w,h,layer,shade,contour,revision,!!pixels].join('|');
  if(cache?.key===key){ctx.drawImage(cache.canvas,0,0,w,h);return true}
  // Reproject the last completed view while the new view is being sampled.
  // This keeps the selected detail layer visible throughout a drag.
  if(cache&&cache.layer===layer&&cache.shade===shade&&cache.contour===contour){
   const ratio=scale/cache.scale;
   ctx.drawImage(cache.canvas,ox-cache.ox*ratio,oy-cache.oy*ratio,cache.w*ratio,cache.h*ratio);
  }
  if(pending===key)return false;
  pending=key;const id=++generation;
  const canvas=document.createElement('canvas'),factor=Math.min(1,Math.sqrt(500000/(w*h)));
  canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(h*factor));
  const c=canvas.getContext('2d'),image=c.createImageData(canvas.width,canvas.height);
  let row=0;
  function render(){
   if(id!==generation)return;
   const end=Math.min(canvas.height,row+12);
   for(;row<end;row++)for(let col=0;col<canvas.width;col++){
    const [x,y]=screenPixel((col+.5)*w/canvas.width,(row+.5)*h/canvas.height,g,ox,oy,scale,dx);
    const lon=103+x/360,lat=35-y/360;
    const color=(pixels&&sample(pixels,x,y,layer,shade,contour))||
     (allowTiles&&tileSample(lon,lat,layer,shade,contour));
    if(color){const i=4*(row*canvas.width+col);image.data.set(color,i);image.data[i+3]=255}
   }
   if(row<canvas.height)setTimeout(render,0);
   else{c.putImageData(image,0,0);cache={key,canvas,ox,oy,scale,w,h,layer,shade,contour};pending='';request()}
  }
  setTimeout(render,0);return false;
 }
 return {draw,pixel,screenPixel,sample,tilePoint,sampleRaster,tile};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaDetail;
