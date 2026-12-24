'use strict';
// 暴击切入：21:9 横幅从左滑入，地图变暗，左侧红印「暴击」落下，画面轻震。点击或按键跳过。
// 减少动态效果（prefers-reduced-motion）时只淡入淡出。AI 的暴击同样播放，播完自动继续。
// 布局：横幅宽度 = 容器宽度（cqw 单位），高度 = 宽度 × 9/21。图与布料遮罩来自 crit-art.js（tools/art/crit_assets.py）。
(function(){
const COMPOUND=['诸葛','司马','夏侯','公孙','欧阳','皇甫','尉迟','上官','司徒','太史','令狐','长孙','慕容','宇文','东方','南宫','濮阳','淳于','单于','呼延','万俟','司空','闾丘','端木','申屠'];
const KINDS=['inf','cav','arc']; // unit kind k: 0 步, 1 骑, 2 弓
const BAND_AR=9/21; // band height / band width
const IN_MS=250,HOLD_MS=1100,OUT_MS=300;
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
 const name=chars.length?'<div class="critName" style="left:'+(panel.cx-panel.w/2)*100+'%;top:'+(panel.cy-panel.h/2)*100+'%;width:'+pw+'%;height:'+panel.h*100+'%;font-size:'+size+'cqw">'+chars.map(c=>'<span>'+c+'</span>').join('')+'</div>':'';
 const mask="url('"+art.mask+"')"; // single quotes: the style attribute is double-quoted
 return '<div class="critBand">'+
  '<img alt="" draggable="false" src="assets/field/crit/'+art.file+'">'+
  '<div class="critTint" style="background:'+actor.color+';-webkit-mask-image:'+mask+';mask-image:'+mask+'"></div>'+
  name+
  '<div class="critSeal"><span>暴击</span></div></div>'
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
  overlay.innerHTML=stageHTML({...actor,color:actor.color||'#c0392b'},{...art,file:key+'.webp'});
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
  const band=overlay.querySelector('.critBand'),seal=overlay.querySelector('.critSeal'),name=overlay.querySelector('.critName');
  const shake=document.querySelector('main');
  if(reduce){
   anim(overlay,[{opacity:0},{opacity:1}],{duration:200});
   timer=setTimeout(()=>{
    anim(overlay,[{opacity:1},{opacity:0}],{duration:OUT_MS});
    timer=setTimeout(finish,OUT_MS)
   },200+HOLD_MS);
   return
  }
  anim(overlay,[{opacity:0},{opacity:1}],{duration:IN_MS});
  anim(band,[{transform:'translate(-101%,-50%)'},{transform:'translate(0,-50%)'}],{duration:IN_MS,easing:'cubic-bezier(.2,.8,.2,1)'});
  anim(seal,[
   {opacity:0,transform:'translateY(-50%) rotate(-16deg) scale(1.7)'},
   {opacity:1,transform:'translateY(-50%) rotate(-6deg) scale(1)'}
  ],{duration:180,delay:150,easing:'cubic-bezier(.3,1.4,.6,1)'});
  if(name)anim(name,[{opacity:0},{opacity:1}],{duration:160,delay:IN_MS});
  shake?.animate([
   {transform:'translate(0,0)'},{transform:'translate(7px,-4px)'},{transform:'translate(-6px,3px)'},
   {transform:'translate(4px,2px)'},{transform:'translate(0,0)'}
  ],{duration:380,delay:IN_MS});
  timer=setTimeout(()=>{
   anim(band,[{transform:'translate(0,-50%)'},{transform:'translate(101%,-50%)'}],{duration:OUT_MS,easing:'ease-in'});
   anim(overlay,[{opacity:1},{opacity:0}],{duration:OUT_MS});
   timer=setTimeout(finish,OUT_MS)
  },IN_MS+HOLD_MS);
 })
}

window.CritCut={play,surname};
})();
