// A dome over a flat face. Over a round or an oval outline it is exact: a part of a ball, or half an ellipsoid.
// Over any other outline it takes the shape of a skin blown up from below, held along the edge: highest where the outline is widest, level there, and running out into every corner
const v3 = (x, y, z) => ({ x, y, z }), TAU = 2 * Math.PI, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// how far a skin under pressure rises over an outline, 1 at its highest: solved on a net of squares, with the true distance to the edge at its rim
export function skin(P, n = 56) {
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), d = Math.max(x1 - x0, y1 - y0) / n, nx = Math.ceil((x1 - x0) / d) + 1, ny = Math.ceil((y1 - y0) / d) + 1;
  const inside = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const reach = (x, y, ux, uy) => { let t = 1; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], D = ux * ey - uy * ex; if (Math.abs(D) < 1e-15) continue; const s = ((a[0] - x) * ey - (a[1] - y) * ex) / D, r = ((a[0] - x) * uy - (a[1] - y) * ux) / D; if (s > 1e-9 && r >= -1e-9 && r <= 1 + 1e-9) t = Math.min(t, s / d); } return Math.max(t, 1e-3); };
  const C = [], id = new Map(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5 * (nx < 6)) * d, y = y0 + (j + 0.5 * (ny < 6)) * d; if (inside(x, y)) { id.set(j * nx + i, C.length); C.push({ x, y, i, j, z: 0 }); } }
  for (const c of C) { c.n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => { const t = reach(c.x, c.y, a, b), k = id.get((c.j + b) * nx + c.i + a); return t < 0.999 || k === undefined ? { t, k: -1 } : { t: 1, k }; }); const [e, w, o, s] = c.n; c.w = [2 / (e.t * (e.t + w.t)), 2 / (w.t * (e.t + w.t)), 2 / (o.t * (o.t + s.t)), 2 / (s.t * (o.t + s.t))]; c.s = c.w[0] + c.w[1] + c.w[2] + c.w[3]; }
  for (let it = 0, m = 1; it < 600 && m > 1e-5; it++) { m = 0; for (const c of C) { let q = 1; for (let k = 0; k < 4; k++) if (c.n[k].k >= 0) q += c.w[k] * C[c.n[k].k].z; const z = c.z + 1.88 * (q / c.s - c.z); m = Math.max(m, Math.abs(z - c.z) / (1 + Math.abs(z))); c.z = z; } }
  const top = Math.max(...C.map(c => c.z)); for (const c of C) c.z /= top; return { C, d, x0, y0, x1, y1, inside };
}
// F: the face, lying in z = 0. Gives { solid } between it and the dome, upwards, or { skin }: the faces that take the place of the flat one
export function domeOver(K, F, h, kind) {
  const W = K.getSubShapes(F, 'wire'); if (W.length > 1) throw new Error('There is a hole in this face. Put the dome on first, and the hole after it'); const E = K.getSubShapes(W[0], 'edge'), D = E.map(e => K.curveData(e)), c0 = D[0];
  const same = q => q.kind === 'circle' && Math.abs(q.radius - c0.radius) < 1e-6 && Math.hypot(q.center.x - c0.center.x, q.center.y - c0.center.y) < 1e-6;
  if (D.every(same)) {
    const r = c0.radius, at = s => K.translate(s, c0.center.x, c0.center.y, 0); if (kind === 'ball') { if (h > r + 1e-9) throw new Error(`Half a ball is the most: ${+r.toFixed(3)} mm here. Take Oval for a higher dome`); const R = (r * r + h * h) / (2 * h), a = K.makeLineEdge(v3(0, 0, 0), v3(r, 0, 0)), t = Math.atan2(r, R - h) / 2, m = K.makeArcEdge(v3(r, 0, 0), v3(R * Math.sin(t), 0, h - R + R * Math.cos(t)), v3(0, 0, h)), b = K.makeLineEdge(v3(0, 0, h), v3(0, 0, 0)); return { solid: at(K.revolve(K.makeFace(K.makeWire([a, m, b])), { point: v3(0, 0, 0), direction: v3(0, 0, 1) }, TAU)) }; }
    return { solid: at(half(K, r, r, h)) };
  }
  if (D.length === 1 && c0.kind === 'ellipse' && c0.majorRadius) { const x = c0.majorDirection; if (x) return { solid: K.transform(half(K, c0.majorRadius, c0.minorRadius, h), [x.x, -x.y, 0, c0.center.x, x.y, x.x, 0, c0.center.y, 0, 0, 1, 0]) }; }
  if (kind === 'ball') throw new Error('Part of a ball needs a round face. Take Oval for this outline');
  const P = []; for (const l of chain(K, E)) P.push(...l); const s = skin(P); let best = null;
  for (const g of [7, 9, 6, 11]) { // points on a net over the outline, dense enough for a narrow one too. The surface that meets the wanted height best is taken
    const w = s.x1 - s.x0, b = s.y1 - s.y0, k = Math.max(w, b) / g, ix = Math.max(3, Math.round(w / k)), iy = Math.max(3, Math.round(b / k)), pts = new Map(), pick = (x, y) => { let q = null, m = 1e9; for (const c of s.C) { const d = Math.hypot(c.x - x, c.y - y); if (d < m) { m = d; q = c; } } return m < s.d ? q : null; };
    const top = s.C.reduce((a, c) => c.z > a.z ? c : a); pts.set(top.i + ',' + top.j, top); for (let i = 1; i < 2 * ix; i += 2) for (let j = 1; j < 2 * iy; j += 2) { const c = pick(s.x0 + w * i / ix / 2, s.y0 + b * j / iy / 2); if (c && c.z > 0.03 && Math.hypot(c.x - top.x, c.y - top.y) > 0.4 * k) pts.set(c.i + ',' + c.j, c); }
    try {
      const S = K.fillSurface(E, { points: [...pts.values()].map(c => v3(c.x, c.y, h * c.z)), tolerance3d: 1e-3 }), f = K.getSubShapes(S, 'face'); let so = K.sewAndSolidify([F, ...f], 0.01); if (K.getVolume(so) < 0) so = K.reverseShape(so); if (!K.isValid(so) || K.getSubShapes(so, 'face').length !== f.length + 1) continue;
      let hi = 0, lo = 0; for (const q of f) { const u = K.uvBounds(q), W = [u.uMax - u.uMin, u.vMax - u.vMin], look = (a, b) => { const t = K.pointOnSurface(q, a, b); return s.inside(t.x, t.y) ? t.z : 0; }; let at = null; for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) { const a = u.uMin + W[0] * i / 24, b = u.vMin + W[1] * j / 24, z = look(a, b); lo = Math.min(lo, z); if (z > hi) { hi = z; at = [a, b]; } } for (let r = 1 / 48; at && r > 1e-4; r /= 2) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = Math.min(u.uMax, Math.max(u.uMin, at[0] + i * r * W[0])), b = Math.min(u.vMax, Math.max(u.vMin, at[1] + j * r * W[1])), z = look(a, b); if (z > hi) { hi = z; at = [a, b]; } } }
      const off = Math.max(Math.abs(hi - h) / h, -lo / h); if (!best || off < best.off) best = { skin: f, off, hi }; if (off < 0.015) break;
    } catch (e) { if (/memory/i.test(e.message)) throw e; }
  }
  if (!best || best.off > 0.06) throw new Error('This outline is too uneven for a dome. Take a simpler one, or Smooth body'); const k = h / best.hi; return { skin: Math.abs(k - 1) < 1e-6 ? best.skin : best.skin.map(q => K.generalTransform(q, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, k, 0])) }; /* the height is the one that was typed */
}
// half an ellipsoid, flat side down: a quarter of an oval turned round, and pulled wide where it is not round
function half(K, a, b, h) {
  const flat = K.makeFace(K.makeWire([K.makeLineEdge(v3(0, 0, 0), v3(a, 0, 0)), Math.abs(a - h) < 1e-9 ? K.makeArcEdge(v3(a, 0, 0), v3(a * Math.SQRT1_2, 0, a * Math.SQRT1_2), v3(0, 0, a)) : a > h ? K.makeEllipseArc(v3(0, 0, 0), v3(0, -1, 0), a, h, 0, Math.PI / 2, v3(1, 0, 0)) : K.makeEllipseArc(v3(0, 0, 0), v3(0, -1, 0), h, a, -Math.PI / 2, 0, v3(0, 0, 1)), K.makeLineEdge(v3(0, 0, h), v3(0, 0, 0))])), s = K.revolve(flat, { point: v3(0, 0, 0), direction: v3(0, 0, 1) }, TAU);
  return Math.abs(a - b) < 1e-9 ? s : K.generalTransform(s, [1, 0, 0, 0, 0, b / a, 0, 0, 0, 0, 1, 0]);
}
// the outline as points, edge after edge, all one way round
function chain(K, E) {
  const L = E.map(e => { const { first, last } = K.curveParameters(e), n = K.curveData(e).kind === 'line' ? 1 : 24; return Array.from({ length: n + 1 }, (_, i) => { const p = K.curvePointAtParam(e, first + (last - first) * i / n); return [p.x, p.y]; }); }), out = [L.shift()];
  while (L.length) { const z = out[out.length - 1].at(-1); let k = 0, back = false, m = 1e9; L.forEach((l, i) => { const a = dist(l[0], z), b = dist(l.at(-1), z); if (a < m) { m = a; k = i; back = false; } if (b < m) { m = b; k = i; back = true; } }); const l = L.splice(k, 1)[0]; out.push(back ? l.reverse() : l); if (out.length === 2 && dist(out[0].at(-1), out[1][0]) > 1e-3 && dist(out[0][0], out[1][0]) < 1e-3) out[0].reverse(); }
  return out.map(l => l.slice(0, -1));
}
