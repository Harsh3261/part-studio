// Exact geometry engine: turns a feature document into a boundary-representation solid with OpenCascade.
// Same inputs and outputs as kernel.js (the mesh engine), plus exact edge lines, picked-edge references and STEP.
import { evalExpr, resolveVars, SCREWS, COARSE, UNC, sketchLoops } from './kernel.js';
import { solveSketch, CONS } from './solver.js';

const TAU = 2 * Math.PI, RAD = Math.PI / 180;
const O = { x: 0, y: 0, z: 0 }, ZD = { x: 0, y: 0, z: 1 };
const v3 = (x, y, z) => ({ x, y, z });
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
const blank = x => String(x ?? '').trim() === '';

export const usesMesh = doc => (doc.features || []).some(f => f.type === 'stl' && !f.off);

// ---------- 2D profiles as exact lines and arcs ----------
// loop: { circle: [cx, cy, r] } or { segs: [{a, b, m?}] } where m is the arc's middle point; poly = points used for nesting tests
function polyLoop(pts) { // pts: [[x, y, filletR]]
  const n = pts.length, P = pts.filter((p, i) => Math.hypot(p[0] - pts[(i + 1) % n][0], p[1] - pts[(i + 1) % n][1]) > 1e-7);
  const k = P.length; if (k < 3) return null;
  const c = P.map((B, i) => {
    const A = P[(i - 1 + k) % k], C = P[(i + 1) % k], r = +B[2] || 0; if (!(r > 0)) return { a: [B[0], B[1]], b: [B[0], B[1]] };
    const ux = A[0] - B[0], uy = A[1] - B[1], vx = C[0] - B[0], vy = C[1] - B[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    const ang = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / lu / lv)));
    if (ang < 1e-3 || Math.PI - ang < 1e-3) return { a: [B[0], B[1]], b: [B[0], B[1]] };
    let t = r / Math.tan(ang / 2), rr = r; const tm = Math.min(lu, lv) * 0.5; if (t > tm) { t = tm; rr = t * Math.tan(ang / 2); }
    const bx = ux / lu + vx / lv, by = uy / lu + vy / lv, bl = Math.hypot(bx, by), dc = rr / Math.sin(ang / 2), cx = B[0] + bx / bl * dc, cy = B[1] + by / bl * dc;
    return { a: [B[0] + ux / lu * t, B[1] + uy / lu * t], b: [B[0] + vx / lv * t, B[1] + vy / lv * t], m: [cx - bx / bl * rr, cy - by / bl * rr] };
  });
  const segs = [], poly = [];
  c.forEach((q, i) => {
    poly.push(q.a); if (q.m) { segs.push({ a: q.a, b: q.b, m: q.m }); poly.push(q.m, q.b); }
    const nx = c[(i + 1) % k]; if (Math.hypot(nx.a[0] - q.b[0], nx.a[1] - q.b[1]) > 1e-7) segs.push({ a: q.b, b: nx.a });
  });
  return { segs, poly };
}
const circleLoop = (x, y, r) => ({ circle: [x, y, r], poly: Array.from({ length: 48 }, (_, i) => [x + r * Math.cos(i * TAU / 48), y + r * Math.sin(i * TAU / 48)]) });
const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const segX = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < -1e-12 && o(c, d, a) * o(c, d, b) < -1e-12; };
const crosses = (p, q) => { for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) if (segX(p[i], p[(i + 1) % p.length], q[j], q[(j + 1) % q.length])) return true; return false; };
const selfX = p => { for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length; j++) if (!(i === 0 && j === p.length - 1) && segX(p[i], p[(i + 1) % p.length], p[j], p[(j + 1) % p.length])) return true; return false; };

export function profileLoops(sk, ev, isRevolve) {
  const kind = sk.shape || 'rect'; let loops = [];
  const r = sk.fillet ? ev(sk.fillet, 'Corner radius') : 0;
  if (kind === 'rect') {
    const w = ev(sk.w, 'Width'), h = ev(sk.h, 'Height'); if (!(w > 0 && h > 0)) throw new Error('Width and height must be above 0');
    if (r > 0 && r * 2 >= Math.min(w, h)) throw new Error('Corner radius is too large for this rectangle');
    const x = isRevolve ? 0 : -w / 2, y = isRevolve ? 0 : -h / 2; loops = [polyLoop([[x, y, r], [x + w, y, r], [x + w, y + h, r], [x, y + h, r]])];
  } else if (kind === 'circle') {
    const d = ev(sk.d, 'Diameter'); if (!(d > 0)) throw new Error('Diameter must be above 0'); loops = [circleLoop(0, 0, d / 2)];
  } else if (kind === 'slot') {
    const l = ev(sk.w, 'Length'), d = ev(sk.d, 'Width'); if (!(d > 0) || !(l >= d)) throw new Error('Slot length must be at least its width');
    const q = d / 2, c = (l - d) / 2;
    loops = [c < 1e-7 ? circleLoop(0, 0, q) : { segs: [{ a: [-c, -q], b: [c, -q] }, { a: [c, -q], b: [c, q], m: [c + q, 0] }, { a: [c, q], b: [-c, q] }, { a: [-c, q], b: [-c, -q], m: [-c - q, 0] }], poly: [[-c, -q], [c, -q], [c + q, 0], [c, q], [-c, q], [-c - q, 0]] }];
  } else if (kind === 'polygon') {
    const n = Math.round(ev(sk.n, 'Sides')), d = ev(sk.d, 'Size'); if (!(n >= 3 && n <= 200)) throw new Error('Sides must be 3 to 200'); if (!(d > 0)) throw new Error('Size must be above 0');
    const R = sk.across === 'flats' ? d / 2 / Math.cos(Math.PI / n) : d / 2;
    loops = [polyLoop(Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + i * TAU / n; return [R * Math.cos(a), R * Math.sin(a), r]; }))];
  } else if (kind === 'sketch') {
    let ents = sk.ents || [];
    if (sk.cons && sk.cons.length) {
      for (const c of sk.cons) if (CONS[c.t] && CONS[c.t].dim) ev(c.v, 'Sketch dimension');
      const s = solveSketch(sk.ents, sk.cons, x => ev(x, 'Sketch dimension'), { dof: false });
      if (!s.ok) throw new Error('Sketch relations cannot all be met with these values — open the sketch to fix them'); ents = s.ents;
    }
    for (const e of ents) { if (e.t === 'poly' && e.pts?.length >= 3) loops.push(polyLoop(e.pts)); else if (e.t === 'circle' && e.d > 0) loops.push(circleLoop(e.c[0], e.c[1], e.d / 2)); }
    loops = loops.filter(Boolean); if (!loops.length) throw new Error('Sketch has no closed outline yet');
  } else if (kind === 'dxf') {
    loops = (sk.loops || []).filter(l => l.length >= 3).map(l => polyLoop(l.map(p => [p[0], p[1], 0]))).filter(Boolean); if (!loops.length) throw new Error('No closed outlines in this DXF');
  } else {
    const pts = (sk.pts || []).map(p => [Number(p[0]), Number(p[1]), r]).filter(p => isFinite(p[0]) && isFinite(p[1])); const l = pts.length >= 3 && polyLoop(pts); if (!l) throw new Error('Sketch needs at least 3 points'); loops = [l];
  }
  for (const l of loops) if (l.segs && l.poly.length < 400 && selfX(l.poly)) throw new Error('Sketch outline crosses itself');
  for (const part of String(sk.cutouts || '').split(';')) {
    if (!part.trim()) continue; const q = part.split(',').map(t => ev(t.trim(), 'Cut-out'));
    if (q.length !== 3 || !(q[2] > 0)) throw new Error('Cut-outs are written x, y, diameter; separated by ;'); loops.push(circleLoop(q[0], q[1], q[2] / 2));
  }
  if (isRevolve) for (const l of loops) { const mn = l.circle ? l.circle[0] - l.circle[2] : Math.min(...l.poly.map(p => p[0])); if (mn < -1e-6) throw new Error('Revolve profile must stay on the right of the axis (x ≥ 0)'); }
  return loops;
}

const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36); };

export class Exact {
  constructor(K) { this.K = K; this.cache = new Map(); this.tick = 0; this.imports = new Map(); }

  // ----- helpers -----
  wire(loop, at) {
    const K = this.K;
    if (loop.circle) { const [x, y, r] = loop.circle; const c = at(x, y), a = at(x + 1, y), b = at(x, y + 1); const n = cross([a.x - c.x, a.y - c.y, a.z - c.z], [b.x - c.x, b.y - c.y, b.z - c.z]); return K.makeWire([K.makeCircleEdge(c, v3(...norm(n)), r * len([a.x - c.x, a.y - c.y, a.z - c.z]))]); }
    return K.makeWire(loop.segs.map(s => s.m ? K.makeArcEdge(at(...s.a), at(...s.m), at(...s.b)) : K.makeLineEdge(at(...s.a), at(...s.b))));
  }
  // even-odd nesting: [{outer, holes: []}], or null when outlines cross each other
  nest(loops) {
    for (let i = 0; i < loops.length; i++) for (let j = i + 1; j < loops.length; j++) if (crosses(loops[i].poly, loops[j].poly)) return null;
    const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(a) / 2; };
    const within = (a, b) => a !== b && area(a.poly) < area(b.poly) && a.poly.filter(p => inside(p, b.poly)).length * 2 > a.poly.length;
    const info = loops.map(l => ({ l, up: loops.filter(o => within(l, o)) }));
    return info.filter(i => i.up.length % 2 === 0).map(i => ({ outer: i.l, holes: info.filter(h => h.up.length === i.up.length + 1 && h.up.includes(i.l)).map(h => h.l) }));
  }
  faces(loops, at) {
    const K = this.K, g = this.nest(loops);
    if (g) return g.map(q => { const f = K.makeFace(this.wire(q.outer, at)); return q.holes.length ? K.addHolesInFace(f, q.holes.map(h => this.wire(h, at))) : f; });
    let acc = null; for (const l of loops) { const f = K.makeFace(this.wire(l, at)); acc = acc == null ? f : K.fuse(K.cut(acc, f), K.cut(f, acc)); }
    return K.getSubShapes(acc, 'face');
  }
  one(list) { return list.length === 1 ? list[0] : this.tidy(this.K.fuseAll(list)); }
  solids(s) { return this.K.isSolid(s) ? [s] : this.K.getSubShapes(s, 'solid'); }
  // booleans return compounds: unwrap single solids
  tidy(s, unify) {
    const K = this.K; if (unify) { try { const u = K.unifySameDomain(s); if (Math.abs(K.getVolume(u) - K.getVolume(s)) < 1e-6 * Math.max(1, K.getVolume(s))) s = u; } catch (e) { } }
    const so = this.solids(s); if (!so.length) return null; return so.length === 1 ? so[0] : K.makeCompound(so);
  }
  matrix(p, ev) {
    const [a, b, c] = ['rx', 'ry', 'rz'].map(k => ev(p[k] || 0) * RAD), [x, y, z] = ['x', 'y', 'z'].map(k => ev(p[k] || 0));
    if (!a && !b && !c && !x && !y && !z) return null; return poseMatrix([x, y, z], [a, b, c]);
  }
  move(list, m) { return m ? list.map(s => this.K.transform(s, m)) : list; }
  cyl(r, h, z = 0) { const c = this.K.makeCylinder(r, h); return z ? this.K.translate(c, 0, 0, z) : c; }
  cone(r1, r2, h, z = 0) { if (Math.abs(r1 - r2) < 1e-9) return this.cyl(r1, h, z); const c = this.K.makeCone(r1, r2, h); return z ? this.K.translate(c, 0, 0, z) : c; }
  bb(s) { const b = this.K.getBoundingBox(s); return { min: [b.xmin, b.ymin, b.zmin], max: [b.xmax, b.ymax, b.zmax] }; }

  // ----- feature solids: returns a list of solids that act together -----
  tool(f, ev, env) {
    const K = this.K, p = f.p || {}, ku = 1 / env.u;
    switch (f.type) {
      case 'box': {
        const w = ev(p.w, 'Width'), d = ev(p.d, 'Depth'), h = ev(p.h, 'Height'), r = ev(p.r || 0); if (!(w > 0 && d > 0 && h > 0)) throw new Error('Size must be above 0');
        if (r > 0 && 2 * r >= Math.min(w, d)) throw new Error('Corner radius too large');
        const cx = p.anchor === 'corner' ? w / 2 : 0, cy = p.anchor === 'corner' ? d / 2 : 0, z = p.anchor === 'center' ? -h / 2 : 0;
        const l = polyLoop([[cx - w / 2, cy - d / 2, r], [cx + w / 2, cy - d / 2, r], [cx + w / 2, cy + d / 2, r], [cx - w / 2, cy + d / 2, r]]);
        return [K.extrude(this.faces([l], (x, y) => v3(x, y, z))[0], 0, 0, h)];
      }
      case 'cylinder': {
        const d = ev(p.d, 'Diameter'), h = ev(p.h, 'Height'), d2 = blank(p.d2) ? d : ev(p.d2, 'Top diameter'); if (!(d > 0 && h > 0 && d2 >= 0)) throw new Error('Size must be above 0');
        return [this.cone(d / 2, d2 / 2, h, p.anchor === 'center' ? -h / 2 : 0)];
      }
      case 'sphere': { const d = ev(p.d, 'Diameter'); if (!(d > 0)) throw new Error('Diameter must be above 0'); return [K.makeSphere(d / 2)]; }
      case 'tube': {
        const od = ev(p.od, 'Outside Ø'), id = ev(p.id, 'Inside Ø'), h = ev(p.h, 'Height'); if (!(od > id && id > 0 && h > 0)) throw new Error('Outside Ø must be bigger than inside Ø');
        return this.faces([circleLoop(0, 0, od / 2), circleLoop(0, 0, id / 2)], (x, y) => v3(x, y, 0)).map(s => K.extrude(s, 0, 0, h));
      }
      case 'extrude': {
        const h = ev(p.h, 'Depth'); if (!(h > 0)) throw new Error('Depth must be above 0');
        const tp = (blank(p.taper) ? 100 : ev(p.taper)) / 100, tw = ev(p.twist || 0), z0 = p.mid ? -h / 2 : 0, loops = profileLoops(f.sk || {}, ev, false);
        if (!(tp >= 0)) throw new Error('Top size must be 0 or more');
        if (tp === 1 && !tw) return this.faces(loops, (x, y) => v3(x, y, z0)).map(s => K.extrude(s, 0, 0, h));
        return this.stack(loops, l => this.tapered(l, h, z0, tp, tw));
      }
      case 'revolve': {
        const a = blank(p.angle) ? 360 : ev(p.angle, 'Angle'); if (!(a > 0 && a <= 360)) throw new Error('Angle must be 0 to 360');
        return this.faces(profileLoops(f.sk || {}, ev, true), (x, y) => v3(x, 0, y)).map(s => K.revolve(s, { point: O, direction: ZD }, a * RAD));
      }
      case 'sweep': return this.sweep(f, ev);
      case 'loft': return this.loft(f, ev);
      case 'hole': {
        const s0 = SCREWS[p.std], scr = s0 && { clr: s0.clr * ku, head: s0.head * ku, headH: s0.headH * ku, csk: s0.csk * ku }, comp = (env.holeComp || 0) * ku;
        let d = scr ? scr.clr : ev(p.d, 'Diameter'); if (!(d > 0)) throw new Error('Diameter must be above 0');
        if (p.fit && p.fit !== 'none' && !scr) { const c = env.fits?.[p.fit]; if (c == null || String(c).trim() === '' || !isFinite(+c)) throw new Error('No value set for this fit yet. Set it in Variables → Fits for my printer'); d += 2 * +c * ku; }
        d += comp; const depth = blank(p.depth) ? 1000 * ku : ev(p.depth, 'Depth'), e = 0.01 * ku, out = [[d / 2, d / 2, depth + e, -depth]]; if (!(depth > 0)) throw new Error('Depth must be above 0');
        if (p.kind === 'cbore') {
          const cd = (scr ? scr.head + ku : ev(p.cbd, 'Counterbore Ø')) + comp, ch = scr && blank(p.cbh) ? scr.headH : ev(p.cbh, 'Counterbore depth'); if (!(cd > d && ch > 0)) throw new Error('Counterbore must be bigger than the hole');
          return [this.turned([[0, -depth], [d / 2, -depth], [d / 2, -ch], [cd / 2, -ch], [cd / 2, e], [0, e]])];
        }
        if (p.kind === 'csink') {
          const cd = (scr ? scr.csk : ev(p.csd, 'Countersink Ø')) + comp; if (!(cd > d)) throw new Error('Countersink must be bigger than the hole');
          return [this.turned([[0, -depth], [d / 2, -depth], [d / 2, -(cd - d) / 2], [cd / 2, 0], [cd / 2, e], [0, e]])];
        }
        return out.map(q => this.cone(...q));
      }
      case 'insert': {
        const d = ev(p.d, 'Hole Ø'), h = ev(p.depth, 'Hole depth'), c = blank(p.lead) ? 0 : ev(p.lead, 'Lead-in'), e = 0.01 * ku; if (!(d > 0)) throw new Error('Enter the hole Ø from the insert maker’s datasheet'); if (!(h > 0)) throw new Error('Enter the hole depth from the insert maker’s datasheet');
        if (c >= h) throw new Error('Lead-in must be smaller than the depth');
        return [this.turned(c > 0 ? [[0, -h], [d / 2, -h], [d / 2, -c], [d / 2 + c, 0], [d / 2 + c, e], [0, e]] : [[0, -h], [d / 2, -h], [d / 2, e], [0, e]])];
      }
      case 'thread': return this.thread(f, ev, ku);
      default: return null;
    }
  }
  turned(pts) { return this.K.revolve(this.faces([polyLoop(pts)], (x, y) => v3(x, 0, y))[0], { point: O, direction: ZD }, TAU); }
  // build each outline as its own solid, then cut the inner ones out
  // faces of a thread groove lie exactly on the cylinder it cuts, so the faster shifted-face boolean applies
  shift(a, g) { const K = this.K; try { const r = K.booleanOp(1, [a], [g], { glue: 1 }).result; if (K.isValid(r) && this.solids(r).length === 1 && K.getVolume(r) < K.getVolume(a) * 0.999) return r; } catch (e) { if (/memory/i.test(e.message)) throw e; } return K.cut(a, g); }
  stack(loops, make) {
    const g = this.nest(loops); if (!g) throw new Error('Outlines in this sketch cross each other'); const K = this.K;
    return g.flatMap(q => { const o = make(q.outer); return q.holes.length ? this.solids(K.cutAll(o, q.holes.map(make))) : [o]; });
  }
  tapered(loop, h, z0, tp, tw) {
    const K = this.K, at = (s, a, z) => { const c = Math.cos(a) * s, d = Math.sin(a) * s; return (x, y) => v3(c * x - d * y, d * x + c * y, z); };
    if (!tw) { if (tp > 1e-6) return K.loft([this.wire(loop, at(1, 0, z0)), this.wire(loop, at(tp, 0, z0 + h))], true, true); return K.loftWithVertices([this.wire(loop, at(1, 0, z0))], true, true, 0, K.makeVertex(0, 0, z0 + h)); }
    const step = Math.min(15, 90 / Math.max(3, loop.segs?.length || 3)), n = Math.min(240, Math.max(4, Math.ceil(Math.abs(tw) / step))); const w = [];
    for (let i = 0; i <= n; i++) { const t = i / n; w.push(this.wire(loop, at(Math.max(1e-3, 1 + (tp - 1) * t), tw * RAD * t, z0 + h * t))); }
    return K.loft(w, true, false);
  }
  frame(o, t, x) { const Z = norm(t); let X = sub(x, mul(Z, dot(x, Z))); X = norm(len(X) > 1e-6 ? X : cross(Math.abs(Z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], Z)); const Y = cross(Z, X); return (a, b) => v3(...add(o, add(mul(X, a), mul(Y, b)))); }
  sweep(f, ev) {
    const K = this.K, p = f.p, loops = profileLoops(f.sk || {}, ev, false); let spine, at, go;
    if (p.path === 'helix') {
      const D = ev(p.cd, 'Coil Ø'), P = ev(p.pitch, 'Pitch'), h = ev(p.ch, 'Height'); if (!(D > 0 && P > 0 && h > 0)) throw new Error('Coil Ø, pitch and height must be above 0');
      const rx = Math.max(...loops[0].poly.map(q => Math.abs(q[0]))), ry = Math.max(...loops[0].poly.map(q => Math.abs(q[1]))); if (rx >= D / 2) throw new Error('Profile is too big for this coil: it reaches the coil axis'); if (2 * ry >= P && h > P) throw new Error('Pitch is too small: the coils run into each other');
      spine = K.makeHelixWireHanded(O, ZD, P, h, D / 2, p.hand === 'left'); const s = p.hand === 'left' ? -1 : 1; at = this.frame([D / 2, 0, 0], [0, s * Math.PI * D, P], [1, 0, 0]);
      go = w => K.sweepOriented(w, spine, 2, ZD);
    } else {
      let pts, r;
      if (p.path === 'arc') { const R = ev(p.br, 'Bend radius'), a = ev(p.ba, 'Bend angle'); if (!(R > 0 && a > 0 && a < 360)) throw new Error('Bend radius must be above 0 and the angle between 0 and 360'); const q = t => v3(R - R * Math.cos(t), 0, R * Math.sin(t)); spine = K.makeWire([K.makeArcEdge(q(0), q(a * RAD / 2), q(a * RAD))]); at = this.frame([0, 0, 0], [0, 0, 1], [1, 0, 0]); if (Math.max(...loops[0].poly.map(q => q[0])) >= R) throw new Error('Bend radius is too tight for this profile'); }
      else {
        pts = String(p.pts || '').split(';').map(s => s.trim()).filter(Boolean).map(s => { const q = s.split(',').map(t => ev(t.trim(), 'Path')); if (q.length !== 3) throw new Error('Path points are written x, y, z; separated by ;'); return q; }); r = ev(p.pr || 0, 'Bend radius'); if (pts.length < 2) throw new Error('A path needs at least 2 points');
        const E = []; let cur = pts[0];
        for (let i = 1; i < pts.length; i++) {
          const B = pts[i], C = pts[i + 1]; if (len(sub(B, cur)) < 1e-6) throw new Error('Two path points are on top of each other, or a bend uses up a whole straight');
          if (C && r > 0) { const u = norm(sub(pts[i - 1], B)), w = norm(sub(C, B)), ang = Math.acos(Math.max(-1, Math.min(1, dot(u, w)))); if (Math.PI - ang > 1e-4) { if (ang < 1e-3) throw new Error('The path doubles back on itself'); const t = r / Math.tan(ang / 2); if (t >= len(sub(B, cur)) - 1e-6 || t >= len(sub(C, B)) - 1e-6) throw new Error('Bend radius is too large for the straights next to it'); const a = add(B, mul(u, t)), b = add(B, mul(w, t)), bi = norm(add(u, w)), m = add(B, mul(bi, r / Math.sin(ang / 2) - r)); E.push(K.makeLineEdge(v3(...cur), v3(...a)), K.makeArcEdge(v3(...a), v3(...m), v3(...b))); cur = b; continue; } }
          E.push(K.makeLineEdge(v3(...cur), v3(...B))); cur = B;
        }
        spine = K.makeWire(E); at = this.frame(pts[0], sub(pts[1], pts[0]), [1, 0, 0]);
      }
      if (r > 0 && Math.max(...loops[0].poly.map(q => Math.hypot(...q))) >= r) throw new Error('Bend radius must be larger than half the profile size');
      go = w => K.sweep(w, spine, p.path === 'arc' || r > 0 ? 0 : 1);
    }
    const area = K.getSurfaceArea(this.faces(loops, at)[0]), L = K.getLength(spine);
    const out = this.stack(loops, l => { const s = go(this.wire(l, at)); const q = this.solids(s)[0]; if (q == null) throw new Error('This sweep did not close into a solid'); return q; });
    const V = out.reduce((s, q) => s + K.getVolume(q), 0); if (!(Math.abs(V) > 0.2 * area * L)) throw new Error('This sweep folds over itself. Use a larger bend radius or a smaller profile');
    return out;
  }
  loft(f, ev) {
    const p = f.p, h = ev(p.h, 'Height'); if (!(h > 0)) throw new Error('Height must be above 0');
    const top = { shape: p.s2, w: p.w2, h: p.h2, d: p.d2, n: p.n2, across: 'flats', fillet: p.r2 };
    const A = profileLoops(f.sk || {}, ev, false), B = profileLoops(top, ev, false); if (A.length !== 1) throw new Error('A loft uses one outline without cut-outs. Cut the inside with a second loft');
    const ox = ev(p.ox || 0), oy = ev(p.oy || 0), a = ev(p.rot || 0) * RAD, c = Math.cos(a), s = Math.sin(a);
    return [this.K.loft([this.wire(A[0], (x, y) => v3(x, y, 0)), this.wire(B[0], (x, y) => v3(c * x - s * y + ox, s * x + c * y + oy, h))], true, false)];
  }
  thread(f, ev, ku) {
    const K = this.K, p = f.p, size = p.size || 'M6', un = UNC[size];
    const D = size === 'custom' ? ev(p.d, 'Major Ø') : un ? un[0] * ku : parseFloat(size.slice(1)) * ku, P = size === 'custom' || !blank(p.pitch) ? ev(p.pitch, 'Pitch') : (un ? un[1] : COARSE[size]) * ku, L = ev(p.len, 'Length');
    if (!(D > 0 && P > 0 && L > 0)) throw new Error('Size, pitch and length must be above 0'); if (P > D / 3) throw new Error('Pitch is too coarse for this diameter'); if (L / P > 120) throw new Error('This thread has more than 120 turns; shorten it');
    const cut = f.op === 'cut', rM = D / 2 + (cut ? (blank(p.clr) ? 0.15 * ku : ev(p.clr)) : 0), rm = rM - 5 / 8 * 0.8660254 * P;
    // Built as short identical lengths stacked on shared flat ends: much faster than cutting one long helix.
    const seg = l => this.shift(this.cyl(rM, l), K.threadGroove(O, ZD, { pitch: P, length: l, coverRadius: rM, rootRadius: rm, coverHalfWidth: 7 * P / 16, rootHalfWidth: P / 8 }));
    const m = 4 * P, n = Math.max(0, Math.ceil(L / m - 1e-9) - 1); let rest = L - n * m, full = n, extra = 0; if (n && rest < P) { full = n - 1; extra = rest + m; rest = extra; }
    const one = s => { const q = this.solids(s); if (q.length !== 1) throw new Error('Thread could not be built at this size'); return q[0]; };
    const mid = full ? one(seg(m)) : null, last = one(seg(rest)), top = L - rest; let parts = Array.from({ length: full }, (_, i) => i ? K.translate(mid, 0, 0, i * m) : mid); parts.push(top ? K.translate(last, 0, 0, top) : last);
    if (!cut && p.chamfer !== false) { // 45° lead at both ends
      const c = Math.min(rM - rm, L / 2.5), e = P, ring = q => this.turned(q), lo = ring([[rM - c, 0], [rM + e, c + e], [rM + e, -e], [rM - c, -e]]), hi = ring([[rM - c, L], [rM - c, L + e], [rM + e, L + e], [rM + e, L - c - e]]), z = parts.length - 1;
      parts[0] = one(K.cut(parts[0], lo)); parts[z] = one(K.cut(parts[z], hi));
    }
    let out = parts[0]; if (parts.length > 1) { let ok = false; try { out = K.booleanOp(0, [parts[0]], parts.slice(1), { glue: 2 }).result; ok = this.solids(out).length === 1 && K.isValid(out); } catch (e) { if (/memory/i.test(e.message)) throw e; } if (!ok) out = K.fuseAll(parts); }
    out = [one(out)];
    return p.hand === 'left' ? out.map(s => K.mirror(s, O, v3(1, 0, 0))) : out;
  }

  // ----- mesh of a solid with exact edges -----
  analyse(shape, q) {
    const K = this.K, m = K.meshShape(shape, { linearDeflection: q[0], angularDeflection: q[1] }), wf = K.wireframe(shape, { source: 'triangulation' });
    const P = m.positions, N = m.normals, I = m.indices, map = new Map(), pos = [], id = new Uint32Array(P.length / 3);
    const key = (x, y, z) => Math.round(x * 2e4) + ',' + Math.round(y * 2e4) + ',' + Math.round(z * 2e4);
    for (let i = 0; i < id.length; i++) { const k = key(P[3 * i], P[3 * i + 1], P[3 * i + 2]); let v = map.get(k); if (v === undefined) { v = pos.length / 3; map.set(k, v); pos.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); } id[i] = v; }
    const tri = [], tf = [], src = [], G = m.faceGroups, GI = m.faceGroupsIndexed, fc = m.faceCount ?? G.length / 3;
    for (let g = 0; g < fc; g++) { const s = G[3 * g], n = G[3 * g + 1]; for (let t = 0; t < n / 3; t++) { const o = s + 3 * t; const a = id[I[o]], b = id[I[o + 1]], c = id[I[o + 2]]; if (a === b || b === c || a === c) continue; tri.push(a, b, c); tf.push(GI ? GI[g] : g); src.push(I[o], I[o + 1], I[o + 2]); } }
    const E = new Map(); for (let t = 0; t < tf.length; t++) for (let k = 0; k < 3; k++) { const a = tri[3 * t + k], b = tri[3 * t + (k + 1) % 3], kk = a < b ? a + '_' + b : b + '_' + a; const e = E.get(kk); e ? e.push(t) : E.set(kk, [t]); }
    const at = i => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]], nAt = (t, v) => { for (let k = 0; k < 3; k++) if (tri[3 * t + k] === v) { const s = src[3 * t + k]; let n = [N[3 * s], N[3 * s + 1], N[3 * s + 2]]; const [a, b, c] = [0, 1, 2].map(j => at(tri[3 * t + j])); if (dot(n, cross(sub(b, a), sub(c, a))) < 0) n = mul(n, -1); return norm(n); } return [0, 0, 1]; };
    const edges = [], eg = wf.edgeGroups, ei = wf.edgeGroupsIndexed, lines = [];
    for (let g = 0; g < eg.length / 3; g++) {
      const s = eg[3 * g], n = eg[3 * g + 1], pts = []; for (let i = 0; i < n / 3; i++) pts.push([wf.points[s + 3 * i], wf.points[s + 3 * i + 1], wf.points[s + 3 * i + 2]]); if (pts.length < 2) continue;
      const j = Math.floor((pts.length - 1) / 2), va = map.get(key(...pts[j])), vb = map.get(key(...pts[j + 1])), T = E.get(va < vb ? va + '_' + vb : vb + '_' + va); if (!T || T.length < 2 || tf[T[0]] === tf[T[1]]) continue;
      for (let i = 1; i < pts.length; i++) lines.push(...pts[i - 1], ...pts[i]);
      const n1 = nAt(T[0], va), n2 = nAt(T[1], va), A = at(va), far = t => { for (let k = 0; k < 3; k++) { const v = tri[3 * t + k]; if (v !== va && v !== vb) return at(v); } return A; };
      let L = 0; for (let i = 1; i < pts.length; i++) L += len(sub(pts[i], pts[i - 1]));
      const chord = len(sub(pts[pts.length - 1], pts[0])), line = chord > 1e-9 && Math.abs(L - chord) < 1e-6 * Math.max(1, L);
      edges.push({ i: ei[g], f: [tf[T[0]], tf[T[1]]], pts, n1, n2, line, len: L, d: line ? norm(sub(pts[pts.length - 1], pts[0])) : null, mid: line ? mul(add(pts[0], pts[pts.length - 1]), 0.5) : mul(pts.reduce((s, p, i) => (i ? add(s, mul(add(p, pts[i - 1]), len(sub(p, pts[i - 1])) / 2)) : s), [0, 0, 0]), 1 / (L || 1)), smooth: dot(n1, n2) > 0.9994, convex: dot(n1, sub(far(T[1]), A)) < 0 });
    }
    return { pos: new Float32Array(pos), tri: new Uint32Array(tri), tf, edges, lines: new Float32Array(lines), open: [...E.values()].some(t => t.length !== 2) };
  }
  // match stored picks to today's edges. A pick is [x,y,z] when new, or {k, mid, dir, n, bb} once recognised, so it survives size changes.
  match(cands, picks, bb, tol) {
    const size = sub(bb.max, bb.min), refs = [], hit = [], lost = [];
    picks.forEach((q, qi) => {
      if (Array.isArray(q)) { let b = null, bd = Infinity; for (const c of cands) { const d = c.dist(q); if (d < bd) { bd = d; b = c; } } if (b && bd < tol) { hit.push(b); refs.push({ k: b.k, mid: b.mid, dir: b.dir, n: b.n, len: b.len, bb: [bb.min, bb.max] }); } else { lost.push(qi); refs.push(q); hit.push(null); } return; }
      const [m0, m1] = q.bb; let best = null, bs = Infinity;
      for (const c of cands) {
        if (c.k !== q.k) continue; if (q.dir && Math.abs(dot(c.dir, q.dir)) < 0.99) continue;
        const nm = q.n && c.n ? Math.min(...[[0, 1], [1, 0]].map(o => o.reduce((s, j, i) => s + (q.n[j] && c.n[i] ? 1 - dot(q.n[j], c.n[i]) : 0), 0))) : 0; if (nm > 0.3) continue;
        let s = nm + (q.len ? 1e-4 * Math.abs(c.len - q.len) : 0); for (let i = 0; i < 3; i++) { const o = q.mid[i], w = m1[i] - m0[i] || 1, x = c.mid[i]; s += Math.min(Math.abs(x - o), Math.abs(x - bb.min[i] - (o - m0[i])), Math.abs(bb.max[i] - x - (m1[i] - o)), Math.abs(x - (bb.min[i] + (o - m0[i]) / w * size[i]))); }
        if (s < bs) { bs = s; best = c; }
      }
      if (best && bs < 0.03 * len(size) + 0.05) hit.push(best); else { hit.push(null); lost.push(qi); } refs.push(q);
    });
    return { hit, refs, lost };
  }
  pickEdges(body, p, env) {
    const A = this.analyse(body, env.q), bb = this.bb(body), rule = p.rule || 'pick', E = A.edges, tol = 1e-3 * Math.max(1, len(sub(bb.max, bb.min))) + 0.01;
    if (rule === 'pick') {
      if (!(p.picks || []).length) throw new Error('Tap the edges on the model (with this feature open in the edit panel)');
      const dSeg = (q, e) => { let b = Infinity; for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], v = sub(e.pts[i], a), t = Math.max(0, Math.min(1, dot(sub(q, a), v) / (dot(v, v) || 1))); b = Math.min(b, len(sub(q, add(a, mul(v, t))))); } return b; };
      const c = E.filter(e => !e.smooth).map(e => ({ e, k: e.line ? 'line' : 'curve', mid: e.mid, dir: e.d, n: e.line ? [e.n1, e.n2] : null, len: e.len, dist: q => dSeg(q, e) }));
      const r = this.match(c, p.picks, bb, Math.max(3 / env.u, 0.08 * len(sub(bb.max, bb.min))));
      const seen = new Map(), drop = []; r.hit.forEach((h, i) => { if (!h) return; if (seen.has(h)) drop.push(seen.get(h), i); else seen.set(h, i); });
      env.refs = { picks: r.refs, drop }; if (r.lost.length) throw new Error(`${r.lost.length} picked edge${r.lost.length > 1 ? 's' : ''} no longer match${r.lost.length > 1 ? '' : 'es'} the model after a change. Clear the picks and choose again`);
      return { list: [...seen.keys()].map(h => h.e), A };
    }
    let list = E.filter(e => !e.smooth); if (p.curved === undefined || p.curved === false) list = list.filter(e => e.line);
    if (rule === 'outside') list = list.filter(e => e.convex); if (rule === 'inside') list = list.filter(e => !e.convex); if (rule === 'vertical') list = list.filter(e => e.line && Math.abs(e.d[2]) > 0.999);
    if (rule === 'top' || rule === 'bottom') { const z = rule === 'top' ? bb.max[2] : bb.min[2], s = rule === 'top' ? 1 : -1; list = list.filter(e => e.pts.every(q => Math.abs(q[2] - z) < tol) && (e.n1[2] * s > 0.999 || e.n2[2] * s > 0.999)); }
    if (!list.length) throw new Error('No sharp edges match this rule'); return { list, A };
  }
  pickFaces(body, p, env) {
    const A = this.analyse(body, env.q), bb = this.bb(body), F = new Map();
    for (let t = 0; t < A.tf.length; t++) { const [a, b, c] = [0, 1, 2].map(k => { const i = A.tri[3 * t + k]; return [A.pos[3 * i], A.pos[3 * i + 1], A.pos[3 * i + 2]]; }), n = cross(sub(b, a), sub(c, a)), w = len(n) / 2, f = A.tf[t]; let g = F.get(f); if (!g) F.set(f, g = { i: f, w: 0, n: [0, 0, 0], c: [0, 0, 0], T: [] }); g.w += w; g.n = add(g.n, n); g.c = add(g.c, mul(add(a, add(b, c)), w / 3)); g.T.push([a, b, c, norm(n)]); }
    const list = [...F.values()].map(g => { const flat = len(g.n) / 2 > 0.9999 * g.w, n = norm(g.n); return { i: g.i, k: flat ? 'flat' : 'round', mid: mul(g.c, 1 / g.w), n: flat ? [n] : null, dist: q => Math.min(...g.T.map(([a, b, c, m]) => { const h = dot(sub(q, a), m), s = sub(q, mul(m, h)); const o = [[a, b], [b, c], [c, a]].map(([u, v]) => dot(cross(sub(v, u), sub(s, u)), m)); if (Math.min(...o) >= -1e-9) return Math.abs(h); return Math.min(...[[a, b], [b, c], [c, a]].map(([u, v]) => { const e = sub(v, u), k = Math.max(0, Math.min(1, dot(sub(q, u), e) / (dot(e, e) || 1))); return len(sub(q, add(u, mul(e, k)))); })); })) }; });
    if (p.open === 'top' || p.open === 'bottom') { const s = p.open === 'top' ? 1 : -1, z = s > 0 ? bb.max[2] : bb.min[2]; const r = list.filter(g => g.n && g.n[0][2] * s > 0.999 && Math.abs(g.mid[2] - z) < 0.01); if (!r.length) throw new Error(`No flat face at the ${p.open} to open`); return r; }
    if (!(p.picks || []).length) throw new Error('Tap the faces to open (with this feature open in the edit panel)');
    const r = this.match(list, p.picks, bb, Math.max(1, 0.02 * len(sub(bb.max, bb.min)))), seen = new Map(), drop = []; r.hit.forEach((h, i) => { if (!h) return; if (seen.has(h)) drop.push(seen.get(h), i); else seen.set(h, i); });
    env.refs = { picks: r.refs, drop }; if (r.lost.length) throw new Error('A picked face no longer matches the model after a change. Clear the picks and choose again'); const on = new Set([...seen.keys()].map(h => h.i)); env.hl = A.edges.filter(e => on.has(e.f[0]) !== on.has(e.f[1])).flatMap(e => e.pts.slice(1).flatMap((q, i) => [...e.pts[i], ...q])); return [...seen.keys()];
  }

  bodyOp(f, body, ev, env) {
    const K = this.K, p = f.p || {}, per = fn => { const o = this.solids(body).map(fn); return o.length === 1 ? o[0] : K.makeCompound(o); };
    const ok = (s, what) => { const t = this.tidy(s); if (t == null || !(K.getVolume(t) > 1e-9) || !K.isValid(t)) throw new Error(what); return t; };
    switch (f.type) {
      case 'fillet': case 'chamfer': case 'round': {
        const r = ev(p.r, f.type === 'chamfer' ? 'Size' : 'Radius'); if (!(r > 0)) throw new Error('Size must be above 0');
        const { list } = this.pickEdges(body, f.type === 'round' ? { rule: 'outside', curved: true } : p, env); if (list.length > 600) throw new Error('Too many edges (' + list.length + '); use a narrower rule');
        const all = K.getSubShapes(body, 'edge'), want = new Set(list.map(e => e.i)); env.hl = list.flatMap(e => e.pts.slice(1).flatMap((q, i) => [...e.pts[i], ...q]));
        const bad = `${f.type === 'chamfer' ? 'Size' : 'Radius'} ${+r.toFixed(3)} does not fit on ${list.length > 1 ? 'all of these edges' : 'this edge'}. Try a smaller one${list.length > 1 ? ', or fewer edges per feature' : ''}`; let out;
        const V0 = K.getVolume(body); try { out = per(s => { const E = this.solids(body).length === 1 ? [...want].map(i => all[i]) : K.subShapesIndexed(body, s, 'edge').filter(i => want.has(i)).map(i => all[i]); return E.length ? (f.type === 'chamfer' ? K.chamfer(s, E, r) : K.fillet(s, E, r)) : s; }); } catch (e) { if (/memory/i.test(e.message)) throw e; throw new Error(bad); }
        const t = ok(out, bad), b0 = this.bb(body), b1 = this.bb(t); if (b1.max.some((v, i) => v > b0.max[i] + 1e-3) || b1.min.some((v, i) => v < b0.min[i] - 1e-3) || (list.every(e => e.convex) && K.getVolume(t) > V0 * (1 + 1e-9)) || (list.every(e => !e.convex) && K.getVolume(t) < V0 * (1 - 1e-9))) throw new Error(bad); return t;
      }
      case 'shell': {
        const t = ev(p.t, 'Wall'); if (!(t > 0)) throw new Error('Wall must be above 0'); const V = K.getVolume(body), bb = this.bb(body); if (2 * t >= Math.min(...sub(bb.max, bb.min))) throw new Error('Wall is thicker than the part'); let out = null;
        const bad = 'This shape cannot be hollowed at this wall thickness. Put Shell before small details, or use a thinner wall';
        const F = p.open === 'none' ? [] : this.pickFaces(body, p, env), all = K.getSubShapes(body, 'face'), want = new Set(F.map(g => g.i));
        for (const j of [undefined, 2]) { try { const o = per(s => { if (p.open === 'none') return K.cut(s, K.offset(s, -t, 1e-3, j)); const L = this.solids(body).length === 1 ? [...want].map(i => all[i]) : K.subShapesIndexed(body, s, 'face').filter(i => want.has(i)).map(i => all[i]); return L.length ? K.shell(s, L, t, 1e-3, j) : s; }); const q = this.tidy(o); if (q != null && K.isValid(q) && K.getVolume(q) > 0 && K.getVolume(q) < V * (1 - 1e-9)) { out = q; break; } } catch (e) { if (/memory/i.test(e.message)) throw e; } }
        if (out == null) throw new Error(bad); return out;
      }
      case 'planecut': {
        const i = 'XYZ'.indexOf(p.axis || 'Z'), o = ev(p.off || 0), bb = this.bb(body), a = bb.min.map(v => v - 1), b = bb.max.map(v => v + 1); if (p.keep === 'below') b[i] = o; else a[i] = o; if (b[i] <= bb.min[i] || a[i] >= bb.max[i]) throw new Error('Cut removed everything');
        const r = this.tidy(K.common(body, K.makeBoxFromCorners(v3(...a), v3(...b)))); if (r == null) throw new Error('Cut removed everything'); return r;
      }
      case 'scale': {
        const s = ev(p.sx ?? 100), t = blank(p.sy) ? s : ev(p.sy), u = blank(p.sz) ? s : ev(p.sz); if (!(s > 0 && t > 0 && u > 0)) throw new Error('Scale must be above 0');
        return s === t && t === u ? K.scale(body, O, s / 100) : this.tidy(K.generalTransform(body, [s / 100, 0, 0, 0, 0, t / 100, 0, 0, 0, 0, u / 100, 0]));
      }
    }
  }
  copies(f, ref, ev) {
    const K = this.K, p = f.p, out = [], each = m => out.push(...ref.map(s => K.transform(s, m)));
    if (f.type === 'lpattern') {
      const n = Math.round(ev(p.n, 'Count')), n2 = blank(p.n2) ? 1 : Math.round(ev(p.n2)); if (!(n >= 1 && n2 >= 1 && n * n2 <= 400)) throw new Error('Count must be 1 or more (400 copies max)');
      const [dx, dy, dz, ex, ey] = ['dx', 'dy', 'dz', 'ex', 'ey'].map(k => ev(p[k] || 0)); for (let a = 0; a < n; a++) for (let b = 0; b < n2; b++) if (a || b) each([1, 0, 0, a * dx + b * ex, 0, 1, 0, a * dy + b * ey, 0, 0, 1, a * dz]);
    } else if (f.type === 'cpattern') {
      const n = Math.round(ev(p.n, 'Count')), tot = blank(p.angle) ? 360 : ev(p.angle); if (!(n >= 2 && n <= 360)) throw new Error('Count must be 2 to 360');
      const st = (tot >= 360 ? 360 / n : tot / (n - 1)) * RAD, cx = ev(p.cx || 0), cy = ev(p.cy || 0); for (let k = 1; k < n; k++) { const c = Math.cos(k * st), s = Math.sin(k * st); each([c, -s, 0, cx - c * cx + s * cy, s, c, 0, cy - s * cx - c * cy, 0, 0, 1, 0]); }
    } else { const n = p.plane === 'XZ' ? [0, 1, 0] : p.plane === 'XY' ? [0, 0, 1] : [1, 0, 0]; out.push(...ref.map(s => K.mirror(s, v3(...mul(n, ev(p.off || 0))), v3(...n)))); }
    return out;
  }
  imported(id, bytes) { // solids read earlier from STEP and stored as compact B-rep data
    if (!bytes) throw new Error('Imported solid is missing; import the STEP file again'); return this.K.fromBREPBinary(bytes);
  }

  build(doc, opts = {}) {
    const K = this.K, u = doc.units === 'in' ? 25.4 : 1, q = { draft: [0.12, 0.45], normal: [0.04, 0.2], fine: [0.01, 0.09] }[doc.quality || 'normal'] || [0.04, 0.2]; this.tick++;
    const { scope, values, errors: varErrors } = resolveVars(doc.vars, opts.fits), env = { holeComp: Number(doc.holeComp) || 0, u, fits: opts.fits || {}, q: [q[0] / u, q[1]] };
    const errors = {}, timing = {}, tools = {}, refs = {}; let body = null, ghost = null, hl = null, key = 'v1|' + u + '|' + env.holeComp;
    const stop = opts.rollback ?? doc.features.length, ev = (x, l) => { try { return evalExpr(x, scope); } catch (e) { throw new Error((l ? l + ': ' : '') + e.message); } };
    for (let i = 0; i < doc.features.length && i < stop; i++) {
      const f = doc.features[i]; if (f.off) continue; const t0 = performance.now(), js = JSON.stringify([f.id, f.type, f.op, f.p, f.sk]);
      // a step is reused when nothing it depends on has changed
      key = hash(key + js + Object.keys(values).filter(n => new RegExp('\\b' + n + '\\b').test(js)).map(n => n + '=' + values[n]).join() + (f.p?.fit && f.p.fit !== 'none' ? 'F' + env.fits[f.p.fit] : '') + (/fit_/.test(js) ? JSON.stringify(env.fits) : ''));
      let c = this.cache.get(key);
      if (!c) {
        const mark = K.checkpoint(); c = { body, tool: null, err: null, refs: null, hl: null, own: [] }; env.refs = null; env.hl = null;
        try {
          const p = f.p || {}, apply = (op, L) => {
            if (body == null) { if (op === 'add') c.body = this.one(L); else c.err = 'Nothing to cut yet; this feature is skipped until a solid exists before it'; return; }
            const r = op === 'cut' ? this.tidy(K.cutAll(body, L)) : op === 'intersect' ? this.tidy(K.common(body, this.one(L))) : this.tidy(K.fuseAll([body, ...L]), f.type !== 'thread'); if (r == null) throw new Error('This removes the whole part'); if (!(K.getVolume(r) > 0)) throw new Error('This step did not make a valid solid'); c.body = r;
          };
          if (f.type === 'step') { const L = this.move([this.imported(f.id, opts.meshes?.[f.id]?.raw)], this.matrix(p, ev)); if (u !== 1) L[0] = K.scale(L[0], O, 1 / u); const L2 = L.flatMap(s => this.solids(s)); c.tool = { L: L2, op: f.op }; apply(f.op, L2); }
          else if (['fillet', 'chamfer', 'shell', 'round', 'planecut', 'scale'].includes(f.type)) { if (body == null) throw new Error('No solid yet'); c.body = this.bodyOp(f, body, ev, env); }
          else if (['lpattern', 'cpattern', 'mirror'].includes(f.type)) {
            const ref = p.ref === 'body' ? (body == null ? null : { L: this.solids(body), op: 'add' }) : tools[p.ref]; if (!ref) throw new Error(p.ref === 'body' ? 'No solid yet' : 'Pick a feature above this one to repeat');
            const L = this.copies(f, ref.L, ev); c.tool = { L: [...ref.L, ...L], op: ref.op }; if (L.length) apply(ref.op, L);
          } else { const T = this.tool(f, ev, env); if (!T || !T.length) throw new Error('Unknown feature'); const L = this.move(T, this.matrix(p, ev)); if (f.type !== 'thread') for (const s of L) if (!(K.getVolume(s) > 0)) throw new Error('Feature has no volume'); c.tool = { L, op: f.op }; apply(f.op, L); }
        } catch (e) { if (/out of memory|memory access|unreachable/i.test(e.message)) throw e; c.err = nice(e); c.body = body; }
        c.refs = env.refs; c.hl = env.hl; const keep = new Set([c.body, ...(c.tool?.L || [])]); for (let h = mark; h < K.checkpoint(); h++) { if (keep.has(h)) c.own.push(h); else try { K.release(h); } catch (e) { } }
        this.cache.set(key, c);
      }
      c.used = this.tick; body = c.body; if (c.tool) tools[f.id] = c.tool; if (c.err) errors[f.id] = c.err; if (c.refs) refs[f.id] = c.refs; timing[f.id] = Math.round(performance.now() - t0);
      if (opts.ghost === f.id) { if (c.tool) ghost = c.tool.L; hl = c.hl; }
    }
    this.evict(); const out = { engine: 'exact', errors, varErrors, values, timing, refs, mesh: null, ghost: null, stats: null, hl: hl ? new Float32Array(hl.map(v => v * u)) : null }, mark = K.checkpoint();
    if (body != null) {
      const A = this.analyse(body, env.q), S = a => { if (u !== 1) for (let i = 0; i < a.length; i++) a[i] *= u; return a; }, so = this.solids(body), b = this.bb(body);
      out.mesh = { pos: S(A.pos), tri: A.tri }; out.lines = S(A.lines);
      out.stats = { volume: K.getVolume(body) * u ** 3, area: K.getSurfaceArea(body) * u * u, tris: A.tri.length / 3, parts: so.length, bb: { min: mul(b.min, u), max: mul(b.max, u) }, faces: K.subShapeCount(body, 'face'), open: A.open };
      if (ghost) { const g = ghost.map(s => this.analyse(s, env.q)), pos = [], tri = [], ln = []; let base = 0; const reach = len(sub(b.max, b.min)); for (const a of g) { for (let i = 0; i < a.pos.length; i++) pos.push(i % 3 === 2 && Math.abs(a.pos[i]) > 500 / u && Math.abs(a.pos[i]) > 4 * reach ? Math.sign(a.pos[i]) * reach : a.pos[i]); for (const t of a.tri) tri.push(t + base); base += a.pos.length / 3; ln.push(...a.lines); } out.ghost = { pos: S(new Float32Array(pos)), tri: new Uint32Array(tri) }; }
      if (opts.returnBody) out.body = u === 1 ? body : K.scale(body, O, u);
    }
    if (!opts.returnBody) K.releaseSince(mark); return out;
  }
  evict() { const live = new Set(), drop = []; for (const [k, c] of this.cache) { if (c.used < this.tick - 8 || (this.cache.size > 400 && c.used < this.tick - 1)) { drop.push(c); this.cache.delete(k); } else { live.add(c.body); for (const h of c.tool?.L || []) live.add(h); } } this.loose = [...(this.loose || []), ...drop.flatMap(c => c.own)].filter(h => { if (live.has(h)) return true; try { this.K.release(h); } catch (e) { } return false; }); }

  // ----- assembly overlap, STEP -----
  interfere(items, fits) {
    const K = this.K, cache = {}, S = [], res = []; const mark = K.checkpoint();
    for (const it of items) { if (!(it.key in cache)) cache[it.key] = this.build(it.doc, { meshes: it.meshes, fits, returnBody: true }).body ?? null; if (cache[it.key] == null) continue; const [x, y, z, a, b, c] = it.T; const m = K.transform(cache[it.key], poseMatrix([x, y, z], [a * RAD, b * RAD, c * RAD])); S.push({ m, bb: this.bb(m), it }); }
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const A = S[i], B = S[j]; if ([0, 1, 2].some(k => A.bb.max[k] <= B.bb.min[k] + 1e-6 || B.bb.max[k] <= A.bb.min[k] + 1e-6)) continue; const c = this.K.common(A.m, B.m), v = K.getVolume(c); if (v > 0.001) res.push({ a: A.it.id, b: B.it.id, la: A.it.label, lb: B.it.label, v }); }
    K.releaseSince(mark); this.cache.clear(); return res;
  }
  // items: [{doc, meshes, name, color:[r,g,b], places: [[x,y,z,rx,ry,rz]…]}]; one item without places is a single part
  exportStep(items, name, fits) {
    const K = this.K, bodies = items.map(it => { if (usesMesh(it.doc)) throw new Error(`${it.name} contains an imported mesh, which has no exact surfaces. Export it as 3MF or STL`); const o = this.build(it.doc, { meshes: it.meshes, fits, returnBody: true }); const er = Object.keys(o.errors).length; if (o.body == null) throw new Error(it.name + ' has no solid'); if (er) throw new Error(`${it.name} has ${er} feature${er > 1 ? 's' : ''} with a problem. Fix ${er > 1 ? 'them' : 'it'} before exporting STEP`); return o.body; });
    const D = K.createXCAFDocument(); try {
      D.setLengthUnit('mm'); if (!items[0].places) D.addShape(bodies[0], { name: items[0].name, color: items[0].color });
      else { const root = D.addShape(K.makeCompound([]), { name, assembly: true }); items.forEach((it, i) => { const lb = D.addShape(bodies[i], { name: it.name, color: it.color }); it.places.forEach((T, j) => D.addReference(root, lb, { name: it.places.length > 1 ? `${it.name} ${j + 1}` : it.name, matrix: poseMatrix(T.slice(0, 3), T.slice(3).map(a => a * RAD)) })); }); }
      return D.exportSTEP({ unit: 'mm', schema: 'AP214' });
    } finally { D.close(); }
  }
  importStep(buffer) {
    const K = this.K, mark = K.checkpoint(), out = []; const text = new TextDecoder().decode(buffer);
    const push = (s, name, color) => { for (const b of this.solids(s)) out.push({ name, color, bytes: K.toBREPBinary(b), vol: K.getVolume(b) }); };
    try { const D = K.importXCAFFromSTEP(text); const walk = (lb, M, nm, col, depth) => { if (depth > 20) return; const I = D.getLabelInfo(lb), L = D.getLocation(lb), W = L.length >= 12 && I.isComponent ? mat34(M, L) : M, ref = I.isComponent ? D.getReferredLabel(lb) : null, R = ref != null ? D.getLabelInfo(ref) : I, tgt = ref ?? lb; const c = I.hasColor ? I.color : R.hasColor ? R.color : col, n = R.name || I.name || nm; const kids = R.isAssembly ? D.getChildren(tgt) : []; if (kids.length) { for (const k of kids) walk(k, W, n, c, depth + 1); return; } if (R.shapeHandle == null) return; push(K.transform(R.shapeHandle, W), n, c); }; for (const r of D.getRoots()) walk(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], '', null, 0); D.close(); } catch (e) { out.length = 0; }
    const whole = K.importStep(buffer), n = this.solids(whole), V = n.reduce((s, b) => s + K.getVolume(b), 0), V2 = out.reduce((s, b) => s + b.vol, 0);
    if (n.length !== out.length || Math.abs(V - V2) > 1e-6 * Math.max(1, V)) { out.length = 0; push(whole, '', null); } // names could not be read safely: keep the geometry
    K.releaseSince(mark); if (!out.length) throw new Error('This file has no solid bodies (it may hold only surfaces)'); return out;
  }
}
const mat34 = (A, B) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r.push(A[4 * i] * B[j] + A[4 * i + 1] * B[4 + j] + A[4 * i + 2] * B[8 + j] + (j === 3 ? A[4 * i + 3] : 0)); return r; };
// rotate about X, then Y, then Z, then move: 3×4 row-major
export function poseMatrix([x, y, z], [a, b, c]) { const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c); return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, x, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, y, -sb, cb * sa, cb * ca, z]; }
function nice(e) { const m = String(e?.message || e); return /^[A-Z\d].*[a-z ]{8}/.test(m) && !/Standard_|BRep|Geom_|TopoDS|StdFail|occt|gp_|construction/i.test(m) ? m : 'The geometry engine could not build this step with these sizes (' + m.replace(/\s+/g, ' ').slice(0, 90) + ')'; }
