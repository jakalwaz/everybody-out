// Draws the room as a white architect's model on exit-sign green, with the people as pegs.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CRUSH } from './crowd.js';
import { WALL } from './plan.js';

const GREEN = '#0b7a4b';
const [TALL, SILL] = [1.25, 2.15];
const HEIGHT = { stage: 0.6, bar: 1.1, table: 0.75, sofa: 0.7, bed: 0.55, seats: 0.85 };
const TONE = { stage: '#b9c9d6', bar: '#d9b98a', table: '#e4cba4', sofa: '#e79a7d', bed: '#9fb8dc', seats: '#8fb0c9' };
const INK = new THREE.Color('#12303d'); const AMBER = new THREE.Color('#f6a516'); const RED = new THREE.Color('#e02d1b'); const PICK = '#ffd400';

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(GREEN);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 600);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.12, maxPolarAngle: 1.35, minDistance: 5, maxDistance: 220 });
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
  scene.add(new THREE.HemisphereLight('#ffffff', '#8fc9ab', 1.9));
  const sun = new THREE.DirectionalLight('#fff4e0', 2.3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: GREEN }));
  ground.position.y = -0.36; ground.receiveShadow = true;
  scene.add(ground);
  const model = new THREE.Group(); scene.add(model);
  const marks = new THREE.Group(); scene.add(marks);
  const mat = (color) => new THREE.MeshLambertMaterial({ color });
  const M = { white: mat('#f7f5ee'), cap: mat('#12303d'), slab: mat('#e9e6dc'), floor: mat('#f4f1e7'), exit: mat('#00b566'), door: mat('#c98b4a'), glow: new THREE.MeshBasicMaterial({ color: PICK, transparent: true, opacity: 0.4, depthWrite: false }), line: new THREE.MeshBasicMaterial({ color: PICK }) };
  const body = mergeGeometries([new THREE.CylinderGeometry(0.13, 0.2, 1.3, 8).translate(0, 0.66, 0), new THREE.SphereGeometry(0.15, 10, 7).translate(0, 1.5, 0)]);
  let people = null; let heat = null; let plan = null; let floor = { w: 1, h: 1 };
  const box = (w, h, d, m, x, y, z, a = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.y = -a; b.castShadow = b.receiveShadow = true; return b; };
  const empty = (g) => { g.traverse((o) => o.geometry?.dispose()); g.clear(); };

  /** Cut a wall into the pieces left between its doors. */
  function pieces([x0, y0, x1, y1], doors) {
    const len = Math.hypot(x1 - x0, y1 - y0); const [ux, uy] = [(x1 - x0) / len, (y1 - y0) / len];
    const holes = doors.flatMap((d) => { const t = (d.x - x0) * ux + (d.y - y0) * uy; return Math.abs((d.y - y0) * ux - (d.x - x0) * uy) < 0.15 && t > 0 && t < len ? [[t - d.w / 2, t + d.w / 2]] : []; }).sort((a, b) => a[0] - b[0]);
    const out = []; let from = -WALL / 2;
    for (const [a, b] of [...holes, [len + WALL / 2, 0]]) { if (a - from > 0.02) out.push([(from + a) / 2, a - from]); from = b; }
    return out.map(([mid, l]) => [x0 + ux * mid, y0 + uy * mid, l, Math.atan2(uy, ux)]);
  }
  function build(next) {
    plan = next; floor = { w: plan.w, h: plan.h };
    empty(model);
    model.add(box(plan.w + 1.2, 0.3, plan.h + 1.2, M.slab, plan.w / 2, -0.17, plan.h / 2), box(plan.w, 0.03, plan.h, M.floor, plan.w / 2, 0, plan.h / 2));
    for (const w of plan.walls) for (const [x, y, l, a] of pieces(w, plan.doors)) model.add(box(l, TALL, WALL, M.white, x, TALL / 2, y, a), box(l + 0.01, 0.04, WALL + 0.01, M.cap, x, TALL + 0.02, y, a));
    for (const d of plan.doors) {
      const m = d.exit ? M.exit : M.door; const [c, s] = [Math.cos(d.a), Math.sin(d.a)];
      for (const k of [-1, 1]) model.add(box(0.12, SILL, 0.26, m, d.x + c * k * (d.w / 2 + 0.03), SILL / 2, d.y + s * k * (d.w / 2 + 0.03), d.a));
      model.add(box(d.w + 0.18, d.exit ? 0.34 : 0.12, 0.26, m, d.x, SILL + 0.05, d.y, d.a));
      if (d.exit) model.add(box(d.w, 0.02, 0.9, M.exit, d.x, 0.015, d.y, d.a));
    }
    for (const t of plan.things) { const h = HEIGHT[t.kind] ?? 0.75; model.add(box(t.w, h, t.h, mat(TONE[t.kind] ?? TONE.table), t.x + t.w / 2, h / 2, t.y + t.h / 2)); }
    const far = Math.max(plan.w, plan.h);
    sun.position.set(plan.w / 2 - far * 0.55, far * 1.25, plan.h / 2 - far * 0.35); sun.target.position.set(plan.w / 2, 0, plan.h / 2);
    Object.assign(sun.shadow.camera, { left: -far, right: far, top: far, bottom: -far, near: 1, far: far * 3 }); sun.shadow.camera.updateProjectionMatrix();
  }
  function setCrowd(s) {
    if (people) { scene.remove(people); people.dispose(); }
    if (heat) { scene.remove(heat.mesh); heat.texture.dispose(); heat.mesh.geometry.dispose(); heat.mesh.material.dispose(); }
    people = new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial(), Math.max(1, s.n));
    people.count = s.n; people.castShadow = true; people.frustumCulled = false;
    for (let i = 0; i < s.n; i++) people.setColorAt(i, INK);
    const { cols, rows, size } = s.heat;
    const data = new Uint8Array(cols * rows * 4);
    const texture = new THREE.DataTexture(data, cols, rows); texture.magFilter = texture.minFilter = THREE.LinearFilter; texture.colorSpace = THREE.SRGBColorSpace;
    // Each value covers one square metre starting at its own corner, so the picture sits half a square further along.
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cols * size, rows * size).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    mesh.position.set((cols * size) / 2 + size / 2, 0.03, (rows * size) / 2 + size / 2);
    heat = { mesh, texture, data };
    scene.add(people, mesh);
    s.gone = new Float32Array(s.n);
  }
  const m4 = new THREE.Matrix4(); const tint = new THREE.Color();
  function drawCrowd(s, dt) {
    for (let i = 0; i < s.n; i++) {
      let [x, y, k] = [s.x[i], s.y[i], 1];
      if (s.state[i] === 2) { // out: walk on for a moment, then fade away
        s.gone[i] = Math.min(2.2, s.gone[i] + dt);
        const d = s.exits[s.via[i]]; let [nx, ny] = [-Math.sin(d.a), Math.cos(d.a)];
        if ((plan.w / 2 - d.x) * nx + (plan.h / 2 - d.y) * ny > 0) [nx, ny] = [-nx, -ny];
        const side = ((i * 7919) % 100) / 100 - 0.5;
        x += (nx - ny * side) * s.gone[i] * 1.2; y += (ny + nx * side) * s.gone[i] * 1.2;
        k = Math.max(0, 1 - Math.max(0, s.gone[i] - 1.2));
        tint.copy(M.white.color);
      } else if (s.state[i] === 0) tint.copy(INK); else { const p = s.pace[i]; if (p > 0.45) tint.lerpColors(AMBER, INK, Math.min(1, (p - 0.45) / 0.35)); else tint.lerpColors(RED, AMBER, p / 0.45); }
      const size = k * (0.9 + ((i * 31) % 20) / 100);
      people.setMatrixAt(i, m4.makeScale(size, size, size).setPosition(x, 0, y));
      people.setColorAt(i, tint);
    }
    people.instanceMatrix.needsUpdate = true; people.instanceColor.needsUpdate = true;
    const from = s.left > s.trapped && s.time > 0 ? s.heat.count : s.heat.peak;
    for (let i = 0; i < from.length; i++) { const v = Math.max(0, Math.min(1, (from[i] - 2.5) / (CRUSH + 1 - 2.5))); heat.data.set([240, 170 - v * 140, 40 - v * 15, v * 215], i * 4); }
    heat.texture.needsUpdate = true;
  }
  /** Yellow shape over whatever is selected or being drawn. */
  function mark(shape) {
    empty(marks);
    if (!shape) return;
    if (shape.line) { const [a, b, c, d] = shape.line; const l = Math.hypot(c - a, d - b); if (l > 0.01) marks.add(box(l, TALL + 0.1, WALL + 0.06, M.glow, (a + c) / 2, TALL / 2, (b + d) / 2, Math.atan2(d - b, c - a))); return; }
    const { x, y, w, h, a = 0, tall = 0.05 } = shape;
    marks.add(box(w, tall, h, M.glow, x + w / 2, tall / 2 + 0.05, y + h / 2, a));
    if (!a) for (const [px, py, pw, ph] of [[x, y, w, 0.06], [x, y + h, w, 0.06], [x, y, 0.06, h], [x + w, y, 0.06, h]]) marks.add(box(pw, 0.05, ph, M.line, px + (pw === w ? w / 2 : 0), 0.08, py + (ph === h ? h / 2 : 0)));
  }
  const ray = new THREE.Raycaster(); const flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const hit = new THREE.Vector3();
  function spot(e) { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera); return ray.ray.intersectPlane(flat, hit) ? [hit.x, hit.z] : null; }
  const project = (x, h, y) => { const v = new THREE.Vector3(x, h, y).project(camera); const r = canvas.getBoundingClientRect(); return [((v.x + 1) / 2) * r.width, ((1 - v.y) / 2) * r.height]; };

  let inset = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Put the whole room in the part of the window the controls leave free. */
  function frame(above = false) {
    const { clientWidth: W, clientHeight: H } = canvas.parentElement;
    const [w, h] = [Math.max(80, W - inset.left - inset.right), Math.max(80, H - inset.top - inset.bottom)];
    const turn = h > w && floor.w > floor.h * 1.3; // a long room stands upright on a phone
    const tilt = above ? 0.02 : 0.72; const spin = (turn ? Math.PI / 2 : 0) + (above ? 0 : 0.42);
    const target = new THREE.Vector3(floor.w / 2, 0, floor.h / 2);
    const dir = new THREE.Vector3(Math.sin(tilt) * Math.sin(spin), Math.cos(tilt), Math.sin(tilt) * Math.cos(spin));
    camera.up.set(0, 1, 0);
    let [near, distant] = [4, 400];
    for (let k = 0; k < 24; k++) { // step back until every corner fits
      const d = (near + distant) / 2;
      camera.position.copy(target).addScaledVector(dir, d); camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      const pts = [[0, 0], [floor.w, 0], [0, floor.h], [floor.w, floor.h]].flatMap(([x, y]) => [project(x, 0, y), project(x, SILL, y)]);
      const span = (n) => Math.max(...pts.map((p) => p[n])) - Math.min(...pts.map((p) => p[n]));
      if (span(0) < w * 0.93 && span(1) < h * 0.93) distant = d; else near = d;
    }
    controls.target.copy(target); controls.update();
  }
  function size() {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.setViewOffset(w, h, (inset.right - inset.left) / 2, (inset.bottom - inset.top) / 2, w, h);
    camera.updateProjectionMatrix();
  }
  return { build, setCrowd, drawCrowd, mark, spot, project, frame, size, controls, setInset: (v) => { inset = v; }, render: () => { controls.update(); renderer.render(scene, camera); }, info: () => renderer.info.render };
}
