function productionCapacity(c) {
 const craft = 1 + politicsDelta(c) * economy.governor.craft;
 return [700,300].map((n,i) => Math.floor(c.build[i] * n * craft + 1e-9));
}
// Tax and draft belong to each city (Charlie, 2026-12-23). A caller may pass a draft object with tax and draft instead.
function economyStep(c, policy = c, production = true) {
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
// Sections the player collapsed; every section starts expanded.
const policyClosed = new Set();
const policyNum = n => (Number((+n).toFixed(1)) || 0).toLocaleString();
const policySigned = n => (n > 0 ? '+' : '') + policyNum(n);
// A stat chip: seal icon, small label, value, and "→ new value" (green up / red down) when it changes.
const policyChip = (icon, label, now, next = now, fmt = policyNum, unit = '') => '<span class="pchip">' + resourceIcon(icon) + '<small>' + label + '</small><b>' + fmt(now) + unit + '</b>' +
 (Math.abs(next - now) > 1e-9 ? '<i>→</i><b class="' + (next > now ? 'up' : 'down') + '">' + fmt(next) + unit + '</b>' : '') + '</span>';
const policyChange = (now, next, unit = '') => now === next ? policyNum(now) + unit : policyNum(now) + unit + ' → <b class="chg">' + policyNum(next) + unit + '</b>';
function renderPolicy(c, root, again, grainForecast) {
 const shareNow = c.grainShare ?? 50;
 const draft = { tax: c.tax, draft: c.draft, grainShare: shareNow, gov: c.gov, budget: [...c.budget] };
 const wrap = document.createElement('section');
 wrap.className = 'policy-page';
 root.append(wrap);
 const note = document.createElement('small');
 note.className = 'policy-note';
 wrap.append(note);
 const locked = c.policyRound === round;
 const fields = [], sections = new Map();
 function section(key, title, icon) {
  const box = document.createElement('div'); box.className = 'policy-sec';
  const head = document.createElement('button'); head.type = 'button'; head.className = 'policy-head';
  const name = document.createElement('b'); name.innerHTML = resourceIcon(icon) + ' ' + title;
  const sum = document.createElement('span'); sum.className = 'policy-sum';
  const caret = document.createElement('span'); caret.className = 'policy-caret'; caret.setAttribute('aria-hidden', 'true');
  head.append(name, sum, caret);
  const body = document.createElement('div'); body.className = 'policy-body';
  head.onclick = () => { policyClosed.has(key) ? policyClosed.delete(key) : policyClosed.add(key); paint(); };
  box.append(head, body); wrap.append(box);
  sections.set(key, { box, head, body, sum, caret });
  return body;
 }
 const setSum = (key, html) => { sections.get(key).sum.innerHTML = html; };
 function paint() {
  for (const [key, s] of sections) {
   const open = !policyClosed.has(key);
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
 function field(parent, label, value, max, fn, disabled, range, icon) {
  const row = document.createElement('div'); row.className = 'policy-field';
  const name = document.createElement('span'); name.innerHTML = (icon != null ? resourceIcon(icon) + ' ' : '') + label;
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
 const tax = section('tax', '税收', 'tax');
 field(tax, '本城税率 %', draft.tax, economy.taxMax, v => draft.tax = v, locked, true);
 const govRow = document.createElement('div'); govRow.className = 'policy-gov'; tax.append(govRow);
 const govFace = document.createElement('img'); govFace.alt = ''; govRow.append(govFace);
 const showGov = () => { const ok = officers[draft.gov]; govFace.hidden = !ok; if (ok) govFace.src = 'assets/portraits/' + draft.gov + '.jpg'; };
 select(govRow, '本城太守', [...new Set([c.gov,...governorCandidates(c)])].sort((a, b) => politicsOf({gov:b}) - politicsOf({gov:a})).map(n => [n,n+' · 政'+politicsOf({gov:n})+(commandersIn(c).includes(n)?' · 驻军主将':'')]), draft.gov, v => { draft.gov = v; showGov(); }, locked);
 showGov();
 const taxEffect = document.createElement('p'); taxEffect.className = 'policy-effect'; tax.append(taxEffect);

 // 征兵
 const drafting = section('draft', '征兵', 'res');
 field(drafting, '本城征兵 ‰', draft.draft, economy.draftMax, v => draft.draft = v, locked, true);
 const draftEffect = document.createElement('p'); draftEffect.className = 'policy-effect'; drafting.append(draftEffect);

 // 生产
 const production = section('prod', '生产', 0);
 ['步装预算', '战马预算', '弓装预算'].forEach((label, k) => field(production, label, draft.budget[k], economy.budgetMax, v => draft.budget[k] = v, locked, false, k));
 const output = document.createElement('p'); output.className = 'policy-effect'; production.append(output);

 // 粮草: forecast and buy-grain control come from court.js
 const grain = section('grain', '粮草', 'grain');
 const shareRow = document.createElement('div'); shareRow.className = 'policy-field';
 select(shareRow, '外调上限', [[0, '0%'], [25, '25%'], [50, '50%'], [75, '75%'], [100, '100%']], draft.grainShare, v => draft.grainShare = v, locked);
 const shareNote = document.createElement('small'); shareNote.className = 'policy-share-note'; shareNote.textContent = '本城余粮每轮最多调给友城的比例';
 shareRow.append(shareNote); grain.append(shareRow);
 if (typeof renderGrainPanel === 'function') renderGrainPanel(c, grain, again, grainForecast);
 else { const missing = document.createElement('small'); missing.textContent = '粮草面板未加载。'; grain.append(missing); }
 const grainRow = grainForecast?.cities.get(c.p);
 // Grain summary chips: stock, cap, next round, and 外调上限 (current to draft).
 function grainSum() {
  setSum('grain', policyChip('grain', '库存', Math.round(c.grain)) + '<span class="pchip"><small>上限</small><b>' + policyNum(Math.floor(storage(c))) + '</b></span>' + (grainRow ? policyChip('grain', '下轮', Math.round(grainRow.remaining - c.grain), undefined, policySigned) : '') + policyChip('grain', '外调上限', shareNow, draft.grainShare, policyNum, '%'));
 }

 // One fixed bar: status, 还原, 确认更改
 const bar = document.createElement('div'); bar.className = 'policy-bar';
 const status = document.createElement('small');
 status.setAttribute('role', 'status');
 const restore = document.createElement('button'); restore.type = 'button'; restore.textContent = '还原';
 restore.onclick = () => again();
 const button = document.createElement('button');
 button.className = 'gold'; button.textContent = '确认更改';
 bar.append(status, restore, button); wrap.append(bar);
 const hasChanges = () => draft.tax !== c.tax || draft.draft !== c.draft || draft.grainShare !== shareNow || draft.gov !== c.gov || draft.budget.some((v,k) => v !== c.budget[k]);
 // One lock per city (c.policyRound) covers tax, draft, grain sharing, governor and budgets.
 button.onclick = () => {
  if (c.policyRound === round || !hasChanges() || fields.some(el => !el.validity.valid)) return;
  c.tax = draft.tax; c.draft = draft.draft; c.grainShare = draft.grainShare;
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
  const cur = economyStep(before, c), nxt = economyStep(after, draft);
  const [arms, horses] = productionCapacity(c);
  const [a, h, b] = nxt.made;
  const budgetNow = c.budget.reduce((s, v) => s + v, 0), budgetNext = draft.budget.reduce((s, v) => s + v, 0);
  const pros0 = before.pros - c.pros, pros1 = after.pros - c.pros;
  // 净收入: tax income minus what next round's production spends, so it also moves with the budgets.
  const net0 = before.cash - c.cash, net1 = after.cash - c.cash;
  grainSum();
  setSum('tax', policyChip('tax', '税率', c.tax, draft.tax, policyNum, '%') + policyChip('tax', '净收入', net0, net1, policySigned) + policyChip('pros', '繁荣', pros0, pros1, policySigned));
  taxEffect.innerHTML = '<span class="mut">下轮</span>' + policyChip('tax', '净收入', net0, net1, policySigned) + policyChip('pros', '繁荣', pros0, pros1, policySigned);
  setSum('draft', policyChip('res', '征兵', c.draft, draft.draft, policyNum, '‰') + policyChip('res', '预备役', cur.n, nxt.n, policySigned));
  draftEffect.innerHTML = '<span class="mut">下轮</span>' + policyChip('res', '预备役', cur.n, nxt.n, policySigned) + policyChip('pop', '人口', cur.growth - cur.n, nxt.growth - nxt.n, policySigned);
  setSum('prod', policyChip('cash', '预算', budgetNow, budgetNext) + policyChip(0, '步装', cur.made[0], a, policySigned) + policyChip(1, '战马', cur.made[1], h, policySigned) + policyChip(2, '弓装', cur.made[2], b, policySigned));
  output.innerHTML = '<span class="mut">产能</span>' + policyChip(0, '步弓', arms) + policyChip(1, '战马', horses) + '<span class="mut">下轮产出</span>' + policyChip(0, '步装', cur.made[0], a, policySigned) + policyChip(2, '弓装', cur.made[2], b, policySigned) + policyChip(1, '战马', cur.made[1], h, policySigned) + policyChip('tax', '净收入', net0, net1, policySigned);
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
  const a = economyStep(before, c), b = economyStep(after, c);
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
