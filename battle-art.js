// 圆角只影响绘制，保留完整矩形命中区域。
const tileOutline=(left,top)=>`M${left+6} ${top}h50q6 0 6 6v42q0 6-6 6h-50q-6 0-6-6v-42q0-6 6-6Z`;
const defs=`<defs>
<linearGradient id="plaque"><stop stop-color="#101921" stop-opacity=".88"/><stop offset=".72" stop-color="#101921" stop-opacity=".63"/><stop offset="1" stop-color="#101921" stop-opacity="0"/></linearGradient>
<linearGradient id="land" x2=".3" y2="1"><stop stop-color="#acac78"/><stop offset=".46" stop-color="#dfce97"/><stop offset=".7" stop-color="#d3bc82"/><stop offset="1" stop-color="#96a06f"/></linearGradient>
<linearGradient id="cliff" x2="0" y2="1"><stop stop-color="#ece1ba"/><stop offset=".3" stop-color="#aaa688"/><stop offset="1" stop-color="#54614c"/></linearGradient>
<pattern id="grain" width="11" height="13" patternUnits="userSpaceOnUse"><path d="M1 3l2 1M7 10h1" stroke="#675230" opacity=".15"/></pattern>
<g id="pine"><ellipse cy="7" rx="8" ry="3" fill="#263d2a44"/><path d="M0-13L-7 0H-4L-10 7Q0 11 10 7L4 0H7Z" fill="#365941"/><path d="M0-12L-6 0H-3L-8 6L0 4Z" fill="#829455"/></g>
<g id="mt"><path d="M-36 18L-21 0-14-4-5-22 1-26 10-9 16-7 34 17Z" fill="url(#cliff)" stroke="#5e6047"/><path d="M1-26L-1-10 5-4 0 0 9 13 22 17 14 5 19 6 10-9Z" fill="#48554a" opacity=".8"/><path d="M-18 10L-5-10 -11 5M-2 3l-7 11" stroke="#f2dfa0" fill="none"/></g>
<g id="fort"><path fill="#836441" stroke="#503c2b" d="M-23 10V-7H23V10ZM-13-7V-19H13V-7Z"/><path d="M-20-18L0-26 20-18ZM-28-6L-13-14H13L28-6Z" fill="#2f443f" stroke="#e6c07b"/><path d="M-5 10V2Q0-5 5 2V10" fill="#372e23"/></g>
</defs>`;
const textAt=(a,b,t,size=15,fill='#fff2cb')=>`<text x="${a}" y="${b}" font-size="${size}" fill="${fill}" stroke="#292b23" stroke-width="3" paint-order="stroke">${t}</text>`;
const use=(s,a,b,z=1)=>`<use href="#${s}" transform="translate(${a} ${b}) scale(${z})"/>`;
const tileShape=(fill,stroke='none',w=1,scale=1,dash='none')=>`<path d="${tileOutline(-31,-27)}" transform="scale(${scale})" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-dasharray="${dash}"/>`;
const visualOptions=new URLSearchParams(location.search);
const armyStyle=['A','B','C','D'].indexOf(visualOptions.get('army')||'D');
const terrainStyle=['1','2','3'].includes(visualOptions.get('land'))?Number(visualOptions.get('land'))-1:3;
const terrainColors=[
 ['#daca96','#97ab72','#aaa773','#9b9677','#657666','#5795a3','#96c8bf','#e1c18a'],
 ['#e7dfc6','#bec6aa','#c9c6ab','#afb4a3','#8b9993','#82adb4','#b4c9c2','#ddc493'],
 ['#a7b978','#658956','#9da966','#827e63','#495956','#377f94','#6ec2ba','#d6b372'],['#c1aa6d']
];
// A mirrored pattern avoids hard seams when the ground repeats.
function texture(name,size){
 const image='<image href="assets/field/'+name+'.jpg" width="'+size+'" height="'+size+'" preserveAspectRatio="none"/>';
 return `<pattern id="ground-${name}" patternUnits="userSpaceOnUse" width="${size*2}" height="${size*2}">${image}<g transform="translate(${size*2} 0) scale(-1 1)">${image}</g><g transform="translate(0 ${size*2}) scale(1 -1)">${image}</g><g transform="translate(${size*2} ${size*2}) scale(-1 -1)">${image}</g></pattern>`
}
const fieldDefs='<defs>'+['grass','meadow','water','farm'].map((n,i)=>texture(n,[275,290,182,245][i])).join('')+'</defs>';
function paintedFeature(t,i){
 const hash=((i*7919+i*i*19)%101)/101;
 const variant=Math.floor(hash*3);
 const [asset,width,height,offset]=({
  险峰:['crag'+variant,85+hash*22,78+hash*19,-15],
  山地:['crag'+variant,61+hash*7,49+hash*7,-5],丘陵:['knoll'+variant,57,56,-3],
  林地:['grove'+variant,40+hash*14,41+hash*14,-2],关隘:['v03/gate',59,26,-1],城寨:['v03/gate',59,26,-1],
  城池:['v03/city',71,61,-10],营垒:['v03/depot',49,46,-4],渡口:['v03/pier',36,44,0]
 })[t]||[];
 if(!asset)return '';
 const mirror=hash>.55&&['险峰','山地','丘陵','林地'].includes(t)?-1:1;
 const shadow=asset.startsWith('v03/')?' style="filter:drop-shadow(1px 2px 1px #27241977)"':'';
 return `<image${shadow} href="assets/field/${asset}.png" transform="scale(${mirror} 1)" x="${-width/2}" y="${offset-height/2}" width="${width}" height="${height}" preserveAspectRatio="none"/>`
}
const openGround={草地:'#a4bc72',戈壁:'#cc9e72'};
function openGroundTile(t,i){
 const detail=t==='草地'
  ?'<path d="M-20 9l-3-5m3 5v-7m0 7l4-4M12-9l-4-5m4 5l2-7m-2 7l5-3M7 17l-2-4m2 4l3-6" stroke="#54733d" stroke-width="1.6" fill="none"/>'
  :'<path d="M-23 10l4-5 6 1 3 4zM6-9l3-5 5 1 3 4zM12 16l2-3 5 3zM-8-15h4v2h-4z" fill="#886449"/><path d="M-19 5l6 1M9-14l5 1" stroke="#ffe0a3" stroke-width="2"/>';
 return '<rect x="-31" y="-27" width="62" height="54" fill="'+openGround[t]+'"/><g opacity=".76" transform="scale('+(i%2?-1:1)+' '+(i%3?1:-1)+')">'+detail+'</g>'
}
function paintedLandscape(x,y){
  let water='',grid='',forts='';
  for(const i of cells){
   const left=x(i)-31,top=y(i)-27;
   if(['关隘','城寨','营垒','渡口'].includes(land[i]))forts+='<g data-fort="'+i+'" transform="translate('+x(i)+' '+y(i)+')">'+paintedFeature(land[i],i)+'</g>';
   if(openGround[land[i]])forts+='<g transform="translate('+x(i)+' '+y(i)+')">'+openGroundTile(land[i],i)+'</g>';
   if(pass(i))grid+=tileOutline(left,top);
  }
  if(globalThis.AsiaTrial){
   const fills={...openGround,平原:'#c1b27b',林地:'#829267',丘陵:'#b29c68',山地:'#92836a',险峰:'#68736a',水域:'#65969a'};
   const paths={};
   for(const i of cells){
    const t=land[i],left=x(i)-31,top=y(i)-27;
    (paths[t]??=[]).push('M'+left+' '+top+'h62v54h-62Z');
    if(['山地','林地','丘陵','险峰'].includes(t)&&i%4===0)
     forts+='<g transform="translate('+x(i)+' '+y(i)+')">'+paintedFeature(t,i)+'</g>';
   }
   const ground=Object.entries(paths).map(([t,p])=>'<path fill="'+(fills[t]||fills.平原)+'" d="'+p.join('')+'"/>').join('');
   return fieldDefs+ground+forts+'<path d="'+grid+'" fill="none" stroke="#fff7d3" stroke-opacity=".35" stroke-width="1.5"/>';
  }
  return fieldDefs+`<image href="${battleMap.background}?v=r3" x="${x(0)-31}" y="${y(0)-27}" width="${W*62}" height="${(H+.5)*54}" preserveAspectRatio="none"/>`+water+forts+`<path d="${grid}" fill="none" stroke="#fff7d3" stroke-opacity=".44" stroke-width="1.5"/>`;
 }
function terrainTile(t,i,v){
 if(openGround[t])return openGroundTile(t,i);
 if(t==='汉水')t='水域';
 if(v===3)return (t==='水域'||t==='渡口'?'<rect x="-32" y="-28" width="64" height="56" fill="url(#ground-water)"/>':tileShape('url(#ground-grass)','#fffae321'))+paintedFeature(t,i);

 const n=['平原','林地','丘陵','山地','险峰','水域','渡口','古道'].indexOf(t);
 const c=terrainColors[v][n]||'#c49761',j=i*17%9-4;
 if(n===4){
  const peak=v===1?'<path d="M-34 25Q-12 10 -4 -28L4 -31 12 -8 34 28" fill="#596c69"/><path d="M-29 21L2 -31 -6 0 -1 -4 -9 12" fill="#c7cebc"/>':use('mt',j,1,1.21);
  return '<rect x="-32" y="-28" width="64" height="56" fill="'+c+'"/>'+peak+use('mt',-19,12+j,.6)
 }
 if(n===5)return '<rect x="-32" y="-28" width="64" height="56" fill="'+c+'"/><path d="M-32 -5q16 -6 32 0t32 0M-15 9q12 4 25 0" fill="none" stroke="#e3f7e9" opacity=".48"/>';
 let icon=['关隘','城寨'].includes(t)?use('fort',0,4,.68):n<0?use('fort',0,0):n===6?textAt(0,6,'渡'):n===3?use('mt',j,0,.82):n===2?
 '<path d="M-24 10Q-6 -17 8 2Q20 -5 25 10" fill="#6f7a4f" stroke="#eee1a0"/>':n===1?
 use('pine',-10,3)+use('pine',9,-5)+use('pine',4,10,.7):
 n===0?'<path d="M-15 4l-3 -5m3 5 2 -4m22 9 3 -4" stroke="#766c39" opacity=".5"/>':'';
 if(v===2&&[1,3].includes(n))icon+=use('pine',-17,-7,.7)+use('pine',16,10,.8);
 return tileShape(c,'#fffae321')+icon
}
// 部队牌：透明底，只有文字描边、势力色圆点（内写兵种）和一条组织度细条，几支部队挤在一起时遮挡最少。
// 攻防数值不在牌上显示，见底部指挥栏。
// Field sprites: the shu art has red flags and cloth. Every faction uses a copy with those red pixels moved to the
// faction colour's hue and saturation (lightness kept). Tinted copies are cached per sprite and colour.
// The original file is shown until the copy is ready, then window 'fieldsprite' asks the page to repaint once.
const fieldTints=new Map(),clamp01=v=>Math.max(0,Math.min(1,v));
const hexRgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255);
function rgbHsl([r,g,b]){
 const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,d=mx-mn;
 if(!d)return [0,0,l];
 const h=mx===r?((g-b)/d+(g<b?6:0)):mx===g?(b-r)/d+2:(r-g)/d+4;
 return [h*60,d/(1-Math.abs(2*l-1)),l];
}
function hslRgb(h,s,l){
 const a=s*Math.min(l,1-l),f=n=>{const k=(n+h/30)%12;return l-a*Math.max(-1,Math.min(k-3,9-k,1))};
 return [f(0),f(8),f(4)];
}
function tintFieldPixels(data,colour){
 const [th,ts]=rgbHsl(hexRgb(colour));
 for(let i=0;i<data.length;i+=4){
  if(!data[i+3])continue;
  const [h,s,l]=rgbHsl([data[i]/255,data[i+1]/255,data[i+2]/255]);
  // Weight 1 for strongly saturated pixels within about 12 degrees of red; skin and wood sit near 20 to 30 degrees and get 0.
  const w=clamp01((18-Math.min(h,360-h))/6)*clamp01((s-.35)/.15)*clamp01((l-.08)/.05)*clamp01((.92-l)/.05);
  if(!w)continue;
  const [r,g,b]=hslRgb(th,ts,l);
  data[i]+=(r*255-data[i])*w;data[i+1]+=(g*255-data[i+1])*w;data[i+2]+=(b*255-data[i+2])*w;
 }
}
function fieldSpriteHref(name,colour){
 const src=`assets/field/${name}.png`;
 if(!colour||typeof document==='undefined')return src;
 const key=name+'|'+colour,hit=fieldTints.get(key);
 if(hit)return hit.href||src;
 const entry={href:null};fieldTints.set(key,entry);
 const img=new Image();
 img.onload=()=>{
  try{
   const cv=document.createElement('canvas');cv.width=img.naturalWidth;cv.height=img.naturalHeight;
   const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(img,0,0);
   const px=cx.getImageData(0,0,cv.width,cv.height);tintFieldPixels(px.data,colour);cx.putImageData(px,0,0);
   entry.href=cv.toDataURL('image/png');
   window.dispatchEvent(new Event('fieldsprite'));
  }catch(err){entry.href=null}   // file:// pages block canvas reads, so the original sprite stays
 };
 img.src=globalThis.FIELD_SPRITES?.[name]||src;
 return src;
}
function formation(k,c,hp,org,lv,name,v,ready=false,hungry=false,stats,rightEdge=false,unit=null,afloat=false){
  // 运输队（k=3）沿用步兵画面，左下角加「辎」章。
  const art=k===3?0:k;
  const dot=c;   // faction colour (Factions.color of the side name)
  const ship=`<g class="unit-ship" stroke="#36271c" stroke-linejoin="round"><path d="M-38 10Q-27 26 11 26Q28 24 34 10L21 15 -27 15Z" fill="#784c32" stroke-width="2"/><path d="M-32 14Q-9 23 25 16" fill="none" stroke="#d7a663" stroke-width="2"/><path d="M-15 13V0H4V15M-19 1L-10 -6 8 -1 12 2Z" fill="${c}" stroke-width="1.5"/><path d="M15 13V-8L27 -5 15 0" fill="${c}" stroke-width="1.4"/><path d="M-37 28Q-22 24 -9 29T21 28" fill="none" stroke="#9adbe0" stroke-width="2"/></g>`;
  const formationArt=afloat?ship:v===3
   ? `<image href="${fieldSpriteHref('shu'+art,c)}" x="-38" y="-12" width="64" height="47" preserveAspectRatio="none"/>`
   : '<g transform="translate(-9 12) scale(.95)">'+soldiers(art,c,v)+'</g>';
  // 左侧肖像 20x25（3:4 图顶部对齐），右侧文字：兵种圆点与名字、兵力 · Lv、组织度细条。
  const nameX=6, nameEnd=nameX+[...name].length*11;   // 名字 11px，按字数估算字宽
  const selectedUnit=typeof selected!=='undefined'&&unit&&selected&&unit.id===selected.id;
  const tag=(x,label,fill,ink)=>`<rect x="${x}" y="-42" width="10" height="10" rx="2" fill="${fill}" stroke="#1d130c" stroke-width=".8"/><text x="${x+5}" y="-34" font-size="8" font-weight="bold" fill="${ink}" text-anchor="middle">${label}</text>`;
  const tags=(ready?tag(nameEnd+2,'未','#16733e','#fff'):'')+(hungry?tag(nameEnd+2+(ready?12:0),hungry,hungry==='缺'?'#7a5a10':'#6d1b13',hungry==='缺'?'#ffe076':'#ffb0a0'):'');
  const bar=unit?`<rect x="-8" y="-13" width="40" height="3" fill="#0009" stroke="#1d130c" stroke-width=".6"/><rect x="-8" y="-13" width="${40*Math.max(0,Math.min(1,org/(unit.cap||1)))}" height="3" fill="#50d986"/>`:'';
  const portraitImg=`<image href="assets/portraits/${name}.jpg" x="-31" y="-45" width="20" height="25" preserveAspectRatio="xMidYMin slice"/><rect x="-31" y="-45" width="20" height="25" fill="none" stroke="${dot}" stroke-width="1.2"/>`;
  return `<g text-anchor="middle" font-weight="bold">
   ${formationArt}
   ${unit?.delegation?textAt(-23,21,'委',11,'#56aaff'):''}
    ${k===3?'<g class="cartBadge"><rect x="-37" y="-6" width="12" height="11" rx="2" fill="#b8914f" stroke="#1d130c" stroke-width=".8"/><text x="-31" y="2.5" font-size="9" font-weight="bold" fill="#1d100c" text-anchor="middle">辎</text></g>':''}
   <g class="plaque">
    ${selectedUnit?'<rect x="-33" y="-47" width="68" height="38" rx="4" fill="none" stroke="#ffdf86" stroke-width="1.6"/>':''}
    ${portraitImg}
    <circle cx="-4" cy="-37" r="5.5" fill="${dot}" stroke="#1d130c" stroke-width=".9"/>
    <text x="-4" y="-34" font-size="7.5" fill="#fff" text-anchor="middle">${afloat?'舟':k===3?'辎':['步','骑','弓'][k]}</text>
    ${textAt(nameX,-34,name,11).replace('<text ','<text style="text-anchor:start" ')}
    ${textAt(-8,-21,hp+' · Lv'+lv,10,'#fff2cb').replace('<text ','<text style="text-anchor:start" ')}
    ${bar}
   </g>
   ${tags}
  </g>`
}
function soldiers(k,c,v){
 const horse=k===1?'M-8 0L5 -1 7 -8 12 -5 12 -2 9 -3 7 4 9 10 6 10 3 5 -4 5 -6 10 -9 10 -7 4 -11 6Z':'M-3 2H3L5 9H2L0 5 -2 9H-5Z';
 const weapon=['M5 6V-11L4 -8H6L5 -11','M2 0L12 -10','M3 -8Q13 -1 3 7L3 -8M0 0H11'][k];
 const soldier='<path d="'+horse+'" fill="#734833"/><path d="M-4 3V-3L0 -5 4 -3V3Z" fill="'+c+'"/><circle cy="-6" r="3" fill="#f2c28c"/><path d="M-4 -6Q0 -15 4 -6Z" fill="#a3b5b6"/><path d="'+weapon+'" fill="none" stroke="#fff0c1" stroke-width="1.4"/>'+(k===0?'<circle cx="-3" cy="1" r="4" fill="#bd8139"/>':'');
 const ranks=v===1?[[0,0,1.38]]:v===2?[[-13,-4,.68],[0,-4,.68],[13,-4,.68],[-7,5,.72],[7,5,.72]]:[[-10,-3,.85],[9,-3,.85],[0,4,.9]];
 const troops=ranks.map(([a,b,z])=>'<g transform="translate('+a+' '+b+') scale('+z+')">'+soldier+'</g>').join('');
 return '<g stroke="#26221c" stroke-linejoin="round">'+troops+'</g>'
}
