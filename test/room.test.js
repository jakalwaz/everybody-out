import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, decode, encode, onWall, pick, remove, resize, total } from '../src/plan.js';
import { createCrowd, evacuate } from '../src/crowd.js';
import { judge, movable, search, tweak, withExit } from '../src/improve.js';
import { mulberry } from '../src/crowd.js';

const box = (w, h, doors, crowd, things = []) => ({ name: '', w, h, walls: [[0, 0, w, 0], [w, 0, w, h], [w, h, 0, h], [0, h, 0, 0]], doors, crowd, things });
const exit = (x, y, w, a = 0) => ({ x, y, a, w, exit: true, main: true });

test('doors pass about as many people as in experiments: 1.3 to 2.6 a second for each metre', () => {
  for (const w of [1, 1.2, 1.6, 2]) {
    const { curve } = evacuate(box(12, 14, [exit(6, 14, w)], [{ x: 1, y: 4, w: 10, h: 9, n: 200 }]), { hurry: 0.2 });
    const [a, b] = [curve.findIndex((v) => v <= 170), curve.findIndex((v) => v <= 60)];
    const flow = (curve[a] - curve[b]) / (b - a) / w;
    assert.ok(flow > 1.3 && flow < 2.6, `${w} m door: ${flow.toFixed(2)}`);
  }
});
test('one person alone walks at an ordinary pace', () => {
  const times = [1, 2, 3, 4, 5, 6].map((seed) => evacuate(box(30, 3, [exit(30, 1.5, 1.2, Math.PI / 2)], [{ x: 1, y: 1.4, w: 0.2, h: 0.2, n: 1 }]), { hurry: 0, react: 0, seed }).time);
  const speed = 29 / (times.reduce((a, b) => a + b) / times.length);
  assert.ok(speed > 1.1 && speed < 1.6, speed.toFixed(2));
});
test('everybody gets out of every place, and nobody walks through a wall', () => {
  for (const make of Object.values(PRESETS)) {
    const plan = make();
    const s = createCrowd(plan, { seed: 3 });
    assert.ok(s.n >= total(plan) * 0.98, `${plan.name} seats ${s.n} of ${total(plan)}`);
    while (s.left && s.time < 300) { s.step(); if (Math.round(s.time * 20) % 40 === 0) for (let i = 0; i < s.n; i++) if (s.state[i] < 2) { const c = s.grid.index(s.x[i], s.y[i]); assert.ok(c >= 0 && !s.grid.solid[c], `${plan.name} person ${i} in a wall`); } }
    assert.equal(s.left, 0, plan.name);
  }
});
test('the same seed gives the same run', () => assert.deepEqual(evacuate(PRESETS.party(), { seed: 9 }), evacuate(PRESETS.party(), { seed: 9 })));
test('a wider door is faster, and a room with no way out says so', () => {
  const at = (w) => evacuate(box(12, 10, [exit(6, 10, w)], [{ x: 1, y: 1, w: 10, h: 7, n: 150 }])).time;
  assert.ok(at(2) < at(1) * 0.75);
  assert.equal(evacuate(box(8, 8, [], [{ x: 1, y: 1, w: 6, h: 6, n: 10 }])).trapped, 10);
});
test('plans survive the trip through a link, and bad links are refused', () => {
  for (const make of Object.values(PRESETS)) { const p = make(); const q = decode(encode(p)); assert.equal(total(q), total(p)); assert.equal(q.walls.length, p.walls.length); assert.equal(q.name, p.name); }
  for (const bad of ['', 'nonsense', btoa('[1,2]'), encode({ ...PRESETS.empty(), w: 5000 }), encode({ ...PRESETS.empty(), crowd: [{ x: 0, y: 0, w: 5, h: 5, n: 1e6 }] })]) assert.equal(decode(bad), null);
});
test('editing: doors snap to walls, walls take their doors with them, rooms can be resized', () => {
  const p = PRESETS.club();
  assert.deepEqual([onWall(p, 12, 0.6, 1).y, onWall(p, 12, 8, 1)], [0, null]);
  assert.equal(pick(p, 20.5, 17).type, 'doors');
  assert.equal(remove(p, 'walls', 4).doors.length, p.doors.length - 1);
  assert.equal(remove(p, 'walls', 0), p);
  assert.ok(remove(p, 'doors', 0).doors.some((d) => d.main));
  const q = resize(p, 30, 20);
  assert.ok(q.doors.some((d) => d.x === 30) && q.doors.some((d) => d.y === 20));
  assert.equal(p.w, 24);
});
test('the finder only moves loose things, keeps everything, and really makes a bad room faster', () => {
  const p = PRESETS.club(); const m = movable(p); const r = mulberry(4);
  assert.ok(!m.doors.some((i) => p.doors[i].main || !p.doors[i].exit) && !m.things.some((i) => p.things[i].kind === 'bar'));
  let q = p; for (let k = 0; k < 50; k++) q = tweak(q, r) ?? q;
  assert.deepEqual([q.doors.length, q.things.length, q.doors[0], q.things[0]], [p.doors.length, p.things.length, p.doors[0], p.things[0]]);
  assert.equal(withExit(p, r).doors.length, p.doors.length + 1);
  const bad = { ...box(12, 9, [exit(6, 9, 1), { ...exit(7.6, 9, 1), main: false }], [{ x: 1, y: 1, w: 10, h: 6, n: 70 }], [{ x: 4.5, y: 7, w: 3.4, h: 0.8, kind: 'table' }]) };
  let ticks = 0; // counts tries instead of seconds, so the result does not depend on the computer
  const found = search(bad, {}, { job: 'move', seed: 2, ms: 60, now: () => ticks++ });
  const [before, after] = [judge(bad, {}, [21, 22, 23]), judge(found.plan, {}, [21, 22, 23])];
  assert.ok(after.time < before.time * 0.92, `${before.time.toFixed(1)} to ${after.time.toFixed(1)}`);
});
