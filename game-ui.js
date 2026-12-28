'use strict';
const resourceNames={tax:"税",cash:"钱",grain:"粮",res:"预备役",pop:"人口",pros:"繁荣",0:"步装",1:"战马",2:"弓装"};
// 朱印字章（I2）：每项一个红底小方印，写一个字。
const sealChars={tax:'税',pop:'民',pros:'繁',cash:'钱',grain:'粮',res:'备',0:'甲',1:'马',2:'弓'};
function intelligenceHelp(){return `智力影响部队的兵种攻击、兵种防御、地形攻击和地形防御。智力 ${rules.intelligence.neutral} 为中性，具体修正随对手兵种和地形变化。`}
// 与交战公式共用拆解结果，保留四位小数以显示相近智力的差异。
function intelligenceBreakdown(st,target){
 if(!st?.modifiers)return '';
 const labels=[['matchAttack','兵种攻击'],['matchDefense','兵种防御'],['terrainAttack','地形攻击'],['terrainDefense','地形防御']];
 const rows=labels.map(([key,label])=>{
  const m=st.modifiers[key];
  if(!m)return `<div><span>${label}</span><small>待选目标</small></div>`;
  const delta=m.delta;
  return `<div><span>${label}</span><b>${m.base.toFixed(4)} ${delta<0?'−':'+'} ${Math.abs(delta).toFixed(4)} = ${m.value.toFixed(4)}</b></div>`;
 }).join('');
 const name=target?String(target).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])):'未指定目标';
 return `<section class="intelligenceBreakdown"><strong>智力修正 · ${st.intelligence}</strong><small>${name} · 原倍率 ± 增减 = 修正后倍率</small>${rows}</section>`;
}
function chopSeal(ch,label){return `<span class="gui-chop" role="img" aria-label="${label}" title="${label}">${ch}</span>`}
function resourceIcon(key){return chopSeal(sealChars[key]||'钱',resourceNames[key]||'钱')}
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
 // No faction seal: an officer can serve different factions in different scenarios (Charlie, 2026-12-23).
 const text=document.createElement('div');text.className='gui-card-text';
 const title=document.createElement('h2');title.textContent=name;text.append(title);
 if(unit){const type=typeof kindName==='function'&&kindName(unit.k);const sub=document.createElement('p');sub.className='gui-sub';sub.textContent=[typeof level==='function'?'Lv'+level(unit.xp):'',type||''].join(' ').trim();if(sub.textContent)text.append(sub)}
 const stats=document.createElement('div');stats.className='gui-stats';for(const [label,key] of [['统帅','command'],['武力','strength'],['智力','intelligence'],['政治','politics']]){const cell=document.createElement('div');const field={command:'t',politics:'poli'}[key],bonus=unit&&field&&typeof auraEffect==='function'?Math.round(auraEffect(unit,field).value-unit[field]):0;cell.innerHTML='<span class="gui-stat-label">'+label+'</span>'+rating(o[key])+(bonus>0?'<small class="gui-aura-bonus">(+'+bonus+')</small>':'');stats.append(cell)}text.append(stats);
 const intelHelp=document.createElement('p');intelHelp.className='gui-intelligence-help';intelHelp.textContent=intelligenceHelp();text.append(intelHelp);
 for(const s of [o.domestic_skill,o.military_skill].filter(Boolean)){const book=skillBook.find(x=>x.name===s.skill_id);const p=document.createElement('p');p.className='gui-skill-line';const badge=document.createElement('span');badge.className='gui-skill gui-skill-'+s.level;badge.textContent=`${s.skill_id}${['','Ⅰ','Ⅱ','Ⅲ'][s.level]||s.level}`;p.append(badge,document.createTextNode(` · ${book?.description||''} ${book?.values_by_level?.[s.level]??''}${book?.effect_key?.endsWith('_pct')?'%':''}（候选）`));text.append(p)}
 if(o.aptitude){
  const row=document.createElement('div');row.className='gui-stats gui-aptitudes';
  for(const type of aptitudeTypes.filter(Boolean)){
   const cell=document.createElement('div'),grade=o.aptitude[type];
   const seal=document.createElement('span');
   seal.textContent=type[0];
   seal.setAttribute('aria-label',type);
   cell.append(seal,grade);
   cell.title=type==='水军'?'水军适性预留':'攻防 ×'+rules.aptitude[grade];
   row.append(cell)
  }
  text.append(row)
 }
 if(unit){
  const aura=document.createElement('p');aura.className='gui-skill-line gui-aura';
  ['t','poli'].forEach((key,i)=>{
   const effect=auraEffect(unit,key);
   if(i)aura.append(document.createElement('br'));
   aura.append(['统帅','政治'][i]+'光环 '+reach(unit,key)+' 格'+(effect.source?' · '+generals[effect.source.id]+' 加成 +'+Math.round(effect.value-unit[key]):''))
  });
  text.append(aura)
 }
 const close=document.createElement('button');close.type='button';close.textContent='关闭';close.onclick=()=>d.close();text.append(close);card.append(text);d.append(card);d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})}
function guiMeter(label,n,max,kind){n=Math.max(0,Number(n)||0);max=Math.max(0,Number(max)||0);const fmt=x=>Number(x.toFixed(2));return `<span class="gui-meter ${kind}"><span>${label} ${fmt(n)}/${fmt(max)}</span><span class="gui-track"><span style="width:${max?Math.min(100,n/max*100):0}%"></span></span></span>`}
function xpMeter(u){const l=level(u.xp),base=l*(l-1)/2;return guiMeter('经验',u.xp-base,l,'xp')}
function orgMeter(u){return guiMeter('组织',u.org,u.cap,'org')}
