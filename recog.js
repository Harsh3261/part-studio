// Many programs write round holes and shafts into STEP files as free-form (B-spline) surfaces. This finds the plane, cylinder, cone, sphere,
// line or circle such a face or edge really is, so mates, measuring, hole tools and drawings can use it. The geometry itself is not changed.
const v = q => [q.x, q.y, q.z], o = a => ({ x: a[0], y: a[1], z: a[2] }), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(...a), norm = a => mul(a, 1 / (len(a) || 1));
const tidy = r => { const q = Math.round(r * 1e4) / 1e4; return Math.abs(q - r) < 6e-5 ? q : r; }; // 4.99998 from a file is 5
const clean = a => norm(a.map(x => Math.abs(x) < 1e-7 ? 0 : x)), side = a => { const k = a.findIndex(x => Math.abs(x) > .3); return a[k] < 0 ? mul(a, -1) : a; };
const any = a => norm(cross(a, Math.abs(a[2]) < .9 ? [0, 0, 1] : [1, 0, 0]));
export function fitSurface(P, N) { // points and unit normals on the face
  const size = Math.max(...P.map(p => len(sub(p, P[0])))), tol = Math.max(2e-5, Math.min(1e-3, 2e-5 * size)); if (!(size > 1e-6) || P.length < 6) return null;
  if (P.every(p => Math.abs(dot(sub(p, P[0]), N[0])) < tol) && N.every(n => Math.abs(dot(n, N[0])) > 1 - 1e-7)) { const n = clean(N[0]); return { kind: 'plane', normal: o(n), location: o(P[0]), xDirection: o(any(n)), isDirect: true }; }
  // a round one: walking r along each normal ends on the axis (cylinder), or at the centre (sphere)
  let i = 0, j = 0, b = 0; for (let k = 1; k < N.length; k++) { const s = len(cross(N[0], N[k])); if (s > b) { b = s; j = k; } } if (b < .05) return null; // a patch that turns less than 3 degrees could be nearly anything
  const rOf = (p, q, m, n) => dot(sub(p, q), sub(m, n)) / dot(sub(m, n), sub(m, n));
  { const r = rOf(P[i], P[j], N[i], N[j]), c = sub(P[i], mul(N[i], r)); if (P.every((p, k) => len(sub(sub(p, mul(N[k], r)), c)) < tol * 3)) { const q = P.reduce((s, p) => s + len(sub(p, c)), 0) / P.length; if (P.every(p => Math.abs(len(sub(p, c)) - q) < tol)) return { kind: 'sphere', location: o(c), axis: o([0, 0, 1]), xDirection: o([1, 0, 0]), isDirect: true, radius: tidy(q) }; } }
  // differences of the normals are square to the axis, for cylinders and cones alike
  let a = null, best = 0; const D = N.map(n => sub(n, N[0])); for (let k = 1; k < D.length; k++) for (let m = k + 1; m < D.length; m++) { const q = cross(D[k], D[m]), s = len(q); if (s > best) { best = s; a = q; } }
  { const q = cross(N[i], N[j]); if (N.every(n => Math.abs(dot(n, norm(q))) < 2e-4 * b)) { a = q; best = 1; } } if (!a || best < 1e-7) return null; a = side(clean(a)); const s = N.map(n => dot(n, a)), m = s.reduce((x, y) => x + y, 0) / s.length; if (s.some(x => Math.abs(x - m) > 2e-4 * b)) return null;
  const flat = p => sub(p, mul(a, dot(p, a)));
  if (Math.abs(m) < 2e-4 * b) {
    const Q = P.map(flat), r = rOf(Q[i], Q[j], N[i], N[j]), c0 = Q.map((p, k) => sub(p, mul(N[k], r))).reduce(add, [0, 0, 0]), c = mul(c0, 1 / Q.length), R = Q.reduce((x, p) => x + len(sub(p, c)), 0) / Q.length;
    if (!(R > 1e-4) || Q.some(p => Math.abs(len(sub(p, c)) - R) > tol)) return null; const at = add(c, mul(a, Math.min(...P.map(p => dot(p, a))))); return { kind: 'cylinder', location: o(at.map(x => Math.abs(x) < 1e-9 ? 0 : x)), axis: o(a), xDirection: o(any(a)), isDirect: true, radius: tidy(R) };
  }
  // a cone: every tangent plane goes through its tip
  let k1 = j, k2 = -1, d = 0; for (let k = 1; k < N.length; k++) { const q = Math.abs(dot(cross(N[0], N[k1]), N[k])); if (q > d) { d = q; k2 = k; } } if (k2 < 0 || d < 1e-6) return null;
  const A = [N[0], N[k1], N[k2]], B = [P[0], P[k1], P[k2]].map((p, k) => dot(p, A[k])), det = dot(A[0], cross(A[1], A[2])), tip = mul(add(add(mul(cross(A[1], A[2]), B[0]), mul(cross(A[2], A[0]), B[1])), mul(cross(A[0], A[1]), B[2])), 1 / det);
  const h = P.map(p => dot(sub(p, tip), a)), up = h.reduce((x, y) => x + y, 0) < 0 ? -1 : 1, t = Math.abs(m) / Math.sqrt(1 - m * m); if (P.some((p, k) => { const w = sub(p, tip), z = dot(w, a); return z * up < -tol || Math.abs(len(sub(w, mul(a, z))) - Math.abs(z) * t) > tol * 3; })) return null;
  return { kind: 'cone', location: o(tip), axis: o(mul(a, up)), xDirection: o(any(a)), isDirect: true, refRadius: 0, semiAngle: Math.atan(t) };
}
export function fitCurve(P) { // points along an edge, ends included
  const n = P.length, e = sub(P[n - 1], P[0]), size = Math.max(...P.map(p => len(sub(p, P[0])))), tol = Math.max(2e-5, Math.min(1e-3, 2e-5 * size)); if (!(size > 1e-6)) return null;
  if (len(e) > tol) { const d = norm(e); if (P.every(p => len(cross(sub(p, P[0]), d)) < tol)) return { kind: 'line', first: 0, last: len(e), point: o(P[0]), direction: o(clean(d)) }; }
  const a = P[0], b = P[Math.floor(n / 3)], c = P[Math.floor(2 * n / 3)], u = sub(b, a), w = sub(c, a), x = cross(u, w), q = dot(x, x); if (q < 1e-16) return null;
  const ctr = add(a, mul(add(mul(cross(x, u), dot(w, w)), mul(cross(w, x), dot(u, u))), 1 / (2 * q))), ax = clean(x), r = len(sub(a, ctr)); if (!(r < 1e5) || P.some(p => Math.abs(len(sub(p, ctr)) - r) > tol || Math.abs(dot(sub(p, ctr), ax)) > tol)) return null;
  const X = norm(sub(a, ctr)), Y = cross(ax, X); let last = 0; for (let k = 1; k < n; k++) { const s = sub(P[k], ctr); let g = Math.atan2(dot(s, Y), dot(s, X)); while (g < last - 1e-6) g += 2 * Math.PI; last = g; } if (last < 1e-6) last = 2 * Math.PI; if (last > 2 * Math.PI + 1e-3) return null;
  return { kind: 'circle', first: 0, last: Math.min(last, 2 * Math.PI), center: o(ctr.map(t => Math.abs(t) < 1e-9 ? 0 : t)), axis: o(ax), xDirection: o(X), radius: tidy(r) };
}
export function recognise(K) {
  if (K.recognised) return K; K.recognised = true; const sd = K.surfaceData.bind(K), cd = K.curveData.bind(K), known = new Set(['plane', 'cylinder', 'cone', 'sphere', 'torus']), easy = new Set(['line', 'circle', 'ellipse']);
  K.surfaceData = f => { const D = sd(f); if (known.has(D.kind)) return D; try { const B = K.uvBounds(f), g = (a, b, t) => a + (b - a) * t, P = [], N = []; for (const s of [.13, .37, .61, .89]) for (const t of [.08, .29, .55, .83]) { const u = g(B.uMin, B.uMax, s), w = g(B.vMin, B.vMax, t); P.push(v(K.pointOnSurface(f, u, w))); N.push(norm(v(K.surfaceNormal(f, u, w)))); if (P.length === 6 && !fitSurface(P, N)) return D; } return fitSurface(P, N) || D; } catch (e) { return D; } };
  K.curveData = e => { const D = cd(e); if (easy.has(D.kind)) return D; try { const P = []; for (let i = 0; i <= 12; i++) P.push(v(K.curvePointAtParam(e, D.first + (D.last - D.first) * i / 12))); const g = fitCurve(P); return g ? { ...g, pm: (D.first + D.last) / 2 } : D; } catch (er) { return D; } };
  return K;
}
// Area and volume are added up face by face. Working out one free-form face can take half a second, and most faces of a model stay the same from one step
// to the next, so each face is worked out once and remembered for as long as it keeps turning up. K.ofFace(f) hands out the place where things about a face are kept.
const PLAIN = new Set(['plane', 'cylinder', 'cone', 'sphere', 'torus']);
export function remember(K) {
  if (K.remembered) return K; K.remembered = true; const gv = K.getVolume.bind(K), ga = K.getSurfaceArea.bind(K), iv = K.isValid.bind(K), gr = K.release.bind(K), rs = K.releaseSince.bind(K), faces = new Map(), mine = new Set(), vol = new Map(), area = new Map(), ok = new Map(), seen = K.seen = new Map(), boxes = K.boxes = new Map(), manyFree = K.manyFree = new Map(); let turn = 0;
  const find = f => { const k = K.hashCode(f, 0x7fffffff); let L = faces.get(k); if (!L) faces.set(k, L = []); let e = L.find(q => K.isEqual(q.f, f)); if (!e) { L.push(e = { f }); mine.add(f); } e.t = turn; return e; };
  const total = (h, whole) => { const F = K.getSubShapes(h, 'face'); if (F.length < 24) { const v = whole(h); for (const f of F) gr(f); return v; } let s = 0; for (const f of F) { const e = find(f); if (e.a === undefined && e.ms > 20) K.pause?.(); s += e.a ??= whole(f); if (e.f !== f) gr(f); } return s; };
  // one face: a plain one is quicker worked out than looked up
  const skinOf = h => { if (K.getShapeType(h) !== 'face') return total(h, ga); return PLAIN.has(K.surfaceType(h)) && K.subShapeCount(h, 'edge') < 12 ? ga(h) : find(h).a ??= ga(h); }, now = () => performance.now();
  // What one face has to do with the volume: the space between it and one fixed point in or near the solid (at). The engine measures from the mean of all corners it is given, so the rims are given once more, mirrored through that point: then that mean is the point.
  // The point is the knot of a wide grid that is nearest to the middle of the solid, so it stays as a rule while the solid grows, and the same solid always gets the same one. Far off, small errors in a face would count for more
  let at = [0, 0, 0], FLIP = [-1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0];
  const aim = h => { const b = K.getBoundingBox(h, { precise: false }), c = [(b.xmin + b.xmax) / 2, (b.ymin + b.ymax) / 2, (b.zmin + b.zmax) / 2], g = 2 ** Math.ceil(Math.log2(Math.hypot(b.xmax - b.xmin, b.ymax - b.ymin, b.zmax - b.zmin) || 1)) / 2, P = c.map(v => Math.round(v / g) * g + 0); if (P.some((v, i) => v !== at[i])) { at = P; FLIP = [-1, 0, 0, 2 * P[0], 0, -1, 0, 2 * P[1], 0, 0, -1, 2 * P[2]]; } return at; }; K.aim = aim;
  const under = (f, fn = gv) => { const W = K.getSubShapes(f, 'wire'), M = W.map(w => K.transform(w, FLIP)), C = K.makeCompound([f, ...M]), v = fn(C); for (const h of [...W, ...M, C]) gr(h); return v; };
  // f and g are the same piece of skin, g made anew: what is known of f holds for g
  K.alike = (f, g) => { const e = find(f), n = find(g); for (const k of ['a', 'v', 'at', 'T', 'bb', 'ok', 'm', 'ms']) if (e[k] !== undefined) n[k] ??= e[k]; };
  const timed = f => { const e = find(f); if (e.v === undefined || e.at !== at && e.at.some((v, i) => v !== at[i])) { const t = now(); e.at = at; e.m = undefined; e.v = under(f); e.ms = now() - t; } return e.v; };
  K.faceVolume = timed;
  // the volume that is shown: taken at once, as the engine does it, unless a face of it takes long
  K.volumeShown = h => { let slow = 0; if (K.subShapeCount(h, 'face') > 23) for (const f of K.getSubShapes(h, 'face')) { const e = find(f); if (e.ms > 20 || e.v === undefined) slow = 1; if (e.f !== f) gr(f); if (slow) break; } return slow ? K.getVolume(h) : gv(h); };
  // How long skin, centre and second moments of this solid would still take, in ms, going by how long the volume of its faces took
  K.toWeigh = h => { let t = 0; for (const f of K.getSubShapes(h, 'face')) { const e = find(f); if (e.ms > 5) t += (e.a === undefined ? e.ms : 0) + (e.m === undefined ? 2 * e.ms : 0); if (e.f !== f) gr(f); } return t; };
  // Centre and second moments, both as the engine gives them. The few faces that take long are worked out by themselves, each together with a cube round that point, so that it never stands for a space of nothing, and remembered
  K.momentsOf = h => {
    const plain = () => [K.getCenterOfMass(h), K.getInertia(h)], V = K.getVolume(h); if (!K.isSolid(h)) return plain(); const F = K.getSubShapes(h, 'face'), E = F.map(find), slow = E.map(e => e.ms > 20), drop = () => F.forEach((f, i) => { if (E[i].f !== f) gr(f); }); if (E.reduce((t, e, i) => slow[i] ? t + e.ms : t, 0) < 100 || (aim(h), E.some(e => e.v === undefined || e.at.some((v, i) => v !== at[i])))) { drop(); return plain(); }
    const of = (L, v) => { const s = Math.cbrt(Math.abs(v) + 1e-9), B = K.makeBoxFromCorners({ x: at[0] - s, y: at[1] - s, z: at[2] - s }, { x: at[0] + s, y: at[1] + s, z: at[2] + s }), W = L.flatMap(f => K.getSubShapes(f, 'wire')), M = W.map(w => K.transform(w, FLIP)), C = K.makeCompound([B, ...L, ...M]), b = 8 * s ** 3, c = K.getCenterOfMass(C), I = K.getInertia(C), m = v + b, k = b * s * s * 2 / 3; for (const q of [B, C, ...W, ...M]) gr(q); return shift({ m, c: [(c.x - at[0]) * m, (c.y - at[1]) * m, (c.z - at[2]) * m], I }, 1, k); };
    // from the centre to that point (way 1) or back (way −1); less: what the cube has round its own middle
    const shift = ({ m, c, I }, way, less = 0) => { const [x, y, z] = c.map(v => v / m), d = [y * y + z * z, -x * y, -x * z, -x * y, x * x + z * z, -y * z, -x * z, -y * z, x * x + y * y]; return { c, I: I.map((v, i) => v + way * m * d[i] - (i % 4 ? 0 : less)) }; };
    try { const rest = F.filter((_, i) => !slow[i]), L = [...(rest.length ? [of(rest, E.reduce((t, e, i) => slow[i] ? t : t + e.v, 0))] : []), ...F.map((f, i) => slow[i] ? E[i].m ??= (K.pause?.(), of([f], E[i].v)) : null).filter(Boolean)], c = [0, 1, 2].map(i => L.reduce((t, q) => t + q.c[i], 0)), I = Array.from({ length: 9 }, (_, i) => L.reduce((t, q) => t + q.I[i], 0)); drop(); return [{ x: at[0] + c[0] / V, y: at[1] + c[1] / V, z: at[2] + c[2] / V }, shift({ m: V, c, I }, -1).I]; } catch (e) { if (e.stopped || /memory/i.test(e.message)) throw e; drop(); return plain(); }
  };
  // Solids with 24 faces or more are taken face by face, everything else at once
  const space = h => {
    const S = K.isSolid(h) ? [h] : K.getSubShapes(h, 'solid'), F = S.map(s => K.getSubShapes(s, 'face')), n = F.reduce((t, L) => t + L.length, 0), drop = () => { for (const L of F) for (const f of L) gr(f); if (S[0] !== h) for (const s of S) gr(s); };
    try { if (n < 24 || n < K.subShapeCount(h, 'face')) { const v = gv(h); drop(); return v; }
      aim(h); let s = 0; for (const L of F) for (const f of L) { s += timed(f); if (find(f).f !== f) gr(f); } if (S[0] !== h) for (const q of S) gr(q); return s; } catch (e) { if (/memory/i.test(e.message)) throw e; return gv(h); }
  };
  const memo = (m, fn) => h => { let v = m.get(h); if (v === undefined) { v = fn(h); m.set(h, v); } return v; };
  // Is a solid sound? Nearly all of that question is asked of each face by itself, so the faces that were sound one step earlier are not asked again. What is left is how they hang together:
  // every edge is used twice, once each way, and the faces of a skin are all of one piece. Whatever does not fit in here is asked of the engine as a whole, and only its answer counts when something is wrong
  const RIM = 0x7fffffff, usesOf = (f, e) => e.u ??= (() => { const tip = K.surfaceType(f) !== 'plane' && K.surfaceType(f) !== 'cylinder', out = [], W = K.getSubShapes(f, 'wire'); for (const w of W) { for (const h of K.iterShapes(w)) { const o = K.shapeOrientation(h); if (o !== 'forward' && o !== 'reversed') /* a line that only lies in the face */; else if (!tip || K.getLength(h) > 1e-9) out.push((K.hashCode(h, RIM) + 1) * (o === 'forward' ? 1 : -1)); gr(h); } gr(w); } return out; })();
  const closed = L => { const at = new Map(), up = L.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < L.length; i++) for (const q of L[i]) { const k = Math.abs(q), o = at.get(k); if (!o) { at.set(k, [q, i, 1]); continue; } if (o[2] !== 1 || o[0] !== -q) return false; o[2] = 2; up[root(i)] = root(o[1]); } for (const o of at.values()) if (o[2] !== 2) return false; const r = root(0); return L.every((_, i) => root(i) === r); };
  const sound = h => {
    const n = K.subShapeCount(h, 'face'); if (n < 40 || !K.isSolid(h)) return iv(h); const F = K.getSubShapes(h, 'face'), E = F.map(find), rest = () => { F.forEach((f, i) => { if (E[i].f !== f) gr(f); }); }, whole = () => { const r = iv(h); if (r) for (const e of E) e.ok = true; rest(); return r; };
    if (E.filter(e => !e.ok).length > n / 2) return whole(); const SH = K.getSubShapes(h, 'shell'); let good = true, fresh = 0;
    for (const s of SH) { const G = K.getSubShapes(s, 'face'), L = G.map(find); if (L.some(e => !e.ok)) fresh++; for (let i = 0; i < G.length && good; i++) { const e = L[i]; if (!e.ok && !(e.ok = iv(G[i]))) good = false; usesOf(G[i], e); } good &&= closed(L.map(e => e.u)); G.forEach((f, i) => { if (L[i].f !== f) gr(f); }); gr(s); if (!good) break; }
    if (!good || fresh > 1) return whole(); rest(); return true;
  };
  K.getVolume = memo(vol, space); K.getSurfaceArea = memo(area, skinOf); K.ofFace = find; K.isValid = memo(ok, sound); K.isValidWhole = iv;
  K.volKnown = h => vol.has(h);
  K.release = h => { if (mine.has(h)) return; vol.delete(h); area.delete(h); ok.delete(h); seen.delete(h); boxes.delete(h); manyFree.delete(h); return gr(h); };
  K.releaseSince = mark => { const top = K.checkpoint(); for (const h of mine) if (h >= mark) { for (let i = mark; i < top; i++) try { K.release(i); } catch (e) { } return; } for (const m of [vol, area, ok, seen, boxes, manyFree]) for (const h of m.keys()) if (h >= mark) m.delete(h); rs(mark); };
  K.nextTurn = () => { turn++; if (mine.size < 3000 || turn % 8) return; for (const [k, L] of faces) { const keep = L.filter(e => { if (e.t > turn - 12) return true; mine.delete(e.f); gr(e.f); return false; }); keep.length ? faces.set(k, keep) : faces.delete(k); } }; // called once per rebuild
  return K;
}
