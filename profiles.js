// The outline of a rolled or pressed bar from its sizes alone, for the welded frame and for the small pictures. No tables here: those are in sections.js.
// q: { w, h, t: wall or web, tf: flange, ri: inside corner radius, r2: radius at the tips, sl: slope of the inner flange faces in %, tat: where tf is measured: '' at half the width, 'f' halfway out from the web }
// Returns loops round 0,0, turning left: [[x, y, 0, bulge], ...] or { c: [x, y], r }; bulge = tan(sweep / 4) of the arc to the next point
export const SHAPES = ['ibeam', 'angle', 'channel', 'tslot'];
// corners with a radius, worked out as arcs, so a small radius at a thin tip is kept as it is
export function arcs(pts) {
  const n = pts.length, L = i => { const a = pts[i], b = pts[(i + 1) % n]; return Math.hypot(b[0] - a[0], b[1] - a[1]); }, C = pts.map((B, i) => {
    const r = B[2] || 0; if (!(r > 0)) return { a: B, b: B, t: 0 }; const A = pts[(i - 1 + n) % n], D = pts[(i + 1) % n], la = Math.hypot(A[0] - B[0], A[1] - B[1]), lb = Math.hypot(D[0] - B[0], D[1] - B[1]), u = [(B[0] - A[0]) / la, (B[1] - A[1]) / la], v = [(D[0] - B[0]) / lb, (D[1] - B[1]) / lb], turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); if (Math.abs(turn) < 1e-6) return { a: B, b: B, t: 0 };
    const t = r * Math.tan(Math.abs(turn) / 2); return { a: [B[0] - u[0] * t, B[1] - u[1] * t], b: [B[0] + v[0] * t, B[1] + v[1] * t], t, k: Math.tan(turn / 4) };
  });
  C.forEach((c, i) => { if (c.t + C[(i + 1) % n].t > L(i) + 1e-9) throw new Error('A corner radius is too large for this section'); });
  return C.flatMap(c => c.k ? [[c.a[0], c.a[1], 0, c.k], [c.b[0], c.b[1], 0, 0]] : [[c.a[0], c.a[1], 0, 0]]);
}
// the other hand: left and right change places, and it still turns left
export const mirrored = loops => loops.map(l => l.c ? { c: [-l.c[0], l.c[1]], r: l.r } : l.map((p, i) => { const q = l[(l.length - i) % l.length], b = l[(l.length - i - 1 + l.length) % l.length]; return [-q[0], q[1], 0, b[3] || 0]; }));
// our own T-slot bar in mm: opening, lip, room behind it, straight part, depth, middle hole, outside corner. A usual shape, not a maker's
export const TSLOT = { 20: [6, 1.8, 11, 1.2, 6.2, 4.3, 1.5], 30: [8, 2.2, 16.5, 1.5, 9, 6.8, 2], 40: [8, 4.5, 20, 2, 12, 6.8, 2] };
export function outline(prof, q, u = 1) { // u: mm in one unit of q
  const x = q.w / 2, y = q.h / 2, t = q.t, tf = q.tf > 0 ? q.tf : t, ri = q.ri || 0, r2 = q.r2 || 0, bad = m => { throw new Error(m); };
  if (prof === 'tslot') {
    const k = Object.keys(TSLOT).find(s => Math.abs(q.w * u - s) < 1e-3); if (!k) bad('The T-slot bar comes in 20, 30 and 40 mm'); const [o, l, c, m, d, b, r] = TSLOT[k].map(v => v / u), y1 = -x + l + m, e = c / 2 - (d - l - m), side = [[-x, -x, r], [-o / 2, -x], [-o / 2, -x + l], [-c / 2, -x + l], [-c / 2, y1], [-e, -x + d], [e, -x + d], [c / 2, y1], [c / 2, -x + l], [o / 2, -x + l], [o / 2, -x]], P = [];
    for (let i = 0; i < 4; i++) { const cs = [1, 0, -1, 0][i], sn = [0, 1, 0, -1][i]; for (const p of side) P.push([p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs, p[2] || 0]); } return [arcs(P), { c: [0, 0], r: b / 2 }];
  }
  if (2 * tf >= q.h || t >= q.w) bad('The wall is too thick for this section');
  if (prof === 'ibeam') { const s = t / 2, z = y - tf; return [arcs([[-x, -y], [x, -y], [x, -z], [s, -z, ri], [s, z, ri], [x, z], [x, y], [-x, y], [-x, z], [-s, z, ri], [-s, -z, ri], [-x, -z]])]; }
  if (prof === 'angle') return [arcs([[-x, -y], [x, -y], [x, -y + t, r2], [-x + t, -y + t, ri], [-x + t, y, r2], [-x, y]])];
  if (prof === 'channel') { const sl = (q.sl || 0) / 100, at = v => tf + sl * ((q.tat === 'f' ? (q.w + t) / 2 : q.w / 2) - v), out = at(q.w), root = at(t); if (!(out > 0)) bad('The flanges end in nothing. Take less slope'); if (2 * root >= q.h) bad('The wall is too thick for this section'); return [arcs([[-x, -y], [x, -y], [x, -y + out, r2], [-x + t, -y + root, ri], [-x + t, y - root, ri], [x, y - out, r2], [x, y], [-x, y]])]; }
  return null;
}
// the area of such loops, holes taken off
export function areaOf(loops) { const one = l => { if (l.c) return Math.PI * l.r * l.r; let A = 0; l.forEach((p, i) => { const q = l[(i + 1) % l.length]; A += (p[0] * q[1] - q[0] * p[1]) / 2; if (p[3]) { const s = 4 * Math.atan(p[3]), d = Math.hypot(q[0] - p[0], q[1] - p[1]), r = d / 2 / Math.sin(s / 2); A += r * r * (s - Math.sin(s)) / 2; } }); return A; }; return loops.reduce((s, l, i) => s + (i ? -1 : 1) * Math.abs(one(l)), 0); }
// the same as a picture: y up becomes y down
export function svgPath(loops) { const f = v => +v.toFixed(3); return loops.map(l => l.c ? `M${f(l.c[0] - l.r)} ${f(-l.c[1])}a${f(l.r)} ${f(l.r)} 0 1 0 ${f(2 * l.r)} 0a${f(l.r)} ${f(l.r)} 0 1 0 ${f(-2 * l.r)} 0z` : l.map((p, i) => { const q = l[(i + 1) % l.length]; let s = i ? '' : `M${f(p[0])} ${f(-p[1])}`; if (p[3]) { const a = 4 * Math.atan(p[3]), r = Math.hypot(q[0] - p[0], q[1] - p[1]) / 2 / Math.abs(Math.sin(a / 2)); s += `A${f(r)} ${f(r)} 0 ${Math.abs(a) > Math.PI ? 1 : 0} ${a > 0 ? 0 : 1} ${f(q[0])} ${f(-q[1])}`; } else s += `L${f(q[0])} ${f(-q[1])}`; return s; }).join('') + 'z').join(''); }
// the name of a standard section stays with a frame only as long as nobody has changed its sizes
const KEYS = ['prof', 'w', 'h', 't', 'tf', 'ri', 'r2', 'sl', 'tat', 'r'];
export const secKey = p => KEYS.map(k => p[k] ?? '').join('|'), secName = p => p.sec && !String(p.rin ?? '').trim() && p.sv === secKey(p) ? p.sec : '';
