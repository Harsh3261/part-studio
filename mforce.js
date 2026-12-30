// What every motor on the timeline has to give. All motors run at once, so there is no single way to hang the motion on, as the motion study does: here every body is taken by itself.
// What its mates and motors give it = mass × acceleration − weight, and its turning in the same way. From these equations, at one moment, come the pushes along every line a mate holds; the part of them that would do work if the motor went on a little is what the motor gives.
// Stiff parts, without friction and without other loads. Lengths in mm and masses in g come in; N and N m go out
import { chol } from './mates.js';
import { turnOf, WAYS } from './motion.js';
import { slopes } from './motors.js';
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ap = (R, p) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];
// F[k][i]: where body i is at moment k. B[i]: { m, c, J, top } as the motion study has them. parts: the even stretches of time. g: which way the weight pulls. grab(k, side): { g: what the mates hold on to (grips), D: [{ m: the mate, rate: how fast its motor goes in mm or rad a second, ang, d: how each line of the mate moves when the motor goes on by 1 mm or 1 rad }] }
// Gives { q: Map(mate → force in N or torque in N m at every moment), off: how far, at worst, the power of the motors is from what the bodies take up, as a share }
export async function gives(F, B, parts, g, grab, each) {
  const G = WAYS[g] ? mul(WAYS[g], 9.80665) : [0, 0, 0], q = new Map(), kept = new Map(), C = F.map(f => B.map((b, i) => mul(add(ap(f[i].R, b.c), f[i].t), 1e-3))), J = B.map(b => { const [a, c, d, e, f, h] = b.J, t = a + c + d; return v => [(t - a) * v[0] - e * v[1] - f * v[2], (t - c) * v[1] - e * v[0] - h * v[2], (t - d) * v[2] - f * v[0] - h * v[1]].map(x => x * 1e-9); }), rows = []; let worst = 0, big = 0, done = 0; const all = parts.reduce((s, p) => s + p.n + 1, 0);
  for (const p of parts) {
    // the turning of every body along this stretch, first as a speed and then as what it takes to change it
    const W = B.map((b, i) => Array.from({ length: p.n + 1 }, (_, k) => { const at = new Map(), f = (j, c) => { let v = at.get(j); if (!v) at.set(j, v = j === k ? [0, 0, 0] : turnOf(F[p.from + k][i].R, F[p.from + j][i].R)); return v[c]; }; return [0, 1, 2].map(c => slopes(j => f(j, c), k, p.n, p.h)[0]); })), H = B.map((b, i) => W[i].map((w, k) => ap(F[p.from + k][i].R, J[i](w))));
    for (let k = 0; k <= p.n; k++) {
      const kk = p.from + k, s = grab(kk, k === p.n ? -1 : 1), n = 6 * s.g.ids.length, b = new Float64Array(n), at = new Map(s.g.ids.map((id, j) => [id, j])), Lm = s.g.L; let take = 0, size = 0;
      B.forEach((o, i) => { const S = [0, 1, 2].map(c => slopes(j => C[p.from + j][i][c], k, p.n, p.h)), v = S.map(x => x[0]), a = S.map(x => x[1]), f = mul(sub(a, G), o.m * 1e-3), dH = [0, 1, 2].map(c => slopes(j => H[i][j][c], k, p.n, p.h)[0]); const w = ap(F[kk][i].R, W[i][k]); take += dot(f, v) + dot(dH, w); size += Math.hypot(...f) * Math.hypot(...v) + Math.hypot(...dH) * Math.hypot(...w); const j = at.get(o.top); if (j == null) return; const t = add(dH, cross(sub(C[kk][i], mul(s.g.o[j], 1e-3)), f)); for (let c = 0; c < 3; c++) { b[6 * j + c] += f[c]; b[6 * j + 3 + c] += t[c] * 1e3 / Lm; } });
      const M = Array.from({ length: n }, () => new Float64Array(n)), from = Uint32Array.from({ length: n }, (_, i) => i), R = s.g.rows; for (const r of R) for (const [i, x] of r.J) { const w = M[i]; for (const [c, y] of r.J) if (c <= i) { w[c] += x * y; if (c < from[i]) from[i] = c; } }
      const lam = v => R.map(r => r.J.reduce((t, [a, x]) => t + x * v[a], 0)), y = n ? chol(M, b, 1e-10, from) : null; let l = y ? lam(y) : R.map(() => 0); for (let z = 0; y && z < 2; z++) { const e = Float64Array.from(b); R.forEach((r, i) => { for (const [a, x] of r.J) e[a] -= x * l[i]; }); const d = chol(M, e, 1e-10, from); if (!d) break; lam(d).forEach((v, i) => { l[i] += v; }); }
      let give = 0; for (const D of s.D) { let v = 0, i = 0; R.forEach((r, z) => { if (s.g.mates[r.m] === D.m) v -= l[z] * D.d[i++]; }); if (D.ang) v *= 1e-3; (q.get(D.m) || q.set(D.m, []).get(D.m)).push(v); give += v * D.rate * (D.ang ? 1 : 1e-3); }
      worst = Math.max(worst, Math.abs(give - take)); big = Math.max(big, size); if (each && await each(++done / all) === false) return null;
    }
  } return { q, off: big > 1e-12 ? worst / big : 0 };
}
