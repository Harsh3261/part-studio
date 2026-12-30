// Words as outlines, for the step Text and for words inside a sketch.
// In a sketch, words are a point that carries them: {t:'dot', pts:[[x, y, 0]], txt:{s, h, al, a, w, gap, line, fx, fy}}
//   s the words, a new line for each row; h the height of a capital letter; al 'left', 'center' or 'right'; a turned by degrees;
//   on the id of a line, arc, curve or outline they stand on, up how far from it, under on its other side;
//   w the width of the letters, gap how far they stand apart, line from row to row, all three in percent; fx, fy turned over
import { GLYPHS } from './glyphs.js';
import { bulgeArc, splinePts } from './curves.js';
const tidy = s => String(s ?? '').replace(/\r/g, '').replace(/[“”„]/g, '"').replace(/[‘‚]/g, '’').replace(/…/g, '...');
// {L} inside the words is the value of a variable or a sum; what is no number stays as it is written
export const filled = (s, num) => !num ? String(s ?? '') : String(s ?? '').replace(/\{([^{}]+)\}/g, (m, x) => { try { const v = num(x); return isFinite(v) ? String(+(+v).toFixed(3)) : m; } catch (e) { return m; } });
// the outlines: each a run of pieces { a, b, z? } and the same as points
export function letters(txt, size, o = {}) {
  const wide = (o.w ?? 100) / 100, gap = (o.gap ?? 100) / 100, step = (o.line ?? 150) / 100, rows = tidy(txt).split('\n'), L = [], R = (o.a || 0) * Math.PI / 180, co = Math.cos(R), si = Math.sin(R), [X, Y] = o.at || [0, 0], sumY = 1 - (rows.length - 1) * step;
  rows.forEach((row, n) => { const G = []; let x = 0, last = 0; for (const ch of row) { const g = GLYPHS[ch]; if (!g) throw new Error(`The letter ${ch} is not in the font here. Take it out, or draw it in a sketch`); for (const c of g[1]) G.push({ x, c, m: x + g[0] * wide / 2 }); last = g[0] * wide; x += last * gap; } x -= last * (gap - 1); const off = o.al === 'left' ? 0 : o.al === 'right' ? -x : -x / 2; for (const q of G) L.push({ ...q, off, n, w: x }); });
  const sumX = o.al === 'left' || o.al === 'right' ? (() => { let m = 0; rows.forEach(row => { let x = 0, last = 0; for (const ch of row) { last = GLYPHS[ch][0] * wide; x += last * gap; } m = Math.max(m, x - last * (gap - 1)); }); return o.al === 'left' ? m : -m; })() : 0;
  const run = o.run; // the line they stand on: { l: its length, at: distance along it -> [x, y, direction] }
  return L.map(({ x: x0, c, off, n, m, w: long }) => {
    const put = run && (() => { const s0 = run.shut || o.al === 'center' ? run.l / 2 - long * size / 2 : o.al === 'right' ? run.l - long * size : 0, [px, py, d] = run.at(s0 + m * size), cd = Math.cos(d), sd = Math.sin(d); return p => { let x = p[0] * wide + x0 - m, y = p[1] + (rows.length - 1 - n) * step; if (o.fx) x = -x; if (o.fy) y = 1 + (rows.length - 1) * step - y; x *= size; y = y * size + (o.up || 0); return [px + cd * x - sd * y, py + sd * x + cd * y]; }; })();
    const f = put || (p => { let x = p[0] * wide + x0 + off, y = p[1] - n * step; if (o.fx) x = sumX - x; if (o.fy) y = sumY - y; x *= size; y *= size; return R || X || Y ? [X + co * x - si * y, Y + si * x + co * y] : [x, y]; });
    const segs = c.map(q => q.length === 2 ? { a: f(q[0]), b: f(q[1]) } : { a: f(q[0]), b: f(q[q.length - 1]), z: q.map(f) }), poly = [];
    for (const s of segs) { poly.push(s.a); if (s.z) for (const t of [0.25, 0.5, 0.75]) { let P = s.z; while (P.length > 1) P = P.slice(1).map((p, i) => [P[i][0] * (1 - t) + p[0] * t, P[i][1] * (1 - t) + p[1] * t]); poly.push(P[0]); } } return { segs, poly };
  });
}
// a line, arc, curve or outline as a way to walk along, from left to right; under: the other way, so that the words hang on its other side
export function runOf(e, under, up = 0) { // up: how far off it the words stand; they are spaced as they stand there, not as on the line
  const P = [], H = Math.hypot; let shut = false;
  if (e.t === 'circle') { const r = e.d / 2, sg = under ? 1 : -1, k = Math.max(0.05, 1 - sg * up / r); /* from the far side round, so that the middle of the words is at the top, or at the bottom */ return { shut: true, l: 2 * Math.PI * r * k, at: s => { const w = (under ? Math.PI / 2 : -Math.PI / 2) + sg * s / r / k; return [e.c[0] + r * Math.cos(w), e.c[1] + r * Math.sin(w), w + sg * Math.PI / 2]; } }; }
  if (e.t === 'spline') { const Q = splinePts(e, 24); if (!e.open) { Q.push(Q[0]); shut = true; } for (let i = 1; i < Q.length; i++) P.push({ a: Q[i - 1], b: Q[i] }); } else { const n = e.pts.length, m = e.t === 'poly' ? n : e.t === 'cl' ? 1 : n - 1; shut = e.t === 'poly'; for (let i = 0; i < m; i++) { const a = e.pts[i], b = e.pts[(i + 1) % n], k = a[3] || 0; P.push({ a, b, g: e.t !== 'cl' && Math.abs(k) > 1e-6 ? bulgeArc(a, b, k) : null }); } }
  let U = P.map(s => ({ ...s, l: s.g ? s.g.r * Math.abs(s.g.sweep) : H(s.b[0] - s.a[0], s.b[1] - s.a[1]) })).filter(s => s.l > 1e-9); if (!U.length) return null;
  const a = U[0].a, z = U[U.length - 1].b, area = shut ? U.reduce((t, s) => t + s.a[0] * s.b[1] - s.b[0] * s.a[1], 0) : 0, back = shut ? area > 0 : z[0] - a[0] < -1e-9 || Math.abs(z[0] - a[0]) <= 1e-9 && z[1] < a[1]; if (back !== !!under) U = U.reverse().map(s => ({ a: s.b, b: s.a, l: s.l, g: s.g && { ...s.g, sweep: -s.g.sweep } }));
  if (up) U = U.map(s => s.g ? { ...s, l: s.l * Math.max(0.05, 1 - Math.sign(s.g.sweep) * up / s.g.r) } : s);
  return { shut: false, l: U.reduce((t, s) => t + s.l, 0), at: d => { let i = 0; while (i < U.length - 1 && d > U[i].l) d -= U[i++].l; const s = U[i]; if (s.g) { const w = Math.atan2(s.a[1] - s.g.c[1], s.a[0] - s.g.c[0]) + s.g.sweep * d / s.l; return [s.g.c[0] + s.g.r * Math.cos(w), s.g.c[1] + s.g.r * Math.sin(w), w + Math.sign(s.g.sweep) * Math.PI / 2]; } const t = d / s.l; return [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t, Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0])]; } };
}
// words in a sketch. num turns what is typed in a box into a number; ents the shapes beside them, for words that stand on one
export function wordsOf(e, num = x => +x, ents = null) {
  const t = e.txt, v = (k, name, d, lo, hi) => { const x = t[k] === undefined || String(t[k]).trim() === '' ? d : num(t[k]); if (!(x >= lo && x <= hi)) throw new Error(`${name} must be ${lo} to ${hi}`); return x; }, h = num(t.h); if (!(h > 0)) throw new Error('Letter height must be above 0');
  let run = null; if (t.on) { const q = (ents || []).find(z => z.id === t.on); if (!q) throw new Error('The line these words stand on is gone. Pick another one'); run = runOf(q, t.under, t.up === undefined || String(t.up).trim() === '' ? 0 : num(t.up)); }
  const s = filled(t.s, num); return s.trim() ? letters(s, h, { al: t.al || 'left', at: e.pts[0], a: t.a === undefined || String(t.a).trim() === '' ? 0 : num(t.a), w: v('w', 'Width of the letters', 100, 10, 500), gap: v('gap', 'Space between letters', 100, 50, 500), line: v('line', 'From line to line', 150, 50, 1000), fx: t.fx, fy: t.fy, run, up: t.up === undefined || String(t.up).trim() === '' ? 0 : num(t.up) }) : [];
}
// the words moved with their point: turned by an angle, or mirrored about a line that stands at this angle
export const turnWords = (t, turn, flip) => { const plus = d => { const a = String(t.a ?? '').trim() || '0', n = /^-?[\d.]+$/.test(a) ? +(flip ? d - a : d + +a).toFixed(6) : null; return n == null ? (flip ? `${d}-(${a})` : `${d}+(${a})`) : String(((n + 180) % 360 + 360) % 360 - 180); }; if (!flip) return turn ? { ...t, a: plus(turn) } : t; return { ...t, a: plus(2 * turn + 180), al: { left: 'right', right: 'left' }[t.al || 'left'] || 'center', fx: !t.fx }; };
// the same words with every box worked out to a number
export const plainWords = (e, num) => { const t = { ...e.txt, s: filled(e.txt.s, num) }; for (const k of ['h', 'a', 'w', 'gap', 'line', 'up']) if (t[k] !== undefined && String(t[k]).trim() !== '') t[k] = num(t[k]); return { ...e, txt: t }; };
