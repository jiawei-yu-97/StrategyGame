const points='-31,-27 31,-27 31,27 -31,27';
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
const tileShape=(fill,stroke='none',w=1,scale=1,dash='none')=>`<polygon points="${points}" transform="scale(${scale})" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-dasharray="${dash}"/>`;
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
  林地:['grove'+variant,40+hash*14,41+hash*14,-2],关隘:['gate',69,56,-5],
  城池:['city',73,70,-10],营垒:['depot',60,53,-4],渡口:['bridge',23,68,0]
 })[t]||[];
 if(!asset)return '';
 const mirror=hash>.55&&['险峰','山地','丘陵','林地'].includes(t)?-1:1;
 return `<image href="assets/field/${asset}.png" transform="scale(${mirror} 1)" x="${-width/2}" y="${offset-height/2}" width="${width}" height="${height}" preserveAspectRatio="none"/>`
}
function paintedLandscape(x,y){
 let ground=fieldDefs+'<image href="assets/field/qinling.jpg" y="-90" width="2822" height="2060" preserveAspectRatio="none"/>';
 let details='',grid='',buildings='';
 for(const i of cells){
  const t=land[i],at=(body,opacity=1)=>'<g opacity="'+opacity+'" transform="translate('+x(i)+' '+y(i)+')">'+body+'</g>';
  if(t==='城池')continue;
  if(t==='古道')ground+=at(tileShape('#c7be89'),.58);
  if(t==='平原'&&cityDistance(i)<5)ground+=at(tileShape('url(#ground-farm)'),.24);
  if(pass(i))grid+='M'+(x(i)-31)+' '+(y(i)-27)+'h62v54h-62Z';
  const depth=Math.min(row(i),H-1-row(i));
  // Let the painted massif span the back rows. Mark walkable slopes with grid and grass.
  if(t==='山地'&&depth<=10){
   ground+=at(tileShape('#ced396'),.43);
   details+=at('<path d="M-11 4l6-8 3 4 5-8 9 12Z" fill="#59664c" stroke="#e4e2be" stroke-width=".9"/>',.8);
   continue
  }
  if(t==='险峰'&&depth<8)continue;
  const detail=paintedFeature(t,i);
  if(!detail)continue;
  if(t==='险峰'){
   details+=at('<g transform="translate(0 -4) scale(.88)">'+detail+'</g>')
  }else if(['山地','林地','丘陵'].includes(t))details+=at(detail);
  else buildings+=at(detail)
 }
 // Shoreline stays inside the river row. Crossings use actual ford coordinates.
 const river=cells.filter(i=>land[i]==='汉水'||land[i]==='渡口');
 const curve=pts=>{
  let d='M'+pts[0];
  for(let i=1;i<pts.length-1;i++){
   const [a,b]=pts[i],[c,e]=pts[i+1];
   d+=' Q'+a+','+b+' '+(a+c)/2+','+(b+e)/2
  }
  return d+' L'+pts.at(-1)
 };
 const path=curve([[-40,y(river[0])],...river.map(i=>[x(i),y(i)+Math.sin(i*.65)*7]),[2860,y(river[0])]]);
 const stroke=(d,color,w)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
 const banks=river.map(i=>[-1,1].map(sign=>{
  const shift=18*Math.sin(i*17+sign);
  return '<g transform="translate('+(x(i)+shift)+' '+(y(i)+Math.sin(i*.65)*7+sign*23)+') scale('+(0.45+Math.abs(shift)/27)+')">'+
   '<path d="M-15 0l5 -2 5 1 3 -3 5 1 2 3 7 1 2 2h-26Z" fill="#838569" stroke="#ded6b5" stroke-width=".7"/>'+
   '<path d="M-5 0l4 -3 3 1 -3 2Z" fill="#ded6b5"/></g>'
 }).join('')).join('');
 const water=stroke(path,'#596953',50)+stroke(path,'#ded3af',47)+stroke(path,'url(#ground-water)',43)+stroke(path,'#50998788',42);
 let roads='';
 for(const route of campaign?[]:trunks.flat()){
  const d=curve(route.map(i=>[x(i),y(i)]));
  roads+=stroke(d,'#8a744b',9)+stroke(d,'#edd39f',6)
 }
 const lattice='<g fill="none" stroke="#fff7d3" stroke-linejoin="round"><path d="'+grid+'" opacity=".08" stroke-width="3"/><path d="'+grid+'" opacity=".23" stroke-width=".8"/></g>';
 return ground+details+water+banks+roads+lattice+buildings
}
function terrainTile(t,i,v){
 if(v===3)return (t==='汉水'||t==='渡口'?'<rect x="-32" y="-28" width="64" height="56" fill="url(#ground-water)"/>':tileShape('url(#ground-grass)','#fffae321'))+paintedFeature(t,i);

 const n=['平原','林地','丘陵','山地','险峰','汉水','渡口','古道'].indexOf(t);
 const c=terrainColors[v][n]||'#c49761',j=i*17%9-4;
 if(n===4){
  const peak=v===1?'<path d="M-34 25Q-12 10 -4 -28L4 -31 12 -8 34 28" fill="#596c69"/><path d="M-29 21L2 -31 -6 0 -1 -4 -9 12" fill="#c7cebc"/>':use('mt',j,1,1.21);
  return '<rect x="-32" y="-28" width="64" height="56" fill="'+c+'"/>'+peak+use('mt',-19,12+j,.6)
 }
 if(n===5)return '<rect x="-32" y="-28" width="64" height="56" fill="'+c+'"/><path d="M-32 -5q16 -6 32 0t32 0M-15 9q12 4 25 0" fill="none" stroke="#e3f7e9" opacity=".48"/>';
 let icon=n<0?use('fort',0,0):n===6?textAt(0,6,'渡'):n===3?use('mt',j,0,.82):n===2?
 '<path d="M-24 10Q-6 -17 8 2Q20 -5 25 10" fill="#6f7a4f" stroke="#eee1a0"/>':n===1?
 use('pine',-10,3)+use('pine',9,-5)+use('pine',4,10,.7):
 n===0?'<path d="M-15 4l-3 -5m3 5 2 -4m22 9 3 -4" stroke="#766c39" opacity=".5"/>':'';
 if(v===2&&[1,3].includes(n))icon+=use('pine',-17,-7,.7)+use('pine',16,10,.8);
 return tileShape(c,'#fffae321')+icon
}
function formation(k,c,hp,org,lv,name,v,ready=false,hungry=false,stats,rightEdge=false,unit=null){
 const team=c==='#b3241d'?'shu':'wei',flag=team==='shu'?'#912f24':'#243f61';
 const formationArt=v===3
  ? `<image href="assets/field/${team}${k}.png" x="-30" y="-6" width="46" height="34" preserveAspectRatio="none"/>`
  : '<g transform="translate(-9 12) scale(.95)">'+soldiers(k,c,v)+'</g>';
 return `<g text-anchor="middle" font-weight="bold">
  ${formationArt}
  ${textAt(-23,21,['步','骑','弓'][k],10)}
  ${hungry?textAt(7,22,'断',11,'#ff9875'):''}
  <g transform="translate(${rightEdge?-29:-17} -41)" class="plaque">
   <rect width="75" height="44" fill="url(#plaque)" rx="2"/>
   <path d="M0 0H63L60 12H0Z" fill="${flag}" opacity=".72"/>
   ${ready?'<rect width="12" height="12" fill="#16733e"/><text x="6" y="10" font-size="10" fill="#fff">未</text>':''}
   ${textAt(28,10,name,10)}${textAt(52,10,'Lv'+lv,8,'#ffdf95')}
   <image href="assets/portraits/${name}.jpg" x="1" y="13" width="23" height="29" preserveAspectRatio="xMidYMin slice"/>
   <rect x="1" y="13" width="23" height="29" fill="none" stroke="#e4d4b1"/>
   ${textAt(49,22,hp,9.5)}
   ${unit?`<rect x="27" y="27" width="46" height="3" fill="#14382f"/><rect x="27" y="27" width="${46*Math.max(0,Math.min(1,org/unit.cap||0))}" height="3" fill="#4fe38e"/><rect x="48" y="11" width="26" height="2" fill="#352b1d"/><rect x="48" y="11" width="${26*(unit.xp-lv*(lv-1)/2)/lv}" height="2" fill="#fadc81"/>`:''}
   <path d="M26 39l5-5m-4 1l3 3m-5 2l2-2" fill="none" stroke="#ffae86" stroke-width="1"/><path d="M49 34l4 1v3q-1 2-2 2-2-1-2-2z" fill="none" stroke="#aee2ff" stroke-width="1"/>${textAt(39,41,stats.atk.toFixed(2),7,'#ffae86')}${textAt(63,41,stats.def.toFixed(2),7,'#aee2ff')}
  </g>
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
