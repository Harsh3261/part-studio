// Geometric constraint solver for sketches (damped least squares / Levenberg–Marquardt).
// Entities: {t:'poly', pts:[[x,y,r]...]} and {t:'circle', c:[x,y], d}.
// Open lines are {t:'path', pts}, points {t:'dot', pts:[[x,y,0]]}, an ellipse is a spline that carries ell: {c, a, b, w}, a gear an outline that carries gear: both move as one thing.
// An open curve can say how it leaves its ends: t0 and t1 are [x, y, strength]. They are solved for only when a relation holds on to them.
// References: point {k:'pt', e, i} | circle centre {k:'ctr', e} | origin {k:'org'} | segment {k:'seg', e, i} | circle {k:'circ', e} | arc centre {k:'actr', e, i} | an ellipse {k:'ell', e} | a curve {k:'cur', e} | the way a curve runs at its start or end {k:'end', e, i: 0 or 1} | a whole shape {k:'all', e}
// Constraint: {t, a, b?, v?(expression string), x?, y?, ca?, cb?}. ca and cb say which side of a round thing a distance goes to: 'near' or 'far', nothing its centre. For cd, the distance to a curve, 'far' is its far side
import { ellipse } from './skx.js';
import { endOf, spotOn, runOf } from './curves.js';

export const CONS = {
  h: { label: 'Horizontal', sym: 'H' }, v: { label: 'Vertical', sym: 'V' }, coin: { label: 'Coincident', sym: '•' }, on: { label: 'Coincident', sym: '•' }, mid: { label: 'Midpoint', sym: 'M' }, cen: { label: 'Centred on', sym: '⌖' }, reg: { label: 'Regular polygon', sym: '⬡' },
  col: { label: 'Collinear', sym: '⫽' }, par: { label: 'Parallel', sym: '∥' }, perp: { label: 'Perpendicular', sym: '⊥' }, tan: { label: 'Tangent', sym: 'T' }, eq: { label: 'Equal', sym: '=' },
  conc: { label: 'Concentric', sym: '◎' }, cor: { label: 'Coradial', sym: '◉' }, sym: { label: 'Symmetric', sym: '⇹' }, fix: { label: 'Fix', sym: '⚓' },
  hv: { label: 'Level with each other', sym: '—' }, vv: { label: 'Above each other', sym: '|' },
  len: { label: 'Length', dim: true }, dia: { label: 'Diameter', dim: true }, rad: { label: 'Radius', dim: true }, alen: { label: 'Arc length', dim: true }, ang: { label: 'Angle', dim: true },
  dist: { label: 'Distance', dim: true }, dx: { label: 'Horizontal distance', dim: true }, dy: { label: 'Vertical distance', dim: true },
  ang2: { label: 'Angle between', dim: true }, ang3: { label: 'Angle at a corner', dim: true }, pl: { label: 'Distance to line', dim: true },
  cr: { label: 'Corner radius', dim: true }, ea: { label: 'Long diameter', dim: true }, eb: { label: 'Short diameter', dim: true }, ew: { label: 'Turned by', dim: true }, cd: { label: 'Distance to a curve', dim: true }, wall: { label: 'Wall between', dim: true }, plen: { label: 'Length all along', dim: true }, hs: { label: 'Strength at the end', dim: true },
  curv: { label: 'Smooth joining', sym: '≈' }, elen: { label: 'Same length all along', sym: '≙' },
  sy: { label: 'Mirrored left and right', sym: '⇹' }, sx: { label: 'Mirrored up and down', sym: '⇳' }
};
// the ends of side i, and whether it is an arc. A centre line has two points and one side; an outline closes on itself
const next = (e, i) => (i + 1) % e.pts.length;
export const isArc = (ents, r) => r?.k === 'seg' && Math.abs(ents[r.e]?.pts?.[r.i]?.[3] || 0) > 1e-6;
export const isLine = (ents, r) => r?.k === 'ax' || (r?.k === 'seg' && !isArc(ents, r));
export const isRound = (ents, r) => r?.k === 'circ' || isArc(ents, r);
export const isEnd = r => r?.k === 'end'; export const isBent = r => r?.k === 'ell' || r?.k === 'cur'; // what a curve has besides its points
export const isPoint = r => ['pt', 'ctr', 'actr', 'org'].includes(r?.k);
export const sides = e => !e.pts ? 0 : e.t === 'cl' ? 1 : e.t === 'poly' ? e.pts.length : e.t === 'path' ? e.pts.length - 1 : 0;
export const rigid = e => !!(e?.ell || e?.gear); // moves as one thing

const BK = 20; // how far an arc bends is a small number: scaled so it counts like a length
// every point is two unknowns, every arc adds how far it bends, every circle is a centre and a diameter
// ends of curves that a relation holds on to: a the direction, s the strength
function gripped(ents, cons) { const M = new Map(), put = (r, c) => { const e = ents[r?.e]; if (!isEnd(r) || !e?.pts || e.eq || e.ctl) return; if (!M.has(r.e)) M.set(r.e, new Set()); const S = M.get(r.e); S.add('a' + r.i); if (c.t === 'hs') S.add('s' + r.i); if (c.t === 'curv') for (const i of [0, 1]) if (i === r.i || e['t' + i]) S.add('s' + i); }; for (const c of cons) for (const r of [c.a, c.b, c.m]) put(r, c); return M; }
function layout(ents, grip) {
  const idx = [], arc = [], own = [], hd = []; let n = 0;
  ents.forEach((e, k) => { idx[k] = n; if (e.ell) n += 5; else if (e.gear) n += 2; else if (e.pts) { n += e.pts.length * 2; const m = sides(e); arc[k] = e.pts.map((p, i) => i < m && e.t !== 'cl' && Math.abs(p[3] || 0) > 1e-6 ? n++ : -1); const g = grip.get(k); if (g) hd[k] = [0, 1].map(i => ({ a: g.has('a' + i) || g.has('s' + i) ? n++ : -1, s: g.has('s' + i) ? n++ : -1 })); } else n += 3; for (let j = idx[k]; j < n; j++) own[j] = k; });
  return { idx, arc, own, hd, n };
}
const mid = e => [e.pts.reduce((s, p) => s + p[0], 0) / e.pts.length, e.pts.reduce((s, p) => s + p[1], 0) / e.pts.length];
function pack(ents, L) {
  const x = new Float64Array(L.n);
  ents.forEach((e, k) => { const o = L.idx[k]; if (e.ell) { const q = e.ell; x.set([q.c[0], q.c[1], q.a, q.b, q.w / 180 * Math.PI * BK], o); } else if (e.gear) x.set(mid(e), o); else if (e.pts) e.pts.forEach((p, i) => { x[o + 2 * i] = p[0]; x[o + 2 * i + 1] = p[1]; if (L.arc[k][i] >= 0) x[L.arc[k][i]] = p[3] * BK; if (!i) L.hd[k]?.forEach((h, j) => { if (h.a < 0) return; const t = e['t' + j] || endOf(e, j).u; x[h.a] = Math.atan2(t[1], t[0]) * BK; if (h.s >= 0) x[h.s] = Math.log(t[2] > 0 ? t[2] : 1) * 10; }); }); else { x[o] = e.c[0]; x[o + 1] = e.c[1]; x[o + 2] = e.d; } });
  return x;
}
const holds = (e, h, x) => { const o = {}; if (h) h.forEach((q, j) => { if (q.a < 0) return; const w = x[q.a] / BK, s = q.s >= 0 ? Math.exp(x[q.s] / 10) : e['t' + j]?.[2]; o['t' + j] = [Math.cos(w), Math.sin(w), ...(s && Math.abs(s - 1) > 1e-9 ? [s] : [])]; }); return o; };
function unpack(ents, L, x, moved) {
  return ents.map((e, k) => { if (moved && !moved.has(k)) return e; const o = L.idx[k]; if (e.ell) return { ...e, ...ellipse([x[o], x[o + 1]], Math.abs(x[o + 2]), Math.abs(x[o + 3]), x[o + 4] / BK * 180 / Math.PI, e.pts.length) }; if (e.gear) { const m = mid(e), dx = x[o] - m[0], dy = x[o + 1] - m[1]; return Math.abs(dx) + Math.abs(dy) < 1e-9 ? e : { ...e, pts: e.pts.map(p => [p[0] + dx, p[1] + dy, ...p.slice(2)]) }; } if (e.pts) return { ...e, pts: e.pts.map((p, i) => { const q = [x[o + 2 * i], x[o + 2 * i + 1], ...p.slice(2)]; if (L.arc[k][i] >= 0) q[3] = x[L.arc[k][i]] / BK; return q; }), ...holds(e, L.hd[k], x) }; return { ...e, c: [x[o], x[o + 1]], d: x[o + 2] }; });
}
export function valid(ref, ents) {
  if (!ref) return false; if (ref.k === 'org' || ref.k === 'ax') return true; const e = ents[ref.e]; if (!e) return false; if (ref.k === 'all') return true;
  if (ref.k === 'pt') return !!e.pts && ref.i >= 0 && ref.i < e.pts.length && !e.gear;
  if (ref.k === 'seg') return ref.i >= 0 && ref.i < sides(e) && !e.gear;
  if (ref.k === 'actr') return isArc(ents, { k: 'seg', e: ref.e, i: ref.i }) && !e.gear;
  if (ref.k === 'end') return e.t === 'spline' && !!e.open && !e.ell && (ref.i === 0 || ref.i === 1); if (ref.k === 'cur') return e.t === 'spline' && !e.ell;
  if (ref.k === 'ell') return !!e.ell; if (ref.k === 'ctr') return e.t === 'circle' || rigid(e);
  return e.t === 'circle';
}

// a side that was bent or straightened can leave a relation without meaning
function fits(c, E) { const r = q => isRound(E, q), l = q => isLine(E, q), w = q => l(q) || isEnd(q); switch (c.t) { case 'tan': return isEnd(c.a) || isEnd(c.b) ? [c.a, c.b].every(q => w(q) || r(q)) : isBent(c.a) || isBent(c.b) ? l(c.a) || l(c.b) : r(c.a) || r(c.b); case 'curv': return isEnd(c.a) && (w(c.b) || r(c.b)); case 'hs': return isEnd(c.a) && !E[c.a.e].eq && !E[c.a.e].ctl; case 'plen': return c.a.k === 'all'; case 'elen': return [c.a, c.b].every(q => q?.k === 'all' || q?.k === 'seg'); case 'cd': return (isPoint(c.a) || l(c.a)) && isBent(c.b); case 'wall': return !!(r(c.a) && r(c.b)) && !(c.a.e === c.b.e && c.a.i === c.b.i); case 'cor': return r(c.a) && r(c.b); case 'rad': case 'alen': return r(c.a) && (c.t === 'rad' || c.a.k === 'seg'); case 'eq': return r(c.a) === r(c.b); case 'par': case 'perp': case 'ang2': return w(c.a) && w(c.b); case 'col': return l(c.a) && l(c.b); case 'on': case 'pl': return isPoint(c.a) && !!c.b && !isPoint(c.b) && c.b.k !== 'all' && !isEnd(c.b) && (c.t === 'on' || l(c.b)); case 'sym': return !!c.m && l(c.m) && (c.a.k !== 'all' || (E[c.a.e].pts?.length || 0) === (E[c.b?.e]?.pts?.length || 0) && !E[c.a.e].ell === !E[c.b.e].ell); case 'cr': return c.a.k === 'pt' && ['poly', 'path'].includes(E[c.a.e].t); case 'ea': case 'eb': case 'ew': return c.a.k === 'ell'; case 'h': case 'v': case 'ang': return c.a.k === 'seg' || isEnd(c.a); case 'len': return c.a.k === 'seg'; case 'dia': return c.a.k === 'circ'; case 'cen': case 'ang3': return !!c.m && isPoint(c.a) && isPoint(c.b) && isPoint(c.m); } return true; }

// Drawn at 60 and told to be 0.05, or 20 000: on so long a way a hole lands on the wrong side of an edge, or nothing is found. When all sizes of a group are many times what is drawn, the drawing is made that much larger or smaller first
function leap(ents, C, ev) {
  if (C.some(c => c.t === 'fix' || [c.a, c.b, c.m].some(r => { const e = r && ents[r.e]; return e && (e.ell || e.gear || e.eq || e.ctl || e.link || e.txt); }))) return 1; const at = r => r.k === 'org' ? [0, 0] : r.k === 'pt' ? ents[r.e].pts[r.i] : r.k === 'ctr' ? ents[r.e].c : null, R = [];
  for (const c of C) { if (!CONS[c.t]?.dim || /^ang|^cr$|^ew$/.test(c.t)) continue; let v, w = null; try { v = Math.abs(ev ? ev(c.v) : parseFloat(c.v)); } catch (e) { return 1; } if (!(v > 0)) continue;
    if (c.t === 'len' && c.a.k === 'seg') { const e = ents[c.a.e], p = e.pts[c.a.i], q = e.pts[next(e, c.a.i)]; w = Math.hypot(q[0] - p[0], q[1] - p[1]); } else if ((c.t === 'dia' || c.t === 'rad') && c.a.k === 'circ') w = ents[c.a.e].d / (c.t === 'rad' ? 2 : 1); else if (['dist', 'dx', 'dy'].includes(c.t) && c.b) { const p = at(c.a), q = at(c.b); if (p && q) w = c.t === 'dx' ? Math.abs(p[0] - q[0]) : c.t === 'dy' ? Math.abs(p[1] - q[1]) : Math.hypot(p[0] - q[0], p[1] - q[1]); }
    if (w > 1e-9) R.push(v / w); }
  if (!R.length) return 1; R.sort((a, b) => a - b); const m = R[R.length >> 1]; return R[0] > 7 || R[R.length - 1] < 1 / 7 ? m : 1;
}
// The sums are made for sketches some millimetres to a metre wide. An outline of 20 m was refused when an angle was typed, and in one of 0.05 mm a contradiction of 0.0001 went unnoticed: such a sketch is worked out at a handy size and brought back
export function solveSketch(ents, cons, ev, opts = {}) {
  const ext = opts.drag || !cons?.length || !ents?.length ? 0 : Math.max(...cons.map(c => { if (!CONS[c.t]?.dim || /^ang|^ew$/.test(c.t)) return 0; try { return Math.abs(ev ? ev(c.v) : parseFloat(c.v)) || 0; } catch (e) { return 0; } }), ...ents.map(e => e.pts ? e.pts.reduce((m, p) => Math.max(m, Math.abs(p[0]), Math.abs(p[1])), 0) : e.c ? Math.max(Math.abs(e.c[0]), Math.abs(e.c[1]), e.d / 2) : 0)), s = ext > 2000 ? ext / 100 : ext > 0 && ext < 0.2 ? ext / 10 : 1;
  if (s === 1 || ents.some(e => e.ell || e.gear || e.eq || e.ctl || e.txt) || cons.some(c => c.t === 'hs')) return solveAt(ents, cons, ev, opts);
  const from = new Map(), E = ents.map(e => ({ ...e, ...(e.pts ? { pts: e.pts.map(p => [p[0] / s, p[1] / s, ...(p.length > 2 ? [p[2] / s] : []), ...p.slice(3)]) } : {}), ...(e.c ? { c: e.c.map(v => v / s), d: e.d / s } : {}) }));
  const C = cons.map(c => { const q = { ...c }; if (CONS[c.t]?.dim && !/^ang|^ew$/.test(c.t)) q.v = { of: c.v }; if (c.t === 'fix') { for (const k of ['x', 'y', 'x2', 'y2']) if (c[k] != null) q[k] = c[k] / s; if (Array.isArray(c.z)) q.z = [c.z[0] / s, c.z[1] / s, c.z[2]]; else if (c.z != null && c.a.k === 'circ') q.z = c.z / s; } from.set(q, c); return q; });
  const r = solveAt(E, C, x => x && typeof x === 'object' ? (ev ? ev(x.of) : parseFloat(x.of)) / s : ev ? ev(x) : parseFloat(x), opts), old = L => L?.map(c => from.get(c) || c);
  return { ...r, cons: old(r.cons), bad: old(r.bad), ents: r.ents.map((e, i) => e === E[i] ? ents[i] : { ...e, ...(e.pts ? { pts: e.pts.map((p, j) => [p[0] * s, p[1] * s, ...(p.length > 2 ? [p[2] === E[i].pts[j]?.[2] ? ents[i].pts[j][2] : p[2] * s] : []), ...p.slice(3)]) } : {}), ...(e.c ? { c: e.c.map(v => v * s), d: e.d * s } : {}) }) };
}
function solveAt(ents, cons, ev, opts = {}) {
  ents = ents || []; cons = (cons || []).filter(c => valid(c.a, ents) && (!c.b || valid(c.b, ents)) && (!c.m || valid(c.m, ents)) && fits(c, ents));
  if (!cons.length && !opts.drag) return { ents, ok: true, dof: null, res: 0, cons };
  // what is held still (copies of the part) is not solved for, and shapes that have nothing to do with each other are solved one group after the other
  const ice = new Set(), asked = cons; cons = cons.filter(c => { if (c.auto && (c.t === 'fix' || c.t === 'dia')) { ice.add(c.a.e); return false; } return true; }); const drags = opts.drag ? [].concat(opts.drag) : [];
  const up = ents.map((_, i) => i), top = i => up[i] === i ? i : up[i] = top(up[i]), real = r => r && r.k !== 'org' && r.k !== 'ax' && !ice.has(r.e); for (const c of cons) { const R = [c.a, c.b, c.m].filter(real); for (const r of R) up[top(r.e)] = top(R[0].e); }
  { const D = drags.map(d => d.ref).filter(real); for (const r of D) up[top(r.e)] = top(D[0].e); }
  { const R = cons.filter(c => c.t === 'cr'); if (R.length && cons.some(c => c.t === 'plen' || c.t === 'elen')) { ents = ents.slice(); for (const c of R) { let v = NaN; try { v = ev ? ev(c.v) : parseFloat(c.v); } catch (e) { } const e = ents[c.a.e]; if (v >= 0) ents[c.a.e] = { ...e, pts: e.pts.map((p, i) => i === c.a.i ? [p[0], p[1], v, ...p.slice(3)] : p) }; } } } // a length all along runs round the corners as they will be
  const L = layout(ents, gripped(ents, cons)), G = new Map(); let x = pack(ents, L), ok = true, dof = 0, res = 0; const fixed = new Uint8Array(L.n), bad = [], moved = new Set();
  for (const c of cons) { const r = [c.a, c.b, c.m].find(real), k = r ? top(r.e) : -1; if (!G.has(k)) G.set(k, []); G.get(k).push(c); } for (const d of drags) if (real(d.ref) && !G.has(top(d.ref.e))) G.set(top(d.ref.e), []);
  const T = L.own.map(k => ice.has(k) ? -2 : top(k)); for (const [k, C] of G) { const vs = []; T.forEach((t, j) => { if (t === k) vs.push(j); }); const D = drags.filter(d => real(d.ref) && top(d.ref.e) === k), round = vs.filter(j => ents[L.own[j]].t === 'circle' && j === L.idx[L.own[j]] + 2), out = x => round.some(j => x[j] < -1e-6); { const m = D.length || ice.size ? 1 : leap(ents, C, ev); if (m !== 1) { const own = new Set(vs.map(j => L.own[j])), big = pack(ents.map((e, i) => !own.has(i) ? e : { ...e, ...(e.pts ? { pts: e.pts.map(p => [p[0] * m, p[1] * m, ...p.slice(2)]) } : {}), ...(e.c ? { c: e.c.map(v => v * m), d: e.d * m } : {}) }), L); x = x.slice(); for (const j of vs) x[j] = big[j]; } } let r = solveGroup(ents, C, ev, L, x, vs, D, opts);
    // a circle that came out inside out on the way is turned back and the sums go on from there: only a sketch that cannot be is refused
    for (let t = 0; t < 3 && out(r.x); t++) { const y = r.x.slice(); for (const j of round) y[j] = Math.max(Math.abs(y[j]), 1e-3); const q = solveGroup(ents, C, ev, L, y, vs, D, opts); if (q.res >= 1e-4) break; r = q; }
    x = r.x; res = Math.max(res, r.res); if (r.res >= 1e-4) { ok = false; bad.push(...C); } if (r.dof != null) { dof += r.dof; r.fix.forEach((f, i) => { fixed[vs[i]] = f ? 1 : 0; }); } for (const j of vs) moved.add(L.own[j]); }
  if (opts.dof === false) dof = null; else { T.forEach((t, j) => { if (t === -2) fixed[j] = 1; else if (!G.has(t)) dof++; }); }
  const out = unpack(ents, L, x, moved); for (const c of cons) if (c.t === 'cr') { let v = NaN; try { v = ev ? ev(c.v) : parseFloat(c.v); } catch (e) { } const q = out[c.a.e], p = q?.pts?.[c.a.i]; if (p && isFinite(v)) { out[c.a.e] = { ...q, pts: q.pts.map((z, i) => i === c.a.i ? [z[0], z[1], Math.max(0, v), ...z.slice(3)] : z) }; } else if (p) { ok = false; bad.push(c); } }
  for (const c of cons) if (c.t === 'curv') for (const r of [c.a, c.b]) if (isEnd(r) && [0, 1].some(i => { const w = out[r.e]['t' + i]?.[2]; return w > 12 || w < 0.03; })) { ok = false; if (!bad.includes(c)) bad.push(c); } // a curve that hangs on to its end without measure is no answer
  // a circle turned inside out is no answer, though the numbers add up (a wall wider than the circle it lies in). It is told as a conflict and keeps the size it had
  if (moved.size) out.forEach((e, k) => { if (e.t !== 'circle' || !moved.has(k) || e.d >= -1e-6) return; ok = false; out[k] = { ...e, d: Math.abs(ents[k].d) }; for (const c of cons) if ([c.a, c.b, c.m].some(r => real(r) && r.e === k) && !bad.includes(c)) bad.push(c); });
  // what can still move: for each shape, its points and its bends or diameter
  const loose = opts.dof === false ? null : ents.map((e, k) => { const o = L.idx[k]; if (!e.pts) return { c: !(fixed[o] && fixed[o + 1]), d: !fixed[o + 2] }; if (rigid(e)) { let f = 0; for (let j = o; j < o + (e.ell ? 5 : 2); j++) f += !fixed[j]; return { c: !(fixed[o] && fixed[o + 1]), d: f > 0, pts: e.pts.map(() => f > 0) }; } return { pts: e.pts.map((_, i) => !(fixed[o + 2 * i] && fixed[o + 2 * i + 1])), arc: e.pts.map((_, i) => L.arc[k][i] >= 0 && !fixed[L.arc[k][i]]) }; });
  return { ents: out, ok, dof, res, cons: asked, bad, loose };
}
// every relation as numbers that are nought when it holds. all: the relations that say which corners hang together, when cons is only a part of them
function equations(ents, cons, ev, L, all = cons) {
  // an arc from a to b that bends by k: its centre and radius
  const Arc = (r, X) => { const [a, b] = S(r, X), k = X[L.arc[r.e][r.i]] / BK || 1e-9, q = (1 - k * k) / (4 * k); return { c: [(a[0] + b[0]) / 2 - (b[1] - a[1]) * q, (a[1] + b[1]) / 2 + (b[0] - a[0]) * q], r: Math.hypot(b[0] - a[0], b[1] - a[1]) * (1 + k * k) / (4 * Math.abs(k)) }; };
  const P = (r, X) => { if (r.k === 'org') return [0, 0]; if (r.k === 'actr' || r.k === 'seg') return Arc(r, X).c; const o = L.idx[r.e]; if (r.k === 'ctr' || r.k === 'circ' || r.k === 'ell') return [X[o], X[o + 1]]; if (ents[r.e].ell) { const t = 2 * Math.PI * r.i / ents[r.e].pts.length, w = X[o + 4] / BK, u = X[o + 2] * Math.cos(t), v = X[o + 3] * Math.sin(t); return [X[o] + u * Math.cos(w) - v * Math.sin(w), X[o + 1] + u * Math.sin(w) + v * Math.cos(w)]; } return [X[o + 2 * r.i], X[o + 2 * r.i + 1]]; };
  // a whole shape as the numbers have it now
  const En = (k, X) => { const e = ents[k], o = L.idx[k]; if (e.ell) return { t: 'spline', ell: { c: [X[o], X[o + 1]], a: X[o + 2], b: X[o + 3], w: X[o + 4] / BK * 180 / Math.PI } }; if (!e.pts) return { t: 'circle', c: [X[o], X[o + 1]], d: X[o + 2] }; if (e.gear) return e; return { ...e, pts: e.pts.map((p, i) => [X[o + 2 * i], X[o + 2 * i + 1], p[2] || 0, ...(L.arc[k][i] >= 0 ? [X[L.arc[k][i]] / BK] : [])]), ...holds(e, L.hd[k], X) }; };
  const wayOf = (r, X) => { const h = L.hd[r.e]?.[r.i]; if (h && h.a >= 0) { const w = X[h.a] / BK; return [Math.cos(w), Math.sin(w)]; } return endOf(En(r.e, X), r.i).u; }, tip = r => ({ k: 'pt', e: r.e, i: r.i ? ents[r.e].pts.length - 1 : 0 });
  const S = (r, X) => { if (r.k === 'ax') return [[0, 0], r.i ? [0, 1] : [1, 0]]; if (r.k === 'end') { const p = P(tip(r), X), u = wayOf(r, X); return [p, [p[0] + 20 * u[0], p[1] + 20 * u[1]]]; } const e = ents[r.e], o = L.idx[r.e], j = next(e, r.i); return [[X[o + 2 * r.i], X[o + 2 * r.i + 1]], [X[o + 2 * j], X[o + 2 * j + 1]]]; };
  const D = (r, X) => X[L.idx[r.e] + 2], R0 = (r, X) => r.k === 'circ' || r.k === 'ctr' ? D(r, X) / 2 : Arc(r, X).r, wide = r => r && (r.k === 'circ' || r.k === 'actr' || (r.k === 'ctr' && ents[r.e].t === 'circle'));
  // a distance that goes to the near or the far side of something round
  const rim = (c, X) => (c.ca && wide(c.a) ? (c.ca === 'far' ? 1 : -1) * R0(c.a, X) : 0) + (c.cb && wide(c.b) ? (c.cb === 'far' ? 1 : -1) * R0(c.b, X) : 0);
  const off = (p, [a, b]) => { const ux = b[0] - a[0], uy = b[1] - a[1]; return ((p[1] - a[1]) * ux - (p[0] - a[0]) * uy) / (Math.hypot(ux, uy) || 1e-9); }, unit = ([a, b]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  // two sides that meet at a corner: which corner
  const tied = (a, b) => all.some(c => c.t === 'coin' && ((same(c.a, a) && same(c.b, b)) || (same(c.a, b) && same(c.b, a)))), same = (a, b) => a.k === b.k && a.e === b.e && a.i === b.i, endsOf = r => r.k !== 'seg' ? [] : [{ k: 'pt', e: r.e, i: r.i }, { k: 'pt', e: r.e, i: next(ents[r.e], r.i) }];
  const joint = (a, b) => { for (const p of endsOf(a)) for (const q of endsOf(b)) if (same(p, q) || tied(p, q)) return p; return null; }, J = new Map(cons.map(c => [c, c.t === 'tan' ? joint(c.a, c.b) : null]));
  const vals = cons.map(c => { if (!CONS[c.t]?.dim) return 0; try { const v = ev ? ev(c.v) : parseFloat(c.v); return isFinite(v) ? v : NaN; } catch (e) { return NaN; } });
  const resid = (X, one) => {
    const R = [];
    cons.forEach((c, k) => {
      if (c.ref || one && one !== c) return; const v = c.t === 'pl' && c.dbl ? vals[k] / 2 : c.t === 'dia' && c.half ? vals[k] * 2 : c.t === 'rad' && c.full ? vals[k] / 2 : vals[k]; if (CONS[c.t]?.dim && !isFinite(v)) return;
      switch (c.t) {
        case 'h': { const [a, b] = S(c.a, X); R.push(b[1] - a[1]); break; }
        case 'v': { const [a, b] = S(c.a, X); R.push(b[0] - a[0]); break; }
        case 'len': { const [a, b] = S(c.a, X); R.push(Math.hypot(b[0] - a[0], b[1] - a[1]) - v); break; }
        case 'ang': { const [a, b] = S(c.a, X); const t = v * Math.PI / 180, ux = b[0] - a[0], uy = b[1] - a[1]; R.push(ux * Math.sin(t) - uy * Math.cos(t)); break; }
        case 'eq': if (isRound(ents, c.a)) { R.push(2 * (R0(c.a, X) - R0(c.b, X))); break; } { const [a1, b1] = S(c.a, X), [a2, b2] = S(c.b, X); R.push(Math.hypot(b1[0] - a1[0], b1[1] - a1[1]) - Math.hypot(b2[0] - a2[0], b2[1] - a2[1])); break; }
        // which of the angles where two lines cross is kept: q says which way each line is followed, g which way round the angle is counted
        case 'ang3': case 'ang2': if (c.t === 'ang3' || c.q) {
          let u, w; if (c.t === 'ang3') { const o = P(c.a, X), a = P(c.b, X), b = P(c.m, X); u = [a[0] - o[0], a[1] - o[1]]; w = [b[0] - o[0], b[1] - o[1]]; } else { u = unit(S(c.a, X)).map(z => z * c.q[0]); w = unit(S(c.b, X)).map(z => z * c.q[1]); }
          const t = (c.g || 1) * v * Math.PI / 180, ca = u[0] * w[0] + u[1] * w[1], sa = u[0] * w[1] - u[1] * w[0]; R.push(Math.atan2(sa * Math.cos(t) - ca * Math.sin(t), ca * Math.cos(t) + sa * Math.sin(t)) * 20); break;
        } // falls through
        case 'par': case 'perp': {
          const s1 = S(c.a, X), s2 = S(c.b, X), u = unit(s1), w = unit(s2), l = Math.min(1e3, Math.max(1, ...[[c.a, s1], [c.b, s2]].filter(([r]) => r.k !== 'ax').map(([, [a, b]]) => Math.hypot(b[0] - a[0], b[1] - a[1]))));
          if (c.t === 'par') R.push((u[0] * w[1] - u[1] * w[0]) * l); else if (c.t === 'perp') R.push((u[0] * w[0] + u[1] * w[1]) * l);
          else { const t = v * Math.PI / 180, ca = u[0] * w[0] + u[1] * w[1], sa = u[0] * w[1] - u[1] * w[0]; R.push((Math.abs(sa) * Math.cos(t) - Math.abs(ca) * Math.sin(t)) * 20); }
          break;
        }
        case 'col': { const l = S(c.b, X), [p, q] = S(c.a, X); R.push(off(p, l), off(q, l)); break; }
        case 'on': { const p = P(c.a, X); if (c.b.k === 'ell') { const o = L.idx[c.b.e], w = X[o + 4] / BK, dx = p[0] - X[o], dy = p[1] - X[o + 1], u = dx * Math.cos(w) + dy * Math.sin(w), v = dy * Math.cos(w) - dx * Math.sin(w), a = X[o + 2], b = X[o + 3], q = Math.hypot(u / a, v / b); R.push((q - 1) * Math.min(Math.abs(a), Math.abs(b))); } else if (c.b.k === 'cur') { const q = spotOn(En(c.b.e, X), { p }); R.push(q.end ? q.v : (p[0] - q.p[0]) * q.u[1] - (p[1] - q.p[1]) * q.u[0]); } else if (isRound(ents, c.b)) { const q = P(c.b, X); R.push(Math.hypot(p[0] - q[0], p[1] - q[1]) - R0(c.b, X)); } else R.push(off(p, S(c.b, X))); break; }
        case 'cd': { const q = spotOn(En(c.b.e, X), isPoint(c.a) ? { p: P(c.a, X) } : { l: S(c.a, X) }, c.cb === 'far'); R.push(q.v - Math.abs(v)); break; }
        case 'wall': R.push(R0(c.b, X) - R0(c.a, X) - Math.abs(v)); break; // b is the outer one
        case 'plen': R.push(runOf(En(c.a.e, X)) - v); break;
        case 'elen': { const l = r => runOf(En(r.e, X), r.k === 'seg' ? r.i : null); R.push(l(c.a) - l(c.b)); break; }
        case 'hs': R.push((Math.exp(X[L.hd[c.a.e][c.a.i].s] / 10) - v) * 10); break;
        case 'curv': { // the same direction, and the same bend: nought beside a straight line
          const a = endOf(En(c.a.e, X), c.a.i), u = a.u; let n, k = [0, 0]; if (isEnd(c.b)) { const b = endOf(En(c.b.e, X), c.b.i); n = b.u; k = b.v; } else if (isRound(ents, c.b)) { const m = P(c.b, X), r2 = R0(c.b, X) ** 2 || 1e-9; k = [(m[0] - a.p[0]) / r2, (m[1] - a.p[1]) / r2]; const l = Math.hypot(...k) || 1e-9; n = [-k[1] / l, k[0] / l]; } else n = unit(S(c.b, X));
          R.push((u[0] * n[1] - u[1] * n[0]) * 20, u[0] * a.q[1] - u[1] * a.q[0] - 1.5 * a.l * a.l * (u[0] * k[1] - u[1] * k[0])); break; }
        case 'coin': case 'conc': { const p = P(c.a, X), q = P(c.b, X); R.push(p[0] - q[0], p[1] - q[1]); break; }
        case 'cor': { const p = P(c.a, X), q = P(c.b, X); R.push(p[0] - q[0], p[1] - q[1], R0(c.a, X) - R0(c.b, X)); break; }
        case 'ea': R.push(2 * X[L.idx[c.a.e] + 2] - v); break; case 'eb': R.push(2 * X[L.idx[c.a.e] + 3] - v); break; case 'ew': { const t = X[L.idx[c.a.e] + 4] / BK - v * Math.PI / 180; R.push(Math.sin(t) * BK); break; }
        case 'cr': break; // a corner radius moves nothing: it is put on afterwards
        case 'sym': if (c.a.k === 'all') { const l = S(c.m, X), u = unit(l), put = (p, q) => R.push(off([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l), (q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1]), A = ents[c.a.e], o = L.idx[c.a.e], z = L.idx[c.b.e]; if (!A.pts || rigid(A)) { put([X[o], X[o + 1]], [X[z], X[z + 1]]); if (!A.pts) R.push(X[o + 2] - X[z + 2]); if (A.ell) { R.push(X[o + 2] - X[z + 2], X[o + 3] - X[z + 3], Math.sin(X[o + 4] / BK + X[z + 4] / BK - 2 * Math.atan2(u[1], u[0])) * BK); } } else A.pts.forEach((_, i) => { put([X[o + 2 * i], X[o + 2 * i + 1]], [X[z + 2 * i], X[z + 2 * i + 1]]); const p = L.arc[c.a.e][i], q = L.arc[c.b.e][i]; if (p >= 0 && q >= 0) R.push(X[p] + X[q]); }); break; } { // about line m: the middle lies on it, and the join crosses it square. Lines pair their ends, round things their centres and sizes
          const l = S(c.m, X), u = unit(l), put = (p, q) => R.push(off([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l), (q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1]); if (isPoint(c.a) || isRound(ents, c.a)) { put(P(c.a, X), P(c.b, X)); if (isRound(ents, c.a)) R.push(R0(c.a, X) - R0(c.b, X)); } else { const [a, b] = S(c.a, X), [p, q] = S(c.b, X); c.x2 ? (put(a, q), put(b, p)) : (put(a, p), put(b, q)); } break;
        }
        case 'reg': { // every corner is the one before it, turned about the centre
          const e = ents[c.a.e], n = e.pts.length, Q = e.pts.map((_, i) => P({ k: 'pt', e: c.a.e, i }, X)), C = [Q.reduce((a, p) => a + p[0], 0) / n, Q.reduce((a, p) => a + p[1], 0) / n]; let A = 0; e.pts.forEach((p, i) => { const q = e.pts[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; });
          const t = (A < 0 ? -1 : 1) * 2 * Math.PI / n, co = Math.cos(t), si = Math.sin(t); for (let i = 0; i < n; i++) { const p = Q[i], q = Q[(i + 1) % n], x = p[0] - C[0], y = p[1] - C[1]; R.push(q[0] - C[0] - co * x + si * y, q[1] - C[1] - si * x - co * y); } if (c.m) { const m = P(c.m, X); R.push(C[0] - m[0], C[1] - m[1]); } break; }
        case 'cen': { const p = P(c.a, X), q = P(c.b, X), m = P(c.m, X); R.push((p[0] + q[0]) / 2 - m[0], (p[1] + q[1]) / 2 - m[1]); break; }
        case 'hv': { const p = P(c.a, X), q = P(c.b, X); R.push(p[1] - q[1]); break; }
        case 'vv': { const p = P(c.a, X), q = P(c.b, X); R.push(p[0] - q[0]); break; }
        case 'fix': if (c.a.k === 'ell') { const o = L.idx[c.a.e]; R.push(X[o] - c.x, X[o + 1] - c.y, X[o + 2] - c.z[0], X[o + 3] - c.z[1], X[o + 4] - c.z[2] / 180 * Math.PI * BK); } else if (isPoint(c.a)) { const p = P(c.a, X); R.push(p[0] - c.x, p[1] - c.y); } else if (c.a.k === 'circ') { const p = P(c.a, X); R.push(p[0] - c.x, p[1] - c.y, D(c.a, X) - c.z); } else { const [a, b] = S(c.a, X); R.push(a[0] - c.x, a[1] - c.y, b[0] - c.x2, b[1] - c.y2); if (isArc(ents, c.a)) R.push(X[L.arc[c.a.e][c.a.i]] - c.z * BK); } break;
        case 'dia': R.push(D(c.a, X) - v); break;
        case 'rad': R.push(R0(c.a, X) - v); break;
        case 'alen': R.push(Arc(c.a, X).r * 4 * Math.atan(Math.abs(X[L.arc[c.a.e][c.a.i]] / BK)) - v); break;
        case 'dist': { const p = P(c.a, X), q = P(c.b, X); R.push(Math.hypot(q[0] - p[0], q[1] - p[1]) + rim(c, X) - v); break; }
        case 'dx': { const p = P(c.a, X), q = P(c.b, X); R.push(Math.abs(q[0] - p[0]) + rim(c, X) - Math.abs(v)); break; }
        case 'dy': { const p = P(c.a, X), q = P(c.b, X); R.push(Math.abs(q[1] - p[1]) + rim(c, X) - Math.abs(v)); break; }
        case 'pl': R.push(Math.abs(off(P(c.a, X), S(c.b, X))) + rim(c, X) - Math.abs(v)); break;
        case 'sy': { const p = P(c.a, X), q = P(c.b, X); R.push(p[0] + q[0], p[1] - q[1]); break; }
        case 'sx': { const p = P(c.a, X), q = P(c.b, X); R.push(p[0] - q[0], p[1] + q[1]); break; }
        case 'mid': { const p = P(c.a, X); const [a, b] = S(c.b, X); R.push(p[0] - (a[0] + b[0]) / 2, p[1] - (a[1] + b[1]) / 2); break; }
        case 'tan': { if (isEnd(c.a) || isEnd(c.b)) { const [e, o] = isEnd(c.a) ? [c.a, c.b] : [c.b, c.a], u = wayOf(e, X); if (isRound(ents, o)) { const p = P(tip(e), X), q = P(o, X), l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1e-9; R.push((u[0] * (p[0] - q[0]) + u[1] * (p[1] - q[1])) / l * 20); } else { const n = unit(S(o, X)); R.push((u[0] * n[1] - u[1] * n[0]) * 20); } break; }
          if (isBent(c.a) || isBent(c.b)) { const [l, o] = isBent(c.a) ? [c.b, c.a] : [c.a, c.b]; R.push(spotOn(En(o.e, X), { l: S(l, X) }).v); break; }
          const j = J.get(c), ra = isRound(ents, c.a), rb = isRound(ents, c.b);
          if (j) { // they share a corner, so it is their directions there that must agree
            const p = P(j, X), n = r => { if (isRound(ents, r)) { const q = P(r, X), l = R0(r, X) || 1e-9; return [(p[0] - q[0]) / l, (p[1] - q[1]) / l]; } const u = unit(S(r, X)); return [u[1], -u[0]]; }, a = n(c.a), b = n(c.b); R.push((a[0] * b[1] - a[1] * b[0]) * Math.min(1e3, ra ? R0(c.a, X) : R0(c.b, X))); break; }
          if (ra && rb) { const p = P(c.a, X), q = P(c.b, X), d = Math.hypot(p[0] - q[0], p[1] - q[1]); R.push(c.in ? d - Math.abs(R0(c.a, X) - R0(c.b, X)) : d - R0(c.a, X) - R0(c.b, X)); break; }
          const [l, o] = ra ? [c.b, c.a] : [c.a, c.b]; R.push(Math.abs(off(P(o, X), S(l, X))) - R0(o, X)); break; }
      }
    });
    return R;
  };
  return { resid, P, D };
}
function solveGroup(ents, cons, ev, L, x, vs, drags, opts) {
  const { resid: residOf, P, D } = equations(ents, cons, ev, L), resid = X => residOf(X);
  const n = vs.length;
  const lm = (x, full, iters, lam = 1e-3, least = 0) => { // least: the push that holds a direction nothing asks for; without it a tiny pull there becomes a giant step
  let r = full(x); let f = r.reduce((s, v) => s + v * v, 0);
  const jac = (X, r0) => { const J = []; const h = 1e-6; for (const j of vs) { const s = X[j]; X[j] = s + h; const r1 = full(X); X[j] = s; J.push(r1.map((v, i) => (v - r0[i]) / h)); } return J; }; // column-major
  for (let it = 0; it < iters && f > 1e-20; it++) {
    const J = jac(x, r); const m = r.length;
    const A = Array.from({ length: n }, () => new Float64Array(n)), g = new Float64Array(n);
    for (let a = 0; a < n; a++) { const Ja = J[a]; let s = 0; for (let i = 0; i < m; i++) s += Ja[i] * r[i]; g[a] = s; for (let b = a; b < n; b++) { const Jb = J[b]; let t = 0; for (let i = 0; i < m; i++) t += Ja[i] * Jb[i]; A[a][b] = A[b][a] = t; } }
    let improved = false;
    for (let tries = 0; tries < (least ? 14 : 8); tries++) {
      const M = A.map((row, i) => { const q = Float64Array.from(row); q[i] += lam * (least ? Math.max(row[i], least) : row[i] + 1e-6); return q; });
      const d = gauss(M, Array.from(g, v => -v)); if (!d) { lam *= 10; continue; }
      const xn = x.slice(); vs.forEach((j, i) => { xn[j] += d[i]; }); const rn = full(xn); const fn = rn.reduce((s, v) => s + v * v, 0);
      if (fn < f) { x = xn; r = rn; f = fn; lam = Math.max(1e-9, lam / 5); improved = true; break; }
      lam *= 10;
    }
    if (!improved) break;
  }
  return x;
  };
  // Phase 1: satisfy constraints (and the drag target) while moving as little as possible; phase 2: constraints only.
  const x0 = Float64Array.from(x), off2 = X => resid(X).reduce((s, v) => s + v * v, 0), far = X => vs.reduce((s, i) => s + (X[i] - x0[i]) ** 2, 0);
  // sides that shrink to next to nothing or turn round although nothing asks for it
  const hurt = X => { let k = 0; ents.forEach((e, q) => { const o = L.idx[q]; if (rigid(e)) return; if (!e.pts) { if (!(X[o + 2] > 0.1 * x0[o + 2])) k++; return; } const N = e.pts.length, m = e.t === 'path' || e.open ? N - 1 : N; for (let i = 0; i < m; i++) { const j = (i + 1) % N, a = x0[o + 2 * j] - x0[o + 2 * i], b = x0[o + 2 * j + 1] - x0[o + 2 * i + 1], c = X[o + 2 * j] - X[o + 2 * i], d = X[o + 2 * j + 1] - X[o + 2 * i + 1]; if (a * c + b * d < 0.1 * (a * a + b * b)) k++; } }); return k; };
  // straight to the nearest place that meets everything; where that is far off or does harm, the careful way is tried as well and the better of the two is taken
  const nearest = () => { // from where everything stood, with the slopes of the place reached so far, until that place no longer moves: the least movement that meets it all
    let X = x0.slice(), last = Infinity; for (let it = 0; it < 30; it++) {
      const r = resid(X), J = [], h = 1e-6; for (const j of vs) { const s = X[j]; X[j] = s + h; const r1 = resid(X); X[j] = s; J.push(r1.map((v, i) => (v - r[i]) / h)); }
      const b = r.slice(); J.forEach((q, a) => { const d = x0[vs[a]] - X[vs[a]]; if (d) for (let i = 0; i < b.length; i++) b[i] += q[i] * d; }); const m = b.length, M = Array.from({ length: m }, () => new Float64Array(m)); /* one unknown for every relation, so that what no relation touches cannot move at all */ for (const q of J) for (let i = 0; i < m; i++) if (q[i]) for (let k = 0; k < m; k++) M[i][k] += q[i] * q[k]; for (let i = 0; i < m; i++) M[i][i] += 1e-10 * Math.max(1, M[i][i]); const w = gauss(M, b.map(v => -v)); if (!w || w.some(v => !isFinite(v))) return null; const y = J.map(q => q.reduce((s, v, i) => s + v * w[i], 0));
      let mv = 0; const Y = x0.slice(); vs.forEach((j, i) => { Y[j] += y[i]; mv = Math.max(mv, Math.abs(Y[j] - X[j])); }); X = Y; if (mv < 1e-7) return lm(X, resid, 6, 1e-9, 1); if (it > 8 && mv > last) return null; last = mv; } return null; };
  const straight = () => { const ok = X => off2(X) < 1e-12, c = nearest(); if (c && ok(c) && !hurt(c)) return c; const a = lm(x0.slice(), resid, 60, 1e-9, 1), b = careful(), q = X => [ok(X) ? 0 : 1, ok(X) ? 0 : off2(X), hurt(X), far(X)], A = q(a), B = q(b); for (let i = 0; i < 4; i++) if (Math.abs(A[i] - B[i]) > 1e-9 * (1 + A[i])) return A[i] < B[i] ? a : b; return a; };
  const careful = () => lm(lm(x0.slice(), X => { const R = resid(X); for (const drag of drags) { if (drag.ref.k === 'circ') { R.push((D(drag.ref, X) - drag.d) * drag.w); continue; } const p = P(drag.ref, X); R.push((p[0] - drag.x) * drag.w, (p[1] - drag.y) * drag.w); } for (const i of vs) R.push((X[i] - x0[i]) * 0.02); return R; }, 40), resid, 60);
  x = drags.length ? careful() : straight();
  const res = Math.sqrt(resid(x).reduce((s, v) => s + v * v, 0));
  let dof = null, fix = [];
  if (opts.dof !== false) { // rank of the constraint Jacobian
    const r0 = resid(x); const m = r0.length; const J = []; const h = 1e-6;
    for (const j of vs) { const s = x[j]; x[j] = s + h; const r1 = resid(x); x[j] = s; J.push(r1.map((v, i) => (v - r0[i]) / h)); }
    const r = rank(J, n, m); dof = n - r.rk; fix = r.fix;
  }
  return { x, dof, res, fix };
}

// how many freedoms the relations leave, kept up to date one relation at a time: what a relation asks for is a direction in the space of all numbers, and it is worth something only when the ones before it do not ask for it already.
// Weighing one takes a small part of the time of solving the sketch. It holds where the relations taken hold, so a sketch that is not there yet has to be solved first
export function weigher(ents, cons, ev) {
  cons = cons.filter(c => valid(c.a, ents) && (!c.b || valid(c.b, ents)) && (!c.m || valid(c.m, ents)) && fits(c, ents)); const ice = new Set(); cons = cons.filter(c => { if (c.auto && (c.t === 'fix' || c.t === 'dia')) { ice.add(c.a.e); return false; } return true; });
  const L = layout(ents, gripped(ents, cons)), X = pack(ents, L), Q = [], known = new Float64Array(L.n), h = 1e-6; let dof = 0; for (const k of L.own) if (!ice.has(k)) dof++;
  // the directions one relation asks for, and how far it is from being met
  const rows = c => { const eq = equations(ents, [c], ev, L, cons), r0 = eq.resid(X), at = [...new Set([c.a, c.b, c.m].filter(r => r && r.k !== 'org' && r.k !== 'ax' && !ice.has(r.e)).map(r => r.e))], G = r0.map(() => new Float64Array(L.n)); for (let j = 0; j < L.n; j++) if (at.includes(L.own[j])) { const s = X[j]; X[j] = s + h; const p = eq.resid(X); X[j] = s - h; const m = eq.resid(X); X[j] = s; for (let i = 0; i < G.length; i++) G[i][j] = (p[i] - m[i]) / (2 * h); } return { G, off: Math.max(0, ...r0.map(Math.abs)) }; };
  const size = g => Math.sqrt(g.reduce((s, v) => s + v * v, 0)), put = g => { const l = size(g); if (!(l > 1e-9)) return false; for (let t = 0; t < 2; t++) for (const q of Q) { let d = 0; for (let j = 0; j < g.length; j++) d += g[j] * q[j]; if (d) for (let j = 0; j < g.length; j++) g[j] -= d * q[j]; } const m = size(g); if (!(m > 1e-5 * l)) return false; for (let j = 0; j < g.length; j++) { g[j] /= m; known[j] += g[j] * g[j]; } Q.push(g); dof--; return true; };
  const take = c => { const { G, off } = rows(c), n = G.filter(put).length; if (n && !cons.includes(c)) cons.push(c); return { n, off }; }; for (const c of cons) if (!c.ref) take(c);
  // can something of this shape still move?
  const free = k => { const e = ents[k], o = L.idx[k]; if (ice.has(k)) return false; const J = !e.pts ? 3 : e.ell ? 5 : e.gear ? 2 : 2 * e.pts.length; for (let j = o; j < o + J; j++) if (known[j] < 1 - 1e-6) return true; return !!e.pts && !rigid(e) && L.arc[k].some(j => j >= 0 && known[j] < 1 - 1e-6); };
  return { get dof() { return dof; }, take, free };
}

function gauss(M, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) return null;
    [M[c], M[p]] = [M[p], M[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) { const k = M[r][c] / M[c][c]; if (!k) continue; for (let j = c; j < n; j++) M[r][j] -= k * M[c][j]; b[r] -= k * b[c]; }
  }
  const x = new Array(n); for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let j = r + 1; j < n; j++) s -= M[r][j] * x[j]; x[r] = s / M[r][r]; }
  return x;
}
function rank(Jcols, n, m) { // Jcols: n columns of length m
  const A = []; for (let i = 0; i < m; i++) { const row = new Float64Array(n); for (let j = 0; j < n; j++) row[j] = Jcols[j][i]; A.push(row); }
  let rk = 0; const used = new Array(m).fill(false), row = new Array(n).fill(-1);
  for (let c = 0; c < n; c++) {
    let p = -1, best = 1e-7; for (let r = 0; r < m; r++) if (!used[r] && Math.abs(A[r][c]) > best) { best = Math.abs(A[r][c]); p = r; }
    if (p < 0) continue; used[p] = true; row[c] = p; rk++;
    for (let r = 0; r < m; r++) if (r !== p) { const k = A[r][c] / A[p][c]; if (k) for (let j = c; j < n; j++) A[r][j] -= k * A[p][j]; }
  }
  // an unknown is settled when nothing that is still free enters its row
  const free = []; for (let c = 0; c < n; c++) if (row[c] < 0) free.push(c);
  return { rk, fix: row.map((p, c) => p >= 0 && free.every(j => Math.abs(A[p][j] / A[p][c]) < 1e-5)) };
}

// Keep constraint references valid after editing the sketch.
export function remapCons(cons, fn) { // fn(ref) -> new ref or null to drop
  const out = [];
  for (const c of cons || []) { const a = fn(c.a), b = c.b ? fn(c.b) : null, m = c.m ? fn(c.m) : null; if (!a || (c.b && !b) || (c.m && !m)) continue; out.push({ ...c, a, b: c.b ? b : undefined, ...(m ? { m } : {}) }); }
  return out;
}
// what a typed size of a sketch cannot be, in words: the same in the sketch and on the model. now: what it measures before
export const conNo = (c, x, now) => { if (c.t === 'cr') return x >= 0 ? '' : 'It cannot be less than 0'; if (['len', 'dia', 'rad', 'alen', 'ea', 'eb', 'plen', 'hs', 'wall'].includes(c.t)) return x > 0 ? '' : 'It has to be more than 0'; if (['dist', 'dx', 'dy', 'pl', 'cd'].includes(c.t)) { if (x < 0 && now >= 0) return 'A size cannot be less than 0. To change the side, drag it across'; if (Math.abs(x) < 1e-9 && c.a?.e === c.b?.e && c.a?.k !== 'ax' && c.b?.k !== 'ax' && c.a?.k !== 'org' && c.b?.k !== 'org') return 'Nought would close this outline up. It has to be more than 0'; } return ''; };
