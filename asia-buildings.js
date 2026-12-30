'use strict';
globalThis.AsiaBuildings = (() => {
  function create(api){
    const {
      grid:g,editor:E,snapshot,changed,request,locate,status,openPanel,setMapMode,getBox
    }
    =api;
    const $=id=>document.getElementById(id), state=()=>api.getState(), terrain=()=>api.getTerrain();
    let tool='select', selected=-1, hover=-1, moveIndex=-1, operation='', dragging=false, lastState=state();
    const kind=s=>s.port?.kind||s.type;
    const id=()=> 'site:'+(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2));
    const waterOptions=(site)=>{
      const parts=E.footprint(site,g), set=new Set(parts);
      return [...new Set(parts.flatMap(k=>g.neighbors(k)))].filter(k=>!set.has(k)&&E.cell(state(),terrain(),k).water)
    };
    function portFor(site,k){
      const candidate={
        ...site,k
      }, tiles=waterOptions(candidate);
      if(!tiles.length)throw Error('港口或渡口须连接相邻水格');
      return {
        ...site.port,kind:site.port?.kind||tool,water:String(E.cell(state(),terrain(),tiles[0]).water||'水域'),waterTiles:tiles
      };
    }
    function validate(site,index){
      if(state().sites.some((s,i)=>i!==index&&s.k===site.k))throw Error('城关占地重叠');
      E.validateSite(site,{
        sites:state().sites.filter((_,i)=>i!==index)
      },g);
      if(site.port){
        const options=new Set(waterOptions(site));
        if(site.port.waterTiles.some(k=>!options.has(k)))throw Error('港口或渡口须连接相邻水格')
      }
    }
    function commit(site,index,message){
      validate(site,index);
      snapshot();
      if(index<0){
        state().sites.push(site);
        selected=state().sites.length-1
      }
      else{
        state().sites[index]=site;
        selected=index
      }
      E.reconcileWater(state(),g);
      operation='';
      moveIndex=-1;
      changed(message);
      show();
    }
    function at(k){
      const filter=$('siteFilter').value;
      return state().sites.findIndex(s=>s.k>=0&&(!filter||(filter==='port'||filter==='ferry'?s.port?.kind===filter:s.type===filter))&&E.footprint(s,g).includes(k))
    }
    function show(){
      const s=state().sites[selected];
      $('siteDetails').hidden=!s;
      if(!s){
        $('siteInfo').textContent='';
        return
      }
      $('siteName').value=s.name;
      $('siteType').value=s.type;
      $('sitePortKind').value=s.port?.kind||'';
      $('siteCoordinates').textContent='列 '+(s.k%g.n+1)+'，行 '+(Math.floor(s.k/g.n)+1);
      $('siteK').value=s.k;
      $('sitePortFields').hidden=!s.port;
      $('siteRemovePort').hidden=!s.port;
      $('siteWater').value=s.port?.water||'';
      renderWater(s,s.port?.waterTiles||[]);
      $('siteInfo').textContent=[s.zhou,s.unitName,s.county,...(s.aliases||[]),s.confidence,s.note,s.source].filter(Boolean).join(' · ');
    }
    function renderWater(site,selectedTiles){
      const el=$('siteWaterTiles');
      el.replaceChildren();
      for(const k of waterOptions(site)){
        const label=document.createElement('label'), input=document.createElement('input');
        input.type='checkbox';
        input.value=k;
        input.checked=selectedTiles.includes(k);
        label.append(input,document.createTextNode(' 列 '+(k%g.n+1)+'，行 '+(Math.floor(k/g.n)+1)));
        el.append(label)
      }
    }
    function refresh(){
      const replaced=lastState!==state();
      lastState=state();
      if(replaced){
        selected=-1;
        operation='';
        moveIndex=-1;
        dragging=false
      }
      const sites=state().sites;
      if(selected>=sites.length)selected=-1;
      const q=$('siteSearch').value.trim().toLocaleLowerCase(),filter=$('siteFilter').value,box=getBox();
      const list=$('siteList');
      list.replaceChildren(new Option('选择建筑',''));
      sites.forEach((s,i)=>{
        if(q&&!s.name.toLocaleLowerCase().includes(q)||filter&&(filter==='port'||filter==='ferry'?s.port?.kind!==filter:s.type!==filter))return;
        if($('siteCropOnly').checked){
          if(!box||s.k<0)return;
          const x=s.k%g.n,y=Math.floor(s.k/g.n);
          if(x<box.left||x>box.right||y<box.top||y>box.bottom)return
        }
        list.add(new Option(s.name,i))
      });
      if(selected>=0)list.value=String(selected);
      if(replaced)show();
    }
    function select(i,focus=false){
      selected=i;
      operation='';
      moveIndex=-1;
      refresh();
      show();
      if(focus&&i>=0&&state().sites[i].k>=0)locate(state().sites[i].k);
      if(i>=0)openPanel();
      request()
    }
    function setTool(value){
      tool=value;
      operation='';
      moveIndex=-1;
      for(const b of $('buildingTools').querySelectorAll('button')){
        const active=b.dataset.buildingTool===tool;
        b.classList.toggle('active',active);
        b.setAttribute('aria-pressed',String(active))
      }
      setMapMode();
      request()
    }
    function remove(i){
      if(i<0)return;
      snapshot();
      state().sites.splice(i,1);
      E.reconcileWater(state(),g);
      selected=-1;
      operation='';
      moveIndex=-1;
      changed('建筑已删除。');
      show()
    }
    function click(k){
      if(k<0)return true;
      try{
        const i=at(k);
        if(operation){
          const old=state().sites[moveIndex];
          if(!old){
            operation='';
            return true
          }
          let site=operation==='copy'?{
            id:id(),name:old.name+'副本',type:old.type,k
          }
          :{
            ...old,k
          };
          if(old.port)site.port=portFor(old,k);
          commit(site,operation==='copy'?-1:moveIndex,operation==='copy'?'建筑已复制。':'建筑已移动。');
          return true
        }
        if(tool==='select'){
          select(i);
          return true
        }
        if(tool==='delete'){
          remove(i);
          return true
        }
        if(i>=0){
          if(tool==='port'||tool==='ferry'){
            const old=state().sites[i],site={
              ...old,port:portFor({
                ...old,port:{
                  kind:tool
                }
              },old.k)
            };
            commit(site,i,'港渡已设置。');
            openPanel()
          }
          else select(i);
          return true
        }
        const site={
          id:id(),name:{
            city:'新城池',fort:'新城寨',pass:'新关隘',port:'新港口',ferry:'新渡口'
          }
          [tool],type:['port','ferry'].includes(tool)?'fort':tool,k
        };
        if(tool==='port'||tool==='ferry')site.port=portFor(site,k);
        commit(site,-1,'建筑已添加。');
        openPanel();
        return true
      }
      catch(e){
        status(e.message);
        return true
      }
    }
    function candidate(k){
      const attachIndex=moveIndex<0&&['port','ferry'].includes(tool)?at(k):-1;
      const original=moveIndex>=0?state().sites[moveIndex]:attachIndex>=0?state().sites[attachIndex]:null;
      if(k<0||(!original&&['select','delete'].includes(tool)))return null;
      let s=original?{
        ...original,k:attachIndex>=0?original.k:k
      }
      :{
        k,type:tool==='city'?'city':tool==='pass'?'pass':'fort',name:'预览'
      };
      try{
        if(original?.port||tool==='port'||tool==='ferry')s.port=portFor(original||s,s.k);
        validate(s,attachIndex>=0?attachIndex:operation==='copy'?-1:moveIndex);
        return {
          site:s,valid:true
        }
      }
      catch(e){
        return {
          site:s,valid:false
        }
      }
    }
    function preview(){
      const c=candidate(hover),s=c?.site;
      return {
        selectedIndex:selected,tool,hover,moveIndex,footprint:s?E.footprint(s,g):[],valid:!!c?.valid,waterOptions:s?waterOptions(s):state().sites[selected]?.port?waterOptions(state().sites[selected]):[],waterSelected:s?.port?.waterTiles||(state().sites[selected]?.port?[...$('siteWaterTiles').querySelectorAll('input:checked')].map(input=>+input.value):[])
      }
    }
    function startDrag(k){
      if(tool!=='select'||operation||selected<0||at(k)!==selected)return false;
      dragging=true;
      operation='move';
      moveIndex=selected;
      hover=k;
      return true
    }
    function endDrag(k){
      if(!dragging)return;
      dragging=false;
      if(k===state().sites[moveIndex]?.k){
        operation='';
        moveIndex=-1;
        request();
        return
      }
      click(k)
    }
    function cancelDrag(){
      dragging=false;
      operation='';
      moveIndex=-1;
      hover=-1;
      request()
    }
    $('buildingTools').addEventListener('click',e=>{
      const b=e.target.closest('[data-building-tool]');
      if(b)setTool(b.dataset.buildingTool)
    });
    for(const id of ['siteSearch','siteFilter','siteCropOnly'])$(id).addEventListener(id==='siteSearch'?'input':'change',()=>{
      refresh();
      request()
    });
    $('siteList').addEventListener('change',()=>{setTool('select');select($('siteList').value===''?-1:+$('siteList').value,true)});
    $('siteWaterTiles').addEventListener('change',request);
    $('sitePortKind').addEventListener('change',()=>{
      $('sitePortFields').hidden=!$('sitePortKind').value;
      if(!$('sitePortFields').hidden&&selected>=0){
        try{
          const site={
            ...state().sites[selected],type:$('siteType').value,k:+$('siteK').value,port:{
              kind:$('sitePortKind').value
            }
          },p=portFor(site,site.k);
          $('siteWater').value=p.water;
          renderWater(site,p.waterTiles)
        }
        catch(e){
          status(e.message)
        }
      }
    });
    $('siteSave').addEventListener('click',()=>{
      try{
        const old=state().sites[selected];
        if(!old)throw Error('请选择建筑');
        const type=$('siteType').value,portKind=$('sitePortKind').value,k=Number($('siteK').value);
        const site={
          ...old,name:$('siteName').value.trim(),k,type
        };
        if(portKind){
          const tiles=[...$('siteWaterTiles').querySelectorAll('input:checked')].map(input=>+input.value);
          site.port={
            ...old.port,kind:portKind,water:$('siteWater').value.trim(),waterTiles:tiles
          }
        }
        else delete site.port;
        commit(site,selected,'建筑属性已保存。')
      }
      catch(e){
        status(e.message)
      }
    });
    $('siteMove').addEventListener('click',()=>{
      if(selected<0)return;
      setTool('select');
      operation='move';
      moveIndex=selected;
      status('点击地图选择新位置。')
    });
    $('siteCopy').addEventListener('click',()=>{
      if(selected<0)return;
      setTool('select');
      operation='copy';
      moveIndex=selected;
      status('点击地图选择副本位置。')
    });
    $('siteDelete').addEventListener('click',()=>remove(selected));
    $('siteRemovePort').addEventListener('click',()=>{
      const old=state().sites[selected];
      if(!old?.port)return;
      const site={
        ...old
      };
      delete site.port;
      try{
        commit(site,selected,'港渡设施已移除。')
      }
      catch(e){
        status(e.message)
      }
    });
    function reset(){
      selected=-1;
      hover=-1;
      dragging=false;
      setTool('select');
      refresh();
      show();
      request()
    }
    return {
      click,refresh,preview,reset,accepts:k=>tool!=='select'||!!operation||at(k)>=0,hover:k=>{
        hover=k;
        request()
      },startDrag,endDrag,cancelDrag
    };
  }
  return {
    create
  };
})();
