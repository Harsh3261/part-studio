// A path that a point can run along: straight lines, arcs, and any other curve as a row of places at even steps. Everything goes by the length along it.
// segs: { a, b } a straight line | { c, u, v, r, w } an arc: c + r (u cos t + v sin t), t from 0 to w | { P: [[x, y, z, tx, ty, tz], …], h } places with their directions, h of length apart. In mm, each one starts where the one before it ends
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => mul(a, 1 / (len(a) || 1));
const kind = g => g.P ? 's' : g.c ? 'c' : 'l', long = g => g.P ? g.h * (g.P.length - 1) : g.c ? g.r * g.w : len(sub(g.b, g.a));
// where one piece is at x of its length, and which way it goes there
function on(g, x) {
  if (g.c) { const t = x / g.r, C = Math.cos(t), S = Math.sin(t); return { p: add(g.c, add(mul(g.u, g.r * C), mul(g.v, g.r * S))), t: add(mul(g.u, -S), mul(g.v, C)) }; } if (!g.P) { const t = unit(sub(g.b, g.a)); return { p: add(g.a, mul(t, x)), t }; }
  const n = g.P.length - 1, i = Math.max(0, Math.min(n - 1, Math.floor(x / g.h))), z = x / g.h - i, A = g.P[i], B = g.P[i + 1], h = g.h, p = [], t = [], z2 = z * z, z3 = z2 * z;
  for (let k = 0; k < 3; k++) { p.push(A[k] * (2 * z3 - 3 * z2 + 1) + A[k + 3] * h * (z3 - 2 * z2 + z) + B[k] * (3 * z2 - 2 * z3) + B[k + 3] * h * (z3 - z2)); t.push(((A[k] - B[k]) * (6 * z2 - 6 * z) + A[k + 3] * h * (3 * z2 - 4 * z + 1) + B[k + 3] * h * (3 * z2 - 2 * z)) / h); } return { p, t: unit(t) };
}
// the place on one piece that is nearest to p, as a length along it
function nearOn(g, p, l) {
  if (g.c) { const d = sub(p, g.c); let t = Math.atan2(dot(d, g.v), dot(d, g.u)); if (t < 0) t += 2 * Math.PI; if (t <= g.w) return t * g.r; return t - g.w < 2 * Math.PI - t ? l : 0; } if (!g.P) return Math.max(0, Math.min(l, dot(sub(p, g.a), unit(sub(g.b, g.a)))));
  let k = 0, b = Infinity; g.P.forEach((q, i) => { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (d < b) { b = d; k = i; } }); const f = x => { const q = on(g, x); return dot(sub(q.p, p), q.t); }; let lo = Math.max(0, (k - 1) * g.h), hi = Math.min(l, (k + 1) * g.h), a = f(lo), c = f(hi); if (a >= 0) return lo; if (c <= 0) return hi;
  for (let i = 0; i < 60 && hi - lo > 1e-13 * (1 + l); i++) { let m = (a * hi - c * lo) / (a - c); if (i % 3 === 2 || !(m > lo && m < hi)) m = (lo + hi) / 2; const v = f(m); if (v === 0) return m; if (v < 0) { lo = m; a = v; } else { hi = m; c = v; } } return (lo + hi) / 2;
}
// the least turn that takes direction a to b, laid on v
const carry = (a, b, v) => { const w = cross(a, b), c = dot(a, b); if (c < -0.999999) return v; const k = cross(w, v); return add(add(v, k), mul(cross(w, k), 1 / (1 + c))); };
export function pathFrom(segs) {
  const S = []; let L = 0; for (const g of segs) { const l = long(g); if (l > 1e-9) { S.push({ g, s: L, l }); L += l; } } if (!S.length) return null; const first = on(S[0].g, 0), z = S[S.length - 1], last = on(z.g, z.l), closed = len(sub(first.p, last.p)) < 1e-4, corners = []; S.forEach((q, i) => { const p = i ? S[i - 1] : closed ? z : null; if (p && dot(on(p.g, p.l).t, on(q.g, 0).t) < 0.9999) corners.push(q.s); });
  const wrap = s => closed ? (s % L + L) % L : Math.max(0, Math.min(L, s)), find = s => { let a = 0, b = S.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (S[m].s <= s) a = m; else b = m - 1; } return S[a]; }, at = s => { s = wrap(s); const q = find(s); return on(q.g, Math.min(q.l, s - q.s)); };
  const near = p => { let b = Infinity, s = 0; for (const q of S) { const x = nearOn(q.g, p, q.l), d = len(sub(on(q.g, x).p, p)); if (d < b - 1e-12) { b = d; s = q.s + x; } } return s; };
  // a flat path keeps the direction square to it. One in space takes its axes along with the least turning; on a ring what is left over is spread along the whole way
  let flat = null, bent = false; { const D = []; for (const q of S) { const n = kind(q.g) === 'l' ? 1 : 8; for (let i = 0; i <= n; i++) D.push(on(q.g, q.l * i / n)); } let a = null; for (const q of D) { const w = cross(D[0].t, q.t); if (len(w) > 1e-6 && (!a || len(w) > len(a))) a = w; } if (a) { a = unit(a); if (D.every(q => Math.abs(dot(q.t, a)) < 1e-6 && Math.abs(dot(sub(q.p, D[0].p), a)) < 1e-4)) flat = a; else bent = true; } else flat = unit(cross(D[0].t, Math.abs(D[0].t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])); }
  let K = null, over = 0; const walk = () => { K = []; let t = first.t, n = unit(cross(Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], t)); const n0 = n; for (const q of S) { const m = kind(q.g) === 'l' ? 1 : Math.max(8, Math.min(400, q.g.P ? q.g.P.length : Math.ceil(q.g.w * 40))); for (let i = 0; i <= m; i++) { const o = on(q.g, q.l * i / m); n = unit(carry(t, o.t, n)); t = o.t; K.push([q.s + q.l * i / m, t, n]); } } if (closed) { n = unit(carry(t, first.t, n)); over = Math.atan2(dot(cross(n0, n), first.t), dot(n0, n)); } };
  // the axes at s as a turn by rows: along the path, across it, and up
  const frame = s => { s = wrap(s); const t = at(s).t; let n; if (flat) n = cross(flat, t); else { if (!K) walk(); let a = 0, b = K.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (K[m][0] <= s) a = m; else b = m - 1; } n = unit(carry(K[a][1], t, K[a][2])); if (over) { const w = -over * s / L; n = add(mul(n, Math.cos(w)), mul(cross(t, n), Math.sin(w))); } } const b = flat || cross(t, n); return [t[0], n[0], b[0], t[1], n[1], b[1], t[2], n[2], b[2]]; };
  return { L, closed, corners, bent, joints: S.map(q => q.s).concat(L), at, near, frame, wrap, line(step = 0.05) { const o = []; for (const q of S) { const n = kind(q.g) === 'l' ? 1 : Math.max(8, Math.min(200, Math.ceil(q.g.P ? q.g.P.length : q.g.w / 0.1))); for (let i = 0; i < n; i++) o.push(...on(q.g, q.l * i / n).p, ...on(q.g, q.l * (i + 1) / n).p); } return Float32Array.from(o); } };
}
const held = new WeakMap();
// the path a mate holds on to, worked out once for as long as it stays the same
export const pathFor = r => { if (!r?.segs?.length) return null; let g = held.get(r.segs); if (!g) held.set(r.segs, g = pathFrom(r.segs)); return g; };
