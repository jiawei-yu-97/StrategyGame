const money=new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'})
function numberInput(value,min,max,oninput,{integer=true,optional=false}={}){
 const input=document.createElement('input')
 input.type='text'
 input.inputMode=integer?'numeric':'decimal'
 input.required=!optional
 const format=number=>String(number).replace(/^\d+/,digits=>digits.replace(/\B(?=(\d{3})+(?!\d))/g,','))
 input.value=format(value??'')
 input.addEventListener('blur',()=>{
   if(input.validity.valid)input.value=format(input.value.trim().replaceAll(',',''))
 })
 input.addEventListener('input',()=>{
   const raw=input.value.trim()
   const number=Number(raw.replaceAll(',',''))
   const valid=(optional&&raw==='')||(/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)
     && number>=min && number<=max && (!integer||Number.isInteger(number)))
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
 <div class="params"></div><details class="advanced" hidden><summary>Advanced</summary><div class="params"></div></details>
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
 const read=input=>{
   if(!input.validity.valid)return null
   return input.value.trim()===''?undefined:Number(input.value.replaceAll(',',''))
 }
 function setup(){
   const spec=variants[chooser.value]||model
   const price=spec.price??model.price??base
   const advanced=get('.advanced')
   const params=get('.params')
   const advancedParams=advanced.querySelector('.params')
   const body=get('tbody')
   const lines=model.pick?.lines??1
   get('th:nth-child(2)').textContent=lines>1?'Per line¹':'Per play'
   const caption=document.createElement('caption')
   caption.textContent=lines>1?'¹ '+lines+' lines per play. '+(lines===4?'Bonus rows per line per extra draw.':'Early Bird odds per play.'):''
   get('table caption')?.remove()
   if(lines>1)get('table').prepend(caption)
   const outcome=get('.outcome select')
   const outcomeResult=get('.outcome output')
   outcome.length=1
   outcome.onchange=update
   params.replaceChildren()
   advancedParams.replaceChildren()
   advanced.open=false
   advanced.hidden=!spec.advanced?.length
   get('.note').textContent=spec.note||model.note
   get('.calc a').href=spec.source||model.source
   function update(){
     const numbers=Array.from(area.querySelectorAll('.params input, .params select'),read)
     const n=read(plays)
     const invalid=()=>{outcomeResult.textContent='';get('.totals').textContent='Check highlighted values';get('.preview').textContent='Check inputs'}
     if(numbers.includes(null)){body.replaceChildren();return invalid()}
     const tiers=spec.compute?spec.compute(numbers):spec.tiers
     body.replaceChildren()
     tiers.forEach(([label,p,value,bonusDraw])=>{
       const row=body.insertRow()
       row.insertCell().textContent=label
       const chance=row.insertCell()
       const chancePerLine=bonusDraw&&p>0?tiers[0][1]/lines:label.startsWith('Early Bird')?p:p/lines
       chance.textContent=odds(chancePerLine)
       if(p>0){
         const bar=document.createElement('small')
         bar.textContent=(100*chancePerLine).toLocaleString('en-CA',{maximumSignificantDigits:3})+'%'
         chance.append(bar)
       }
       row.insertCell().textContent=value.toLocaleString('en-CA',{maximumFractionDigits:2})
     })
     if(n===null)return invalid()
     const {cost,gross,net,rate}=estimate(tiers,price,n)
     const previous=outcome.value
     outcome.length=1
     tiers.forEach(([label,p],i)=>{if(p>0)outcome.add(new Option(label,i))})
     outcome.value=previous
     if(outcome.selectedIndex<0)outcome.selectedIndex=0
     const paid=tiers[outcome.value]?.[2]??0
     outcomeResult.textContent=money.format(paid)+' back · '+money.format(paid-cost)+' net'
     const cents=(rate*100).toLocaleString('en-CA',{minimumFractionDigits:1,maximumFractionDigits:1})
     get('.preview').innerHTML=`<span class="gauge" style="--fill:${Math.min(100,rate*100)}%"></span>≈ ${cents}¢ / $1`
     get('.totals').innerHTML=`<div><small>Spent</small>${money.format(cost)}</div><div><small>Avg. back</small>${money.format(gross)}</div><div><small>Avg. net</small>${money.format(net)}</div><div class="scale"><span style="width:${Math.min(rate*100,100)}%"></span></div><small>${cents}% est. return · ${money.format(price)} per play</small>`
   }
   function addParams(container,inputs=[]){
     for(const [text,value,min=0,max=1e10,options={}] of inputs){
       const label=document.createElement('label')
       label.textContent=text
       let input
       if(options.choices){
         input=document.createElement('select')
         for(const choice of options.choices)input.add(new Option(choice.toLocaleString('en-CA'),choice))
         input.value=value
         input.onchange=update
       }else{
         input=numberInput(value,min,max,update,options)
       }
       label.append(input)
       container.append(label)
     }
   }
   addParams(params,spec.inputs)
   addParams(advancedParams,spec.advanced)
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
