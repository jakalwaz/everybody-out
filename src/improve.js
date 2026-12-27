// Looks for a better layout by trying thousands of small changes and keeping what empties the room faster.
// It only moves loose furniture and side exits: the front door, walls, stages, bars and fixed seats stay where they are.
import { evacuate, mulberry } from './crowd.js';
import { change, add, onWall } from './plan.js';

const LOOSE = new Set(['table', 'sofa', 'bed']);
const outside = (plan, d) => { const [nx, ny] = [-Math.sin(d.a) * 0.5, Math.cos(d.a) * 0.5]; const out = (x, y) => x < 0 || y < 0 || x > plan.w || y > plan.h; return out(d.x + nx, d.y + ny) !== out(d.x - nx, d.y - ny); };
export const movable = (plan) => ({ things: plan.things.flatMap((t, i) => (LOOSE.has(t.kind) ? [i] : [])), doors: plan.doors.flatMap((d, i) => (d.exit && !d.main && outside(plan, d) ? [i] : [])) });

const apart = (plan, d, skip) => plan.doors.every((o, i) => i === skip || Math.hypot(o.x - d.x, o.y - d.y) > (o.w + d.w) / 2 + 0.4);
const hits = (a, b, gap) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
/** Furniture has to stand on free floor: not in another thing, through a wall, or in front of a door. */
const stands = (plan, t, skip) => t.x > 0.15 && t.y > 0.15 && t.x + t.w < plan.w - 0.15 && t.y + t.h < plan.h - 0.15
  && plan.things.every((o, i) => i === skip || !hits(t, o, 0))
  && plan.doors.every((d) => !hits(t, { x: d.x - d.w / 2, y: d.y - d.w / 2, w: d.w, h: d.w }, 0.3))
  && plan.walls.slice(4).every(([a, b, c, d]) => !hits(t, { x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a), h: Math.abs(d - b) }, 0.1));

function edge(plan, w, r) { // a random place on the outside wall
  const p = r() * 2 * (plan.w + plan.h);
  const [x, y] = p < plan.w ? [p, 0] : p < plan.w + plan.h ? [plan.w, p - plan.w] : p < 2 * plan.w + plan.h ? [p - plan.w - plan.h, plan.h] : [0, p - 2 * plan.w - plan.h];
  return onWall({ walls: plan.walls.slice(0, 4) }, x, y, w, 2);
}
export function tweak(plan, r, reach = 1) {
  const m = movable(plan);
  const choices = [...m.things.map((i) => ['things', i]), ...m.doors.flatMap((i) => [['doors', i], ['doors', i]])];
  if (!choices.length) return null;
  for (let k = 0; k < 30; k++) {
    const [type, i] = choices[Math.floor(r() * choices.length)];
    const it = plan[type][i];
    const far = r() < 0.25 * reach;
    const step = () => (r() + r() + r() - 1.5) * 2.5 * reach;
    if (type === 'doors') {
      const p = far ? edge(plan, it.w, r) : onWall({ walls: plan.walls.slice(0, 4) }, it.x + step() * 1.5, it.y + step() * 1.5, it.w, 6);
      if (p && apart(plan, { ...it, ...p }, i)) return change(plan, 'doors', i, { ...it, x: p.x, y: p.y, a: p.a });
    } else {
      const turned = r() < 0.2 ? { w: it.h, h: it.w } : {};
      const next = { ...it, ...turned, x: Math.round((far ? r() * plan.w : it.x + step()) * 20) / 20, y: Math.round((far ? r() * plan.h : it.y + step()) * 20) / 20 };
      if (stands(plan, next, i)) return change(plan, 'things', i, next);
    }
  }
  return null;
}
export const withExit = (plan, r, w = 1) => { for (let k = 0; k < 30; k++) { const p = edge(plan, w, r); if (p && apart(plan, { ...p, w }, -1)) return add(plan, 'doors', { x: p.x, y: p.y, a: p.a, w, exit: true, main: false }); } return null; };

export const judge = (plan, options, seeds, limit = 400) => { const runs = seeds.map((seed) => evacuate(plan, { ...options, seed }, limit)); const mean = (k) => runs.reduce((s, q) => s + q[k], 0) / runs.length; return { score: mean('score'), time: mean('time'), worst: runs.reduce((s, q) => s + q.worst.value, 0) / runs.length, crush: mean('crush') }; };

/** One search. job: 'move' rearranges what is there, 'exit' adds one exit and looks for the best place for it. */
export function search(plan, options, { job, seed, ms, now, seeds = [11, 12], onBest = () => {} }) {
  const r = mulberry(seed);
  let here = job === 'exit' ? withExit(plan, r) : plan;
  if (!here || (job === 'move' && !tweak(plan, r))) return { plan, tried: 0, score: Infinity };
  let score = judge(here, options, seeds).score;
  let best = { plan: here, score };
  let tried = 1;
  const start = now();
  for (let done = 0; done < 1; done = (now() - start) / ms) {
    let next;
    if (job === 'exit') { const i = here.doors.length - 1; const d = here.doors[i]; const p = r() < 0.5 * (1 - done) ? edge(here, d.w, r) : onWall({ walls: here.walls.slice(0, 4) }, d.x + (r() - 0.5) * 6 * (1.1 - done), d.y + (r() - 0.5) * 6 * (1.1 - done), d.w, 6); next = p && apart(here, { ...d, ...p }, i) ? change(here, 'doors', i, { ...d, x: p.x, y: p.y, a: p.a }) : null; } else next = tweak(here, r, 1.1 - done);
    if (!next) { tried++; continue; }
    // A layout already much slower than the best one is not worth watching to the end.
    const s = judge(next, options, seeds, best.score * 1.5 + 5).score;
    tried++;
    if (s < score || r() < Math.exp((score - s) / (best.score * 0.05 * (1.02 - done)))) { here = next; score = s; }
    if (s < best.score) { best = { plan: next, score: s }; onBest(best, tried); }
  }
  return { ...best, tried };
}
