// Shapes kept small. A mesh for the screen used to be held several times: as corners and triangles, once more with every triangle by itself, once more on the graphics card.
// Here it is held once, with corners that are shared, normals in a byte each and short numbers where they are enough. What the rest of the app asks for (corners, triangles, which face, the lines)
// is read back from it, number for number the same as the engine gave it, and put away again after a while.
const CREASE = Math.cos(32 * Math.PI / 180), fit = n => n <= 0x10000 ? Uint16Array : Uint32Array;
// triangles that share nothing yet (a mesh file): equal corners become one
function weld(pos) {
  const n = pos.length / 3, bits = new Uint32Array(pos.buffer, pos.byteOffset, pos.length), size = 1 << Math.ceil(Math.log2(n * 2 + 2)), T = new Int32Array(size), tri = new Uint32Array(n); let u = 0; const at = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const a = bits[3 * i], b = bits[3 * i + 1], c = bits[3 * i + 2]; let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)); h = (h ^ h >>> 15) & size - 1; for (;;) { const q = T[h]; if (!q) { T[h] = u + 1; at[u] = i; tri[i] = u++; break; } const o = 3 * at[q - 1]; if (bits[o] === a && bits[o + 1] === b && bits[o + 2] === c) { tri[i] = q - 1; break; } h = h + 1 & size - 1; } }
  const P = new Float32Array(3 * u); for (let i = 0; i < u; i++) { const o = 3 * at[i]; P[3 * i] = pos[o]; P[3 * i + 1] = pos[o + 1]; P[3 * i + 2] = pos[o + 2]; } return { pos: P, tri };
}
// → { n, pos, nor, idx, dup }: the first n corners are those of the mesh in their old order, the ones after them are second copies (dup: of which) for corners where the skin has a kink
export function pack(pos, tri, crease = CREASE) {
  if (!tri) ({ pos, tri } = weld(pos)); const n = pos.length / 3, nt = tri.length / 3 | 0, FN = new Float64Array(3 * nt), first = new Uint32Array(n + 1);
  for (let t = 0; t < nt; t++) { const a = 3 * tri[3 * t], b = 3 * tri[3 * t + 1], c = 3 * tri[3 * t + 2], ux = pos[c] - pos[b], uy = pos[c + 1] - pos[b + 1], uz = pos[c + 2] - pos[b + 2], vx = pos[a] - pos[b], vy = pos[a + 1] - pos[b + 1], vz = pos[a + 2] - pos[b + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); FN[3 * t] = x * l; FN[3 * t + 1] = y * l; FN[3 * t + 2] = z * l; first[tri[3 * t] + 1]++; first[tri[3 * t + 1] + 1]++; first[tri[3 * t + 2] + 1]++; }
  for (let i = 0; i < n; i++) first[i + 1] += first[i]; const round = new Uint32Array(3 * nt), cur = first.slice(0, n); for (let i = 0; i < 3 * nt; i++) round[cur[tri[i]]++] = i / 3 | 0;
  const idx = new Uint32Array(3 * nt), more = [], mine = new Int32Array(n).fill(-1); /* the normal a corner got first */ let N = new Int32Array(Math.ceil(n * 1.3) + 16), nn = n; const next = new Map(); // corner → its further copies
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const v = tri[3 * t + k], x = FN[3 * t], y = FN[3 * t + 1], z = FN[3 * t + 2]; let sx = 0, sy = 0, sz = 0, a = first[v], e = first[v + 1]; const st = e - a > 4000 ? Math.ceil((e - a) / 4000) : 1; // the tip of a cone with thousands of triangles: a sample of them will do
    for (let j = a; j < e; j += st) { const o = 3 * round[j], p = FN[o], q = FN[o + 1], r = FN[o + 2]; if (x * p + y * q + z * r > crease) { sx += p; sy += q; sz += r; } } if (!(sx || sy || sz)) { sx = x; sy = y; sz = z; }
    const l = 127 / (Math.sqrt(sx * sx + sy * sy + sz * sz) || 1), c = (Math.round(sx * l) & 255) | (Math.round(sy * l) & 255) << 8 | (Math.round(sz * l) & 255) << 16;
    if (mine[v] < 0) { mine[v] = c; N[v] = c; idx[3 * t + k] = v; continue; } if (mine[v] === c) { idx[3 * t + k] = v; continue; }
    let L = next.get(v), g = -1; if (L) for (const w of L) if (N[w] === c) { g = w; break; } if (g < 0) { g = nn++; if (g >= N.length) { const m = new Int32Array(Math.ceil(N.length * 1.5) + 16); m.set(N); N = m; } N[g] = c; more.push(v); if (L) L.push(g); else next.set(v, [g]); } idx[3 * t + k] = g;
  }
  const P = new Float32Array(3 * nn); P.set(pos); for (let i = 0; i < more.length; i++) { const v = 3 * more[i], w = 3 * (n + i); P[w] = pos[v]; P[w + 1] = pos[v + 1]; P[w + 2] = pos[v + 2]; }
  return { n, pos: P, nor: new Int8Array(N.buffer.slice(0, 4 * nn)), idx: new (fit(nn))(idx), dup: new (fit(n))(more) };
}
// which face each triangle belongs to: the triangles of a face stand together, so its beginning is enough
const runs = f => { const S = [], V = []; for (let i = 0; i < f.length; i++) if (!i || f[i] !== f[i - 1]) { S.push(i); V.push(f[i]); } return S.length * 2 < f.length ? { n: f.length, s: Uint32Array.from(S), v: Uint32Array.from(V) } : null; };
const unruns = r => { const f = new Uint32Array(r.n); for (let i = 0; i < r.s.length; i++) f.fill(r.v[i], r.s[i], i + 1 < r.s.length ? r.s[i + 1] : r.n); return f; };
// the lines run along the triangles, so their points are corners of the mesh: two short numbers in place of six long ones. Only where every one of them is exactly there
function lineIdx(L, pos, n) {
  const bits = a => new Uint32Array(a.buffer, a.byteOffset, a.length), B = bits(pos), Q = bits(L), m = L.length / 3, size = 1 << Math.ceil(Math.log2(n * 2 + 2)), T = new Int32Array(size), hash = (a, b, c) => { const h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791); return (h ^ h >>> 15) & size - 1; };
  for (let i = 0; i < n; i++) { let h = hash(B[3 * i], B[3 * i + 1], B[3 * i + 2]); while (T[h]) h = h + 1 & size - 1; T[h] = i + 1; } const out = new (fit(n))(m);
  for (let i = 0; i < m; i++) { const a = Q[3 * i], b = Q[3 * i + 1], c = Q[3 * i + 2]; let h = hash(a, b, c), v = 0; while ((v = T[h])) { const o = 3 * (v - 1); if (B[o] === a && B[o + 1] === b && B[o + 2] === c) break; h = h + 1 & size - 1; } if (!v) return null; out[i] = v - 1; } return out;
}
// what was read back stays for a few seconds, for the loops that go through it, and is then let go
const hot = new Map(); let sweep = 0; const REST = 8000;
function keep(o, k, make) { let e = hot.get(o); if (!e) hot.set(o, e = {}); e.t = performance.now(); if (!e[k]) e[k] = make(); if (!sweep) sweep = setTimeout(tidy, REST); return e[k]; }
function tidy() { sweep = 0; const t = performance.now(); for (const [o, e] of hot) if (t - e.t > REST - 50) hot.delete(o); if (hot.size) sweep = setTimeout(tidy, REST); }
export const readBack = { get size() { return hot.size; }, drop() { hot.clear(); } };
const lazy = (o, k, get) => Object.defineProperty(o, k, { get, set(v) { Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); }, enumerable: false, configurable: true });
// a result of the engine with its shape packed: out.mesh, out.fid and out.lines read as before
export function small(out) {
  if (!out?.mesh?.tri || !out.mesh.pos?.length || out.pk || out.ghost || out.mine) return dress(out); const { pos, tri } = out.mesh, p = pack(pos, tri); if (out.lines?.length) p.li = lineIdx(out.lines, p.pos, p.n); if (out.fid) p.fr = runs(out.fid);
  const o = { ...out, pk: p }; delete o.mesh; if ('far' in o) { o.fk = farPack(o.far); delete o.far; } if (p.li) delete o.lines; if (p.fr) delete o.fid; return dress(o);
}
// the far shape of a part (heavy.js), packed the same way. Its facets are wide, so a kink counts as one from 40° on. null: it has none, and needs none
export function farPack(f) { if (!f) return null; const p = pack(f.pos, f.tri, Math.cos(40 * Math.PI / 180)); p.li = lineIdx(f.lines, p.pos, p.n); if (!p.li) return null; p.sharp = f.sharp; p.dev = f.dev; return p; }
export function dress(o) {
  if (!o?.pk || o.mesh) return o; const p = o.pk, m = { pos: p.pos.subarray(0, 3 * p.n) }; Object.defineProperty(m, 'pk', { value: p }); lazy(m, 'tri', () => keep(p, 'tri', () => { const t = Uint32Array.from(p.idx); for (let i = 0; i < t.length; i++) if (t[i] >= p.n) t[i] = p.dup[t[i] - p.n]; return t; })); lazy(o, 'mesh', () => m);
  if (p.li) lazy(o, 'lines', () => keep(p, 'lines', () => { const L = new Float32Array(3 * p.li.length); for (let i = 0; i < p.li.length; i++) { const v = 3 * p.li[i]; L[3 * i] = p.pos[v]; L[3 * i + 1] = p.pos[v + 1]; L[3 * i + 2] = p.pos[v + 2]; } return L; })); if (p.fr) lazy(o, 'fid', () => keep(p, 'fid', () => unruns(p.fr))); return o;
}
// the same result with everything in plain sight again, for whoever takes it apart or changes it
export function unpacked(o) { if (!o?.pk) return o; const m = o.mesh, r = { ...o, mesh: { pos: m.pos.slice(), tri: m.tri.slice() }, lines: o.lines?.slice(), fid: o.fid?.slice() }; delete r.pk; return r; }

// Boxes round the triangles of a part, for finding what touches: about 80 bytes for each triangle. They are made for the parts that need them, and only the ones used last are kept
const T80 = 80, ROOM = 64e6; let woods = [], wood = 0;
export function treeOf(g, make) { if (g.tree) { const i = woods.indexOf(g); if (i >= 0 && i < woods.length - 1) { woods.splice(i, 1); woods.push(g); } return g.tree; } g.tree = make(g.mesh.pos, g.mesh.tri); woods.push(g); wood += T80 * g.tree.n; while (wood > ROOM && woods.length > 2) { const q = woods.shift(); wood -= T80 * (q.tree?.n || 0); q.tree = null; } return g.tree; }

// Earlier states of the project, for undo. Each is a long text that differs from the next one in a few places only, so of all but the newest just the difference is kept
const own = s => (' ' + s).slice(1); // a piece cut out of a long text would keep the whole of it in memory
export class Past {
  constructor(L = []) { this.d = []; this.top = null; for (const s of L) this.push(s); }
  get length() { return this.top == null ? 0 : this.d.length + 1; }
  set length(n) { while (this.length > Math.max(0, n)) this.pop(); }
  push(s) { if (this.top != null) this.d.push(this.diff(this.top, s)); this.top = s; return this.length; }
  pop() { const s = this.top; if (s == null) return undefined; this.top = this.d.length ? this.join(this.d.pop(), s) : null; return s; }
  shift() { if (this.d.length) this.d.shift(); else this.top = null; }
  at(i) { const n = this.length; if (i < 0 || i >= n) return undefined; let s = this.top; for (let k = n - 2; k >= i; k--) s = this.join(this.d[k], s); return s; }
  includes(s) { let t = this.top; for (let k = this.d.length - 1; t != null; k--) { if (t === s) return true; t = k < 0 ? null : this.join(this.d[k], t); } return false; }
  diff(s, t) { const n = Math.min(s.length, t.length), C = 2048; let a = 0, b = 0; while (a + C <= n && s.slice(a, a + C) === t.slice(a, a + C)) a += C; while (a < n && s.charCodeAt(a) === t.charCodeAt(a)) a++; while (b + C <= n - a && s.slice(s.length - b - C, s.length - b) === t.slice(t.length - b - C, t.length - b)) b += C; while (b < n - a && s.charCodeAt(s.length - 1 - b) === t.charCodeAt(t.length - 1 - b)) b++; return { a, b, m: own(s.slice(a, s.length - b)) }; }
  join({ a, b, m }, t) { return t.slice(0, a) + m + (b ? t.slice(t.length - b) : ''); }
}
