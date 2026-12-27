const money=new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'})
function odds(p){
 if(!p)return '—'
 return '1 in '+(1/p).toLocaleString('en-CA',{maximumFractionDigits:1/p<100?2:0})
}
function estimate(tiers,price,plays){
 const gross=tiers.reduce((sum,[,p,value])=>sum+p*value,0)*plays
 const cost=price*plays
 return {cost,gross,net:gross-cost,rate:gross/cost}
}
function attachCalculator(card,name,base){
 const model=window.models[name]
 const get=selector=>card.querySelector(selector)
 const area=get('.calc')
 const variants=model.variants||{}
 area.innerHTML=`<div class="controls"><label>Plays <input type="number" min="1" max="1000000" value="1" step="1"></label><button type="button">Reset</button></div>
 <div class="options"></div>
 <div class="totals" aria-live="polite"></div>
 <div class="params"></div>
 <table><thead><tr><th>Tier</th><th>Chance</th><th>Prize ($)</th></tr></thead><tbody></tbody></table>
 <label class="outcome">Possible outcome · one win<select><option value="-1">No prize</option></select><output></output></label><p class="note"></p><a target="_blank" rel="noopener">Prize table ↗</a>`
 const plays=get('.controls input')
 const chooser=document.createElement('select')
 if(Object.keys(variants).length){
   chooser.setAttribute('aria-label','Play type')

   for(const key of Object.keys(variants))chooser.add(new Option(key,key))
   get('.options').append(chooser)
 }
 const read=input=>input.value!==''&&input.validity.valid?input.valueAsNumber:null
 function setup(){
   const spec=variants[chooser.value]||model
   const price=spec.price??model.price??base
   const inputs=spec.inputs||[]
   const params=get('.params')
   const body=get('tbody')
   const lines=name==='LOTTO MAX'?4:name==='LOTTARIO'?2:1
   get('th:nth-child(2)').textContent=lines>1?'Per line¹':'Per play'
   const caption=document.createElement('caption')
   caption.textContent=lines>1?'¹ '+lines+' lines per play. '+(lines===4?'Bonus rows per line per extra draw.':'Early Bird odds per play.'):''
   get('table caption')?.remove()
   if(lines>1)get('table').prepend(caption)
   const custom=new Map()
   const outcome=get('.outcome select')
   outcome.length=1
   outcome.onchange=update
   params.replaceChildren()
   get('.note').textContent=spec.note||model.note
   get('.calc a').href=spec.source||model.source
   function update(){
     const numbers=Array.from(params.querySelectorAll('input'),read)
     const n=read(plays)
     const invalid=()=>{get('output').textContent='';get('.totals').textContent='Check highlighted values';get('.preview').textContent='Check inputs'}
     if(numbers.includes(null)){body.replaceChildren();return invalid()}
     const tiers=spec.compute?spec.compute(numbers):spec.tiers
     const adjusted=tiers.map(([label,p,value],i)=>[label,p,custom.has(i)?custom.get(i):value])
     if(!body.contains(document.activeElement)){
       body.replaceChildren()
       tiers.forEach(([label,p,value,editable],i)=>{
         const row=body.insertRow()
         row.insertCell().textContent=label
         const chance=row.insertCell()
         const chancePerLine=name==='LOTTO MAX'&&i>=9?model.tiers[0][1]/lines:label.startsWith('Early Bird')?p:p/lines
         chance.textContent=odds(chancePerLine)
         const bar=document.createElement('small')
         bar.textContent=(100*chancePerLine).toLocaleString('en-CA',{maximumSignificantDigits:3})+'%'
         chance.append(bar)
         const cell=row.insertCell()
         if(!editable){cell.textContent=value.toLocaleString('en-CA',{maximumFractionDigits:2});return}
         const input=document.createElement('input')
         input.type='number';input.min=0;input.max=1e12;input.step='any';input.required=true
         input.value=custom.has(i)?custom.get(i):value
         input.setAttribute('aria-label',label+' prize in dollars')
         input.oninput=()=>{custom.set(i,read(input));update()}
         cell.append(input)
       })
     }
     if(n===null||adjusted.some(([,p,v])=>v===null||!Number.isFinite(v*p)))return invalid()
     const {cost,gross,net,rate}=estimate(adjusted,price,n)
     const previous=outcome.value
     outcome.length=1
     adjusted.forEach(([label,p],i)=>{if(p>0)outcome.add(new Option(label,i))})
     outcome.value=previous
     if(outcome.selectedIndex<0)outcome.selectedIndex=0
     const paid=adjusted[outcome.value]?.[2]??0
     get('output').textContent=money.format(paid)+' back · '+money.format(paid-cost)+' net'
     const cents=(rate*100).toFixed(1)
     get('.preview').innerHTML=`<span class="gauge" style="--fill:${Math.min(100,rate*100)}%"></span>≈ ${cents}¢ / $1`
     get('.totals').innerHTML=`<div><small>Spent</small>${money.format(cost)}</div><div><small>Avg. back</small>${money.format(gross)}</div><div><small>Avg. net</small>${money.format(net)}</div><div class="scale"><span style="width:${Math.min(rate*100,100)}%"></span></div><small>${cents}% est. return · ${money.format(price)} per play</small>`
   }
   for(const [text,value,min=0,max=1e10] of inputs){
     const label=document.createElement('label')
     label.textContent=text
     const input=document.createElement('input')
     Object.assign(input,{type:'number',required:true,value,min,max,step:1,oninput:update})
     label.append(input);params.append(label)
   }
   plays.oninput=update
   update()
 }
 chooser.onchange=setup
 get('.controls button').onclick=()=>{plays.value=1;chooser.selectedIndex=0;setup()}
 setup()
}
