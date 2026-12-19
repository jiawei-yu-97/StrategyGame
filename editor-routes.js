'use strict';
window.Routes = (() => {
  let tool, filter, width;
  const MAJOR = new Set(['长江', '汉江', '嘉陵江', '岷江', '渭河']);
  const ensure = () => {
    for (const p of ['routes', 'streams', 'waters']) grid[p] ||= {}
  };

  function put(group, key, value, batch) {
    const old = grid[group][key];
    if (old === value) return;
    batch.push([group, key, old, value]);
    setValue(group, key, value)
  }

  function path(a, b) {
    if (a < 0) return [b];
    const out = [a];
    let k = a,
      guard = grid.n + grid.m + 2;
    while (k !== b && guard--) {
      const [x, y] = origin(b);
      const options = neighbors(k).map(([v]) => {
        const [u, w] = origin(v);
        // Use grid units so even very tall cells cannot make greedy steps loop.
        return [v, Math.hypot((u - x) / grid.dx, (w - y) / grid.dy)]
      }).sort((p, q) => p[1] - q[1]);
      if (!options.length) break;
      k = options[0][0];
      out.push(k)
    }
    return out
  }

  function stroke(a, b, batch) {
    if (b < 0) return;
    ensure();
    const p = path(a, b),
      v = tool.value;
    if (v === 'water' || v === 'eraseWater') {
      for (const k of p){
        if(v==='water'&&grid.occupied.has(k)){msg('城关占地保留，不能涂成水域');continue}
        put('waters',String(k),v==='water'?grid.waters[k]||'手绘':undefined,batch);
      }
      return;
    }
    if (v === 'erase') {
      for (const k of p) {
        put('waters', String(k), undefined, batch);
        for (const [j] of neighbors(k)) {
          const key = edgeKey(k, j);
          put('routes', key, undefined, batch);
          put('streams', key, undefined, batch)
        }
      }
      return
    }
    for (let i = 1; i < p.length; i++) put('routes', edgeKey(p[i - 1], p[i]), v, batch)
  }

  // Follow the Sichuan Min through the named distributaries near Dujiangyan.
  function mainName(name,p){
    const lon=103+p[0]/360,lat=35-p[1]/360;
    if(name==='岷江' && lon>104 && lat>32)return null;
    if(name==='金马河'&&lon<103.7&&lat>31||name==='南河'&&Math.abs(lon-103.828)<.004&&Math.abs(lat-30.407)<.004)return '岷江';
    return name;
  }
  function refresh() {
    const names = new Map();
    for (const crossings of grid.rivers.values())
      for (const [name, tier] of crossings) names.set(name, tier);
    const collator = new Intl.Collator('zh-CN');
    filter.replaceChildren(new Option('全部大河', ''));
    for (const [name, tier] of [...names].sort(([a, i], [b, j]) => i - j || collator.compare(a, b))) {
      if (MAJOR.has(name)) filter.add(new Option(name, name));
    }
  }

  function clear(batch, groups, match = () => true) {
    for (const group of groups)
      for (const [key, value] of Object.entries(grid[group])) {
        if (match(value)) put(group, key, undefined, batch);
      }
  }
  // Choose a single local normal for each occupied cell. Repeated source vertices
  // within a bend should not each add an extra strip of bank.
  function extend(k, dir, batch) {
    const [name, vx, vy] = dir;
    put('waters', String(k), name, batch);
    if (dir[3] === 1) return;
    const [cx, cy] = origin(k);
    const options = neighbors(k).map(([j]) => {
      const [x, y] = origin(j), dx = (x - cx) * aspect, dy = y - cy;
      return {
        j,
        along: Math.abs(dx * vx + dy * vy) / Math.hypot(dx, dy),
        side: dx * vy - dy * vx
      };
    }).sort((a, b) => a.along - b.along);
    const left = options.find(v => v.side > 0),
      right = options.find(v => v.side < 0);
    const first = left || right;
    if (first) put('waters', String(first.j), name, batch);
    if (dir[3] === 3 && left && right) put('waters', String(right.j), name, batch);
  }

  function bypass(g,batch){
    const taken=new Set(g.occupied.keys());
    // Keep all five parts of city footprints dry. Reconnect only through cells
    // immediately beside the walls or through existing reaches of the same river.
    const banks=new Map();
    for(const k of taken){
      const name=g.waters[k];
      if(!name)continue;
      if(!banks.has(name))banks.set(name,new Set());
      for(const [j] of neighbors(k))if(!taken.has(j)&&g.waters[j]===name)banks.get(name).add(j);
      put('waters',String(k),undefined,batch);
    }
    for(const [name,ends] of banks){
      const first=ends.values().next().value;
      if(first==null)continue;
      const queue=[first],prev=new Map([[first,null]]);
      for(const k of queue){
        for(const [j] of neighbors(k)){
          if(prev.has(j)||taken.has(j)||g.waters[j]&&g.waters[j]!==name)continue;
          if(g.waters[j]!==name&&!neighbors(j).some(([n])=>taken.has(n)))continue;
          prev.set(j,k);queue.push(j);
        }
      }
      for(const k of ends)if(prev.has(k)){
        for(let j=k;j!=null;j=prev.get(j))put('waters',String(j),name,batch);
      }
    }
  }
  function generate(selected = filter.value, riverWidth = +width.value, quiet = false) {
    const batch = [],
      cells = new Map(),
      names = new Set();
    for (const [tier, raw, points] of window.RIVERS) {
      const name=mainName(raw,points);
      if (selected ? name !== selected : !MAJOR.has(name)) continue;
      names.add(name);
      let previous = -1;
      for (let i = 0; i < points.length - 2; i += 2) {
        const x = points[i],
          y = points[i + 1],
          u = points[i + 2],
          v = points[i + 3];
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(u - x) / grid.dx, Math.abs(v - y) / grid.dy) *
          3));
        for (let t = 0; t <= steps; t++) {
          const k = hit(x + (u - x) * t / steps, y + (v - y) * t / steps);
          if (k < 0) {
            previous = -1;
            continue
          }
          if (previous === k) continue;
          {
            for (const cell of path(previous, k))
              if (!cells.has(cell)) cells.set(cell, [name, (u - x) * aspect, v - y, riverWidth]);
          }
          previous = k;
        }
      }
    }
    // Regeneration replaces just the selected named river and preserves hand-drawn lines.
    if (!cells.size) {
      if (!quiet) msg('没有新增河段。请检查当前范围或已有线路。');
      return 0
    }
    for (const [key, value] of Object.entries(grid.streams)) {
      if (names.has(value)) put('streams', key, undefined, batch);
    }
    clear(batch, ['waters'], name => names.has(name));
    for (const [k, dir] of cells) extend(k, dir, batch);
    if (!quiet) { bypass(grid,batch);record(batch);update(); }
    const count = Object.values(grid.waters).filter(name => names.has(name))
      .length;
    if (!quiet) msg((selected || '主要河道') + ' · ' + count + ' 个水域格 · 可撤销');
    return count;
  }

  function init() {
    const section = document.createElement('section');
    section.id = 'routePanel';
    section.innerHTML = `
   <h3>从真实河道生成</h3>
   <div class="row"><select id="riverName" class="grow" title="只生成长江、汉江、嘉陵江、岷江、渭河。其余支流按可涉渡处理。"></select>
   <select id="riverWidth" title="水域按目标格宽向两岸扩展，弯道可能更宽。">
    <option value="1">1 格水域</option><option value="2">2 格水域</option><option value="3">3 格水域</option>
   </select></div>
   <div class="row"><button id="makeRiver" class="gold" title="替换同名游戏河道，保留原始河线和手绘道路。">生成河道</button>
   <button id="clearRoutes" title="清空全部游戏河道和道路，不删除真实水系。可整批撤销。">清空路网与河道</button></div>
   <small>蓝色填充占格。再次生成会替换同名河道，弯道与交汇处宽度可能变化。</small>
   <h3 style="margin-top:18px">手绘线路</h3>
   <div class="row"><select id="routeTool" class="grow" title="沿格心连线画道路或水域。只擦水域保留道路。擦除会清除水域及相连道路。">
    <option value="road">道路</option><option value="mountain">山道</option><option value="plank">栈道</option><option value="water">手绘水域</option><option value="eraseWater">只擦水域</option><option value="erase">擦除</option>
   </select><button id="startRoute" title="开启后拖过连续格子，每笔可撤销。切到浏览即可退出。">开始手绘</button></div>
   <small>道路为实线，山道为虚线，栈道为点线。线路只记录位置，不改写手动通行规则。</small>`;
    $('brush').closest('section').after(section);
    filter = $('riverName');
    width = $('riverWidth');
    tool = $('routeTool');
    $('startRoute').onclick = () => choose(mode === 'route' ? 'pan' : 'route');
    $('clearRoutes').onclick = () => {
      const batch = [];
      clear(batch, ['routes', 'streams', 'waters']);
      record(batch);
      update();
      msg(batch.length ? '已清空道路与游戏河道，可撤销' : '没有需要清除的线路');
    };
    $('makeRiver').onclick = () => generate();
  }

  function draw(game = false) {
    ensure();
    ctx.save();
    if (!game) for (const key of Object.keys(grid.waters)) {
      const [x, y] = origin(+key);
      if (X(x + grid.dx) < 0 || X(x) > vw || Y(y + grid.dy) < 0 || Y(y) > vh) continue;
      ctx.fillStyle = '#087fbd99';
      ctx.fillRect(X(x), Y(y), grid.dx * aspect * scale, grid.dy * scale)
    }
    for (const [key, v] of Object.entries(grid.routes)) {
        const [a, b] = key.split('-').map(Number);
        let p;
        {
          const [x, y] = origin(a), [u, w] = origin(b);
          p = [x + grid.dx / 2, y + grid.dy / 2, u + grid.dx / 2, w + grid.dy / 2]
        }
        if (Math.max(X(p[0]), X(p[2])) < 0 || Math.min(X(p[0]), X(p[2])) > vw || Math.max(Y(p[1]), Y(p[3])) <
          0 || Math.min(Y(p[1]), Y(p[3])) > vh) continue;
        ctx.beginPath();
        ctx.moveTo(X(p[0]), Y(p[1]));
        ctx.lineTo(X(p[2]), Y(p[3]));
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#4e3022';
        ctx.setLineDash([]);
        ctx.stroke();
        ctx.strokeStyle = v === 'road' ? '#ffd592' : v === 'mountain' ?
          '#ffd695' : '#fff3d9';
        ctx.lineWidth = 2.3;
        ctx.setLineDash(v === 'mountain' ? [4, 3] : v === 'plank' ? [2, 2] : []);
        ctx.stroke()
      }
    ctx.restore()
  }

  function describe(k) {
    ensure();
    const items = [];
    if (grid.waters[k]) items.push('水域 ' + grid.waters[k]);
    for (const [j] of neighbors(k)) {
      const key = edgeKey(k, j);
      if (grid.routes[key]) items.push(({
        road: '道路',
        mountain: '山道',
        plank: '栈道'
      })[grid.routes[key]]);

    }
    return [...new Set(items)].join('、')
  }

  function validate(f, g) {
    for (const group of ['routes', 'streams', 'waters']) {
      const obj = f[group] === undefined ? {} : f[group];
      if (!obj || obj.constructor !== Object) throw Error(group + ' 记录错误');
      for (const [key, value] of Object.entries(obj)) {
        if (typeof value !== 'string' || !value || value.length > 200) throw Error(group + ' 记录错误');
        if (group === 'waters') {
          if (!/^(0|[1-9]\d*)$/.test(key) || +key >= g.cells.length) throw Error('水域记录错误')
        } else {
          const [a, b] = key.split('-').map(Number);
          if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b >= g.cells.length || edgeKey(a, b) !==
            key || !neighbors(a, g).some(([j]) => j === b)) throw Error('线路记录错误');
          if (group === 'routes' && !['road', 'mountain', 'plank'].includes(value)) throw Error('道路类型错误')
        }
      }
      g[group] = obj
    }
  }
  function seed(g) {
    if (g !== grid) throw Error('请先安装目标格网');
    ensure();
    const result = {};
    for (const name of [...MAJOR].reverse()) result[name] = generate(name, name === '长江' ? 2 : 1, true);
    result.total = Object.keys(grid.waters).length;
    return result;
  }
  return {
    mainName,seed,bypass,
    init,
    refresh,
    draw,
    stroke,
    describe,
    validate
  };
})();
