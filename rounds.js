// Rounds the engine cannot make in the way they were asked for, made in another way that gives the same shape: together with the rounds of the step before, or on a part of the solid cut off at the face where the edge ends.
import { add, cross, dot, len, mul, norm, sub, V, v3 } from './sheetfold.js';
const mem = e => { if (/memory/i.test(e.message)) throw e; return null; };
// edges I of the solid s (one solid), R: a radius for each. A part in inches is rounded at its size in mm and taken back, as in bodyOp. Always on a copy: a refused round leaves its marks in the solid it was tried on
export function roundOn(X, s, I, R, u = 1) {
  const K = X.K, go = (B, k) => { const e = K.getSubShapes(B, 'edge'); return K.fillet(B, I.map(i => e[i]), R.map(r => r * k)); };
  if (u > 1.5) try { const O = v3([0, 0, 0]), t = K.scale(go(K.scale(s, O, u), u), O, 1 / u); if (K.isValid(t)) return t; } catch (e) { mem(e); }
  try { return go(K.copy(s), 1); } catch (e) { return mem(e); }
}
// The edges that run on smoothly from the chosen ones are rounded with them. Left to the engine their radius swings past both ends; here it stays as it is at the end of the chosen edge, or goes back evenly to the next chosen one
function along(X, s, E, R, q) {
  const K = X.K, A = X.analyse(s, q).edges.filter(e => !e.smooth), all = K.getSubShapes(s, 'edge'), own = new Map(), tol = 1e-6 * (b => len(sub(b.max, b.min)))(X.bb(s)), side = e => { const t = K.curveParameters(all[e.i]); return [t.first ?? t[0], t.last ?? t[1]].map(t => V(K.curvePointAtParam(all[e.i], t))); };
  E.forEach((h, j) => { const i = all.findIndex(a => a === h || K.isSame(a, h)); if (i >= 0) own.set(i, R[j]); }); if (own.size !== E.length) return { E, R };
  const list = A.filter(e => own.has(e.i)), rest = new Map(chained(list, A).filter(e => !own.has(e.i)).map(e => [e, side(e)])); if (!rest.size || list.length !== own.size) return { E, R }; E = [...E]; R = [...R];
  const val = (r, k) => typeof r === 'number' ? r : k ? r.end : r.start, tips = list.flatMap(e => side(e).map((p, k) => ({ p, r: val(own.get(e.i), k) }))), near = (a, b) => len(sub(a, b)) < tol;
  for (const t of tips) { const run = []; let p = t.p, z = null; for (;;) { const g = [...rest].find(([, P]) => P.some(w => near(w, p))); if (!g) break; rest.delete(g[0]); const back = !near(g[1][0], p); run.push({ e: g[0], back }); p = g[1][back ? 0 : 1]; z = tips.find(w => w !== t && near(w.p, p)); if (z) break; }
    const sum = run.reduce((w, o) => w + o.e.len, 0), to = z ? z.r : t.r; let w = 0; for (const o of run) { const at = k => t.r + (to - t.r) * k / sum, a = at(w), b = at(w += o.e.len); E.push(all[o.e.i]); R.push(Math.abs(a - b) < 1e-9 ? a : o.back ? { start: b, end: a } : { start: a, end: b }); } }
  return { E, R };
}
// A round that changes its radius on the way. Between two corners the engine lets it change in an S: slowly at both ends, and too much in the middle. Between many it goes through all of them, so the edge is divided
// at some points, closer together towards its ends, and each has the radius it should have there: the same share of the way, measured along the edge. Checked on the solid that stays under a ten-thousandth of the change.
// s: one solid, E: edges of it, R: for each a radius, or { start, end }. Gives null where that cannot be made
const MARKS = [[0.015, 0.05, 0.15, 0.3, 0.5, 0.7, 0.85, 0.95, 0.985], [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95], [1, 2, 3, 4, 5, 6, 7].map(i => i / 8)];
export function evenRound(X, s, E, R, q) {
  const K = X.K;  ({ E, R } = along(X, s, E, R, q)); const span = e => { const t = K.curveParameters(e); return [t.first ?? t[0], t.last ?? t[1]]; }, at = (e, t) => V(K.curvePointAtParam(e, t)), turns = r => typeof r !== 'number' && Math.abs(r.start - r.end) > 1e-9;
  // where on the edge a share of its length is
  const laid = E.map((e, j) => { const [a, b] = span(e); if (!turns(R[j])) return { e, a, b }; const line = K.curveType(e) === 'line', N = line ? 1 : 400, L = [0]; let p = at(e, a); for (let i = 1; i <= N; i++) { const q = at(e, a + (b - a) * i / N); L.push(L[i - 1] + len(sub(q, p))); p = q; } return { e, a, b, of: k => { const w = k * L[N]; let i = 1; while (i < N && L[i] < w) i++; return a + (b - a) * (i - 1 + (w - L[i - 1]) / (L[i] - L[i - 1] || 1)) / N; } }; });
  for (const M of MARKS) try {
    const want = [], tools = []; laid.forEach((q, j) => { const r = R[j]; if (!q.of) { want.push({ p: at(q.e, (q.a + q.b) / 2), r }); return; } const k = [0, ...M, 1], t = k.map(q.of); for (let i = 1; i < t.length; i++) { const z = k => r.start + (r.end - r.start) * k; want.push({ p: at(q.e, (t[i - 1] + t[i]) / 2), r: { start: z(k[i - 1]), end: z(k[i]) } }); if (i < t.length - 1) tools.push(K.makeVertex(...at(q.e, t[i]))); } });
    const S = K.getSubShapes(K.split(s, tools), 'solid'); if (S.length !== 1) continue; const bb = X.bb(s), tol = 1e-6 * len(sub(bb.max, bb.min)), H = K.getSubShapes(S[0], 'edge'), mid = H.map(h => { try { const [a, b] = span(h); return at(h, (a + b) / 2); } catch (e) { mem(e); return null; /* an edge without a length, as at the tip of a cone */ } });
    const own = want.map(w => mid.findIndex(m => m && Math.abs(m[0] - w.p[0]) < tol && len(sub(m, w.p)) < tol)); if (own.some(i => i < 0) || new Set(own).size !== own.length) continue;
    const t = K.fillet(S[0], own.map(i => H[i]), want.map(w => w.r)); if (K.isValid(t)) return t;
  } catch (e) { mem(e); }
  return null;
}
const ends = e => [e.pts[0], e.pts[e.pts.length - 1]], ringed = e => len(sub(...ends(e))) < 1e-7 * (1 + e.len);
// the edge of an earlier solid on which an edge of a later one lies: it can be shorter than it was. H: the edges of the earlier solid
function origin(K, e, E, H, tol) {
  const P = [e.pts[0], e.pts[e.pts.length >> 1], e.pts[e.pts.length - 1], e.mid].slice(0, e.line ? 4 : 3);
  for (const g of E) {
    if (g.line !== e.line || e.len > g.len * (1 + 1e-6) + tol || (e.line && Math.abs(dot(e.d, g.d)) < 1 - 1e-6)) continue;
    if (e.line ? P.every(p => { const w = sub(p, g.pts[0]), t = dot(w, g.d); return t > -tol && t < g.len + tol && len(sub(w, mul(g.d, t))) < tol; }) : P.every(p => { try { return len(sub(V(K.projectPointOnEdge(H[g.i], v3(p)).point), p)) < tol; } catch (x) { mem(x); return false; } })) return g;
  }
  return null;
}
// edges that run smoothly into each other are rounded together: all of them, from the ones chosen
function chained(list, E) {
  const at = e => { const n = e.pts.length, [a, b] = ends(e); return ringed(e) ? [] : [[a, norm(sub(a, e.pts[1]))], [b, norm(sub(b, e.pts[n - 2]))]]; }, out = new Set(list), todo = [...list];
  const turn = (a, b) => a.line && b.line ? 1e-3 : 0.12; // the ends of a curve are read off its points
  while (todo.length) { const e = todo.pop(); for (const [p, d] of at(e)) for (const g of E) if (!out.has(g) && !g.smooth && g.convex === e.convex && at(g).some(([q, c]) => len(sub(p, q)) < 1e-6 * (1 + e.len) && len(add(d, c)) < turn(e, g))) { out.add(g); todo.push(g); } }
  return [...out];
}
// Rounds whose edges meet the rounds of the steps right before this one, all made at once from the solid before those. sure: only where that is provably better: three edges of one radius that meet at a corner
// are to give a ball of that radius, and with leaning sides two steps give only something near it. Else for what two steps cannot make at all
// prev: [{ base, list: edges of base, r }], the step right before this one first. list: edges of body, r their radius
export function together(X, body, list, r, prev, q, u, sure) {
  const K = X.K, E = X.analyse(body, q).edges.filter(e => !e.smooth), bb = X.bb(body), size = len(sub(bb.max, bb.min)), tol = 2e-5 * size, all = chained(list, E);
  for (let n = 1; n <= prev.length; n++) {
    const base = prev[n - 1].base, A = X.analyse(base, q).edges, S = A.filter(e => !e.smooth), H = K.getSubShapes(base, 'edge'), want = new Map(); let bad = false;
    for (const p of prev.slice(0, n)) for (const e of p.list) { const g = p.base === base ? e : origin(K, e, S, H, tol); if (g) want.set(g.i, { e: g, r: p.r }); else if (p.base === base) bad = true; }
    const old = new Set(want.keys()), corner = [], mine = new Map(); for (const e of all) { const g = origin(K, e, S, H, tol); if (!g) corner.push(e); else if (old.has(g.i)) bad = true; else mine.set(g.i, { e: g, r }); } if (bad || !mine.size) continue;
    // what is not an edge of the earlier solid has to lie at a corner that a round of those steps runs into
    const near = (p, L) => L.reduce((m, v) => Math.min(m, len(sub(p, v.p))), Infinity), tips = [...old].flatMap(i => { const w = want.get(i); return ends(w.e).map(p => ({ p, r: w.r })); }); if (!corner.every(e => ends(e).every(p => tips.some(t => len(sub(t.p, p)) < 4 * Math.max(r, t.r))))) continue;
    if (sure && !corner.length) continue; for (const [i, m] of mine) want.set(i, m); const meet = t => S.filter(e => ends(e).some(p => len(sub(p, t)) < tol)), touch = tips.filter(t => meet(t.p).some(e => mine.has(e.i))).map(t => t.p); if (!touch.length) continue;
    const balls = touch.map(p => ({ p, L: meet(p) })).filter(({ L }) => L.length === 3 && L.every(e => want.has(e.i) && e.convex === L[0].convex && Math.abs(want.get(e.i).r - r) < 1e-9 * r)); if (sure && (!balls.length || [...want.values()].some(w => Math.abs(w.r - r) > 1e-9 * r))) continue;
    if (sure && !corner.some(e => { const c = K.curveData(K.getSubShapes(body, 'edge')[e.i]); return !(c.kind === 'circle' && Math.abs(c.radius - r) < 1e-6 * r) && balls.some(b => ends(e).every(p => len(sub(p, b.p)) < 4 * r)); })) continue; // square corners come out as balls in two steps as well
    const L = [...want.values()], V0 = K.getVolume(base); let t = roundOn(X, base, L.map(w => w.e.i), L.map(w => w.r), u); if (t == null) continue; t = X.tidy(t); if (t == null || !K.isValid(t)) continue; const V1 = K.getVolume(t), b0 = X.bb(base), b1 = X.bb(t), e = 1e-3 / u;
    if (!(V1 > 0) || X.solids(t).length !== 1 || [0, 1, 2].some(i => b1.max[i] > b0.max[i] + e || b1.min[i] < b0.min[i] - e) || (L.every(w => w.e.convex) && V1 > V0 * (1 + 1e-9)) || (L.every(w => !w.e.convex) && V1 < V0 * (1 - 1e-9))) continue;
    if (sure) { // a ball of the radius at every such corner, as far from each of its flat faces as it should be
      const F = K.getSubShapes(base, 'face').map(h => K.surfaceData(h)), C = K.getSubShapes(t, 'face').map(h => K.surfaceData(h)).filter(d => d.kind === 'sphere' && Math.abs(d.radius - r) < 1e-6 * r).map(d => V(d.center ?? d.location));
      if (!balls.every(({ p, L }) => { const P = [...new Set(L.flatMap(e => e.f))].map(i => F[i]).filter(d => d.kind === 'plane'); return P.length === 3 && C.some(c => P.every(d => Math.abs(Math.abs(dot(sub(c, V(d.location)), norm(V(d.normal ?? d.axis)))) - r) < 1e-5 * r) && len(sub(c, p)) < 12 * r); })) continue;
    }
    return t;
  }
  return null;
}
// An edge that ends at a flat face while a wall beside it goes on past that face, as at a boss that reaches out of a ledge. The round ends in the plane of that face: the solid is cut there, the one side rounded, and both put together again
export function pastFaces(X, body, list, R, q, u) {
  if (u > 1.5) { const K = X.K, O = v3([0, 0, 0]), B = K.copy(K.scale(body, O, u)), I = new Set(list.map(e => e.i)), Q = [q[0] * u, q[1]], t = pastFaces(X, B, X.analyse(B, Q).edges.filter(e => I.has(e.i)), R * u, Q, 1), o = t == null ? null : K.scale(t, O, 1 / u); if (o != null && K.isValid(o)) return o; } // as roundOn: at the size in mm first
  const K = X.K, A = X.analyse(body, q), F = K.getSubShapes(body, 'face'), size = (b => len(sub(b.max, b.min)))(X.bb(body)), tol = 1e-5 * size, P = [];
  for (const e of list) if (!ringed(e)) for (const [p, d] of [[e.pts[0], norm(sub(e.pts[0], e.pts[1]))], [e.pts[e.pts.length - 1], norm(sub(e.pts[e.pts.length - 1], e.pts[e.pts.length - 2]))]]) {
    const at = A.edges.filter(g => g !== e && ends(g).some(v => len(sub(v, p)) < tol)); if (at.some(g => !g.smooth && g.convex === e.convex && Math.abs(dot(d, g.line ? g.d : norm(sub(g.pts[1], g.pts[0])))) > 0.9999)) continue;
    for (const i of new Set(at.flatMap(g => g.f))) { if (e.f.includes(i)) continue; const D = K.surfaceData(F[i]); if (D.kind !== 'plane') continue; const B = K.uvBounds(F[i]); let n = norm(V(K.surfaceNormal(F[i], (B.uMin + B.uMax) / 2, (B.vMin + B.vMax) / 2))); if (Math.abs(dot(n, d)) < 0.3) continue; if (dot(n, d) < 0) n = mul(n, -1); if (!P.some(w => dot(w.n, n) > 1 - 1e-9 && Math.abs(dot(sub(p, w.p), n)) < tol)) P.push({ p: sub(p, mul(n, dot(sub(p, V(D.location)), n))), n }); /* a spot of an edge is read off coarsely: put into the plane, or the cut misses the face by a hair and comes out empty */ }
  }
  if (!P.length || P.length > 6) return null;
  const spot = e => e.pts.length > 2 ? e.pts[e.pts.length >> 1] : e.mid, find = (s, L) => { const E = X.analyse(s, q).edges, H = K.getSubShapes(s, 'edge'); return L.map(({ e, r }) => { const g = origin(K, e, E.filter(g => !g.smooth && Math.abs(g.len - e.len) < tol), H, tol); return g && { e: g, r }; }); };
  const solve = (s, L, W) => { if (!L.length) return s; const G = find(s, L); if (G.some(g => !g)) return null; const V0 = K.getVolume(s); let t = roundOn(X, s, G.map(g => g.e.i), G.map(g => g.r), u); if (t != null && (t = X.tidy(t)) != null && K.isValid(t)) { const V1 = K.getVolume(t); if (!(G.every(g => g.e.convex) && V1 > V0 * (1 + 1e-9)) && !(G.every(g => !g.e.convex) && V1 < V0 * (1 - 1e-9))) return t; }
    for (const [j, { p, n }] of W.entries()) { const side = ({ e }) => { const h = e.pts.map(v => dot(sub(v, p), n)), a = Math.min(...h), b = Math.max(...h); return b < tol ? -1 : a > -tol ? 1 : 0; }, Z = L.map(side); if (Z.includes(0) || !Z.includes(-1)) continue;
      const rest = W.filter((_, k) => k !== j), x = norm(cross(Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], n)), y = cross(n, x), w = 2 * size, slab = z => K.transform(K.translate(K.makeBox(2 * w, 2 * w, w), -w, -w, z), [0, 1, 2].flatMap(k => [x[k], y[k], n[k], p[k]])); const clean = q => { q = X.tidy(q); if (q == null) return q; try { const t = X.tidy(K.fixShape(K.unifySameDomain(q))); if (t != null && K.isValid(t) && Math.abs(K.getVolume(t) - K.getVolume(q)) < 1e-9 * V0) return t; } catch (e) { mem(e); } return q; }; /* an edge fresh from a cut can keep a second, coarser line of its own, and the round on it fails */ const far = clean(K.cut(s, slab(-w))), nearer = clean(K.cut(s, slab(0))); /* what both share can come out empty where the cut is right */ if (far == null || nearer == null || Math.abs(K.getVolume(far) + K.getVolume(nearer) - V0) > 1e-7 * V0 || !K.isValid(far) || !K.isValid(nearer)) continue;
      const a = solve(nearer, L.filter((_, k) => Z[k] < 0), rest), b = a == null ? null : solve(far, L.filter((_, k) => Z[k] > 0), rest); if (b == null) continue; const o = X.tidy(K.fuse(a, b), true); if (o == null || !K.isValid(o) || X.solids(o).length !== X.solids(s).length || Math.abs(K.getVolume(o) - K.getVolume(a) - K.getVolume(b)) > 1e-7 * V0) continue; return o; }
    return null; };
  return solve(body, list.map(e => ({ e, r: R })), P);
}
// A hollow body whose rounds change their radius along the way: its inner skin is worked out from the outer one by the engine, and every later sum on such a skin takes seconds. As free-form faces of its own it is the same shape and quick
export const plainSkin = (X, s) => { const K = X.K; if (!K.getSubShapes(s, 'face').some(h => K.surfaceData(h).kind === 'offset')) return s; try { const t = K.generalTransform(s, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]); return K.isValid(t) && K.subShapeCount(t, 'face') === K.subShapeCount(s, 'face') ? t : s; } catch (e) { mem(e); return s; } };
