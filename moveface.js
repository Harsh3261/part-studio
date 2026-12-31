// Move face: only what was picked moves. A round that joins it to a face beside it is taken off, and put on again where the two meet then.
import { add, cross, dot, len, mul, norm, sub, V, v3 } from './sheetfold.js';
const near = (a, b, t = 1e-5) => Math.abs(a - b) <= t, STAY = '“Faces that run on from it”';
export const ALONE = `This face runs on smoothly into the one beside it, so it cannot move by itself. Pick both, or choose “Go along” under ${STAY}`;
const OTHER = `That would move a face that is not picked as well. Pick it too, try a smaller distance, or choose “Go along” under ${STAY}`;

// what a face lies on, so that it is known again in another solid: a plane by its normal and height, a cylinder by its axis and radius
function lies(K, h) {
  const D = K.surfaceData(h), B = K.uvBounds(h), u = (B.uMin + B.uMax) / 2, v = (B.vMin + B.vMax) / 2, p = V(K.pointOnSurface(h, u, v)), n = V(K.surfaceNormal(h, u, v)), q = { k: D.kind, p, n, h };
  if (D.kind === 'plane') q.d = dot(p, n); if (D.kind === 'cylinder') { q.a = norm(V(D.axis)); const w = V(D.location); q.o = sub(w, mul(q.a, dot(w, q.a))); q.r = D.radius; } if (D.kind === 'torus') { q.r = D.minorRadius; q.R = D.majorRadius; } if (D.kind === 'sphere') q.r = D.radius; return q;
}
const alike = (a, b, t) => a.k === b.k && (a.k === 'plane' ? dot(a.n, b.n) > 1 - 1e-7 && near(a.d, b.d, t) : a.k === 'cylinder' ? near(a.r, b.r, t) && Math.abs(dot(a.a, b.a)) > 1 - 1e-7 && len(sub(a.o, b.o)) < t : false);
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

// s: one solid, L: the picked faces of it, each { h, n }, d: how far out of the part. q: how fine it is looked at. may: 'stretch' is allowed for flat faces
export function moveAlone(X, s, L, d, q, bad) {
  const K = X.K, out = e => { if (/memory/i.test(e?.message)) throw e; return null; }, tr = fn => { try { return fn(); } catch (e) { return out(e); } }, F = K.getSubShapes(s, 'face'), E = X.analyse(s, q).edges, Q = F.map(h => lies(K, h)), t = 1e-6 * Math.max(1, ...F.slice(0, 1).map(() => { const b = X.bb(s); return len(sub(b.max, b.min)); })), idx = L.map(h => F.findIndex(g => K.isSame(g, h))), pick = new Set(idx), flat = idx.every(i => Q[i].k === 'plane');
  const next = i => E.filter(e => e.smooth && e.f[0] !== e.f[1] && e.f.includes(i)).map(e => ({ e, j: e.f[0] === i ? e.f[1] : e.f[0] }));
  // a round between two faces: smooth on both sides, along straight lines for a cylinder. What it joins is a face of its own
  const isRound = j => { const o = Q[j], N = next(j); if (o.k === 'cylinder') return N.filter(({ e }) => { const a = sub(e.pts[e.pts.length - 1], e.pts[0]); return len(a) > 1e-9 && Math.abs(dot(norm(a), o.a)) > 1 - 1e-6 && near(e.len, len(a), 1e-4 * e.len + 1e-6); }).length >= 2; return (o.k === 'torus' || o.k === 'sphere') && N.length >= 1; };
  const R = new Set(), hosts = new Set(), todo = [...pick]; while (todo.length) { const i = todo.pop(); for (const { j } of next(i)) { if (pick.has(j) || R.has(j) || hosts.has(j)) continue; if (isRound(j)) { R.add(j); todo.push(j); } else hosts.add(j); } }
  const want = idx.map(i => moved(Q[i], d)), had = (o, S) => S.some(g => alike(o, g, 20 * t)), rad = [...R].flatMap(j => hosts.size ? [Q[j].r] : [Q[j].r, Q[j].r + d, Math.abs(Q[j].r - d)]); /* a round between two picked faces moves with them */
  // nothing else may have moved: every flat face and every full cylinder of the new solid was there before, or is one that was picked
  const only = r => { const N = K.getSubShapes(r, 'face').filter(h => K.getSurfaceArea(h) > 1e-9).map(h => lies(K, h)); return want.every(w => w.k !== 'plane' || N.some(g => alike(w, g, 20 * t)) || !flat) && N.every(g => g.k !== 'plane' && g.k !== 'cylinder' || had(g, Q) || had(back(g), Q) || had(g, want) || g.k === 'cylinder' && rad.some(x => near(x, g.r, 20 * t))); };
  const V0 = K.getVolume(s), fine = r => r != null && K.isValid(r) && X.solids(r).length === 1 && (!flat || (K.getVolume(r) - V0) * d > 0) && only(r) ? r : null, sharp = (b, H, B) => { let r = tr(() => shut(X, X.solids(K.offsetFaces(b, H, d, 1e-6))[0])); r = r && fine(r); if (r || !flat) return r; r = b; const e0 = B || E, f0 = B ? K.getSubShapes(b, 'face') : F; if (H.length === 1) return tr(() => fine(block(X, b, H[0], d, e0, f0))); for (const [k, h] of H.entries()) { const w = Q[idx[k]], S = K.getSubShapes(r, 'face'), g = k ? S.find(x => alike(lies(K, x), w, 20 * t) && K.distanceBetween(x, K.makeVertex(...w.p)) < 20 * t) : h; if (!g) return null; r = tr(() => block(X, r, g, d, k ? X.analyse(r, q).edges : e0, k ? S : f0)); if (!r) return null; } return fine(r); };
  if (!hosts.size) { const r = sharp(s, L); if (r) return r; if (flat && L.length === 1) { const z = fine(tr(() => K.stretchFace(s, L[0], d))); if (z) return z; } throw new Error(R.size ? OTHER : bad); }
  if (flat && L.length === 1) { const r = fine(tr(() => K.stretchFace(s, L[0], d))); if (r) return r; } // the rounds beside it go with it, everything else stays
  // take the rounds off, move, and round again
  if (R.size) {
    const b = tr(() => X.solids(K.defeature(s, [...R].map(j => F[j]), 1e-4))[0]); if (b && K.isValid(b)) {
      const S = K.getSubShapes(b, 'face'), W = S.map(h => lies(K, h)), find = i => { const j = W.map((g, k) => alike(Q[i], g, 20 * t) ? k : -1).filter(k => k >= 0); return j.length < 2 ? j[0] ?? -1 : j.sort((x, y) => K.distanceBetween(S[x], F[i]) - K.distanceBetween(S[y], F[i]))[0]; }, P = idx.map(find), e1 = X.analyse(b, q).edges;
      if (P.every(k => k >= 0) && !e1.some(e => e.smooth && P.includes(e.f[0]) !== P.includes(e.f[1]))) {
        const ok0 = [...R], m = sharp(b, P.map(k => S[k]), e1); if (m) {
          // which two faces every round joined, and how large it was
          const J = ok0.filter(j => Q[j].k !== 'sphere').map(j => ({ j, r: Q[j].r, ab: [...new Set(next(j).map(x => x.j).filter(k => !R.has(k)))] })).filter(x => x.ab.length === 2), T = K.getSubShapes(m, 'face').map(h => lies(K, h)), is = (g, i) => alike(g, pick.has(i) ? want[idx.indexOf(i)] : Q[i], 20 * t), edge = K.getSubShapes(m, 'edge'), by = new Map(); const left = ok0.some(j => Q[j].k === 'cylinder' && !J.some(x => x.j === j)), patch = J.length < ok0.length; /* where several rounds meet there is a patch between them: it comes by itself */ if (left || !J.length) throw new Error(ALONE);
          for (const e of X.analyse(m, q).edges) for (const { r, ab: [x, y] } of J) if (is(T[e.f[0]], x) && is(T[e.f[1]], y) || is(T[e.f[0]], y) && is(T[e.f[1]], x)) { const a = by.get(r) || new Set(); a.add(e.i); by.set(r, a); }
          const put = L => tr(() => L.reduce((o, [x, a]) => { const G = K.getSubShapes(o, 'edge'), mid = [...a].map(i => K.getLinearCenterOfMass(edge[i])); return X.solids(K.fillet(o, G.filter(g => { const c = K.getLinearCenterOfMass(g); return mid.some(z => Math.hypot(z.x - c.x, z.y - c.y, z.z - c.z) < 20 * t); }), x))[0]; }, m)), big = [...by].sort((a, b) => b[0] - a[0]);
          if (by.size) for (const L of by.size > 1 ? [big, [...big].reverse()] : [big]) { const r = put(L), z = r && fine(r); if (z && (!patch || K.subShapeCount(z, 'face') === F.length)) return z; } if (by.size) throw new Error(`The round beside this face does not fit any more when the face moves by ${+d.toFixed(3)}. Try a smaller distance, or put the fillet after this step`);
        }
      }
    }
  }
  throw new Error(R.size && !flat || !R.size ? ALONE : OTHER);
}
// has a flat face moved that was not picked?
export function wentAlong(K, before, after, picked, d) {
  try { const at = s => K.getSubShapes(s, 'face').filter(h => K.surfaceType(h) === 'plane' && K.getSurfaceArea(h) > 1e-9).map(h => lies(K, h)), A = at(before), want = picked.map(h => moved(lies(K, h), d)), t = 1e-5 * Math.max(1, Math.cbrt(K.getVolume(before))); return at(after).some(g => !A.some(q => alike(q, g, t) || alike(q, back(g), t)) && !want.some(q => q.k === 'plane' && alike(q, g, t))); } catch (e) { if (/memory/i.test(e.message)) throw e; return false; }
}
