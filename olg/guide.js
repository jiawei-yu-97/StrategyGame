const el=id=>document.getElementById(id)
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
let selected='All'
const games=window.draws.map(([name,price,time,rule,prize,ret,url,face],index)=>({
 name,price,time,rule,prize,ret,url,face,index,
 days:days.filter(day=>time.includes(day)||time.includes('daily'))
}))
for(const day of ['All',...days]){
 const button=document.createElement('button')
 button.textContent=day.slice(0,3)
 button.setAttribute('aria-label',day)
 button.onclick=()=>{selected=day;refresh()}
 el('days').append(button)
}
function ticket({name,price,time,rule,prize,ret,url,face:[amount,label,color],index,days:active}){
 const card=document.createElement('article')
 card.className='ticket'
 card.style.setProperty('--paper',color)

 const schedule=active.length===7?time:!active.length?'With eligible draw':
   `<div class="week" aria-label="${time}">${days.map(day=>`<span aria-hidden="true" class="${active.includes(day)?'on':''}">${day[0]}</span>`).join('')}</div>`
 card.innerHTML=`
 <div class="strip"><div><h2>${name}</h2><span class="big">${amount}</span><small>${label}</small></div>${window.ticketArt(index)}</div>
 <div class="metrics"><strong>${name==='ENCORE'?'Add ':''}$${price}${rule.includes('wager')||name==='PICK-4'?'+':''}</strong>${schedule}</div>
 <div class="picker">
   <div class="pick-controls"><button type="button" aria-label="Quick Pick for ${name}">Quick Pick</button></div>
   <output class="pick-result" aria-live="polite"></output>
 </div>
 <details><summary class="bottom"><span class="preview"></span><b>Odds &amp; prizes</b><span class="plus">+</span></summary>
 <div class="calc"></div><details class="info"><summary>How to play +</summary><b>${time}</b><p>${rule}</p><b>Prizes</b><p>${prize}</p><a target="_blank" rel="noopener" href="${url}">OLG rules ↗</a></details></details>`
 attachCalculator(card,name,price)
 return card
}
const cards=games.map(ticket)
function refresh(){
 for(const b of el('days').children)b.setAttribute('aria-pressed',b.getAttribute('aria-label')===selected)
 const query=el('q').value.trim().toLowerCase()
 const rows=games.filter(g=>(selected==='All'||g.days.includes(selected))&&[g.name,g.rule,g.time,g.prize].join(' ').toLowerCase().includes(query))
 const order=el('sort').selectedIndex
 if(order)rows.sort((a,b)=>order===1?a.name.localeCompare(b.name):(a.price-b.price)*(order===2?1:-1))
 el('list').replaceChildren(...rows.map(g=>cards[g.index]))
 el('empty').hidden=!!rows.length
}
el('q').oninput=refresh
el('sort').onchange=refresh
document.querySelector('header a').onclick=()=>{el('math').open=true}
refresh()
