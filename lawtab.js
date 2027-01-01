// A motion by a table: how far something has gone (or turned) for every angle of the wheel that drives it. One round of the wheel is one round of the table.
// Between the rows a smooth curve is laid that never swings past them: where two rows are equal it stands still.
const MEMO = new WeakMap(), wrap = a => ((a % 360) + 360) % 360;
function made(tab) {
  let q = MEMO.get(tab); if (q) return q; const by = new Map(); for (const r of tab) by.set(+wrap(+r[0]).toFixed(9), +r[1]); // 0 and 360 are one and the same place
  const X = [...by.keys()].sort((a, b) => a - b), Y = X.map(x => by.get(x)), n = X.length, h = X.map((x, i) => (i < n - 1 ? X[i + 1] : X[0] + 360) - x), d = h.map((v, i) => (Y[(i + 1) % n] - Y[i]) / v);
  const g = X.map((_, i) => { const a = d[(i + n - 1) % n], b = d[i], p = h[(i + n - 1) % n], r = h[i]; if (n < 3 || a * b <= 0) return 0; const u = 2 * r + p, v = r + 2 * p; return (u + v) / (u / a + v / b); }); // slopes after Fritsch and Carlson
  q = { X, Y, h, g, n, lo: Math.min(...Y), hi: Math.max(...Y) }; MEMO.set(tab, q); return q;
}
export function lawAt(tab, deg) {
  const { X, Y, h, g, n } = made(tab); if (n < 2) return Y[0] || 0; const x = wrap(deg); let i = n - 1; if (x >= X[0]) { let a = 0, b = n - 1; while (a < b) { const c = (a + b + 1) >> 1; if (X[c] <= x) a = c; else b = c - 1; } i = a; }
  const t = (x - X[i] + (x < X[i] ? 360 : 0)) / h[i], j = (i + 1) % n, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h[i] * g[i] + (3 * t2 - 2 * t3) * Y[j] + (t3 - t2) * h[i] * g[j];
}
export const span = tab => { const q = made(tab); return [q.lo, q.hi]; };
// what was typed or pasted: one row a line, the angle and how far. k: a typed way in mm. Gives the rows, or throws with the line that cannot be read
export function readTab(text, k = 1) {
  const L = String(text).split(/\n/).map(s => s.trim()).filter(Boolean), T = []; L.forEach((s, i) => { let c = s.split(/[\t;]+|\s{1,}|,(?=\s)/).map(v => v.trim()).filter(Boolean); if (c.length === 1) c = s.split(','); if (c.length === 3 && /^\d+$/.test(c[0]) && +c[0] === i + 1) c.shift(); /* a numbered list */ const a = c.map(v => +v.replace(/[°]/g, '').replace(',', '.')); if (c.length < 2 || !a.slice(0, 2).every(isFinite)) { if (!T.length && !/\d/.test(s)) return; /* a heading */ throw new Error(`Row ${i + 1}, “${s.slice(0, 30)}”: two numbers are needed, the angle and how far`); } T.push([a[0], a[1] * k]); });
  if (new Set(T.map(r => wrap(r[0]).toFixed(6))).size < 2) throw new Error('It takes at least two rows with different angles'); if (T.length > 2000) throw new Error('2000 rows are the most'); return T;
}
const nf = v => String(+(+v).toFixed(6)); export const tabText = (tab, k = 1) => tab.map(r => `${nf(r[0])}  ${nf(r[1] / k)}`).join('\n');
// the curve of one round, with a mark where the wheel stands
export function tabSvg(tab, at, W = 300, H = 84) { const [lo, hi] = span(tab), s = hi - lo || 1, y = v => 6 + (H - 12) * (1 - (v - lo) / s), P = Array.from({ length: 181 }, (_, i) => `${(i * W / 180).toFixed(1)},${y(lawAt(tab, i * 2)).toFixed(1)}`).join(' '), x = wrap(at) / 360 * W; return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none" role="img" aria-label="The table as a curve over one round" style="display:block;background:var(--panel2);border:1px solid var(--line);border-radius:4px"><path d="M${W / 4} 0V${H}M${W / 2} 0V${H}M${3 * W / 4} 0V${H}" stroke="var(--line)" fill="none" vector-effect="non-scaling-stroke"/><polyline points="${P}" fill="none" stroke="var(--acc)" stroke-width="2" vector-effect="non-scaling-stroke"/><path d="M${x.toFixed(1)} 0V${H}" stroke="var(--cut)" stroke-width="1.5" fill="none" vector-effect="non-scaling-stroke"/></svg>`; }
