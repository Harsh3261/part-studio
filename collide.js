// Do two parts run into each other? Boxes in a tree first, then triangle against triangle.
// Parts are meshes here, so surfaces that only touch, or a pin in a hole of its own size, must not count: a crossing has to be deeper than tol.
const LEAF = 8;
// tree over triangles: flat arrays, boxes as [min, max]
export function tree(pos, tri) {
  const n = tri ? tri.length / 3 : pos.length / 9, V = new Float32Array(9 * n); for (let i = 0; i < 3 * n; i++) { const j = 3 * (tri ? tri[i] : i); V[3 * i] = pos[j]; V[3 * i + 1] = pos[j + 1]; V[3 * i + 2] = pos[j + 2]; }
  const ord = new Uint32Array(n).map((_, i) => i), cen = new Float32Array(3 * n); for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) cen[3 * t + k] = (V[9 * t + k] + V[9 * t + 3 + k] + V[9 * t + 6 + k]) / 3; const box = [], kid = [];
  const make = (a, b) => { const id = kid.length; kid.push(null); const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], cl = [Infinity, Infinity, Infinity], ch = [-Infinity, -Infinity, -Infinity]; for (let i = a; i < b; i++) { const t = ord[i]; for (let k = 0; k < 3; k++) { for (let c = 0; c < 3; c++) { const v = V[9 * t + 3 * c + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } const m = cen[3 * t + k]; if (m < cl[k]) cl[k] = m; if (m > ch[k]) ch[k] = m; } } box.push([...lo, ...hi]);
    if (b - a <= LEAF) { kid[id] = [a, b, 1]; return id; } let k = 0; if (ch[1] - cl[1] > ch[k] - cl[k]) k = 1; if (ch[2] - cl[2] > ch[k] - cl[k]) k = 2; const s = ord.subarray(a, b), m = (a + b) >> 1; s.sort((p, q) => cen[3 * p + k] - cen[3 * q + k]); const l = make(a, m), r = make(m, b); kid[id] = [l, r, 0]; return id; }; if (n) make(0, n); return { V, ord, box, kid, n };
}
// M: 3×3 by rows and t, taking B's points into A's axes
export function meets(A, B, R, t, tol) {
  if (!A.n || !B.n) return false; const aR = R.map(v => Math.abs(v) + 1e-9), bv = new Float64Array(9), tb = new Float64Array(9);
  const apart = (a, b) => { for (let i = 0; i < 3; i++) { const c = R[3 * i] * (b[0] + b[3]) / 2 + R[3 * i + 1] * (b[1] + b[4]) / 2 + R[3 * i + 2] * (b[2] + b[5]) / 2 + t[i], h = aR[3 * i] * (b[3] - b[0]) / 2 + aR[3 * i + 1] * (b[4] - b[1]) / 2 + aR[3 * i + 2] * (b[5] - b[2]) / 2; if (c - h > a[3 + i] - tol || c + h < a[i] + tol) return true; } return false; };
  const st = [0, 0]; while (st.length) { const j = st.pop(), i = st.pop(); if (apart(A.box[i], B.box[j])) continue; const p = A.kid[i], q = B.kid[j];
    if (p[2] && q[2]) { for (let y = q[0]; y < q[1]; y++) { const s = 9 * B.ord[y]; for (let c = 0; c < 9; c += 3) { const X = B.V[s + c], Y = B.V[s + c + 1], Z = B.V[s + c + 2]; tb[c] = R[0] * X + R[1] * Y + R[2] * Z + t[0]; tb[c + 1] = R[3] * X + R[4] * Y + R[5] * Z + t[1]; tb[c + 2] = R[6] * X + R[7] * Y + R[8] * Z + t[2]; } for (let x = p[0]; x < p[1]; x++) { const r = 9 * A.ord[x]; for (let c = 0; c < 9; c++) bv[c] = A.V[r + c]; if (cross(bv, tb, tol)) return true; } } continue; }
    if (q[2] || (!p[2] && size(A.box[i]) > size(B.box[j]))) st.push(p[0], j, p[1], j); else st.push(i, q[0], i, q[1]); } return false;
}
// is a point inside the closed shape? A line from it crosses the skin an odd number of times; the boxes leave out nearly every triangle
export function within(T, p) {
  if (!T.n) return false; const d = [0.5773, 0.6211, 0.5301], st = [0]; let n = 0;
  while (st.length) {
    const i = st.pop(), b = T.box[i]; let lo = 0, hi = Infinity; for (let k = 0; k < 3; k++) { lo = Math.max(lo, (b[k] - 1e-6 - p[k]) / d[k]); hi = Math.min(hi, (b[3 + k] + 1e-6 - p[k]) / d[k]); } if (lo > hi) continue;
    const q = T.kid[i]; if (!q[2]) { st.push(q[0], q[1]); continue; }
    for (let x = q[0]; x < q[1]; x++) { const o = 9 * T.ord[x], V = T.V, ax = V[o], ay = V[o + 1], az = V[o + 2], e = [V[o + 3] - ax, V[o + 4] - ay, V[o + 5] - az], f = [V[o + 6] - ax, V[o + 7] - ay, V[o + 8] - az], h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], a = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(a) < 1e-14) continue;
      const s = [p[0] - ax, p[1] - ay, p[2] - az], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / a; if (u < 0 || u > 1) continue; const w = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * w[0] + d[1] * w[1] + d[2] * w[2]) / a; if (v < 0 || u + v > 1) continue; if ((f[0] * w[0] + f[1] * w[1] + f[2] * w[2]) / a > 0) n++; }
  } return n % 2 === 1;
}
const size = b => (b[3] - b[0]) + (b[4] - b[1]) + (b[5] - b[2]);
const N = new Float64Array(3), Q = new Float64Array(3), da = new Float64Array(3), db = new Float64Array(3);
function plane(T, n) { const ax = T[3] - T[0], ay = T[4] - T[1], az = T[5] - T[2], bx = T[6] - T[0], by = T[7] - T[1], bz = T[8] - T[2]; n[0] = ay * bz - az * by; n[1] = az * bx - ax * bz; n[2] = ax * by - ay * bx; const l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-12) return false; n[0] /= l; n[1] /= l; n[2] /= l; return true; }
// two triangles cross when each reaches more than tol to both sides of the other's plane, and their stretches along the common line overlap by more than tol
function cross(A, B, tol) {
  if (!plane(B, N) || !plane(A, Q)) return false; let p = false, m = false; for (let i = 0; i < 3; i++) { const d = da[i] = N[0] * (A[3 * i] - B[0]) + N[1] * (A[3 * i + 1] - B[1]) + N[2] * (A[3 * i + 2] - B[2]); if (d > tol) p = true; if (d < -tol) m = true; } if (!p || !m) return false;
  p = m = false; for (let i = 0; i < 3; i++) { const d = db[i] = Q[0] * (B[3 * i] - A[0]) + Q[1] * (B[3 * i + 1] - A[1]) + Q[2] * (B[3 * i + 2] - A[2]); if (d > tol) p = true; if (d < -tol) m = true; } if (!p || !m) return false;
  const dx = N[1] * Q[2] - N[2] * Q[1], dy = N[2] * Q[0] - N[0] * Q[2], dz = N[0] * Q[1] - N[1] * Q[0], l = Math.hypot(dx, dy, dz); if (l < 1e-6) return false; const u = span(A, da, dx / l, dy / l, dz / l), v = span(B, db, dx / l, dy / l, dz / l); return Math.min(u[1], v[1]) - Math.max(u[0], v[0]) > tol;
}
function span(T, d, x, y, z) { let lo = Infinity, hi = -Infinity; const f = i => x * T[3 * i] + y * T[3 * i + 1] + z * T[3 * i + 2]; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if ((d[i] > 0) === (d[j] > 0) && d[i] !== 0) continue; const s = d[i] === d[j] ? 0 : d[i] / (d[i] - d[j]), v = f(i) + (f(j) - f(i)) * Math.max(0, Math.min(1, s)); if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; }
