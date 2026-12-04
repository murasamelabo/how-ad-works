// Layout check for svgfig output: finds text that overflows or collides, connectors that pierce unrelated cards/icons,
// and opaque background rects drawn over earlier content, from the SVG itself.
// Text boxes are estimated from the font size (a kanji or full-width sign is one em wide, kana 0.86 and small kana 0.62 em, as Yu Gothic UI draws them; capitals 0.64, small letters 0.5,
// digits 0.56, spaces 0.28 and other signs 0.4 em; bold adds 4 %). A text must keep 4 units from the border of its box. Icons (<g transform="translate() scale()">) count as 24 x 24 boxes; shapes inside them are not checked. A shape drawn later with a fill hides what is under it, so a line
// under a badge or a card does not count as crossing the text on top.
// Reported issues:
//   text-text       two text boxes overlap
//   text-line       a line or arrow crosses a text box (dotted lifelines are ignored)
//   text-frame      a text box crosses the border of a box or panel (the text sticks out of its box)
//   text-icon       a text box overlaps an icon
//   text-canvas     a text box leaves the figure
//   line-card       a connector line/path crosses the interior of an unrelated card/node rect
//   line-icon       a connector line/path crosses an icon
//   line-leading    a connector threads the gap between two stacked lines of one text block
//   bg-over-content an opaque background rect is drawn on top of earlier text, icon, or card
const cjk = ch => /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿＀-￯　-〿]/.test(ch);
const em = ch => /[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ]/.test(ch) ? 0.62 : /[぀-ヿ]/.test(ch) ? 0.86 : cjk(ch) ? 1 : /[A-Z]/.test(ch) ? 0.64 : /[a-z]/.test(ch) ? 0.5 : /[0-9]/.test(ch) ? 0.56 : ch === ' ' ? 0.28 : 0.4;
const width = (s, size, bold) => [...s].reduce((a, ch) => a + em(ch) * size, 0) * (bold ? 1.04 : 1);
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const num = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([-\\d.]+)"`)); return m ? +m[1] : null; };
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? m[1] : null; };

function isConnectorLine(tagStr, segs) {
  const stroke = (attr(tagStr, 'stroke') ?? '').toUpperCase();
  const dash = attr(tagStr, 'stroke-dasharray');
  const hasMarker = !!(attr(tagStr, 'marker-end') || attr(tagStr, 'marker-start'));
  if (dash === '2 6') return false; // lifeline / phase divider
  if (stroke === '#E5E7EB') return false; // rule / divider / grid
  if (!hasMarker && segs.length === 1) {
    const [x1, y1, x2, y2] = segs[0];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len <= 16 && stroke === '#111827') return false; // axis tick
  }
  return true;
}

function parse(svg) {
  const items = [];
  let depth = 0, order = 0;
  const re = /<(\/?)(g|text|rect|line|path|polyline|circle|polygon|ellipse)\b([^>]*?)(\/?)>(?:([^<]*)<\/text>)?/g;
  let m;
  const W = +(svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/) ?? [0, 0, 0])[1], H = +(svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/) ?? [0, 0, 0])[2];
  while ((m = re.exec(svg))) {
    const [, close, tag, rest, selfClose, content] = m;
    if (tag === 'g') {
      if (close) { depth = Math.max(0, depth - 1); continue; }
      const tm = rest.match(/translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)/);
      if (tm && depth === 0) { const [x, y, k] = tm.slice(1).map(Number); items.push({ kind: 'icon', o: ++order, box: [x + 1, y + 1, x + 24 * k - 1, y + 24 * k - 1] }); }
      if (!selfClose && /transform=/.test(rest)) depth++;
      continue;
    }
    if (depth > 0 || close) continue;
    const o = ++order;
    const tagStr = ' ' + rest;
    if (tag === 'text') {
      const s = unesc(content ?? '').trim(); if (!s) continue;
      const x = num(tagStr, 'x'), y = num(tagStr, 'y'), size = num(tagStr, 'font-size') ?? 16, bold = attr(tagStr, 'font-weight') === '700';
      const w = width(s, size, bold), anchor = attr(tagStr, 'text-anchor') ?? 'start';
      const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
      items.push({ kind: 'text', o, s, box: [x0, y - size * 0.86, x0 + w, y + size * 0.2] });
    } else if (tag === 'rect') {
      if (attr(tagStr, 'width') === '100%') continue;
      const x = num(tagStr, 'x'), y = num(tagStr, 'y'), w = num(tagStr, 'width'), h = num(tagStr, 'height');
      const fill = attr(tagStr, 'fill'), stroke = attr(tagStr, 'stroke');
      const hasStroke = !!(stroke && stroke !== 'none');
      const filled = !!(fill && fill !== 'none');
      items.push({
        kind: 'rect', o, box: [x, y, x + w, y + h], w, h, fill: fill ?? '', stroke: stroke ?? '',
        filled, hasStroke,
        framed: hasStroke || (filled && fill !== '#fff' && fill !== '#FFFFFF'),
        opacity: +(attr(tagStr, 'opacity') ?? 1)
      });
    } else if (tag === 'circle') {
      const cx = num(tagStr, 'cx'), cy = num(tagStr, 'cy'), r = num(tagStr, 'r');
      items.push({ kind: 'cover', o, box: [cx - r, cy - r, cx + r, cy + r], filled: attr(tagStr, 'fill') !== 'none' });
    } else if (tag === 'line') {
      const dash = attr(tagStr, 'stroke-dasharray');
      if (dash === '2 6') continue; // lifeline
      const segs = [[num(tagStr, 'x1'), num(tagStr, 'y1'), num(tagStr, 'x2'), num(tagStr, 'y2')]];
      items.push({ kind: 'seg', o, segs, connector: isConnectorLine(tagStr, segs), hasMarker: !!(attr(tagStr, 'marker-end') || attr(tagStr, 'marker-start')), stroke: (attr(tagStr, 'stroke') ?? '').toUpperCase(), tag: 'line' });
    } else if (tag === 'polyline') {
      const ptsStr = attr(tagStr, 'points') ?? '';
      const nums = ptsStr.trim().match(/-?[\d.]+/g);
      if (!nums || nums.length < 4) continue;
      const segs = [];
      for (let i = 0; i + 3 < nums.length; i += 2) segs.push([+nums[i], +nums[i + 1], +nums[i + 2], +nums[i + 3]]);
      if (attr(tagStr, 'fill') === 'none' || !attr(tagStr, 'fill')) {
        items.push({ kind: 'seg', o, segs, connector: isConnectorLine(tagStr, segs), hasMarker: !!(attr(tagStr, 'marker-end') || attr(tagStr, 'marker-start')), stroke: (attr(tagStr, 'stroke') ?? '').toUpperCase(), tag: 'polyline' });
      }
    } else if (tag === 'path') {
      const d = attr(tagStr, 'd') ?? '';
      if (!/^M[\s,\d.-]+(?:\s*[HVLQC][\s,\d.-]+)+\s*$/.test(d.trim())) continue; // only connectors (rounded bends Q, cubic C)
      const tok = d.trim().match(/[MHVLQC]|-?[\d.]+/g); let x = 0, yv = 0; const segs = []; let i = 0;
      while (i < tok.length) {
        const c = tok[i++];
        if (c === 'M') { x = +tok[i++]; yv = +tok[i++]; }
        else if (c === 'H') { const nx = +tok[i++]; segs.push([x, yv, nx, yv]); x = nx; }
        else if (c === 'V') { const ny = +tok[i++]; segs.push([x, yv, x, ny]); yv = ny; }
        else if (c === 'L') { const nx = +tok[i++], ny = +tok[i++]; segs.push([x, yv, nx, ny]); x = nx; yv = ny; }
        else if (c === 'Q') {
          const qx = +tok[i++], qy = +tok[i++], nx = +tok[i++], ny = +tok[i++];
          let px = x, py = yv;
          for (let k = 1; k <= 16; k++) {
            const t = k / 16, mt = 1 - t;
            const bx = mt * mt * x + 2 * mt * t * qx + t * t * nx;
            const by = mt * mt * yv + 2 * mt * t * qy + t * t * ny;
            segs.push([px, py, bx, by]);
            px = bx; py = by;
          }
          x = nx; yv = ny;
        } else if (c === 'C') {
          const x1 = +tok[i++], y1 = +tok[i++], x2 = +tok[i++], y2 = +tok[i++], nx = +tok[i++], ny = +tok[i++];
          let px = x, py = yv;
          for (let k = 1; k <= 32; k++) {
            const t = k / 32, mt = 1 - t;
            const bx = mt * mt * mt * x + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * nx;
            const by = mt * mt * mt * yv + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * ny;
            segs.push([px, py, bx, by]);
            px = bx; py = by;
          }
          x = nx; yv = ny;
        }
      }
      if (segs.length && (attr(tagStr, 'fill') === 'none' || !attr(tagStr, 'fill'))) {
        items.push({ kind: 'seg', o, segs, connector: isConnectorLine(tagStr, segs), hasMarker: !!(attr(tagStr, 'marker-end') || attr(tagStr, 'marker-start')), stroke: (attr(tagStr, 'stroke') ?? '').toUpperCase(), tag: 'path' });
      }
    }
  }
  return { items, W, H };
}
const inter = (a, b, pad = 0) => a[0] < b[2] - pad && b[0] < a[2] - pad && a[1] < b[3] - pad && b[1] < a[3] - pad;
const inside = (a, b, tol = 1) => a[0] >= b[0] - tol && a[1] >= b[1] - tol && a[2] <= b[2] + tol && a[3] <= b[3] + tol;
const ptNearBox = ([px, py], b, tol = 8) => px >= b[0] - tol && px <= b[2] + tol && py >= b[1] - tol && py <= b[3] + tol;
function segHitsBox([x1, y1, x2, y2], b, inset = 2) {
  const sh = [b[0] + inset, b[1] + inset, b[2] - inset, b[3] - inset];
  if (sh[0] >= sh[2] || sh[1] >= sh[3]) return false;
  if (x1 === x2) return x1 > sh[0] && x1 < sh[2] && Math.max(y1, y2) > sh[1] && Math.min(y1, y2) < sh[3];
  if (y1 === y2) return y1 > sh[1] && y1 < sh[3] && Math.max(x1, x2) > sh[0] && Math.min(x1, x2) < sh[2];
  // diagonal / sampled curve segment
  const steps = Math.max(8, Math.min(40, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 4)));
  for (let k = 0; k <= steps; k++) { const x = x1 + (x2 - x1) * k / steps, y = y1 + (y2 - y1) * k / steps; if (x > sh[0] && x < sh[2] && y > sh[1] && y < sh[3]) return true; }
  return false;
}

export function checkLayout(svg) {
  const { items, W, H } = parse(svg);
  const texts = items.filter(i => i.kind === 'text');
  const rects = items.filter(i => i.kind === 'rect');
  const icons = items.filter(i => i.kind === 'icon');
  const segs = items.filter(i => i.kind === 'seg');
  const covers = items.filter(i => (i.kind === 'cover' || i.kind === 'rect') && i.filled && (i.opacity ?? 1) > 0.5);
  const issues = [];
  const hidden = (t, line) => covers.some(c => c.o > line.o && c.o < t.o && inside(t.box, c.box, 2));
  const rectLabel = r => {
    const t = texts.find(tx => inside(tx.box, r.box, 2));
    return t ? `"${t.s}"` : `[${Math.round(r.box[0])},${Math.round(r.box[1])},${Math.round(r.w)}x${Math.round(r.h)}]`;
  };

  for (let i = 0; i < texts.length; i++) {
    const a = texts[i];
    if (a.box[0] < 0 || a.box[2] > W || a.box[1] < 0 || a.box[3] > H) issues.push(`text-canvas "${a.s}"`);
    for (let j = i + 1; j < texts.length; j++) if (inter(a.box, texts[j].box, 1)) issues.push(`text-text "${a.s}" / "${texts[j].s}"`);
    for (const l of segs) if (l.segs.some(sg => segHitsBox(sg, a.box)) && !hidden(a, l)) { issues.push(`text-line "${a.s}"`); break; }
    for (const ic of icons) if (inter(a.box, ic.box, 1)) { issues.push(`text-icon "${a.s}"`); break; }
    for (const r of rects) if (r.framed && inter(a.box, r.box, 0) && !inside(a.box, r.box, -4)) { issues.push(`text-frame "${a.s}"`); break; }
  }

  // line-leading: a connector threads the leading gap between two stacked lines of one text block (same x, at most 26 apart)
  for (let i = 0; i < texts.length; i++) for (let j = 0; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    if (a === b || Math.abs(a.box[0] - b.box[0]) > 0.5 || !(a.box[3] < b.box[1] + 26 && b.box[1] > a.box[1] && b.box[1] - a.box[1] <= 26)) continue;
    const gap = [Math.min(a.box[0], b.box[0]), a.box[3], Math.max(a.box[2], b.box[2]), b.box[1]];
    if (gap[3] - gap[1] < 0.5) continue;
    for (const l of segs) {
      if (!l.connector) continue;
      if (l.segs.some(([x1, y1, x2, y2]) => Math.max(x1, x2) > gap[0] && Math.min(x1, x2) < gap[2] && Math.max(y1, y2) >= gap[1] && Math.min(y1, y2) <= gap[3]) && !covers.some(c => c.o > l.o && c.o < Math.max(a.o, b.o) && inside(gap, c.box, 2))) { issues.push(`line-leading "${a.s}" / "${b.s}"`); break; }
    }
  }

  // line-card & line-icon: connector segments piercing unrelated cards or icons
  const cardRects = rects.filter(r => r.w < 1150 && r.w >= 20 && r.h >= 20 && (r.hasStroke || (r.filled && r.fill !== '#fff' && r.fill !== '#FFFFFF')));
  for (const l of segs) {
    if (!l.connector || !l.segs.length) continue;
    const p0 = [l.segs[0][0], l.segs[0][1]];
    const pn = [l.segs[l.segs.length - 1][2], l.segs[l.segs.length - 1][3]];
    for (const r of cardRects) {
      if (l.o <= r.o) continue;
      if (ptNearBox(p0, r.box, 8) || ptNearBox(pn, r.box, 8)) continue;
      if (l.segs.some(sg => segHitsBox(sg, r.box, 3))) {
        const coveredLater = covers.some(c => c.o > l.o && inside(r.box, c.box, 2));
        if (!coveredLater) issues.push(`line-card ${rectLabel(r)}`);
      }
    }
    for (const ic of icons) {
      if (l.segs.some(sg => segHitsBox(sg, ic.box, 2)) && !hidden(ic, l)) {
        const coveredLater = l.o > ic.o && covers.some(c => c.o > l.o && inside(ic.box, c.box, 2));
        if (!coveredLater) issues.push(`line-icon [${Math.round(ic.box[0])},${Math.round(ic.box[1])}]`);
      }
    }
  }

  // bg-over-content: large opaque rect drawn on top of earlier text, icon, or unrelated/enclosed card
  const bgRects = rects.filter(r => r.filled && (r.opacity ?? 1) > 0.5 && r.w > 60 && r.h > 30);
  for (const r of bgRects) {
    for (const t of texts) {
      if (r.o > t.o && inter(r.box, t.box, 2)) issues.push(`bg-over-content text "${t.s}"`);
    }
    for (const ic of icons) {
      if (r.o > ic.o && inter(r.box, ic.box, 2)) issues.push(`bg-over-content icon [${Math.round(ic.box[0])},${Math.round(ic.box[1])}]`);
    }
    for (const prev of cardRects) {
      if (r.o <= prev.o || r === prev) continue;
      if (inter(r.box, prev.box, 2) && !inside(r.box, prev.box, 2)) {
        issues.push(`bg-over-content card ${rectLabel(prev)}`);
      }
    }
  }

  return [...new Set(issues)];
}
