const venue='https://www.olg.ca/en/about/charitable-bingo-gaming/about-charitable-bingo-gaming.html'
const sports='https://www.proline.ca/'
const games=[
 ...window.draws.map(r=>[...r,'Draws']),
 ...window.instants.map(r=>[...r,'Scratch tickets']),
 ...window.casino,
 ...['PROLINE','PROLINE+'].map((name,i)=>[name,null,i?'Online • event-based':'Retail • event-based','Predict a listed sporting outcome. All legs of a standard parlay must win. Voids follow market rules.','Stake multiplied by accepted decimal odds for a winning single.','For a win-or-lose single, multiply the true win probability by decimal odds. The true probability is unknown.',i?'https://prolineplus.olg.ca/':sports,'Sports']),
 ['POOLS',5,'Per event card','Pick a winner for each matchup. Covering both sides costs extra.','Most correct picks share the pool.','Depends on other entries, results and pool size.','https://www.olg.ca/content/dam/olg/web/product/learn/video-tutorials/eng/2025/How_to_play_Pools.pdf','Sports'],
 ...[['Paper bingo','Mark called numbers on paper and claim the required pattern.'],['eBingo','Electronic cards track calls against the session pattern.'],['TapTix','Reveal an electronic break-open ticket and compare symbols to its prize chart.'],['Paper break-open','Open tabs and compare the symbols with the ticket legend.'],['Play On Demand','Select a game and stake on the centre terminal. Cash wins credit the account.']].map(([name,rule],i)=>[name,null,i<2?'Scheduled sessions':'On demand',rule,i<2?'Session prizes for completing patterns.':'Cash awards follow the local prize chart.','Ask the centre for its prize schedule and odds. No single rate across locations.',i===4?'https://about.olg.ca/charitable-bingo-gaming/games/pod/':venue,'Bingo & more'])
]
const el=id=>document.getElementById(id)
let category='All',limit=20
for(const name of new Set(['All',...games.map(r=>r[7])])){
 const button=document.createElement('button')
 button.textContent=name
 button.onclick=()=>{category=name;refresh()}
 el('filters').insertBefore(button,el('sort'))
}
function refresh(reset=true){
 if(reset)limit=20
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===category))
 const query=el('q').value.trim().toLowerCase()
 const rows=games.filter(r=>(category==='All'||r[7]===category)&&r.join(' ').toLowerCase().includes(query))
 const order=el('sort').selectedIndex
 if(order)rows.sort((a,b)=>order===1?a[0].localeCompare(b[0]):a[1]==null?Number(b[1]!=null):b[1]==null?-1:(a[1]-b[1])*(order===2?1:-1))
 el('count').textContent=rows.length?rows.length+' entries • Starting prices in CAD • Selected online titles only':'No matches. Try another name or category.'
 el('list').replaceChildren()
 for(const [name,price,time,rule,prize,ret,url,type] of rows.slice(0,limit)){
 const card=document.createElement('details')
 const rate=ret.match(/[\d.]+%(?:–[\d.]+%)?/)?.[0]
 card.innerHTML='<summary><i></i><b></b><span></span><span></span><span></span></summary><div class="info"><div><small>How it works</small><p></p></div><div><small>Prizes</small><p></p></div><div><small>Expected return</small><p></p></div><a target="_blank" rel="noopener">Official game information ↗</a></div>'
 const values=[({'Draws':'#','Online slots':'7','Online instant':'✦','Sports':'★','Scratch tickets':'✳'})[type]||'◎',name,time,price==null?'Price varies / unverified':'From $'+price,(rate?(ret.includes('pool')?'Pool ':'Return ')+rate:'Return varies / unverified'),rule,prize,ret]
 card.querySelectorAll('i,b,span,p').forEach((n,i)=>n.textContent=values[i])
 card.querySelector('a').href=url
 el('list').append(card)
 }
 el('more').hidden=rows.length<=limit
}
el('more').onclick=()=>{limit+=20;refresh(false)}
el('q').oninput=()=>refresh()
el('sort').onchange=()=>refresh()
refresh()
