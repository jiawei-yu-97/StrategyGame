const points=Array.from({length:6},(_,i)=>[Math.sin(i*Math.PI/3)*35.8,Math.cos(i*Math.PI/3)*35.8].join(',')).join(' ');
const defs=`<defs>
<linearGradient id="land" x2=".3" y2="1"><stop stop-color="#acac78"/><stop offset=".46" stop-color="#dfce97"/><stop offset=".7" stop-color="#d3bc82"/><stop offset="1" stop-color="#96a06f"/></linearGradient>
<linearGradient id="cliff" x2="0" y2="1"><stop stop-color="#ece1ba"/><stop offset=".3" stop-color="#aaa688"/><stop offset="1" stop-color="#54614c"/></linearGradient>
<pattern id="grain" width="11" height="13" patternUnits="userSpaceOnUse"><path d="M1 3l2 1M7 10h1" stroke="#675230" opacity=".15"/></pattern>
<g id="pine"><ellipse cy="7" rx="8" ry="3" fill="#263d2a44"/><path d="M0-13L-7 0H-4L-10 7Q0 11 10 7L4 0H7Z" fill="#365941"/><path d="M0-12L-6 0H-3L-8 6L0 4Z" fill="#829455"/></g>
<g id="mt"><path d="M-36 18L-21 0-14-4-5-22 1-26 10-9 16-7 34 17Z" fill="url(#cliff)" stroke="#5e6047"/><path d="M1-26L-1-10 5-4 0 0 9 13 22 17 14 5 19 6 10-9Z" fill="#48554a" opacity=".8"/><path d="M-18 10L-5-10 -11 5M-2 3l-7 11" stroke="#f2dfa0" fill="none"/></g>
<g id="fort"><path fill="#836441" stroke="#503c2b" d="M-23 10V-7H23V10ZM-13-7V-19H13V-7Z"/><path d="M-20-18L0-26 20-18ZM-28-6L-13-14H13L28-6Z" fill="#2f443f" stroke="#e6c07b"/><path d="M-5 10V2Q0-5 5 2V10" fill="#372e23"/></g>
</defs>`;
const textAt=(a,b,t,size=15,fill='#fff2cb')=>`<text x="${a}" y="${b}" font-size="${size}" fill="${fill}" stroke="#292b23" stroke-width="3" paint-order="stroke">${t}</text>`;
const use=(s,a,b,z=1)=>`<use href="#${s}" transform="translate(${a} ${b}) scale(${z})"/>`;
const hex=(fill,stroke='none',w=1,scale=1,dash='none')=>`<polygon points="${points}" transform="scale(${scale})" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-dasharray="${dash}"/>`;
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
 const [asset,width,height,offset]=({
  险峰:[hash>.5?'peak':'ridge',85+hash*22,78+hash*19,-15],
  山地:[hash>.5?'peak':'ridge',61+hash*7,49+hash*7,-5],丘陵:['hill',60,39,0],
  林地:['pine',42+hash*18,35+hash*16,0],关隘:['gate',69,56,-5],
  城池:['city',73,70,-10],营垒:['depot',60,53,-4],渡口:['bridge',23,68,0]
 })[t]||[];
 if(!asset)return '';
 const mirror=hash>.55&&['险峰','山地','丘陵','林地'].includes(t)?-1:1;
 return `<image href="assets/field/${asset}.png" transform="scale(${mirror} 1)" x="${-width/2}" y="${offset-height/2}" width="${width}" height="${height}" preserveAspectRatio="none"/>`
}
function paintedLandscape(x,y){
 let ground=fieldDefs+'<rect width="2822" height="1818" fill="url(#ground-grass)"/>';
 ground+='<rect width="2822" height="1818" fill="#d1b679" opacity=".52"/>';
 // A continuous skyline joins the densely packed impassable peaks.
 const skyline='<svg width="1411" height="217" overflow="hidden"><image href="assets/field/valley.jpg" width="2048" height="950" preserveAspectRatio="none"/></svg>';
 const mountains='<svg width="2822" height="217" overflow="hidden">'+skyline+
  '<g transform="translate(2822 0) scale(-1 1)">'+skyline+'</g></svg>';
 ground+='<defs><linearGradient id="haze" x2="0" y2="1"><stop stop-color="white" stop-opacity="0"/><stop offset=".46" stop-color="white"/></linearGradient><mask id="mist"><rect width="2822" height="217" fill="url(#haze)"/></mask></defs>'+mountains;
 const foreground='<g transform="translate(0 1601)"><g mask="url(#mist)">'+mountains+'</g></g>';
 let details='',grid='',buildings='';
 for(const i of cells){
  const t=land[i],at=(body,opacity=1)=>'<g opacity="'+opacity+'" transform="translate('+x(i)+' '+y(i)+')">'+body+'</g>';
  if(t==='林地'||t==='山地'||t==='丘陵')ground+=at(hex('url(#ground-meadow)'),.38);
  if(t==='平原'&&dist(i,city)<6)ground+=at(hex('url(#ground-farm)'),.46);
  if(pass(i))grid+=at(hex('none','#563b254a',.9));
  const depth=Math.min(row(i),H-1-row(i));
  if(t==='险峰'&&depth<3)continue;
  const detail=paintedFeature(t,i);
  if(!detail)continue;
  if(t==='险峰'){
   const size=depth===3?1.5:1;
   details+=at('<g transform="translate('+Math.round(11*Math.sin(i))+' '+Math.round(9*Math.cos(i*7))+') scale('+size+')">'+detail+'</g>',depth===3 ? .86 : 1)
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
 const water=stroke(path,'#947743',49)+stroke(path,'#efcf95',46)+stroke(path,'url(#ground-water)',42);
 let roads='';
 for(const route of trunks.flat()){
  const d=curve(route.map((i,k)=>{
   const straight=k>0&&k<route.length-1&&col(route[k-1])===col(i)&&col(route[k+1])===col(i);
   return [straight?x(i)+(row(i)%2?-11:11):x(i),y(i)]
  }));
  roads+=stroke(d,'#926737',9)+stroke(d,'#eac88d',6)
 }
 return ground+details+foreground+water+roads+grid+buildings
}
function terrainTile(t,i,v){
 if(v===3)return (t==='汉水'||t==='渡口'?'<rect x="-32" y="-28" width="64" height="56" fill="url(#ground-water)"/>':hex('url(#ground-grass)','#53351655'))+paintedFeature(t,i);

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
 return hex(c,v===1?'#6b61432a':'#5547224a')+icon
}
function formation(k,c,hp,org,lv,name,v,used=false,hungry=false){
 if(v===3){
  const team=c==='#b3241d'?'shu':'wei';
  const flag=team==='shu'?'#9e2b1b':'#203b5b';
  return `<g text-anchor="middle" font-weight="bold" aria-label="${name} 等级${lv}">
   <ellipse cy="10" rx="22" ry="8" fill="#21170c88"/>
   <image href="assets/field/${team}${k}.png" x="-25" y="-25" width="50" height="45" opacity="${used ? .6 : 1}"/>
   <path d="M-28 -15H-15V-2L-21.5 2 -28 -2Z" fill="${flag}" stroke="#ffe4a6"/>
   ${textAt(-21.5,-4,lv,10)}
   <path d="M-16 -27H29L26 -16H-19Z" fill="#17211ff2" stroke="#e0bc79" stroke-width=".6"/>
   <g font-size="9"><text x="-4" y="-18" fill="#fff5d8">${hp}</text><text x="17" y="-18" fill="#ffd06e">${org}</text></g>
   ${textAt(0,26,name,11)}${textAt(22,12,hungry?'!':used?'✓':'',13,'#ffdc76')}</g>`
 }
 const horse=k===1?'M-8 0L5 -1 7 -8 12 -5 12 -2 9 -3 7 4 9 10 6 10 3 5 -4 5 -6 10 -9 10 -7 4 -11 6Z':'M-3 2H3L5 9H2L0 5 -2 9H-5Z';
 const weapon=['M5 6V-11L4 -8H6L5 -11','M2 0L12 -10','M3 -8Q13 -1 3 7L3 -8M0 0H11'][k];
 const soldier='<path d="'+horse+'" fill="#734833"/><path d="M-4 3V-3L0 -5 4 -3V3Z" fill="'+c+'"/><circle cy="-6" r="3" fill="#f2c28c"/><path d="M-4 -6Q0 -15 4 -6Z" fill="#a3b5b6"/><path d="'+weapon+'" fill="none" stroke="#fff0c1" stroke-width="1.4"/>'+(k===0?'<circle cx="-3" cy="1" r="4" fill="#bd8139"/>':'');
 const ranks=v===1?[[0,0,1.38]]:v===2?[[-13,-4,.68],[0,-4,.68],[13,-4,.68],[-7,5,.72],[7,5,.72]]:[[-10,-3,.85],[9,-3,.85],[0,4,.9]];
 const troops=ranks.map(([a,b,z])=>'<g transform="translate('+a+' '+b+') scale('+z+')">'+soldier+'</g>').join('');
 const badge=v===1?'<path d="M-28 -15H-12V3L-20 9 -28 3Z"/>':'<circle cx="-21" cy="-8" r="8"/>';
 return '<g text-anchor="middle" font-weight="bold" aria-label="'+name+' 等级'+lv+'"><ellipse cy="8" rx="22" ry="6" fill="#28261e55"/>'+
 '<g stroke="#26221c" stroke-linejoin="round" opacity="'+(used ? .58 : 1)+'">'+troops+'</g>'+
 '<g fill="'+c+'" stroke="#f7dd97">'+badge+'</g>'+textAt(-21,v===1?0:-4,lv,11)+
 textAt(-10,-17,hp,12,'#b6edb4')+textAt(18,-17,org,11,'#ffd479')+
 textAt(0,24,name,12)+textAt(23,10,hungry?'!':used?'✓':'',14,'#ffdc76')+'</g>'
}
