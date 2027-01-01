// Things on a part that a shop calls by name: chamfers, rounds, keyways and flats on a shaft. They are read off the finished solid, so it does not matter how they were drawn.
// Only what the surfaces show without a doubt is named; everything else is left out. Called from onface.js, lengths in the unit of the part, out in mm
import { add, cross, dot, len, mul, norm, sub } from './sheetfold.js';

// c: { list, edges, data, spot, hollow, maker, tol, big, u }, kinds: { step: type }, sizes: { step: [sizes it was given, in mm] }. Faces go out as numbers, { f: [..] }
export function namedOf(c, kinds, whole) {
  const { list, edges, data, spot, hollow, maker, tol, u } = c, by = new Map(list.map(g => [g.i, g])), at = new Map(list.map(g => [g.i, []])), out = { chamfers: [], rounds: [], keyways: [], flats: [] }, MAX = 200;
  for (const e of edges) { const [a, b] = e.f; if (b == null || a === b) continue; at.get(a)?.push({ e, o: b }); at.get(b)?.push({ e, o: a }); }
  const D = i => data(by.get(i)), r5 = v => +(+v).toFixed(5) + 0, mm = v => r5(v * u), P = p => p.map(mm), V3 = p => p.map(v => +(+v).toFixed(6) + 0), type = i => kinds[i] || '';
  const span = (i, a, p) => { let lo = Infinity, hi = -Infinity; for (const t of by.get(i).T) for (const q of t.slice(0, 3)) { const s = dot(sub(q, p), a); lo = Math.min(lo, s); hi = Math.max(hi, s); } return [lo, hi]; };
  const off = (p, q, a) => { const w = sub(p, q); return len(sub(w, mul(a, dot(w, a)))); }, par = (a, b) => Math.abs(dot(a, b)) > 1 - 1e-7, square = (a, b) => Math.abs(dot(a, b)) < 1e-6, coax = (p, q) => !!p.a && !!q.a && par(p.a, q.a) && off(p.p, q.p, p.a) < tol;
  const sharp = i => at.get(i).filter(z => !z.e.smooth), step = (o, id) => id ? { ...o, by: id } : o, seen = new Set();
  const isCham = id => /^chamfer$/.test(type(id)), isRound = id => /^(fillet|round|fround)$/.test(type(id)), copy = id => /pattern|mirror/.test(type(id));
  const cones = [];
  // a chamfer between the end of a part and a taper. Only where a chamfer step made it, as two cones in a row can be anything
  function taper(i, all, N, pl) {
    const q = D(i), id = maker(i); if (!isCham(id)) return; const co = N.find(z => D(z.o).k === 'cone' && coax(D(z.o), q)); if (!co) return; const z = pl.e.pts[0], A = co.e.pts[0], ax = p => dot(sub(p, q.p), q.a), rad = p => off(p, q.p, q.a), out2 = by.get(co.o).T.flatMap(t => t.slice(0, 3)).sort((p, r) => Math.abs(ax(r) - ax(A)) - Math.abs(ax(p) - ax(A)))[0], slope = (rad(out2) - rad(A)) / (ax(out2) - ax(A)); if (!isFinite(slope)) return;
    const h = ax(z) - ax(A), rC = rad(A) + h * slope, la = Math.hypot(h, rC - rad(A)), lb = Math.abs(rC - rad(z)), w = Math.hypot(h, rad(z) - rad(A)), deg = Math.acos(Math.max(-1, Math.min(1, (h * h + (rad(z) - rad(A)) * (rC - rad(A))) / (la * w)))) * 180 / Math.PI; if (!(la > tol && lb > tol)) return;
    out.chamfers.push(step({ size: mm(la), angle: r5(deg), legs: [mm(la), mm(lb)], d: mm(2 * rC), outside: !hollow(co.o), taper: true, f: all }, id));
  }
  for (const g of list) {
    const q = D(g.i); if (seen.has(g.i)) continue;
    // ---- a cone between the end of a round and the round itself ----
    if (q.k === 'cone' && Math.abs(q.w) > 1e-3) {
      const all = whole([g.i]), N = all.flatMap(sharp); all.forEach(i => seen.add(i)); const cy = N.find(z => D(z.o).k === 'cylinder' && coax(D(z.o), q)), run = all.some(i => at.get(i).some(z => z.e.smooth && !all.includes(z.o))) /* it runs on into a straight piece: no round of its own, a corner of the edge */, pl = N.find(z => D(z.o).k === 'plane' && par(D(z.o).n, q.a)); if (!pl) continue; if (!cy) { taper(g.i, all, N, pl); continue; }
      const id = maker(g.i); if (type(id) === 'hole') continue; /* a countersink: it is told with its hole */ const sure = isCham(id), [lo, hi] = span(g.i, q.a, q.p), ax = hi - lo, rad = ax * Math.tan(Math.abs(q.w)), R = D(cy.o).R, [a, b] = span(cy.o, q.a, q.p), deg = Math.abs(q.w) * 180 / Math.PI;
      if (!sure && (!cy.e.convex || !pl.e.convex || ax > (b - a) / 2 || Math.max(ax, rad) > 0.12 * R + 1.5 / u || rad > 0.3 * R && !run || deg < 10 || deg > 80)) continue;
      if (!run) { const c0 = mul(q.a, (lo + hi) / 2), twin = cones.find(z => Math.abs(z.ax - ax) < tol && Math.abs(z.rad - rad) < tol && Math.abs(z.R - R) < tol && par(z.a, q.a) && len(sub(add(q.p, c0), z.c)) < tol); if (twin) { twin.q.f.push(...all); continue; } /* one chamfer that splines or a keyway cut into pieces */ cones.push({ ax, rad, R, a: q.a, c: add(q.p, c0) }); }
      out.chamfers.push(step({ size: mm(ax), angle: r5(deg), legs: [mm(ax), mm(rad)], ...(run ? { corner: mm(R) } : { d: mm(2 * R), outside: !hollow(cy.o) }), ...(cy.e.convex ? {} : { inside: true }), f: all }, id)); if (!run) cones.at(-1).q = out.chamfers.at(-1);
    }
    // ---- a narrow flat strip along the edge between two flat faces ----
    else if (q.k === 'plane') {
      const L = sharp(g.i).filter(z => z.e.line && D(z.o).k === 'plane').sort((a, b) => b.e.len - a.e.len), A = L[0], B = A && L.find(z => z !== A && z.o !== A.o && par(z.e.d, A.e.d)); if (!B || A.e.convex !== B.e.convex) continue;
      const p = D(A.o), r = D(B.o), d = A.e.d, c2 = dot(p.n, r.n), s2 = Math.sqrt(Math.max(0, 1 - c2 * c2)); if (s2 < 0.05 || !square(p.n, d) || !square(r.n, d)) continue;
      const la = Math.abs(dot(sub(A.e.pts[0], r.p), r.n)) / s2, lb = Math.abs(dot(sub(B.e.pts[0], p.p), p.n)) / s2, w = Math.abs(dot(sub(B.e.pts[0], A.e.pts[0]), norm(cross(q.n, d)))); if (!(la > tol && lb > tol)) continue;
      const wide = (i, n) => { const [a, b] = span(i, norm(cross(n, d)), A.e.pts[0]); return b - a; }, id = maker(g.i), even = Math.abs(la - lb) < 2 * tol, fits = Math.abs(c2) < 1e-6 && even && la < wide(A.o, p.n) / 2 && lb < wide(B.o, r.n) / 2;
      if (!isCham(id) && !(fits && (copy(id) ? w < 0.5 * A.e.len : A.e.convex && w < 0.5 * Math.min(A.e.len, B.e.len)))) continue;
      const X = [A.e.pts[0], A.e.pts.at(-1)], go = dot(sub(A.e.pts[0], r.p), r.n), nA = norm(sub(r.n, mul(p.n, c2))), c0 = X.map(x => sub(x, mul(nA, go / dot(nA, r.n))));
      out.chamfers.push(step({ size: mm(la), angle: r5(Math.acos(Math.min(1, Math.abs(dot(q.n, p.n)))) * 180 / Math.PI), legs: [mm(la), mm(lb)], ...(A.e.convex ? {} : { inside: true }), from: P(c0[0]), to: P(c0[1]), next: [A.o, B.o], f: [g.i] }, id));
    }
    if (out.chamfers.length >= MAX) break;
  }
  // ---- rounds: made by a step of that kind, or a round corner that runs into flat faces on both sides ----
  const R = new Map(); for (const g of list) {
    const q = D(g.i); if (!['cylinder', 'torus', 'sphere'].includes(q.k)) continue; const soft = at.get(g.i).filter(z => z.e.smooth), r = q.k === 'torus' ? q.r : q.R; if (!(r > 0) || soft.length < 2) continue;
    const corner = q.k === 'cylinder' && soft.filter(z => z.e.line && D(z.o).k === 'plane').length >= 2, id = maker(g.i); if (!isRound(id) && !corner && !(copy(id) && q.k !== 'cylinder')) continue; const inn = hollow(g.i), k = [id || '', r5(r * u).toFixed(3), inn].join('|');
    if (!R.has(k)) R.set(k, step({ radius: mm(r), inside: inn, f: [] }, id)); R.get(k).f.push(g.i);
  }
  out.rounds.push(...[...R.values()].sort((a, b) => a.radius - b.radius).slice(0, MAX)); for (const q of out.rounds) { q.count = q.f.length; if (q.f.length > 60) q.f = q.f.slice(0, 60); }
  // ---- a floor with two walls that stand up to a round: a keyway. A flat that runs out into the round on both sides: a flat ----
  const took = new Set(); for (const g of list) { // a round floor between two flat sides, across a shaft: the seat of a half-round key, cut by plunging a disc
    const q = D(g.i); if (q.k !== 'cylinder' || !hollow(g.i)) continue; const W = sharp(g.i).filter(z => !z.e.convex && D(z.o).k === 'plane' && par(D(z.o).n, q.a)), A = W[0], B = A && W.find(z => dot(D(z.o).n, D(A.o).n) < 0); if (!B || out.keyways.some(k => k.f.includes(g.i))) continue; const a = D(A.o), b = D(B.o), w = Math.abs(dot(sub(a.p, b.p), q.a)), all = whole([g.i]);
    const rim = z => sharp(z.o).map(y => D(y.o)).filter(y => y.k === 'cylinder' && y.a && square(y.a, q.a)), near = rim(A).find(y => rim(B).some(x => coax(x, y) && Math.abs(x.R - y.R) < tol)); if (!near || at.get(g.i).some(z => D(z.o).k === 'plane' && !par(D(z.o).n, q.a)) || sharp(g.i).some(z => z.e.convex && !(D(z.o).k === 'cylinder' && coax(D(z.o), near)))) continue;
    const v = sub(q.p, near.p), c = sub(sub(v, mul(near.a, dot(v, near.a))), mul(q.a, dot(v, q.a))), h = len(c); if (!(h > tol) || h - q.R < tol || h - q.R >= near.R) continue; const n = mul(c, 1 / h), half = Math.sqrt(Math.max(0, q.R ** 2 - (near.R - h) ** 2)), mid = (dot(sub(a.p, near.p), q.a) + dot(sub(b.p, near.p), q.a)) / 2; if (!(half > 0) || w > 0.9 * near.R) continue;
    out.keyways.push(step({ on: 'shaft', d: mm(2 * near.R), width: mm(w), depth: mm(near.R - (h - q.R)), length: mm(2 * half), ends: ['cutter', 'cutter'], disc: mm(2 * q.R), middle: P(add(add(add(near.p, mul(near.a, dot(v, near.a))), mul(q.a, mid)), mul(n, near.R))), along: V3(near.a), out: V3(n), ...(Math.abs(mid) > 2 * tol ? { beside: mm(Math.abs(mid)) } : {}), f: all, walls: [A.o, B.o] }, maker(g.i))); all.forEach(i => took.add(i));
  }
  for (const g of list) {
    const q = D(g.i); if (q.k !== 'plane' || took.has(g.i)) continue; const L = sharp(g.i).filter(z => z.e.line), walls = L.filter(z => !z.e.convex && D(z.o).k === 'plane' && square(D(z.o).n, q.n)); let done = false;
    for (let i = 0; i < walls.length && !done; i++) for (let j = i + 1; j < walls.length && !done; j++) {
      const a = D(walls[i].o), b = D(walls[j].o); if (walls[i].o === walls[j].o || !par(a.n, b.n) || dot(a.n, b.n) > 0) continue; /* they look at each other */ const s = a.n, w = Math.abs(dot(sub(a.p, b.p), s)), way = norm(cross(q.n, s));
      const rim = k => sharp(walls[k].o).map(z => D(z.o)).filter(z => z.k === 'cylinder' && par(z.a, way)), near = rim(i).filter(z => rim(j).some(y => coax(y, z) && Math.abs(y.R - z.R) < tol)).sort((x, y) => y.R - x.R)[0]; if (!near) continue;
      const h = dot(sub(q.p, near.p), q.n), shaft = h > 0; if (shaft ? !(h < near.R) : !(-h > near.R - tol)) continue; const [lo, hi] = span(g.i, way, near.p), l = hi - lo; if (w > 0.9 * near.R || w > 3 * l || Math.abs(Math.abs(h) - near.R) > 1.5 * w) continue; /* wider or deeper: a notch, no seat for a key */
      const mouth = add(near.p, mul(way, (lo + hi) / 2)), mid = (dot(sub(a.p, near.p), s) + dot(sub(b.p, near.p), s)) / 2, ends = [lo, hi].map((v, k) => { const Z = at.get(g.i).map(z => ({ z, d: D(z.o) })).filter(({ z }) => z.e.pts.some(p => Math.abs(dot(sub(p, near.p), way) - v) < 2 * tol)); return Z.some(({ z, d }) => d.k === 'cylinder' && par(d.a, q.n) && hollow(z.o)) ? 'round' : Z.some(({ z, d }) => d.k === 'plane' && par(d.n, way) && !z.e.convex) ? 'square' : Z.some(({ z, d }) => d.k === 'cylinder' && !z.e.convex) ? 'cutter' : 'open'; });
      out.keyways.push(step({ on: shaft ? 'shaft' : 'bore', d: mm(2 * near.R), width: mm(w), depth: mm(Math.abs(Math.abs(h) - near.R)), length: mm(l), ends, middle: P(add(add(mouth, mul(s, mid)), mul(q.n, shaft ? near.R : -near.R))), along: V3(way), out: V3(q.n), ...(Math.abs(mid) > 2 * tol ? { beside: mm(Math.abs(mid)) } : {}), f: [g.i], walls: [walls[i].o, walls[j].o] }, maker(g.i))); took.add(g.i); done = true;
    }
    if (done) continue;
    const C = L.filter(z => z.e.convex && D(z.o).k === 'cylinder' && !hollow(z.o) && par(z.e.d, D(z.o).a)), A = C[0], B = A && C.find(z => z !== A && coax(D(z.o), D(A.o)) && Math.abs(D(z.o).R - D(A.o).R) < tol && len(sub(z.e.mid, A.e.mid)) > tol); if (!B) continue;
    const z = D(A.o), h = dot(sub(q.p, z.p), q.n), [lo, hi] = span(g.i, z.a, z.p); if (!square(q.n, z.a) || !(h > tol && h < z.R - tol)) continue; /* at the axis or beyond it: half a round, or a tongue */
    out.flats.push(step({ d: mm(2 * z.R), depth: mm(z.R - h), height: mm(h), width: mm(2 * Math.sqrt(z.R * z.R - h * h)), length: mm(hi - lo), middle: P(add(add(z.p, mul(z.a, (lo + hi) / 2)), mul(q.n, h))), along: V3(z.a), out: V3(q.n), f: [g.i] }, maker(g.i)));
  }
  // the same seat several times round one axis is a spline. A single one that is nearly as deep as wide is a notch
  const like = (a, b) => a.on === b.on && Math.abs(a.d - b.d) < 1e-3 && Math.abs(a.width - b.width) < 1e-3 && Math.abs(a.depth - b.depth) < 1e-3 && par(a.along, b.along) && Math.abs(dot(sub(a.middle, b.middle), a.along)) < 1e-3; for (const a of out.keyways) { const n = out.keyways.filter(b => like(a, b)).length; if (n > 3) a.spline = n; } out.keyways = out.keyways.filter(a => a.spline || a.disc || a.depth <= 0.75 * a.width);
  for (const a of out.flats) { const b = out.flats.find(z => z !== a && z.d === a.d && dot(z.out, a.out) < -1 + 1e-6 && Math.abs(dot(sub(z.middle, a.middle), a.along)) < 0.01); if (b) a.across = r5(a.height + b.height); }
  return out;
}
