'use strict';
let courtAscending=false,courtSort='level',courtOfficerSort='name',courtDesc=true;
const courtForms=new Map();
let courtCitySort='county',courtCityDesc=false;
let courtUnitDialog=null; // popup for one selected unit (驻军 tab); null when closed
// Roster state shared by every city, so ticks and the destination survive a city change.
// ticks: ticked officer names; dest: friendly city p or null; filter: city p or null (全部城);
// map: 地图选择 popup open; notice: result of the last confirm.
const courtRoster={ticks:new Set(),dest:null,filter:null,filterFor:null,map:false,notice:''};
const SVG_NS='http://www.w3.org/2000/svg';
const svgEl=(tag,attrs={})=>{const e=document.createElementNS(SVG_NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);return e};
// Transfer map (SVG). origins: city p of each ticked officer (gold, with a count); route lines run from each origin to dest.
// turnsOf(p) gives turns to a friendly city or null; pick(p) runs when a selectable friendly city is clicked.
// Labels try four spots and keep the first one that hits no node or earlier label.
function courtMapSvg(origins,dest,turnsOf,pick){
 // Cities a few hexes apart would overlap at node size, so spread them apart (keeping rough geography)
 // until every pair is at least `gap` apart, then lay the map out from the spread positions.
 const list=[...towns.values()],span=Math.max(...list.map(t=>col(t.p)))-Math.min(...list.map(t=>col(t.p)))+Math.max(...list.map(t=>gridRow(t.p)))-Math.min(...list.map(t=>gridRow(t.p))),gap=Math.max(2,span/7);
 const spot=new Map(list.map(t=>[t.p,[col(t.p),gridRow(t.p)]]));
 for(let it=0;it<200;it++){let moved=false;for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const a=spot.get(list[i].p),b=spot.get(list[j].p);let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);if(d>=gap)continue;if(d<1e-6){dx=1;dy=0;d=1}const push=(gap-d)/2/d;a[0]-=dx*push;a[1]-=dy*push;b[0]+=dx*push;b[1]+=dy*push;moved=true}if(!moved)break}
 const px=p=>spot.get(p)[0],py=p=>spot.get(p)[1];
 const xs=list.map(t=>px(t.p)),ys=list.map(t=>py(t.p));
 // Margin scales with the node size so city names at the edge stay inside the viewBox.
 const pad=Math.max(Math.max(...xs)-Math.min(...xs)+2,Math.max(...ys)-Math.min(...ys)+2)/16*2.2;
 const minX=Math.min(...xs)-pad,minY=Math.min(...ys)-pad,width=Math.max(...xs)-minX+pad,height=Math.max(...ys)-minY+pad,k=Math.max(width,height)/16;
 const svg=svgEl('svg',{viewBox:[0,0,width,height].join(' '),class:'transferMap',role:'group','aria-label':'调动地图'});
 const count=new Map();
 for(const o of origins)count.set(o,(count.get(o)||0)+1);
 const drops=new Map();
 for(const t of transfers)if(t.s===player&&!t.regroup)drops.set(t.dest,(drops.get(t.dest)||0)+1);
 if(dest!=null)for(const o of count.keys()){
  if(o===dest)continue;
  svg.append(svgEl('line',{class:'route',x1:px(o)-minX,y1:py(o)-minY,x2:px(dest)-minX,y2:py(dest)-minY}));
 }
 const boxes=[...towns.values()].map(t=>{const x=px(t.p)-minX,y=py(t.p)-minY,r=k*.55;return [x-r,y-r,x+r,y+r]});
 const hit=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
 for(const t of [...towns.values()].sort((a,b)=>a.p-b.p)){
  const x=px(t.p)-minX,y=py(t.p)-minY,mine=t.s===player,n=count.get(t.p)??0,turns=mine?turnsOf(t.p):null,selectable=mine&&turns!=null;
  const state=n?'me':!mine?'foe':turns==null?'far':t.p===dest?'pick':'ok';
  const g=svgEl('g',{class:'node '+state+(isGate(t.p)?' gate':''),transform:'translate('+x+' '+y+')','aria-label':place(t.p)});
  if(selectable){g.setAttribute('role','button');g.setAttribute('tabindex','0');g.setAttribute('aria-pressed',String(t.p===dest))}
  const disc=svgEl('circle',{r:isGate(t.p)?k*.32:k*.5});
  // Foe towns take their owner's faction colour (Factions.color); neutral towns stay grey.
  if(state==='foe'){const c=t.s>=0&&typeof Factions!=='undefined'?Factions.color(names[t.s]):'#6b6b6b';disc.style.fill=c;disc.style.stroke=typeof Factions!=='undefined'?Factions.mix(c,'#ffffff',.5):'#bdbdbd'}
  g.append(disc);
  const sub=n?'出发 '+n+' 人':mine?(turns==null?'不可达':turns+' 轮'):'';
  const fs=k*.64,w=Math.max(place(t.p).length*fs,sub.length*fs*.6)+k*.2,h=fs*(sub?2.1:1.15);
  const spots=[[0,-k*.7-h/2,'middle'],[0,k*.7+h/2,'middle'],[k*.7+w/2,0,'start'],[-k*.7-w/2,0,'end']];
  let spot=spots[0];
  for(const s of spots){const b=[x+s[0]-w/2,y+s[1]-h/2,x+s[0]+w/2,y+s[1]+h/2];if(!boxes.some(o=>hit(o,b))){spot=s;break}}
  boxes.push([x+spot[0]-w/2,y+spot[1]-h/2,x+spot[0]+w/2,y+spot[1]+h/2]);
  const lx=spot[2]==='middle'?0:spot[2]==='start'?k*.7:-k*.7,ly=spot[1]-h/2+fs*.95;
  const label=svgEl('text',{x:lx,y:ly,'font-size':fs,'text-anchor':spot[2]});label.textContent=place(t.p);g.append(label);
  if(sub){const tip=svgEl('text',{x:lx,y:ly+fs*1.05,'font-size':k*.56,'text-anchor':spot[2]});tip.textContent=sub;g.append(tip)}
  if(drops.has(t.p)){const badge=svgEl('text',{x:k*.7,y:-k*.1,'font-size':k*.62,class:'drop'});badge.textContent='↗'+drops.get(t.p);g.append(badge)}
  if(selectable){
   const choose=()=>pick(t.p);
   g.onclick=choose;
   g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}};
  }
  svg.append(g);
 }
 return svg;
}
// Officers posted in the given cities, one row per officer: 待命 (c.free), 太守 (c.gov unless actingGovernor) and
// 主将 (generals of units stationed in the city). An officer who is both 太守 and 主将 is one row, role 「太守 · 主将」.
function courtPosts(cities){
 const rows=new Map();
 const put=(name,c,post)=>{
  if(!name||!officers[name])return;
  const r=rows.get(name)||{name,city:c.p,posts:[]};
  if(!r.posts.includes(post))r.posts.push(post);
  rows.set(name,r)
 };
 for(const c of cities){
  for(const n of c.free)put(n,c,'待命');
  if(c.gov&&c.gov!==actingGovernor)put(c.gov,c,'太守');
  put(c.financeOfficer,c,'主簿');
  put(c.worksOfficer,c,'工曹');
  for(const u of stationed(c))put(generals[u.id],c,'主将');
 }
 return [...rows.values()].map(r=>({name:r.name,city:r.city,role:r.posts.join(' · ')}))
}
// 武将 table (tab 3). Friendly city: every officer posted in the player's cities, filtered by 所在城 (defaults to the
// city on screen), with in-transit rows, one 目的地 select (or the 地图选择 popup) and one 确认调动 button.
// Enemy city: read-only rows of that city.
function courtOfficerTable(c,root,again,view){
 const R=courtRoster,ticks=R.ticks,enemy=c.s!==player;
 const mine=[...towns.values()].filter(t=>t.s===player);
 const posts=enemy?courtPosts([c]):courtPosts(mine);
 const names=new Set(posts.map(x=>x.name));
 for(const n of [...ticks])if(!names.has(n))ticks.delete(n);
 const ticked=enemy?[]:posts.filter(x=>ticks.has(x.name));
 const reach=new Map(),choosable=[];
 let dest=null,skip=0;
 if(!enemy){
  // 所在城 defaults to the city on screen each time a different city is opened; 全部城 sets it to null.
  if(R.filterFor!==c.p){R.filterFor=c.p;R.filter=c.p}
  if(R.filter!=null&&!mine.some(t=>t.p===R.filter))R.filter=null;
  // Turns are the longest route from the ticked officers' cities; with no ticks they are measured from the city on screen.
  const refs=ticked.length?[...new Set(ticked.map(x=>x.city))]:[c.p];
  for(const t of mine){
   let best=null;
   for(const o of refs){if(o===t.p)continue;const turns=transferTurns(o,t.p,player);if(turns!=null)best=best==null?turns:Math.max(best,turns)}
   reach.set(t.p,best);
   if(best!=null)choosable.push(t)
  }
  if(R.dest!=null&&!choosable.some(t=>t.p===R.dest))R.dest=null;
  dest=R.dest;
  skip=dest==null?0:ticked.filter(x=>x.city===dest||transferTurns(x.city,dest,player)==null).length;
 }
 const shown=posts.filter(x=>enemy||R.filter==null||x.city===R.filter);
 const transit=!enemy?transfers.filter(t=>t.s===player):[];
 const panel=add(root,'section','','panel officerPanel');
 if(!enemy){
  const bar=add(panel,'div','','strip officerBar');
  bar.append(gameSelect('所在城',[[null,'全部城'],...mine.map(t=>[t.p,place(t.p)+' · '+posts.filter(x=>x.city===t.p).length+' 人'])],R.filter,v=>{R.filter=v;R.notice='';view()}));
  bar.append(gameSelect('目的地',[[null,'未选'],...choosable.map(t=>[t.p,place(t.p)+' · '+reach.get(t.p)+' 轮'])],dest,v=>{R.dest=v;R.notice='';view()}));
  button(bar,'地图选择',()=>{R.map=true;view()});
 }
 const scroll=add(panel,'div','','officerScroll');
 const table=add(scroll,'table','','officerTable'),thead=add(table,'thead'),hr=add(thead,'tr');
 if(!enemy)add(hr,'th','','pickHead');
 const cols=[['name','武将'],['city','所在城'],['role','职务'],['command','统帅'],['strength','武力'],['intelligence','智力'],['politics','政治'],['skill','特技']];
 cols.forEach(([key,label])=>{const th=add(hr,'th');if(key==='intelligence'||key==='skill')th.className='extra';button(th,label+(key===courtOfficerSort?(courtDesc?' ↓':' ↑'):''),()=>{courtDesc=courtOfficerSort===key?!courtDesc:true;courtOfficerSort=key;view()})});
 if(!enemy)add(hr,'th',dest==null?'行程':'到 '+place(dest));
 const value=(x,k)=>k==='city'?place(x.city):k==='skill'?traits(x.name):k==='name'||k==='role'?x[k]:officers[x.name][k];
 const sorted=[...shown].sort((a,b)=>{const p=value(a,courtOfficerSort),q=value(b,courtOfficerSort);return (typeof p==='number'?p-q:String(p).localeCompare(String(q),'zh'))*(courtDesc?-1:1)});
 const tbody=add(table,'tbody');
 for(const x of sorted){
  const o=officers[x.name],r=add(tbody,'tr','',ticks.has(x.name)?'on':'');
  if(!enemy){
   const cb=add(add(r,'td','','pickCell'),'input');
   cb.type='checkbox';cb.checked=ticks.has(x.name);cb.setAttribute('aria-label','调动 '+x.name);
   cb.onchange=()=>{cb.checked?ticks.add(x.name):ticks.delete(x.name);R.notice='';view()};
  }
  add(r,'td','<img src="assets/portraits/'+x.name+'.jpg" alt=""> '+x.name,'nameCell').onclick=()=>showOfficer(x.name);
  add(r,'td',place(x.city));
  add(r,'td',x.role);
  add(r,'td',rating(o.command));
  add(r,'td',rating(o.strength));
  add(r,'td',rating(o.intelligence),'extra');
  add(r,'td',rating(o.politics));
  add(r,'td',traits(x.name,true),'extra');
  if(!enemy){
   const tt=dest==null||x.city===dest?null:transferTurns(x.city,dest,player);
   add(r,'td',dest==null?'':x.city===dest?'本城':tt==null?'不可达':tt+' 轮');
  }
 }
 for(const t of transit){
  const r=add(tbody,'tr','','transit');
  if(!enemy)add(r,'td');
  add(r,'td','<span>'+t.name+'</span>');
  add(r,'td',t.regroup?'等待归队':'在途 → '+place(t.dest)+' · 余 '+t.left+' 轮').colSpan=7;
  if(!enemy)add(r,'td');
 }
 if(!shown.length&&!transit.length)add(panel,'small','没有武将。');
 if(enemy)return;
 const info=add(panel,'p','','transferSummary');
 info.textContent='已勾选 '+ticked.length+' 人'+(ticked.length?'：'+ticked.map(x=>x.name).join('、'):'')+' · 目的地 '+(dest!=null?place(dest)+'（最长 '+reach.get(dest)+' 轮）'+(skip?' · 将跳过 '+skip+' 人':''):'未选')+(ticked.length?'':' · 未勾选时行程按当前城 '+place(c.p)+' 计算');
 if(R.notice)add(panel,'small',R.notice,'officerNotice');
 const actions=add(panel,'div','','strip officerActs');
 button(actions,'清空',()=>{ticks.clear();R.dest=null;R.notice='';view()},!ticks.size&&dest==null).setAttribute('aria-label','清空调动选择');
 button(actions,'确认调动',()=>{
  if(dest==null)return;
  let moved=0,skipped=0,lostUnit=0,lostGov=0;
  for(const x of ticked){
   const lost=transferOfficer(towns.get(x.city),x.name,dest);
   if(!lost){skipped++;continue}
   moved++;lostUnit+=lost.unit?1:0;lostGov+=lost.gov?1:0;ticks.delete(x.name);
  }
  R.dest=skipped?dest:null;
  const parts=[lostUnit&&lostUnit+' 人卸任主将',lostGov&&lostGov+' 人卸任太守'].filter(Boolean);
  R.notice='已调动 '+moved+' 人'+(parts.length?'，其中 '+parts.join('、'):'')+(skipped?'；跳过 '+skipped+' 人（目的地即其所在城，或不可达）':'');
  again()
 },!ticked.length||dest==null||skip===ticked.length,'gold');
 if(R.map){
  const d=add($('court'),'dialog','','mapDialog');
  d.setAttribute('aria-label','地图选择目的地');
  add(d,'h2','选择目的地');
  add(d,'small','点一座城设为目的地。金色：可选友城（数字为轮数）· 亮金：出发城（有勾选武将）· 灰：不可达 · 蓝：敌城或无主（不可选）· ↗数字：在途武将数');
  d.append(courtMapSvg(ticked.map(x=>x.city),dest,p=>reach.get(p)??null,p=>{R.dest=p;R.map=false;R.notice='';view()}));
  const acts=add(d,'div','','strip');
  button(acts,'关闭',()=>d.close());
  d.onclose=()=>{R.map=false;d.remove()};
 }
}
function button(parent,label,fn,disabled=false,cls=''){const e=document.createElement('button');e.className=cls;e.innerHTML=label;e.disabled=disabled;e.onclick=fn;parent.append(e);return e}
function add(parent,type,html='',cls=''){const e=document.createElement(type);e.className=cls;e.innerHTML=html;parent.append(e);return e}
// 城市粮草预测与交易。
function renderGrainPanel(c,root,again,grainForecast){
 const r=grainForecast.cities.get(c.p),all=[...grainForecast.cities.values()];
 const fmt=n=>Math.round(n).toLocaleString(),signed=n=>(n>=0?'+':'−')+fmt(Math.abs(n));
 const panel=add(root,'div','','grainPanel');
 add(panel,'div','<strong>粮草</strong><span class="gpTag '+(r.besieged?'bad':'ok')+'">'+(r.besieged?'封锁中 · 停产':'未封锁')+'</span>','gpHead');
 const stat=(k,v,cls='')=>'<span class="gpStat '+cls+'"><small>'+k+'</small><b>'+v+'</b></span>';
 const shortage=all.reduce((n,x)=>n+x.local-x.localSupplied,0)+grainForecast.demands.reduce((n,d)=>n+d.left,0);
 const civilNet=r.civilAfter-(c.civilGrain??0),price=Grain.marketPrice(c);
 add(panel,'div',stat('征粮',fmt(r.production))+stat('官粮下轮',signed(r.remaining-c.grain))+stat('民间存粮',fmt(c.civilGrain||0))+stat('民粮下轮',signed(civilNet))+stat('民粮可用',Grain.civilDays(c).toFixed(1)+' 轮')+stat('粮价',Number.isFinite(price)?'1 贯 = '+fmt(1/price)+' 粮':'无粮可售')+(shortage>0?stat('全势力预计缺口',fmt(shortage),'bad'):''),'gpStats');
 const details=add(panel,'details');
 add(details,'summary','收支明细');
 add(details,'div',stat('官粮库存',fmt(c.grain))+stat('下轮征粮',fmt(r.production))+stat('驻军及预备役需求',fmt(r.garrison))+stat('本地实供',fmt(r.localSupplied))+stat('野战外供',fmt(r.fieldSupplied))+stat('下轮库存',fmt(r.remaining)),'gpStats');
 for(const t of r.imports||[])add(details,'div',stat('从 '+place(t.from)+' 调入',fmt(t.received))+stat('运输损耗',fmt(t.loss)),'gpStats');
 for(const t of r.exports||[])add(details,'div',stat('调往 '+place(t.to),fmt(t.sent))+stat('运输损耗',fmt(t.loss)),'gpStats');
 const buy=add(panel,'div','','gpBuy');
 add(buy,'strong','购买粮草');
 const input=add(buy,'input');input.type='number';input.min='1';input.step='1';input.value=Math.max(1,Math.floor(c.pop*.1));input.setAttribute('aria-label','购粮数量');
 const message=add(panel,'small');
 button(buy,'买入',()=>{if(Grain.buy(c,+input.value))again();else message.textContent='无法买入。'},r.besieged);
 const relief=add(panel,'div','','gpBuy');
 add(relief,'strong','赈济民粮');
 const reliefInput=add(relief,'input');reliefInput.type='number';reliefInput.min='1';reliefInput.step='1';reliefInput.value=Math.max(1,Math.floor(c.pop*.1));reliefInput.setAttribute('aria-label','赈粮数量');
 button(relief,'赈粮',()=>{if(Grain.relief(c,+reliefInput.value))again();else message.textContent='无法赈粮。'});
}
function openCity(p,tab=0,keep=false){
  if(busy||finished||side!==player)return;
  const c=towns.get(p),box=$('court');if(!c)return;
  const bodyTop=keep?box.querySelector('.courtBody')?.scrollTop||0:0,scroll=keep?box.scrollTop:0,again=()=>{
   globalThis.BattleLog?.trace({type:'city',round,side,site:p,label:document.activeElement?.textContent?.trim().slice(0,20)||'内政调整',
    city:towns.get(p),units:stationed(towns.get(p)),policy:{tax:c.tax,draft:c.draft,grainShare:c.grainShare},transfers});
   paint();openCity(p,tab,true)
  },view=()=>openCity(p,tab,true);
  if(!courtForms.has(p))courtForms.set(p,{kind:0,amount:'1000',counts:{}});
  const formState=courtForms.get(p);
  // 装卸对话框由部队弹窗创建；重绘后仍需打开，故在城内渲染结束时显示。
  let pendingCargo=null;
  if(!keep){formState.pop=undefined;formState.cargoNotice='';courtRoster.map=false} // a fresh open (city, tab or map) starts without the unit popup or the map popup
  const enemyCity=c.s!==player,gate=isGate(p);
  const allowed=enemyCity?(gate?[3]:[2,3]):(campaign&&!gate?[0,1,2,3]:[0,3]);
  if(!allowed.includes(tab))tab=enemyCity?3:0;
  if(courtUnitDialog){courtUnitDialog.onclose=null;courtUnitDialog=null}
  box.replaceChildren();
  const select=(parent,label,items,value,fn)=>{parent.append(gameSelect(label,items,value,v=>{fn(v);again()}))};
  const choose=(parent,label,items,value,fn)=>{parent.append(gameSelect(label,items,value,v=>{fn(v);view()}))};
  const offices=n=>{
   const names=[...new Set([n,...commanderCandidates(c)])].filter(Boolean).sort((a,b)=>officers[b].command-officers[a].command);
   return [...names.map(x=>{
    const o=officers[x];
    return [x,x+' · 统'+o.command+' 政'+o.politics+' 武'+o.strength+(x===c.gov?' · 太守':'')]
   }),[n?'':n,n?'卸任':'空缺']]
  };
  const shell=add(box,'div','','court2');
  const main=add(shell,'div','','courtMain');
  const forecast=Grain.forecast(player);
  const grainForecast=c.s===player&&!gate?forecast:null;
  const head=add(main,'div','','courtHead');
  const friendly=[...towns.values()].filter(t=>t.s===player);
  button(head,'选择城池',()=>{
   const d=add(box,'dialog','','cityPicker');
   d.setAttribute('aria-label','选择本方城池');
   add(d,'h2','本方城池 '+friendly.length);
   const table=add(d,'table','','cityPickerTable'),thead=add(table,'thead'),hr=add(thead,'tr'),tbody=add(table,'tbody');
   const info=t=>{const site=siteAt.get(t.p)||{},port=site.port;return {county:site.county?PlaceName.countyName(site.county):place(t.p).replace(/（.*）$/, ''),commandery:site.unitName||(place(t.p).match(/（(.+)）$/)||[])[1]||'—',type:port?(port.kind==='port'?'港口':'渡口'):isGate(t.p)?'关隘':site.type==='fort'?'城寨':'城池'}};
   const render=()=>{
    hr.replaceChildren();tbody.replaceChildren();
    for(const [key,label] of [['county','县名'],['commandery','郡名'],['type','建筑类型']]){
     const th=add(hr,'th'),sort=button(th,label+(courtCitySort===key?(courtCityDesc?' ↓':' ↑'):''),()=>{courtCityDesc=courtCitySort===key?!courtCityDesc:false;courtCitySort=key;render()},false,'cityPickerSort');
     sort.dataset.sort=key;th.setAttribute('aria-sort',courtCitySort===key?(courtCityDesc?'descending':'ascending'):'none');
    }
    const rows=friendly.map(t=>({t,...info(t)})).sort((a,b)=>a[courtCitySort].localeCompare(b[courtCitySort],'zh')*(courtCityDesc?-1:1)||a.t.p-b.t.p);
    for(const row of rows){
     const t=row.t,r=forecast.cities.get(t.p),warn=[];
     if(!isGate(t.p)){if(t.grainHunger>0||(r&&r.localSupplied+1e-9<r.local))warn.push('缺粮');if(t.gov===actingGovernor)warn.push('无太守')}
     const tr=add(tbody,'tr','',t.p===p?'on':'');tr.dataset.city=String(t.p);tr.classList.add('cityPickerRow');
     const cell=add(tr,'td'),pick=button(cell,row.county,()=>{d.close();openCity(t.p,tab)},false,'cityPickerChoose');
     if(t.p===p)pick.setAttribute('aria-current','true');
     for(const w of warn)add(cell,'span',w,'warn');
     add(tr,'td',row.commandery);add(tr,'td',row.type);
    }
   };
   render();button(d,'关闭',()=>d.close(),false,'cityPickerClose');d.onclose=()=>d.remove();d.showModal();
  },false,'cityPickerOpen');
  const field=localUnits(c),g=stationed(c);
  add(head,'h2',place(p)+' <small>'+(names[c.s]??'中立')+(gate?' · 守军 '+cityStrength(c)+'（含关防 '+c.res+'）':' · 守军 '+cityStrength(c)+'（含预备役 '+c.res+'）')+' · 城外 '+field.reduce((a,u)=>a+u.hp,0)+'</small>');
  const port=siteAt.get(p)?.port;
  if(port)add(head,'small',port.water+' · '+(port.kind==='port'?'港口':'渡口')+' · 部队可由此上下船');
  button(head,'返回地图',()=>{courtUnitDialog?.close();box.close();focusCell=p;clearSelection();center(p)},false,'backMap');
  {
   const resourceStock=item=>Number.isInteger(item)?c.gear[item]:item==='grain'?c.grain:c.cash;
   const stocks=['cash','grain',0,1,2].map(item=>{const limit=storageLimit(c,item),value=resourceStock(item);return [item,cashDisplay(value)+(Number.isFinite(limit)?'/'+Math.floor(limit).toLocaleString():'')]});
   const stats=gate?[...stocks,['res',c.res]]:[['pop',c.pop],['pros',Number(c.pros.toFixed(2))],...stocks.slice(0,2),['res',c.res],...stocks.slice(2)];
   add(main,'div',stats.map(([k,v])=>'<span>'+resourceIcon(k)+' '+v+'</span>').join(''),'courtStats');
  }
  if(formState.cargoNotice)add(main,'p',formState.cargoNotice,'cargoMsg');
  const tabs=add(main,'nav','','courtTabs');
  if(enemyCity){add(tabs,'strong',c.s<0?'无主 · 可派兵占领':'敌方 · 仅供查看');button(tabs,'武将',()=>openCity(p,3),false,tab===3?'on':'');if(!gate)button(tabs,'建筑',()=>openCity(p,2),false,tab===2?'on':'')}
  else (campaign&&!gate?[['驻军',0],['政策',1],['营建',2],['武将',3]]:[['驻军',0],['武将',3]]).forEach(([s,i])=>button(tabs,s,()=>openCity(p,i),false,i===tab?'on':''));
  const body=add(main,'div','','courtBody');
  // Battle mode has no 政策 tab, so 驻军 shows the grain block. In campaign mode 政策 calls renderGrainPanel itself.
  if(grainForecast&&tab===0&&!campaign)renderGrainPanel(c,body,again,grainForecast);
  if(tab===1)renderPolicy(c,body,again,grainForecast);
  else if(tab===2){if(enemyCity)add(body,'p','建筑 '+occupied(c)+' / '+economy.slots+' · '+economy.buildings.map((n,i)=>n+' '+c.build[i]).join(' · '));else renderBuilding(c,body,again);}
  else if(tab===0){
    // 兵种: 步, 骑, 弓 in that order, then by 兵力 within a type.
    const sorted=[...g].sort((a,b)=>(courtSort==='kind'?(a.k-b.k||b.hp-a.hp):courtSort==='level'?b.xp-a.xp:b[courtSort]-a[courtSort])*(courtAscending?-1:1));
    // Highlighted portrait. Portrait click sets formState.pop, which opens the popup; the first unit is highlighted by default.
    const pick=g.find(u=>u.id===formState.sel)??sorted[0];
    formState.sel=pick?.id;
    function splitDialog(u){
     const d=add(document.body,'dialog','','splitDialog');
     d.setAttribute('aria-label','拆分部队');
     add(d,'h2','拆分部队');
     add(d,'p',(generals[u.id]||'未任命')+' · '+kindName(u.k)+' '+u.hp+' 人');
     const label=add(d,'label','拆出人数'),amount=add(label,'input'),slider=add(d,'input');
     const max=u.hp-1;
     for(const input of [amount,slider]){
      Object.assign(input,{type:input===amount?'number':'range',min:1,max,step:1,value:Math.floor(u.hp/2)});
     }
     amount.inputMode='numeric';amount.required=true;
     slider.setAttribute('aria-label','调整拆出人数');
     const preview=add(d,'p','','splitPreview');
     const actions=add(d,'div','','row');
     button(actions,'取消',()=>d.close());
     const ok=button(actions,'确认拆分',()=>{
      const part=splitUnit(c,u,amount.valueAsNumber);
      if(!part)return;
      formState.pop=undefined;
      d.close();again();
      box.querySelector('[data-troop="'+part.id+'"]')?.scrollIntoView({block:'nearest'})
     },false,'gold');
     function update(){
      ok.disabled=!amount.validity.valid;
      if(ok.disabled){preview.textContent='请输入 1 至 '+max+' 的整数';return}
      slider.value=amount.value;
      preview.textContent='原队 '+(u.hp-amount.valueAsNumber)+' 人 · 新队 '+amount.value+' 人（无主将）';
     }
     amount.oninput=update;
     slider.oninput=()=>{amount.value=+slider.value===0?0:Math.max(0,held+Math.round(+slider.value-held));update()};
     d.onclose=()=>d.remove();
     update();d.showModal();amount.focus();amount.select()
    }
    // Small popup to raise a new unit: kind select, head count, stock of the matching equipment.
    function recruitDialog(){
     const d=add(box,'dialog','','recruitDialog');
     d.setAttribute('aria-label','组建部队');
     add(d,'h2','组建部队');
     const form=add(d,'div','','recruitForm');
     const stock=add(form,'small','','recruitStock');
     const updateStock=()=>{stock.textContent='预备役 '+c.res+(formState.kind===3?'':' · '+resourceNames[formState.kind]+' '+c.gear[formState.kind]);amount.title=(formState.kind===3?'无需兵装':'每人消耗一份装备')+' · 每队上限 '+rules.unitCap};
     form.append(gameSelect('兵种',types.map((t,i)=>[i,i===3?'运输队':t+'兵']),formState.kind,v=>{formState.kind=v;updateStock()}));
     const label=add(form,'label','人数'),amount=add(label,'input');
     amount.type='number';amount.min=1;amount.step=1;amount.inputMode='numeric';amount.value=formState.amount;
     amount.setAttribute('aria-label','组建人数');
     amount.oninput=()=>formState.amount=amount.value;
     const msg=add(d,'small','','recruitMsg');
     const actions=add(d,'div','','row');
     button(actions,'取消',()=>d.close());
     button(actions,'组建',()=>{if(recruit(c,formState.kind,+amount.value)){formState.sel=army.at(-1).id;d.close();again();box.querySelector('[data-troop="'+formState.sel+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'})}else msg.textContent='请检查人数、预备役'+(formState.kind===3?'':'及装备')+'（每队上限 '+rules.unitCap+'）。'},false,'gold');
     d.onclose=()=>d.remove();
     updateStock();d.showModal();amount.focus();
    }
    // Popup for one unit: portrait, stats and the fixed action set. Confirmed actions clear formState.pop, so the popup closes.
    function unitPopup(u){
     const n=generals[u.id],st=fieldStats(u),d=add(box,'dialog','','unitDialog d1');
     courtUnitDialog=d;
     d.setAttribute('aria-label','部队详情');
     d.onclose=()=>{if(courtUnitDialog===d)courtUnitDialog=null;if(formState.pop===u.id)formState.pop=undefined;if(formState.cargo===u.id)formState.cargo=undefined;d.remove()};
     const head=add(d,'div','','unitHead');
     const portrait=add(head,'div',n?'<img src="assets/portraits/'+n+'.jpg" alt="'+n+'">':'未任命','unitPortrait'+(n?'':' none'));
     // Commander portrait opens the officer card; an empty placeholder opens the 主将 menu below (same as Enter or Space).
     if(n)portrait.querySelector('img').onclick=()=>showOfficer(n);
     else{
      const openOffices=()=>officeSelect.querySelector('.gui-select-button').click();
      Object.assign(portrait,{role:'button',tabIndex:0,title:'选择主将'});
      portrait.setAttribute('aria-label','未任命，选择主将');
      portrait.onclick=openOffices;
      portrait.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openOffices()}};
     }
     const facts=add(head,'div','','unitFacts');
     // Name with the level medallion beside it (the 等级 row moved there).
     add(facts,'h2','<span class="unitName">'+(n||'未任命')+'</span><span class="lvBadge" title="等级 '+level(u.xp)+'"><i>Lv</i>'+level(u.xp)+'</span>');
     const statGrid=add(facts,'dl','','unitStats');
     for(const [k,v] of [['兵种',kindName(u.k)],['兵力',u.hp+' / '+rules.unitCap],['经验',xpMeter(u)],['组织度',orgMeter(u)],['攻 / 防',st.atk.toFixed(2)+' / '+st.def.toFixed(2)]]){add(statGrid,'dt',k);add(statGrid,'dd',v)}
     const food=Grain.preview(u),fraction=1-food.shortage,base=20*(1+u.t/250+c.build[5]*.15),loss=food.shortage>1e-9?rules.hunger[Math.min(u.hungry||0,rules.hunger.length-1)][0]*food.shortage:0,afterLoss=Math.max(0,u.org-loss),gain=Math.min(u.cap-afterLoss,Math.round(base*fraction));
     const choices=trainingNames.map((t,i)=>{const f=trainingForecast(c,{...u,train:i});return [i,t+' · 经验 +'+f.xp.toFixed(2)+' / 组 '+(f.org>0?'+':'')+f.org.toFixed(1)]});
     add(facts,'small','预计休整 · 基础 +'+Math.round(base)+' · 配粮 '+Math.round(fraction*100)+'% · 缺粮组织 -'+loss.toFixed(1)+' · 净 '+(gain+afterLoss-u.org>=0?'+':'')+(gain+afterLoss-u.org).toFixed(1));
     // Close (×) in the header; three cards (人事 · 主将, 训练 · 方针, 兵员) and a footer with 关闭 and 出征.
     button(head,'×',()=>d.close(),false,'unitX').setAttribute('aria-label','关闭部队详情');
     const inner=add(d,'div','','d1Body'),cards=add(inner,'div','','d1Grid');
     const grp=(title,cls='')=>{const g=add(cards,'div','','grp'+cls);add(g,'small',title,'grpLabel');return g};
     const gOffice=grp('人事'),gPlan=grp('训练'),gTroop=grp('兵员',' wide');
     const officeSelect=gameSelect('主将',offices(n),n,v=>{changeOffice(c,v,u);again()});
     gOffice.append(officeSelect);
     select(gPlan,'方针',choices,u.train,v=>u.train=v);
     const eff=trainingForecast(c,{...u,train:u.train});
     add(gPlan,'small','经验 +'+eff.xp.toFixed(2)+' · 组织 '+(eff.org>0?'+':'')+eff.org.toFixed(1)+' / 轮','planEffect');
     if(!gate){const limit=Math.max(0,Math.min(c.res,u.k===3?Infinity:c.gear[u.k],rules.unitCap-u.hp));
      // Row 1 (补兵): label, amount, button, preview.
      const row1=add(gTroop,'div','','row');
      add(row1,'small','补兵','rowLabel');
      const count=add(row1,'input');count.type='number';count.min=1;count.value=formState.counts[u.id]??Math.min(1000,limit);count.setAttribute('aria-label','补兵人数');
      count.max=limit;
      const fill=button(row1,'补兵',()=>{if(recruit(c,u.k,+count.value,u)){formState.pop=undefined;again()}else {count.setCustomValidity(u.k===3?'请检查人数及预备役':'请检查人数、预备役及装备');count.reportValidity()}});
      const preview=add(row1,'small','','reinforcement');
      const updatePreview=()=>{
       const amount=count.valueAsNumber,valid=amount>=1&&amount<=limit&&Number.isInteger(amount);
       preview.textContent=valid?u.hp+' + '+amount+' → '+(u.hp+amount)+' 人':'可补 '+limit+' 人（每队上限 '+rules.unitCap+'）';
       fill.disabled=!valid
      };
      count.oninput=()=>{formState.counts[u.id]=count.value;count.setCustomValidity('');updatePreview()};
      updatePreview();
     }
     // Row 2 (合并): same-kind target select, button, preview.
     const describe=v=>(generals[v.id]||'无主将')+' · '+kindName(v.k)+' '+v.hp+' 人';
     const others=g.filter(v=>v!==u&&v.k===u.k&&u.hp+v.hp<=rules.unitCap);
     const mergeTarget=others.find(v=>v.id===formState.merge);
     const row2=add(gTroop,'div','','row');
     choose(row2,'合并',[['','选择同兵种'],...others.map(v=>[v.id,describe(v)])],mergeTarget?mergeTarget.id:'',id=>formState.merge=id);
     button(row2,'合并',()=>{
      const source=others.find(v=>v.id===formState.merge);
      if(!source)return;
      const officer=generals[source.id];
      ask('合并部队','将「'+describe(source)+'」并入「'+describe(u)+'」？合并后共 '+(u.hp+source.hp)+' 人。'+(officer?officer+' 将转为待命。':''),'确认合并',()=>{
       formState.pop=undefined;combine(c,u,source);again()
      })
     },!mergeTarget,mergeTarget?'gold':'');
     add(row2,'small',mergeTarget?u.hp+' + '+mergeTarget.hp+' → '+(u.hp+mergeTarget.hp)+' 人':'','mergePreview');
     // Row 3 (重组): 拆分… 解散… and 解除委托 when delegated.
     const row3=add(gTroop,'div','','row');
     add(row3,'small','重组','rowLabel');
     button(row3,'拆分…',()=>splitDialog(u),u.hp<2);
     button(row3,'解散…',()=>ask('解散部队','解散「'+describe(u)+'」？'+(u.k===3?'兵员归入预备役，经验清零。':'兵员归民，装备入库，经验清零。'),'确认解散',()=>{
      formState.pop=undefined;disband(c,u);again()
     }),u.k===3&&hasCargo(u),'danger');
     if(u.delegation)button(row3,'解除委托',()=>{formState.pop=undefined;delete u.delegation;again()});
     // Row 4 (运输): 装卸 opens the cargo dialog. 转运输队 and 转步兵 are fixed buttons that cost this turn's action.
      const row4=add(gTroop,'div','','row');
      add(row4,'small','运输','rowLabel');
      button(row4,'转运输队',()=>{if(convertUnit(c,u,3))again()},gate||u.k<0||u.k>2||u.used);
      button(row4,'转步兵',()=>{if(convertUnit(c,u,0))again()},gate||u.k!==3||u.used||hasCargo(u)||c.gear[0]<u.hp);
      button(row4,'装卸…',()=>{formState.cargo=u.id;view()},u.k!==3);
      add(row4,'small',u.k===3?(hasCargo(u)?'车上有货，卸空后才能转回步兵':c.gear[0]<u.hp?'转步兵需要 '+u.hp+' 步装':'转步兵消耗 '+u.hp+' 步装'):'转运输队退还'+(['步装','战马','弓装'][u.k]||'装备')+'，花费本轮行动','mergePreview');
      // Footer: 关闭, then 出征 (gold).
     const ready=canDeploy(c,u);
     const foot=add(d,'div','','unitFoot');
     button(foot,'关闭',()=>d.close());
     const march=button(foot,!n?'待任命':u.used?'已行动':!ready?'无通路':u.delegation?'委 · 改令':'出征',()=>{formState.pop=undefined;courtUnitDialog?.close();beginDeployment(c,u)},!ready,'gold');
     if(u.delegation)march.style.color='#85c7ff';
     // 车上货物一览（同城内库存的图标样式）。
     if(u.k===3)add(facts,'div',[['grain',u.carriedGrain||0],['cash',u.carriedCash||0],[0,u.carriedGear[0]],[1,u.carriedGear[1]],[2,u.carriedGear[2]]].map(([k,v])=>'<span>'+resourceIcon(k)+' '+cashDisplay(v)+'</span>').join(''),'courtStats');
     if(formState.cargo===u.id&&u.k===3)pendingCargo=cargoDialog(u);
     function cargoDialog(u){
      const d=add(box,'dialog','','cargoDialog');
      d.setAttribute('aria-label','装卸');
      add(d,'h2','装卸 · '+(generals[u.id]||'无主将')+' · 运输队 '+u.hp+' 人');
      add(d,'small','粮与每种兵装最多 '+rules.cargo+' 每人（上限 '+cargoLimit(u)+'），钱不限。入城自动卸货；仓满时余货留在车上。','cargoNote');
      const msg=add(d,'small','','cargoMsg');
      const list=add(d,'div','','cargoRows');
      const stock=item=>Number.isInteger(item)?c.gear[item]:item==='grain'?c.grain:c.cash;
      const changes={},controls=[];
      add(list,'small','向左卸下，向右装入。输入框可精确设置车上数量。','cargoNote');
      for(const item of cargoItems){
       const label=({grain:'粮',cash:'贯',0:'步装',1:'战马',2:'弓装'})[item];
       const row=add(list,'div','','cargoRow');
       add(row,'span',resourceIcon(item)+' <b>'+label+'</b>','cargoName');
       const info=add(row,'small','','cargoInfo');
       const slider=add(row,'input'),amount=add(row,'input'),held=cargoHeld(u,item);
       slider.type='range';amount.type='number';amount.inputMode='numeric';
       for(const el of [slider,amount]){
        el.min=held-cargoRoom(c,u,item,'out');el.max=held+cargoRoom(c,u,item,'in');
        el.step='any';el.value=held;el.disabled=el.min===el.max;
        el.setAttribute('aria-label',label+'车上数量');
       }
       amount.required=true;
       const update=()=>{
        amount.setCustomValidity('');
        if(!amount.validity.valid){info.textContent='请输入 '+amount.min+' 至 '+amount.max;return}
        const delta=amount.valueAsNumber-held,rounded=Math.round(delta);
        const n=amount.value===amount.min?-cargoRoom(c,u,item,'out'):Math.abs(delta-rounded)<1e-9?rounded:delta;
        if(n!==0&&!validCargoMove(c,u,item,n>0?'in':'out',Math.abs(n))){
         amount.setCustomValidity('装卸数量须为整数，或卸至容量允许的下限。');
         info.textContent=amount.validationMessage;return
        }
        changes[item]=n;slider.value=amount.value;
        const left=held+n,limit=storageLimit(c,item),full=Number.isFinite(limit)&&limit-(stock(item)-n)<=1e-9;
        info.textContent='库存 '+cashDisplay(stock(item)-n)+(Number.isFinite(limit)?' / '+Math.floor(limit).toLocaleString():'')+' · '+(n>0?'装入 '+cashDisplay(n):n<0?'卸下 '+cashDisplay(-n):'不变')+(left>1e-9&&full?' · 仓满，余 '+cashDisplay(left)+' 留车':'');
        msg.textContent=''
       };
       slider.oninput=()=>{
        const value=Number(slider.value),min=Number(slider.min),max=Number(slider.max);
        amount.value=value===min||value===max?value:Math.max(min,Math.min(max,held+Math.round(value-held)));
        update()
       };
       amount.oninput=update;update();controls.push(amount);
      }
      const foot=add(d,'div','','row');
      button(foot,'尽量卸下',()=>{for(const el of controls){el.value=el.min;el.oninput()}});
      button(foot,'取消',()=>d.close());
      button(foot,'确认装卸',()=>{
       if(!controls.every(el=>el.reportValidity()))return;
       if(!applyCargo(c,u,changes)){msg.textContent='库存或容量已变化，请重新打开装卸面板。';return}
       const remaining=cargoItems.map(item=>[item,cargoHeld(u,item)]).filter(([item,n])=>n>1e-9&&Number.isFinite(storageLimit(c,item))&&storageLimit(c,item)-stock(item)<=1e-9);
       formState.cargoNotice=remaining.length?'仓满，'+remaining.map(([item,n])=>({grain:'粮',cash:'贯',0:'步装',1:'战马',2:'弓装'})[item]+' '+cashDisplay(n)).join('、')+' 留在运输队车上。':'';
       formState.cargo=undefined;d.close();again()
      },false,'gold');
      d.onclose=()=>{if(formState.cargo===u.id)formState.cargo=undefined;d.remove()};
      return d
     }
    }
    const popUnit=g.find(u=>u.id===formState.pop);
    if(popUnit)unitPopup(popUnit);
    else formState.pop=undefined;
    // City-outside units: shown only when there is at least one. Pick one row, then the fixed 入城 button acts on it.
    if(field.length){
     const fieldBox=add(body,'div','','panel');
     add(fieldBox,'b','城外部队 · '+field.length+' 队');
     const list=add(fieldBox,'div','','pickList');
     for(const u of field)button(list,tag(u)+' · '+u.hp+' 人'+(u.used||u.moved?' · 已行动':''),()=>{formState.field=u.id;view()},false,formState.field===u.id?'on':'');
     const fu=field.find(u=>u.id===formState.field);
     button(fieldBox,'入城',()=>{delete fu.delegation;fu.home=fu.p=p;receiveCargo(c,fu);const remaining=cargoItems.map(item=>[({grain:'粮',cash:'贯',0:'步装',1:'战马',2:'弓装'})[item],cargoHeld(fu,item)]).filter(([,n])=>n>0);formState.cargoNotice=remaining.length?'仓满，'+remaining.map(([name,n])=>name+' '+cashDisplay(n)).join('、')+(fu.k===3?' 留在运输队车上。':' 随部队保留。'):'';fu.used=true;refresh();clearSelection();again()},!fu||!!(fu.used||fu.moved),'gold');
    }
    // Toolbar: one compact row. 组建部队 opens a popup; the rest sets city policy and sort.
    const mode=c.training??2;
    const overrides=g.filter(u=>u.train!==mode).length;
    const toolbar=add(body,'div','','strip troopBar');
    if(!gate)button(toolbar,'组建部队',recruitDialog,false,'recruitOpen');
    button(toolbar,'卸任所有主将',()=>{for(const u of g)if(generals[u.id])changeOffice(c,'',u);again()},!g.some(u=>generals[u.id]));
    select(toolbar,'本城方针',trainingNames.map((t,i)=>[i,t]),mode,v=>setCityTraining(c,v));
    add(toolbar,'small',g.length+' 队 · '+g.reduce((n,u)=>n+u.hp,0).toLocaleString()+' 人'+(overrides?' · '+overrides+' 队单独设置':''),'troopSum');
    toolbar.append(gameSelect('排序',[['level','等级'],['kind','兵种'],['hp','兵力'],['org','组织度'],['train','方针']],courtSort,v=>{courtSort=v;courtAscending=false;again()}));
    if(!g.length)add(body,'small','城内无驻军。');
    // Portrait lineup (U4): one large portrait per unit, wrapping on desktop and scrolling sideways on a phone.
    // Name, 兵种 · 兵力, and two thin bars (兵力 out of rules.unitCap, 组织度). A click opens the unit popup.
    const lineup=add(body,'div','','lineup');
    for(const u of sorted){
     const n=generals[u.id];
     const tile=button(lineup,'',()=>{formState.sel=u.id;formState.pop=u.id;formState.merge=undefined;view()},false,'lineupTile'+(u===pick?' on':''));
     tile.dataset.troop=u.id;
     tile.innerHTML=(n?'<img src="assets/portraits/'+n+'.jpg" alt="">':'<span class="tileNone">未任命</span>')
      +'<b class="tileName">'+(n||'无主将')+'</b>'
      +'<small class="tileMeta">'+types[u.k]+' · '+u.hp+'</small>'
      +'<span class="tileStat"><span class="tileLv" title="等级 '+level(u.xp)+'"><i>Lv</i>'+level(u.xp)+'</span><span class="tileBars">'
      +'<span class="thinBar" title="兵力 '+u.hp+' / '+rules.unitCap+'"><i style="width:'+Math.min(100,u.hp/rules.unitCap*100)+'%"></i></span>'
      +'<span class="thinBar org" title="组织度 '+Math.round(u.org)+' / '+Math.round(u.cap)+'"><i style="width:'+Math.min(100,u.org/Math.max(1,u.cap)*100)+'%"></i></span></span></span>';
    }
  }else if(tab===3){
   add(body,'p',enemyCity?'点头像看详情。特技为候选，尚未生效。':'勾选后选目的地，再确认调动。特技为候选，尚未生效。');
   const govRow=add(body,'div','','govRow');
   if(c.gov&&officers[c.gov]){const f=add(govRow,'img');f.src='assets/portraits/'+c.gov+'.jpg';f.alt=c.gov;f.onclick=()=>showOfficer(c.gov)}
   if(!enemyCity)select(govRow,'太守',[['','代理太守'],...[...new Set([c.gov===actingGovernor?'':c.gov,...governorCandidates(c)])].filter(Boolean).sort((a,b)=>officers[b].politics-officers[a].politics).map(n=>[n,n+' · 政'+officers[n].politics+(commandersIn(c).includes(n)?' · 驻军主将':'')])],c.gov===actingGovernor?'':c.gov,v=>changeOffice(c,v));
   if(c.s>=0&&c.gov===actingGovernor)add(body,'p',isGate(p)?'太守空缺':'代理太守 · 政治 50');
   courtOfficerTable(c,body,again,view);
  }
  if(!box.open)box.showModal();if(courtUnitDialog&&!courtUnitDialog.open)courtUnitDialog.showModal();if(pendingCargo?.isConnected&&!pendingCargo.open)pendingCargo.showModal();
  const mapDialog=box.querySelector('dialog.mapDialog');if(mapDialog&&!mapDialog.open)mapDialog.showModal();
  box.scrollTop=scroll;const scrollBody=box.querySelector('.courtBody');if(scrollBody)scrollBody.scrollTop=bodyTop;
}
