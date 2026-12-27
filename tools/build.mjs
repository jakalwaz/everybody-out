import { build } from 'esbuild';
import { copyFileSync } from 'node:fs';
const at = (p) => new URL(`../${p}`, import.meta.url);
await build({ entryPoints: { app: 'src/main.js', finder: 'src/finder.js' }, outdir: 'site', bundle: true, minify: true, format: 'iife', target: 'es2023', legalComments: 'none' });
for (const f of ['sofia-sans', 'sofia-sans-condensed']) copyFileSync(at(`node_modules/@fontsource-variable/${f}/files/${f}-latin-wght-normal.woff2`), at(`site/fonts/${f}.woff2`));
