'use strict';
// 暴击切入（方案 C，2026-12-24 Charlie 选定）：地图变暗，铜色边线从左扫到右揭开 21:9 横幅，画面轻震，
// 停留时图像缓慢向右平移，出场时从左向右收起。不写「暴击」字样。点击或按键跳过。只为本方部队播放。
// 减少动态效果（prefers-reduced-motion）时只淡入淡出。
// 布局：横幅宽度 = 容器宽度（cqw 单位），高度 = 宽度 × 9/21。图与布料遮罩来自 crit-art.js（tools/art/crit_assets.py）。
(function(){
const COMPOUND=['诸葛','司马','夏侯','公孙','欧阳','皇甫','尉迟','上官','司徒','太史','令狐','长孙','慕容','宇文','东方','南宫','濮阳','淳于','单于','呼延','万俟','司空','闾丘','端木','申屠'];
const KINDS=['inf','cav','arc','inf']; // unit kind k: 0 步, 1 骑, 2 弓, 3 运输队（暂用步兵画面）
const BAND_AR=9/21; // band height / band width
const IN_MS=380,HOLD_MS=870,OUT_MS=300;
const SKIP_KEYS=['Enter',' ','Escape'];

// 复姓取两字，其余取首字。name 为空（无主将）返回空串，横幅留白。
function surname(name){
 if(!name)return '';
 const two=name.slice(0,2);
 return COMPOUND.includes(two)?two:name.slice(0,1)
}

function stageHTML(actor,art){
 const {panel}=art,sur=surname(actor.name),chars=[...sur];
 const pw=panel.w*100,ph=panel.h*100*BAND_AR; // panel size in cqw (band width = 100cqw)
 // 单姓一字约为面板短边的 0.72；复姓两字竖排，每字约为面板高度的 0.46。
 const size=chars.length>1?0.46*ph:0.72*Math.min(pw,ph);
 const name=chars.length?'<div class="critName" style="left:'+(panel.cx-panel.w/2)*100+'%;top:'+(panel.cy-panel.h/2)*100+'%;width:'+pw+'%;height:'+panel.h*100+'%;font-size:'+size+'cqw;--img:url(assets/field/crit/'+art.file+');--bx:'+(-(panel.cx-panel.w/2)*100)+'cqw;--by:'+(-(panel.cy-panel.h/2)*100*BAND_AR)+'cqw;--dye:'+actor.color+'">'+chars.map(c=>'<span>'+c+'</span>').join('')+'</div>':'';
 const mask="url('"+art.mask+"')"; // single quotes: the style attribute is double-quoted
 // 墨迹晕染滤镜（字边随布纹轻微抖动）。
 const bleed='<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="critBleed" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.9 0.35" numOctaves="2" seed="4" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="1.8" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="0.3"/></filter></svg>';
 return bleed+'<div class="critBand"><div class="critClip"><div class="critGroup">'+
  '<img alt="" draggable="false" src="assets/field/crit/'+art.file+'">'+
  '<div class="critTint" style="background:'+actor.color+';-webkit-mask-image:'+mask+';mask-image:'+mask+'"></div>'+
  name+'</div><div class="critEdge"></div></div></div>'
}

// 播放切入。返回的 Promise 在动画结束或被跳过时解析。
function play(actor,a){
 const key=KINDS[actor?.k];
 const art=window.CRIT_ART?.[key];
 if(!art||!document.body)return Promise.resolve();
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 return new Promise(resolve=>{
  const overlay=document.createElement('div');
  overlay.className='critCut';
  overlay.setAttribute('role','button');
  overlay.setAttribute('aria-label','暴击，点击跳过');
  overlay.innerHTML=stageHTML({...actor,color:actor.color||'#c0392b'},{...art,file:key+'.webp?v=face2'});
  document.body.append(overlay);
  let timer=0,done=false;
  const finish=()=>{
   if(done)return;
   done=true;clearTimeout(timer);
   removeEventListener('keydown',onKey,true);
   overlay.remove();resolve()
  };
  const onKey=e=>{if(SKIP_KEYS.includes(e.key)){e.preventDefault();finish()}};
  overlay.onpointerdown=finish;
  addEventListener('keydown',onKey,true);
  const anim=(el,frames,opt)=>el?.animate(frames,{fill:'both',...opt});
  const band=overlay.querySelector('.critBand'),name=overlay.querySelector('.critName');
  const shake=document.querySelector('main');
  if(reduce){
   anim(overlay,[{opacity:0},{opacity:1}],{duration:200});
   timer=setTimeout(()=>{
    anim(overlay,[{opacity:1},{opacity:0}],{duration:OUT_MS});
    timer=setTimeout(finish,OUT_MS)
   },200+HOLD_MS);
   return
  }
  const clip=overlay.querySelector('.critClip'),edge=overlay.querySelector('.critEdge'),group=overlay.querySelector('.critGroup');
  const ease='cubic-bezier(.2,.8,.2,1)',sweep=[{left:'0%',opacity:1,offset:0},{left:'100%',opacity:1,offset:.95},{left:'100%',opacity:0,offset:1}];
  anim(overlay,[{opacity:0},{opacity:1}],{duration:200});
  anim(clip,[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}],{duration:IN_MS,easing:ease});
  anim(edge,sweep,{duration:IN_MS,easing:ease});
  anim(group,[{transform:'translateX(-2.5%) scale(1.06)'},{transform:'translateX(2.5%) scale(1.06)'}],{duration:HOLD_MS+OUT_MS,delay:IN_MS});
  if(name)anim(name,[{opacity:0},{opacity:1}],{duration:160,delay:IN_MS*.6});
  shake?.animate([
   {transform:'translate(0,0)'},{transform:'translate(7px,-4px)'},{transform:'translate(-6px,3px)'},
   {transform:'translate(4px,2px)'},{transform:'translate(0,0)'}
  ],{duration:380,delay:IN_MS});
  timer=setTimeout(()=>{
   anim(clip,[{clipPath:'inset(0 0 0 0)'},{clipPath:'inset(0 0 0 100%)'}],{duration:OUT_MS,easing:'ease-in'});
   anim(edge,[{left:'0%',opacity:1,offset:0},{left:'100%',opacity:1,offset:.9},{left:'100%',opacity:0,offset:1}],{duration:OUT_MS,easing:'ease-in'});
   anim(overlay,[{opacity:1},{opacity:0}],{duration:OUT_MS});
   timer=setTimeout(finish,OUT_MS)
  },IN_MS+HOLD_MS);
 })
}

window.CritCut={play,surname};
})();
