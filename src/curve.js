// People still inside, second by second. The pale line is the run before, so a change shows at once.
export function drawCurve(canvas, s, ghost) {
  const [w, h, k] = [canvas.clientWidth, canvas.clientHeight, Math.min(2, devicePixelRatio)];
  if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); }
  const c = canvas.getContext('2d');
  c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h);
  const long = Math.max(30, s.curve.length, ghost?.curve.length ?? 0) * 1.04;
  const top = Math.max(s.n, ghost?.curve[0] ?? 0, 1);
  const [X, Y] = [(t) => (t / long) * w, (n) => h - 15 - (n / top) * (h - 20)];
  c.font = '600 12px "Sofia Sans", sans-serif'; c.fillStyle = '#d9f5e5'; c.textAlign = 'center';
  const gap = [10, 20, 30, 60, 120, 300].find((g) => (g / long) * w > 48) ?? 600;
  for (let t = gap; t < long * 0.98; t += gap) c.fillText(`${t} s`, X(t), h - 1);
  c.fillRect(0, h - 15, w, 1);
  const trace = (v) => { c.beginPath(); v.forEach((n, t) => (t ? c.lineTo(X(t), Y(n)) : c.moveTo(X(t), Y(n)))); };
  if (ghost) { trace(ghost.curve); c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 2; c.stroke(); }
  if (s.curve.length > 1) { trace(s.curve); c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); c.lineTo(X(s.curve.length - 1), h - 15); c.lineTo(0, h - 15); c.fillStyle = 'rgba(255,255,255,.16)'; c.fill(); }
}
