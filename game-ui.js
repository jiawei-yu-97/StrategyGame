'use strict';
const resourceNames={cash:"钱",grain:"粮",res:"预备役",pop:"人口",pros:"繁荣",0:"步装",1:"战马",2:"弓装"};
function resourceIcon(key){const icons={cash:['#e9b94e','<circle cx="12" cy="12" r="8"/><path d="M10 10h4v4h-4z" fill="#76551f"/>'],grain:['#e5c57a','<path d="M12 21V4M12 10C7 10 6 7 6 5c4 0 6 2 6 5zm0 4c4 0 6-3 6-5-4 0-6 2-6 5zm0 3c-4 0-6-2-6-4 4 0 6 1 6 4z"/>'],pop:['#83c8c0','<circle cx="12" cy="7" r="4"/><path d="M4 20c0-6 3-8 8-8s8 2 8 8z"/>'],res:['#a8d3a0','<path d="M12 2l8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6z"/>'],pros:['#e98e68','<path d="M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>'],0:['#aebfc8','<path d="M4 3l13 13-3 3L1 6zM12 18l6-6 3 3-6 6z"/>'],1:['#c7a17d','<path d="M3 20l3-9 4-2 3-6 7 3-2 5-4 1-2 8h-3l1-6-3 1-1 5z"/>'],2:['#d6a879','<path d="M5 2c11 1 15 10 14 20L5 2zm0 0l7 10-7 10" fill="none" stroke="currentColor" stroke-width="2"/>']};let [color,path]=icons[key]||icons.cash;return `<svg class="gui-icon" viewBox="0 0 24 24" role="img" aria-label="${resourceNames[key]}" style="color:${color}" fill="currentColor"><title>${resourceNames[key]}</title>${path}</svg>`}
function gameSelect(label,items,value,onChange){
 const wrap=document.createElement('span'), text=document.createElement('span'), button=document.createElement('button'), list=document.createElement('div');wrap.className='gui-select';text.textContent=label;button.type='button';button.className='gui-select-button';button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');list.className='gui-options';list.setAttribute('role','listbox');list.hidden=true;let index=Math.max(0,items.findIndex(([v])=>Object.is(v,value))),disabled=false;
 function renderLabel(element,value){const text=String(value??'');element.replaceChildren();let last=0;for(const match of text.matchAll(/[统政武](\d+)/g)){const start=match.index+1;element.append(document.createTextNode(text.slice(last,start)));const span=document.createElement('span');span.innerHTML=rating(match[1]);element.append(span.firstChild);last=start+match[1].length}element.append(document.createTextNode(text.slice(last)))}
 function render(){renderLabel(button,items[index]?.[1]);list.replaceChildren();items.forEach(([v,t],i)=>{const o=document.createElement('button');o.type='button';o.className='gui-option';o.setAttribute('role','option');o.setAttribute('aria-selected',String(i===index));renderLabel(o,t);o.onclick=()=>{index=i;render();close();button.focus();onChange(items[i][0])};list.append(o)})}
 function close(){list.hidden=true;button.setAttribute('aria-expanded','false');list.remove();document.removeEventListener('pointerdown',outside,true);window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true)}
 function outside(e){if(!wrap.contains(e.target)&&!list.contains(e.target))close()}
 function position(){const r=button.getBoundingClientRect(),h=Math.min(list.scrollHeight,260),below=innerHeight-r.bottom;list.style.left=Math.max(8,Math.min(r.left,innerWidth-list.offsetWidth-8))+'px';list.style.top=(below<h&&r.top>below?Math.max(8,r.top-h):Math.min(innerHeight-h-8,r.bottom))+'px'}
 function open(){if(disabled||!items.length)return;(button.closest('dialog[open]')||document.body).append(list);list.hidden=false;button.setAttribute('aria-expanded','true');position();document.addEventListener('pointerdown',outside,true);window.addEventListener('resize',position);window.addEventListener('scroll',position,true);list.children[index]?.focus()}
 button.onclick=()=>list.hidden?open():close();function key(e){if(e.key==='Escape'&&!list.hidden){e.preventDefault();e.stopPropagation();close();button.focus();return}if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();if(list.hidden){open();return}let i=[...list.children].indexOf(document.activeElement);i=e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;list.children[i]?.focus()}}button.addEventListener('keydown',key);list.addEventListener('keydown',key);wrap.append(text,button);Object.defineProperty(wrap,'disabled',{get:()=>disabled,set:v=>{disabled=!!v;button.disabled=disabled;if(disabled)close()}});render();return wrap
}
function rating(value){const n=Number(value)||0;return `<strong class="gui-rating ${n>=90?'high':n>=80?'mid':n>=70?'fair':n>=60?'low':'weak'}">${n}</strong>`}
function traits(name,colored=false){const o=officers[name];return o?[o.domestic_skill,o.military_skill].filter(Boolean).map(s=>{
 const skill=s.skill_id+(['','Ⅰ','Ⅱ','Ⅲ'][s.level]||s.level);
 return colored?`<span class="gui-skill gui-skill-${s.level}">${skill}</span>`:skill
}).join(' · '):''}
function showOfficer(name,unit){const o=officers[name];if(!o)return;const d=document.createElement('dialog');d.className='gui-officer';
 const card=document.createElement('div');card.className='gui-card';
 const portrait=document.createElement('img');portrait.className='gui-card-bg';
 portrait.src='assets/portraits/full/'+name+'.jpg';portrait.alt=name;portrait.title='点击看大图';portrait.style.cursor='zoom-in';
 portrait.onclick=()=>{const big=document.createElement('dialog');big.className='gui-portrait';const img=document.createElement('img');img.src='assets/portraits/full/'+name+'.jpg';img.alt=name;big.append(img);big.onclick=()=>big.close();big.onclose=()=>big.remove();document.body.append(big);big.showModal()};
 card.append(portrait);
 if(o.faction){const seal=document.createElement('div');seal.className='gui-seal';seal.textContent=o.faction.charAt(0);card.append(seal)}
 const text=document.createElement('div');text.className='gui-card-text';
 const title=document.createElement('h2');title.textContent=name;text.append(title);
 if(unit){const type=typeof types!=='undefined'&&types[unit.k];const sub=document.createElement('p');sub.className='gui-sub';sub.textContent=[typeof level==='function'?'Lv'+level(unit.xp):'',type?type+'兵':''].join(' ').trim();if(sub.textContent)text.append(sub)}
 const stats=document.createElement('div');stats.className='gui-stats';for(const [label,key] of [['统帅','command'],['武力','strength'],['智力','intelligence'],['政治','politics']]){const cell=document.createElement('div');cell.innerHTML='<span class="gui-stat-label">'+label+'</span>'+rating(o[key]);stats.append(cell)}text.append(stats);
 for(const s of [o.domestic_skill,o.military_skill].filter(Boolean)){const book=skillBook.find(x=>x.name===s.skill_id);const p=document.createElement('p');p.className='gui-skill-line';const badge=document.createElement('span');badge.className='gui-skill gui-skill-'+s.level;badge.textContent=`${s.skill_id}${['','Ⅰ','Ⅱ','Ⅲ'][s.level]||s.level}`;p.append(badge,document.createTextNode(` · ${book?.description||''} ${book?.values_by_level?.[s.level]??''}${book?.effect_key?.endsWith('_pct')?'%':''}（候选）`));text.append(p)}
 if(unit){
  const aura=document.createElement('p');aura.className='gui-skill-line gui-aura';
  aura.textContent=['t','poli'].map((key,i)=>{
   const effect=auraEffect(unit,key);
   return ['统帅','政治'][i]+'光环 '+reach(unit,key)+' 格'+(effect.source?' · '+generals[effect.source.id]+' 加成 +'+(effect.value-unit[key]).toFixed(1):'')
  }).join('　');
  text.append(aura)
 }
 const close=document.createElement('button');close.type='button';close.textContent='关闭';close.onclick=()=>d.close();text.append(close);card.append(text);d.append(card);d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})}
function guiMeter(label,n,max,kind){n=Math.max(0,Number(n)||0);max=Math.max(0,Number(max)||0);const fmt=x=>Number(x.toFixed(2));return `<span class="gui-meter ${kind}"><span>${label} ${fmt(n)}/${fmt(max)}</span><span class="gui-track"><span style="width:${max?Math.min(100,n/max*100):0}%"></span></span></span>`}
function xpMeter(u){const l=level(u.xp),base=l*(l-1)/2;return guiMeter('经验',u.xp-base,l,'xp')}
function orgMeter(u){return guiMeter('组织',u.org,u.cap,'org')}
