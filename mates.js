// Mates solved together. Every free component has three moves and three turns; every mate says how far it is from being met;
// a damped least squares solver then moves as few components as it can, by as little as it can, until all of them are met.
// A reference is a point (and direction) in the component's own axes: { item, p, n, k, r, circ }
//   k: 'plane' | 'line' (straight edge) | 'axis' (round face or round edge, r = radius) | 'point' (corner) | 'ball'; circ: a round edge; item null: the assembly itself
import { pathFor } from './path.js';
import { lawAt } from './lawtab.js';
const D2R = Math.PI / 180, TAU = 2 * Math.PI;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), norm = a => mul(a, 1 / (len(a) || 1));
const flatTo = (v, n) => sub(v, mul(n, dot(v, n))), angAbout = (a, b, n) => Math.atan2(dot(cross(a, b), n), dot(a, b)), wrap = (v, T) => v - Math.round(v / T) * T;
const square = (s, n) => { const f = flatTo(s, n); return len(f) > 1e-6 ? norm(f) : side(n); };
export const side = n => norm(flatTo(Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], n)); // a direction square to n, always the same one
// turns in degrees about X, then Y, then Z, as a 3×3 matrix by rows, and back
export const rotOf = (rx, ry, rz) => { const [a, b, c] = [rx, ry, rz].map(v => (+v || 0) * D2R), cx = Math.cos(a), sx = Math.sin(a), cy = Math.cos(b), sy = Math.sin(b), cz = Math.cos(c), sz = Math.sin(c); return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx]; };
export const anglesOf = R => { const sy = Math.max(-1, Math.min(1, -R[6])); if (Math.abs(sy) > 1 - 1e-13) return [Math.atan2(-R[5], R[4]) / D2R, Math.asin(sy) / D2R, 0]; return [Math.atan2(R[7], R[8]) / D2R, Math.asin(sy) / D2R, Math.atan2(R[3], R[0]) / D2R]; };
const ap = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]], tr = R => [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
const mm = (A, B) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[3 * i + j] = A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j]; return r; };
const turnM = w => { const t = len(w); if (t < 1e-15) return [1, 0, 0, 0, 1, 0, 0, 0, 1]; const [x, y, z] = mul(w, 1 / t), c = Math.cos(t), s = Math.sin(t), k = 1 - c; return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k]; };
const WORLD = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] };
export const bodies = items => new Map(items.map(i => [i.id, { R: rotOf(i.rx, i.ry, i.rz), t: [+i.x || 0, +i.y || 0, +i.z || 0] }]));
// references of older files have no kind: the mate says what they were
const kindOf = (r, t) => r.k || (['axis', 'screw', 'gear', 'ujoint'].includes(t) ? 'axis' : 'plane');
export const placer = B => (r, t) => { const b = B.get(r.item) || WORLD, n0 = r.n && norm(r.n); return { b, k: kindOf(r, t), r: Math.abs(r.r || 0), circ: r.circ, p: r.p ? add(b.t, ap(b.R, r.p)) : b.t, n: n0 && ap(b.R, n0), s: n0 && ap(b.R, r.s ? square(r.s, n0) : side(n0)) }; };
const REFS = ['mov', 'mov2', 'fix', 'fix2', 'mid'];
export const itemsOf = m => [...new Set(REFS.map(k => m[k]?.item).filter(Boolean))];
const lineLike = o => o.k === 'line' || o.k === 'axis', asPlane = (o, q) => o.circ && q.k === 'plane' ? { ...o, k: 'plane' } : o;
const between = (v, lim, T) => { let [a, b] = [Math.min(...lim), Math.max(...lim)]; if (T) { const c = (a + b) / 2; v = c + wrap(v - c, T); } return v > b ? v - b : v < a ? v - a : 0; };

// While things move, a gear remembers where it was at the start of the step. The teeth then keep the turn they are in, however fast a small gear spins
// What an angle does not tell, whole turns, the solver has counted (w, the way a part has turned since the step began). SP: the same for the parts that are put in place last
let TR = null, SP = null; const since = (x, b, n) => { const v = wrap(x, TAU); return b?.w ? v + TAU * Math.round((dot(b.w, n) - v) / TAU) : v; };
const turned = (m, a, b, q, c, st, A, na, B, nb) => { if (!TR) return wrap(a + q * b + c, st); let t = TR.get(m); if (!t) TR.set(m, t = { a, b, r: wrap(a + q * b + c, st) }); const r = t.r + since(a - t.a, A.b, na) + q * since(b - t.b, B.b, nb); return (Math.abs(q) < 1 ? B : A).b?.w ? r : wrap(r, TAU * Math.min(1, Math.abs(q))); /* the faster of the two may go round more than once in one step. Where its turns are counted that is known; else only how far the slower one has turned is beyond doubt, and a wheel further down the chain could end up a part of a turn off */ };
// the same for a thread or a rack: a: the angle, b: the angle that belongs to the place along the way. What only spins makes every turn of it
const wound = (m, a, b, A, B, n) => { const r = wrap(a - b, TAU); if (!TR) return r; let t = TR.get(m); if (!t) TR.set(m, t = { a, b, r }); return A.b.spin || B.b.spin ? t.r + since(a - t.a, { w: sub(A.b.w || [0, 0, 0], B.b.w || [0, 0, 0]) }, n) - (b - t.b) : r; };
// How far a mate is from being met, as lengths in mm. Turns are multiplied by L, the size of the assembly, so both kinds count alike. drv: { m, v } drives one mate to a value, { many: Map(mate → value) } several at once
// what the table says where the wheel stands now: a, its angle in the table, and v, where the part belongs (mm, or degrees when it turns)
export const lawOf = (m, at) => { if (!m.mov2 || !m.fix2 || !m.tab?.length) return null; const W = at(m.mov2, 'axis'), F = at(m.fix2, 'axis'), a = (m.back ? -1 : 1) * (angAbout(F.s, W.s, F.n) / D2R - (m.th0 || 0)) + (m.start || 0); return { a, v: (m.v0 || 0) + (m.flip ? -1 : 1) * (lawAt(m.tab, a) - lawAt(m.tab, m.start || 0)) }; };
export function residual(m, at, L, drv) {
  let A = at(m.mov, m.type), B = m.fix && at(m.fix, m.type); const out = [], D = !drv ? null : drv.many ? drv.many.get(m) ?? null : drv.m === m ? drv.v : null, off = m.off || 0;
  const para = (a, b, s) => { if (!s) s = dot(a, b) < 0 ? -1 : 1; const d = sub(a, mul(b, s)); out.push(L * d[0], L * d[1], L * d[2]); }, onLine = (p, l) => { const v = flatTo(sub(p, l.p), l.n), d = m.play > 0 && m.type === 'axis' ? len(v) : 0; out.push(...(m.play > 0 && m.type === 'axis' ? mul(v, d <= m.play ? 0 : 1 - m.play / d) : v)); }, /* play: how far the two centre lines may be apart */ square = (a, b) => out.push(L * dot(a, b));
  const rnd = o => m.type === 'dist' && m.from && o.k !== 'plane' && o.r ? (m.from === 'near' ? o.r : -o.r) : 0, gap = v => out.push(D != null ? v - D : m.lim ? between(v, m.lim) : v - off), angle = v => { if (D != null) out.push(L * wrap(v - D * D2R, TAU)); else if (m.alim) out.push(L * between(v / D2R, m.alim, 360) * D2R); };
  switch (m.type) {
    case 'face': case 'dist': {
      const d = m.type === 'dist'; A = asPlane(A, B); B = asPlane(B, A); const pl = B.k === 'plane' ? B : A.k === 'plane' ? A : null, o = pl === B ? A : B, plain = !d && !off && !m.lim && D == null;
      if (pl) { if (o.k === 'plane') para(o.n, pl.n, d ? m.al : m.flip ? 1 : -1); else if (lineLike(o)) square(o.n, pl.n); const h = dot(sub(o.p, pl.p), pl.n); if (m.cen && o.k === 'plane') { out.push(...flatTo(sub(A.p, B.p), pl.n)); /* p is the middle of each outline then */ if (m.lockR != null) out.push(L * wrap(angAbout(B.s, A.s, B.n) - m.lockR * D2R, TAU)); } gap((d && m.flip ? -h : h) - rnd(o)); break; }
      if (A.circ && B.circ && !d) { para(A.n, B.n, m.al); const v = sub(A.p, B.p), h = dot(v, B.n); out.push(...flatTo(v, B.n)); gap(h); break; }
      if (lineLike(A) && lineLike(B)) { para(A.n, B.n, m.al); plain ? onLine(A.p, B) : gap(len(flatTo(sub(A.p, B.p), B.n)) - rnd(A) - rnd(B)); break; }
      if (lineLike(A) || lineLike(B)) { const l = lineLike(A) ? A : B, q = l === A ? B : A; plain ? onLine(q.p, l) : gap(len(flatTo(sub(q.p, l.p), l.n)) - rnd(q) - rnd(l)); break; }
      plain ? out.push(...sub(A.p, B.p)) : gap(len(sub(A.p, B.p)) - rnd(A) - rnd(B)); break;
    }
    case 'axis': { const a = !!A.n && lineLike(A), b = !!B.n && lineLike(B); if (a && b) { para(A.n, B.n, m.al); onLine(A.p, B); if (m.lockR != null) out.push(L * wrap(angAbout(B.s, A.s, B.n) - m.lockR * D2R, TAU)); else angle(angAbout(B.s, A.s, B.n) - (m.z0 || 0) * D2R); } else if (a || b) onLine((a ? B : A).p, a ? A : B); else out.push(...sub(A.p, B.p)); break; }
    case 'par': (A.k === 'plane') === (B.k === 'plane') ? para(A.n, B.n, m.al) : square(A.n, B.n); break;
    case 'perp': (A.k === 'plane') === (B.k === 'plane') ? square(A.n, B.n) : para(A.n, B.n, m.al); break;
    case 'ang': { const ax = m.ax && norm(ap(B.b.R, m.ax)); const cr = cross(B.n, A.n); let t = (ax && dot(cr, ax) < 0 ? -1 : 1) * Math.atan2(len(cr), dot(A.n, B.n)); if ((A.k === 'plane') !== (B.k === 'plane')) t = Math.PI / 2 - t; if (D != null || m.alim) angle(m.flip ? -t : t); else out.push(L * wrap(t - (m.flip ? -1 : 1) * (m.ang ?? 90) * D2R, TAU)); break; }
    case 'tan': {
      const pl = A.k === 'plane' ? A : B.k === 'plane' ? B : null; if (pl) { const o = pl === A ? B : A; if (o.k === 'axis') square(o.n, pl.n); out.push((m.flip ? -1 : 1) * dot(sub(o.p, pl.p), pl.n) - o.r); break; }
      const want = d => out.push(d - (m.flip ? Math.abs(A.r - B.r) : A.r + B.r)); if (!lineLike(A) && !lineLike(B)) { want(len(sub(A.p, B.p))); break; }
      if (A.k === 'axis' && B.k === 'axis') { para(A.n, B.n, m.al); want(len(flatTo(sub(A.p, B.p), B.n))); break; } const l = lineLike(A) ? A : B, o = l === A ? B : A, d = sub(o.p, l.p); if (!lineLike(o)) { want(len(flatTo(d, l.n))); break; } if (m.along) { para(A.n, B.n, m.al); want(len(flatTo(d, l.n))); break; } const c = cross(l.n, o.n); want(Math.abs(dot(d, c)) / Math.max(1e-6, len(c))); break;
    }
    case 'width': { const b2 = at(m.fix2, 'face'), pb = mul(add(B.p, b2.p), 0.5); if (m.mov2) { para(A.n, B.n, m.al); A = { ...A, p: mul(add(A.p, at(m.mov2, 'face').p), 0.5) }; } else if (lineLike(A)) square(A.n, B.n); if (!m.at && D == null) { out.push(dot(sub(A.p, pb), B.n)); break; } { const g = dot(sub(b2.p, B.p), B.n), G = Math.abs(g), T = m.mov2 ? Math.abs(dot(sub(at(m.mov2, 'face').p, at(m.mov, 'face').p), B.n)) : 0, s0 = Math.sign(g || 1) * dot(sub(A.p, B.p), B.n), s = (m.rev ? G - s0 : s0) - T / 2; /* s: from the first side to the near side of the part */ out.push(D != null ? s - D : m.at === 'dist' ? s - off : m.at === 'pct' ? s - (G - T) * (m.pct ?? 50) / 100 : m.wide ? 0 : between(s, [0, Math.max(0, G - T)])); } break; }
    case 'sym': { const M = at(m.mid, 'face'), v = n => sub(n, mul(M.n, 2 * dot(n, M.n))), p = add(M.p, v(sub(A.p, M.p))); if (A.k === 'plane' && B.k === 'plane') { para(v(A.n), B.n, m.al); out.push(dot(sub(p, B.p), B.n)); } else if (lineLike(A) && lineLike(B)) { para(v(A.n), B.n, m.al); onLine(p, B); } else out.push(...sub(p, B.p)); break; }
    case 'hinge': { const a = at(m.mov2, 'face'), b = at(m.fix2, 'face'); para(A.n, B.n, m.al); onLine(A.p, B); out.push(dot(sub(a.p, b.p), b.n) - off); const v = angAbout(B.s, A.s, B.n) - (m.a0 || 0) * D2R; if (m.hold != null && D == null) out.push(L * wrap(v - m.hold * D2R, TAU)); else angle(v); break; }
    case 'slot': { const e = at(m.fix2, 'axis'), d = flatTo(sub(e.p, B.p), B.n), l = len(d) || 1, u = mul(d, 1 / l), q = sub(A.p, B.p), s1 = dot(q, u), s = m.rev ? l - s1 : s1; para(A.n, B.n, m.al); out.push(dot(q, cross(B.n, u)), D != null ? s - D : m.at === 'mid' ? s - l / 2 : m.at === 'dist' ? s - off : m.at === 'pct' ? s - l * (m.pct ?? 50) / 100 : m.wide ? 0 : between(s, [0, l])); if (m.lockR != null) out.push(L * wrap(angAbout(B.s, A.s, B.n) - m.lockR * D2R, TAU)); break; }
    case 'law': { const q = lawOf(m, at); if (!q) break; if (m.turns) out.push(L * wrap(angAbout(B.s, A.s, B.n) - q.v * D2R, TAU)); else out.push(dot(sub(A.p, B.p), B.n) - q.v); break; } // goes as far as the table says for the angle the wheel stands at
    case 'path': { const G = pathFor(m.fix); if (!G) break; const c = m.fix.on, R = c ? mm(B.b.R, c.R) : B.b.R, q = ap(tr(R), sub(A.p, c ? add(B.b.t, ap(B.b.R, c.t)) : B.b.t)), v = D != null ? D : m.at === 'dist' ? m.off || 0 : m.at === 'pct' ? G.L * (m.pct ?? 50) / 100 : null, s = v == null ? G.near(q) : m.rev ? G.L - v : v;
      out.push(...sub(q, G.at(s).p)); if (v != null && !G.closed) out.push(between(v, [0, G.L])); if (m.turn && m.tr) { const W = m.turn === 'keep' ? m.tr : mm(G.frame(s), m.tr), Q = mm(tr(R), A.b.R); for (let i = 0; i < 9; i++) out.push(L * (Q[i] - W[i]) * Math.SQRT1_2); } break; } // a point stays on a path of the other part. The part itself is free to turn, keeps its direction, or turns with the path
    case 'lock': { const r = m.rel, R = mm(B.b.R, [r[0], r[4], r[8], r[1], r[5], r[9], r[2], r[6], r[10]]), t = add(B.b.t, ap(B.b.R, [r[12], r[13], r[14]])); out.push(...sub(A.b.t, t)); for (let i = 0; i < 9; i++) out.push(L * (A.b.R[i] - R[i]) * Math.SQRT1_2); break; }
    case 'gear': { if (!(m.za > 0 && m.zb > 0)) break; const N = B.n, d = flatTo(sub(B.p, A.p), N), as = norm(flatTo(A.s, N)), st = TAU / m.za;
      if (m.ring && len(d) > 1e-3 && Math.abs(dot(A.n, B.n)) > 0.996) { /* one runs inside the other, which has its teeth inside: both turn the same way, and they meet on the line through both middles, on the side of the smaller one */ const u = norm(d); out.push(L * turned(m, angAbout(u, as, N), angAbout(u, B.s, N), -m.zb / m.za, (m.ring === 'b' ? -Math.PI * (1 - m.zb / m.za) : 0) - (m.phase || 0) * D2R, st, A, N, B, N)); break; }
      if (m.same) { const w = side(N); out.push(L * turned(m, angAbout(w, as, N), angAbout(w, B.s, N), (m.rev ? 1 : -1) * m.zb / m.za, -(m.c0 || 0), st, A, N, B, N)); break; }
      if (Math.abs(dot(A.n, B.n)) < 0.996) { /* axes at an angle: bevel gears. Each turns from the line towards the other one; near the contact both rims move the same way */
        const g = sub(B.p, A.p), face = (n, o, w) => { const q = norm(flatTo(o, n)); return dot(w, q) < 0 ? mul(q, -1) : q; }, ua = face(A.n, B.n, g), ub = face(B.n, A.n, mul(g, -1)), s = Math.sign(dot(cross(A.n, ua), cross(B.n, ub))) || 1;
        out.push(L * turned(m, angAbout(ua, norm(flatTo(A.s, A.n)), A.n), angAbout(ub, B.s, B.n), -s * m.zb / m.za, st / 2 - (m.phase || 0) * D2R, st, A, A.n, B, B.n)); break; }
      if (len(d) < 1e-3) break; const u = norm(d); /* a tooth of one sits in the gap of the other on the line between their centres */ out.push(L * turned(m, angAbout(u, as, N), angAbout(u, B.s, N), m.zb / m.za, (0.5 - m.zb / 2) * st - (m.phase || 0) * D2R, st, A, N, B, N)); break; }
    case 'screw': out.push(/* told in mm along the axis: with a fine thread an angle would weigh thousands of times more than the place */ m.pitch / TAU * wound(m, angAbout(B.s, A.s, B.n), (m.a0 || 0) + (m.flip ? -1 : 1) * TAU * dot(sub(A.p, B.p), B.n) / m.pitch, A, B, B.n)); if (D != null) out.push(dot(sub(A.p, B.p), B.n) - (m.h0 || 0) - D); else if (m.lim) out.push(between(dot(sub(A.p, B.p), B.n) - (m.h0 || 0), m.lim)); break;
    case 'ujoint': { const q = (m.at || 0) * D2R; out.push(L * dot(A.s, add(mul(B.s, Math.cos(q)), mul(cross(B.n, B.s), Math.sin(q))))); break; } // the arms of the cross, one held by each shaft, stay square
    case 'link': { const sa = dot(A.p, A.n) - (m.l0 || 0), sb = dot(B.p, B.n) - (m.k0 || 0), ra = m.ra || 1, rb = m.rb || 1; out.push((sa * rb - (m.flip ? -1 : 1) * sb * ra) / Math.max(ra, rb)); if (D != null) out.push(sa - D); break; } // two slides: ra mm of one for rb mm of the other
    case 'rack': { const a = angAbout(norm(flatTo(A.n, B.n)), B.s, B.n), s = dot(sub(A.p, B.p), A.n); const k = (m.flip ? -1 : 1) * (m.dir || 1) * m.dia / 2; out.push(-k * wound(m, a, (m.a0 || 0) + (s - (m.s0 || 0)) / k, B, A, B.n)); if (D != null) out.push(s - (m.s0 || 0) - D); break; }
  }
  return out;
}
// what a mate reads now: the distance, angle or place along a slot that it could be given
// where on its path the point of a mate is now: the length along it, the turn of the path there, and the turn of the part, both in the axes of the path
function onPath(m, at) { const G = pathFor(m.fix); if (!G) return null; const A = at(m.mov, m.type), B = at(m.fix, m.type), c = m.fix.on, R = c ? mm(B.b.R, c.R) : B.b.R, s = G.near(ap(tr(R), sub(A.p, c ? add(B.b.t, ap(B.b.R, c.t)) : B.b.t))); return { s: m.rev ? G.L - s : s, F: G.frame(s), Q: mm(tr(R), A.b.R) }; }
export function reading(m, items) {
  if (m.type === 'path') return onPath(m, placer(bodies(items)))?.s ?? 0;
  const at = placer(bodies(items)), free = { ...m, off: 0 }; delete free.lim; delete free.alim; delete free.lockR; delete free.hold; const r = residual(free, at, 1, { m: free, v: 0 }), n = r.length;
  if (['face', 'dist', 'slot', 'width'].includes(m.type)) return r[n - 1]; if (m.type === 'ang' || m.type === 'hinge' || (m.type === 'axis' && n > 6)) return r[n - 1] / D2R; if (m.type === 'screw' || m.type === 'rack' || m.type === 'link') return r[n - 1]; return 0;
}
// what has to be noted when a mate is made, so that parts start from where they stand
export function begin(m, items) {
  const at = placer(bodies(items)), A = at(m.mov, m.type), B = m.fix && at(m.fix, m.type), near = () => (A.n && B?.n && dot(A.n, B.n) < 0 ? -1 : 1);
  if (['axis', 'par', 'width', 'slot', 'dist', 'tan', 'perp', 'screw', 'sym'].includes(m.type) && m.al == null) m.al = m.type === 'dist' && A.k === 'plane' && B.k === 'plane' && Math.abs(dot(A.n, B.n)) < 0.7 ? -1 : m.type === 'sym' ? undefined : near();
  if (m.type === 'face' && lineLike(A) && lineLike(B) && m.al == null) m.al = near();
  if (m.type === 'dist' && m.flip == null) { const pl = B.k === 'plane' || (B.circ && A.k === 'plane') ? B : A.k === 'plane' ? A : B.circ ? B : null; if (pl) { const o = pl === B ? A : B; m.flip = dot(sub(o.p, pl.p), pl.n) < 0 && !(A.k === 'plane' && B.k === 'plane' && m.al === -1); } } // two faces that look at each other keep a gap; they do not pass through
  if (m.type === 'tan' && lineLike(A) && lineLike(B) && m.along == null) m.along = Math.abs(dot(A.n, B.n)) > 0.9; if (m.type === 'tan' && m.flip == null) m.flip = false; // outside the material
  if (m.type === 'ang' && !m.ax) { let c = cross(B.n, A.n); if (len(c) < 1e-6) { const h = m.about && at(m.about, 'axis').n; c = h && Math.abs(dot(h, B.n)) < 0.1 ? h : side(B.n); } m.ax = ap(tr(B.b.R), norm(c)); }
  if (m.type === 'face' && m.flip == null && A.n && B?.n && (A.k === 'plane') !== (B.k === 'plane') && (A.circ || B.circ) && dot(A.n, B.n) > 0) m.flip = true; // a round edge has no outside: the part keeps the way it stands
  if (m.type === 'face' && m.flip == null && A.k === 'plane' && B?.k === 'plane' && !m.off && dot(A.n, B.n) > 0.9999 && (Math.abs(dot(sub(A.p, B.p), B.n)) < 1e-3 || /\bplane$/i.test(m.mov.a || '') && /\bplane$/i.test(m.fix.a || ''))) m.flip = true; // two faces that lie in one plane already and look the same way: the part stays as it stands. So it does with two main planes, which have no outside
  if (m.type === 'axis' && A.n && B?.n && lineLike(A) && lineLike(B)) { const now = () => +(angAbout(B.s, A.s, B.n) / D2R).toFixed(6); if (m.lock) { delete m.lock; m.lockR = m.z0 = now(); } if (m.alim && m.z0 == null) m.z0 = now(); } // angles are counted from where it stands when the limit is made
  if (m.type === 'ujoint' && m.at == null) { const c = cross(B.n, A.s); m.at = +(angAbout(B.s, norm(len(c) < 1e-6 ? side(B.n) : c), B.n) / D2R).toFixed(6); }
  if (m.type === 'link' && m.l0 == null) { m.l0 = dot(A.p, A.n); m.k0 = dot(B.p, B.n); }
  if (m.type === 'screw' && m.lim && m.h0 == null) m.h0 = dot(sub(A.p, B.p), B.n);
  if (m.type === 'hinge') { if (m.al == null) m.al = -Math.sign(dot(A.n, at(m.mov2, 'face').n) || 1) * Math.sign(dot(B.n, at(m.fix2, 'face').n) || 1); }
  if (m.type === 'rack' && m.a0 == null) { const e = flatTo(flatTo(sub(A.p, B.p), B.n), norm(flatTo(A.n, B.n))); m.dir = len(e) > 1e-6 && dot(cross(B.n, e), A.n) < 0 ? -1 : 1; m.a0 = angAbout(norm(flatTo(A.n, B.n)), B.s, B.n); m.s0 = dot(sub(A.p, B.p), A.n); }
  if (m.type === 'gear' && m.ring && len(flatTo(sub(B.p, A.p), B.n)) >= 0.01) delete m.same; else if (m.type === 'gear' && Math.abs(dot(A.n, B.n)) < 0.996) delete m.same; else if (m.type === 'gear' && !m.same && len(flatTo(sub(B.p, A.p), B.n)) < 0.01) m.same = true; // on one line there is nowhere to mesh: it is a coupling
  if (m.type === 'gear' && m.same && m.c0 == null) { const w = side(B.n); m.c0 = angAbout(w, norm(flatTo(A.s, B.n)), B.n) - angAbout(w, B.s, B.n) * (m.rev ? -1 : 1) * m.zb / m.za; }
  if (m.type === 'screw' && m.a0 == null) m.a0 = angAbout(B.s, A.s, B.n) - (m.flip ? -1 : 1) * TAU * dot(sub(A.p, B.p), B.n) / m.pitch;
  if (m.type === 'law' && m.mov2 && m.fix2) { const W = at(m.mov2, 'axis'), F = at(m.fix2, 'axis'); if (m.th0 == null) m.th0 = +(angAbout(F.s, W.s, F.n) / D2R).toFixed(6); if (m.v0 == null) m.v0 = +(m.turns ? angAbout(B.s, A.s, B.n) / D2R : dot(sub(A.p, B.p), B.n)).toFixed(6); } // it stands now where the table begins
  if (m.type === 'path' && m.turn && !m.tr) { const q = onPath(m, at); if (q) m.tr = m.turn === 'keep' ? q.Q : mm(tr(q.F), q.Q); } // the angle it has now is the one it keeps
  if (m.type === 'lock' && !m.rel) { const R = mm(tr(B.b.R), A.b.R), t = ap(tr(B.b.R), sub(A.b.t, B.b.t)); m.rel = [R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, ...t, 1]; }
  return m;
}
// Make a new mate work with the ones already there: as asked first, then with a shaft or pin turned end for end, then with this mate the other way round
export function fit(m, items, others, mover = m.mov.item) {
  const P0 = items.map(i => POSE.map(k => i[k])), back = () => items.forEach((i, j) => POSE.forEach((k, q) => { i[k] = P0[j][q]; })), all = [...others.filter(o => o !== m), m]; begin(m, items); const a0 = { flip: m.flip, al: m.al }, tryIt = () => { const r = settle(items, all, { mover }); if (r.ok || !r.bad.has(m)) return r; back(); return null; };
  const was = r => r && ![...r.bad.keys()].some(o => !o.bad); let r = tryIt(); if (was(r)) return r; back(); const pair = itemsOf(m), turnable = others.filter(o => o.al && !o.set && !o.sup && itemsOf(o).every(i => pair.includes(i)));
  if (turnable.length) { turnable.forEach(o => { o.al = -o.al; }); r = tryIt(); if (was(r)) return r; back(); turnable.forEach(o => { o.al = -o.al; }); }
  const ways = m.type === 'face' ? [{ flip: !m.flip }] : m.type === 'dist' ? [{ al: -a0.al }, { flip: !a0.flip }, { al: -a0.al, flip: !a0.flip }] : m.type === 'tan' ? [{ flip: !a0.flip }] : m.al ? [{ al: -a0.al }] : []; for (const w of ways) { Object.assign(m, a0, w); r = tryIt(); if (was(r)) return r; back(); } Object.assign(m, a0); r = settle(items, all, { mover }); return r;
}
export const spinNow = (m, items) => { const at = placer(bodies(items)), A = at(m.mov, 'axis'), B = at(m.fix, 'axis'); return angAbout(B.s, A.s, B.n) / D2R; };

const POSE = ['x', 'y', 'z', 'rx', 'ry', 'rz'], TOL = 1e-3;
export const sizeOf = M => { let e = 10; for (const m of M) for (const k of REFS) if (m[k]?.p) e = Math.max(e, len(m[k].p)); return e; };
// turn a component the right way round first: the solver only finds the nearest way
function faceUp(m, B, free, L) {
  const at = placer(B), A = at(m.mov, m.type), F = m.fix && at(m.fix, m.type); const id = free.has(m.mov.item) ? m.mov.item : free.has(m.fix?.item) ? m.fix.item : null; if (!id) return; const b = B.get(id);
  if (m.type === 'lock') { if (id === m.mov.item && Math.max(0, ...residual(m, at, L).map(Math.abs)) > 1e-7) { const r = m.rel, f = F.b; b.R = mm(f.R, [r[0], r[4], r[8], r[1], r[5], r[9], r[2], r[6], r[10]]); b.t = add(f.t, ap(f.R, [r[12], r[13], r[14]])); } return; }
  if (!A.n || !F?.n) return;
  // square to each other, but starting dead in line: there is no nearest way, so choose one
  { const fl = o => o.k === 'plane', ll = lineLike, mix = (ll(A) && fl(F)) || (fl(A) && ll(F)); if ((((m.type === 'face' || m.type === 'dist') && mix && !A.circ && !F.circ) || (m.type === 'tan' && mix) || (m.type === 'par' && fl(A) !== fl(F)) || (m.type === 'perp' && fl(A) === fl(F)) || (m.type === 'width' && !m.mov2 && ll(A))) && Math.abs(dot(A.n, F.n)) > 0.98) { const mine = id === m.mov.item ? A : F, R = turnM(mul(mine.s, Math.PI / 2)); b.t = add(mine.p, ap(R, sub(b.t, mine.p))); b.R = mm(R, b.R); return; } }
  if (m.type === 'ang' && m.ax && !m.alim && id === m.mov.item) { const v = residual(m, at, 1)[0], mixed = (A.k === 'plane') !== (F.k === 'plane'); if (Math.abs(v) > 0.3) { const R = turnM(mul(norm(ap(F.b.R, m.ax)), mixed ? v : -v)); b.t = add(A.p, ap(R, sub(b.t, A.p))); b.R = mm(R, b.R); } return; }
  const flat = o => o.k === 'plane' || (o.circ && (A.k === 'plane' || F.k === 'plane')); let s = m.type === 'face' && flat(A) && flat(F) ? (m.flip ? 1 : -1) : ['tan', 'perp'].includes(m.type) && (A.k === 'plane') === (m.type === 'tan' || F.k === 'plane') ? 0 : m.type === 'ang' ? 0 : m.al || 0; if (m.type === 'sym') s = 0; if (!s || dot(A.n, F.n) * s > -1e-3) return;
  const mine = id === m.mov.item ? A : F, to = mul(id === m.mov.item ? F.n : A.n, s), c = cross(mine.n, to), k = len(c), R = turnM(mul(k > 1e-3 ? mul(c, 1 / k) : side(mine.n), Math.atan2(k, dot(mine.n, to)))); b.t = add(mine.p, ap(R, sub(b.t, mine.p))); b.R = mm(R, b.R);
}
// a distance that starts at nothing has no direction to grow in, so give it one
function nudge(M, B, free, L) { const at = placer(B); for (const m of M) { if (!['dist', 'tan'].includes(m.type)) continue; const A = at(m.mov, m.type), F = at(m.fix, m.type); if (A.k === 'plane' || F.k === 'plane') continue; const l = lineLike(F) ? F : lineLike(A) ? A : null, d = sub(A.p, F.p), h = len(l ? flatTo(d, l.n) : d); if (h > 1e-4) continue; const id = free.has(m.mov.item) ? m.mov.item : m.fix.item, b = B.get(id); if (b && free.has(id)) b.t = add(b.t, mul(l ? side(l.n) : [1, 0, 0], 0.01 * L)); } }

// a turn as a vector: its axis, as long as its angle
const logOf = R => { const w = [(R[7] - R[5]) / 2, (R[2] - R[6]) / 2, (R[3] - R[1]) / 2], s = len(w), a = Math.atan2(s, (R[0] + R[4] + R[8] - 1) / 2); if (s < 1e-6 && a > 1) { /* half a turn: the axis is in the diagonal */ const d = [0, 4, 8].map(i => Math.max(0, (R[i] + 1) / 2)), k = d.indexOf(Math.max(...d)), u = [0, 1, 2].map(i => i === k ? Math.sqrt(d[k]) : (R[3 * k + i] + R[3 * i + k]) / 4 / Math.sqrt(d[k])); return mul(u, a / (len(u) || 1)); } return s < 1e-9 ? w : mul(w, a / s); };
// Of all the places that satisfy the mates, take the one nearest to where the parts were: a shaft that is turned does not creep along its bearing
function nearest(M, B, free, B0, { L, drv }) {
  const far = Math.max(...[...free].map(i => len(logOf(mm(B.get(i).R, tr(B0.get(i).R)))))); if (!(far < 0.6)) return B; const N = copyB(B); solve(M, N, free, { L, drv, home: B0, iters: 8 }); solve(M, N, free, { L, drv, home: new Map([...free].map(i => [i, { t: B0.get(i).t, R: N.get(i).R }])), iters: 4 }); solve(M, N, free, { L, drv, iters: 6, soft: 1e-9 }); return Math.max(0, ...errsOf(M, N, L, drv)) < TOL / 10 ? N : B;
}
// When a shift alone is enough, nothing is turned: a cover that stands square stays square when one of its holes is put on a hole. null when somebody has to turn
function shifted(M, B, B0, free, L) {
  if ([...free].some(i => B.get(i).R !== B0.get(i).R)) return null; /* one had to be turned over first */ const col = new Map([...free].map((i, k) => [i, 6 * k])); if (slopesOf(M, placer(B), B, col, L, null, true).some(r => Math.abs(r.v) > TOL / 20 && !r.J.some(([c]) => c % 6 < 3))) return null;
  const S = copyB(B); solve(M, S, free, { L, rw: 0, soft: 1e-8, iters: 20 }); return Math.max(0, ...errsOf(M, S, L)) < TOL / 20 ? S : null;
}
// what turns in one bearing and does nothing else but follow teeth, a belt or a thread. What is locked to it counts as one with it
export function spinsOf(ids, ms) {
  const up = new Map(), top = i => { while (up.has(i)) i = up.get(i); return i; }; for (const m of ms) if (m.type === 'lock') { const [a, b] = [top(m.mov?.item), top(m.fix?.item)]; if (a !== b) up.set(a, b); }
  const on = new Map(); for (const m of ms) if (m.type !== 'lock') for (const g of new Set(itemsOf(m).map(top))) (on.get(g) || on.set(g, []).get(g)).push(m);
  return new Set(ids.filter(i => { const q = on.get(top(i)) || []; return q.length > 1 && q.every(m => ['hinge', 'axis', 'gear', 'screw', 'rack'].includes(m.type)) && q.filter(m => m.type === 'hinge' || m.type === 'axis').length === 1; }));
}
// solve for the components in `free`; B holds every component's place and is changed. pull: { id, p, to } drags a point of one component
function solve(M, B, free, { L = sizeOf(M), iters = 60, pull = null, drv = null, rw = 1, home = null, soft = 1e-3, enough = 1e-20 } = {}) {
  const at = placer(B), mine = M.filter(m => itemsOf(m).some(id => free.has(id))), root = new Map([...free].map(i => [i, i])), find = a => { while (root.get(a) !== a) a = root.get(a); return a; };
  for (const m of mine) { const q = itemsOf(m).filter(i => free.has(i)); for (let i = 1; i < q.length; i++) root.set(find(q[i]), find(q[0])); }
  const G = new Map(); for (const i of free) { const g = find(i); if (!G.has(g)) G.set(g, { ids: [], ms: [] }); G.get(g).ids.push(i); } for (const m of mine) G.get(find(itemsOf(m).find(i => free.has(i)))).ms.push(m);
  for (const { ids, ms } of G.values()) {
    if (!ms.length && !(pull && ids.includes(pull.id))) continue; const n = 6 * ids.length, col = new Map(inLine(ids, ms).map((i, k) => [i, 6 * k])), at6 = ids.map(i => col.get(i));
    const rowsAt = slopes => { const rows = slopesOf(ms, at, B, col, L, drv, slopes); if (pull && col.has(pull.id)) { const b = B.get(pull.id), a = ap(b.R, pull.p), c = col.get(pull.id), k = 0.03; for (let i = 0; i < 3; i++) { const e = [0, 0, 0]; e[i] = 1; const g = cross(a, e); rows.push({ v: k * (b.t[i] + a[i] - pull.to[i]), J: [[c + i, k], [c + 3, k * g[0] / L], [c + 4, k * g[1] / L], [c + 5, k * g[2] / L]] }); } } if (home) for (const id of ids) { const b = B.get(id), h = home.get(id), c = col.get(id), k = 1e-3, w = logOf(mm(b.R, tr(h.R))); for (let i = 0; i < 3; i++) { rows.push({ v: k * (b.t[i] - h.t[i]), J: [[c + i, k]] }); rows.push({ v: k * L * w[i], J: [[c + 3 + i, k]] }); } } if (rw !== 1) for (const r of rows) for (const e of r.J) if (e[0] % 6 > 2) e[1] *= rw; return rows; };
    // what only spins on one bearing and is held by teeth, a belt or a thread beside that, such as the worm of a feed: it may go round many times in one step, that is no less exact
    const spins = spinsOf(ids, ms); if (TR) for (const i of ids) B.get(i).spin = spins.has(i);
    const cost = r => r.reduce((s, q) => s + q.v * q.v, 0), keep = () => ids.map(i => { const b = B.get(i); return [b.t, b.R, b.w]; }), back = s => ids.forEach((i, k) => { const b = B.get(i); [b.t, b.R, b.w] = s[k]; }), move = d => ids.forEach((i, q) => { const b = B.get(i), k = at6[q], w = [d[k + 3] * rw / L, d[k + 4] * rw / L, d[k + 5] * rw / L]; b.t = add(b.t, [d[k], d[k + 1], d[k + 2]]); b.R = mm(turnM(w), b.R); if (TR) b.w = b.w ? add(b.w, w) : w; });
    let rows = rowsAt(true), c = cost(rows), lam = pull || home ? 1e-8 : soft;
    for (let it = 0; it < iters && c > enough; it++) {
      const N = Array.from({ length: n }, () => new Float64Array(n)), g = new Float64Array(n), from = Uint32Array.from({ length: n }, (_, i) => i); for (const r of rows) for (const [a, x] of r.J) { g[a] -= x * r.v; const q = N[a]; for (const [b, y] of r.J) if (b <= a) { q[b] += x * y; if (b < from[a]) from[a] = b; } }
      let ok = false; for (let k = 0; k < 10; k++) {
        const d = chol(N, g, lam, from); if (!d) { lam = Math.max(lam * 10, 1e-8); continue; } let big = 0; for (let i = 0; i < ids.length; i++) if (!spins.has(ids[i])) big = Math.max(big, Math.hypot(d[at6[i] + 3], d[at6[i] + 4], d[at6[i] + 5]) * rw / L); if (big > 0.7) for (let i = 0; i < n; i++) d[i] *= 0.7 / big;
        const s = keep(); move(d); const c2 = cost(rowsAt(false)); if (c2 < c) { ok = c - c2 > (pull ? 1e-7 : 1e-10) * c; c = c2; lam = Math.max(lam / 15, 1e-9); break; } back(s); lam = Math.max(lam * 8, 1e-8); } if (!ok || c <= enough) break; rows = rowsAt(true);
    }
  }
}
export function slopesOf(ms, at, B, col, L, drv, slopes) {
  const rows = []; for (const m of ms) { const r0 = residual(m, at, L, drv), J = r0.map(() => []); if (slopes) for (const id of itemsOf(m)) { const c = col.get(id); if (c == null) continue; const b = B.get(id), R0 = b.R, t0 = b.t, h = 1e-4; for (let j = 0; j < 6; j++) { const go = s => { if (j < 3) { b.t = t0.slice(); b.t[j] += s * h; } else { const w = [0, 0, 0]; w[j - 3] = s * h / L; b.R = mm(turnM(w), R0); } const q = residual(m, at, L, drv); b.R = R0; b.t = t0; return q; }, p = go(1), q = go(-1); for (let i = 0; i < r0.length; i++) { const v = (p[i] - q[i]) / (2 * h); if (Math.abs(v) > 1e-10 && Math.abs(v) < 1e4) J[i].push([c + j, v]); } } } r0.forEach((v, i) => rows.push({ v, J: J[i], m })); } return rows;
}
// parts that share mates stand next to each other, so that the equations stay close to the diagonal (Cuthill and McKee, back to front)
function inLine(ids, ms) {
  if (ids.length < 4) return ids; const nb = new Map(ids.map(i => [i, new Set()])); for (const m of ms) { const q = itemsOf(m).filter(i => nb.has(i)); for (const a of q) for (const b of q) if (a !== b) nb.get(a).add(b); }
  const out = [], seen = new Set(), by = (a, b) => nb.get(a).size - nb.get(b).size; for (const s of [...ids].sort(by)) { if (seen.has(s)) continue; seen.add(s); out.push(s); for (let k = out.length - 1; k < out.length; k++) for (const x of [...nb.get(out[k])].filter(i => !seen.has(i)).sort(by)) { seen.add(x); out.push(x); } } return out.reverse();
}
// what every mate takes hold of, where things stand now: rows of slopes, with the mate each belongs to. For the forces in the joints
export function grips(items, mates, drv, move) {
  const B = bodies(items), at = placer(B), L = sizeOf(mates), free = new Set(items.filter(i => move(i) && mates.some(m => itemsOf(m).includes(i.id))).map(i => i.id)), ids = inLine([...free], mates.filter(m => itemsOf(m).some(i => free.has(i)))), col = new Map(ids.map((i, k) => [i, 6 * k])), rows = []; mates.forEach((m, i) => { if (!itemsOf(m).some(q => free.has(q))) return; const own = slopesOf([m], at, B, col, L, null, true).filter(r => r.J.length), all = drv && drv.m === m ? slopesOf([m], at, B, col, L, drv, true).filter(r => r.J.length) : own; all.forEach((r, k) => rows.push({ m: k < own.length ? i : -1, J: r.J })); });
  return { ids, L, rows, o: ids.map(i => B.get(i).t.slice()), p: mates.map(m => { const q = at(m.mov, m.type); return q.p; }), of: mates.map(m => { const a = m.mov?.item, b = m.fix?.item; return free.has(a) ? col.get(a) / 6 : free.has(b) ? col.get(b) / 6 : -1; }) };
}
// the same with several motors at once, many: Map(mate → value), and how every line of a driven mate changes when its motor goes on by 1 mm or 1 rad. next: the values a moment later or earlier, so that on a path no slope is taken across the end of a line or an arc
export function pushes(items, mates, many, move, next) {
  const B = bodies(items), at = placer(B), L = sizeOf(mates), free = new Set(items.filter(i => move(i) && mates.some(m => itemsOf(m).includes(i.id))).map(i => i.id)), M = mates.filter(m => itemsOf(m).some(q => free.has(q))), ids = inLine([...free], M), col = new Map(ids.map((i, k) => [i, 6 * k])), drv = { many }, rows = M.flatMap((m, i) => slopesOf([m], at, B, col, L, drv, true).filter(r => r.J.length || many.has(m)).map(r => ({ m: i, J: r.J })));
  return { g: { ids, L, rows, mates: M, o: ids.map(i => B.get(i).t.slice()) }, D: M.filter(m => many.has(m)).map(m => { const ang = ['ang', 'hinge', 'axis'].includes(m.type), h = 1e-3, v = many.get(m), u = ang ? h / D2R : h, go = x => residual(m, at, L, { many: new Map([[m, x]]) }), p = go(v + u), q = go(v - u); if (m.type === 'path') { const w = (next?.get(m) ?? v) - v, e = Math.min(1e-3, Math.abs(w) / 2 || 1e-3) * (w ? Math.sign(w) : v > 1 ? -1 : 1), a = go(v), b = go(v + e), c = go(v + 2 * e); return { m, ang, d: a.map((x, i) => (4 * b[i] - 3 * x - c[i]) / 2 / e) }; } return { m, ang, d: p.map((x, i) => (x - q[i]) / 2 / h) }; }) };
}
// N holds the lower half, row by row; from[i] is where row i begins, and nothing before it ever fills in
export function chol(N, b, lam, from) {
  const n = b.length, A = new Array(n), x = Float64Array.from(b); for (let i = 0; i < n; i++) { const q = A[i] = N[i].slice(0, i + 1), f = from[i]; q[i] += lam * (q[i] + 1) + 1e-11; for (let j = f; j < i; j++) { const p = A[j]; let s = q[j]; for (let k = Math.max(f, from[j]); k < j; k++) s -= q[k] * p[k]; q[j] = s / p[j]; } let s = q[i], t = x[i]; for (let k = f; k < i; k++) { s -= q[k] * q[k]; t -= q[k] * x[k]; } if (!(s > 0)) return null; q[i] = Math.sqrt(s); x[i] = t / q[i]; }
  for (let i = n - 1; i >= 0; i--) { const q = A[i], v = x[i] /= q[i]; for (let k = from[i]; k < i; k++) x[k] -= q[k] * v; } return x;
}

const errsOf = (M, B, L, drv) => { const at = placer(B); return M.map(m => Math.max(0, ...residual(m, at, L, drv).map(Math.abs))); };
const copyB = B => new Map([...B].map(([k, b]) => [k, { ...b }]));
function write(items, B, ids) { const r = v => +(+v).toFixed(7); for (const i of items) { if (!ids.has(i.id)) continue; const b = B.get(i.id); if (SP && b.w) SP.set(i.id, b.w); const v = [...b.t, ...anglesOf(b.R)], R = rotOf(i.rx, i.ry, i.rz), same = R.every((q, j) => Math.abs(q - b.R[j]) < 1e-10); POSE.forEach((k, j) => { if (j > 2 ? !same : Math.abs(v[j] - (+i[k] || 0)) > 5e-8) i[k] = r(v[j]); }); } }

// ---- What hangs together as one piece is moved as one piece. A pin that is held on all sides belongs to what holds it, and a screw or a ring that sits on
// one part alone rides along with it. A large machine then has only a few things that really move, and following the finger takes milliseconds instead of seconds
const KNOWN = new Set(['face', 'dist', 'axis', 'par', 'perp', 'ang', 'tan', 'width', 'sym', 'hinge', 'slot', 'gear', 'screw', 'ujoint', 'link', 'rack', 'law']), LEAN = 24;
const relTo = (h, b) => { const T = tr(h.R); return { R: mm(T, b.R), t: ap(T, sub(b.t, h.t)) }; }, onto = (h, x) => ({ R: mm(h.R, x.R), t: add(h.t, ap(h.R, x.t)) });
// free: the ids that may move. keep: those whose own way of moving is asked for. Gives the small machine, and back(items) that puts everything where it belongs
let PLAN = null; const PLANS = new Map(); // the same machine is asked for again with every step of the finger: how it hangs together is worked out once, and kept for the last dozen of parts that were moved
const TABS = new WeakMap(); let tabs = 0; const tabId = t => { if (!t) return ''; let q = TABS.get(t); if (!q) TABS.set(t, q = ++tabs); return q; };
const planKey = (mates, free, keep, drv) => [...free].join() + '#' + [...keep].join() + '#' + mates.map(m => `${m.type}|${m.off}|${m.flip}|${m.al}|${m.lim}|${m.alim}|${m.play}|${m.at}|${m.pct}|${m.cen}|${m.lockR}|${m.v}|${m.ax}|${m.type === 'law' ? [tabId(m.tab), m.th0, m.v0, m.start, m.back, m.turns] : ''}|${drv && (drv.m === m || drv.many?.has(m)) ? 'D' : ''}` + REFS.map(k => m[k] ? m[k].item + ',' + m[k].p + ',' + m[k].n + ',' + m[k].s : '').join('/')).join(';');
export function lean(items, mates, free, keep = new Set(), drv = null) {
  if (free.size < LEAN) return null; const key = planKey(mates, free, keep, drv); if (PLAN?.key !== key) PLAN = PLANS.get(key); if (!PLAN || PLAN.no !== true && !PLAN.fits(bodies(items))) { const p = plan(items, mates, free, keep, drv); PLAN = p ? { key, ...p } : { key, no: true }; } PLANS.delete(key); PLANS.set(key, PLAN); if (PLANS.size > 12) PLANS.delete(PLANS.keys().next().value); if (PLAN.no) return null;
  const { own, X, last, tail, N, idx, L, live } = PLAN, B = bodies(items), refs = new Set([...live].map(g => g.ref)), I = items.filter(i => refs.has(i.id) || !free.has(i.id)).map(i => ({ ...i })), map = new Map(idx.map((q, k) => [mates[q], N[k]]));
  const many = drv?.many && new Map([...drv.many].filter(([m]) => map.has(m)).map(([m, v]) => [map.get(m), v])); if (drv && (drv.many ? many.size !== drv.many.size : !map.has(drv.m))) return null;
  return { items: I, mates: N, drv: drv && (drv.many ? { ...drv, many } : { ...drv, m: map.get(drv.m) }), of: i => own.has(i) ? { id: own.get(i).ref, ground: own.get(i).ground, x: X.get(i) } : null, size: live.size,
    back: () => { const S = bodies(I), Y = copyB(B), was = TR; for (const q of last) S.set(q, { ...B.get(q) }); if (SP) { TR = new Map(); errsOf(tail.flatMap(q => q.ms), B, 1); for (const [i, b] of S) if (SP.has(i)) b.w = SP.get(i); } for (const q of [...tail].reverse()) { if (q.at) { S.set(q.ref, onto(S.get(q.at), relTo(B.get(q.at), B.get(q.ref)))); if (SP) S.get(q.ref).w = S.get(q.at).w; } solve(q.ms, S, new Set([q.ref]), { L, iters: 40 }); } TR = was; for (const [i, g] of own) if (!g.ground) Y.set(i, onto(S.get(g.ref), X.get(i))); return Y; } };
}
function plan(items, mates, free, keep, drv) {
  const B = bodies(items), M = mates.filter(m => itemsOf(m).some(i => free.has(i))), L = sizeOf(M), G0 = { ground: true, ids: new Set() }, own = new Map([...free].map(i => [i, { ref: i, ids: new Set([i]) }])), X = new Map([...free].map(i => [i, { R: WORLD.R, t: WORLD.t }]));
  for (const m of M) if (!KNOWN.has(m.type)) for (const i of itemsOf(m)) if (own.has(i)) own.get(i).hard = true; // such a mate wants the part's own axes
  const grp = i => own.get(i) || G0, touch = m => new Set(REFS.filter(k => m[k]).map(k => grp(m[k].item)));
  const ref = (r, t) => { if (!r || !own.has(r.item)) return r; const g = own.get(r.item), x = X.get(r.item), n = r.n && norm(r.n); return { ...r, k: kindOf(r, t), item: g.ground ? undefined : g.ref, p: r.p ? add(x.t, ap(x.R, r.p)) : x.t, ...(n ? { n: ap(x.R, n), s: ap(x.R, r.s || side(n)) } : {}) }; };
  const turned2 = m => { const q = { ...m }; for (const k of REFS) if (m[k]) q[k] = ref(m[k], ['mov2', 'fix2', 'mid'].includes(k) && m.type !== 'slot' ? 'face' : m.type === 'slot' && k === 'fix2' ? 'axis' : m.type); if (m.ax && own.has(m.fix?.item)) q.ax = ap(X.get(m.fix.item).R, m.ax); return q; };
  const join = (a, b) => { // a goes into b
    if (a.hard && (b.ground || b.hard)) return false; const [g, h] = a.hard ? [b, a] : [a, b]; const hb = h.ground ? WORLD : B.get(h.ref); for (const i of g.ids) { own.set(i, h); X.set(i, relTo(hb, B.get(i))); h.ids.add(i); } return true; };
  const wide = v => v && (Math.abs(v[1] - v[0]) > 1e-6 ? [-1e9, 1e9] : v), open = m => m.lim || m.alim || m.type === 'slot' || (m.type === 'width' && m.at) ? { ...m, lim: wide(m.lim), alim: wide(m.alim), wide: 1 } : m;
  const at = placer(B), stiff = (a, ms) => { // do these mates alone leave no way of moving between the two?
    const Q = []; for (const m of ms) { if (m.play > 0 || m.type === 'tan' || !KNOWN.has(m.type)) continue; for (const r of slopesOf([turned2(open(m))], at, B, new Map([[a.ref, 0]]), L, null, true)) { const v = new Float64Array(6); for (const [i, x] of r.J) v[i] += x; for (const q of Q) { let s = 0; for (let i = 0; i < 6; i++) s += v[i] * q[i]; for (let i = 0; i < 6; i++) v[i] -= s * q[i]; } const l = Math.hypot(...v); if (l > 1e-3) { for (let i = 0; i < 6; i++) v[i] /= l; Q.push(v); if (Q.length === 6) return true; } } } return false; };
  for (const m of M) if (m.type === 'lock') { const [a, b] = [grp(m.mov.item), grp(m.fix?.item)]; if (a !== b && !(a.ground ? join(b, a) : join(a, b))) return null; }
  const driven = m => drv && (drv.m === m || drv.many?.has(m));
  for (let again = true, n = 0; again && n < 60; n++) {
    again = false; const P = new Map(), nb = new Map(); // mates by the pair they join, and who sits next to whom
    for (const m of M) { const T = [...touch(m)]; if (T.length < 2) continue; for (const g of T) { const s = nb.get(g) || new Set(); nb.set(g, s); T.forEach(q => q !== g && s.add(q)); } if (T.length !== 2 || driven(m)) continue; const [a, b] = T, w = P.get(a)?.get(b) || P.get(b)?.get(a); if (w) w.push(m); else { if (!P.has(a)) P.set(a, new Map()); P.get(a).set(b, [m]); } }
    const gone = new Set(); for (const [a, W] of P) for (const [b, ms] of W) { if (gone.has(a) || gone.has(b)) continue; const [g, h] = a.ground ? [b, a] : [a, b]; if (stiff(g, ms) && join(g, h)) { gone.add(a); gone.add(b); again = true; } } if (again) continue;
    for (const [g, s] of nb) { if (g.ground || g.hard || s.size !== 1 || [...g.ids].some(i => keep.has(i))) continue; const [h] = s; if (gone.has(h) && !h.ground) continue; if (M.some(m => driven(m) && touch(m).has(g))) continue; if (join(g, h)) { gone.add(g); gone.add(h); again = true; } }
  }
  // Followers: a ring in its groove or a bush in its rod asks nothing of its neighbours that they do not hold to anyway. It is left out, and put in its place afterwards
  const live = new Set([...own.values()].filter(g => !g.ground)), tail = [], asks = m => { let q = turnedOf.get(m); if (!q) turnedOf.set(m, q = turned2(open(m))); return q; }, turnedOf = new Map(), rank = V => { const Q = []; for (const v0 of V) { const v = Float64Array.from(v0); for (const q of Q) { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * q[i]; if (s) for (let i = 0; i < v.length; i++) v[i] -= s * q[i]; } const l = Math.hypot(...v); if (l > 1e-3) { for (let i = 0; i < v.length; i++) v[i] /= l; Q.push(v); if (Q.length === v.length) break; } } return Q.length; };
  const byG = new Map([...live].map(g => [g, []])); for (const m of M) { const T = touch(m); if (T.size > 1) for (const g of T) byG.get(g)?.push(m); } const out = new Set();
  for (let again = true; again;) { again = false; for (const g of [...live].sort((a, b) => byG.get(a).length - byG.get(b).length)) {
    if (g.hard || [...g.ids].some(i => keep.has(i))) continue; const mine = byG.get(g).filter(m => !out.has(m)); if (mine.some(m => driven(m) || m.play > 0 || m.type === 'tan' || !KNOWN.has(m.type))) continue; const T = new Set(mine.flatMap(m => [...touch(m)])); T.delete(g); if (!T.size || T.size > 3) continue;
    const holds = q => mine.some(m => (m.type === 'hinge' || m.type === 'axis') && touch(m).has(q)), N = [...T].filter(q => !q.ground).sort((a, b) => holds(b) - holds(a)) /* it goes along with the part its bearing sits in, not with the wheel it runs against */, base = T.has(G0) ? null : N.shift(), col = new Map([[g.ref, 0], ...N.map((q, k) => [q.ref, 6 * k + 6])]), w = 6 * col.size, inT = new Set([...T, g]), near = new Set(N.concat(base || []).flatMap(q => byG.get(q)).filter(m => !out.has(m) && !(m.play > 0) && KNOWN.has(m.type) && [...touch(m)].every(q => inT.has(q))).concat(mine));
    const V = [], Vg = [], Vr = []; for (const m of near) for (const r of slopesOf([asks(m)], at, B, col, L, null, true)) { const v = new Float64Array(w); for (const [i, x] of r.J) v[i] += x; V.push(v); if (touch(m).has(g)) Vg.push(v.subarray(0, 6)); else Vr.push(v); }
    if (rank(V) !== rank(Vg) + rank(Vr)) continue; tail.push({ ref: g.ref, ms: mine, at: base ? base.ref : N[0]?.ref }); mine.forEach(m => out.add(m)); live.delete(g); again = true;
  } }
  if (live.size > 0.7 * free.size) return null; const last = new Set(tail.map(q => q.ref));
  const N = [], idx = []; mates.forEach((m, k) => { if (!M.includes(m) || touch(m).size < 2 || out.has(m)) return; N.push(turned2(m)); idx.push(k); });
  // still as it was when it was worked out? What rides along has to sit where it sat
  const fits = S => { for (const [i, g] of own) { const w = X.get(i), b = S.get(i); if (!b) return false; if (g.ids.size < 2 && !g.ground) continue; const x = g.ground ? b : relTo(S.get(g.ref), b); if (len(sub(x.t, w.t)) > 1e-5 || w.R.some((v, k) => Math.abs(v - x.R[k]) > 1e-7)) return false; } return true; };
  return { own, X, live, last, N, idx, L, fits, tail: tail.map(q => ({ ...q, ms: q.ms.map(turned2) })) };
}
// What hangs on one other part alone and can slide on it, such as a set screw in a hub or a bush on its pin, goes along with that part as if it were one piece with it. The solver only knows
// places, not what belongs together: a screw that can slide in its hole would creep outwards or inwards a little with every step the hub turns. What can only turn, such as a wheel or a
// hook on its pin, stays with the solver, which leaves it the way it hangs. roots: the parts that something is asked of by themselves. Gives what is left to solve, and back(), which puts the
// rest where it belongs once that is done. Only what fits its mates now rides along
const RIDE = new Set(['face', 'dist', 'axis', 'par', 'perp', 'ang', 'tan', 'width', 'sym', 'hinge', 'slot', 'lock']);
function riders(items, mates, roots, L, drv) {
  if (items.length < 2) return null; const B = bodies(items), top = '*', nb = new Map(items.map(i => [i.id, new Set()])), root = new Set([...roots].filter(i => nb.has(i))), at = placer(B), T = mates.map(m => new Set(REFS.filter(k => m[k]).map(k => nb.has(m[k].item) ? m[k].item : top)));
  mates.forEach((m, k) => { const t = T[k]; if (m === drv?.m || drv?.many?.has(m) || !RIDE.has(m.type) || Math.max(0, ...residual(m, at, L).map(Math.abs)) > 1e-5) for (const i of t) if (i !== top) root.add(i); for (const i of t) for (const j of t) if (i !== j && i !== top) nb.get(i).add(j); });
  // what is still reached from the parts that stand still or are asked for when `no` is taken away. What is not, hangs on it
  const from = [...new Set([...root, ...items.filter(i => nb.get(i.id).has(top)).map(i => i.id)])], reach = no => { const S = new Set(from.filter(i => i !== no)), Q = [...S]; while (Q.length) for (const j of nb.get(Q.pop())) if (j !== top && j !== no && !S.has(j)) { S.add(j); Q.push(j); } return S; };
  const all = reach(null); if (all.size === from.length) return null; const over = new Map([...all].map(i => [i, []])); for (const h of all) { const S = reach(h); for (const i of all) if (i !== h && !S.has(i)) over.get(i).push(h); }
  const deep = i => over.get(i).length, on = i => over.get(i).find(h => deep(h) === deep(i) - 1), host = new Map(), done = new Set();
  for (const i of [...all].filter(deep).sort((a, b) => deep(a) - deep(b))) { if (done.has(i)) continue; const h = on(i), C = new Set([i]), Q = [i]; while (Q.length) for (const j of nb.get(Q.pop())) if (j !== top && !C.has(j) && deep(j) === deep(i) && on(j) === h) { C.add(j); Q.push(j); } C.forEach(j => done.add(j));
    if (!host.has(h)) { const col = new Map([...C].map((j, k) => [j, 6 * k])), ms = mates.filter((m, k) => [...T[k]].some(j => C.has(j)) && [...T[k]].every(j => j === h || C.has(j))), V = slopesOf(ms, at, B, col, L, null, true).map(r => { const v = new Array(3 * C.size).fill(0); for (const [c, x] of r.J) if (c % 6 < 3) v[3 * (c - c % 6) / 6 + c % 6] += x; return v; }); if (rank(V) >= 3 * C.size) continue; }
    for (const j of C) host.set(j, h); }
  if (!host.size) return null; const X = new Map([...host].map(([i, h]) => [i, relTo(B.get(h), B.get(i))]));
  return { items: items.filter(i => !host.has(i.id)), mates: mates.filter((m, k) => ![...T[k]].some(i => host.has(i))), back: (now = items) => { const N = bodies(now), ids = new Set(); for (const [i, h] of host) { const a = B.get(h), b = N.get(h); if (len(sub(a.t, b.t)) < 1e-9 && a.R.every((v, k) => Math.abs(v - b.R[k]) < 1e-12)) continue; ids.add(i); N.set(i, onto(b, X.get(i))); } if (ids.size) write(now, N, ids); } };
}
// Put every component where its mates want it. mover: the component a new mate should move, if it can do it alone.
// Gives { ok, bad: Map(mate → true) }: mates that cannot be met with the ones before them are left out and named
// A component whose own zero lies far from the places its mates hold, such as one that was drawn where it stands in a machine: turning it about that zero would throw it across the room at every step, and nothing would be found.
// It is worked on with a zero in the middle of those places. Gives back the same components and mates when none is like that
function nearer(items, mates, o) {
  const P = new Map(), no = new Set(); for (const m of mates) for (const k of REFS) { const r = m[k]; if (!r?.item) continue; if (!r.p || r.on || r.segs || m.type === 'lock' || m.type === 'path') no.add(r.item); else (P.get(r.item) || P.set(r.item, []).get(r.item)).push(r.p); }
  const by = new Map(items.map(i => [i.id, i])), O = new Map(); for (const [id, L] of P) { const it = by.get(id); if (!it || no.has(id) || it.fixed || it.pat) continue; const c = [0, 1, 2].map(k => L.reduce((s, p) => s + p[k], 0) / L.length), wide = Math.max(...L.map(p => len(sub(p, c)))); if (len(c) > 60 && len(c) > 2.5 * wide) O.set(id, c); } if (!O.size) return null;
  const put = (i, s) => { const c = O.get(i.id); if (!c) return i; const v = ap(rotOf(i.rx, i.ry, i.rz), c); return { ...i, x: (+i.x || 0) + s * v[0], y: (+i.y || 0) + s * v[1], z: (+i.z || 0) + s * v[2] }; }, I = items.map(i => O.has(i.id) ? put(i, 1) : i), map = new Map(), M = mates.map(m => { let n = null; for (const k of REFS) { const c = m[k] && O.get(m[k].item); if (c) { n ||= { ...m }; n[k] = { ...m[k], p: sub(m[k].p, c) }; } } if (n) map.set(n, m); return n || m; }), to = new Map([...map].map(([n, m]) => [m, n])), sw = m => to.get(m) || m;
  return { items: I, mates: M, drv: o?.drv && (o.drv.many ? { ...o.drv, many: new Map([...o.drv.many].map(([m, v]) => [sw(m), v])) } : { ...o.drv, m: sw(o.drv.m) }), point: (id, p) => O.has(id) ? sub(p, O.get(id)) : p, back: () => items.forEach((i, k) => { if (!O.has(i.id)) return; const j = put(I[k], -1); for (const q of POSE) if (j[q] !== undefined) i[q] = +(+j[q]).toFixed(9); }), was: m => map.get(m) || m };
}
export function settle(items, mates, o = {}) { const N = o.was ? null : nearer(items, mates, o); if (!N) return settleIn(items, mates, o); const r = settleIn(N.items, N.mates, { ...o, ...(N.drv ? { drv: N.drv } : {}) }); N.back(); return r.bad?.size ? { ...r, bad: new Map([...r.bad].map(([m, v]) => [N.was(m), v])) } : r; }
export function drag(items, mates, o, hold = null) { const N = nearer(items, mates); if (!N) return dragIn(items, mates, o, hold); const r = dragIn(N.items, N.mates, { ...o, p: N.point(o.id, o.p) }, hold); N.back(); return r; }
function settleIn(items, mates, o = {}) {
  if (!o.drv) { // one part was put to a new place by hand (was: where it stood before): what hangs on it goes along, the rest follows
    if (o.was && o.hold?.size === 1) {
      { // only what hangs together with it over parts that can move has to be asked, the rest of the machine stays as it stands
        const [a] = o.hold, still = new Set(items.filter(i => i.fixed || i.pat).map(i => i.id)), on = new Set([a]), near = new Map(); for (const m of mates) for (const i of itemsOf(m)) if (!still.has(i)) (near.get(i) || near.set(i, []).get(i)).push(m); const go = [a]; while (go.length) for (const m of near.get(go.pop()) || []) for (const i of itemsOf(m)) if (!still.has(i) && !on.has(i)) { on.add(i); go.push(i); }
        if (!still.has(a) && items.some(i => !still.has(i.id) && !on.has(i.id))) { items = items.filter(i => still.has(i.id) || on.has(i.id)); mates = mates.filter(m => itemsOf(m).some(i => on.has(i))); } } const [id] = o.hold, it = items.find(i => i.id === id), f = new Set(items.filter(i => !i.fixed && !i.pat).map(i => i.id)); if (it && f.has(id)) { const S = lean(items.map(i => i === it ? { ...i, ...o.was } : i), mates, f, new Set([id])), w = S?.of(id); if (w && !w.ground) {
      const n = bodies([it]).get(id), R = mm(n.R, tr(w.x.R)), t = sub(n.t, ap(R, w.x.t)), h = S.items.find(i => i.id === w.id), a = anglesOf(R); [h.x, h.y, h.z] = t; [h.rx, h.ry, h.rz] = a; const r = settleAll(S.items, S.mates, { hold: new Set([w.id]), quick: o.quick });
      if (r.ok) { const Y = S.back(), M = mates.filter(m => itemsOf(m).every(k => Y.has(k))); Y.set(id, n); if (Math.max(0, ...errsOf(M, Y, sizeOf(M))) < 2 * TOL) { f.delete(id); write(items, Y, f); return { ok: true, bad: new Map() }; } }
      if (o.quick) { const Y = S.back(), M = mates.filter(m => itemsOf(m).every(k => Y.has(k))), e = errsOf(M, Y, sizeOf(M)); return { ok: false, bad: new Map([[M[e.indexOf(Math.max(...e))], true]]) }; } } }
      // the same for a small assembly: what hangs on the moved part goes along first
      const M = mates.filter(m => itemsOf(m).every(k => items.some(i => i.id === k)) && itemsOf(m).length), W = it && riders(items.map(i => i === it ? { ...i, ...o.was } : i), M, new Set([...items.filter(i => i.fixed || i.pat).map(i => i.id), id]), sizeOf(M), null); W?.back(items); }
    return settleAll(items, mates, o); }
  { /* only what hangs together with the driven mates, over parts that can move, has to be asked: the rest of the machine stays as it stands */ const K0 = o.drv.many ? [...o.drv.many.keys()] : [o.drv.m], still = new Set(items.filter(i => i.fixed || i.pat || o.hold?.has(i.id)).map(i => i.id)), on = new Set(K0.flatMap(itemsOf).filter(i => !still.has(i))); for (let n = -1; n !== on.size;) { n = on.size; for (const m of mates) { const q = itemsOf(m).filter(i => !still.has(i)); if (q.some(i => on.has(i))) q.forEach(i => on.add(i)); } } if (on.size && items.some(i => !still.has(i.id) && !on.has(i.id))) { items = items.filter(i => still.has(i.id) || on.has(i.id)); mates = mates.filter(m => itemsOf(m).some(i => on.has(i))); } }
  { const K = o.drv.many ? [...o.drv.many.keys()] : [o.drv.m], f = new Set(items.filter(i => !i.fixed && !i.pat && !o.hold?.has(i.id)).map(i => i.id)), S = lean(items, mates, f, new Set(K.flatMap(itemsOf)), o.drv); let Y = null; SP = new Map(); try { if (S && settleOne(S.items, S.mates, { ...o, mover: null, drv: S.drv }).ok) Y = S.back(); } finally { SP = null; } if (Y) { const M = mates.filter(m => itemsOf(m).every(id => Y.has(id))); if (Math.max(0, ...errsOf(M, Y, sizeOf(M), o.drv.many ? null : null).map((e, i) => K.includes(M[i]) ? 0 : e)) < TOL) { write(items, Y, f); return { ok: true, bad: new Map() }; } } }
  return settleOne(items, mates, o);
}
function settleOne(items, mates, o) { const M = mates.filter(m => itemsOf(m).every(id => items.some(i => i.id === id))); try { TR = new Map(); errsOf(M, bodies(items), 1); return settleAll(items, mates, o); } finally { TR = null; }
}
// While a machine runs, each step is much like the one before. Where every part would go if it kept on like that is tried first: with wheels, screws and slides that is the place already, and a rod is off by next to nothing.
// It is only where the search begins. What comes out meets the mates just as closely as without it, and if the first look is not close, everything is worked out from the start
let RUN = null, FREE = null; // the last step: { key, free, a: where all stood, b: where they came to, held, vals }
const ahead = (a, b, x, w, s) => { // the way from a to b once more, s times as far, from x on. w: how far it turned, whole turns too
  const D = mm(b.R, tr(a.R)); w ||= logOf(D); const q = len(w); if (q < 1e-12) return { R: x.R, t: add(x.t, mul(sub(b.t, a.t), s)), w: mul(w, s) };
  const n = mul(w, 1 / q), d = sub(b.t, ap(D, a.t)), along = mul(n, dot(d, n)), per = sub(d, along), k = Math.tan(q / 2), c = Math.abs(k) < 1e-7 ? x.t : mul(add(per, mul(cross(n, per), 1 / k)), 0.5), T = turnM(mul(w, s)); return { R: mm(T, x.R), t: add(add(c, ap(T, sub(x.t, c))), mul(along, s)), w: mul(w, s) }; };
const valsOf = (M, drv) => !drv ? null : drv.many ? M.map(m => drv.many.get(m) ?? 0) : [drv.v];
const runKey = (M, free, stay, hold, drv) => [...free].join() + '#' + (hold ? [...hold].join() : '') + '#' + M.map(m => m.type + (drv && (drv.m === m || drv.many?.has(m)) ? 'D' : '')).join() + stay.size;
function keepOn(M, B, L, key, hold, drv) {
  const r = RUN; if (!r || r.key !== key) return null; for (const i of r.free) { const a = r.b.get(i), b = B.get(i); if (!b || len(sub(a.t, b.t)) > 1e-5 || a.R.some((v, k) => Math.abs(v - b.R[k]) > 1e-7)) return null; }
  let s = 0; if (drv) { const v = valsOf(M, drv); if (!r.v0 || v.length !== r.v1.length) return null; let p = 0, q = 0; v.forEach((x, k) => { const d = r.v1[k] - r.v0[k]; p += (x - r.v1[k]) * d; q += d * d; }); s = q > 1e-18 ? p / q : 0; }
  else { const [i] = hold, a = r.held, b = r.b.get(i), c = B.get(i); if (!a || !b || !c) return null; const w0 = logOf(mm(b.R, tr(a.R))), w1 = logOf(mm(c.R, tr(b.R))), t0 = sub(b.t, a.t), t1 = sub(c.t, b.t); s = len(w0) > 1e-7 ? dot(w1, w0) / dot(w0, w0) : len(t0) > 1e-7 ? dot(t1, t0) / dot(t0, t0) : 0; }
  if (!s || Math.abs(s) > 4) return null; const G = new Map([...r.free].map(i => [i, ahead(r.a.get(i), r.b.get(i), B.get(i), r.b.get(i).w, s)])), fine = Math.max(1e-7, 3e-9 * L), ids = [...r.free];
  // What nothing asks to move stays where it is: a slide that is free would creep on and on otherwise. Z: the ways in which the parts are still free, with what drives them held
  for (let t = 0; t < 2; t++) {
    if (t || FREE?.key !== key) { const col = new Map(ids.map((i, k) => [i, 6 * k])), Z = []; for (const z of nullspace(slopesOf(M, placer(B), B, col, L, drv, true).filter(q => q.J.length), 6 * ids.length)) { for (const q of Z) { let d = 0; for (let k = 0; k < z.length; k++) d += z[k] * q[k]; for (let k = 0; k < z.length; k++) z[k] -= d * q[k]; } const l = Math.hypot(...z); if (l > 1e-6) Z.push(z.map(v => v / l)); } FREE = { key, Z }; }
    const N = copyB(B), Z = FREE.Z; if (!Z.length) for (const i of ids) { const g = G.get(i), b = N.get(i); b.R = g.R; b.t = g.t; if (TR) b.w = g.w; }
    else { const d = new Float64Array(6 * ids.length); ids.forEach((i, k) => { const g = G.get(i), b = B.get(i); for (let c = 0; c < 3; c++) { d[6 * k + c] = g.t[c] - b.t[c]; d[6 * k + 3 + c] = g.w[c] * L; } }); const all = Math.hypot(...d); let own = 0; for (const z of Z) { let c = 0; for (let k = 0; k < d.length; k++) c += z[k] * d[k]; own += c * c; for (let k = 0; k < d.length; k++) d[k] -= c * z[k]; } if (Math.sqrt(own) > 0.05 * all) return null; // it needs that freedom to follow
      ids.forEach((i, k) => { const b = N.get(i), w = [d[6 * k + 3] / L, d[6 * k + 4] / L, d[6 * k + 5] / L]; b.t = add(b.t, [d[6 * k], d[6 * k + 1], d[6 * k + 2]]); b.R = mm(turnM(w), b.R); if (TR) b.w = w; }); }
    const e = Math.max(0, ...errsOf(M, N, L, drv)); if (Z.length && !t && !(e < 10 * fine)) continue; if (!(e < 0.3)) return null;
    if (e >= fine) { /* finer than a place is written down (a ten-millionth of a degree) nothing is gained */ solve(M, N, r.free, { L, drv, soft: 1e-9, iters: 12, enough: (0.02 * fine) ** 2 }); if (!(Math.max(0, ...errsOf(M, N, L, drv)) < fine)) return null; } return N; }
  return null;
}
// What only follows a table, such as a valve or a rocker: it is led and never leads, so the rest of the machine is put in place without it, and then each by itself. stay: what stands still
function followers(M, stay, mover, drv) {
  if (M.filter(m => m.type === 'law').length < 2) return null; const by = new Map(); for (const m of M) for (const i of new Set(itemsOf(m))) (by.get(i) || by.set(i, []).get(i)).push(m); const F = new Map();
  for (const m of M) { const i = m.type === 'law' && m.mov?.item; if (!i || F.has(i) || stay.has(i) || i === mover) continue; const q = by.get(i); if (q.every(x => x !== drv?.m && !drv?.many?.has(x) && (x.type === 'law' ? x.mov.item === i && x.mov2?.item !== i && x.fix2?.item !== i && (!x.fix?.item || stay.has(x.fix.item)) : itemsOf(x).every(j => j === i || stay.has(j))))) F.set(i, q); }
  return F.size ? F : null;
}
function settleAll(items, mates, { mover = null, hold = null, drv = null, quick = false, movs = null }) {
  const M = mates.filter(m => itemsOf(m).every(id => items.some(i => i.id === id)) && itemsOf(m).length), B = bodies(items), L = sizeOf(M), stay = new Set(items.filter(i => i.fixed || i.pat || hold?.has(i.id)).map(i => i.id));
  if (!M.length || Math.max(...errsOf(M, B, L, drv)) < 1e-7) return { ok: true, bad: new Map() }; movs ||= new Set(M.map(m => m.mov.item));
  { const F = followers(M, stay, mover, drv); if (F) { const own = new Set([...F.values()].flat()), rest = M.filter(m => !own.has(m)), r = settleAll(items.filter(i => !F.has(i.id)), rest, { mover, hold, drv, quick, movs }), bad = new Map(r.bad); if (!r.ok && quick) return r; const was = [RUN, FREE], by = new Map(items.map(i => [i.id, i]));
      try { for (const [i, q] of F) { const ids = [...new Set(q.flatMap(itemsOf))], s = settleAll(ids.map(k => by.get(k)).filter(Boolean), q, { hold: new Set(ids.filter(k => k !== i)), quick, movs: new Set([i]) }); for (const m of s.bad.keys()) bad.set(m, true); if (bad.size && quick) break; } } finally { [RUN, FREE] = was; } return { ok: !bad.size, bad }; } }
  { const W = riders(items, M, new Set([...stay, mover]), L, drv); if (W) { const r = settleAll(W.items, W.mates, { mover, hold, drv, quick, movs }); W.back(); return r; } }
  const used = new Set(M.flatMap(itemsOf)), pick = f => new Set([...used].filter(i => !stay.has(i) && f(i))), stages = [mover && pick(i => i === mover), pick(i => movs.has(i)), pick(() => true)].filter((s, i, a) => s && s.size && !(i && a[i - 1] && a[i - 1].size === s.size));
  // a start that is exactly opposite has no nearest way: if the first try gets stuck, knock the parts a little and try again
  const attempt = (M, B0, free, last = true) => { let best = null; for (let t = 0; t < (quick || hold && !last ? 1 : 4); t++) { const B = copyB(B0); if (t) [...free].forEach((i, k) => { const b = B.get(i), a = 1.7 * t + 2.3 * k; b.R = mm(turnM(mul(norm([Math.cos(a), Math.sin(a), Math.cos(3 * a)]), 0.35 * t)), b.R); }); if (!drv?.many || t) /* motors follow on from where things stand */ for (const m of M) if (Math.max(...errsOf([m], B, L, drv)) > 1e-6) faceUp(m, B, free, L); if (!t && !drv) { const S = shifted(M, B, B0, free, L); if (S) return [S, Math.max(0, ...errsOf(M, S, L))]; } nudge(M, B, free, L); solve(M, B, free, { L, drv }); const e = Math.max(0, ...errsOf(M, B, L, drv)); if (!best || e < best[1]) best = [B, e]; if (e < TOL) { if (!t) best = [nearest(M, B, free, B0, { L, drv }), e]; break; } } return best; };
  const runs = !mover && (drv || hold?.size === 1), key = runs && runKey(M, stages[stages.length - 1] || [], stay, hold, drv), ran = (N, f) => { if (runs) { const go = RUN?.key === key ? RUN : null, [h] = hold || [], S = copyB(N); if (!TR) for (const b of S.values()) delete b.w; RUN = { key, free: f, a: B, b: S, held: h && go ? go.b.get(h) : null, v0: go && drv ? go.v1 : null, v1: valsOf(M, drv) }; } write(items, N, f); return { ok: true, bad: new Map() }; };
  if (runs) { const N = keepOn(M, B, L, key, hold, drv); if (N) return ran(N, RUN.free); }
  for (const f of stages) { const [N, e] = attempt(M, B, f, f === stages[stages.length - 1]); if (e < TOL) return ran(N, f); }
  if (quick) { const e = errsOf(M, B, L, drv); return { ok: false, bad: new Map([[M[e.indexOf(Math.max(...e))], true]]) }; } // only whether it goes was asked
  // not all at once: take them in order and leave out those that fight the earlier ones
  const bad = new Map(), good = []; let C = B; const all = stages[stages.length - 1] || new Set();
  for (const m of M) { let done = Math.max(...errsOf([m], C, L, drv)) < 1e-7; for (const f of done ? [] : [pick(i => itemsOf(m).includes(i) && movs.has(i)), ...stages]) { if (!f.size) continue; const [N, e] = attempt([...good, m], C, f); if (e < TOL) { C = N; done = true; break; } } if (done) good.push(m); else bad.set(m, true); }
  write(items, C, all); return { ok: !bad.size, bad };
}
// While a component is dragged: its mates hold, and the point under the finger follows as well as they allow
let WIDE = null; // the part that could only be moved with everything let go
function dragIn(items, mates, o, hold = null) {
  const far = L => { const i = L.find(q => q.id === o.id), b = bodies([i]).get(o.id); return len(sub(add(b.t, ap(b.R, o.p)), o.to)); }, g0 = far(items), movs = new Set(mates.map(m => m.mov.item)); let best = null;
  // first with what no mate ever moves standing still, such as a base that was not fixed; if that holds everything up, those may move too
  for (const all of WIDE === o.id ? [true] : [false, true]) {
    const I = items.map(i => ({ ...i })), f = new Set(I.filter(i => !i.fixed && !i.pat && !hold?.has(i.id) && (all || i.id === o.id || movs.has(i.id))).map(i => i.id)); if (!f.has(o.id)) return false; let done = false; const S = lean(I, mates, f, new Set([o.id]));
    if (S) { const w = S.of(o.id); if (w && !w.ground) { if (dragOne(S.items, S.mates, { id: w.id, p: add(w.x.t, ap(w.x.R, o.p)), to: o.to }, null, true)) { const Y = S.back(), M = mates.filter(m => itemsOf(m).every(k => Y.has(k))); if (Math.max(0, ...errsOf(M, Y, sizeOf(M))) <= 2 * TOL) { write(I, Y, f); done = true; } } } }
    if (!done && !(S && all)) done = dragOne(I, mates, o, hold, all); if (done) { const g = far(I); if (!best || g < best.g) best = { g, I }; } if (best && best.g < 0.9 * g0) { WIDE = all ? o.id : null; break; } if (I.every(i => i.fixed || i.pat || f.has(i.id)) && !all) break;
  }
  if (!best || best.g >= g0 - 1e-9) { WIDE = null; return false; } items.forEach((i, k) => { for (const q of POSE) if (best.I[k][q] !== undefined) i[q] = best.I[k][q]; }); return true;
}
function dragOne(items, mates, { id, p, to }, hold, every) {
  const all = mates.filter(m => itemsOf(m).every(k => items.some(i => i.id === k))), B0 = bodies(items), L = sizeOf(all), movs = new Set(all.map(m => m.mov.item)), loose = new Set(items.filter(i => !i.fixed && !i.pat && !hold?.has(i.id) && (every || i.id === id || movs.has(i.id))).map(i => i.id)); if (!loose.has(id)) return false;
  { const W = riders(items, all, new Set([id, ...items.filter(i => !loose.has(i.id)).map(i => i.id)]), L, null); if (W) { if (!dragOne(W.items, W.mates, { id, p, to }, new Set(W.items.filter(i => !loose.has(i.id)).map(i => i.id)), true)) return false; W.back(); return true; } } // what only hangs on one part goes along with it
  // only what hangs together with it can move
  const free = new Set([id]); for (let n = 0; n !== free.size;) { n = free.size; for (const m of all) { const q = itemsOf(m).filter(i => loose.has(i)); if (q.some(i => free.has(i))) q.forEach(i => free.add(i)); } }
  const M = all.filter(m => itemsOf(m).some(i => free.has(i))), pull = { id, p, to }, gap = N => { const b = N.get(id); return len(sub(add(b.t, ap(b.R, p)), to)); }, held = N => Math.max(0, ...errsOf(M, N, L)) <= TOL;
  // slide as far as that goes, then turn for the rest
  const slide = copyB(B0); solve(M, slide, free, { L, iters: 20, rw: 0, pull }); solve(M, slide, free, { L, iters: 12 }); let B = held(slide) ? slide : copyB(B0); if (gap(B) > 0.01) B = crawl(M, B, free, { L, pull, gap, held }); if (gap(B) >= gap(B0) - 1e-9) return false; write(items, B, free); return true;
}
// Follow the pull in short straight steps, each put back on the mates before the next. A gear may have to turn many times while the finger goes a little way
function crawl(M, B, free, { L, pull, gap, held }) {
  const ids = [...free], n = 6 * ids.length, col = new Map(inLine(ids, M).map((i, k) => [i, 6 * k])), k = 0.03, till = performance.now() + 250; let cap = 0.35, g = gap(B), calm = 0, last = 0;
  const step = (d, f) => { const X = copyB(B); for (const i of ids) { const q = X.get(i), j = col.get(i), w = [f * d[j + 3] / L, f * d[j + 4] / L, f * d[j + 5] / L]; q.t = add(q.t, [f * d[j], f * d[j + 1], f * d[j + 2]]); q.R = mm(turnM(w), q.R); q.w = w; } return X; };
  try { for (let it = 0; it < 60 && g > 0.01 && cap > 0.01; it++) {
    TR = new Map(); for (const i of ids) B.get(i).w = null; const at = placer(B), rows = slopesOf(M, at, B, col, L, null, true), b = B.get(pull.id), a = ap(b.R, pull.p), c = col.get(pull.id);
    for (let i = 0; i < 3; i++) { const e = [0, 0, 0]; e[i] = 1; const q = cross(a, e); rows.push({ v: k * (b.t[i] + a[i] - pull.to[i]), J: [[c + i, k], [c + 3, k * q[0] / L], [c + 4, k * q[1] / L], [c + 5, k * q[2] / L]] }); }
    const N = Array.from({ length: n }, () => new Float64Array(n)), v = new Float64Array(n), from = Uint32Array.from({ length: n }, (_, i) => i); for (const r of rows) for (const [i, x] of r.J) { v[i] -= x * r.v; const q = N[i]; for (const [j, y] of r.J) if (j <= i) { q[j] += x * y; if (j < from[i]) from[i] = j; } }
    let took = false; for (; calm < 4; calm++) { const lam = [0, 1e-6, 1e-4, 1e-2][calm]; if (calm && performance.now() > till) break; /* where two joints push the finger the same way, such as a grip that spins on a lever, they would turn against each other without end to gain a hair: then it is asked again for the calm way there */
    const d = lam ? chol(N, v, lam, from) : chol(N, v, 1e-11, from) || chol(N, v, 1e-7, from); if (!d) continue; let big = 0; for (let i = 0; i < n; i += 6) big = Math.max(big, Math.hypot(d[i + 3], d[i + 4], d[i + 5]) / L); if (!(big < 1e9)) continue; if (calm !== last) { cap = 0.35; last = calm; }
    // a screw may turn forty times on the way of a table: where everything runs straight or round one line, the whole way holds at once, and there is no need for steps. How far: where the way comes nearest to the finger
    if (big > cap) {
      const u = add([d[c], d[c + 1], d[c + 2]], cross([d[c + 3] / L, d[c + 4] / L, d[c + 5] / L], a)), off = q => Math.max(0, ...errsOf(M, step(d, q), L)), most = Math.max(0.02, 3e-3 * g); let s = Math.max(1, dot(u, sub(pull.to, add(b.t, a))) / (dot(u, u) || 1)), e = off(s);
      for (let t = 0; t < 5 && s && e > most; t++) { const s2 = 0.9 * s, e2 = off(s2); s = e2 <= most ? s2 : e2 < e ? Math.min(s2, Math.max(0, s - e * (s - s2) / (e - e2))) : 0; e = off(s); } // a limit on the way: up to there
      if (s * big > cap && e <= most) { const X = step(d, s); solve(M, X, free, { L, iters: 8 }); const g1 = gap(X); if (held(X) && g1 < 0.98 * g) { B = X; g = g1; took = true; break; } }
    }
    while (cap > 0.01) { const f = Math.min(1, cap / (big || 1e-9)), X = step(d, f); solve(M, X, free, { L, iters: 8 }); const g1 = gap(X); if (held(X) && g1 < g - 1e-4 * Math.min(g, 1)) { B = X; took = g - g1 > 2e-3 * g * f; g = g1; if (f < 1) cap = Math.min(0.7, cap * 1.4); break; } if (big > 5 && calm < 3) break; /* so much turning for so little: not that way */ cap /= 3; if (f === 1 && big < cap) cap = big / 3; }
    if (took) break; }
    if (!took) break;
  } } finally { TR = null; } return B;
}
// How each component can still move: Map(id → { n, slide, turn }), and which are held
export function freedom(items, mates) {
  const open = v => v && (Math.abs(v[1] - v[0]) > 1e-6 ? [-1e9, 1e9] : v), M = mates.filter(m => itemsOf(m).every(k => items.some(i => i.id === k))).map(m => m.lim || m.alim || m.play || m.type === 'slot' || (m.type === 'width' && m.at) ? { ...m, play: 0, lim: open(m.lim), alim: open(m.alim), wide: 1 } : m), /* standing at the end of a limit is still free to go back */ B = bodies(items), L = sizeOf(M), at = placer(B), out = new Map(), free = items.filter(i => !i.fixed && !i.pat).map(i => i.id), root = new Map(free.map(i => [i, i])), find = a => { while (root.get(a) !== a) a = root.get(a); return a; };
  for (const m of M) { const q = itemsOf(m).filter(i => root.has(i)); for (let i = 1; i < q.length; i++) root.set(find(q[i]), find(q[0])); } const G = new Map(); for (const i of free) { const g = find(i); (G.get(g) || G.set(g, []).get(g)).push(i); }
  for (const ids of G.values()) { const col = new Map(ids.map((i, k) => [i, 6 * k])), rows = slopesOf(M.filter(m => itemsOf(m).some(i => col.has(i))), at, B, col, L, null, true), Z = nullspace(rows.filter(r => r.J.length), 6 * ids.length); ids.forEach((i, k) => { const V = Z.map(z => z.slice(6 * k, 6 * k + 6)), n = rank(V), t = rank(V.map(v => v.slice(3))); const r = n === 1 && t === 1 ? V.map(v => Array.from(v.slice(3))).reduce((a, v) => len(v) > len(a) ? v : a) : null; out.set(i, { n, turn: t, slide: n - t, ...(r ? { about: norm(r) } : {}) }); }); } return out;
}
export function nullspace(rows, n) {
  const A = rows.map(r => { const v = new Float64Array(n); let s = 0; for (const [i, x] of r.J) { v[i] += x; s = Math.max(s, Math.abs(x)); } if (s > 1e-7) for (let i = 0; i < n; i++) v[i] /= s; else v.fill(0); return v; }), piv = []; let r = 0;
  for (; r < A.length;) { let bi = -1, bj = -1, bv = 1e-5; for (let i = r; i < A.length; i++) for (let j = 0; j < n; j++) { const x = Math.abs(A[i][j]); if (x > bv) { bv = x; bi = i; bj = j; } } if (bi < 0) break; [A[r], A[bi]] = [A[bi], A[r]]; const p = A[r], d = p[bj]; for (let j = 0; j < n; j++) p[j] /= d; for (let i = 0; i < A.length; i++) if (i !== r) { const f = A[i][bj]; if (f) for (let j = 0; j < n; j++) A[i][j] -= f * p[j]; } piv.push(bj); r++; }
  const S = new Set(piv), Z = []; for (let c = 0; c < n; c++) { if (S.has(c)) continue; const z = new Float64Array(n); z[c] = 1; piv.forEach((p, i) => { z[p] = -A[i][c]; }); Z.push(z); } return Z;
}
function rank(V) { const A = V.map(v => Array.from(v)), w = A[0]?.length || 0; let r = 0; for (; r < Math.min(A.length, w);) { let bi = -1, bj = 0, bv = 1e-5; for (let i = r; i < A.length; i++) for (let j = 0; j < w; j++) if (Math.abs(A[i][j]) > bv) { bv = Math.abs(A[i][j]); bi = i; bj = j; } if (bi < 0) break; [A[r], A[bi]] = [A[bi], A[r]]; for (let i = r + 1; i < A.length; i++) { const f = A[i][bj] / A[r][bj]; for (let j = 0; j < w; j++) A[i][j] -= f * A[r][j]; } r++; } return r; }
