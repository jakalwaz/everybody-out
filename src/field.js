// Turns a plan into a grid: what is solid, how far every spot is from something solid, and how far from a way out.
import { WALL } from './plan.js';

const BLOCK = 1e9;
const PAD = 1.6; // metres of outside around the plan, so people can walk out through a door

export function makeGrid(plan) {
  const size = Math.max(0.1, Math.sqrt(((plan.w + 2 * PAD) * (plan.h + 2 * PAD)) / 150000));
  const [cols, rows] = [Math.ceil((plan.w + 2 * PAD) / size), Math.ceil((plan.h + 2 * PAD) / size)];
  const solid = new Uint8Array(cols * rows);
  const at = (c, r) => [(c + 0.5) * size - PAD, (r + 0.5) * size - PAD];
  const each = (x0, y0, x1, y1, f) => {
    for (let r = Math.max(0, Math.floor((y0 + PAD) / size)); r <= Math.min(rows - 1, Math.ceil((y1 + PAD) / size)); r++)
      for (let c = Math.max(0, Math.floor((x0 + PAD) / size)); c <= Math.min(cols - 1, Math.ceil((x1 + PAD) / size)); c++) f(r * cols + c, ...at(c, r));
  };
  const half = Math.max(WALL / 2, size * 0.75);
  for (const [x0, y0, x1, y1] of plan.walls) {
    const [dx, dy] = [x1 - x0, y1 - y0];
    const l2 = dx * dx + dy * dy || 1;
    each(Math.min(x0, x1) - half, Math.min(y0, y1) - half, Math.max(x0, x1) + half, Math.max(y0, y1) + half, (i, x, y) => {
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l2));
      if (Math.hypot(x - x0 - dx * t, y - y0 - dy * t) <= half) solid[i] = 1;
    });
  }
  const doorCells = plan.doors.map((d) => {
    const [cx, cy] = [Math.cos(d.a), Math.sin(d.a)];
    const cells = [];
    each(d.x - d.w - 1, d.y - d.w - 1, d.x + d.w + 1, d.y + d.w + 1, (i, x, y) => {
      const [along, across] = [(x - d.x) * cx + (y - d.y) * cy, Math.abs((y - d.y) * cx - (x - d.x) * cy)];
      if (Math.abs(along) <= d.w / 2 && across <= half + size) { solid[i] = 0; if (across <= half) cells.push(i); }
    });
    return cells;
  });
  for (const t of plan.things) each(t.x, t.y, t.x + t.w, t.y + t.h, (i, x, y) => { if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) solid[i] = 1; });
  return { size, cols, rows, solid, doorCells, clear: distances(solid, cols, rows, size), index: (x, y) => { const [c, r] = [Math.floor((x + PAD) / size), Math.floor((y + PAD) / size)]; return c < 0 || r < 0 || c >= cols || r >= rows ? -1 : r * cols + c; }, pad: PAD };
}

/** Distance from every cell to the nearest solid one (Felzenszwalb and Huttenlocher's exact method). */
function distances(solid, cols, rows, size) {
  const out = new Float64Array(cols * rows);
  const n = Math.max(cols, rows);
  const [f, v, z] = [new Float64Array(n), new Int32Array(n), new Float64Array(n + 1)];
  const pass = (count, get, set) => {
    for (let q = 0; q < count; q++) f[q] = get(q);
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < count; q++) {
      let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < count; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) ** 2 + f[v[k]]); }
  };
  for (let i = 0; i < out.length; i++) out[i] = solid[i] ? 0 : BLOCK;
  for (let c = 0; c < cols; c++) pass(rows, (q) => out[q * cols + c], (q, d) => { out[q * cols + c] = d; });
  for (let r = 0; r < rows; r++) pass(cols, (q) => out[r * cols + q], (q, d) => { out[r * cols + q] = d; });
  return Float32Array.from(out, (d) => Math.max(0, Math.sqrt(d) - 0.5) * size);
}

/** Walking time to the nearest of these cells, spreading outwards like a wave (fast marching). slow: extra cost per cell. */
export function wayOut(grid, targets, slow = null) {
  const { cols, rows, solid, clear, size } = grid;
  const time = new Float32Array(cols * rows).fill(Infinity);
  const done = new Uint8Array(cols * rows);
  // Cells wait in buckets by time instead of in a sorted heap. Within a bucket the order is loose, which moves a route by
  // a centimetre or two and makes this several times quicker.
  const width = size * 0.5;
  const buckets = [];
  const push = (i, t) => { (buckets[Math.floor(t / width)] ??= []).push(i); };
  for (const i of targets) if (!solid[i]) { time[i] = 0; push(i, 0); }
  for (let b = 0; b < buckets.length; b++) for (let k = 0; k < (buckets[b]?.length ?? 0); k++) {
    const i = buckets[b][k];
    if (done[i]) continue;
    done[i] = 1;
    const c = i % cols;
    for (const j of [c ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, i - cols, i + cols]) {
      if (j < 0 || j >= time.length || done[j] || solid[j]) continue;
      const jc = j % cols;
      const a = Math.min(jc ? time[j - 1] : Infinity, jc < cols - 1 ? time[j + 1] : Infinity);
      const b = Math.min(j >= cols ? time[j - cols] : Infinity, j < time.length - cols ? time[j + cols] : Infinity);
      // Brushing along a wall or squeezing through a tight gap costs a little more than open floor.
      const cost = size * (1 + Math.max(0, 0.45 - clear[j]) * 2.4 + (slow ? slow[j] : 0));
      const t = Math.abs(a - b) >= cost ? Math.min(a, b) + cost : (a + b + Math.sqrt(2 * cost * cost - (a - b) ** 2)) / 2;
      if (t < time[j]) { time[j] = t; push(j, t); }
    }
  }
  return time;
}
