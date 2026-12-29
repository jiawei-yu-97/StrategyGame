'use strict';
// 设计台只读展示。历史任职与剧本配置分别呈现。
(function(root){
 const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const unknown=value=>value===null||value===undefined||value===''?'未知':escapeHtml(value);
 const sourceText=value=>value&&typeof value==='object'?Object.entries(value).map(([k,v])=>({birth:'生年',death:'卒年',origin:'籍贯'}[k]||k)+'：'+v).join(' · '):value;
 function sourceMarkup(value){
  const s=String(value??''),m=s.match(/https?:\/\/[^\s，。；（）]+/);
  if(!m)return unknown(value);
  return escapeHtml(s.slice(0,m.index))+'<a href="'+escapeHtml(m[0])+'" target="_blank" rel="noopener noreferrer">查看出处 ↗</a>'+escapeHtml(s.slice(m.index+m[0].length))
 }
 function bioSources(value){
  if(!value||typeof value!=='object')return sourceMarkup(value);
  return Object.entries(value).map(([k,v])=>escapeHtml({birth:'生年',death:'卒年',origin:'籍贯'}[k]||k)+'：'+sourceMarkup(v)).join(' · ')||'未知'
 }
 function bioValue(person,key){
  const source=person.source&&typeof person.source==='object'?person.source[key]:'';
  const pending=person.fieldStatus?.[key]==='pending'||(!person.fieldStatus?.[key]&&String(source??'').includes('待核'));
  return unknown(person[key])+(person[key]!=null&&pending?' <span class="tag">候选，待核</span>':'')
 }
 function markup(){
  return '<div class="notes"><article id="officer-assignment" style="grid-column:1/-1"><h3>武将分配规则 · 讨论方案</h3>'+
   '<p>当前剧本继续使用明确指定的阵营、驻地与职务。历史履历用于核对资料，不能直接覆盖剧本配置。</p>'+
   '<ol><li>先按剧本开局年代检查已核生卒和活动时间。候选年份与未知项交由人工核对。</li>'+
   '<li>结合当时的任职、活动地区与势力关系提出归属候选，避免用人物最终归属倒推早年。</li>'+
   '<li>有明确史料时优先参考，存在争议或履历空缺时保留未知，由设计者指定。</li>'+
   '<li>生成时检查人物是否重复、地点是否存在及阵营是否有效，再由设计者确认驻城、在野和部队主将。</li></ol>'+
   '<aside>以上是未来生成剧本的讨论方案。自动分配尚未实现，具体优先级、跨区域任职和争议处理仍待确认。</aside>'+
   '<a href="docs/officer-history.md">查看履历与分配说明 →</a></article>'+
   '<article id="officer-history" style="grid-column:1/-1"><h3>全武将履历档案</h3>'+
   '<p>按姓名、史料任职、地区或出处搜索。历史记录与游戏剧本指定分别列出，缺失资料标为未知。</p>'+
   '<div class="row history-filters"><input id="history-query" type="search" aria-label="搜索武将履历" placeholder="姓名、势力、地区、出处">'+
   '<label>历史势力 <select id="history-faction"></select></label>'+
   '<label>历史资料 <select id="history-status"><option value="">全部</option><option value="verified">有已核履历</option><option value="pending">有待核摘录</option><option value="unknown">有未知项</option><option value="none">无已核履历</option></select></label>'+
   '<small id="history-count" aria-live="polite"></small></div>'+
   '<div id="history-list" class="grid"></div><div class="row"><button id="history-prev" type="button">上一页</button><span id="history-page"></span><button id="history-next" type="button">下一页</button></div>'+
   '<style>.history-filters{justify-content:flex-start;margin:12px 0;align-items:end}.history-filters label{display:grid;gap:4px}.history-card{border:1px solid #deded2;border-radius:10px;padding:14px;min-width:0;overflow-wrap:anywhere}.history-card h4{margin:0 0 8px}.history-card ul{padding-left:18px;margin:6px 0}.history-card details{padding:8px 10px;margin:8px 0 0}.history-card small{display:block}</style></article></div>'
 }
 function mount(officers){
  const get=id=>document.getElementById('history-'+id);
  if(!get('list'))return;
  const records=root.OfficerHistory.list(officers);
  const factions=[...new Set(records.flatMap(p=>p.career.filter(c=>c.status==='verified').map(c=>c.faction)).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'zh-CN'));
  get('faction').replaceChildren(new Option('全部',''),...factions.map(f=>new Option(f,f)),new Option('未知','__unknown'));
  let page=0;
  const size=36;
  function draw(){
   const query=get('query').value.trim().toLocaleLowerCase(),faction=get('faction').value,status=get('status').value;
   const filtered=records.filter(p=>{
    const text=[p.name,p.faction,p.origin,p.birth,p.death,sourceText(p.source),p.missingReason,...p.career.flatMap(c=>Object.values(c)),...(p.gameReferences||[]).flatMap(r=>Object.values(r))].join(' ').toLocaleLowerCase();
    const hasUnknown=['birth','death','origin'].some(k=>p[k]==null||p.fieldStatus?.[k]==='pending')||
     !p.career.some(c=>c.status==='verified')||p.career.some(c=>c.status==='verified'&&['from','to','faction','region','role'].some(k=>c[k]==null));
    return (!query||text.includes(query))&&(!status||(status==='unknown'?hasUnknown:status==='none'?!p.career.some(c=>c.status==='verified'):p.career.some(c=>(c.status==='verified'?'verified':'pending')===status)))&&
     (!faction||(faction==='__unknown'?!p.career.some(c=>c.status==='verified'&&c.faction):p.career.some(c=>c.status==='verified'&&c.faction===faction)))
   });
   const pages=Math.max(1,Math.ceil(filtered.length/size));page=Math.min(page,pages-1);
   get('count').textContent=filtered.length+' / '+records.length+' 人';
   get('page').textContent=(page+1)+' / '+pages;
   get('prev').disabled=page===0;get('next').disabled=page>=pages-1;
   get('list').innerHTML=filtered.slice(page*size,(page+1)*size).map(p=>{
    const verified=p.career.filter(c=>c.status==='verified'),pending=p.career.filter(c=>c.status!=='verified');
    const career=verified.length?'<ul>'+verified.map(c=>'<li>'+(c.phase?'<small>阶段：'+unknown(c.phase)+'</small>':'')+unknown(c.from)+' 至 '+unknown(c.to)+' · '+unknown(c.faction)+' · '+unknown(c.region)+' · '+unknown(c.role)+'<small>出处：'+sourceMarkup(c.source)+'</small></li>').join('')+'</ul>':'<p>已核履历未知</p>';
    const excerpts=pending.length?'<details><summary>待核史料摘录（'+pending.length+'）</summary><p>摘录尚未核实，不能直接作为任职或分配依据。</p><ul>'+pending.map(c=>'<li>'+unknown(c.excerpt||c.role)+(c.missingReason?'<small>'+unknown(c.missingReason)+'</small>':'')+'<small>出处：'+sourceMarkup(c.source)+'</small></li>').join('')+'</ul></details>':'';
    const refs=p.gameReferences||[];
    const game=refs.length?'<details><summary>游戏剧本指定（'+refs.length+'）</summary><ul>'+refs.map(r=>'<li>'+unknown(r.title)+' · '+unknown(r.year)+' · '+unknown(r.role)+' · '+unknown(r.faction)+' · '+unknown(r.region)+'</li>').join('')+'</ul></details>':'<small>游戏剧本指定：无记录</small>';
    return '<div class="history-card"><h4>'+escapeHtml(p.name)+'</h4><small>生年 '+bioValue(p,'birth')+' · 卒年 '+bioValue(p,'death')+' · 籍贯 '+bioValue(p,'origin')+'</small><small>生卒籍贯出处：'+bioSources(p.source)+'</small>'+(p.missingReason?'<small>'+unknown(p.missingReason)+'</small>':'')+(verified.length?'<details><summary>已核履历（'+verified.length+'）</summary>'+career+'</details>':career)+excerpts+game+'</div>'
   }).join('')||'<p>未找到匹配档案。</p>';
  }
  for(const id of ['query','faction','status'])get(id).addEventListener(id==='query'?'input':'change',()=>{page=0;draw()});
  get('prev').onclick=()=>{page=Math.max(0,page-1);draw()};
  get('next').onclick=()=>{page++;draw()};
  draw()
 }
 root.OfficerHistoryView={markup,mount}
})(globalThis);
