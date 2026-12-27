// A floor plan, in metres. Plans are never changed in place: every edit makes a new one, which is also how undo works.
// walls: [x0,y0,x1,y1]   doors: {x,y,a,w,exit,main}   things: {x,y,w,h,kind}   crowd: {x,y,w,h,n}
export const WALL = 0.2;
export const LIMIT = { size: 80, people: 2000, items: 400 };
const wall = (...p) => p;
const thing = (x, y, w, h, kind = 'table') => ({ x, y, w, h, kind });
const door = (x, y, a, w, exit = true, main = false) => ({ x, y, a, w, exit, main });
const crowd = (x, y, w, h, n) => ({ x, y, w, h, n });
const room = (w, h) => [wall(0, 0, w, 0), wall(w, 0, w, h), wall(w, h, 0, h), wall(0, h, 0, 0)];
const DOWN = Math.PI / 2;

function lecture() {
  const rows = Array.from({ length: 10 }, (_, i) => 4 + i * 1.05);
  return { name: 'Lecture hall', w: 20, h: 16, walls: room(20, 16), doors: [door(1.4, 0, 0, 1.2, true, true), door(18.6, 0, 0, 1.2)],
    things: [thing(7, 1.2, 6, 0.8, 'stage'), ...rows.flatMap((y) => [thing(1.6, y, 5, 0.42, 'seats'), thing(8, y, 4, 0.42, 'seats'), thing(13.4, y, 5, 0.42, 'seats')])],
    crowd: rows.flatMap((y) => [crowd(1.7, y + 0.45, 4.8, 0.55, 8), crowd(8.1, y + 0.45, 3.8, 0.55, 6), crowd(13.5, y + 0.45, 4.8, 0.55, 8)]) };
}
function club() {
  return { name: 'Nightclub', w: 24, h: 17, walls: [...room(24, 17), wall(17, 11, 17, 17), wall(17, 11, 24, 11)], doors: [door(20.5, 17, 0, 1.8, true, true), door(17, 14, DOWN, 1.6, false), door(0, 3, DOWN, 1), door(24, 5, DOWN, 1)],
    things: [thing(6, 0.3, 11, 2.6, 'stage'), thing(1, 14.6, 10, 0.8, 'bar'), ...[[2, 7], [2, 9.6], [2, 12], [20.6, 2], [20.6, 7.6]].map(([x, y]) => thing(x, y, 1.1, 1.1)), thing(18, 11.8, 2, 0.6, 'bar')],
    crowd: [crowd(5, 3.2, 13, 7.6, 330), crowd(1, 12.6, 13, 1.8, 45), crowd(1, 5, 3.6, 7, 25), crowd(18.4, 1, 5, 8, 40)] };
}
function plane() {
  const [w, h, aisle] = [30, 3.7, 0.56];
  const rows = Array.from({ length: 30 }, (_, i) => 2.9 + i * 0.8 + (i >= 11 ? 0.35 : 0) + (i >= 12 ? 0.35 : 0));
  const deep = (h - WALL - aisle) / 2;
  return { name: 'Airliner', w, h, walls: room(w, h), doors: [door(1.2, 0, 0, 0.85, true, true), door(rows[11] - 0.28, 0, 0, 0.6), door(rows[12] - 0.28, 0, 0, 0.6), door(28.8, 0, 0, 0.85)],
    things: rows.flatMap((x) => [thing(x, 0.1, 0.32, deep, 'seats'), thing(x, h - 0.1 - deep, 0.32, deep, 'seats')]),
    crowd: rows.flatMap((x) => [crowd(x - 0.48, 0.12, 0.48, deep - 0.02, 3), crowd(x - 0.48, h - 0.1 - deep, 0.48, deep - 0.02, 3)]) };
}
function party() {
  return { name: 'House party', w: 13, h: 10, walls: [...room(13, 10), wall(7.5, 0, 7.5, 6.5), wall(7.5, 6.5, 13, 6.5), wall(0, 6.5, 3, 6.5), wall(3, 6.5, 3, 10)], doors: [door(5.2, 10, 0, 0.9, true, true), door(7.5, 5.4, DOWN, 0.9, false), door(9, 6.5, 0, 0.9, false), door(1.6, 6.5, 0, 0.8, false), door(13, 1.5, DOWN, 0.9)],
    things: [thing(1, 1, 2.4, 0.9, 'sofa'), thing(1, 2.4, 0.9, 1.8, 'sofa'), thing(4.6, 2.6, 1.4, 1), thing(8, 0.4, 4, 0.7, 'bar'), thing(9.6, 2.6, 2, 1.1), thing(10.5, 7.6, 1.6, 1.6, 'bed')],
    crowd: [crowd(0.4, 0.4, 6.8, 5.8, 42), crowd(7.9, 1.2, 4.8, 5, 26), crowd(3.4, 6.9, 9.2, 2.8, 12)] };
}
function festival() {
  return { name: 'Festival field', w: 48, h: 34, walls: room(48, 34), doors: [door(24, 34, 0, 4, true, true), door(0, 20, DOWN, 3), door(48, 20, DOWN, 3)],
    things: [thing(14, 0.6, 20, 5, 'stage'), thing(23, 17, 2.4, 2.4, 'bar'), thing(3, 28, 6, 2, 'bar'), thing(39, 28, 6, 2, 'bar')], crowd: [crowd(9, 7, 30, 16, 1250), crowd(4, 24, 40, 3.5, 150)] };
}
const empty = () => ({ name: 'Empty room', w: 14, h: 10, walls: room(14, 10), doors: [door(7, 10, 0, 1, true, true)], things: [], crowd: [crowd(1, 1, 12, 6.5, 120)] });
export const PRESETS = { club, lecture, plane, party, festival, empty };
export const total = (plan) => plan.crowd.reduce((s, c) => s + c.n, 0);

/** Snap a door to the nearest wall. Returns null if there is no wall close by. */
export function onWall(plan, x, y, w, reach = 1.5) {
  let best = null;
  for (const [x0, y0, x1, y1] of plan.walls) {
    const [dx, dy] = [x1 - x0, y1 - y0];
    const len = Math.hypot(dx, dy);
    if (len < w + 0.2) continue;
    const t = Math.max(w / 2 + 0.1, Math.min(len - w / 2 - 0.1, ((x - x0) * dx + (y - y0) * dy) / len));
    const [px, py] = [x0 + (dx / len) * t, y0 + (dy / len) * t];
    const off = Math.hypot(px - x, py - y);
    if (off < reach && (!best || off < best.off)) best = { x: px, y: py, a: Math.atan2(dy, dx), off };
  }
  return best && { x: Math.round(best.x * 100) / 100, y: Math.round(best.y * 100) / 100, a: best.a };
}

/** Plans travel in the page address, so everything read back is checked. */
export const encode = (plan) => btoa(unescape(encodeURIComponent(JSON.stringify([plan.name, plan.w, plan.h, plan.walls, plan.doors.map((d) => [d.x, d.y, Math.round(d.a * 1000) / 1000, d.w, d.exit ? 1 : 0, d.main ? 1 : 0]), plan.things.map((t) => [t.x, t.y, t.w, t.h, t.kind]), plan.crowd.map((c) => [c.x, c.y, c.w, c.h, c.n])])))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export function decode(text) {
  try {
    const [name, w, h, walls, doors, things, people] = JSON.parse(decodeURIComponent(escape(atob(text.replaceAll('-', '+').replaceAll('_', '/')))));
    const num = (n, a = -5, b = LIMIT.size + 5) => { if (typeof n !== 'number' || !Number.isFinite(n) || n < a || n > b) throw new Error('bad number'); return n; };
    if ([walls, doors, things, people].some((l) => !Array.isArray(l) || l.length > LIMIT.items)) throw new Error('too many items');
    const plan = { name: String(name).slice(0, 40), w: num(w, 2, LIMIT.size), h: num(h, 2, LIMIT.size), walls: walls.map((q) => q.slice(0, 4).map((n) => num(n))), doors: doors.map(([x, y, a, q, exit, main]) => door(num(x), num(y), num(a, -7, 7), num(q, 0.4, 12), exit === 1, main === 1)), things: things.map(([x, y, q, r, kind]) => thing(num(x), num(y), num(q, 0.05), num(r, 0.05), String(kind).slice(0, 12))), crowd: people.map(([x, y, q, r, n]) => crowd(num(x), num(y), num(q, 0.05), num(r, 0.05), Math.round(num(n, 0, LIMIT.people)))) };
    if (plan.walls.some((q) => q.length !== 4) || total(plan) > LIMIT.people) throw new Error('bad plan');
    return plan;
  } catch { return null; }
}

/** What is under this point: doors first, then furniture, groups of people, and walls. */
export function pick(plan, x, y) {
  const door = plan.doors.findIndex((d) => { const [c, s] = [Math.cos(d.a), Math.sin(d.a)]; return Math.abs((x - d.x) * c + (y - d.y) * s) < d.w / 2 + 0.15 && Math.abs((y - d.y) * c - (x - d.x) * s) < 0.45; });
  if (door >= 0) return { type: 'doors', i: door };
  const inside = (t) => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h;
  for (const type of ['things', 'crowd']) { const i = plan[type].findLastIndex(inside); if (i >= 0) return { type, i }; }
  const wall = plan.walls.findIndex(([x0, y0, x1, y1]) => { const [dx, dy] = [x1 - x0, y1 - y0]; const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) < 0.3; });
  return wall >= 0 ? { type: 'walls', i: wall } : null;
}
export const change = (plan, type, i, next) => ({ ...plan, [type]: plan[type].map((v, k) => (k === i ? next : v)) });
export const add = (plan, type, item) => ({ ...plan, [type]: [...plan[type], item] });
/** Taking a wall away also takes away the doors that were in it. The four outside walls stay. */
export function remove(plan, type, i) {
  if (type === 'walls' && i < 4) return plan;
  const next = { ...plan, [type]: plan[type].filter((_, k) => k !== i) };
  if (type === 'walls') return { ...next, doors: next.doors.filter((d) => onWall(next, d.x, d.y, d.w, 0.15)) };
  if (type === 'doors' && plan.doors[i].main) { const k = next.doors.findIndex((d) => d.exit); return k < 0 ? next : change(next, 'doors', k, { ...next.doors[k], main: true }); }
  return next;
}
/** Change the size of the outside walls. Doors in them move along; anything left outside is pulled back in. */
export function resize(plan, w, h) {
  const inside = (t) => { const [tw, th] = [Math.min(t.w, w - 0.4), Math.min(t.h, h - 0.4)]; return { ...t, w: tw, h: th, x: Math.max(0.1, Math.min(t.x, w - tw - 0.1)), y: Math.max(0.1, Math.min(t.y, h - th - 0.1)) }; };
  const walls = [...room(w, h), ...plan.walls.slice(4).map(([a, b, c, d]) => [Math.min(a === plan.w ? w : a, w), Math.min(b === plan.h ? h : b, h), Math.min(c === plan.w ? w : c, w), Math.min(d === plan.h ? h : d, h)])].filter(([a, b, c, d]) => Math.hypot(c - a, d - b) > 0.3);
  const next = { ...plan, w, h, walls, things: plan.things.map(inside), crowd: plan.crowd.map(inside) };
  return { ...next, doors: plan.doors.flatMap((d) => { const p = onWall(next, d.x === plan.w ? w : d.x, d.y === plan.h ? h : d.y, d.w, 40); return p ? [{ ...d, x: p.x, y: p.y, a: p.a }] : []; }) };
}
