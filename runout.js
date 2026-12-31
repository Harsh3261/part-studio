// A round or a chamfer at the foot of a boss that runs out at the sides: the boss is as wide as the plate it stands on, so the edge between them ends smoothly in a side face, and the engine finds no end for the round there. Here it is made as a full ring and cut where the plate ends.
import { add, dot, len, mul, norm, sub, V, v3 } from './sheetfold.js';
import { fuseCut } from './reface.js';
// the edge between a flat face and a round one that stands square on it: { at, n, x, R, out, flat, wall } or null
export function footOf(X, body, e) {
  const K = X.K, F = K.getSubShapes(body, 'face'); if (e.convex || e.smooth || !e.f || e.f[0] === e.f[1] || len(sub(e.pts[0], e.pts[e.pts.length - 1])) < 1e-6) return null;
  const D = e.f.map(i => K.surfaceData(F[i])), i = D.findIndex(d => d.kind === 'plane'), c = 1 - i; if (i < 0 || D[c].kind !== 'cylinder') return null;
  const flat = F[e.f[i]], B = K.uvBounds(flat), n = norm(V(K.surfaceNormal(flat, (B.uMin + B.uMax) / 2, (B.vMin + B.vMax) / 2))), a = norm(V(D[c].axis)), o = V(D[c].location), p = V(D[i].location), R = D[c].radius; if (Math.abs(Math.abs(dot(a, n)) - 1) > 1e-9) return null;
  const at = add(o, mul(n, dot(sub(p, o), n))), q = e.pts[e.pts.length >> 1], x = norm(sub(q, at)); if (Math.abs(len(sub(q, at)) - R) > 1e-2 * R) return null; // a boss, not a bore: its own skin looks away from the middle
  const W = F[e.f[c]], u = K.uvFromPoint(W, K.projectPointOnFace(W, v3(q))), out = dot(V(K.surfaceNormal(W, u.u, u.v)), x); if (!(out > 0.9)) return null;
  return { at, n, x: norm(sub(x, mul(n, dot(x, n)))), R, flat, wall: W, fi: e.f[i], me: e.i };
}
// the body with the round on it, or null when this way does not hold. ring(pts) turns a section [distance, height, 0, bend] about the axis through at along n
export function runOut(X, body, G, r, cham, E, ring) {
  const K = X.K, V0 = K.getVolume(body), { at, n, R, flat } = G, bend = cham ? [] : [-Math.tan(Math.PI / 8)], sect = d => ring([...(d ? [[R, -d, 0], [R + r, -d, 0]] : [[R, 0, 0]]), [R + r, 0, 0, ...bend], [R, r, 0]], G);
  // the plate has to end square to its face wherever the round reaches its rim, and nothing else may stand in the way
  for (const e of E) if (e.i !== G.me && e.f.includes(G.fi) && e.pts.some(p => { const h = len(sub(p, at)); return h > R - 1e-6 && h < R + r + 1e-6; })) { const o = e.f[0] === G.fi ? e.f[1] : e.f[0], h = K.getSubShapes(body, 'face')[o], q = e.pts[e.pts.length >> 1], v = v3(q), u = K.uvFromPoint(h, K.projectPointOnFace(h, v)); if (!e.convex && e.pts.every(p => Math.abs(len(sub(p, at)) - R) < 1e-2 * R)) continue; /* the rest of the same foot */ if (!e.convex || Math.abs(dot(V(K.surfaceNormal(h, u.u, u.v)), n)) > 1e-6) return null; }
  const up = (f, d) => K.extrude(d ? K.translate(f, ...mul(n, -d)) : f, ...mul(n, r + d + r / 8)), only = d => X.tidy(K.common(sect(d), up(flat, d))), want = only(0); if (want == null) return null; const V1 = K.getVolume(want); if (!(V1 > 0)) return null;
  for (const d of [r / 4, r / 40, 0]) { try { const T = d ? only(d) : want; if (T == null || Math.abs(K.getVolume(K.cut(T, body)) - V1) > 1e-6 * V1 + 1e-9 * V0) continue; const s = X.solids(X.tidy(fuseCut(X, body, [], [T]) ?? null, true) ?? null); if (s.length === 1 && K.isValid(s[0]) && Math.abs(K.getVolume(s[0]) - V0 - V1) < 1e-6 * V1 + 1e-9 * V0 && touches(K, s[0], body, want, G, r)) return s[0]; } catch (e) { if (/memory|unreachable/i.test(e?.message)) throw e; } }
  return null;
}
// all of the inner side of the round lies on the boss: what the two skins lose where they meet is exactly the foot and the inner side of the ring
function touches(K, s, body, T, { at, n, R }, r) {
  let foot = 0; for (const f of K.getSubShapes(T, 'face')) { const D = K.surfaceData(f); if ((D.kind === 'plane' && Math.abs(Math.abs(dot(norm(V(D.normal)), n)) - 1) < 1e-9 && Math.abs(dot(sub(V(D.location), at), n)) < 1e-6 * r) || (D.kind === 'cylinder' && Math.abs(D.radius - R) < 1e-7 * R)) foot += K.getSurfaceArea(f); }
  const lost = (K.getSurfaceArea(body) + K.getSurfaceArea(T) - K.getSurfaceArea(s)) / 2; return Math.abs(lost - foot) < 1e-5 * (foot + r * r);
}
