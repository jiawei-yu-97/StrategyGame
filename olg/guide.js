const el=id=>document.getElementById(id)
function refresh(){
 const query=el('q').value.trim().toLowerCase()
 const rows=window.draws.filter(r=>r.slice(0,6).join(' ').toLowerCase().includes(query))
 const order=el('sort').selectedIndex
 if(order)rows.sort((a,b)=>order===1?a[0].localeCompare(b[0]):(a[1]-b[1])*(order===2?1:-1))
 el('count').textContent=query ? rows.length+' of '+window.draws.length+' entries' : (rows.length-1)+' draw games + ENCORE add-on • CAD'
 el('list').replaceChildren()
 for(const [name,price,time,rule,prize,ret,url] of rows){
 const card=document.createElement('details')
 const rate=ret.match(/[\d.]+%(?:–[\d.]+%)?/)?.[0]
 card.innerHTML='<summary><i></i><b></b><span></span><span></span><span></span></summary><div class="info"><div><small>How it works</small><p></p></div><div><small>Prizes</small><p></p></div><div><small>Expected return</small><p></p></div><a target="_blank" rel="noopener">Official game information ↗</a></div>'
 const values=[name==="ENCORE"?"+":"#",name,time,(name==="ENCORE"?"Add $":"From $")+price,(rate?(ret.includes('pool')?'Pool ':'Return ')+rate:'Return varies / unverified'),rule,prize,ret]
 card.querySelectorAll('i,b,span,p').forEach((n,i)=>n.textContent=values[i])
 card.querySelector('a').href=url
 el('list').append(card)
 }
}
el('q').oninput=()=>refresh()
el('sort').onchange=()=>refresh()
refresh()
