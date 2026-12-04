// svgfig: figure parts for the "C" drawing grammar (2026-12 trial).
// A figure is { id, title, message, blocks: [...], footer }. Each block has a `type` and its own content; the parts lay
// themselves out from the content, so a figure definition holds only what the figure says. Blocks stack top to bottom.
// Design rules: structure is white and light gray; colour only for meaning (accent = indigo, ok = green, ng = red,
// warn = amber); boxes only for things (devices, data, states), steps and explanations are text with thin rules;
// step numbers are black circles.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const LUCIDE = path.join(ROOT, 'node_modules/lucide-react/dist/esm/icons');

export const C = {
  ink: '#111827', sub: '#6B7280', mute: '#9CA3AF', rule: '#E5E7EB', face: '#F5F6F8',
  acc: '#4F46E5', accL: '#EEF0FE', ok: '#059669', okL: '#ECFDF5', okT: '#065F46',
  ng: '#DC2626', ngL: '#FEF2F2', ngT: '#991B1B', warn: '#B45309', warnL: '#FFFBEB', warnT: '#78350F'
};
export const W = 1300, X0 = 50, X1 = 1250, CW = X1 - X0;
const FONT = "'Yu Gothic UI','Meiryo','Noto Sans JP',sans-serif";

// ---- primitives ----
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cjk = ch => /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/.test(ch);
export const tw = (s, size) => [...String(s)].reduce((a, ch) => a + (cjk(ch) ? size : size * 0.58), 0);
export const t = (x, y, s, o = {}) => `<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" font-size="${o.size ?? 16}" fill="${o.fill ?? C.ink}" font-weight="${o.bold ? 700 : 400}" text-anchor="${o.anchor ?? 'start'}"${o.mono ? ' font-family="Consolas, monospace"' : ''}>${esc(s)}</text>`;
const lines = (x, y, arr, o = {}) => arr.map((s, i) => t(x, y + i * (o.lh ?? 21), s, o)).join('');
const split = s => (Array.isArray(s) ? s : String(s ?? '').split('\n')).filter(v => v !== '');
const iconCache = new Map();
export function ic(name, x, y, s, color, sw = 1.8) {
  if (!name) return '';
  let nodes = iconCache.get(name);
  if (!nodes) {
    let file = path.join(LUCIDE, name + '.mjs');
    let src = fs.readFileSync(file, 'utf8');
    const alias = src.match(/export \{ default \} from '\.\/(.+?)\.mjs'/);
    if (alias) src = fs.readFileSync(path.join(LUCIDE, alias[1] + '.mjs'), 'utf8');
    const m = src.match(/const __iconData = (\{[\s\S]*?\n\});\n/);
    if (!m) throw new Error('icon ' + name);
    nodes = Function('return ' + m[1])().node;
    iconCache.set(name, nodes);
  }
  const inner = nodes.map(([tag, a]) => `<${tag} ${Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v === 'currentColor' ? color : v}"`).join(' ')}/>`).join('');
  return `<g transform="translate(${(+x).toFixed(1)} ${(+y).toFixed(1)}) scale(${(s / 24).toFixed(4)})" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
}
export const arrow = (x1, y1, x2, y2, col = C.mute, w = 1.8, dash = false) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${w}"${dash ? ' stroke-dasharray="6 5"' : ''} marker-end="url(#ah)"/>`;
export const badge = (x, y, n) => `<circle cx="${x}" cy="${y}" r="13" fill="${C.ink}" stroke="#fff" stroke-width="3"/>` + t(x, y + 5, n, { size: 13, bold: true, fill: '#fff', anchor: 'middle' });
export const mark = (x, y, ok, r = 20) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ok ? C.okL : C.ngL}"/>` + ic(ok ? 'check' : 'x', x - r * 0.55, y - r * 0.55, r * 1.1, ok ? C.ok : C.ng, 2.6);
const toneCol = tone => ({ ok: C.ok, ng: C.ng, warn: C.warn, acc: C.acc })[tone] ?? C.ink;
// orthogonal polyline with rounded bends (r = 10); points [[x, y], ...]
export function orth(pts, r = 10) {
  const P = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
  const Q = P.filter((p, i) => i === 0 || i === P.length - 1 || !((P[i - 1][0] === p[0] && p[0] === P[i + 1][0]) || (P[i - 1][1] === p[1] && p[1] === P[i + 1][1])));
  let d = `M ${Q[0][0]} ${Q[0][1]}`;
  for (let i = 1; i < Q.length - 1; i++) {
    const [px, py] = Q[i - 1], [cx, cy] = Q[i], [nx, ny] = Q[i + 1];
    const li = Math.hypot(cx - px, cy - py), lo = Math.hypot(nx - cx, ny - cy), rr = Math.min(r, li / 2, lo / 2);
    const ax = cx - (cx - px) / li * rr, ay = cy - (cy - py) / li * rr, bx = cx + (nx - cx) / lo * rr, by = cy + (ny - cy) / lo * rr;
    d += ` L ${ax.toFixed(1)} ${ay.toFixed(1)} Q ${cx} ${cy} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  }
  const e = Q[Q.length - 1];
  return d + ` L ${e[0]} ${e[1]}`;
}
// title (bold) + detail lines; returns [svg, height]
function textBlock(x, y, title, detail, o = {}) {
  const tl = split(title), dl = split(detail), ts = o.ts ?? 17, ds = o.ds ?? 14;
  let s = '', yy = y + ts;
  tl.forEach(l => { s += t(x, yy, l, { size: ts, bold: true, fill: o.tfill ?? C.ink, anchor: o.anchor }); yy += ts * 1.3; });
  if (dl.length) yy += 2;
  dl.forEach(l => { s += t(x, yy, l, { size: ds, fill: o.dfill ?? C.sub, anchor: o.anchor }); yy += ds * 1.45; });
  return [s, yy - y - ds * 0.45];
}

// ---------------- blocks ----------------
// bands: rows of scope → items  { rows: [{ title, note, items: [{ name, detail, icon }] }] }
function bands(b, y) {
  let s = '', yy = y;
  const colX = X0 + 330, colW = Math.min(420, (X1 - colX) / Math.max(...b.rows.map(r => r.items.length)));
  for (const r of b.rows) {
    const h = 110;
    s += `<rect x="${X0}" y="${yy}" width="${CW}" height="${h}" rx="12" fill="${C.face}"/>` + t(X0 + 26, yy + 48, r.title, { size: 20, bold: true }) + lines(X0 + 26, yy + 76, split(r.note), { size: 14, fill: C.sub });
    r.items.forEach((it, i) => { const x = colX + i * colW; s += ic(it.icon, x, yy + 28, 28, C.acc) + textBlock(x + 42, yy + 30, it.name, it.detail, { ts: 17, ds: 13.5 })[0]; });
    yy += h + 14;
  }
  return [s, yy - y - 14];
}
// tree: indented levels with an optional pointer from an object into the last level
function tree(b, y) {
  let s = '';
  const X = X0 + 20, DY = 58, IND = 40;
  const chip = (x, yy, str, hot) => { const w = tw(str, 14) * 1.02 + 26; return [`<rect x="${x}" y="${yy}" width="${w}" height="38" rx="8" fill="${hot ? C.accL : '#fff'}" stroke="${hot ? C.acc : C.rule}" stroke-width="${hot ? 1.5 : 1}"/>` + t(x + w / 2, yy + 25, str, { size: 14, anchor: 'middle', fill: hot ? C.acc : C.ink, bold: hot, mono: true }), w]; };
  let hot;
  b.levels.forEach(([str, note], i) => {
    const x = X + i * IND, yy = y + i * DY, last = i === b.levels.length - 1;
    if (i) s += `<path d="${orth([[x - IND + 14, yy - DY + 38], [x - IND + 14, yy + 19], [x, yy + 19]], 8)}" fill="none" stroke="${C.mute}" stroke-width="1.4"/>`;
    const [c, w] = chip(x, yy, str, last); s += c;
    if (note) s += last ? t(x + 4, yy + 62, note, { size: 14, fill: C.acc, bold: true }) : t(x + w + 14, yy + 25, note, { size: 14, fill: C.sub });
    if (last) hot = { x: x + w, y: yy + 19 };
  });
  let h = b.levels.length * DY + 30;
  if (b.pointer) {
    const p = b.pointer, cx = X1 - 350, cy = y + 10;
    s += `<rect x="${cx}" y="${cy}" width="350" height="128" rx="12" fill="${C.face}"/>` + ic(p.icon ?? 'file-text', cx + 20, cy + 20, 26, C.ink) + t(cx + 58, cy + 40, p.title, { size: 18, bold: true }) + t(cx + 58, cy + 64, p.sub ?? '', { size: 14, fill: C.sub });
    s += `<rect x="${cx + 20}" y="${cy + 80}" width="310" height="34" rx="8" fill="#fff" stroke="${C.rule}"/>` + t(cx + 36, cy + 103, p.attr, { size: 15, bold: true, mono: true }) + t(cx + 314, cy + 103, p.attrNote ?? '', { size: 13, fill: C.sub, anchor: 'end' });
    s += `<path d="M ${cx + 175} ${cy + 114} C ${cx + 175} ${hot.y - 40}, ${hot.x + 160} ${hot.y}, ${hot.x + 8} ${hot.y}" fill="none" stroke="${C.acc}" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#ah)"/>`;
    s += lines(cx + 190, cy + 200, split(p.label), { size: 15, fill: C.acc, bold: true, lh: 22 });
  }
  return [s, h];
}
// lanes: actors as columns, steps as dots on the lane lines; cross-lane links in accent with numbers
function lanes(b, y) {
  const n = b.lanes.length, RH = b.rowHeight ?? 130;
  const xs = b.lanes.map((_, i) => n === 1 ? (X0 + X1) / 2 : X0 + 150 + i * ((CW - 300) / (n - 1)));
  const rows = Math.max(...b.steps.map(st => st.row)) + 1;
  const top = y + 70, bottom = top + rows * RH - 30;
  let s = '';
  const style = b.style ?? process.env.SVGFIG_LANES ?? 'card';
  if (style === 'card') {
    // each step is a small card sitting on its lane line; links join card edges
    const spacing = n > 1 ? (CW - 300) / (n - 1) : CW;
    const cwid = Math.min(270, spacing * 0.56);
    const cardH = st => 30 + split(st.title).length * 22 + split(st.detail).length * 20;
    const RHc = Math.max(b.rowHeight ?? 0, ...b.steps.map(st => cardH(st) + 52));
    const topc = y + 74, bottomc = topc + rows * RHc - 20;
    s = '';
    b.lanes.forEach((l, i) => { s += ic(l.icon, xs[i] - 14, y, 28, C.ink) + t(xs[i], y + 52, l.title, { size: 17, bold: true, anchor: 'middle' }) + `<line x1="${xs[i]}" y1="${y + 64}" x2="${xs[i]}" y2="${bottomc}" stroke="${C.rule}" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/>`; });
    const box = {};
    b.steps.forEach(st => { const li = b.lanes.findIndex(l => l.id === st.lane); const h = cardH(st); box[st.id] = { x: xs[li] - cwid / 2, y: topc + st.row * RHc, w: cwid, h, li, st }; });
    let cards = '';
    for (const B of Object.values(box)) {
      const col = toneCol(B.st.tone), tone = B.st.tone;
      cards += `<rect x="${B.x}" y="${B.y}" width="${B.w}" height="${B.h}" rx="10" fill="${tone === 'ok' ? C.okL : tone === 'ng' ? C.ngL : '#fff'}" stroke="${tone ? col : '#D1D5DB'}" stroke-width="1.3"/>`;
      cards += textBlock(B.x + 18, B.y + 10, B.st.title, B.st.detail, { ts: 17, ds: 14, tfill: tone ? col : C.ink })[0];
    }
    let links = '';
    for (const L of b.links ?? []) {
      const A = box[L.from], Z = box[L.to];
      if (A.li === Z.li) { const cx = A.x + A.w / 2, y1 = A.y + A.h + 4, y2 = Z.y - 6; links += arrow(cx, y1, cx, y2, L.n ? C.acc : C.mute, L.n ? 2.2 : 1.6); if (L.n) links += badge(cx, (y1 + y2) / 2, L.n); if (L.label) links += t(cx + 22, (y1 + y2) / 2 + 5, L.label, { size: 14, fill: C.acc, bold: true }); continue; }
      if (A.st.row !== Z.st.row) throw new Error(`lanes: link ${L.from} -> ${L.to} crosses lanes and rows; put both steps in the same row (cross-lane links are horizontal)`);
      const right = Z.x > A.x, dy = L.dy ?? 0;
      const ly = Math.max(A.y, Z.y) + Math.min(A.h, Z.h) / 2 + dy;
      const x1 = right ? A.x + A.w + 4 : A.x - 4, x2 = right ? Z.x - 8 : Z.x + Z.w + 8;
      const gapL = right ? A.x + A.w : Z.x + Z.w, gapR = right ? Z.x : A.x, mx = (gapL + gapR) / 2;
      links += arrow(x1, ly, x2, ly, L.dash ? C.mute : C.acc, 2.2, L.dash);
      if (L.n) links += badge(mx, ly, L.n);
      if (L.label) links += dy > 0 ? t(mx, ly + 32, L.label, { size: 14, fill: L.dash ? C.sub : C.acc, anchor: 'middle', bold: !L.dash }) : t(mx, ly - 20, L.label, { size: 14, fill: L.dash ? C.sub : C.acc, anchor: 'middle', bold: !L.dash });
    }
    return [s + cards + links, bottomc - y];
  }
  b.lanes.forEach((l, i) => { s += ic(l.icon, xs[i] - 14, y, 28, C.ink) + t(xs[i], y + 52, l.title, { size: 17, bold: true, anchor: 'middle' }) + `<line x1="${xs[i]}" y1="${y + 64}" x2="${xs[i]}" y2="${bottom}" stroke="${C.rule}" stroke-width="2"/>`; });
  const pos = {};
  b.steps.forEach(st => { const li = b.lanes.findIndex(l => l.id === st.lane); pos[st.id] = { x: xs[li], y: top + st.row * RH + 10, li, st }; });
  for (const L of b.links ?? []) {
    const A = pos[L.from], B = pos[L.to];
    if (A.li === B.li) { s += arrow(A.x, A.y + 86, B.x, B.y - 14, C.mute, 1.6); continue; }
    const dy = L.dy ?? 0, x1 = A.x + (B.x > A.x ? 9 : -9), x2 = B.x + (B.x > A.x ? -11 : 11), mx = (A.x + B.x) / 2;
    s += arrow(x1, A.y + dy, x2, B.y + dy, L.dash ? C.mute : C.acc, 2.2, L.dash);
    if (L.n) s += badge(mx, A.y + dy, L.n);
    if (L.label) s += dy > 0 ? t(mx, A.y + dy + 32, L.label, { size: 14, fill: L.dash ? C.sub : C.acc, anchor: 'middle', bold: !L.dash }) : t(mx, A.y + dy - 18, L.label, { size: 14, fill: L.dash ? C.sub : C.acc, anchor: 'middle', bold: !L.dash });
  }
  for (const p of Object.values(pos)) {
    const right = p.li === n - 1 && n > 1, col = toneCol(p.st.tone);
    s += `<circle cx="${p.x}" cy="${p.y}" r="7" fill="${col === C.ink ? C.ink : col}"/>`;
    s += textBlock(p.x + (right ? -18 : 18), p.y + 26, p.st.title, p.st.detail, { anchor: right ? 'end' : 'start', ts: 17, ds: 14, tfill: p.st.tone ? col : C.ink })[0];
  }
  return [s, bottom - y];
}
// questions: questions stacked, "yes" exits right into one result, all "no" falls to the bottom result
function questions(b, y) {
  let s = '';
  const QW = 420, QH = 72, GAP = 50;
  b.questions.forEach(([q, icon], i) => {
    const yy = y + 10 + i * (QH + GAP);
    s += `<rect x="${X0}" y="${yy}" width="${QW}" height="${QH}" rx="36" fill="#fff" stroke="${C.ink}" stroke-width="1.4"/><circle cx="${X0 + 40}" cy="${yy + QH / 2}" r="20" fill="${C.face}"/>` + ic(icon, X0 + 29, yy + QH / 2 - 11, 22, C.ink);
    s += t(X0 + 76, yy + QH / 2 + 7, `Q${i + 1}　${q}`, { size: 19, bold: true });
    s += arrow(X0 + QW, yy + QH / 2, 700, yy + QH / 2, C.ok, 2) + t(585, yy + QH / 2 - 10, b.yesLabel ?? 'はい', { size: 15, bold: true, fill: C.ok, anchor: 'middle' });
    s += arrow(X0 + QW / 2, yy + QH, X0 + QW / 2, yy + QH + GAP - 4, C.mute, 1.8) + t(X0 + QW / 2 + 12, yy + QH + GAP / 2 + 6, b.noLabel ?? 'いいえ', { size: 14, fill: C.sub });
  });
  const nq = b.questions.length, Y = b.yes;
  s += `<rect x="704" y="${y}" width="546" height="${nq * QH + (nq - 1) * GAP + 20}" rx="14" fill="${C.okL}"/>` + mark(752, y + 50, true) + t(786, y + 57, Y.title, { size: 22, bold: true, fill: C.ok });
  s += lines(736, y + 110, split(Y.detail), { size: 16, fill: C.okT, lh: 24 });
  if (Y.note) s += `<line x1="736" y1="${y + 146}" x2="1218" y2="${y + 146}" stroke="#A7F3D0"/>` + t(736, y + 182, Y.noteTitle ?? 'ただし', { size: 15, bold: true, fill: C.okT }) + lines(736, y + 210, split(Y.note), { size: 15, fill: C.okT, lh: 24 });
  const by = y + nq * (QH + GAP) + 6, N = b.no;
  s += `<rect x="${X0}" y="${by}" width="${CW}" height="78" rx="14" fill="${C.warnL}"/>` + ic(N.icon ?? 'wrench', X0 + 26, by + 25, 28, C.warn, 2) + t(X0 + 70, by + 37, N.title, { size: 20, bold: true, fill: C.warn }) + t(X0 + 70, by + 62, N.detail ?? '', { size: 15, fill: C.warnT });
  if (N.key) s += t(X0 + 470, by + 37, N.key, { size: 15, bold: true, fill: C.warn }) + t(X0 + 470, by + 62, N.value, { size: 17, bold: true, fill: C.warnT });
  return [s, by + 78 - y];
}
// path: places on one line, one highlighted, a direct-reach arc, results below
function pathBlock(b, y) {
  let s = '';
  const n = b.nodes.length, xs = b.nodes.map((_, i) => X0 + 120 + i * ((CW - 240) / (n - 1))), cy = y + 130;
  s += `<line x1="${xs[0]}" y1="${cy}" x2="${xs[n - 1]}" y2="${cy}" stroke="${C.mute}" stroke-width="3"/>`;
  for (let i = 0; i < n - 1; i++) s += t((xs[i] + xs[i + 1]) / 2, cy - 14, b.linkLabel ?? '', { size: 14, fill: C.sub, anchor: 'middle' });
  b.nodes.forEach((nd, i) => {
    const hot = nd.hot;
    s += `<circle cx="${xs[i]}" cy="${cy}" r="44" fill="${hot ? C.acc : '#fff'}" stroke="${hot ? C.acc : C.ink}" stroke-width="1.6"/>` + ic(nd.icon ?? 'server', xs[i] - 16, cy - 16, 32, hot ? '#fff' : C.ink);
    s += t(xs[i], cy - 74, nd.place, { size: 17, bold: true, anchor: 'middle' }) + t(xs[i], cy + 72, nd.name, { size: 15, anchor: 'middle', fill: hot ? C.acc : C.sub, bold: hot });
  });
  if (b.direct) { const [a, z] = b.direct.between; s += `<path d="M ${xs[a]} ${cy - 44} Q ${(xs[a] + xs[z]) / 2} ${cy - 130} ${xs[z]} ${cy - 44}" fill="none" stroke="${C.ok}" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#ah)"/>` + t(xs[a] - 30, cy - 126, b.direct.label, { size: 14, fill: C.ok, bold: true }); }
  const ry = cy + 120;
  s += t(X0, ry, b.resultsTitle ?? '結果', { size: 15, bold: true, fill: C.sub }) + `<line x1="${X0}" y1="${ry + 12}" x2="${X1}" y2="${ry + 12}" stroke="${C.rule}"/>`;
  let maxh = 0;
  b.results.forEach((r, i) => {
    if (!r) return;
    if (r.ok === undefined) { s += lines(xs[i] - 60, ry + 50, split(r.detail), { size: 14.5, fill: C.sub }); return; }
    const [tb, th] = textBlock(xs[i], ry + 76, r.title, r.detail, { anchor: 'middle', ts: 16, ds: 14, tfill: r.ok ? C.ok : C.ng });
    s += mark(xs[i], ry + 52, r.ok) + tb; maxh = Math.max(maxh, th);
  });
  return [s, ry + 80 + maxh - y];
}
// range: before/after bars, a lost range hatched, notes in columns
function range(b, y) {
  let s = '';
  const LX = X0 + 250;
  const total = b.rows[0].segs.reduce((a, g) => a + g.w, 0), scale = (X1 - LX) / total;
  const seg = (yy, g, x, w) => { const k = g.kind; return `<rect x="${x}" y="${yy}" width="${w - 4}" height="56" rx="6" fill="${k === 'done' ? C.face : k === 'lost' ? 'url(#hatch)' : C.accL}" stroke="${k === 'lost' ? '#FCA5A5' : k === 'free' ? '#C7D2FE' : C.rule}"/>` + (k === 'lost' ? `<rect x="${x + 8}" y="${yy + 8}" width="${w - 20}" height="42" rx="4" fill="#fff" opacity="0.85"/>` : '') + t(x + 14, yy + 25, g.name, { size: 15.5, bold: true, fill: k === 'lost' ? C.ng : k === 'free' ? C.acc : C.ink }) + t(x + 14, yy + 46, g.range, { size: 13.5, fill: C.sub }); };
  const edges = [];
  b.rows.forEach((r, i) => {
    const yy = y + i * 130; let x = LX; const e = [];
    s += t(X0, yy + 34, r.label, { size: 17, bold: true });
    r.segs.forEach(g => { const w = g.w * scale; s += seg(yy, g, x, w); e.push(x); x += w; });
    edges.push(e);
  });
  if (b.shift) { const { at, label } = b.shift; const [x1, x2] = at.map(([ri, si]) => edges[ri][si]); s += arrow(x1, y + 62, x1, y + 124, C.ng, 2) + arrow(x2, y + 62, x2, y + 124, C.ng, 2) + t((x1 + x2) / 2, y + 98, label, { size: 14.5, bold: true, fill: C.ng, anchor: 'middle' }); }
  let yy = y + b.rows.length * 130 - 58;
  if (b.scaleNote) { s += t(LX, yy + 26, b.scaleNote, { size: 13, fill: C.mute }); yy += 40; }
  if (b.notes) {
    s += `<line x1="${X0}" y1="${yy}" x2="${X1}" y2="${yy}" stroke="${C.rule}"/>`;
    const cw = CW / b.notes.length; let mh = 0;
    b.notes.forEach((nt, i) => { const [tb, th] = textBlock(X0 + i * cw, yy + 22, nt.title, nt.detail, { ts: 17, ds: 15 }); s += tb; mh = Math.max(mh, th); });
    yy += 22 + mh;
  }
  return [s, yy - y];
}
// split: a value broken into parts and shown again  { groups: [{ title, value, valueNote, parts: [[v, label]], shown, shownNote }] }
function splitBlock(b, y) {
  let s = '';
  const gw = CW / b.groups.length;
  const chip = (cx, yy, str, hot, w) => `<rect x="${cx - w / 2}" y="${yy}" width="${w}" height="40" rx="8" fill="${hot ? C.accL : '#fff'}" stroke="${hot ? C.acc : C.rule}"/>` + t(cx, yy + 26, str, { size: 15, anchor: 'middle', mono: true, bold: true, fill: hot ? C.acc : C.ink });
  b.groups.forEach((g, i) => {
    const gx = X0 + i * gw, cx = gx + gw / 2 - 10;
    s += `<rect x="${gx}" y="${y}" width="${gw - 20}" height="400" rx="12" fill="${C.face}"/>` + t(gx + 22, y + 34, g.title, { size: 16, bold: true, mono: false });
    s += chip(cx, y + 60, g.value, false, Math.max(260, tw(g.value, 15) + 40)) + t(cx, y + 122, g.valueNote, { size: 13.5, fill: C.sub, anchor: 'middle' });
    const px = [cx - gw / 4 + 10, cx + gw / 4 - 10];
    g.parts.forEach(([v, lab], k) => { s += `<line x1="${cx}" y1="${y + 132}" x2="${px[k]}" y2="${y + 160}" stroke="${C.mute}" stroke-dasharray="5 4"/>` + chip(px[k], y + 164, v, false, Math.max(150, tw(v, 15) + 30)) + lines(px[k], y + 226, split(lab), { size: 13.5, fill: C.sub, anchor: 'middle', lh: 19 }); });
    g.parts.forEach((_, k) => { s += arrow(px[k], y + 268, cx + (k ? 30 : -30), y + 306, C.mute, 1.5); });
    s += chip(cx, y + 310, g.shown, true, Math.max(240, tw(g.shown, 15) + 40)) + t(cx, y + 372, g.shownNote, { size: 13.5, fill: C.sub, anchor: 'middle' });
  });
  return [s, 400];
}
// grid: groups of items laid out in columns, no boxes around items
function grid(b, y) {
  let s = '', yy = y;
  for (const g of b.groups) {
    const cols = g.cols ?? Math.min(4, g.items.length), rowsN = Math.ceil(g.items.length / cols), cw = (CW - 40) / cols, RH = g.rowHeight ?? 112;
    const h = 56 + rowsN * RH;
    const tone = g.tone, bg = tone === 'ok' ? C.okL : C.face, tc = tone === 'ok' ? C.ok : tone === 'weak' ? C.sub : C.ink;
    s += `<rect x="${X0}" y="${yy}" width="${CW}" height="${h}" rx="12" fill="${bg}"/>`;
    if (g.title) s += (tone === 'ok' ? ic('circle-check', X0 + 20, yy + 16, 22, C.ok, 2) : tone === 'weak' ? ic('circle-help', X0 + 20, yy + 16, 22, C.sub, 2) : '') + t(X0 + (tone ? 52 : 22), yy + 34, g.title, { size: 16, bold: true, fill: tc });
    g.items.forEach((it, i) => {
      const x = X0 + 20 + (i % cols) * cw, iy = yy + 56 + Math.floor(i / cols) * RH;
      s += ic(it.icon, x, iy + 2, 28, tone === 'ok' ? C.ok : tone === 'weak' ? C.sub : C.acc) + textBlock(x + 42, iy, it.name, it.detail, { ts: 16.5, ds: 13.5, tfill: tone === 'weak' ? '#4B5563' : C.ink })[0];
    });
    yy += h + 16;
  }
  return [s, yy - y - 16];
}
// steps: numbered steps on a line, optional responses under each step
function steps(b, y) {
  let s = '';
  const n = b.steps.length, sw = CW / n, cy = y + 20;
  s += `<line x1="${X0 + 20}" y1="${cy}" x2="${X0 + (n - 1) * sw + 20}" y2="${cy}" stroke="${C.rule}" stroke-width="2"/>`;
  let mh = 0;
  b.steps.forEach((st, i) => {
    const x = X0 + i * sw;
    s += (b.numbered ? badge(x + 20, cy, String(i + 1)) : `<circle cx="${x + 20}" cy="${cy}" r="8" fill="${toneCol(st.tone)}"/>`);
    if (i < n - 1) s += arrow(x + 40, cy, x + sw - 2, cy, C.mute, 1.6);
    const [tb, th] = textBlock(x, cy + 30, st.title, st.detail, { ts: 17, ds: 14, tfill: st.tone ? toneCol(st.tone) : C.ink }); s += tb; mh = Math.max(mh, th);
  });
  let h = 30 + mh + 20;
  if (b.responses) {
    const ry = cy + h + 30;
    if (b.responsesTitle) s += t(X0, ry - 14, b.responsesTitle, { size: 15, bold: true, fill: C.sub });
    let rh = 0;
    b.responses.forEach((r, i) => { if (!r) return; const x = X0 + i * sw; const [tb, th] = textBlock(x + 18, ry + 18, r.title, r.detail, { ts: 16, ds: 13.5, tfill: toneCol(r.tone) }); rh = Math.max(rh, th); s += tb; });
    b.responses.forEach((r, i) => { if (!r) return; const x = X0 + i * sw; s += `<rect x="${x}" y="${ry}" width="${sw - 20}" height="${rh + 36}" rx="10" fill="${r.tone === 'ng' ? C.ngL : r.tone === 'warn' ? C.warnL : r.tone === 'ok' ? C.okL : C.face}"/>`.replace('<rect', '<rect data-bg="1"'); });
    // draw backgrounds under the text
    const bgs = s.match(/<rect data-bg="1"[^>]*\/>/g) ?? []; s = s.replace(/<rect data-bg="1"[^>]*\/>/g, '');
    s = bgs.join('') + s;
    h = ry + rh + 36 - y;
  }
  return [s, h];
}
// verdicts: cause → verdict rows
function verdicts(b, y) {
  let s = '', yy = y;
  const RH = b.rowHeight ?? 92;
  if (b.head) s += t(X0, yy + 4, b.head[0], { size: 14, bold: true, fill: C.sub }) + t(X0 + 700, yy + 4, b.head[1], { size: 14, bold: true, fill: C.sub }), yy += 22;
  b.rows.forEach((r, i) => {
    if (i) s += `<line x1="${X0}" y1="${yy}" x2="${X1}" y2="${yy}" stroke="${C.rule}"/>`;
    s += ic(r.icon, X0 + 4, yy + 22, 28, r.ok ? C.acc : C.ink) + textBlock(X0 + 48, yy + 16, r.cause, r.detail, { ts: 17, ds: 14 })[0];
    s += arrow(X0 + 470, yy + RH / 2, X0 + 640, yy + RH / 2, C.mute, 1.6);
    s += mark(X0 + 690, yy + RH / 2, r.ok, 18) + textBlock(X0 + 724, yy + 16, r.verdict, r.vdetail, { ts: 17, ds: 14, tfill: r.ok ? C.ok : C.ng })[0];
    yy += RH;
  });
  return [s, yy - y];
}
// chains: rows of items on an even column grid joined by labelled arrows; optional left group (around the first column)
// and right join box (the last column, spanning the rows)
function chains(b, y) {
  let s = '';
  const itemTextH = it => split(it.title).length * 22 + split(it.detail).length * 19;
  const RH = b.rowHeight ?? Math.max(110, ...b.rows.flatMap(r => r.items.map(itemTextH))) + 40, nr = b.rows.length, G = b.gap ?? 110;
  const maxItems = Math.max(...b.rows.map(r => r.items.length));
  const ncol = maxItems + (b.right ? 1 : 0);
  // column widths follow the content; the spare width goes evenly into the gaps (at least G each)
  const itemW = it => Math.max(...split(it.title).map(l => tw(l, 17) * 1.04), ...split(it.detail).map(l => tw(l, 13.5))) + (it.icon ? 40 : 0);
  const widths = Array.from({ length: ncol }, (_, k) => k < maxItems ? Math.max(...b.rows.map(r => r.items[k] ? itemW(r.items[k]) : 0)) + (k === 0 && b.left ? 48 : 0) : 300);
  const gap = Math.max(G, (CW - widths.reduce((x, w) => x + w, 0)) / Math.max(1, ncol - 1));
  const starts = []; widths.reduce((x, w, k) => { starts[k] = x; return x + w + gap; }, X0);
  const colX = k => starts[k];
  const colW = k => widths[k];
  const cw = widths[0];
  const H = nr * RH, pad = b.left ? 24 : 0, top = b.left ? 62 : 10;
  const pos = [];
  if (b.left) s += `<rect x="${X0}" y="${y}" width="${cw + 20}" height="${H + 4}" rx="12" fill="${C.face}"/>` + ic(b.left.icon, X0 + 18, y + 16, 22, C.ink) + t(X0 + 48, y + 34, b.left.title, { size: 16, bold: true });
  b.rows.forEach((r, ri) => {
    const yy = y + ri * RH + top;
    pos[ri] = [];
    r.items.forEach((it, k) => {
      const x = colX(k) + (k === 0 ? pad : 0), col = toneCol(it.tone);
      let tx = x;
      if (it.icon) { s += ic(it.icon, x, yy + 2, 28, it.tone ? col : C.ink); tx = x + 40; }
      s += textBlock(tx, yy, it.title, it.detail, { ts: 17, ds: 13.5, tfill: it.tone ? col : C.ink })[0];
      pos[ri][k] = { x, y: yy };
    });
    (r.links ?? []).forEach((L, k) => {
      if (L === null || L === undefined) return;
      const x1 = colX(k) + colW(k) + 12, x2 = colX(k + 1) - 12, ly = yy + 12, col = r.tone ? toneCol(r.tone) : C.acc;
      s += arrow(x1, ly, x2, ly, col, 2) + (L ? t((x1 + x2) / 2, ly - 10, L, { size: 13.5, fill: col, anchor: 'middle', bold: true }) : '');
    });
  });
  if (b.cross) { const { from: [r1, k1], to: [r2, k2], label } = b.cross; const a = pos[r1][k1], z = pos[r2][k2]; s += `<line x1="${a.x + 60}" y1="${a.y + 70}" x2="${z.x + 60}" y2="${z.y - 10}" stroke="${C.mute}" stroke-width="1.6" stroke-dasharray="6 5" marker-end="url(#ah)"/>` + t(a.x + 74, (a.y + z.y) / 2 + 34, label, { size: 13.5, fill: C.sub }); }
  if (b.right) {
    const R = b.right, rx = colX(ncol - 1), col = toneCol(R.tone);
    s += `<rect x="${rx}" y="${y}" width="${X1 - rx}" height="${H - 16}" rx="12" fill="${R.tone === 'ng' ? C.ngL : R.tone === 'warn' ? C.warnL : C.face}"/>`;
    s += ic(R.icon, rx + 20, y + 20, 26, R.tone ? col : C.ink) + textBlock(rx + 58, y + 22, R.title, null, { ts: 18, tfill: R.tone ? col : C.ink })[0] + lines(rx + 22, y + 82, split(R.detail), { size: 14.5, fill: R.tone === 'ng' ? C.ngT : C.sub, lh: 23 });
    b.rows.forEach((r, ri) => {
      if (r.toRight === false) return;
      const k = r.items.length - 1, x1 = colX(k) + colW(k) + 12, x2 = rx - 8, ly = pos[ri][k].y + 12, colr = r.rightDash ? C.mute : (r.tone ? toneCol(r.tone) : C.acc);
      s += arrow(x1, ly, x2, ly, colr, 2, !!r.rightDash) + (r.toRightLabel ? t((x1 + x2) / 2, ly - 10, r.toRightLabel, { size: 13.5, fill: r.rightDash ? C.sub : C.acc, anchor: 'middle', bold: true }) : '');
    });
  }
  return [s, b.left ? H + 4 : H - 16];
}
// compare: side-by-side panels with a vertical flow and a result (or a shared result below)
function compare(b, y) {
  let s = '';
  const n = b.panels.length, pw = CW / n;
  let maxH = 0;
  const bodies = b.panels.map((p, i) => {
    const x = X0 + i * pw + (i ? 30 : 0), w = pw - 30;
    let ps = t(x, y + 20, p.title, { size: 20, bold: true }) + (p.sub ? t(x, y + 48, p.sub, { size: 15, fill: C.sub }) : '');
    let yy = y + (p.sub ? 80 : 54);
    if (p.converge) {
      const cx = x + w / 2, [l, r] = p.converge;
      ps += ic(l.icon ?? 'server', cx - 172, yy, 44, C.ink, 1.6) + t(cx - 150, yy + 66, l.name, { size: 16, bold: true, anchor: 'middle' }) + ic(r.icon ?? 'server', cx + 128, yy, 44, C.ink, 1.6) + t(cx + 150, yy + 66, r.name, { size: 16, bold: true, anchor: 'middle' });
      const chip = (x0, str) => `<rect x="${x0 - 75}" y="${yy + 86}" width="150" height="30" rx="15" fill="#fff" stroke="${C.acc}" stroke-width="1.4"/>` + t(x0, yy + 106, str, { size: 14, fill: C.acc, anchor: 'middle', bold: true });
      ps += chip(cx - 150, l.action) + chip(cx + 150, r.action);
      ps += `<path d="M${cx - 150} ${yy + 118} C ${cx - 150} ${yy + 160}, ${cx - 8} ${yy + 160}, ${cx - 8} ${yy + 200}" fill="none" stroke="${C.mute}" stroke-width="2" marker-end="url(#ah)"/><path d="M${cx + 150} ${yy + 118} C ${cx + 150} ${yy + 160}, ${cx + 8} ${yy + 160}, ${cx + 8} ${yy + 200}" fill="none" stroke="${C.mute}" stroke-width="2" marker-end="url(#ah)"/>`;
      yy += 206;
    }
    if (p.flow) {
      p.flow.forEach((st, k) => {
        const col = toneCol(st.tone);
        ps += (st.icon ? ic(st.icon, x, yy, 26, st.tone ? col : C.ink) : `<circle cx="${x + 10}" cy="${yy + 12}" r="7" fill="${st.tone ? col : C.ink}"/>`);
        const [tb, th] = textBlock(x + 40, yy, st.title, st.detail, { ts: 17, ds: 14, tfill: st.tone ? col : C.ink });
        ps += tb;
        yy += Math.max(th, 30) + 18;
        if (k < p.flow.length - 1) { ps += arrow(x + 10, yy - 14, x + 10, yy + 2, C.mute, 1.5) + (st.label ? t(x + 22, yy - 2, st.label, { size: 13.5, fill: C.acc, bold: true }) : ''); yy += 8; }
      });
    }
    if (p.result) {
      if (p.result.ok === undefined) { ps += `<line x1="${x}" y1="${yy + 4}" x2="${x + w}" y2="${yy + 4}" stroke="${C.rule}"/>`; yy += 22; }
      const R = p.result, cx = x + w / 2, col = R.ok === undefined ? C.ink : R.ok ? C.ok : C.ng;
      if (R.ok !== undefined) { ps += mark(cx, yy + 28, R.ok, 26); yy += 64; }
      const [tb, th] = textBlock(cx, yy, R.title, R.detail, { anchor: 'middle', ts: 18, ds: 15, tfill: col });
      ps += tb; yy += th + 10;
    }
    if (p.verdict) { ps += `<line x1="${x}" y1="${yy + 12}" x2="${x + w}" y2="${yy + 12}" stroke="${C.rule}"/>` + t(x, yy + 46, p.verdict[0], { size: 17, bold: true, fill: toneCol(p.verdict.tone ?? (p.result?.ok ? 'ok' : 'ng')) }) + t(x + 140, yy + 46, p.verdict[1], { size: 16 }); yy += 60; }
    maxH = Math.max(maxH, yy - y);
    return ps;
  });
  s += bodies.join('');
  for (let i = 1; i < n; i++) s += `<line x1="${X0 + i * pw}" y1="${y}" x2="${X0 + i * pw}" y2="${y + maxH}" stroke="${C.rule}"/>`;
  let h = maxH;
  if (b.shared) {
    const R = b.shared, yy = y + h + 20, col = R.ok ? C.ok : C.ng;
    for (let i = 0; i < n; i++) s += arrow(X0 + i * pw + pw / 2, y + h - 6, X0 + CW / 2 + (i - (n - 1) / 2) * 40, yy - 4, C.mute, 1.6);
    if (R.label) s += t(X0 + CW / 2 + 30, yy - 22, R.label, { size: 14, fill: C.sub });
    s += `<rect x="${X0}" y="${yy}" width="${CW}" height="${R.height ?? 130}" rx="14" fill="${R.ok ? C.okL : C.ngL}"/>` + mark(X0 + 46, yy + 46, !!R.ok, 22) + t(X0 + 84, yy + 54, R.title, { size: 20, bold: true, fill: col }) + lines(X0 + 84, yy + 84, split(R.detail), { size: 15, fill: R.ok ? C.okT : C.ngT, lh: 23 });
    h += 20 + (R.height ?? 130);
  }
  return [s, h];
}


// matrix: a comparison table. columns = the things compared, rows = the points of view
//   { columns: [{ title, icon, tone }], rows: [{ title, cells: ['text' | { title, detail, tone }] }], rowHeight }
function matrix(b, y) {
  let s = '';
  const LW = b.labelWidth ?? 200, n = b.columns.length, cw = (CW - LW) / n, HH = 64;
  const cellH = c => typeof c === 'string' ? split(c).length * 21 + 26 : 30 + split(c.title).length * 22 + split(c.detail).length * 20;
  const rh = b.rows.map(r => Math.max(b.rowHeight ?? 0, ...r.cells.map(cellH), 56));
  b.columns.forEach((c, i) => {
    const x = X0 + LW + i * cw, col = toneCol(c.tone);
    s += ic(c.icon, x + 16, y + 18, 28, c.tone ? col : C.ink) + t(x + (c.icon ? 54 : 16), y + 40, c.title, { size: 18, bold: true, fill: c.tone ? col : C.ink });
  });
  s += `<line x1="${X0}" y1="${y + HH}" x2="${X1}" y2="${y + HH}" stroke="${C.ink}" stroke-width="1.4"/>`;
  let yy = y + HH;
  b.rows.forEach((r, ri) => {
    if (ri % 2 === 0) s += `<rect x="${X0}" y="${yy}" width="${CW}" height="${rh[ri]}" fill="${C.face}"/>`;
    s += textBlock(X0 + 16, yy + 12, r.title, null, { ts: 16, tfill: C.sub })[0];
    r.cells.forEach((c, i) => {
      const x = X0 + LW + i * cw + 16;
      if (typeof c === 'string') s += lines(x, yy + 30, split(c), { size: 14.5, lh: 21 });
      else s += textBlock(x, yy + 12, c.title, c.detail, { ts: 16, ds: 14, tfill: c.tone ? toneCol(c.tone) : C.ink })[0];
    });
    yy += rh[ri];
  });
  s += `<line x1="${X0}" y1="${yy}" x2="${X1}" y2="${yy}" stroke="${C.rule}"/>`;
  return [s, yy - y];
}

// topology: places (sites, machines) side by side with things stacked inside, and labelled links between things
//   { groups: [{ id, title, icon, nodes: [{ id, title, detail, icon, tone }] }], links: [{ from, to, label, bi, dash, tone }] }
function topology(b, y) {
  let s = '';
  const n = b.groups.length, G = b.gap ?? 150;
  // a group can lay its things out in columns (cols) and take a wider share of the width (weight, default = cols)
  const cols = b.groups.map(g => g.cols ?? 1), weights = b.groups.map((g, i) => g.weight ?? cols[i]);
  const totalW = weights.reduce((a, w) => a + w, 0), free = CW - G * (n - 1);
  const gws = weights.map(w => free * w / totalW), gxs = []; gws.reduce((x, w, i) => { gxs[i] = x; return x + w + G; }, X0);
  const nodeH = nd => 30 + split(nd.title).length * 22 + split(nd.detail).length * 20;
  const pos = {};
  const inner = new Set();
  for (const L of b.links ?? []) { const ga = b.groups.findIndex(g => g.nodes.some(nd => nd.id === L.from)), gz = b.groups.findIndex(g => g.nodes.some(nd => nd.id === L.to)); if (ga === gz) inner.add(ga); }
  const VG = gi => inner.has(gi) ? 60 : 40;
  const rowsOf = gi => { const g = b.groups[gi], c = cols[gi], rows = []; g.nodes.forEach((nd, k) => { (rows[Math.floor(k / c)] ??= []).push(nd); }); return rows; };
  const rowH = row => Math.max(...row.map(nodeH));
  const contentH = b.groups.map((g, gi) => { const rows = rowsOf(gi); return rows.reduce((a, r) => a + rowH(r), 0) + VG(gi) * Math.max(0, rows.length - 1); });
  const target = Math.max(...contentH);
  const headLines = b.groups.map(g => split(g.title));
  const headH = 36 + Math.max(...headLines.map(ls => ls.length)) * 20;
  const maxH = headH + target + 20;
  // place the things first, draw them after: a group with a single thing moves it level with what it is linked to
  const cards = [];
  b.groups.forEach((g, i) => {
    const gx = gxs[i], gw = gws[i], c = cols[i], rows = rowsOf(i);
    const nw = (gw - 40 - (c - 1) * 20) / c;
    const hs = rows.reduce((a, r) => a + rowH(r), 0);
    const gap = rows.length > 1 ? (b.spread === false ? VG(i) : Math.min((target - hs) / (rows.length - 1), 110)) : 0;
    const used = hs + gap * Math.max(0, rows.length - 1);
    let yy = y + headH + (target - used) / 2;
    rows.forEach(row => {
      const rh = rowH(row);
      row.forEach((nd, k) => { const x = gx + 20 + k * (nw + 20); pos[nd.id] = { x, y: yy, w: nw, h: rh, gi: i }; cards.push(nd); });
      yy += rh + gap;
    });
  });
  const centre = id => pos[id].y + pos[id].h / 2;
  // a link may start or end at a whole group (its id instead of a thing's): it then leaves from the edge of the panel
  b.groups.forEach((g, i) => { if (g.id !== undefined && !pos[g.id]) pos[g.id] = { x: gxs[i], y, w: gws[i], h: maxH, gi: i, panel: true }; });
  for (let pass = 0; pass < 2; pass++) b.groups.forEach((g, i) => {
    if (g.nodes.length !== 1 || b.align === false) return;
    const me = g.nodes[0].id, P = pos[me];
    const near = (b.links ?? []).flatMap(L => L.from === me && pos[L.to]?.gi !== i ? [L.to] : L.to === me && pos[L.from]?.gi !== i ? [L.from] : []);
    if (!near.length) return;
    const want = near.reduce((a, id) => a + centre(id), 0) / near.length - P.h / 2;
    P.y = Math.max(y + headH, Math.min(y + maxH - 20 - P.h, want));
  });
  // a one-column group whose things each link to one thing elsewhere (and not to each other) moves each thing level
  // with its partner, when the order holds and they still fit
  b.groups.forEach((g, i) => {
    if (b.align === false || g.nodes.length < 2 || cols[i] !== 1 || inner.has(i)) return;
    const partner = nd => { const ps = (b.links ?? []).flatMap(L => L.from === nd.id && pos[L.to]?.gi !== i ? [L.to] : L.to === nd.id && pos[L.from]?.gi !== i ? [L.from] : []); return ps.length === 1 ? ps[0] : null; };
    const ps = g.nodes.map(partner), named = ps.filter(Boolean);
    if (named.length < 2 || new Set(named).size !== named.length) return;
    const want = g.nodes.map((nd, k) => ps[k] ? centre(ps[k]) - pos[nd.id].h / 2 : pos[nd.id].y);
    let last = y + headH - 24, ok = true;
    const ys = want.map((w, k) => { const v = Math.max(w, last + 24); last = v + pos[g.nodes[k].id].h; return v; });
    if (last > y + maxH - 20) ok = false;
    if (ok) g.nodes.forEach((nd, k) => { pos[nd.id].y = ys[k]; });
  });
  // a group that a link passes over (from a group on one side to a group on the other) wraps its things instead of
  // filling the whole height, so the link runs through the white space below it and not across its panel
  const panelH = b.groups.map((g, i) => {
    const skipped = (b.links ?? []).some(L => { const a = pos[L.from]?.gi, z = pos[L.to]?.gi; return a !== undefined && z !== undefined && Math.min(a, z) < i && i < Math.max(a, z); });
    if (!skipped || !g.nodes.length) return maxH;
    return Math.min(maxH, Math.max(...g.nodes.map(nd => pos[nd.id].y + pos[nd.id].h)) + 20 - y);
  });
  for (const [i, g] of b.groups.entries()) {
    const gx = gxs[i], gw = gws[i];
    s += `<rect x="${gx}" y="${y}" width="${gw}" height="${panelH[i]}" rx="12" fill="${C.face}"/>`;
    s += (g.icon ? ic(g.icon, gx + 18, y + 16, 22, C.ink) : '') + lines(gx + (g.icon ? 48 : 20), y + 34, headLines[i], { size: 16, bold: true, lh: 20 });
    for (const nd of g.nodes) {
      const { x, y: yy, w: nw, h } = pos[nd.id], col = toneCol(nd.tone);
      s += `<rect x="${x}" y="${yy}" width="${nw}" height="${h}" rx="10" fill="#fff" stroke="${nd.tone ? col : '#D1D5DB'}" stroke-width="1.3"/>`;
      let tx = x + 18;
      if (nd.icon) { s += ic(nd.icon, x + 16, yy + 14, 26, nd.tone ? col : C.ink); tx = x + 54; }
      s += textBlock(tx, yy + 10, nd.title, nd.detail, { ts: 17, ds: 14, tfill: nd.tone ? col : C.ink })[0];
    }
  }
  // links. Every bend is rounded. A link runs straight when the two things share a height; links that leave one thing
  // for several (or come from several into one) share one trunk in the gap, so their bends line up.
  const clampIn = (P, v) => Math.max(P.y + 14, Math.min(P.y + P.h - 14, v));
  const within = (P, v) => v >= P.y + 14 && v <= P.y + P.h - 14;
  for (const L of b.links ?? []) {
    const A = pos[L.from], Z = pos[L.to];
    if (!A || !Z) throw new Error(`topology: unknown node in link ${L.from} -> ${L.to}`);
    const col = L.dash ? C.mute : L.tone ? toneCol(L.tone) : C.acc;
    const mk = ` marker-end="url(#ah)"${L.bi ? ' marker-start="url(#ah)"' : ''}`;
    const st = `fill="none" stroke="${col}" stroke-width="2"${L.dash ? ' stroke-dasharray="6 5"' : ''}${mk}`;
    const lab = (x, yv, anchor = 'middle') => L.label ? t(x, yv, L.label, { size: 14, fill: col, anchor, bold: !L.dash }) : '';
    if (A.gi === Z.gi) {
      const ldx = L.dx ?? 0, cx = A.x + A.w / 2 + ldx, [u, d] = A.y < Z.y ? [A, Z] : [Z, A], [ya, yz] = A.y < Z.y ? [u.y + u.h + 6, d.y - 6] : [d.y - 6, u.y + u.h + 6];
      const my = (u.y + u.h + d.y) / 2;
      s += `<path d="M ${cx} ${ya} L ${cx} ${yz}" ${st}/>`;
      if (L.n !== undefined) s += badge(cx, my, String(L.n));
      if (L.label) s += t(ldx < 0 ? cx - (L.n !== undefined ? 20 : 10) : cx + (L.n !== undefined ? 20 : 12), my + 5, L.label, { size: 14, fill: col, bold: !L.dash, anchor: ldx < 0 ? 'end' : 'start' });
      continue;
    }
    const right = Z.x > A.x, sg = right ? 1 : -1;
    const x1 = right ? A.x + A.w + 6 : A.x - 6, x2 = right ? Z.x - 6 : Z.x + Z.w + 6;
    const ya = A.y + A.h / 2, yz = Z.y + Z.h / 2;
    const outs = (b.links ?? []).filter(K => K.from === L.from && pos[K.to] && pos[K.to].gi === Z.gi && !(K.dy !== undefined));
    const ins = (b.links ?? []).filter(K => K.to === L.to && pos[K.from] && pos[K.from].gi !== Z.gi && (pos[K.from].x > Z.x) === (A.x > Z.x) && !(K.dy !== undefined));
    if (outs.length > 1 && L.dy === undefined) {
      // one source, several targets: leave at one height, branch at a trunk near the source
      const y1 = ya, tx = x1 + sg * 40, y2 = within(Z, y1) ? y1 : yz, mx = (tx + x2) / 2;
      s += `<path d="${orth([[x1, y1], [tx, y1], [tx, y2], [x2, y2]])}" ${st}/>`;
      if (L.n !== undefined) s += badge(mx, y2, String(L.n));
      s += lab(mx, L.n !== undefined ? y2 - 20 : y2 - 10);
      continue;
    }
    if (ins.length > 1 && L.dy === undefined) {
      // several sources, one target: join at a trunk near the target, enter at one height
      const ms = ins.map(K => centre(K.from)), lo = Math.min(...ms), hi = Math.max(...ms);
      let jy = clampIn(Z, Math.max(lo, Math.min(hi, yz)));
      const level = ms.filter(v => within(Z, v)).sort((p, q) => Math.abs(p - yz) - Math.abs(q - yz));
      if (level.length) jy = level[0];
      const tx = x2 - sg * 40;
      s += `<path d="${orth([[x1, ya], [tx, ya], [tx, jy], [x2, jy]])}" ${st}/>`;
      if (L.n !== undefined) s += badge(x1 + sg * 24, ya, String(L.n));
      s += lab(x1 + sg * (L.n !== undefined ? 44 : 24), ya - 10, right ? 'start' : 'end');
      continue;
    }
    // a single link: straight when a shared height exists, else one rounded bend in the middle of the gap
    let ly = null;
    if (within(Z, ya)) ly = ya; else if (within(A, yz)) ly = yz;
    else { const lo = Math.max(A.y, Z.y) + 14, hi = Math.min(A.y + A.h, Z.y + Z.h) - 14; if (lo <= hi) ly = (lo + hi) / 2; }
    if (ly !== null) {
      const ldy = L.dy ?? 0, lyy = ly + ldy, mx = (x1 + x2) / 2;
      s += `<path d="M ${x1} ${lyy} L ${x2} ${lyy}" ${st}/>`;
      if (L.n !== undefined) s += badge(mx, lyy, String(L.n));
      s += lab(mx, ldy > 0 ? lyy + (L.n !== undefined ? 32 : 24) : lyy - (L.n !== undefined ? 20 : 10));
    } else {
      const y1 = clampIn(A, yz), y2 = clampIn(Z, ya), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      s += `<path d="${orth([[x1, y1], [mx, y1], [mx, y2], [x2, y2]])}" ${st}/>`;
      if (L.n !== undefined) s += badge(mx, my, String(L.n));
      s += t(mx + (L.n !== undefined ? 20 : 10), my + 5, L.label ?? '', { size: 14, fill: col, bold: !L.dash });
    }
  }
  return [s, maxH];
}

// nest: boxes inside boxes (a package and its parts, a container and what it holds). Containers alternate gray and
// white so each level reads as a level; leaves are cards. Use topology instead when there are links between things.
//   { boxes: [box, ...], weights: [..] }   box = { title, detail, icon, tone, cols, items: [box, ...] }  (no items = a card)
function nest(b, y) {
  const PAD = 20, GAP = 16;
  const isBox = nd => Array.isArray(nd.items) && nd.items.length > 0;
  const headH = nd => 46 + split(nd.detail).length * 20;
  const leafH = nd => 30 + split(nd.title).length * 22 + split(nd.detail).length * 20;
  const rowsOf = nd => { if (nd.items.some(Array.isArray)) return nd.items.map(it => Array.isArray(it) ? it : [it]); const c = nd.cols ?? 1, rows = []; nd.items.forEach((it, k) => { (rows[Math.floor(k / c)] ??= []).push(it); }); return rows; };
  const rowW = (nd, row, w) => { const c = nd.items.some(Array.isArray) ? row.length : (nd.cols ?? 1); return (w - 2 * PAD - (c - 1) * GAP) / c; };
  const measure = (nd, w) => {
    if (!isBox(nd)) return leafH(nd);
    const rows = rowsOf(nd);
    return headH(nd) + rows.reduce((a, r) => a + Math.max(...r.map(it => measure(it, rowW(nd, r, w)))), 0) + GAP * (rows.length - 1) + PAD;
  };
  const draw = (nd, x, yy, w, h, depth) => {
    const col = toneCol(nd.tone);
    if (!isBox(nd)) {
      const fill = depth === 0 || depth % 2 === 1 ? '#fff' : C.face;
      let s = `<rect x="${x}" y="${yy}" width="${w}" height="${h}" rx="10" fill="${fill}" stroke="${nd.tone ? col : '#D1D5DB'}" stroke-width="1.3"/>`, tx = x + 18;
      if (nd.icon) { s += ic(nd.icon, x + 16, yy + 14, 26, nd.tone ? col : C.ink); tx = x + 54; }
      return s + textBlock(tx, yy + 10, nd.title, nd.detail, { ts: 17, ds: 14, tfill: nd.tone ? col : C.ink })[0];
    }
    const fill = depth % 2 === 0 ? C.face : '#fff', stroke = depth % 2 === 0 ? (nd.tone ? col : 'none') : (nd.tone ? col : '#D1D5DB');
    let s = `<rect x="${x}" y="${yy}" width="${w}" height="${h}" rx="12" fill="${fill}"${stroke !== 'none' ? ` stroke="${stroke}" stroke-width="1.3"` : ''}/>`;
    const tx = nd.icon ? x + 48 : x + PAD;
    if (nd.icon) s += ic(nd.icon, x + 18, yy + 16, 22, nd.tone ? col : C.ink);
    s += t(tx, yy + 34, nd.title, { size: 16, bold: true, fill: nd.tone ? col : C.ink });
    split(nd.detail).forEach((l, i) => { s += t(tx, yy + 56 + i * 20, l, { size: 14, fill: C.sub }); });
    let cy = yy + headH(nd);
    for (const row of rowsOf(nd)) {
      const cw = rowW(nd, row, w), rh = Math.max(...row.map(it => measure(it, cw)));
      row.forEach((it, k) => { s += draw(it, x + PAD + k * (cw + GAP), cy, cw, rh, depth + 1); });
      cy += rh + GAP;
    }
    return s;
  };
  const n = b.boxes.length, G = b.gap ?? 40, ws = b.weights ?? b.boxes.map(() => 1), tot = ws.reduce((a, v) => a + v, 0);
  const widths = ws.map(v => (CW - G * (n - 1)) * v / tot);
  const H = Math.max(...b.boxes.map((bx, i) => measure(bx, widths[i])));
  let s = '', x = X0;
  b.boxes.forEach((bx, i) => { s += draw(bx, x, y, widths[i], isBox(bx) ? H : measure(bx, widths[i]), 0); x += widths[i] + G; });
  return [s, H];
}

// attackflow: the stages of one attack left to right, and under each stage where it leaves a record and what stops it.
//   { stages: [{ title, detail, tag }], rows: [{ title, icon, cells: ['text' | { title, detail, tone } | null] }],
//     labelWidth, none: 'label for empty cells' }
// A null cell is a stage that leaves no record there (drawn gray). tone 'ok' marks a cell where the stage can be
// detected; a stage with at least one 'ok' cell gets a green mark under its box.
function attackflow(b, y) {
  let s = '';
  const LW = b.labelWidth ?? 170, n = b.stages.length, cw = (CW - LW) / n, AG = 30, bw = cw - AG;
  const stH = st => 46 + split(st.title).length * 22 + split(st.detail).length * 19;
  const SH = Math.max(...b.stages.map(stH));
  const caught = b.stages.map((_, i) => b.rows.some(r => r.cells[i] && typeof r.cells[i] === 'object' && r.cells[i].tone === 'ok'));
  b.stages.forEach((st, i) => {
    const x = X0 + LW + i * cw, col = caught[i] ? C.ok : '#D1D5DB';
    s += `<rect x="${x}" y="${y}" width="${bw}" height="${SH}" rx="10" fill="#fff" stroke="${col}" stroke-width="${caught[i] ? 1.6 : 1.3}"/>`;
    s += badge(x + 22, y + 24, String(i + 1));
    if (st.tag) s += t(x + 44, y + 29, st.tag, { size: 12.5, fill: C.acc, bold: true });
    s += textBlock(x + 16, y + 40, st.title, st.detail, { ts: 16, ds: 13.5 })[0];
    if (i < n - 1) s += arrow(x + bw + 4, y + SH / 2, x + cw - 4, y + SH / 2, C.mute, 1.8);
  });
  let yy = y + SH + 18;
  s += t(X0, yy + 4, b.flowLabel ?? '', { size: 13, fill: C.sub });
  s += `<line x1="${X0}" y1="${yy + 14}" x2="${X1}" y2="${yy + 14}" stroke="${C.ink}" stroke-width="1.4"/>`;
  yy += 14;
  const cellH = c => c == null ? 52 : typeof c === 'string' ? split(c).length * 20 + 26 : 28 + split(c.title).length * 21 + split(c.detail).length * 19;
  b.rows.forEach((r, ri) => {
    const rh = Math.max(56, ...r.cells.map(cellH));
    if (ri % 2 === 0) s += `<rect x="${X0}" y="${yy}" width="${CW}" height="${rh}" fill="${C.face}"/>`;
    if (r.icon) s += ic(r.icon, X0 + 12, yy + 14, 22, C.sub);
    s += textBlock(X0 + (r.icon ? 42 : 14), yy + 12, r.title, null, { ts: 15, tfill: C.sub })[0];
    r.cells.forEach((c, i) => {
      const x = X0 + LW + i * cw, w = bw;
      if (c == null) { s += `<rect x="${x + 2}" y="${yy + 7}" width="${w - 4}" height="${rh - 14}" rx="8" fill="none" stroke="#C4C8CF" stroke-width="1.2" stroke-dasharray="5 4"/>` + t(x + 14, yy + 32, b.none ?? '記録されない', { size: 13.5, fill: C.mute }); return; }
      if (typeof c === 'string') { s += lines(x + 12, yy + 30, split(c), { size: 13.5, lh: 20 }); return; }
      const col = toneCol(c.tone);
      if (c.tone === 'ok') s += `<rect x="${x + 2}" y="${yy + 7}" width="${w - 4}" height="${rh - 14}" rx="8" fill="#fff" stroke="${C.ok}" stroke-width="1.3"/>`;
      s += textBlock(x + 12, yy + 12, c.title, c.detail, { ts: 14.5, ds: 13, tfill: c.tone ? col : C.ink })[0];
    });
    yy += rh;
  });
  s += `<line x1="${X0}" y1="${yy}" x2="${X1}" y2="${yy}" stroke="${C.rule}"/>`;
  return [s, yy - y];
}

// timeline: a horizontal time axis — either ticked with verified values (`ticks: [[t, '0秒'], ...]`) or divided into
// phases (`phases: ['① 直後', ...]` or `[{ title, sub }]`, optional `phaseLinks: ['経過', ...]`), with parallel rows
// of events (`points` for `ticks`) or state spans (`spans` for `phases`).
function timeline(b, y) {
  let s = '';
  const LW = b.labelWidth ?? 250, AX = X0 + LW, AW = X1 - AX;
  if (b.ticks) {
    const tks = b.ticks.map(tk => Array.isArray(tk) ? { t: tk[0], label: tk[1] } : tk);
    const minT = b.min ?? Math.min(...tks.map(k => k.t)), maxT = b.max ?? Math.max(...tks.map(k => k.t));
    const padL = 24, padR = 150, spanW = AW - padL - padR;
    const xOf = tv => b.proportional === false
      ? AX + padL + (tks.findIndex(k => k.t === tv) / Math.max(1, tks.length - 1)) * spanW
      : AX + padL + ((tv - minT) / Math.max(1, maxT - minT)) * spanW;
    const axisY = y + 36;
    const ptTextH = pt => split(pt.title).length * 21 + split(pt.detail).length * 19;
    const rowHeights = b.rows.map(r => Math.max(b.rowHeight ?? 118, 52 + Math.max(40, ...(r.points ?? []).map(ptTextH))));
    const totalRowsH = rowHeights.reduce((a, h) => a + h + 14, 0) - 14;
    s += arrow(AX, axisY, X1 - 6, axisY, C.ink, 1.8);
    for (const tk of tks) {
      const tx = xOf(tk.t);
      s += `<line x1="${tx}" y1="${axisY - 7}" x2="${tx}" y2="${axisY + 7}" stroke="${C.ink}" stroke-width="1.8"/>`;
      s += `<line x1="${tx}" y1="${axisY + 10}" x2="${tx}" y2="${axisY + 20 + totalRowsH}" stroke="${C.rule}" stroke-width="1.2" stroke-dasharray="2 6"/>`;
      s += t(tx, axisY - 14, tk.label, { size: 14.5, bold: true, fill: C.ink, anchor: 'middle' });
    }
    let ry = axisY + 20;
    b.rows.forEach((r, ri) => {
      const rh = rowHeights[ri];
      s += `<rect x="${X0}" y="${ry}" width="${LW - 16}" height="${rh}" rx="10" fill="${C.face}"/>`;
      if (r.icon) s += ic(r.icon, X0 + 16, ry + 16, 24, C.ink);
      s += textBlock(X0 + (r.icon ? 48 : 18), ry + 14, r.title, r.note, { ts: 16.5, ds: 13.5 })[0];
      const trackY = ry + 26;
      const pts = r.points ?? [];
      pts.forEach((pt, k) => {
        const px = xOf(pt.at), col = toneCol(pt.tone);
        if (k < pts.length - 1) {
          const nx = xOf(pts[k + 1].at);
          if (nx - px > 24) {
            s += arrow(px + 10, trackY, nx - 10, trackY, pt.tone ? col : C.acc, 2);
            if (pt.label) s += t((px + nx) / 2, trackY - 9, pt.label, { size: 13.5, fill: pt.tone ? col : C.acc, bold: true, anchor: 'middle' });
          }
        }
        s += `<circle cx="${px}" cy="${trackY}" r="7" fill="${pt.tone ? col : C.acc}" stroke="#fff" stroke-width="2"/>`;
        s += textBlock(px + (pt.dx ?? 0), trackY + 14, pt.title, pt.detail, { ts: 15.5, ds: 13, tfill: pt.tone ? col : C.ink, anchor: pt.anchor ?? 'start' })[0];
      });
      ry += rh + 14;
    });
    let endY = ry - 14;
    if (b.scaleNote) { s += t(AX, endY + 24, b.scaleNote, { size: 13, fill: C.mute }); endY += 30; }
    return [s, endY - y];
  }
  const phs = b.phases.map(p => typeof p === 'string' ? { title: p } : p);
  const hasSpanLabels = b.rows.some(r => r.spans?.some(sp => sp.label));
  const np = phs.length, GAP = (b.phaseLinks || hasSpanLabels) ? 72 : 18, pw = (AW - GAP * (np - 1)) / np;
  const phSub = phs.some(p => p.sub), headH = phSub ? 64 : 44;
  const spH = sp => 28 + split(sp.title).length * 22 + split(sp.detail).length * 19;
  const rowHeights = b.rows.map(r => Math.max(b.rowHeight ?? 96, 20 + Math.max(...r.spans.map(spH))));
  const totalRowsH = rowHeights.reduce((a, h) => a + h + 14, 0) - 14;
  phs.forEach((p, i) => {
    const px = AX + i * (pw + GAP);
    s += `<rect x="${px}" y="${y}" width="${pw}" height="${headH}" rx="10" fill="${C.face}"/>`;
    s += t(px + pw / 2, y + 27, p.title, { size: 16, bold: true, anchor: 'middle' });
    if (p.sub) s += t(px + pw / 2, y + 50, p.sub, { size: 13.5, fill: C.sub, anchor: 'middle' });
    if (i < np - 1 && b.phaseLinks?.[i]) {
      const x1 = px + pw + 6, x2 = px + pw + GAP - 6, my = y + headH / 2;
      s += arrow(x1, my, x2, my, C.acc, 2);
      if (b.phaseLinks[i]) s += t((x1 + x2) / 2, my - 10, b.phaseLinks[i], { size: 13.5, fill: C.acc, bold: true, anchor: 'middle' });
    }
    if (i > 0) {
      const bx = px - GAP / 2;
      s += `<line x1="${bx}" y1="${y + headH + 6}" x2="${bx}" y2="${y + headH + 14 + totalRowsH}" stroke="${C.rule}" stroke-width="1.2" stroke-dasharray="2 6"/>`;
    }
  });
  let ry = y + headH + 14;
  b.rows.forEach((r, ri) => {
    const rh = rowHeights[ri];
    s += `<rect x="${X0}" y="${ry}" width="${LW - 18}" height="${rh}" rx="10" fill="${C.face}"/>`;
    if (r.icon) s += ic(r.icon, X0 + 16, ry + 16, 24, C.ink);
    s += textBlock(X0 + (r.icon ? 48 : 18), ry + 14, r.title, r.note, { ts: 16.5, ds: 13.5 })[0];
    let colIdx = 0;
    r.spans.forEach((sp, si) => {
      const cols = sp.cols ?? 1;
      const sx = AX + colIdx * (pw + GAP), sw = cols * pw + (cols - 1) * GAP, ch = rh - 12, cy = ry + 6;
      const col = toneCol(sp.tone), fill = sp.tone === 'ok' ? C.okL : sp.tone === 'ng' ? C.ngL : sp.tone === 'warn' ? C.warnL : '#fff';
      s += `<rect x="${sx}" y="${cy}" width="${sw}" height="${ch}" rx="10" fill="${fill}" stroke="${sp.tone ? col : '#D1D5DB'}" stroke-width="1.3"/>`;
      let tx = sx + 18;
      if (sp.icon) { s += ic(sp.icon, sx + 16, cy + 14, 24, sp.tone ? col : C.ink); tx = sx + 50; }
      s += textBlock(tx, cy + 10, sp.title, sp.detail, { ts: 16.5, ds: 13.5, tfill: sp.tone ? col : C.ink })[0];
      if (si < r.spans.length - 1) {
        const ax1 = sx + sw + 4, ax2 = sx + sw + GAP - 4, amy = cy + ch / 2;
        s += arrow(ax1, amy, ax2, amy, sp.label ? C.acc : C.mute, sp.label ? 2 : 1.6);
        if (sp.label) s += t((ax1 + ax2) / 2, amy - 9, sp.label, { size: 13, fill: C.acc, bold: true, anchor: 'middle' });
      }
      colIdx += cols;
    });
    ry += rh + 14;
  });
  let endY = ry - 14;
  if (b.scaleNote) { s += t(AX, endY + 24, b.scaleNote, { size: 13, fill: C.mute }); endY += 30; }
  return [s, endY - y];
}

// chart: measured values as a line chart or a bar chart (one or more panels side by side).
//   { mode: 'line' | 'bar', panels?: [panel, …] (or the panel fields directly), height, gapAfter }
//   panel = { title, mode, categories: ['…\n…'], series: [{ name, values, labels?, tone, marker, labelPos, tones? }],
//     yLabel (unit of the value axis), xLabel (unit of the x axis; for horizontal bars it is the value axis), logY, yMin, yMax, yTicks,
//     horizontal (bar only, default true), hideCats, notes (horizontal bars: one note per category at the right), noteW, weight, legend }
// Grid lines are drawn as relative paths (`h`, `v`) so that layout-check does not count them as lines crossing the value labels.
const SERIES_COL = [C.acc, C.ok, C.warn, C.ng, C.ink];
const tcol = (s, i) => (s.tone ? ({ ok: C.ok, ng: C.ng, warn: C.warn, acc: C.acc, ink: C.ink, mute: C.mute }[s.tone] ?? C.acc) : SERIES_COL[i % SERIES_COL.length]);
const fmtNum = v => {
  const a = Math.abs(v);
  if (a >= 1000) return Math.round(v).toLocaleString('en-US');
  if (a >= 100) return String(Math.round(v));
  return String(+(a >= 10 ? v.toFixed(1) : v.toFixed(2)));
};
const niceMax = (max, target = 5) => {
  const raw = max / target, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw);
  const ticks = []; for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(+v.toFixed(6));
  if (ticks[ticks.length - 1] < max) ticks.push(+(ticks[ticks.length - 1] + step).toFixed(6));
  return ticks;
};
const MARKS = ['circle', 'square', 'diamond'];
function marker(kind, x, y, col, r = 6) {
  if (kind === 'square') return `<rect x="${(x - r + 0.5).toFixed(1)}" y="${(y - r + 0.5).toFixed(1)}" width="${2 * r - 1}" height="${2 * r - 1}" fill="${col}" stroke="#fff" stroke-width="1.5"/>`;
  if (kind === 'diamond') return `<polygon points="${x},${(y - r - 1).toFixed(1)} ${(x + r + 1).toFixed(1)},${y} ${x},${(y + r + 1).toFixed(1)} ${(x - r - 1).toFixed(1)},${y}" fill="${col}" stroke="#fff" stroke-width="1.5"/>`;
  return `<circle cx="${(+x).toFixed(1)}" cy="${(+y).toFixed(1)}" r="${r}" fill="${col}" stroke="#fff" stroke-width="1.5"/>`;
}
function chartLegend(p, x0, y, line) {
  let s = '', x = x0;
  p.series.forEach((se, i) => {
    const col = tcol(se, i);
    if (line) s += `<line x1="${x}" y1="${y - 5}" x2="${x + 26}" y2="${y - 5}" stroke="${col}" stroke-width="2.4"/>` + marker(se.marker ?? MARKS[i % 3], x + 13, y - 5, col, 5);
    else s += `<rect x="${x}" y="${y - 12}" width="14" height="14" fill="${col}"/>`;
    const lx = x + (line ? 36 : 22);
    s += t(lx, y, se.name, { size: 14, fill: C.ink });
    x = lx + tw(se.name, 14) + 30;
  });
  return s;
}
const catLines = c => String(c).split('\n');
function chartNatural(p, mode) {
  const n = p.categories.length, m = p.series.length;
  const head = (p.title ? 28 : 0) + (p.series.length > 1 || p.legend ? 28 : 0);
  if (mode === 'bar' && (p.horizontal ?? true)) return head + 8 + n * (p.rowHeight ?? m * 26 + 16) + (p.xLabel ? 62 : 38);
  return p.height ?? 380;
}
function chartPanel(p, mode, x0, w, y, H) {
  let s = '', hy = y;
  const m = p.series.length, n = p.categories.length, line = mode === 'line';
  if (p.title) { s += t(x0, y + 18, p.title, { size: 16, bold: true }); hy += 28; }
  if (m > 1 || p.legend) { s += chartLegend(p, x0, hy + 14, line); hy += 28; }
  const horiz = !line && (p.horizontal ?? true);
  if (horiz) {
    const lines = p.categories.map(catLines);
    const labW = p.hideCats ? 0 : Math.max(...lines.flat().map(l => tw(l, 14.5))) + 16;
    const noteW = p.notes ? (p.noteW ?? 300) : 0;
    const plotL = x0 + labW, plotR = x0 + w - noteW - 78, plotT = hy + 8, plotB = y + H - (p.xLabel ? 62 : 38);
    const max = Math.max(...p.series.flatMap(se => se.values));
    const ticks = p.xTicks ?? niceMax(p.xMax ?? max * 1.02);
    const top = ticks[ticks.length - 1], sc = v => plotL + (v / top) * (plotR - plotL);
    ticks.forEach(v => { s += `<path d="M${sc(v).toFixed(1)} ${plotT} v${plotB - plotT}" stroke="${C.rule}" stroke-width="1" fill="none"/>` + t(sc(v), plotB + 22, fmtNum(v), { size: 13, fill: C.sub, anchor: 'middle' }); });
    s += `<line x1="${plotL}" y1="${plotT}" x2="${plotL}" y2="${plotB}" stroke="${C.ink}" stroke-width="1.4"/>`;
    if (p.xLabel) s += t(plotR, plotB + 48, p.xLabel, { size: 13, fill: C.sub, anchor: 'end' });
    const rh = (plotB - plotT) / n, bt = Math.min(26, (rh * 0.74) / m);
    p.categories.forEach((c, i) => {
      const cy = plotT + rh * (i + 0.5), ls = lines[i];
      if (!p.hideCats) ls.forEach((l, k) => { s += t(plotL - 10, cy + 5 + (k - (ls.length - 1) / 2) * 19, l, { size: 14.5, anchor: 'end' }); });
      p.series.forEach((se, j) => {
        const by = cy - (m * bt + (m - 1) * 4) / 2 + j * (bt + 4), v = se.values[i], col = se.tones?.[i] ? tcol({ tone: se.tones[i] }, j) : tcol(se, j);
        const bw = Math.max(v > 0 ? 2 : 0, sc(v) - plotL);
        if (bw > 0) s += `<rect x="${plotL}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bt.toFixed(1)}" fill="${col}"/>`;
        s += t(plotL + bw + 8, by + bt / 2 + 5, se.labels?.[i] ?? fmtNum(v), { size: 14, bold: true, fill: v > 0 ? C.ink : C.mute });
      });
      if (p.notes?.[i]) s += t(x0 + w - noteW, cy + 5, p.notes[i], { size: 13, fill: C.sub });
    });
    return s;
  }
  // value axis vertical (line and vertical bars)
  const yl = p.yLabel;
  if (yl) { s += t(x0, hy + 14, yl, { size: 13, fill: C.sub }); hy += 26; }
  const catH = Math.max(...p.categories.map(c => catLines(c).length)) * 20 + 8;
  const plotL = x0 + (p.axisW ?? 64), plotR = x0 + w, plotT = hy + 12, plotB = y + H - catH - (p.xLabel ? 30 : 8) - 8;
  const vals = p.series.flatMap(se => se.values).filter(v => v > 0);
  let sc, ticks;
  if (p.logY) {
    const lo = Math.floor(Math.log10(Math.min(...vals))), hi = Math.ceil(Math.log10(Math.max(...vals)));
    ticks = p.yTicks ?? Array.from({ length: hi - lo + 1 }, (_, k) => 10 ** (lo + k));
    const a = Math.log10(p.yMin ?? ticks[0]), b2 = Math.log10(p.yMax ?? ticks[ticks.length - 1]);
    sc = v => plotB - ((Math.log10(Math.max(v, 1e-9)) - a) / (b2 - a)) * (plotB - plotT);
  } else {
    ticks = p.yTicks ?? niceMax(p.yMax ?? Math.max(...vals) * 1.12);
    const top = p.yMax ?? ticks[ticks.length - 1], lo = p.yMin ?? 0;
    sc = v => plotB - ((v - lo) / (top - lo)) * (plotB - plotT);
  }
  ticks.forEach(v => { s += `<path d="M${plotL} ${sc(v).toFixed(1)} h${plotR - plotL}" stroke="${C.rule}" stroke-width="1" fill="none"/>` + t(plotL - 10, sc(v) + 4.5, fmtNum(v), { size: 13, fill: C.sub, anchor: 'end' }); });
  s += `<line x1="${plotL}" y1="${plotT}" x2="${plotL}" y2="${plotB}" stroke="${C.ink}" stroke-width="1.4"/><line x1="${plotL}" y1="${plotB}" x2="${plotR}" y2="${plotB}" stroke="${C.ink}" stroke-width="1.4"/>`;
  const step = (plotR - plotL) / n, cx = i => plotL + step * (i + 0.5);
  p.categories.forEach((c, i) => catLines(c).forEach((l, k) => { s += t(cx(i), plotB + 22 + k * 20, l, { size: 14.5, anchor: 'middle' }); }));
  if (p.xLabel) s += t(plotR, y + H - 4, p.xLabel, { size: 13, fill: C.sub, anchor: 'end' });
  if (line) {
    p.series.forEach((se, j) => {
      const col = tcol(se, j), pts = se.values.map((v, i) => `${cx(i).toFixed(1)},${sc(v).toFixed(1)}`).join(' ');
      s += `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round"/>`;
    });
    p.series.forEach((se, j) => {
      const col = tcol(se, j);
      se.values.forEach((v, i) => {
        const pos = Array.isArray(se.labelPos) ? se.labelPos[i] : se.labelPos, lab = se.labels?.[i] ?? fmtNum(v);
        s += marker(se.marker ?? MARKS[j % 3], cx(i), sc(v), col);
        if (pos === 'left') s += t(cx(i) - 20, sc(v) + 5, lab, { size: 14, bold: true, fill: col, anchor: 'end' });
        else if (pos === 'right') s += t(cx(i) + 16, sc(v) + 5, lab, { size: 14, bold: true, fill: col });
        else s += t(cx(i), pos === 'below' ? sc(v) + 28 : sc(v) - 14, lab, { size: 14, bold: true, fill: col, anchor: 'middle' });
      });
    });
  } else {
    const bw = Math.min(46, (step * 0.7) / m);
    p.categories.forEach((c, i) => p.series.forEach((se, j) => {
      const v = se.values[i], col = se.tones?.[i] ? tcol({ tone: se.tones[i] }, j) : tcol(se, j);
      const bx = cx(i) - (m * bw + (m - 1) * 4) / 2 + j * (bw + 4), top = sc(v);
      if (v > 0) s += `<rect x="${bx.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${(plotB - top).toFixed(1)}" fill="${col}"/>`;
      s += t(bx + bw / 2, (v > 0 ? top : plotB) - 9, se.labels?.[i] ?? fmtNum(v), { size: 14, bold: true, fill: v > 0 ? C.ink : C.mute, anchor: 'middle' });
    }));
  }
  return s;
}
function chart(b, y) {
  const panels = (b.panels ?? [b]).map(p => ({ ...b, ...p, panels: undefined })), gap = 44, n = panels.length;
  const mode = p => p.mode ?? b.mode ?? 'line';
  const H = Math.max(b.height ?? 0, ...panels.map(p => chartNatural(p, mode(p))));
  const ws = panels.map(p => p.weight ?? 1), tot = ws.reduce((a, c) => a + c, 0), avail = CW - gap * (n - 1);
  let x = X0, s = '';
  panels.forEach((p, i) => { const w = (avail * ws[i]) / tot; s += chartPanel(p, mode(p), x, w, y, H); x += w + gap; });
  return [s, H];
}

// ---- text wrapping for branch / clue (Japanese-aware; kana count a little narrower than kanji) ----
const BR_PUNCT = '、。，．）」』：；！？', BR_NOHEAD = '、。，．）」』・：；！？ー';
const brHira = ch => /[ぁ-ゟ]/.test(ch), brClose = ch => BR_NOHEAD.includes(ch), brOpen = ch => '（「『'.includes(ch);
const brMw = (s, size, bold) => [...String(s)].reduce((a, ch) => a + (/[ぁ-ゖ]/.test(ch) ? size * 0.92 : tw(ch, size)), 0) * (bold ? 1.04 : 1);
// breaks after a hiragana run (before kanji, katakana, Latin), after punctuation and spaces; never before closing punctuation
function brSegments(str) {
  const cs = [...String(str)], out = []; let cur = '';
  cs.forEach((ch, i) => {
    cur += ch; const nx = cs[i + 1];
    if (nx === undefined) return;
    let k = i, run = '';
    while (k >= 0 && brHira(cs[k])) { run = cs[k] + run; k--; }
    const stem = run.length === 1 && 'っしきりいみちびぎじ'.includes(run);
    const brk = (ch === ' ' && !brHira(nx)) || (BR_PUNCT.includes(ch) && !brClose(nx)) || (brHira(ch) && !brHira(nx) && !brClose(nx) && nx !== ' ' && !brOpen(ch) && !stem);
    if (brk || (brOpen(nx) && !brOpen(ch))) { out.push(cur); cur = ''; }
  });
  if (cur) out.push(cur);
  return out;
}
function brGreedy(segs, size, maxW, bold) {
  const out = []; out.split = false; let cur = '';
  const push = () => { if (cur) out.push(cur.trimEnd()); cur = ''; };
  for (const sg of segs) {
    if (cur && brMw(cur + sg, size, bold) > maxW && brMw(cur + sg.trimEnd(), size, bold) > maxW) push();
    if (!cur && brMw(sg.trimEnd(), size, bold) > maxW) {
      out.split = true; // one segment is wider than the line: split by character
      for (const ch of [...sg]) { if (cur && brMw(cur + ch, size, bold) > maxW && !brClose(ch)) push(); cur += ch; }
    } else cur += sg;
  }
  push(); return out;
}
// phrase-aware balanced wrap: the width narrows as far as the line count allows, so no orphan characters are left
function brWrap(s, size, maxW, bold = false) {
  const segs = brSegments(s), base = brGreedy(segs, size, maxW, bold);
  let best = base;
  for (let w = maxW - 2; w > size * 3; w -= 2) { const r = brGreedy(segs, size, w, bold); if (r.length !== base.length || r.split) break; best = r; }
  best.split = base.split; return best;
}

// branch: two rows (upper = normal use, lower = attack) of three containers, each holding one node (a thing).
// The lower row branches off the upper row's node in the same column by a vertical link (vertical), or, with node.accounts,
// shows one source reaching many accounts (no vertical link). Layers: backgrounds, content, arrows, labels, badges.
// { rows: [{ label, cells: [cell | null ×3], links: [{ from, to, label, num, tone: 'acc'|'ok', weight: 'normal'|'strong' }] }, { … }],
//   vertical?: { col, dir: 'down' | 'up', num, label, note }, rowGap? }
// cell = { group, icon, badge?, node: { icon, title, detail: string | string[], tone?: 'ok' | 'warn', accounts?: { count, hit, hitLabel } } }
const BR_CW = 312, BR_GAP = 132, BR_ROWGAP = 130, BR_NW = BR_CW - 32, BR_TXTW = BR_NW - 52;
const brX = i => X0 + i * (BR_CW + BR_GAP);
const brTone = { ok: [C.okL, C.ok, C.okT], warn: [C.warnL, C.warn, C.warnT], plain: ['#fff', C.rule, C.ink] };
const brList = d => (Array.isArray(d) ? d : d ? [d] : []);
function brMeasure(c, capHead, id) {
  const n = c.node, hw = capHead ? BR_CW - 50 - 46 - 8 : BR_CW - 46 - 12 - (c.badge ? 30 : 0);
  const hl = brWrap(c.group, 17, hw, true), tl = brWrap(n.title, 17, BR_TXTW, true);
  const dl = n.accounts ? [] : brList(n.detail).flatMap(d => brWrap(d, 13.5, BR_TXTW));
  let nh = Math.max(86, 55 + (tl.length - 1) * 23 + Math.max(0, dl.length - 1) * 20 + 11);
  if (n.accounts) nh = Math.max(nh, 32 + (tl.length - 1) * 23 + 20 + 62 + 22);
  if (dl.length > 3 || tl.length > 2 || hl.length > 2) throw new Error(`${id}: branch cell "${c.group}" is too long (title ${tl.length}, detail ${dl.length}, header ${hl.length} lines; the limit is 2, 3, 2)`);
  return { hl, tl, dl, nh };
}
function brCell(i, top, c, m, hdrH, NH, L) {
  const x0 = brX(i), x = x0 + 16, y = top + hdrH, n = c.node, CH = hdrH + NH + 16;
  L.bg += `<rect x="${x0}" y="${top}" width="${BR_CW}" height="${CH}" rx="14" fill="${C.face}"/>`;
  L.body += ic(c.icon, x0 + 16, top + 12, 22, C.ink);
  m.hl.forEach((l, k) => { L.body += t(x0 + 46, top + 29 + k * 23, l, { size: 17, bold: true }); });
  const [fill, stroke, tt] = brTone[n.tone ?? 'plain'];
  L.body += `<rect x="${x}" y="${y}" width="${BR_NW}" height="${NH}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="${n.tone ? 1.6 : 1.4}"/>` + ic(n.icon, x + 14, y + 14, 24, n.tone ? stroke : C.ink);
  m.tl.forEach((l, k) => { L.body += t(x + 48, y + 32 + k * 23, l, { size: 17, bold: true, fill: tt }); });
  if (n.accounts) {
    const a = n.accounts, bw = 40, gp = (BR_NW - 28 - a.count * bw) / (a.count - 1), by = y + 32 + (m.tl.length - 1) * 23 + 14;
    for (let k = 0; k < a.count; k++) {
      const bx = x + 14 + k * (bw + gp), hit = k === a.hit;
      L.body += `<rect x="${bx}" y="${by}" width="${bw}" height="${bw}" rx="8" fill="${hit ? C.warnL : '#fff'}" stroke="${hit ? C.warn : C.rule}" stroke-width="${hit ? 1.8 : 1.4}"/>` + ic('user', bx + 9, by + 9, 22, hit ? C.warn : C.sub);
      if (hit) L.body += t(bx + bw / 2, by + bw + 20, a.hitLabel ?? '当たり', { size: 13.5, bold: true, fill: C.warn, anchor: 'middle' });
    }
  } else {
    const d0 = y + 55 + (m.tl.length - 1) * 23;
    m.dl.forEach((l, k) => { L.body += t(x + 48, d0 + k * 20, l, { size: 13.5, fill: C.sub }); });
  }
  if (c.badge) L.badges += badge(x0 + BR_CW - 24, top + 27, c.badge);
  return { l: x, r: x + BR_NW, top: y, bot: y + NH, cy: y + NH / 2 };
}
function brLink(a, b, k, L) {
  const strong = k.weight === 'strong', col = k.tone === 'ok' ? C.ok : C.acc, mx = (a.r + b.l) / 2, cy = a.cy;
  L.arrows += arrow(a.r, cy, b.l - 4, cy, col, strong ? 3.5 : 2);
  if (k.num) L.badges += badge(mx, cy, k.num);
  if (!k.label) return;
  let size = strong ? 17 : 14, ls = brWrap(k.label, size, BR_GAP - 6, strong || k.tone === 'ok');
  if (strong && (ls.split || ls.length > 3)) { size = 15; ls = brWrap(k.label, size, BR_GAP - 6, true); }
  const lh = size + (strong ? 3 : 4), last = cy - (k.num ? (strong ? 24 : 22) : 12);
  ls.forEach((l, j) => { L.labels += t(mx, last - (ls.length - 1 - j) * lh, l, { size, fill: col, bold: strong || k.tone === 'ok', anchor: 'middle' }); });
}
function branch(b, y) {
  const L = { bg: '', body: '', arrows: '', labels: '', badges: '' }, v = b.vertical, id = b.id ?? 'branch';
  const ms = b.rows.map((row, ri) => row.cells.map((c, ci) => c && brMeasure(c, ri === 1 && v && ci === v.col, id)));
  const hdr = ms.map(r => 44 + Math.max(0, ...r.filter(Boolean).map(m => (m.hl.length - 1) * 23)));
  const NHs = ms.map(r => Math.max(86, ...r.filter(Boolean).map(m => m.nh)));
  const nl = v ? brWrap(v.note ?? '', 13, 236) : [];
  // the vertical label and note sit in the gap between the two rows' containers, so the gap grows with the note
  const gap = b.rowGap ?? Math.max(BR_ROWGAP, v ? hdr[1] + 34 + 36 * Math.max(0, nl.length - 1) : 0);
  let top = y + 24, bottom = top; const nodes = [];
  b.rows.forEach((row, ri) => {
    L.body += t(X0, top - 8, row.label, { size: 16, bold: true, fill: C.sub });
    const ns = row.cells.map((c, i) => c && brCell(i, top, c, ms[ri][i], hdr[ri], NHs[ri], L));
    (row.links ?? []).forEach(k => brLink(ns[k.from], ns[k.to], k, L));
    nodes.push(ns); bottom = top + hdr[ri] + NHs[ri] + 16; top = bottom + gap;
  });
  if (v) {
    const up = v.dir === 'up', A = nodes[0][v.col], B = nodes[1][v.col], my = (A.bot + B.top) / 2, ax = brX(v.col) + BR_CW - 50;
    L.arrows += up ? arrow(ax, B.top, ax, A.bot + 4, C.acc, 3.5) : arrow(ax, A.bot, ax, B.top - 4, C.acc, 3.5);
    L.badges += badge(ax, my, v.num);
    L.labels += t(ax + 26, my - 6, v.label, { size: 24, bold: true, fill: C.acc });
    nl.forEach((l, k) => { L.labels += t(ax + 26, my + 16 + k * 18, l, { size: 13, fill: C.sub }); });
  }
  return [L.bg + L.body + L.arrows + L.labels + L.badges, bottom - y];
}

// clue: records compared side by side. Rows are records, the two columns are "normal" (neutral) and "attack" (amber caution).
// { headers: [{ title, detail? }, { title, detail? }], caption? (or note), labelWidth?: 330,
//   rows: [{ icon, label, cells: [cell, cell] }] }   label: '\n' forces a line break
// cell = { kind: 'ok' | 'none' | 'diff' | 'na', title?, detail? }
//   ok: green frame, bold title (default 「あり」); none: gray dashed frame (default 「なし」);
//   diff: amber frame and alert icon (default 「食い違う」); na: gray dashed 「（対象外）」
const CL_NOSTART = '、。，．）」』］】・：；！？ー〜…', CL_NOEND = '（「『［【';
function clueWrap(s, size, maxW, bold = false) {
  const out = [], w = x => tw(x, size) * (bold ? 1.04 : 1);
  for (const para of String(s ?? '').split('\n')) {
    const toks = para.match(/[A-Za-z0-9._\-\/:+#@%]+|[ァ-ヺー]+|\s+|[^]/gu) ?? [];
    let line = '';
    for (const tk of toks) {
      if (line && w(line + tk) > maxW && !CL_NOSTART.includes(tk[0]) && !/^\s/.test(tk) && !CL_NOEND.includes(line.at(-1))) { out.push(line.trimEnd()); line = tk; }
      else if (line && w(line + tk) > maxW + size * 2 && CL_NOSTART.includes(tk[0])) { out.push(line.trimEnd()); line = tk; }
      else line += tk;
    }
    if (line.trim() !== '' || !out.length) out.push(line.trimEnd());
  }
  return out;
}
function clueWrapBal(s, size, maxW, bold = false) {
  const base = clueWrap(s, size, maxW, bold);
  if (base.length < 2 || String(s).includes('\n')) return base;
  let lo = maxW * 0.45, hi = maxW;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (clueWrap(s, size, mid, bold).length <= base.length) hi = mid; else lo = mid; }
  return clueWrap(s, size, hi + 1, bold);
}
const CL_LH_T = 21, CL_LH_D = 19;
function clueCellModel(c, w) {
  const title = c.title ?? { ok: 'あり', none: 'なし', diff: '食い違う', na: '（対象外）' }[c.kind];
  if (!title) throw new Error(`clue: unknown cell kind "${c.kind}"`);
  const tl = clueWrap(title, 15, w - 28 - (c.kind === 'diff' ? 26 : 0), true), dl = c.detail ? clueWrap(c.detail, 13.5, w - 28) : [];
  return { ...c, tl, dl, h: 14 + tl.length * CL_LH_T + dl.length * CL_LH_D + 8 };
}
function clueCell(m, x, y, w, h) {
  const col = { ok: ['#fff', C.ok], none: ['#E9EBEF', '#6B7280'], na: ['none', '#C4C8CF'], diff: [C.warnL, C.warn] }[m.kind];
  const sw = { diff: 2.4, ok: 1.5, none: 1.8, na: 1.4 }[m.kind], dashed = m.kind === 'none' || m.kind === 'na';
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${col[0]}" stroke="${col[1]}" stroke-width="${sw}"${dashed ? ' stroke-dasharray="6 4"' : ''}/>`;
  const titleFill = { diff: C.warnT, ok: C.ok, none: C.sub, na: C.mute }[m.kind], tsize = { diff: 16, none: 17, ok: 15, na: 15 }[m.kind];
  const detailFill = m.kind === 'diff' ? C.warnT : m.kind === 'ok' ? C.sub : C.mute;
  let yy = y + (h - (m.tl.length * CL_LH_T + m.dl.length * CL_LH_D - 2)) / 2 + 15;
  m.tl.forEach(l => { s += t(x + 14, yy, l, { size: tsize, bold: m.kind !== 'na', fill: titleFill }); yy += CL_LH_T; });
  yy -= 2;
  m.dl.forEach(l => { s += t(x + 14, yy, l, { size: 13.5, fill: detailFill }); yy += CL_LH_D; });
  if (m.kind === 'diff') s += ic('triangle-alert', x + w - 34, y + 11, 22, C.warn, 2);
  return s;
}
function clue(b, y) {
  const LW = b.labelWidth ?? 330, AG = 26, cw = (CW - LW) / 2, bw = cw - AG, colX = i => X0 + LW + i * cw;
  const caption = b.caption ?? b.note;
  let s = '';
  const hs = b.headers.map((h, i) => {
    const tl = clueWrap(h.title, 18, bw - 36 - (i ? 30 : 0), true), dl = h.detail ? clueWrap(h.detail, 13.5, bw - 36) : [];
    return { tl, dl, h: 16 + tl.length * 24 + dl.length * 19 + 14 };
  });
  const HH = Math.max(52, ...hs.map(h => h.h));
  hs.forEach((h, i) => {
    const x = colX(i), neutral = i === 0;
    s += `<rect x="${x}" y="${y}" width="${bw}" height="${HH}" rx="10" fill="${neutral ? C.face : C.warnL}" stroke="${neutral ? '#9CA3AF' : C.warn}" stroke-width="${neutral ? 1.4 : 2.2}"/>`;
    let yy = y + 33, tx = x + 18;
    if (!neutral) { s += ic('triangle-alert', x + 16, y + 14, 24, C.warn, 2); tx = x + 50; }
    h.tl.forEach(l => { s += t(tx, yy, l, { size: 18, bold: true, fill: neutral ? C.ink : C.warnT }); yy += 24; });
    h.dl.forEach(l => { s += t(tx, yy - 2, l, { size: 13.5, fill: neutral ? C.sub : C.warnT }); yy += 19; });
  });
  if (caption) clueWrap(caption, 13, LW - 24).forEach((l, k, a) => { s += t(X0 + 2, y + HH - 4 - (a.length - 1 - k) * 18, l, { size: 13, fill: C.sub }); });
  let yy = y + HH + 12;
  s += `<line x1="${X0}" y1="${yy}" x2="${X1}" y2="${yy}" stroke="${C.ink}" stroke-width="1.4"/>`;
  b.rows.forEach((r, ri) => {
    const lab = clueWrapBal(r.label, 15, LW - (r.icon ? 42 : 14) - 10, true), ms = r.cells.map(c => clueCellModel(c, bw));
    const rh = Math.max(64, Math.max(...ms.map(m => m.h)) + 16, lab.length * 21 + 28);
    if (ri % 2 === 0) s += `<rect x="${X0}" y="${yy}" width="${CW}" height="${rh}" fill="${C.face}"/>`;
    const ly = yy + (rh - lab.length * 21) / 2;
    if (r.icon) s += ic(r.icon, X0 + 12, ly + 1, 22, C.sub);
    lab.forEach((l, k) => { s += t(X0 + (r.icon ? 42 : 14), ly + 16 + k * 21, l, { size: 15, bold: true, fill: C.sub }); });
    ms.forEach((m, i) => { s += clueCell(m, colX(i) + 2, yy + 8, bw - 4, rh - 16); });
    yy += rh;
  });
  s += `<line x1="${X0}" y1="${yy}" x2="${X1}" y2="${yy}" stroke="${C.rule}"/>`;
  return [s, yy - y];
}

// forest: domains as triangles inside one forest frame, rows from the forest root down, with trusts between domains,
// a logon inside a domain and an authentication path across domains.
// { title, note, domains: [{ id, name, role, row, items: [{ id, icon, label }] }], trusts: [{ from, to, label }],
//   logons: [{ from: 'dom.item', to: 'dom.item', label }], paths: [{ via: ['dom.item' | 'dom', ...], label, labelAt: [dx, dy] }],
//   legend: { trust, path, logon } }
// Domains of one row share the width evenly. A path point 'dom' is the middle of the domain under its items.
function forest(b, y) {
  const TH = b.triH ?? 230, TW = b.triW ?? 420, HEAD = 92, PITCH = TH + 150;
  const rows = Math.max(...b.domains.map(d => d.row)) + 1;
  const SITE_H = b.sites ? 150 : 0;
  const frameH = HEAD + rows * PITCH - 40 + (b.sites ? SITE_H + 20 : 0);
  let s = `<rect x="${X0}" y="${y}" width="${CW}" height="${frameH}" rx="14" fill="${C.face}"/>`;
  s += ic(b.icon ?? 'trees', X0 + 24, y + 22, 28, C.ink) + t(X0 + 62, y + 44, b.title, { size: 20, bold: true });
  split(b.note).forEach((l, i) => { s += t(X0 + 24, y + 74 + i * 21, l, { size: 14, fill: C.sub }); });
  const D = new Map(), P = new Map();
  for (let r = 0; r < rows; r++) {
    const ds = b.domains.filter(d => d.row === r);
    ds.forEach((d, i) => {
      const cx = X0 + CW * (i + 0.5) / ds.length, ay = y + HEAD + r * PITCH, by = ay + TH;
      D.set(d.id, { cx, ay, by });
      s += `<polygon points="${cx},${ay} ${cx - TW / 2},${by} ${cx + TW / 2},${by}" fill="${d.tone === 'acc' ? C.accL : '#fff'}" stroke="${d.tone === 'acc' ? C.acc : C.mute}" stroke-width="1.6" stroke-linejoin="round"/>`;
      s += t(cx, by + 28, d.name, { size: 18, bold: true, anchor: 'middle' });
      split(d.role).forEach((l, k) => { s += t(cx, by + 52 + k * 20, l, { size: 14, fill: C.sub, anchor: 'middle' }); });
      const n = d.items.length, gapX = b.itemGap ?? 120, iy = by - (b.itemRise ?? 118);
      d.items.forEach((it, k) => {
        const x = cx + (k - (n - 1) / 2) * gapX;
        P.set(`${d.id}.${it.id}`, { x, y: iy + 17 });
        s += ic(it.icon, x - 17, iy, 34, it.tone ? toneCol(it.tone) : C.ink);
        split(it.label).forEach((l, j) => { s += t(x, iy + 56 + j * 18, l, { size: 13.5, anchor: 'middle' }); });
      });
    });
  }
  const pt = ref => { if (typeof ref === 'object') { const d = D.get(ref.at); if (!d) throw new Error('forest: unknown ' + ref.at); return { x: d.cx + (ref.dx ?? 0), y: d.by + (ref.dy ?? -24) }; } const p = P.get(ref) ?? (D.get(ref) && { x: D.get(ref).cx, y: D.get(ref).by - 24 }); if (!p) throw new Error('forest: unknown ' + ref); return p; };
  // trusts: from the lower corner of the upper domain toward the apex of the lower one; both directions
  for (const tr of b.trusts ?? []) {
    const a = D.get(tr.from), z = D.get(tr.to);
    const side = Math.sign(z.cx - a.cx) || 1;
    const x1 = a.cx + side * (TW / 2 - 40), y1 = a.by - 6, x2 = z.cx, y2 = z.ay - 6;
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${C.mute}" stroke-width="2.4" stroke-dasharray="6 5" marker-start="url(#ah)" marker-end="url(#ah)"/>`;
    const mx = side > 0 ? Math.max(x1, x2) + 18 : Math.min(x1, x2) - 18, my = (y1 + y2) / 2 - 8; // outside the x range of the line
    split(tr.label).forEach((l, i) => { s += t(mx, my + i * 20, l, { size: 14, fill: C.sub, bold: i === 0, anchor: side > 0 ? 'start' : 'end' }); });
  }
  for (const lg of [...(b.logons ?? []), ...(b.accesses ?? [])]) {
    const a = pt(lg.from), z = pt(lg.to), dir = Math.sign(z.x - a.x);
    s += `<line x1="${a.x + dir * 24}" y1="${a.y}" x2="${z.x - dir * 24}" y2="${z.y}" stroke="${C.acc}" stroke-width="2.2" marker-end="url(#ah)"/>`;
    s += t((a.x + z.x) / 2, a.y - 22, lg.label, { size: 14, fill: C.acc, bold: true, anchor: 'middle' });
  }
  for (const pa of b.paths ?? []) {
    const pts = pa.via.map(pt);
    const p0 = pts[0], pn = pts[pts.length - 1];
    const first = { x: p0.x + Math.sign(pts[1].x - p0.x) * 24, y: p0.y }, last = { x: pn.x - Math.sign(pn.x - pts[pts.length - 2].x) * 24, y: pn.y };
    const Q = [first, ...pts.slice(1, -1), last];
    let d = `M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`;
    for (let i = 1; i < Q.length; i++) {
      const A = Q[i - 1], Z = Q[i], mx = (A.x + Z.x) / 2;
      d += ` C ${mx.toFixed(1)} ${A.y.toFixed(1)}, ${mx.toFixed(1)} ${Z.y.toFixed(1)}, ${Z.x.toFixed(1)} ${Z.y.toFixed(1)}`;
    }
    s += `<path d="${d}" fill="none" stroke="${C.acc}" stroke-width="2.4" stroke-dasharray="7 5" marker-end="url(#ah)"/>`;
    if (pa.label) { const [dx, dy] = pa.labelAt ?? [0, -30]; const m = pts[Math.floor(pts.length / 2)]; split(pa.label).forEach((l, i) => { s += t(m.x + dx, m.y + dy + i * 19, l, { size: 14, fill: C.acc, bold: i === 0, anchor: 'middle' }); }); }
  }
  // sites: one band at the bottom of the forest frame; each site lists the DCs it holds, whatever their domain
  if (b.sites) {
    const sy = y + frameH - SITE_H - 20, LW = b.sites.labelWidth ?? 270, bx = X0 + 24, bw = CW - 48;
    s += `<rect x="${bx}" y="${sy}" width="${bw}" height="${SITE_H}" rx="12" fill="#fff" stroke="${C.rule}"/>`;
    s += ic(b.sites.icon ?? 'map-pin', bx + 20, sy + 22, 26, C.ink) + t(bx + 54, sy + 42, b.sites.title, { size: 18, bold: true });
    split(b.sites.note).forEach((l, i) => { s += t(bx + 20, sy + 74 + i * 20, l, { size: 13.5, fill: C.sub }); });
    const list = b.sites.items, gap = 24, x0 = bx + LW, avail = bx + bw - 20 - x0, w = (avail - gap * (list.length - 1)) / list.length;
    list.forEach((st, k) => {
      const x = x0 + k * (w + gap), top = sy + 18, h = SITE_H - 36;
      s += `<rect x="${x}" y="${top}" width="${w}" height="${h}" rx="10" fill="${C.face}" stroke="${C.mute}" stroke-dasharray="6 4"/>`;
      s += t(x + 16, top + 28, st.name, { size: 15, bold: true });
      const mw = (w - 32) / st.members.length;
      st.members.forEach((m, j) => {
        const mx = x + 16 + j * mw;
        s += ic(m.icon ?? 'server', mx, top + 46, 28, C.ink) + t(mx + 38, top + 62, m.label, { size: 15, bold: true }) + t(mx + 38, top + 82, m.sub ?? '', { size: 13, fill: C.sub });
      });
    });
  }
  let yy = y + frameH + 34;
  if (b.legend) {
    const L = b.legend, ent = [];
    if (L.trust) ent.push([`<line x1="0" y1="0" x2="54" y2="0" stroke="${C.mute}" stroke-width="2.4" stroke-dasharray="6 5" marker-start="url(#ah)" marker-end="url(#ah)"/>`, L.trust]);
    if (L.path) ent.push([`<line x1="0" y1="0" x2="54" y2="0" stroke="${C.acc}" stroke-width="2.4" stroke-dasharray="7 5" marker-end="url(#ah)"/>`, L.path]);
    if (L.logon) ent.push([`<line x1="0" y1="0" x2="54" y2="0" stroke="${C.acc}" stroke-width="2.2" marker-end="url(#ah)"/>`, L.logon]);
    let x = X0;
    for (const [g, label] of ent) {
      s += g.replace(/x1="0" y1="0" x2="54" y2="0"/, `x1="${x}" y1="${yy}" x2="${x + 54}" y2="${yy}"`) + t(x + 68, yy + 5, label, { size: 14, fill: C.ink });
      x += 68 + tw(label, 14) + 48;
    }
    yy += 12;
  } else yy -= 34;
  return [s, yy - y];
}

const BLOCKS = { chart, bands, tree, lanes, questions, path: pathBlock, range, split: splitBlock, grid, steps, verdicts, chains, compare, matrix, topology, nest, attackflow, timeline, branch, clue, forest };

export function renderFigure(fig) {
  let body = '', y = 132;
  for (const blk of fig.blocks) {
    const f = BLOCKS[blk.type];
    if (!f) throw new Error(`${fig.id}: unknown block ${blk.type}`);
    const [svg, h] = f(blk, y);
    body += svg; y += h + (blk.gapAfter ?? 34);
  }
  if (fig.footer) {
    body += `<line x1="${X0}" y1="${y}" x2="${X1}" y2="${y}" stroke="${C.rule}"/>`;
    split(fig.footer).forEach((l, i) => { body += t(X0, y + 32 + i * 24, l, { size: 15, fill: fig.footerStrong ? C.ink : C.sub, bold: !!fig.footerStrong }); });
    y += 32 + split(fig.footer).length * 24;
  }
  const H = Math.round(y + 26);
  const tsz = Math.min(28, Math.floor((28 * (CW - 8)) / Math.max(tw(fig.title, 28), 1)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="1920" font-family="${FONT}">
<defs><marker id="ah" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1.5L9 5L1 8.5z" fill="context-stroke"/></marker>
<pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="${C.ngL}"/><line x1="0" y1="0" x2="0" y2="8" stroke="#FCA5A5" stroke-width="3"/></pattern></defs>
<rect width="100%" height="100%" fill="#fff"/>${t(X0, 60, fig.title, { size: tsz, bold: true })}${fig.message ? t(X0, 94, fig.message, { size: 16, fill: C.sub }) : ''}
${body}</svg>`;
}
