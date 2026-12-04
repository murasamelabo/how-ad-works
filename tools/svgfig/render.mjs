// Usage: node tools/svgfig/render.mjs 14-operations-masters <outdir> [--png]
// Renders diagrams/svg/<stem>.mjs to SVG (and PNG with --png, through the sharp module in node_modules).
// It writes only to <outdir>; images/ and the articles are not changed.
// After drawing each figure it runs the layout check (layout-check.mjs) and prints LAYOUT lines; the exit code is 1
// when any issue is found.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { renderFigure } from './parts.mjs';
import { checkLayout } from './layout-check.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const [stem, outDir, ...flags] = process.argv.slice(2);
if (!stem || !outDir) { console.error('Usage: node tools/svgfig/render.mjs <stem> <outdir> [--png]'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
const { figures } = await import(pathToFileURL(path.join(root, 'diagrams', 'svg', stem + '.mjs')).href);
const sharp = flags.includes('--png') ? createRequire(path.join(root, 'package.json'))('sharp') : null;
let problems = 0;
for (const fig of figures) {
  const svg = renderFigure(fig);
  for (const issue of checkLayout(svg)) { console.log(`LAYOUT ${fig.id}: ${issue}`); problems++; }
  fs.writeFileSync(path.join(outDir, fig.id + '.svg'), svg);
  if (sharp) await sharp(Buffer.from(svg), { density: 96 }).png().toFile(path.join(outDir, fig.id + '.png'));
}
console.log(`rendered ${figures.length} figure(s) to ${outDir}; layout issues: ${problems}`);
if (problems) process.exitCode = 1;
