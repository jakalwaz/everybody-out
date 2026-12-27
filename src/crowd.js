// The people. Each one heads for a way out, slows down behind whoever is in front, and takes up real space.
// The walking rule is the collision-free speed model (Tordeux, Chraibi and Seyfried, 2016) with bodies that can be squeezed.
// Positions live in flat arrays that change in place: with 2,000 people and 20 steps a second, copying would be the slowest part.
import { makeGrid, wayOut } from './field.js';

export const STEP = 0.05;
export const CRUSH = 5; // people per square metre where the danger of a crush starts
const [BODY, HEAT, REACH] = [0.22, 0.5, 1];
export const DEFAULTS = { seed: 1, know: 0.3, hurry: 0.35, dark: false, react: 1 };

export function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Scatter each group over its area, on free floor and not on top of each other where there is room. */
function seat(plan, grid, r) {
  const spots = [];
  const near = new Map();
  const key = (x, y) => Math.floor(x) * 4096 + Math.floor(y);
  const gap = (x, y) => { let best = 9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [px, py] of near.get(key(x + i, y + j)) ?? []) best = Math.min(best, Math.hypot(px - x, py - y)); return best; };
  for (const c of plan.crowd) for (let n = 0; n < c.n; n++) {
    let best = null;
    for (let k = 0; k < 24; k++) {
      const [x, y] = [c.x + r() * c.w, c.y + r() * c.h];
      const i = grid.index(x, y);
      if (i < 0 || grid.clear[i] < 0.14 || x < 0 || y < 0 || x > plan.w || y > plan.h) continue;
      const g = gap(x, y);
      if (!best || g > best[2]) best = [x, y, g];
      if (g > 0.75) break;
    }
    if (!best) continue;
    spots.push(best);
    const k = key(best[0], best[1]);
    if (near.has(k)) near.get(k).push(best); else near.set(k, [best]);
  }
  return spots;
}

/** know: how many people only think of the main door (0 to 1). hurry: 0 calm to 1 pushing. */
export function createCrowd(plan, options = {}) {
  const o = { ...DEFAULTS, ...options };
  const r = mulberry(o.seed);
  const grid = makeGrid(plan);
  const { cols, size, clear, pad } = grid;
  const exits = plan.doors.map((d, i) => ({ ...d, i, cells: grid.doorCells[i], out: 0 })).filter((d) => d.exit);
  const cellsOf = (list) => list.flatMap((d) => d.cells);
  const mains = exits.filter((d) => d.main);
  const all = wayOut(grid, cellsOf(exits));
  const habit = mains.length && mains.length < exits.length ? wayOut(grid, cellsOf(mains)) : all;
  let busy = all;
  const spots = seat(plan, grid, r);
  const n = spots.length;
  const [x, y, vx, vy, pace, free, wait, only, state, px, py, stuck] = Array.from({ length: 12 }, () => new Float32Array(n));
  spots.forEach(([sx, sy], i) => {
    x[i] = sx; y[i] = sy;
    const spread = Math.sqrt(-2 * Math.log(1 - r() * 0.999)) * Math.cos(6.283 * r());
    free[i] = Math.max(0.7, Math.min(1.9, 1.34 + spread * 0.2)) * (1 + o.hurry * 0.35) * (o.dark ? 0.55 : 1);
    wait[i] = r() * 3 * o.react * (1.2 - o.hurry * 0.6);
    only[i] = r() < o.know ? 1 : 0;
  });
  const via = new Int16Array(n).fill(-1);
  const [hc, hr] = [Math.ceil(plan.w / HEAT) + 1, Math.ceil(plan.h / HEAT) + 1];
  const [count, peak, long] = [new Float32Array(hc * hr), new Float32Array(hc * hr), new Float32Array(hc * hr)];
  const [bc, br] = [Math.ceil((plan.w + 2 * pad) / REACH), Math.ceil((plan.h + 2 * pad) / REACH)];
  const head = new Int32Array(bc * br);
  const next = new Int32Array(n);
  const bin = (i) => Math.max(0, Math.min(bc - 1, Math.floor((x[i] + pad) / REACH))) + bc * Math.max(0, Math.min(br - 1, Math.floor((y[i] + pad) / REACH)));
  // How sharply people slow down as the gap in front closes. Set so doors pass as many people as in experiments.
  const SLOW = 2.2 - o.hurry * 0.5;
  const CLEAR = REACH - 2 * BODY;
  const s = { n, x, y, vx, vy, pace, state, via, time: 0, left: n, trapped: 0, exits, heat: { cols: hc, rows: hr, size: HEAT, count, peak, long }, worst: { value: 0, x: 0, y: 0 }, curve: [n], grid, step, options: o };
  let ticks = 0;

  const sample = (f, gx, gy) => { // smooth slope of a field at a point, ignoring solid cells
    const i = grid.index(gx, gy);
    if (i < 0) return null;
    const here = f[i];
    if (here === Infinity) return null;
    const v = (j) => (j < 0 || j >= f.length || f[j] === Infinity ? here + size * 0.8 : f[j]);
    let [dx, dy] = [v(i - 1) - v(i + 1), v(i - cols) - v(i + cols)];
    dx += 0.7 * (v(i - cols - 1) - v(i + cols + 1) + v(i + cols - 1) - v(i - cols + 1)) / 1.4;
    dy += 0.7 * (v(i - cols - 1) - v(i + cols + 1) - v(i + cols - 1) + v(i - cols + 1)) / 1.4;
    const l = Math.hypot(dx, dy);
    return l ? [dx / l, dy / l] : null;
  };
  function keepOut(i) { // slide off walls and furniture
    for (let k = 0; k < 2; k++) {
      const c = grid.index(x[i], y[i]);
      if (c < 0) return;
      const room = BODY * 0.8;
      if (clear[c] >= room) return;
      const [gx, gy] = [(clear[c + 1] ?? 0) - (clear[c - 1] ?? 0), (clear[c + cols] ?? 0) - (clear[c - cols] ?? 0)];
      const l = Math.hypot(gx, gy);
      if (!l) return;
      const push = Math.min(0.06, room - clear[c]);
      x[i] += (gx / l) * push; y[i] += (gy / l) * push;
    }
  }
  function rebin() { head.fill(-1); for (let i = 0; i < n; i++) if (state[i] < 2) { const b = bin(i); next[i] = head[b]; head[b] = i; } }
  function around(i, f) {
    const b = bin(i); const c = b % bc;
    for (let dy = -bc; dy <= bc; dy += bc) for (let dx = -1; dx <= 1; dx++) { if (c + dx < 0 || c + dx >= bc) continue; for (let j = head[b + dy + dx] ?? -1; j >= 0; j = next[j]) if (j !== i) f(j); }
  }
  function measure() {
    count.fill(0);
    for (let i = 0; i < n; i++) if (state[i] < 2) { const [c, q] = [Math.floor(x[i] / HEAT), Math.floor(y[i] / HEAT)]; if (c >= 0 && q >= 0 && c < hc && q < hr) count[q * hc + c]++; }
    // Four half-metre squares make one square metre, so this really is "people in this square metre".
    for (let q = 0; q < hr - 1; q++) for (let c = 0; c < hc - 1; c++) {
      const i = q * hc + c;
      const d = count[i] + count[i + 1] + count[i + hc] + count[i + hc + 1];
      count[i] = d;
      if (d > peak[i]) peak[i] = d;
      if (d >= CRUSH) long[i] += 0.5;
      if (d > s.worst.value) s.worst = { value: d, x: (c + 1) * HEAT, y: (q + 1) * HEAT };
    }
  }
  function crowdAware() { // the rest look for the door that will be quickest, queue included
    const slow = new Float32Array(all.length);
    for (let i = 0; i < slow.length; i++) { const [c, q] = [Math.floor(((i % cols) * size - pad) / HEAT), Math.floor((Math.floor(i / cols) * size - pad) / HEAT)]; if (c >= 0 && q >= 0 && c < hc && q < hr) slow[i] = Math.max(0, count[q * hc + c] - 1.5) * 0.55; }
    busy = wayOut(grid, cellsOf(exits), slow);
  }

  function step() {
    if (!s.left) return;
    rebin();
    for (let i = 0; i < n; i++) {
      if (state[i] >= 2) continue;
      if (s.time < wait[i]) { px[i] = 0; py[i] = 0; continue; }
      state[i] = 1;
      const e = sample(only[i] ? habit : busy, x[i], y[i]) ?? sample(all, x[i], y[i]);
      if (!e) { px[i] = 0; py[i] = 0; continue; }
      let [ex, ey] = e;
      around(i, (j) => {
        const [dx, dy] = [x[i] - x[j], y[i] - y[j]];
        const d = Math.hypot(dx, dy) || 0.01;
        if (d > REACH || dx * e[0] + dy * e[1] > 0.1) return;
        const push = 1.3 * Math.exp((2 * BODY - d) / 0.12);
        ex += (dx / d) * push; ey += (dy / d) * push;
      });
      ex += (r() - 0.5) * 0.3; ey += (r() - 0.5) * 0.3; // nobody walks in a perfect line, and it stops two people blocking each other for ever
      const l = Math.hypot(ex, ey) || 1;
      ex /= l; ey /= l;
      if (ex * e[0] + ey * e[1] < 0) { ex = e[0]; ey = e[1]; }
      let gap = REACH;
      around(i, (j) => {
        const [dx, dy] = [x[j] - x[i], y[j] - y[i]];
        const front = dx * ex + dy * ey;
        if (front <= 0 || Math.abs(dx * ey - dy * ex) > 2 * BODY * 0.92) return;
        gap = Math.min(gap, Math.hypot(dx, dy) - 2 * BODY);
      });
      // Someone blocked for a while starts to shuffle and squeeze past, which is what undoes a jam.
      stuck[i] = gap < 0.05 ? stuck[i] + STEP : Math.max(0, stuck[i] - STEP * 2);
      if (stuck[i] > 5) only[i] = 0; // nobody waits for ever at a blocked aisle: they turn round and try another way
      const v = Math.max(0.02 + o.hurry * 0.06 + (stuck[i] > 1.5 ? Math.min(0.35, (stuck[i] - 1.5) * 0.08) * r() : 0), free[i] * Math.min(1, Math.max(0, gap) / CLEAR) ** SLOW);
      px[i] = ex * v; py[i] = ey * v;
    }
    for (let i = 0; i < n; i++) {
      if (state[i] >= 2) continue;
      const k = 0.1; // nobody reaches full speed at once: it takes about half a second
      vx[i] += (px[i] - vx[i]) * k; vy[i] += (py[i] - vy[i]) * k;
      x[i] += vx[i] * STEP; y[i] += vy[i] * STEP;
    }
    rebin();
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) if (state[i] < 2) { around(i, (j) => { if (j < i) return; const [dx, dy] = [x[i] - x[j], y[i] - y[j]]; const d = Math.hypot(dx, dy) || 0.01; const over = 2 * BODY - d; if (over <= 0) return; const m = over * 0.36; x[i] += (dx / d) * m; y[i] += (dy / d) * m; x[j] -= (dx / d) * m; y[j] -= (dy / d) * m; }); }
    for (let i = 0; i < n; i++) {
      if (state[i] >= 2) continue;
      keepOut(i);
      pace[i] += (Math.min(1, Math.hypot(vx[i], vy[i]) / free[i]) - pace[i]) * 0.12;
      const c = grid.index(x[i], y[i]);
      if (c >= 0 && all[c] <= size * 0.9) { state[i] = 2; s.left--; let best = exits[0]; for (const d of exits) if (Math.hypot(d.x - x[i], d.y - y[i]) < Math.hypot(best.x - x[i], best.y - y[i])) best = d; best.out++; via[i] = exits.indexOf(best); }
    }
    ticks++;
    s.time = ticks * STEP;
    if (ticks % 10 === 0) measure();
    if (ticks % 40 === 0 && exits.length > 1) crowdAware();
    if (ticks % 20 === 0) s.curve.push(s.left);
  }
  for (let i = 0; i < n; i++) { const c = grid.index(x[i], y[i]); if (c < 0 || all[c] === Infinity) s.trapped++; }
  measure();
  return s;
}

/** Run to the end without drawing. score is what the layout finder tries to make smaller. */
export function evacuate(plan, options = {}, limit = 600) {
  const s = createCrowd(plan, options);
  let most = null;
  const nearly = Math.ceil((s.n - s.trapped) * 0.05);
  while (s.left > s.trapped && s.time < limit) { s.step(); if (most === null && s.left - s.trapped <= nearly) most = s.time; }
  const crush = s.heat.long.reduce((a, b) => a + b, 0);
  return { time: s.time, most: most ?? s.time, worst: s.worst, crush, out: s.n - s.left, n: s.n, trapped: s.trapped, exits: s.exits.map((d) => d.out), curve: s.curve, score: (most ?? limit) * 0.7 + s.time * 0.3 + Math.min(20, crush * 0.01) + s.trapped * 50 };
}
