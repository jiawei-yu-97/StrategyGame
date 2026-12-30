// 规则编辑和交战试算。规则副本由工作台管理。
window.renderRules=(root,api)=>{
 const clone=x=>JSON.parse(JSON.stringify(x));
 const combatLabels={commandRate:'统帅每点加成',experienceRate:'经验每级加成',guardRate:'亲兵贡献比例',intelligence:'智力修正',neutral:'中性值',scale:'智力跨度',amplitude:'曲线幅度',defenseWeight:'兵种防御权重',governorCommand:'太守统帅城防加成',rate:'每点加成'};
 const names=['步兵','骑兵','弓兵','运输队'];
 const labels={aptitude:'兵种适性倍率',hold:'控城轮数',damage:'伤害系数',troopReference:'兵力基准',troopExponent:'兵力指数',march:'移动相关参数',fatigue:'急行消耗',assault:'强攻倍率',training:'训练上限',aura:'光环门槛',guards:'亲卫人数与效率',unitCap:'部队兵力上限',cargo:'运输队载量',siteStorage:'据点仓储上限',grain:'粮食',cash:'钱',gear:'每种兵装',hunger:'断粮惩罚',crit:'暴击',move:'移动力',range:'射程',attack:'攻击',defense:'防御',match:'兵种克制',costs:'行动组织消耗',org:'组织度',disrupt:'震慑',base:'基础值',top:'增量',from:'起点',span:'跨度',power:'指数',mult:'倍率',cap:'上限',attack:'攻击',defence:'防御',recover:'恢复',rest:'休整',loss:'损失系数',politics:'政治修正',production:'生产',civilian:'平民口粮',garrison:'驻军口粮',field:'野战口粮',departure:'离城行粮',capacity:'粮仓容量',granary:'粮仓加成',initial:'初始粮倍数',price:'粮价',buyLimit:'购买上限',cavalry:'骑兵耗粮倍率',carryDays:'携粮天数',shareDefault:'默认外调比例',lossPerStep:'每格运输损耗',lossCap:'运输损耗上限'};
 Object.assign(labels,{cash:'资金（贯）',carryDays:'携粮回合数',price:'基础粮价（每贯粮数）',grainTax:'默认征粮率',civilInitialTurns:'初始民粮回合数',civilLoss:'民粮每回合损耗率',farmProduction:'农田产量加成',politicsProduction:'政治每点农业产量加成',famineLoss:'粮荒人口损失系数',priceCurve:'民粮回合数与粮价倍率',populationGrowth:'基础人口增长率',populationRecruitImpact:'征兵人口影响倍数',politicsEffect:'政治每点修正',taxNeutral:'繁荣平衡税率',taxMax:'税率上限',draftDefault:'默认征兵比例（万分比）',draftMax:'征兵比例上限（万分比）',taxProsperity:'税率对繁荣影响',politicsProsperity:'政治对繁荣影响',cityPopulationCaps:'城市人口上限',small:'小型',medium:'中型',large:'大型'});
 Object.assign(labels,{legacyCashDivisor:'旧剧本资金换算系数',draftProsperityPoints:'征兵比例与繁荣变化',civilGrainEffects:'民粮储备与人口、繁荣影响',salaryPerSoldier:'士兵每回合军饷（贯）',growthDraftUnits:'征兵比例分母'});
 const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let trial=[{k:0,hp:10000,org:100,t:80,w:75,int:75,p:75,l:1,terrain:'平原'},{k:1,hp:10000,org:100,t:80,w:75,int:75,p:75,l:1,terrain:'平原'}];
 let selectedOfficer=['',''];
 const pathSet=(obj,path,value)=>{let a=obj;for(const k of path.slice(0,-1))a=a[k];a[path.at(-1)]=value};
 function number(value,path,group){
  const positive=['troopReference','span','scale'].includes(path.at(-1))||path[0]==='aptitude'||path[0]==='defense'||(path[0]==='org'&&path[1]==='defence'&&String(path[2])==='0')||(path[0]==='terrain'&&path[2]===1);
  const max=path[0]==='commandRate'?' max="0.02"':path[0]==='guardRate'?' max="1"':'';
  const signed=group==='domesticRules'&&((path[0]==='draftProsperityPoints'&&String(path[2])==='1')||(path[0]==='civilGrainEffects'&&String(path[2])==='2'));
  const min=signed?'-1000000000':positive?'0.000001':'0';
  return `<input type="number" min="${min}"${max} step="any" value="${esc(value)}" data-group="${group}" data-path="${esc(JSON.stringify(path))}" aria-label="${esc(path.join(' '))}">`;
 }
 function tree(obj,path,group){
  if(typeof obj==='number')return number(obj,path,group);
  if(obj===null||typeof obj!=='object')return '';
  return Object.entries(obj).map(([k,v])=>{
   const label=Array.isArray(obj)?(obj.length===4&&path.length===1&&['move','range','attack','defense'].includes(path[0])?names[+k]:`第 ${+k+1} 项`):(combatLabels[k]||labels[k]||k);
   const p=[...path,k];
   return typeof v==='number'?`<label class="sr-field"><span>${esc(label)}</span>${number(v,p,group)}</label>`:
    `<details class="sr-sub"><summary>${esc(label)}</summary><div class="sr-grid">${tree(v,p,group)}</div></details>`;
  }).join('');
 }
 function matrix(title,rows,cols,get,paths,group){
  return `<h3>${title}</h3><div class="sr-scroll"><table><thead><tr><th></th>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r,i)=>`<tr><th>${esc(r)}</th>${cols.map((c,j)=>`<td>${number(get(i,j),paths(i,j),group)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
 }
 function render(){
  const r=api.data.rules, terrains=Object.keys(r.terrain), editableTerrains=terrains.filter(t=>t!=='城寨'&&t!=='戈壁'&&t!=='水域');
  root.innerHTML=`<style>
  .sr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}.sr-field{display:flex;flex-direction:column;gap:4px;min-width:0}.sr-field span,.sr-sub summary{font-size:13px}.sr-field input,.sr-scroll input,.sr-field select{width:100%;min-width:0;box-sizing:border-box;padding:7px;border:1px solid #a6a9aa;border-radius:5px;background:transparent;color:inherit}.sr-sub{grid-column:1/-1;border:1px solid #9996;border-radius:6px;padding:10px}.sr-sub summary{cursor:pointer;font-weight:600}.sr-sub[open] summary{margin-bottom:10px}.sr-scroll{overflow:auto}.sr-scroll table{border-collapse:collapse;width:100%;text-align:center}.sr-scroll td,.sr-scroll th{padding:5px;border:1px solid #9995}.sr-scroll input{min-width:55px}.sr-panel{border:1px solid #9996;border-radius:9px;padding:14px;margin:14px 0}.sr-panel h3{margin:12px 0}.sr-muted{font-size:13px;opacity:.75}.sr-btn{cursor:pointer;padding:7px 12px}.sr-results{overflow:auto}.sr-results table{border-collapse:collapse;width:100%}.sr-results td,.sr-results th{padding:6px;border-bottom:1px solid #9995}
  </style>
  <div class="sr-guide">
   <input type="search" class="sr-search" aria-label="查找规则" placeholder="查找规则或地形 · Enter 跳转">
   <button type="button" data-find>查找下一项</button><small role="status" class="sr-count"></small>
   <button data-jump="0">兵种与地形</button><button data-jump="1">战斗规则</button>
   <button data-jump="2">粮草</button><button data-jump="3">交战试算</button>
  </div>
  <div class="sr-panel"><h2>兵种与交战</h2><p class="sr-muted">攻防为基础倍率。克制在所有地形生效，攻击地形按受击格结算。</p>
  <h3>兵种适性倍率</h3><p class="sr-muted">带队武将按当前兵种的适性同时提高攻击和防御。运输队与无将部队不加成，水军预留。</p><div class="sr-grid">${tree(r.aptitude,['aptitude'],'rules')}</div>
  ${matrix('兵种参数',names,['攻击','防御','移动','射程'],(i,j)=>r[['attack','defense','move','range'][j]][i],(i,j)=>[['attack','defense','move','range'][j],i],'rules')}
  ${matrix('克制矩阵（行攻列守）',names,names,(i,j)=>r.match[i][j],(i,j)=>['match',i,j],'rules')}
  <h3>地形</h3><p class="sr-muted">展开地形调整移动消耗、防御和受击时的攻击倍率。防御覆盖为空时使用地形基础防御。戈壁与草地共用规则，城寨与城池共用规则。</p>
  ${editableTerrains.map(t=>`<details class="sr-sub"><summary>${t==='草地'?'草地 / 戈壁':esc(t)}</summary><div class="sr-grid">${matrix('地形参数',names,['移动消耗','攻击倍率'],(i,j)=>j===0?r.terrain[t][0][i]:r.terrain[t][2][i],(i,j)=>['terrain',t,j===0?0:2,i],'rules')}${`<label class="sr-field"><span>基础防御</span>${number(r.terrain[t][1],['terrain',t,1],'rules')}</label>`}
  ${[0,1,2].map(i=>`<label class="sr-field"><span>${names[i]}防御覆盖（可留空）</span><input type="number" min="0.000001" step="any" data-override="${esc(JSON.stringify(['terrain',t,3,i]))}" value="${esc(r.terrain[t][3]?.[i]??'')}"></label>`).join('')}</div></details>`).join('')}
  </div><div class="sr-panel"><h2>战斗及其他规则</h2><div class="sr-grid">${tree(Object.fromEntries(Object.entries(r).filter(([k])=>!['aptitude','attack','defense','move','range','match','terrain'].includes(k))),[],'rules')}</div></div>
  <div class="sr-panel"><h2>内政参数</h2><div class="sr-grid">${tree(api.data.domesticRules,[],'domesticRules')}</div></div>
  <div class="sr-panel"><h2>粮草参数</h2><div class="sr-grid">${tree(api.data.grain,[],'grain')}</div></div>
  <div class="sr-panel"><h2>交战试算</h2><button data-swap>⇄ 交换攻守</button><div class="sr-duel" aria-live="polite"></div><p class="sr-muted">使用实际战斗公式，比较来源规则与当前编辑值。武将属性按独立部队输入，不计友军光环。射程按所填距离判断。</p>
  <div class="sr-grid sr-sides">${trial.map((u,i)=>`<details open class="sr-sub"><summary>${i?'守方':'攻方'}</summary><div class="sr-grid"><label class="sr-field"><span>选择武将</span><select data-officer="${i}"><option value="">手动输入</option>${Object.keys(api.data.officers).map(n=>`<option value="${esc(n)}" ${selectedOfficer[i]===n?'selected':''}>${esc(n)}</option>`).join('')}</select></label>${[['k','兵种'],['terrain','所在地形'],['hp','兵力'],['org','组织度'],['t','统率'],['w','武力'],['int','智力'],['p','政治'],['l','等级']].map(([k,l])=>`<label class="sr-field"><span>${l}</span>${k==='k'||k==='terrain'?`<select data-trial="${i}:${k}">${(k==='k'?names:terrains).map((n,j)=>`<option value="${esc(k==='k'?j:n)}" ${u[k]===(k==='k'?j:n)?'selected':''}>${esc(n)}</option>`).join('')}</select>`:`<input type="number" min="${k==='hp'||k==='l'?1:0}" ${['t','w','int','p','org'].includes(k)?'max="100"':''} step="any" data-trial="${i}:${k}" value="${u[k]}">`}</label>`).join('')}</div></details>`).join('')}
  <label class="sr-field"><span>距离</span><input type="number" min="1" value="${distance}" data-distance></label>
  <label class="sr-field"><span>行动</span><select data-action>${[[2,'普攻'],[4,'强攻'],[5,'震慑']].map(([v,n])=>`<option value="${v}" ${v===action?'selected':''}>${n}</option>`).join('')}</select></label></div><div class="sr-results"></div></div>
  <button class="sr-btn" data-reset="rules">恢复默认规则</button> <button class="sr-btn" data-reset="grain">恢复默认粮草</button>`;
  results();
 }
 let distance=1,action=2;
 function calculate(r,officerData){
  const [a,b]=trial;
  const kind=u=>u.terrain==='水域'?2:u.k,apt=u=>u.terrain==='水域'?4:u.k;
  const stat=(u,v,i)=>CombatFormula.field(r,CombatFormula.stats(r,{...u,k:kind(u)},u.t,u.p,u.l,aptitudeMultiplier(selectedOfficer[i],apt(u),r,officerData),u.int),kind(u),r.terrain[u.terrain],kind(v),r.terrain[v.terrain]);
  const A=stat(a,b,0),B=stat(b,a,1),legal=distance<=r.range[kind(a)],counter=legal&&!(kind(a)===2&&kind(b)===2)&&distance<=r.range[kind(b)];
  const [n,loss]=legal?CombatFormula.hit(r,a,b,A,B,action):[0,0];
  const back=counter?CombatFormula.hit(r,b,a,B,A)[0]:0;
  return [A.atk.toFixed(3),A.def.toFixed(3),B.atk.toFixed(3),B.def.toFixed(3),Math.round(CombatFormula.troops(r,a.hp)),legal?'可攻击':'超出射程',n,loss,counter?back:'无反击',A.modifiers,B.modifiers];
 }
 function results(){
  const el=root.querySelector('.sr-results');if(!el)return;
  try{
   const a=calculate(rules,officers),b=calculate(api.data.rules,api.data.officers);
   const duel=root.querySelector('.sr-duel');
   const side=(i,loss)=>{
    const n=selectedOfficer[i],picture=api.portraitNames?.includes(n);
    return `<div>${picture?'<img alt="" src="assets/portraits/'+encodeURIComponent(n)+'.jpg">':'<b>'+names[trial[i].k][0]+'</b>'}
     <span>${i?'守':'攻'} · ${esc(n||names[trial[i].k])}<small>${esc(trial[i].terrain)} · ${trial[i].hp} 人</small></span>
     <strong>${typeof loss==='number'?'减兵 '+loss:loss}</strong></div>`;
   };
   duel.innerHTML=side(0,b[8])+'<em>战</em>'+side(1,b[5]==='可攻击'?b[6]:b[5]);
   el.innerHTML=`<table><thead><tr><th>项目</th><th>修改前</th><th>当前</th></tr></thead><tbody>${['攻方攻击','攻方防御','守方攻击','守方防御','攻方有效兵力','射程判定','目标减兵','目标组织损失','反击减兵'].map((n,i)=>`<tr><th>${n}</th><td>${esc(a[i])}</td><td>${esc(b[i])}</td></tr>`).join('')}</tbody></table>`;
   const rows=[['matchAttack','兵种攻击'],['matchDefense','兵种防御'],['terrainAttack','地形攻击'],['terrainDefense','地形防御']];
   const fmt=m=>m?m.base.toFixed(3)+' → '+m.value.toFixed(3):'待选目标';
   el.innerHTML+='<h3>当前智力修正</h3><table><thead><tr><th>项目</th><th>攻方</th><th>守方</th></tr></thead><tbody>'+rows.map(([key,label])=>'<tr><th>'+label+'</th><td>'+fmt(b[9]?.[key])+'</td><td>'+fmt(b[10]?.[key])+'</td></tr>').join('')+'</tbody></table>';
  }catch(e){root.querySelector('.sr-duel').textContent='';el.textContent='参数无法计算，请检查输入。'}
 }
 let hit=-1;
 function findRule(next){
  const term=root.querySelector('.sr-search').value.trim();
  const matches=term?[...root.querySelectorAll('.sr-panel :is(summary,h2,h3,th,.sr-field>span)')].filter(el=>el.textContent.includes(term)):[];
  root.querySelector('.sr-match')?.classList.remove('sr-match');
  hit=next&&matches.length?(hit+1)%matches.length:-1;
  root.querySelector('.sr-count').textContent=term?(hit<0?matches.length+' 项':(hit+1)+' / '+matches.length):'';
  if(hit<0)return;
  const target=matches[hit];
  for(let p=target.closest('details');p;p=p.parentElement.closest('details'))p.open=true;
  target.classList.add('sr-match');target.scrollIntoView({block:'center',inline:'nearest'});
 }
 root.onkeydown=e=>{
  if(e.key==='Enter'&&e.target.matches('.sr-search')&&!e.isComposing)findRule(true)
 };
 root.oninput=e=>{
  const el=e.target;
  if(el.dataset.path==='["commandRate"]'){
   el.setCustomValidity(el.valueAsNumber>=.02?'统帅每点加成须小于 0.02':'');
  }
  if(el.matches?.('.sr-search')){findRule(false);return}
  if(el.dataset.group&&el.value!==''&&el.validity.valid&&Number.isFinite(el.valueAsNumber)){
   pathSet(api.data[el.dataset.group],JSON.parse(el.dataset.path),el.valueAsNumber);
   api.data.rules.terrain.城寨=api.data.rules.terrain.城池;api.data.rules.terrain.戈壁=api.data.rules.terrain.草地;api.data.rules.terrain.水域=api.data.rules.terrain.平原;api.changed();results();
  }else if(el.dataset.override){
   const path=JSON.parse(el.dataset.override),t=api.data.rules.terrain[path[1]];
   if(!el.validity.valid||el.valueAsNumber<0)return;
   t[3]??={};if(el.value==='')delete t[3][path[3]];else if(Number.isFinite(el.valueAsNumber))t[3][path[3]]=el.valueAsNumber;
   api.data.rules.terrain.城寨=api.data.rules.terrain.城池;api.data.rules.terrain.戈壁=api.data.rules.terrain.草地;api.data.rules.terrain.水域=api.data.rules.terrain.平原;
   api.changed();results();
  }else if(el.dataset.officer!==undefined){
   const i=Number(el.dataset.officer),o=api.data.officers[el.value];selectedOfficer[i]=el.value;
   if(o)Object.assign(trial[i],{t:o.command,w:o.strength,int:o.intelligence,p:o.politics});render()
  }else if(el.dataset.trial){if(!el.validity.valid||el.value==='')return;const [i,k]=el.dataset.trial.split(':');trial[i][k]=k==='terrain'?el.value:Number(el.value);results()}
  else if(el.hasAttribute('data-distance')){distance=Math.max(1,Number(el.value)||1);results()}
  else if(el.hasAttribute('data-action')){action=Number(el.value);results()}
 };
 root.onclick=e=>{
  const btn=e.target.closest('button');if(!btn)return;
  if(btn.dataset.jump!==undefined){root.querySelectorAll('.sr-panel')[btn.dataset.jump].scrollIntoView();return}
  if(btn.dataset.find!==undefined){findRule(true);return}
  if(btn.dataset.swap!==undefined){trial.reverse();selectedOfficer.reverse();render();return}
  const reset=e.target.closest('[data-reset]')?.dataset.reset;if(!reset)return;
  api.data[reset]=clone(reset==='rules'?rules:Grain.config);
  api.data.rules.terrain.城寨=api.data.rules.terrain.城池;api.data.rules.terrain.戈壁=api.data.rules.terrain.草地;api.data.rules.terrain.水域=api.data.rules.terrain.平原;api.changed();render();
 };
 render();
};
