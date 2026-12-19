function productionCapacity(c) {
 const craft = 1 + politicsDelta(c) * economy.governor.craft;
 return [700,300].map((n,i) => Math.floor(c.build[i] * n * craft + 1e-9));
}
function economyStep(c, policy, production = true) {
 const { tax, draft } = policy;
 const { pop, pros, build: b } = c;
 const pol = politicsDelta(c);
 const bonus = k => 1 + pol * economy.governor[k];
 const growth = Math.round(pop * .012 * Math.max(0, 1 - pop / economy.capacity) * bonus('growth'));
 const n = production ? Math.min(pop, Math.floor(pop * draft / 1000 * bonus('draft'))) : 0;
 const income = Math.floor(pop * tax / 2000 * (.25 + pros / 100) * (1 + b[2] * .2) * bonus('income'));
 const grain = Math.floor(pop * tax / 1000 * (.7 + pros / 200) * (1 + b[3] * .2) * bonus('income'));
 c.pop += growth - n;
 c.res += n;
 c.cash += income;
 c.grain = Math.min(storage(c), c.grain + grain);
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
 return { growth, n, income, grain, made };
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
function renderPolicy(c, root, again) {
 const policy = policies[c.s];
 const draft = { tax: policy.tax, draft: policy.draft, gov: c.gov, budget: [...c.budget] };
 const wrap = document.createElement('section');
 wrap.className = 'policy-page';
 root.append(wrap);
 const preview = document.createElement('div');
 preview.className = 'policy-preview';
 wrap.append(preview);
 const locked = c.policyRound === round, globalLocked = policy.changedRound === round;
 function section(title) {
  const h = document.createElement('h3'); h.textContent = title; wrap.append(h);
  const controls = document.createElement('div'); controls.className = 'policy-controls'; wrap.append(controls);
  return controls;
 }
 function select(parent, label, items, value, fn, disabled) {
  const el = gameSelect(label, items, value, v => { fn(v); update(); });
  el.disabled = disabled;
  parent.append(el);
 }
 const fields = [];
 function stepper(parent, label, value, max, fn, disabled = locked) {
  const row = document.createElement('label'), input = document.createElement('input');
  row.append(label, input); parent.append(row);
  Object.assign(input, {type:'number', inputMode:'numeric', min:0, max, step:1, value, required:true, disabled});
  fields.push(input);
  input.oninput = () => {
   if (input.validity.valid) fn(input.valueAsNumber);
   update();
  };
 }
 const basic = section('基本政策');
 stepper(basic, '全境税率 %', draft.tax, economy.taxMax, v => draft.tax = v, locked || globalLocked);
 stepper(basic, '全境征兵 ‰', draft.draft, economy.draftMax, v => draft.draft = v, locked || globalLocked);
 select(basic, '本城太守', [c.gov,...c.free].map(n => [n,n+' · 政'+politicsOf({gov:n})]), draft.gov, v => draft.gov = v, locked);
 const production = section('生产预算 · 钱');
 for (const k of [0, 2, 1]) {
  stepper(production, ['步装', '战马', '弓装'][k], draft.budget[k], economy.budgetMax, v => draft.budget[k] = v);
 }
 const output = document.createElement('small');
 wrap.append(output);
 const button = document.createElement('button');
 const status = document.createElement('small');
 status.setAttribute('role','status');
 button.className = 'gold'; button.textContent = '确认更改';
 wrap.append(status,button);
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
  button.hidden = !pending;
  button.disabled = !pending || !!invalid;
  status.textContent = pending ? '未确认 · 仍按原政策执行' : locked ? '已生效 · 本轮已调整' : '现行政策 · 每轮自动执行';
  if (invalid) {
   output.textContent = '';
   preview.textContent = '请输入 0–' + invalid.max + ' 的整数';
   return;
  }
  const copy = policyClone(c); copy.gov = draft.gov; copy.budget = [...draft.budget];
  const result = economyStep(copy, draft);
  const [arms,horses] = productionCapacity(c);
  const [a,h,b] = result.made;
  output.textContent = '当前产能　步弓共 '+arms+' · 战马 '+horses+'　｜　预计产出　步 '+a+' · 弓 '+b+' · 马 '+h;
  const metrics = [['pop', '人口', c.pop, copy.pop], ['pros', '繁荣', c.pros, copy.pros], ['cash', '钱', c.cash, copy.cash], ['grain', '粮', c.grain, copy.grain], ['res', '预备役', c.res, copy.res], ...[0, 1, 2].map(k => [k, ['步装', '战马', '弓装'][k], c.gear[k], copy.gear[k]])];
  preview.innerHTML = '<h3>当前库存 · 下轮预计变化</h3><div class="policy-metrics">' + metrics.map(([icon, label, current, next]) => policyMetric(icon, label, current, next - current)).join('') + '</div><small>人口自增 ' + result.growth + ' · 征兵 ' + result.n + ' · 税金 ' + result.income + ' · 征粮 ' + result.grain + '</small><small>施工速度 ' + policyWork(c) + ' → ' + policyWork(copy) + ' 工/轮</small>';
 }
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
 const effects = ['生产步装与弓装', '生产战马', '提高税收与繁荣', '提高征粮收入', '增加粮食储存上限', '提高驻军训练与休整效率'];
 const artwork = ['forge','stable','market','farm','granary','camp'];
 const cards = economy.buildings.map((name, k) => {
  const card = document.createElement('button'); card.className = 'building-card';
  card.innerHTML = '<img alt="" src="assets/field/v03/' + artwork[k] + '.png"><b>' + resourceIcon([0,1,'cash','grain','grain','res'][k]) + ' ' + name + ' × ' + c.build[k] + '</b><span>' + effects[k] + '</span>';
  card.onclick = () => { selected = k; update(); }; grid.append(card); return card;
 });
 button.onclick = () => { if (buildHouse(c, selected)) again(); };
 function update() {
  cards.forEach((card, k) => card.classList.toggle('on', k === selected));
  const before = policyClone(c), after = policyClone(c); after.build[selected]++;
  const a = economyStep(before, policies[c.s]), b = economyStep(after, policies[c.s]);
  const cap = productionCapacity(c), future = productionCapacity(after);
  const metrics = [policyMetric('cash', '下轮税金', a.income, b.income - a.income), policyMetric('grain', '下轮征粮', a.grain, b.grain - a.grain), policyMetric('pros', '下轮繁荣', before.pros, after.pros - before.pros), ...[0, 1, 2].map(k => policyMetric(k, ['步装产出', '战马产出', '弓装产出'][k], a.made[k], b.made[k] - a.made[k])), policyMetric('grain', '粮仓容量', storage(c), storage(after) - storage(c)), policyMetric(0, '步弓现有产能', cap[0], future[0] - cap[0]), policyMetric(1, '战马现有产能', cap[1], future[1] - cap[1])];
  const oldCamp = c.build[5] * 15, newCamp = after.build[5] * 15;
  const relevant=[[7,3,5],[8,4],[0,2],[1],[6],[]][selected].map(i=>metrics[i]);
  if(selected===5)relevant.push(policyMetric('res','训练与休整加成 %',oldCamp,newCamp-oldCamp));
  const turns=Math.ceil((c.queue.reduce((sum,j)=>sum+j.left,0)+economy.work)/work);
  details.innerHTML='<h4>'+economy.buildings[selected]+' · 当前值 · 建成后变化</h4><div class="policy-metrics">'+relevant.join('')+
   '</div><p>'+resourceIcon('cash')+' <b class="down">−'+economy.price+'</b>　预计 '+turns+' 轮完工</p>';
  button.textContent = c.buildRound === round ? '本轮已营建' : '确认营建 · ' + economy.buildings[selected];
  button.disabled = c.buildRound === round || occupied(c) >= economy.slots || c.cash < economy.price;
 }
 update();
}
