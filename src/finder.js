// Runs in the background so the page stays smooth while layouts are being tried.
import { judge, search } from './improve.js';
self.onmessage = ({ data }) => {
  try {
    if (data.check) return self.postMessage({ checked: judge(data.check, data.options, data.seeds), at: data.at });
    let last = 0;
    const found = search(data.plan, data.options, { ...data.how, now: () => performance.now(), onBest: (best, tried) => { if (performance.now() - last > 400) { last = performance.now(); self.postMessage({ better: best, tried }); } } });
    self.postMessage({ found });
  } catch (error) { self.postMessage({ failed: String(error?.message ?? error) }); }
};
