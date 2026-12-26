'use strict';
// Spherical Lambert conformal conic. Coordinates are in kilometres.
globalThis.AsiaGrid=(()=>{
  const R=6371, rad=Math.PI/180, lon0=102.5, lat0=33.5;
  const bounds=[60,10,145,57], standardParallels=[20,47];
  const t=lat=>Math.tan(Math.PI/4+lat*rad/2);
  const p1=standardParallels[0]*rad,p2=standardParallels[1]*rad;
  const cone=Math.log(Math.cos(p1)/Math.cos(p2))/Math.log(t(standardParallels[1])/t(standardParallels[0]));
  const F=Math.cos(p1)*Math.pow(t(standardParallels[0]),cone)/cone;
  const rho=lat=>R*F/Math.pow(t(lat),cone);
  const rho0=rho(lat0);
  function project(lon,lat) {
    const r=rho(lat),a=cone*(lon-lon0)*rad;
    return [r*Math.sin(a),rho0-r*Math.cos(a)];
  }
  function unproject(x,y) {
    const r=Math.hypot(x,rho0-y);
    return [lon0+Math.atan2(x,rho0-y)/cone/rad,
      (2*Math.atan(Math.pow(R*F/r,1/cone))-Math.PI/2)/rad];
  }
  const dx=Math.sqrt(3)*5,dy=10;
  // Bound the projected geographic rectangle, including its curved edges.
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  function bound(lon,lat) {
    const [x,y]=project(lon,lat);
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  const lonSteps=Math.ceil((bounds[2]-bounds[0])*10);
  const latSteps=Math.ceil((bounds[3]-bounds[1])*10);
  for(let i=0;i<=lonSteps;i++) {
    const lon=bounds[0]+(bounds[2]-bounds[0])*i/lonSteps;
    bound(lon,bounds[1]);bound(lon,bounds[3]);
  }
  for(let i=0;i<=latSteps;i++) {
    const lat=bounds[1]+(bounds[3]-bounds[1])*i/latSteps;
    bound(bounds[0],lat);bound(bounds[2],lat);
  }
  bound(lon0,bounds[1]);bound(lon0,bounds[3]);
  const origin=[Math.floor(minX/dx)*dx,Math.ceil(maxY/dy)*dy];
  const n=Math.ceil((maxX-origin[0])/dx)+1;
  const m=Math.ceil((origin[1]-minY)/dy)+1;
  function valid(k) {return Number.isInteger(k)&&k>=0&&k<n*m;}
  function xy(k) {
    if(!valid(k))return [NaN,NaN];
    const c=k%n,r=Math.floor(k/n);
    return [origin[0]+c*dx,origin[1]-r*dy-(c&1)*dy/2];
  }
  function lonLat(k) {return unproject(...xy(k));}
  function inBounds(lon,lat) {
    return Number.isFinite(lon)&&Number.isFinite(lat)&&
      lon>=bounds[0]&&lon<=bounds[2]&&lat>=bounds[1]&&lat<=bounds[3];
  }
  // Cache the geographic mask. Zero denotes an untested center.
  const mask=new Uint8Array(n*m);
  function inside(k) {
    if(!valid(k))return false;
    if(!mask[k])mask[k]=inBounds(...lonLat(k))?1:2;
    return mask[k]===1;
  }
  function at(lon,lat) {
    if(!inBounds(lon,lat))return -1;
    const [x,y]=project(lon,lat);
    const cf=(x-origin[0])/dx;
    let best=-1,dist=Infinity;
    for(let c=Math.round(cf)-1;c<=Math.round(cf)+1;c++) {
      if(c<0||c>=n)continue;
      const rf=(origin[1]-y-(c&1)*dy/2)/dy;
      const r=Math.round(rf);
      if(r<0||r>=m)continue;
      const k=r*n+c,[u,v]=xy(k),d=(x-u)**2+(y-v)**2;
      if(d<dist){dist=d;best=k;}
    }
    if(inside(best))return best;
    // At the geographic boundary the nearest rectangular grid center can lie
    // outside the mask. Search the nearby centers that remain on the map.
    best=-1;dist=Infinity;
    for(let c=Math.round(cf)-2;c<=Math.round(cf)+2;c++) {
      if(c<0||c>=n)continue;
      const rf=(origin[1]-y-(c&1)*dy/2)/dy;
      for(let r=Math.round(rf)-2;r<=Math.round(rf)+2;r++) {
        const k=r*n+c;
        if(r<0||r>=m||!inside(k))continue;
        const [u,v]=xy(k),d=(x-u)**2+(y-v)**2;
        if(d<dist){dist=d;best=k;}
      }
    }
    return best;
  }
  function neighbors(k) {
    if(!inside(k))return [];
    const c=k%n,r=Math.floor(k/n),s=(c&1)-1;
    return [[0,-1],[1,s],[1,s+1],[0,1],[-1,s+1],[-1,s]]
      .filter(([x,y])=>c+x>=0&&c+x<n&&r+y>=0&&r+y<m&&inside(k+x+y*n))
      .map(([x,y])=>k+x+y*n);
  }
  return {R,lon0,lat0,bounds,standardParallels,dx,dy,origin,n,m,
    project,unproject,xy,lonLat,at,neighbors,inside,valid,inBounds};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.AsiaGrid;
