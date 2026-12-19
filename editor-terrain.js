'use strict';
window.Terrain = (() => {
  const W = 2448,
    H = 2160,
    dy = 111200 / 360,
    dx = dy * Math.cos(32 * Math.PI / 180),
    N = W * H;
  let angles, heights, channels, seen, queue, source, components, componentId;

  function prepare(p) {
    if (source === p) return;
    source = p;
    heights = new Uint16Array(N);
    angles = new Uint8Array(N);
    channels = new Uint8Array(N);
    components = new Int32Array(N);
    componentId = 0;
    seen = new Uint8Array(N);
    queue = new Int32Array(1024);
    for (let i = 0; i < N; i++) heights[i] = p[4 * i] * 256 + p[4 * i + 1];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x,
          l = x ? i - 1 : i,
          r = x + 1 < W ? i + 1 : i,
          u = y ? i - W : i,
          d = y + 1 < H ? i + W : i;
        const gx = (heights[r] - heights[l]) / ((r === i || l === i ? 1 : 2) * dx),
          gy = (heights[d] - heights[u]) / ((d === i || u === i ? 1 : 2) * dy);
        angles[i] = Math.round(Math.atan(Math.hypot(gx, gy)) * 180 / Math.PI);
      }
  }

  function slope(i) {
    return angles[i]
  }

  function sample(left, top, right, bottom, lo, hi) {
    let sum = 0,
      flat = 0,
      count = 0;
    for (let y = top; y < bottom; y++)
      for (let x = left; x < right; x++) {
        const i = y * W + x,
          s = angles[i];
        sum += s;
        flat += s < 5;
        count++;
        seen[i] = 0;
        channels[i] = 0;
        components[i] = 0;
      }
    const s = sum / count,
      f = 100 * flat / count,
      relief = hi - lo,
      threshold = relief >= 100 ? lo + relief * .3 : hi;
    let valley = false;
    if (count > queue.length) queue = new Int32Array(count);
    if (count > 0)
      for (let y = top; y < bottom; y++)
        for (let x = left; x < right; x++) {
          const start = y * W + x;
          if (seen[start] || heights[start] > threshold || angles[start] > 15) continue;
          const label = ++componentId;
          let head = 0,
            tail = 0,
            sides = 0;
          queue[tail++] = start;
          seen[start] = 1;
          while (head < tail) {
            const i = queue[head++],
              px = i % W,
              py = (i - px) / W;
            components[i] = label;
            // Ignore contacts at a corner. A turning corridor must reach two central exits.
            const rx = (px - left + .5) / (right - left),
              ry = (py - top + .5) / (bottom - top);
            if (ry >= .2 && ry <= .8) {
              if (px === left) sides |= 1;
              if (px === right - 1) sides |= 2;
            }
            if (rx >= .2 && rx <= .8) {
              if (py === top) sides |= 4;
              if (py === bottom - 1) sides |= 8;
            }
            if (px > left) add(i - 1,i,dx);
            if (px + 1 < right) add(i + 1,i,dx);
            if (py > top) add(i - W,i,dy);
            if (py + 1 < bottom) add(i + W,i,dy);
          }

          function add(i,from,spacing) {
            if(Math.abs(heights[from]-heights[i])>spacing*Math.tan(Math.PI/12))return;
            if (!seen[i] && heights[i] <= threshold && angles[i] <= 15) {
              seen[i] = 1;
              queue[tail++] = i
            }
          }
          if (relief >= 100 && right-left>=3 && bottom-top>=3 && (sides & (sides - 1)) !== 0 && tail >= Math.min(right - left, bottom - top)) {
            valley = true;
            for (let j = 0; j < tail; j++) channels[queue[j]] = 1;
          }
        }
    const land = s >= 15 || relief >= 500 && s >= 8 ? 2 : s >= 5 || relief >= 100 && f < 70 ? 1 : 0;
    return {
      land,
      slope: s,
      flat: f,
      valley
    };
  }

  function bounds(k, g) {
    const c = k % g.n,
      r = Math.floor(k / g.n),
      x = g.bounds[0] + c * g.dx,
      y = g.bounds[1] + (r + (c & 1) / 2) * g.dy;
    return [Math.round(x), Math.round(y), Math.round(x + g.dx), Math.round(y + g.dy)]
  }

  // Each run belongs to a pair of cell-local components. Components are
  // returned in the same order as the input cells for route continuity checks.
  function outlet(a, b, g) {
    if (!g.cells[a] || !g.cells[b]) return null;
    const A = bounds(a, g), B = bounds(b, g), pairs = [];
    if (A[2] === B[0] || B[2] === A[0]) {
      const forward = A[2] === B[0], l = forward ? A : B, r = forward ? B : A;
      for (let y = Math.max(l[1], r[1]); y < Math.min(l[3], r[3]); y++) {
        const i = y * W + l[2] - 1, j = y * W + r[0];
        pairs.push(forward ? [i,j,dy,dx] : [j,i,dy,dx]);
      }
    } else if (A[3] === B[1] || B[3] === A[1]) {
      const forward = A[3] === B[1], t = forward ? A : B, d = forward ? B : A;
      for (let x = Math.max(t[0], d[0]); x < Math.min(t[2], d[2]); x++) {
        const i = (t[3] - 1) * W + x, j = d[1] * W + x;
        pairs.push(forward ? [i,j,dx,dy] : [j,i,dx,dy]);
      }
    }
    const runs = []; let run = null;
    for (const [i,j,width,spacing] of pairs) {
      const delta = Math.abs(heights[i] - heights[j]);
      const grade = Math.max(angles[i], angles[j], Math.atan(delta / spacing) * 180 / Math.PI);
      const ca = components[i], cb = components[j];
      if (grade <= 15 && ca && cb) {
        if (!run || run.components[0] !== ca || run.components[1] !== cb) {
          run = { width: 0, maxSlope: 0, maxHeightDifference: 0, components: [ca, cb] }; runs.push(run);
        }
        run.width += width;
        run.maxSlope = Math.max(run.maxSlope, grade);
        run.maxHeightDifference = Math.max(run.maxHeightDifference, delta);
      } else run = null;
    }
    const easy=r=>r.width>=500 && r.maxHeightDifference<=45 && r.maxSlope<=10;
    runs.sort((x,y) => Number(easy(y))-Number(easy(x)) || y.width - x.width);
    return { width: runs[0]?.width || 0, maxSlope: runs[0]?.maxSlope ?? null,
      maxHeightDifference: runs[0]?.maxHeightDifference ?? null, runs };
  }
  function passage(a, b, g) {
    const out = outlet(a, b, g);
    if (!out || !out.width) return 2;
    return out.runs.some(run=>run.width>=500 && run.maxHeightDifference<=45 && run.maxSlope<=10) ? 0 : 1;
  }
  return {
    prepare,
    sample,
    slope,
    passage,
    outlet,
    channel: i => channels[i]
  };
})();
