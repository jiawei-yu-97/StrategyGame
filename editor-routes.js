'use strict';
window.Routes = (() => {
  let tool, filter, width;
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

  // A river follows connected cell boundaries. Vertices are represented in
  // half-row units, which avoids floating point matching at staggered columns.
  function vertexEdges(k) {
    const c = k % grid.n,
      r = Math.floor(k / grid.n),
      result = [];
    for (const [j] of neighbors(k)) {
      const d = j % grid.n,
        q = Math.floor(j / grid.n);
      let p;
      if (c === d) {
        const y = 2 * Math.max(r, q) + (c & 1);
        p = [
          [c, y],
          [c + 1, y]
        ]
      } else {
        const x = Math.max(c, d),
          y = Math.max(2 * r + (c & 1), 2 * q + (d & 1));
        p = [
          [x, y],
          [x, y + 1]
        ]
      }
      result.push({
        key: edgeKey(k, j),
        p
      });
    }
    return result;
  }

  function riverBetween(a, b, value, batch) {
    if (a < 0 || b < 0 || a === b) return;
    const cells = new Set([...path(a, b)]);
    for (const k of [...cells])
      for (const [j] of neighbors(k)) cells.add(j);
    const edges = new Map();
    for (const k of cells)
      for (const e of vertexEdges(k)) edges.set(e.key, e);
    const graph = new Map(),
      id = p => p.join(',');
    for (const e of edges.values())
      for (let i = 0; i < 2; i++) {
        const from = id(e.p[i]),
          to = id(e.p[1 - i]);
        if (!graph.has(from)) graph.set(from, []);
        graph.get(from).push([to, e.key]);
      }
    const center = k => {
      const [x, y] = origin(k);
      return [(x - grid.bounds[0]) / grid.dx + .5, 2 * (y - grid.bounds[1]) / grid.dy + 1]
    };
    const nearest = p => [...graph.keys()].sort((u, v) => {
      const dist = s => {
        const [x, y] = s.split(',').map(Number);
        return Math.hypot((x - p[0]) * grid.dx * aspect, (y - p[1]) * grid.dy / 2)
      };
      return dist(u) - dist(v) || u.localeCompare(v)
    })[0];
    const start = nearest(center(a)),
      end = nearest(center(b));
    if (!start || !end) return;
    const queue = [start],
      seen = new Map([
        [start, null]
      ]);
    for (let i = 0; i < queue.length && !seen.has(end); i++)
      for (const [next, key] of graph.get(queue[i]) || [])
        if (!seen.has(next)) {
          seen.set(next, [queue[i], key]);
          queue.push(next)
        }
    let current = end;
    while (current !== start && seen.has(current)) {
      const previous = seen.get(current);
      if (!previous) break;
      put('streams', previous[1], value, batch);
      current = previous[0]
    }
  }

  function stroke(a, b, batch) {
    if (b < 0) return;
    ensure();
    const p = path(a, b),
      v = tool.value;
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
    if (v === 'river') {
      riverBetween(a, b, '手绘', batch);
      return
    }
    for (let i = 1; i < p.length; i++) put('routes', edgeKey(p[i - 1], p[i]), v, batch)
  }

  function refresh() {
    const names = new Map();
    for (const crossings of grid.rivers.values())
      for (const [name, tier] of crossings) names.set(name, tier);
    const collator = new Intl.Collator('zh-CN');
    filter.replaceChildren(new Option('全部主要河道', ''));
    for (const [name] of [...names].sort(([a, i], [b, j]) => i - j || collator.compare(a, b))) {
      if (name !== '未命名河道') filter.add(new Option(name, name));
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
    if (+width.value === 1) return;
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
    if (+width.value === 3 && left && right) put('waters', String(right.j), name, batch);
  }

  function generate() {
    const batch = [],
      cells = new Map(),
      names = new Set();
    for (const [tier, name, points] of window.RIVERS) {
      if (filter.value ? name !== filter.value : tier !== 1) continue;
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
          if (+width.value) {
            for (const cell of path(previous, k))
              if (!cells.has(cell)) cells.set(cell, [name, (u - x) * aspect, v - y]);
          } else riverBetween(previous, k, name, batch);
          previous = k;
        }
      }
    }
    // Regeneration replaces just the selected named river and preserves hand-drawn lines.
    const newEdges = new Set(batch.map(change => change[1]));
    if (!cells.size && !newEdges.size) {
      msg('没有新增河段。请检查当前范围或已有线路。');
      return
    }
    for (const [key, value] of Object.entries(grid.streams)) {
      if (names.has(value) && !newEdges.has(key)) put('streams', key, undefined, batch);
    }
    clear(batch, ['waters'], name => names.has(name));
    for (const [k, dir] of cells) extend(k, dir, batch);
    record(batch);
    update();
    const count = Object.values(+width.value ? grid.waters : grid.streams).filter(name => names.has(name))
      .length;
    msg((filter.value || '主要河道') + ' · ' + count + (+width.value ? ' 个水域格' : ' 条共边') + ' · 可撤销');
  }

  function init() {
    const section = document.createElement('section');
    section.id = 'routePanel';
    section.innerHTML = `
   <h3>从真实河道生成</h3>
   <div class="row"><select id="riverName" class="grow" title="只列出当前格网内有名称的河道。主河排在前面。"></select>
   <select id="riverWidth" title="格边河不占格。水域按目标格宽向两岸扩展，弯道可能更宽。">
    <option value="0">格边河</option><option value="1">1 格水域</option><option value="2">2 格水域</option><option value="3">3 格水域</option>
   </select></div>
   <div class="row"><button id="makeRiver" class="gold" title="替换同名游戏河道，保留原始河线和手绘道路。">生成河道</button>
   <button id="clearRoutes" title="清空全部游戏河道和道路，不删除真实水系。可整批撤销。">清空路网与河道</button></div>
   <small>蓝线沿格边，蓝色填充占格。再次生成会替换同名河道，弯道与交汇处宽度可能变化。</small>
   <h3 style="margin-top:18px">手绘线路</h3>
   <div class="row"><select id="routeTool" class="grow" title="沿格心连线画道路，沿共边画河。擦除会移除经过格上的水域及相连的道路和格边河。">
    <option value="road">道路</option><option value="mountain">山道</option><option value="plank">栈道</option><option value="river">格边河</option><option value="erase">擦除</option>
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
    $('makeRiver').onclick = generate;
  }

  function draw() {
    ensure();
    ctx.save();
    for (const key of Object.keys(grid.waters)) {
      const [x, y] = origin(+key);
      if (X(x + grid.dx) < 0 || X(x) > vw || Y(y + grid.dy) < 0 || Y(y) > vh) continue;
      ctx.fillStyle = '#087fbd99';
      ctx.fillRect(X(x), Y(y), grid.dx * aspect * scale, grid.dy * scale)
    }
    for (const [group, color] of [
        ['streams', '#087bc2'],
        ['routes', '#a05a2c']
      ])
      for (const [key, v] of Object.entries(grid[group])) {
        const [a, b] = key.split('-').map(Number);
        let p;
        if (group === 'streams') p = segment(a, b);
        else {
          const [x, y] = origin(a), [u, w] = origin(b);
          p = [x + grid.dx / 2, y + grid.dy / 2, u + grid.dx / 2, w + grid.dy / 2]
        }
        if (Math.max(X(p[0]), X(p[2])) < 0 || Math.min(X(p[0]), X(p[2])) > vw || Math.max(Y(p[1]), Y(p[3])) <
          0 || Math.min(Y(p[1]), Y(p[3])) > vh) continue;
        ctx.beginPath();
        ctx.moveTo(X(p[0]), Y(p[1]));
        ctx.lineTo(X(p[2]), Y(p[3]));
        ctx.lineWidth = group === 'streams' ? 4.5 : 4;
        ctx.strokeStyle = group === 'streams' ? '#e2f9ff' : '#4e3022';
        ctx.setLineDash([]);
        ctx.stroke();
        ctx.strokeStyle = group === 'streams' ? color : v === 'road' ? '#ffd592' : v === 'mountain' ?
          '#ffd695' : '#fff3d9';
        ctx.lineWidth = group === 'streams' ? 2.8 : 2.3;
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
      if (grid.streams[key]) items.push('格边河 ' + grid.streams[key])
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
  return {
    init,
    refresh,
    draw,
    stroke,
    describe,
    validate
  };
})();
