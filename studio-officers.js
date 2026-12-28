// 武将编辑面板。修改的数据由工作台统一保存。
window.renderOfficers = function(root, api) {
  const data = api.data.officers;
  const original = JSON.parse(JSON.stringify(officers));
  const fields = [['command','统率'],['strength','武力'],['intelligence','智力'],['politics','政治']];
  const officerTypes = aptitudeTypes.filter(Boolean);
  const aptitudeGrades = Object.keys(api.data.rules.aptitude || {});
  const skills = typeof skillBook !== 'undefined' ? skillBook : [];
  function scenariosByName(name){
    const rt=StudioScenarioRuntime, patches=api.data.scenarios, related=[];
    for(const {id} of rt.catalog(patches)){
      const v=rt.resolve(id,patches[id]),s=v.scenario;
      if(v.roster.some(row=>row[0]===name)||Object.hasOwn(v.stationed||{},name)||Object.hasOwn(v.unaffiliated||{},name)||
          s.governors.includes(name)||s.free.some(t=>String(t).split(/\s+/).includes(name))||
          Object.values(v.districts).some(d=>d[1]===name)){
        related.push([id,s])
      }
    }
    return related
  }
  const selectableNames = typeof historicalOfficerNames !== 'undefined' ? new Set(historicalOfficerNames) : new Set(Object.keys(data));
  let selected = [...selectableNames][0] || Object.keys(data)[0] || '', query = '', faction = '', sort = 'name', promptTab = 0, gallery = false, missingOnly = false;
  const checked = new Set(), portraits = new Set(api.portraitNames || []);
  let visibleEntries = [];
  const portraitVersions = new Map();
  function portraitPrompts(name, faction) {
    const frame='三国策略游戏武将头像，竖幅 3:4，输出 600 × 800 像素，缩小到 240 × 320 像素时五官仍清晰。头部和上胸的近景。头部连同帽子或头盔占画面高度约一半，帽顶接近上边缘，不露腰、手和手臂。只有一个人，无文字、边框和水印。';
    const style='精细的写实数字油画，明确的笔触，暖色面部高光和深冷阴影，服饰色彩浓郁，背景为蓝紫和暖褐色的柔和云雾笔触。表情沉稳，嘴自然闭合。东汉末年中国人的东亚面孔和自然肤色。';
    const person='人物为'+name+'，所属势力为'+faction+'。';
    const preserve='编辑提供的剧照，保留演员的脸型、五官、年龄、胡须、帽子和服饰，去除字幕、台标和水印。参考图没有胡须就保持无须，绝不添加、加长或加浓胡须。';
    return [
      ['有参考图 · 一段版',frame+style+person+preserve+'一次完成改绘和头肩取景，直接输出最终头像。原图人物较远时，放大主体并裁去多余背景，保持帽顶完整。'],
      ['有参考图 · 两段版 1/2 改绘',frame+style+person+preserve],
      ['有参考图 · 两段版 2/2 头肩构图',person+'编辑第一步的结果，只放大并调整为头肩像。保持脸型、五官、年龄、胡须、服饰、光线、背景和画风完全不变，不要重画或美化。'+frame],
      ['无参考图 · 直接生成',frame+style+person+'根据人物的身份、年龄、性格和生平设计符合东汉末年时代的服饰与头饰。胡须依人物描述绘制，未描述胡须时保持无须。']
    ];
  }
  function bindPrompts(box) {
    box.querySelectorAll('.oe-prompt-copy').forEach(button=>{
      button.onclick=async()=>{
        const field=box.querySelector('[data-prompt="'+button.dataset.index+'"]');
        const status=box.querySelector('.oe-prompt-status');
        try {
          if(!navigator.clipboard?.writeText)throw new Error('clipboard unavailable');
          await navigator.clipboard.writeText(field.value);
          status.textContent='提示词已复制。';
        } catch(e) {
          field.focus();field.select();
          status.textContent='已选中提示词，请按 Ctrl/Cmd+C 复制。';
        }
      };
    });
  }
  const nameOrder = new Intl.Collator('zh-CN', {collation:'pinyin', sensitivity:'base'});
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  root.innerHTML = `<style>
    .oe{color:inherit;display:grid;gap:14px}.oe *{box-sizing:border-box}
    .oe button,.oe input,.oe select{font:inherit;color:inherit;border:1px solid #64746a;background:#20352e;border-radius:5px;padding:7px 9px;min-width:0}
    .oe button{cursor:pointer}.oe button:hover,.oe button[aria-pressed=true]{border-color:#e3bd79;color:#f3d397}
    .oe .oe-tools,.oe .oe-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    .oe .oe-layout{display:grid;grid-template-columns:minmax(220px,300px) minmax(0,1fr);gap:16px;align-items:start}
    .oe .oe-list,.oe .oe-detail{border:1px solid #53645a;border-radius:8px;padding:12px;background:#172721}
    .oe .oe-list{display:grid;align-content:start;gap:4px;max-height:72vh;overflow:auto}
    .oe .oe-list-title{font-weight:700;color:#ebca8a;padding:2px 4px 7px;display:grid;grid-template-columns:1fr auto;gap:8px}
    .oe .oe-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,auto);align-items:center;gap:8px;text-align:left;width:100%;padding:7px 9px}
    .oe .oe-row span,.oe .oe-row small{overflow-wrap:anywhere}
    .oe .oe-row[aria-pressed=true]{background:#3a4938;border-color:#e3bd79}
    .oe .oe-detail{min-width:0;display:grid;grid-template-columns:minmax(240px,1fr) minmax(260px,1fr);gap:16px}.oe-main,.oe-portrait{min-width:0}.oe-list-item{display:flex;align-items:center}.oe-list-item .oe-row{flex:1}.oe-gallery .oe-row img{width:42px;height:56px;object-fit:cover}.oe-tabs,.oe-bulk{display:flex;gap:6px;flex-wrap:wrap}.oe-bulk{display:block;padding:10px 0}.oe-bulk summary{cursor:pointer;color:#ebca8a}.oe-bulk-fields{display:grid;gap:7px;margin-top:8px}.oe-bulk-fields label{display:grid;gap:4px}.oe .oe-gallery{grid-template-columns:repeat(auto-fill,minmax(125px,1fr))}.oe-gallery .oe-list-item{align-items:start}.oe-gallery .oe-row{display:flex;flex-direction:column;align-items:stretch}.oe-gallery .oe-row img{width:100%;height:auto;aspect-ratio:3/4;object-fit:cover}.oe-mini-stats{display:grid;gap:2px;font-size:11px}.oe-mini-stats span{display:flex;align-items:center;gap:3px}.oe-mini-stats meter{width:100%;min-width:20px}.oe-tabs button[aria-pressed=true]{border-color:#e3bd79}
    .oe small{color:#b6c4b8}.oe h2,.oe h3{color:#ebca8a;margin:0 0 8px}
    .oe .oe-head{display:flex;gap:12px;align-items:flex-start}.oe .oe-head img{width:100px;aspect-ratio:3/4;object-fit:cover;background:#354238}
    .oe .oe-stat{display:grid;grid-template-columns:44px minmax(45px,1fr) 62px;gap:8px;align-items:center;margin:8px 0}
    .oe input[type=range]{width:100%;padding:0;accent-color:#dbb775}
    .oe .oe-block{border-top:1px solid #53645a;margin-top:14px;padding-top:12px}
    .oe .oe-skill{display:grid;grid-template-columns:1fr 80px;gap:8px;margin:5px 0}
    .oe .oe-aptitudes{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:8px}.oe .oe-aptitudes label{display:grid;gap:4px;min-width:0}.oe .oe-aptitudes select{width:100%}
    .oe a{color:#edc987}.oe .oe-note{font-size:13px;color:#c3cfbd}
    .oe .oe-crop{display:grid;gap:8px}.oe .oe-compare{display:flex;gap:12px;align-items:start}.oe .oe-compare figure{margin:0;min-width:0}.oe .oe-current{width:120px;max-width:100%;aspect-ratio:3/4;object-fit:cover;background:#354238}.oe .oe-crop canvas{width:180px;max-width:100%;aspect-ratio:3/4;touch-action:none;cursor:move;border:1px solid #a88c59}
    .oe .oe-prompts{display:grid;gap:8px}.oe .oe-prompts textarea{width:100%;min-height:110px;resize:vertical;font:inherit;color:inherit;background:#20352e;border:1px solid #64746a;border-radius:5px;padding:8px}
    @media(max-width:1000px){.oe .oe-detail{grid-template-columns:1fr}}@media(max-width:700px){.oe .oe-layout{grid-template-columns:1fr}.oe .oe-list{max-height:32vh}}
  </style><section class="oe"><div class="oe-tools">
    <input type="search" class="oe-search" placeholder="搜索姓名、势力或特技" aria-label="搜索武将">
    <select class="oe-faction" aria-label="势力筛选"></select>
    <select class="oe-sort" aria-label="排序"><option value="name">姓名排序</option>${fields.map(([k,n])=>'<option value="'+k+'">'+n+'降序</option>').join('')}</select>
    <button class="oe-new" type="button">新建武将</button><button type="button" class="oe-view">画廊</button><label><input type="checkbox" class="oe-missing">缺失头像</label><small class="oe-count"></small>
  </div><div class="oe-layout"><div><details class="oe-bulk"><summary>批量修改（已选 <span class="oe-selected-count"></span>）</summary><div class="oe-bulk-fields"><button type="button" class="oe-select-visible">全选结果</button><button type="button" class="oe-clear">清空</button><input class="oe-bulk-faction" placeholder="势力（留空不修改）"><select class="oe-bulk-stat"><option value="">不修改属性</option>${fields.map(([k,n])=>'<option value="'+k+'">'+n+'</option>').join('')}</select><input class="oe-bulk-value" type="number" min="0" max="100" placeholder="属性值"><select class="oe-bulk-skill"><option value="">不修改特技</option><option value="domestic_skill">内政特技</option><option value="military_skill">军事特技</option></select><label>特技内容 <select class="oe-bulk-skill-value"><option value="">清空该类特技</option></select></label><label>特技等级 <select class="oe-bulk-level"><option>1</option><option>2</option><option>3</option></select></label><button type="button" class="oe-apply">应用到已选武将</button></div></details><div class="oe-list"></div></div><div class="oe-detail"></div></div></section>`;
  const q = s => root.querySelector(s);
  function image(name) {
    return 'assets/portraits/' + encodeURIComponent(name) + '.jpg' + (portraitVersions.has(name)?'?v='+portraitVersions.get(name):'');
  }
  function changed() { api.changed(); }
  function factions() {
    const vals = [...new Set(Object.values(data).map(o=>o.faction).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
    q('.oe-faction').innerHTML = '<option value="">全部势力</option>' + vals.map(f=>'<option value="'+esc(f)+'">'+esc(f)+'</option>').join('');
    if(!vals.includes(faction))faction='';
    q('.oe-faction').value = faction;
  }
  function list() {
    const term = query.trim().toLowerCase();
    const entries = Object.entries(data).filter(([name,o])=>(selectableNames.has(name) || name===selected) && (!faction || o.faction===faction) && (!missingOnly || !portraits.has(name)) &&
      (!term || [name,o.faction,o.domestic_skill?.skill_id,o.military_skill?.skill_id].some(v=>String(v||'').toLowerCase().includes(term))));
    entries.sort(([a,x],[b,y])=> (sort==='name'?0:(y[sort]||0)-(x[sort]||0)) || nameOrder.compare(a,b));
    visibleEntries = entries;
    q('.oe-count').textContent = entries.length+' / '+Object.keys(data).length+' 人';
    const container=q('.oe-list'); container.classList.toggle('oe-gallery',gallery);
    container.innerHTML=entries.length?entries.map(([name,o],i)=>{
      const picture=portraits.has(name)?'<img loading="lazy" alt="" src="'+image(name)+'">':'<span class="oe-empty">暂无头像</span>';
      const stats=gallery&&fields.map(([key,label])=>'<span>'+label[0]+'<meter min="0" max="100" value="'+o[key]+'"></meter>'+o[key]+'</span>').join('');
      return '<div class="oe-list-item"><input type="checkbox" data-check="'+i+'" aria-label="选择 '+esc(name)+'" '+(checked.has(name)?'checked':'')+'>'+
        '<button type="button" class="oe-row" data-index="'+i+'" aria-pressed="'+(selected===name)+'">'+
        (gallery?picture:'')+'<span>'+esc(name)+'</span><small>'+esc(o.faction)+'</small>'+
        (gallery?'<span class="oe-mini-stats">'+stats+'</span>':'')+'</button></div>';
    }).join(''):'<small>没有符合条件的武将。</small>';
    container.querySelectorAll('.oe-row').forEach(b=>{
      b.onclick=()=>{
        selected=entries[Number(b.dataset.index)][0];
        container.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
        b.setAttribute('aria-pressed','true');detail();
      };
      b.onkeydown=e=>{
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();moveSelection(e.key==='ArrowDown'?1:-1,true)}
      };
    });
    container.querySelectorAll('[data-check]').forEach(b=>b.onchange=()=>{const name=entries[Number(b.dataset.check)][0];b.checked?checked.add(name):checked.delete(name);q('.oe-selected-count').textContent=checked.size+' 人';});
    container.querySelectorAll('img').forEach(img=>{const fallback=()=>{img.style.display='none';if(!img.parentNode.querySelector('.oe-empty'))img.insertAdjacentHTML('afterend','<span class="oe-empty">暂无头像</span>');};img.addEventListener('error',fallback,{once:true});if(img.complete&&img.naturalWidth===0)fallback();});
    q('.oe-selected-count').textContent=checked.size+' 人';q('.oe-select-visible').onclick=()=>{entries.forEach(([name])=>checked.add(name));list();};
  }
  function moveSelection(delta, focus=false) {
    if(!visibleEntries.length)return;
    const index=visibleEntries.findIndex(([name])=>name===selected);
    const next=index<0?(delta>0?0:visibleEntries.length-1):Math.max(0,Math.min(visibleEntries.length-1,index+delta));
    selected=visibleEntries[next][0];list();detail();
    const row=q('.oe-row[aria-pressed="true"]');
    if(row){row.scrollIntoView({block:'nearest'});if(focus)row.focus({preventScroll:true});}
  }
  function skillControl(o,key,category,label) {
    const current=o[key], choices=skills.filter(s=>s.category===category);
    const skill=choices.find(s=>s.name===current?.skill_id);
    return '<div><b>'+label+'</b><div class="oe-skill"><select data-skill="'+key+'" aria-label="'+label+'"><option value="">无</option>'+
      choices.map(s=>'<option value="'+esc(s.name)+'" '+(s.name===current?.skill_id?'selected':'')+'>'+esc(s.name)+'</option>').join('')+
      '</select><select data-level="'+key+'" aria-label="'+label+'等级" '+(!current?'disabled':'')+'>'+
      [1,2,3].map(n=>'<option '+(n===current?.level?'selected':'')+'>'+n+'</option>').join('')+'</select></div>'+
      (skill?'<p class="oe-note">'+esc(skill.description)+' · '+esc(({planned:'计划',proposal:'提案',future:'暂缓',implemented:'已实装'})[skill.status]||skill.status)+' · 当前等级数值 '+esc(skill.values_by_level?.[current.level] ?? '—')+'</p>':'')+'</div>';
  }
  function bindCrop(box, name) {
    const file=box.querySelector('.oe-file'), controls=box.querySelector('.oe-crop-controls');
    const canvas=box.querySelector('canvas'), zoom=box.querySelector('.oe-zoom');
    const status=box.querySelector('.oe-upload-status'), upload=box.querySelector('.oe-upload');
    let picture=null, cx=0, cy=0, dragging=null, loadId=0;
    function rect() {
      const w=picture.naturalWidth, h=picture.naturalHeight;
      const width=Math.min(w,h*3/4)/Number(zoom.value), height=width*4/3;
      cx=Math.max(width/2,Math.min(w-width/2,cx));
      cy=Math.max(height/2,Math.min(h-height/2,cy));
      return [cx-width/2,cy-height/2,width,height];
    }
    function draw(target=canvas) {
      if(!picture)return;
      const r=rect();
      target.getContext('2d').drawImage(picture,...r,0,0,target.width,target.height);
    }
    const drop=box.querySelector('.oe-drop');
    drop.onclick=()=>file.click();
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};
    drop.ondragleave=()=>drop.classList.remove('over');
    drop.ondrop=e=>{
      e.preventDefault();drop.classList.remove('over');
      loadImage(e.dataTransfer.files[0]);
    };
    box.onpaste=e=>{
      const f=Array.from(e.clipboardData.files).find(item=>item.type.startsWith('image/'));
      if(f){e.preventDefault();loadImage(f)}
    };
    file.onchange=()=>loadImage(file.files[0]);
    function loadImage(f){
      if(!f||upload.disabled)return;
      const id=++loadId;
      picture=null; controls.hidden=true; status.textContent='';
      const url=URL.createObjectURL(f), img=new Image();
      img.onload=()=>{
        URL.revokeObjectURL(url);
        if(id!==loadId)return;
        picture=img; cx=img.naturalWidth/2; cy=img.naturalHeight/2;
        zoom.value='1'; controls.hidden=false; draw();
      };
      img.onerror=()=>{URL.revokeObjectURL(url);if(id===loadId)status.textContent='无法读取图片。';};
      img.src=url;
    };
    zoom.oninput=()=>draw();
    canvas.onpointerdown=e=>{
      if(!picture)return;
      canvas.setPointerCapture(e.pointerId);
      dragging=[e.clientX,e.clientY,cx,cy];
    };
    canvas.onpointermove=e=>{
      if(!dragging||!picture)return;
      const r=rect(), scale=r[2]/canvas.getBoundingClientRect().width;
      cx=dragging[2]-(e.clientX-dragging[0])*scale;
      cy=dragging[3]-(e.clientY-dragging[1])*scale; draw();
    };
    canvas.onpointerup=canvas.onpointercancel=()=>{dragging=null;};
    upload.onclick=async()=>{
      if(!picture)return;
      if(location.protocol==='file:'){status.textContent='请通过本地编辑器服务器打开工作台后上传。';return;}
      upload.disabled=true; status.textContent='正在上传…';
      try {
        const full=document.createElement('canvas'); full.width=600; full.height=800; draw(full);
        const response=await fetch('/api/portrait',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({name,small:canvas.toDataURL('image/jpeg',.92),full:full.toDataURL('image/jpeg',.94)})});
        const result=await response.json();
        if(!response.ok||!result.ok)throw new Error(result.error||'上传失败');
        portraitVersions.set(name,Date.now()); portraits.add(name);
        if(Array.isArray(api.portraitNames) && !api.portraitNames.includes(name)) api.portraitNames.push(name);
        if(selected===name)box.querySelectorAll('.oe-head img,.oe-current').forEach(img=>{img.style.visibility='';img.src=image(name)});
        list(); status.textContent='头像已保存。'; controls.hidden=true; file.value=''; picture=null;
      } catch(e){status.textContent='上传失败：'+e.message;}
      finally{upload.disabled=false;}
    };
  }
  function detail() {
    const box=q('.oe-detail'), o=data[selected];
    if(!o){box.textContent='请选择武将。';return;}
    const related=scenariosByName(selected);
    box.innerHTML = `<div class="oe-main"><div class="oe-head">${portraits.has(selected)?'<img alt="武将头像">':'<span class="oe-empty oe-detail-empty">暂无头像</span>'}<div><h2>${esc(selected)}</h2>
      <label>势力 <input class="oe-edit-faction" value="${esc(o.faction)}" maxlength="30"></label>
      </div></div>
      <div class="oe-block"><h3>四维属性</h3>${fields.map(([k,n])=>`<label class="oe-stat"><span>${n}</span><input type="range" min="0" max="100" data-range="${k}" value="${o[k]}"><input type="number" min="0" max="100" data-num="${k}" value="${o[k]}"></label>${k==='intelligence'?'<p class="oe-note">主将智力影响野战中的兵种攻击、防御及地形攻击、防御修正。双方分别计算，具体数值可在部队详情查看。</p>':''}`).join('')}</div>
      <div class="oe-block"><h3>兵种适性</h3><div class="oe-aptitudes">${officerTypes.map(type=>`<label><span>${esc(type)}</span><select data-aptitude="${esc(type)}">${aptitudeGrades.map(grade=>`<option value="${esc(grade)}" ${(o.aptitude?.[type]||'C')===grade?'selected':''}>${esc(grade)}</option>`).join('')}</select></label>`).join('')}</div></div>
      <div class="oe-block"><h3>特技</h3>${skillControl(o,'domestic_skill','domestic','内政特技')}${skillControl(o,'military_skill','military','军事特技')}</div>
      <div class="oe-block"><h3>剧本关联</h3><p class="oe-note">${related.length?related.map(([,s])=>esc(s.title)).join('、'):'暂无开局名单关联'}</p></div>
      <div class="oe-block oe-actions"><button type="button" class="oe-copy">复制武将</button><button type="button" class="oe-restore" ${original[selected]?'':'disabled'}>恢复原值</button><button type="button" class="oe-prev">上一位</button><button type="button" class="oe-next">下一位</button></div></div><div class="oe-portrait">      <div class="oe-block oe-prompts"><h3>头像提示词</h3>
      <p class="oe-note">游戏头像为 240 × 320 像素，高清头像为 600 × 800 像素，均为 3:4。生成后可在下方裁切导入。</p>
      <small>一段版随原图发送一次。两段版先随原图发送第 1 段，再对生成图发送第 2 段。</small>
      <div class="oe-tabs">${["一段版","两段版","无参考图"].map((label,i)=>`<button type="button" data-tab="${i}" aria-pressed="${promptTab===i}">${label}</button>`).join("")}</div>${portraitPrompts(selected,o.faction).map(([label,value],i)=>`<div data-prompt-panel="${i}" ${((promptTab===0&&i===0)||(promptTab===1&&(i===1||i===2))||(promptTab===2&&i===3))?"":"hidden"}><label>${label}</label><textarea readonly data-prompt="${i}" aria-label="${label}提示词">${esc(value)}</textarea><button type="button" class="oe-prompt-copy" data-index="${i}">复制${label.split(' · ').pop()}</button></div>`).join('')}
      <small class="oe-prompt-status" role="status"></small></div>
      <div class="oe-block oe-crop"><h3>本地头像</h3>
      <button type="button" class="oe-drop">选择图片或拖到这里<small>也可在武将详情中粘贴图片</small></button>
      <input hidden type="file" accept="image/*" class="oe-file" aria-label="选择头像图片">
      <div class="oe-crop-controls" hidden><div class="oe-compare"><figure><img class="oe-current" alt="当前头像"><figcaption>当前头像</figcaption></figure><figure><canvas width="240" height="320" class="oe-canvas" aria-label="头像裁切预览"></canvas><figcaption>新头像预览</figcaption></figure></div>
      <p class="oe-note">拖动预览调整位置，滑动缩放裁切区域。</p>
      <label>缩放 <input class="oe-zoom" type="range" min="1" max="4" step=".01" value="1"></label>
      <button type="button" class="oe-upload">确认裁切并上传</button></div><small class="oe-upload-status" role="status"></small></div>
</div>`;
    const img=box.querySelector('.oe-head img'); if(img){img.style.display='none';img.addEventListener('load',()=>{if(img.naturalWidth)img.style.display='block';},{once:true});img.src=image(selected);img.addEventListener('error',()=>{img.style.display='none';if(!box.querySelector('.oe-detail-empty'))img.insertAdjacentHTML('afterend','<span class="oe-empty oe-detail-empty">暂无头像</span>');},{once:true});if(img.complete&&img.naturalWidth===0){img.dispatchEvent(new Event('error'));}}
    bindPrompts(box);
    box.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
      promptTab=Number(b.dataset.tab);
      box.querySelector('.oe-prompt-status').textContent='';
      box.querySelectorAll('[data-tab]').forEach(tab=>tab.setAttribute('aria-pressed',String(Number(tab.dataset.tab)===promptTab)));
      box.querySelectorAll('[data-prompt-panel]').forEach(panel=>{const i=Number(panel.dataset.promptPanel);panel.hidden=!((promptTab===0&&i===0)||(promptTab===1&&(i===1||i===2))||(promptTab===2&&i===3));});
    });
    box.querySelector('.oe-prev').onclick=()=>moveSelection(-1);box.querySelector('.oe-next').onclick=()=>moveSelection(1);
    const current=box.querySelector('.oe-current');current.src=image(selected);current.addEventListener('error',()=>{current.style.display='none';},{once:true});if(current.complete&&current.naturalWidth===0)current.style.display='none';
    bindCrop(box, selected);
    box.querySelector('.oe-edit-faction').onchange=e=>{o.faction=e.target.value.trim()||o.faction;e.target.value=o.faction;changed();factions();list();const prompts=portraitPrompts(selected,o.faction).map(([,value])=>value);box.querySelectorAll('[data-prompt]').forEach((field,i)=>{field.value=prompts[i];field.defaultValue=prompts[i];});};
    for(const [k] of fields) {
      const range=box.querySelector('[data-range="'+k+'"]'), num=box.querySelector('[data-num="'+k+'"]');
      const set=v=>{o[k]=Math.max(0,Math.min(100,Math.round(Number(v)||0)));range.value=num.value=o[k];changed();if(sort===k)list();};
      range.oninput=()=>set(range.value);
      num.onchange=()=>set(num.value);
    }
    box.querySelectorAll('[data-skill]').forEach(el=>el.onchange=()=>{o[el.dataset.skill]=el.value?{skill_id:el.value,level:1}:null;changed();list();detail();});
    box.querySelectorAll('[data-aptitude]').forEach(el=>el.onchange=()=>{o.aptitude??=Object.fromEntries(officerTypes.map(type=>[type,'C']));o.aptitude[el.dataset.aptitude]=el.value;changed();});
    box.querySelectorAll('[data-level]').forEach(el=>el.onchange=()=>{if(o[el.dataset.level])o[el.dataset.level].level=Number(el.value);changed();detail();});
    box.querySelector('.oe-copy').onclick=()=>add(o);
    box.querySelector('.oe-restore').onclick=()=>{if(original[selected] && confirm('恢复此武将的原始属性？')){data[selected]=JSON.parse(JSON.stringify(original[selected]));changed();factions();list();detail();}};
  }
  function add(source) {
    const name=(prompt(source?'输入复制后的武将姓名':'输入新武将姓名','')||'').trim();
    if(!name)return;
    if(Object.hasOwn(data,name)){alert('该姓名已存在');return;}
    if(['__proto__','constructor','prototype'].includes(name)){alert('请使用其他姓名');return;}
    data[name]=source?JSON.parse(JSON.stringify(source)):{faction:'中立',command:50,strength:50,intelligence:50,politics:50,aptitude:Object.fromEntries(officerTypes.map(type=>[type,'C'])),domestic_skill:null,military_skill:null};
    selected=name;query='';faction='';missingOnly=false;q('.oe-missing').checked=false;q('.oe-search').value='';changed();factions();list();detail();
  }
  q('.oe-search').oninput=e=>{query=e.target.value;list();};
  q('.oe-faction').onchange=e=>{faction=e.target.value;list();};
  q('.oe-sort').onchange=e=>{sort=e.target.value;list();};
  q('.oe-new').onclick=()=>add(null);
  q('.oe-view').onclick=e=>{
    gallery=!gallery;e.target.textContent=gallery?'名单':'画廊';list();alignSelection();
  };q('.oe-missing').onchange=e=>{missingOnly=e.target.checked;list();};q('.oe-clear').onclick=()=>{checked.clear();list();};
  const bulkSkill=q('.oe-bulk-skill'),bulkChoice=q('.oe-bulk-skill-value'),bulkLevel=q('.oe-bulk-level');
  bulkChoice.onchange=()=>{bulkLevel.disabled=!bulkChoice.value||bulkChoice.value==='-'};
  bulkSkill.onchange=()=>{
    const category=bulkSkill.value==='domestic_skill'?'domestic':'military';
    bulkChoice.disabled=!bulkSkill.value;
    bulkChoice.innerHTML='<option value="" disabled selected>请选择特技</option><option value="-">清空该类特技</option>'+
      skills.filter(s=>s.category===category).map(s=>'<option value="'+esc(s.name)+'">'+esc(s.name)+'</option>').join('');
    bulkLevel.disabled=true;
  };
  bulkSkill.onchange();
  q('.oe-apply').onclick=()=>{
    if(!checked.size){alert('请先勾选武将');return}
    const f=q('.oe-bulk-faction').value.trim(),k=q('.oe-bulk-stat').value,v=q('.oe-bulk-value');
    const sk=bulkSkill.value,sv=bulkChoice.value,level=Number(bulkLevel.value);
    if(!f&&!k&&!sk){alert('请选择要修改的内容');return}
    if(k&&(!v.value||!v.reportValidity())){v.focus();return}
    if(sk&&!sv){bulkChoice.focus();return}
    checked.forEach(name=>{
      const o=data[name];if(!o)return;
      if(f)o.faction=f;
      if(k)o[k]=v.valueAsNumber;
      if(sk)o[sk]=sv==='-'?null:{skill_id:sv,level};
    });
    changed();factions();list();detail();
  };
  factions();list();detail();
  function alignSelection(){
    const active=q('.oe-row[aria-pressed=true]'),container=q('.oe-list');
    if(active)container.scrollTop+=active.getBoundingClientRect().top-container.getBoundingClientRect().top-6;
  }
  alignSelection();
};
