const money=new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'})
function numberInput(value,min,max,oninput,integer=true){
 const input=document.createElement('input')
 input.type='text'
 input.inputMode=integer?'numeric':'decimal'
 input.required=true
 const format=number=>String(number).replace(/^\d+/,digits=>digits.replace(/\B(?=(\d{3})+(?!\d))/g,','))
 input.value=format(value)
 input.addEventListener('focus',()=>{
   if(input.validity.valid)input.value=input.value.replaceAll(',','')
 })
 input.addEventListener('blur',()=>{
   if(input.validity.valid)input.value=format(input.value.trim().replaceAll(',',''))
 })
 input.addEventListener('input',()=>{
   const raw=input.value.trim()
   const number=Number(raw.replaceAll(',',''))
   const valid=/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)
     && number>=min && number<=max && (!integer||Number.isInteger(number))
   input.setCustomValidity(valid?'':`Enter ${integer?'a whole number':'a number'} from ${format(min)} to ${format(max)}.`)
   oninput()
 })
 return input
}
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
 area.innerHTML=`<div class="controls"><label>Plays </label><button type="button">Reset</button></div>
 <div class="totals" aria-live="polite"></div>
 <div class="params"></div>
 <table><thead><tr><th>Tier</th><th>Chance</th><th>Prize ($)</th></tr></thead><tbody></tbody></table>
 <label class="outcome">Possible outcome · one win<select><option value="-1">No prize</option></select><output></output></label><p class="note"></p><a target="_blank" rel="noopener">Prize table ↗</a>`
 let recalculate
 const plays=numberInput(1,1,1000000,()=>recalculate())
 get('.controls label').append(plays)
 const chooser=document.createElement('select')
 const pickResult=get('.pick-result')
 if(Object.keys(variants).length){
   chooser.setAttribute('aria-label','Play type')

   for(const key of Object.keys(variants))chooser.add(new Option(key,key))
   get('.pick-controls').prepend(chooser)
 }
 get('.picker button').onclick=()=>{
   const pick={...model.pick,...variants[chooser.value]?.pick}
   const lines=generatePick(pick).map((line,i,all)=>{
     const row=document.createElement('span')
     row.textContent=all.length>1?`Line ${i+1} · ${line}`:line
     return row
   })
   if(model.pickNote){
     const note=document.createElement('small')
     note.textContent=model.pickNote
     lines.push(note)
   }
   pickResult.replaceChildren(...lines)
 }
 const read=input=>input.validity.valid?Number(input.value.replaceAll(',','')):null
 function setup(){
   const spec=variants[chooser.value]||model
   const price=spec.price??model.price??base
   const inputs=spec.inputs||[]
   const params=get('.params')
   const body=get('tbody')
   const lines=model.pick?.lines??1
   get('th:nth-child(2)').textContent=lines>1?'Per line¹':'Per play'
   const caption=document.createElement('caption')
   caption.textContent=lines>1?'¹ '+lines+' lines per play. '+(lines===4?'Bonus rows per line per extra draw.':'Early Bird odds per play.'):''
   get('table caption')?.remove()
   if(lines>1)get('table').prepend(caption)
   const custom=new Map()
   const outcome=get('.outcome select')
   const outcomeResult=get('.outcome output')
   outcome.length=1
   outcome.onchange=update
   params.replaceChildren()
   get('.note').textContent=spec.note||model.note
   get('.calc a').href=spec.source||model.source
   function update(){
     const numbers=Array.from(params.querySelectorAll('input'),read)
     const n=read(plays)
     const invalid=()=>{outcomeResult.textContent='';get('.totals').textContent='Check highlighted values';get('.preview').textContent='Check inputs'}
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
         const input=numberInput(custom.has(i)?custom.get(i)??'':value,0,1e12,()=>{
           custom.set(i,read(input))
           update()
         },false)
         input.setAttribute('aria-label',label+' prize in dollars')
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
     outcomeResult.textContent=money.format(paid)+' back · '+money.format(paid-cost)+' net'
     const cents=(rate*100).toLocaleString('en-CA',{minimumFractionDigits:1,maximumFractionDigits:1})
     get('.preview').innerHTML=`<span class="gauge" style="--fill:${Math.min(100,rate*100)}%"></span>≈ ${cents}¢ / $1`
     get('.totals').innerHTML=`<div><small>Spent</small>${money.format(cost)}</div><div><small>Avg. back</small>${money.format(gross)}</div><div><small>Avg. net</small>${money.format(net)}</div><div class="scale"><span style="width:${Math.min(rate*100,100)}%"></span></div><small>${cents}% est. return · ${money.format(price)} per play</small>`
   }
   for(const [text,value,min=0,max=1e10] of inputs){
     const label=document.createElement('label')
     label.textContent=text
     const input=numberInput(value,min,max,update)
     label.append(input);params.append(label)
   }
   recalculate=update
   update()
 }
 chooser.onchange=()=>{
   pickResult.replaceChildren()
   setup()
 }
 get('.controls button').onclick=()=>{
   plays.value='1'
   plays.setCustomValidity('')
   chooser.selectedIndex=0
   chooser.onchange()
 }
 setup()
}
