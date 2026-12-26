'use strict';
// Optional regional raster overlay. All coordinates are pixel-edge coordinates
// in the Qin–Shu raster, whose northwest corner is 103 E, 35 N.
globalThis.AsiaDetail=(()=>{
 const W=2448,H=2160,rad=Math.PI/180;
 const coverColors={10:[50,113,84],20:[132,153,88],30:[175,190,114],
  40:[227,196,122],50:[192,135,118],60:[180,166,151],70:[255,255,255],
  80:[64,141,193],90:[82,174,162],100:[144,133,83]};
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
 function sample(p,x,y,layer,shade,contour){
  x=Math.floor(x);y=Math.floor(y);
  if(x<0||y<0||x>=W||y>=H)return null;
  const i=4*(y*W+x),l=x?i-4:i,u=y?i-4*W:i;
  const z=p[i]*256+p[i+1],zl=p[l]*256+p[l+1],zu=p[u]*256+p[u+1];
  const r=x+1<W?i+4:i,d=y+1<H?i+4*W:i;
  const zr=p[r]*256+p[r+1],zd=p[d]*256+p[d+1];
  const angle=layer==='slope'?Math.atan(Math.hypot(
   (zr-zl)/((r===i||l===i?1:2)*111200/360*Math.cos(32*rad)),
   (zd-zu)/((d===i||u===i?1:2)*111200/360)))/rad:0;
  const color=layer==='surface'?(coverColors[p[i+2]]||[128,128,128]):
   layer==='slope'?slopeColors[angle<5?0:angle<15?1:angle<25?2:3]:heightColor(z);
  let v=shade?1+Math.max(-.43,Math.min(.35,(2*z-zl-zu)/460)):1;
  if(contour&&(Math.floor(z/contour)!==Math.floor(zl/contour)||
   Math.floor(z/contour)!==Math.floor(zu/contour)))v*=.53;
  return color.map(c=>Math.max(0,Math.min(255,c*v)));
 }
 let loading=false,failed=false,pixels=null,cache=null,pending='',generation=0;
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
  if(scale<3||!['height','surface','slope'].includes(layer)||!w||!h)return false;
  // Reject views outside the regional footprint before loading the raster.
  const corners=[[103,35],[109.8,35],[103,29],[109.8,29]].map(p=>{
   const [x,y]=g.project(...p);
   return [ox+(x-g.origin[0])/g.dx*dx*scale,oy+(g.origin[1]-y)/g.dy*scale];
  });
  if(Math.max(...corners.map(p=>p[0]))<0||Math.min(...corners.map(p=>p[0]))>w||
   Math.max(...corners.map(p=>p[1]))<0||Math.min(...corners.map(p=>p[1]))>h)return false;
  if(!pixels){load(request);return false}
  const key=[ox,oy,scale,dx,w,h,layer,shade,contour].join('|');
  if(cache?.key===key){ctx.drawImage(cache.canvas,0,0,w,h);return true}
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
    const color=sample(pixels,x,y,layer,shade,contour);
    if(color){const i=4*(row*canvas.width+col);image.data.set(color,i);image.data[i+3]=255}
   }
   if(row<canvas.height)setTimeout(render,0);
   else{c.putImageData(image,0,0);cache={key,canvas};pending='';request()}
  }
  setTimeout(render,0);return false;
 }
 return {draw,pixel,screenPixel,sample};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaDetail;
