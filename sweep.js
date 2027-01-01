// Which parts run into each other while the machine moves, and where on the way.
// The machine is put in many places, one after the other, and what moves as one is found from them. Boxes come first, then skins, and only for parts that move against each other. Between two places a part cannot
// come further than its box allows, so what stays clear is left alone; where two come near each other, places in between are looked at, twice as close together each time.
// A place is a number x: 0 the first one, 1 the next; 1.5 lies half way between the second and the third. The bodies between two places are found by a smooth curve through the four places around, which is right to
// some thousandths of a millimetre for a machine that runs smoothly. Where it does not, it is moved there.
import { meets, tree, within } from './collide.js';
// How deep a crossing has to be before it counts, in mm. Skins are made of triangles that lie up to 0.04 mm beside the true face, so from TOL on it is sure. Between FINE and TOL it may also be two faces that only touch:
// such a pair is kept, and the exact solids have to say
export const TOL = 0.12, FINE = 0.03;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TOUCH = 0.02;
// ---------- poses: 12 numbers, a turn by rows and a place ----------
export const flat = q => Float64Array.of(...q.R, ...q.t);
const mul = (A, B) => { const o = new Float64Array(12); for (let i = 0; i < 3; i++) { const a = A[3 * i], b = A[3 * i + 1], c = A[3 * i + 2]; for (let j = 0; j < 3; j++) o[3 * i + j] = a * B[j] + b * B[3 + j] + c * B[6 + j]; o[9 + i] = a * B[9] + b * B[10] + c * B[11] + A[9 + i]; } return o; };
const inv = A => { const o = new Float64Array(12); for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) o[3 * i + j] = A[3 * j + i]; o[9 + i] = -(A[i] * A[9] + A[3 + i] * A[10] + A[6 + i] * A[11]); } return o; };
const put = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[9], M[3] * p[0] + M[4] * p[1] + M[5] * p[2] + M[10], M[6] * p[0] + M[7] * p[1] + M[8] * p[2] + M[11]];
// the turn from A to B as a vector in the axes of A, and back
const logOf = (A, B) => { const D = (i, j) => A[i] * B[j] + A[3 + i] * B[3 + j] + A[6 + i] * B[6 + j], w = [(D(2, 1) - D(1, 2)) / 2, (D(0, 2) - D(2, 0)) / 2, (D(1, 0) - D(0, 1)) / 2], s = Math.hypot(...w), c = (D(0, 0) + D(1, 1) + D(2, 2) - 1) / 2, k = s < 1e-12 ? 1 : Math.atan2(s, c) / s; return [w[0] * k, w[1] * k, w[2] * k]; };
const expOf = (A, w) => { const a = Math.hypot(...w); if (a < 1e-14) return A.slice(0, 9); const [x, y, z] = w.map(v => v / a), c = Math.cos(a), s = Math.sin(a), t = 1 - c, E = [c + t * x * x, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, c + t * y * y, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, c + t * z * z], o = new Float64Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[3 * i + j] = A[3 * i] * E[j] + A[3 * i + 1] * E[3 + j] + A[3 * i + 2] * E[6 + j]; return o; };
// ---------- a spring that is squeezed: its skin made shorter along one of its axes ----------
export function squeezed(T, ax, o, k) { const V = T.V.slice(); for (let i = ax; i < V.length; i += 3) V[i] = o + (V[i] - o) * k; return { ...T, V, box: T.box.map(b => { const q = b.slice(); q[ax] = o + (b[ax] - o) * k; q[3 + ax] = o + (b[3 + ax] - o) * k; return q; }), nrm: null, spots: null, pts: null, short: null, core: null, tube: null, hull: null }; }
// a closed cylinder that holds all of a body, along one of its axes
function can(b, c) { const { ax } = b.str, [u, w] = [0, 1, 2].filter(k => k !== ax), V = b.T.V, N = 40; let r = 0; for (let i = 0; i < V.length; i += 3) r = Math.max(r, Math.hypot(V[i + u] - c[u], V[i + w] - c[w])); r = (r + 0.02) / Math.cos(Math.PI / N); const P = [], at = (k, z) => { const p = [0, 0, 0], a = 2 * Math.PI * k / N; p[u] = c[u] + r * Math.cos(a); p[w] = c[w] + r * Math.sin(a); p[ax] = z; return p; }, z0 = b.box[0][ax], z1 = b.box[1][ax], mid = z => { const p = c.slice(); p[ax] = z; return p; }; for (let k = 0; k < N; k++) P.push(...at(k, z0), ...at(k + 1, z0), ...at(k + 1, z1), ...at(k, z0), ...at(k + 1, z1), ...at(k, z1), ...mid(z1), ...at(k, z1), ...at(k + 1, z1), ...mid(z0), ...at(k + 1, z0), ...at(k, z0)); if (ax === 1) for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) [P[i + 3 + k], P[i + 6 + k]] = [P[i + 6 + k], P[i + 3 + k]]; return tree(Float32Array.from(P), null); }
// ---------- two skins ----------
// does any part of B come nearer to A than m? Boxes only, so it says yes a little too often and never no by mistake
export function near(A, B, M, m) {
  if (!A.n || !B.n) return false; const a = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => Math.abs(M[i]) + 1e-9), apart = (p, b) => { for (let i = 0; i < 3; i++) { const c = M[3 * i] * (b[0] + b[3]) / 2 + M[3 * i + 1] * (b[1] + b[4]) / 2 + M[3 * i + 2] * (b[2] + b[5]) / 2 + M[9 + i], h = a[3 * i] * (b[3] - b[0]) / 2 + a[3 * i + 1] * (b[4] - b[1]) / 2 + a[3 * i + 2] * (b[5] - b[2]) / 2; if (c - h > p[3 + i] + m || c + h < p[i] - m) return true; } return false; }, size = b => b[3] - b[0] + b[4] - b[1] + b[5] - b[2];
  const st = [0, 0]; while (st.length) { const j = st.pop(), i = st.pop(); if (apart(A.box[i], B.box[j])) continue; const p = A.kid[i], q = B.kid[j]; if (p[2] && q[2]) return true; if (q[2] || (!p[2] && size(A.box[i]) > size(B.box[j]))) st.push(p[0], j, p[1], j); else st.push(i, q[0], i, q[1]); } return false;
}
// do two boxes overlap by more than the tolerance, seen along the axes of the first?
const overlap = (p, b, M) => { for (let i = 0; i < 3; i++) { const c = M[3 * i] * (b[0] + b[3]) / 2 + M[3 * i + 1] * (b[1] + b[4]) / 2 + M[3 * i + 2] * (b[2] + b[5]) / 2 + M[9 + i], h = Math.abs(M[3 * i]) * (b[3] - b[0]) / 2 + Math.abs(M[3 * i + 1]) * (b[4] - b[1]) / 2 + Math.abs(M[3 * i + 2]) * (b[5] - b[2]) / 2; if (c - h > p[3 + i] - FINE || c + h < p[i] + FINE) return false; } return true; };
// Spots a little under the skin. Where sides of two parts lie in one plane, one can stand in the other without any two triangles crossing; then these lie inside the other. The largest triangles are taken
function spots(T, by = TOL) {
  const S = T.spots ||= {}; if (S[by]) return S[by]; const V = T.V, A = [], out = []; for (let i = 0; i < T.n; i++) { const o = 9 * i, x = V[o + 3] - V[o], y = V[o + 4] - V[o + 1], z = V[o + 5] - V[o + 2], u = V[o + 6] - V[o], v = V[o + 7] - V[o + 1], w = V[o + 8] - V[o + 2], n = [y * w - z * v, z * u - x * w, x * v - y * u], l = Math.hypot(...n); if (l > 1e-9) A.push([l, o, n.map(q => q / l)]); } A.sort((a, b) => b[0] - a[0]);
  for (const [, o, n] of A.slice(0, T.n > 300 ? 24 : 100)) for (let c = -1; c < 3; c++) { const w = [0, 1, 2].map(k => c < 0 ? 1 / 3 : k === c ? 0.9 : 0.05), p = [0, 1, 2].map(k => w[0] * V[o + k] + w[1] * V[o + 3 + k] + w[2] * V[o + 6 + k] - by * n[k]); if (within(T, p)) out.push(p); } return S[by] = out;
}
const inBox = (b, p, e = 0) => p[0] > b[0] + e && p[1] > b[1] + e && p[2] > b[2] + e && p[0] < b[3] - e && p[1] < b[4] - e && p[2] < b[5] - e;
function dips(A, B, M, by) { for (const p of spots(B, by)) { const q = put(M, p); if (inBox(A.box[0], q) && within(A, q)) return true; } const I = inv(M); for (const p of spots(A, by)) { const q = put(I, p); if (inBox(B.box[0], q) && within(B, q)) return true; } return false; }
// M brings the points of B into the axes of A
export const touch = (A, B, M, tol) => meets(A, B, M.subarray(0, 9), M.subarray(9), tol);
export const clash = (A, B, M, tol = FINE) => touch(A, B, M, tol) || dips(A, B, M, Math.max(tol, 0.05));
// how far a point lies from a skin. less: the nearest so far that counts; once something is nearer than that the answer is 0
function off(T, p, less) {
  const V = T.V, st = [0]; let best = Infinity; const far = b => { let s = 0; for (let k = 0; k < 3; k++) { const d = Math.max(b[k] - p[k], p[k] - b[3 + k], 0); s += d * d; } return s; };
  while (st.length) { const i = st.pop(); if (far(T.box[i]) >= best) continue; const q = T.kid[i]; if (!q[2]) { const a = far(T.box[q[0]]), b = far(T.box[q[1]]); a < b ? st.push(q[1], q[0]) : st.push(q[0], q[1]); continue; }
    for (let x = q[0]; x < q[1]; x++) { const d = toTri(V, 9 * T.ord[x], p); if (d < best) { best = d; if (best <= less * less) return 0; } } }
  return Math.sqrt(best);
}
function toTri(V, o, p) { // the square of the distance from a point to a triangle
  const ax = V[o], ay = V[o + 1], az = V[o + 2], ux = V[o + 3] - ax, uy = V[o + 4] - ay, uz = V[o + 5] - az, vx = V[o + 6] - ax, vy = V[o + 7] - ay, vz = V[o + 8] - az, wx = p[0] - ax, wy = p[1] - ay, wz = p[2] - az, uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, wu = wx * ux + wy * uy + wz * uz, wv = wx * vx + wy * vy + wz * vz, D = uu * vv - uv * uv; let s, t;
  if (D > 1e-18) { s = (vv * wu - uv * wv) / D; t = (uu * wv - uv * wu) / D; if (s >= 0 && t >= 0 && s + t <= 1) { const x = wx - s * ux - t * vx, y = wy - s * uy - t * vy, z = wz - s * uz - t * vz; return x * x + y * y + z * z; } }
  const side = (bx, by, bz, ex, ey, ez) => { const l = ex * ex + ey * ey + ez * ez, k = l > 1e-18 ? clamp((bx * ex + by * ey + bz * ez) / l, 0, 1) : 0, x = bx - k * ex, y = by - k * ey, z = bz - k * ez; return x * x + y * y + z * z; };
  return Math.min(side(wx, wy, wz, ux, uy, uz), side(wx, wy, wz, vx, vy, vz), side(wx - ux, wy - uy, wz - uz, vx - ux, vy - uy, vz - uz));
}
const corners = T => { if (T.pts) return T.pts; const V = T.V, S = new Set(), L = []; for (let i = 0; i < V.length; i += 3) { const k = `${Math.round(V[i] * 1e3)},${Math.round(V[i + 1] * 1e3)},${Math.round(V[i + 2] * 1e3)}`; if (!S.has(k)) { S.add(k); L.push(V[i], V[i + 1], V[i + 2]); } } return T.pts = Float32Array.from(L); };
// About how deep two parts are in each other: how far the deepest corner of one lies under the skin of the other. Where no corner does, as with two bars that cross, how far their triangles reach through each other
export function depth(A, B, M) {
  let best = 0; const look = (P, Q, M) => { const b = P.box[0], V = corners(Q), L = []; for (let i = 0; i < V.length; i += 3) { const q = put(M, [V[i], V[i + 1], V[i + 2]]); if (inBox(b, q)) L.push(q); } for (const p of spots(Q)) { const q = put(M, p); if (inBox(b, q)) L.push(q); } const step = Math.max(1, L.length / 600); for (let s = 0; s < L.length; s += step) { const q = L[Math.floor(s)]; if (!inBox(b, q, best) || !within(P, q)) continue; const d = off(P, q, best); if (d > best) best = d; } };
  look(A, B, M); look(B, A, inv(M)); if (best > TOL) return best; let lo = 0, hi = FINE; while (hi < 1e3 && touch(A, B, M, hi)) { lo = hi; hi *= 2; } if (lo > 0) for (let k = 0; k < 4; k++) { const m = (lo + hi) / 2; touch(A, B, M, m) ? lo = m : hi = m; } return Math.max(best, lo);
}
// ---------- all the places of a machine ----------
// B: the bodies, { T: skin, box: [lo, hi], key: which shape, str: { ax, o } for a spring that follows }. M: where each stands in the first place, K: how many times as long as drawn each spring is, by body
export class Way {
  constructor(B, M, K = null) {
    this.B = B; this.N = 1; this.rough = new Set(); this.more = new Map(); this.kept = new Map(); this.K = B.map((b, i) => b.str ? [K?.[i] ?? 1] : null); this.c = B.map(b => [0, 1, 2].map(k => (b.box[0][k] + b.box[1][k]) / 2)); this.e = B.map(b => [0, 1, 2].map(k => (b.box[1][k] - b.box[0][k]) / 2)); this.size = this.e.map(e => Math.hypot(...e));
    this.of = new Int32Array(B.length).fill(-1); this.G = []; this.O = new Array(B.length); this.home = M; this.order = B.map((_, i) => i).sort((a, b) => this.size[b] - this.size[a]); // the largest speaks for its group
  }
  lead(i, M) { const p = M.slice(), c = put(M, this.c[i]); p[9] = c[0]; p[10] = c[1]; p[11] = c[2]; return p; }
  fits(P, O, i, M) { const q = mul(P, O), a = put(q, this.c[i]), b = put(M, this.c[i]); let r = 0; for (let k = 0; k < 9; k++) r = Math.max(r, Math.abs(q[k] - M[k])); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) + r * this.size[i] < 2e-3; }
  add(M, K = null) { // the next place. What has moved with its group stays in it; the others make groups of their own
    const n = this.N++, fresh = []; this.kept.clear(); this.K.forEach((q, i) => q?.push(K?.[i] ?? 1)); for (const g of this.G) { g.P.push(this.lead(g.lead, M[g.lead])); g.still &&= this.same(g.P[n], g.P[0], g.reach) && (!this.K[g.lead] || Math.abs(this.K[g.lead][n] - this.K[g.lead][0]) < 2e-4); }
    if (!this.G.length) fresh.push([null, this.order]); else { const out = this.G.map(() => []); for (const i of this.order) { const g = this.G[this.of[i]]; if (g.lead !== i && !this.fits(g.P[n], this.O[i], i, M[i])) out[this.of[i]].push(i); } out.forEach((L, g) => { if (L.length) fresh.push([this.G[g], L]); }); }
    for (const [from, L] of fresh) { const made = []; for (const i of L) { const own = !!this.B[i].str, g = own ? null : made.find(g => this.fits(g.P[n], mul(inv(g.P[0]), this.home[i]), i, M[i])); if (g) { this.O[i] = mul(inv(g.P[0]), this.home[i]); this.of[i] = g.no; g.reach = Math.max(g.reach, this.far(i)); continue; }
      const P = []; for (let k = 0; k < n; k++) P.push(this.lead(i, k && from ? mul(from.P[k], this.O[i]) : this.home[i])); P.push(this.lead(i, M[i])); const q = { no: this.G.length, lead: i, P, reach: 0, still: true }; this.O[i] = mul(inv(P[0]), this.home[i]); this.of[i] = q.no; q.reach = this.far(i); q.still = (!from || from.still) && this.same(P[n], P[0], q.reach) && (!own || Math.abs(this.K[i][n] - this.K[i][0]) < 2e-4); this.G.push(q); if (!own) made.push(q); } }
    if (n >= 4) for (const g of this.G) if (!g.still) { const k = n - 2, W = [k - 2, k - 1, k + 1, k + 2], w = [-1 / 6, 4 / 6, 4 / 6, -1 / 6], V = W.map(j => logOf(g.P[k], g.P[j])), e = [0, 1, 2].map(a => W.reduce((s, j, q) => s + w[q] * g.P[j][9 + a], 0) - g.P[k][9 + a]), r = [0, 1, 2].map(a => V.reduce((s, v, q) => s + w[q] * v[a], 0)); /* how far off the curve would have been here, had this place not been known */ if (0.14 * (Math.hypot(...e) + Math.hypot(...r) * g.reach) > 0.02) for (let j = k === 2 ? 0 : k - 1; j <= k + 1; j++) this.rough.add(j); }
  }
  far(i) { const d = put(this.O[i], this.c[i]); return Math.hypot(...d) + this.size[i]; }
  same(a, b, r) { let m = 0; for (let k = 0; k < 9; k++) m = Math.max(m, Math.abs(a[k] - b[k])); return Math.hypot(a[9] - b[9], a[10] - b[10], a[11] - b[11]) + m * r < 2e-3; }
  // four numbers that mix the places around x
  mix(x) { const k = clamp(Math.floor(x), 0, this.N - 2), a = clamp(k - 1, 0, Math.max(0, this.N - 4)), n = Math.min(4, this.N), w = []; for (let i = 0; i < n; i++) { let v = 1; for (let j = 0; j < n; j++) if (j !== i) v *= (x - a - j) / (i - j); w.push(v); } return { k, a, w }; }
  // one more place beside the way, under a name: where the machine stands now
  at(name, M, K) { (this.extra ||= new Map()).set(name, { x: name, G: null, M: M.slice(), K: new Map(), k: i => K?.[i] ?? 1, lo: null }); }
  place(x) { // where every group stands
    let q = this.kept.get(x) || this.extra?.get(x); if (q) return q; const r = Math.round(x); q = { x, G: null, M: new Array(this.B.length), K: new Map(), lo: null }; if (this.kept.size > 12) this.kept.delete(this.kept.keys().next().value); this.kept.set(x, q);
    if (Math.abs(x - r) < 1e-9) { q.G = this.G.map(g => g.P[r]); q.k = i => this.K[i][r]; return q; }
    if (this.solve && this.rough.has(Math.floor(x))) { let E = this.more.get(x); if (!E) { E = this.solve(x); if (E) { E = { M: this.G.map(g => this.lead(g.lead, E.M[g.lead])), K: E.K }; if (this.more.size > 3000) this.more.clear(); this.more.set(x, E); } } if (E) { q.G = E.M; q.k = i => E.K?.[i] ?? 1; return q; } }
    const { k, a, w } = this.mix(x); q.G = this.G.map(g => { if (g.still) return g.P[0]; const o = new Float64Array(12), v = [0, 0, 0]; for (let j = 0; j < w.length; j++) { const p = g.P[a + j], l = a + j === k ? null : logOf(g.P[k], p); for (let c = 0; c < 3; c++) { o[9 + c] += w[j] * p[9 + c]; if (l) v[c] += w[j] * l[c]; } } o.set(expOf(g.P[k], v)); return o; }); q.k = i => w.reduce((s, v, j) => s + v * this.K[i][a + j], 0); return q;
  }
  body(q, i) { return q.M[i] ||= mul(q.G[this.of[i]], this.O[i]); }
  long(q, i) { if (!this.B[i].str) return 1; let k = q.K.get(i); if (k === undefined) q.K.set(i, k = Math.round(q.k(i) * 5e3) / 5e3); return k; }
  skin(q, i) { const b = this.B[i]; if (!b.str) return b.T; const k = this.long(q, i); if (Math.abs(k - 1) < 1e-4) return b.T; const C = b.T.short ||= new Map(); let T = C.get(k); if (!T) { if (C.size > 40) C.clear(); C.set(k, T = squeezed(b.T, b.str.ax, b.str.o, k)); } return T; }
  // closer than m, by boxes. A spring is not made shorter for that: it is looked at through a glass that does it
  near(q, a, b, M, m) { if (this.B[a].str) return this.near(q, b, a, inv(M), m); const s = this.B[b].str; if (!s) return near(this.B[a].T, this.B[b].T, M, m); const k = this.long(q, b), G = M.slice(); for (let r = 0; r < 3; r++) { G[3 * r + s.ax] = M[3 * r + s.ax] * k; G[9 + r] = M[9 + r] + M[3 * r + s.ax] * s.o * (1 - k); } return near(this.B[a].T, this.B[b].T, G, m); }
  // the closed cylinder round a spring, as long as it is now
  hull(q, i) { const b = this.B[i], { ax, o } = b.str, k = this.long(q, i), T = b.T.hull ||= can(b, this.c[i]); return Math.abs(k - 1) < 1e-4 ? T : squeezed(T, ax, o, k); }
  // B in the axes of A
  rel(q, a, b) { return mul(inv(this.body(q, a)), this.body(q, b)); }
  boxes(q) { // the box of every body in the room, six numbers each. What stands still is worked out once
    if (q.lo) return q; const n = this.B.length, H = this.B0, lo = new Float64Array(3 * n), hi = new Float64Array(3 * n); for (let i = 0; i < n; i++) { if (H && typeof q.x === 'number' && this.G[this.of[i]].still) { for (let k = 3 * i; k < 3 * i + 3; k++) { lo[k] = H.lo[k]; hi[k] = H.hi[k]; } continue; } const M = this.body(q, i); let c = this.c[i], e = this.e[i]; if (this.B[i].str) { const k = this.long(q, i), { ax, o } = this.B[i].str; c = c.slice(); e = e.slice(); c[ax] = o + (c[ax] - o) * k; e[ax] *= k; } const p = put(M, c); for (let k = 0; k < 3; k++) { const h = Math.abs(M[3 * k]) * e[0] + Math.abs(M[3 * k + 1]) * e[1] + Math.abs(M[3 * k + 2]) * e[2]; lo[3 * i + k] = p[k] - h; hi[3 * i + k] = p[k] + h; } } q.lo = lo; q.hi = hi; if (!H && q.x === 0) this.B0 = { lo, hi }; return q;
  }
}
// flat boxes [from, to, from, to] in a tree. o: all of them in one row, L: where those that count begin
function nest(o, L) { const b = [Infinity, -Infinity, Infinity, -Infinity]; for (const x of L) { b[0] = Math.min(b[0], o[x]); b[1] = Math.max(b[1], o[x + 1]); b[2] = Math.min(b[2], o[x + 2]); b[3] = Math.max(b[3], o[x + 3]); } if (L.length <= 6) return { b, L }; const a = b[1] - b[0] > b[3] - b[2] ? 0 : 2, S = L.sort((x, y) => o[x + a] + o[x + a + 1] - o[y + a] - o[y + a + 1]), m = S.length >> 1; return { b, p: nest(o, S.slice(0, m)), q: nest(o, S.slice(m)) }; }
// A skin seen from an axis through a with direction d, both in its own axes: a flat box for every triangle, nearest and farthest from the axis, from and to along it. f(t): its three corners seen like that, sag: how much
// nearer its sides come than its corners
function round(T, a, d) {
  const e = Math.abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], u0 = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], l = Math.hypot(...u0), u = u0.map(q => q / l), w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], V = T.V, X = [0, 0, 0], Y = [0, 0, 0];
  const o = new Float32Array(4 * T.n); const all = [Infinity, -Infinity, Infinity, -Infinity];
    for (let t = 0; t < T.n; t++) { let r0 = Infinity, r1 = 0, z0 = Infinity, z1 = -Infinity; for (let c = 0; c < 3; c++) { const j = 9 * t + 3 * c, x = V[j] - a[0], y = V[j + 1] - a[1], z = V[j + 2] - a[2], h = x * d[0] + y * d[1] + z * d[2]; X[c] = x * u[0] + y * u[1] + z * u[2]; Y[c] = x * w[0] + y * w[1] + z * w[2]; const r = Math.hypot(X[c], Y[c]); if (r > r1) r1 = r; if (h < z0) z0 = h; if (h > z1) z1 = h; }
      let side = 0; for (let c = 0; c < 3; c++) { const n = (c + 1) % 3, ex = X[n] - X[c], ey = Y[n] - Y[c], m = ex * ex + ey * ey, k = m > 1e-18 ? clamp(-(X[c] * ex + Y[c] * ey) / m, 0, 1) : 0, r = Math.hypot(X[c] + k * ex, Y[c] + k * ey); if (r < r0) r0 = r; side += Math.sign(X[c] * ey - Y[c] * ex); } if (Math.abs(side) === 3) r0 = 0; o.set([r0, r1, z0, z1], 4 * t); all[0] = Math.min(all[0], r0); all[1] = Math.max(all[1], r1); all[2] = Math.min(all[2], z0); all[3] = Math.max(all[3], z1); } o.all = all; o.f = t => { const q = []; let m = Infinity; for (let c = 0; c < 3; c++) { const j = 9 * t + 3 * c, x = V[j] - a[0], y = V[j + 1] - a[1], z = V[j + 2] - a[2], r = Math.hypot(x * u[0] + y * u[1] + z * u[2], x * w[0] + y * w[1] + z * w[2]); m = Math.min(m, r); q.push([r, x * d[0] + y * d[1] + z * d[2]]); } q.sag = m - o[4 * t]; return q; }; return o;
}
// Two groups that only turn against each other, round an axis that stays where it is: a shaft in its bearings. Seen as distance from the axis and place along it, every triangle is a small box, and where no box of the one
// reaches into one of the other, the two can turn as far as they like
class Turn {
  // a below 0: against the room
  constructor(W, a, b) { this.W = W; this.a = a; this.b = b; this.n = 1; this.ok = true; this.ax = null; this.said = new Map(); this.boxes = new Map(); this.H0 = a < 0 ? W.G[b].P[0] : mul(inv(W.G[a].P[0]), W.G[b].P[0]); this.back = inv(this.H0); this.len = W.G[b].reach + 100; }
  gone(k) { const W = this.W, B = W.G[this.b].P[k]; return mul(this.a < 0 ? B : mul(inv(W.G[this.a].P[k]), B), this.back); } // how far the second went against the first until place k
  check() {
    const W = this.W; if (!this.ok) return false;
    if (!this.ax) for (this.m ||= 1; this.m < W.N && !this.ax; this.m++) { // the first place where it has turned far enough to see round what
      const D = this.gone(this.m), w = logOf([1, 0, 0, 0, 1, 0, 0, 0, 1], D), t = Math.hypot(...w); if (t < 0.02) continue; if (t > 3.1) return this.ok = false; const v = w.map(q => q / t), d = [D[9], D[10], D[11]], s = d[0] * v[0] + d[1] * v[1] + d[2] * v[2], e = d.map((q, i) => q - s * v[i]), c = 1 / Math.tan(t / 2), x = [v[1] * d[2] - v[2] * d[1], v[2] * d[0] - v[0] * d[2], v[0] * d[1] - v[1] * d[0]]; if (Math.abs(s) > 3e-3) return this.ok = false; this.ax = { p: e.map((q, i) => (q + c * x[i]) / 2), v }; }
    if (!this.ax) return false; const { p, v } = this.ax; for (; this.n < W.N; this.n++) { const D = this.gone(this.n); for (const q of [p, p.map((c, i) => c + this.len * v[i])]) { const r = put(D, q); if (Math.hypot(r[0] - q[0], r[1] - q[1], r[2] - q[2]) > 8e-3) return this.ok = false; } } return true;
  }
  rz(i) { let o = this.boxes.get(i); if (!o) { const W = this.W, I = inv(W.of[i] === this.a ? W.O[i] : mul(this.H0, W.O[i])), v = this.ax.v; this.boxes.set(i, o = round(W.B[i].T, put(I, this.ax.p), [0, 1, 2].map(k => I[3 * k] * v[0] + I[3 * k + 1] * v[1] + I[3 * k + 2] * v[2]))); } return o; }
  // the same two triangles as shapes of three corners and not as boxes: is there a line between them?
  cut(P, Q, t) { for (const T of [P, Q]) for (let c = 0; c < 3; c++) { const a = T[c], b = T[(c + 1) % 3], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-9) continue; const x = (b[1] - a[1]) / l, y = (a[0] - b[0]) / l, span = R => { let lo = Infinity, hi = -Infinity; for (const p of R) { const v = p[0] * x + p[1] * y, s = R.sag * x; lo = Math.min(lo, v, v - s); hi = Math.max(hi, v, v - s); } return [lo, hi]; }, A = span(P), B = span(Q); if (B[0] > A[1] - t || B[1] < A[0] + t) return true; } return false; }
  // can these two never meet? true, false, or 'near': round faces that roll on each other, such as balls in their ring, lie so close that the triangles do not tell
  free(i, j) { if (!this.check()) return false; const k = i * this.W.B.length + j; let v = this.said.get(k); if (v === undefined) this.said.set(k, v = this.apart(i, j, 0.06) || this.apart(i, j, TOL) && 'near'); return v; }
  apart(i, j, t) {
    const A = this.rz(i), B = this.rz(j), meet = (a, x, b, y) => b[y] <= a[x + 1] - t && b[y + 1] >= a[x] + t && b[y + 2] <= a[x + 3] - t && b[y + 3] >= a[x + 2] + t, pick = (a, b) => { const L = []; for (let x = 0; x < a.length; x += 4) if (meet(a, x, b.all, 0)) L.push(x); return L; }, L = pick(A, B), R = L.length ? pick(B, A) : []; if (!R.length) return true;
    const H = nest(B, R); let work = 0; for (const x of L) { const st = [H]; while (st.length) { const h = st.pop(); if (!meet(A, x, h.b, 0)) continue; if (!h.L) { st.push(h.p, h.q); continue; } for (const y of h.L) if (meet(A, x, B, y) && (++work > 1e6 || !this.cut(A.f(x / 4), B.f(y / 4), t))) return false; } } return true;
  }
}
// Two groups that only slide against each other along one line, a piston in its bore or a valve in its guide. Seen along that line every triangle is a flat shape and a stretch of it, and the one that slides is as long as
// its way. Asked when all places are there
class Slide {
  constructor(W, a, b) {
    this.W = W; this.a = a; this.b = b; this.said = new Map(); this.boxes = new Map(); this.H0 = mul(inv(W.G[a].P[0]), W.G[b].P[0]); this.ok = false; const back = inv(this.H0), T = [], len = W.G[b].reach + 100; let d = null, m = 0;
    for (let k = 0; k < W.N; k++) { const D = mul(mul(inv(W.G[a].P[k]), W.G[b].P[k]), back); let r = 0; for (let i = 0; i < 9; i++) r = Math.max(r, Math.abs(D[i] - (i % 4 ? 0 : 1))); const t = put(D, [this.H0[9], this.H0[10], this.H0[11]]).map((v, i) => v - this.H0[9 + i]), l = Math.hypot(...t); if (r * len > 8e-3) return; T.push(t); if (l > m) { m = l; d = t; } } if (!d || m < 0.02) return; d = d.map(v => v / m); this.lo = 0; this.hi = 0; for (const t of T) { const s = t[0] * d[0] + t[1] * d[1] + t[2] * d[2]; if (Math.hypot(t[0] - s * d[0], t[1] - s * d[1], t[2] - s * d[2]) > 8e-3) return; this.lo = Math.min(this.lo, s); this.hi = Math.max(this.hi, s); }
    const e = 0.02 * (this.hi - this.lo) + 0.02; this.lo -= e; this.hi += e; this.d = d; const q = Math.abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], u = [d[1] * q[2] - d[2] * q[1], d[2] * q[0] - d[0] * q[2], d[0] * q[1] - d[1] * q[0]], l = Math.hypot(...u); this.u = u.map(v => v / l); this.w = [d[1] * this.u[2] - d[2] * this.u[1], d[2] * this.u[0] - d[0] * this.u[2], d[0] * this.u[1] - d[1] * this.u[0]]; this.ok = true;
  }
  flat(i) { // one body seen along the line: a flat box for every triangle, from and to along the line beside it
    let o = this.boxes.get(i); if (o) return o; const W = this.W, on = W.of[i] === this.b, M = on ? mul(this.H0, W.O[i]) : W.O[i], V = W.B[i].T.V, n = W.B[i].T.n, { u, w, d } = this, row = e => [e[0] * M[0] + e[1] * M[3] + e[2] * M[6], e[0] * M[1] + e[1] * M[4] + e[2] * M[7], e[0] * M[2] + e[1] * M[5] + e[2] * M[8], e[0] * M[9] + e[1] * M[10] + e[2] * M[11]], R = [row(u), row(w), row(d)], P = new Float32Array(9 * n); for (let j = 0; j < 9 * n; j += 3) for (let c = 0; c < 3; c++) P[j + c] = R[c][0] * V[j] + R[c][1] * V[j + 1] + R[c][2] * V[j + 2] + R[c][3];
    o = new Float32Array(4 * n); o.z = new Float32Array(2 * n); const all = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; for (let t = 0; t < n; t++) { const j = 9 * t, f = c => [Math.min(P[j + c], P[j + 3 + c], P[j + 6 + c]), Math.max(P[j + c], P[j + 3 + c], P[j + 6 + c])], q = [...f(0), ...f(1), ...f(2)]; if (on) { q[4] += this.lo; q[5] += this.hi; } o.set(q.slice(0, 4), 4 * t); o.z[2 * t] = q[4]; o.z[2 * t + 1] = q[5]; for (let c = 0; c < 6; c += 2) { all[c] = Math.min(all[c], q[c]); all[c + 1] = Math.max(all[c + 1], q[c + 1]); } } o.all = all; o.f = t => { const q = [0, 3, 6].map(c => [P[9 * t + c], P[9 * t + c + 1]]); q.sag = 0; return q; }; this.boxes.set(i, o); return o;
  }
  free(i, j) {
    if (!this.ok) return false; const k = i * this.W.B.length + j; let v = this.said.get(k); if (v !== undefined) return v; const A = this.flat(i), B = this.flat(j), t = 0.06, meet = (a, x, b, y) => b[y] <= a[x + 1] - t && b[y + 1] >= a[x] + t && b[y + 2] <= a[x + 3] - t && b[y + 3] >= a[x + 2] + t, along = (p0, p1, q0, q1) => q0 <= p1 - FINE && q1 >= p0 + FINE, pick = (a, b) => { const L = []; for (let x = 0; x < a.length; x += 4) if (meet(a, x, b.all, 0) && along(a.z[x / 2], a.z[x / 2 + 1], b.all[4], b.all[5])) L.push(x); return L; };
    const L = pick(A, B), R = pick(B, A), H = R.length && nest(B, R); let work = 0; v = true; for (const x of R.length ? L : []) { const st = [H]; while (v && st.length) { const h = st.pop(); if (!meet(A, x, h.b, 0)) continue; if (!h.L) { st.push(h.p, h.q); continue; } for (const y of h.L) if (meet(A, x, B, y) && along(A.z[x / 2], A.z[x / 2 + 1], B.z[y / 2], B.z[y / 2 + 1]) && (++work > 1e6 || !Turn.prototype.cut(A.f(x / 4), B.f(y / 4), t))) { v = false; break; } } if (!v) break; } this.said.set(k, v); return v;
  }
}
// Where all that moves turns evenly round axes that stay, as in a gearbox, a few places say how it goes on: the rest is reckoned and not solved. step: how far the drive turns from one place to the next, in turns,
// n: after how many turns all of it comes round, so every speed is a whole number of turns in that
export class Steady {
  constructor(W, step, n) {
    const m = W.N - 1; this.W = W; this.G = W.G.map(g => { if (g.still) return null; const D = k => mul(g.P[k], inv(g.P[0])), a1 = Math.hypot(...logOf(g.P[0], g.P[1])), one = 2 * Math.PI * Math.abs(step); if (a1 < 1e-7) { const E = D(m); return { t: [E[9] / m, E[10] / m, E[11] / m] }; }
      const a = Math.round(a1 / one * n) / n * one, k = Math.max(1, Math.min(m, Math.floor(1.5 / a1))), E = D(k), w = logOf([1, 0, 0, 0, 1, 0, 0, 0, 1], E), t = Math.hypot(...w), v = w.map(q => q / t), d = [E[9], E[10], E[11]], s = d[0] * v[0] + d[1] * v[1] + d[2] * v[2], e = d.map((q, i) => q - s * v[i]), c = 1 / Math.tan(t / 2), x = [v[1] * d[2] - v[2] * d[1], v[2] * d[0] - v[0] * d[2], v[0] * d[1] - v[1] * d[0]]; return { a, v, p: e.map((q, i) => (q + c * x[i]) / 2), s: s / k }; });
    this.ok = m > 2 && W.G.every((g, c) => { for (let k = 1; k <= m; k++) { const a = mul(this.at(c, k), g.P[0]), b = g.P[k]; let r = 0; for (let i = 0; i < 9; i++) r = Math.max(r, Math.abs(a[i] - b[i])); if (Math.hypot(a[9] - b[9], a[10] - b[10], a[11] - b[11]) + r * g.reach > 6e-3) return false; } return true; });
  }
  // how far group c has gone at place k, as a turn and a shift in the room
  at(c, k) { const g = this.G[c], o = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]); if (!g) return o; if (g.t) { o[9] = k * g.t[0]; o[10] = k * g.t[1]; o[11] = k * g.t[2]; return o; } const a = (k * g.a) % (2 * Math.PI), R = expOf(o, g.v.map(q => q * a)), p = g.p; o.set(R); for (let i = 0; i < 3; i++) o[9 + i] = p[i] - R[3 * i] * p[0] - R[3 * i + 1] * p[1] - R[3 * i + 2] * p[2] + k * g.s * g.v[i]; return o; }
  bodies(k) { const W = this.W, E = W.G.map((_, c) => this.at(c, k)); return W.B.map((_, i) => mul(E[W.of[i]], W.home[i])); }
}
// every two bodies of different groups whose boxes overlap. Sorted along one axis, so few are compared
function couples(W, lo, hi, skip, f) {
  const n = W.B.length, of = W.of; if (!W.ax && W.ax !== 0) { let b = -1; for (let k = 0; k < 3; k++) { let a = Infinity, z = -Infinity, s = 0; for (let i = 0; i < n; i++) { a = Math.min(a, lo[3 * i + k]); z = Math.max(z, hi[3 * i + k]); s += hi[3 * i + k] - lo[3 * i + k]; } const v = (z - a) / (s / n + 1e-9); if (v > b) { b = v; W.ax = k; } } W.line = Array.from({ length: n }, (_, i) => i); } const a = W.ax, b = (a + 1) % 3, c = (a + 2) % 3, L = W.line; for (let i = 1; i < n; i++) { const v = L[i], k = lo[3 * v + a]; let j = i - 1; while (j >= 0 && lo[3 * L[j] + a] > k) { L[j + 1] = L[j]; j--; } L[j + 1] = v; }
  for (let x = 0; x < n; x++) { const i = L[x], top = hi[3 * i + a], b0 = lo[3 * i + b], b1 = hi[3 * i + b], c0 = lo[3 * i + c], c1 = hi[3 * i + c], g = of[i]; for (let y = x + 1; y < n; y++) { const j = L[y]; if (lo[3 * j + a] > top) break; if (of[j] === g || lo[3 * j + b] > b1 || hi[3 * j + b] < b0 || lo[3 * j + c] > c1 || hi[3 * j + c] < c0) continue; if (skip && skip(i, j)) continue; i < j ? f(i, j) : f(j, i); } }
}
// what was found out about two shapes in one place to each other, kept: an engine has the same two parts many times over, and on the way back they pass the same places again
class Known {
  constructor() { this.m = new Map(); this.n = 0; }
  id(a, b, M, extra = 0) { let h = 0x811c9dc5 ^ extra, g = 0x9e3779b9 + a * 65537 + b | 0; for (let i = 0; i < 12; i++) { const v = Math.round(M[i] * (i < 9 ? 1e5 : 1e3)) | 0; h = Math.imul(h ^ v, 0x01000193); h ^= h >>> 15; g = Math.imul(g + v | 0, 0x85ebca6b | 1); g ^= g >>> 13; } return (h >>> 0) * 2097152 + (g >>> 11); }
  get(k) { return this.m.get(k); } set(k, v) { if (this.m.size > 6e5) this.m.clear(); this.m.set(k, v); return v; }
}
// One look at a machine on its way. It is fed with places and keeps what it finds
export class Sweep {
  constructor(B, M, K, o = {}) { this.W = new Way(B, M, K); this.o = o; this.known = new Known(); this.near0 = new Known(); this.pairs = new Map(); this.shape = new Map(); this.kn = B.map(b => { let k = this.shape.get(b.key); if (k === undefined) this.shape.set(b.key, k = this.shape.size); return k; }); this.stat = { places: 0, pairs: 0, tests: 0 }; this.open = []; this.level = 0; this.skip = o.skip || null; this.turns = new Map(); this.slides = new Map(); this.tubes = new Map(); this.looks = new Map(); this.whole = false; }
  // can these two never meet, by the way they move? between: asked for a place between two others
  free(i, j, between) { const W = this.W, a = W.of[i], b = W.of[j]; if (W.B[i].str || W.B[j].str) return W.B[i].str ? this.tube(i, j) : this.tube(j, i); const k = a * 1e5 + b; let t = this.turns.get(k); if (!t) this.turns.set(k, t = new Turn(W, a, b)); const f = t.free(i, j); if (f === true || !W.G[a].still && !W.G[b].still && this.beside(i, j)) return true; if (f) { /* they roll or slide on each other: sixty places without a crossing settle it */ const q = i * W.B.length + j, n = this.looks.get(q) || 0; if (between || n > 59 && !this.pairs.has(q)) return true; this.looks.set(q, n + 1); return false; } if (!this.whole || t.ax) return false; let s = this.slides.get(k); if (!s) this.slides.set(k, s = new Slide(W, a, b)); return s.free(i, j); }
  // A spring that follows, i, and a part that stands still beside it or goes along its axis: the housing it sits in, the plate on its end, the stem through its middle. It stays in the tube round its own axis, from its
  // foot to where its end is then. What reaches into that tube has to lie beyond one of the two, in every place
  tube(i, j) {
    const W = this.W, k = i * W.B.length + j, g = W.G[W.of[i]], h = W.G[W.of[j]], K = W.K[i], { ax, o } = W.B[i].str, b = W.B[i].box, lo = b[0][ax] - o, hi = b[1][ax] - o, t = 0.06; let q = this.tubes.get(k);
    if (!q || q.h !== W.of[j]) { // (a part that begins to move goes into a group of its own) // once: what of the other one comes as near to the axis as the coil does
      const c = W.c[i].slice(), d = [0, 0, 0], M = mul(inv(W.home[j]), W.home[i]), e = [0, 1, 2].map(a => M[3 * a + ax]), other = W.B[j].str; c[ax] = o; d[ax] = 1; const own = W.B[i].T.tube ||= round(W.B[i].T, c, d).all, f = round(W.B[j].T, put(M, c), e), L = []; for (let x = 0; x < f.length; x += 4) if (f[x] <= own[1] - t && f[x + 1] >= own[0] + t) L.push(f[x + 2], f[x + 3]);
      this.tubes.set(k, q = { h: W.of[j], n: 0, ok: !other || !L.length && Math.abs(Math.abs(e[other.ax]) - 1) < 1e-9, H: mul(inv(g.P[0]), h.P[0]), L, top: -Infinity, low: Infinity, up: -Infinity, down: Infinity, v: !L.length });
    }
    for (; q.ok && q.n < W.N; q.n++) { const H = mul(inv(g.P[q.n]), h.P[q.n]); let r = 0, side = 0; for (let m = 0; m < 9; m++) r = Math.max(r, Math.abs(H[m] - q.H[m])); for (let m = 0; m < 3; m++) if (m !== ax) side = Math.max(side, Math.abs(H[9 + m] - q.H[9 + m])); const z = H[9 + ax] - q.H[9 + ax]; if (r * h.reach > 8e-3 || side > 8e-3) { q.ok = false; break; } q.top = Math.max(q.top, Math.max(0, hi * K[q.n]) - z); q.low = Math.min(q.low, Math.min(0, lo * K[q.n]) - z); }
    if (!q.ok) return false; if (q.L.length && (q.top > q.up + 1e-3 || q.low < q.down - 1e-3)) { q.up = q.top; q.down = q.low; q.v = true; for (let x = 0; q.v && x < q.L.length; x += 2) if (q.L[x] < q.up - t && q.L[x + 1] > q.down + t) q.v = false; } return q.v;
  }
  // Two that each turn round an axis of their own, side by side: what they sweep are two round discs, and where these do not reach each other they never meet. A spacer on one shaft and a blade on the other
  beside(i, j) {
    const W = this.W, of = g => { let t = this.turns.get(-1 - g); if (!t) this.turns.set(-1 - g, t = new Turn(W, -1, g)); return t; }, s = of(W.of[i]), t = of(W.of[j]); if (!s.check() || !t.check()) return false; const k = i * W.B.length + j; let v = s.said.get(k); if (v !== undefined) return v; const a = s.ax, b = t.ax, c = a.v[0] * b.v[0] + a.v[1] * b.v[1] + a.v[2] * b.v[2]; if (1 - Math.abs(c) > 1e-9) { s.said.set(k, false); return false; }
    const A = s.rz(i).all, B = t.rz(j).all, d = [0, 1, 2].map(q => b.p[q] - a.p[q]), z = d[0] * a.v[0] + d[1] * a.v[1] + d[2] * a.v[2], far = Math.sqrt(Math.max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - z * z)), lo = z + (c > 0 ? B[2] : -B[3]), hi = z + (c > 0 ? B[3] : -B[2]); v = A[1] + B[1] < far + FINE || lo > A[3] - FINE || hi < A[2] + FINE; s.said.set(k, v); return v;
  }
  // do these two run into each other at x, deeper than tol?
  hit(i, j, x, tol = FINE) { const W = this.W, q = W.place(x), M = W.rel(q, i, j), ex = W.B[i].str || W.B[j].str ? Math.round(5e3 * (W.B[i].str ? W.long(q, i) : 0)) * 65537 + Math.round(5e3 * (W.B[j].str ? W.long(q, j) : 0)) | 0 : 0, k = this.known.id(this.kn[i], this.kn[j], M, tol === FINE ? ex : ex ^ Math.round(tol * 1e4) * 7919), was = this.known.get(k); if (was !== undefined) return was; this.stat.tests++; /* what does not come into the cylinder round a spring does not touch the spring */ if (ex !== 0 || W.B[i].str || W.B[j].str) { const A = W.B[i].str ? W.hull(q, i) : W.B[i].T, B = W.B[j].str ? W.hull(q, j) : W.B[j].T; if (!this.cross(A, B, M, FINE)) return this.known.set(k, false); } const A = W.skin(q, i), B = W.skin(q, j); return this.known.set(k, this.cross(A, B, M, tol)); }
  // the boxes of the two, each in its own axes, before anything else
  cross(A, B, M, tol = FINE) { return !!A.n && !!B.n && overlap(A.box[0], B.box[0], M) && overlap(B.box[0], A.box[0], inv(M)) && clash(A, B, M, tol); }
  deep(i, j, x) { const W = this.W, q = W.place(x); return depth(W.skin(q, i), W.skin(q, j), W.rel(q, i, j)); }
  // fine: at 0.02 mm already. Only used to say where a hit begins and ends
  brush(i, j, x) { const W = this.W, q = W.place(x); return touch(W.skin(q, i), W.skin(q, j), W.rel(q, i, j), TOUCH) || dips(W.skin(q, i), W.skin(q, j), W.rel(q, i, j), TOUCH) || this.hit(i, j, x); }
  note(i, j, x) { const k = i * this.W.B.length + j; let p = this.pairs.get(k); if (!p) this.pairs.set(k, p = { i, j, at: new Set(), home: null }); p.at.add(x); return p; }
  // all pairs in one place that was just added
  look(x) { const W = this.W; if (!W.B0) W.boxes(W.place(0)); const q = W.boxes(W.place(x)); this.stat.places++; couples(W, q.lo, q.hi, this.skip, (i, j) => { if (!this.free(i, j) && this.hit(i, j, x)) this.note(i, j, x); }); }
  add(M, K) { this.W.add(M, K); this.look(this.W.N - 1); }
  // once all places are there: what overlaps where the machine stands now. x: which place that is
  rest(x = 0) { const W = this.W; W.kept.clear(); this.whole = true; for (const [k, p] of this.pairs) if (this.free(p.i, p.j)) this.pairs.delete(k); // now it is known what only turns
    const q = W.boxes(W.place(x)), at = new Set(); couples(W, q.lo, q.hi, this.skip, (i, j) => { if (!this.free(i, j) && this.hit(i, j, x)) at.add(i * W.B.length + j); }); for (const k of at) { const i = Math.floor(k / W.B.length), j = k % W.B.length; this.note(i, j, x).home = true; } for (const p of this.pairs.values()) p.home ??= false; }
  // Between places k and k+1. go: how much the drive turns from one to the next, in rad. What may still meet in between goes on the list
  between(k, go = 0.1) {
    const W = this.W, n = W.B.length, a = W.boxes(W.place(k)), b = W.boxes(W.place(k + 1)), lo = new Float64Array(3 * n), hi = new Float64Array(3 * n), grow = new Float64Array(W.G.length); W.G.forEach((g, c) => { if (!g.still) { const P = g.P[k], Q = g.P[k + 1], t = Math.hypot(...logOf(P, Q)), d = Math.hypot(Q[9] - P[9], Q[10] - P[10], Q[11] - P[11]) + t * g.reach; grow[c] = d / 2 * Math.tan(Math.min(1.5, Math.max(t, go) / 4)) + 1e-3; } });
    for (let i = 0; i < n; i++) { const e = grow[W.of[i]]; for (let c = 3 * i; c < 3 * i + 3; c++) { lo[c] = Math.min(a.lo[c], b.lo[c]) - e; hi[c] = Math.max(a.hi[c], b.hi[c]) + e; } }
    couples(W, lo, hi, this.skip, (i, j) => { const p = this.pairs.get(i * n + j); if (p?.home || this.free(i, j, true)) return; this.stat.pairs++; if (this.may(i, j, k, k + 1, go)) this.open.push(i * n + j, k); });
  }
  // could these two meet between a and b, if they do not at a and at b?
  may(i, j, a, b, go) {
    const W = this.W, A = W.place(a), B = W.place(b), P = W.rel(A, i, j), Q = W.rel(B, i, j), c = W.c[j], e = W.e[j], u = W.B[i].box, st = W.B[i].str || W.B[j].str; let D = 0; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let s = 0; s < 8; s++) { const v = [c[0] + (s & 1 ? e[0] : -e[0]), c[1] + (s & 2 ? e[1] : -e[1]), c[2] + (s & 4 ? e[2] : -e[2])], p = put(P, v), q = put(Q, v); D = Math.max(D, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k], q[k]); hi[k] = Math.max(hi[k], p[k], q[k]); } }
    if (st) D += Math.abs(W.long(A, i) - W.long(B, i)) * 2 * W.size[i] * (W.B[i].str ? 1 : 0) + Math.abs(W.long(A, j) - W.long(B, j)) * 2 * W.size[j] * (W.B[j].str ? 1 : 0); if (D < 2 * TOL) return false; const t = Math.hypot(...logOf(P, Q)), g = D / 2 * Math.tan(Math.min(1.5, Math.max(t, go) / 4)) - FINE; if (!st) for (let k = 0; k < 3; k++) if (lo[k] - g > u[1][k] || hi[k] + g < u[0][k]) return false;
    if (this.hit(i, j, a) || this.hit(i, j, b)) return false; const m = D / 2 + g; return W.near(A, i, j, P, m) || W.near(B, i, j, Q, m);
  }
  // one finer level: half way between the places of every pair on the list. Gives what is left for the next one. tick: lets the page breathe, false stops
  async finer(go, tick) {
    const n = this.W.B.length, L = this.open, h = 2 ** -(this.level + 1), next = []; go *= 2 * h; for (let s = 0; s < L.length; s += 2) { if (s % 16 === 0 && tick && await tick(s / L.length) === false) { this.open = [...next, ...L.slice(s)]; return false; } const i = Math.floor(L[s] / n), j = L[s] % n, a = L[s + 1], m = a + h; if (this.hit(i, j, m)) { this.note(i, j, m).home ??= false; continue; } if (this.may(i, j, a, m, go / 2)) next.push(L[s], a); if (this.may(i, j, m, a + 2 * h, go / 2)) next.push(L[s], m); }
    this.open = next; this.level++; return true;
  }
  // The stretches of the way on which two parts are in each other: [{ from, to, worst, deep }], x each. cut: it goes on at this end, where the way ends.
  // p.level: how deep they have to be for it. Two parts that touch in one place, a shaft in its bore, and run into each other in another one cross a little all the time: there only what is surely deep counts
  stretches(p) {
    const W = this.W, top = W.N - 1, v = p.level ?? FINE, at = v === FINE ? p.at : new Set([...p.at].filter(x => this.hit(p.i, p.j, x, v))), L = [...at].sort((a, b) => a - b), S = new Set(L); for (const x of L) for (const d of [Math.floor(x), Math.ceil(x), Math.floor(x) - 1, Math.ceil(x) + 1]) if (d >= 0 && d <= top) S.add(d); const X = [...S].sort((a, b) => a - b), H = X.map(x => at.has(x) || this.hit(p.i, p.j, x, v)), out = []; let run = null;
    X.forEach((x, k) => { if (!H[k]) { if (run) { run.after = x; run = null; } return; } if (!run) { out.push(run = { at: [], before: k ? X[k - 1] : null, after: null }); } run.at.push(x); });
    return out;
  }
  edge(i, j, no, yes, v = FINE, n = 9) { const f = v > TOL || this.brush(i, j, no) ? x => this.hit(i, j, x, v) : x => this.brush(i, j, x); for (let k = 0; k < n && Math.abs(yes - no) > 1e-3; k++) { const m = (no + yes) / 2; f(m) ? yes = m : no = m; } return (no + yes) / 2; }
  worst(i, j, L, cap = 24) { const P = L.length > cap ? Array.from({ length: cap }, (_, k) => L[Math.round(k * (L.length - 1) / (cap - 1))]) : L; let x = P[0], d = -1, gap = 0; for (const q of P) { const v = this.deep(i, j, q); if (v > d) { d = v; x = q; } } const k = P.indexOf(x); gap = Math.max(x - (P[k - 1] ?? x - 0.5), (P[k + 1] ?? x + 0.5) - x); return { x, d, gap }; }
  // everything about one pair: its stretches with their edges, and the deepest place of all
  async about(p, tick) {
    const L = this.stretches(p), top = this.W.N - 1; let best = null; for (const s of L) { if (tick && await tick() === false) break; const w = this.worst(p.i, p.j, s.at, L.length > 8 ? 5 : 24); s.worst = w.x; s.deep = w.d; s.gap = w.gap; if (!best || w.d > best.deep) best = s; }
    if (best) best = L.find(s => s.deep >= 0.97 * best.deep - 2e-3); // the same again every tooth or every turn: the first time will do
    if (best) { let g = best.gap / 2; for (let k = 0; k < 6 && g > 2e-3; k++, g /= 2) { if (tick && await tick() === false) break; for (const x of [best.worst - g, best.worst + g]) { if (x < 0 || x > top) continue; const d = this.deep(p.i, p.j, x); if (d > best.deep + 1e-6) { best.deep = d; best.worst = x; } } } }
    for (const [n, s] of L.entries()) { const full = n < 12 || s === best; if (full && tick && await tick() === false) { s.from = s.at[0]; s.to = s.at.at(-1); continue; } s.from = s.before == null ? s.at[0] : full ? this.edge(p.i, p.j, s.before, s.at[0], p.level) : (s.before + s.at[0]) / 2; s.to = s.after == null ? s.at.at(-1) : full ? this.edge(p.i, p.j, s.after, s.at.at(-1), p.level) : (s.after + s.at.at(-1)) / 2; if (s.worst !== undefined) s.worst = clamp(s.worst, s.from, s.to); s.cut = [s.before == null, s.after == null]; }
    p.L = L; p.best = best || L[0]; if (p.best && p.best.worst === undefined) { p.best.worst = p.best.at[0]; p.best.deep = 0; } return p;
  }
}
// How many turns until a machine stands as it did before. R: how fast each body turns for one turn of the drive, only those that turn evenly. null: not within most turns
export function cycleOf(R, most = 12) { const L = R.filter(r => r > 1e-6); for (let n = 1; n <= most; n++) if (L.every(r => Math.abs(n * r - Math.round(n * r)) < 2e-4 * Math.max(1, n * r))) return n; return null; }
