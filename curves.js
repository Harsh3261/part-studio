// 2D curve helpers shared by the sketcher and both geometry engines.
// Arc from a to b with bulge = tan(sweep / 4); positive turns left. Returns middle point, centre, radius and points along it.
export function bulgeArc(a, b, k, step = Math.PI / 36) {
  const dx = b[0] - a[0], dy = b[1] - a[1], c = Math.hypot(dx, dy), sw = 4 * Math.atan(k), r = c / 2 / Math.sin(Math.abs(sw) / 2), h = c / 2 / Math.tan(sw / 2);
  const cx = (a[0] + b[0]) / 2 - dy / c * h, cy = (a[1] + b[1]) / 2 + dx / c * h, a0 = Math.atan2(a[1] - cy, a[0] - cx), n = Math.max(2, Math.ceil(Math.abs(sw) / step)), at = t => [cx + r * Math.cos(a0 + sw * t), cy + r * Math.sin(a0 + sw * t)];
  return { m: at(0.5), c: [cx, cy], r, sweep: sw, pts: Array.from({ length: n + 1 }, (_, i) => i === 0 ? [a[0], a[1]] : i === n ? [b[0], b[1]] : at(i / n)) };
}
// bulge of the arc from a to b that passes through m
export function bulgeThrough(a, m, b) { const u = [a[0] - m[0], a[1] - m[1]], v = [b[0] - m[0], b[1] - m[1]], cr = u[0] * v[1] - u[1] * v[0], dt = u[0] * v[0] + u[1] * v[1], ang = Math.atan2(Math.abs(cr), dt), sw = 2 * (Math.PI - ang); if (sw < 1e-4) return 0; return -Math.sign(cr) * Math.tan(sw / 4); }
// Closed smooth curve through the points (periodic cubic, spaced by chord length) as Bezier pieces, so the sketcher and the engine draw exactly the same curve.
export function splineBez(pts) {
  const P = pts.map(p => [p[0], p[1]]), n = P.length, h = P.map((p, i) => Math.hypot(P[(i + 1) % n][0] - p[0], P[(i + 1) % n][1] - p[1]) || 1e-9);
  const M = [0, 1].map(k => { const A = Array.from({ length: n }, () => new Float64Array(n + 1)); for (let i = 0; i < n; i++) { const a = (i - 1 + n) % n, b = (i + 1) % n; A[i][a] += h[a]; A[i][i] += 2 * (h[a] + h[i]); A[i][b] += h[i]; A[i][n] = 6 * ((P[b][k] - P[i][k]) / h[i] - (P[i][k] - P[a][k]) / h[a]); }
    for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; if (f) for (let j = c; j <= n; j++) A[r][j] -= f * A[c][j]; } } return A.map((r, i) => r[n] / r[i]); });
  return P.map((a, i) => { const j = (i + 1) % n, b = P[j], H = h[i], d0 = [0, 1].map(k => (b[k] - a[k]) / H - H * (2 * M[k][i] + M[k][j]) / 6), d1 = [0, 1].map(k => (b[k] - a[k]) / H + H * (M[k][i] + 2 * M[k][j]) / 6); return [a, [a[0] + d0[0] * H / 3, a[1] + d0[1] * H / 3], [b[0] - d1[0] * H / 3, b[1] - d1[1] * H / 3], b]; });
}
// The same for a curve that ends: straight run-out at both ends (natural spline), or leaving along a given direction: t0 at the start, t1 at the end. A third number says how strongly it holds on to that direction, 1 when it is left out
export function splineOpen(pts, t0, t1) {
  const P = pts.map(p => [p[0], p[1]]), n = P.length; if (n < 2) return []; const h = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1]) || 1e-9), u = t => { const l = (Math.hypot(t[0], t[1]) || 1) / (t[2] > 0 ? t[2] : 1); return [t[0] / l, t[1] / l]; }, T0 = t0 && u(t0), T1 = t1 && u(t1);
  const M = [0, 1].map(k => { const a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n); b[0] = b[n - 1] = 1; if (T0) { b[0] = 2 * h[0]; c[0] = h[0]; d[0] = 6 * ((P[1][k] - P[0][k]) / h[0] - T0[k]); } if (T1) { a[n - 1] = h[n - 2]; b[n - 1] = 2 * h[n - 2]; d[n - 1] = 6 * (T1[k] - (P[n - 1][k] - P[n - 2][k]) / h[n - 2]); } for (let i = 1; i < n - 1; i++) { a[i] = h[i - 1]; b[i] = 2 * (h[i - 1] + h[i]); c[i] = h[i]; d[i] = 6 * ((P[i + 1][k] - P[i][k]) / h[i] - (P[i][k] - P[i - 1][k]) / h[i - 1]); } for (let i = 1; i < n; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; } const m = new Array(n); m[n - 1] = d[n - 1] / b[n - 1]; for (let i = n - 2; i >= 0; i--) m[i] = (d[i] - c[i] * m[i + 1]) / b[i]; return m; });
  return P.slice(0, -1).map((a, i) => { const b = P[i + 1], H = h[i], d0 = [0, 1].map(k => (b[k] - a[k]) / H - H * (2 * M[k][i] + M[k][i + 1]) / 6), d1 = [0, 1].map(k => (b[k] - a[k]) / H + H * (M[k][i] + 2 * M[k][i + 1]) / 6); return [a, [a[0] + d0[0] * H / 3, a[1] + d0[1] * H / 3], [b[0] - d1[0] * H / 3, b[1] - d1[1] * H / 3], b]; });
}
const bezAt = ([a, b, c, d], t) => { const u = 1 - t; return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); };
export const bezDir = ([a, b, c, d], t) => { const u = 1 - t; return [0, 1].map(k => 3 * u * u * (b[k] - a[k]) + 6 * u * t * (c[k] - b[k]) + 3 * t * t * (d[k] - c[k])); };
export const bezPt = bezAt;
// points along a spline entity, closed or open
export const splinePts = (e, per = 12) => e.open || e.ctl ? (B => [...B.flatMap(z => Array.from({ length: per }, (_, s) => bezAt(z, s / per))), ...(e.open && B.length ? [B[B.length - 1][3]] : [])])(bezOf(e)) : splineSample(e.pts, per);
// a curve that is pulled by its points instead of running through them (e.ctl): a cubic B-spline, taken apart into Bezier pieces. An open one starts and ends in its outer points
export function pulled(pts, open) {
  const P = pts.map(p => [p[0], p[1]]), n = P.length, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (n < 2) return []; if (!open && n > 2) return P.map((_, i) => { const [a, b, c, d] = [0, 1, 2, 3].map(j => P[(i + j) % n]), s = mix(b, c, 1 / 3), t = mix(b, c, 2 / 3); return [mix(mix(a, b, 2 / 3), s, 0.5), s, t, mix(t, mix(c, d, 1 / 3), 0.5)]; });
  if (n === 2) return [[P[0], mix(P[0], P[1], 1 / 3), mix(P[0], P[1], 2 / 3), P[1]]]; if (n === 3) return [[P[0], mix(P[0], P[1], 2 / 3), mix(P[2], P[1], 2 / 3), P[2]]];
  const m = n - 3, K = i => Math.max(0, Math.min(m, i - 3)), at = (i, U) => { let D = [0, 1, 2, 3].map(j => P[i + j]); for (let r = 1; r < 4; r++) D = D.slice(1).map((_, j) => { const a = K(i + j + r), b = K(i + j + 4); return mix(D[j], D[j + 1], (U[r - 1] - a) / (b - a)); }); return D[0]; };
  return Array.from({ length: m }, (_, i) => [[i, i, i], [i, i, i + 1], [i, i + 1, i + 1], [i + 1, i + 1, i + 1]].map(U => at(i, U)));
}
export function splineSample(pts, per = 12) { if (pts.length < 3) return pts.map(p => [p[0], p[1]]); return splineBez(pts).flatMap(([a, b, c, d]) => Array.from({ length: per }, (_, s) => { const t = s / per, u = 1 - t; return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); })); }
// how far back along its sides the round of corner i may reach: up to the middle of a side, and further where the corner at the other end of that side leaves the room
export function roundRoom(P, i, shut = true) {
  const n = P.length, at = k => P[(k + n) % n], back = k => { k = (k + n) % n; const B = at(k), r = +B[2] || 0; if (!(r > 0) || B[3] || at(k - 1)[3] || (!shut && (!k || k === n - 1))) return 0; const a = at(k - 1), b = at(k + 1), u = [a[0] - B[0], a[1] - B[1]], v = [b[0] - B[0], b[1] - B[1]], w = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v)))); return w < 1e-3 || Math.PI - w < 1e-3 ? 0 : r / Math.tan(w / 2); };
  return Math.min(...[i - 1, i + 1].map(k => { const l = Math.hypot(at(k)[0] - at(i)[0], at(k)[1] - at(i)[1]); return Math.max(l / 2, l - back(k)); }));
}
// corner radii between two straight sides become real arcs, so outlines that also hold arcs keep their fillets
export function expandFillets(pts) {
  if (!pts.some(p => p[2] > 0)) return pts; const n = pts.length, out = [];
  pts.forEach((B, i) => {
    const A = pts[(i - 1 + n) % n], C = pts[(i + 1) % n], r = +B[2] || 0; if (!(r > 0) || A[3] || B[3]) { out.push([B[0], B[1], 0, B[3] || 0]); if (r > 0) out.bad = true; return; }
    const ux = A[0] - B[0], uy = A[1] - B[1], vx = C[0] - B[0], vy = C[1] - B[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy), an = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / lu / lv))); if (an < 1e-3 || Math.PI - an < 1e-3) { out.push([B[0], B[1], 0, 0]); return; }
    const t = Math.min(r / Math.tan(an / 2), roundRoom(pts, i)), s = Math.sign(-ux * vy + uy * vx) || 1; out.push([B[0] + ux / lu * t, B[1] + uy / lu * t, 0, s * Math.tan((Math.PI - an) / 4)], [B[0] + vx / lv * t, B[1] + vy / lv * t, 0, 0]);
  }); return out;
}
// ---------- trimming: outlines cut into pieces where they cross ----------
const P2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const arcOf = s => s.k ? bulgeArc(s.a, s.b, s.k) : null;
const tOn = (s, g, p) => { if (!g) { const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1]; return ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / (dx * dx + dy * dy); } let d = Math.atan2(p[1] - g.c[1], p[0] - g.c[0]) - Math.atan2(s.a[1] - g.c[1], s.a[0] - g.c[0]); const T = 2 * Math.PI; if (g.sweep > 0) { d = ((d % T) + T) % T; if (T - d < 1e-9) d = 0; } else { d = -(((-d % T) + T) % T); if (T + d < 1e-9) d = 0; } return d / g.sweep; };
function meet(s, u) { // where two pieces cross
  const g = arcOf(s), h = arcOf(u), out = [];
  if (!g && !h) { const a = s.b[0] - s.a[0], b = s.b[1] - s.a[1], c = u.b[0] - u.a[0], d = u.b[1] - u.a[1], D = a * d - b * c; if (Math.abs(D) < 1e-12) return [s.a, s.b, u.a, u.b].filter(p => [[s, g], [u, h]].every(([q]) => { const t = tOn(q, null, p), x = q.a[0] + t * (q.b[0] - q.a[0]), y = q.a[1] + t * (q.b[1] - q.a[1]); return t > -1e-9 && t < 1 + 1e-9 && P2([x, y], p) < 1e-6; })); const t = ((u.a[0] - s.a[0]) * d - (u.a[1] - s.a[1]) * c) / D; out.push([s.a[0] + a * t, s.a[1] + b * t]); }
  else if (g && h) { const D = P2(g.c, h.c); if (D < 1e-9 || D > g.r + h.r + 1e-9 || D < Math.abs(g.r - h.r) - 1e-9) return []; const x = (D * D + g.r * g.r - h.r * h.r) / 2 / D, y = Math.sqrt(Math.max(0, g.r * g.r - x * x)), e = [(h.c[0] - g.c[0]) / D, (h.c[1] - g.c[1]) / D]; for (const q of y > 1e-9 ? [y, -y] : [0]) out.push([g.c[0] + e[0] * x - e[1] * q, g.c[1] + e[1] * x + e[0] * q]); }
  else { const [l, c] = g ? [u, g] : [s, h], dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, m = (c.c[0] - l.a[0]) * ux + (c.c[1] - l.a[1]) * uy, q = Math.abs((c.c[0] - l.a[0]) * uy - (c.c[1] - l.a[1]) * ux); if (q > c.r + 1e-9) return []; const z = Math.sqrt(Math.max(0, c.r * c.r - q * q)); for (const t of z > 1e-9 ? [m - z, m + z] : [m]) out.push([l.a[0] + ux * t, l.a[1] + uy * t]); }
  return out.filter(p => { const a = tOn(s, g, p), b = tOn(u, h, p); return a > -1e-9 && a < 1 + 1e-9 && b > -1e-9 && b < 1 + 1e-9; });
}
// the same for an open line: its ends stay as they are
export const expandOpen = pts => { if (!pts.some(p => p[2] > 0)) return pts; const q = pts.map((p, i) => i && i < pts.length - 1 ? p : [p[0], p[1], 0, ...(i ? [] : p.slice(3, 4))]), L = expandFillets([...q, [q[0][0], q[0][1] + 1e6, 0]]); const out = L.slice(0, -1).map(p => [...p]); out[out.length - 1].length = 3; if (L.bad) out.bad = true; return out; };
const segsOf = e => { if (e.t === 'circle') { const [x, y] = e.c, r = e.d / 2; return [{ a: [x + r, y], b: [x - r, y], k: 1 }, { a: [x - r, y], b: [x + r, y], k: 1 }]; } const p = expandFillets(e.pts); return p.map((a, i) => ({ a: [a[0], a[1]], b: p[(i + 1) % p.length].slice(0, 2), k: a[3] || 0 })).filter(s => P2(s.a, s.b) > 1e-7); };
// {pieces, used}: used are the indexes of the outlines that cross another one
export function trimPieces(ents) {
  const S = ents.map((e, i) => e.t === 'spline' ? [] : segsOf(e).map(s => ({ ...s, i }))), used = new Set(), cuts = new Map(); const all = S.flat();
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { if (all[i].i === all[j].i) continue; const M = meet(all[i], all[j]); if (!M.length) continue; used.add(all[i].i); used.add(all[j].i); for (const s of [all[i], all[j]]) { if (!cuts.has(s)) cuts.set(s, []); cuts.get(s).push(...M); } }
  const pieces = []; for (const s of all) { if (!used.has(s.i)) continue; const g = arcOf(s), T = [0, 1, ...(cuts.get(s) || []).map(p => tOn(s, g, p))].map(t => Math.max(0, Math.min(1, t))).sort((a, b) => a - b).filter((t, i, A) => !i || t - A[i - 1] > 1e-7), at = t => t === 0 ? s.a : t === 1 ? s.b : g ? (w => [g.c[0] + g.r * Math.cos(w), g.c[1] + g.r * Math.sin(w)])(Math.atan2(s.a[1] - g.c[1], s.a[0] - g.c[0]) + g.sweep * t) : [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t]; for (let i = 1; i < T.length; i++) pieces.push({ a: at(T[i - 1]), b: at(T[i]), k: g ? Math.tan(g.sweep * (T[i] - T[i - 1]) / 4) : 0 }); }
  // two outlines lying on each other keep a single copy
  const seen = [], uniq = pieces.filter(p => { const m = p.k ? bulgeArc(p.a, p.b, p.k).m : [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2]; if (seen.some(q => P2(q.m, m) < 1e-5 && (P2(q.a, p.a) < 1e-5 && P2(q.b, p.b) < 1e-5 || P2(q.a, p.b) < 1e-5 && P2(q.b, p.a) < 1e-5))) return false; seen.push({ a: p.a, b: p.b, m }); return true; });
  return { pieces: uniq, used: [...used] };
}
const nk = p => Math.round(p[0] * 1e4) + ',' + Math.round(p[1] * 1e4);
const degrees = E => { const D = new Map(); for (const e of E) for (const p of [e.a, e.b]) D.set(nk(p), (D.get(nk(p)) || 0) + 1); return D; };
// drop loose ends left behind by a cut
export function pruneLoose(E) { for (;;) { const D = degrees(E), n = E.filter(e => D.get(nk(e.a)) > 1 && D.get(nk(e.b)) > 1); if (n.length === E.length) return n; E = n; } }
// pieces that belong together: parts of one line or one arc with nothing else meeting between them. Gives each piece the number of its group
export function trimRuns(E) {
  const D = degrees(E), G = E.map((e, i) => i), top = i => G[i] === i ? i : G[i] = top(G[i]), at = new Map(); E.forEach((e, i) => { for (const p of [e.a, e.b]) { const k = nk(p); if (!at.has(k)) at.set(k, []); at.get(k).push(i); } });
  for (const [k, L] of at) if (D.get(k) === 2 && L.length === 2) { const [s, u] = L.map(i => E[i]); let one; if (!s.k !== !u.k) one = false; else if (s.k) { const g = arcOf(s), h = arcOf(u); one = P2(g.c, h.c) < 1e-5 && Math.abs(g.r - h.r) < 1e-5; } else { const x = [s.b[0] - s.a[0], s.b[1] - s.a[1]], y = [u.b[0] - u.a[0], u.b[1] - u.a[1]]; one = Math.abs(x[0] * y[1] - x[1] * y[0]) < 1e-7 * Math.hypot(...x) * Math.hypot(...y); } if (one) G[top(L[0])] = top(L[1]); }
  return G.map((g, i) => top(i));
}
// closed outlines once every joint has exactly two pieces, else null
export function closeLoops(E) {
  if ([...degrees(E).values()].some(d => d !== 2)) return null; const L = [], left = E.slice();
  while (left.length) { const f = left.shift(), pts = [f]; let cur = f.b; while (nk(cur) !== nk(f.a)) { const i = left.findIndex(e => nk(e.a) === nk(cur) || nk(e.b) === nk(cur)); if (i < 0) return null; const [e] = left.splice(i, 1), s = nk(e.a) === nk(cur) ? e : { a: e.b, b: e.a, k: -e.k }; pts.push(s); cur = s.b; }
    // rejoin pieces of one line or one arc
    const same = (s, u) => { if (!s.k !== !u.k) return false; if (!s.k) { const x = [s.b[0] - s.a[0], s.b[1] - s.a[1]], y = [u.b[0] - u.a[0], u.b[1] - u.a[1]]; return Math.abs(x[0] * y[1] - x[1] * y[0]) < 1e-7 * Math.hypot(...x) * Math.hypot(...y) && x[0] * y[0] + x[1] * y[1] > 0; } const g = arcOf(s), h = arcOf(u); return Math.sign(s.k) === Math.sign(u.k) && P2(g.c, h.c) < 1e-5 && Math.abs(g.r - h.r) < 1e-5; };
    const join = (s, u) => ({ a: s.a, b: u.b, k: s.k ? Math.tan(Math.atan(s.k) + Math.atan(u.k)) : 0 }); let Q = [pts[0]]; for (const s of pts.slice(1)) { const l = Q[Q.length - 1]; if (same(l, s) && (!s.k || Math.atan(l.k) * Math.sign(s.k) + Math.atan(s.k) * Math.sign(s.k) < 1.5)) Q[Q.length - 1] = join(l, s); else Q.push(s); } while (Q.length > 2 && same(Q[Q.length - 1], Q[0]) && !(Q[0].k && Math.abs(Math.atan(Q[0].k) + Math.atan(Q[Q.length - 1].k)) >= 1.5)) { const s = Q.pop(); Q[0] = join(s, Q[0]); }
    if (Q.every(s => s.k) && Q.slice(1).every(s => same(Q[0], s))) { const g = arcOf(Q[0]); L.push({ t: 'circle', c: g.c.map(v => +v.toFixed(6)), d: +(2 * g.r).toFixed(6) }); } else L.push({ t: 'poly', pts: Q.map(s => [+s.a[0].toFixed(6), +s.a[1].toFixed(6), 0, ...(s.k ? [+s.k.toFixed(9)] : [])]) });
  } return L;
}
export const polyFlat = pts0 => { const pts = expandFillets(pts0); return pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.abs(p[3] || 0) > 1e-6 ? bulgeArc(p, q, p[3]).pts.slice(0, -1) : [[p[0], p[1]]]; }); };

const flatPts = pts => pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.abs(p[3] || 0) > 1e-6 ? bulgeArc(p, q, p[3]).pts.slice(0, -1) : [[p[0], p[1]]]; });
// parallel copy at distance d (outward when positive)
export function offsetEnt(e, d) {
  if (e.t === 'circle') { if (e.d + 2 * d <= 0) return null; return { ...e, c: [...e.c], d: +(e.d + 2 * d).toFixed(6) }; } const n = e.pts.length; let A = 0; flatPts(e.pts).forEach((p, i, F) => { const q = F[(i + 1) % F.length]; A += p[0] * q[1] - q[0] * p[1]; }); const o = A > 0 ? d : -d;
  const G = e.pts.map((p, i) => { const q = e.pts[(i + 1) % n]; if (Math.abs(p[3] || 0) > 1e-6) { const a = bulgeArc(p, q, p[3]); return { arc: a, r: a.r + (p[3] > 0 ? o : -o) }; } const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; return { u, p: [p[0] + u[1] * o, p[1] - u[0] * o] }; }); if (G.some(g => g.arc && g.r <= 1e-6)) return null;
  const P = e.pts.map((p, i) => { const a = G[(i - 1 + n) % n], b = G[i]; if (a.u && b.u) { const x = a.u[0] * b.u[1] - a.u[1] * b.u[0]; if (Math.abs(x) < 1e-9) return [b.p[0], b.p[1]]; const t = ((b.p[0] - a.p[0]) * b.u[1] - (b.p[1] - a.p[1]) * b.u[0]) / x; return [a.p[0] + a.u[0] * t, a.p[1] + a.u[1] * t]; }
    const end = g => g.arc ? [g.arc.c[0] + (p[0] - g.arc.c[0]) * g.r / g.arc.r, g.arc.c[1] + (p[1] - g.arc.c[1]) * g.r / g.arc.r] : [p[0] + g.u[1] * o, p[1] - g.u[0] * o], x = end(a), y = end(b); return Math.hypot(x[0] - y[0], x[1] - y[1]) < 1e-4 ? x : null; }); if (P.some(p => !p)) return null;
  for (let i = 0; i < n; i++) if (G[i].u && (P[(i + 1) % n][0] - P[i][0]) * G[i].u[0] + (P[(i + 1) % n][1] - P[i][1]) * G[i].u[1] <= 1e-9) return null;
  return { ...e, pts: P.map((q, i) => [+q[0].toFixed(6), +q[1].toFixed(6), e.pts[i][2] > 0 ? Math.max(0, +(e.pts[i][2] + (((G[(i - 1 + n) % n].u?.[0] ?? 0) * (G[i].u?.[1] ?? 0) - (G[(i - 1 + n) % n].u?.[1] ?? 0) * (G[i].u?.[0] ?? 0)) * o > 0 ? Math.abs(d) : -Math.abs(d))).toFixed(6)) : 0, ...(e.pts[i][3] ? [e.pts[i][3]] : [])]) };
}

// ---- outlines copied from a face stay linked to it: each copy remembers which outline it came from
const box2 = e => { const P = e.pts ? flatPts(e.pts) : [[e.c[0] - e.d / 2, e.c[1] - e.d / 2], [e.c[0] + e.d / 2, e.c[1] + e.d / 2]]; return [[0, 1].map(i => Math.min(...P.map(p => p[i]))), [0, 1].map(i => Math.max(...P.map(p => p[i])))]; };
const all2 = L => { const B = L.map(box2); return [[0, 1].map(i => Math.min(...B.map(b => b[0][i]))), [0, 1].map(i => Math.max(...B.map(b => b[1][i])))]; };
const inside = (b, B) => b[0][0] > B[0][0] - 1e-6 && b[0][1] > B[0][1] - 1e-6 && b[1][0] < B[1][0] + 1e-6 && b[1][1] < B[1][1] + 1e-6;
const depth = (l, L) => { const b = box2(l); return L.filter(q => q !== l && inside(b, box2(q))).length; };
const geo = e => JSON.parse(JSON.stringify(e.pts ? { t: e.t, pts: e.pts, ...(e.open ? { open: true } : {}), ...(e.ctl ? { ctl: e.ctl } : {}), ...(e.t0 ? { t0: e.t0 } : {}), ...(e.t1 ? { t1: e.t1 } : {}), ...(e.ell ? { ell: e.ell } : {}) } : { t: e.t, c: e.c, d: e.d }));
export const linkTo = (loop, L, off = 0) => { const e = off ? offsetEnt(geo(loop), off) : geo(loop); return e && { ...e, link: { eb: box2(loop), bb: all2(L), dep: L.length > 400 ? 0 : depth(loop, L), off, g: geo(e) } }; };
// something seen on the sketch plane (e, one of L) as a shape of the sketch that follows it. how: e an edge of the part, s its outline, x where it is cut, k a shape of another sketch
export function linkFrom(e, L, how = 'e') { const bare = ({ tr, up, nb, sk, key, of, ...q }) => { void tr; void up; void nb; void sk; void key; void of; return q; }, g = bare(e); if (e.nb) return JSON.parse(JSON.stringify(g)); /* an edge of a neighbour is copied as it is now */ const k = linkTo(g, how === 'k' || e.sk ? [g] : L.filter(q => !q.nb && !q.sk).map(q => q === e ? g : bare(q))); return JSON.parse(JSON.stringify({ ...k, ...(g.open ? { open: true } : {}), ...(how === 'k' && g.con ? { con: true } : {}), ...(g.inf ? { inf: true } : {}), link: { ...k.link, pr: { e: 1, s: 2, x: 3, k: 4, p: 5 }[how], ...(e.sk ? { sk: e.sk, key: e.key } : {}), ...(e.up ? { up: 1 } : {}) } })); }
// still exactly as it was copied? Once edited by hand it stands on its own
export const isLinked = e => { const g = e.link?.g; if (!g || g.t !== e.t) return false; const eq = (a, b) => Math.abs((a || 0) - (b || 0)) < 2e-5; return e.pts ? g.pts?.length === e.pts.length && e.pts.every((p, i) => [0, 1, 2, 3].every(k => eq(p[k], g.pts[i][k]))) : eq(e.c[0], g.c[0]) && eq(e.c[1], g.c[1]) && eq(e.d, g.d); };
// the one of C (nearest first, s: how far its box is off) that is the edge that was copied. When a round gets larger or smaller, or a hole wider, the edges beside it change their length by more than a little,
// but each still ends at, or has its middle at, the same place of the part in both directions: such a one is known again, if no other of its kind is as near
const straight = e => !!e?.pts && e.t !== 'spline' && !e.pts.some(p => Math.abs(p[3] || 0) > 1e-6), known = (C, k, off, size, lim) => {
  if (C.length < 2 || C.length && C[0].s <= lim * size && C[1].s - C[0].s >= 1e-7) return C[0]; const M = C.filter(c => (!k.g || straight(c.l) === straight(k.g)) && [0, 1].reduce((s, i) => { const b = box2(c.l), lo = b[0][i], hi = b[1][i], o0 = k.eb[0][i], o1 = k.eb[1][i]; return s + Math.min(off(i, lo, o0), off(i, hi, o1), off(i, (lo + hi) / 2, (o0 + o1) / 2)); }, 0) < 2e-3 * size);
  return M.length && (M.length < 2 || M[1].s - M[0].s > 5e-3 * size) ? M[0] : null;
};
export function relink(ents, L0, E = []) {
  const EE = E; return ents.map(e => { let E = EE;
    if (!e.link) return e; if (!isLinked(e)) { const { link, ...r } = e; return r; }
    if (e.link.pr > 1) return again(e, typeof E === 'function' ? E(e.link.pr, e.link) : []); if (typeof E === 'function') E = e.link.pr ? E(1, e.link) : []; const L = e.link.pr ? E.filter(q => q.t === e.t) : L0; if (!L.length) throw new Error('The outline this sketch copies is gone. Open the sketch and convert it again');
    const k = e.link, B = all2(e.link.pr ? E : L), sz = [0, 1].map(i => B[1][i] - B[0][i]), s0 = [0, 1].map(i => k.bb[1][i] - k.bb[0][i] || 1);
    const off = (i, x, o) => Math.min(Math.abs(x - o), Math.abs(x - B[0][i] - (o - k.bb[0][i])), Math.abs(B[1][i] - x - (k.bb[1][i] - o)), Math.abs(x - (B[0][i] + (o - k.bb[0][i]) / s0[i] * sz[i])));
    const C = (k.pr ? L : L.filter(l => depth(l, L) === k.dep)).map(l => { const b = box2(l); return { l, s: [0, 1].reduce((s, i) => s + off(i, b[0][i], k.eb[0][i]) + off(i, b[1][i], k.eb[1][i]), 0) }; }).sort((a, b) => a.s - b.s);
    const near = known(C, k, off, Math.hypot(...sz), 0.05); if (!near) throw new Error('The outline this sketch copies has changed too much to follow. Open the sketch and convert it again');
    const r = linkTo(near.l, k.pr ? [...E] : L, k.off); if (r && k.pr) { r.link.pr = 1; r.link.dep = 0; if (k.up) r.link.up = 1; } if (r) for (const q of ['con', 'open', 'id']) if (e[q]) r[q] = e[q]; /* a guide line stays one, and what hangs on it finds it by its id */ if (!r) throw new Error('The copied outline cannot be offset by that much any more'); return r;
  });
}
// what follows the outline of the part (2), the line where it cuts the sketch (3) or a shape of another sketch (4)
function again(e, L) {
  const k = e.link, what = { 2: 'The outline of the part that this sketch copies', 3: 'The line where the part cuts this sketch', 5: 'The spot where an edge goes through this sketch' }[k.pr], own = k.pr === 4 || !!k.sk, end = c => { const r = linkTo(c, own ? [c] : L); Object.assign(r.link, { pr: k.pr, dep: own ? 0 : r.link.dep, ...(k.sk ? { sk: k.sk, key: k.key } : {}), ...(k.up ? { up: 1 } : {}) }); for (const q of ['con', 'id', 'inf']) if (e[q]) r[q] = e[q]; if (c.con || c.t === 'cl') r.con ||= c.con; if (!r.con) delete r.con; return r; };
  if (k.pr === 5 && !k.sk) L = L.filter(q => !q.sk); if (own) { const S = L.filter(q => q.sk === k.sk); if (!S.length) throw new Error(k.pr === 5 ? 'The line that went through this sketch no longer does. Move it back, or open the sketch and choose another spot' : 'The sketch that this one copies a shape from is gone, empty, or below this in the tree'); const c = S.find(q => q.key === k.key && q.t === e.t); if (!c) throw new Error('The shape this sketch copies from another sketch is gone. Open the sketch and convert it again'); const { sk, key, of, ...g } = c; void sk; void key; void of; return end(g); }
  if (!L.length) throw new Error(what + ' is gone. Open the sketch and convert it again'); const open = q => q.t === 'path' || !!q.open, B = all2(L), sz = [0, 1].map(i => B[1][i] - B[0][i]), s0 = [0, 1].map(i => k.bb[1][i] - k.bb[0][i] || 1);
  const off = (i, x, o) => Math.min(Math.abs(x - o), Math.abs(x - B[0][i] - (o - k.bb[0][i])), Math.abs(B[1][i] - x - (k.bb[1][i] - o)), Math.abs(x - (B[0][i] + (o - k.bb[0][i]) / s0[i] * sz[i]))), P = L.filter(q => open(q) === open(e)), same = P.filter(q => depth(q, L) === k.dep), C = (same.length ? same : P).map(l => { const b = box2(l); return { l, s: [0, 1].reduce((s, i) => s + off(i, b[0][i], k.eb[0][i]) + off(i, b[1][i], k.eb[1][i]), 0) }; }).sort((a, b) => a.s - b.s);
  const near = known(C, k, off, Math.hypot(...sz), 0.08); if (!near) throw new Error(what + ' has changed too much to follow. Open the sketch and convert it again'); return end(near.l);
}
// while solving, linked outlines are held still
// ---- a curve from a formula ----
// e.eq: { by: 'x', y: 'x^2/20', a: '-10', b: '10' } or { by: 't', x: '10*cos(t)', y: '6*sin(t)', a: '0', b: '360' }. num works out a sum with variables. The points lie where the formula says, so the curve is not moved by hand
// The same for three curves that are asked for by their sizes: { by: 'ell', x, y, d, e, w, a, b } a part of an ellipse (middle, long and short diameter, turned by, from and to in degrees round it), { by: 'par', x, y, f, w, a, b } a parabola (its top, from there to its focus, which way it opens, from and to across), { by: 'con', x1, y1, x2, y2, x3, y3, r } a conic between two ends that heads for the corner x3, y3 (r: how full, 0 to 1, 0.5 is a parabola)
const FORMED = {
  ell: v => { if (!(v.d > 0 && v.e > 0)) throw new Error('The diameters of an ellipse have to be more than 0'); const c = Math.cos(v.w * Math.PI / 180), s = Math.sin(v.w * Math.PI / 180); return t => { const x = v.d / 2 * Math.cos(t * Math.PI / 180), y = v.e / 2 * Math.sin(t * Math.PI / 180); return [v.x + x * c - y * s, v.y + x * s + y * c]; }; },
  par: v => { if (!(v.f > 0)) throw new Error('From the top to the focus has to be more than 0'); const c = Math.cos(v.w * Math.PI / 180), s = Math.sin(v.w * Math.PI / 180); return t => { const u = t * t / 4 / v.f; return [v.x + u * c + t * s, v.y + u * s - t * c]; }; },
  con: v => { if (!(v.r > 0 && v.r < 1)) throw new Error('How full a conic is lies between 0 and 1'); const g = v.r / (1 - v.r); return t => { const u = 1 - t, a = u * u, b = 2 * g * t * u, c = t * t, m = a + b + c; return [(a * v.x1 + b * v.x3 + c * v.x2) / m, (a * v.y1 + b * v.y3 + c * v.y2) / m]; }; }
};
export const formed = q => !!FORMED[q?.by];
export function eqCurve(q, num) {
  const G = FORMED[q.by], g = G && (() => { const v = {}; for (const k in q) if (k !== 'by' && k !== 'n') { v[k] = num(q[k]); if (!isFinite(v[k])) throw new Error(`“${q[k]}” is not a number`); } return G(v); })(); if (q.by === 'con') q = { ...q, a: 0, b: 1 };
  const V = q.by === 't' ? 't' : 'x', re = new RegExp(`\\b${V}\\b`, 'g'), a = +num(String(q.a)), b = +num(String(q.b)); if (!isFinite(a) || !isFinite(b) || Math.abs(a - b) < 1e-9) throw new Error('A curve from a formula needs a start and an end that differ');
  const f = (s, v) => { const r = num(String(s ?? '').replace(re, `(${+v.toFixed(9)})`)); if (!isFinite(r) || Math.abs(r) > 1e6) throw new Error(`The formula gives no number at ${V} = ${+v.toFixed(3)}`); return r; }, at = v => g ? g(v) : V === 'x' ? [v, f(q.y, v)] : [f(q.x, v), f(q.y, v)], n = Math.max(8, Math.min(200, Math.round(+q.n || 48))), P = Array.from({ length: n + 1 }, (_, i) => at(a + (b - a) * i / n)), h = (b - a) / n / 400, dir = (p, r) => { const l = Math.hypot(r[0] - p[0], r[1] - p[1]); return l > 1e-12 ? [(r[0] - p[0]) / l, (r[1] - p[1]) / l] : null; }, r6 = v => +v.toFixed(6);
  if (Math.hypot(P[0][0] - P[n][0], P[0][1] - P[n][1]) < 1e-6 && n > 7) return { t: 'spline', pts: P.slice(0, -1).map(p => [r6(p[0]), r6(p[1]), 0]) };
  let t0 = null, t1 = null; try { t0 = dir(P[0], at(a + h)); t1 = dir(at(b - h), P[n]); } catch (e) { } return { t: 'spline', open: true, pts: P.map(p => [r6(p[0]), r6(p[1]), 0]), ...(t0 ? { t0 } : {}), ...(t1 ? { t1 } : {}) };
}
// How many points a curve from a formula needs: 48, or more where it bends too quickly between them, such as the outline of a cam. What a smooth line through four points says of the place between the middle two is compared with the formula, to a hundred-thousandth of its size
export function eqNeed(q, num) {
  const f = eqSpot(q, num), a = +num(String(q.a ?? 0)), b = +num(String(q.b ?? 1)); let n = 48;
  for (; n < 200; n = Math.min(200, 2 * n)) { const P = Array.from({ length: 2 * n + 1 }, (_, i) => f(a + (b - a) * i / 2 / n)), X = P.map(p => p[0]), Y = P.map(p => p[1]), size = Math.hypot(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)); let off = 0; for (let i = 3; i < 2 * n - 2; i += 2) off = Math.max(off, Math.hypot(...[0, 1].map(c => P[i][c] - (9 * (P[i - 1][c] + P[i + 1][c]) - P[i - 3][c] - P[i + 3][c]) / 16))); if (!(off > 1e-5 * size)) break; }
  return n;
}
// the spot such a curve has at one number of its way (x, t, an angle)
export function eqSpot(q, num) { const G = FORMED[q.by]; if (G) { const v = {}; for (const k in q) if (k !== 'by' && k !== 'n') v[k] = num(q[k]); return G(v); } const re = new RegExp(`\\b${q.by === 't' ? 't' : 'x'}\\b`, 'g'), f = (s, v) => num(String(s ?? '').replace(re, `(${+v.toFixed(9)})`)); return q.by === 't' ? v => [f(q.x, v), f(q.y, v)] : v => [v, f(q.y, v)]; }
export const withEq = (ents, num) => ents?.some(e => e.eq) ? ents.map(e => { if (!e.eq) return e; const { open, t0, t1, pts, ...r } = e; return { ...r, ...eqCurve(e.eq, num) }; }) : ents;
export const holdLinks = (ents, cons) => [...cons, ...ents.flatMap((e, i) => !isLinked(e) && !e.eq ? [] : e.pts ? e.pts.map((p, k) => ({ t: 'fix', a: { e: i, k: 'pt', i: k }, x: p[0], y: p[1], auto: 1 })) : [{ t: 'fix', a: { e: i, k: 'ctr' }, x: e.c[0], y: e.c[1], auto: 1 }, { t: 'dia', a: { e: i, k: 'circ' }, v: String(e.d), auto: 1 }])];

// ---- spur gear outline ----
// Full-depth involute teeth: addendum 1 module, dedendum 1.25 modules. A tooth sits on +X. Each flank is drawn as arcs within a few microns of the true involute.
// b is the play between a pair of these gears, measured along the pitch circle; each gear gives up half of it.
// o: ra, rf: other radii for the tips and the roots; x: profile shift in modules; fat: the teeth are b / 2 thicker instead of thinner (the gaps of a ring); cone: half the angle of the pitch cone of a bevel gear, in radians.
// A bevel gear is drawn where its large end stands on the sketch: the teeth of the unrolled back cone, each point carried along its line to the tip of the cone until it lies in the sketch
export function gearPts(m, z, alpha = 20, b = 0, o = {}) {
  z = Math.round(z); if (!(m > 0)) throw new Error('Module must be above 0'); if (!(z >= 6 && z <= 400)) throw new Error('Teeth must be 6 to 400'); if (!(alpha >= 10 && alpha <= 35)) throw new Error('Pressure angle must be 10 to 35');
  const cs = Math.cos(o.cone || 0), sn = Math.sin(o.cone || 0), zv = z / cs, x = o.x || 0, al = alpha * Math.PI / 180, rp = m * zv / 2, rb = rp * Math.cos(al), ra = o.ra ?? rp + m * (1 + x), rf = o.rf ?? rp - m * (1.25 - x), inv = t => Math.tan(t) - t, half = (Math.PI / 2 + 2 * x * Math.tan(al)) / zv + (o.fat ? 1 : -1) * b / 4 / rp + inv(al), at = r => half - inv(Math.acos(Math.min(1, rb / r)));
  if (!(rf > 0)) throw new Error('Too few teeth for this module'); if (!(at(ra) > 0.02 * m / ra)) throw new Error('These teeth come to a point. Use more teeth, a smaller pressure angle or less profile shift'); if (!(b >= 0 && b < m)) throw new Error('Backlash must be 0 or more and less than the module');
  const r1 = rp * cs, H = sn > 1e-9 ? r1 * cs / sn : Infinity, r0 = Math.max(rb, rf), N = 3, R = Array.from({ length: 2 * N + 1 }, (_, i) => { const u = i / (2 * N), q = Math.sqrt(Math.max(0, r0 * r0 - rb * rb)), w = Math.sqrt(ra * ra - rb * rb), l = q + (w - q) * u; return Math.sqrt(rb * rb + l * l); }), P = (r, c, d) => { const D = r - rp, q = o.cone ? (r1 + D * cs) * H / (H - D * sn) : r, a = c + d / cs; return [q * Math.cos(a), q * Math.sin(a)]; }, out = [];
  const pitch = 2 * Math.PI / z, low = at(r0), dip = rf < r0 - 1e-9; if (pitch - 2 * low / cs <= 0) throw new Error('The teeth touch at the root. Use a smaller pressure angle');
  for (let k = 0; k < z; k++) { const c = k * pitch, add = (p, g = 0) => out.push([p[0], p[1], 0, ...(g ? [g] : [])]);
    if (dip) add(P(rf, c, -low)); for (let i = 0; i < N; i++) { const p = [0, 1, 2].map(j => P(R[2 * i + j], c, -at(R[2 * i + j]))); add(p[0], bulgeThrough(...p)); }
    add(P(ra, c, -at(ra)), Math.tan(at(ra) / cs / 2)); for (let i = N; i > 0; i--) { const p = [0, 1, 2].map(j => P(R[2 * i - j], c, at(R[2 * i - j]))); add(p[0], bulgeThrough(...p)); }
    if (dip) add(P(r0, c, low)); add(P(rf < r0 ? rf : r0, c, low), Math.tan((pitch - 2 * low / cs) / 4)); }
  return out;
}
// Everything a gear outline is made of. v: { k: '' | 'in' | 'rack' | 'bevel', m, z, a, b, x, beta (helix angle), z2 (teeth of the other bevel gear), sum (angle between the shafts), D (outside of a ring), y (body under the teeth of a rack) }
// gives { loops: [points or { c, d }], rp, ra, twist per mm in degrees, apex: how far above the sketch the cone ends }
export function gearOf(v) {
  const z = Math.round(v.z), be = (v.beta || 0) * Math.PI / 180, a0 = v.a ?? 20; if (!(Math.abs(v.beta || 0) <= 45)) throw new Error('Helix angle must be 45° or less'); const m = v.m / Math.cos(be), al = Math.atan(Math.tan(a0 * Math.PI / 180) / Math.cos(be)) * 180 / Math.PI, rp = m * z / 2, b = v.b || 0, x = v.x || 0, twist = be ? Math.tan(be) / rp * 180 / Math.PI : 0; if (!(v.m > 0)) throw new Error('Module must be above 0'); if (!(Math.abs(x) <= 1)) throw new Error('Profile shift must be between -1 and 1');
  if (v.k === 'rack') { if (!(z >= 1 && z <= 400)) throw new Error('Teeth must be 1 to 400'); if (!(b >= 0 && b < v.m)) throw new Error('Backlash must be 0 or more and less than the module'); const p = Math.PI * v.m, t = Math.tan(a0 * Math.PI / 180), s = p / 4 - b / 4, y = v.y ?? 2 * v.m, L = z * p, P = [[-L / 2, -1.25 * v.m - y, 0], [L / 2, -1.25 * v.m - y, 0], [L / 2, -1.25 * v.m, 0]]; if (!(y > 0)) throw new Error('The body under the teeth must be above 0'); if (!(s - v.m * t > 0.02 * v.m)) throw new Error('These teeth come to a point. Use a smaller pressure angle'); for (let k = z - 1; k >= 0; k--) { const c = -L / 2 + (k + 0.5) * p; P.push([c + s + 1.25 * v.m * t, -1.25 * v.m, 0], [c + s - v.m * t, v.m, 0], [c - s + v.m * t, v.m, 0], [c - s - 1.25 * v.m * t, -1.25 * v.m, 0]); } P.push([-L / 2, -1.25 * v.m, 0]); return { loops: [P], rp: 0, ra: 0, twist: 0, L }; }
  if (v.k === 'bevel') { const S = (v.sum ?? 90) * Math.PI / 180, z2 = Math.round(v.z2 ?? z); if (!(z2 >= 6 && z2 <= 400)) throw new Error('The other wheel needs 6 to 400 teeth'); if (!(v.sum === undefined || v.sum >= 20 && v.sum <= 160)) throw new Error('The angle between the shafts must be 20 to 160°'); const cone = Math.atan2(Math.sin(S), z2 / z + Math.cos(S)); if (!(cone > 0.02 && cone < 1.45)) throw new Error('This pair has no cone to run on. Change the teeth or the angle between the shafts'); const r = v.m * z / 2, pts = gearPts(v.m, z, a0, b, { cone }); return { loops: [pts], rp: r, ra: Math.max(...pts.map(p => Math.hypot(p[0], p[1]))), twist: 0, apex: r / Math.tan(cone), cone: cone * 180 / Math.PI }; }
  if (v.k === 'in') { const rb = rp * Math.cos(al * Math.PI / 180), rf = Math.max(rp - v.m, rb * 1.0005), ra = rp + 1.25 * v.m, D = v.D ?? 2 * ra + 5 * v.m; if (!(z >= 12)) throw new Error('A ring needs 12 teeth or more'); if (!(D > 2 * ra + 1e-6)) throw new Error(`The ring must be larger than Ø${+(2 * ra).toFixed(3)} outside, where the gaps between its teeth end`); return { loops: [{ c: [0, 0], d: D }, gearPts(m, z, al, b, { ra, rf, fat: true })], rp, ra: D / 2, ri: rf, twist, ring: true }; }
  return { loops: [gearPts(m, z, al, b, { x: x * Math.cos(be) /* the shift is given in the module of the cutter, and the outline lies square to the shaft */, ra: rp + v.m * (1 + x), rf: rp - v.m * (1.25 - x) })], rp, ra: rp + v.m * (1 + x), twist };
}
// ---- measuring curves: the solver and the sketcher ask the same questions ----
export const bezOf = e => e.ctl ? pulled(e.pts, e.open) : e.open ? splineOpen(e.pts, e.t0, e.t1) : splineBez(e.pts);
const X2 = (a, b) => a[0] * b[1] - a[1] * b[0], HALF = [[0.1834346424956498, 0.362683783378362], [0.525532409916329, 0.3137066458778873], [0.7966664774136267, 0.2223810344533745], [0.9602898564975363, 0.1012285362903763]];
// an end of an open curve (i: 0 its start, 1 its end): where it is, the way the curve runs there from start to end, how strongly it holds on to it, and v: which way and how much it bends, 1 / radius towards the middle
export function endOf(e, i) {
  const Z = bezOf(e), z = Z[i ? Z.length - 1 : 0], [a, b, c] = i ? [z[3], z[2], z[1]] : z, s = i ? -1 : 1, d = [(b[0] - a[0]) * s, (b[1] - a[1]) * s], l = Math.hypot(...d) || 1e-9, u = [d[0] / l, d[1] / l], q = [c[0] - b[0], c[1] - b[1]], n = q[0] * u[0] + q[1] * u[1], k = 2 / 3 / l / l;
  return { p: [a[0], a[1]], u, l, w: 3 * l / (Math.hypot(z[3][0] - z[0][0], z[3][1] - z[0][1]) || 1e-9), q, v: [(q[0] - u[0] * n) * k, (q[1] - u[1] * n) * k] };
}
export const onCurve = e => { if (e.ell) { const { c, a, b, w } = e.ell, k = Math.cos(w * Math.PI / 180), s = Math.sin(w * Math.PI / 180); return { n: 48, per: 1, shut: true, at: t => { const x = a * Math.cos(t * Math.PI / 24), y = b * Math.sin(t * Math.PI / 24); return [c[0] + x * k - y * s, c[1] + x * s + y * k]; } }; } const Z = bezOf(e), n = Z.length; return { n, per: 8, shut: !e.open, at: t => { if (!e.open) t = (t % n + n) % n; const i = Math.max(0, Math.min(n - 1, Math.floor(t))); return bezPt(Z[i], t - i); } }; };
// the spot of a curve or an ellipse nearest to a point ({ p }) or a line ({ l: [a, b] }), or the farthest one. v: how far away, below 0 where the line runs through the curve
export function spotOn(e, from, far) {
  const C = onCurve(e), N = C.n * C.per, T = Array.from({ length: N + (C.shut ? 0 : 1) }, (_, i) => i / C.per); let f; if (from.p) f = t => { const q = C.at(t); return Math.hypot(q[0] - from.p[0], q[1] - from.p[1]); }; else { const [a, b] = from.l, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9, sd = t => { const q = C.at(t); return X2([b[0] - a[0], b[1] - a[1]], [q[0] - a[0], q[1] - a[1]]) / l; }, side = T.reduce((s, t) => s + sd(t), 0) < 0 ? -1 : 1; f = t => sd(t) * side; }
  const g = far ? t => -f(t) : f; let b = 0, bv = Infinity; for (const t of T) { const v = g(t); if (v < bv) { bv = v; b = t; } } const W = 1 / C.per, R = (Math.sqrt(5) - 1) / 2; let lo = C.shut ? b - W : Math.max(0, b - W), hi = C.shut ? b + W : Math.min(C.n, b + W), m = hi - R * (hi - lo), n = lo + R * (hi - lo), gm = g(m), gn = g(n);
  for (let i = 0; i < 44; i++) { if (gm < gn) { hi = n; n = m; gn = gm; m = hi - R * (hi - lo); gm = g(m); } else { lo = m; m = n; gm = gn; n = lo + R * (hi - lo); gn = g(n); } } let t = (lo + hi) / 2; if (!C.shut) for (const z of [0, C.n]) if (Math.abs(t - z) < 1e-6) t = z; const p = C.at(t), q = C.at(t + 1e-4), r = C.at(t - 1e-4), x = [q[0] - r[0], q[1] - r[1]], h = Math.hypot(...x) || 1; return { v: f(t), p, t, u: [x[0] / h, x[1] / h], end: !C.shut && (t === 0 || t === C.n) };
}
const slack = (a, p, b, r) => { const u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], w = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1)))); return w < 1e-3 || Math.PI - w < 1e-3 ? 0 : 2 * r / Math.tan(w / 2) - r * (Math.PI - w); };
// how long a shape is all along, or side i of it alone. Rounded corners count as they are drawn
export function runOf(e, i = null) {
  if (e.t === 'circle') return Math.PI * e.d; if (e.ell) { const { a, b } = e.ell; let s = 0; for (let k = 0; k < 256; k++) { const t = (k + 0.5) * Math.PI / 128; s += Math.hypot(a * Math.sin(t), b * Math.cos(t)); } return s * Math.PI / 128; }
  if (e.t === 'spline') return bezOf(e).reduce((s, z) => { for (const m of [0.25, 0.75]) for (const [x, w] of HALF) for (const g of [-1, 1]) { const d = bezDir(z, m + g * x / 4); s += w * Math.hypot(d[0], d[1]) / 4; } return s; }, 0);
  const P = e.pts || [], n = P.length, shut = e.t === 'poly', m = shut ? n : n - 1, one = k => { const a = P[k], b = P[(k + 1) % n], c = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.abs(a[3] || 0); return w > 1e-6 ? c * (1 + w * w) / w * Math.atan(w) : c; }; if (i != null) return one(i);
  let s = 0; for (let k = 0; k < m; k++) { s += one(k); const r = P[k][2]; if (r > 0 && (shut || k) && !P[k][3] && !P[(k - 1 + n) % n][3]) s -= slack(P[(k - 1 + n) % n], P[k], P[(k + 1) % n], r); } return s;
}
// where a curve bends most tightly: { r, p, c }, c the middle of the circle that fits there
export function tightest(e) {
  let best = null; const look = (z, t) => { const d = bezDir(z, t), u = 1 - t, a = [0, 1].map(k => 6 * u * (z[2][k] - 2 * z[1][k] + z[0][k]) + 6 * t * (z[3][k] - 2 * z[2][k] + z[1][k])), l = Math.hypot(...d) || 1e-9; return X2(d, a) / l ** 3; }; if (e.ell) { const { a, b, c, w } = e.ell, A = Math.max(a, b), B = Math.min(a, b), t = (w + (a < b ? 90 : 0)) * Math.PI / 180, r = B * B / A; return { r, p: [c[0] + A * Math.cos(t), c[1] + A * Math.sin(t)], c: [c[0] + (A - r) * Math.cos(t), c[1] + (A - r) * Math.sin(t)] }; }
  for (const z of bezOf(e)) { let b = 0, v = -1; for (let i = 0; i <= 40; i++) { const k = Math.abs(look(z, i / 40)); if (k > v) { v = k; b = i / 40; } } let lo = Math.max(0, b - 0.025), hi = Math.min(1, b + 0.025); for (let i = 0; i < 40; i++) { const m = lo + (hi - lo) / 3, n = hi - (hi - lo) / 3; if (Math.abs(look(z, m)) > Math.abs(look(z, n))) hi = n; else lo = m; } for (const t of [b, (lo + hi) / 2]) { const k = look(z, t); if (!best || Math.abs(k) > Math.abs(best.k)) best = { k, z, t }; } }
  if (!best || Math.abs(best.k) < 1e-7) return null; const p = bezPt(best.z, best.t), d = bezDir(best.z, best.t), l = Math.hypot(...d) || 1, r = 1 / Math.abs(best.k), s = Math.sign(best.k); return { r, p, c: [p[0] - d[1] / l * r * s, p[1] + d[0] / l * r * s] };
}
// the directions at the ends go along when a curve is moved, turned or mirrored by f
export const turnEnds = (e, f) => { const o = {}; for (const k of ['t0', 't1']) if (e[k]) { const p = f([0, 0]), q = f([e[k][0], e[k][1]]), d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d) || 1; o[k] = [d[0] / l, d[1] / l, ...e[k].slice(2)]; } return o; };
// ---- a smooth curve laid through many spots, with as few points as keep it within tol of them ----
const strayed = (P, z) => { let worst = 0, at = -1; const B = bezOf(z), Q = B.flatMap(b => Array.from({ length: 24 }, (_, i) => bezPt(b, i / 24))); Q.push(z.open ? B[B.length - 1][3] : Q[0]); let j = 0; P.forEach((p, i) => { let d = Infinity, bj = j; const N = Q.length - 1, look = z.open ? Math.min(N, 90) : N; for (let s = -30; s <= look; s++) { let k = j + s; if (z.open ? k < 0 || k >= N : false) continue; k = (k % N + N) % N; const a = Q[k], b = Q[k + 1], x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))), e = Math.hypot(a[0] + t * x - p[0], a[1] + t * y - p[1]); if (e < d) { d = e; bj = k; } } j = bj; if (d > worst) { worst = d; at = i; } }); return [worst, at]; };
export function fitCurve(P, tol, { open = true, t0, t1, most = 80 } = {}) {
  const n = P.length, r6 = v => +v.toFixed(6), make = I => ({ t: 'spline', ...(open ? { open: true, ...(t0 ? { t0 } : {}), ...(t1 ? { t1 } : {}) } : {}), pts: I.map(i => [r6(P[i][0]), r6(P[i][1]), 0]) }); if (n < 3) return null; let I = open ? [0, n - 1] : [0, 1, 2, 3].map(k => Math.round(k * n / 4)), best = null;
  for (let g = 0; g < most; g++) { const z = make(I), [d, at] = strayed(P, z); if (d <= tol) { best = { e: z, off: d }; break; } /* the point goes where the curve strays most, but never right beside another one */ let k = at; if (I.includes(k)) { const L = [...I, ...(open ? [] : [n])]; let w = 0; for (let j = 1; j < L.length; j++) if (L[j] - L[j - 1] > w) { w = L[j] - L[j - 1]; k = Math.round((L[j] + L[j - 1]) / 2); } if (w < 2) return null; } I = [...I, k].sort((a, b) => a - b); }
  if (!best) return null; for (let k = I.length - 2; k > 0 && I.length > (open ? 2 : 4); k--) { const J = I.filter((_, j) => j !== k), z = make(J), [d] = strayed(P, z); if (d <= tol) { I = J; best = { e: z, off: d }; } } return best;
}
// control points of a curve that is pulled by them, as near as can be to the spots P. Gives as few as keep it within tol
export function fitPull(P, tol, open = true, most = 40) {
  const n = P.length, L = [0]; for (let i = 1; i < n + (open ? 0 : 1); i++) L.push(L[i - 1] + Math.hypot(P[i % n][0] - P[i - 1][0], P[i % n][1] - P[i - 1][1])); const all = L[L.length - 1] || 1, bump = (k, m) => Array.from({ length: m }, (_, i) => [i === k ? 1 : 0, 0]); let best = null;
  for (let m = 4; m <= most; m = m < 10 ? m + 1 : m + 2) { const W = Array.from({ length: m }, (_, k) => pulled(bump(k, m), open)), s = W[0].length, A = Array.from({ length: m }, () => new Float64Array(m + 2)); let U = L.slice(0, n).map(l => l / all * s);
    let C = null; for (let round = 0; round < 6; round++) { for (const r of A) r.fill(0); const row = U.map(u => { const i = Math.min(s - 1, Math.floor(u)), t = u - i; return W.map(b => bezAt(b[i], t)[0]); }); row.forEach((r, i) => { const w = open && (i === 0 || i === n - 1) ? 1e4 : 1; for (let a = 0; a < m; a++) if (r[a]) { for (let b = 0; b < m; b++) A[a][b] += w * r[a] * r[b]; A[a][m] += w * r[a] * P[i][0]; A[a][m + 1] += w * r[a] * P[i][1]; } }); for (let a = 0; a < m; a++) A[a][a] += 1e-9;
      for (let c = 0; c < m; c++) { let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; for (let r = 0; r < m; r++) if (r !== c) { const f = A[r][c] / A[c][c]; if (f) for (let j = c; j < m + 2; j++) A[r][j] -= f * A[c][j]; } } C = A.map((r, i) => [r[m] / r[i], r[m + 1] / r[i]]); if (C.some(p => !p.every(isFinite))) { C = null; break; }
      const Z = pulled(C, open); U = U.map((u, i) => { if (open && (i === 0 || i === n - 1)) return u; let t = u; for (let k = 0; k < 4; k++) { const j = Math.max(0, Math.min(s - 1, Math.floor(open ? t : (t % s + s) % s))), v = (open ? t : (t % s + s) % s) - j, p = bezAt(Z[j], v), d = bezDir(Z[j], v), l = d[0] * d[0] + d[1] * d[1] || 1; t += Math.max(-0.3, Math.min(0.3, ((P[i][0] - p[0]) * d[0] + (P[i][1] - p[1]) * d[1]) / l)); if (open) t = Math.max(0, Math.min(s, t)); } return open ? t : (t % s + s) % s; }); }
    if (!C) continue; if (open) { C[0] = [P[0][0], P[0][1]]; C[m - 1] = [P[n - 1][0], P[n - 1][1]]; } const e = { t: 'spline', ctl: 3, ...(open ? { open: true } : {}), pts: C.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), 0]) }, [d] = strayed(P, e); if (!best || d < best.off) best = { e, off: d }; if (d <= tol) return best; } return best;
}
// the numbers in a list such as 3, 5 or 3-5 or 3 to 5, as a set. bad: what is no number
export function numbersIn(t) { const S = new Set(), s = String(t ?? '').replace(/(\d)\s*(?:-|–|to|\.\.+)\s*(?=\d)/gi, '$1-'); for (const w of s.split(/[ ,;]+/).filter(Boolean)) { const m = /^(\d+)(?:-(\d+))?$/.exec(w); if (!m) { S.bad ||= w; continue; } const a = +m[1], b = +(m[2] ?? a); for (let i = Math.min(a, b); i <= Math.max(a, b) && i - Math.min(a, b) < 5000; i++) S.add(i); } return S; }
