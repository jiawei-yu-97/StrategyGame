// Persistent faction colours. A faction keeps the same colour in every scenario, whichever side it plays.
// Scenario side names (刘备军, 蜀军, 曹军, 魏军 ...) map to a faction through `aliases`.
// Colours come from the 32-colour PALETTE. Player choices from the game editor (editor.html, 势力颜色 tab) are stored in localStorage
// and override the defaults below.
(function(){
const PALETTE=[
 ['朱红','#c0392b'],['绛红','#9b1b1b'],['胭脂','#c2185b'],['赭石','#a0522d'],['橘红','#e0662e'],['杏黄','#e8a33d'],['土黄','#b8913a'],['明黄','#e6c229'],
 ['柳绿','#8bbf3f'],['松绿','#3f8f4f'],['碧绿','#1f9e7a'],['青绿','#2aa198'],['苍绿','#4f6b3a'],['竹青','#6a9a6a'],['墨绿','#25523b'],['橄榄','#7a7a32'],
 ['天青','#5aa9e6'],['湖蓝','#2f80c0'],['靛蓝','#2f4f9e'],['藏青','#1f2f5a'],['群青','#4153c9'],['黛蓝','#3b5568'],['紫藤','#8a6bbf'],['绛紫','#6b2f7a'],
 ['玄黑','#22252b'],['铅灰','#5b6068'],['银灰','#a3a7ad'],['月白','#d8dde3'],['驼色','#a8865a'],['棕褐','#6b4a2f'],['米白','#e9dcc0'],['青铜','#6e7f5c'],
];
// Main four defaults approved by Charlie on 2026-12-23: 蜀汉 朱红, 曹魏 靛蓝, 孙吴 松绿, 袁绍 明黄.
const FACTIONS=[
 {id:'shu',name:'蜀汉',note:'称帝前称「刘」，之后称「蜀」',aliases:['刘备军','蜀军','刘军','蜀汉'],main:true,color:'#c0392b'},
 {id:'wei',name:'曹魏',note:'称帝前称「曹」，之后称「魏」',aliases:['曹军','魏军','曹魏'],main:true,color:'#2f4f9e'},
 {id:'wu',name:'孙吴',note:'孙坚、孙策、孙权',aliases:['孙军','吴军','孙吴','东吴'],main:true,color:'#3f8f4f'},
 {id:'yuan',name:'袁绍',note:'河北袁氏',aliases:['袁绍军','袁军'],main:true,color:'#e6c229'},
 {id:'liuzhang',name:'刘璋',note:'益州',aliases:['刘璋军'],color:'#a0522d'},
 {id:'zhanglu',name:'张鲁',note:'汉中五斗米道',aliases:['张鲁军'],color:'#8a6bbf'},
 {id:'guanzhong',name:'关中联军',note:'马超、韩遂',aliases:['关中联军','马超军','韩遂军'],color:'#7a7a32'},
 {id:'yuanshu',name:'袁术',aliases:['袁术军'],color:'#e8a33d'},
 {id:'liubiao',name:'刘表',aliases:['刘表军','荆州军'],color:'#2aa198'},
 {id:'lvbu',name:'吕布',aliases:['吕布军'],color:'#6b2f7a'},
 {id:'dongzhuo',name:'董卓',aliases:['董卓军','西凉军'],color:'#22252b'},
 {id:'gongsun',name:'公孙瓒',aliases:['公孙瓒军'],color:'#d8dde3'},
];
const KEY='shanhe.factionColors';
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch{return {}}};
const byAlias=new Map();
for(const f of FACTIONS)for(const a of [f.name,...f.aliases])byAlias.set(a,f);
const hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const toHex=a=>'#'+a.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
const mix=(c,d,t)=>{const a=hex(c),b=hex(d);return toHex(a.map((v,i)=>v+(b[i]-v)*t))};
const lum=c=>{const [r,g,b]=hex(c);return (.299*r+.587*g+.114*b)/255};
window.Factions={
 PALETTE,FACTIONS,KEY,
 of:name=>byAlias.get(name)||null,
 // Base colour: flags, plaque borders, map fills.
 color(name){const f=byAlias.get(name);return f?this.colorOf(f.id):'#8a8a8a'},
 // A chosen colour wins. Other factions keep their default unless it clashes with a chosen colour,
 // then take the first palette colour nobody uses.
 colorOf(id){
  const saved=this.saved(),f=FACTIONS.find(x=>x.id===id);if(!f)return '#8a8a8a';
  if(saved[id])return saved[id];
  const taken=new Set(FACTIONS.filter(x=>saved[x.id]).map(x=>saved[x.id]));
  if(!taken.has(f.color))return f.color;
  const used=new Set(FACTIONS.map(x=>saved[x.id]||x.color));
  return (PALETTE.find(([,c])=>!used.has(c))||PALETTE[0])[1];
 },
 // Readable text tone on the dark lacquer UI (very dark colours are lifted, light ones kept).
 text(name){const c=this.color(name);return lum(c)<.45?mix(c,'#ffffff',.45):c},
 // Text colour to put on top of the base colour.
 ink(name){return lum(this.color(name))>.6?'#1d100c':'#fff4e0'},
 set(id,color){const o=load();if(color)o[id]=color;else delete o[id];localStorage.setItem(KEY,JSON.stringify(o))},
 reset(){localStorage.removeItem(KEY)},
 saved:load,mix,lum,
};
})();
