import { STEP, createCrowd } from './crowd.js';
import { createEditor } from './edit.js';
import { movable } from './improve.js';
import { LIMIT, PRESETS, change, decode, encode, remove, resize, total } from './plan.js';
import { drawCurve } from './curve.js';
import { createView } from './view.js';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const secs = (t) => (t < 100 ? `${Math.round(t)} seconds` : `${Math.floor(t / 60)} min ${Math.round(t % 60)} s`);
let view;
try { view = createView($('scene')); } catch { $('answer').textContent = 'This page needs 3D graphics, and this browser has them turned off.'; throw new Error('WebGL unavailable'); }

let plan = decode(location.hash.slice(1)) ?? PRESETS.club();
let crowd; let running = false; let chosen = null; let pace = 1; let owed = 0; let ghost = null; let done = false; let workers = [];
let past = []; let future = [];
const options = () => ({ hurry: Number($('hurry').value) / 100, know: Number($('know').value) / 100, dark: $('dark').checked, seed: 1 });

function reset() {
  running = false; done = false; owed = 0;
  crowd = createCrowd(plan, options());
  view.setCrowd(crowd); labels();
  $('run').textContent = 'Everybody out'; $('clock').textContent = '0'; $('left').textContent = crowd.n;
  if (crowd.trapped) $('answer').textContent = `${crowd.trapped} ${crowd.trapped === 1 ? 'person has' : 'people have'} no way out. Add an exit or clear a path.`;
}
function show(next) { plan = next; view.build(plan); reset(); mark(); }
function set(next, before = plan) { if (next === before) return; past = [...past.slice(-60), before]; future = []; stopSearch(); show(next); describe(); inspect(); save(); }
function step(from, to) { if (!from.length) return [from, to]; const next = from.at(-1); const rest = [from.slice(0, -1), [...to, plan]]; stopSearch(); chosen = null; show(next); describe(); inspect(); save(); return rest; }
const undo = () => { [past, future] = step(past, future); buttons(); };
const redo = () => { [future, past] = step(future, past); buttons(); };
const buttons = () => { $('undo').disabled = !past.length; $('redo').disabled = !future.length; };
const save = () => { buttons(); history.replaceState(null, '', `#${encode(plan)}`); };
const say = (text) => { $('answer').textContent = text; };
function describe() { if (!crowd.trapped) say(`${crowd.n} people, ${crowd.exits.length} ${crowd.exits.length === 1 ? 'way' : 'ways'} out. How long will it take?`); }

function mark() {
  if (!chosen || !plan[chosen.type]?.[chosen.i]) return view.mark(null);
  const it = plan[chosen.type][chosen.i];
  if (chosen.type === 'walls') return view.mark({ line: it });
  if (chosen.type === 'doors') return view.mark({ x: it.x - it.w / 2, y: it.y - 0.25, w: it.w, h: 0.5, a: it.a || 1e-6, tall: 2.4 });
  view.mark({ ...it, tall: chosen.type === 'things' ? 1 : 0.05 });
}
/** The small panel for whatever is selected, or the room itself. */
function inspect() {
  const it = chosen && plan[chosen.type]?.[chosen.i];
  if (!it) chosen = null;
  $('delete').hidden = !it || (chosen.type === 'walls' && chosen.i < 4);
  const rows = !it ? [['Room width', plan.w, 3, LIMIT.size, 0.5, 'm', (v) => resize(plan, v, plan.h)], ['Room length', plan.h, 3, LIMIT.size, 0.5, 'm', (v) => resize(plan, plan.w, v)]]
    : chosen.type === 'doors' ? [[it.main ? 'Front door width' : it.exit ? 'Exit width' : 'Door width', it.w, 0.6, 6, 0.1, 'm', (v) => change(plan, 'doors', chosen.i, { ...it, w: v })]]
      : chosen.type === 'crowd' ? [['People here', it.n, 1, Math.min(LIMIT.people - total(plan) + it.n, Math.ceil(it.w * it.h * 5)), 1, '', (v) => change(plan, 'crowd', chosen.i, { ...it, n: v })]]
        : chosen.type === 'things' ? [['Width', it.w, 0.3, plan.w, 0.1, 'm', (v) => change(plan, 'things', chosen.i, { ...it, w: Math.min(v, plan.w - it.x) })], ['Length', it.h, 0.3, plan.h, 0.1, 'm', (v) => change(plan, 'things', chosen.i, { ...it, h: Math.min(v, plan.h - it.y) })]] : [];
  $('front').hidden = !(it && chosen.type === 'doors' && it.exit && !it.main);
  $('fields').replaceChildren(...rows.map(([name, value, min, max, by, unit, apply]) => {
    const label = document.createElement('label'); label.append(name);
    const input = Object.assign(document.createElement('input'), { type: 'number', min, max, step: by, value: Math.round(value * 100) / 100 });
    input.onchange = () => { const v = Math.max(min, Math.min(max, Number(input.value) || value)); set(apply(v)); };
    label.append(input, unit); return label;
  }));
}
const select = (found) => { chosen = found; mark(); inspect(); };
const editor = createEditor($('scene'), view, { get: () => ({ plan }), set, select, say, preview: (next) => { plan = next; view.build(next); reset(); mark(); } });

function labels() {
  $('tags').replaceChildren(...crowd.exits.map((d) => { const el = document.createElement('div'); el.className = 'tag'; el.textContent = d.main ? 'Front door' : 'Exit'; return el; }), Object.assign(document.createElement('div'), { className: 'pin', hidden: true }));
}
function placeLabels() {
  const tags = $('tags').children;
  const put = (el, [x, y]) => { el.style.translate = `calc(${Math.round(x)}px - 50%) calc(${Math.round(y)}px - 100%)`; };
  crowd.exits.forEach((d, i) => { const text = d.out ? `${d.out} out` : d.main ? 'Front door' : 'Exit'; if (tags[i].textContent !== text) tags[i].textContent = text; put(tags[i], view.project(d.x, 2.6, d.y)); });
  const pin = tags[crowd.exits.length]; const { worst } = crowd;
  pin.hidden = !done || worst.value < 4;
  if (!pin.hidden) { pin.textContent = `${worst.value} people in one square metre`; put(pin, view.project(worst.x, 0.2, worst.y)); }
}
function finish() {
  running = false; done = true; $('run').textContent = 'Again';
  const { worst, time, trapped } = crowd; const busiest = [...crowd.exits].sort((a, b) => b.out - a.out)[0];
  const better = ghost && ghost.time - time > 1.5 ? ` That is ${Math.round(ghost.time - time)} seconds faster than last time.` : ghost && time - ghost.time > 1.5 ? ` That is ${Math.round(time - ghost.time)} seconds slower than last time.` : '';
  const squeeze = worst.value >= 5 ? ` At the tightest spot there were ${worst.value} people in one square metre. Crushes can start at five.` : ' Nobody was badly squeezed.';
  const uneven = crowd.exits.length > 1 && busiest.out > crowd.n * 0.6 ? ` ${busiest.out} of ${crowd.n} used the ${busiest.main ? 'front door' : 'same exit'}.` : '';
  say(trapped ? `${trapped} people never got out. The rest took ${secs(time)}.` : `Everybody was out in ${secs(time)}.${better || squeeze}${better ? '' : uneven}`);
  ghost = { curve: crowd.curve, time };
}
function run() {
  if (running) { running = false; $('run').textContent = 'Carry on'; return; }
  if (!crowd.n) return say('There is nobody here yet. Pick People and drag out a group.');
  if (done || crowd.left <= crowd.trapped) reset();
  if (crowd.left <= crowd.trapped) return;
  select(null); running = true; $('run').textContent = 'Pause'; say(crowd.time ? $('answer').textContent : 'Go.');
}

// The layout finder. Several background workers search at once; then old and new are compared on runs none of them has seen.
const hunt = (n) => Math.min(40000, 12000 + n * 25); // a bigger crowd takes longer to simulate, so it gets longer
function stopSearch() { for (const w of workers) w.terminate(); workers = []; document.body.classList.remove('finding'); $('finding').hidden = true; }
function find(job) {
  stopSearch(); reset(); select(null); editor.setTool('move'); tools();
  if (!crowd.n) return say('Put some people in the room first.');
  if (job === 'move') { const m = movable(plan); if (!m.doors.length && !m.things.length) return say('There is nothing here to move. Add a table or a second exit, or let me add an exit.'); }
  const [original, o, long] = [plan, options(), hunt(crowd.n)];
  const many = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2));
  const start = performance.now(); const results = []; const tried = Array(many).fill(0); let top = Infinity;
  document.body.classList.add('finding'); $('finding').hidden = false; say('');
  const fail = () => { stopSearch(); view.build(original); reset(); say('The search stopped because of an error. Your room has not changed.'); };
  const tick = () => { if (!workers.length) return; $('progress').value = Math.min(1, (performance.now() - start) / long); $('tries').textContent = `${tried.reduce((a, b) => a + b, 0)} layouts tried`; setTimeout(tick, 200); };
  workers = Array.from({ length: many }, (_, i) => {
    const w = new Worker('finder.js'); w.onerror = fail;
    w.onmessage = ({ data }) => {
      if (data.failed) return fail();
      if (data.better) { tried[i] = data.tried; if (data.better.score < top) { top = data.better.score; view.build(data.better.plan); plan = data.better.plan; crowd = createCrowd(plan, o); view.setCrowd(crowd); labels(); plan = original; } return; }
      if (data.found) { tried[i] = data.found.tried; results.push(data.found); if (results.length === many) judgeAll(); return; }
      if (data.checked) { scores[data.at] = data.checked; if (scores.filter(Boolean).length === finals.length + 1) settle(scores); }
    };
    w.postMessage({ plan, options: o, how: { job, seed: i + 1 + Math.floor(start), ms: long, seeds: total(original) > 500 ? [11] : [11, 12] } });
    return w;
  });
  let finals = []; const scores = [];
  function judgeAll() { $('tries').textContent = 'Checking the best ones'; finals = results.filter((f) => f.score < Infinity).sort((a, b) => a.score - b.score).slice(0, 3).map((f) => f.plan); const seeds = [101, 102, 103, 104, 105, 106].slice(0, total(original) > 500 ? 3 : 6); [original, ...finals].forEach((check, at) => workers[at % many].postMessage({ check, at, options: o, seeds })); }
  function settle(scores) {
    const [before, ...rest] = scores; const best = rest.map((s, i) => ({ ...s, plan: finals[i] })).sort((a, b) => a.score - b.score)[0];
    const all = tried.reduce((a, b) => a + b, 0);
    stopSearch(); plan = original;
    if (!best || best.time > before.time * 0.97) { show(original); return say(`I tried ${all} layouts and none was clearly faster. Yours already empties in about ${secs(before.time)}.`); }
    set(best.plan, original);
    ghost = null;
    say(`I tried ${all} layouts. ${job === 'exit' ? 'With one more exit here' : 'With the same doors and furniture moved around'}, it takes about ${secs(best.time)} instead of ${secs(before.time)}.`);
  }
  tick();
}

function tools() { for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === editor.tool())); }
const HINT = { move: 'Drag things to move them. Drag the floor to turn the room.', wall: 'Drag to draw a wall.', exit: 'Click a wall to put an exit there.', door: 'Click an inside wall to put a door there.', table: 'Drag out a table.', people: 'Drag out an area to fill with people.' };
for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => { editor.setTool(b.dataset.tool); select(null); tools(); if (running) { running = false; $('run').textContent = 'Carry on'; } say(HINT[b.dataset.tool]); };
for (const b of document.querySelectorAll('[data-pace]')) b.onclick = () => { pace = Number(b.dataset.pace); for (const c of document.querySelectorAll('[data-pace]')) c.setAttribute('aria-pressed', String(c === b)); };
$('place').replaceChildren(...Object.entries(PRESETS).map(([k, make]) => new Option(make().name, k)));
$('place').onchange = () => { chosen = null; ghost = null; set(PRESETS[$('place').value]()); above = false; layout(); };
$('run').onclick = run; $('undo').onclick = undo; $('redo').onclick = redo;
$('better').onclick = () => find('move'); $('another').onclick = () => find('exit');
$('stop').onclick = () => { stopSearch(); show(plan); describe(); };
$('delete').onclick = () => { if (chosen) { const { type, i } = chosen; chosen = null; set(remove(plan, type, i)); } };
$('front').onclick = () => { if (chosen) set({ ...plan, doors: plan.doors.map((d, i) => ({ ...d, main: i === chosen.i })) }); };
for (const id of ['hurry', 'know', 'dark']) $(id).oninput = () => { stopSearch(); words(); view.build(plan); reset(); describe(); };
const words = () => { const [h, k] = [Number($('hurry').value), Number($('know').value)]; $('hurryText').textContent = h < 20 ? 'calm' : h < 60 ? 'in a hurry' : 'pushing'; $('knowText').textContent = k === 0 ? 'nobody' : k === 100 ? 'everybody' : `${k} in 100`; };
$('link').onclick = async () => { save(); try { await navigator.clipboard.writeText(location.href); say('Link copied. It holds the whole room.'); } catch { say('Copying was blocked. The address of this page is the link.'); } };
$('about').onclick = () => $('facts').showModal();
let above = false;
$('top').onclick = () => { above = !above; layout(); };
addEventListener('keydown', (e) => {
  if (e.target.matches('input[type=number], select, textarea') || $('facts').open) return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); (e.shiftKey ? redo : undo)(); } else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); redo(); } else if (e.code === 'Space' && !e.target.matches('button, summary, input')) { e.preventDefault(); run(); } else if (e.code === 'Delete' || e.code === 'Backspace') $('delete').click(); else if (e.code === 'Escape') { editor.cancel(); editor.setTool('move'); tools(); select(null); }
});
addEventListener('hashchange', () => { const next = decode(location.hash.slice(1)); if (next) { chosen = null; set(next); layout(); } else say('That link is damaged, so nothing was changed.'); });

function layout() {
  const box = (id) => $(id).getBoundingClientRect(); const phone = innerWidth < 800;
  view.setInset(phone ? { left: 8, right: 8, top: box('side').top + 50, bottom: innerHeight - box('deck').top + 8 } : { left: box('tools').right + 10, right: innerWidth - box('side').left + 10, top: 70, bottom: innerHeight - box('deck').top + 10 });
  view.size(); view.frame(above); $('top').textContent = above ? 'From the side' : 'From above';
}
addEventListener('resize', layout);
let before = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - before) / 1000); before = now;
  if (running) {
    owed += dt * pace; const limit = performance.now() + 24;
    while (owed >= STEP && crowd.left > crowd.trapped && performance.now() < limit) { crowd.step(); owed -= STEP; }
    if (owed > 0.5) owed = 0; // a slow computer gets slow motion, never a wrong answer
    if (crowd.left <= crowd.trapped || crowd.time > 1200) finish();
  }
  $('clock').textContent = Math.floor(crowd.time); $('left').textContent = crowd.left;
  view.drawCrowd(crowd, calm.matches ? 9 : dt * pace); view.render(); placeLabels();
  drawCurve($('curve'), crowd, ghost && !done ? ghost : null);
  requestAnimationFrame(loop);
}
if (innerWidth < 800) document.querySelector('#side details').open = false;
words(); view.build(plan); reset(); describe(); inspect(); tools(); buttons(); layout();
document.fonts.ready.then(layout);
requestAnimationFrame(loop);
if (new URLSearchParams(location.search).has('test')) window.room = { get: () => ({ plan, crowd, running, chosen, done }), spot: view.project, info: view.info, fast: (s) => { for (let i = 0; i < s / STEP && crowd.left > crowd.trapped; i++) crowd.step(); } };
