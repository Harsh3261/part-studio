// Do two parts run into each other? Boxes in a tree first, then triangle against triangle.
// Parts are meshes here, so surfaces that only touch, or a pin in a hole of its own size, must not count: a crossing has to be deeper than tol.
const LEAF = 8;
// tree over triangles: flat arrays, boxes as [min, max]
export function tree(pos, tri) {
  const n = tri ? tri.length / 3 : pos.length / 9, V = new Float32Array(9 * n); for (let i = 0; i < 3 * n; i++) { const j = 3 * (tri ? tri[i] : i); V[3 * i] = pos[j]; V[3 * i + 1] = pos[j + 1]; V[3 * i + 2] = pos[j + 2]; }
  const ord = new Uint32Array(n).map((_, i) => i), cen = new Float32Array(3 * n); for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) cen[3 * t + k] = (V[9 * t + k] + V[9 * t + 3 + k] + V[9 * t + 6 + k]) / 3; const box = [], kid = [];
  const make = (a, b) => { const id = kid.length; kid.push(null); const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], cl = [Infinity, Infinity, Infinity], ch = [-Infinity, -Infinity, -Infinity]; for (let i = a; i < b; i++) { const t = ord[i]; for (let k = 0; k < 3; k++) { for (let c = 0; c < 3; c++) { const v = V[9 * t + 3 * c + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } const m = cen[3 * t + k]; if (m < cl[k]) cl[k] = m; if (m > ch[k]) ch[k] = m; } } box.push([...lo, ...hi]);
    if (b - a <= LEAF) { kid[id] = [a, b, 1]; return id; } let k = 0; if (ch[1] - cl[1] > ch[k] - cl[k]) k = 1; if (ch[2] - cl[2] > ch[k] - cl[k]) k = 2; const s = ord.subarray(a, b), m = (a + b) >> 1; s.sort((p, q) => cen[3 * p + k] - cen[3 * q + k]); const l = make(a, m), r = make(m, b); kid[id] = [l, r, 0]; return id; }; if (n) make(0, n); return { V, ord, box, kid, n, nrm: null };
}
// the direction of every triangle, worked out once (0, 0, 0 for one without area)
const facing = T => { if (T.nrm) return T.nrm; const F = new Float64Array(3 * T.n), V = T.V; for (let i = 0; i < T.n; i++) { const o = 9 * i, ax = V[o + 3] - V[o], ay = V[o + 4] - V[o + 1], az = V[o + 5] - V[o + 2], bx = V[o + 6] - V[o], by = V[o + 7] - V[o + 1], bz = V[o + 8] - V[o + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z); if (l < 1e-12) continue; F[3 * i] = x / l; F[3 * i + 1] = y / l; F[3 * i + 2] = z / l; } return T.nrm = F; };
const turn = (R, F, i) => { const x = F[i], y = F[i + 1], z = F[i + 2]; Nb[0] = R[0] * x + R[1] * y + R[2] * z; Nb[1] = R[3] * x + R[4] * y + R[5] * z; Nb[2] = R[6] * x + R[7] * y + R[8] * z; return x !== 0 || y !== 0 || z !== 0; }, Nb = new Float64Array(3);
// M: 3×3 by rows and t, taking B's points into A's axes
export function meets(A, B, R, t, tol) {
  if (!A.n || !B.n) return false; const aR = R.map(v => Math.abs(v) + 1e-9), tb = new Float64Array(9), FA = facing(A), FB = facing(B);
  const apart = (a, b) => { for (let i = 0; i < 3; i++) { const c = R[3 * i] * (b[0] + b[3]) / 2 + R[3 * i + 1] * (b[1] + b[4]) / 2 + R[3 * i + 2] * (b[2] + b[5]) / 2 + t[i], h = aR[3 * i] * (b[3] - b[0]) / 2 + aR[3 * i + 1] * (b[4] - b[1]) / 2 + aR[3 * i + 2] * (b[5] - b[2]) / 2; if (c - h > a[3 + i] - tol || c + h < a[i] + tol) return true; } return false; };
  const st = [0, 0]; while (st.length) { const j = st.pop(), i = st.pop(); if (apart(A.box[i], B.box[j])) continue; const p = A.kid[i], q = B.kid[j];
    if (p[2] && q[2]) { for (let y = q[0]; y < q[1]; y++) { const s = 9 * B.ord[y]; if (!turn(R, FB, s / 3)) continue; for (let c = 0; c < 9; c += 3) { const X = B.V[s + c], Y = B.V[s + c + 1], Z = B.V[s + c + 2]; tb[c] = R[0] * X + R[1] * Y + R[2] * Z + t[0]; tb[c + 1] = R[3] * X + R[4] * Y + R[5] * Z + t[1]; tb[c + 2] = R[6] * X + R[7] * Y + R[8] * Z + t[2]; } for (let x = p[0]; x < p[1]; x++) { const r = 9 * A.ord[x]; if (cross(A.V, r, FA, r / 3, tb, Nb, tol)) return true; } } continue; }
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
// Where the sides of two parts lie in one plane, one can stand deep in the other without any two triangles crossing. So spots a little under the skin of each are looked for inside the other.
// R and t take B's points into A's axes, as in meets(). by: how far under the skin, more than the meshes are off where a pin sits in a hole of its size
export function sunk(A, B, R, t, by = 0.12) {
  if (!A.n || !B.n) return false; const inv = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]], back = [0, 1, 2].map(i => -(inv[3 * i] * t[0] + inv[3 * i + 1] * t[1] + inv[3 * i + 2] * t[2]));
  // Where no triangle of the other part is near a whole group of spots, they are all inside it or all outside: one of them is asked for the group
  const look = (P, Q, M, s) => { const F = facing(P), V = P.V, b = Q.box[0], aM = M.map(v => Math.abs(v)), c = [0, 0, 0], h = [0, 0, 0], g = by + 1e-4;
    const spots = (i, sure) => { const o = 9 * i, f = 3 * i; if (F[f] === 0 && F[f + 1] === 0 && F[f + 2] === 0) return false;
      for (let c = -1; c < 3; c++) { const w = [0, 1, 2].map(k => c < 0 ? 1 / 3 : k === c ? 0.8 : 0.1), x = w[0] * V[o] + w[1] * V[o + 3] + w[2] * V[o + 6] - by * F[f], y = w[0] * V[o + 1] + w[1] * V[o + 4] + w[2] * V[o + 7] - by * F[f + 1], z = w[0] * V[o + 2] + w[1] * V[o + 5] + w[2] * V[o + 8] - by * F[f + 2];
        const q = [M[0] * x + M[1] * y + M[2] * z + s[0], M[3] * x + M[4] * y + M[5] * z + s[1], M[6] * x + M[7] * y + M[8] * z + s[2]]; if (q[0] > b[0] && q[1] > b[1] && q[2] > b[2] && q[0] < b[3] && q[1] < b[4] && q[2] < b[5] && (sure || within(Q, q)) && within(P, [x, y, z])) return true; } return false; };
    const all = (i, sure) => { const k = P.kid[i]; if (!k[2]) return all(k[0], sure) || all(k[1], sure); for (let x = k[0]; x < k[1]; x++) if (spots(P.ord[x], sure)) return true; return false; };
    const go = (i, near) => { const p = P.box[i], m = [0, 1, 2].map(k => (p[k] + p[3 + k]) / 2), e = [0, 1, 2].map(k => (p[3 + k] - p[k]) / 2 + g); let big = 0;
      for (let k = 0; k < 3; k++) { c[k] = M[3 * k] * m[0] + M[3 * k + 1] * m[1] + M[3 * k + 2] * m[2] + s[k]; h[k] = aM[3 * k] * e[0] + aM[3 * k + 1] * e[1] + aM[3 * k + 2] * e[2] + 1e-4; big += 2 * h[k]; }
      const L = [], st = near.slice(); while (st.length) { const j = st.pop(), q = Q.box[j]; if (c[0] - h[0] > q[3] || c[0] + h[0] < q[0] || c[1] - h[1] > q[4] || c[1] + h[1] < q[1] || c[2] - h[2] > q[5] || c[2] + h[2] < q[2]) continue; const k = Q.kid[j]; if (k[2] || size(q) < big) L.push(j); else st.push(k[0], k[1]); }
      if (!L.length) { /* none of its triangles near */ const o = [c[0], c[1], c[2]]; return o.every((v, k) => v > b[k] && v < b[3 + k]) && within(Q, o) && all(i, true); } const k = P.kid[i]; return k[2] ? all(i, false) : go(k[0], L) || go(k[1], L); };
    return go(0, [0]); };
  return look(A, B, inv, back) || look(B, A, R, t);
}
const size = b => (b[3] - b[0]) + (b[4] - b[1]) + (b[5] - b[2]);
const da = new Float64Array(3), db = new Float64Array(3);
// two triangles cross when each reaches more than tol to both sides of the other's plane, and their stretches along the common line overlap by more than tol
// A from place o in a long list, with its direction from place q; B one triangle with direction N
function cross(A, o, F, q, B, N, tol) {
  const n0 = F[q], n1 = F[q + 1], n2 = F[q + 2]; if (n0 === 0 && n1 === 0 && n2 === 0) return false; let p = false, m = false; const a0 = A[o], a1 = A[o + 1], a2 = A[o + 2];
  for (let i = 0; i < 3; i++) { const d = db[i] = n0 * (B[3 * i] - a0) + n1 * (B[3 * i + 1] - a1) + n2 * (B[3 * i + 2] - a2); if (d > tol) p = true; if (d < -tol) m = true; } if (!p || !m) return false;
  p = m = false; for (let i = 0; i < 3; i++) { const k = o + 3 * i, d = da[i] = N[0] * (A[k] - B[0]) + N[1] * (A[k + 1] - B[1]) + N[2] * (A[k + 2] - B[2]); if (d > tol) p = true; if (d < -tol) m = true; } if (!p || !m) return false;
  const dx = N[1] * n2 - N[2] * n1, dy = N[2] * n0 - N[0] * n2, dz = N[0] * n1 - N[1] * n0, l = Math.hypot(dx, dy, dz); if (l < 1e-6) return false; const u = span(A, o, da, dx / l, dy / l, dz / l), u0 = u[0], u1 = u[1], v = span(B, 0, db, dx / l, dy / l, dz / l), hi = Math.min(u1, v[1]), lo = Math.max(u0, v[0]); if (!(hi - lo > tol)) return false; if (tol < 0.05) return true;
  // a long line of crossing can still be a shallow one, such as the edge of a bore on a ring of the same size, whose facets stand a little turned: there, one of the two has to end right behind the line
  const c = (lo + hi) / 2; return reach(A, o, da, dx / l, dy / l, dz / l, c) > SKIN && reach(B, 0, db, dx / l, dy / l, dz / l, c) > SKIN;
}
const SKIN = 0.05; // what the facets of two round faces may be off together
// cut square to the line at c: how far the triangle goes on past the other's plane, on the side where that is less
function reach(T, o, d, x, y, z, c) { let a = 0, b = 0; const f = i => x * T[o + 3 * i] + y * T[o + 3 * i + 1] + z * T[o + 3 * i + 2] - c; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, p = f(i), q = f(j); if ((p > 0) === (q > 0)) continue; const v = d[i] + (d[j] - d[i]) * p / (p - q); if (v > a) a = v; if (-v > b) b = -v; } return Math.min(a, b); }
const SP = [0, 0];
function span(T, o, d, x, y, z) { let lo = Infinity, hi = -Infinity; const f = i => x * T[o + 3 * i] + y * T[o + 3 * i + 1] + z * T[o + 3 * i + 2]; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if ((d[i] > 0) === (d[j] > 0) && d[i] !== 0) continue; const s = d[i] === d[j] ? 0 : d[i] / (d[i] - d[j]), v = f(i) + (f(j) - f(i)) * Math.max(0, Math.min(1, s)); if (v < lo) lo = v; if (v > hi) hi = v; } SP[0] = lo; SP[1] = hi; return SP; }

// The same while B is pushed along d, a direction in A's axes, from a to b: how far it gets before it runs into A, or null when the way is clear. One walk through both trees for the whole way,
// instead of one for every step. any: the first crossing that turns up will do, wherever it is. seen: remembers the two triangles that met, because the next way out is most often barred by the same two
export function sweep(A, B, R, t, d, a, b, tol, any, seen) {
  if (!A.n || !B.n || b < a) return null; const aR = R.map(v => Math.abs(v) + 1e-9), e = [0, 1, 2].map(j => R[j] * d[0] + R[3 + j] * d[1] + R[6 + j] * d[2]), FA = facing(A), FB = facing(B), Tb = new Float64Array(9); let best = null;
  const bring = y => { const s = 9 * y; if (!turn(R, FB, s / 3)) return false; for (let c = 0; c < 9; c += 3) { const X = B.V[s + c], Y = B.V[s + c + 1], Z = B.V[s + c + 2]; Tb[c] = R[0] * X + R[1] * Y + R[2] * Z + t[0]; Tb[c + 1] = R[3] * X + R[4] * Y + R[5] * Z + t[1]; Tb[c + 2] = R[6] * X + R[7] * Y + R[8] * Z + t[2]; } return true; }, V = A.V;
  const pair = (x, y) => { // two triangles: the stretch of the way on which each reaches through the other's plane, then a look at a few places on it
    const r = 9 * x, f3 = 3 * x; let lo = a, hi = b;
    for (let k = 0; k < 3; k++) { const a0 = Math.min(V[r + k], V[r + 3 + k], V[r + 6 + k]), a1 = Math.max(V[r + k], V[r + 3 + k], V[r + 6 + k]), b0 = Math.min(Tb[k], Tb[3 + k], Tb[6 + k]), b1 = Math.max(Tb[k], Tb[3 + k], Tb[6 + k]), v = d[k]; if (Math.abs(v) < 1e-12) { if (b1 < a0 || b0 > a1) return false; continue; } const p = (a0 - b1) / v, q = (a1 - b0) / v; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); if (hi < lo) return false; }
    const w = [lo, hi];
    // da(s) = how far A's corners are above B's plane, which moves along; db(s) = B's corners above A's plane
    if (!through(FA, f3, Tb, 0, V, r, FA[f3] * d[0] + FA[f3 + 1] * d[1] + FA[f3 + 2] * d[2], tol, w) || !through(Nb, 0, V, r, Tb, 0, -(Nb[0] * d[0] + Nb[1] * d[1] + Nb[2] * d[2]), tol, w)) return false;
    const n = w[1] - w[0] < 1e-6 ? 1 : 7; for (let q = 0; q < n; q++) { const f = n === 1 ? 0.5 : 0.002 + 0.996 * q / (n - 1), g = w[0] + (w[1] - w[0]) * f; if (best != null && g >= best) break; Tm[0] = Tb[0] + g * d[0]; Tm[1] = Tb[1] + g * d[1]; Tm[2] = Tb[2] + g * d[2]; Tm[3] = Tb[3] + g * d[0]; Tm[4] = Tb[4] + g * d[1]; Tm[5] = Tb[5] + g * d[2]; Tm[6] = Tb[6] + g * d[0]; Tm[7] = Tb[7] + g * d[1]; Tm[8] = Tb[8] + g * d[2]; if (cross(V, r, FA, f3, Tm, Nb, tol)) { let l = q ? w[0] + (w[1] - w[0]) * (0.002 + 0.996 * (q - 1) / (n - 1)) : g, h = g; if (!any && q) for (let k = 0; k < 6; k++) { const m = (l + h) / 2; for (let c = 0; c < 9; c++) Tm[c] = Tb[c] + m * d[c % 3]; if (cross(V, r, FA, f3, Tm, Nb, tol)) h = m; else l = m; } best = h; if (seen) { seen.x = x; seen.y = y; } return true; } } return false;
  };
  if (seen?.x != null && bring(seen.y) && pair(seen.x, seen.y) && any) return best;
  const st = [0, 0]; while (st.length) { const j = st.pop(), i = st.pop(), p = A.box[i], q = B.box[j]; let lo = a, hi = best == null ? b : Math.min(b, best), out = false;
    const cx = (q[0] + q[3]) / 2, cy = (q[1] + q[4]) / 2, cz = (q[2] + q[5]) / 2, hx = (q[3] - q[0]) / 2, hy = (q[4] - q[1]) / 2, hz = (q[5] - q[2]) / 2, ux = R[0] * cx + R[1] * cy + R[2] * cz + t[0], uy = R[3] * cx + R[4] * cy + R[5] * cz + t[1], uz = R[6] * cx + R[7] * cy + R[8] * cz + t[2], px = (p[0] + p[3]) / 2, py = (p[1] + p[4]) / 2, pz = (p[2] + p[5]) / 2, gx = (p[3] - p[0]) / 2, gy = (p[4] - p[1]) / 2, gz = (p[5] - p[2]) / 2, wx = px - ux, wy = py - uy, wz = pz - uz;
    for (let k = 0; k < 6; k++) { let c, h, v; if (k < 3) { c = k === 0 ? wx : k === 1 ? wy : wz; h = (k === 0 ? gx : k === 1 ? gy : gz) + aR[3 * k] * hx + aR[3 * k + 1] * hy + aR[3 * k + 2] * hz; v = d[k]; } else { const m = k - 3; c = R[m] * wx + R[3 + m] * wy + R[6 + m] * wz; h = (m === 0 ? hx : m === 1 ? hy : hz) + aR[m] * gx + aR[3 + m] * gy + aR[6 + m] * gz; v = e[m]; } h -= tol; if (h < 0) { out = true; break; } if (Math.abs(v) < 1e-12) { if (Math.abs(c) > h) { out = true; break; } continue; } const f = (c - h) / v, g = (c + h) / v; if (f < g) { if (f > lo) lo = f; if (g < hi) hi = g; } else { if (g > lo) lo = g; if (f < hi) hi = f; } if (hi < lo) { out = true; break; } }
    if (out) continue; const P = A.kid[i], O = B.kid[j]; if (P[2] && O[2]) { for (let y = O[0]; y < O[1]; y++) { const k = B.ord[y]; if (bring(k)) for (let x = P[0]; x < P[1]; x++) if (pair(A.ord[x], k) && any) return best; } continue; }
    if (O[2] || (!P[2] && size(p) > size(q))) st.push(P[0], j, P[1], j); else st.push(i, O[0], i, O[1]); } return best;
}
const Tm = new Float64Array(9);
// shrinks w to the places s where the corners of X, moved by s·v against the plane through Y with direction n, stand more than tol on both sides of it
function through(n, q, X, o, Y, p0, v, tol, w) { const n0 = n[q], n1 = n[q + 1], n2 = n[q + 2], y0 = Y[p0], y1 = Y[p0 + 1], y2 = Y[p0 + 2]; let mx = -Infinity, mn = Infinity; for (let i = o; i < o + 9; i += 3) { const h = n0 * (X[i] - y0) + n1 * (X[i + 1] - y1) + n2 * (X[i + 2] - y2); if (h > mx) mx = h; if (h < mn) mn = h; } if (mx - mn <= 2 * tol) return false; if (Math.abs(v) < 1e-12) return mx > tol && mn < -tol; const e = (tol - mx) / v, f = (-tol - mn) / v, lo = Math.min(e, f), hi = Math.max(e, f); if (lo > w[0]) w[0] = lo; if (hi < w[1]) w[1] = hi; return w[1] >= w[0]; }

// How far two parts are from one another, by their meshes: { d, p, q } in A's axes, or null when it is more than max. till: the time to stop at; what was found by then has open set, and the true gap can only be smaller.
// Shapes that run through each other have to be found with meets first
export function nearest(A, B, R, t, max = Infinity, till = Infinity) {
  if (!A.n || !B.n) return null; const aR = R.map(Math.abs), tb = new Float64Array(9), ta = new Float64Array(9); let best = max * max, hit = null, open = false, n = 0;
  const far = (a, b) => { let s = 0; for (let i = 0; i < 3; i++) { const c = R[3 * i] * (b[0] + b[3]) / 2 + R[3 * i + 1] * (b[1] + b[4]) / 2 + R[3 * i + 2] * (b[2] + b[5]) / 2 + t[i], h = aR[3 * i] * (b[3] - b[0]) / 2 + aR[3 * i + 1] * (b[4] - b[1]) / 2 + aR[3 * i + 2] * (b[5] - b[2]) / 2, g = Math.max(c - h - a[3 + i], a[i] - c - h, 0); s += g * g; } return s; };
  const st = [[0, 0, far(A.box[0], B.box[0])]]; while (st.length) {
    const [i, j, f] = st.pop(); if (f >= best) continue; if (++n % 64 === 0 && performance.now() > till) { open = true; break; } const a = A.kid[i], b = B.kid[j];
    if (a[2] && b[2]) { for (let y = b[0]; y < b[1]; y++) { const s = 9 * B.ord[y]; for (let c = 0; c < 9; c += 3) { const X = B.V[s + c], Y = B.V[s + c + 1], Z = B.V[s + c + 2]; for (let k = 0; k < 3; k++) tb[c + k] = R[3 * k] * X + R[3 * k + 1] * Y + R[3 * k + 2] * Z + t[k]; }
      for (let x = a[0]; x < a[1]; x++) { const r = 9 * A.ord[x]; let g = 0; for (let k = 0; k < 3; k++) { const u = Math.max(Math.min(tb[k], tb[3 + k], tb[6 + k]) - Math.max(A.V[r + k], A.V[r + 3 + k], A.V[r + 6 + k]), Math.min(A.V[r + k], A.V[r + 3 + k], A.V[r + 6 + k]) - Math.max(tb[k], tb[3 + k], tb[6 + k]), 0); g += u * u; } if (g >= best) continue; for (let k = 0; k < 9; k++) ta[k] = A.V[r + k]; const w = between(ta, tb, best); if (w) { best = w.s; hit = w; } } } continue; }
    const K = b[2] || (!a[2] && size(A.box[i]) > size(B.box[j])) ? [[a[0], j], [a[1], j]] : [[i, b[0]], [i, b[1]]]; for (const k of K) k.push(far(A.box[k[0]], B.box[k[1]])); if (K[0][2] < K[1][2]) K.reverse(); st.push(...K); // the nearer one is looked at first
  } return hit ? { d: Math.sqrt(best), p: hit.p, q: hit.q, open } : open ? { d: max, open } : null;
}
// the shortest way between two triangles that do not cross: from a corner to the other one, or from side to side
function between(a, b, best) {
  let r = null; const put = (p, q) => { const s = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (s < best) { best = s; r = { s, p, q }; } }, c = (T, i) => [T[3 * i], T[3 * i + 1], T[3 * i + 2]], P = [c(a, 0), c(a, 1), c(a, 2)], Q = [c(b, 0), c(b, 1), c(b, 2)];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], less = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], go = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k], clip = v => Math.max(0, Math.min(1, v));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const p = P[i], q = Q[j], u = less(P[(i + 1) % 3], p), v = less(Q[(j + 1) % 3], q), w = less(p, q), A = dot(u, u), E = dot(v, v), F = dot(v, w), C = dot(u, w), B = dot(u, v), D = A * E - B * B; let k = D > 1e-12 * A * E ? clip((B * F - C * E) / D) : 0, m = E > 1e-18 ? (B * k + F) / E : 0; if (m < 0) { m = 0; k = A > 1e-18 ? clip(-C / A) : 0; } else if (m > 1) { m = 1; k = A > 1e-18 ? clip((B - C) / A) : 0; } put(go(p, u, k), go(q, v, m)); }
  const onto = (S, T, turned) => { const u = less(T[1], T[0]), v = less(T[2], T[0]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = dot(n, n); if (l < 1e-18) return; const uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), D = uu * vv - uv * uv; for (const p of S) { const w = less(p, T[0]), wu = dot(w, u), wv = dot(w, v), x = (vv * wu - uv * wv) / D, y = (uu * wv - uv * wu) / D; if (x < 0 || y < 0 || x + y > 1) continue; const q = go(p, n, -dot(w, n) / l); turned ? put(q, p) : put(p, q); } }; onto(P, Q, false); onto(Q, P, true); return r;
}

// Points well inside a part, at least deep from its skin all round, spread over the whole of it. Two round parts of fine facets can pass through one another without two facets that cross by more than the
// tolerance; a point like these can not: where it comes onto the skin of the other part, the two are truly inside each other
const ahead = (T, p, d, lo, hi, all) => { // where the line p + s·d meets the skin between lo and hi: the first place, or all of them
  if (!T.n) return all ? [] : null; const st = [0], V = T.V, out = []; let best = hi, hit = null;
  while (st.length) { const i = st.pop(), b = T.box[i]; let u = lo, v = best; for (let k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-12) { if (p[k] < b[k] - 1e-6 || p[k] > b[3 + k] + 1e-6) { u = Infinity; break; } continue; } const f = (b[k] - 1e-6 - p[k]) / d[k], g = (b[3 + k] + 1e-6 - p[k]) / d[k]; if (f < g) { if (f > u) u = f; if (g < v) v = g; } else { if (g > u) u = g; if (f < v) v = f; } } if (u > v) continue;
    const q = T.kid[i]; if (!q[2]) { st.push(q[0], q[1]); continue; }
    for (let x = q[0]; x < q[1]; x++) { const o = 9 * T.ord[x], ax = V[o], ay = V[o + 1], az = V[o + 2], e0 = V[o + 3] - ax, e1 = V[o + 4] - ay, e2 = V[o + 5] - az, f0 = V[o + 6] - ax, f1 = V[o + 7] - ay, f2 = V[o + 8] - az, h0 = d[1] * f2 - d[2] * f1, h1 = d[2] * f0 - d[0] * f2, h2 = d[0] * f1 - d[1] * f0, a = e0 * h0 + e1 * h1 + e2 * h2; if (Math.abs(a) < 1e-14) continue;
      const s0 = p[0] - ax, s1 = p[1] - ay, s2 = p[2] - az, y = (s0 * h0 + s1 * h1 + s2 * h2) / a; if (y < -1e-9 || y > 1 + 1e-9) continue; const w0 = s1 * e2 - s2 * e1, w1 = s2 * e0 - s0 * e2, w2 = s0 * e1 - s1 * e0, z = (d[0] * w0 + d[1] * w1 + d[2] * w2) / a; if (z < -1e-9 || y + z > 1 + 1e-9) continue; const r = (f0 * w0 + f1 * w1 + f2 * w2) / a; if (r < lo || r > best) continue; if (all) out.push(r); else { best = r; hit = r; } } }
  return all ? out : hit; };
export function cores(T, deep = 0.17) {
  if (T.core) return T.core; const V = T.V, F = facing(T), P = [], A = new Float64Array(T.n), HOW = 240; let sum = 0; for (let i = 0; i < T.n; i++) { const o = 9 * i, x = V[o + 3] - V[o], y = V[o + 4] - V[o + 1], z = V[o + 5] - V[o + 2], u = V[o + 6] - V[o], v = V[o + 7] - V[o + 1], w = V[o + 8] - V[o + 2]; sum += A[i] = Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) / 2; }
  let due = 0, q = 0; const far = T.n ? size(T.box[0]) : 0; for (let k = 0; k < T.n; k++) { const i = T.ord[k], o = 9 * i; due += A[i] / sum * HOW; while (due >= 0.5) { due -= 1; q++; let u = (q * 0.7548776662) % 1, v = (q * 0.5698402910) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } const n = [F[3 * i], F[3 * i + 1], F[3 * i + 2]], c = [0, 1, 2].map(j => V[o + j] + u * (V[o + 3 + j] - V[o + j]) + v * (V[o + 6 + j] - V[o + j])), s = ahead(T, c, n.map(x => -x), 1e-3, far); if (s == null || s < 2 * deep) continue;
      const m = c.map((x, j) => x - n[j] * s / 2), a = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], e = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], l = Math.hypot(...e), g = e.map(x => x / l), h = [n[1] * g[2] - n[2] * g[1], n[2] * g[0] - n[0] * g[2], n[0] * g[1] - n[1] * g[0]]; let ok = within(T, m); for (let j = 0; ok && j < 8; j++) { const c = Math.cos(j * Math.PI / 4), s = Math.sin(j * Math.PI / 4); ok = ahead(T, m, g.map((x, r) => x * c + h[r] * s), 0, deep) == null; } if (ok) P.push(m); } }
  return T.core = P;
}
// B is pushed along d (in A's axes) from a to b: where the first of these points comes into the other part, or null
export function deepIn(A, B, R, t, d, a, b) {
  if (!A.n || !B.n || b < a) return null; let best = null; const go = (T, p, d) => { const hi = best == null ? b : Math.min(b, best); if (hi < a) return; const at = p.map((x, k) => x + d[k] * a); if (within(T, at)) { const S = ahead(T, p, d, a, hi, true).sort((x, y) => x - y).filter((x, i, L) => !i || x - L[i - 1] > 1e-5); if (S.length > 1) best = S[1]; return; } const s = ahead(T, p, d, a, hi); if (s != null) best = s; };
  for (const p of cores(B)) go(A, [R[0] * p[0] + R[1] * p[1] + R[2] * p[2] + t[0], R[3] * p[0] + R[4] * p[1] + R[5] * p[2] + t[1], R[6] * p[0] + R[7] * p[1] + R[8] * p[2] + t[2]], d);
  const back = [0, 1, 2].map(j => -(R[j] * d[0] + R[3 + j] * d[1] + R[6 + j] * d[2])); for (const p of cores(A)) { const v = [p[0] - t[0], p[1] - t[1], p[2] - t[2]]; go(B, [0, 1, 2].map(j => R[j] * v[0] + R[3 + j] * v[1] + R[6 + j] * v[2]), back); } return best;
}
