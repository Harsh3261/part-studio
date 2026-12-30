// Several motors on one timeline: when every bar starts, what every motor stands at at any moment and how fast it goes, and the numbers that come out of the places on the way.
// A row is one mate that is moved. Its bars: { id, t start, d how long, from (left out: from where it is), to, or rpm for one that keeps turning; how: 'steady', else a soft start and stop; up: seconds to get up to speed; after: the bar it waits for, gap: seconds after that }
// Between two bars, and after the last one, a motor holds its place. A bar that starts while the one before it still runs takes over from where that has got to
const soft = x => x * x * x * (10 - 15 * x + 6 * x * x), soft1 = x => 30 * x * x * (1 - x) * (1 - x), soft2 = x => 60 * x * (1 - 3 * x + 2 * x * x);
const r9 = v => +v.toFixed(9), fin = (v, d) => isFinite(+v) && v !== null && v !== '' ? +v : d;
export const barsOf = T => (T?.rows || []).flatMap(r => r.bars.map(b => ({ r, b })));
// when each bar starts and ends. ring: bars that wait for each other
export function times(T) {
  const L = barsOf(T), by = new Map(L.map(q => [q.b.id, q.b])), at = new Map(), ring = new Set(), long = b => Math.max(0.01, fin(b.d, 1));
  const start = (b, path) => { if (at.has(b.id)) return at.get(b.id).a; const w = b.after != null && by.get(b.after); let a; if (w && !path.includes(w.id)) { const s = start(w, [...path, b.id]); a = s + long(w) + fin(b.gap, 0); } else { if (w) ring.add(b.id); a = fin(b.t, 0); } a = r9(Math.max(0, a)); at.set(b.id, { a, e: r9(a + long(b)) }); return a; };
  for (const { b } of L) start(b, [b.id]); return { at, ring };
}
// would this bar wait for itself, by way of others?
export const waits = (T, b, on) => { const by = new Map(barsOf(T).map(q => [q.b.id, q.b])); for (let k = on, n = 0; k != null && n < 1000; n++) { if (k === b.id) return true; k = by.get(k)?.after; } return false; };
// one bar from its start a on, x seconds in: place, speed, acceleration
function law(b, v0, per) {
  const d = Math.max(0.01, fin(b.d, 1)), even = b.how === 'steady'; if (b.rpm != null) { const w = fin(b.rpm, 0) / 60 * per, r = even ? 0 : Math.min(d / 2, Math.max(0, fin(b.up, 0.5))), up = x => { const z = x / r; return [r * (z * z * z - z ** 4 / 2), 3 * z * z - 2 * z * z * z, (6 * z - 6 * z * z) / r]; }, all = w * (d - r);
    return { d, end: v0 + all, cuts: r ? [r, d - r] : [], at: x => { if (r && x < r) { const [p, q, s] = up(x); return [v0 + w * p, w * q, w * s]; } if (r && x > d - r) { const [p, q, s] = up(d - x); return [v0 + all - w * p, w * q, -w * s]; } return [v0 + w * (x - r / 2), w, 0]; } }; }
  const D = fin(b.to, v0) - v0; return { d, end: v0 + D, cuts: [], at: x => { const z = x / d; return even ? [v0 + D * z, D / d, 0] : [v0 + D * soft(z), D / d * soft1(z), D / d / d * soft2(z)]; } };
}
// The whole timeline. info(mate id) → { v0: where it stands, per: how far one turn takes it, lo, hi: how far it may go, name, u: value in words } or nothing when that mate is not there any more
export function plan(T, info) {
  const { at, ring } = times(T), rows = [], told = [], cuts = new Set([0]); let end = 0;
  for (const r of T?.rows || []) { const I = info(r.m); if (!I) { told.push({ row: r.id, gone: true }); continue; } if (!r.bars.length) continue;
    const L = r.bars.map(b => ({ b, ...at.get(b.id) })).sort((p, q) => p.a - q.a || p.e - q.e), S = []; let v = I.v0;
    L.forEach((q, i) => { const p = S[i - 1]; if (p && q.a < p.b - 1e-9) { p.b = q.a; p.short = true; v = q.a > p.a ? p.f.at(q.a - p.a)[0] : p.v; told.push({ row: r.id, bar: p.q.b.id, t: q.a, short: true }); } const from = q.b.from == null || q.b.from === '' ? v : +q.b.from; if (i ? Math.abs(from - v) > 1e-6 : Math.abs(from - I.v0) > 1e-6) told.push({ row: r.id, bar: q.b.id, t: i ? q.a : 0, jump: [v, from] }); const f = law(q.b, from, I.per || 0); S.push({ q, a: q.a, b: r9(q.a + f.d), v: from, f }); v = f.end; for (const c of [q.a, q.a + f.d, ...f.cuts.map(x => q.a + x)]) cuts.add(r9(c)); });
    // side -1: just before t, which matters where one bar ends and another begins
    const value = (t, side = 1) => { let s = null; for (const q of S) if (side < 0 ? q.a < t - 1e-9 : q.a <= t + 1e-9) s = q; if (!s) return [S[0].v, 0, 0]; const x = t - s.a, l = s.b - s.a; if (side < 0 ? x > l + 1e-9 : x >= l - 1e-9) { const e = s.f.at(l); return [s.short ? e[0] : s.f.end, 0, 0]; } return s.f.at(Math.max(0, Math.min(l, x))); };
    rows.push({ r, m: r.m, I, S, at: value }); end = Math.max(end, ...S.map(s => s.b));
  }
  const len = T?.len > 0 ? +T.len : end; for (const c of [...cuts]) if (c > len) cuts.delete(c); if (len > 0) cuts.add(r9(len)); return { rows, len, end, at, ring, told, cuts: [...cuts].sort((a, b) => a - b), values: (t, side) => new Map(rows.map(q => [q.m, q.at(t, side)[0]])) };
}
// where a motor would be driven past what its mate allows: the first moment, and how far it would go
export function past(p) { let out = null; for (const q of p.rows) { const { lo, hi, ring } = q.I; if (ring || lo == null) continue; const over = v => v < lo - 1e-6 || v > hi + 1e-6; if (over(q.at(0)[0])) { if (!out || out.t > 0) out = { t: 0, q, v: q.at(0)[0] }; continue; } for (const s of q.S) { if (s.a > p.len) break; const e = Math.min(s.b, p.len) - s.a; if (over(s.v)) { if (!out || s.a < out.t) out = { t: s.a, q, v: s.v }; break; } if (!over(s.f.at(e)[0])) continue; let a = 0, b = e; for (let i = 0; i < 50; i++) { const c = (a + b) / 2; over(s.f.at(c)[0]) ? b = c : a = c; } if (!out || s.a + b < out.t) out = { t: s.a + b, q, v: s.f.at(e)[0] }; break; } } return out; }
// the moments that are worked out: even steps between the places where something begins, ends or changes, so that no speed is taken across a jump. more: further moments to break at
export function moments(p, more = [], rate = 60, most = 1800) {
  const C = [...new Set([...p.cuts, ...more.map(r9)].filter(t => t >= 0 && t <= p.len))].sort((a, b) => a - b).filter((t, i, A) => !i || t - A[i - 1] > 1e-6), dt = Math.max(1 / rate, p.len / most), T = [0], parts = []; for (let i = 1; i < C.length; i++) { const a = C[i - 1], b = C[i], n = Math.max(6, Math.ceil((b - a) / dt - 1e-9)), from = T.length - 1; for (let k = 1; k <= n; k++) T.push(k === n ? b : a + (b - a) * k / n); parts.push({ from, n, h: (b - a) / n }); } return { T, parts };
}
// first and second slope at place k of n + 1 even places, h apart: of the fourth order, so a soft start and stop comes out right
const D1 = [[-25, 48, -36, 16, -3], [-3, -10, 18, -6, 1]], D2 = [[45, -154, 214, -156, 61, -10], [10, -15, -4, 14, -6, 1]];
export function slopes(f, k, n, h) { let a = 0, b = 0; if (k >= 2 && k <= n - 2) { const p = f(k - 2), q = f(k - 1), r = f(k), s = f(k + 1), t = f(k + 2); return [(p - 8 * q + 8 * s - t) / 12 / h, (-p + 16 * q - 30 * r + 16 * s - t) / 12 / h / h]; } const back = k > n - 2, j = back ? n - k : k, g = i => f(back ? n - i : i); D1[j].forEach((c, i) => { a += c * g(i); }); D2[j].forEach((c, i) => { b += c * g(i); }); return [(back ? -a : a) / 12 / h, b / 12 / h / h]; }
// place, speed, acceleration and turning speed of a point along the way. X[k]: its place at moment k, W(k, j): the turn of its part from moment k to moment j, as a vector. All in mm, s and rad
export function track(parts, T, X, W) {
  const o = { t: [], k: [], x: [], y: [], z: [], v: [], a: [], w: [] }; for (const q of parts) for (let i = 0; i <= q.n; i++) { const k = q.from + i, S = [0, 1, 2].map(c => slopes(j => X[q.from + j][c], i, q.n, q.h)); o.t.push(T[k]); o.k.push(k); o.x.push(X[k][0]); o.y.push(X[k][1]); o.z.push(X[k][2]); o.v.push(Math.hypot(...S.map(s => s[0]))); o.a.push(Math.hypot(...S.map(s => s[1]))); if (W) { const w = new Map(), at = (j, c) => { let r = w.get(j); if (!r) w.set(j, r = j === i ? [0, 0, 0] : W(k, q.from + j)); return r[c]; }; o.w.push(Math.hypot(...[0, 1, 2].map(c => slopes(j => at(j, c), i, q.n, q.h)[0]))); } } return o;
}
// Which parts run into each other, and when. F[k][i]: where body i is at moment k; P[i]: { T: tree of its skin, box, top, name }. Those that touch where it all starts are left out and counted. find(k, i, j): how far between moments k - 1 and k the two first meet, or part
export async function clashes(F, P, T, meets, each, tol = 0.12) {
  const n = P.length, same = new Map(), on = new Map(), out = [], was = new Map(), wide = (q, b) => { const e = [0, 1, 2].map(i => (b[1][i] - b[0][i]) / 2), c = [0, 1, 2].map(i => (b[1][i] + b[0][i]) / 2), lo = [], hi = []; for (let i = 0; i < 3; i++) { const m = q.R[3 * i] * c[0] + q.R[3 * i + 1] * c[1] + q.R[3 * i + 2] * c[2] + q.t[i], r = Math.abs(q.R[3 * i]) * e[0] + Math.abs(q.R[3 * i + 1]) * e[1] + Math.abs(q.R[3 * i + 2]) * e[2]; lo.push(m - r); hi.push(m + r); } return [lo, hi]; };
  const rel = (a, b) => { const R = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R.push(a.R[i] * b.R[j] + a.R[3 + i] * b.R[3 + j] + a.R[6 + i] * b.R[6 + j]); const d = [0, 1, 2].map(i => b.t[i] - a.t[i]); return { R, t: [0, 1, 2].map(i => a.R[i] * d[0] + a.R[3 + i] * d[1] + a.R[6 + i] * d[2]) }; }, touch = (f, a, b) => { const q = rel(f[a], f[b]); return meets(P[a].T, P[b].T, q.R, q.t, tol); };
  for (let k = 0; k < F.length; k++) {
    const W = F[k].map((q, i) => wide(q, P[i].box)), ord = W.map((_, i) => i).sort((a, b) => W[a][0][0] - W[b][0][0]), now = new Set(), live = []; // along X, only those that reach over each other are looked at
    for (const i of ord) { const A = W[i]; for (let z = live.length - 1; z >= 0; z--) { const j = live[z], B = W[j]; if (B[1][0] < A[0][0]) { live.splice(z, 1); continue; } if (P[i].top === P[j].top || A[0][1] > B[1][1] || B[0][1] > A[1][1] || A[0][2] > B[1][2] || B[0][2] > A[1][2]) continue; const a = Math.min(i, j), b = Math.max(i, j), key = a * n + b; if (same.has(key)) continue; const q = rel(F[k][a], F[k][b]), id = [...q.R, ...q.t].map(v => v.toFixed(4)).join(), old = was.get(key), m = old?.id === id ? old.m : meets(P[a].T, P[b].T, q.R, q.t, tol); if (old?.id !== id) was.set(key, { id, m }); if (!m) continue; if (!k) { same.set(key, [a, b]); continue; } now.add(key); if (!on.has(key)) { const h = { a: P[a], b: P[b], i: a, j: b, from: T[k], to: null, k }; on.set(key, h); out.push(h); } } live.push(i); }
    for (const [key, h] of on) if (!now.has(key)) { h.to = T[k]; h.e = k; on.delete(key); } if (each && await each(k / (F.length - 1 || 1)) === false) return null;
  }
  for (const h of on.values()) { h.to = T[F.length - 1]; h.on = true; } return { list: out, touching: [...same.values()], touch };
}
