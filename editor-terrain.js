'use strict';
window.Terrain = (() => {
  const W = 2448,
    H = 2160,
    dy = 111200 / 360,
    dx = dy * Math.cos(32 * Math.PI / 180),
    N = W * H;
  let angles, heights, channels, seen, queue, source;

  function prepare(p) {
    if (source === p) return;
    source = p;
    heights = new Uint16Array(N);
    angles = new Uint8Array(N);
    channels = new Uint8Array(N);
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
      }
    const s = sum / count,
      f = 100 * flat / count,
      relief = hi - lo,
      threshold = lo + relief * .3;
    let valley = false;
    if (count > queue.length) queue = new Int32Array(count);
    if (relief >= 100 && right - left >= 3 && bottom - top >= 3)
      for (let y = top; y < bottom; y++)
        for (let x = left; x < right; x++) {
          const start = y * W + x;
          if (seen[start] || heights[start] > threshold || angles[start] > 15) continue;
          let head = 0,
            tail = 0,
            sides = 0;
          queue[tail++] = start;
          seen[start] = 1;
          while (head < tail) {
            const i = queue[head++],
              px = i % W,
              py = (i - px) / W;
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
            if (px > left) add(i - 1);
            if (px + 1 < right) add(i + 1);
            if (py > top) add(i - W);
            if (py + 1 < bottom) add(i + W);
          }

          function add(i) {
            if (!seen[i] && heights[i] <= threshold && angles[i] <= 15) {
              seen[i] = 1;
              queue[tail++] = i
            }
          }
          if ((sides & (sides - 1)) !== 0 && tail >= Math.min(right - left, bottom - top)) {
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

  function joined(a, b, g) {
    const A = bounds(a, g),
      B = bounds(b, g);
    if (A[2] === B[0] || B[2] === A[0]) {
      const l = A[2] === B[0] ? A : B,
        r = l === A ? B : A;
      for (let y = Math.max(l[1], r[1]); y < Math.min(l[3], r[3]); y++)
        if (channels[y * W + l[2] - 1] && channels[y * W + r[0]]) return true;
    } else if (A[3] === B[1] || B[3] === A[1]) {
      const t = A[3] === B[1] ? A : B,
        d = t === A ? B : A;
      for (let x = Math.max(t[0], d[0]); x < Math.min(t[2], d[2]); x++)
        if (channels[(t[3] - 1) * W + x] && channels[d[1] * W + x]) return true;
    }
    return false;
  }

  function passage(a, b, g) {
    const x = g.cells[a],
      y = g.cells[b];
    if (!x || !y) return 2;
    const grade = Math.max(x.slope || 0, y.slope || 0),
      relief = Math.abs(x.z - y.z);
    if (x.valley && y.valley && grade < 20 && relief < 300 && joined(a, b, g)) return 0;
    if (grade >= 25 || relief >= 500) return 2;
    if (grade >= 10 || relief >= 150 || Math.max(x.land, y.land) === 2) return 1;
    return 0;
  }
  return {
    prepare,
    sample,
    slope,
    passage,
    channel: i => channels[i]
  };
})();
