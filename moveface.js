// Move face: only what was picked moves. A round that joins it to a face beside it is taken off, and put on again where the two meet then.
import { add, cross, dot, len, mul, norm, sub, V, v3 } from './sheetfold.js';
const near = (a, b, t = 1e-5) => Math.abs(a - b) <= t, STAY = '“Faces that run on from it”';
export const ALONE = `This face runs on smoothly into the one beside it, so it cannot move by itself. Pick both, or choose “Go along” under ${STAY}`;
const OTHER = `That would move a face that is not picked as well. Pick it too, try a smaller distance, or choose “Go along” under ${STAY}`;

// what a face lies on, so that it is known again in another solid: a plane by its normal and height, a cylinder by its axis and radius, a cone, ball or ring by its sizes and its middle
function lies(K, h) {
  const D = K.surfaceData(h), B = K.uvBounds(h), u = (B.uMin + B.uMax) / 2, v = (B.vMin + B.vMax) / 2, p = V(K.pointOnSurface(h, u, v)), n = V(K.surfaceNormal(h, u, v)), q = { k: D.kind, p, n, h };
  if (D.kind === 'plane') q.d = dot(p, n); if (D.axis) q.a = norm(V(D.axis)); if (D.location) q.c = V(D.location);
  if (D.kind === 'cylinder') { q.o = sub(q.c, mul(q.a, dot(q.c, q.a))); q.r = D.radius; q.at = dot(q.c, q.a); q.B = B; } if (D.kind === 'torus') { q.r = D.minorRadius; q.R = D.majorRadius; } if (D.kind === 'sphere') q.r = D.radius; if (D.kind === 'cone') { q.w = D.semiAngle; q.t = add(q.c, mul(q.a, -D.refRadius / Math.tan(D.semiAngle))); } return q;
}
const alike = (a, b, t) => { if (a.k !== b.k) return false; const one = () => Math.abs(dot(a.a, b.a)) > 1 - 1e-7; switch (a.k) { case 'plane': return dot(a.n, b.n) > 1 - 1e-7 && near(a.d, b.d, t); case 'cylinder': return near(a.r, b.r, t) && one() && len(sub(a.o, b.o)) < t; case 'torus': return near(a.r, b.r, t) && near(a.R, b.R, t) && one() && len(sub(a.c, b.c)) < t; case 'sphere': return near(a.r, b.r, t) && len(sub(a.c, b.c)) < t; case 'cone': return near(Math.abs(a.w), Math.abs(b.w), 1e-6) && one() && len(sub(a.t, b.t)) < 10 * t; } return false; };
const back = q => q.k === 'plane' ? { ...q, n: mul(q.n, -1), d: -q.d } : q; // the same plane, seen from the other side: a step that was passed looks the other way
const moved = (q, d) => q.k === 'plane' ? { ...q, d: q.d + d, p: add(q.p, mul(q.n, d)) } : q.k === 'cylinder' ? (() => { const w = sub(q.p, q.o), out = dot(sub(w, mul(q.a, dot(w, q.a))), q.n) > 0; return { ...q, r: q.r + (out ? d : -d), p: add(q.p, mul(q.n, d)) }; })() : { ...q, p: add(q.p, mul(q.n, d)) };

// a face that came level with its neighbour leaves faces of no height behind: they go, and the two become one
export function shut(X, s) {
  const K = X.K, F = K.getSubShapes(s, 'face'), A = F.map(h => K.getSurfaceArea(h)), all = A.reduce((a, b) => a + b, 0), G = F.filter((_, i) => A[i] > 1e-10 * all); if (G.length === F.length || !G.length) return s;
  const V0 = K.getVolume(s), good = q => q != null && K.isSolid(q) && K.isValid(q) && Math.abs(K.getVolume(q) - V0) < 1e-6 * Math.abs(V0); for (const t of [1e-5, 1e-4]) { try { let q = K.sewAndSolidify(G, t); if (!good(q)) continue; try { const u = K.unifySameDomain(q); if (good(u)) q = u; } catch (e) { if (/memory/i.test(e.message)) throw e; } return q; } catch (e) { if (/memory/i.test(e.message)) throw e; } } return s;
}

// a flat face grown into a block, or a block cut away under it. Only where the walls beside it stand square to it, so that they simply go on
function block(X, s, h, d, E, F) {
  const K = X.K, q = lies(K, h), i = F.findIndex(g => K.isSame(g, h)); for (const e of E) { if (!e.f.includes(i)) continue; const o = lies(K, F[e.f[0] === i ? e.f[1] : e.f[0]]); if (!(o.k === 'plane' ? Math.abs(dot(o.n, q.n)) < 1e-6 : o.k === 'cylinder' && Math.abs(dot(o.a, q.n)) > 1 - 1e-7)) return null; }
  const b = K.extrude(h, ...mul(q.n, d)), r = X.tidy(d > 0 ? K.fuseAll([s, b]) : K.cut(s, b), true); return r != null && X.solids(r).length === 1 && K.isValid(r) && Math.abs(Math.abs(K.getVolume(r) - K.getVolume(s)) - 0) > 1e-9 * K.getVolume(s) ? X.solids(r)[0] : null;
}

// one full round wall, of a hole or a boss, made wider or narrower by itself: material of its own height is taken away or put on. It asks nothing of the rest of the part
function wall(X, s, h, d, E, F, m = 0) {
  const K = X.K, q = lies(K, h), i = F.findIndex(g => K.isSame(g, h)); if (q.k !== 'cylinder' || q.B.uMax - q.B.uMin < 2 * Math.PI - 1e-6) return null;
  const w = sub(q.p, q.o), hole = dot(sub(w, mul(q.a, dot(w, q.a))), q.n) < 0, r = q.r + (hole ? -d : d); if (!(r > 1e-6)) return null; const lo = q.at + q.B.vMin, hi = q.at + q.B.vMax, big = Math.max(r, q.r), my = E.filter(e => e.f.includes(i)), level = my.length && my.every(e => { const T = e.pts.map(p => dot(p, q.a)); return T.every(v => near(v, lo, 1e-5 * big + 1e-6)) || T.every(v => near(v, hi, 1e-5 * big + 1e-6)); });
  const x = Math.abs(q.a[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], u = norm(cross(x, q.a)), v = cross(q.a, u), bar = (R, a, b) => { const o = add(q.o, mul(q.a, a)); return K.transform(K.makeCylinder(R, b - a), [u[0], v[0], q.a[0], o[0], u[1], v[1], q.a[1], o[1], u[2], v[2], q.a[2], o[2]]); };
  let o; if (level) { const pipe = () => K.cut(bar(big, lo, hi), bar(Math.min(r, q.r), lo, hi)); o = hole ? r > q.r ? K.cut(s, bar(r, lo, hi)) : K.fuse(s, pipe()) : r > q.r ? K.fuse(s, pipe()) : K.cut(s, pipe()); }
  else { if (!hole) return null; const g = K.defeature(s, [h], 1e-4), more = m * Math.max(0, r - q.r) + 1e-3 * big, end = t => my.some(e => e.convex && Math.abs(dot(e.mid, q.a) - t) < (hi - lo) / 2) ? more : 0; if (!K.isValid(g) || !(K.getVolume(g) > K.getVolume(s))) return null; o = K.cut(g, bar(r, lo - end(lo), hi + end(hi))); }
  o = X.tidy(o, true); return o != null && X.solids(o).length === 1 && K.isValid(o) ? X.solids(o)[0] : null;
}

// s: one solid, L: the picked faces of it, each { h, n }, d: how far out of the part. q: how fine it is looked at. may: 'stretch' is allowed for flat faces
export function moveAlone(X, s, L, d, q, bad) {
  const K = X.K, out = e => { if (/memory/i.test(e?.message)) throw e; return null; }, tr = fn => { try { return fn(); } catch (e) { return out(e); } }, F = K.getSubShapes(s, 'face'), E = X.analyse(s, q).edges, Q = F.map(h => lies(K, h)), t = 1e-6 * Math.max(1, ...F.slice(0, 1).map(() => { const b = X.bb(s); return len(sub(b.max, b.min)); })), idx = L.map(h => F.findIndex(g => K.isSame(g, h))), pick = new Set(idx), flat = idx.every(i => Q[i].k === 'plane');
  const next = i => E.filter(e => e.smooth && e.f[0] !== e.f[1] && e.f.includes(i)).map(e => ({ e, j: e.f[0] === i ? e.f[1] : e.f[0] }));
  // a round between two faces: smooth on both sides, along straight lines for a cylinder. What it joins is a face of its own
  const isRound = j => { const o = Q[j], N = next(j); if (o.k === 'cylinder') return N.filter(({ e }) => { const a = sub(e.pts[e.pts.length - 1], e.pts[0]); return len(a) > 1e-9 && Math.abs(dot(norm(a), o.a)) > 1 - 1e-6 && near(e.len, len(a), 1e-4 * e.len + 1e-6); }).length >= 2; return (o.k === 'torus' || o.k === 'sphere') && N.length >= 1; };
  const R = new Set(), hosts = new Set(), todo = [...pick]; while (todo.length) { const i = todo.pop(); for (const { j } of next(i)) { if (pick.has(j) || R.has(j) || hosts.has(j)) continue; if (isRound(j)) { R.add(j); todo.push(j); } else hosts.add(j); } }
  const want = idx.map(i => moved(Q[i], d)), T = 20 * t, had = (o, S) => S.some(g => alike(o, g, T)), rad = [...R].flatMap(j => hosts.size ? [Q[j].r] : [Q[j].r, Q[j].r + d, Math.abs(Q[j].r - d)]); /* a round between two picked faces moves with them */
  // where the picked faces were, and where they go: what lies outside, and touches nothing that was made anew, has to be as it was
  const boxes = idx.map(i => { const b = X.bb(F[i]), c = Q[i].k === 'plane' ? mul(Q[i].n, d) : null, e = c ? 0 : Math.abs(d); return { lo: b.min.map((v, k) => v + (c ? Math.min(0, c[k]) : -e) - T), hi: b.max.map((v, k) => v + (c ? Math.max(0, c[k]) : e) + T) }; }), clear = i => { const b = X.bb(F[i]); return boxes.every(B => b.min.some((v, k) => v > B.hi[k] || b.max[k] < B.lo[k])); };
  const rest = made => { const near2 = new Set([...pick, ...made]); for (const e of E) if (e.f.some(i => pick.has(i) || made.has(i))) e.f.forEach(i => near2.add(i)); return F.map((h, i) => i).filter(i => !near2.has(i) && clear(i)); }, kept = (N, made) => { const S = N.map(h => [K.getSurfaceArea(h), V(K.getSurfaceCenterOfMass(h))]); return rest(made).every(i => { const a = K.getSurfaceArea(F[i]), c = V(K.getSurfaceCenterOfMass(F[i])); return S.some(([x, y]) => near(x, a, 1e-6 * a + T) && len(sub(y, c)) < T + 1e-6 * Math.sqrt(a)); }); };
  // nothing else may have moved: every flat face and every full cylinder of the new solid was there before, or is one that was picked
  const only = (r, made = R) => { const H = K.getSubShapes(r, 'face').filter(h => K.getSurfaceArea(h) > 1e-9), N = H.map(h => lies(K, h)); return want.every(w => w.k !== 'plane' || N.some(g => alike(w, g, T)) || !flat) && N.every(g => g.k !== 'plane' && g.k !== 'cylinder' || had(g, Q) || had(back(g), Q) || had(g, want) || g.k === 'cylinder' && rad.some(x => near(x, g.r, T))) && kept(H, made); };
  const V0 = K.getVolume(s), whole = r => r != null && K.isValid(r) && X.solids(r).length === 1 && (!flat || (K.getVolume(r) - V0) * d > 0), fine = (r, made) => whole(r) && only(r, made) ? r : null, sharp = (b, H, B, made) => {
    const e0 = B || E, f0 = B ? K.getSubShapes(b, 'face') : F, find = (r, k) => { const w = Q[idx[k]], S = K.getSubShapes(r, 'face'); return [S.find(x => alike(lies(K, x), w, T) && K.distanceBetween(x, K.makeVertex(...w.p)) < T), S]; }; let r = tr(() => shut(X, X.solids(K.offsetFaces(b, H, d, 1e-6))[0])); r = r && fine(r, made); if (r) return r;
    // face by face, with a body of its own that is put on or taken away
    const each = one => { let r = b; for (const [k, h] of H.entries()) { const [g, S] = k ? find(r, k) : [h, f0]; if (!g) return null; r = tr(() => one(r, g, k ? X.analyse(r, q).edges : e0, S)); if (!r) return null; } return fine(r, made); };
    if (flat) return each((r, g, e, S) => block(X, r, g, d, e, S)); if (idx.every(i => Q[i].k === 'cylinder')) for (const m of [3, 12]) { r = each((r, g, e, S) => wall(X, r, g, d, e, S, m)); if (r) return r; } return null; };
  if (!hosts.size) { const r = sharp(s, L); if (r) return r; if (flat && L.length === 1) { const z = fine(tr(() => K.stretchFace(s, L[0], d))); if (z) return z; } }
  else if (flat && L.length === 1) { const r = fine(tr(() => K.stretchFace(s, L[0], d))); if (r && K.subShapeCount(r, 'face') === F.length && K.subShapeCount(r, 'edge') === K.subShapeCount(s, 'edge')) return r; } // the rounds beside it go with it, everything else stays
  // take rounds off, move, and round the same edges again. First those beside the face alone, then those that run into them too, in the end every round of the part
  let word = ''; const seenR = new Set(), again = R => {
    const key = [...R].sort((a, b) => a - b).join(); if (!R.size || seenR.has(key)) return null; seenR.add(key);
    // what each round joined: the faces it runs on into smoothly, those that lie on one surface counted once
    const sorts = [], sort = q => { let k = sorts.findIndex(o => alike(o, q, T)); if (k < 0) k = sorts.push(q) - 1; return k; }, id = Q.map((o, i) => R.has(i) ? -1 : sort(pick.has(i) ? want[idx.indexOf(i)] : o)), sideOf = j => [...new Set(next(j).filter(x => !R.has(x.j)).map(x => id[x.j]))].sort((a, b) => a - b), J = [...R].filter(j => Q[j].k !== 'sphere').map(j => ({ j, r: Q[j].r, ab: sideOf(j) })).filter(x => x.ab.length === 2);
    if (!J.length || [...R].some(j => Q[j].k === 'cylinder' && !J.some(x => x.j === j))) return null; // where several rounds meet there is a patch between them: it comes by itself
    const b = tr(() => X.solids(K.defeature(s, [...R].map(j => F[j]), 1e-4))[0]); if (!b || !K.isValid(b)) return null;
    const S = K.getSubShapes(b, 'face'), W = S.map(h => lies(K, h)), find = i => { const j = W.map((g, k) => alike(Q[i], g, T) ? k : -1).filter(k => k >= 0); return j.length < 2 ? j[0] ?? -1 : j.sort((x, y) => K.distanceBetween(S[x], F[i]) - K.distanceBetween(S[y], F[i]))[0]; }, P = idx.map(find), e1 = X.analyse(b, q).edges;
    if (!P.every(k => k >= 0) || e1.some(e => e.smooth && P.includes(e.f[0]) !== P.includes(e.f[1]))) return null; const m = sharp(b, P.map(k => S[k]), e1, R); if (!m) return null;
    // the edges that were round: between the same two surfaces, and no sharp edge was there before
    const line = (e, p) => { let m = Infinity; for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], v = sub(e.pts[i], a), k = Math.max(0, Math.min(1, dot(sub(p, a), v) / (dot(v, v) || 1))); m = Math.min(m, len(sub(p, add(a, mul(v, k))))); } return m; }, half = e => { let L = e.len / 2; for (let i = 1; i < e.pts.length; i++) { const v = sub(e.pts[i], e.pts[i - 1]), l = len(v); if (l >= L) return add(e.pts[i - 1], mul(v, L / (l || 1))); L -= l; } return e.pts[0]; };
    const W1 = W.map((g, k) => sorts.findIndex(o => alike(o, P.includes(k) ? moved(g, d) : g, T))), M = K.getSubShapes(m, 'face').map(h => { const g = lies(K, h); return sorts.findIndex(o => alike(o, g, T)); }), pair = (e, I) => { const x = I[e.f[0]], y = I[e.f[1]]; return x < 0 || y < 0 || x === y ? '' : x < y ? x + '_' + y : y + '_' + x; }, was = new Map(); for (const e of e1) { const k = pair(e, W1); if (!J.some(x => x.ab.join('_') === k)) continue; const p = half(e), plain = E.some(o => !o.smooth && !o.f.some(i => R.has(i)) && [id[o.f[0]], id[o.f[1]]].sort((a, b) => a - b).join('_') === k && line(o, p) < 1e-3 * e.len + T), C = J.filter(x => x.ab.join('_') === k), at = K.makeVertex(...p); (was.get(k) || was.set(k, []).get(k)).push({ p, r: plain ? 0 : C.length < 2 ? C[0].r : C.map(x => [K.distanceBetween(F[x.j], at), x.r]).sort((a, b) => a[0] - b[0])[0][1] }); }
    const edge = K.getSubShapes(m, 'edge'), by = new Map(); for (const e of X.analyse(m, q).edges) { const O = was.get(pair(e, M)); if (!O) continue; const p = half(e), o = O.length < 2 ? O[0] : O.map(o => [len(sub(o.p, p)), o]).sort((a, b) => a[0] - b[0])[0][1]; if (!o.r) continue; const r = +o.r.toPrecision(9); (by.get(r) || by.set(r, new Set()).get(r)).add(e.i); } if (!by.size) return null;
    // an edge is known again by its place, not by its middle: circles round one axis have one middle
    const lie = (g, i) => { const c = K.curveParameters(g), pt = k => V(K.curvePointAtParam(g, c.first + (c.last - c.first) * k)); return K.curveType(g) === K.curveType(edge[i]) && [0.02, 0.35, 0.71, 0.98].every(k => K.distanceBetween(K.makeVertex(...pt(k)), edge[i]) < T); };
    const put = L => tr(() => L.reduce((o, [x, a], n) => { const G = n ? K.getSubShapes(o, 'edge').filter(g => [...a].some(i => lie(g, i))) : [...a].map(i => edge[i]); if (!G.length) throw new Error('gone'); return X.solids(K.fillet(o, G, x))[0]; }, m)), big = [...by].sort((a, b) => b[0] - a[0]);
    // every face of the result is one that was there, one that was picked, or a round between the same two as before, and there are as many
    const signs = list => { const o = {}; for (const [k, g] of list) (o[k] ||= []).some(x => alike(x, g, T)) || o[k].push(g); return Object.keys(o).sort().map(k => k + ':' + o[k].length).join(' '); }, R0 = [...R].map(j => [sideOf(j).join('_'), Q[j]]), before = signs(R0), n = (o, k) => K.subShapeCount(o, k);
    const same = r => { const H = K.getSubShapes(r, 'face'), N = H.map(h => lies(K, h)), I = N.map(g => { const k = sorts.findIndex(o => alike(o, g, T)); return k < 0 && g.k === 'plane' ? sorts.findIndex(o => alike(o, back(g), T)) : k; }), e = X.analyse(r, q).edges, U = I.map((k, i) => k < 0 ? i : -1).filter(i => i >= 0); if (U.some(i => N[i].k === 'plane')) return false;
      const now = U.map(i => [[...new Set(e.filter(x => x.smooth && x.f.includes(i)).map(x => I[x.f[0] === i ? x.f[1] : x.f[0]]).filter(k => k >= 0))].sort((a, b) => a - b).join('_'), N[i]]); const tip = ([k, g]) => !k.includes('_') && !['plane', 'cylinder', 'cone', 'sphere', 'torus'].includes(g.k), off = now.some(tip) && !R0.some(tip); // where a round runs off the edge of its face it ends in a tip
      if (signs(off ? now.filter(x => !tip(x)) : now) !== before) return false; const more = (a, b) => n(a, 'face') !== n(b, 'face') || n(a, 'edge') !== n(b, 'edge'); return (off || more(m, b) || !more(r, s)) && kept(H, R); };
    for (const L of by.size > 1 ? [big, [...big].reverse()] : [big]) { const r = put(L); if (r && whole(r) && same(r)) return r; } word = `The rounds beside this face cannot be made again as they were when it moves by ${+d.toFixed(3)}. Try a smaller distance, or put the fillet after this step`; return null;
  };
  if (R.size || !hosts.size) {
    const touch = new Set(R), go = [...R]; while (go.length) { const i = go.pop(); for (const e of E) if (e.f.includes(i)) { const j = e.f[0] === i ? e.f[1] : e.f[0]; if (!touch.has(j) && !pick.has(j) && isRound(j)) { touch.add(j); go.push(j); } } }
    const all = new Set(F.map((h, i) => i).filter(i => !pick.has(i) && isRound(i))); for (const S of [hosts.size ? R : new Set(), touch, all]) { const r = again(S); if (r) return r; }
  }
  throw new Error(word || (!hosts.size ? R.size ? OTHER : bad : R.size && !flat || !R.size ? ALONE : OTHER));
}
// has a flat face moved that was not picked?
export function wentAlong(K, before, after, picked, d) {
  try { const at = s => K.getSubShapes(s, 'face').filter(h => K.surfaceType(h) === 'plane' && K.getSurfaceArea(h) > 1e-9).map(h => lies(K, h)), A = at(before), want = picked.map(h => moved(lies(K, h), d)), t = 1e-5 * Math.max(1, Math.cbrt(K.getVolume(before))); return at(after).some(g => !A.some(q => alike(q, g, t) || alike(q, back(g), t)) && !want.some(q => q.k === 'plane' && alike(q, g, t))); } catch (e) { if (/memory/i.test(e.message)) throw e; return false; }
}
