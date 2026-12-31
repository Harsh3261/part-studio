// Reads a path out of a part, for a mate that lets a point run along it: a run of edges, or a line drawn in one of its sketches. Lines and arcs come out exactly, any other curve as places at even steps.
// Everything goes out in mm, in the axes of the part
import { unitK } from './units.js';
import { chainsOf } from './skx.js';
import { bulgeArc, bezPt, bezDir, splineBez, bezOf, expandFillets } from './curves.js';
import { pathFrom } from './path.js';
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => mul(a, 1 / (len(a) || 1));
const V = p => [p.x, p.y, p.z], near = (a, b) => len(sub(a, b)) < 1e-4, segD = (p, P) => { let b = Infinity; for (let i = 1; i < P.length; i++) { const v = sub(P[i], P[i - 1]), t = Math.max(0, Math.min(1, dot(sub(p, P[i - 1]), v) / (dot(v, v) || 1))); b = Math.min(b, len(sub(p, add(P[i - 1], mul(v, t))))); } return b; };
const G5 = [[0, 128 / 225], [0.5384693101056831, 0.47862867049936647], [-0.5384693101056831, 0.47862867049936647], [0.906179845938664, 0.23692688505618908], [-0.906179845938664, 0.23692688505618908]];
// a curve given by its place and its slope, written down at even steps of its length. The steps are so short that what lies between them is right to a hundred-thousandth of a millimetre
export function evenly(at, slope, t0, t1) {
  const M = 96, T = [t0], S = [0], v = t => len(slope(t)), part = (a, b) => { const h = (b - a) / 2, m = (a + b) / 2; let s = 0; for (const [x, w] of G5) s += w * v(m + h * x); return s * h; }; let bend = 0, d0 = unit(slope(t0)); for (let i = 1; i <= M; i++) { const t = t0 + (t1 - t0) * i / M, d = unit(slope(t)); bend += Math.acos(Math.max(-1, Math.min(1, dot(d0, d)))); d0 = d; T.push(t); S.push(S[i - 1] + part(T[i - 1], t)); }
  const L = S[M], n = Math.max(12, Math.min(600, Math.ceil(bend / 0.05))), P = []; let j = 0; for (let k = 0; k <= n; k++) { const s = L * k / n; while (j < M - 1 && S[j + 1] < s) j++; let t = T[j] + (T[j + 1] - T[j]) * (s - S[j]) / (S[j + 1] - S[j] || 1); for (let i = 0; i < 8; i++) { const e = S[j] + part(T[j], t) - s; if (Math.abs(e) < 1e-11 * (1 + L)) break; t -= e / v(t); } if (!k) t = t0; if (k === n) t = t1; P.push([...at(t), ...unit(slope(t))].map(x => +x.toFixed(9))); } return { P, h: L / n };
}
const turned = g => g.P ? { P: g.P.slice().reverse().map(p => [p[0], p[1], p[2], -p[3], -p[4], -p[5]]), h: g.h } : g.c ? { c: g.c, r: g.r, w: g.w, u: add(mul(g.u, Math.cos(g.w)), mul(g.v, Math.sin(g.w))), v: sub(mul(g.u, Math.sin(g.w)), mul(g.v, Math.cos(g.w))) } : { a: g.b, b: g.a };
const round = v => v.map(x => +x.toFixed(9) + 0), tidy = g => g.P ? g : g.c ? { c: round(g.c), u: g.u.map(x => +x.toFixed(14) + 0), v: g.v.map(x => +x.toFixed(14) + 0), r: +g.r.toFixed(9), w: g.w } : { a: round(g.a), b: round(g.b) };
// one edge of a solid or of a wire
function ofEdge(K, h) {
  const c = K.curveData(h), at = t => V(K.curvePointAtParam(h, t)), a = c.first, b = c.last; if (c.kind === 'line') return { a: at(a), b: at(b) };
  if (c.kind === 'circle') { const o = V(c.center), n = unit(V(c.axis)), u = unit(sub(at(a), o)), w = Math.abs(b - a), v = cross(n, u), m = sub(at(a + (b - a) * Math.min(0.5, 0.5 / w)), o); return { c: o, u, v: dot(m, v) < 0 ? mul(v, -1) : v, r: c.radius, w: Math.min(w, 2 * Math.PI) }; }
  const e = (b - a) * 1e-4, D = t => { const p = Math.max(a, Math.min(b, t - e)), q = Math.max(a, Math.min(b, t + e)); if (q - p > 1.99 * Math.abs(e)) return mul(sub(at(q), at(p)), 1 / (q - p)); const s = t - a < b - t ? 1 : -1; return mul(sub(add(mul(at(t + s * e), 4), mul(at(t), -3)), at(t + 2 * s * e)), s / 2 / e); }; return evenly(at, D, a, b);
}
// pieces that meet end to end, put into one row and the right way round
function inRow(L) { const e = g => { const G = pathFrom([g]); return [G.at(0).p, G.at(G.L * (G.closed ? 0 : 1)).p]; }, left = L.slice(1), out = [L[0]]; let [a, b] = e(L[0]); while (left.length) { let ok = false; for (let i = 0; i < left.length && !ok; i++) { const [p, q] = e(left[i]), g = left[i]; if (near(p, b)) { out.push(g); b = q; } else if (near(q, b)) { out.push(turned(g)); b = p; } else if (near(q, a)) { out.unshift(g); a = p; } else if (near(p, a)) { out.unshift(turned(g)); a = q; } else continue; left.splice(i, 1); ok = true; } if (!ok) return null; } return out; }
// a sketch: every line of it that hangs together
function ofSketch(X, s, u) {
  const M = s.M, go = (x, y) => [0, 4, 8].map(i => (M[i] * x + M[i + 1] * y + M[i + 3]) * u), way = (x, y) => [0, 4, 8].map(i => M[i] * x + M[i + 1] * y), out = [], bez = z => evenly(t => go(...bezPt(z, t)), t => { const d = bezDir(z, t); return mul(way(d[0], d[1]), u); }, 0, 1);
  const line = (a, b, k) => { if (!k) return { a: go(a[0], a[1]), b: go(b[0], b[1]) }; const g = bulgeArc(a, b, k), d = [(a[0] - g.c[0]) / g.r, (a[1] - g.c[1]) / g.r], q = Math.sign(k); return { c: go(...g.c), u: way(...d), v: mul(way(-d[1], d[0]), q), r: g.r * u, w: Math.abs(g.sweep) }; };
  if (s.P3) { const R = s.P3.map(p => p.run).filter(Boolean); if (R.length) out.push(inRow(X.K.getSubShapes(X.spaceWire(R).wire, 'edge').map(h => scale(ofEdge(X.K, h), u)))); return out.filter(Boolean); }
  const E = (s.ents || []).filter(e => !e.con && !e.txt); for (const c of chainsOf(E)) out.push(c.segs.flatMap(q => q.z ? q.z.map(bez) : [line(q.a, q.b, q.k)]));
  for (const e of E) { if (e.t === 'circle' && e.d > 0) out.push([{ c: go(...e.c), u: way(1, 0), v: way(0, 1), r: e.d / 2 * u, w: 2 * Math.PI }]); else if (e.t === 'poly' && e.pts?.length > 1) { const P = expandFillets(e.pts); out.push(P.map((p, i) => line(p, P[(i + 1) % P.length], Math.abs(p[3] || 0) > 1e-6 ? p[3] : 0)).filter(g => g.c || len(sub(g.a, g.b)) > 1e-7)); } else if (e.t === 'spline' && !e.open && e.pts?.length > 2) out.push((e.ctl ? bezOf(e) : splineBez(e.pts)).map(bez)); }
  return out.filter(c => c.length);
}
const scale = (g, u) => u === 1 ? g : g.P ? { P: g.P.map(p => [p[0] * u, p[1] * u, p[2] * u, p[3], p[4], p[5]]), h: g.h * u } : g.c ? { ...g, c: mul(g.c, u), r: g.r * u } : { a: mul(g.a, u), b: mul(g.b, u) };
// q: a tapped place, or ref: the edge found before. how: 'run' goes on over every edge that carries on smoothly, 'one' takes this edge only; more: further edges that join on. sk: a step with a sketch instead, n: which of its lines.
// was: { p, dir }: where the path began and which way it went, so that it keeps its beginning after a size has changed
export const readPath = (X, doc, meshes, o, fits) => X.holding(() => {
  const K = X.K, sks = o.sk || o.list ? [] : undefined, body = X.build(doc, { meshes, fits, returnBody: true, sketches: sks }).body, mark = K.checkpoint(); try {
    let segs, refs = null, n = 0, of = 0, name = '';
    if (o.list) return { list: sks.filter(s => s.P3?.some(p => p.run) || s.ents?.some(e => !e.con && !e.txt && ['path', 'poly', 'circle', 'spline'].includes(e.t))).map(s => ({ id: s.id, name: s.name })) };
    if (o.sk) { const s = sks.find(q => q.id === o.sk); if (!s) return { miss: 'That sketch is gone' }; const C = ofSketch(X, s, unitK(doc.units)); of = C.length; name = s.name; if (!of) return { miss: `“${s.name}” has no line that a point could follow` }; n = Math.min(Math.max(0, o.n || 0), of - 1); if (o.n == null && of > 1) n = C.map((c, i) => [pathFrom(c).L, i]).sort((a, b) => b[0] - a[0])[0][1]; segs = C[n]; }
    else {
      if (body == null) return { miss: 'There is no solid with edges yet' }; const { A, bb } = X.faceList(body, { q: [0.04, 0.2] }), E = A.edges.filter(e => !e.smooth).map(e => ({ e, k: e.line ? 'line' : 'curve', mid: e.mid, dir: e.d, n: e.line ? [e.n1, e.n2] : null, len: e.len, cv: e.convex, eb: [0, 1].map(s => [0, 1, 2].map(i => Math[s ? 'max' : 'min'](...e.pts.map(p => p[i])))), dist: x => segD(x, e.pts) })), far = Math.max(1, 0.02 * len(sub(bb.max, bb.min))), all = K.getSubShapes(body, 'edge');
      const want = [o.ref || o.q, ...(o.more || [])], hit = [], F = []; want.forEach((w, i) => { const r = X.match(E, [w], bb, i || o.ref ? Array.isArray(w) ? Math.max(o.tol || 1, 1) : far : o.tol || 1); if (r.hit[0] && !hit.includes(r.hit[0])) { hit.push(r.hit[0]); F.push(r.refs[0]); } else if (!r.hit[0]) F.push(null); }); if (!F[0]) return { miss: o.ref ? 'The edge of the path is gone' : 'Tap an edge' }; if (F.includes(null)) return { miss: 'One of the edges of the path is gone' };
      const got = new Map(), of1 = c => { let g = got.get(c); if (!g) { g = ofEdge(K, all[c.e.i]); const G = pathFrom([g]); got.set(c, g = { g, a: G.at(0), b: G.at(G.closed ? 0 : G.L), ring: G.closed }); } return g; }, list = hit.slice();
      if (o.how !== 'one' && !(o.more || []).length && !of1(hit[0]).ring) for (const way of ['b', 'a']) { let c = hit[0], end = of1(c)[way].p, out = mul(of1(c)[way].t, way === 'b' ? 1 : -1); for (let k = 0; k < 2000; k++) { let best = null; for (const d of E) { if (list.includes(d) || !['0', String(d.e.pts.length - 1)].some(i => len(sub(d.e.pts[i], end)) < 0.05)) continue; const g = of1(d); if (g.ring) continue; for (const [p, q, s] of [['a', 'b', 1], ['b', 'a', -1]]) { if (!near(g[p].p, end)) continue; const t = dot(mul(g[p].t, s), out); if (t > 0.9999 && (!best || t > best.t)) best = { d, t, end: g[q].p, out: mul(g[q].t, s) }; } } if (!best) break; list.push(best.d); ({ end, out } = best); } }
      segs = inRow(list.map(c => of1(c).g)); if (!segs) return { miss: 'The edges do not run on from each other. Tap one that meets an end of the path' }; refs = F; of = list.length;
    }
    if (!segs) return { miss: 'This path does not hang together' }; let G = pathFrom(segs); if (!G) return { miss: 'This path has no length' };
    if (o.was?.p) { const flip = G.closed ? o.was.dir && dot(G.at(0).t, o.was.dir) < 0 : len(sub(G.at(G.L).p, o.was.p)) < len(sub(G.at(0).p, o.was.p)) - 1e-6; if (flip) segs = segs.slice().reverse().map(turned); if (flip) G = pathFrom(segs); }
    return { segs: segs.map(tidy), refs, n, of, name, L: G.L, closed: G.closed, p: G.at(0).p, dir: G.at(0).t };
  } finally { X.free(mark); }
});
