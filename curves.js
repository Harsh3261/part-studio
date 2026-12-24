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
export function splineSample(pts, per = 12) { if (pts.length < 3) return pts.map(p => [p[0], p[1]]); return splineBez(pts).flatMap(([a, b, c, d]) => Array.from({ length: per }, (_, s) => { const t = s / per, u = 1 - t; return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); })); }
// corner radii between two straight sides become real arcs, so outlines that also hold arcs keep their fillets
export function expandFillets(pts) {
  if (!pts.some(p => p[2] > 0)) return pts; const n = pts.length, out = [];
  pts.forEach((B, i) => {
    const A = pts[(i - 1 + n) % n], C = pts[(i + 1) % n], r = +B[2] || 0; if (!(r > 0) || A[3] || B[3]) { out.push([B[0], B[1], 0, B[3] || 0]); if (r > 0) out.bad = true; return; }
    const ux = A[0] - B[0], uy = A[1] - B[1], vx = C[0] - B[0], vy = C[1] - B[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy), an = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / lu / lv))); if (an < 1e-3 || Math.PI - an < 1e-3) { out.push([B[0], B[1], 0, 0]); return; }
    const t = Math.min(r / Math.tan(an / 2), Math.min(lu, lv) * 0.5), s = Math.sign(-ux * vy + uy * vx) || 1; out.push([B[0] + ux / lu * t, B[1] + uy / lu * t, 0, s * Math.tan((Math.PI - an) / 4)], [B[0] + vx / lv * t, B[1] + vy / lv * t, 0, 0]);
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
