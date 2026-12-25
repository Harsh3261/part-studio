// Geometric constraint solver for sketches (damped least squares / Levenberg–Marquardt).
// Entities: {t:'poly', pts:[[x,y,r]...]} and {t:'circle', c:[x,y], d}.
// References: point {k:'pt', e, i} | circle centre {k:'ctr', e} | origin {k:'org'} | segment {k:'seg', e, i} | circle {k:'circ', e}
// Constraint: {t, a, b?, v?(expression string), x?, y?}

export const CONS = {
  h: { label: 'Horizontal', sym: 'H' }, v: { label: 'Vertical', sym: 'V' }, coin: { label: 'Coincident', sym: '•' }, on: { label: 'Coincident', sym: '•' }, mid: { label: 'Midpoint', sym: 'M' }, cen: { label: 'Centred on', sym: '⌖' }, reg: { label: 'Regular polygon', sym: '⬡' },
  col: { label: 'Collinear', sym: '⫽' }, par: { label: 'Parallel', sym: '∥' }, perp: { label: 'Perpendicular', sym: '⊥' }, tan: { label: 'Tangent', sym: 'T' }, eq: { label: 'Equal', sym: '=' },
  conc: { label: 'Concentric', sym: '◎' }, cor: { label: 'Coradial', sym: '◉' }, sym: { label: 'Symmetric', sym: '⇹' }, fix: { label: 'Fix', sym: '⚓' },
  hv: { label: 'Level with each other', sym: '—' }, vv: { label: 'Above each other', sym: '|' },
  len: { label: 'Length', dim: true }, dia: { label: 'Diameter', dim: true }, rad: { label: 'Radius', dim: true }, alen: { label: 'Arc length', dim: true }, ang: { label: 'Angle', dim: true },
  dist: { label: 'Distance', dim: true }, dx: { label: 'Horizontal distance', dim: true }, dy: { label: 'Vertical distance', dim: true },
  ang2: { label: 'Angle between', dim: true }, ang3: { label: 'Angle at a corner', dim: true }, pl: { label: 'Distance to line', dim: true },
  sy: { label: 'Mirrored left and right', sym: '⇹' }, sx: { label: 'Mirrored up and down', sym: '⇳' }
};
// the ends of side i, and whether it is an arc. A centre line has two points and one side; an outline closes on itself
const next = (e, i) => (i + 1) % e.pts.length;
export const isArc = (ents, r) => r?.k === 'seg' && Math.abs(ents[r.e]?.pts?.[r.i]?.[3] || 0) > 1e-6;
export const isLine = (ents, r) => r?.k === 'ax' || (r?.k === 'seg' && !isArc(ents, r));
export const isRound = (ents, r) => r?.k === 'circ' || isArc(ents, r);
export const isPoint = r => ['pt', 'ctr', 'actr', 'org'].includes(r?.k);
export const sides = e => !e.pts ? 0 : e.t === 'cl' ? 1 : e.t === 'poly' ? e.pts.length : 0;

const BK = 20; // how far an arc bends is a small number: scaled so it counts like a length
// every point is two unknowns, every arc adds how far it bends, every circle is a centre and a diameter
function layout(ents) {
  const idx = [], arc = []; let n = 0;
  ents.forEach((e, k) => { idx[k] = n; if (e.pts) { n += e.pts.length * 2; arc[k] = e.pts.map((p, i) => e.t === 'poly' && Math.abs(p[3] || 0) > 1e-6 ? n++ : -1); } else n += 3; });
  return { idx, arc, n };
}
function pack(ents, L) {
  const x = new Float64Array(L.n);
  ents.forEach((e, k) => { const o = L.idx[k]; if (e.pts) e.pts.forEach((p, i) => { x[o + 2 * i] = p[0]; x[o + 2 * i + 1] = p[1]; if (L.arc[k][i] >= 0) x[L.arc[k][i]] = p[3] * BK; }); else { x[o] = e.c[0]; x[o + 1] = e.c[1]; x[o + 2] = e.d; } });
  return x;
}
function unpack(ents, L, x) {
  return ents.map((e, k) => { const o = L.idx[k]; if (e.pts) return { ...e, pts: e.pts.map((p, i) => { const q = [x[o + 2 * i], x[o + 2 * i + 1], ...p.slice(2)]; if (L.arc[k][i] >= 0) q[3] = x[L.arc[k][i]] / BK; return q; }) }; return { ...e, c: [x[o], x[o + 1]], d: x[o + 2] }; });
}
export function valid(ref, ents) {
  if (!ref) return false; if (ref.k === 'org' || ref.k === 'ax') return true; const e = ents[ref.e]; if (!e) return false;
  if (ref.k === 'pt') return !!e.pts && ref.i >= 0 && ref.i < e.pts.length;
  if (ref.k === 'seg') return ref.i >= 0 && ref.i < sides(e);
  if (ref.k === 'actr') return isArc(ents, { k: 'seg', e: ref.e, i: ref.i });
  return e.t === 'circle';
}

// a side that was bent or straightened can leave a relation without meaning
function fits(c, E) { const r = q => isRound(E, q), l = q => isLine(E, q); switch (c.t) { case 'tan': return r(c.a) || r(c.b); case 'cor': return r(c.a) && r(c.b); case 'rad': case 'alen': return r(c.a) && (c.t === 'rad' || c.a.k === 'seg'); case 'eq': return r(c.a) === r(c.b); case 'par': case 'perp': case 'ang2': case 'col': return l(c.a) && l(c.b); case 'on': case 'pl': return isPoint(c.a) && !isPoint(c.b) && (c.t === 'on' || l(c.b)); case 'sym': return !!c.m && l(c.m); case 'cen': case 'ang3': return !!c.m && isPoint(c.a) && isPoint(c.b) && isPoint(c.m); } return true; }

export function solveSketch(ents, cons, ev, opts = {}) {
  ents = ents || []; cons = (cons || []).filter(c => valid(c.a, ents) && (!c.b || valid(c.b, ents)) && (!c.m || valid(c.m, ents)) && fits(c, ents));
  if (!cons.length && !opts.drag) return { ents, ok: true, dof: null, res: 0, cons };
  const L = layout(ents); let x = pack(ents, L);
  // an arc from a to b that bends by k: its centre and radius
  const Arc = (r, X) => { const [a, b] = S(r, X), k = X[L.arc[r.e][r.i]] / BK || 1e-9, q = (1 - k * k) / (4 * k); return { c: [(a[0] + b[0]) / 2 - (b[1] - a[1]) * q, (a[1] + b[1]) / 2 + (b[0] - a[0]) * q], r: Math.hypot(b[0] - a[0], b[1] - a[1]) * (1 + k * k) / (4 * Math.abs(k)) }; };
  const P = (r, X) => { if (r.k === 'org') return [0, 0]; if (r.k === 'actr' || r.k === 'seg') return Arc(r, X).c; const o = L.idx[r.e]; if (r.k === 'ctr' || r.k === 'circ') return [X[o], X[o + 1]]; return [X[o + 2 * r.i], X[o + 2 * r.i + 1]]; };
  const S = (r, X) => { if (r.k === 'ax') return [[0, 0], r.i ? [0, 1] : [1, 0]]; const e = ents[r.e], o = L.idx[r.e], j = next(e, r.i); return [[X[o + 2 * r.i], X[o + 2 * r.i + 1]], [X[o + 2 * j], X[o + 2 * j + 1]]]; };
  const D = (r, X) => X[L.idx[r.e] + 2], R0 = (r, X) => r.k === 'circ' ? D(r, X) / 2 : Arc(r, X).r;
  const off = (p, [a, b]) => { const ux = b[0] - a[0], uy = b[1] - a[1]; return ((p[1] - a[1]) * ux - (p[0] - a[0]) * uy) / (Math.hypot(ux, uy) || 1e-9); }, unit = ([a, b]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  // two sides that meet at a corner: which corner
  const tied = (a, b) => cons.some(c => c.t === 'coin' && ((same(c.a, a) && same(c.b, b)) || (same(c.a, b) && same(c.b, a)))), same = (a, b) => a.k === b.k && a.e === b.e && a.i === b.i, endsOf = r => r.k !== 'seg' ? [] : [{ k: 'pt', e: r.e, i: r.i }, { k: 'pt', e: r.e, i: next(ents[r.e], r.i) }];
  const joint = (a, b) => { for (const p of endsOf(a)) for (const q of endsOf(b)) if (same(p, q) || tied(p, q)) return p; return null; }, J = new Map(cons.map(c => [c, c.t === 'tan' ? joint(c.a, c.b) : null]));
  const vals = cons.map(c => { if (!CONS[c.t]?.dim) return 0; try { const v = ev ? ev(c.v) : parseFloat(c.v); return isFinite(v) ? v : NaN; } catch (e) { return NaN; } });
  const resid = X => {
    const R = [];
    cons.forEach((c, k) => {
      if (c.ref) return; const v = c.t === 'pl' && c.dbl ? vals[k] / 2 : c.t === 'dia' && c.half ? vals[k] * 2 : vals[k]; if (CONS[c.t]?.dim && !isFinite(v)) return;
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
        case 'on': { const p = P(c.a, X); if (isRound(ents, c.b)) { const q = P(c.b, X); R.push(Math.hypot(p[0] - q[0], p[1] - q[1]) - R0(c.b, X)); } else R.push(off(p, S(c.b, X))); break; }
        case 'coin': case 'conc': { const p = P(c.a, X), q = P(c.b, X); R.push(p[0] - q[0], p[1] - q[1]); break; }
        case 'cor': { const p = P(c.a, X), q = P(c.b, X); R.push(p[0] - q[0], p[1] - q[1], R0(c.a, X) - R0(c.b, X)); break; }
        case 'sym': { // about line m: the middle lies on it, and the join crosses it square. Lines pair their ends, round things their centres and sizes
          const l = S(c.m, X), u = unit(l), put = (p, q) => R.push(off([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l), (q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1]); if (isPoint(c.a) || isRound(ents, c.a)) { put(P(c.a, X), P(c.b, X)); if (isRound(ents, c.a)) R.push(R0(c.a, X) - R0(c.b, X)); } else { const [a, b] = S(c.a, X), [p, q] = S(c.b, X); c.x2 ? (put(a, q), put(b, p)) : (put(a, p), put(b, q)); } break;
        }
        case 'reg': { // every corner is the one before it, turned about the centre
          const e = ents[c.a.e], n = e.pts.length, Q = e.pts.map((_, i) => P({ k: 'pt', e: c.a.e, i }, X)), C = [Q.reduce((a, p) => a + p[0], 0) / n, Q.reduce((a, p) => a + p[1], 0) / n]; let A = 0; e.pts.forEach((p, i) => { const q = e.pts[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; });
          const t = (A < 0 ? -1 : 1) * 2 * Math.PI / n, co = Math.cos(t), si = Math.sin(t); for (let i = 0; i < n; i++) { const p = Q[i], q = Q[(i + 1) % n], x = p[0] - C[0], y = p[1] - C[1]; R.push(q[0] - C[0] - co * x + si * y, q[1] - C[1] - si * x - co * y); } if (c.m) { const m = P(c.m, X); R.push(C[0] - m[0], C[1] - m[1]); } break; }
        case 'cen': { const p = P(c.a, X), q = P(c.b, X), m = P(c.m, X); R.push((p[0] + q[0]) / 2 - m[0], (p[1] + q[1]) / 2 - m[1]); break; }
        case 'hv': { const p = P(c.a, X), q = P(c.b, X); R.push(p[1] - q[1]); break; }
        case 'vv': { const p = P(c.a, X), q = P(c.b, X); R.push(p[0] - q[0]); break; }
        case 'fix': if (isPoint(c.a)) { const p = P(c.a, X); R.push(p[0] - c.x, p[1] - c.y); } else if (c.a.k === 'circ') { const p = P(c.a, X); R.push(p[0] - c.x, p[1] - c.y, D(c.a, X) - c.z); } else { const [a, b] = S(c.a, X); R.push(a[0] - c.x, a[1] - c.y, b[0] - c.x2, b[1] - c.y2); if (isArc(ents, c.a)) R.push(X[L.arc[c.a.e][c.a.i]] - c.z * BK); } break;
        case 'dia': R.push(D(c.a, X) - v); break;
        case 'rad': R.push(R0(c.a, X) - v); break;
        case 'alen': R.push(Arc(c.a, X).r * 4 * Math.atan(Math.abs(X[L.arc[c.a.e][c.a.i]] / BK)) - v); break;
        case 'dist': { const p = P(c.a, X), q = P(c.b, X); R.push(Math.hypot(q[0] - p[0], q[1] - p[1]) - v); break; }
        case 'dx': { const p = P(c.a, X), q = P(c.b, X); R.push(Math.abs(q[0] - p[0]) - Math.abs(v)); break; }
        case 'dy': { const p = P(c.a, X), q = P(c.b, X); R.push(Math.abs(q[1] - p[1]) - Math.abs(v)); break; }
        case 'pl': R.push(Math.abs(off(P(c.a, X), S(c.b, X))) - Math.abs(v)); break;
        case 'sy': { const p = P(c.a, X), q = P(c.b, X); R.push(p[0] + q[0], p[1] - q[1]); break; }
        case 'sx': { const p = P(c.a, X), q = P(c.b, X); R.push(p[0] - q[0], p[1] + q[1]); break; }
        case 'mid': { const p = P(c.a, X); const [a, b] = S(c.b, X); R.push(p[0] - (a[0] + b[0]) / 2, p[1] - (a[1] + b[1]) / 2); break; }
        case 'tan': { const j = J.get(c), ra = isRound(ents, c.a), rb = isRound(ents, c.b);
          if (j) { // they share a corner, so it is their directions there that must agree
            const p = P(j, X), n = r => { if (isRound(ents, r)) { const q = P(r, X), l = R0(r, X) || 1e-9; return [(p[0] - q[0]) / l, (p[1] - q[1]) / l]; } const u = unit(S(r, X)); return [u[1], -u[0]]; }, a = n(c.a), b = n(c.b); R.push((a[0] * b[1] - a[1] * b[0]) * Math.min(1e3, ra ? R0(c.a, X) : R0(c.b, X))); break; }
          if (ra && rb) { const p = P(c.a, X), q = P(c.b, X), d = Math.hypot(p[0] - q[0], p[1] - q[1]); R.push(c.in ? d - Math.abs(R0(c.a, X) - R0(c.b, X)) : d - R0(c.a, X) - R0(c.b, X)); break; }
          const [l, o] = ra ? [c.b, c.a] : [c.a, c.b]; R.push(Math.abs(off(P(o, X), S(l, X))) - R0(o, X)); break; }
      }
    });
    return R;
  };
  const n = L.n;
  const lm = (x, full, iters) => {
  let r = full(x); let f = r.reduce((s, v) => s + v * v, 0); let lam = 1e-3;
  const jac = (X, r0) => { const J = []; const h = 1e-6; for (let j = 0; j < n; j++) { const s = X[j]; X[j] = s + h; const r1 = full(X); X[j] = s; J.push(r1.map((v, i) => (v - r0[i]) / h)); } return J; }; // column-major
  for (let it = 0; it < iters && f > 1e-20; it++) {
    const J = jac(x, r); const m = r.length;
    const A = Array.from({ length: n }, () => new Float64Array(n)), g = new Float64Array(n);
    for (let a = 0; a < n; a++) { const Ja = J[a]; let s = 0; for (let i = 0; i < m; i++) s += Ja[i] * r[i]; g[a] = s; for (let b = a; b < n; b++) { const Jb = J[b]; let t = 0; for (let i = 0; i < m; i++) t += Ja[i] * Jb[i]; A[a][b] = A[b][a] = t; } }
    let improved = false;
    for (let tries = 0; tries < 8; tries++) {
      const M = A.map((row, i) => { const q = Float64Array.from(row); q[i] += lam * (row[i] + 1e-6); return q; });
      const d = gauss(M, Array.from(g, v => -v)); if (!d) { lam *= 10; continue; }
      const xn = x.map((v, i) => v + d[i]); const rn = full(xn); const fn = rn.reduce((s, v) => s + v * v, 0);
      if (fn < f) { x = xn; r = rn; f = fn; lam = Math.max(1e-9, lam / 5); improved = true; break; }
      lam *= 10;
    }
    if (!improved) break;
  }
  return x;
  };
  // Phase 1: satisfy constraints (and the drag target) while moving as little as possible; phase 2: constraints only.
  const x0 = Float64Array.from(x); const drag = opts.drag;
  x = lm(x, X => { const R = resid(X); if (drag) { const p = P(drag.ref, X); R.push((p[0] - drag.x) * drag.w, (p[1] - drag.y) * drag.w); } for (let i = 0; i < n; i++) R.push((X[i] - x0[i]) * 0.02); return R; }, 40);
  x = lm(x, resid, 60);
  const res = Math.sqrt(resid(x).reduce((s, v) => s + v * v, 0));
  let dof = null;
  if (opts.dof !== false) { // rank of the constraint Jacobian
    const r0 = resid(x); const m = r0.length; const J = []; const h = 1e-6;
    for (let j = 0; j < n; j++) { const s = x[j]; x[j] = s + h; const r1 = resid(x); x[j] = s; J.push(r1.map((v, i) => (v - r0[i]) / h)); }
    dof = n - rank(J, n, m);
  }
  return { ents: unpack(ents, L, x), ok: res < 1e-4, dof, res, cons };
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
  let rk = 0; const used = new Array(m).fill(false);
  for (let c = 0; c < n; c++) {
    let p = -1, best = 1e-7; for (let r = 0; r < m; r++) if (!used[r] && Math.abs(A[r][c]) > best) { best = Math.abs(A[r][c]); p = r; }
    if (p < 0) continue; used[p] = true; rk++;
    for (let r = 0; r < m; r++) if (r !== p) { const k = A[r][c] / A[p][c]; if (k) for (let j = c; j < n; j++) A[r][j] -= k * A[p][j]; }
  }
  return rk;
}

// Keep constraint references valid after editing the sketch.
export function remapCons(cons, fn) { // fn(ref) -> new ref or null to drop
  const out = [];
  for (const c of cons || []) { const a = fn(c.a), b = c.b ? fn(c.b) : null, m = c.m ? fn(c.m) : null; if (!a || (c.b && !b) || (c.m && !m)) continue; out.push({ ...c, a, b: c.b ? b : undefined, ...(m ? { m } : {}) }); }
  return out;
}
