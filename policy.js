function productionCapacity(c) {
 const craft = 1 + politicsDelta(c) * economy.governor.craft;
 return [700,300].map((n,i) => Math.floor(c.build[i] * n * craft + 1e-9));
}
function economyStep(c, policy, production = true) {
 const { tax, draft } = policy;
 const { pop, pros, build: b } = c;
 const pol = politicsDelta(c);
 const bonus = k => 1 + pol * economy.governor[k];
 const growth = c.grainHunger ? 0 : Math.round(pop * .012 * Math.max(0, 1 - pop / economy.capacity) * bonus('growth'));
 const n = production ? Math.min(pop, Math.floor(pop * draft / 1000 * bonus('draft'))) : 0;
 const income = Math.floor(pop * tax / 2000 * (.25 + pros / 100) * (1 + b[2] * .2) * bonus('income'));
 c.pop += growth - n;
 c.res += n;
 c.cash += income;
 c.pros = Math.min(100, Math.max(0, pros + 3 - tax * .18 + b[2] * .6 + pol * economy.governor.prosper));
 const capacity = productionCapacity(c);
 const made = [0, 0, 0];
 for (const k of production ? [0, 2, 1] : []) {
  const j = +(k === 1), cost = economy.cost[k];
  made[k] = Math.min(capacity[j], Math.floor(Math.min(c.cash, c.budget[k]) / cost));
  capacity[j] -= made[k];
  c.cash -= made[k] * cost;
  c.gear[k] += made[k];
 }
 return { growth, n, income, made };
}
function policyClone(c) {
 return { ...c, build: [...c.build], gear: [...c.gear], budget: [...c.budget] };
}
function policyWork(c) {
 return Math.floor(100 * (1 + politicsDelta(c) * economy.governor.work) + 1e-9);
}
function policyMetric(icon, label, current, delta) {
 const fmt = n => Number(n.toFixed(1)).toLocaleString();
 return '<div>' + resourceIcon(icon) + ' <span>' + label + ' <b>' + fmt(current) + '</b></span> <em class="' + (delta < 0 ? 'down' : 'up') + '">' + (delta > 0 ? '+' : '') + fmt(delta) + '</em></div>';
}
// Module state: which 政策 section is expanded. Kept across re-renders (confirm, city change, 还原).
let policySection = 'tax';
const policyNum = n => (Number((+n).toFixed(1)) || 0).toLocaleString();
const policySigned = n => (n > 0 ? '+' : '') + policyNum(n);
const policyChange = (now, next, unit = '') => now === next ? policyNum(now) + unit : policyNum(now) + unit + ' → <b class="chg">' + policyNum(next) + unit + '</b>';
function renderPolicy(c, root, again, grainForecast) {
 const policy = policies[c.s];
 const draft = { tax: policy.tax, draft: policy.draft, gov: c.gov, budget: [...c.budget] };
 const wrap = document.createElement('section');
 wrap.className = 'policy-page';
 root.append(wrap);
 const note = document.createElement('small');
 note.className = 'policy-note';
 wrap.append(note);
 const locked = c.policyRound === round, globalLocked = policy.changedRound === round;
 const fields = [], sections = new Map();
 function section(key, title) {
  const box = document.createElement('div'); box.className = 'policy-sec';
  const head = document.createElement('button'); head.type = 'button'; head.className = 'policy-head';
  const name = document.createElement('b'); name.textContent = title;
  const sum = document.createElement('span'); sum.className = 'policy-sum';
  const caret = document.createElement('span'); caret.className = 'policy-caret'; caret.setAttribute('aria-hidden', 'true');
  head.append(name, sum, caret);
  const body = document.createElement('div'); body.className = 'policy-body';
  head.onclick = () => { policySection = policySection === key ? '' : key; paint(); };
  box.append(head, body); wrap.append(box);
  sections.set(key, { box, head, body, sum, caret });
  return body;
 }
 const setSum = (key, html) => { sections.get(key).sum.innerHTML = html; };
 function paint() {
  for (const [key, s] of sections) {
   const open = key === policySection;
   s.box.classList.toggle('open', open);
   s.body.hidden = !open;
   s.head.setAttribute('aria-expanded', String(open));
   s.caret.textContent = open ? '▴' : '▾';
  }
 }
 function select(parent, label, items, value, fn, disabled) {
  const el = gameSelect(label, items, value, v => { fn(v); update(); });
  el.disabled = disabled;
  parent.append(el);
 }
 // A number box, plus a slider when range is true. Both write the same draft value.
 function field(parent, label, value, max, fn, disabled, range) {
  const row = document.createElement('div'); row.className = 'policy-field';
  const name = document.createElement('span'); name.textContent = label;
  const input = document.createElement('input');
  Object.assign(input, { type: 'number', inputMode: 'numeric', min: 0, max, step: 1, value, required: true, disabled });
  input.setAttribute('aria-label', label);
  row.append(name, input);
  fields.push(input);
  let slider = null;
  if (range) {
   slider = document.createElement('input');
   Object.assign(slider, { type: 'range', min: 0, max, step: 1, value, disabled });
   slider.setAttribute('aria-label', label + ' 滑块');
   row.append(slider);
  }
  input.oninput = () => {
   if (input.validity.valid) { fn(input.valueAsNumber); if (slider) slider.value = input.value; }
   update();
  };
  if (slider) slider.oninput = () => { input.value = slider.value; fn(slider.valueAsNumber); update(); };
  parent.append(row);
 }

 // 税收
 const tax = section('tax', '税收');
 field(tax, '全境税率 %', draft.tax, economy.taxMax, v => draft.tax = v, locked || globalLocked, true);
 select(tax, '本城太守', [...new Set([c.gov,...governorCandidates(c)])].map(n => [n,n+' · 政'+politicsOf({gov:n})+(commandersIn(c).includes(n)?' · 驻军主将':'')]), draft.gov, v => draft.gov = v, locked);
 const taxEffect = document.createElement('p'); taxEffect.className = 'policy-effect'; tax.append(taxEffect);

 // 征兵
 const drafting = section('draft', '征兵');
 field(drafting, '全境征兵 ‰', draft.draft, economy.draftMax, v => draft.draft = v, locked || globalLocked, true);
 const draftEffect = document.createElement('p'); draftEffect.className = 'policy-effect'; drafting.append(draftEffect);

 // 生产
 const production = section('prod', '生产');
 ['步装', '战马', '弓装'].forEach((label, k) => field(production, label, draft.budget[k], economy.budgetMax, v => draft.budget[k] = v, locked));
 const output = document.createElement('small'); production.append(output);

 // 粮草: forecast and buy-grain control come from court.js
 const grain = section('grain', '粮草');
 if (typeof renderGrainPanel === 'function') renderGrainPanel(c, grain, again, grainForecast);
 else { const missing = document.createElement('small'); missing.textContent = '粮草面板未加载。'; grain.append(missing); }
 const grainRow = grainForecast?.cities.get(c.p);
 setSum('grain', policyNum(Math.round(c.grain)) + ' / ' + policyNum(Math.floor(storage(c))) + (grainRow ? ' · 净 ' + policySigned(Math.round(grainRow.remaining - c.grain)) : ''));

 // One fixed bar: status, 还原, 确认更改
 const bar = document.createElement('div'); bar.className = 'policy-bar';
 const status = document.createElement('small');
 status.setAttribute('role', 'status');
 const restore = document.createElement('button'); restore.type = 'button'; restore.textContent = '还原';
 restore.onclick = () => again();
 const button = document.createElement('button');
 button.className = 'gold'; button.textContent = '确认更改';
 bar.append(status, restore, button); wrap.append(bar);
 const globalChanged = () => draft.tax !== policy.tax || draft.draft !== policy.draft;
 const hasChanges = () => globalChanged() || draft.gov !== c.gov || draft.budget.some((v,k) => v !== c.budget[k]);
 button.onclick = () => {
  if (c.policyRound === round || !hasChanges() || fields.some(el => !el.validity.valid)) return;
  const changed = globalChanged();
  if (changed && policy.changedRound === round) return;
  if (changed) { policy.tax = draft.tax; policy.draft = draft.draft; policy.changedRound = round; }
  if (draft.gov !== c.gov) changeOffice(c, draft.gov);
  c.budget = [...draft.budget]; c.policyRound = round; again();
 };
 function update() {
  const invalid = fields.find(el => !el.validity.valid);
  const pending = !locked && (invalid || hasChanges());
  restore.hidden = !pending;
  button.hidden = !pending;
  button.disabled = !pending || !!invalid;
  status.textContent = pending ? '未确认 · 仍按原政策执行' : locked ? '已生效 · 本轮已调整' : '现行政策 · 每轮自动执行';
  note.textContent = invalid ? '请输入 0–' + invalid.max + ' 的整数' : '';
  const before = policyClone(c), after = policyClone(c);
  after.gov = draft.gov; after.budget = [...draft.budget];
  const cur = economyStep(before, policy), nxt = economyStep(after, draft);
  const [arms, horses] = productionCapacity(c);
  const [a, h, b] = nxt.made;
  const budgetNow = c.budget.reduce((s, v) => s + v, 0), budgetNext = draft.budget.reduce((s, v) => s + v, 0);
  setSum('tax', '税率 ' + policyChange(policy.tax, draft.tax, '%') + ' · 税金 ' + policySigned(nxt.income - cur.income));
  taxEffect.innerHTML = '下轮 税金 ' + policyNum(cur.income) + ' → ' + policyNum(nxt.income) + ' · 繁荣 ' + policySigned(before.pros - c.pros) + ' → ' + policySigned(after.pros - c.pros);
  setSum('draft', '征兵 ' + policyChange(policy.draft, draft.draft, '‰') + ' · 预备役 ' + policySigned(nxt.n));
  draftEffect.innerHTML = '下轮 预备役 ' + policySigned(cur.n) + ' → ' + policySigned(nxt.n) + ' · 人口 ' + policySigned(cur.growth - cur.n) + ' → ' + policySigned(nxt.growth - nxt.n);
  setSum('prod', '预算 ' + policyChange(budgetNow, budgetNext) + ' · 步装 ' + policySigned(a) + ' 战马 ' + policySigned(h) + ' 弓装 ' + policySigned(b));
  output.textContent = '当前产能　步弓共 '+arms+' · 战马 '+horses+'　｜　预计产出　步 '+a+' · 弓 '+b+' · 马 '+h;
 }
 paint();
 update();
}
function renderBuilding(c, root, again) {
 const wrap = document.createElement('section'); wrap.className = 'policy-page'; root.append(wrap);
 const h = document.createElement('h3'); h.textContent = '营建 ' + occupied(c) + ' / ' + economy.slots; wrap.append(h);
 const work = policyWork(c);
 const info = document.createElement('p'); info.textContent = '每座消耗 ' + economy.price + ' 钱 · 每轮施工 ' + work + ' 工 · 按序施工'; wrap.append(info);
 const queue = document.createElement('p'); queue.textContent = '施工队列：' + (c.queue.map(j => economy.buildings[j.k] + '（剩余 ' + j.left + ' 工）').join(' → ') || '空闲'); wrap.append(queue);
 const grid = document.createElement('div'); grid.className = 'building-grid'; wrap.append(grid);
 const details = document.createElement('div'); details.className = 'building-details'; wrap.append(details);
 const button = document.createElement('button'); button.className = 'gold'; wrap.append(button);
 let selected = 0;
 const effects = ['生产步装与弓装', '生产战马', '提高税收与繁荣', '', '增加粮食储存上限', '提高驻军训练与休整效率'];
 const artwork = ['forge','stable','market','farm','granary','camp'];
 const cards = economy.buildings.map((name, k) => {
  const card = document.createElement('button'); card.className = 'building-card';
  card.innerHTML = '<img alt="" src="assets/field/v03/' + artwork[k] + '.png"><b>' + resourceIcon([0,1,'cash','grain','grain','res'][k]) + ' ' + name + ' × ' + c.build[k] + '</b><span>' + effects[k] + '</span>';
  card.onclick = () => { selected = k; update(); }; if(k!==3)grid.append(card); return card;
 });
 button.onclick = () => { if (buildHouse(c, selected)) again(); };
 function update() {
  cards.forEach((card, k) => card.classList.toggle('on', k === selected));
  const before = policyClone(c), after = policyClone(c); after.build[selected]++;
  const a = economyStep(before, policies[c.s]), b = economyStep(after, policies[c.s]);
  const cap = productionCapacity(c), future = productionCapacity(after);
  const metrics = [policyMetric('cash', '下轮税金', a.income, b.income - a.income), policyMetric('pros', '下轮繁荣', before.pros, after.pros - before.pros), ...[0, 1, 2].map(k => policyMetric(k, ['步装产出', '战马产出', '弓装产出'][k], a.made[k], b.made[k] - a.made[k])), policyMetric('grain', '粮仓容量', storage(c), storage(after) - storage(c)), policyMetric(0, '步弓现有产能', cap[0], future[0] - cap[0]), policyMetric(1, '战马现有产能', cap[1], future[1] - cap[1])];
  const oldCamp = c.build[5] * 15, newCamp = after.build[5] * 15;
  const relevant=[[6,2,4],[7,3],[0,1],[],[5],[]][selected].map(i=>metrics[i]);
  if(selected===5)relevant.push(policyMetric('res','训练与休整加成 %',oldCamp,newCamp-oldCamp));
  const turns=Math.ceil((c.queue.reduce((sum,j)=>sum+j.left,0)+economy.work)/work);
  details.innerHTML=selected===3?'<h4>农田</h4><p>尚未提供效果，暂不可建造。</p>':'<h4>'+economy.buildings[selected]+' · 当前值 · 建成后变化</h4><div class="policy-metrics">'+relevant.join('')+
   '</div><p>'+resourceIcon('cash')+' <b class="down">−'+economy.price+'</b>　预计 '+turns+' 轮完工</p>';
  button.textContent = c.buildRound === round ? '本轮已营建' : '确认营建 · ' + economy.buildings[selected];
  button.disabled = selected === 3 || c.buildRound === round || occupied(c) >= economy.slots || c.cash < economy.price;
 }
 update();
}
