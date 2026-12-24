const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const code=['officers','grain','battle','domestic','policy','siege'].map(f=>f==='battle'?require('./battle_source.cjs')():fs.readFileSync(require.resolve('../'+f+'.js'),'utf8')).join('\n');
const critSource=fs.readFileSync(path.resolve(__dirname,'..','crit.js'),'utf8');
const artSource=fs.readFileSync(path.resolve(__dirname,'..','crit-art.js'),'utf8');
new Function('assert','location','critSource','artSource',code+'\n('+test.toString()+')(critSource,artSource)')(assert,{search:'?full'},critSource,artSource);
function test(critSource,artSource){
 const expected=(w,base=.05,top=.2,from=50,span=50,power=3,cap=.3)=>Math.min(cap,base+top*Math.max(0,(w-from)/span)**power);
 init();
 const hero=army[0],foe=army[10];
 // 几率公式：武力 50 及以下为基础值；60、70、80、90、100 按立方曲线上升；超过 cap 截断。
 const general=w=>({id:0,w});
 for(const w of [0,50,60,70,80,90,100,110,150])
  assert(Math.abs(critChance(general(w))-expected(w))<1e-12,'chance at '+w);
 assert(Math.abs(critChance(general(60))-.0516)<1e-4);
 assert(Math.abs(critChance(general(70))-.0628)<1e-4);
 assert(Math.abs(critChance(general(90))-.1524)<1e-4);
 assert.equal(critPercent(general(60)),5.2);
 assert.equal(critPercent(general(70)),6.3);
 assert.equal(critPercent(general(90)),15.2);
 assert.equal(critChance(general(100)),.25);
 assert.equal(critPercent(general(100)),25);
 // 武力 110 的曲线值 39.6% 超过上限 30%，应截断为 30%。
 assert(expected(110,.05,.2,50,50,3,Infinity)>.3);
 assert.equal(critChance(general(110)),.3);
 assert.equal(critChance(general(200)),.3);
 assert.equal(rules.crit.cap,.3);
 assert.equal(critChance({id:999,w:100}),.05,'no general: base chance');
 // 掷骰分布：长期比例接近几率（同一组攻守双方，回合不同）。
 const saveRound=round;
 hero.w=100;hero.hp=5000;
 let hits=0;const N=20000;
 for(let r=1;r<=N;r++){round=r;if(critRoll(hero,foe))hits++}
 round=saveRound;
 assert(Math.abs(hits/N-.25)<.01,'empirical rate '+hits/N);
 // 确定性：同样的状态掷骰结果相同。
 round=7;const first=critRoll(hero,foe);
 for(let i=0;i<5;i++)assert.equal(critRoll(hero,foe),first);
 round=saveRound;
 // 只有普攻可以暴击：战法、攻城和行军都不是普攻。
 init();
 const attacker=army[0],target=army[10];
 attacker.home=null;attacker.p=exits.get(sources[0])[0];target.home=null;target.p=near[attacker.p][0];target.hp=20000;refresh();
 const strike=options(attacker).find(x=>x.kind===2&&x.to===target.p&&x.label);
 assert(strike,'normal attack available');
 assert(isNormalAttack(strike));
 assert(!isNormalAttack({...strike,kind:4}),'strategy skill not a normal attack');
 assert(!isNormalAttack({...strike,siege:1}),'siege not a normal attack');
 assert(!isNormalAttack({...strike,path:[1,2]}),'march not a normal attack');
 // 强制暴击：几率上限放开至 1，验证伤害倍率、反击不变、预测不掷骰。
 const saveBase=rules.crit.base,saveCap=rules.crit.cap;
 rules.crit.base=1;rules.crit.cap=1;
 attacker.hp=3000;attacker.w=100;target.hp=20000;refresh();
 const normal=hit(attacker,target,2,1)[0],plainCounter=hit(target,attacker)[0];
 const action=options(attacker).find(x=>x.kind===2&&x.to===target.p&&x.label);
 const crit=withCrit(attacker,action);
 assert.equal(crit.crit,true);
 assert(Math.abs(crit.damage-normal*1.3)<=1,'damage '+crit.damage+' vs '+normal*1.3);
 assert.equal(crit.counter,action.counter,'counter never crits');
 assert.equal(crit.counter,plainCounter,'counter matches the plain counter');
 // 预测中不掷骰：返回原动作，不带 crit 字段。
 predicting++;const preview=withCrit(attacker,action);predicting--;
 assert.equal(preview.crit,undefined,'predicting does not roll');
 assert.equal(preview.damage,action.damage);
 // 普攻确定后再次调用不改变结果。
 assert.equal(withCrit(attacker,crit).damage,crit.damage);
 // 实际行动：伤害为暴击值，历史记录带「暴击！」。
 const hpBefore=target.hp;
 historyLog=[];
 act(attacker,action);
 assert.equal(hpBefore-target.hp,crit.damage);
 assert(historyLog[0].includes('暴击！'),historyLog[0]);
 // 关闭暴击：伤害为普通值，不带暴击标记。
 rules.crit.base=0;rules.crit.cap=0;
 init();
 const plain=army[0],victim=army[10];
 plain.home=null;plain.p=exits.get(sources[0])[0];victim.home=null;victim.p=near[plain.p][0];victim.hp=20000;refresh();
 const normalAction=options(plain).find(x=>x.kind===2&&x.to===victim.p&&x.label);
 const none=withCrit(plain,normalAction);
 assert.equal(none.crit,false);
 assert.equal(none.damage,normalAction.damage);
 rules.crit.base=saveBase;rules.crit.cap=saveCap;
 // 切入 API：姓氏规则（复姓取两字，其余取首字）。
 const win={};
 new Function('window','document','matchMedia',critSource)(win,{},()=>({matches:false}));
 const S=win.CritCut.surname;
 assert.equal(S('诸葛亮'),'诸葛');
 assert.equal(S('司马懿'),'司马');
 assert.equal(S('夏侯渊'),'夏侯');
 assert.equal(S('赵云'),'赵');
 assert.equal(S('张郃'),'张');
 assert.equal(S('公孙瓒'),'公孙');
 assert.equal(S(''),'');
 assert.equal(S(undefined),'');
 // 美术数据：三种兵种都有面板框与遮罩。
 const artWin={};new Function('window',artSource)(artWin);
 for(const k of ['inf','cav','arc']){
  const e=artWin.CRIT_ART[k];
  assert(e,'art '+k);
  for(const v of [e.panel.cx,e.panel.cy,e.panel.w,e.panel.h])assert(v>0&&v<1,'panel fraction '+k);
  assert(e.mask.startsWith('data:image/png;base64,'),'mask data URL '+k);
 }
}
