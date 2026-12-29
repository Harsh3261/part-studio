// Exact geometry engine: turns a feature document into a boundary-representation solid with OpenCascade.
// Same inputs and outputs as kernel.js (the mesh engine), plus exact edge lines, picked-edge references and STEP.
import { unitK } from './units.js';
import { relink, holdLinks } from './curves.js';
import { evalExpr, resolveVars, COARSE, UNC, sketchLoops } from './kernel.js';
import { holeSpec, morePoints, threadOf } from './holes.js';
import { solveSketch, CONS } from './solver.js';
import { GLYPHS } from './glyphs.js';
import { tree, meets as cross2, within } from './collide.js';
import { recognise, remember } from './recog.js';
import { flange, unfold } from './sheetmetal.js';
import { fillSpots } from './area.js';
import { pieceDocs } from './flib.js';
import { chainsOf, wallChain, copiesOf, ellipse } from './skx.js';
import { gearPts, splineBez, bezPt, splinePts, splineSample, bulgeArc, bulgeThrough, polyFlat, expandFillets } from './curves.js';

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
function polyLoop(pts) { // pts: [[x, y, filletR, bulge]]; bulge = tan(sweep/4) of the arc to the next corner, 0 or missing = straight
  const n = pts.length, P = pts.filter((p, i) => Math.hypot(p[0] - pts[(i + 1) % n][0], p[1] - pts[(i + 1) % n][1]) > 1e-7);
  const k = P.length, arc = i => Math.abs(P[(i + k) % k][3] || 0) > 1e-6; if (k < 2 || (k === 2 && !arc(0) && !arc(1))) return null;
  const c = P.map((B, i) => {
    const A = P[(i - 1 + k) % k], C = P[(i + 1) % k], r = +B[2] || 0; if (r > 0 && (arc(i) || arc(i - 1))) throw new Error('A corner next to an arc cannot be rounded in the sketch. Use Fillet on the solid instead'); if (!(r > 0)) return { a: [B[0], B[1]], b: [B[0], B[1]] };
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
    const nx = c[(i + 1) % k]; if (arc(i)) { const g = bulgeArc(q.b, nx.a, P[i][3]); segs.push({ a: q.b, b: nx.a, m: g.m }); poly.push(...g.pts.slice(1, -1)); } else if (Math.hypot(nx.a[0] - q.b[0], nx.a[1] - q.b[1]) > 1e-7) segs.push({ a: q.b, b: nx.a });
  });
  return { segs, poly };
}
// a smooth curve in one piece: its cubics joined into a single edge, so the solid gets one face along it
const curveSeg = s => ({ a: s.a, b: s.b, cu: s.z }), curveEdge = (K, z, at) => { if (z.length === 1) return K.makeBezierEdge(z[0].map(p => at(...p))); const P = [z[0][0], ...z.flatMap(q => [q[1], q[2]]), z[z.length - 1][3]].flatMap(p => { const q = at(...p); return [q.x, q.y, q.z]; }), T = [0]; z.forEach((q, i) => { const m = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), b = z[i - 1], l = b ? Math.hypot(b[3][0] - b[2][0], b[3][1] - b[2][1]) : m; T.push(T[i] + (i ? (T[i] - T[i - 1]) * (l > 1e-12 ? m / l : 1) : 1)); }); return K.makeBSplineEdge(P, Array.from({ length: P.length / 3 }, () => 1), T, T.map((_, i) => i && i < T.length - 1 ? 2 : 4), 3); };
const chainLoop = segs => { const S = [], poly = []; for (const s of segs) { if (Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) < 1e-7 && !s.z) continue; if (s.z) { S.push(curveSeg(s)); for (const z of s.z) for (let i = 0; i < 12; i++) poly.push(bezPt(z, i / 12)); } else if (s.k) { const g = bulgeArc(s.a, s.b, s.k); S.push({ a: s.a, b: s.b, m: g.m }); poly.push(...g.pts.slice(0, -1)); } else { S.push({ a: s.a, b: s.b }); poly.push(s.a); } } return { segs: S, poly }; };
const ellLoop = e => { let { c, a, b, w } = e.ell; if (a < b) { [a, b] = [b, a]; w += 90; } return Math.abs(a - b) < 1e-7 ? circleLoop(c[0], c[1], a) : { ell: [c[0], c[1], a, b, w * RAD], segs: null, poly: e.pts.map(p => [p[0], p[1]]) }; };
const splineLoop = pts => ({ segs: splineBez(pts).map(z => ({ a: z[0], b: z[3], z })), poly: splineSample(pts, 12) });
function textLoops(txt, size, align) {
  const L = []; let x = 0; for (const ch of String(txt)) { const g = GLYPHS[ch]; if (!g) throw new Error(`The letter "${ch}" is not in the font`); for (const c of g[1]) L.push({ x, c }); x += g[0]; }
  const off = align === 'left' ? 0 : align === 'right' ? -x : -x / 2;
  return L.map(({ x: x0, c }) => { const f = p => [(p[0] + x0 + off) * size, p[1] * size], segs = c.map(q => q.length === 2 ? { a: f(q[0]), b: f(q[1]) } : { a: f(q[0]), b: f(q[q.length - 1]), z: q.map(f) }), poly = [];
    for (const s of segs) { poly.push(s.a); if (s.z) for (const t of [0.25, 0.5, 0.75]) { let P = s.z; while (P.length > 1) P = P.slice(1).map((p, i) => [P[i][0] * (1 - t) + p[0] * t, P[i][1] * (1 - t) + p[1] * t]); poly.push(P[0]); } } return { segs, poly }; });
}
const circleLoop = (x, y, r) => ({ circle: [x, y, r], poly: Array.from({ length: 48 }, (_, i) => [x + r * Math.cos(i * TAU / 48), y + r * Math.sin(i * TAU / 48)]) });
const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const segX = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < -1e-12 && o(c, d, a) * o(c, d, b) < -1e-12; };
const crosses = (p, q) => { for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) if (segX(p[i], p[(i + 1) % p.length], q[j], q[(j + 1) % q.length])) return true; return false; };
// outlines that cross, or only just touch: at a corner, along a shared line, or a circle against anything
const ptSeg = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); };
const meets = (m, n) => {
  const e = 1e-6; if (m.circle && n.circle) { const d = Math.hypot(m.circle[0] - n.circle[0], m.circle[1] - n.circle[1]); return d < m.circle[2] + n.circle[2] + e && d > Math.abs(m.circle[2] - n.circle[2]) - e; }
  if (m.circle || n.circle) { const [c, l] = m.circle ? [m.circle, n] : [n.circle, m], P = l.poly, q = [c[0], c[1]]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (ptSeg(q, a, b) < c[2] + e && Math.max(Math.hypot(a[0] - c[0], a[1] - c[1]), Math.hypot(b[0] - c[0], b[1] - c[1])) > c[2] - e) return true; } return false; }
  if (crosses(m.poly, n.poly)) return true; const near = (P, Q) => P.length * Q.length < 60000 && P.some(p => Q.some((a, j) => ptSeg(p, a, Q[(j + 1) % Q.length]) < e)); return near(m.poly, n.poly) || near(n.poly, m.poly);
};
const selfX = p => { for (let i = 0; i < p.length; i++) for (let j = i + 2; j < p.length; j++) if (!(i === 0 && j === p.length - 1) && segX(p[i], p[(i + 1) % p.length], p[j], p[(j + 1) % p.length])) return true; return false; };

export function profileLoops(sk, ev, isRevolve, wall) {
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
  } else if (kind === 'gear') {
    loops = [sk.flat ? circleLoop(0, 0, ev(sk.gm, 'Module') * (Math.round(ev(sk.gz, 'Teeth')) / 2 + 1)) : polyLoop(gearPts(ev(sk.gm, 'Module'), ev(sk.gz, 'Teeth'), blank(sk.ga) ? 20 : ev(sk.ga, 'Pressure angle'), blank(sk.gb) ? 0 : ev(sk.gb, 'Backlash')))];
  } else if (kind === 'sketch') {
    let ents = sk.ents || [];
    if (sk.cons && sk.cons.length) {
      for (const c of sk.cons) if (CONS[c.t] && CONS[c.t].dim) ev(c.v, 'Sketch dimension');
      const s = solveSketch(sk.ents, holdLinks(sk.ents, sk.cons), x => ev(x, 'Sketch dimension'), { dof: false });
      if (!s.ok) throw new Error('Sketch relations cannot all be met with these values — open the sketch to fix them'); ents = s.ents;
    }
    if (sk.pats?.length) ents = [...ents, ...copiesOf(ents, sk.pats, x => ev(x, 'Sketch pattern'))]; ev.ents = ents;
    { // lines that end: closed outlines where they meet, a wall where a thickness is given
      const C = chainsOf(ents); for (const c of C) { if (c.closed) { loops.push(chainLoop(c.segs)); continue; }
        if (wall) { const W = wallChain(c.segs, wall.t, wall.side); if (!W) throw new Error('The wall is too thick for how tightly this line bends'); loops.push({ ...chainLoop(W), wall: true }); continue; }
        const s = c.segs[0].a, z = c.segs[c.segs.length - 1].b; if (isRevolve && Math.abs(s[0]) < 1e-6 && Math.abs(z[0]) < 1e-6) { loops.push(chainLoop([...c.segs, { a: z, b: s, k: 0 }])); continue; }
        throw new Error(isRevolve ? 'The outline is open. Close it, end it on the axis at both ends, or give it a wall thickness' : 'The outline is open. Close it in the sketch, or give it a wall thickness under Thin feature'); } }
    for (const e of ents) { if (e.con || e.t === 'cl' || e.open) continue; if (e.ell) { loops.push(ellLoop(e)); continue; } if (e.pts && e.t === 'poly' && (e.pts.length >= 3 || e.pts.some(p => p[3]))) loops.push(polyLoop(e.pts)); else if (e.t === 'spline' && e.pts?.length >= 3) loops.push(splineLoop(e.pts)); else if (e.t === 'circle' && e.d > 0) loops.push(circleLoop(e.c[0], e.c[1], e.d / 2)); }
    loops = loops.filter(Boolean); if (!loops.length) throw new Error('Sketch has no closed outline yet');
  } else if (kind === 'text') {
    const h = ev(sk.th, 'Letter height'); if (!(h > 0)) throw new Error('Letter height must be above 0'); if (!String(sk.text || '').trim()) throw new Error('Type the text first'); loops = textLoops(sk.text, h, sk.talign); if (!loops.length) throw new Error('Type the text first');
  } else if (kind === 'dxf') {
    loops = (sk.loops || []).filter(l => l.length >= 3).map(l => polyLoop(l.map(p => [p[0], p[1], 0]))).filter(Boolean); if (!loops.length) throw new Error('No closed outlines in this DXF');
  } else {
    const pts = (sk.pts || []).map(p => [Number(p[0]), Number(p[1]), r]).filter(p => isFinite(p[0]) && isFinite(p[1])); const l = pts.length >= 3 && polyLoop(pts); if (!l) throw new Error('Sketch needs at least 3 points'); loops = [l];
  }
  for (const l of loops) if (l.segs && l.poly.length < 400 && selfX(l.poly)) throw new Error('Sketch outline crosses itself');
  for (const part of String(sk.cutouts || '').split(';')) {
    if (!part.trim()) continue; const q = part.split(',').map(t => ev(t.trim(), 'Cut-out'));
    if (q.length !== 3 || !(q[2] > 0)) throw new Error('Cut-outs are written x, y, diameter; separated by ;'); loops.push({ ...circleLoop(q[0], q[1], q[2] / 2), cut: true });
  }
  if (isRevolve) for (const l of loops) { const mn = l.circle ? l.circle[0] - l.circle[2] : Math.min(...l.poly.map(p => p[0])); if (mn < -1e-6) throw new Error('Revolve profile must stay on the right of the axis (x ≥ 0)'); }
  return loops;
}

const flat2 = (M, v) => [M[0] * v[0] + M[4] * v[1] + M[8] * v[2], M[1] * v[0] + M[5] * v[1] + M[9] * v[2]];
const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36); };

const box = P => [[0, 1, 2].map(i => P.reduce((m, p) => Math.min(m, p[i]), Infinity)), [0, 1, 2].map(i => P.reduce((m, p) => Math.max(m, p[i]), -Infinity))];
// the areas of a sketch that were picked: each spot stands for the piece that lies inside the same outlines as it does
function areasOf(E, loops, picks, at) {
  const K = E.K, out = [], seen = new Set(), F = loops.map(l => l.wall && l.face ? l.face : K.makeFace(E.wire(l, at))); for (const p of picks) { const on = loops.map(l => l.circle ? Math.hypot(p[0] - l.circle[0], p[1] - l.circle[1]) < l.circle[2] : inside(p, l.poly)), key = on.map(v => v ? 1 : 0).join(''); if (!on.some(Boolean)) throw new Error('An area picked in the sketch is no longer inside an outline. Open the sketch and pick the areas again'); if (seen.has(key)) continue; seen.add(key); let f = null; F.forEach((q, i) => { if (on[i]) f = f == null ? q : K.common(f, q); }); const rest = F.filter((q, i) => !on[i]); if (rest.length) f = K.cutAll(f, rest); out.push(...(K.getSubShapes(f, 'face'))); } if (!out.length) throw new Error('The areas picked in the sketch are gone'); return out.length > 1 ? K.getSubShapes(K.unifySameDomain(K.fuseAll(out)), 'face') : out;
}
// an outline as points: arcs followed, straight corners rounded as they are in the solid
function traced(e) {
  const P = e.pts, n = P.length, open = e.t === 'cl' || e.t === 'path' || e.open, out = [], arc = (a, b, k) => { const q = (1 - k * k) / (4 * k), c = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * q, (a[1] + b[1]) / 2 + (b[0] - a[0]) * q], r = Math.hypot(a[0] - c[0], a[1] - c[1]), t0 = Math.atan2(a[1] - c[1], a[0] - c[0]), sw = 4 * Math.atan(k), m = Math.max(2, Math.ceil(Math.abs(sw) / 0.13)); for (let i = 1; i <= m; i++) out.push([c[0] + r * Math.cos(t0 + sw * i / m), c[1] + r * Math.sin(t0 + sw * i / m)]); };
  const cut = i => { const p = P[i], r = p[2], a = P[(i - 1 + n) % n], b = P[(i + 1) % n]; if (!(r > 0) || p[3] || a[3] || (open && (!i || i === n - 1))) return null; const u = [a[0] - p[0], a[1] - p[1]], w = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lw = Math.hypot(...w), cs = (u[0] * w[0] + u[1] * w[1]) / (lu * lw), th = Math.acos(Math.max(-1, Math.min(1, cs))), d = r / Math.tan(th / 2); if (!(d < Math.min(lu, lw) + 1e-6)) return null; const A = [p[0] + u[0] / lu * d, p[1] + u[1] / lu * d], B = [p[0] + w[0] / lw * d, p[1] + w[1] / lw * d]; return { A, B, k: Math.sign(-(u[0] * w[1] - u[1] * w[0])) * Math.tan((Math.PI - th) / 4) }; };
  for (let i = 0; i < n; i++) { const c = cut(i); if (c) { out.push(c.A); arc(c.A, c.B, c.k); } else out.push([P[i][0], P[i][1]]); if (P[i][3] && !(open && i === n - 1)) { arc(P[i], P[(i + 1) % n], P[i][3]); out.pop(); } } if (!open) out.push(out[0]); return out;
}
const FREE = (K, f) => { try { return !['plane', 'cylinder', 'cone', 'sphere', 'torus'].includes(K.surfaceType(f)); } catch (e) { return false; } };
export class Exact {
  constructor(K) {
    recognise(K); remember(K);
    this.K = K; this.cache = new Map(); this.tick = 0; this.imports = new Map(); this.volMs = new Map(); }

  // ----- helpers -----
  wire(loop, at) {
    const K = this.K;
    if (loop.ell) { const [x, y, a, b, w] = loop.ell, c = at(x, y), p = at(x + 1, y), q = at(x, y + 1), e = at(x + Math.cos(w), y + Math.sin(w)), n = cross([p.x - c.x, p.y - c.y, p.z - c.z], [q.x - c.x, q.y - c.y, q.z - c.z]), k = len([e.x - c.x, e.y - c.y, e.z - c.z]); return K.makeWire([K.makeEllipseArc(c, v3(...norm(n)), a * k, b * k, 0, TAU, v3((e.x - c.x) / k, (e.y - c.y) / k, (e.z - c.z) / k))]); }
    if (loop.circle) { const [x, y, r] = loop.circle; const c = at(x, y), a = at(x + 1, y), b = at(x, y + 1); const n = cross([a.x - c.x, a.y - c.y, a.z - c.z], [b.x - c.x, b.y - c.y, b.z - c.z]); return K.makeWire([K.makeCircleEdge(c, v3(...norm(n)), r * len([a.x - c.x, a.y - c.y, a.z - c.z]))]); }
    return K.makeWire(loop.segs.map(s => s.cu ? curveEdge(K, s.cu, at) : s.z ? K.makeBezierEdge(s.z.map(p => at(...p))) : s.m ? K.makeArcEdge(at(...s.a), at(...s.m), at(...s.b)) : K.makeLineEdge(at(...s.a), at(...s.b))));
  }
  // even-odd nesting: [{outer, holes: []}], or null when outlines cross each other
  nest(loops) {
    for (let i = 0; i < loops.length; i++) for (let j = i + 1; j < loops.length; j++) if (meets(loops[i], loops[j])) return null;
    const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(a) / 2; };
    const within = (a, b) => a !== b && area(a.poly) < area(b.poly) && a.poly.filter(p => inside(p, b.poly)).length * 2 > a.poly.length;
    const info = loops.map(l => ({ l, up: loops.filter(o => within(l, o)) }));
    return info.filter(i => i.up.length % 2 === 0).map(i => ({ outer: i.l, holes: info.filter(h => h.up.length === i.up.length + 1 && h.up.includes(i.l)).map(h => h.l) }));
  }
  faces(loops, at) {
    const K = this.K, C = loops.filter(l => l.cut); let g = this.nest(loops);
    if (C.length) { // a cut-out only ever removes. Plain holes well inside stay holes; anything else is cut out
      const B = loops.filter(l => !l.cut), odd = l => B.filter(b => inside(l.poly[0], b.poly)).length % 2 === 1; if (!g || !C.every(c => odd(c) && !C.some(o => o !== c && inside(c.poly[0], o.poly)))) {
        const F = this.faces(B, at), T = C.map(l => K.makeFace(this.wire(l, at))), out = F.flatMap(f => { const q = K.cutAll(f, T); return K.getSubShapes(q, 'face'); }); if (!out.length) throw new Error('The cut-outs remove the whole outline'); return out; } }
    if (g) return g.map(q => { const f = K.makeFace(this.wire(q.outer, at)); return q.holes.length ? K.addHolesInFace(f, q.holes.map(h => this.wire(h, at))) : f; });
    if (this.merge) { const F = loops.map(l => K.makeFace(this.wire(l, at))); return K.getSubShapes(K.unifySameDomain(K.fuseAll(F)), 'face'); }
    let acc = null; for (const l of loops) { const f = K.makeFace(this.wire(l, at)); acc = acc == null ? f : K.fuse(K.cut(acc, f), K.cut(f, acc)); }
    return K.getSubShapes(acc, 'face');
  }
  one(list) { return list.length === 1 ? list[0] : this.tidy(this.K.fuseAll(list)); }
  solids(s) { return this.K.isSolid(s) ? [s] : this.K.getSubShapes(s, 'solid'); }
  // booleans return compounds: unwrap single solids
  // is there any solid in it? A thin or small one is weighed, a large one with many faces only measured across
  bulk(s) { const K = this.K; if (K.subShapeCount(s, 'face') < 40) return K.getVolume(s) > 0; const b = this.bb(s); return Math.min(...sub(b.max, b.min)) > 1e-6 && this.solids(s).length > 0; }
  tidy(s, unify) {
    const K = this.K; if (unify) { try { const u = K.unifySameDomain(s), same = k => K.subShapeCount(u, k) === K.subShapeCount(s, k); if (!(same('face') && same('edge')) && Math.abs(K.getSurfaceArea(u) - K.getSurfaceArea(s)) < 1e-6 * Math.max(1, K.getSurfaceArea(s))) s = u; } catch (e) { } }
    const so = this.solids(s); if (!so.length) return null; return so.length === 1 ? so[0] : K.makeCompound(so);
  }
  pose(p, ev, body, env) { const b = this.base(p.on, body, env, p.on?.round ? ev(p.onA || 0, 'Angle around') : 0), m = this.matrix(p, ev); return b && m ? mat34(b, m) : b || m; }
  matrix(p, ev) {
    const [a, b, c] = ['rx', 'ry', 'rz'].map(k => ev(p[k] || 0) * RAD), [x, y, z] = ['x', 'y', 'z'].map(k => ev(p[k] || 0));
    if (!a && !b && !c && !x && !y && !z) return null; return poseMatrix([x, y, z], [a, b, c]);
  }
  // working plane of a flat face: origin is the part origin dropped onto it, X stays level, Z points out of the solid
  frameFrom(n, c) { const Z = norm(n), o = mul(Z, dot(Z, c)), X = Math.abs(Z[2]) > 0.9999 ? [1, 0, 0] : norm(cross([0, 0, 1], Z)), Y = cross(Z, X); return [X[0], Y[0], Z[0], o[0], X[1], Y[1], Z[1], o[1], X[2], Y[2], Z[2], o[2]]; }
  // where a feature sits: on the part axes, on a plane feature, or on a picked flat face
  base(on, body, env, turn) {
    env.round = null; if (!on) return null; if (on.plane) { const m = env.planes[on.plane] || { right: [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0], front: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0], top: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] }[String(on.plane).toLowerCase()]; if (!m) throw new Error('The plane this sits on is missing, or is below it in the tree'); return m; }
    if (body == null) throw new Error('There is no face to sit on yet'); if (on.round) { const { list, bb } = this.faceList(body, env), r = this.match(list, [on.face], bb, Math.max(0.5, 0.02 * len(sub(bb.max, bb.min)))); if (r.lost.length) throw new Error('The round face this sits on no longer matches the model after a change. Pick it again'); env.on = r.refs[0]; const R = this.roundOf(body, r.hit[0]); if (!R) throw new Error('That face is not a cylinder. Pick a flat face or a cylinder'); env.round = { r: R.r, in: !!on.in }; return this.onRound(R, turn, on.in); } const r = this.oneFace(body, on.face, env, 'The face this sits on no longer matches the model after a change. Pick it again'); env.on = r.ref; const X = this.flatOf(body, r.g), M = this.frameFrom(X.n, X.p); if (env.wantFace) env.face = this.K.transform(this.K.getSubShapes(body, 'face')[r.g.i], inv34(M)); return M;
  }
  // a cylinder's axis, as the foot of the part origin on it, with the direction that counts as 0 degrees: up when it lies down, X when it stands
  roundOf(body, g) { const D = this.K.surfaceData(this.K.getSubShapes(body, 'face')[g.i]); if (D.kind !== 'cylinder') return null; const fix = v => v.map(x => Math.abs(x) < 1e-12 ? 0 : x); let a = fix(norm(V3a(D.axis))); const k = a.findIndex(v => Math.abs(v) > 0.7); if (a[k < 0 ? 0 : k] < 0) a = fix(mul(a, -1)); const L = V3a(D.location), c = sub(L, mul(a, dot(L, a))), u = fix(norm(Math.abs(a[2]) > 0.9999 ? [1, 0, 0] : sub([0, 0, 1], mul(a, a[2])))); return { c, a, r: D.radius, u, v: cross(a, u) }; }
  onRound(R, deg, inner) { const t = deg * RAD, q = Math.abs(deg % 90) < 1e-9 ? [[1, 0], [0, 1], [-1, 0], [0, -1]][((Math.round(deg / 90) % 4) + 4) % 4] : [Math.cos(t), Math.sin(t)], d = add(mul(R.u, q[0]), mul(R.v, q[1])), Z = inner ? mul(d, -1) : d, X = cross(R.a, Z), o = add(R.c, mul(d, R.r)); return [X[0], R.a[0], Z[0], o[0], X[1], R.a[1], Z[1], o[1], X[2], R.a[2], Z[2], o[2]]; }
  // exact plane of a flat face: the display mesh is only good to single precision
  flatOf(body, g) { const D = this.K.surfaceData(this.K.getSubShapes(body, 'face')[g.i]); if (D.kind !== 'plane') return { n: g.n[0], p: g.mid }; let n = norm(V3a(D.normal)); if (dot(n, g.n[0]) < 0) n = mul(n, -1); n = n.map(v => Math.abs(v) < 1e-13 ? 0 : v); const L = V3a(D.location); return { n, p: sub(g.mid, mul(n, dot(sub(g.mid, L), n))) }; }
  oneFace(body, pick, env, lost) {
    const { list, A, bb } = this.faceList(body, env), r = this.match(list, [pick], bb, Math.max(0.5, 0.02 * len(sub(bb.max, bb.min)))); if (r.lost.length) throw new Error(lost); if (!r.hit[0].n) throw new Error('That face is not flat. Pick a flat face'); return { g: r.hit[0], ref: r.refs[0], A };
  }
  move(list, m) { return m ? list.map(s => this.K.transform(s, m)) : list; }
  cyl(r, h, z = 0) { const c = this.K.makeCylinder(r, h); return z ? this.K.translate(c, 0, 0, z) : c; }
  cone(r1, r2, h, z = 0) { if (Math.abs(r1 - r2) < 1e-9) return this.cyl(r1, h, z); const c = this.K.makeCone(r1, r2, h); return z ? this.K.translate(c, 0, 0, z) : c; }
  // the exact box. The exact size of a face is slow to find on free-form shapes, so only faces that can reach further than what is already known are worked out
  bb(s) {
    const K = this.K, six = b => [-b.xmin, -b.ymin, -b.zmin, b.xmax, b.ymax, b.zmax], back = v => ({ min: [-v[0], -v[1], -v[2]], max: [v[3], v[4], v[5]] }); let F = []; try { F = K.getSubShapes(s, 'face'); } catch (e) { }
    const loose = new Set(F.filter(f => FREE(K, f))); if (F.length < 12 && !loose.size) return back(six(K.getBoundingBox(s)));
    const L = [-Infinity, -Infinity, -Infinity, -Infinity, -Infinity, -Infinity], R = F.map(f => six(K.getBoundingBox(f, { precise: false }))), done = new Uint8Array(F.length);
    for (let d = 0; d < 6; d++) for (;;) { let k = -1; for (let i = 0; i < F.length; i++) if (!done[i] && R[i][d] > L[d] + 1e-6 && (k < 0 || (loose.has(F[i]) === loose.has(F[k]) ? R[i][d] > R[k][d] : loose.has(F[k])))) k = i; /* free-form faces last: they cost the most */ if (k < 0) break; done[k] = 1; const e = loose.has(F[k]) ? this.trimBox(F[k], six, L) : six(K.getBoundingBox(F[k])); for (let j = 0; j < 6; j++) L[j] = Math.max(L[j], e[j]); }
    return L.every(isFinite) ? back(L) : back(six(K.getBoundingBox(s)));
  }

  // The box of a free-form face covers its whole surface, also the part that is trimmed away, so a trimmed face reads too big. Its limits are on its edges, or at a bulge in between: how far a bulge reaches is measured from a flat wall put in front of it
  trimBox(f, six, L) {
    const K = this.K, p = six(K.getBoundingBox(f)); let e; try { e = six(K.getBoundingBox(K.makeCompound(K.getSubShapes(f, 'edge')))); } catch (x) { return p; } if (p.every((v, i) => v - Math.max(e[i], L[i]) < 1e-6)) return p.map((v, i) => Math.min(v, Math.max(e[i], L[i])));
    const lo = [-p[0], -p[1], -p[2]], hi = p.slice(3); return p.map((v, i) => { const m = Math.max(e[i], L[i]); if (v - m < 1e-6) return v; const j = i % 3, up = i > 2, A = lo.map(q => q - 1), B = hi.map(q => q + 1); if (up) { A[j] = hi[j] + 1; B[j] = hi[j] + 2; } else { B[j] = lo[j] - 1; A[j] = lo[j] - 2; } try { return Math.min(v, Math.max(e[i], v + 1 - K.distanceBetween(f, K.makeBoxFromCorners(v3(...A), v3(...B))))); } catch (x) { return v; } });
  }

  // ----- feature solids: returns a list of solids that act together -----
  tool(f, ev, env) {
    const K = this.K, p = f.p || {}, ku = 1 / env.u;
    switch (f.type) {
      case 'box': {
        const w = ev(p.w, 'Width'), d = ev(p.d, 'Depth'), h = ev(p.h, 'Height'), r = ev(p.r || 0); if (!(w > 0 && d > 0 && h > 0)) throw new Error('Size must be above 0');
        if (r > 0 && 2 * r > Math.min(w, d) * (1 + 1e-9)) throw new Error('Corner radius too large');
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
      case 'extrude': return this.extrusion(f, ev, env);
      case 'revolve': {
        const a = blank(p.angle) ? 360 : ev(p.angle, 'Angle'), b = blank(p.angle2) || p.mid ? 0 : ev(p.angle2, 'Angle 2'); if (!(a > 0 && a <= 360 && b >= 0 && a + b <= 360 + 1e-9)) throw new Error('Angles must be above 0 and add up to 360 at most');
        const back = p.mid ? a / 2 : b, sp = Math.min(360, a + b), tk = blank(p.thin) ? 0 : ev(p.thin, 'Thin wall'), PL = profileLoops(f.sk || {}, ev, true, tk > 0 ? { t: tk, side: p.thinSide || 'in' } : null), on = (x, y) => v3(x, 0, y), S = (tk > 0 ? this.walls(PL, tk, p.thinSide || 'in', on) : f.sk?.areas?.length ? areasOf(this, PL, f.sk.areas, on) : this.faces(PL, on)).map(s => K.revolve(s, { point: O, direction: ZD }, sp * RAD)); if (!back && !p.flip) return S;
        const t = (p.flip && !p.mid ? back - sp : -back) * RAD, c = Math.cos(t), q = Math.sin(t); return S.map(s => K.transform(s, [c, -q, 0, 0, q, c, 0, 0, 0, 0, 1, 0]));
      }
      case 'sweep': return this.sweep(f, ev);
      case 'loft': return this.loft(f, ev);
      case 'frame': return this.weldFrame(f, ev, env);
      case 'surf': return this.curved(f, ev);
      case 'smooth': return this.smooth(f, ev);
      case 'labels': return this.drumLabels(f, ev);
      case 'hole': {
        const H = this.holeDepth(p, ev, env), num = (v, l, raw) => ev(v, l) / (raw ? 1 : ku), fit = k => { const c = env.fits?.[k]; if (c == null || String(c).trim() === '' || !isFinite(+c)) throw new Error('No value set for this fit yet. Set it in Variables → Fits for my printer'); return +c; };
        const q = holeSpec(p, num, blank, { depth: H.depth / ku, through: H.through, comp: env.holeComp || 0, fit }), pr = q.prof.map(v => [v[0] * ku, v[1] * ku]); let L = [this.turned(pr)];
        if (q.slot) { // two round ends joined by the same section pushed along
          const l = q.slot * ku, a = blank(p.sa) ? 0 : ev(p.sa) * RAD, side = pr.slice(1, -1), F = this.faces([polyLoop([[-side[0][0], side[0][1]], ...side, ...side.slice().reverse().slice(0, -1).map(v => [-v[0], v[1]])])], (x, z) => v3(0, x, z));
          const mid = F.map(s => K.translate(K.extrude(s, l, 0, 0), -l / 2, 0, 0)), all = this.join([K.translate(L[0], -l / 2, 0, 0), K.translate(L[0], l / 2, 0, 0), ...mid]), c = Math.cos(a), t = Math.sin(a); L = a ? all.map(s => K.transform(s, [c, -t, 0, 0, t, c, 0, 0, 0, 0, 1, 0])) : all;
        }
        const more = morePoints(p.more).map(m => [ev(m[0], 'Position X') - ev(p.x || 0), ev(m[1], 'Position Y') - ev(p.y || 0)]); env.pts = [[0, 0], ...more]; let all = [L, ...more.map(m => L.map(s => K.translate(s, m[0], m[1], 0)))];
        if (H.next) { // up to next: each one stops where the whole drill has come out of what it met first
          const b = env.bodyL ||= K.transform(env.prev, inv34(env.M)), far = env.R; all = all.map(T => { const parts = T.flatMap(s => this.solids(K.common(s, b))).map(s => this.bb(s)).sort((m, n) => n.max[2] - m.max[2]); if (!parts.length) throw new Error('There is nothing to drill here'); let low = parts[0].min[2]; for (const q of parts) if (q.max[2] > low - 1e-6 * far) low = Math.min(low, q.min[2]); return T.flatMap(s => this.solids(K.common(s, K.halfSpace(v3(0, 0, low - 1e-3 * far), v3(0, 0, 1))))); }); }
        return all.flat();
      }
      case 'insert': {
        const d = ev(p.d, 'Hole Ø'), h = ev(p.depth, 'Hole depth'), c = blank(p.lead) ? 0 : ev(p.lead, 'Lead-in'), e = 0.01 * ku; if (!(d > 0)) throw new Error('Enter the hole Ø from the insert maker’s datasheet'); if (!(h > 0)) throw new Error('Enter the hole depth from the insert maker’s datasheet');
        if (c >= h) throw new Error('Lead-in must be smaller than the depth');
        return [this.turned(c > 0 ? [[0, -h], [d / 2, -h], [d / 2, -c], [d / 2 + c, 0], [d / 2 + c, e], [0, e]] : [[0, -h], [d / 2, -h], [d / 2, e], [0, e]])];
      }
      case 'thread': { const T = this.thread(f, ev, ku); return f.op === 'cut' && p.on?.face && Math.abs(Math.abs(ev(p.rx || 0)) - 180) > 1 ? T.map(s => K.transform(s, [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0])) : T; }
      default: return null;
    }
  }
  // how deep a hole goes: a number, through everything, or until it meets something. Holes run down from the face, along -Z
  holeDepth(p, ev, env) {
    const K = this.K, end = p.end || (blank(p.depth) ? 'all' : 'blind'), far = env.R || 1000 / env.u; if (p.kind === 'port') return { depth: far, through: false }; if (end === 'all') return { depth: far, through: true };
    if (end === 'blind') { const d = ev(p.depth, 'Depth'); if (!(d > 0)) throw new Error('Depth must be above 0'); return { depth: d, through: false }; } if (env.prev == null) throw new Error('This end needs a solid to reach');
    if (end === 'vertex') { if (!p.vtx) throw new Error('Tap the corner to stop level with'); const d = -this.cornerZ(p.vtx, 'vtx', env); if (!(d > 1e-6)) throw new Error('That corner is not below the hole'); return { depth: d, through: false }; }
    if (end === 'next') return { depth: far, through: true, next: true };
    if (!['to', 'offset'].includes(end)) throw new Error(`“${end}” is not a way for a hole to end. Use blind, all, next, vertex, to or offset`); if (!p.to) throw new Error('Tap the face to stop at'); const g = this.stopFace(p.to, 'to', env), off = end === 'offset' ? ev(p.toff, 'Offset') * (p.trev ? -1 : 1) : 0; if (!g.plane) throw new Error('Pick a flat face for a hole to stop at'); if (Math.abs(g.n[2]) < 1e-6) throw new Error('That face runs along the hole, so it can never be reached'); const z = dot(g.n, g.p) / g.n[2]; if (!(-z - off > 1e-6)) throw new Error('That face is not below the hole'); return { depth: -z - off, through: false };
  }
  // ----- extrude: a profile pushed one or two ways, each with its own end -----
  // letters that follow a round face: each one is turned to its own place round the axis and is as high (or as deep) as asked all over
  bent(F, M, R, h, cut) {
    const K = this.K, m = M || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], G = F.map(q => { const s = K.transform(q, [m[0], m[1], 0, m[3], m[4], m[5], 0, m[7], 0, 0, 1, 0]), b = this.bb(s); return { S: [s], a: b.min[0], b: b.max[0], y0: b.min[1], y1: b.max[1] }; }).sort((p, q) => p.a - q.a), L = []; for (const g of G) { const l = L[L.length - 1]; if (l && g.a < l.b - 1e-6) { l.S.push(...g.S); l.b = Math.max(l.b, g.b); l.y0 = Math.min(l.y0, g.y0); l.y1 = Math.max(l.y1, g.y1); } else L.push(g); }
    if (L[L.length - 1].b - L[0].a > TAU * R.r * 0.98) throw new Error('The text is longer than the way round this face. Use smaller letters'); const out = R.in ? -1 : 1, up = cut ? -1 : 1, over = Math.min(0.3, R.r * 0.05), e1 = R.r + out * up * h, e0 = R.r - out * up * over, lo = Math.min(e0, e1), hi = Math.max(e0, e1); if (!(lo > R.r * 0.02)) throw new Error('That is deeper than the middle of this round face'); const cz = -out * R.r; /* where the axis is, seen from the face */
    const y0 = Math.min(...L.map(g => g.y0)) - 1, y1 = Math.max(...L.map(g => g.y1)) + 1, lay = r => K.transform(K.makeCylinder(r, y1 - y0), [1, 0, 0, 0, 0, 0, 1, y0, 0, -1, 0, cz]), round = lay(e1), grow = e1 > R.r, back = M ? inv34(M) : null;
    const T = L.map(g => { const w = (g.b - g.a) / 2, c = (g.a + g.b) / 2; if (!(w < lo * 0.95)) throw new Error('These letters are too wide for this round face. Use smaller letters'); const q = Math.sqrt(lo * lo - w * w) - 0.02, z0 = cz + out * q, z1 = cz + out * (hi + (R.in && !cut ? 0 : 1)), a = out * c / R.r, C = Math.cos(a), S = Math.sin(a), rot = [C, 0, S, -cz * S, 0, 1, 0, 0, -S, 0, C, cz - cz * C]; return g.S.map(s => { const e = K.extrude(K.translate(s, -c, 0, Math.min(z0, z1)), 0, 0, Math.abs(z1 - z0)); return K.transform(grow ? K.common(e, round) : K.cut(e, round), rot); }); }).flat(); /* only the finished side has to follow the round; the other one ends in the material or in the open */
    return T.flatMap(s => this.solids(s)).map(s => back ? K.transform(s, back) : s);
  }
  // take a smaller copy out of a twisted or shaped extrusion, open at the top. The wall is right where the outline is widest
  hollowed(L, loops, p, ev, h, z0, tp, tw, prof) {
    if (blank(p.hw)) return; const K = this.K, w = ev(p.hw, 'Hollow wall'), fl = blank(p.hf) ? w : ev(p.hf, 'Floor'); if (!(w > 0)) return; if (!(fl >= 0 && fl < h)) throw new Error('The floor has to be thinner than the height'); if (loops.length !== 1) throw new Error('A hollow wall needs one outline without holes in it'); if (tp <= 1e-6) throw new Error('A shape that ends in a point cannot be open at the top'); const F = this.faces(loops, (x, y) => v3(x, y, 0)), B = this.bb(F[0]), R = Math.max(...[B.min[0], B.max[0], B.min[1], B.max[1]].map(Math.abs)); if (!(R > w * 1.05)) throw new Error('The wall is thicker than the shape');
    const g = prof || (t => 1 + (tp - 1) * t), f0 = fl / h, s = t => { const T = f0 + (1 - f0) * t; return Math.max(0.02, g(T) - w / R); }, inner = this.tapered(loops[0], h - fl, z0 + fl, 1, tw * (1 - f0), s), turn = tw * f0, it = turn ? K.transform(inner, poseMatrix([0, 0, 0], [0, 0, turn * RAD])) : inner, B2 = this.bb(it), lid = K.common(it, K.makeBoxFromCorners(v3(B2.min[0] - 1, B2.min[1] - 1, z0 + h - Math.min(0.01, h / 1000)), v3(B2.max[0] + 1, B2.max[1] + 1, z0 + h + 1))), up = this.solids(lid).flatMap(q => K.getSubShapes(q, 'face').filter(f => { const D = K.surfaceData(f); return D.kind === 'plane' && Math.abs(V3a(D.location)[2] - z0 - h) < 1e-6; }).map(f => K.extrude(f, 0, 0, 1))); L.splice(0, L.length, ...this.solids([it, ...up].reduce((a, q) => K.cut(a, q), L[0])));
  }
  extrusion(f, ev, env) {
    const K = this.K, p = f.p, end = p.end || 'blind', mid = end === 'mid' || (p.mid && end === 'blind'), both = end === 'both' || (p.mid && end === 'all'), two = p.d2 && !mid && !both, face = f.sk?.shape === 'face';
    const depth = (k, l) => { const v = ev(p[k], l); if (!(v > 0)) throw new Error('Depth must be above 0'); return v; }, angle = k => { if (blank(p[k])) return 0; const a = ev(p[k], 'Draft'); if (!(Math.abs(a) < 80)) throw new Error('Draft must be under 80°'); return a; };
    const tp = blank(p.taper) || end !== 'blind' ? 1 : ev(p.taper) / 100, tw = end !== 'blind' ? 0 : ev(p.twist || 0), thin = blank(p.thin) ? 0 : ev(p.thin, 'Thin wall'); if (!(tp >= 0)) throw new Error('Top size must be 0 or more');
    if (thin > 0 && (tp !== 1 || tw)) throw new Error('Thin wall cannot be combined with taper or twist');
    const loops = face ? [] : profileLoops(f.sk || {}, ev, false, thin > 0 ? { t: thin, side: p.thinSide || 'in' } : null), sg = p.flip && !mid && !both ? -1 : 1, z0 = this.startAt(p, ev, env); this.merge = f.sk?.join === 'join';
    try {
      if (f.sk?.shape === 'text' && p.on?.round && env.round && end === 'blind' && !p.flat) return this.bent(this.faces(loops, (x, y) => v3(x, y, 0)), this.matrix(p, ev), env.round, depth('h', 'Depth'), f.op === 'cut');
      const prof = end === 'blind' && !mid && !face ? this.profile(p, tp, ev) : null; if (prof && thin > 0) throw new Error('Thin wall cannot be combined with sizes on the way up. Use Hollow wall there');
      if ((tp !== 1 || tw || prof) && !face) { const h = depth('h', 'Depth'), L = this.stack(loops, l => this.tapered(l, h, z0 * sg + (mid ? -h / 2 : 0), tp, tw, prof)); this.hollowed(L, loops, p, ev, h, z0 * sg + (mid ? -h / 2 : 0), tp, tw, prof); if (two || angle('draft')) throw new Error('Direction 2 and draft cannot be combined with Top size or Twist'); return sg < 0 ? L.map(q => K.mirror(q, O, ZD)) : L; }
      let F = face ? this.fromFace(f, ev, env, tp, tw, thin) : thin > 0 ? this.walls(loops, thin, p.thinSide || 'in', (x, y) => v3(x, y, 0)) : f.sk?.areas?.length ? areasOf(this, loops, f.sk.areas, (x, y) => v3(x, y, 0)) : this.faces(loops, (x, y) => v3(x, y, 0)); if (z0) F = F.map(q => K.translate(q, 0, 0, z0));
      const go = (dir, h, a) => F.flatMap(q => this.push(q, dir * h, a)), out = p.dout ? 1 : -1;
      if (mid) { const h = depth('h', 'Depth') / 2, a = angle('draft') * out; if (a) return this.join([...go(1, h, a), ...go(-1, h, a)]); return F.map(q => K.extrude(K.translate(q, 0, 0, -h), 0, 0, 2 * h)); }
      if (both) { if (f.op !== 'cut' && env.prev != null) { const b = env.bodyL ||= K.transform(env.prev, inv34(env.M)), B = this.bb(b), lo = Math.min(B.min[2], z0), hi = Math.max(B.max[2], z0); if (!(hi - lo > 1e-6)) throw new Error('There is nothing to reach in either direction'); return F.map(q => K.extrude(K.translate(q, 0, 0, lo - z0), 0, 0, hi - lo)); } const R = this.far(env) + Math.abs(z0); return F.map(q => K.extrude(K.translate(q, 0, 0, -R), 0, 0, 2 * R)); }
      const a1 = angle('draft') * out; if (two && end === 'blind' && (p.end2 || 'blind') === 'blind' && !a1 && !angle('draft2')) { const h = depth('h', 'Depth'), h2 = depth('h2', 'Depth 2'); return F.map(q => K.extrude(K.translate(q, 0, 0, sg > 0 ? -h2 : -h), 0, 0, h + h2)); } // one piece, no seam
      const one = this.ended(F, z0, sg, f, '', ev, env, depth, a1); if (!two) return one;
      return this.join([...one, ...this.ended(F, z0, -sg, f, '2', ev, env, depth, angle('draft2') * (p.dout2 ? 1 : -1))]);
    } finally { this.merge = false; }
  }
  join(L) { return this.solids(this.K.unifySameDomain(this.K.fuseAll(L))); }
  far(env) { if (env.R == null) throw new Error('This end needs a solid to reach'); return env.R; }
  // push a flat face along Z; a positive angle spreads the sides outward
  push(F, h, a) { const K = this.K; if (!a) return [K.extrude(F, 0, 0, h)]; if (a < 0) { const E = K.getSubShapes(F, 'edge').map(e => K.curveData(e)); if (E.length === 1 && E[0].kind === 'circle' && Math.abs(h) * Math.tan(-a * RAD) >= E[0].radius - 1e-7) throw new Error('This draft closes the circle to a point before the full depth. Use less draft or depth'); } let r; try { r = K.draftPrism(F, 0, 0, h, -a); } catch (e) { if (/memory/i.test(e.message)) throw e; r = null; } const L = r == null ? [] : this.solids(r); if (!L.length || L.some(q => !K.isValid(q))) throw new Error('This draft is too steep for the outline and depth'); return L; }
  // the sketch can start away from its plane: by a distance, or level with a corner or a parallel face
  startAt(p, ev, env) {
    if (!p.from || p.from === 'plane') return 0; if (p.from === 'offset') return ev(p.fo || 0, 'Start offset'); if (!p.fpick) throw new Error(p.from === 'vertex' ? 'Tap the corner to start level with' : 'Tap the face to start from');
    if (p.from === 'vertex') return this.cornerZ(p.fpick, 'fpick', env); const g = this.stopFace(p.fpick, 'fpick', env); if (!g.plane || Math.abs(Math.abs(g.n[2]) - 1) > 1e-6) throw new Error('The face to start from must be flat and parallel to the sketch'); return g.p[2];
  }
  // height of a picked corner above the sketch plane
  cornerZ(pick, key, env) {
    const K = this.K, b = env.prev; if (b == null) throw new Error('There is no solid with corners yet'); const bb = this.bb(b), C = K.getSubShapes(b, 'vertex').map(h => { const q = K.vertexPosition(h), m = [q.x, q.y, q.z]; return { k: 'vtx', mid: m, dist: t => len(sub(t, m)) }; });
    const r = this.match(C, [pick], bb, Math.max(1, 0.03 * len(sub(bb.max, bb.min)))); if (r.lost.length) throw new Error(Array.isArray(pick) ? 'There is no corner that close. Tap nearer to a corner' : 'The corner picked no longer matches the model after a change. Pick it again'); (env.more ||= {})[key] = r.refs[0]; return ixf(env.M, r.hit[0].mid)[2];
  }
  // a picked face as something to stop at, in the sketch's own axes
  // a plane half way between two flat faces, or through the axis of a round one
  planeBy(f, body, ev, env) {
    const p = f.p, off = mm => mat34(mm, poseMatrix([0, 0, ev(p.moff || 0, 'Offset')], [0, 0, 0])), put = (o, n, x) => { const Z = norm(n); let X = sub(x, mul(Z, dot(x, Z))); if (len(X) < 1e-6) X = sub(Math.abs(Z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], mul(Z, Math.abs(Z[0]) < 0.9 ? Z[0] : Z[1])); X = norm(X); const Y = cross(Z, X); return [X[0], Y[0], Z[0], o[0], X[1], Y[1], Z[1], o[1], X[2], Y[2], Z[2], o[2]]; }, upright = n => Math.abs(n[2]) > 0.999 ? [1, 0, 0] : cross([0, 0, 1], n);
    if (p.how === 'axis') { const A = this.axisOf(body, p.axp, 'axp', env), a = ev(p.pang || 0, 'Turn') * RAD, u = norm(sub(Math.abs(A.n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], mul(A.n, Math.abs(A.n[0]) < 0.9 ? A.n[0] : A.n[1]))), v = cross(A.n, u), n = add(mul(v, Math.cos(a)), mul(u, -Math.sin(a))); return off(put(A.p, n, upright(n))); }
    const one = k => { if (!p[k]) throw new Error('Pick the two flat faces'); const { list, bb } = this.faceList(body, env), r = this.match(list, [p[k]], bb, Math.max(0.5, 0.02 * len(sub(bb.max, bb.min)))); if (r.lost.length) throw new Error('A face picked for this plane no longer matches the model after a change. Pick it again'); (env.more ||= {})[k] = r.refs[0]; const g = r.hit[0]; if (!g.n) throw new Error('Pick flat faces for a plane half way'); return this.flatOf(body, g); };
    if (body == null) throw new Error('No solid yet'); const A = one('fa'), B = one('fb'), s = dot(A.n, B.n) < 0 ? -1 : 1, m = mul(B.n, s), par = Math.abs(dot(A.n, B.n)) > 1 - 1e-9;
    if (par) { const d = dot(sub(B.p, A.p), A.n); if (Math.abs(d) < 1e-9) throw new Error('The two faces lie in one plane'); const n = Math.abs(A.n[0]) > 0.9 || Math.abs(A.n[1]) > 0.9 || Math.abs(A.n[2]) > 0.9 ? mul(A.n, Math.sign(A.n.find(v => Math.abs(v) > 0.9)) * (Math.abs(A.n[1]) > 0.9 ? -1 : 1)) : A.n, o = mul(add(A.p, B.p), 0.5); return off(put(o, n, upright(n))); }
    const n = norm(sub(A.n, mul(m, 1))), dir = cross(A.n, B.n), l2 = dot(dir, dir), a = dot(A.p, A.n), b2 = dot(B.p, B.n), o = mul(add(mul(cross(B.n, dir), a), mul(cross(dir, A.n), b2)), 1 / l2), near = add(o, mul(norm(dir), dot(sub(mul(add(A.p, B.p), 0.5), o), norm(dir)))); return off(put(near, n, dir));
  }
  // the axis of a picked face: a round one gives its own, a flat one the line square to it through its middle
  axisOf(body, pick, key, env) {
    if (body == null || !pick) throw new Error('Pick a round face for the axis'); const K = this.K, { list, bb } = this.faceList(body, env), r = this.match(list, [pick], bb, Math.max(0.5, 0.02 * len(sub(bb.max, bb.min)))); if (r.lost.length) throw new Error('The face picked for the axis no longer matches the model after a change. Pick it again'); (env.more ||= {})[key] = r.refs[0]; const g = r.hit[0];
    if (g.n) { const X = this.flatOf(body, g), c = K.getCenterOfMass(K.getSubShapes(body, 'face')[g.i]), q = c ? [c.x, c.y, c.z] : g.mid; return { p: q.every(isFinite) && len(sub(q, g.mid)) < len(sub(bb.max, bb.min)) ? q : g.mid, n: X.n }; } const S = K.surfaceData(K.getSubShapes(body, 'face')[g.i]); if (!S.axis) throw new Error('That face has no axis. Pick a round one'); return { p: V3a(S.location), n: norm(V3a(S.axis)) };
  }
  stopFace(pick, key, env) {
    const K = this.K, b = env.prev; if (b == null) throw new Error('There is no solid to reach yet'); const { list, bb } = this.faceList(b, env), r = this.match(list, [pick], bb, Math.max(0.5, 0.02 * len(sub(bb.max, bb.min)))); if (r.lost.length) throw new Error('The face to extrude to no longer matches the model after a change. Pick it again'); (env.more ||= {})[key] = r.refs[0]; const g = r.hit[0], N = v => sub(ixf(env.M, v), ixf(env.M, [0, 0, 0]));
    if (g.n) { const X = this.flatOf(b, g); return { plane: true, p: ixf(env.M, X.p), n: N(X.n) }; } const S = K.surfaceData(K.getSubShapes(b, 'face')[g.i]); if (S.kind === 'cylinder') return { cyl: true, p: ixf(env.M, V3a(S.location)), n: norm(N(V3a(S.axis))), r: S.radius }; if (S.kind === 'sphere') return { ball: true, p: ixf(env.M, V3a(S.location)), r: S.radius };
    throw new Error('Pick a flat, cylindrical or ball-shaped face to stop at');
  }
  ended(F, z0, dir, f, x, ev, env, depth, a) {
    const K = this.K, p = f.p, end = (x ? p.end2 : p.end) || 'blind', cut = f.op === 'cut';
    if (end === 'blind') { const h = depth('h' + x, x ? 'Depth 2' : 'Depth'); return F.flatMap(q => this.push(q, dir * h, a)); }
    const full = this.far(env) + Math.abs(z0), b = env.bodyL ||= K.transform(env.prev, inv34(env.M)), zr0 = this.bb(b), top0 = dir > 0 ? zr0.max[2] - z0 : z0 - zr0.min[2], R = a ? Math.max(1e-3 * full, top0 + 1e-3 * full) : full, long = () => F.flatMap(q => this.push(q, dir * R, a)), zr = q => { const B = this.bb(q); return dir > 0 ? [B.min[2] - z0, B.max[2] - z0] : [z0 - B.max[2], z0 - B.min[2]]; };
    if (end === 'all') { if (cut) return long(); if (!(top0 > 1e-6 * full)) throw new Error('There is nothing to go through in this direction. Turn Reverse direction on or off'); return F.flatMap(q => this.push(q, dir * top0, a)); }
    if (end === 'vertex') { const k = 'vtx' + x; if (!p[k]) throw new Error('Tap the corner to stop level with'); const h = (this.cornerZ(p[k], k, env) - z0) * dir; if (!(h > 1e-6)) throw new Error('That corner is behind the sketch. Turn Reverse direction on or off'); return F.flatMap(q => this.push(q, dir * h, a)); }
    if (end === 'next') { // a boss stops at the first thing in its way; a cut stops where it first comes out again
      const e = 1e-5 * R, parts = long().flatMap(q => this.solids(cut ? K.common(q, b) : K.cut(q, b))).map(q => ({ q, z: zr(q) })).sort((m, n) => m.z[0] - n.z[0]); if (!parts.length) throw new Error(cut ? 'There is nothing to cut in this direction' : 'The outline starts inside the solid. Turn Reverse direction on or off');
      const top = parts[0].z, keep = parts.filter(q => cut ? q.z[0] < top[1] - e : q.z[0] < e); if (!cut && (!keep.length || keep.some(q => q.z[1] > R - e))) throw new Error('Nothing ahead closes off the whole outline. Use another end, or make the outline smaller'); return keep.map(q => q.q);
    }
    if (end === 'to' || end === 'offset') {
      const k = 'to' + x; if (!p[k]) throw new Error('Tap the face to extrude to'); const g = this.stopFace(p[k], k, env), off = end === 'offset' ? ev(p['toff' + x], 'Offset') * (p['trev' + x] ? -1 : 1) : 0;
      if (g.plane) {
        const kz = g.n[2] * dir; if (Math.abs(kz) < 1e-6) throw new Error('That face runs along the extrude direction, so it can never be reached'); const n = mul(g.n, -Math.sign(kz)), o = add(g.p, mul(n, off)), L = long().flatMap(q => this.solids(K.common(q, K.halfSpace(v3(...o), v3(...n))))); // keep the side the sketch is on
        if (!L.length || !L.some(q => zr(q)[0] < 1e-5 * R)) throw new Error('That face is behind the sketch. Turn Reverse direction on or off'); return L;
      }
      const side = F.every(q => { const m = K.getSurfaceCenterOfMass(q), d = sub([m.x, m.y, m.z], g.p); return len(g.cyl ? sub(d, mul(g.n, dot(d, g.n))) : d) < g.r; }), r = g.r + (side ? -off : off); if (!(r > 0)) throw new Error('That offset is larger than the round face');
      let S; if (g.cyl) { const Z = g.n, X = Math.abs(Z[2]) > 0.9999 ? [1, 0, 0] : norm(cross([0, 0, 1], Z)), Y = cross(Z, X), o = sub(g.p, mul(Z, 3 * R)); S = K.transform(K.makeCylinder(r, 6 * R), [X[0], Y[0], Z[0], o[0], X[1], Y[1], Z[1], o[1], X[2], Y[2], Z[2], o[2]]); } else S = K.translate(K.makeSphere(r), ...g.p);
      const L = long().flatMap(q => this.solids(side ? K.common(q, S) : K.cut(q, S))).filter(q => zr(q)[0] < 1e-5 * R); if (!L.length) throw new Error('That face is not in the way of the outline'); if (L.some(q => zr(q)[1] > R * 0.999)) throw new Error('That face does not close off the whole outline'); return L;
    }
    throw new Error('Unknown end');
  }
  // the outline of the picked face used as the sketch, optionally offset (minus = smaller). It follows the face when sizes change
  fromFace(f, ev, env, tp, tw, thin) {
    const K = this.K, p = f.p, d = blank(f.sk.fo) ? 0 : ev(f.sk.fo, 'Offset'); if (!env.face) throw new Error('Pick the face whose outline to use, under Sits on'); if (tp !== 1 || tw) throw new Error('Taper and twist need a sketch. Open the outline in the sketcher first');
    const W = K.getSubShapes(env.face, 'wire'), out = K.outerWire(env.face), holes = W.filter(w => !K.isSame(w, out)), grow = (w, e) => { if (!e) return w; const A = K.getSurfaceArea(K.makeFace(w)); for (const j of [2, 0]) for (const s of [e, -e]) { try { const o = K.offsetWire2D(w, s, j), q = K.isWire(o) ? o : K.getSubShapes(o, 'wire')[0]; if (q == null) continue; const B = K.getSurfaceArea(K.makeFace(q)); if (B > 1e-9 && (e > 0 ? B > A : B < A)) return q; } catch (x) { } } throw new Error('This outline cannot be offset by that much'); };
    let o = grow(out, d), F; if (thin > 0) { const side = p.thinSide || 'in', a = side === 'in' ? o : grow(out, d + (side === 'mid' ? thin / 2 : thin)), b = side === 'out' ? o : grow(out, d - (side === 'mid' ? thin / 2 : thin)); F = K.addHolesInFace(K.makeFace(a), [b]); }
    else { F = K.makeFace(o); if (f.sk.fh !== 'fill' && holes.length) F = K.addHolesInFace(F, holes.map(w => grow(w, -d))); }
    return [F];
  }
  // walls: round closed outlines, and along open lines. Those that cross become one
  walls(loops, t, side, at) { const K = this.K, F = loops.map(l => l.wall ? K.makeFace(this.wire(l, at)) : this.ring(l, t, side, 0, at)); if (F.length < 2 || !loops.some(l => l.wall)) return F; return K.getSubShapes(K.unifySameDomain(K.fuseAll(F)), 'face'); }
  ring(loop, t, side, z, at) { // outline with a wall of thickness t
    const K = this.K, w = this.wire(loop, at || ((x, y) => v3(x, y, z))), area = q => Math.abs(K.getSurfaceArea(K.makeFace(q))), A = area(w);
    const off = (d, big) => { for (const s of [d, -d]) { let o; try { o = K.offsetWire2D(w, s); } catch (e) { continue; } const q = K.isWire(o) ? o : K.getSubShapes(o, 'wire')[0]; if (q == null) continue; const B = area(q); if (big ? B > A : B < A && B > 1e-9) return q; } throw new Error('Wall is too thick for this outline'); };
    const o = side === 'in' ? w : off(side === 'mid' ? t / 2 : t, true), i = side === 'out' ? w : off(side === 'mid' ? t / 2 : t, false); return K.addHolesInFace(K.makeFace(o), [i]);
  }
  turned(pts) { return this.K.revolve(this.faces([polyLoop(pts)], (x, y) => v3(x, 0, y))[0], { point: O, direction: ZD }, TAU); }
  // build each outline as its own solid, then cut the inner ones out
  // faces of a thread groove lie exactly on the cylinder it cuts, so the faster shifted-face boolean applies
  shift(a, g) { const K = this.K; try { const r = K.booleanOp(1, [a], [g], { glue: 1 }).result; if (K.isValid(r) && this.solids(r).length === 1 && K.getVolume(r) < K.getVolume(a) * 0.999) return r; } catch (e) { if (/memory/i.test(e.message)) throw e; } return K.cut(a, g); }
  stack(loops, make) {
    const g = this.nest(loops); if (!g) throw new Error('Outlines in this sketch cross each other'); const K = this.K;
    return g.flatMap(q => { const o = make(q.outer); return q.holes.length ? this.solids(K.cutAll(o, q.holes.map(make))) : [o]; });
  }
  // sizes at heights between, as a smooth line through them: [[height 0..1, size]]
  profile(p, tp, ev) {
    if (blank(p.prof)) return null; const Q = [[0, 1]]; for (const s of String(p.prof).split(';').map(s => s.trim()).filter(Boolean)) { const v = s.split(',').map(x => ev(x.trim(), 'Sizes on the way up')); if (v.length !== 2 || !(v[0] > 0 && v[0] < 100)) throw new Error('Sizes on the way up are written height %, size %; height %, size %. Heights lie between 0 and 100'); if (!(v[1] > 0)) throw new Error('A size on the way up must be above 0'); Q.push([v[0] / 100, v[1] / 100]); } Q.push([1, tp]); Q.sort((a, b) => a[0] - b[0]); for (let i = 1; i < Q.length; i++) if (Q[i][0] - Q[i - 1][0] < 1e-6) throw new Error('Two sizes on the way up are at the same height');
    const n = Q.length - 1, H = Q.slice(1).map((q, i) => q[0] - Q[i][0]), D = Q.slice(1).map((q, i) => (q[1] - Q[i][1]) / H[i]), a = new Array(n + 1).fill(0), c = [...a], d = [...a]; for (let i = 1; i < n; i++) { const m = 2 * (H[i - 1] + H[i]) - H[i - 1] * (c[i - 1] || 0); c[i] = H[i] / m; d[i] = (6 * (D[i] - D[i - 1]) - H[i - 1] * d[i - 1]) / m; } for (let i = n - 1; i > 0; i--) a[i] = d[i] - c[i] * a[i + 1];
    const f = t => { let i = 0; while (i < n - 1 && t > Q[i + 1][0]) i++; const h = H[i], u = (Q[i + 1][0] - t) / h, v = (t - Q[i][0]) / h; return u * Q[i][1] + v * Q[i + 1][1] + ((u ** 3 - u) * a[i] + (v ** 3 - v) * a[i + 1]) * h * h / 6; }; for (let i = 0; i <= 100; i++) if (!(f(i / 100) > 0.01)) throw new Error('The outline shrinks to nothing between these sizes. Bring them closer together'); return f;
  }
  tapered(loop, h, z0, tp, tw, prof, k = 1) {
    if (prof) { const K = this.K, step = Math.min(15, 90 / Math.max(3, loop.segs?.length || 3)), n = Math.min(240, Math.max(tw ? 24 : 14, Math.ceil(Math.abs(tw) / step))), w = []; for (let i = 0; i <= n; i++) { const t = i / n, s = prof(t) * k, a = tw * RAD * t, c = Math.cos(a) * s, d = Math.sin(a) * s; w.push(this.wire(loop, (x, y) => v3(c * x - d * y, d * x + c * y, z0 + h * t))); } return K.loft(w, true, false); }
    const K = this.K, at = (s, a, z) => { const c = Math.cos(a) * s, d = Math.sin(a) * s; return (x, y) => v3(c * x - d * y, d * x + c * y, z); };
    if (!tw) { if (tp > 1e-6) return K.loft([this.wire(loop, at(1, 0, z0)), this.wire(loop, at(tp, 0, z0 + h))], true, true); return K.loftWithVertices([this.wire(loop, at(1, 0, z0))], true, true, 0, K.makeVertex(0, 0, z0 + h)); }
    const step = Math.min(15, 90 / Math.max(3, loop.segs?.length || 3)), n = Math.min(240, Math.max(4, Math.ceil(Math.abs(tw) / step))); const w = [];
    for (let i = 0; i <= n; i++) { const t = i / n; w.push(this.wire(loop, at(Math.max(1e-3, 1 + (tp - 1) * t), tw * RAD * t, z0 + h * t))); }
    return K.loft(w, true, false);
  }
  frame(o, t, x) { const Z = norm(t); let X = sub(x, mul(Z, dot(x, Z))); X = norm(len(X) > 1e-6 ? X : cross(Math.abs(Z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], Z)); const Y = cross(Z, X); return (a, b) => v3(...add(o, add(mul(X, a), mul(Y, b)))); }
  // ---- welded frame: one straight piece per leg, mitred at corners, shaped to fit where it lands on another piece
  frameRuns(p, ev, w, h) {
    const P = (x, l) => { const v = ev(p[x], l); if (!(v > 0)) throw new Error(`${l} must be above 0`); return v; };
    if (p.kind === 'points') return String(p.pts || '').split('|').map(s => s.trim()).filter(Boolean).map(r => r.split(';').map(s => s.trim()).filter(Boolean).map(s => { const q = s.split(',').map(t => ev(t.trim(), 'Path')); if (q.length !== 3) throw new Error('Points are written x, y, z; separated by ;'); return q; }));
    const W = P('fw', 'Width') - w, D = P('fd', 'Depth') - w; if (!(W > 0 && D > 0)) throw new Error('The frame is smaller than its own tube'); const ring = z => [[-W / 2, -D / 2, z], [W / 2, -D / 2, z], [W / 2, D / 2, z], [-W / 2, D / 2, z], [-W / 2, -D / 2, z]];
    if (p.kind === 'rect') return [ring(h / 2)];
    const H = P('fh', 'Height'); if (H <= (p.kind === 'box' ? 2 : 1) * h) throw new Error('The frame is lower than its own tube'); const top = H - h / 2, low = p.kind === 'box' ? h / 2 : 0;
    return [ring(top), ...(p.kind === 'box' ? [ring(low)] : []), ...ring(0).slice(0, 4).map(q => [[q[0], q[1], low], [q[0], q[1], top]])];
  }
  frameSection(p, ev) {
    const P = (x, l) => { const v = ev(p[x], l); if (!(v > 0)) throw new Error(`${l} must be above 0`); return v; }, k = p.prof, w = P('w', k === 'pipe' || k === 'round' ? 'Outside Ø' : 'Width'), round = k === 'pipe' || k === 'round', h = round || k === 'square' ? w : P('h', 'Height'), solid = k === 'round' || k === 'flat', t = solid ? 0 : P('t', 'Wall'), r = !round && (k === 'square' || k === 'rect') ? ev(p.r || 0, 'Corner radius') : 0;
    if (!solid && 2 * t >= Math.min(w, h)) throw new Error('The wall is too thick for this section'); if (r < 0 || 2 * r >= Math.min(w, h)) throw new Error('Corner radius too large');
    const R = (a, c, q = 0) => polyLoop([[-a, -c, q], [a, -c, q], [a, c, q], [-a, c, q]]), x = w / 2, y = h / 2, pl = L => polyLoop(L.map(q => [...q, 0]));
    const loops = k === 'pipe' ? [circleLoop(0, 0, x), circleLoop(0, 0, x - t)] : k === 'round' ? [circleLoop(0, 0, x)] : k === 'flat' ? [R(x, y)] : k === 'angle' ? [pl([[-x, -y], [x, -y], [x, -y + t], [-x + t, -y + t], [-x + t, y], [-x, y]])] : k === 'channel' ? [pl([[-x, -y], [x, -y], [x, -y + t], [-x + t, -y + t], [-x + t, y - t], [x, y - t], [x, y], [-x, y]])] : [R(x, y, r), R(x - t, y - t, Math.max(0, r - t))];
    return { loops, hull: round ? [circleLoop(0, 0, x)] : [R(x, y, r)], w, h, t, r };
  }
  weldFrame(f, ev, env) {
    const K = this.K, p = f.p, S = this.frameSection(p, ev), turn = ev(p.rot || 0, 'Turn') * RAD, runs = this.frameRuns(p, ev, S.w, S.h), M = [], reach = Math.hypot(S.w, S.h);
    if (!runs.length) throw new Error('A frame needs at least 2 points');
    const spin = (v, a, c, s) => add(add(mul(v, c), mul(cross(a, v), s)), mul(a, dot(a, v) * (1 - c)));
    runs.forEach((R, run) => {
      if (R.length < 2) throw new Error('Each run needs at least 2 points'); const n = R.length - 1, closed = n > 2 && len(sub(R[0], R[n])) < 1e-6, d = [];
      for (let i = 0; i < n; i++) { const v = sub(R[i + 1], R[i]); if (len(v) < 1e-6) throw new Error('Two points in a row are on top of each other'); d.push(norm(v)); }
      let X, Y; const Z = d[0]; if (Math.abs(Z[2]) < 0.9) { X = norm(cross([0, 0, 1], Z)); Y = cross(Z, X); } else { const o = d.find(v => len(cross(v, Z)) > 1e-3); X = o ? norm(cross(o, Z)) : [1, 0, 0]; X = norm(sub(X, mul(Z, dot(X, Z)))); Y = cross(Z, X); }
      const c = Math.cos(turn), s = Math.sin(turn); [X, Y] = [add(mul(X, c), mul(Y, s)), add(mul(X, -s), mul(Y, c))]; const X0 = X;
      const joint = (i, j) => { const q = dot(d[i], d[j]); if (q < -0.985) throw new Error('A corner folds back too sharply to mitre'); return { n: norm(add(d[i], d[j])), turn: Math.acos(Math.max(-1, Math.min(1, q))) }; };
      for (let i = 0; i < n; i++) {
        if (i) { const a = cross(d[i - 1], d[i]), l = len(a); if (l > 1e-9) { const A = mul(a, 1 / l), cs = dot(d[i - 1], d[i]); X = spin(X, A, cs, l); Y = spin(Y, A, cs, l); } }
        M.push({ run, i, a: R[i], b: R[i + 1], d: d[i], X, Y, ja: i ? joint(i - 1, i) : closed ? joint(n - 1, 0) : null, jb: i < n - 1 ? joint(i, i + 1) : closed ? joint(n - 1, 0) : null });
      }
      if (closed) { const a = cross(d[n - 1], d[0]), l = len(a), x = l > 1e-9 ? spin(X, mul(a, 1 / l), dot(d[n - 1], d[0]), l) : X; if (S.w !== S.h || !['pipe', 'round'].includes(p.prof)) { const q = Math.abs(dot(x, X0)); if (q < 0.9999 && !(['square'].includes(p.prof) && q < 1e-4)) throw new Error('This loop is twisted, so the section does not line up where it closes. Leave it open there'); } }
    });
    if (M.length > 80) throw new Error('More than 80 pieces in one frame: split it into two');
    const ext = j => j ? reach * Math.tan(j.turn / 2) + (j.turn > 1e-6 ? 1e-3 * reach : 0) : 0;
    const make = (m, loops) => { const e0 = ext(m.ja), e1 = ext(m.jb), L = len(sub(m.b, m.a)), o = sub(m.a, mul(m.d, e0)), at = (x, y) => v3(...add(o, add(mul(m.X, x), mul(m.Y, y)))), v = mul(m.d, L + e0 + e1); let q = this.one(this.faces(loops, at).map(s => K.extrude(s, ...v)));
      const far = 4 * (L + e0 + e1 + reach), trim = (pt, nn) => { const F = this.frame(add(pt, [0, 0, 0]), nn, m.X), box = K.extrude(this.one(this.faces([polyLoop([[-far, -far, 0], [far, -far, 0], [far, far, 0], [-far, far, 0]])], F)), ...mul(nn, far)); q = K.cut(q, box); };
      if (m.ja && m.ja.turn > 1e-6) trim(m.a, mul(m.ja.n, -1)); if (m.jb && m.jb.turn > 1e-6) trim(m.b, m.jb.n); return q; };
    const hull = []; const hullOf = i => hull[i] ??= make(M[i], S.hull), onto = (pt, m) => { const L = len(sub(m.b, m.a)), t = dot(sub(pt, m.a), m.d); return t > -1e-6 && t < L + 1e-6 && len(sub(pt, add(m.a, mul(m.d, t)))) < 1e-4 * reach + 1e-7 ? { end: t < 1e-6 ? 'a' : t > L - 1e-6 ? 'b' : null } : null; };
    const list = [], cuts = [];
    M.forEach((m, i) => {
      let s = make(m, S.loops); const fit = { a: false, b: false };
      for (const e of ['a', 'b']) if (!m['j' + e]) M.forEach((o, j) => { if (j === i || o.run === m.run && Math.abs(o.i - m.i) < 2) return; const g = onto(m[e], o); if (!g || len(cross(o.d, m.d)) < 1e-3) return; if (g.end && !o['j' + g.end] && j > i) return; s = K.cut(s, hullOf(j)); fit[e] = true; });
      const P = this.solids(s).filter(q => this.bulk(q)); if (!P.length) throw new Error('One piece is shorter than the tube it runs into'); s = P.length > 1 ? P.reduce((a, q) => K.getVolume(q) > K.getVolume(a) ? q : a) : s;
      const I = [m.X, m.Y, m.d], B = K.getBoundingBox(K.transform(K.copy(s), I.flatMap(v => [...v, -dot(v, m.a)])), false), say = e => m['j' + e] && m['j' + e].turn > 1e-6 ? +(m['j' + e].turn / RAD / 2).toFixed(2) : fit[e] ? 'shaped' : 0;
      list.push(s); cuts.push({ len: B.zmax - B.zmin, ends: [say('a'), say('b')] });
    });
    const N = []; for (const c of cuts) { const e = [...c.ends].sort((a, q) => String(a).localeCompare(String(q))), k = N.find(q => Math.abs(q.len - c.len) < 1e-3 && q.ends.join() === e.join()); if (k) k.n++; else N.push({ n: 1, len: c.len, ends: e }); }
    env.cut = { prof: p.prof, w: S.w, h: S.h, t: S.t, L: N.sort((a, q) => q.len - a.len) }; return list;
  }
  // ---- a list of labels round a drum, one to each flat or evenly round a cylinder, or round a dial
  drumLabels(f, ev) {
    const K = this.K, p = f.p, P = (x, l) => { const v = ev(p[x], l); if (!(v > 0)) throw new Error(`${l} must be above 0`); return v; }, T = String(p.list || '').split(',').map(s => s.trim()); if (!T.some(Boolean)) throw new Error('Type the labels first, with commas between them');
    const kind = p.kind || 'flats', th = P('th', 'Letter height'), h = P('h', 'Depth'), D = P('d', 'Size'), n = String(p.n ?? '').trim() === '' ? T.length : Math.round(ev(p.n, 'Places')), cut = f.op === 'cut', dirn = p.dir === 'cw' ? -1 : 1, a0 = ev(p.a0 || 0, 'First label at') * RAD; if (!(n >= T.length)) throw new Error(`There are ${T.length} labels but only ${n} places`); if (kind === 'flats' && n < 3) throw new Error('A drum with flat sides needs at least 3 of them'); if (n > 200) throw new Error('At most 200 places');
    const L = T.map(t => t ? textLoops(t, th, 'center') : null), ys = L.filter(Boolean).flatMap(l => l.flatMap(q => q.poly.map(v => v[1]))), ym = (Math.min(...ys) + Math.max(...ys)) / 2, high = Math.max(...ys) - Math.min(...ys), side = p.lay === 'side', apo = D / 2, flat = kind === 'flats' ? 2 * apo * Math.tan(Math.PI / n) : Infinity, over = Math.min(0.3, h / 2), out = [];
    L.forEach((loops, i) => {
      if (!loops) return; const a = a0 + (kind === 'flats' ? Math.PI / 2 - Math.PI / n : 0) + dirn * i * TAU / n, c = Math.cos(a), s = Math.sin(a), xs = loops.flatMap(q => q.poly.map(v => v[0])), xm = (Math.min(...xs) + Math.max(...xs)) / 2, wide = Math.max(...xs) - Math.min(...xs); if ((side ? high : wide) > flat) throw new Error(`Label "${T[i]}" is wider than its side of the drum (${flat.toFixed(2)}). Use smaller letters${side ? '' : ' or lay them on their side'}`);
      if (kind === 'dial') { const X = p.lay === 'level' ? [1, 0, 0] : [s, -c, 0], Y = p.lay === 'level' ? [0, 1, 0] : [c, s, 0], z = cut ? over : -over; const F = this.faces(loops, (x, y) => v3(apo * c + X[0] * (x - xm) + Y[0] * (y - ym), apo * s + X[1] * (x - xm) + Y[1] * (y - ym), z)); out.push(...F.map(q => K.extrude(q, 0, 0, cut ? -h - over : h + over))); return; }
      const F = this.faces(loops, (x, y) => side ? v3(ym - y, x - xm, 0) : v3(x - xm, y - ym, 0)), M = [-s, 0, c, apo * c, c, 0, s, apo * s, 0, 1, 0, 0]; /* across: round the drum, up: along its axis, out: away from it */
      if (kind === 'round') out.push(...this.bent(F, null, { r: apo }, h, cut).map(q => K.transform(q, M))); else out.push(...F.map(q => K.transform(K.extrude(K.transform(q, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, cut ? over : -over]), 0, 0, cut ? -h - over : h + over), M)));
    });
    return out;
  }
  // ---- smooth surfaces, worked out here: the engine's own smooth loft can swing far outside its sections
  // slopes of a curve through points P at times t: curvature-continuous, held back where it would shoot past a point
  slopes(P, t, closed, hold) {
    const n = P.length, D = P[0].length, m = closed ? n : n - 1, h = Array.from({ length: m }, (_, i) => t[i + 1] - t[i]), out = P.map(() => Array(D).fill(0));
    for (let c = 0; c < D; c++) { const s = h.map((v, i) => (P[(i + 1) % n][c] - P[i][c]) / v); let x = s.map((v, i) => i ? (s[i - 1] + v) / 2 : v); if (!closed) x.push(s[m - 1]);
      if (n > 2) for (let k = 0; k < 200; k++) { let e = 0; for (let i = 0; i < n; i++) { const a = (i - 1 + n) % n, q = (i + 1) % n; let v; if (!closed && i === 0) v = (3 * s[0] - x[1]) / 2; else if (!closed && i === n - 1) v = (3 * s[m - 1] - x[n - 2]) / 2; else { const ha = h[closed ? a : i - 1], hb = h[i]; v = (3 * (hb * s[closed ? a : i - 1] + ha * s[i]) - hb * x[a] - ha * x[q]) / (2 * (ha + hb)); } e = Math.max(e, Math.abs(v - x[i])); x[i] = v; } if (e < 1e-10) break; }
      if (hold) for (let i = 0; i < n; i++) { const a = i ? s[i - 1] : s[0], q = i < m ? s[i] : s[m - 1]; x[i] = i && i < n - 1 && a * q <= 0 ? 0 : Math.sign(a || q) * Math.max(0, Math.min(Math.abs(x[i]) * (Math.sign(x[i]) === Math.sign(a || q) ? 1 : 0), 3 * Math.min(Math.abs(a), Math.abs(q)))); }
      for (let i = 0; i < n; i++) out[i][c] = x[i]; }
    return out;
  }
  // its control points for a cubic with double knots at every point
  poles(P, t, closed, hold) { const d = this.slopes(P, t, closed, hold), n = P.length, m = closed ? n : n - 1, L = [P[0]]; for (let i = 0; i < m; i++) { const k = (i + 1) % n, h = (t[i + 1] - t[i]) / 3; L.push(P[i].map((v, c) => v + d[i][c] * h), P[k].map((v, c) => v - d[k][c] * h)); } L.push(P[closed ? 0 : n - 1]); return L; }
  // points along a curve through P, evenly spaced
  evenly(P, N, closed) {
    const n = P.length, m = closed ? n : n - 1, t = [0]; for (let i = 0; i < m; i++) { const l = len(sub(P[(i + 1) % n], P[i])); if (l < 1e-7) throw new Error('Two points in a row are on top of each other'); t.push(t[i] + Math.sqrt(l)); }
    const d = this.slopes(P, t, closed, false), Q = [[...P[0]]], S = [0], K = 40; for (let i = 0; i < m; i++) { const a = P[i], e = P[(i + 1) % n], h = t[i + 1] - t[i], da = d[i], de = d[(i + 1) % n]; for (let k = 1; k <= K; k++) { const u = k / K, u2 = u * u, u3 = u2 * u; Q.push(a.map((v, c) => v * (2 * u3 - 3 * u2 + 1) + h * da[c] * (u3 - 2 * u2 + u) + e[c] * (3 * u2 - 2 * u3) + h * de[c] * (u3 - u2))); S.push(S[S.length - 1] + len(sub(Q[Q.length - 1], Q[Q.length - 2]))); } }
    const T = S[S.length - 1], out = []; for (let i = 0, k = 0; i < N; i++) { const w = T * i / (closed ? N : N - 1); while (k < S.length - 2 && S[k + 1] < w) k++; const f = Math.min(1, (w - S[k]) / (S[k + 1] - S[k] || 1)); out.push(add(Q[k], mul(sub(Q[k + 1], Q[k]), f))); } return out;
  }
  // faces through a net of points G[row][along]; a closed net comes as two halves so that it has no seam
  net(G, closed, hold, br) {
    const K = this.K, N = G[0].length, t = [0]; for (let j = 1; j < G.length; j++) { let l = 0; for (let i = 0; i < N; i++) l += len(sub(G[j][i], G[j - 1][i])); if (l / N < 1e-7) throw new Error('Two sections are on top of each other'); t.push(t[j - 1] + l / N); }
    if (br) { /* creases: each stretch between two of them is a face of its own */
      const C = Array.from({ length: N }, (_, i) => this.poles(G.map(r => r[i]), t, false, hold)), n = N / br, out = []; for (let k = 0; k < br; k++) { const R = C[0].map((_, r) => this.poles(Array.from({ length: n + 1 }, (_, i) => C[(k * n + i) % N][r]), Array.from({ length: n + 1 }, (_, i) => i), false, false)), H = br === 1 ? n / 2 : n, f = (a, z, Q) => K.nurbsSurface({ degreeU: 3, degreeV: 3, poles: Q.map(r => r.map(q => v3(...q))), knotsU: t, multiplicitiesU: t.map((_, i) => i && i < t.length - 1 ? 2 : 4), knotsV: Array.from({ length: z - a + 1 }, (_, i) => a + i), multiplicitiesV: Array.from({ length: z - a + 1 }, (_, i) => i && i < z - a ? 2 : 4) }); if (H === n) out.push(f(0, n, R)); else { const k2 = 2 * H; out.push(f(0, H, R.map(r => [...r.slice(0, k2 + 1), mul(add(r[k2], r[k2 + 1]), 0.5)])), f(H, n, R.map(r => [mul(add(r[k2], r[k2 + 1]), 0.5), ...r.slice(k2 + 1)]))); } } return out;
    }
    const cols = Array.from({ length: N }, (_, i) => this.poles(G.map(r => r[i]), t, false, hold)), u = Array.from({ length: N + 1 }, (_, i) => i), rows = cols[0].map((_, r) => this.poles(cols.map(c => c[r]), u, closed, false));
    const face = (a, b, R) => K.nurbsSurface({ degreeU: 3, degreeV: 3, poles: R.map(r => r.map(q => v3(...q))), knotsU: t, multiplicitiesU: t.map((_, i) => i && i < t.length - 1 ? 2 : 4), knotsV: u.slice(a, b + 1), multiplicitiesV: u.slice(a, b + 1).map((_, i) => i && i < b - a ? 2 : 4) });
    if (!closed) return [face(0, N - 1, rows)]; const H = N / 2, k = 2 * H; /* where the halves meet the net has a point, midway between its two control points */
    return [face(0, H, rows.map(r => [...r.slice(0, k + 1), mul(add(r[k], r[k + 1]), 0.5)])), face(H, N, rows.map(r => [mul(add(r[k], r[k + 1]), 0.5), ...r.slice(k + 1)]))];
  }
  // a solid that flows through cross-sections: grips, bottles, a computer mouse, a car body
  smooth(f, ev) {
    const K = this.K, p = f.p, e = { oval: 2, soft: 2.8, square: 5 }[p.round] || 2, bot = ev(p.bot || 0, 'Rounded start'), top = ev(p.top || 0, 'Rounded end'), wall = ev(p.wall || 0, 'Wall'); let br = 0, N = p.round === 'square' || p.kind && p.kind !== 'sizes' ? 48 : 32, G;
    if (wall < 0) throw new Error('Wall cannot be below 0');
    if (bot < 0 || top < 0) throw new Error('A rounded end cannot be below 0');
    if ((p.kind || 'sizes') === 'sizes') {
      const S = String(p.secs || '').split(';').map(s => s.trim()).filter(Boolean).map(s => { const q = s.split(',').map(t => ev(t.trim(), 'Section')); if (q.length < 3 || q.length > 5) throw new Error('A section is written height, width, depth. Two more numbers move it sideways: x, y'); if (!(q[1] > 0 && q[2] > 0)) throw new Error('Width and depth of a section must be above 0'); return [q[0], q[1], q[2], q[3] || 0, q[4] || 0]; });
      if (S.length < 2) throw new Error('A smooth body needs at least 2 sections'); if (S.length > 40) throw new Error('At most 40 sections'); if (S.some((q, i) => i && !(q[0] > S[i - 1][0] + 1e-6))) throw new Error('Each section must be higher than the one before');
      const pw = v => Math.sign(v) * Math.pow(Math.abs(v), 2 / e); G = S.map(([z, w, d, x, y]) => Array.from({ length: N }, (_, i) => { const a = i * 2 * Math.PI / N; return [x + w / 2 * pw(Math.cos(a)), y + d / 2 * pw(Math.sin(a)), z]; }));
    } else {
      const R = String(p.outs || '').split('|').map(s => s.trim()).filter(Boolean).map(r => r.split(';').map(s => s.trim()).filter(Boolean).map(s => { const w = s.split(',').map(x => x.trim()), sharp = w.length === 4 && w[3] === 's', q = (sharp ? w.slice(0, 3) : w).map(x => ev(x, 'Outline')); if (q.length !== 3) throw new Error('Points are written x, y, z; separated by ;  Outlines are separated by |  An s after the z makes a point sharp'); if (sharp) q.sharp = true; return q; }));
      if (R.length < 2) throw new Error('A smooth body needs at least 2 outlines'); if (R.length > 40) throw new Error('At most 40 outlines');
      G = R.map(r => { let q = r; if (p.kind === 'half') { if (r.some(v => v[1] < -1e-6)) throw new Error('Half outlines stay on one side: every y must be 0 or more'); q = [...r, ...r.filter(v => v[1] > 1e-6).reverse().map(v => { const m = [v[0], -v[1], v[2]]; if (v.sharp) m.sharp = true; return m; })]; } if (q.length < 4) throw new Error('Each outline needs at least 4 points, or 3 for a half'); return q; });
      const cr = G.map(q => q.filter(v => v.sharp).length); if (cr.some(c => c !== cr[0])) throw new Error('Every outline needs the same number of sharp points'); br = cr[0]; if (br && wall) throw new Error('A body with sharp lines cannot be made hollow here yet. Set the wall to 0'); if (br > 24) throw new Error('At most 24 sharp lines');
      if (!br) G = G.map(q => this.evenly(q, N, true)); else { const n = Math.max(6, 2 * Math.round(24 / br)); N = n * br; G = G.map(q => { const s = q.findIndex(v => v.sharp), Q = [...q.slice(s), ...q.slice(0, s)], I = Q.map((v, i) => v.sharp ? i : -1).filter(i => i >= 0); return I.flatMap((a, j) => { const S = j < I.length - 1 ? Q.slice(a, I[j + 1] + 1) : [...Q.slice(a), Q[0]]; return this.evenly(S.map(v => [...v]), n + 1, false).slice(0, n); }); }); }
    }
    const dome = (R, Q, h) => { const c = mul(R.reduce(add), 1 / N), o = mul(Q.reduce(add), 1 / N); let n = [0, 0, 0]; R.forEach((q, i) => { n = add(n, cross(sub(q, c), sub(R[(i + 1) % N], c))); }); n = norm(n); if (dot(n, sub(c, o)) < 0) n = mul(n, -1); const E = 84 * RAD; return [14, 28, 42, 55, 67, 77, 84].map(g => R.map(q => add(add(c, mul(sub(q, c), Math.cos(g * RAD))), mul(n, h * Math.sin(g * RAD) / Math.sin(E))))); };
    const L = [...(bot ? dome(G[0], G[1], bot).reverse() : []), ...G, ...(top ? dome(G[G.length - 1], G[G.length - 2], top) : [])];
    const bad = 'No smooth body goes through these sections. Make the change from one to the next smaller, or add one in between', body = this.closeNet(L, bad, br); if (!wall) return this.solids(body);
    // hollow: the same body again, moved in along the surface by the wall, and taken out
    const thin = 'The wall is too thick for this shape. Try a thinner one', t = [0]; for (let j = 1; j < L.length; j++) t.push(t[j - 1] + L[j].reduce((s, q, i) => s + len(sub(q, L[j - 1][i])), 0) / N);
    const col = Array.from({ length: N }, (_, i) => { const P = L.map(r => r[i]); return { P, d: this.slopes(P, t, false, true) }; }), a0 = bot ? 7 : 0, a1 = a0 + G.length - 1, R = [], D = [];
    for (let j = a0; j <= a1; j++) for (let k = 0; k < (j < a1 ? 4 : 1); k++) { const u = k / 4, h = j < a1 ? t[j + 1] - t[j] : 1, u2 = u * u, u3 = u2 * u, q = [], d = []; for (const { P, d: S } of col) { const A = P[j], B = P[Math.min(j + 1, a1)], x = S[j], y = S[Math.min(j + 1, a1)]; q.push(A.map((v, c) => k ? v * (2 * u3 - 3 * u2 + 1) + h * x[c] * (u3 - 2 * u2 + u) + B[c] * (3 * u2 - 2 * u3) + h * y[c] * (u3 - u2) : v)); d.push(A.map((v, c) => k ? (v * (6 * u2 - 6 * u) + h * x[c] * (3 * u2 - 4 * u + 1) + B[c] * (6 * u - 6 * u2) + h * y[c] * (3 * u2 - 2 * u)) / h : x[c])); } R.push(q); D.push(d); }
    const mid = r => mul(r.reduce(add), 1 / N), side = (r, o) => { const c = mid(r); let n = [0, 0, 0]; r.forEach((q, i) => { n = add(n, cross(sub(q, c), sub(r[(i + 1) % N], c))); }); n = norm(n); return { c, n: dot(n, sub(c, mid(o))) < 0 ? mul(n, -1) : n }; }, E0 = side(R[0], R[1]), E1 = side(R[R.length - 1], R[R.length - 2]);
    const I = R.map((r, j) => { const c = mid(r); return r.map((q, i) => { let n = norm(cross(sub(r[(i + 1) % N], r[(i - 1 + N) % N]), D[j][i])); if (dot(n, sub(q, c)) < 0) n = mul(n, -1); return sub(q, mul(n, wall)); }); }), onto = (r, E, k) => r.map(q => add(q, mul(E.n, k - dot(sub(q, E.c), E.n))));
    const open = p.open || 'none', cuts = [], end = (E, h, isOpen, ring) => { if (isOpen) return [onto(ring, E, 2 * wall)]; if (h > wall * 1.5) return dome(onto(ring, E, 0), ring.map(q => sub(q, mul(E.n, 1))), h - wall); cuts.push([E, (h || 0) - wall]); return [onto(ring, E, 2 * wall + (h || 0))]; };
    const A = end(E0, bot, open === 'bottom' || open === 'both', I[0]), Z = end(E1, top, open === 'top' || open === 'both', I[I.length - 1]); /* rows that the move pushed past an end are dropped */ const M = I.filter((r, j) => (j === 0 || r.every(q => dot(sub(q, E0.c), E0.n) < 0.2 * wall)) && (j === I.length - 1 || r.every(q => dot(sub(q, E1.c), E1.n) < 0.2 * wall)));
    if (bot > wall * 1.5 && open !== 'bottom' && open !== 'both') M[0] = onto(M[0], E0, 0); if (top > wall * 1.5 && open !== 'top' && open !== 'both') M[M.length - 1] = onto(M[M.length - 1], E1, 0);
    let inner = this.closeNet([...A.reverse(), ...M, ...Z], thin); const far = 4 * (t[t.length - 1] + Math.max(...G.flat().map(q => len(sub(q, E0.c)))));
    for (const [E, k] of cuts) { const X = norm(Math.abs(E.n[2]) < 0.9 ? cross([0, 0, 1], E.n) : cross([0, 1, 0], E.n)), F = this.frame(add(E.c, mul(E.n, k)), E.n, X); inner = K.cut(inner, K.extrude(this.one(this.faces([polyLoop([[-far, -far, 0], [far, -far, 0], [far, far, 0], [-far, far, 0]])], F)), ...mul(E.n, far))); }
    const V = K.getVolume(body), W = K.getVolume(inner), out = K.cut(body, inner); if (!(W > 0 && W < V && K.isValid(out) && Math.abs(K.getVolume(out) - (V - W)) < 0.25 * V && K.getVolume(out) > 0.2 * wall * (K.getSurfaceArea(body) / 2))) throw new Error(thin); return this.solids(out);
  }
  // rows of points closed into a solid, with a flat face on the first and the last
  closeNet(L, bad, br) {
    const K = this.K, N = L[0].length; let s = null;
    try {
      const F = this.net(L, true, true, br), E = F.flatMap(q => K.getSubShapes(q, 'edge')), cap = R => K.makeFace(K.makeWire(E.filter(g => { const w = K.curveParameters(g), [a, b] = Array.isArray(w) ? w : [w.first, w.last]; return [0, 0.37, 0.71, 1].every(x => { const q = K.curvePointAtParam(g, a + (b - a) * x), v = [q.x, q.y, q.z]; return R.some((r, i) => { const d = sub(R[(i + 1) % N], r), l = dot(d, d), t = Math.max(0, Math.min(1, dot(sub(v, r), d) / l)); return len(sub(v, add(r, mul(d, t)))) < 0.2 * Math.sqrt(l); }); }); })));
      s = K.sewAndSolidify([...F, cap(L[0]), cap(L[L.length - 1])], 1e-4); if (K.getVolume(s) < 0) s = K.reverseShape(s);
    } catch (x) { if (/memory/i.test(x.message)) throw x; s = null; }
    if (s == null || !K.isValid(s) || !this.solids(s).length) throw new Error(bad); return s;
  }
  // a smooth sheet through rows of points, given a thickness
  curved(f, ev) {
    const K = this.K, p = f.p, t = ev(p.t, 'Thickness'); if (!(Math.abs(t) > 1e-9)) throw new Error('Thickness must not be 0');
    const R = String(p.rows || '').split('|').map(s => s.trim()).filter(Boolean).map(r => r.split(';').map(s => s.trim()).filter(Boolean).map(s => { const q = s.split(',').map(x => ev(x.trim(), 'Curve')); if (q.length !== 3) throw new Error('Points are written x, y, z; separated by ;  Curves are separated by |'); return q; }));
    if (R.length < 2 || R.some(r => r.length < 2)) throw new Error('A curved sheet needs at least 2 curves with at least 2 points each');
    if (p.how !== 'straight') { const n = R[0].length === 2 && R.every(r => r.length === 2) ? 2 : 24; let F; try { F = this.net(R.map(r => this.evenly(r, n, false).reverse()), false, true); } catch (e) { if (/memory|top of/i.test(e.message)) throw e; throw new Error('No smooth sheet goes through these curves. Give them all in the same direction'); } return this.sheetSolid(F, t, 'The sheet is too thick for how tightly it curves. Try a thinner one'); }
    const W = R.map(r => { r.forEach((q, i) => { if (i && len(sub(q, r[i - 1])) < 1e-6) throw new Error('Two points in a row are on top of each other'); }); return K.makeWire([r.length === 2 ? K.makeLineEdge(v3(...r[0]), v3(...r[1])) : K.interpolatePoints(r.map(q => v3(...q)), false)]); });
    let s; try { s = K.loft(W, false, p.how === 'straight'); } catch (e) { if (/memory/i.test(e.message)) throw e; throw new Error('No smooth sheet goes through these curves. Give them all in the same direction'); }
    return this.sheetSolid([s], t, 'The sheet is too thick for how tightly it curves. Try a thinner one');
  }
  sheetSolid(F, t, bad) {
    const K = this.K, out = []; for (const s of F) { let q = null; const area = K.getSurfaceArea(s); for (const tol of [1e-6, 1e-4, 1e-3]) { try { const g = K.thicken(s, t, tol), v = Math.abs(K.getVolume(g)); if (K.isValid(g) && this.solids(g).length && v > 0.3 * area * Math.abs(t) && v < 3 * area * Math.abs(t)) { q = g; break; } } catch (e) { if (/memory/i.test(e.message)) throw e; } } if (q == null) throw new Error(bad); out.push(...this.solids(q).map(g => K.getVolume(g) < 0 ? K.healSolid(g, 1e-6) : g)); } return out;
  }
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
    const K = this.K, p = f.p, size = p.size || 'M6', t = size === 'custom' ? null : threadOf(size); if (size !== 'custom' && !t) throw new Error('Unknown thread size'); if (t && ['npt', 'rc'].includes(t.fam)) throw new Error('Tapered pipe threads are made with the Hole tool');
    const D = t ? t.D * ku : ev(p.d, 'Major Ø'), P = !t || !blank(p.pitch) ? ev(p.pitch, 'Pitch') : t.P * ku, L = ev(p.len, 'Length');
    if (!(D > 0 && P > 0 && L > 0)) throw new Error('Size, pitch and length must be above 0'); if (P > D / 3) throw new Error('Pitch is too coarse for this diameter'); if (L / P > 120) throw new Error('This thread has more than 120 turns; shorten it');
    // [depth, half the groove's width at the outside, and at the root], all in pitches. BSP crests and roots are drawn flat, not rounded
    const [hP, wO, wR] = p.form === 'trap' ? [0.3, 0.4, 0.1] : t?.fam === 'g' ? [0.640327, 5 / 12, 1 / 12] : t?.fam === 'acme' ? [0.5, 0.31465, 0.18535] : t?.fam === 'tr' ? [0.5, 0.317, 0.183] : [5 / 8 * 0.8660254, 7 / 16, 1 / 8];
    const cut = f.op === 'cut', rM = D / 2 + (cut ? (blank(p.clr) ? 0.15 * ku : ev(p.clr)) : 0), H = hP * P, rm = rM - H; this.thr = { rm, rM, L, cut };
    if (p.simple) { const c = Math.min(rM - rm, L / 2.5); return [cut ? this.cyl(rm, L + 0.02 * ku, -0.01 * ku) : p.chamfer === false ? this.cyl(rM, L) : this.turned([[0, 0], [rM - c, 0], [rM, c], ...(p.chamfer === 'start' ? [[rM, L]] : [[rM, L - c], [rM - c, L]]), [0, L]])]; }
    // Built as short identical lengths stacked on shared flat ends: much faster than cutting one long helix.
    const seg = l => this.shift(this.cyl(rM, l), K.threadGroove(O, ZD, { pitch: P, length: l, coverRadius: rM, rootRadius: rm, coverHalfWidth: wO * P, rootHalfWidth: wR * P }));
    const m = 4 * P, n = Math.max(0, Math.ceil(L / m - 1e-9) - 1); let rest = L - n * m, full = n, extra = 0; if (n && rest < P) { full = n - 1; extra = rest + m; rest = extra; }
    const one = s => { const q = this.solids(s); if (q.length !== 1) throw new Error('Thread could not be built at this size'); return q[0]; };
    const mid = full ? one(seg(m)) : null, last = one(seg(rest)), top = L - rest; let parts = Array.from({ length: full }, (_, i) => i ? K.translate(mid, 0, 0, i * m) : mid); parts.push(top ? K.translate(last, 0, 0, top) : last);
    if (!cut && p.chamfer !== false) { // 45° lead at both ends
      const c = Math.min(rM - rm, L / 2.5), e = P, ring = q => this.turned(q), lo = ring([[rM - c, 0], [rM + e, c + e], [rM + e, -e], [rM - c, -e]]), hi = ring([[rM - c, L], [rM - c, L + e], [rM + e, L + e], [rM + e, L - c - e]]), z = parts.length - 1;
      parts[0] = one(K.cut(parts[0], lo)); if (p.chamfer !== 'start') parts[z] = one(K.cut(parts[z], hi));
    }
    let out = parts[0]; if (parts.length > 1) { let ok = false; try { out = K.booleanOp(0, [parts[0]], parts.slice(1), { glue: 2 }).result; ok = this.solids(out).length === 1 && K.isValid(out); } catch (e) { if (/memory/i.test(e.message)) throw e; } if (!ok) out = K.fuseAll(parts); }
    out = [one(out)];
    return p.hand === 'left' ? out.map(s => K.mirror(s, O, v3(1, 0, 0))) : out;
  }

  // a thread cut on a shaft, or in a hole, that is already there: that length of the shaft is swapped for a threaded one
  threadOn(f, body, ev, env) {
    const K = this.K, p = f.p, { list, bb } = this.faceList(body, env), r = this.match(list, [p.tf], bb, Math.max(0.5, 0.02 * len(sub(bb.max, bb.min)))); if (r.lost.length) throw new Error('The shaft or hole picked for this thread no longer matches the model after a change. Pick it again'); (env.more ||= {}).tf = r.refs[0];
    const R = this.roundOf(body, r.hit[0]); if (!R) throw new Error('Pick a round shaft or hole'); const [t0, t1] = this.spanOf(body, r.hit[0], R), L0 = t1 - t0, L = blank(p.len) ? L0 : ev(p.len, 'Length'); if (L > L0 + 1e-6) throw new Error(`The thread is longer than the ${p.tin ? 'hole' : 'shaft'}, which is ${+L0.toFixed(3)} long`);
    const t = p.size === 'custom' ? null : threadOf(p.size || 'M6'), D = t ? t.D * env.ku : ev(p.d, 'Major Ø'), d = 2 * R.r; if (!p.tin && Math.abs(D - d) > 0.06 * d) throw new Error(`This shaft is Ø${+d.toFixed(3)}, so it cannot take a thread of Ø${+D.toFixed(3)}. Change the size or the shaft`); if (p.tin && !(D > d + 1e-6)) throw new Error(`This hole is Ø${+d.toFixed(3)}: a thread of Ø${+D.toFixed(3)} would not cut into it`);
    const Z = p.tflip ? mul(R.a, -1) : R.a, X = R.u, Y = cross(Z, X), o = add(R.c, mul(R.a, p.tflip ? t1 : t0)), M = env.M = [X[0], Y[0], Z[0], o[0], X[1], Y[1], Z[1], o[1], X[2], Y[2], Z[2], o[2]], all = Math.abs(L - L0) < 1e-6;
    const T = this.thread({ ...f, op: p.tin ? 'cut' : 'add', p: { ...p, len: String(L), chamfer: 'start' } }, ev, env.ku).map(s => K.transform(s, M)); if (p.tin) return { M, tool: { L: T, op: 'cut' }, body: this.tidy(K.cutAll(body, T)) };
    const e = Math.max(0.02 * env.ku, (D - d) / 2 + 0.01 * env.ku), gone = K.transform(this.turned([[0, 0], [R.r + e, 0], [R.r + e, L], [0, L]]), M), rest = K.cut(body, gone); return { M, tool: { L: T, op: 'add' }, body: this.solids(rest).length ? this.tidy(K.fuseAll([rest, ...T]), false) : T[0], all };
  }
  // how far a round face runs along its axis
  spanOf(body, g, R) { const K = this.K, f = K.getSubShapes(body, 'face')[g.i]; let a = Infinity, b = -Infinity; for (const e of K.getSubShapes(f, 'edge')) { const w = K.wireframe(e, { deflection: 0.05 }); for (let i = 0; i < w.points.length; i += 3) { const t = dot(sub([w.points[i], w.points[i + 1], w.points[i + 2]], R.c), R.a); a = Math.min(a, t); b = Math.max(b, t); } } return [a, b]; }

  // ----- mesh of a solid with exact edges -----
  // is a round wall of the drill left with less of its turn than the drill itself has?
  brokenOut(body, tools) {
    const K = this.K;
    try {
      if (tools.length > 40 || K.subShapeCount(body, 'face') > 600) return false;
      const walls = s => K.getSubShapes(s, 'face').flatMap(h => { const S = K.surfaceData(h); if (S.kind !== 'cylinder') return []; const B = K.uvBounds(h), p = V3a(S.location), a = V3a(S.axis), m = Math.hypot(...a); return [{ r: S.radius, p, a: a.map(v => v / m), w: B.uMax - B.uMin }]; });
      const near = (x, y) => { if (Math.abs(x.r - y.r) > 1e-5) return false; const d = x.p.map((v, i) => v - y.p[i]), t = d[0] * y.a[0] + d[1] * y.a[1] + d[2] * y.a[2]; return Math.abs(Math.abs(x.a[0] * y.a[0] + x.a[1] * y.a[1] + x.a[2] * y.a[2]) - 1) < 1e-7 && Math.hypot(...d.map((v, i) => v - t * y.a[i])) < 1e-5; };
      const W = walls(body); for (const s of tools) for (const t of walls(s)) { const M = W.filter(q => near(q, t)); if (M.length && Math.max(...M.map(q => q.w)) < t.w - 0.03) return true; }
    } catch (e) { if (/memory/i.test(e.message)) throw e; } return false;
  }
  analyse(shape, q) { const key = q.join(), old = this.K.seen.get(shape); if (old?.key === key) return old.A; const A = this.analyseNow(shape, q); const M = this.K.seen; if (M.size > 11) M.delete(M.keys().next().value); M.set(shape, { key, A }); return A; }
  analyseNow(shape, q) {
    const K = this.K, m = K.meshShape(shape, { linearDeflection: q[0], angularDeflection: q[1] }), wf = K.wireframe(shape, { source: 'triangulation' });
    const P = m.positions, N = m.normals, I = m.indices, map = new Map(), pos = [], id = new Uint32Array(P.length / 3);
    const key = (x, y, z) => Math.round(x * 2e4) + ',' + Math.round(y * 2e4) + ',' + Math.round(z * 2e4);
    for (let i = 0; i < id.length; i++) { const k = key(P[3 * i], P[3 * i + 1], P[3 * i + 2]); let v = map.get(k); if (v === undefined) { v = pos.length / 3; map.set(k, v); pos.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); } id[i] = v; }
    const tri = [], tf = [], src = [], G = m.faceGroups, GI = m.faceGroupsIndexed, fc = m.faceCount ?? G.length / 3;
    for (let g = 0; g < fc; g++) { const s = G[3 * g], n = G[3 * g + 1]; for (let t = 0; t < n / 3; t++) { const o = s + 3 * t; const a = id[I[o]], b = id[I[o + 1]], c = id[I[o + 2]]; if (a === b || b === c || a === c) continue; tri.push(a, b, c); tf.push(GI ? GI[g] : g); src.push(I[o], I[o + 1], I[o + 2]); } }
    const E = new Map(); for (let t = 0; t < tf.length; t++) for (let k = 0; k < 3; k++) { const a = tri[3 * t + k], b = tri[3 * t + (k + 1) % 3], kk = a < b ? a + '_' + b : b + '_' + a; const e = E.get(kk); e ? e.push(t) : E.set(kk, [t]); }
    const at = i => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]], nAt = (t, v) => { for (let k = 0; k < 3; k++) if (tri[3 * t + k] === v) { const s = src[3 * t + k]; let n = [N[3 * s], N[3 * s + 1], N[3 * s + 2]]; const [a, b, c] = [0, 1, 2].map(j => at(tri[3 * t + j])); if (dot(n, cross(sub(b, a), sub(c, a))) < 0) n = mul(n, -1); return norm(n); } return [0, 0, 1]; };
    const edges = [], eg = wf.edgeGroups, ei = wf.edgeGroupsIndexed, lines = [], soft = [], rh = [], rs = [];
    for (let g = 0; g < eg.length / 3; g++) {
      const s = eg[3 * g], n = eg[3 * g + 1], pts = []; for (let i = 0; i < n / 3; i++) pts.push([wf.points[s + 3 * i], wf.points[s + 3 * i + 1], wf.points[s + 3 * i + 2]]); if (pts.length < 2) continue;
      const j = Math.floor((pts.length - 1) / 2), va = map.get(key(...pts[j])), vb = map.get(key(...pts[j + 1])), T = E.get(va < vb ? va + '_' + vb : vb + '_' + va); if (!T || T.length < 2 || tf[T[0]] === tf[T[1]]) continue;
      const from = lines.length; for (let i = 1; i < pts.length; i++) lines.push(...pts[i - 1], ...pts[i]);
      const n1 = nAt(T[0], va), n2 = nAt(T[1], va), A = at(va), far = t => { for (let k = 0; k < 3; k++) { const v = tri[3 * t + k]; if (v !== va && v !== vb) return at(v); } return A; };
      let L = 0; for (let i = 1; i < pts.length; i++) L += len(sub(pts[i], pts[i - 1]));
      const chord = len(sub(pts[pts.length - 1], pts[0])), line = chord > 1e-9 && Math.abs(L - chord) < 1e-6 * Math.max(1, L);
      edges.push({ i: ei[g], f: [tf[T[0]], tf[T[1]]], pts, n1, n2, line, len: L, d: line ? norm(sub(pts[pts.length - 1], pts[0])) : null, mid: line ? mul(add(pts[0], pts[pts.length - 1]), 0.5) : mul(pts.reduce((s, p, i) => (i ? add(s, mul(add(p, pts[i - 1]), len(sub(p, pts[i - 1])) / 2)) : s), [0, 0, 0]), 1 / (L || 1)), smooth: dot(n1, n2) > 0.9994, convex: dot(n1, sub(far(T[1]), A)) < 0 }); if (edges[edges.length - 1].smooth) { rs.push(soft.length / 3, (pts.length - 1) * 2); for (const v of lines.splice(from)) soft.push(v); } else rh.push(from / 3, (pts.length - 1) * 2);
    }
    const sharp = lines.length / 3; for (const v of soft) lines.push(v); const er = Uint32Array.from([...rh, ...rs.map((v, i) => i % 2 ? v : v + sharp)]); // the lines of smooth joins come last, so they can be drawn faint or left out
    return { sharp, er, pos: new Float32Array(pos), tri: new Uint32Array(tri), tf, edges, lines: new Float32Array(lines), open: [...E.values()].some(t => t.length % 2) };
  }
  // match stored picks to today's edges. A pick is [x,y,z] when new, or {k, mid, dir, n, bb} once recognised, so it survives size changes.
  match(cands, picks, bb, tol) {
    const size = sub(bb.max, bb.min), refs = [], hit = [], lost = [];
    picks.forEach((q, qi) => {
      if (Array.isArray(q)) { let b = null, bd = Infinity; for (const c of cands) { const d = c.dist(q); if (d < bd) { bd = d; b = c; } } if (b && bd < tol) { hit.push(b); refs.push({ k: b.k, mid: b.mid, dir: b.dir, n: b.n, len: b.len, rad: b.rad, eb: b.eb, cv: b.cv, bb: [bb.min, bb.max] }); } else { lost.push(qi); refs.push(q); hit.push(null); } return; }
      const [m0, m1] = q.bb, still = len(sub(m0, bb.min)) + len(sub(m1, bb.max)) < 1e-6; let best = null, bs = Infinity, next = Infinity;
      // how far a coordinate is from where it would be if it stayed put, kept its distance to either end, or scaled with the part
      const off = (i, x, o) => { const w = m1[i] - m0[i] || 1; return Math.min(Math.abs(x - o), Math.abs(x - bb.min[i] - (o - m0[i])), Math.abs(bb.max[i] - x - (m1[i] - o)), Math.abs(x - (bb.min[i] + (o - m0[i]) / w * size[i]))); };
      for (const c of cands) {
        if (c.k !== q.k || (q.cv !== undefined && c.cv !== undefined && c.cv !== q.cv)) continue; if (q.dir && Math.abs(dot(c.dir, q.dir)) < 0.99) continue;
        const nm = q.n && c.n ? q.n.length === 1 || c.n.length === 1 ? 1 - dot(q.n[0], c.n[0]) : Math.min(...[[0, 1], [1, 0]].map(o => o.reduce((s, j, i) => s + (q.n[j] && c.n[i] ? 1 - dot(q.n[j], c.n[i]) : 0), 0))) : 0; if (nm > 0.3) continue;
        const curved = q.k === 'curve' && q.eb && c.eb; let s = nm + (q.len ? (curved ? 1e-6 : 1e-4) * Math.abs(c.len - q.len) : 0);
          for (let i = 0; i < 3; i++) { const E = q.eb && c.eb ? (off(i, c.eb[0][i], q.eb[0][i]) + off(i, c.eb[1][i], q.eb[1][i])) / 2 : 0; s += curved ? E : off(i, c.mid[i], q.mid[i]) + (q.k === 'flat' ? 0.5 : 0.01) * E; }
        s += 1e-7 * Math.min(100, len(sub(c.mid, q.mid))); // of two that fit equally well, the one that has not moved
        if (s < bs) { next = bs; bs = s; best = c; } else if (s < next) next = s;
      }
      if (bs > 1e-3 && next - bs < 1e-9) { best = null; bs = Infinity; } // two equally good answers: ask rather than guess
      // moved further than any size change explains: still safe when only one candidate has the same form
      if (!(best && bs < 0.03 * len(size) + 0.05)) { const T = cands.filter(c => c.k === q.k && (q.rad ? Math.abs((c.rad || 0) - q.rad) < 1e-6 : q.len ? Math.abs(c.len - q.len) < 1e-4 * q.len + 1e-6 : !!q.n) && (!q.dir || Math.abs(dot(c.dir, q.dir)) > 0.9999) && (!(q.n?.length === 1) || dot(q.n[0], c.n[0]) > 0.9999)); if (T.length === 1 && !(q.cv !== undefined && T[0].cv !== q.cv) && !(still && len(sub(T[0].mid, q.mid)) > 0.35 * len(size))) { best = T[0]; bs = 0; } else if (best && bs < 0.2 * len(size) && next > 2 * bs + 0.03 * len(size)) bs = 0; } // or nothing else comes close
      if (best && bs < 0.03 * len(size) + 0.05) hit.push(best); else { hit.push(null); lost.push(qi); } refs.push(q);
    });
    return { hit, refs, lost };
  }
  pickEdges(body, p, env) {
    const A = this.analyse(body, env.q), bb = this.bb(body), rule = p.rule || 'pick', E = A.edges, tol = 1e-3 * Math.max(1, len(sub(bb.max, bb.min))) + 0.01;
    if (rule === 'pick') {
      if (!(p.picks || []).length) throw new Error('Tap the edges on the model (with this feature open in the edit panel)');
      const dSeg = (q, e) => { let b = Infinity; for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], v = sub(e.pts[i], a), t = Math.max(0, Math.min(1, dot(sub(q, a), v) / (dot(v, v) || 1))); b = Math.min(b, len(sub(q, add(a, mul(v, t))))); } return b; };
      const c = E.filter(e => !e.smooth).map(e => ({ e, k: e.line ? 'line' : 'curve', mid: e.mid, dir: e.d, n: e.line ? [e.n1, e.n2] : null, len: e.len, cv: e.convex, eb: box(e.pts), dist: q => dSeg(q, e) }));
      const r = this.match(c, p.picks, bb, Math.max(3 / env.u, 0.08 * len(sub(bb.max, bb.min))));
      const seen = new Map(), drop = []; r.hit.forEach((h, i) => { if (!h) return; if (!seen.has(h)) { seen.set(h, i); return; } const j = seen.get(h); if (Array.isArray(p.picks[i]) && !Array.isArray(p.picks[j])) drop.push(j, i); else drop.push(i); }); // a second tap on something already picked takes it off; a plain duplicate counts once
      env.refs = { picks: r.refs, drop }; if (r.lost.length && p.picks.some((q, i) => !r.hit[i] && Array.isArray(q) && E.some(e => e.smooth && dSeg(q, e) < Math.max(1 / env.u, 0.01 * len(sub(bb.max, bb.min)))))) throw new Error('The faces already run into each other smoothly at that line, so there is no edge to work on. Clear the picks and choose an edge with a corner'); if (r.lost.length) throw new Error(`${r.lost.length} picked edge${r.lost.length > 1 ? 's' : ''} no longer match${r.lost.length > 1 ? '' : 'es'} the model after a change. Clear the picks and choose again`);
      return { list: [...seen.keys()].map(h => h.e), A };
    }
    let list = E.filter(e => !e.smooth); if (p.curved === undefined || p.curved === false) list = list.filter(e => e.line);
    if (rule === 'outside') list = list.filter(e => e.convex); if (rule === 'inside') list = list.filter(e => !e.convex); if (rule === 'vertical') list = list.filter(e => e.line && Math.abs(e.d[2]) > 0.999);
    if (rule === 'top' || rule === 'bottom') { const z = rule === 'top' ? bb.max[2] : bb.min[2], s = rule === 'top' ? 1 : -1; list = list.filter(e => e.pts.every(q => Math.abs(q[2] - z) < tol) && (e.n1[2] * s > 0.999 || e.n2[2] * s > 0.999)); }
    if (!list.length) throw new Error('No sharp edges match this rule'); return { list, A };
  }
  faceList(body, env) {
    const K = this.K, FH = K.getSubShapes(body, 'face'), A = this.analyse(body, env.q), bb = this.bb(body), F = new Map();
    for (let t = 0; t < A.tf.length; t++) { const [a, b, c] = [0, 1, 2].map(k => { const i = A.tri[3 * t + k]; return [A.pos[3 * i], A.pos[3 * i + 1], A.pos[3 * i + 2]]; }), n = cross(sub(b, a), sub(c, a)), w = len(n) / 2, f = A.tf[t]; let g = F.get(f); if (!g) F.set(f, g = { i: f, w: 0, n: [0, 0, 0], c: [0, 0, 0], T: [] }); g.w += w; g.n = add(g.n, n); g.c = add(g.c, mul(add(a, add(b, c)), w / 3)); g.T.push([a, b, c, norm(n)]); }
    const list = [...F.values()].map(g => { const flat = len(g.n) / 2 > 0.9999 * g.w, n = norm(g.n); return { i: g.i, T: g.T, k: flat ? 'flat' : 'round', get rad() { if (flat) return undefined; try { const d = K.surfaceData(FH[g.i]); return d.radius ?? d.minorRadius; } catch (e) { return undefined; } }, mid: mul(g.c, 1 / g.w), eb: box(g.T.flatMap(t => t.slice(0, 3))), n: flat ? [n] : null, dist: q => Math.min(...g.T.map(([a, b, c, m]) => { const h = dot(sub(q, a), m), s = sub(q, mul(m, h)); const o = [[a, b], [b, c], [c, a]].map(([u, v]) => dot(cross(sub(v, u), sub(s, u)), m)); if (Math.min(...o) >= -1e-9) return Math.abs(h); return Math.min(...[[a, b], [b, c], [c, a]].map(([u, v]) => { const e = sub(v, u), k = Math.max(0, Math.min(1, dot(sub(q, u), e) / (dot(e, e) || 1))); return len(sub(q, add(u, mul(e, k)))); })); })) }; });
    return { list, A, bb };
  }
  pickFaces(body, p, env) {
    const { list, A, bb } = this.faceList(body, env);
    if (p.open === 'sides') { const r = list.filter(g => g.n && Math.abs(g.n[0][2]) < 1e-3); if (!r.length) throw new Error('This part has no flat upright sides'); return r; }
    if (p.open === 'top' || p.open === 'bottom') { const s = p.open === 'top' ? 1 : -1, z = s > 0 ? bb.max[2] : bb.min[2]; const r = list.filter(g => g.n && g.n[0][2] * s > 0.999 && Math.abs(g.mid[2] - z) < 0.01); if (!r.length) throw new Error(`No flat face at the ${p.open} to open`); return r; }
    if (!(p.picks || []).length) throw new Error('Tap the faces (with this feature open in the edit panel)');
    const r = this.match(list, p.picks, bb, Math.max(1, 0.02 * len(sub(bb.max, bb.min)))), seen = new Map(), drop = []; r.hit.forEach((h, i) => { if (!h) return; if (!seen.has(h)) { seen.set(h, i); return; } const j = seen.get(h); if (Array.isArray(p.picks[i]) && !Array.isArray(p.picks[j])) drop.push(j, i); else drop.push(i); }); // a second tap on something already picked takes it off; a plain duplicate counts once
    env.refs = { picks: r.refs, drop }; if (r.lost.length) throw new Error('A picked face no longer matches the model after a change. Clear the picks and choose again'); const on = new Set([...seen.keys()].map(h => h.i)); env.hl = A.edges.filter(e => on.has(e.f[0]) !== on.has(e.f[1])).flatMap(e => e.pts.slice(1).flatMap((q, i) => [...e.pts[i], ...q])); return [...seen.keys()];
  }

  // outside rounds and chamfers that vanish when the body is drawn in by t. same: one of them has exactly this radius
  lostInside(body, t, env) {
    const K = this.K, A = this.analyse(body, env.q), L = []; let same = false; const faces = K.getSubShapes(body, 'face');
    faces.forEach((h, i) => { try { const S = K.surfaceData(h), B = K.uvBounds(h), u = (B.uMin + B.uMax) / 2, v = (B.vMin + B.vMax) / 2, n = V3a(K.surfaceNormal(h, u, v)), P = V3a(K.pointOnSurface(h, u, v)); let r = null, out = false;
      if (S.kind === 'cylinder' && B.uMax - B.uMin < 6.2) { r = S.radius; const w = sub(P, V3a(S.location)), a = V3a(S.axis); out = dot(n, sub(w, mul(a, dot(w, a)))) > 0; } else if (S.kind === 'sphere') { r = S.radius; out = dot(n, sub(P, V3a(S.location))) > 0; } else if (S.kind === 'torus') { r = S.minorRadius; const a = V3a(S.axis), w = sub(P, V3a(S.location)), flat = sub(w, mul(a, dot(w, a))), c = mul(flat, S.majorRadius / (len(flat) || 1)); out = dot(n, sub(w, c)) > 0; }
      if (r != null) { if (out && r <= t * (1 + 1e-3)) { L.push(i); if (Math.abs(r - t) <= 1e-3 * t) same = true; } return; }
      if (S.kind !== 'plane' && S.kind !== 'cone') return; const E = A.edges.filter(e => (e.f[0] === i) !== (e.f[1] === i)).sort((a, b) => b.len - a.len).slice(0, 2); if (E.length < 2 || E.some(e => !e.convex || e.smooth || !e.n1 || !e.n2)) return; const w = S.kind === 'cone' ? B.vMax - B.vMin : K.getSurfaceArea(h) / E[0].len, turn = E.reduce((s, e) => s + Math.tan(Math.acos(Math.max(-1, Math.min(1, dot(e.n1, e.n2)))) / 2), 0); if (E[0].len > 2 * w && w <= t * turn * (1 + 1e-6)) L.push(i); } catch (e) { if (/memory/i.test(e.message)) throw e; } });
    return { L, same };
  }
  bodyOp(f, body, ev, env) {
    const K = this.K, p = f.p || {}, per = fn => { const o = this.solids(body).map(fn); return o.length === 1 ? o[0] : K.makeCompound(o); };
    const ok = (s, what) => { const t = this.tidy(s); if (t == null || !(K.getVolume(t) > 1e-9) || !K.isValid(t)) throw new Error(what); return t; };
    switch (f.type) {
      case 'fillet': case 'chamfer': case 'round': {
        const r = ev(p.r, f.type === 'chamfer' ? 'Size' : 'Radius'); if (!(r > 0)) throw new Error('Size must be above 0');
        const { list } = this.pickEdges(body, f.type === 'round' ? { rule: 'outside', curved: true } : p, env); if (list.length > 600) throw new Error('Too many edges (' + list.length + '); use a narrower rule');
        const all = K.getSubShapes(body, 'edge'), want = new Set(list.map(e => e.i)); env.hl = list.flatMap(e => e.pts.slice(1).flatMap((q, i) => [...e.pts[i], ...q]));
        const cham = f.type === 'chamfer', what = cham ? 'Size' : 'Radius', V0 = K.getVolume(body), b0 = this.bb(body), one = this.solids(body).length === 1, by = new Map(list.map(e => [e.i, e])), pts = L => L.flatMap(e => e.pts.slice(1).flatMap((q, i) => [...e.pts[i], ...q]));
        const kind = cham && ['two', 'ang'].includes(p.kind) ? p.kind : '', r3 = kind === 'two' ? ev(p.r3, 'Second size') : 0, ca = kind === 'ang' ? ev(p.ca, 'Angle') : 0; if (kind === 'two' && !(r3 > 0)) throw new Error('The second size must be above 0'); if (kind === 'ang' && !(ca > 0 && ca < 90)) throw new Error('The angle must be between 0 and 90°');
        // which side the first size is measured on: the face that most of the edges share, or the other one
        const faces = kind ? K.getSubShapes(body, 'face') : null, votes = new Map(); if (kind) for (const e of list) for (const q of e.f) votes.set(q, (votes.get(q) || 0) + 1); const ref = e => { const [a, c] = e.f, s = votes.get(a) !== votes.get(c) ? votes.get(a) > votes.get(c) : a <= c; return faces[s !== !!p.flip ? a : c]; };
        const make = (ids, k = 1) => { const S = new Set(ids), R = r * k; const out = per(s => { const I = one ? [...S] : K.subShapesIndexed(body, s, 'edge').filter(i => S.has(i)), E = I.map(i => all[i]); if (!E.length) return s; if (!cham) return K.fillet(s, E, f.type === 'fillet' && !blank(p.r2) ? { start: R, end: ev(p.r2, 'End radius') * k } : R); if (!kind) return K.chamfer(s, E, R); const F = I.map(i => ref(by.get(i))); return kind === 'two' ? K.chamfer(s, E, F.map(q => ({ distance1: R, distance2: r3 * k, referenceFace: q }))) : K.chamferDistAngle(s, E, E.map(() => R), E.map(() => ca), F); });
          const t = this.tidy(out); if (t == null || !(K.getVolume(t) > 1e-9) || !K.isValid(t)) return null; const b1 = this.bb(t), L = ids.map(i => by.get(i)); return b1.max.some((v, i) => v > b0.max[i] + 1e-3) || b1.min.some((v, i) => v < b0.min[i] - 1e-3) || (L.every(e => e.convex) && K.getVolume(t) > V0 * (1 + 1e-9)) || (L.every(e => !e.convex) && K.getVolume(t) < V0 * (1 - 1e-9)) ? null : t; };
        const can = (ids, k) => { try { return make(ids, k); } catch (e) { if (/memory/i.test(e.message)) throw e; return null; } }, ids = [...want], done = can(ids); if (done != null) return done;
        // it does not fit everywhere: find the edges at fault, and the largest size that would do
        const t0 = performance.now(), late = ms => performance.now() - t0 > ms, L = ids.length; let good = [], bad = []; if (L > 1) for (const i of ids) { if (late(4000)) { bad = null; break; } const q = [...good, i]; if (can([i]) != null && can(q) != null) good = q; else bad.push(i); }
        if (p.skip && bad && good.length) { const t = can(good); if (t != null) { env.hl = pts(bad.map(i => by.get(i))); env.warn = `${bad.length} of ${L} edges left as ${bad.length > 1 ? 'they are' : 'it is'}: ${+r.toFixed(3)} does not fit there`; return t; } }
        let lo = 0, hi = 1; for (let n = 0; n < 7 && !late(7000); n++) { const k = (lo + hi) / 2; if (can(ids, k) != null) lo = k; else hi = k; } const most = lo * r, tidyR = most > 0 ? +(Math.floor(most * 20 + 1e-6) / 20 || +most.toPrecision(2)).toFixed(3) : 0; if (bad?.length && bad.length < L) env.hl = pts(bad.map(i => by.get(i)));
        const where = L === 1 ? 'on this edge' : bad?.length && bad.length < L ? `on ${bad.length} of these ${L} edges, lit up on the model` : 'on all of these edges'; throw new Error(`${what} ${+r.toFixed(3)} does not fit ${where}. ${tidyR ? `The largest that fits ${L > 1 ? 'them all' : 'here'} is about ${tidyR}` : 'Try a smaller one'}${bad?.length && bad.length < L ? ', or tick Leave out the edges that do not fit' : ''}`);
      }
      case 'shell': {
        const t = ev(p.t, 'Wall'); if (!(t > 0)) throw new Error('Wall must be above 0'); const V = K.getVolume(body), bb = this.bb(body); if (p.side === 'out') return this.jacket(body, p, t, env); if (2 * t >= Math.min(...sub(bb.max, bb.min))) throw new Error('Wall is thicker than the part'); let out = null;
        const bad = 'This shape cannot be hollowed at this wall thickness. Put Shell before small details, use a thinner wall, or cut a smaller copy of the shape out of it';
        const F = p.open === 'none' ? [] : this.pickFaces(body, p, env), all = K.getSubShapes(body, 'face'), want = new Set(F.map(g => g.i));
        // rounds and chamfers smaller than the wall leave nothing on the inside. Hollowing from a copy without them gives the same walls, and it does not fail or run for ever on them
        const gone = this.solids(body).length === 1 ? this.lostInside(body, t, env) : { L: [] }; let plain = null; if (gone.L.length) try { const q = K.defeature(this.solids(body)[0], gone.L.map(i => all[i]), 1e-4); if (K.isValid(q) && K.getVolume(q) > V * (1 - 1e-9)) plain = q; } catch (e) { if (/memory/i.test(e.message)) throw e; }
        if (gone.same && !plain) throw new Error(`The wall is exactly as thick as a round on this part. Make it a little thinner or thicker, such as ${+(t * 0.99).toFixed(3)}`);
        if (!plain) for (const [j, tol] of [[undefined, 1e-3], [2, 1e-3]]) { try { const o = per(s => { if (p.open === 'none') return K.cut(s, K.offset(s, -t, tol, j)); const L = this.solids(body).length === 1 ? [...want].map(i => all[i]) : K.subShapesIndexed(body, s, 'face').filter(i => want.has(i)).map(i => all[i]); return L.length ? K.shell(s, L, t, tol, j) : s; }); const q = this.tidy(o); if (q != null && K.isValid(q) && K.getVolume(q) > 0 && K.getVolume(q) < V * (1 - 1e-9)) { out = q; break; } } catch (e) { if (/memory/i.test(e.message)) throw e; } }
        // where the walls cannot be drawn in all at once: take out a smaller copy of the solid, and carry it straight out through the flat open faces
        if (!out && plain && p.open === 'none') try { const q = this.tidy(K.cut(body, K.offset(plain, -t, 1e-3))); if (q != null && K.isValid(q) && K.getVolume(q) > 0 && K.getVolume(q) < V * (1 - 1e-9)) out = q; } catch (e) { if (/memory/i.test(e.message)) throw e; }
        if (!out && F.length && F.every(g => g.n)) for (const [q0, tol] of [[undefined, 1e-3], [2, 1e-3], [undefined, 1e-2]]) { try { const o = per(s => { const core = this.solids(K.offset(plain ?? s, -t, tol, q0)); if (!core.length) throw new Error('none'); const cut = [...core]; for (const g of F) { const n = g.n[0]; for (const c of core) for (const h of K.getSubShapes(c, 'face')) { const S = K.surfaceData(h); if (S.kind !== 'plane') continue; const B = K.uvBounds(h), w = V3a(K.surfaceNormal(h, (B.uMin + B.uMax) / 2, (B.vMin + B.vMax) / 2)); if (dot(w, n) < 1 - 1e-6 || Math.abs(dot(sub(g.mid, V3a(S.location)), n) - t) > 1e-3) continue; cut.push(K.extrude(h, ...mul(n, t * 1.5))); } } if (cut.length === core.length) throw new Error('none'); return K.cut(s, K.fuseAll(cut)); }), q = this.tidy(o); if (q != null && K.isValid(q) && K.getVolume(q) > 0 && K.getVolume(q) < V * (1 - 1e-9)) { out = q; break; } } catch (e) { if (/memory/i.test(e.message)) throw e; } }
        if (out == null) { let r = Infinity; try { for (const h of K.getSubShapes(body, 'face')) { const S = K.surfaceData(h); if (S.kind === 'cylinder' && S.radius > 0.05) r = Math.min(r, S.radius); } } catch (e) { } throw new Error(r <= t ? `${bad}. The smallest round face here is R ${+r.toFixed(2)}, so try a wall under ${+(r * 0.9).toFixed(2)}` : `${bad}. Try a wall of ${+(t / 2).toFixed(2)}`); } return out;
      }
      case 'draft': {
        const a = ev(p.a, 'Angle'); if (!(Math.abs(a) > 0 && Math.abs(a) < 60)) throw new Error('Angle must be between 0 and 60'); const bb = this.bb(body), F = this.pickFaces(body, p, env), all = K.getSubShapes(body, 'face'); let N = { n: [0, 0, 1], p: [0, 0, p.neutral === 'top' ? bb.max[2] : bb.min[2]] }; if (p.neutral === 'pick') { if (!p.np) throw new Error('Pick the flat face where the size stays the same'); const { list } = this.faceList(body, env), r = this.match(list, [p.np], bb, Math.max(0.5, 0.02 * len(sub(bb.max, bb.min)))); if (r.lost.length) throw new Error('The face where the size stays the same no longer matches the model. Pick it again'); (env.more ||= {}).np = r.refs[0]; if (!r.hit[0].n) throw new Error('The size can only stay the same at a flat face'); N = this.flatOf(body, r.hit[0]); } if (F.some(g => g.n && Math.abs(dot(g.n[0], N.n)) > 0.9)) throw new Error(p.neutral === 'pick' ? 'Pick sides that stand up from that face, not ones that lie along it' : 'Pick the upright sides, not the top or bottom');
        const bad = 'These sides cannot be drafted by this angle. Try a smaller angle, or add draft before the fillets'; let r; try { r = K.draft(this.solids(body)[0], F.map(g => all[g.i]), (p.neutral === 'pick' ? -1 : 1) * a * RAD, v3(...N.n), { origin: v3(...N.p), normal: v3(...N.n) }); } catch (e) { if (/memory/i.test(e.message)) throw e; throw new Error(bad); } if (this.solids(body).length > 1) throw new Error('Draft works on a single body'); return ok(r, bad);
      }
      case 'flange': { const { list, A } = this.pickEdges(body, { ...p, rule: 'pick' }, env), r = ev(p.r, 'Bend radius'), h = ev(p.h, 'Length'), ang = ev(p.ang, 'Angle'), z = v => (v == null || String(v).trim() === '' ? 0 : ev(v, 'End left free')); if (!(h > 0)) throw new Error('The length has to be above 0'); if (!(r >= 0)) throw new Error('The bend radius cannot be below 0'); if (!(ang >= 1 && ang <= 180)) throw new Error('The angle has to be between 1 and 180'); return ok(flange(this, body, list, A, { h, ang, r: Math.max(r, 1e-4), s0: z(p.s0), s1: z(p.s1), flip: !!p.flip, meas: p.meas || 'outer' }, polyLoop), 'The flange does not fit there. Try a smaller radius or length, or leave the ends free'); }
      case 'thicken': {
        const G = this.pickFaces(body, { ...p, open: 'pick' }, env), all = K.getSubShapes(body, 'face'), t = ev(p.t, 'Thickness'); if (!(t > 0)) throw new Error('Thickness must be above 0');
        const L = this.sheetSolid(G.map(g => all[g.i]), p.side === 'in' ? -t : t, 'This face is too curved for that thickness. Try a thinner one'); const sheet = L.length > 1 ? this.one(L.reduce((a, q) => [K.fuse(a[0], q)], [L[0]])) : L[0];
        return ok(p.keep === 'only' ? sheet : p.side === 'in' ? K.cut(body, sheet) : K.fuse(body, sheet), 'This face cannot be thickened like that. Try a thinner one');
      }
      case 'moveface': case 'delface': {
        const del = f.type === 'delface', G = this.pickFaces(body, { ...p, open: 'pick' }, env), d = del ? 0 : ev(p.d, 'Distance'), all = K.getSubShapes(body, 'face'), want = new Set(G.map(g => g.i)), one = this.solids(body).length === 1, soft = i => this.analyse(body, env.q).edges.some(e => e.smooth && (e.f[0] === i) !== (e.f[1] === i)), how = p.how === 'auto' || !p.how ? (!del && G.every(g => g.n) && G.some(g => soft(g.i)) ? 'stretch' : 'offset') : p.how; if (!del && Math.abs(d) < 1e-9) return body; if (!del && how === 'stretch' && G.some(g => !g.n)) throw new Error('Stretching needs a flat face');
        const bad = del ? 'The faces around this cannot close the gap. Tap every face of the hole, boss or round you want to take away' : `These faces cannot move by ${+d.toFixed(3)}. ${how === 'stretch' ? 'Try Neighbours stay in line' : 'Try a smaller distance, or Stretches'}`; let out;
        try { out = per(s => { const L = one ? [...want].map(i => all[i]) : K.subShapesIndexed(body, s, 'face').filter(i => want.has(i)).map(i => all[i]); if (!L.length) return s; if (del) return K.defeature(s, L, 1e-4); if (how === 'stretch') { if (L.length > 1) throw new Error('one'); return K.stretchFace(s, L[0], d); } return K.offsetFaces(s, L, d, 1e-6); }); } catch (e) { if (/memory/i.test(e.message)) throw e; throw new Error(e.message === 'one' ? 'Stretch one face at a time' : bad); } const V = K.getVolume(body), r = ok(out, bad), W = K.getVolume(r); if (!del && G.every(g => g.n) && (W - V) * d <= 0) throw new Error(bad); if (del && Math.abs(W - V) < 1e-9 * V) throw new Error(bad); return r;
      }
      case 'planecut': {
        const i = 'XYZ'.indexOf(p.axis || 'Z'), o = ev(p.off || 0), bb = this.bb(body), a = bb.min.map(v => v - 1), b = bb.max.map(v => v + 1); if (p.keep === 'below') b[i] = o; else a[i] = o; if (b[i] <= bb.min[i] || a[i] >= bb.max[i]) throw new Error('Cut removed everything');
        const r = this.tidy(K.common(body, K.makeBoxFromCorners(v3(...a), v3(...b)))); if (r == null) throw new Error('Cut removed everything'); return r;
      }
      case 'viewcut': { // the cut of the section view, made for real so that what it shows can be measured. planes: [{ n: the side that stays, p }], in mm
        const c = p.cut, sides = c.planes.map(q => [mul(q.p, 1 / env.u), norm(q.n)]), half = ([a, n], s) => K.halfSpace(v3(...a), v3(...mul(n, s))), cutAway = 'The cut takes away all of it'; let r;
        if (c.corner && sides.length > 1) { let piece = body; for (const q of sides) { piece = this.tidy(K.common(piece, half(q, -1)), false); if (piece == null) return body; } r = this.tidy(K.cut(body, piece), false); } else { r = body; for (const q of sides) { r = this.tidy(K.common(r, half(q, 1)), false); if (r == null) throw new Error(cutAway); } } if (r == null) throw new Error(cutAway); return r;
      }
      case 'scale': {
        const s = ev(p.sx ?? 100), t = blank(p.sy) ? s : ev(p.sy), u = blank(p.sz) ? s : ev(p.sz); if (!(s > 0 && t > 0 && u > 0)) throw new Error('Scale must be above 0');
        return s === t && t === u ? K.scale(body, O, s / 100) : this.tidy(K.generalTransform(body, [s / 100, 0, 0, 0, 0, t / 100, 0, 0, 0, 0, u / 100, 0]));
      }
    }
  }
  // a wall round the outside: what the solid was becomes the empty inside
  jacket(body, p, t, env) {
    const K = this.K, bad = 'A wall cannot be put round this shape. Try a thinner one, or put Shell before the small details', F = p.open === 'none' ? [] : this.pickFaces(body, p, env); if (F.some(g => !g.n)) throw new Error('Only flat faces can stay open with a wall on the outside');
    for (const [j, tol] of [[2, 1e-3], [undefined, 1e-3], [2, 1e-2]]) { try {
      const o = this.solids(body).map(s => { const outer = this.solids(K.offset(s, t, tol, j)); if (!outer.length) throw new Error('none'); const cut = [s]; for (const g of F) { const n = g.n[0]; let hit = 0; for (const c of outer) for (const h of K.getSubShapes(c, 'face')) { const S = K.surfaceData(h); if (S.kind !== 'plane') continue; const B = K.uvBounds(h), w = V3a(K.surfaceNormal(h, (B.uMin + B.uMax) / 2, (B.vMin + B.vMax) / 2)); if (dot(w, n) < 1 - 1e-6 || Math.abs(dot(sub(V3a(S.location), g.mid), n) - t) > 1e-3) continue; hit++; const back = K.extrude(h, ...mul(n, -t)), up = K.extrude(h, ...mul(n, t)); cut.push(back, up); } if (!hit) throw new Error('none'); } return cut.reduce((a, q) => K.cut(a, q), outer.length > 1 ? K.fuseAll(outer) : outer[0]); });
      const q = this.tidy(o.length > 1 ? K.fuseAll(o) : o[0]); if (q != null && K.isValid(q) && K.getVolume(q) > 0) return q; } catch (e) { if (/memory/i.test(e.message)) throw e; } }
    throw new Error(bad);
  }
  copies(f, ref, ev, env) {
    const K = this.K, p = f.p, out = [], drop = new Set(String(p.skip || '').split(/[ ,;]+/).filter(Boolean).map(Number)); let at = 1; const each = m => { if (!drop.has(++at)) out.push(...ref.map(s => K.transform(s, m))); };
    if (f.type === 'fpattern') { // as many as fit on a flat face, keeping clear of its edges and of what is already cut into it
      const s = ev(p.sp, 'Spacing'), m = ev(p.edge || 0, 'Clear of the edges'); if (!(s > 0)) throw new Error('The spacing has to be above 0'); if (env.prev == null) throw new Error('No solid yet'); const g = this.pickFaces(env.prev, { picks: p.picks }, env); if (g.length !== 1 || !g[0].n) throw new Error('Tap the one flat face to fill'); const n = g[0].n[0], X = norm(Math.abs(n[0]) < 0.9 ? sub([1, 0, 0], mul(n, n[0])) : sub([0, 1, 0], mul(n, n[1]))), Y = cross(n, X), at = q => [dot(q, X), dot(q, Y)], h = K.getSubShapes(env.prev, 'face')[g[0].i];
      const loops = K.getSubShapes(h, 'wire').map(w => chain(K.getSubShapes(w, 'edge').map(e => { const W = K.wireframe(e, { deflection: 0.02 }), P = []; for (let i = 0; i < W.points.length; i += 3) P.push(at([W.points[i], W.points[i + 1], W.points[i + 2]])); return P; }).filter(P => P.length > 1))), Q = ref.flatMap(s => { const P = []; for (const e of K.getSubShapes(s, 'edge')) { const W = K.wireframe(e, { deflection: 0.02 }).points; for (let i = 0; i < W.length; i += 3) P.push(at([W[i], W[i + 1], W[i + 2]])); } return P; }), lo = [0, 1].map(i => Math.min(...Q.map(q => q[i]))), hi = [0, 1].map(i => Math.max(...Q.map(q => q[i]))), round = ref.flatMap(s => K.getSubShapes(s, 'edge')).map(e => K.curveData(e)).filter(D => D.kind === 'circle').map(D => ({ c: at(V3a(D.center)), r: D.radius })).sort((a, b) => b.r - a.r)[0]; let c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], r = Math.max(...Q.map(q => Math.hypot(q[0] - c[0], q[1] - c[1]))); if (round && Q.every(q => Math.hypot(q[0] - round.c[0], q[1] - round.c[1]) < round.r + 1e-4)) ({ c, r } = round); // a round thing has an exact middle and size
      if (s < 2 * r * 0.999 && p.lay !== 'grid') throw new Error(`Copies would run into each other. The spacing has to be more than ${+(2 * r).toFixed(3)}`); const keep = loops.filter(l => Math.max(...l.map(q => Math.hypot(q[0] - c[0], q[1] - c[1]))) > r * 1.02 + 1e-3), V = fillSpots([{ loops: keep }], c, s, r + m, p.lay || 'hex'); if (!V.length) throw new Error('No copy fits. Space them closer, or let them come nearer to the edges'); for (const [x, y] of V) { const d = add(mul(X, x), mul(Y, y)); each([1, 0, 0, d[0], 0, 1, 0, d[1], 0, 0, 1, d[2]]); }
    } else if (f.type === 'lpattern') {
      const n = Math.round(ev(p.n, 'Count')), n2 = blank(p.n2) ? 1 : Math.round(ev(p.n2)); if (!(n >= 1 && n2 >= 1 && n * n2 <= 400)) throw new Error('Count must be 1 or more (400 copies max)');
      const [dx, dy, dz, ex, ey] = ['dx', 'dy', 'dz', 'ex', 'ey'].map(k => ev(p[k] || 0)); for (let a = 0; a < n; a++) for (let b = 0; b < n2; b++) if (a || b) each([1, 0, 0, a * dx + b * ex, 0, 1, 0, a * dy + b * ey, 0, 0, 1, a * dz]);
    } else if (f.type === 'cpattern') {
      const ax = p.axis || 'Z', n = Math.round(ev(p.n, 'Count')), tot = blank(p.angle) ? 360 : ev(p.angle); if (!(n >= 2 && n <= 360)) throw new Error('Count must be 2 to 360');
      const st = (tot >= 360 ? 360 / n : tot / (n - 1)) * RAD; if (ax === 'pick') { const { p: o, n: a } = this.axisOf(env.prev, p.axp, 'axp', env); for (let k = 1; k < n; k++) { const c = Math.cos(k * st), s = Math.sin(k * st), t = 1 - c, [x, y, z] = a, R = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; each([0, 1, 2].flatMap(i => [R[3 * i], R[3 * i + 1], R[3 * i + 2], o[i] - R[3 * i] * o[0] - R[3 * i + 1] * o[1] - R[3 * i + 2] * o[2]])); } return out; }
      const cx = ev(p.cx || 0), cy = ev(p.cy || 0); for (let k = 1; k < n; k++) { const c = Math.cos(k * st), s = Math.sin(k * st); each(ax === 'X' ? [1, 0, 0, 0, 0, c, -s, cx - c * cx + s * cy, 0, s, c, cy - s * cx - c * cy] : ax === 'Y' ? [c, 0, s, cx - c * cx - s * cy, 0, 1, 0, 0, -s, 0, c, cy + s * cx - c * cy] : [c, -s, 0, cx - c * cx + s * cy, s, c, 0, cy - s * cx - c * cy, 0, 0, 1, 0]); }
    } else if (/^pl:/.test(p.plane)) { const m = env.planes[p.plane.slice(3)]; if (!m) throw new Error('The mirror plane is missing, or is below this in the tree'); const n = [m[2], m[6], m[10]]; out.push(...ref.map(s => K.mirror(s, v3(...add([m[3], m[7], m[11]], mul(n, ev(p.off || 0)))), v3(...n)))); }
    else { const n = p.plane === 'XZ' ? [0, 1, 0] : p.plane === 'XY' ? [0, 0, 1] : [1, 0, 0]; out.push(...ref.map(s => K.mirror(s, v3(...mul(n, ev(p.off || 0))), v3(...n)))); }
    return out;
  }
  imported(id, bytes) { // solids read earlier from STEP and stored as compact B-rep data
    if (!bytes) throw new Error('Imported solid is missing; import the STEP file again'); return this.K.fromBREPBinary(bytes);
  }

  // which faces of the finished body a step made that has no tool of its own (fillet, shell, draft …): they lie on the body after that step, but not on the one before it
  madeBy(body, A, [before, after]) {
    const K = this.K, t0 = performance.now(), mk = K.checkpoint(), b = this.bb(body), e = 1e-4 * Math.max(1e-3, len(sub(b.max, b.min))), out = new Set(), of = B => K.getSubShapes(B, 'face').map(f => ({ f, b: this.bb(f) }));
    const big = new Map(); for (let i = 0; i < A.tf.length; i++) { const P = [0, 1, 2].map(k => { const v = 3 * A.tri[3 * i + k]; return [A.pos[v], A.pos[v + 1], A.pos[v + 2]]; }), a = len(cross(sub(P[1], P[0]), sub(P[2], P[0]))), q = big.get(A.tf[i]); if (!q || a > q.a) big.set(A.tf[i], { a, p: [0, 1, 2].map(k => (P[0][k] + P[1][k] + P[2][k]) / 3) }); }
    const F = K.getSubShapes(body, 'face'), B0 = of(before), B1 = after === body ? null : of(after), on = (L, p, V) => L.some(q => p.every((v, k) => v > q.b.min[k] - e && v < q.b.max[k] + e) && K.distanceBetween(V, q.f) < e);
    for (const [i, { p }] of big) { if (performance.now() - t0 > 400) break; let P = p; try { const r = K.projectPointOnFace(F[i], v3(...p)); P = [r.x, r.y, r.z]; } catch (x) { } const V = K.makeVertex(...P); if (!on(B0, P, V) && (!B1 || on(B1, P, V))) out.add(i); }
    K.releaseSince(mk); return out;
  }
  build(doc, opts = {}) {
    const K = this.K, u = unitK(doc.units), q = { draft: [0.12, 0.45], normal: [0.04, 0.2], fine: [0.01, 0.09] }[doc.quality || 'normal'] || [0.04, 0.2]; this.tick++; K.nextTurn(); this.trail = [];
    const { scope, values, errors: varErrors } = resolveVars(doc.vars, opts.fits, doc.units), env = { holeComp: Number(doc.holeComp) || 0, u, fits: opts.fits || {}, q: [q[0] / u, q[1]], planes: {} };
    const frames = {}, errors = {}, timing = {}, tools = {}, refs = {}, holes = {}, warns = {}, cuts = {}, threads = []; let body = null, ghost = null, mine = null, hl = null, frame = null, ents = null, before = null, key = 'v1|' + u + '|' + env.holeComp;
    const stop = opts.rollback ?? doc.features.length, ev = (x, l) => { try { return evalExpr(x, scope); } catch (e) { throw new Error((l ? l + ': ' : '') + e.message); } };
    for (let i = 0; i < doc.features.length && i < stop; i++) {
      const f = doc.features[i]; if (f.off) continue; const t0 = performance.now(), js = JSON.stringify([f.id, f.type, f.op, f.p, f.sk]);
      // a step is reused when nothing it depends on has changed
      key = hash(key + js + Object.keys(values).filter(n => new RegExp('\\b' + n + '\\b').test(js)).map(n => n + '=' + values[n]).join() + (f.p?.fit && f.p.fit !== 'none' ? 'F' + env.fits[f.p.fit] : '') + (/fit_/.test(js) ? JSON.stringify(env.fits) : '') + (/"plane":"(?!X|Y)/.test(js) ? JSON.stringify(env.planes) : ''));
      const prev = body; let c = this.cache.get(key);
      if (!c) {
        opts.on?.(f.id); const mark = K.checkpoint(); c = { body, tool: null, err: null, refs: null, hl: null, own: [], frame: null, ents: null }; env.refs = null; env.hl = null; env.on = null; env.more = null; env.face = null; env.wantFace = f.sk?.shape === 'face'; env.ext = null; env.skip = null; ev.ents = null;
        try {
          const p = f.p || {}, apply = (op, L) => {
            if (body == null) { if (op === 'add') { const q = this.one(L); if (q == null || ((!K.isValid(q) || f.sk) && this.analyse(q, env.q).open)) throw new Error('This outline touches itself, or two outlines meet at a point, so it does not make a proper solid. Move one of them slightly'); c.body = q; } else c.err = 'Nothing to cut yet; this feature is skipped until a solid exists before it'; return; }
            const fit = z => this.tidy(K.booleanOp(op === 'cut' ? 1 : op === 'intersect' ? 2 : 0, [body], op === 'intersect' ? [this.one(L)] : L, { fuzzyValue: z / u }).result, op === 'add'), sound = q => q == null || K.isValid(q);
            let r = op === 'cut' ? this.tidy(K.cutAll(body, L)) : op === 'intersect' ? this.tidy(K.common(body, this.one(L))) : this.tidy(K.fuseAll([body, ...L]), f.type !== 'thread');
            // edges that land within a rounding error of a face can leave a broken solid: try again with a looser fit, and never keep a broken one quietly
            const same = q => Math.abs(K.getSurfaceArea(q) - K.getSurfaceArea(body)) < 1e-9 * K.getSurfaceArea(body) && Math.abs(K.getVolume(q) - K.getVolume(body)) < 1e-9 * K.getVolume(body), odd = q => op === 'cut' && q != null && K.subShapeCount(q, 'face') !== K.subShapeCount(body, 'face') && same(q); // the area is quick to find, the volume of a free-form shape is not
            if (f.type !== 'thread' && (!sound(r) || odd(r)) && K.isValid(body)) { let g = null; for (const z of [1e-4, 1e-3]) { try { const q = fit(z); if (q != null && K.isValid(q) && !odd(q)) { g = q; break; } } catch (e) { if (/memory/i.test(e.message)) throw e; } } if (g) r = g; else if (this.analyse(r, env.q).open) throw new Error('This step meets the solid exactly on an edge and leaves a broken shape. Change a size or position slightly'); }
            if (r == null) throw new Error('This removes the whole part'); if (!this.bulk(r)) throw new Error('This step did not make a valid solid'); if (op === 'cut' && K.subShapeCount(r, 'face') === K.subShapeCount(body, 'face') && same(r)) c.warn = 'This takes nothing away: it does not touch the solid. Check its position and direction'; else if (op === 'cut' && f.type === 'hole' && (() => { const T = L.reduce((s, h) => s + K.getVolume(h), 0), d = K.getVolume(body) - K.getVolume(r); return d < 1e-3 * T && d < 0.02 * T ** (2 / 3); })()) c.warn = 'This hole takes next to nothing away: it starts at the face and drills away from the part. Turn it round, or put it on the opposite face'; else if (op === 'cut' && f.type === 'hole' && this.brokenOut(r, L)) c.warn = 'This hole breaks out through the side: it is not closed all round. Move it in or make it smaller, unless you want it open'; else if (f.type === 'thread' && !p.simple && !p.tf && this.thr) { /* is most of it hidden in a thick shaft, or lost in a wide hole? */ const q = this.thr, crest = L.reduce((s, h) => s + K.getVolume(h), 0) - Math.PI * q.rm * q.rm * q.L, d = Math.abs(K.getVolume(r) - K.getVolume(body)), D = +(2 * q.rm).toFixed(2 + (u > 1 ? 1 : 0)); if (d < 0.5 * crest) c.warn = op === 'cut' ? `The hole here is too wide for this thread, so less than half of it is left. The hole should be about Ø${D}` : `Most of this thread is hidden inside the part, because the shaft there is thicker than the bottom of the thread, Ø${D}. Make the shaft that thick, or tap the shaft itself in the Thread panel`; } c.body = r;
          };
          if (f.type === 'step') { let src = this.imported(f.id, opts.meshes?.[f.id]?.raw); if (!K.isValid(src)) { let g = null; for (const fix of [q => K.fixShape(q), q => K.healSolid(q, .01)]) { try { const q = fix(src); if (q != null && K.isValid(q) && this.solids(q).length && K.getVolume(q) > 0) { g = q; break; } } catch (e) { } } if (g != null) { const d = 100 * (K.getVolume(g) / K.getVolume(src) - 1); c.warn = `The solid in the file has faulty faces. They were repaired${Math.abs(d) > .005 ? `, and the volume changed by ${Math.abs(d).toFixed(2)} %` : ''}. Compare it with the original`; src = g; } } const L = this.move([src], this.matrix(p, ev)); if (u !== 1) L[0] = K.scale(L[0], O, 1 / u); const L2 = L.flatMap(s => this.solids(s)); c.tool = { L: L2, op: f.op }; apply(f.op, L2); }
          else if (f.type === 'part') { // another part's solid
            const src = p.$doc; if (!src) throw new Error(p.src ? 'The part this starts from is gone, or is made from this one' : 'Choose the part to bring in'); const old = this.trail, m0 = K.checkpoint(); this.hold = (this.hold || 0) + 1; let inner; try { inner = this.build(src, { meshes: opts.meshes, fits: opts.fits, returnBody: true }); } finally { this.hold--; } const bad = Object.keys(inner?.errors || {})[0]; if (bad) throw new Error(`That part has a step that fails: ${inner.errors[bad]}`); const b = this.last, k = (unitK(src.units)) / u; this.trail = old; if (b == null) throw new Error('That part has no solid yet'); this.free(m0); env.skip = [m0, K.checkpoint()];
            let L = this.solids(b).map(s => p.mir ? K.mirror(s, O, v3(...{ YZ: [1, 0, 0], XZ: [0, 1, 0], XY: [0, 0, 1] }[p.mir])) : K.transform(s, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0])); if (Math.abs(k - 1) > 1e-9) L = L.map(s => K.scale(s, O, k)); const M = this.pose(p, ev, body, env); c.frame = M || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; L = this.move(L, M); c.tool = { L, op: f.op }; apply(f.op, L); }
          else if (f.type === 'lib') { // a piece from the library: what it adds goes on first, then what it cuts is taken out of everything
            if (!p.lib) throw new Error('This library piece is empty'); const M = this.pose(p, ev, body, env); c.frame = M || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; const hold = [], L = pieceDocs(p.lib, p, ev, u).map(src => { if (!src) return []; const old = this.trail, m0 = K.checkpoint(); this.hold = (this.hold || 0) + 1; let inner; try { inner = this.build(src, { fits: opts.fits, returnBody: true }); } finally { this.hold--; } const bad = Object.keys(inner?.errors || {})[0], v = Object.keys(inner?.varErrors || {})[0]; const b = this.last, k = unitK(src.units) / u; this.trail = old; if (bad) throw new Error(`In this piece, “${src.features.find(q => q.id === bad)?.name || 'a step'}” fails: ${inner.errors[bad]}`); if (v) throw new Error(`Size ${v}: ${inner.varErrors[v]}`); if (b == null) return []; this.free(m0); hold.push([m0, K.checkpoint()]); let S = this.solids(b).map(s => K.transform(s, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0])); if (Math.abs(k - 1) > 1e-9) S = S.map(s => K.scale(s, O, k)); return this.move(S, M); });
            env.skip = hold.length ? [hold[0][0], hold[hold.length - 1][1]] : null; const [A, C] = L; if (!A.length && !C.length) throw new Error('This library piece makes nothing'); const was = body; if (A.length) apply('add', A); if (C.length && !c.err) { if (A.length) body = c.body; apply('cut', C); body = was; } c.tool = A.length ? { L: A, op: 'add', ...(C.length ? { also: C } : {}) } : { L: C, op: 'cut' }; }
          else if (f.type === 'plane' && ['mid', 'axis'].includes(p.how)) { env.more = null; c.frame = this.planeBy(f, body, ev, env); }
          else if (f.type === 'plane') { let m = p.on ? this.base(p.on, body, env, p.on.round ? ev(p.onA || 0, 'Angle around') : 0) : { XY: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], XZ: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0], YZ: [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0] }[p.base || 'XY']; c.frame = mat34(m, poseMatrix([0, 0, ev(p.off || 0, 'Offset')], [ev(p.ax || 0) * RAD, ev(p.ay || 0) * RAD, 0])); }
          else if (f.type === 'thread' && p.tf) { if (body == null) throw new Error('There is no shaft or hole to thread yet'); env.ku = 1 / u; const T = this.threadOn(f, body, ev, env); c.thr = this.thr; c.frame = T.M; c.tool = T.tool; c.body = T.body; }
          else if (f.type === 'rib') {
            if (body == null) throw new Error('A rib needs a solid to stand on'); const M = c.frame = this.pose(p, ev, body, env) || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], t = ev(p.t, 'Thickness'), A = [ev(p.x1, 'Start X'), ev(p.y1, 'Start Y')], B = [ev(p.x2, 'End X'), ev(p.y2, 'End Y')], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (!(t > 0 && L > 0)) throw new Error('Thickness and length must be above 0');
            const R = this.reach(body, M), d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], w = [-d[1] * t / 2, d[0] * t / 2], e = p.walls ? R : 0, P0 = [A[0] - d[0] * e, A[1] - d[1] * e], P1 = [B[0] + d[0] * e, B[1] + d[1] * e];
            const slab = K.transform(K.extrude(this.faces([polyLoop([[P0[0] - w[0], P0[1] - w[1]], [P1[0] - w[0], P1[1] - w[1]], [P1[0] + w[0], P1[1] + w[1]], [P0[0] + w[0], P0[1] + w[1]]])], (x, y) => v3(x, y, -2 * R))[0], 0, 0, 2 * R), M);
            const mid = xf(M, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, -1e-3 * R]), S = this.solids(K.cut(slab, body)).filter(q => K.containsPoint(q, v3(...mid), 1e-6)); if (!S.length) throw new Error('The top of the rib is inside the solid. Raise it');
            const loose = K.getSubShapes(S[0], 'vertex').map(q => K.vertexPosition(q)).some(q => ixf(M, [q.x, q.y, q.z])[2] < -1.99 * R); if (loose) throw new Error('Part of the rib has nothing under it to stop at'); if (p.walls && K.getSubShapes(S[0], 'vertex').map(q => K.vertexPosition(q)).some(q => { const g = ixf(M, [q.x, q.y, q.z]); return Math.abs((g[0] - A[0]) * d[0] + (g[1] - A[1]) * d[1]) > R * 0.99; })) throw new Error('The rib reaches past the part without meeting a wall. Turn off Extend to walls');
            c.tool = { L: [S[0]], op: 'add' }; apply('add', [S[0]]);
          }
          else if (['fillet', 'chamfer', 'flange', 'draft', 'shell', 'round', 'planecut', 'viewcut', 'scale', 'thicken', 'moveface', 'delface'].includes(f.type)) { if (body == null) throw new Error('No solid yet'); env.warn = null; c.body = this.bodyOp(f, body, ev, env); if (env.warn) c.warn = env.warn; }
          else if (['lpattern', 'cpattern', 'fpattern', 'mirror'].includes(f.type)) {
            let ref = p.ref === 'body' ? (body == null ? null : { L: this.solids(body), op: 'add' }) : tools[p.ref]; if (!ref) throw new Error(p.ref === 'body' ? 'No solid yet' : 'Pick a feature above this one to repeat');
            { const more = p.ref === 'body' ? [] : (Array.isArray(p.refs) ? p.refs : []).filter(id => id !== p.ref); if (more.length) { const T = [ref, ...more.map(id => { if (!tools[id]) { const q = doc.features.find(x => x.id === id); throw new Error(q ? `${q.name} makes no shape of its own, so it cannot be repeated` : 'One of the features to repeat is gone'); } return tools[id]; })]; if (T.some(t => t.op === 'intersect')) throw new Error('A feature that keeps only what is shared cannot be repeated together with others'); const adds = T.filter(t => t.op !== 'cut').flatMap(t => t.L), cuts = T.flatMap(t => t.op === 'cut' ? t.L : t.also || []); ref = adds.length ? { L: adds, op: 'add', also: cuts.length ? cuts : undefined } : { L: cuts, op: 'cut' }; } }
            env.prev = body; const L = this.copies(f, ref.L, ev, env); c.tool = { L: [...ref.L, ...L], op: ref.op }; if (L.length) apply(ref.op, L); if (ref.also && !c.err) { const N = this.copies(f, ref.also, ev, env), was = body; c.tool.also = [...ref.also, ...N]; if (N.length) { body = c.body; apply('cut', N); body = was; } }
          } else {
            const M = this.pose(p, ev, body, env); c.frame = M || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; 
            env.M = c.frame; env.prev = body; env.bodyL = null; env.more = null; env.pts = null; env.cut = null; env.R = body == null ? null : this.reach(body, c.frame);
            const linked = f.sk?.shape === 'sketch' && f.sk.ents?.some(e => e.link), T = this.tool(linked ? { ...f, sk: { ...f.sk, ents: relink(f.sk.ents, body == null ? [] : this.loopsOn(body, c.frame), body != null && f.sk.ents.some(e => e.link?.pr) ? this.edgesOn(body, c.frame) : []) } } : f, ev, env); if (!T || !T.length) throw new Error('Unknown feature'); let L = this.move(T, M); c.ents = ev.ents; if (f.type !== 'thread') for (const s of L) if (!this.bulk(s)) throw new Error('Feature has no volume'); c.tool = { L, op: f.op }; if (f.type === 'thread') c.thr = this.thr; apply(f.op, L); if (env.cut) c.cut = { ...env.cut, w: env.cut.w * u, h: env.cut.h * u, t: env.cut.t * u, L: env.cut.L.map(q => ({ ...q, len: q.len * u })) }; if (env.pts) { const F = c.frame; c.holes = env.pts.map(([a, b]) => [0, 1, 2].map(i => (F[4 * i] * a + F[4 * i + 1] * b + F[4 * i + 3]) * u).concat([F[2], F[6], F[10]])); } }
        } catch (e) { if (/out of memory|memory access|unreachable/i.test(e.message)) throw e; c.err = nice(e); c.body = body; }
        if (env.on || env.more) c.refs = { ...(env.refs || { picks: [], drop: [] }), on: env.on, x: env.more }; else c.refs = env.refs; c.hl = env.hl; const keep = new Set([c.body, ...(c.tool?.L || []), ...(c.tool?.also || [])]); for (let h = mark; h < K.checkpoint(); h++) { if (env.skip && h >= env.skip[0] && h < env.skip[1]) continue; if (keep.has(h)) c.own.push(h); else try { K.release(h); } catch (e) { } }
        this.cache.set(key, c);
      }
      if (opts.sketches && c.frame && !c.err && (f.sk || f.type === 'rib')) opts.sketches.push({ id: f.id, name: f.name, M: c.frame, ents: c.ents, L: c.tool?.L || [] });
      c.used = this.tick; this.trail.push({ id: f.id, before: prev }); body = c.body; if (c.tool) tools[f.id] = c.tool; if (f.type === 'plane' && c.frame) env.planes[f.id] = c.frame; if (c.frame && !c.err) frames[f.id] = c.frame; if (c.err) errors[f.id] = c.err; else if (c.warn) warns[f.id] = c.warn; if (f.type === 'thread' && c.frame && !c.err) { const F = c.frame, q = f.p, N = x => { try { return String(x ?? '').trim() === '' ? '' : (ev(x) * u).toFixed(3); } catch (e) { return '?'; } }; threads.push({ o: [F[3] * u, F[7] * u, F[11] * u], n: [F[2], F[6], F[10]], sig: [q.size || 'M6', q.size === 'custom' ? N(q.d) : '', N(q.pitch), q.hand === 'left' ? 'left' : ''].join('|'), ...(c.thr ? { D: 2 * c.thr.rM * u, d: 2 * c.thr.rm * u, len: c.thr.L * u, inn: !!c.thr.cut } : {}) }); } if (c.cut && !c.err) cuts[f.id] = c.cut; if (c.holes && !c.err) holes[f.id] = c.holes; if (c.refs) refs[f.id] = c.refs; timing[f.id] = Math.round(performance.now() - t0);
      if (opts.ghost === f.id) { if (c.tool) ghost = c.tool.L; else if (prev != null && c.body !== prev && !c.err) mine = [prev, c.body]; hl = c.hl; frame = c.frame; ents = c.ents; before = prev; }
    }
    this.last = body; this.evict(); const sm = m => m && m.map((v, i) => i % 4 === 3 ? v * u : v), out = { engine: 'exact', frames, frame: sm(frame), ents, planes: Object.entries(env.planes).map(([id, m]) => ({ id, m: sm(m) })), errors, varErrors, values, timing, refs, holes, warns, cuts, threads, mesh: null, ghost: null, stats: null, hl: hl ? new Float32Array(hl.map(v => v * u)) : null }, mark = K.checkpoint();
    if (body != null) {
      const A0 = this.analyse(body, env.q), A = { ...A0, pos: A0.pos.slice(), tri: A0.tri.slice(), lines: A0.lines.slice() }, S = a => { if (u !== 1) for (let i = 0; i < a.length; i++) a[i] *= u; return a; }, so = this.solids(body), b = this.bb(body);
      out.mesh = { pos: S(A.pos), tri: A.tri }; out.lines = S(A.lines); out.sharp = A.sharp; out.er = A.er.slice(); out.fid = Uint32Array.from(A.tf);
      const vk = doc.features[0]?.id || '', V = () => { const t = performance.now(), v = K.getVolume(body) * u ** 3, d = performance.now() - t; if (d > 1 || !this.volMs.has(vk)) this.volMs.set(vk, d); return v; }, rough = !opts.exact && this.volMs.get(vk) > 120 && !K.volKnown(body); // the exact volume of a free-form body can take a second: give a close one now, the app asks for the exact one when nothing else is going on
      out.stats = { volume: rough ? triVol(A) : V(), ...(rough ? { rough: true } : {}), area: K.getSurfaceArea(body) * u * u, tris: A.tri.length / 3, parts: so.length, bb: { min: mul(b.min, u), max: mul(b.max, u) }, faces: K.subShapeCount(body, 'face'), open: A.open };
      if (mine) try { const F = this.madeBy(body, A, mine), E = A.edges.filter(c => c.f.some(q => F.has(q))); if (F.size) { out.mine = Uint32Array.from(F); out.mineL = new Float32Array(E.flatMap(c => c.pts.slice(1).flatMap((p, i) => [...c.pts[i], ...p])).map(v => v * u)); } } catch (e) { /* only a help for the eye */ }
      if (ghost) { let src = doc.features.find(q => q.id === opts.ghost); for (let k = 0; k < 5 && src && ['lpattern', 'cpattern', 'fpattern', 'mirror'].includes(src.type) && src.p.ref !== 'body'; k++) { const r = src.p.ref; src = doc.features.find(q => q.id === r); } const cutting = src?.op === 'cut' || ['hole', 'thread'].includes(src?.type); if (cutting && before != null) try { const e = 0.02 * len(sub(b.max, b.min)) + 0.2, B = this.bb(before), box = K.makeBoxFromCorners(v3(...B.min.map(q => q - e)), v3(...B.max.map(q => q + e))); ghost = ghost.flatMap(s => this.solids(K.common(s, box))); } catch (er) { } const g = ghost.map(s => this.analyse(s, env.q)), pos = [], tri = [], ln = []; let base = 0; const reach = len(sub(b.max, b.min)); for (const a of g) { for (let i = 0; i < a.pos.length; i++) pos.push(i % 3 === 2 && Math.abs(a.pos[i]) > 500 / u && Math.abs(a.pos[i]) > 4 * reach ? Math.sign(a.pos[i]) * reach : a.pos[i]); for (const t of a.tri) tri.push(t + base); base += a.pos.length / 3; ln.push(...a.lines); } out.ghost = { pos: S(new Float32Array(pos)), tri: new Uint32Array(tri) }; }
      if (opts.returnBody) out.body = u === 1 ? body : K.scale(body, O, u);
    }
    if (opts.edges2d && frame && before != null) { try { out.edges2d = this.edgesOn(before, frame); } catch (e) { out.edges2d = []; } } if (opts.outline && frame && before != null) { try { out.outline = this.outlineOn(before, frame, env); out.loops = this.loopsOn(before, frame); } catch (e) { } }
    if (!opts.returnBody) K.releaseSince(mark); return out;
  }
  // what a drawing on the model can show besides the solid: the centre lines of its round faces, and the sketches its steps were made from. All in mm
  looks(doc, meshes, fits) { return this.holding(() => {
    const K = this.K, mark = K.checkpoint(), u = unitK(doc.units), sketches = [], b = this.build(doc, { meshes, fits, returnBody: true, sketches }).body, axes = new Map(), out = [], r3 = v => Math.round(v * 1e3) / 1e3;
    if (b != null) for (const h of K.getSubShapes(b, 'face')) {
      const S = K.surfaceData(h); if (!['cylinder', 'cone', 'torus'].includes(S.kind)) continue; let d = norm(V3a(S.axis)); const p = V3a(S.location || S.center); if (d[2] < -1e-6 || (Math.abs(d[2]) <= 1e-6 && (d[1] < -1e-6 || (Math.abs(d[1]) <= 1e-6 && d[0] < 0)))) d = mul(d, -1);
      const foot = sub(p, mul(d, dot(p, d))), bb = this.bb(h); let lo = Infinity, hi = -Infinity; for (let i = 0; i < 8; i++) { const t = dot([i & 1 ? bb.max[0] : bb.min[0], i & 2 ? bb.max[1] : bb.min[1], i & 4 ? bb.max[2] : bb.min[2]], d); lo = Math.min(lo, t); hi = Math.max(hi, t); } const rad = S.radius || S.minorRadius || 0; { const w = [0, 1, 2].reduce((s, k) => s + Math.abs(d[k]) * Math.sqrt(Math.max(0, 1 - d[k] * d[k])), 0) * rad; if (hi - lo > 2.2 * w) { lo += w; hi -= w; } } // the box of a slanted face is longer than the face
      const k = [...foot, ...d].map(r3).join(), a = axes.get(k); if (a) { a.lo = Math.min(a.lo, lo); a.hi = Math.max(a.hi, hi); } else axes.set(k, { foot, d, lo, hi });
    }
    for (const a of axes.values()) { const e = 0.08 * (a.hi - a.lo) + 1.5; out.push(...add(a.foot, mul(a.d, a.lo - e)), ...add(a.foot, mul(a.d, a.hi + e))); }
    const sk = sketches.map(s => { const L = [], put = (p, q) => L.push(...xf(s.M, [p[0], p[1], 0]).map(v => v * u), ...xf(s.M, [q[0], q[1], 0]).map(v => v * u)), run = P => P.slice(1).forEach((q, i) => put(P[i], q));
      if (s.ents) for (const e of s.ents) { if (e.t === 'circle') run(Array.from({ length: 49 }, (_, i) => [e.c[0] + e.d / 2 * Math.cos(i * Math.PI / 24), e.c[1] + e.d / 2 * Math.sin(i * Math.PI / 24)])); else if (e.t === 'dot') { const [x, y] = e.pts[0], h = 1.2 / u; put([x - h, y], [x + h, y]); put([x, y - h], [x, y + h]); } else if (e.t === 'spline') { const P = splinePts(e); run(e.open ? P : [...P, P[0]]); } else if (e.pts) run(traced(e)); }
      if (!L.length) for (const t of s.L) for (const e of this.analyse(t, { q: [0.05 / u, 0.2] }).edges) { const P = e.pts.map(p => ixf(s.M, p)); if (P.every(p => Math.abs(p[2]) < 1e-5)) P.slice(1).forEach((q, i) => put(P[i], q)); } return { id: s.id, name: s.name, line: new Float32Array(L) }; }).filter(s => s.line.length);
    this.free(mark); return { axes: new Float32Array(out), sketches: sk };
  }); }
  // drop temporary shapes made since a mark, but never ones the step cache still owns
  free(mark) { const K = this.K, own = new Set(); for (const c of this.cache.values()) for (const h of c.own) own.add(h); for (const h of this.loose || []) own.add(h); for (let h = mark; h < K.checkpoint(); h++) if (!own.has(h)) try { K.release(h); } catch (e) { } }
  // while several parts are in hand, nothing they were built from may be thrown away
  holding(fn) { this.hold = (this.hold || 0) + 1; try { return fn(); } finally { this.hold--; if (!this.hold) this.evict(); } }
  evict() { if (this.hold) return; const live = new Set(), drop = []; for (const [k, c] of this.cache) { if (c.used < this.tick - 8 || (this.cache.size > 400 && c.used < this.tick - 1)) { drop.push(c); this.cache.delete(k); } else { live.add(c.body); for (const h of c.tool?.L || []) live.add(h); } } this.loose = [...(this.loose || []), ...drop.flatMap(c => c.own)].filter(h => { if (live.has(h)) return true; try { this.K.release(h); } catch (e) { } return false; }); }

  reach(body, M) { const b = this.bb(body), c = mul(add(b.min, b.max), 0.5); return 1.05 * (len(sub(b.max, b.min)) + len(sub(c, [M[3], M[7], M[11]]))) + 1; }
  // edges of the solid that lie in a working plane, in that plane's own X and Y: drawn behind a sketch
  outlineOn(body, M, env) { const A = this.analyse(body, env.q), out = []; for (const e of A.edges) { const L = e.pts.map(p => ixf(M, p)); if (L.every(p => Math.abs(p[2]) < 1e-3)) out.push(L.map(p => [+p[0].toFixed(4), +p[1].toFixed(4)])); } return out; }
  // outlines of the faces lying in a working plane as exact lines, arcs and circles, ready to copy into a sketch
  // every edge of the part as it lands on a sketch plane, looked at square on: lines, arcs, circles and curves. The same trace from two edges counts once
  edgesOn(body, M) {
    const K = this.K, n = [M[2], M[6], M[10]], r = v => +v.toFixed(6), out = [], seen = new Set(), flat = p => ixf(M, p).slice(0, 2).map(r), put = e => { const k = e.t === 'circle' ? 'o' + [...e.c, e.d].map(v => v.toFixed(3)) : (a => (a[0] > a[a.length - 1] ? a.reverse() : a).join('|') + (e.pts[0][3] ? Math.abs(e.pts[0][3]).toFixed(3) : ''))(e.pts.map(p => p.slice(0, 2).map(v => (+v.toFixed(3) || 0).toFixed(3)).join())); if (!seen.has(k)) { seen.add(k); out.push(e); } };
    for (const h of K.getSubShapes(body, 'edge').slice(0, 6000)) { let c; try { c = K.curveData(h); } catch (e) { continue; } const at = t => flat(V3a(K.curvePointAtParam(h, t))), a = at(c.first), b = at(c.last), m = at((c.first + c.last) / 2), d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (c.kind === 'line') { if (d > 1e-5) put({ t: 'path', pts: [[...a, 0], [...b, 0]] }); continue; }
      const ax = c.kind === 'circle' && (c.axis || c.normal) ? norm(V3a(c.axis || c.normal)) : null, C = ax ? flat(V3a(c.center)) : null, up = ax ? Math.abs(dot(ax, n)) : 0; if (ax && up > 1 - 1e-7) { if (d < 1e-6) put({ t: 'circle', c: C, d: r(2 * c.radius) }); else { const k = bulgeThrough(a, m, b); put({ t: 'path', pts: [[...a, 0, ...(k ? [+k.toFixed(9)] : [])], [...b, 0]] }); } continue; }
      if (ax && up < 1e-7) { const Q = Array.from({ length: 33 }, (_, i) => at(c.first + (c.last - c.first) * i / 32)), u = Q.reduce((s, p) => Math.hypot(p[0] - Q[0][0], p[1] - Q[0][1]) > Math.hypot(s[0] - Q[0][0], s[1] - Q[0][1]) ? p : s, Q[0]), l = Math.hypot(u[0] - Q[0][0], u[1] - Q[0][1]); if (l > 1e-5) { const T = Q.map(p => ((p[0] - Q[0][0]) * (u[0] - Q[0][0]) + (p[1] - Q[0][1]) * (u[1] - Q[0][1])) / l), lo = Q[T.indexOf(Math.min(...T))], hi = Q[T.indexOf(Math.max(...T))]; put({ t: 'path', pts: [[...lo, 0], [...hi, 0]] }); } continue; }
      if (ax && d < 1e-6) { put({ ...ellipse(C, c.radius, c.radius * up, Math.atan2(...flat2(M, cross(n, ax)).reverse()) * 180 / Math.PI) }); continue; } const N = 13, P = Array.from({ length: N }, (_, i) => at(c.first + (c.last - c.first) * i / (N - 1))).filter((p, i, A) => !i || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 1e-5); if (P.length > 2) put(Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 1e-5 ? { t: 'spline', pts: P.slice(0, -1).map(p => [...p, 0]) } : { t: 'spline', open: true, pts: P.map(p => [...p, 0]) }); }
    return out;
  }
  // the same for a feature that is being sketched: what the part looks like just before it
  edgesSeen(doc, meshes, id, fits) { return this.holding(() => { const o = this.build(doc, { meshes, fits, ghost: id, outline: true, returnBody: true, edges2d: true }); return o.edges2d || []; }); }
  loopsOn(body, M, only) {
    const K = this.K, n = [M[2], M[6], M[10]], o = [M[3], M[7], M[11]], out = [], r = p => p.map(v => +v.toFixed(6));
    for (const F of only ? [only] : K.getSubShapes(body, 'face')) {
      const D = K.surfaceData(F); if (D.kind !== 'plane' || Math.abs(Math.abs(dot(V3a(D.normal), n)) - 1) > 1e-7 || Math.abs(dot(sub(V3a(D.location), o), n)) > 1e-5) continue;
      for (const w of K.getSubShapes(F, 'wire')) {
        const S = K.getSubShapes(w, 'edge').map(e => { const c = K.curveData(e), at = t => ixf(M, V3a(K.curvePointAtParam(e, t))).slice(0, 2), L = K.wireframe(e, { deflection: only ? 0.002 : 0.02 }), P = []; for (let i = 0; i < L.points.length; i += 3) P.push(ixf(M, [L.points[i], L.points[i + 1], L.points[i + 2]]).slice(0, 2)); return { c, a: P[0], b: P[P.length - 1], m: at(c.pm ?? (c.first + c.last) / 2), P, cen: c.kind === 'circle' ? ixf(M, V3a(c.center)).slice(0, 2) : null }; });
        if (S.length === 1 && S[0].c.kind === 'circle') { out.push({ t: 'circle', c: r(S[0].cen), d: +(2 * S[0].c.radius).toFixed(6) }); continue; }
        const pts = []; let cur = null; const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-4, todo = S.slice(); let s = todo.shift(); if (todo.length && !todo.some(q => near(q.a, s.b) || near(q.b, s.b))) s = { ...s, a: s.b, b: s.a, P: s.P.slice().reverse() };
        while (s) { if (s.c.kind === 'line') pts.push([...r(s.a), 0]); else if (s.c.kind === 'circle') pts.push([...r(s.a), 0, bulgeThrough(s.a, s.m, s.b)]); else s.P.slice(0, -1).forEach(q => pts.push([...r(q), 0])); cur = s.b; const i = todo.findIndex(q => near(q.a, cur) || near(q.b, cur)); if (i < 0) break; const [t] = todo.splice(i, 1); s = near(t.a, cur) ? t : { ...t, a: t.b, b: t.a, P: t.P.slice().reverse() }; }
        if (!todo.length && pts.length >= 2) out.push({ t: 'poly', pts });
      }
    }
    return out;
  }
  // one flat face as outlines in mm, seen from outside the part, its longest straight side level and its corner at zero: for cutting
  // the sharp edges round a face, or only those of the outline nearest to q: a point on each, in the part's own units
  edgesRound(doc, meshes, q, loop, fits) { return this.holding(() => {
    const K = this.K, u = unitK(doc.units), mark = K.checkpoint(), o = this.build(doc, { meshes, fits, returnBody: true }), body = o.body; if (body == null) throw new Error('No solid yet'); const env = { u, q: { q: [0.05 / u, 0.2] }.q }, { list, bb, A } = this.faceList(body, env), r = this.match(list, [q], bb, Math.max(1, 0.02 * len(sub(bb.max, bb.min)))); if (r.lost.length) throw new Error('There is no face there');
    const g = r.hit[0], E = A.edges.filter(e => !e.smooth && (e.f[0] === g.i) !== (e.f[1] === g.i)), near = (P, t) => { let b = Infinity; for (let i = 1; i < P.length; i++) { const a = P[i - 1], v = sub(P[i], a), k = Math.max(0, Math.min(1, dot(sub(t, a), v) / (dot(v, v) || 1))); b = Math.min(b, len(sub(t, add(a, mul(v, k))))); } return b; }; let L = E;
    if (loop) { const W = K.getSubShapes(K.getSubShapes(body, 'face')[g.i], 'wire').map(w => K.getSubShapes(w, 'edge').map(e => { const F = K.wireframe(e, { deflection: 0.02 }).points, P = []; for (let i = 0; i < F.length; i += 3) P.push([F[i], F[i + 1], F[i + 2]]); return P; })), best = W.map(w => Math.min(...w.map(P => near(P, q)))), k = best.indexOf(Math.min(...best)), tol = 0.05 / u; L = E.filter(e => Math.min(...W[k].map(P => near(P, e.mid))) < tol); }
    const out = L.map(e => e.mid.map(v => +v.toFixed(6))); this.free(mark); return out;
  }); }
  faceFlat(doc, meshes, q, fits) { return this.holding(() => this._faceFlat(doc, meshes, q, fits)); }
  _faceFlat(doc, meshes, q, fits) {
    const K = this.K, body = this.build(doc, { meshes, fits, returnBody: true }).body, mark = K.checkpoint(); if (body == null) return null; const { list, A } = this.faceList(body, { q: [0.04, 0.2] }); let g = null, d = Infinity; for (const c of list) { const x = c.dist(q); if (x < d) { d = x; g = c; } } if (!g?.n) { this.free(mark); throw new Error('That face is not flat'); }
    const n = g.n[0], E = A.edges.filter(c => c.line && (c.f[0] === g.i || c.f[1] === g.i)).sort((a, b) => b.len - a.len)[0]; let x = E ? E.d : this.frameFrom(n, g.mid).filter((_, i) => i % 4 === 0).slice(0, 3); x = norm(sub(x, mul(n, dot(x, n)))); if (x[0] < -1e-9 || (Math.abs(x[0]) < 1e-9 && (x[1] < -1e-9 || (Math.abs(x[1]) < 1e-9 && x[2] < 0)))) x = mul(x, -1); const y = cross(n, x), o = g.mid, M = [x[0], y[0], n[0], o[0], x[1], y[1], n[1], o[1], x[2], y[2], n[2], o[2]];
    const L = this.loopsOn(body, M, K.getSubShapes(body, 'face')[g.i]), area = K.getSurfaceArea(K.getSubShapes(body, 'face')[g.i]); this.free(mark); if (!L.length) throw new Error('This face has no outline to write'); return { loops: L, area };
  }
  // what was tapped: the face or edge, and the feature that made it
  probe(doc, opts, q, tol) { return this.holding(() => this._probe(doc, opts, q, tol)); }
  _probe(doc, opts, q, tol) {
    const K = this.K, u = unitK(doc.units), o = this.build(doc, { ...opts, returnBody: true }), mark = K.checkpoint(); if (o.body == null) return null; const Q = mul(q, 1 / u), body = this.last; tol /= u; const env = { q: [0.04 / u, 0.2] };
    const { list, A } = this.faceList(body, env); let g = null, d = Infinity; for (const c of list) { const x = c.dist(Q); if (x < d) { d = x; g = c; } } if (!g) return null;
    let e = null, ed = tol; for (const c of A.edges) if (!c.smooth) { const x = segDist(Q, c.pts); if (x < ed) { ed = x; e = c; } }
    const f = K.getSubShapes(body, 'face')[g.i]; let P = Q; try { const r = K.projectPointOnFace(f, v3(...Q)); P = [r.x, r.y, r.z]; } catch (er) { } const V = K.makeVertex(...P); let owner = null;
    for (let i = this.trail.length - 1; i >= 0; i--) { const b = this.trail[i].before; if (b == null || K.distanceBetween(V, K.makeCompound(K.getSubShapes(b, 'face'))) > 1e-4 * Math.max(1, len(sub(A_bb(A).max, A_bb(A).min)))) { owner = this.trail[i].id; break; } }
    const line = (E) => new Float32Array(E.flatMap(c => c.pts.slice(1).flatMap((p, i) => [...c.pts[i], ...p])).map(v => v * u)), res = { owner, flat: !!g.n, n: g.n?.[0] || null, face: line(A.edges.filter(c => (c.f[0] === g.i) !== (c.f[1] === g.i))), edge: e ? line([e]) : null, p: P }; if (g.n) { const M = this.frameFrom(g.n[0], g.mid); res.local = ixf(M, P); res.M = M; } else { const R = this.roundOf(body, g); if (R) { const w = sub(P, R.c), x = dot(w, R.u), y = dot(w, R.v); const s = this.spanOf(body, g, R); res.round = { t: s, ang: Math.atan2(y, x) / RAD, y: dot(w, R.a), r: R.r, out: norm(add(mul(R.u, x), mul(R.v, y))) }; } }
    this.free(mark); return res;
  }
  // a face used by a mate: its exact plane or axis in the part's own mm axes, found again after size changes
  faceRef(doc, meshes, pick, fits) { return this.holding(() => this._faceRef(doc, meshes, pick, fits)); }
  _faceRef(doc, meshes, pick, fits) {
    const K = this.K, body = this.build(doc, { meshes, fits, returnBody: true }).body, mark = K.checkpoint(); if (body == null) return null; const { list, bb } = this.faceList(body, { q: [0.04, 0.2] }), r = this.match(list, [pick], bb, Math.max(1, 0.02 * len(sub(bb.max, bb.min)))); let out = null;
    if (!r.lost.length) { const g = r.hit[0], S = K.surfaceData(K.getSubShapes(body, 'face')[g.i]); out = g.n ? { type: 'plane', p: g.mid, n: g.n[0] } : S.axis ? { type: 'axis', p: V3a(S.location), n: norm(V3a(S.axis)) } : { type: 'other' }; out.ref = r.refs[0]; } this.free(mark); return out;
  }
  // Measure what was tapped, or the same things found again after a change. L: [{ doc, meshes, T: [x, y, z, rx, ry, rz], q (world mm) | ref, as }]
  // items: what each one is, its own values, and a ref to find it by; pair: how the two relate, each with the two points it runs between where there are any
  gauge(L, fits) { return this.holding(() => this._gauge(L, fits)); }
  _gauge(L, fits) {
    const K = this.K, mark = K.checkpoint(), I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], inv = M => { const R = [M[0], M[4], M[8], M[1], M[5], M[9], M[2], M[6], M[10]], t = [M[3], M[7], M[11]]; return [R[0], R[1], R[2], -(R[0] * t[0] + R[1] * t[1] + R[2] * t[2]), R[3], R[4], R[5], -(R[3] * t[0] + R[4] * t[1] + R[5] * t[2]), R[6], R[7], R[8], -(R[6] * t[0] + R[7] * t[1] + R[8] * t[2])]; }, dirBy = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[4] * v[0] + M[5] * v[1] + M[6] * v[2], M[8] * v[0] + M[9] * v[1] + M[10] * v[2]];
    const items = L.map(k => {
      const M = k.T ? poseMatrix(k.T.slice(0, 3), k.T.slice(3).map(a => a * RAD)) : I, q = k.q && xf(inv(M), k.q), R = this._mateRefs(k.doc, k.meshes, k.ref ? { ref: k.ref, show: true, H: true } : { q, tol: k.tol, H: true }, fits); if (!R) return null; /* a small face keeps its middle for itself: the edges round it reach in by no more than a sixth of its size */ if (k.lim && R.face?.H && !k.ref) { try { const s = Math.sqrt(this.K.getSurfaceArea(R.face.H)) / 6; k = { ...k, lim: { point: Math.min(k.lim.point, s), edge: Math.min(k.lim.edge, s) } }; } catch (e) { } } const as = k.as && R[k.as] ? k.as : ['point', 'edge', 'face'].find(w => R[w] && (w === 'face' || k.ref || !k.lim || R[w].d <= k.lim[w])) || (R.edge ? 'edge' : 'point'), r = R[as]; if (!r) return null; const h = r.H, vals = [], out = { as, alt: ['face', 'edge', 'point'].filter(w => R[w]), what: r.what, k: r.k, circ: r.circ, r: r.r, ref: r.now || r.ref, line: r.line, tri: r.tri, M };
      if (as === 'point') { const p = xf(M, r.p); vals.push(['X', p[0], 'l'], ['Y', p[1], 'l'], ['Z', p[2], 'l']); } if (as === 'edge') { const len0 = K.curveLength(h); if (r.k === 'line') vals.push(['Length', len0, 'l']); else if (r.circ) { vals.push(['Diameter', 2 * r.r, 'l'], ['Radius', r.r, 'l'], ['Length', len0, 'l']); const C = K.curveData(h), sw = Math.abs(C.last - C.first); if (sw < TAU - 1e-6) vals.push(['Arc angle', sw / RAD, 'a']); { const c = xf(M, r.p); vals.push(['Centre X', c[0], 'l'], ['Centre Y', c[1], 'l'], ['Centre Z', c[2], 'l']); } } else vals.push(['Length', len0, 'l']); out.len = len0; }
      if (as === 'face') { const a = K.getSurfaceArea(h), per = r.per ?? 0; if (r.k === 'axis' && r.r) vals.push(['Diameter', 2 * r.r, 'l'], ['Radius', r.r, 'l']); if (r.k === 'ball') { const c = xf(M, r.p); vals.push(['Diameter', 2 * r.r, 'l'], ['Radius', r.r, 'l'], ['Centre X', c[0], 'l'], ['Centre Y', c[1], 'l'], ['Centre Z', c[2], 'l']); } if (r.what === 'Cone') { const S = K.surfaceData(h); vals.push(['Included angle', 2 * Math.abs(S.semiAngle) / RAD, 'a']); if (r.ends?.length) vals.push(['Large diameter', r.ends[0], 'l']); if (r.ends?.length > 1) vals.push(['Small diameter', r.ends[r.ends.length - 1], 'l']); } if (r.what === 'Rounded face') { const S = K.surfaceData(h); if (S.minorRadius) vals.push(['Radius', S.minorRadius, 'l']); } vals.push(['Area', a, 's']); if (per > 0) vals.push(['Perimeter', per, 'l']); out.area = a; }
      out.vals = vals; out.p = r.p && xf(M, r.p); out.n = r.n && dirBy(M, r.n); out.h = K.transform(h, M); out.at = k.q || (r.at ? xf(M, r.at) : out.p); return out; });
    const pair = [], [a, b] = items; let gap = null, rounds = null; if (items.length === 2 && a && b) {
      const ln = x => x.k === 'line' || x.k === 'axis', pl = x => x.k === 'plane', cen = x => (x.k === 'axis' && x.r) || x.k === 'ball' || x.k === 'point', spot = x => x.k === 'point' || x.k === 'ball', add = (n, v, t, p, q) => pair.push([n, v, t, p, q]); const D = gap = K.distanceBetween(a.h, b.h);
      // the two closest points, by walking from one to the other and back from where each was tapped
      const near = (x, p) => { try { if (x.as === 'point') return x.p; const f = x.as === 'edge' ? K.projectPointOnEdge(x.h, v3(...p)) : K.projectPointOnFace(x.h, v3(...p)), o = f.point || f; return isFinite(o.x) ? [o.x, o.y, o.z] : null; } catch (e) { return null; } }; let P = null; for (const s of [a.at, b.at, a.p, b.p]) { if (!s) continue; let p = near(a, s), q = null; for (let i = 0; i < 60 && p; i++) { q = near(b, p); if (!q) break; const n = near(a, q); if (!n) { q = null; break; } const m = len(sub(n, p)); p = n; if (m < 1e-9) break; } if (p && q && Math.abs(len(sub(p, q)) - D) < 1e-5 * Math.max(1, D) + 1e-6) { P = [p, q]; break; } }
      let ang = null; if (a.n && b.n) { ang = Math.acos(Math.min(1, Math.abs(dot(a.n, b.n)))) / RAD; if (pl(a) !== pl(b)) ang = 90 - ang; } const par = ang != null && ang < 1e-4;
      if (par && pl(a) && pl(b)) { const w = dot(sub(b.p, a.p), a.n), s = P ? P[0] : a.at || a.p, e = add3(s, mul(a.n, dot(sub(b.p, s), a.n))); add('Between faces', Math.abs(w), 'l', s, e); }
      else if (par && (pl(a) || pl(b))) { const f = pl(a) ? a : b, x = f === a ? b : a, w = dot(sub(x.p, f.p), f.n); add(x.k === 'line' ? 'Edge to face' : 'Centre line to face', Math.abs(w), 'l', x.p, sub(x.p, mul(f.n, w))); if (x.r) { add('Nearest side to face', Math.abs(Math.abs(w) - x.r), 'l'); add('Farthest side to face', Math.abs(w) + x.r, 'l'); } }
      else if (par && ln(a) && ln(b)) { const w = sub(b.p, a.p), t = sub(w, mul(a.n, dot(w, a.n))), c = len(t), both = a.r && b.r; add(a.r || b.r ? (both ? 'Centre to centre' : 'Centre line to edge') : 'Between edges', c, 'l', a.p, add3(a.p, t)); if (both && c > 1e-9) { const g = Math.abs(a.r - b.r); if (c < g - 1e-9) { add('Thinnest wall', g - c, 'l'); add('Thickest wall', g + c, 'l'); } else { add('Nearest sides', Math.max(0, c - a.r - b.r), 'l'); add('Farthest sides', c + a.r + b.r, 'l'); } } if (both) { const up = Math.abs(dot(w, a.n)); if (a.circ && b.circ && up > 1e-9) { const row = ['Along the axis', up, 'l', a.p, add3(a.p, mul(a.n, dot(w, a.n)))]; c > 1e-9 ? pair.push(row) : pair.unshift(row); } if (c <= 1e-9 && Math.abs(a.r - b.r) > 1e-9) { const wall = ['Wall between them', Math.abs(a.r - b.r), 'l']; pair[0][0] === 'Along the axis' ? pair.push(wall) : pair.unshift(wall); } } }
      else if (ln(a) && ln(b) && a.n && b.n && (a.r || b.r) && !(a.circ && b.circ)) { const c = cross(a.n, b.n), l2 = dot(c, c), w = sub(b.p, a.p), s = dot(cross(w, b.n), c) / l2, t = dot(cross(w, a.n), c) / l2, p = add3(a.p, mul(a.n, s)), q = add3(b.p, mul(b.n, t)); add(a.r && b.r ? 'Between centre lines' : 'Centre line to edge', len(sub(p, q)), 'l', p, q); }
      else if ((a.k === 'ball' && pl(b)) || (b.k === 'ball' && pl(a))) { const f = pl(a) ? a : b, x = f === a ? b : a, w = dot(sub(x.p, f.p), f.n); add('Centre to face', Math.abs(w), 'l', x.p, sub(x.p, mul(f.n, w))); }
      else if ((spot(a) && ln(b) && !b.circ) || (spot(b) && ln(a) && !a.circ)) { const l = spot(b) ? a : b, x = l === a ? b : a, w = sub(x.p, l.p), t = sub(w, mul(l.n, dot(w, l.n))); add(x.k === 'ball' ? (l.r ? 'Centre to centre line' : 'Centre to edge') : l.r ? 'To centre line' : 'Square to edge', len(t), 'l', x.p, sub(x.p, t)); }
      else if (cen(a) && cen(b) && !(a.as === 'point' && b.as === 'point')) add('Centre to centre', len(sub(b.p, a.p)), 'l', a.p, b.p); else if ((a.k === 'point' && pl(b)) || (b.k === 'point' && pl(a))) { const f = pl(a) ? a : b, x = f === a ? b : a, w = dot(sub(x.p, f.p), f.n); add('Square to face', Math.abs(w), 'l', x.p, sub(x.p, mul(f.n, w))); } else if ((a.k === 'point' && ln(b)) || (b.k === 'point' && ln(a))) { const l = ln(a) ? a : b, x = l === a ? b : a, w = sub(x.p, l.p), t = sub(w, mul(l.n, dot(w, l.n))); add(l.r ? 'To centre line' : 'Square to edge', len(t), 'l', x.p, sub(x.p, t)); }
      const rim = a.circ && a.as === 'edge' && pl(b) ? a : b.circ && b.as === 'edge' && pl(a) ? b : null; if (rim && ang > 90 - 1e-4) { const f = rim === a ? b : a, w = dot(sub(rim.p, f.p), f.n); add('Rim to face', Math.abs(w), 'l', rim.p, sub(rim.p, mul(f.n, w))); }
      // round things can be measured from their centre, their near side or their far side, as seen along the axis
      { const rd = x => !!(x.r > 0 && (x.circ || x.k === 'axis' || x.k === 'ball')), drop = (v, n) => sub(v, mul(n, dot(v, n))), way = (R, X) => { const w = sub(X.p, R.p), ball = R.k === 'ball'; if (X.k === 'ball' && !ball) return drop(w, R.n); if (spot(X) || X.k === 'ball') return ball ? w : drop(w, R.n); if (rd(X)) return ball ? drop(w, X.n) : Math.abs(dot(R.n, X.n)) > 1 - 1e-8 ? drop(w, R.n) : null; if (pl(X)) return ball || Math.abs(dot(R.n, X.n)) < 1e-6 ? mul(X.n, dot(w, X.n)) : null; if (!ln(X)) return null; const c = ball ? 1 : Math.abs(dot(R.n, X.n)); return ball || c > 1 - 1e-8 ? drop(w, X.n) : c < 1e-6 ? drop(drop(w, R.n), X.n) : null; };
        const A = rd(a), B = rd(b), w = A ? way(a, b) : B ? (q => q && mul(q, -1))(way(b, a)) : null; if (w) { const d = len(w), ra = A ? a.r : 0, rb = B ? b.r : 0; if (d > 1e-7) { rounds = { d, ra, rb, w: mul(w, 1 / d), p: A ? a.p : sub(b.p, w) }; const at = (s, t) => { const p = add3(rounds.p, mul(rounds.w, s * ra)), q = add3(rounds.p, mul(rounds.w, d - t * rb)); return [Math.abs(d - s * ra - t * rb), 'l', p, q]; }, put = (n, r) => { const i = pair.findIndex(q => q[0] === n || q[0] === n.replace('sides', 'side to face')); if (i >= 0) { if (Math.abs(pair[i][1] - r[0]) < 1e-6) pair[i] = [pair[i][0], ...r]; } else pair.push([n, ...r]); }; if (!(A && B && d < Math.abs(ra - rb) - 1e-9)) { if (d >= ra + rb - 1e-9) put('Nearest sides', at(1, 1)); put('Farthest sides', at(-1, -1)); } } } }
      if (ang != null && !par) { add('Angle', ang, 'a'); if (ang < 90 - 1e-4) add('The other angle', 180 - ang, 'a'); } if (!pair.some(q => q[2] === 'l' && Math.abs(q[1] - D) < 1e-6)) add('Closest', D, 'l', ...(P || [])); const s = pair.find(q => q[3] && q[2] === 'l'), e = s ? sub(s[4], s[3]) : null; if (e) pair.push(['ΔX', Math.abs(e[0]), 'l'], ['ΔY', Math.abs(e[1]), 'l'], ['ΔZ', Math.abs(e[2]), 'l']); if (par) pair.push(['Parallel', null]);
    }
    if (items.length === 3 && items.every(i => i?.as === 'point')) { const [x, y, z] = items.map(i => i.p), at = (o, p, q) => { const u = sub(p, o), w = sub(q, o); return Math.acos(Math.max(-1, Math.min(1, dot(u, w) / (len(u) * len(w) || 1)))) / RAD; }; pair.push(['Angle at the second', at(y, x, z), 'a'], ['Angle at the first', at(x, y, z), 'a'], ['Angle at the third', at(z, x, y), 'a'], ['First to second', len(sub(y, x)), 'l', x, y], ['Second to third', len(sub(z, y)), 'l', y, z]); }
    if (items.length > 1 && items.every(i => i?.len != null)) pair.push(['Total length', items.reduce((s, i) => s + i.len, 0), 'l']); if (items.length > 1 && items.every(i => i?.area != null)) pair.push(['Total area', items.reduce((s, i) => s + i.area, 0), 's']); this.free(mark); return { items: items.map(i => i && (({ h, len, area, ...o }) => o)(i)), pair, gap, rounds };
  }
  // Sizes of a cut face: area, length round it, centre, and second moments about its own centre
  slice(doc, meshes, cut, fits) { return this.holding(() => {
    const K = this.K, mark = K.checkpoint(), o = this.build({ ...doc, features: [...doc.features, { id: '~cut', name: 'Cut', type: 'viewcut', op: '', p: { cut } }] }, { meshes, fits, returnBody: true }); if (o.errors['~cut']) throw new Error(o.errors['~cut']); const body = o.body; if (body == null) throw new Error('No solid yet');
    const q = cut.planes[cut.only ?? 0], n = norm(q.n), u = norm(Math.abs(n[2]) > 0.9 ? cross([0, 1, 0], n) : cross([0, 0, 1], n)), v = cross(n, u); let A = 0, per = 0, S = [0, 0], I = [0, 0, 0], k = 0;
    for (const f of K.getSubShapes(body, 'face')) { const D = K.surfaceData(f); if (D.kind !== 'plane' || Math.abs(Math.abs(dot(norm(V3a(D.normal)), n)) - 1) > 1e-6 || Math.abs(dot(sub(V3a(D.location), q.p), n)) > 1e-4) continue; k++;
      const L = K.getSubShapes(f, 'wire').map(w => chain(K.getSubShapes(w, 'edge').map(e => { per += K.curveLength(e); const W = K.wireframe(e, { deflection: 0.002, angularDeflection: 0.02 }), P = []; for (let i = 0; i < W.points.length; i += 3) { const a = sub([W.points[i], W.points[i + 1], W.points[i + 2]], q.p); P.push([dot(a, u), dot(a, v)]); } return P; }))).map(P => { let a = 0; P.forEach((p, i) => { const r = P[(i + 1) % P.length]; a += p[0] * r[1] - r[0] * p[1]; }); return { P, a: a / 2 }; }).sort((x, y) => Math.abs(y.a) - Math.abs(x.a));
      const exact = K.getSurfaceArea(f), poly = L.reduce((s, l, i) => s + (i ? -1 : 1) * Math.abs(l.a), 0), fit = poly > 0 ? exact / poly : 1; A += exact;
      L.forEach((l, i) => { const s = (i ? -1 : 1) * Math.sign(l.a) * fit; l.P.forEach((p, j) => { const r = l.P[(j + 1) % l.P.length], c = (p[0] * r[1] - r[0] * p[1]) * s; S[0] += c * (p[0] + r[0]) / 6; S[1] += c * (p[1] + r[1]) / 6; I[0] += c * (p[1] ** 2 + p[1] * r[1] + r[1] ** 2) / 12; I[1] += c * (p[0] ** 2 + p[0] * r[0] + r[0] ** 2) / 12; I[2] += c * (p[0] * r[1] + 2 * p[0] * p[1] + 2 * r[0] * r[1] + r[0] * p[1]) / 24; }); }); }
    if (!k || !(A > 0)) throw new Error('The cut does not go through the part here'); const c = [S[0] / A, S[1] / A], x = I[0] - A * c[1] ** 2, y = I[1] - A * c[0] ** 2, xy = I[2] - A * c[0] * c[1], m = (x + y) / 2, d = Math.hypot((x - y) / 2, xy); this.free(mark); return { area: A, per, faces: k, c: [0, 1, 2].map(i => q.p[i] + u[i] * c[0] + v[i] * c[1]), max: m + d, min: m - d, polar: x + y };
  }); }
  // What a tap could mean to a mate: the face there, and the edge or corner beside it. Given ref instead of q, the same one found again after a size change
  mateRefs(doc, meshes, o, fits) { return this.holding(() => this._mateRefs(doc, meshes, o, fits)); }
  _mateRefs(doc, meshes, { q, tol = 1, ref, show, H }, fits) {
    const K = this.K, body = this.build(doc, { meshes, fits, returnBody: true }).body, mark = H ? null : K.checkpoint(); if (body == null) return null; const { list, A, bb } = this.faceList(body, { q: [0.04, 0.2] }), far = Math.max(1, 0.02 * len(sub(bb.max, bb.min))), out = {};
    const seg = E => new Float32Array(E.flatMap(c => c.pts.slice(1).flatMap((p, i) => [...c.pts[i], ...p]))), find = (cands, t) => { if (!cands.length) return null; const r = this.match(cands, [ref || q], bb, t); const c = r.hit[0]; return c ? { c, ref: r.refs[0], now: { k: c.k, mid: c.mid, dir: c.dir, n: c.n, len: c.len, rad: c.rad, eb: c.eb, cv: c.cv, bb: [bb.min, bb.max] } } : null; };
    const V = () => { const P = new Map(), ek = p => p.map(x => Math.round(x * 1e3)).join(); for (const c of A.edges) { if (c.smooth) continue; const a = c.pts[0], b = c.pts[c.pts.length - 1]; if (ek(a) === ek(b)) continue; for (const p of [a, b]) { const g = P.get(ek(p)) || { p, n: 0, e: [] }; g.n++; g.e.push(c); P.set(ek(p), g); } } const EH = K.getSubShapes(body, 'edge'), joins = ([a, b], p) => { if (a.line || b.line) return false; { const out = c => { const P = c.pts, s = ek(P[0]) === ek(p), u = s ? sub(P[1], P[0]) : sub(P[P.length - 2], P[P.length - 1]); return norm(u); }, k = c => K.curveData(EH[c.i]).kind; if (k(a) !== 'circle' && k(b) !== 'circle' && dot(out(a), out(b)) < -0.995) return true; } const x = K.curveData(EH[a.i]), y = K.curveData(EH[b.i]); return x.kind === 'circle' && y.kind === 'circle' && Math.abs(x.radius - y.radius) < 1e-6 && len(sub(V3a(x.center), V3a(y.center))) < 1e-6; }; /* where two pieces of one circle meet is not a corner */ return [...P.values()].filter(g => g.n > 1 && !(g.n === 2 && joins(g.e, g.p))).map(g => ({ k: 'pt', mid: g.p, len: 0, dist: x => len(sub(x, g.p)) })); };
    const E = () => A.edges.filter(e => !e.smooth).map(e => ({ e, k: e.line ? 'line' : 'curve', mid: e.mid, dir: e.d, n: e.line ? [e.n1, e.n2] : null, len: e.len, cv: e.convex, eb: box(e.pts), dist: x => segDist(x, e.pts) }));
    if (!ref || ref.k === 'pt') { const h = find(V(), ref ? far : tol); if (h) out.point = { k: 'point', d: q && h.c.dist(q), p: h.c.mid, what: 'Corner', now: h.now, ref: h.ref, line: new Float32Array([...h.c.mid, ...h.c.mid]) }; }
    if (!ref || ref.k === 'line' || ref.k === 'curve') { const h = find(E(), ref ? far : tol); if (h) { const D = K.curveData(K.getSubShapes(body, 'edge')[h.c.e.i]), line = seg([h.c.e]); if (D.kind === 'line') out.edge = { k: 'line', d: q && h.c.dist(q), p: h.c.mid, n: norm(V3a(D.direction)), what: 'Edge', now: h.now, ref: h.ref, line }; else if (D.kind !== 'circle') { if (H) out.edge = { k: 'curve', d: q && h.c.dist(q), p: h.c.mid, what: 'Curve', now: h.now, ref: h.ref, line }; } else out.edge = { k: 'axis', circ: true, d: q && h.c.dist(q), p: V3a(D.center), n: norm(V3a(D.axis)), r: D.radius, what: 'Round edge', now: h.now, ref: h.ref, line }; if (!ref && D.kind === 'circle') for (const i of h.c.e.f) { const g = list.find(c => c.i === i && !c.n), S = g && K.surfaceData(K.getSubShapes(body, 'face')[i]); if (S?.kind === 'cylinder' && Math.abs(S.radius - D.radius) < 1e-6) { const e = this.slotEnd(body, list, A, g, S); if (e) out.edge.end = e; } } } }
    if (!ref || ref.k === 'flat' || ref.k === 'round') { const h = find(list, ref ? far : Infinity); if (h) { const g = h.c, S = K.surfaceData(K.getSubShapes(body, 'face')[g.i]), line = seg(A.edges.filter(c => (c.f[0] === g.i) !== (c.f[1] === g.i))), b = { now: h.now, ref: h.ref, line, at: g.mid, tri: ref && !show ? undefined : new Float32Array(g.T.flatMap(t => [...t[0], ...t[1], ...t[2]])) }; if (g.n) out.face = { ...b, k: 'plane', p: g.mid, n: g.n[0], what: 'Flat face' }; else if (S.kind === 'sphere') out.face = { ...b, k: 'ball', p: V3a(S.location), r: S.radius, what: 'Ball' }; else if (S.kind === 'torus' && H) out.face = { ...b, k: 'other', p: g.mid, what: 'Rounded face' }; else if (S.axis) { out.face = { ...b, k: 'axis', p: V3a(S.location), n: norm(V3a(S.axis)), what: S.kind === 'cylinder' ? 'Round face' : S.kind === 'cone' ? 'Cone' : 'Turned face' }; if (S.kind === 'cylinder') { out.face.r = S.radius; if (!ref) out.face.end = this.slotEnd(body, list, A, g, S); } } } }
    if (H) { if (out.edge) out.edge.H = K.getSubShapes(body, 'edge')[find(E(), ref ? far : tol).c.e.i]; if (out.face || (!out.face && (!ref || ref.k === 'flat' || ref.k === 'round'))) { const h = find(list, ref ? far : Infinity); if (h) { out.face ||= { k: 'other', p: h.c.mid, what: 'Curved face', now: h.now, ref: h.ref, line: seg(A.edges.filter(c => (c.f[0] === h.c.i) !== (c.f[1] === h.c.i))), tri: new Float32Array(h.c.T.flatMap(t => [...t[0], ...t[1], ...t[2]])) }; out.face.H = K.getSubShapes(body, 'face')[h.c.i]; const EH = K.getSubShapes(body, 'edge'), rim = A.edges.filter(c => (c.f[0] === h.c.i) !== (c.f[1] === h.c.i)); out.face.per = rim.reduce((s, c) => s + K.curveLength(EH[c.i]), 0); if (out.face.what === 'Cone') out.face.ends = [...new Set(rim.map(c => K.curveData(EH[c.i])).filter(D => D.kind === 'circle').map(D => +(2 * D.radius).toFixed(6)))].sort((x, y) => y - x); } } if (out.point) out.point.H = K.makeVertex(...out.point.p); return out; }
    this.free(mark); return out;
  }
  // from the rim of a counterbore or countersink down to the edge a screw of this size really sits on: a spot on that edge
  stepIn(doc, meshes, { p, n, r }, lo, hi, fits) { return this.holding(() => {
    const K = this.K, body = this.build(doc, { meshes, fits, returnBody: true }).body, mark = K.checkpoint(); if (body == null) return null; let best = null, far = Infinity; const a = norm(n);
    for (const e of K.getSubShapes(body, 'edge')) { const D = K.curveData(e); if (D.kind !== 'circle' || D.radius >= r - 1e-4 || 2 * D.radius < lo || 2 * D.radius > hi || Math.abs(dot(norm(V3a(D.axis)), a)) < 0.99999) continue; const w = sub(V3a(D.center), p), t = dot(w, a); if (len(sub(w, mul(a, t))) > 1e-3 || Math.abs(t) >= far) continue; far = Math.abs(t); const u = norm(cross(a, Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])); best = add(V3a(D.center), mul(u, D.radius)); }
    this.free(mark); return best; }); }
  // every hole like the one picked: same size, same direction, opening at the same level. Used to put a bolt in each
  likeHoles(doc, meshes, ref, fits) { return this.holding(() => this._likeHoles(doc, meshes, ref, fits)); }
  _likeHoles(doc, meshes, ref, fits) {
    const K = this.K, body = this.build(doc, { meshes, fits, returnBody: true }).body, mark = K.checkpoint(); if (body == null) return null; const { list, A, bb } = this.faceList(body, { q: [0.04, 0.2] }), far = Math.max(1, 0.02 * len(sub(bb.max, bb.min))), F = K.getSubShapes(body, 'face'), E = K.getSubShapes(body, 'edge'), rings = [];
    for (const e of A.edges) { if (e.smooth || e.line) continue; const D = K.curveData(E[e.i]); if (D.kind !== 'circle') continue; const c = V3a(D.center), n = norm(V3a(D.axis)); if (rings.some(q => Math.abs(q.r - D.radius) < 1e-5 && len(sub(q.c, c)) < 1e-4)) continue; rings.push({ c, n, r: D.radius, f: e.f }); }
    const round = i => { const g = list.find(c => c.i === i && !c.n), S = g && K.surfaceData(F[i]); return S?.kind === 'cylinder' ? { g, r: S.radius, p: V3a(S.location), n: norm(V3a(S.axis)) } : null; }; let R = null;
    if (ref.k === 'line' || ref.k === 'curve') { const C = A.edges.filter(e => !e.smooth && !e.line).map(e => ({ e, k: 'curve', mid: e.mid, dir: e.d, n: null, len: e.len, cv: e.convex, eb: box(e.pts), dist: x => segDist(x, e.pts) })), h = this.match(C, [ref], bb, far).hit[0], D = h && K.curveData(E[h.e.i]); if (D?.kind === 'circle') R = { c: V3a(D.center), n: norm(V3a(D.axis)), r: D.radius }; }
    else { const h = this.match(list, [ref], bb, far).hit[0], S = h && round(h.i); if (S) { const own = rings.filter(q => q.f.includes(h.i) && Math.abs(q.r - S.r) < 1e-5); R = own[0] && { ...own[0], own: own.map(q => q.c) }; } }
    if (!R) { this.free(mark); return null; } const same = q => Math.abs(q.r - R.r) < 1e-4 && Math.abs(dot(q.n, R.n)) > 1 - 1e-7, lvl = c => Math.abs(dot(sub(c, R.c), R.n)) < 1e-3, out = [R.c]; for (const q of rings) if (same(q) && lvl(q.c) && !out.some(c => len(sub(c, q.c)) < 1e-3)) out.push(q.c); this.free(mark); return { r: R.r, n: R.n, pts: [out[0], ...out.slice(1).sort((a, b) => len(sub(a, R.c)) - len(sub(b, R.c)))] };
  }
  // the other round end of a slot: same size, same direction, joined to this one by flat sides
  slotEnd(body, list, A, g, S) {
    const K = this.K, F = K.getSubShapes(body, 'face'), next = i => new Set(A.edges.filter(c => c.f[0] === i || c.f[1] === i).map(c => c.f[0] === i ? c.f[1] : c.f[0])), mine = next(g.i), n = norm(V3a(S.axis)), p = V3a(S.location);
    for (const c of list) { if (c.n || c.i === g.i || Math.abs((c.rad || 0) - S.radius) > 1e-4) continue; const D = K.surfaceData(F[c.i]); if (D.kind !== 'cylinder' || Math.abs(dot(norm(V3a(D.axis)), n)) < 0.9999) continue; const w = sub(V3a(D.location), p), d = sub(w, mul(n, dot(w, n))), l = len(d); if (l < 1e-3) continue; const u = mul(d, 1 / l), other = next(c.i), sides = list.filter(f => f.n && mine.has(f.i) && other.has(f.i) && Math.abs(dot(f.n[0], u)) < 1e-3 && Math.abs(dot(f.n[0], n)) < 1e-3); if (sides.length >= 2) { const r = this.match([c], [c.mid], this.bb(body), Infinity); return { k: 'axis', p: V3a(D.location), n: norm(V3a(D.axis)), r: D.radius, what: 'Round face', ref: r.refs[0], line: new Float32Array(A.edges.filter(q => (q.f[0] === c.i) !== (q.f[1] === c.i)).flatMap(q => q.pts.slice(1).flatMap((x, i) => [...q.pts[i], ...x]))) }; } } return undefined;
  }
  // stress check of the solid: faces held, faces pushed. Everything goes out in mm, N and MPa
  stress(doc, meshes, q, fits, F, say) { return this.holding(() => {
    const K = this.K, u = unitK(doc.units), t0 = performance.now(), body = this.build(doc, { meshes, fits, returnBody: true }).body, mark = K.checkpoint(); if (body == null) throw new Error('No solid to check yet'); if (this.solids(body).length > 1) throw new Error('This part is in more than one piece. Join them first');
    const bb = this.bb(body), size = len(sub(bb.max, bb.min)), env = { q: [Math.max(0.0006 * size, 0.004 / u), 0.12] }, { list, A } = this.faceList(body, env), far = Math.max(1 / u, 0.02 * size); if (A.open) throw new Error('This shape has a gap in its surface, so it cannot be filled');
    const faces = P => new Set(P.map(r => { const h = this.match(list, [r], bb, far).hit[0]; if (!h) throw new Error('A chosen face is no longer there. Choose it again'); return h.i; })), at = i => [A.pos[3 * i] * u, A.pos[3 * i + 1] * u, A.pos[3 * i + 2] * u];
    const sides = S => { let n = [0, 0, 0], a = 0; for (let t = 0; t < A.tf.length; t++) if (S.has(A.tf[t])) { const [p, r, s] = [0, 1, 2].map(k => at(A.tri[3 * t + k])), c = mul(cross(sub(r, p), sub(s, p)), 0.5); n = add(n, c); a += len(c); } return { n, a }; };
    const loads = q.loads.map(l => { const S = faces(l.picks); if (l.force === undefined) return { faces: S, pressure: l.pressure }; const D = { '+X': [1, 0, 0], '-X': [-1, 0, 0], '+Y': [0, 1, 0], '-Y': [0, -1, 0], '+Z': [0, 0, 1], '-Z': [0, 0, -1] }[l.dir]; if (D) return { faces: S, force: mul(D, l.force) }; const { n, a } = sides(S), sg = l.dir === 'out' ? 1 : -1; return len(n) > 0.3 * a ? { faces: S, force: mul(norm(n), sg * l.force) } : { faces: S, pressure: -sg * l.force / a }; }), fix = faces(q.fix); // a force into a round face presses evenly all round
    const m = F.fill(Float64Array.from(A.pos, v => v * u), A.tri, q.want, A.edges.filter(e => !e.smooth).map(e => e.pts.map(p => mul(p, u)))); say?.(0.05); const r = F.solve(m, q.mat, t => A.tf[t], fix, loads, { say: p => say?.(0.1 + 0.9 * p) });
    const id = new Map(), tri = new Uint32Array(3 * r.skin.length); r.skin.forEach((f, i) => { for (let k = 0; k < 3; k++) { let j = id.get(f[k]); if (j === undefined) { j = id.size; id.set(f[k], j); } tri[3 * i + k] = j; } }); const n = id.size, X = new Float32Array(3 * n), U = new Float32Array(3 * n), vm = new Float32Array(n), held = []; for (const [v, j] of id) { for (let k = 0; k < 3; k++) { X[3 * j + k] = r.X[3 * v + k]; U[3 * j + k] = r.U[3 * v + k]; } vm[j] = r.vm[v]; if (r.held[v]) held.push([X[3 * j], X[3 * j + 1], X[3 * j + 2]]); }
    let top = 0, peak = 0, spot = null; const lim = (1.6 * m.h) ** 2; for (let j = 0; j < n; j++) { peak = Math.max(peak, vm[j]); if (vm[j] > top && !held.some(h => (h[0] - X[3 * j]) ** 2 + (h[1] - X[3 * j + 1]) ** 2 + (h[2] - X[3 * j + 2]) ** 2 < lim)) { top = vm[j]; spot = [X[3 * j], X[3 * j + 1], X[3 * j + 2]]; } } this.free(mark);
    const d = F.drape(Float64Array.from(A.pos, v => v * u), A.tri, r, 0.8 * m.h);
    return { ...d, top: top || peak, peak, spot, umax: r.umax, cells: r.cells, its: r.its, size: size * u, sum: r.sum, ms: Math.round(performance.now() - t0) }; }); }
  // picks: [{doc, meshes, T, q, tol}] in mm. Reports what each is, and how the two relate
  measure(picks, fits) { return this.holding(() => this._measure(picks, fits)); }
  _measure(picks, fits) {
    const K = this.K, mark = K.checkpoint(), R = picks.map(k => {
      let b = this.build(k.doc, { meshes: k.meshes, fits, returnBody: true }).body; if (b == null) throw new Error('Nothing to measure'); if (k.T) b = K.transform(b, poseMatrix(k.T.slice(0, 3), k.T.slice(3).map(a => a * RAD))); const { list, A } = this.faceList(b, { q: [0.02, 0.1] });
      const ends = new Map(), ek = p => p.map(x => Math.round(x * 1e3)).join(); for (const c of A.edges) { const x = ek(c.pts[0]), y = ek(c.pts[c.pts.length - 1]); if (x !== y) for (const z of [x, y]) ends.set(z, (ends.get(z) || 0) + 1); }
      let v = null, vd = k.tol; for (const h of K.getSubShapes(b, 'vertex')) { { const w = K.vertexPosition(h); if (!(ends.get(ek([w.x, w.y, w.z])) >= 2)) continue; } /* a seam point on a round edge is not a corner */ const p = K.vertexPosition(h), a = [p.x, p.y, p.z], d = len(sub(a, k.q)); if (d < vd) { vd = d; v = { h, a }; } } if (v) return { kind: 'Point', h: v.h, pt: v.a, vals: [['X', v.a[0], 'l'], ['Y', v.a[1], 'l'], ['Z', v.a[2], 'l']], line: new Float32Array([...v.a, ...v.a]) };
      let e = null, ed = k.tol; for (const c of A.edges) { const d = segDist(k.q, c.pts); if (d < ed) { ed = d; e = c; } }
      if (e) { const h = K.getSubShapes(b, 'edge')[e.i], C = K.curveData(h), L = K.curveLength(h), line = new Float32Array(e.pts.slice(1).flatMap((p, i) => [...e.pts[i], ...p])); if (C.kind === 'line') return { kind: 'Edge', h, dir: norm(V3a(C.direction)), pt: V3a(C.point), type: 'line', vals: [['Length', L, 'l']], line }; if (C.kind === 'circle') { const full = Math.abs(C.last - C.first) > TAU - 1e-6; return { kind: full ? 'Circle' : 'Arc', h, dir: norm(V3a(C.axis)), pt: V3a(C.center), type: 'axis', vals: [['Diameter', 2 * C.radius, 'l'], ['Radius', C.radius, 'l'], ...(full ? [] : [['Arc length', L, 'l'], ['Arc angle', Math.abs(C.last - C.first) / RAD, 'a']])], line }; } return { kind: 'Curve', h, vals: [['Length', L, 'l']], line }; }
      let g = null, d = Infinity; for (const c of list) { const x = c.dist(k.q); if (x < d) { d = x; g = c; } } const h = K.getSubShapes(b, 'face')[g.i], S = K.surfaceData(h), area = ['Area', K.getSurfaceArea(h), 's'], line = new Float32Array(A.edges.filter(c => (c.f[0] === g.i) !== (c.f[1] === g.i)).flatMap(c => c.pts.slice(1).flatMap((p, i) => [...c.pts[i], ...p])));
      if (g.n) return { kind: 'Flat face', h, dir: g.n[0], pt: g.mid, type: 'plane', vals: [area], line }; if (S.kind === 'cylinder') return { kind: 'Cylinder', h, dir: norm(V3a(S.axis)), pt: V3a(S.location), type: 'axis', vals: [['Diameter', 2 * S.radius, 'l'], ['Radius', S.radius, 'l'], area], line };
      if (S.kind === 'cone') return { kind: 'Cone', h, dir: norm(V3a(S.axis)), pt: V3a(S.location), type: 'axis', vals: [['Included angle', 2 * Math.abs(S.semiAngle) / RAD, 'a'], area], line }; if (S.kind === 'sphere') return { kind: 'Sphere', h, pt: V3a(S.location), type: 'point', vals: [['Diameter', 2 * S.radius, 'l'], area], line }; if (S.kind === 'torus') return { kind: 'Rounded face', h, vals: [['Radius', S.minorRadius, 'l'], area], line }; return { kind: 'Curved face', h, vals: [area], line };
    }), pair = [];
    if (R.length === 2) {
      const [a, b] = R, D = K.distanceBetween(a.h, b.h); pair.push(['Closest distance', D, 'l']); const pl = x => x.type === 'plane';
      if (a.dir && b.dir) { let g = Math.acos(Math.min(1, Math.abs(dot(a.dir, b.dir)))) / RAD; if (pl(a) !== pl(b)) g = 90 - g; if (g > 0.001) pair.push(['Angle', g, 'a']); else { pair.push(['Parallel', null]); const w = sub(b.pt, a.pt); if (pl(a) || pl(b)) { const n = pl(a) ? a.dir : b.dir; const t = Math.abs(dot(w, n)); if (Math.abs(t - D) > 1e-6) pair.push([a.type === 'axis' || b.type === 'axis' ? 'Axis to face' : 'Between planes', t, 'l']); } else { const t = len(sub(w, mul(a.dir, dot(w, a.dir)))); if (Math.abs(t - D) > 1e-6) pair.push(['Centre to centre', t, 'l']); } } }
      const P = x => x.kind === 'Point' || x.kind === 'Circle' || x.kind === 'Arc' || x.kind === 'Sphere'; if (P(a) && P(b)) { const w = sub(b.pt, a.pt).map(Math.abs); if (!pair.some(q => q[0] === 'Centre to centre') && !(a.kind === 'Point' && b.kind === 'Point')) pair.push(['Centre to centre', len(w), 'l']); pair.push(['ΔX', w[0], 'l'], ['ΔY', w[1], 'l'], ['ΔZ', w[2], 'l']); }
    }
    this.free(mark); return { items: R.map(({ kind, vals, line }) => ({ kind, vals, line })), pair };
  }
  // moments of inertia about the centre of mass, for a density of 1: the three axes and the principal ones, in mm^5
  inertia(doc, meshes, fits) { return this.holding(() => { const K = this.K, b = this.build(doc, { meshes, fits, returnBody: true }).body; if (b == null) throw new Error('Make a solid first'); const M = K.getInertia(b), c = K.getCenterOfMass(b); return { M, v: K.getVolume(b), c: [c.x, c.y, c.z], main: eigen3(M) }; }); }
  // a bent part laid flat. Sizes come back in mm
  unfold(doc, meshes, fits, k, base) { return this.holding(() => { const b = this.build(doc, { meshes, fits, returnBody: true }).body; if (b == null) throw new Error('Make a solid first'); const S = this.solids(b); if (S.length > 1) throw new Error('This part is more than one solid. A flat shape needs one'); return unfold(this, S[0], k, base); }); }
  // exact drawing views with visible and hidden lines: 2D curves in mm, X right and Y up
  project(items, views, fits) { return this.holding(() => this._project(items, views, fits)); }
  _project(items, views, fits) {
    const K = this.K, mark = K.checkpoint(), S = []; for (const it of items) { const b = this.build(it.doc, { meshes: it.meshes, fits, returnBody: true }).body; if (b == null) continue; it.places.forEach(T => S.push({ i: it.i, s: K.transform(b, poseMatrix(T.slice(0, 3), T.slice(3).map(a => a * RAD))) })); } if (!S.length) throw new Error('Nothing to draw');
    // round faces give the drawing its centre lines and centre marks
    const cy = new Map(), rounds = []; for (const it of items) { const b = this.build(it.doc, { meshes: it.meshes, fits, returnBody: true }).body; if (b == null || cy.has(it.i)) continue; const L = []; for (const f of K.getSubShapes(b, 'face')) { const D = K.surfaceData(f); if (D.kind !== 'cylinder' && D.kind !== 'cone') continue; const c = V3a(D.location), n = norm(V3a(D.axis)); let t0 = Infinity, t1 = -Infinity, r = 0; for (const e of K.getSubShapes(f, 'edge')) { const W = K.wireframe(e, { deflection: 0.05 }).points; for (let i = 0; i < W.length; i += 3) { const q = sub([W[i], W[i + 1], W[i + 2]], c), t = dot(q, n); t0 = Math.min(t0, t); t1 = Math.max(t1, t); r = Math.max(r, len(sub(q, mul(n, t)))); } } if (!(t1 > t0) || !(r > 0.4)) continue; if (D.kind === 'cylinder' && K.getSurfaceArea(f) / (r * (t1 - t0)) < 2.8) continue; const tip = (it.tips || []).find(q => Math.abs(q[0] - r) < 1e-4); let inn = false; try { const B = K.uvBounds(f), u = (B.uMin + B.uMax) / 2, v = (B.vMin + B.vMax) / 2, p = V3a(K.pointOnSurface(f, u, v)), N = V3a(K.surfaceNormal(f, u, v)), w = sub(p, c); inn = dot(N, sub(w, mul(n, dot(w, n)))) < 0; } catch (e) { } L.push({ c, n, t0, t1, r, ...(inn ? { inn } : {}), ...(tip ? { rp: tip[1] } : {}) }); } cy.set(it.i, { it, L }); }
    for (const { it, L } of cy.values()) for (const T of it.places) { const M = poseMatrix(T.slice(0, 3), T.slice(3).map(a => a * RAD)), rot = v => [0, 4, 8].map(i => M[i] * v[0] + M[i + 1] * v[1] + M[i + 2] * v[2]); for (const q of L) rounds.push({ ...q, c: xf(M, q.c), n: rot(q.n) }); }
    const centres = (d, x, y) => { const L = [], X = []; for (const q of rounds) { const e = dot(q.n, d), c = [dot(q.c, x), dot(q.c, y)]; if (Math.abs(e) > 0.99999) { if (!X.some(p => p.k === 'x' && Math.hypot(p.c[0] - c[0], p.c[1] - c[1]) < 1e-3 && (p.r = Math.max(p.r, q.r)) && (!q.inn || !p.h || p.h > q.r ? (q.inn && (p.h = q.r), true) : true))) X.push({ k: 'x', c, r: q.r, ...(q.inn ? { h: q.r } : {}) }); if (q.rp && !X.some(p => p.k === 'p' && Math.abs(p.r - q.rp) < 1e-6 && Math.hypot(p.c[0] - c[0], p.c[1] - c[1]) < 1e-3)) X.push({ k: 'p', c, r: q.rp }); } else if (Math.abs(e) < 1e-5) { let u = [dot(q.n, x), dot(q.n, y)], s = 1; if (u[0] < -1e-9 || (Math.abs(u[0]) < 1e-9 && u[1] < 0)) { u = [-u[0], -u[1]]; s = -1; } const o = c[0] * -u[1] + c[1] * u[0], b = c[0] * u[0] + c[1] * u[1], t = [b + s * q.t0, b + s * q.t1].sort((m, n) => m - n), g = L.find(p => Math.abs(p.o - o) < 1e-3 && Math.abs(p.u[0] - u[0]) + Math.abs(p.u[1] - u[1]) < 1e-5 && t[0] < p.t[1] + 25 && t[1] > p.t[0] - 25); if (g) { g.t = [Math.min(g.t[0], t[0]), Math.max(g.t[1], t[1])]; g.r = Math.max(g.r, q.r); } else L.push({ u, o, t, r: q.r }); if (q.rp) for (const d of [q.rp, -q.rp]) L.push({ u, o: o + d, t, r: q.r }); } } return [...X, ...L.map(p => ({ k: 'l', r: p.r, a: [p.u[0] * p.t[0] - p.u[1] * p.o, p.u[1] * p.t[0] + p.u[0] * p.o], b: [p.u[0] * p.t[1] - p.u[1] * p.o, p.u[1] * p.t[1] + p.u[0] * p.o] }))]; };
    const all = S.length > 1 ? K.makeCompound(S.map(q => q.s)) : S[0].s, B = this.bb(all), out = {}; const DIR = { front: [[0, -1, 0], [1, 0, 0]], back: [[0, 1, 0], [-1, 0, 0]], top: [[0, 0, 1], [1, 0, 0]], bottom: [[0, 0, -1], [1, 0, 0]], right: [[1, 0, 0], [0, 1, 0]], left: [[-1, 0, 0], [0, -1, 0]], iso: [norm([1, -1, 1]), norm([1, 1, 0])] };
    const curves = c => { if (!c) return []; const L = []; for (const e of K.getSubShapes(c, 'edge')) { const D = K.curveData(e), w = K.wireframe(e, { deflection: 0.02 }), P = []; for (let i = 0; i < w.points.length; i += 3) P.push([w.points[i], w.points[i + 1]]); if (P.length < 2) continue; let l = 0; for (let i = 1; i < P.length; i++) l += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (l < 1e-5) continue; const a = P[0], b = P[P.length - 1], ch = Math.hypot(b[0] - a[0], b[1] - a[1]); if (D.kind === 'circle') L.push({ k: 'c', c: [D.center.x, D.center.y], r: D.radius, full: Math.abs(D.last - D.first) > TAU - 1e-6, pts: P }); else if (ch > 1e-9 && P.every(p => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / ch < 1e-5)) { const t = P.map(p => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / ch), lo = P[t.indexOf(Math.min(...t))], hi = P[t.indexOf(Math.max(...t))]; L.push({ k: 'l', pts: [lo, hi] }); } else { const Q = corners(e, D) || P, c = roundish(Q); L.push(c || { k: 'p', pts: Q === P ? P : flow(Q) }); } } for (const c of L) if (c.k === 'c') smooth72(c); return whole(L); };
    // a circle is drawn as one, in steps of 5 degrees or finer, whatever points it came with
    const smooth72 = c => { const P = c.pts, A = P.map(p => Math.atan2(p[1] - c.c[1], p[0] - c.c[0])); let t = 0; for (let i = 1; i < A.length; i++) { let w = A[i] - A[i - 1]; if (w > Math.PI) w -= TAU; if (w < -Math.PI) w += TAU; t += w; } if (c.full) t = Math.sign(t || 1) * TAU; const n = Math.max(P.length - 1, Math.ceil(Math.abs(t) / (TAU / 72)), 2), a = P[0], b = P[P.length - 1]; c.pts = Array.from({ length: n + 1 }, (_, i) => !i ? a : i === n ? b : [c.c[0] + c.r * Math.cos(A[0] + t * i / n), c.c[1] + c.r * Math.sin(A[0] + t * i / n)]); };
    // a curve that is neither line nor circle comes back as a chain of short straight pieces; its corners lie on the true curve, so it is drawn through them
    const corners = (e, D) => { if (!/spline/i.test(D.kind || '')) return null; try { const N = K.getNurbsCurveData(e); if (N.degree !== 1) return null; const p = N.poles, o = []; if (p.length && typeof p[0] === 'number') for (let i = 0; i + 1 < p.length; i += 3) o.push([p[i], p[i + 1]]); else for (const q of p) o.push([q.x, q.y]); return o.length > 4 ? o : null; } catch (x) { return null; } };
    const flow = P => { const o = [P[0]], n = P.length, loop = Math.hypot(P[0][0] - P[n - 1][0], P[0][1] - P[n - 1][1]) < 1e-6, g = i => loop ? P[(i + n - 1) % (n - 1)] : P[Math.max(0, Math.min(n - 1, i))], bend = i => { const a = g(i - 1), b = P[i], c = g(i + 1), u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]]; return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) > 0.9; }; for (let i = 0; i < n - 1; i++) { const b = P[i], c = P[i + 1], a = bend(i) ? b : g(i - 1), d = bend(i + 1) ? c : g(i + 2), k = 5, L = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, m = (p, q, r) => { const l = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1; return [(r[0] - p[0]) / l * L, (r[1] - p[1]) / l * L]; }, s = m(a, b, c), t = m(b, c, d); for (let j = 1; j <= k; j++) { const x = j / k, h1 = 2 * x ** 3 - 3 * x * x + 1, h2 = x ** 3 - 2 * x * x + x, h3 = -2 * x ** 3 + 3 * x * x, h4 = x ** 3 - x * x; o.push(j === k ? c : [h1 * b[0] + h2 * s[0] + h3 * c[0] + h4 * t[0], h1 * b[1] + h2 * s[1] + h3 * c[1] + h4 * t[1]]); } } return o; };
    // a hole drilled into a round shaft has a rim that is no circle, but looks like one from straight above: draw and size it as one
    const roundish = P => { if (P.length < 6) return null; const a = P[0], b = P[Math.floor(P.length / 3)], c = P[Math.floor(2 * P.length / 3)], d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(d) < 1e-6) return null; const q = p => p[0] * p[0] + p[1] * p[1], x = (q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / d, y = (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / d, R = P.map(p => Math.hypot(p[0] - x, p[1] - y)), r = R.reduce((s, v) => s + v, 0) / R.length; if (!(r < 500) || R.some(v => Math.abs(v - r) > 2e-3)) return null; let t = 0; for (let i = 1; i < P.length; i++) { let w = Math.atan2(P[i][1] - y, P[i][0] - x) - Math.atan2(P[i - 1][1] - y, P[i - 1][0] - x); if (w > Math.PI) w -= TAU; if (w < -Math.PI) w += TAU; t += w; } return Math.abs(t) > 0.35 ? { k: 'c', c: [x, y], r: +r.toFixed(4), full: Math.abs(t) > TAU - 1e-2, w: Math.abs(t), pts: P } : null; };
    const whole = L => { const G = L.filter(c => c.k === 'c' && c.w && !c.full); if (G.length < 2) return L; const gone = new Set(), add = []; for (const c of G) { if (gone.has(c)) continue; const M = G.filter(q => !gone.has(q) && Math.abs(q.r - c.r) < 2e-3 && Math.hypot(q.c[0] - c.c[0], q.c[1] - c.c[1]) < 4e-3); if (M.length > 1 && M.reduce((s, q) => s + q.w, 0) > TAU - 0.02) { M.forEach(q => gone.add(q)); add.push({ k: 'c', c: c.c, r: c.r, full: true, pts: Array.from({ length: 73 }, (_, i) => [c.c[0] + c.r * Math.cos(i * TAU / 72), c.c[1] + c.r * Math.sin(i * TAU / 72)]) }); } } return gone.size ? [...L.filter(c => !gone.has(c)), ...add] : L; };
    for (const v of views) {
      let shape = all, sec = null, name = v.name; const front = []; const [d, x] = v.d ? [norm(v.d), norm(v.x)] : DIR[name === 'section' ? (v.axis === 'X' ? 'right' : v.axis === 'Z' ? 'top' : 'front') : name], y = cross(d, x);
      if (name === 'section' || v.at) { const at = v.at || mul(d, v.pos * (d[0] + d[1] + d[2] > 0 ? 1 : -1)), p0 = v3(...at), nb = v3(...mul(d, -1)); sec = []; const parts = [], whole = new Set(v.whole || []); // a stepped cut keeps what lies behind a folded wall: the wall seen from its end, pulled right through
        const far = 4 * (len(sub(B.max, B.min)) + Math.max(...B.max.map(Math.abs), ...B.min.map(Math.abs))) + 10, W = v.steps?.length > 2 ? [[-far, v.steps[0][1]], ...v.steps, [far, v.steps[v.steps.length - 1][1]], [far, -far], [-far, -far]] : null, levels = v.steps ? [...new Set(v.steps.map(q => q[1]))] : [dot(at, d)]; const keep = () => { if (!W) return K.halfSpace(p0, nb); const f = this.faces([polyLoop(W)], (a, b) => v3(...add(add(mul(x, a), mul(d, b)), mul(y, -far))))[0], z = mul(y, 2 * far); return K.extrude(f, z[0], z[1], z[2]); }; for (const q of S) { if (whole.has(q.i)) { const w = this.bb(q.s), low = d.reduce((t, c, k) => t + c * (c > 0 ? w.min[k] : w.max[k]), 0); if (low < dot(at, d) - 1e-4) { parts.push(q.s); const C = [w.min, w.max].flatMap(a => [w.min, w.max].flatMap(b => [w.min, w.max].map(c => [a[0], b[1], c[2]]))).map(p => [dot(p, x), dot(p, y)]); front.push(box(C)); } continue; } let kept = K.common(q.s, keep()); if (v.deep > 0) kept = K.common(kept, K.halfSpace(v3(...sub(at, mul(d, v.deep))), v3(...d))); const h = this.solids(kept); parts.push(...h); for (const s of h) for (const f of K.getSubShapes(s, 'face')) { const D = K.surfaceData(f); if (D.kind !== 'plane') continue; const l = V3a(D.location); if (Math.abs(Math.abs(dot(V3a(D.normal), d)) - 1) > 1e-6 || !levels.some(t => Math.abs(dot(l, d) - t) < 1e-5)) continue; const loops = K.getSubShapes(f, 'wire').map(w => chain(K.getSubShapes(w, 'edge').map(e => { const W = K.wireframe(e, { deflection: 0.02 }), P = []; for (let i = 0; i < W.points.length; i += 3) { const a = [W.points[i], W.points[i + 1], W.points[i + 2]]; P.push([dot(a, x), dot(a, y)]); } return P; }).filter(P => P.length > 1))); sec.push({ i: q.i, loops }); } } if (!parts.length) throw new Error('The section plane misses the part'); shape = parts.length > 1 ? K.makeCompound(parts) : parts[0]; }
      // a view cut open in one place: half of it, a quarter of it, or a box or circle down to a depth; what is hatched is where the cut went through material
      let open = null; if (v.bo && !sec) { const o = v.bo, C = [B.min, B.max].flatMap(a => [B.min, B.max].flatMap(b => [B.min, B.max].map(c => [a[0], b[1], c[2]]))), rg = u => { const t = C.map(p => dot(p, u)); return [Math.min(...t), Math.max(...t)]; }, [X0, X1] = rg(x), [Y0, Y1] = rg(y), [Z0, Z1] = rg(d), far = (X1 - X0 + Y1 - Y0 + Z1 - Z0) + 10, lev = o.z > 0 ? Z1 - o.z : (Z0 + Z1) / 2, mx = (X0 + X1) / 2, my = (Y0 + Y1) / 2, at3 = (a, b, c) => add(add(mul(x, a), mul(y, b)), mul(d, c)), whole = new Set(v.whole || []); let tool, caps, inR;
        if (o.k === 'q') { const i = 'XYZ'.indexOf(o.ax || 'Z'), J = [0, 1, 2].filter(j => j !== i), m = J.map(j => (B.min[j] + B.max[j]) / 2), g = J.map(j => d[j] < 0 ? -1 : 1), lo = [0, 0, 0], sz = [0, 0, 0]; lo[i] = B.min[i] - far; sz[i] = B.max[i] - B.min[i] + 2 * far; J.forEach((j, n) => { lo[j] = g[n] > 0 ? m[n] : m[n] - far; sz[j] = far; }); tool = K.makeBoxFromCorners(v3(...lo), v3(...lo.map((a, j) => a + sz[j]))); caps = J.map((j, n) => ({ n: [0, 1, 2].map(t => t === j ? 1 : 0), t: m[n] })); inR = () => true; }
        else if (o.k === 'ring') { const c = at3(o.a[0], o.a[1], lev); open = { c: o.a, r: o.r }; tool = K.transform(K.makeCylinder(o.r, far), [x[0], y[0], d[0], c[0], x[1], y[1], d[1], c[1], x[2], y[2], d[2], c[2]]); caps = [{ n: d, t: lev }]; inR = (a, b) => Math.hypot(a - o.a[0], b - o.a[1]) < o.r + 1e-3; }
        else { const R = o.k === 'box' ? [Math.min(o.a[0], o.b[0]), Math.min(o.a[1], o.b[1]), Math.max(o.a[0], o.b[0]), Math.max(o.a[1], o.b[1])] : [o.k === 'right' ? mx : X0 - 5, o.k === 'top' ? my : Y0 - 5, o.k === 'left' ? mx : X1 + 5, o.k === 'bottom' ? my : Y1 + 5]; open = { R, half: o.k !== 'box' }; tool = K.extrude(this.faces([polyLoop([[R[0], R[1]], [R[2], R[1]], [R[2], R[3]], [R[0], R[3]]])], (a, b) => v3(...at3(a, b, lev)))[0], ...mul(d, far)); caps = [{ n: d, t: lev }]; inR = (a, b) => a > R[0] - 1e-3 && a < R[2] + 1e-3 && b > R[1] - 1e-3 && b < R[3] + 1e-3; }
        const parts = []; sec = []; for (const q of S) { if (whole.has(q.i)) { parts.push(q.s); const w = this.bb(q.s), C = [w.min, w.max].flatMap(a => [w.min, w.max].flatMap(b => [w.min, w.max].map(c => [a[0], b[1], c[2]]))).map(p => [dot(p, x), dot(p, y)]); front.push(box(C)); continue; } const h = this.solids(K.cut(q.s, tool)); parts.push(...h); for (const s of h) for (const f of K.getSubShapes(s, 'face')) { const D = K.surfaceData(f); if (D.kind !== 'plane') continue; const l = V3a(D.location), N = V3a(D.normal); if (!caps.some(c => Math.abs(Math.abs(dot(N, c.n)) - 1) < 1e-6 && Math.abs(dot(l, c.n) - c.t) < 1e-5)) continue; const loops = K.getSubShapes(f, 'wire').map(w => chain(K.getSubShapes(w, 'edge').map(e => { const W = K.wireframe(e, { deflection: 0.02 }), P = []; for (let i = 0; i < W.points.length; i += 3) { const a = [W.points[i], W.points[i + 1], W.points[i + 2]]; P.push([dot(a, x), dot(a, y)]); } return P; }).filter(P => P.length > 1))); if (loops.length && loops.every(L => L.every(p => inR(...p)))) sec.push({ i: q.i, loops }); } } if (!parts.length) throw new Error('Nothing of the part is left in this view'); shape = parts.length > 1 ? K.makeCompound(parts) : parts[0]; }
      const P = K.projectEdges(shape, O, v3(...d), v3(...x)); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; const edge = [], vis = notOnCap(noJog(rimOff([...curves(P.visibleSharp), ...curves(P.visibleOutline)], open, edge), sec, v.steps), sec, front), hid = v.hidden ? behind(rimOff([...curves(P.hiddenSharp), ...curves(P.hiddenOutline)], open), vis) : [], gho = !v.hidden && v.refs ? behind(rimOff([...curves(P.hiddenSharp), ...curves(P.hiddenOutline)], open), vis) : null, /* not drawn, but sizes and cuts may hang on them */ smooth = v.tangent ? rimOff(curves(P.visibleSmooth), open) : []; const grow = p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }; for (const c of vis) { c.pts.forEach(grow); if (c.k === 'c') for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) { const q = [...c.c]; q[i] += s * c.r; if (c.full || c.pts.some((p, j) => j && (p[1 - i] - q[1 - i]) * (c.pts[j - 1][1 - i] - q[1 - i]) <= 0 && s * (p[i] - c.c[i]) > 0)) grow(q); } } /* the edge of a circle, not of the points along it */ const ex = this.bulge(shape, d, x, y, [x0, y0, x1, y1]); for (const q of ex) grow(q); out[v.id || name] = { vis, hid, ...(ex.length ? { ex } : {}), ...(gho?.length ? { gho } : {}), smooth, sec, ...(edge.length ? { open: rimOf(edge, open) } : {}), ax: centres(d, x, y), bb: [x0, y0, x1, y1] };
    }
    this.free(mark); return { views: out, bb: B };
  }

  // The outline of a free-form face that is almost flat can be missed when the view is worked out, and the part would read a little too small. Its true limits come from the faces themselves; returns the spots that stick out past the lines drawn
  bulge(shape, d, x, y, b) {
    const K = this.K; let F = []; try { F = K.getSubShapes(shape, 'face').filter(f => FREE(K, f)); } catch (e) { } if (!F.length) return [];
    const T = K.transform(F.length > 1 ? K.makeCompound(F) : F[0], [...x, 0, ...y, 0, ...d, 0]), B = this.bb(T), out = [], e = Math.max(1e-3, 2e-6 * Math.hypot(b[2] - b[0], b[3] - b[1])); if (!B.min.every(isFinite)) return out;
    for (const [i, s, v, was] of [[0, -1, B.min[0], b[0]], [1, -1, B.min[1], b[1]], [0, 1, B.max[0], b[2]], [1, 1, B.max[1], b[3]]]) { if (!((v - was) * s > e)) continue; let best = null, m = -Infinity; const P = K.meshShape(T, { linearDeflection: 0.05, angularDeflection: 0.2 }).positions; for (let k = 0; k < P.length; k += 3) if (P[k + i] * s > m) { m = P[k + i] * s; best = P[k + 1 - i]; } if (best !== null) out.push(i ? [best, v] : [v, best]); }
    return out;
  }

  // ----- assembly overlap, STEP -----
  extents(items, fits) { return this.holding(() => items.map(it => { const b = this.build(it.doc, { meshes: it.meshes, fits, returnBody: true }).body; return b == null ? null : this.bb(this.K.transform(b, poseMatrix(it.T.slice(0, 3), it.T.slice(3).map(a => a * RAD)))); })); }
  interfere(items, fits) { return this.holding(() => this._interfere(items, fits)); }
  _interfere(items, fits) {
    const K = this.K, cache = {}, thr = {}, S = [], res = []; const mark = K.checkpoint();
    for (const it of items) { if (!(it.key in cache)) { const o = this.build(it.doc, { meshes: it.meshes, fits, returnBody: true }); cache[it.key] = o.body ?? null; thr[it.key] = o.threads || []; } if (cache[it.key] == null) continue; const [x, y, z, a, b, c] = it.T; const m = K.transform(cache[it.key], poseMatrix([x, y, z], [a * RAD, b * RAD, c * RAD])); S.push({ m, bb: this.bb(m), it }); }
    // Same two parts in the same relative position are worked out once. Pairs with many faces (threads) go to a fine mesh check: exact surfaces take minutes there.
    const shown = new Map(), done = new Map(), nf = new Map(), faces = it => { if (!nf.has(it.key)) nf.set(it.key, K.subShapeCount(cache[it.key], 'face')); return nf.get(it.key); }, mesh = [], vols = new Map(), vol = it => { if (!vols.has(it.key)) vols.set(it.key, K.getVolume(cache[it.key])); return vols.get(it.key); }, pose = it => poseMatrix(it.T.slice(0, 3), it.T.slice(3).map(a => a * RAD)), rec = (A, B, v, mesh) => res.push({ a: A.it.id, b: B.it.id, la: A.it.label, lb: B.it.label, v, mesh, T: A.it.T }), seen = s => { try { if (res.length >= 60) return null; const q = this.tidy(s, false), a = q == null ? null : this.analyse(K.copy(q), [0.05, 0.3]); return a && { pos: a.pos, tri: a.tri }; } catch (e) { return null; } }; // what the two have in common, to light it up
    // most neighbours have boxes that overlap and surfaces that never meet: a quick look at their triangles settles those, and only the rest go to the exact surfaces
    const T = new Map(), tr = it => { let t = T.get(it.key); if (!t) { const a = this.analyse(K.copy(cache[it.key]), [0.04, 0.25]); T.set(it.key, t = tree(a.pos, a.tri)); } return t; };
    const clear = (A, B) => { const a = tr(A.it), b = tr(B.it), M = mat34(inv34(pose(A.it)), pose(B.it)), R = [M[0], M[1], M[2], M[4], M[5], M[6], M[8], M[9], M[10]], t = [M[3], M[7], M[11]]; if (!a.n || !b.n || cross2(a, b, R, t, 0.003)) return false; const ap = (m, v) => [0, 1, 2].map(i => m[4 * i] * v[0] + m[4 * i + 1] * v[1] + m[4 * i + 2] * v[2] + m[4 * i + 3]); return !within(a, ap(M, [...b.V.slice(0, 3)])) && !within(b, ap(inv34(M), [...a.V.slice(0, 3)])); };
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const A = S[i], B = S[j]; if ([0, 1, 2].some(k => A.bb.max[k] <= B.bb.min[k] + 1e-6 || B.bb.max[k] <= A.bb.min[k] + 1e-6)) continue;
      const k = A.it.key + '#' + B.it.key + '#' + mat34(inv34(pose(A.it)), pose(B.it)).map(v => Math.round(v * 1e4) + 0).join(); if (done.has(k)) { const d = done.get(k); if (typeof d === 'number') { if (d > 0.001) rec(A, B, d, shown.get(k)); } else d.also.push([A, B]); continue; }
      if (clear(A, B)) { done.set(k, 0); continue; }
      if (faces(A.it) + faces(B.it) > 90) { const d = { A: A.it, B: B.it, also: [[A, B]] }; done.set(k, d); mesh.push(d); continue; }
      // worked out in the first part's own axes, so parts that only touch stay exactly touching whichever way the assembly is turned
      const R = mat34(inv34(pose(A.it)), pose(B.it)).map((v, i) => { const n = i % 4 === 3 ? Math.round(v * 1e5) / 1e5 : Math.abs(v) < 2e-7 ? 0 : Math.abs(Math.abs(v) - 1) < 2e-7 ? Math.sign(v) : v; return Math.abs(n - v) < 6e-6 ? n : v; });
      const both = K.common(cache[A.it.key], K.transform(cache[B.it.key], R)), v = K.getVolume(both);
      if (v > 0.001 && v > 0.5 * Math.min(vol(A.it), vol(B.it))) { const d = { A: A.it, B: B.it, also: [[A, B]] }; done.set(k, d); mesh.push(d); continue; } // nearly all of a part inside another: check it a second way before saying so
      done.set(k, v); if (v > 0.001) { const m = seen(both); shown.set(k, m); rec(A, B, v, m); }
    }
    if (mesh.length) { const M = {}, need = new Set(mesh.flatMap(d => [d.A.key, d.B.key])); for (const k of need) { const a = this.analyse(K.copy(cache[k]), [0.008, 0.12]); M[k] = { pos: a.pos, tri: a.tri }; } res.mesh = { M, pairs: mesh.map(d => ({ a: d.A.key, b: d.B.key, TA: d.A.T, TB: d.B.T, also: d.also.map(([x, y]) => ({ a: x.it.id, b: y.it.id, la: x.it.label, lb: y.it.label, T: x.it.T })) })) }; }
    // the same thread on one line, in both parts: a bolt in its nut. They overlap when one is not turned to suit the other
    const ax = s => thr[s.it.key].map(t => { const M = pose(s.it), at = (v, k) => [0, 1, 2].map(i => M[4 * i] * v[0] + M[4 * i + 1] * v[1] + M[4 * i + 2] * v[2] + k * M[4 * i + 3]); return { o: at(t.o, 1), n: at(t.n, 0), sig: t.sig }; }), byId = new Map(S.map(s => [s.it.id, s])), touch = new Set(), pairs = [...res, ...(res.mesh?.pairs || []).flatMap(p => p.also)]; res.thr = [];
    for (const p of pairs) { touch.add(p.a); touch.add(p.b); const A = byId.get(p.a), B = byId.get(p.b); if (A && B && ax(A).some(a => ax(B).some(b => a.sig === b.sig && len(cross(a.n, b.n)) < 1e-3 && len(cross(sub(b.o, a.o), a.n)) < 0.05))) res.thr.push(p.a + ' ' + p.b); }
    // parts that nothing comes near: hanging in the air
    res.far = []; const t0 = performance.now(), gapOf = (A, B) => Math.hypot(...[0, 1, 2].map(k => Math.max(0, A.bb.min[k] - B.bb.max[k], B.bb.min[k] - A.bb.max[k]))), NEAR = 0.35; if (S.length > 1) for (const A of S) { if (touch.has(A.it.id)) continue; if (performance.now() - t0 > 6000) { res.farCut = true; break; } let g = Infinity; for (const [B, q] of S.filter(s => s !== A).map(s => [s, gapOf(A, s)]).sort((p, q) => p[1] - q[1])) { if (q >= g) break; if (q > NEAR) { g = q; break; } if (faces(A.it) + faces(B.it) > 160) { g = 0; break; } const d = K.distanceBetween(A.m, B.m); g = Math.min(g, typeof d === 'number' ? d : d.value ?? d.distance ?? 0); if (g <= NEAR) { touch.add(B.it.id); break; } } if (g > NEAR) res.far.push({ id: A.it.id, la: A.it.label, gap: g }); }
    this.free(mark); return res;
  }
  // items: [{doc, meshes, name, color:[r,g,b], places: [[x,y,z,rx,ry,rz]…]}]; one item without places is a single part
  exportStep(items, name, fits) { return this.holding(() => this._exportStep(items, name, fits)); }
  _exportStep(items, name, fits) {
    const K = this.K, bodies = items.map(it => { if (usesMesh(it.doc)) throw new Error(`${it.name} contains an imported mesh, which has no exact surfaces. Export it as 3MF or STL`); const o = this.build(it.doc, { meshes: it.meshes, fits, returnBody: true }); const er = Object.keys(o.errors).length; if (o.body == null) throw new Error(it.name + ' has no solid'); if (er) throw new Error(`${it.name} has ${er} feature${er > 1 ? 's' : ''} with a problem. Fix ${er > 1 ? 'them' : 'it'} before exporting STEP`); return o.body; });
    const rgb = c => typeof c === 'string' && /^#?[0-9a-f]{6}$/i.test(c) ? [1, 3, 5].map(i => parseInt(c.replace(/^#?/, '#').slice(i, i + 2), 16) / 255) : Array.isArray(c) ? (c.some(v => v > 1) ? c.map(v => Math.min(1, v / 255)) : c) : undefined; const D = K.createXCAFDocument(); try {
      D.setLengthUnit('mm'); if (!items[0].places) D.addShape(bodies[0], { name: items[0].name, color: rgb(items[0].color) });
      else { const root = D.addShape(K.makeCompound([]), { name, assembly: true }); items.forEach((it, i) => { const lb = D.addShape(bodies[i], { name: it.name, color: rgb(it.color) }); it.places.forEach((T, j) => D.addReference(root, lb, { name: it.places.length > 1 ? `${it.name} ${j + 1}` : it.name, matrix: poseMatrix(T.slice(0, 3), T.slice(3).map(a => a * RAD)) })); }); }
      return D.exportSTEP({ unit: 'mm', schema: 'AP214' });
    } finally { D.close(); }
  }
  // A STEP file as it was put together: each different solid once, and where every copy of it stands. { parts: [{ name, color, bytes, vol }], root: { name, kids: [{ p, M } | { a, M }] }, subs: [{ name, kids }] }
  importStep(buffer) {
    const K = this.K, mark = K.checkpoint(), text = new TextDecoder().decode(buffer), ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], dull = n => !n || /^(solid|compound|compsolid|shell|part|body|unnamed|none|=>.*|open cascade.*)$/i.test(n.trim());
    const parts = [], subs = [], hs = [], byP = new Map(), byA = new Map(), one = (L, name, color) => { hs.push(L); return parts.push({ name, color, bytes: K.toBREPBinary(L.length > 1 ? K.makeCompound(L) : L[0]), n: L.length }) - 1; };
    const boxes = L => { const t = [0, 0, 0, 0, 0, 0]; for (const b of L) { const q = K.getBoundingBox(b, { precise: false }); [q.xmin, q.ymin, q.zmin, q.xmax, q.ymax, q.zmax].forEach((v, i) => { t[i] += v; }); } return t; };
    let root = null, D = null;
    try {
      D = K.importXCAFFromSTEP(text); const rigid = M => { const d = (a, b) => M[a] * M[b] + M[a + 4] * M[b + 4] + M[a + 8] * M[b + 8]; return Math.abs(d(0, 0) - 1) + Math.abs(d(1, 1) - 1) + Math.abs(d(2, 2) - 1) + Math.abs(d(0, 1)) + Math.abs(d(0, 2)) + Math.abs(d(1, 2)) < 1e-6 && M[0] * (M[5] * M[10] - M[6] * M[9]) - M[1] * (M[4] * M[10] - M[6] * M[8]) + M[2] * (M[4] * M[9] - M[5] * M[8]) > 0; };
      const kidsOf = (labels, nm, col, depth) => { const out = []; if (depth > 20) return out; for (const lb of labels) {
        const I = D.getLabelInfo(lb), L = D.getLocation(lb), M = L.length >= 12 && I.isComponent ? [...L].slice(0, 12) : ID, ref = I.isComponent ? D.getReferredLabel(lb) : null, R = ref != null ? D.getLabelInfo(ref) : I, tgt = ref ?? lb, c = I.hasColor ? I.color : R.hasColor ? R.color : col, own = !dull(R.name) ? R.name : !dull(I.name) ? I.name : '', name = own || nm, below = R.isAssembly ? D.getChildren(tgt) : [], key = tgt + '|' + (c ? [...c].join() : '');
        if (!rigid(M)) throw new Error('scaled'); if (below.length) { let a = byA.get(key); if (a == null) { const kids = kidsOf(below, name, c, depth + 1); a = kids.length === 1 && kids[0].p != null && kids[0].plain ? { q: kids[0] } : { a: subs.push({ name, kids }) - 1 }; byA.set(key, a); } if (a.q) out.push({ p: a.q.p, M: mat34(M, a.q.M) }); else if (subs[a.a].kids.length) out.push({ a: a.a, M }); continue; }
        if (R.shapeHandle == null) continue; if (!byP.has(key)) { const L = this.solids(R.shapeHandle); byP.set(key, L.length ? one(L, name, c) : null); } if (byP.get(key) != null) out.push({ p: byP.get(key), M, ...(own ? {} : { plain: 1 }) }); } return out; }; // plain: a solid without a name of its own takes the name of the group it is alone in
      const top = D.getRoots(), kids = kidsOf(top, '', null, 0); root = { name: '', kids };
      const flat = (k, M) => k.flatMap(q => { const W = mat34(M, q.M); return q.a != null ? flat(subs[q.a].kids, W) : [[q.p, W]]; }), F = flat(kids, ID), held = parts.reduce((k, q) => k + q.n, 0) >= (text.match(/=\s*(MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS|FACETED_BREP)\s*\(/g) || []).length;
      // the same solids, in the same places, as the file read in one piece; a big file is not read a second time when nothing can have been left out
      const n = held ? top.flatMap(l => { const s = D.getLabelInfo(l).shapeHandle; return s == null ? [] : this.solids(s); }) : this.solids(K.importStep(buffer)), a = boxes(n), b = boxes(F.flatMap(([i, W]) => hs[i].map(h => K.transform(h, W)))), size = Math.max(1, ...a.map(v => Math.abs(v) / (n.length || 1)));
      if (F.reduce((k, [i]) => k + parts[i].n, 0) !== n.length || a.some((v, i) => Math.abs(v - b[i]) > 1e-4 * size * n.length)) root = null; // names and places could not be read safely: keep the geometry as it is
      D.close(); D = null;
    } catch (e) { root = null; try { D?.close(); } catch (x) { } }
    if (!root) { parts.length = 0; subs.length = 0; root = { name: '', kids: this.solids(K.importStep(buffer)).map(b => ({ p: one([b], '', null), M: ID })) }; }
    // one assembly that holds everything is the project itself
    while (root.kids.length === 1 && root.kids[0].a != null) { const { a, M } = root.kids[0]; root = { name: subs[a].name || root.name, kids: subs[a].kids.map(q => ({ ...q, M: mat34(M, q.M) })) }; }
    this.free(mark); if (!parts.length) throw new Error('This file has no solid bodies (it may hold only surfaces)'); return { parts, subs, root };
  }
}
const V3a = v => [v.x, v.y, v.z];
const xf = (M, p) => [0, 4, 8].map(i => M[i] * p[0] + M[i + 1] * p[1] + M[i + 2] * p[2] + M[i + 3]);
const ixf = (M, p) => { const q = [p[0] - M[3], p[1] - M[7], p[2] - M[11]]; return [0, 1, 2].map(j => M[j] * q[0] + M[4 + j] * q[1] + M[8 + j] * q[2]); };
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const segDist = (q, pts) => { let b = Infinity; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], v = sub(pts[i], a), t = Math.max(0, Math.min(1, dot(sub(q, a), v) / (dot(v, v) || 1))); b = Math.min(b, len(sub(q, add(a, mul(v, t))))); } return b; };
// Nothing lies in front of a cut face, so a line drawn across one is a slip of the hidden-line routine: take that piece out
// a hidden line that lies under a visible one is not drawn: only what sticks out from under it
function behind(hid, vis) {
  const V = vis.filter(c => c.k === 'l').map(({ pts: [a, b] }) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], l }; }), C = vis.filter(c => c.k === 'c');
  return hid.flatMap(c => { if (c.k === 'c') return C.some(q => Math.abs(q.r - c.r) < 1e-4 && Math.hypot(q.c[0] - c.c[0], q.c[1] - c.c[1]) < 1e-4 && (q.full || c.pts.every(p => q.pts.some(t => Math.hypot(t[0] - p[0], t[1] - p[1]) < 0.12 * c.r)))) ? [] : [c]; if (c.k !== 'l') return [c];
    const [a, b] = c.pts, l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let free = [[0, l]]; for (const q of V) { if (Math.abs(q.u[0] * u[1] - q.u[1] * u[0]) > 1e-6) continue; const w = [q.a[0] - a[0], q.a[1] - a[1]]; if (Math.abs(w[0] * u[1] - w[1] * u[0]) > 1e-4) continue; const s = w[0] * u[0] + w[1] * u[1], e = s + q.l * Math.sign(q.u[0] * u[0] + q.u[1] * u[1]), lo = Math.min(s, e) - 1e-5, hi = Math.max(s, e) + 1e-5; free = free.flatMap(([x, y]) => hi <= x || lo >= y ? [[x, y]] : [[x, Math.min(y, lo)], [Math.max(x, hi), y]].filter(([m, n]) => n - m > 1e-3)); }
    return free.length === 1 && free[0][0] === 0 && free[0][1] === l ? [c] : free.map(([m, n]) => ({ ...c, pts: [[a[0] + u[0] * m, a[1] + u[1] * m], [a[0] + u[0] * n, a[1] + u[1] * n]] })); });
}
// the folds of a stepped cut are not drawn where the cut runs on at both sides of them
// where a view was cut open: the walls of the cut are not edges of the part. They are taken off, and drawn as a break line
function onRim(p, o) { return o.R ? (Math.abs(p[0] - o.R[0]) < 1e-3 || Math.abs(p[0] - o.R[2]) < 1e-3) && p[1] > o.R[1] - 1e-3 && p[1] < o.R[3] + 1e-3 ? 1 : (Math.abs(p[1] - o.R[1]) < 1e-3 || Math.abs(p[1] - o.R[3]) < 1e-3) && p[0] > o.R[0] - 1e-3 && p[0] < o.R[2] + 1e-3 ? 2 : 0 : Math.abs(Math.hypot(p[0] - o.c[0], p[1] - o.c[1]) - o.r) < 2e-3 ? 3 : 0; }
function rimOff(L, o, got) { if (!o) return L; return L.filter(c => { const P = c.pts, m = P.length > 2 ? P : [P[0], [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], P[1]], k = m.map(p => onRim(p, o)), on = k.every(Boolean) && (o.c || (Math.abs(P[0][0] - P[P.length - 1][0]) < 2e-3 || Math.abs(P[0][1] - P[P.length - 1][1]) < 2e-3) && k[1] > 0); if (on && got) got.push(c); return !on; }); }
function rimOf(E, o) { const join = A => { A.sort((a, b) => a[0] - b[0]); const R = []; for (const [a, b] of A) { const q = R[R.length - 1]; if (q && a < q[1] + 1e-3) q[1] = Math.max(q[1], b); else R.push([a, b]); } return R; }; if (o.c) { const A = []; for (const c of E) for (let i = 1; i < c.pts.length; i++) { const [a, b] = [c.pts[i - 1], c.pts[i]].map(p => (Math.atan2(p[1] - o.c[1], p[0] - o.c[0]) + TAU) % TAU).sort((a, b) => a - b); if (b - a > Math.PI) A.push([0, a], [b, TAU]); else A.push([a, b]); } return { L: join(A).map(([a, b]) => { const n = Math.max(2, Math.ceil((b - a) / (TAU / 72))); return Array.from({ length: n + 1 }, (_, i) => [o.c[0] + o.r * Math.cos(a + (b - a) * i / n), o.c[1] + o.r * Math.sin(a + (b - a) * i / n)]); }) }; }
  const G = new Map(); for (const c of E) { const a = c.pts[0], b = c.pts[c.pts.length - 1], v = Math.abs(a[0] - b[0]) < 2e-3 ? 0 : 1, k = v + ':' + a[v].toFixed(3); if (!G.has(k)) G.set(k, { v, at: a[v], A: [] }); G.get(k).A.push([a[1 - v], b[1 - v]].sort((p, q) => p - q)); } const L = []; for (const { v, at, A } of G.values()) for (const [p, q] of o.half ? [[Math.min(...A.map(a => a[0])), Math.max(...A.map(a => a[1]))]] : join(A)) L.push(v ? [[p, at], [q, at]] : [[at, p], [at, q]]); return { L, half: o.half }; }
function noJog(L, sec, steps) {
  if (!(steps?.length > 2) || !sec?.length) return L; const J = []; for (let i = 1; i < steps.length; i++) if (Math.abs(steps[i][0] - steps[i - 1][0]) < 1e-6) J.push(steps[i][0]); const inn = p => sec.some(({ loops }) => { let c = false; for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i], b = l[j]; if (a[1] > p[1] !== b[1] > p[1] && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; });
  return L.filter(c => { if (c.k !== 'l') return true; const [a, b] = c.pts, s = J.find(s => Math.abs(a[0] - s) < 1e-4 && Math.abs(b[0] - s) < 1e-4); if (s === undefined) return true; const y = (a[1] + b[1]) / 2; return !(inn([s - 0.02, y]) && inn([s + 0.02, y])); });
}
function notOnCap(L, sec, front) {
  if (!sec?.length) return L; const S = sec.map(s => s.loops), inside = p => S.some(loops => { let c = false; for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i], b = l[j]; if (a[1] > p[1] !== b[1] > p[1] && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } if (!c) return false; for (const l of loops) if (segDist2(p, l) < 0.01) return false; return true; }) && !front.some(([a, b]) => p[0] > a[0] && p[0] < b[0] && p[1] > a[1] && p[1] < b[1]);
  return L.flatMap(c => {
    if (c.k !== 'l') { const n = c.pts.length, k = [0.15, 0.3, 0.5, 0.7, 0.85].map(t => c.pts[Math.round(t * (n - 1))]); return k.every(inside) ? [] : [c]; }
    const [a, b] = c.pts, at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (![0.03, 0.15, 0.3, 0.5, 0.7, 0.85, 0.97].some(t => inside(at(t)))) return [c];
    const T = [0, 1], d = [b[0] - a[0], b[1] - a[1]]; for (const loops of S) for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const p = l[j], e = [l[i][0] - p[0], l[i][1] - p[1]], D = d[0] * e[1] - d[1] * e[0]; if (Math.abs(D) < 1e-12) continue; const w = [p[0] - a[0], p[1] - a[1]], t = (w[0] * e[1] - w[1] * e[0]) / D, u = (w[0] * d[1] - w[1] * d[0]) / D; if (t > 1e-6 && t < 1 - 1e-6 && u > -1e-6 && u < 1 + 1e-6) T.push(t); } T.sort((p, q) => p - q);
    const out = []; for (let i = 1; i < T.length; i++) { if (T[i] - T[i - 1] < 1e-6 || inside(at((T[i] + T[i - 1]) / 2))) continue; const o = out[out.length - 1]; if (o && Math.abs(o[1] - T[i - 1]) < 1e-9) o[1] = T[i]; else out.push([T[i - 1], T[i]]); } return out.map(([p, q]) => ({ ...c, pts: [at(p), at(q)] }));
  });
}
const segDist2 = (p, l) => { let m = Infinity; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[j], b = l[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)); } return m; };
const triVol = A => { let v = 0; for (let t = 0; t < A.tri.length; t += 3) { const i = 3 * A.tri[t], j = 3 * A.tri[t + 1], k = 3 * A.tri[t + 2], P = A.pos; v += P[i] * (P[j + 1] * P[k + 2] - P[j + 2] * P[k + 1]) - P[i + 1] * (P[j] * P[k + 2] - P[j + 2] * P[k]) + P[i + 2] * (P[j] * P[k + 1] - P[j + 1] * P[k]); } return Math.abs(v / 6); };
const A_bb = A => { const b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }; for (let i = 0; i < A.pos.length; i++) { b.min[i % 3] = Math.min(b.min[i % 3], A.pos[i]); b.max[i % 3] = Math.max(b.max[i % 3], A.pos[i]); } return b; };
// the three principal values and directions of a symmetric 3 × 3, smallest first
function eigen3(M) { const A = [[M[0], M[1], M[2]], [M[3], M[4], M[5]], [M[6], M[7], M[8]]], V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; for (let s = 0; s < 60; s++) { let p = 0, q = 1; for (const [i, j] of [[0, 2], [1, 2]]) if (Math.abs(A[i][j]) > Math.abs(A[p][q])) [p, q] = [i, j]; if (Math.abs(A[p][q]) < 1e-13 * (Math.abs(A[0][0]) + Math.abs(A[1][1]) + Math.abs(A[2][2]))) break; const t = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(t), n = Math.sin(t); for (let k = 0; k < 3; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - n * y; A[k][q] = n * x + c * y; } for (let k = 0; k < 3; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - n * y; A[q][k] = n * x + c * y; } for (let k = 0; k < 3; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - n * y; V[k][q] = n * x + c * y; } } return [0, 1, 2].map(i => ({ v: A[i][i], d: [V[0][i], V[1][i], V[2][i]] })).sort((a, b) => a.v - b.v); }
function chain(L) { const out = L.length ? [...L.shift()] : []; while (L.length) { const e = out[out.length - 1]; let bi = 0, bd = Infinity, rev = false; L.forEach((p, i) => { const a = Math.hypot(p[0][0] - e[0], p[0][1] - e[1]), b = Math.hypot(p[p.length - 1][0] - e[0], p[p.length - 1][1] - e[1]); if (a < bd) { bd = a; bi = i; rev = false; } if (b < bd) { bd = b; bi = i; rev = true; } }); const [p] = L.splice(bi, 1); out.push(...(rev ? p.reverse() : p).slice(1)); } return out; }
const inv34 = M => { const t = [M[3], M[7], M[11]], r = []; for (let i = 0; i < 3; i++) { const c = [M[i], M[4 + i], M[8 + i]]; r.push(...c, -dot(c, t)); } return r; };
const mat34 = (A, B) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r.push(A[4 * i] * B[j] + A[4 * i + 1] * B[4 + j] + A[4 * i + 2] * B[8 + j] + (j === 3 ? A[4 * i + 3] : 0)); return r; };
// rotate about X, then Y, then Z, then move: 3×4 row-major
export function poseMatrix([x, y, z], [a, b, c]) { const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c); return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, x, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, y, -sb, cb * sa, cb * ca, z]; }
function nice(e) { const m = String(e?.message || e); return /^[A-Z\d].*[a-z ]{8}/.test(m) && !/Standard_|BRep|Geom_|TopoDS|StdFail|occt|gp_|construction/i.test(m) ? m : 'The geometry engine could not build this step with these sizes (' + m.replace(/\s+/g, ' ').slice(0, 90) + ')'; }
