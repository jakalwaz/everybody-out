// Drawing on the model: one tool at a time, everything through a new plan so undo is just going back a step.
import { LIMIT, add, change, onWall, pick, total } from './plan.js';

const snap = (v, s) => Math.round(v / s) * s;
export function createEditor(canvas, view, { get, set, preview, select, say }) {
  let tool = 'move'; let drag = null;
  const clamp = (plan, x, y) => [Math.max(0, Math.min(plan.w, x)), Math.max(0, Math.min(plan.h, y))];
  const rect = ([a, b], [c, d]) => ({ x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a), h: Math.abs(d - b) });
  const line = ([a, b], [c, d]) => { const [dx, dy] = [Math.abs(c - a), Math.abs(d - b)]; return dx > dy * 3 ? [a, b, c, b] : dy > dx * 3 ? [a, b, a, d] : [a, b, c, d]; };

  function down(e) {
    if (e.button !== 0 || !e.isPrimary) return;
    const p = view.spot(e); const { plan } = get();
    if (!p) return;
    if (tool === 'move') {
      const found = pick(plan, ...p);
      select(found);
      if (!found || found.type === 'walls') return;
      drag = { found, from: p, plan, moved: false };
    } else if (tool === 'exit' || tool === 'door') {
      const w = tool === 'exit' ? 1.2 : 0.9; const at = onWall(plan, ...p, w);
      if (!at) return say('Doors go in a wall. Click closer to one.');
      const next = add(plan, 'doors', { x: at.x, y: at.y, a: at.a, w, exit: tool === 'exit', main: tool === 'exit' && !plan.doors.some((d) => d.main) });
      set(next); select({ type: 'doors', i: next.doors.length - 1 });
      return;
    } else {
      const [x, y] = clamp(plan, ...p); const s = tool === 'wall' ? 0.5 : 0.1;
      drag = { from: [snap(x, s), snap(y, s)], to: null, plan };
    }
    view.controls.enabled = false; canvas.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const p = view.spot(e);
    if (!p) return;
    if (!drag) { if (tool === 'move' && e.pointerType === 'mouse') canvas.style.cursor = pick(get().plan, ...p) ? 'move' : 'grab'; return; }
    const { plan, from, found } = drag;
    if (found) {
      const it = plan[found.type][found.i]; const [dx, dy] = [p[0] - from[0], p[1] - from[1]];
      if (!drag.moved && Math.hypot(dx, dy) < 0.12) return;
      drag.moved = true;
      if (found.type === 'doors') { const at = onWall(plan, ...p, it.w, 4); if (at) drag.next = change(plan, 'doors', found.i, { ...it, x: at.x, y: at.y, a: at.a }); } else drag.next = change(plan, found.type, found.i, { ...it, x: snap(Math.max(0.1, Math.min(plan.w - it.w - 0.1, it.x + dx)), 0.05), y: snap(Math.max(0.1, Math.min(plan.h - it.h - 0.1, it.y + dy)), 0.05) });
      if (drag.next) preview(drag.next);
      return;
    }
    const s = tool === 'wall' ? 0.5 : 0.1; const [x, y] = clamp(plan, ...p);
    drag.to = [snap(x, s), snap(y, s)];
    view.mark(tool === 'wall' ? { line: line(from, drag.to) } : { ...rect(from, drag.to), tall: tool === 'table' ? 0.75 : 0.05 });
  }
  function up() {
    if (!drag) return;
    const { plan, from, to, found, next, moved } = drag;
    drag = null; view.controls.enabled = true;
    if (found) { if (moved && next) set(next, plan); return; }
    view.mark(null);
    if (!to) return say(tool === 'wall' ? 'Drag to draw a wall.' : 'Drag to draw a box.');
    if (tool === 'wall') { const l = line(from, to); if (Math.hypot(l[2] - l[0], l[3] - l[1]) >= 0.5) { set(add(plan, 'walls', l)); select({ type: 'walls', i: plan.walls.length }); } return; }
    const r = rect(from, to);
    if (r.w < 0.3 || r.h < 0.3) return say('That box is too small. Drag further.');
    if (tool === 'table') { set(add(plan, 'things', { ...r, kind: 'table' })); return select({ type: 'things', i: plan.things.length }); }
    const n = Math.min(LIMIT.people - total(plan), Math.max(1, Math.round(r.w * r.h * 1.2)));
    if (n < 1) return say(`${LIMIT.people} people is the most this can hold.`);
    set(add(plan, 'crowd', { ...r, n })); select({ type: 'crowd', i: plan.crowd.length });
  }
  const cancel = () => { if (!drag) return; const { plan, found } = drag; drag = null; view.controls.enabled = true; view.mark(null); if (found) preview(plan); };
  // Before the camera controls hear about it, so a drag on a table moves the table and not the camera.
  canvas.addEventListener('pointerdown', down, { capture: true });
  canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', cancel);
  return { cancel, busy: () => Boolean(drag), setTool(t) { cancel(); tool = t; canvas.style.cursor = t === 'move' ? 'grab' : 'crosshair'; }, tool: () => tool };
}
