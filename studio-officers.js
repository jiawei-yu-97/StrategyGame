// 武将编辑面板。修改的数据由工作台统一保存。
window.renderOfficers = function(root, api) {
  const data = api.data.officers;
  const original = JSON.parse(JSON.stringify(officers));
  const fields = [['command','统率'],['strength','武力'],['intelligence','智力'],['politics','政治']];
  const skills = typeof skillBook !== 'undefined' ? skillBook : [];
  function scenariosByName(name){
    const rt=StudioScenarioRuntime, patches=api.data.scenarios, related=[];
    for(const id of new Set([...rt.ids,...Object.keys(patches)])){
      for(const mode of ['full','battle']){
        const v=rt.resolve(id,patches[id],mode),s=v.scenario;
        if(v.roster.some(row=>row[0]===name)||Object.hasOwn(v.stationed||{},name)||Object.hasOwn(v.unaffiliated||{},name)||
          s.governors.includes(name)||s.free.some(t=>String(t).split(/\s+/).includes(name))||
          Object.values(v.districts).some(d=>d[1]===name)){
          related.push([id,s]);break
        }
      }
    }
    return related
  }
  let selected = Object.keys(data)[0] || '', query = '', faction = '', sort = 'name';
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
    .oe .oe-detail{min-width:0}
    .oe small{color:#b6c4b8}.oe h2,.oe h3{color:#ebca8a;margin:0 0 8px}
    .oe .oe-head{display:flex;gap:12px;align-items:flex-start}.oe .oe-head img{width:100px;aspect-ratio:3/4;object-fit:cover;background:#354238}
    .oe .oe-stat{display:grid;grid-template-columns:44px minmax(45px,1fr) 62px;gap:8px;align-items:center;margin:8px 0}
    .oe input[type=range]{width:100%;padding:0;accent-color:#dbb775}
    .oe .oe-block{border-top:1px solid #53645a;margin-top:14px;padding-top:12px}
    .oe .oe-skill{display:grid;grid-template-columns:1fr 80px;gap:8px;margin:5px 0}
    .oe a{color:#edc987}.oe .oe-note{font-size:13px;color:#c3cfbd}
    .oe .oe-crop{display:grid;gap:8px}.oe .oe-crop canvas{width:180px;max-width:100%;aspect-ratio:3/4;touch-action:none;cursor:move;border:1px solid #a88c59}
    .oe .oe-prompts{display:grid;gap:8px}.oe .oe-prompts textarea{width:100%;min-height:110px;resize:vertical;font:inherit;color:inherit;background:#20352e;border:1px solid #64746a;border-radius:5px;padding:8px}
    @media(max-width:700px){.oe .oe-layout{grid-template-columns:1fr}.oe .oe-list{max-height:32vh}}
  </style><section class="oe"><div class="oe-tools">
    <input type="search" class="oe-search" placeholder="搜索姓名、势力或特技" aria-label="搜索武将">
    <select class="oe-faction" aria-label="势力筛选"></select>
    <select class="oe-sort" aria-label="排序"><option value="name">姓名排序</option>${fields.map(([k,n])=>'<option value="'+k+'">'+n+'降序</option>').join('')}</select>
    <button class="oe-new" type="button">新建武将</button><small class="oe-count"></small>
  </div><div class="oe-layout"><div class="oe-list"></div><div class="oe-detail"></div></div></section>`;
  const q = s => root.querySelector(s);
  function image(name) {
    return 'assets/portraits/' + encodeURIComponent(name) + '.jpg' + (portraitVersions.has(name)?'?v='+portraitVersions.get(name):'');
  }
  function changed() { api.changed(); }
  function factions() {
    const vals = [...new Set(Object.values(data).map(o=>o.faction).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
    q('.oe-faction').innerHTML = '<option value="">全部势力</option>' + vals.map(f=>'<option value="'+esc(f)+'">'+esc(f)+'</option>').join('');
    q('.oe-faction').value = faction;
  }
  function list() {
    const term = query.trim().toLowerCase();
    const entries = Object.entries(data).filter(([name,o])=>(!faction || o.faction===faction) &&
      (!term || [name,o.faction,o.domestic_skill?.skill_id,o.military_skill?.skill_id].some(v=>String(v||'').toLowerCase().includes(term))));
    entries.sort(([a,x],[b,y])=> (sort==='name'?0:(y[sort]||0)-(x[sort]||0)) || nameOrder.compare(a,b));
    q('.oe-count').textContent = entries.length+' / '+Object.keys(data).length+' 人';
    q('.oe-list').innerHTML = '<div class="oe-list-title"><span>姓名</span><span>势力</span></div>' + (entries.length ? entries.map(([name,o],i)=>'<button type="button" class="oe-row" data-index="'+i+'" aria-pressed="'+(selected===name)+'"><span>'+esc(name)+'</span><small>'+esc(o.faction)+'</small></button>').join('') : '<small>没有符合条件的武将。</small>');
    q('.oe-list').querySelectorAll('button').forEach((b,i)=>{
      const name=entries[i][0];
      b.onclick=()=>{selected=name;list();detail();q('.oe-row[aria-pressed="true"]')?.focus({preventScroll:true});};
    });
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
    file.onchange=()=>{
      const f=file.files[0], id=++loadId;
      picture=null; controls.hidden=true; status.textContent='';
      if(!f)return;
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
        portraitVersions.set(name,Date.now());
        const head=box.querySelector('.oe-head img');
        if(head){head.style.visibility='';head.src=image(name);}
        list(); status.textContent='头像已保存。'; controls.hidden=true; file.value=''; picture=null;
      } catch(e){status.textContent='上传失败：'+e.message;}
      finally{upload.disabled=false;}
    };
  }
  function detail() {
    const box=q('.oe-detail'), o=data[selected];
    if(!o){box.textContent='请选择武将。';return;}
    const related=scenariosByName(selected);
    box.innerHTML = `<div class="oe-head"><img alt="武将头像"><div><h2>${esc(selected)}</h2>
      <label>势力 <input class="oe-edit-faction" value="${esc(o.faction)}" maxlength="30"></label>
      </div></div>
      <div class="oe-block oe-prompts"><h3>头像提示词</h3>
      <p class="oe-note">游戏头像为 240 × 320 像素，高清头像为 600 × 800 像素，均为 3:4。生成后可在下方裁切导入。</p>
      <small>一段版随原图发送一次。两段版先随原图发送第 1 段，再对生成图发送第 2 段。</small>
      ${portraitPrompts(selected,o.faction).map(([label,value],i)=>`<label>${label}</label><textarea readonly data-prompt="${i}" aria-label="${label}提示词">${esc(value)}</textarea><button type="button" class="oe-prompt-copy" data-index="${i}">复制${label.split(' · ').pop()}</button>`).join('')}
      <small class="oe-prompt-status" role="status"></small></div>
      <div class="oe-block oe-crop"><h3>本地头像</h3>
      <input type="file" accept="image/*" class="oe-file" aria-label="选择头像图片">
      <div class="oe-crop-controls" hidden><canvas width="240" height="320" class="oe-canvas" aria-label="头像裁切预览"></canvas>
      <p class="oe-note">拖动预览调整位置，滑动缩放裁切区域。</p>
      <label>缩放 <input class="oe-zoom" type="range" min="1" max="4" step=".01" value="1"></label>
      <button type="button" class="oe-upload">确认裁切并上传</button></div><small class="oe-upload-status" role="status"></small></div>
      <div class="oe-block"><h3>四维属性</h3>${fields.map(([k,n])=>`<label class="oe-stat"><span>${n}</span><input type="range" min="0" max="100" data-range="${k}" value="${o[k]}"><input type="number" min="0" max="100" data-num="${k}" value="${o[k]}"></label>`).join('')}</div>
      <div class="oe-block"><h3>特技</h3>${skillControl(o,'domestic_skill','domestic','内政特技')}${skillControl(o,'military_skill','military','军事特技')}</div>
      <div class="oe-block"><h3>剧本关联</h3><p class="oe-note">${related.length?related.map(([,s])=>esc(s.title)).join('、'):'暂无开局名单关联'}</p></div>
      <div class="oe-block oe-actions"><button type="button" class="oe-copy">复制武将</button><button type="button" class="oe-restore" ${original[selected]?'':'disabled'}>恢复原值</button></div>`;
    const img=box.querySelector('img'); img.src=image(selected); img.onerror=()=>{img.onerror=null;img.style.visibility='hidden';};
    bindPrompts(box);
    bindCrop(box, selected);
    box.querySelector('.oe-edit-faction').onchange=e=>{o.faction=e.target.value.trim()||o.faction;e.target.value=o.faction;changed();factions();list();const prompts=portraitPrompts(selected,o.faction).map(([,value])=>value);box.querySelectorAll('[data-prompt]').forEach((field,i)=>{field.value=prompts[i];field.defaultValue=prompts[i];});};
    for(const [k] of fields) {
      const range=box.querySelector('[data-range="'+k+'"]'), num=box.querySelector('[data-num="'+k+'"]');
      const set=v=>{o[k]=Math.max(0,Math.min(100,Math.round(Number(v)||0)));range.value=num.value=o[k];changed();if(sort===k)list();};
      range.oninput=()=>set(range.value);
      num.onchange=()=>set(num.value);
    }
    box.querySelectorAll('[data-skill]').forEach(el=>el.onchange=()=>{o[el.dataset.skill]=el.value?{skill_id:el.value,level:1}:null;changed();list();detail();});
    box.querySelectorAll('[data-level]').forEach(el=>el.onchange=()=>{if(o[el.dataset.level])o[el.dataset.level].level=Number(el.value);changed();detail();});
    box.querySelector('.oe-copy').onclick=()=>add(o);
    box.querySelector('.oe-restore').onclick=()=>{if(original[selected] && confirm('恢复此武将的原始属性？')){data[selected]=JSON.parse(JSON.stringify(original[selected]));changed();factions();list();detail();}};
  }
  function add(source) {
    const name=(prompt(source?'输入复制后的武将姓名':'输入新武将姓名','')||'').trim();
    if(!name)return;
    if(Object.hasOwn(data,name)){alert('该姓名已存在');return;}
    if(['__proto__','constructor','prototype'].includes(name)){alert('请使用其他姓名');return;}
    data[name]=source?JSON.parse(JSON.stringify(source)):{faction:'中立',command:50,strength:50,intelligence:50,politics:50,domestic_skill:null,military_skill:null};
    selected=name;query='';faction='';q('.oe-search').value='';changed();factions();list();detail();
  }
  q('.oe-search').oninput=e=>{query=e.target.value;list();};
  q('.oe-faction').onchange=e=>{faction=e.target.value;list();};
  q('.oe-sort').onchange=e=>{sort=e.target.value;list();};
  q('.oe-new').onclick=()=>add(null);
  factions();list();detail();
};
