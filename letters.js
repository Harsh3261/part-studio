// Words as outlines, for the step Text and for words inside a sketch.
// In a sketch, words are a point that carries them: {t:'dot', pts:[[x, y, 0]], txt:{s, h, al, a, w, gap, line, fx, fy}}
//   s the words, a new line for each row; h the height of a capital letter; al 'left', 'center' or 'right'; a turned by degrees;
//   w the width of the letters, gap how far they stand apart, line from row to row, all three in percent; fx, fy turned over
import { GLYPHS } from './glyphs.js';
const tidy = s => String(s ?? '').replace(/\r/g, '').replace(/[“”„]/g, '"').replace(/[‘‚]/g, '’').replace(/…/g, '...');
// {L} inside the words is the value of a variable or a sum; what is no number stays as it is written
export const filled = (s, num) => !num ? String(s ?? '') : String(s ?? '').replace(/\{([^{}]+)\}/g, (m, x) => { try { const v = num(x); return isFinite(v) ? String(+(+v).toFixed(3)) : m; } catch (e) { return m; } });
// the outlines: each a run of pieces { a, b, z? } and the same as points
export function letters(txt, size, o = {}) {
  const wide = (o.w ?? 100) / 100, gap = (o.gap ?? 100) / 100, step = (o.line ?? 150) / 100, rows = tidy(txt).split('\n'), L = [], R = (o.a || 0) * Math.PI / 180, co = Math.cos(R), si = Math.sin(R), [X, Y] = o.at || [0, 0], sumY = 1 - (rows.length - 1) * step;
  rows.forEach((row, n) => { const G = []; let x = 0, last = 0; for (const ch of row) { const g = GLYPHS[ch]; if (!g) throw new Error(`The letter ${ch} is not in the font here. Take it out, or draw it in a sketch`); for (const c of g[1]) G.push({ x, c }); last = g[0] * wide; x += last * gap; } x -= last * (gap - 1); const off = o.al === 'left' ? 0 : o.al === 'right' ? -x : -x / 2; for (const q of G) L.push({ x: q.x, c: q.c, off, n }); });
  const sumX = o.al === 'left' || o.al === 'right' ? (() => { let m = 0; rows.forEach(row => { let x = 0, last = 0; for (const ch of row) { last = GLYPHS[ch][0] * wide; x += last * gap; } m = Math.max(m, x - last * (gap - 1)); }); return o.al === 'left' ? m : -m; })() : 0;
  return L.map(({ x: x0, c, off, n }) => {
    const f = p => { let x = p[0] * wide + x0 + off, y = p[1] - n * step; if (o.fx) x = sumX - x; if (o.fy) y = sumY - y; x *= size; y *= size; return R || X || Y ? [X + co * x - si * y, Y + si * x + co * y] : [x, y]; };
    const segs = c.map(q => q.length === 2 ? { a: f(q[0]), b: f(q[1]) } : { a: f(q[0]), b: f(q[q.length - 1]), z: q.map(f) }), poly = [];
    for (const s of segs) { poly.push(s.a); if (s.z) for (const t of [0.25, 0.5, 0.75]) { let P = s.z; while (P.length > 1) P = P.slice(1).map((p, i) => [P[i][0] * (1 - t) + p[0] * t, P[i][1] * (1 - t) + p[1] * t]); poly.push(P[0]); } } return { segs, poly };
  });
}
// words in a sketch. num turns what is typed in a box into a number
export function wordsOf(e, num = x => +x) {
  const t = e.txt, v = (k, name, d, lo, hi) => { const x = t[k] === undefined || String(t[k]).trim() === '' ? d : num(t[k]); if (!(x >= lo && x <= hi)) throw new Error(`${name} must be ${lo} to ${hi}`); return x; }, h = num(t.h); if (!(h > 0)) throw new Error('Letter height must be above 0');
  const s = filled(t.s, num); return s.trim() ? letters(s, h, { al: t.al || 'left', at: e.pts[0], a: t.a === undefined || String(t.a).trim() === '' ? 0 : num(t.a), w: v('w', 'Width of the letters', 100, 10, 500), gap: v('gap', 'Space between letters', 100, 50, 500), line: v('line', 'From line to line', 150, 50, 1000), fx: t.fx, fy: t.fy }) : [];
}
// the words moved with their point: turned by an angle, or mirrored about a line that stands at this angle
export const turnWords = (t, turn, flip) => { const plus = d => { const a = String(t.a ?? '').trim() || '0', n = /^-?[\d.]+$/.test(a) ? +(flip ? d - a : d + +a).toFixed(6) : null; return n == null ? (flip ? `${d}-(${a})` : `${d}+(${a})`) : String(((n + 180) % 360 + 360) % 360 - 180); }; if (!flip) return turn ? { ...t, a: plus(turn) } : t; return { ...t, a: plus(2 * turn + 180), al: { left: 'right', right: 'left' }[t.al || 'left'] || 'center', fx: !t.fx }; };
// the same words with every box worked out to a number
export const plainWords = (e, num) => { const t = { ...e.txt, s: filled(e.txt.s, num) }; for (const k of ['h', 'a', 'w', 'gap', 'line']) if (t[k] !== undefined && String(t[k]).trim() !== '') t[k] = num(t[k]); return { ...e, txt: t }; };
