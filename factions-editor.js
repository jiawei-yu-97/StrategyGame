// 势力颜色 tab of editor.html. Mount it once with FactionEditor.mount(container).
// Draft model: clicks change a draft only. 保存 writes the draft to localStorage (Factions.KEY, which every
// game page reads) and downloads faction-colors.json. 打开 reads such a file into the draft; it stays
// unsaved until 保存.
(function(){
const F=window.Factions,FILE='faction-colors.json';
const FACES={shu:'刘备',wei:'曹操',wu:'孙权',yuan:'袁绍'},SHORT={shu:'刘',wei:'曹',wu:'孙',yuan:'袁'};
const CSS=`
.fe-root{max-width:1040px;margin:0 auto;padding:18px;color:#f1e4c6;font:14px/1.5 system-ui,"PingFang SC",sans-serif}
.fe-root h2{margin:0 0 4px;font:700 24px "Songti SC",STSong,serif;color:#e2c182;letter-spacing:normal}
.fe-root h3{margin:0;font:700 20px "Songti SC",STSong,serif;letter-spacing:normal}
.fe-root p{margin:0 0 8px}
.fe-root a{color:#e2c182}
.fe-mut{color:#cdb98f;font-size:12px}
.fe-root .fe-sub{margin:22px 0 8px;font:700 18px "Songti SC",STSong,serif;color:#e2c182}
.fe-fac{display:grid;grid-template-columns:220px 1fr;gap:14px;align-items:center;padding:14px;margin:12px 0;background:linear-gradient(#2a1712f2,#1d100cf2);border:1px solid #b8914f;border-radius:6px}
.fe-prev{display:flex;align-items:center;gap:10px;margin-top:8px;flex-wrap:wrap}
.fe-flag{width:34px;height:44px;clip-path:polygon(0 0,100% 0,78% 50%,100% 100%,0 100%);display:grid;place-items:center;font:900 18px "Songti SC",serif;padding-right:6px;box-sizing:border-box}
.fe-dot{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;font:700 13px "Songti SC",serif;box-shadow:0 0 0 1.5px #fff8}
.fe-face{width:34px;height:42px;object-fit:cover;object-position:top;border:2px solid;border-radius:3px;box-sizing:border-box}
.fe-pal{display:grid;grid-template-columns:repeat(8,1fr);gap:6px}
.fe-root button.fe-sw{position:relative;min-width:0;height:38px;border:2px solid transparent;border-radius:5px;cursor:pointer;padding:0 0 2px;font:600 11px "Songti SC",serif;display:flex;align-items:flex-end;justify-content:center}
.fe-root button.fe-sw.on{border-color:#fff4d6;box-shadow:0 0 0 2px #e2c182,0 0 10px #ffdf86aa}
.fe-root button.fe-sw.used::after{content:attr(data-by);position:absolute;top:1px;right:3px;font:700 10px "Songti SC",serif;opacity:.9}
.fe-bar{display:flex;align-items:center;gap:8px;margin:14px 0;padding:10px 14px;background:#0005;border:1px solid #6b5333;border-radius:6px;flex-wrap:wrap}
.fe-root .fe-bar b{font:700 15px "Songti SC",serif}
.fe-bal{flex:1;min-width:120px;height:8px;border-radius:4px}
.fe-others{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.fe-other{display:flex;align-items:center;gap:8px;padding:8px;background:#0005;border:1px solid #6b5333;border-radius:5px}
.fe-other i{width:22px;height:22px;border-radius:4px;flex:none}
.fe-actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:16px}
.fe-root button.act{min-height:34px;padding:0 14px;background:#2b1a12;border:1px solid #b8914f;border-radius:4px;color:#f1e4c6;font:600 14px system-ui;cursor:pointer}
.fe-root button.act:hover{background:#3a2418;color:#f1e4c6;border-color:#b8914f}
.fe-root button.gold,.fe-root button.gold:hover{background:linear-gradient(#c9a35a,#8a6630);color:#2a1508;border-color:#e2c182}
.fe-root code{display:block;white-space:pre-wrap;word-break:break-all;background:#0007;border:1px solid #6b5333;border-radius:4px;padding:8px;font-size:12px;color:#e9dcc0;margin-top:12px}
@media(max-width:700px){.fe-fac{grid-template-columns:1fr}.fe-pal{gap:4px}.fe-root button.fe-sw{height:32px;font-size:0}}
`;
const TEMPLATE=`<div class="fe-root">
<h2>势力颜色</h2>
<p class="fe-mut">每个势力在所有剧本里用同一种颜色（旗帜、部队牌、城池归属、小地图、兵力对比条）。先选下面四个主要势力；其他势力自动分配，会避开你选过的颜色。「保存」把设置写入本浏览器（游戏立即生效，刷新游戏页），并下载 ${FILE}；「打开」读入这个文件。<a href="index.html">返回剧本选择</a></p>
<div data-r="main"></div>
<div class="fe-bar" data-r="bal"></div>
<h3 class="fe-sub">其他势力 · 自动分配</h3>
<div class="fe-others" data-r="others"></div>
<div class="fe-actions"><button class="act gold" data-a="save">保存</button><button class="act" data-a="open">打开</button><button class="act" data-a="undo">放弃修改</button><button class="act" data-a="reset">全部恢复默认</button><button class="act" data-a="copy">复制当前设置</button><span class="fe-mut" data-r="state" role="status"></span></div>
<input type="file" accept=".json,application/json" hidden data-r="file">
<code data-r="out"></code>
</div>`;

// Same key set and values, any order.
const key=o=>JSON.stringify(Object.keys(o).sort().map(k=>[k,o[k]]));
const nameOf=id=>(F.FACTIONS.find(f=>f.id===id)||{}).name||id;
const mains=()=>F.FACTIONS.filter(f=>f.main);

// Validates a faction-colors.json object. Keeps only known faction ids with palette colours.
function parseColors(data){
  if(!data||typeof data!=='object'||data.version!==1||!data.colors||typeof data.colors!=='object'||Array.isArray(data.colors))throw Error('不是势力颜色文件（需要 version 1 和 colors）');
  const ids=new Set(F.FACTIONS.map(f=>f.id)),palette=new Map(F.PALETTE.map(([,h])=>[h.toLowerCase(),h]));
  const colors={};let ignored=0;
  for(const [id,c] of Object.entries(data.colors)){
    const h=typeof c==='string'?palette.get(c.toLowerCase()):undefined;
    if(ids.has(id)&&h)colors[id]=h;else ignored++;
  }
  return {colors,ignored};
}
function download(name,text){
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');
  a.download=name;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

let panel=null;
window.FactionEditor={
  // Renders the panel into container once. A second call returns the same panel.
  mount(container){
    if(panel)return panel;
    if(!document.getElementById('fe-style')){const s=document.createElement('style');s.id='fe-style';s.textContent=CSS;document.head.append(s)}
    const el=document.createElement('div');el.innerHTML=TEMPLATE;panel=el.firstElementChild;container.append(panel);
    // V reads the draft instead of storage, so the previews show unsaved picks. Factions itself is not patched.
    let draft=F.saved(),note='',opened=false;
    const V=Object.create(F);V.saved=()=>draft;
    const r=name=>panel.querySelector(`[data-r="${name}"]`);
    const setColor=(id,c)=>{draft={...draft};if(c)draft[id]=c;else delete draft[id]};
    const dirty=()=>opened||key(draft)!==key(F.saved());

    function render(){
      const m=mains(),owner=new Map(m.map(f=>[V.colorOf(f.id),f]));
      r('main').innerHTML=m.map(f=>{
        const c=V.colorOf(f.id),ink=V.ink(f.name),txt=V.text(f.name);
        const swatches=F.PALETTE.map(([n,h])=>{
          const o=owner.get(h),other=o&&o!==f;
          return `<button class="fe-sw${h===c?' on':''}${other?' used':''}" data-by="${other?SHORT[o.id]:''}" title="${n} ${h}" style="background:${h};color:${F.lum(h)>.6?'#1d100c':'#fff4e0'}" data-id="${f.id}" data-c="${h}">${n}</button>`;
        }).join('');
        return `<div class="fe-fac"><div><h3 style="color:${txt}">${f.name}</h3><div class="fe-mut">${f.note||''}${draft[f.id]?'':' · 默认'}</div>
<div class="fe-prev"><span class="fe-flag" style="background:${c};color:${ink}">${SHORT[f.id]}</span><img class="fe-face" src="assets/portraits/${FACES[f.id]}.jpg" alt="" style="border-color:${c}" onerror="this.style.visibility='hidden'"><span class="fe-dot" style="background:${c};color:${ink}">骑</span><b style="color:${txt};font:700 16px 'Songti SC',serif">${f.aliases[0]}</b></div></div>
<div class="fe-pal">${swatches}</div></div>`;
      }).join('');
      const [a,b]=F.FACTIONS;
      r('bal').innerHTML=`<b style="color:${V.text(a.name)}">刘备军 51000</b><i class="fe-bal" style="background:linear-gradient(to right,${V.colorOf(a.id)} 49%,${V.colorOf(b.id)} 49%)"></i><b style="color:${V.text(b.name)}">曹军 53000</b><span class="fe-mut">兵力对比条预览</span>`;
      r('others').innerHTML=F.FACTIONS.filter(f=>!f.main).map(f=>`<div class="fe-other"><i style="background:${V.colorOf(f.id)}"></i><div><b style="color:${V.text(f.name)}">${f.name}</b><div class="fe-mut">${f.note||f.aliases[0]}</div></div></div>`).join('');
      r('out').textContent=JSON.stringify(Object.fromEntries(m.map(f=>[f.name,V.colorOf(f.id)])));
      const d=dirty(),state=r('state');
      state.textContent=(d?'● 未保存':'已保存')+(note?' · '+note:'');
      state.style.color=d?'#f0c071':'#8fd19b';
    }

    function save(){
      localStorage.setItem(F.KEY,JSON.stringify(draft));
      download(FILE,JSON.stringify({version:1,colors:{...draft},names:Object.fromEntries(Object.keys(draft).map(id=>[id,nameOf(id)]))},null,2));
      opened=false;
      note='回到游戏页刷新即可生效 · 已下载 '+FILE;
    }

    panel.addEventListener('click',e=>{
      const s=e.target.closest('.fe-sw');
      if(s){
        note='';
        const {id,c}=s.dataset,mine=V.colorOf(id);
        // Picking a colour another main faction holds swaps the two.
        const other=mains().find(f=>f.id!==id&&V.colorOf(f.id)===c);
        if(other)setColor(other.id,mine);
        setColor(id,c);render();return;
      }
      const btn=e.target.closest('[data-a]');if(!btn)return;
      note='';
      switch(btn.dataset.a){
        case 'save':save();break;
        case 'open':r('file').click();return;
        case 'undo':draft=F.saved();opened=false;break;
        case 'reset':draft={};break;
        case 'copy':navigator.clipboard?.writeText(r('out').textContent);return;
      }
      render();
    });

    const file=r('file');
    file.addEventListener('change',async()=>{
      const f=file.files[0];file.value='';if(!f)return;
      try{
        const {colors,ignored}=parseColors(JSON.parse(await f.text()));
        draft=colors;opened=true;
        note=`已打开 ${f.name}，忽略 ${ignored} 项（未知势力或颜色不在色板内）`;
      }catch(err){note='打开失败 · '+err.message}
      render();
    });

    render();
    return panel;
  },
};
})();
