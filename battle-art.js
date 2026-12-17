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
const armyStyle=Math.max(0,['A','B','C','D'].indexOf(visualOptions.get('army')));
const terrainStyle=Math.max(0,['1','2','3'].indexOf(visualOptions.get('land')));
const terrainColors=[
 ['#daca96','#97ab72','#aaa773','#9b9677','#657666','#5795a3','#96c8bf','#e1c18a'],
 ['#e7dfc6','#bec6aa','#c9c6ab','#afb4a3','#8b9993','#82adb4','#b4c9c2','#ddc493'],
 ['#a7b978','#658956','#9da966','#827e63','#495956','#377f94','#6ec2ba','#d6b372']
];
function terrainTile(t,i,v){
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
   <ellipse cy="13" rx="21" ry="5" fill="#21170c66"/>
   <image href="assets/field/${team}${k}.png" x="-23" y="-23" width="46" height="42" opacity="${used ? .6 : 1}"/>
   <path d="M-28 -15H-15V-2L-21.5 2 -28 -2Z" fill="${flag}" stroke="#ffe4a6"/>
   ${textAt(-21.5,-4,lv,10)}
   <path d="M-12 -27H28L25 -16H-15Z" fill="#17211ff2" stroke="#e0bc79" stroke-width=".6"/>
   <g font-size="9"><text x="0" y="-18" fill="#fff5d8">${hp}</text><text x="18" y="-18" fill="#ffd06e">${org}</text></g>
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
