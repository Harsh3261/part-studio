// Replace face: the picked faces go, and the part grows or shrinks to another face, a plane or a curved sheet. The faces beside them are made longer or shorter.
import { add, cross, dot, len, mul, norm, sub, V, v3 } from './sheetfold.js';
import { moveAlone } from './moveface.js';
const mem = e => { if (/memory|unreachable/i.test(e?.message)) throw e; return null; }, tr = fn => { try { return fn(); } catch (e) { return mem(e); } }, no = m => { throw Object.assign(new Error(m), { say: 1 }); };
const SHORT = 'The new face does not reach over all of the picked one. Take a larger one', RUNS = 'The part cannot be brought to that face here: the faces beside the picked one do not reach it. Take another face, or pick the ones beside it too', ROUND = 'The rounds beside this face cannot be made again at the new one. Tap them too and they go, or put the fillet after this step';

const nOn = (K, h, p) => { const o = K.uvFromPoint(h, v3(p)); return norm(V(K.surfaceNormal(h, o.u, o.v))); };
// a face that is flat, though it is kept as a free surface, such as a side of a loft
const flatIn = (K, h) => { if (FLAT.has(h)) return FLAT.get(h); let f = null; const D = K.surfaceType(h); if (!['plane', 'cylinder', 'cone', 'sphere', 'torus'].includes(D)) { const P = spots(K, h), n = nOn(K, h, P[0]); if (P.every(p => dot(nOn(K, h, p), n) > 1 - 1e-11 && Math.abs(dot(sub(p, P[0]), n)) < 1e-7 * (1 + len(sub(P[1], P[2]))))) f = { p: P[0], n }; } FLAT.set(h, f); return f; }; let FLAT = new Map(); export const afresh = () => { FLAT = new Map(); };
export const offSurf = (K, h, p) => { const f = flatIn(K, h); if (f) return Math.abs(dot(sub(p, f.p), f.n)); try { return len(sub(p, V(K.projectPointOnFace(h, v3(p))))); } catch (e) { mem(e); return Infinity; } }; // the middle of a shaft has no nearest point on it
// some points of a face, in its middle and towards its corners
export const spots = (K, h) => { const B = K.uvBounds(h); return [[0.5, 0.5], [0.15, 0.2], [0.85, 0.3], [0.3, 0.85], [0.8, 0.8]].map(([a, b]) => V(K.pointOnSurface(h, B.uMin + (B.uMax - B.uMin) * a, B.vMin + (B.vMax - B.vMin) * b))); };
export const sameSurf = (K, a, b, t) => spots(K, a).every(p => offSurf(K, b, p) < t);
const inBox = (b, q, t) => q.every((v, i) => v > b.min[i] - t && v < b.max[i] + t);

// the whole surface that a face lies on, as far as S. Of a shaft, a ball or a ring only the half on the side of the face, or, when it goes all round, on the side of `to`
export function wide(K, h, S, to) {
  const D = K.surfaceData(h), B = K.uvBounds(h), at = V(K.projectPointOnFace(h, v3(to))), a = D.axis && norm(V(D.axis)), c = D.location && V(D.location), full = B.uMax - B.uMin > 5.2, m = V(K.pointOnSurface(h, (B.uMin + B.uMax) / 2, (B.vMin + B.vMax) / 2)), one = s => K.getSubShapes(s, 'face')[0] ?? s;
  if (D.kind === 'plane') { const n = norm(V(D.normal)), x = norm(cross(Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], n)), y = cross(n, x), P = [[-S, -S], [S, -S], [S, S], [-S, S]].map(([i, j]) => add(at, add(mul(x, i), mul(y, j)))); return K.makeFace(K.makeWire(P.map((p, i) => K.makeLineEdge(v3(p), v3(P[(i + 1) % 4]))))); }
  const out = p => { const w = sub(p, c), r = sub(w, mul(a, dot(w, a))); return len(r) > 1e-9 ? norm(r) : norm(cross(Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], a)); }, half = (e, u) => one(K.revolve(e, { point: v3(c), direction: v3(a) }, Math.PI)), line = (p, q) => K.makeLineEdge(v3(p), v3(q));
  if (['cylinder', 'cone', 'torus'].includes(D.kind)) {
    const u = out(full ? to : m), s = cross(u, a), pt = (r, z) => add(c, add(mul(s, r), mul(a, z))), z0 = dot(sub(at, c), a); // begun a quarter turn before the middle, so that it ends a quarter turn behind it
    if (D.kind === 'cylinder') return half(line(pt(D.radius, z0 - S), pt(D.radius, z0 + S)));
    if (D.kind === 'cone') { const k = Math.tan(D.semiAngle), r = z => D.refRadius + z * k, tip = -D.refRadius / k; let lo = z0 - S, hi = z0 + S; if (k > 0) lo = Math.max(lo, tip + 1e-6 * S); else hi = Math.min(hi, tip - 1e-6 * S); return half(line(pt(r(lo), lo), pt(r(hi), hi))); }
    const w = full && B.vMax - B.vMin > 5.2 ? to : m, o = add(c, mul(out(w), D.majorRadius)), q = sub(w, o), v = Math.atan2(dot(q, a), dot(q, out(w))), g = v0 => pt(D.majorRadius + D.minorRadius * Math.cos(v0), D.minorRadius * Math.sin(v0)); return half(K.makeArcEdge(v3(g(v - 1.5)), v3(g(v)), v3(g(v + 1.5))));
  }
  if (D.kind === 'sphere') { const f = B.uMax - B.uMin > 5.2 && B.vMax - B.vMin > 2.6, u = norm(sub(f ? to : m, c)), x = norm(cross(Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], u)), g = t => add(c, mul(add(mul(u, Math.cos(t)), mul(x, Math.sin(t))), D.radius)); return one(K.revolve(K.makeArcEdge(v3(g(0)), v3(g(0.8)), v3(g(1.56))), { point: v3(c), direction: v3(u) }, 2 * Math.PI)); }
  if (D.kind === 'bspline' && D.bspline) { const f = tr(() => K.nurbsSurface(D.bspline)); if (f) return one(f); }
  if (K.getSubShapes(h, 'wire').length > 1) { const f = tr(() => K.makeFaceOnSurface(h, K.outerWire(h))); if (f) return f; } return h;
}

// how far it is from a point to the surface along w: worked out for plain surfaces, straight against a net of triangles for the others
function meter(X, F, fine) {
  const K = X.K, G = F.map(h => { const D = K.surfaceData(h), B = K.uvBounds(h), m = V(K.pointOnSurface(h, (B.uMin + B.uMax) / 2, (B.vMin + B.vMax) / 2)), c = D.location && V(D.location), a = D.axis && norm(V(D.axis));
    if (D.kind === 'plane') { const n = norm(V(D.normal)); return (p, w) => { const d = dot(w, n); return Math.abs(d) < 1e-9 ? null : dot(sub(c, p), n) / d; }; }
    if (!['cylinder', 'sphere', 'cone'].includes(D.kind)) return null; const u = D.kind === 'sphere' ? norm(sub(V(K.pointOnSurface(h, B.uMin, Math.abs(B.vMin) > Math.abs(B.vMax) ? B.vMin : B.vMax)), c)) : (w => norm(sub(w, mul(a, dot(w, a)))))(sub(m, c)), tan = D.kind === 'cone' ? Math.tan(D.semiAngle) : 0, r = D.kind === 'cone' ? D.refRadius : D.radius, flat = v => a && D.kind !== 'sphere' ? sub(v, mul(a, dot(v, a))) : v;
    return (p, w) => { const q = sub(p, c), x = flat(q), y = flat(w), z = tan ? dot(q, a) : 0, g = tan ? dot(w, a) : 0, R = r + z * tan, A = dot(y, y) - (g * tan) ** 2, b = dot(x, y) - R * g * tan, C = dot(x, x) - R * R, L = []; if (Math.abs(A) < 1e-12) { if (Math.abs(b) > 1e-12) L.push(-C / 2 / b); } else { const d = b * b - A * C; if (d < 0) return null; const e = Math.sqrt(d); L.push((-b - e) / A, (-b + e) / A); } const ok = L.filter(t => r + (z + g * t) * tan > 0 && dot(add(x, mul(y, t)), u) > -1e-6 * r); return ok.length ? ok.sort((i, j) => Math.abs(i) - Math.abs(j))[0] : null; }; });
  const T = []; F.forEach((f, i) => { if (G[i]) return; const m = K.meshShape(f, fine), P = m.positions, I = m.indices; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => { const j = 3 * I[i + k]; return [P[j], P[j + 1], P[j + 2]]; }); T.push([a, sub(b, a), sub(c, a)]); } });
  // looked at along w the triangles lie in the boxes of a grid, so that few of them are tried
  const nets = new Map(), net = w => { const k = w.map(v => v.toFixed(9)).join(); let g = nets.get(k); if (g) return g; const x = norm(cross(Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], w)), y = cross(w, x), at = p => [dot(p, x), dot(p, y)], Q = T.map(([a, e, f]) => [at(a), at(add(a, e)), at(add(a, f))]), all = Q.flat(), lo = [0, 1].map(i => all.reduce((m, q) => Math.min(m, q[i]), Infinity)), hi = [0, 1].map(i => all.reduce((m, q) => Math.max(m, q[i]), -Infinity)), n = Math.max(1, Math.min(200, Math.ceil(Math.sqrt(T.length)))), cell = (v, i) => Math.max(0, Math.min(n - 1, Math.floor((v - lo[i]) / ((hi[i] - lo[i]) / n || 1)))), C = new Map(); Q.forEach((q, t) => { const r = [0, 1].flatMap(i => [cell(Math.min(...q.map(v => v[i])) - 1e-9, i), cell(Math.max(...q.map(v => v[i])) + 1e-9, i)]); for (let i = r[0]; i <= r[1]; i++) for (let j = r[2]; j <= r[3]; j++) { const k = i * n + j; (C.get(k) || C.set(k, []).get(k)).push(T[t]); } }); g = p => { const q = at(p); return C.get(cell(q[0], 0) * n + cell(q[1], 1)) || []; }; if (nets.size < 40) nets.set(k, g); return g; };
  return (p, w) => { let best = null; const near = t => { if (t != null && (best === null || Math.abs(t) < Math.abs(best))) best = t; }; for (const g of G) if (g) near(g(p, w)); if (T.length) for (const [a, e, g] of net(w)(p)) { const h = cross(w, g), d = dot(e, h); if (Math.abs(d) < 1e-14 * len(e) * len(g)) continue; const s = sub(p, a), u = dot(s, h) / d; if (u < -1e-7 || u > 1 + 1e-7) continue; const q = cross(s, e), v = dot(w, q) / d; if (v < -1e-7 || u + v > 1 + 1e-7) continue; near(dot(g, q) / d); } return best; };
}
// points all over a face, close enough together that nothing between them stands out
export function strewn(K, h, fine, step) { const m = K.meshShape(h, fine), P = m.positions, N = m.normals, I = m.indices, o = [], at = (A, i) => [A[3 * i], A[3 * i + 1], A[3 * i + 2]]; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => at(P, I[i + k])), [x, y, z] = [0, 1, 2].map(k => at(N, I[i + k])), n = Math.min(24, Math.ceil(Math.max(len(sub(a, b)), len(sub(b, c)), len(sub(c, a))) / step)); for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) { const k = [1 - (u + v) / n, u / n, v / n], mix = (p, q, r) => add(add(mul(p, k[0]), mul(q, k[1])), mul(r, k[2])); o.push([mix(a, b, c), norm(mix(x, y, z))]); } } return o; }
const netOf = (K, h, fine) => { const m = K.meshShape(h, fine), P = m.positions, N = m.normals, o = []; for (let i = 0; i < P.length; i += 3) o.push([[P[i], P[i + 1], P[i + 2]], [N[i], N[i + 1], N[i + 2]]]); return o; };

// pieces taken off and pieces put on. What comes out has to weigh as much as they say; where the engine drops one, another order is tried
export function fuseCut(X, b, cut, put) {
  const K = X.K, V0 = K.getVolume(b); const all = (f, L) => L.reduce((v, h) => v + K.getVolume(f(h)), 0), want = K.getVolume(b) - all(h => K.common(b, h), cut) + all(h => K.cut(h, b), put), good = r => r != null && Math.abs(K.getVolume(r) - want) < 1e-6 * V0 + 1e-6 * put.reduce((v, h) => v + K.getVolume(h), 0) && K.isValid(r), off = r => cut.length ? K.cutAll(r, cut) : r, on = r => put.length ? K.fuseAll([r, ...put]) : r, each = r => put.reduce((o, h) => K.fuse(o, h), r), sewn = r => X.solids(K.simplify(on(r)))[0]; for (const f of [r => on(off(r)), r => off(on(r)), r => each(off(r)), r => off(each(r)), r => each(cut.reduce((o, h) => K.cut(o, h), r)), sewn]) { const w = tr(() => f(b)); if (w == null) continue; for (const g of [() => X.tidy(w, true), () => X.tidy(w), () => X.tidy(K.healSolid(X.solids(w)[0], 1e-6)), () => X.tidy(K.sewAndSolidify(K.getSubShapes(w, 'face'), 1e-5), true)]) { const r = tr(g); if (good(r)) return r; } } return null; 
}

// s: one solid, L: the picked faces of it, T: the faces of the surface that takes their place, as large as it is known
function bring(X, s, L, T, q, o = {}) {
  const K = X.K, F = K.getSubShapes(s, 'face'), E = X.analyse(s, q).edges, idx = L.map(h => F.findIndex(g => K.isSame(g, h))), pick = new Set(idx), bb = X.bb(s), size = len(sub(bb.max, bb.min)), t = 1e-6 * size, fine = { linearDeflection: 2e-4 * size, angularDeflection: 0.05 }, far = meter(X, T, fine), V0 = K.getVolume(s);
  const beside = [...new Set(E.filter(e => pick.has(e.f[0]) !== pick.has(e.f[1])).map(e => pick.has(e.f[0]) ? e.f[1] : e.f[0]))], pts = L.map(h => strewn(K, h, fine, size / 25)), mid = norm(pts.flat().reduce((a, [, n]) => add(a, n), [0, 0, 0])), ns = beside.map(i => spots(K, F[i]).map(p => nOn(K, F[i], p)));
  // walls that all run one way: the face is pushed along them, whatever its shape
  const W = [mid]; for (let i = 0; i < beside.length && W.length < 40; i++) { const D = K.surfaceData(F[beside[i]]); if (D.kind === 'cylinder') W.push(norm(V(D.axis))); for (let j = i + 1; j < beside.length; j++) { const c = cross(ns[i][0], ns[j][0]); if (len(c) > 1e-3) W.push(norm(c)); } }
  let way = null; for (const w0 of W) { if (!ns.every(N => N.every(n => Math.abs(dot(n, w0)) < 1e-7))) continue; const g = dot(w0, mid), w = g < 0 ? mul(w0, -1) : w0; if (Math.abs(g) > 0.05 && L.every(h => spots(K, h).every(p => dot(nOn(K, h, p), w) > -1e-6))) { way = w; break; } }
  o.way = way; const span = w => { let lo = Infinity, hi = -Infinity, miss = 0; for (const P of pts) for (const [p, n] of P) { const d = far(p, w || n); if (d == null) miss++; else { lo = Math.min(lo, d); hi = Math.max(hi, d); } } return { lo, hi, miss }; }, A = span(way); if (!isFinite(A.lo)) no(SHORT); if (Math.max(Math.abs(A.lo), Math.abs(A.hi)) < 10 * t && !A.miss) return s;
  const pad = 0.02 * size + 0.15 * (A.hi - A.lo), w = way || mid;
  // a piece of the column lies wholly on one side of the new face, or that face does not go all the way through
  const side = h => { let a = 0, b = 0; for (const [p] of netOf(K, h, fine).concat(strewn(K, h, { linearDeflection: 5e-3 * size, angularDeflection: 0.3 }, size / 12))) { const d = far(p, w); if (d == null) continue; a = Math.min(a, d); b = Math.max(b, d); } const g = 5e-4 * size; if (Math.max(-a, b) < 10 * t) return 0; if (-a > g && b > g) no(SHORT); return b > -a ? 1 : -1; }, parts = b => { const S = X.solids(b), all = S.reduce((v, h) => v + K.getVolume(h), 0); return S.flatMap(h => X.solids(K.split(h, T))).filter(h => K.getVolume(h) > 1e-9 * Math.max(all, 1e-3 * V0)); };
  const join = (b, cut, put) => fuseCut(X, b, cut, put);
  if (way) {
    const up = A.hi > t ? L.flatMap(h => parts(K.extrude(h, ...mul(w, A.hi + pad)))) : [], dn = A.lo < -t || A.miss ? L.flatMap(h => parts(K.extrude(h, ...mul(w, A.lo - pad)))) : [], r = join(s, dn.filter(h => side(h) < 0), up.filter(h => side(h) > 0)); return r;
  }
  // walls that lean: the part is made too high and too low by moving the face, and what lies between is cut at the new one
  const go = d => tr(() => moveAlone(X, s, L, d, q, RUNS)); let hi = null, lo = null; const high = () => { for (const k of [1, 1.6, 0.6, 2.5, 0.35]) { const d = A.hi * k + pad * k, o = go(d); if (!o) continue; try { const c = parts(K.cut(o, s)); for (const h of c) side(h); if (c.some(h => side(h) < 0)) return { o, c }; } catch (e) { if (!e.say) throw e; } } return null; };
  if (A.hi > t) { hi = high(); if (!hi) no(RUNS); } if (A.lo < -t) { for (const k of [1, 1.3, 1.1]) { const o = go((A.lo - pad) * k); if (!o) continue; lo = { o, c: parts(K.cut(s, o)) }; break; } if (!lo) { /* so deep that nothing would be left under it: then the new face goes right through the part */ const P = parts(s), k = P.filter(h => side(h) > 0); if (P.length !== 2 || k.length !== 1) no(RUNS); lo = { o: k[0], c: [] }; } }
  const base = lo ? lo.o : s; return join(base, [], [...(lo ? lo.c.filter(h => side(h) > 0) : []), ...(hi ? hi.c.filter(h => side(h) > 0) : [])]);
}

// what may be there afterwards: the faces that were not picked, each on its own surface, the new one, and rounds that were made again
function check(X, s, r, F, pick, T, q, rad, near, way) {
  const K = X.K, bb = X.bb(s), size = len(sub(bb.max, bb.min)), t = 2e-5 * size; if (r == null || !K.isValid(r) || !(K.getVolume(r) > 1e-9 * K.getVolume(s))) return 'none'; if (X.solids(r).length !== 1) return 'parts';
  const R = K.getSubShapes(X.solids(r)[0], 'face'), free = i => !['plane', 'cylinder', 'cone', 'sphere', 'torus'].includes(K.surfaceType(F[i])) && spots(K, F[i]), along = (h, i) => { const S = way && free(i); return S && spots(K, h).every(p => S.some(z => offSurf(K, F[i], add(p, mul(way, dot(sub(z, p), way)))) < t)); }, own = R.map(h => T.some(g => sameSurf(K, h, g, t)) ? -1 : F.findIndex((g, i) => !pick.has(i) && (sameSurf(K, h, g, t) || along(h, i)))), fresh = []; if (!own.some(i => i === -1)) return 'none'; R.forEach((h, i) => { if (own[i] !== -1) return; if (F.some((g, j) => !pick.has(j) && K.isSame(g, h))) return; fresh.push(i); });
  for (const [i, h] of R.entries()) if (own[i] < 0 && !T.some(g => sameSurf(K, h, g, t))) { const D = K.surfaceData(h), k = D.kind === 'torus' ? D.minorRadius : D.radius; if (!rad.size) return 'moved'; if (k != null ? ![...rad].some(v => Math.abs(v - k) < 1e-4 * v + t) : D.kind === 'plane') return 'moved'; }
  // faces that lie clear of it are as they were
  const S = R.map(h => [K.getSurfaceArea(h), V(K.getSurfaceCenterOfMass(h))]), B = near.map(h => X.bb(h)), hit = b => B.some(o => o.min.every((v, k) => v < b.max[k] + t && o.max[k] > b.min[k] - t)), E = X.analyse(s, q).edges, next = new Set(pick); for (const e of E) if (e.f.some(i => pick.has(i))) e.f.forEach(i => next.add(i));
  for (const [i, h] of F.entries()) { if (next.has(i) || hit(X.bb(h)) || T.some(g => sameSurf(K, h, g, t))) continue; const a = K.getSurfaceArea(h), c = V(K.getSurfaceCenterOfMass(h)); if (!S.some(([x, y]) => Math.abs(x - a) < 1e-5 * a + t && len(sub(y, c)) < 10 * t)) return 'moved'; }
  // no edge as thin as a knife that was not there: the new face has run into a round
  const thin = o => X.analyse(o, q).edges.filter(e => dot(e.n1, e.n2) < -0.9995); if (thin(r).length > thin(s).length) return 'knife'; return '';
}
const WORDS = { none: RUNS, parts: 'The part would fall into pieces there. Take another face', moved: 'That would change faces that are not picked. Pick them too, or take another face', knife: 'The new face runs into a round there. Pick that round too, or put the fillet after this step' };

export function refaced(X, s, L, T, q) {
  FLAT = new Map(); // handles are given out anew
  const K = X.K, F = K.getSubShapes(s, 'face'), E = X.analyse(s, q).edges, idx = L.map(h => F.findIndex(g => K.isSame(g, h))), pick = new Set(idx), V0 = K.getVolume(s), last = [];
  const region = r => { const o = []; for (const h of [tr(() => K.cut(r, s)), tr(() => K.cut(s, r))]) if (h != null) o.push(...X.solids(h).filter(g => K.getVolume(g) > 1e-9 * V0)); return o; };
  const smooth = i => E.filter(e => e.smooth && e.f[0] !== e.f[1] && e.f.includes(i)).map(e => e.f[0] === i ? e.f[1] : e.f[0]), kind = F.map(h => K.surfaceData(h)), small = i => ['cylinder', 'torus', 'sphere'].includes(kind[i].kind);
  // rounds that join the picked faces to those beside them, and what joins those rounds
  const R = new Set(), todo = [...pick]; while (todo.length) { const i = todo.pop(); for (const j of smooth(i)) if (!pick.has(j) && !R.has(j) && small(j) && smooth(j).length >= 2) { R.add(j); todo.push(j); } } const first = [...pick].flatMap(smooth).filter(j => !pick.has(j));
  const plain = () => { const o = {}, r = bring(X, s, L, T, q, o); if (r === s) return s; const w = check(X, s, r, F, pick, T, q, new Set(), region(r), o.way); if (w) no(WORDS[w]); return X.solids(r)[0]; };
  if (!first.length || !first.some(small)) return plain();
  // a wall that is round itself and runs on smoothly is no round to be made again
  try { return plain(); } catch (e) { mem(e); last.push(e); }
  if (![...first].every(j => R.has(j))) throw last[0];
  // the rounds are taken off, the face is replaced, and the edges between the same faces are rounded again
  const near = new Set(first); for (let k = 0; k < 2; k++) for (const j of [...R]) { const N = smooth(j); if (!near.has(j) && kind[j].kind === 'sphere' && N.filter(i => near.has(i)).length > 1) near.add(j); }
  for (const O of near.size === R.size ? [R] : [near, R]) { const r = again(O); if (r) return r; } no(ROUND);
  function again(O) {
    const b = tr(() => X.solids(K.defeature(s, [...O].map(j => F[j]), 1e-4))[0]); if (b == null || !K.isValid(b)) return null; const S = K.getSubShapes(b, 'face'), bb = X.bb(s), size = len(sub(bb.max, bb.min)), t = 1e-5 * size; if (S.length !== F.length - O.size) return null;
    const host = S.map(h => { const M = F.map((g, i) => i).filter(i => !O.has(i) && sameSurf(K, h, F[i], t)); return M.length < 2 ? M[0] ?? -1 : M.sort((x, y) => K.distanceBetween(h, F[x]) - K.distanceBetween(h, F[y]) || len(sub(V(K.getSurfaceCenterOfMass(F[x])), V(K.getSurfaceCenterOfMass(h)))) - len(sub(V(K.getSurfaceCenterOfMass(F[y])), V(K.getSurfaceCenterOfMass(h)))))[0]; }); if (host.includes(-1)) return null;
    const P = S.filter((_, i) => pick.has(host[i])); if (P.length !== pick.size) return null; const go = {}, m = tr(() => bring(X, b, P, T, q, go)); if (m == null || m === b || !K.isValid(m) || X.solids(m).length !== 1) return null;
    // which edges were round, and by how much: those of the bare part that no sharp edge of the first one lies on
    const half = e => e.pts.length > 2 ? e.pts[e.pts.length >> 1] : mul(add(e.pts[0], e.pts[1]), 0.5), eh = K.getSubShapes(s, 'edge'), was = []; for (const e of X.analyse(b, q).edges) { if (e.smooth) continue; const p = half(e), v = K.makeVertex(...p); if (E.some(o => !o.smooth && K.distanceBetween(v, eh[o.i]) < 5 * t)) continue; const j = [...O].filter(j => kind[j].kind !== 'sphere').map(j => [K.distanceBetween(v, F[j]), j]).sort((x, y) => x[0] - y[0])[0]; if (!j) return null; was.push({ p, r: kind[j[1]].kind === 'torus' ? kind[j[1]].minorRadius : kind[j[1]].radius, a: e.f.map(i => host[i]), end: e.pts }); }
    const m1 = X.solids(m)[0], M = K.getSubShapes(m1, 'face').map(h => T.some(g => sameSurf(K, h, g, 2 * t)) ? 'T' : F.map((g, i) => i).filter(i => !O.has(i) && !pick.has(i) && sameSurf(K, h, F[i], 2 * t))), ok = (x, a) => pick.has(a) ? x === 'T' : x !== 'T' && x.includes(a), by = new Map(), me = K.getSubShapes(m1, 'edge');
    for (const e of X.analyse(m1, q).edges) { if (e.smooth) continue; const p = half(e), C = was.filter(o => (ok(M[e.f[0]], o.a[0]) && ok(M[e.f[1]], o.a[1])) || (ok(M[e.f[0]], o.a[1]) && ok(M[e.f[1]], o.a[0]))).map(o => [len(sub(o.p, p)), o]).sort((x, y) => x[0] - y[0]); if (C.length) { const r = +C[0][1].r.toPrecision(9); (by.get(r) || by.set(r, []).get(r)).push(me[e.i]); } } if (!by.size) return null;
    const lens = [...by].sort((x, y) => y[0] - x[0]), H = lens.flatMap(([, L]) => L), rr = lens.flatMap(([r, L]) => L.map(() => r)); const r = tr(() => X.solids(K.fillet(m1, H, rr.every(v => v === rr[0]) ? rr[0] : rr))[0]); if (r == null || !K.isValid(r)) return null;
    const w = check(X, s, r, F, new Set([...pick, ...O]), T, q, new Set(rr), region(r), go.way); if (w) { last.push(new Error(WORDS[w])); return null; } return r;
  }
}
