// 2D drawings: third- or first-angle orthographic views with visible edges and silhouettes, overall dimensions, title block, BOM table.
import { tolParts, tolLine } from './tol.js';
import { cutRows } from './defs.js';
import * as THREE from 'three';

export const SHEETS = { 'ANSI-A': [279.4, 215.9, 'ANSI A (11 × 8.5 in)'], 'ANSI-B': [431.8, 279.4, 'ANSI B (17 × 11 in)'], 'ANSI-C': [558.8, 431.8, 'ANSI C (22 × 17 in)'], A4: [297, 210, 'A4'], A3: [420, 297, 'A3'], A2: [594, 420, 'A2'] };
const SCALES = [10, 5, 4, 3, 2, 1, 0.5, 1 / 3, 0.25, 0.2, 1 / 6, 0.125, 0.1, 0.05];
export const scaleLabel = s => s >= 1 ? `${s}:1` : `1:${+(1 / s).toFixed(2)}`;

// Weld vertices, find edges, keep sharp ones and the face normals needed for silhouettes.
export function edgeData(pos, tri) {
  const map = new Map(), P = [], id = new Uint32Array(pos.length / 3);
  for (let i = 0; i < pos.length / 3; i++) { const k = Math.round(pos[3 * i] * 1e3) + ',' + Math.round(pos[3 * i + 1] * 1e3) + ',' + Math.round(pos[3 * i + 2] * 1e3); let v = map.get(k); if (v === undefined) { v = P.length / 3; map.set(k, v); P.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); } id[i] = v; }
  const T = tri || Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
  const nt = T.length / 3, N = new Float32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const a = id[T[3 * t]], b = id[T[3 * t + 1]], c = id[T[3 * t + 2]];
    const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2], vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; N[3 * t] = nx / l; N[3 * t + 1] = ny / l; N[3 * t + 2] = nz / l;
  }
  const E = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = id[T[3 * t + k]], b = id[T[3 * t + (k + 1) % 3]]; if (a === b) continue; const key = a < b ? a * 4294967 + b : b * 4294967 + a;
    const e = E.get(key); if (e) e.push(t); else E.set(key, [a < b ? a : b, a < b ? b : a, t]);
  }
  const sharp = [], cand = []; const cos = Math.cos(25 * Math.PI / 180);
  for (const e of E.values()) {
    const [a, b, t1, t2] = e;
    if (t2 === undefined) { sharp.push(a, b); continue; }
    const d = N[3 * t1] * N[3 * t2] + N[3 * t1 + 1] * N[3 * t2 + 1] + N[3 * t1 + 2] * N[3 * t2 + 2];
    if (d < cos) sharp.push(a, b); else cand.push(a, b, t1, t2);
  }
  const tv = new Uint32Array(nt * 3); for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) tv[3 * t + k] = id[T[3 * t + k]];
  return { P: new Float32Array(P), N, sharp: new Uint32Array(sharp), cand: new Uint32Array(cand), tv };
}

function lineGeo(ed, dirLocal) {
  const segs = [];
  const add = (a, b) => segs.push(ed.P[3 * a], ed.P[3 * a + 1], ed.P[3 * a + 2], ed.P[3 * b], ed.P[3 * b + 1], ed.P[3 * b + 2]);
  for (let i = 0; i < ed.sharp.length; i += 2) add(ed.sharp[i], ed.sharp[i + 1]);
  const N = ed.N, c = ed.cand;
  for (let i = 0; i < c.length; i += 4) {
    const t1 = c[i + 2], t2 = c[i + 3];
    const s1 = N[3 * t1] * dirLocal.x + N[3 * t1 + 1] * dirLocal.y + N[3 * t1 + 2] * dirLocal.z, s2 = N[3 * t2] * dirLocal.x + N[3 * t2 + 1] * dirLocal.y + N[3 * t2 + 2] * dirLocal.z;
    if ((s1 > 1e-7) !== (s2 > 1e-7)) add(c[i], c[i + 1]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3)); return g;
}

// Find vertical cylindrical holes (axis ∥ Z) in a part mesh: [{x, y, d, z0, z1}] grouped by axis.
export function findHoles(ed) {
  const P = ed.P, N = ed.N; const nt = N.length / 3;
  // rebuild triangle vertex ids from candidate/sharp edges is not possible; use smooth-edge adjacency
  const adj = Array.from({ length: nt }, () => []);
  const c = ed.cand; for (let i = 0; i < c.length; i += 4) { adj[c[i + 2]].push(c[i + 3]); adj[c[i + 3]].push(c[i + 2]); }
  const tv = ed.tv; const seen = new Uint8Array(nt); const regions = [];
  for (let t = 0; t < nt; t++) {
    if (seen[t] || Math.abs(N[3 * t + 2]) > 0.02) continue;
    const reg = [t]; seen[t] = 1; const q = [t];
    while (q.length) { const a = q.pop(); for (const b of adj[a]) if (!seen[b] && Math.abs(N[3 * b + 2]) <= 0.02) { seen[b] = 1; reg.push(b); q.push(b); } }
    if (reg.length >= 6) regions.push(reg);
  }
  const cyl = [];
  for (const reg of regions) {
    let Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0, Sxz = 0, Syz = 0, Sz = 0, n = 0, z0 = Infinity, z1 = -Infinity, nx0 = 0, ny0 = 0, nmin = 1;
    for (const t of reg) for (let k = 0; k < 3; k++) { const v = tv[3 * t + k]; const X = P[3 * v], Y = P[3 * v + 1], Z = X * X + Y * Y; Sx += X; Sy += Y; Sxx += X * X; Syy += Y * Y; Sxy += X * Y; Sxz += X * Z; Syz += Y * Z; Sz += Z; n++; z0 = Math.min(z0, P[3 * v + 2]); z1 = Math.max(z1, P[3 * v + 2]); }
    const M = [[Sxx, Sxy, Sx], [Sxy, Syy, Sy], [Sx, Sy, n]], b = [Sxz, Syz, Sz];
    const s = solve3(M, b); if (!s) continue; const cx = s[0] / 2, cy = s[1] / 2; const r = Math.sqrt(Math.max(0, s[2] + cx * cx + cy * cy));
    // check fit, sweep and concavity
    let err = 0, inward = 0, angs = [], wide = 0;
    for (const t of reg) { const v = tv[3 * t]; const X = P[3 * v], Y = P[3 * v + 1]; err = Math.max(err, Math.abs(Math.hypot(X - cx, Y - cy) - r)); const mx = (P[3 * tv[3 * t]] + P[3 * tv[3 * t + 1]] + P[3 * tv[3 * t + 2]]) / 3, my = (P[3 * tv[3 * t] + 1] + P[3 * tv[3 * t + 1] + 1] + P[3 * tv[3 * t + 2] + 1]) / 3; inward += (N[3 * t] * (cx - mx) + N[3 * t + 1] * (cy - my)) > 0 ? 1 : -1; angs.push(Math.atan2(my - cy, mx - cx)); }
    for (const t of reg) for (let k = 0; k < 3; k++) { const p = tv[3 * t + k], q = tv[3 * t + (k + 1) % 3], A = Math.abs(Math.atan2(P[3 * p + 1] - cy, P[3 * p] - cx) - Math.atan2(P[3 * q + 1] - cy, P[3 * q] - cx)); wide = Math.max(wide, Math.min(A, 2 * Math.PI - A)); }
    if (!(r > 0.2) || err > Math.max(0.05, r * 0.04)) continue;
    if (wide > 0.5 && err > Math.max(0.01, r * 0.002)) continue; // flats joined by rounded corners, not a round hole
    angs.sort((a, b2) => a - b2); let gap = 0; for (let i = 0; i < angs.length; i++) gap = Math.max(gap, (i ? angs[i] - angs[i - 1] : angs[0] + 2 * Math.PI - angs[angs.length - 1])); if (gap > 1.2) continue; // must go most of the way round
    cyl.push({ x: cx, y: cy, d: 2 * r, z0, z1, hole: inward > 0 });
  }
  // group coaxial cylinders
  const holes = [];
  for (const c of cyl.filter(c => c.hole)) { let h = holes.find(h => Math.hypot(h.x - c.x, h.y - c.y) < 0.02); if (!h) { h = { x: c.x, y: c.y, steps: [] }; holes.push(h); } h.steps.push(c); }
  for (const h of holes) h.steps.sort((a, b) => b.z1 - a.z1);
  const pierce = (x, y) => { const Z = []; for (let t = 0; t < tv.length / 3; t++) { const [a, b, c] = [0, 1, 2].map(k => { const v = tv[3 * t + k]; return [P[3 * v] - x, P[3 * v + 1] - y, P[3 * v + 2]]; }), w = (a, b) => a[0] * b[1] - a[1] * b[0], u = w(b, c), v = w(c, a), q = w(a, b), D = u + v + q; if (Math.abs(D) < 1e-12 || u / D < -1e-9 || v / D < -1e-9 || q / D < -1e-9) continue; Z.push((u * a[2] + v * b[2] + q * c[2]) / D); } return Z; };
  for (const h of [...holes]) if (h.steps.length > 1) { const Z = pierce(h.x, h.y); for (let i = 1; i < h.steps.length; i++) if (Z.some(z => z < h.steps[i - 1].z0 + 1e-6 && z > h.steps[i].z1 - 1e-6)) { holes.push({ x: h.x, y: h.y, steps: h.steps.splice(i) }); break; } }
  // a hole is through when nothing solid crosses its axis within it or just past its ends (far enough to see a drill point)
  if (holes.length) for (const h of holes) {
    const z0 = Math.min(...h.steps.map(s => s.z0)), z1 = Math.max(...h.steps.map(s => s.z1)), e = 0.35 * Math.min(...h.steps.map(s => s.d)) + 0.05; h.thru = true; h.up = !pierce(h.x, h.y).some(z => z > z1 - e);
    for (let t = 0; t < tv.length / 3 && h.thru; t++) { const [a, b, c] = [0, 1, 2].map(k => { const v = tv[3 * t + k]; return [P[3 * v] - h.x, P[3 * v + 1] - h.y, P[3 * v + 2]]; }); const w = (a, b) => a[0] * b[1] - a[1] * b[0], u = w(b, c), v = w(c, a), q = w(a, b), D = u + v + q; if (Math.abs(D) < 1e-12) continue; if (u / D < -1e-9 || v / D < -1e-9 || q / D < -1e-9) continue; const z = (u * a[2] + v * b[2] + q * c[2]) / D; if (z > z0 - e && z < z1 + e) h.thru = false; }
  }
  return holes;
}
function solve3(M, b) { const m = M.map((r, i) => [...r, b[i]]); for (let c = 0; c < 3; c++) { let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r; if (Math.abs(m[p][c]) < 1e-12) return null; [m[c], m[p]] = [m[p], m[c]]; for (let r = 0; r < 3; r++) if (r !== c) { const k = m[r][c] / m[c][c]; for (let j = c; j < 4; j++) m[r][j] -= k * m[c][j]; } } return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]]; }

let R = null;
function renderer() {
  if (!R) { R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); R.setPixelRatio(1); R.outputColorSpace = THREE.SRGBColorSpace; }
  return R;
}
export const VIEWS = {
  front: { dir: [0, 1, 0], up: [0, 0, 1], h: [1, 0, 0], v: [0, 0, 1] },
  top: { dir: [0, 0, -1], up: [0, 1, 0], h: [1, 0, 0], v: [0, 1, 0] },
  right: { dir: [-1, 0, 0], up: [0, 0, 1], h: [0, 1, 0], v: [0, 0, 1] },
  iso: { dir: [-1, 1, -1], up: [0, 0, 1] }
};
// objs: [{geo (THREE geometry with normals), ed (edgeData), matrix (THREE.Matrix4), color}]
// returns {url, w, h} where w,h are the view extents in model mm
function projectBox(objs, view) {
  const d = new THREE.Vector3(...view.dir).normalize(), up = new THREE.Vector3(...view.up);
  const right = new THREE.Vector3().crossVectors(d, up).normalize(), u = new THREE.Vector3().crossVectors(right, d).normalize();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity; const p = new THREE.Vector3();
  for (const o of objs) { const P = o.ed.P; for (let i = 0; i < P.length; i += 3) { p.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(o.matrix); const a = p.dot(right), b = p.dot(u), c = p.dot(d); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); z0 = Math.min(z0, c); z1 = Math.max(z1, c); } }
  return { d, up, right, u, x0, x1, y0, y1, z0, z1 };
}
export function viewExtent(objs, name) { const b = projectBox(objs, VIEWS[name]); return { w: b.x1 - b.x0, h: b.y1 - b.y0 }; }
export function renderView(objs, name, pxPerMm, shaded, clip, bare) {
  const view = typeof name === 'string' ? VIEWS[name] : name; const b = projectBox(objs, view);
  const w = Math.max(1, b.x1 - b.x0), h = Math.max(1, b.y1 - b.y0);
  const W = Math.min(4096, Math.max(16, Math.round(w * pxPerMm))), H = Math.min(4096, Math.max(16, Math.round(h * pxPerMm)));
  const pad = 2 / pxPerMm;
  const cam = new THREE.OrthographicCamera(b.x0 - pad, b.x1 + pad, b.y1 + pad, b.y0 - pad, 0.1, 1e5);
  const ctr = new THREE.Vector3(); // camera frame
  cam.up.copy(b.u); const far = b.z0 - 100;
  cam.position.copy(b.d).multiplyScalar(far); cam.lookAt(cam.position.clone().add(b.d));
  // shift so that right/up coordinates map to frustum: camera at origin line along d, frustum given in right/u coords
  cam.updateMatrixWorld(); cam.updateProjectionMatrix(); cam.near = 1; cam.far = (b.z1 - far) + 100; cam.updateProjectionMatrix();
  const scene = new THREE.Scene();
  if (shaded) { scene.add(new THREE.HemisphereLight(0xffffff, 0x8a909a, 1.4)); const dl = new THREE.DirectionalLight(0xffffff, 1.4); dl.position.copy(b.d).multiplyScalar(-1).add(b.u.clone().multiplyScalar(0.6)).add(b.right.clone().multiplyScalar(-0.4)); scene.add(dl); }
  const cp = clip ? [new THREE.Plane(new THREE.Vector3(...clip.n), clip.c)] : [];
  for (const o of objs) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(o.matrix);
    if (clip) g.add(new THREE.Mesh(o.geo, new THREE.MeshBasicMaterial({ color: 0xc3c9d1, side: THREE.BackSide, clippingPlanes: cp })));
    const mat = shaded ? new THREE.MeshLambertMaterial({ color: new THREE.Color(o.color).lerp(new THREE.Color(0xffffff), 0.35), polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, clippingPlanes: cp })
      : new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, clippingPlanes: cp });
    g.add(new THREE.Mesh(o.geo, mat));
    const inv = new THREE.Matrix3().setFromMatrix4(o.matrix).invert();
    const dl = b.d.clone().applyMatrix3(inv).normalize();
    if (!bare) g.add(new THREE.LineSegments(lineGeo(o.ed, dl), new THREE.LineBasicMaterial({ color: 0x111111, clippingPlanes: cp })));
    scene.add(g);
  }
  const r = renderer(); r.localClippingEnabled = !!clip; r.setSize(W, H, false); r.setClearColor(0xffffff, 0); r.render(scene, cam);
  const url = r.domElement.toDataURL('image/png');
  scene.traverse(o => { if (o.isLineSegments) o.geometry.dispose(); });
  return { url, w: w + 2 * pad, h: h + 2 * pad, ext: { w, h } };
}

// ---------- dimensions placed by hand ----------
// Points a dimension can hold on to: ends of lines and arcs, and circle centres
export function anchors(view) {
  const L = [], seen = new Set(), put = (p, k, r, rim) => { const q = k + (r ? r.toFixed(3) : '') + p.map(v => (Math.round(v * 1e3) || 0)); if (seen.has(q)) return; seen.add(q); L.push(rim ? { p, k, r, rim } : { p, k, r }); };
  for (const c of [...view.vis, ...view.hid]) { if (c.k === 'c') { put(c.c, 'c', c.r); for (let i = 0; i < 4; i++) { const u = [[1, 0], [0, 1], [-1, 0], [0, -1]][i], q = [c.c[0] + c.r * u[0], c.c[1] + c.r * u[1]]; if (c.full || c.pts.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.12 * c.r)) put(q, 'e', undefined, 1); } } if (!c.full) { put(c.pts[0], 'e'); put(c.pts[c.pts.length - 1], 'e'); } } for (const c of view.ax || []) if (c.k === 'l') { put(c.a, 'a'); put(c.b, 'a'); } for (const p of view.ex || []) put(p, 'e'); /* the furthest spot of a free-form face */ return L;
}
// the look of a list of points: while it stays the same, the same place in the list is the same point, however far it moved
export const sigOf = list => list.length + ':' + list.map(c => c.k).join('');
export const refOf = (c, view, list) => { let i = list.indexOf(c); if (i < 0 && view.gho) { list = unseen(view); i = list.indexOf(c); } const s = sigOf(list); let h = 0; for (let j = 0; j < s.length; j++) h = (h * 31 + s.charCodeAt(j)) | 0; return { p: c.p, k: c.k, r: c.r, bb: view.bb, ...(i >= 0 ? { i, sg: h } : {}) }; };
// find the same point again after the model changed; null when it is gone
const ghosts = new WeakMap(), unseen = V => { let L = ghosts.get(V); if (!L) ghosts.set(V, L = anchors({ ...V, hid: V.gho })); return L; };
// a point found again: on a line that is drawn, or on a hidden one that this view leaves out
export const hold = (r, V, L) => !V?.gho ? holdOn(r, V, L) : holdOn(r, V, L, 1) || holdOn(r, V, unseen(V), 1) || holdOn(r, V, L) || holdOn(r, V, unseen(V));
function holdOn(ref, view, list, only) {
  const b = view.bb, o = ref.bb || b, size = Math.hypot(b[2] - b[0], b[3] - b[1]); let best = null, bs = Infinity; if (ref.free) return { p: [0, 1].map(i => b[i] + ref.p[i] - o[i]), k: 'e' }; // a spot with nothing drawn at it: a hole on the far side
  for (const c of list) { if (ref.k && c.k !== ref.k) continue; let s = c.k === 'c' && ref.r ? 1e-3 * Math.abs(c.r - ref.r) : 0; for (let i = 0; i < 2; i++) { const p = ref.p[i], x = c.p[i], w = o[i + 2] - o[i] || 1; s += Math.min(Math.abs(x - p), Math.abs(x - b[i] - (p - o[i])), Math.abs(b[i + 2] - x - (o[i + 2] - p)), Math.abs(x - (b[i] + (p - o[i]) / w * (b[i + 2] - b[i])))); } if (s < bs) { bs = s; best = c; } }
  if (best && bs < 1e-6 * size) return best; if (only) return null; if (ref.sg != null) { const q = list[ref.i]; if (q && q.k === ref.k && refOf(q, view, list).sg === ref.sg) return q; }
  return best && bs < 0.02 * size + 0.02 ? best : null;
}
// one end of a size: a point, or a line held by its two ends
export function grip(ref, view, list) { if (!ref) return null; if (!ref.L) return hold(ref, view, list); const q = ref.L.map(c => hold(c, view, list)); return q[0] && q[1] && Math.hypot(q[0].p[0] - q[1].p[0], q[0].p[1] - q[1].p[1]) > 1e-9 ? { L: q.map(c => c.p) } : null; }
const rawEnd = f => !f ? null : f.L ? { L: f.L.map(c => c.p) } : { p: f.p, k: f.k, r: f.r };
const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0], unit2 = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
// what a size reads (mm or degrees), with the spots it is drawn from, in the view's own axes. null when it makes no sense any more
export function dimGeo(D, A, B) {
  if (D.t === 'ang') { if (!A?.L || !B?.L) return null; const d = unit2(...A.L), e = unit2(...B.L), k = cross2(d, e); if (Math.abs(k) < 1e-7) return null; const w = [B.L[0][0] - A.L[0][0], B.L[0][1] - A.L[0][1]], t = cross2(w, e) / k, C = [A.L[0][0] + d[0] * t, A.L[0][1] + d[1] * t], [m, n] = D.q || [1, 1], u = [d[0] * m, d[1] * m], v = [e[0] * n, e[1] * n], a = Math.atan2(Math.abs(cross2(u, v)), u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI; return { v: D.g === -1 ? 360 - a : a, C, u, w: v, d, e }; }
  if (D.t === 'pl') { if (!A?.p || !B?.L) return null; const e = unit2(...B.L), k = (A.p[0] - B.L[0][0]) * e[0] + (A.p[1] - B.L[0][1]) * e[1], foot = [B.L[0][0] + e[0] * k, B.L[0][1] + e[1] * k], v = Math.hypot(A.p[0] - foot[0], A.p[1] - foot[1]); return { v: D.dbl ? 2 * v : v, foot, e, k, len: Math.hypot(B.L[1][0] - B.L[0][0], B.L[1][1] - B.L[0][1]) }; }
  if (D.t === 'dia' || D.t === 'rad') return { v: (A?.r ?? D.a.r) * (D.t === 'dia' ? 2 : 1) }; if (!A?.p || (D.b && !B?.p)) return null; if (!B) return { v: 0 }; const x = Math.abs(B.p[0] - A.p[0]), y = Math.abs(B.p[1] - A.p[1]); return { v: D.t === 'h' || D.t === 'ox' ? x : D.t === 'v' || D.t === 'oy' ? y : Math.hypot(x, y) };
}
export function dimText(d, v, f0) {
  const ang = d.t === 'ang', f = x => ang ? +x.toFixed(d.dc ?? 2) + '°' : f0(x, d.dc), n = f(v), T = d.style ? { k: d.style } : d.tol?.k ? d.tol : d.mt || {}, pre = (d.pre ? d.pre + (/[ØR]$/.test(d.pre) ? '' : ' ') : '') + (d.t === 'dia' || d.dbl ? 'Ø' : d.t === 'rad' ? 'R' : ''), post = d.post ? ' ' + d.post : '';
  if (T.k === 'ref') return { main: `(${pre}${n}${post})` }; const p = tolParts(T, n, v, d.uf || 1, ang), c = q => d.comma && q ? q.replace(/(\d)\.(\d)/g, '$1,$2') : q; return { main: c(pre + p.main) + (p.up ? '' : post), ...(p.up ? { up: c(p.up), lo: c(p.lo) } : {}), ...(p.box ? { box: true } : {}) };
}
const clipTo = (pts, c, r) => { // parts of a polyline inside a circle
  const out = []; let cur = null; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], fx = a[0] - c[0], fy = a[1] - c[1], A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - r * r, D = B * B - 4 * A * C; if (A < 1e-14 || D <= 0) { cur = null; continue; } const s = Math.sqrt(D), t0 = Math.max(0, (-B - s) / 2 / A), t1 = Math.min(1, (-B + s) / 2 / A); if (t0 >= t1) { cur = null; continue; } const P = t => [a[0] + dx * t, a[1] + dy * t]; if (cur && t0 === 0) cur.push(P(t1)); else { cur = [P(t0), P(t1)]; out.push(cur); } if (t1 < 1) cur = null; } return out;
};

// where a size sits, measured from its view's top left corner. e: distances run outwards from that side of the view; m: along the part, in model mm
const dimAt = (D, a, w, h, S) => { const o = D.off, k = (D.a.r || 0) * S; if (D.t === 'h') return [a[0], D.e === 'b' ? h + o : D.e === 't' ? -o : a[1] + (o ?? 12)]; if (D.t === 'v') return [(D.e === 'l' ? -o : D.e === 'r' ? w + o : a[0] + (o ?? 12)) + (D.m || 0) * S, a[1]]; const x = o?.[0] ?? k + 14, y = o?.[1] ?? -k - 8; return [D.e === 'r' ? w + x : D.e === 'l' ? -x : a[0] + x, D.ey === 'b' ? h + y : D.e === 't' ? -y : D.e === 'b' ? h + y : a[1] + y]; };
// moving one by hand
export function dimShift(D, dx, dy, S) { const k = (D.a.r || 0) * S; if (D.b) { if (D.t === 'h') D.off = (D.off ?? 12) + (D.e === 't' ? -dy : dy); else D.off = (D.off ?? 12) + (D.e === 'l' ? -dx : dx); return; } const o = [D.off?.[0] ?? k + 14, D.off?.[1] ?? -k - 8]; D.off = [o[0] + (D.e === 'l' ? -dx : dx), o[1] + (D.e === 't' ? -dy : dy)]; }

// ---------- sheet composition ----------
const f1 = v => (Math.round(v * 10) / 10).toFixed(Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1);
function dimH(ops, x1, x2, y, yRef, txt) { // horizontal dimension at height y, extension lines from yRef
  const s = Math.sign(y - yRef) || 1;
  ops.push({ t: 'line', x1, y1: yRef + s * 1.5, x2: x1, y2: y + s * 2, w: 0.18 }, { t: 'line', x1: x2, y1: yRef + s * 1.5, x2, y2: y + s * 2, w: 0.18 });
  ops.push({ t: 'line', x1, y1: y, x2, y2: y, w: 0.25 }, { t: 'arrow', x: x1, y, dx: 1, dy: 0 }, { t: 'arrow', x: x2, y, dx: -1, dy: 0 });
  ops.push({ t: 'text', x: (x1 + x2) / 2, y: y - 1.2, s: 3.2, txt, a: 'middle', bg: true });
}
function dimV(ops, y1, y2, x, xRef, txt) {
  const s = Math.sign(x - xRef) || 1;
  ops.push({ t: 'line', x1: xRef + s * 1.5, y1, x2: x + s * 2, y2: y1, w: 0.18 }, { t: 'line', x1: xRef + s * 1.5, y1: y2, x2: x + s * 2, y2, w: 0.18 });
  ops.push({ t: 'line', x1: x, y1, x2: x, y2, w: 0.25 }, { t: 'arrow', x, y: y1, dx: 0, dy: 1 }, { t: 'arrow', x, y: y2, dx: 0, dy: -1 });
  ops.push({ t: 'text', x: x - 1.2, y: (y1 + y2) / 2, s: 3.2, txt, a: 'middle', rot: -90, bg: true });
}

// meta: {title, partNo, material, mass, drawnBy, date, notes, sheet, scale ('auto'|number), views:{front,top,right,iso}, bom:[{item,partNo,name,qty,material}] }
// a long note goes onto more lines instead of off the sheet
const wrapNote = (t, n) => { const out = ['']; for (let w of t.split(' ')) { while (w.length > n) { out.push(w.slice(0, n)); w = w.slice(n); } const l = out[out.length - 1]; if (l && l.length + w.length + 1 > n) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w; } return out.filter(Boolean); };
export function composeSheet(objs, meta) {
  const [SW, SH] = SHEETS[meta.sheet] || SHEETS['ANSI-B']; const ops = [];
  const look = { tp: meta.tp, ah: meta.ah, comma: meta.comma, mt: meta.mt }; // how sizes are written on this drawing
  const revH = meta.revs?.length ? (meta.revs.length + 1) * 6 : 0; const uf = meta.uf || 1; const inch = uf === 25.4, dec = meta.dec ?? (uf > 1 ? 3 : 2); const f1 = (v, dc) => { v /= uf; const n = dc ?? dec; return inch ? v.toFixed(n) : String(+v.toFixed(n)); }; const f2 = v => meta.dual ? `${f1(v)} [${inch ? +v.toFixed(2) : (v / 25.4).toFixed(3)}]` : f1(v); const PR = meta.proj?.views, maps = {};
  const M = 10; ops.push({ t: 'rect', x: M, y: M, w: SW - 2 * M, h: SH - 2 * M, w2: 0.6 });
  const TBD = meta.tb || TB0, TBW = TBD.rows.length ? Math.min(TBD.w || 180, SW * (TBD.w ? 0.9 : 0.45), SW - 2 * M) : 0, TBH = TBD.rows.reduce((t, q) => t + q.h, 0); const tbx = SW - M - TBW, tby = SH - M - TBH;
  const bom = meta.bom || []; const rowH = 6; const bomH = bom.length ? (bom.length + 1) * rowH : 0, BW = Math.max(TBW, Math.min(180, SW * 0.45));
  const ext = n => PR?.[n] ? { w: PR[n].bb[2] - PR[n].bb[0], h: PR[n].bb[3] - PR[n].bb[1] } : viewExtent(objs, n);
  const tp = { get w() { return SZ.top[0]; }, get h() { return SZ.top[1]; } };
  const v = meta.views, pos = meta.pos || {}, secAx = meta.secAxis || 'Y', auto = meta.auto !== false, NM = ['front', 'top', 'right', 'section'], secLike = secAx === 'Z' ? 'top' : secAx === 'X' ? 'right' : 'front', secOn = secAx === 'Y' ? 'top' : 'front';
  const BB = {}, bbOf = n => BB[n] ||= PR?.[n]?.bb || (n === 'section' ? bbOf(secLike) : (q => [q.x0, q.y0, q.x1, q.y1])(projectBox(objs, VIEWS[n])));
  const brkOf = (n, bb) => { const w = PR?.[n] && meta.vw?.[n]?.brk; if (!w || !(w.f[1] - w.f[0] > 0.02)) return null; const i = w.ax === 'v' ? 1 : 0, l = bb[i + 2] - bb[i], a = bb[i] + w.f[0] * l, b = bb[i] + w.f[1] * l; return { i, a, b, g: Math.min(0.05 * (l - b + a), (b - a) * 0.8) }; }, size = n => { const q = bbOf(n), m = placed(0, 0, 1, q, brkOf(n, q)); return [Math.max(0.01, m.w), Math.max(0.01, m.h)]; }, full = (n, i) => { const q = bbOf(n); return q[i + 2] - q[i]; }, SZ = Object.fromEntries(NM.map(n => [n, v[n] ? size(n) : [0, 0]]));
  const more = (meta.more || []).filter(q => PR?.[q.id] && !q.off), vw = n => meta.vw?.[n] || {}; const lostB = meta.spots?.length ? bom.filter(b => !b.lvl && !meta.spots.some(q => q.n === b.item)).map(b => b.item) : [], notes = [...String(meta.notes || '').split('\n').filter(Boolean).flatMap(t => wrapNote(t, Math.floor(SW * 0.5 / 1.7))), ...(lostB.length ? [`Item${lostB.length > 1 ? 's' : ''} ${lostB.join(', ')} cannot be seen in these views`] : [])], spotsOn = n => (meta.spots || []).filter(q => q.v === n).length;
  // how far sizes, notes, balloons, callouts and the cutting line reach past each view at scale S, in mm on the sheet
  const vs = n => meta.vs?.[n] || 1; // one view can be drawn larger or smaller than the sheet's scale
  const reach = S0 => { const R = {}; for (const n of NM) { const S = S0 * vs(n), [w, h] = SZ[n].map(q => q * S), g = R[n] = { l: 4, t: 4, r: 4, b: 4 }, put = (x0, y0, x1 = x0, y1 = y0) => { g.l = Math.max(g.l, -x0 + 2); g.r = Math.max(g.r, x1 - w + 2); g.t = Math.max(g.t, -y0 + 2); g.b = Math.max(g.b, y1 - h + 2); }; if (!v[n]) continue;
      if (auto) { if (n === 'front') put(-14, 0, 0, h + 12); if (n === 'top') put(-14, 0); if (n === 'right') put(0, 0, 0, h + 12); }
      if (v.section && n === secOn) secAx === 'X' ? put(-8, -9, 0, h + 9) : put(-10, -6, w + 10, h + 6);
      if (n === 'top' && (meta.holes?.length || meta.taps?.some(t => t.taper))) put(0, 0, w + 48);
      const k = spotsOn(n); if (k) put(k > 5 ? -balloonX(n) - 5 : 0, 0, w + 18);
      for (const D of meta.dims || []) if (D.v === n) { if (D.a.L || D.b?.L) continue; const q = bbOf(n), a = [(D.a.p[0] - q[0]) * S, (q[3] - D.a.p[1]) * S], c = D.b && [(D.b.p[0] - q[0]) * S, (q[3] - D.b.p[1]) * S], p = dimAt(D, a, w, h, S); if (D.t === 'h') put(Math.min(a[0], c[0]), p[1] - 5, Math.max(a[0], c[0]), p[1] + 2); else if (D.t === 'v') put(p[0] - 5, Math.min(a[1], c[1]), p[0] + 2, Math.max(a[1], c[1])); else if (D.t === 'bc') continue; else if (D.t === 'surf') put(a[0], a[1] - 6, a[0] + 12, a[1]); else if (!D.b) { const L = D.t === 'note' ? String(D.txt || '').split('\n') : [f1(D.a.r * 2) + (D.pre || '') + 'Ø' + (D.tol ? '±00.00' : '')], tw = Math.max(...L.map(t => t.length)) * 1.75 + 7, s = p[0] >= a[0]; put(s ? p[0] : p[0] - tw, p[1] - 4, s ? p[0] + tw : p[0], p[1] + 2 + 4.2 * (L.length - 1)); } }
      for (const q of [...(meta.gdt || []).map(g => ({ ...g, ...(q => ({ w: q.w, h: q.h }))(frameOps(g)) })), ...(meta.datums || []).map(g => ({ ...g, w: 8, h: 8 }))]) if (q.at?.v === n && q.at.a && q.off) { const bb = bbOf(n), x = (q.at.a.p[0] - bb[0] + (q.at.d?.[0] || 0)) * S + q.off[0], y = (bb[3] - q.at.a.p[1] - (q.at.d?.[1] || 0)) * S + q.off[1]; put(x, y, x + q.w, y + q.h); }
      n === 'top' ? g.t += 6 : g.b += 6; } return R; };
  const balloonX = n => auto && (n === 'front' || n === 'top') ? 24 : 13;
  // the views need this much room. Two arrangements are tried: across the sheet above the title block, or down the full height beside it
  // Every view has a place: one column with the view from above over the front view, others to the right. A section takes the place of the view it looks like when that one is off
  const secIn = secAx === 'Z' && !v.top ? 'up' : secAx === 'Y' && !v.front ? 'mid' : 'side', UP = v.top ? 'top' : v.section && secIn === 'up' ? 'section' : '', MID = v.front ? 'front' : v.section && secIn === 'mid' ? 'section' : '', EX = v.section && secIn === 'side' ? 'section' : '';
  const iso = v.iso && ext('iso'), plan = (S, side) => { const g = reach(S), W = n => n ? SZ[n][0] * S * vs(n) : 0, H = n => n ? SZ[n][1] * S * vs(n) : 0, G = (n, k) => n ? g[n][k] : 0, col = UP || MID, C = Math.max(W(UP), W(MID)), dU = (C - W(UP)) / 2, dM = (C - W(MID)) / 2, L0 = Math.max(G(UP, 'l') - dU, G(MID, 'l') - dM), R0 = Math.max(G(UP, 'r') - dU, G(MID, 'r') - dM), row = [MID, v.right ? 'right' : '', EX].filter(Boolean), mx = k => Math.max(0, ...row.map(n => g[n][k])), rh = Math.max(0, ...row.map(H));
    let R = R0; if (UP && MID && row.length > 1) R = Math.max(G(MID, 'r') - dM, G(UP, 'r') - dU > 40 ? 4 : G(UP, 'r') - dU); const w = (col ? L0 + C + R : 0) + (v.right ? g.right.l + W('right') + g.right.r : 0) + (EX ? g.section.l + W('section') + g.section.r : 0), top = UP ? G(UP, 't') + H(UP) + G(UP, 'b') : 0, h = top + (row.length ? mx('t') + rh + mx('b') : 0);
    const aw = SW - 2 * M - 6 - (side ? TBW + 4 : 0), ah = SH - 2 * M - 6 - (side ? (notes.length ? notes.length * 5 + 4 : 0) : TBH + 2 + (bom.length ? bomH + 4 : 0)), ox = M + 3 + Math.max(0, (aw - w) / 2) * (side ? 1 : 0.7), oy = M + 3 + Math.max(0, (ah - h) / 2) * (side ? 0.8 : 0.5);
    const at = {}, p = { S, side, g, w, h, fit: w <= aw && h <= ah, at }, fa = !!meta.first /* first angle: the view from above goes below, the one from the right goes left */, rowH = row.length ? mx('t') + rh + mx('b') : 0, y1 = oy + (fa ? 0 : top) + mx('t'), rw = v.right ? g.right.l + W('right') + g.right.r : 0, x0 = ox + (fa && col ? rw : 0); if (UP) at[UP] = [x0 + L0 + dU, oy + (fa ? rowH : 0) + G(UP, 't')]; if (MID) at[MID] = [x0 + L0 + dM, y1]; let x = x0 + (col ? L0 + C + R : 0); if (v.right) { if (fa && col) at.right = [ox + g.right.l, y1]; else { at.right = [x + g.right.l, y1]; x += rw; } } if (EX) at.section = [x + g.section.l, y1]; p.row = y1; p.up = UP;
    // the shaded picture goes in the largest free corner
    const free = []; if (side) free.push([SW - M - Math.max(TBW, 60), M + 5 + revH, SW - M - 4, tby - (bom.length ? bomH + 8 : 4) - 5]); else { const lo = tby - (bom.length ? bomH + 8 : 4) - 5; if (UP && row.length) free.push(fa ? [x0 + L0 + C + R0 + 4, oy + rowH + 4, SW - M - 5, lo] : [ox + L0 + C + R0 + 4, M + 5 + revH, SW - M - 5, Math.min(lo, p.row - mx('t') - 6)]); if (fa && UP && v.right && MID) free.push([M + 6, oy + rowH + 4, x0 + L0 + dU - G(UP, 'l') - 4, SH - M - 6 - (notes.length ? notes.length * 5 + 4 : 0)]); free.push([Math.max(ox + w, UP ? x0 + L0 + C + R0 : 0) + 4, M + 5 + revH, SW - M - 5, lo]); }
    if (!col && !row.length) { const b = spotsOn('iso') ? 20 : 0; free.length = 0; free.push(side ? [M + 6 + b, M + 6, SW - M - TBW - 6 - b, SH - M - 6 - (notes.length ? notes.length * 5 + 4 : 0)] : [M + 6 + b, M + 6, SW - M - 6 - b, tby - (bom.length ? bomH + 8 : 4) - 4]); }
    p.iso = null; if (iso) for (const q of free) { const bw = q[2] - q[0], bh = q[3] - q[1], k = Math.min(bw / iso.w, bh / iso.h); if (bw > 32 && bh > 32 && k > (p.iso?.k || 0)) p.iso = { x: q[0], y: q[1], w: bw, h: bh, k }; } return p; };
  const pick = L => L.reduce((a, b) => (!a || b.S > a.S * 1.001 || (b.S > a.S * 0.999 && (b.iso?.k || 0) > (a.iso?.k || 0) * 1.1) ? b : a), null);
  const L = meta.scale === 'auto' ? [pick(SCALES.flatMap(S => [plan(S, false), plan(S, true)]).filter(p => p.fit && (!iso || p.iso?.k * Math.max(iso.w, iso.h) > 42))) || pick(SCALES.flatMap(S => [plan(S, false), plan(S, true)]).filter(p => p.fit)) || plan(0.02, false)] : (q => [pick(q.filter(p => p.fit)) || q[0]])([plan(+meta.scale, false), plan(+meta.scale, true)]), L0 = L[0]; let A = L0, S = A.S;
  // views added by hand sit where they were put; one that was never moved takes the nearest free spot, and the sheet's scale goes down a step until all of them fit
  const mSize = (q, S) => { const b = PR[q.id].bb, k = S * (q.s || 1), m = placed(0, 0, 1, b, brkOf(q.id, b)); return [m.w * k, m.h * k]; }, isoAt = A => { const q = A.iso; if (!q) return null; const k = more.length ? Math.min(q.k, A.S * 1.1) : q.k, w = iso.w * k, h = iso.h * k; return { k, x: more.length ? q.x + q.w - w : q.x + (q.w - w) / 2, y: more.length ? q.y : q.y + (q.h - h) / 2, w, h }; };
  const seats = A => { const T = [[tbx - 2, tby - 2 - (bom.length ? bomH + 4 : 0), SW, SH]], out = {}, iq = isoAt(A); for (const n of NM) if (v[n]) { const [x, y] = A.at[n], o = pos[n] || [0, 0], g = A.g[n], k = A.S * vs(n); T.push([x + o[0] - g.l, y + o[1] - g.t, x + o[0] + SZ[n][0] * k + g.r, y + o[1] + SZ[n][1] * k + g.b]); } if (iq) { const o = pos.iso || [0, 0]; T.push([iq.x + o[0], iq.y + o[1], iq.x + o[0] + iq.w, iq.y + o[1] + iq.h]); } if (notes.length) T.push([M, SH - M - 8 - notes.length * 5, M + 10 + Math.max(...notes.map(t => t.length)) * 1.7, SH]); for (const d of meta.details || []) if (d.x != null) { const m = d.r * A.S * (d.s || 2); T.push([d.x - m, d.y - m, d.x + m, d.y + m + 7]); }
    const box = (c, w, h) => [c[0] - w / 2 - 7, c[1] - h / 2 - 6, c[0] + w / 2 + 7, c[1] + h / 2 + 10], hits = b => T.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]), inside = b => b[0] > M && b[1] > M && b[2] < SW - M && b[3] < SH - M; for (const q of more) if (q.x != null) { out[q.id] = [q.x, q.y]; T.push(box(out[q.id], ...mSize(q, A.S))); }
    let ok = true; for (const q of more) { if (q.x != null) continue; const [w, h] = mSize(q, A.S); let c = null; const pm = q.from && (A.at[q.from] ? [A.at[q.from][0] + (pos[q.from]?.[0] || 0) + SZ[q.from][0] * A.S * vs(q.from) / 2, A.at[q.from][1] + (pos[q.from]?.[1] || 0) + SZ[q.from][1] * A.S * vs(q.from) / 2] : out[q.from]); if (pm && q.n) for (let t = 20; t < 420 && !c; t += 3) { const sg = meta.first ? -1 : 1, p = [pm[0] + sg * q.n[0] * t, pm[1] - sg * q.n[1] * t], b = box(p, w, h); if (!inside(b)) { if (t > 60) break; continue; } if (!hits(b)) c = p; }
      if (!c) { let bd = Infinity; const t = pm || [SW * 0.62, SH * 0.35]; for (let y = M + h / 2 + 7; y < SH - M - h / 2 - 10; y += 4) for (let x = M + w / 2 + 8; x < SW - M - w / 2 - 7; x += 4) { const d = Math.hypot(x - t[0], y - t[1]); if (d < bd && !hits(box([x, y], w, h))) { bd = d; c = [x, y]; } } } if (!c) { ok = false; c = [Math.max(M + w / 2 + 8, SW - M - w / 2 - 12), SH * 0.4]; } out[q.id] = c; T.push(box(c, w, h)); } return { ok, out }; };
  let SEAT = more.length ? seats(A) : { out: {} }; if (more.length && !SEAT.ok && meta.scale === 'auto') for (const s of SCALES.filter(s => s < A.S - 1e-9)) { const c = pick([plan(s, false), plan(s, true)].filter(p => p.fit)); if (!c) continue; const q = seats(c); if (q.ok) { A = c; S = c.S; SEAT = q; break; } }
  const ppm = Math.min(9 * S, 2600 / Math.max(1, ...NM.flatMap(n => SZ[n]))), yBase = MID ? A.at[MID][1] : 1e9, tb = (q => ({ x0: q[0], y1: q[3] }))(v.top ? bbOf('top') : [0, 0, 0, 0]);
  const vec = (V, M) => { const m = p => onSheet(M, p), S = M.S, K = M.brk, put = (L, w, dash) => L.length && ops.push({ t: 'vec', w, dash, L: L.flatMap(c => outOf(c.pts, K)).map(l => l.map(m)) });
    if (V.sec) V.sec.forEach(s => ops.push({ t: 'hatch', L: (K ? s.loops.flatMap(l => [clipLoop(l, K.i, K.a, -1), clipLoop(l, K.i, K.b, 1)]).filter(l => l.length > 2) : s.loops).map(l => l.map(m)), a: s.i % 2 ? -45 : 45, gap: 2.2 + (s.i % 3) * 0.5 })); put(V.hid, 0.25, '2.2 1'); put(V.smooth, 0.13); put(V.vis, V.vis.length > 400 ? 0.3 : 0.42);
    // where the view was cut open: a centre line down the middle of a half, a thin wavy line round a smaller cut
    if (V.open) { const o = V.open, along = l => (V.ax || []).some(c => c.a && Math.abs(c.a[0] - l[0][0]) + Math.abs(c.b[0] - l[1][0]) < 2e-3 || c.a && Math.abs(c.a[1] - l[0][1]) + Math.abs(c.b[1] - l[1][1]) < 2e-3 && Math.abs(l[0][1] - l[1][1]) < 2e-3); for (const l of o.L) { if (o.half) { if (meta.centres === false || !along(l)) { const [p, q] = l.map(m), h = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / h * 3, (q[1] - p[1]) / h * 3]; ops.push({ t: 'line', x1: p[0] - u[0], y1: p[1] - u[1], x2: q[0] + u[0], y2: q[1] + u[1], w: 0.18, dash: '7 1.2 1.2 1.2' }); } continue; } let P = l.map(m); if (P.length === 2) { const [p, q] = P, h = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(8, Math.round(h * 2)), u = [-(q[1] - p[1]) / (h || 1), (q[0] - p[0]) / (h || 1)]; P = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = Math.min(0.55, h / 12) * (Math.sin(t * h * 0.9) * 0.7 + Math.sin(t * h * 2.1 + 1) * 0.3) * Math.min(1, 6 * t, 6 * (1 - t)); return [p[0] + (q[0] - p[0]) * t + u[0] * a, p[1] + (q[1] - p[1]) * t + u[1] * a]; }); } ops.push({ t: 'vec', w: 0.22, L: [P] }); } }
    // centre lines and centre marks, left out where they would be too small to read
    if (meta.centres !== false) for (const c of V.ax || []) { if (c.r * S < 1.1) continue; if (c.k === 'p') { if (!V.vis.some(q => q.k === 'c' && q.r > c.r && q.r < c.r * 1.4 && Math.hypot(q.c[0] - c.c[0], q.c[1] - c.c[1]) < 1e-3)) continue; const p = m(c.c), n = 90; ops.push({ t: 'vec', w: 0.18, dash: '7 1.2 1.2 1.2', L: [Array.from({ length: n + 1 }, (_, j) => [p[0] + c.r * S * Math.cos(j / n * 2 * Math.PI), p[1] + c.r * S * Math.sin(j / n * 2 * Math.PI)])] }); } else if (c.k === 'x') { if (!V.vis.some(q => q.k === 'c' && (q.full || V.sec) && Math.hypot(q.c[0] - c.c[0], q.c[1] - c.c[1]) < 1e-3)) continue; const p = m(c.c), R = c.r * S + 2; ops.push({ t: 'line', x1: p[0] - R, y1: p[1], x2: p[0] + R, y2: p[1], w: 0.18, dash: '4 1 1 1' }, { t: 'line', x1: p[0], y1: p[1] - R, x2: p[0], y2: p[1] + R, w: 0.18, dash: '4 1 1 1' }); } else { const p = m(c.a), q = m(c.b), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / l * 3, (q[1] - p[1]) / l * 3]; ops.push({ t: 'line', x1: p[0] - u[0], y1: p[1] - u[1], x2: q[0] + u[0], y2: q[1] + u[1], w: 0.18, dash: '7 1.2 1.2 1.2' }); } } if (K) { const lo = V.bb[1 - K.i], hi = V.bb[3 - K.i], n = 40, wav = at => Array.from({ length: n + 1 }, (_, j) => { const t = lo + (hi - lo) * (-0.04 + 1.08 * j / n), p = K.i ? [t, at] : [at, t], q = m(p), a = 0.8 * Math.sin(j / n * Math.PI * 4); return K.i ? [q[0], q[1] + a] : [q[0] + a, q[1]]; }); ops.push({ t: 'vec', w: 0.25, L: [wav(K.a), wav(K.b)] }); } };
  const sp = meta.secPos ?? (v.section ? (b0 => secAx === 'X' ? (b0[0] + b0[2]) / 2 : (b0[1] + b0[3]) / 2)(bbOf(secOn)) : 0), clipSec = { n: secAx === 'X' ? [-1, 0, 0] : secAx === 'Z' ? [0, 0, -1] : [0, 1, 0], c: secAx === 'Y' ? -sp : sp };
  const shade = (look, clip, x, y, w, h, k) => { const r = renderView(objs, look, Math.min(9 * k, 2400 / Math.max(w / k, h / k)), true, clip, true), pw = r.w * k, ph = r.h * k; ops.push({ t: 'img', x: x - (pw - w) / 2, y: y - (ph - h) / 2, w: pw, h: ph, src: r.url }); };
  // an overall size carries the tolerance the model gives it. A diameter counts only when a full circle of that size really spans the view, so that a bore never lends its tolerance to a block that happens to be as wide
  const spans = { front: [[['top', 0], ['front', 0]], [['right', 1], ['front', 1]]], top: [null, [['top', 1], ['right', 0]]], right: [[['right', 0], ['top', 1]]] };
  const whole = (n, i) => { const v = full(n, i), plain = f2(v); if (!look.mt) return plain; const round = (spans[n][i] || []).some(([q, j]) => { const V = PR?.[q]; return V && V.vis.some(c => c.k === 'c' && c.full && Math.abs(2 * c.r - v) < 2e-3 && Math.abs(c.c[j] - c.r - V.bb[j]) < 2e-3 && Math.abs(c.c[j] + c.r - V.bb[j + 2]) < 2e-3); }), t = round ? look.mt(v, true) : look.mt(v, false); if (!t?.k) return plain; const s = tolLine(t, (round ? 'Ø' : '') + plain, v, uf); return look.comma ? s.replace(/(\d)\.(\d)/g, '$1,$2') : s; };
  const box = {}, view = (n, x, y, label) => { const o = pos[n] || [0, 0], k = S * vs(n), [w, h] = SZ[n].map(q => q * k); x += o[0]; y += o[1]; box[n] = { x, y, w, h }; ops.push({ t: 'gstart', id: 'vw' + n }, { t: 'hit', x: x - 3, y: y - 3, w: w + 6, h: h + 6 });
    if (PR?.[n]) { maps[n] = placed(x, y, k, PR[n].bb, brkOf(n, PR[n].bb)); if (vw(n).shade && !maps[n].brk && !PR[n].open && !vw(n).bo) shade(n === 'section' ? secLike : n, n === 'section' ? clipSec : null, x, y, w, h, k); vec(PR[n], maps[n]); } else { const r = renderView(objs, n === 'section' ? secLike : n, ppm, false, n === 'section' ? clipSec : null), pw = r.w * k, ph = r.h * k; ops.push({ t: 'img', x: x - (pw - r.ext.w * k) / 2, y: y - (ph - r.ext.h * k) / 2, w: pw, h: ph, src: r.url }); }
    if (auto) { if (n === 'front') { dimH(ops, x, x + w, y + h + 10, y + h, whole('front', 0)); dimV(ops, y, y + h, x - 10, x, whole('front', 1)); } if (n === 'top') dimV(ops, y, y + h, x - 10, x, whole('top', 1)); if (n === 'right') dimH(ops, x, x + w, y + h + 10, y + h, whole('right', 0)); }
    if (vw(n).lab !== '' && (meta.names !== false || n === 'section' || vs(n) !== 1 || vw(n).lab)) ops.push({ t: 'text', x: x + w / 2, y: n === 'top' ? y - A.g.top.t + 4.5 : y + h + A.g[n].b - 1, s: n === 'section' ? 3.6 : 2.8, txt: (vw(n).lab || label) + (vs(n) !== 1 ? '  SCALE ' + scaleLabel(+k.toFixed(4)) : ''), a: 'middle', bold: n === 'section', fill: n === 'section' ? null : '#5f6670' }); ops.push({ t: 'gend' }); };
  for (const n of NM) if (v[n]) view(n, ...A.at[n], n === 'section' ? 'SECTION A–A' : n.toUpperCase());
  let mapI = null;
  if (A.iso) {
    const q = { ...A.iso, k: isoAt(A).k }, o = pos.iso || [0, 0], r = renderView(objs, 'iso', Math.min(10, 2000 / Math.max(iso.w, iso.h)), true), pw = r.w * q.k, ph = r.h * q.k, x = (more.length ? q.x + q.w - pw : q.x + (q.w - pw) / 2) + o[0], y = (more.length ? q.y : q.y + (q.h - ph) / 2) + o[1];
    { const b = projectBox(objs, VIEWS.iso); mapI = placed(x + (pw - (b.x1 - b.x0) * q.k) / 2, y + (ph - (b.y1 - b.y0) * q.k) / 2, q.k, [b.x0, b.y0, b.x1, b.y1], null); } box.iso = { x, y, w: pw, h: ph }; ops.push({ t: 'gstart', id: 'vwiso' }, { t: 'img', x, y, w: pw, h: ph, src: r.url }, { t: 'gend' });
  }
  if (v.section && box[secOn]) { // the cutting line, with arrows showing which way the section looks
    const m = box[secOn], b0 = bbOf(secOn), S = A.S * vs(secOn), T = (x, y, dx, dy) => ops.push({ t: 'line', x1: x, y1: y, x2: x + dx * 6, y2: y + dy * 6, w: 0.35 }, { t: 'arrow', x: x + dx * 6, y: y + dy * 6, dx: -dx, dy: -dy }, { t: 'text', x: x + dx * 9.5, y: y + dy * 8 + (dy > 0 ? 3 : dx ? 1.2 : 0), s: 3.8, txt: 'A', a: 'middle', bold: true });
    if (secAx === 'X') { const lx = maps[secOn] ? onSheet(maps[secOn], [sp, 0])[0] : m.x + (sp - b0[0]) * S, a = m.y - 6, b = m.y + m.h + 6; ops.push({ t: 'line', x1: lx, y1: a, x2: lx, y2: b, w: 0.45, dash: '6 1.5 1.5 1.5' }); T(lx, a, -1, 0); T(lx, b, -1, 0); }
    else { const ly = maps[secOn] ? onSheet(maps[secOn], [0, sp])[1] : m.y + (b0[3] - sp) * S, a = m.x - 6, b = m.x + m.w + 6, dy = secAx === 'Y' ? -1 : 1; ops.push({ t: 'line', x1: a, y1: ly, x2: b, y2: ly, w: 0.45, dash: '6 1.5 1.5 1.5' }); T(a, ly, 0, dy); T(b, ly, 0, dy); }
  }
  // the views added by hand, then the lines and arrows that say where each was taken from
  for (const q of more) { const V = PR[q.id], k = S * (q.s || 1), [w, h] = mSize(q, S), c = SEAT.out[q.id], x = c[0] - w / 2, y = c[1] - h / 2; box[q.id] = { x, y, w, h }; maps[q.id] = placed(x, y, k, V.bb, brkOf(q.id, V.bb)); ops.push({ t: 'gstart', id: 'vw' + q.id }, { t: 'hit', x: x - 3, y: y - 3, w: w + 6, h: h + 6 }); if (vw(q.id).shade && !maps[q.id].brk && !vw(q.id).bo && !(q.steps?.length > 2)) shade({ dir: q.d.map(t => -t), up: q.up }, q.at ? { n: q.d.map(t => -t), c: q.d[0] * q.at[0] + q.d[1] * q.at[1] + q.d[2] * q.at[2] } : null, x, y, w, h, k); vec(V, maps[q.id]); const lab = q.lab ?? (q.kind === 'cut' ? `SECTION ${q.l}–${q.l}` : q.kind === 'aux' ? `VIEW ${q.l}` : meta.names === false ? '' : q.name || ''), big = q.kind === 'cut' || q.kind === 'aux'; if (lab) ops.push({ t: 'text', x: x + w / 2, y: y + h + 6.5, s: big ? 3.6 : 2.8, txt: lab.toUpperCase() + ((q.s || 1) !== 1 ? '  SCALE ' + scaleLabel(+k.toFixed(4)) : ''), a: 'middle', bold: big, fill: big ? null : '#5f6670' }); ops.push({ t: 'gend' }); }
  for (const q of more) { const m = maps[q.from]; if (!m || !q.line) continue; const on = p => onSheet(m, p), P = q.line.map(on), dir = [-q.n[0], q.n[1]], T = (p, e) => { const z = [p[0] - dir[0] * 7, p[1] - dir[1] * 7]; ops.push({ t: 'line', x1: p[0], y1: p[1], x2: z[0], y2: z[1], w: 0.35 }, { t: 'arrow', x: p[0], y: p[1], dx: -dir[0], dy: -dir[1] }, { t: 'text', x: z[0] - dir[0] * 2.6 + (e || [0, 0])[0], y: z[1] - dir[1] * 2.6 + 1.3 + (e || [0, 0])[1], s: 3.8, txt: q.l, a: 'middle', bold: true }); };
    if (q.kind === 'cut') { const a = P[0], b = P[P.length - 1], u = [P[1][0] - a[0], P[1][1] - a[1]], l = Math.hypot(...u) || 1, w = [b[0] - P[P.length - 2][0], b[1] - P[P.length - 2][1]], j = Math.hypot(...w) || 1, A1 = [a[0] - u[0] / l * 6, a[1] - u[1] / l * 6], B1 = [b[0] + w[0] / j * 6, b[1] + w[1] / j * 6]; ops.push({ t: 'vec', w: 0.45, dash: '6 1.5 1.5 1.5', L: [[A1, ...P.slice(1, -1), B1]] }); for (const e of [A1, B1]) { const z = [e[0] - dir[0] * 0, e[1]]; T([z[0] + dir[0] * 0, z[1]], null); } } else if (q.arrow !== false) { const c = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2]; T([c[0] - dir[0] * 5, c[1] - dir[1] * 5]); } }
  // centre marks and hole callouts on the top view
  if (v.top && (meta.holes?.length || meta.taps?.some(t => t.taper))) { meta.holes = meta.holes || []; const S = A.S * vs('top');
    const TB = box.top, ty = TB.y, x0 = TB.x, map = (X, Y) => onSheet(maps.top || placed(x0, ty, S, bbOf('top'), null), [X, Y]);
    { // which hole feature made each hole: by position first, then by diameter if only one answer fits
      const T = meta.taps || [], near = (t, h) => Math.hypot(t.x - h.x, t.y - h.y) < 0.05 && Math.abs(t.nz) > 0.999, dm = (t, h) => h.steps.some(s => Math.abs(s.d - t.d) < 0.06);
      for (const h of meta.holes) { const a = T.find(t => t.x != null && near(t, h) && (t.taper || dm(t, h))); if (a) { h.spec = a; continue; } const c = T.filter(t => dm({ d: t.d }, { steps: [h.steps.reduce((p, q) => (p.d < q.d ? p : q))] })); h.spec = c.length && c.every(t => t.name === c[0].name && t.dep === c[0].dep && (t.sink?.cd === c[0].sink?.cd)) && (c[0].name || c[0].sink) ? c[0] : null; }
      for (const t of T) if (t.taper && t.x != null && Math.abs(t.nz) > 0.999 && !meta.holes.some(h => near(t, h))) meta.holes.push({ x: t.x, y: t.y, thru: false, steps: [{ d: t.d, z0: t.z - 1, z1: t.z }], spec: t });
    }
    const sig = h => (h.spec && !h.thru ? Math.sign(h.spec.nz || 1) + ' ' : '') + (h.spec?.name || '') + (h.spec?.sink ? 'V' : '') + h.steps.map(s => s.d.toFixed(3) + '/' + (s.z1 - s.z0).toFixed(3)).join(';');
    const groups = new Map(); for (const h of meta.holes) { const k = sig(h); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(h); }
    for (const h of meta.holes) { const [cx, cy] = map(h.x, h.y); const R = Math.max(...h.steps.map(s => s.d)) / 2 * S + 2; if (!PR?.top?.ax) ops.push({ t: 'line', x1: cx - R, y1: cy, x2: cx + R, y2: cy, w: 0.18, dash: '4 1 1 1' }, { t: 'line', x1: cx, y1: cy - R, x2: cx, y2: cy + R, w: 0.18, dash: '4 1 1 1' }); }
    const tx0 = x0 + tp.w * S + 12, tags = [];
    for (const hs of groups.values()) {
      const h = hs.reduce((a, b) => (b.x > a.x + 1e-6 || (Math.abs(b.x - a.x) < 1e-6 && b.y > a.y) ? b : a)); const main = h.steps.reduce((a, b) => (a.d < b.d ? a : b)); const lines = [];
      const lo = Math.min(...h.steps.map(s => s.z0)), hi = Math.max(...h.steps.map(s => s.z1)), thru = h.thru, near = h.steps.filter(s => Math.abs(s.d - main.d) < 0.02), mz = [Math.min(...near.map(s => s.z0)), Math.max(...near.map(s => s.z1))];
      const tp = h.spec, nx = hs.length > 1 ? hs.length + '× ' : '', dv = tp && !tp.port ? tp.d : main.d, dt = look.mt?.(dv, true), dr = `${dt ? tolLine(dt, 'Ø' + f1(dv), dv, uf) : 'Ø' + f1(dv)} ${thru ? 'THRU' : '↧ ' + f1(mz[1] - mz[0])}`;
      if (tp?.name) { lines.push(nx + tp.name + (tp.dep ? ' ↧ ' + f1(tp.dep) : tp.taper ? '' : thru ? ' THRU' : tp.bare ? ' ↧ ' + f1(mz[1] - mz[0]) : '')); if (!tp.bare && !tp.taper && !tp.port) lines.push(dr); } else lines.push(nx + dr); if (tp?.sink) lines.push(`⌵ Ø${f1(tp.sink.cd)} × ${tp.sink.ang}°`);
      if (!tp?.port) for (const s of h.steps) if (s.d > main.d + 0.02 && (s.z1 >= hi - 0.05 || s.z0 <= lo + 0.05)) { const l = `⌴ Ø${f1(s.d)} ↧ ${f1(s.z1 - s.z0)}`, i = lines.indexOf(l); if (i >= 0) lines[i] += ' BOTH SIDES'; else lines.push(l); }
      const mouth = tp && Math.abs(tp.nz) > 0.999 ? tp.nz > 0 : h.up !== false; if (!thru && !mouth) lines[lines.length - 1] += ', FAR SIDE'; const [cx, cy] = map(h.x, h.y); tags.push({ cx, cy, R: main.d / 2 * S, lines, h: lines.length * 4.2 + 2.6 });
    }
    // one column beside the view, top hole first, kept above the view below. Leaders then cross as little as they can
    tags.sort((a, b) => (a.cy - ty) / (tx0 - a.cx) - (b.cy - ty) / (tx0 - b.cx) || b.cx - a.cx); const sum = tags.reduce((q, t) => q + t.h, 0), fa = meta.first && v.front, hi = fa ? ty - 2 : M + 4, lo = fa ? tby - (bom.length ? bomH + 8 : 4) : v.front ? yBase - 7 : 0, space = (lo || TB.y + TB.h + 30) - hi, sq = Math.min(1, space / sum), H = sum * sq, top = Math.max(hi, Math.min((lo || 1e9) - H, ty + tp.h * S / 2 - H / 2)), fs = sq < 1 ? Math.max(2.2, 3 * sq) : 3; let y = top;
    for (const t of tags) {
      const ly = y + 2.4; y += t.h * sq; const l = Math.hypot(tx0 - 1 - t.cx, ly - t.cy) || 1, dx = (tx0 - 1 - t.cx) / l, dy = (ly - t.cy) / l, ax = t.cx + dx * t.R, ay = t.cy + dy * t.R;
      ops.push({ t: 'line', x1: ax, y1: ay, x2: tx0 - 1, y2: ly, w: 0.2 }, { t: 'line', x1: tx0 - 1, y1: ly, x2: tx0 + 2, y2: ly, w: 0.2 }, { t: 'arrow', x: ax, y: ay, dx, dy });
      t.lines.forEach((q, i) => ops.push({ t: 'text', x: tx0 + 3, y: ly + 1.2 + i * 4.2 * sq, s: fs, txt: q }));
    }
  }
  // dimensions placed by hand, and detail views
  const labels = [], lost = [], at = onSheet;
  { // balloons: numbers matching the parts list, in columns either side of the view where each part can be seen
    const by = {}; for (const q of meta.spots || []) (by[q.v] ||= []).push(q);
    for (const n in by) { const m = n === 'iso' ? mapI : maps[n]; if (!m) continue; const P = by[n].map(q => ({ n: q.n, p: at(m, q.p) })), w = m.w * m.S, h = m.h * m.S, cx = m.x + w / 2, L = P.sort((a, b) => a.p[0] - b.p[0]), cap = Math.max(Math.ceil(P.length / 2), Math.floor(h / 8.4)), half = Math.max(P.length - cap, Math.min(cap, L.filter(q => q.p[0] < cx).length));
      for (const [side, G] of [[-1, L.slice(0, P.length > 5 ? half : 0)], [1, L.slice(P.length > 5 ? half : 0)]]) { G.sort((a, b) => a.p[1] - b.p[1]); const X = side < 0 ? m.x - balloonX(n) : m.x + w + 13, st = Math.max(8.4, Math.min(16, h / Math.max(1, G.length))), top = m.y + h / 2 - st * (G.length - 1) / 2; const Y = i => top + i * st, cut = (i, j) => { const f = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), a = G[i].p, b = [X, Y(i)], c = G[j].p, d = [X, Y(j)]; return f(a, b, c) * f(a, b, d) < 0 && f(c, d, a) * f(c, d, b) < 0; }; for (let k = 0, go = true; go && k < 200; k++) { go = false; for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) if (cut(i, j)) { [G[i], G[j]] = [G[j], G[i]]; go = true; } } G.forEach((q, i) => { const y = top + i * st, d = Math.hypot(X - q.p[0], y - q.p[1]) || 1; ops.push({ t: 'line', x1: q.p[0], y1: q.p[1], x2: X - (X - q.p[0]) / d * 3.6, y2: y - (y - q.p[1]) / d * 3.6, w: 0.18 }, { t: 'circle', x: q.p[0], y: q.p[1], r: 0.5, w: 0.5 }, { t: 'circle', x: X, y, r: 3.6, w: 0.25, fill: '#fff' }, { t: 'text', x: X, y: y + 1.1, s: 3.1, txt: String(q.n), a: 'middle' }); }); } }
  }
  const insp = []; /* sizes numbered for inspection: the number stands beside each one */ const num1 = (x, y) => { const n = (meta.inspFrom || 0) + insp.length + 1; ops.push({ t: 'circle', x, y, r: 2.7, w: 0.25, fill: '#fff' }, { t: 'text', x, y: y + 0.95, s: n > 99 ? 2.1 : 2.6, txt: String(n), a: 'middle' }); return n; };
  const geos = []; (meta.dims || []).forEach((D, i) => { const m = maps[D.v], V = PR?.[D.v]; if (!m || !V) return; const o = drawDim(D, m, V, { uf, f1, f2, dual: meta.dual, ...look }); if (o.bad) lost.push(i); labels[i] = o.label; geos[i] = o.geo; ops.push({ t: 'gstart', id: 'dim' + i, col: o.bad ? '#d3342b' : '#111' }, ...o.ops); const q = o.ops.find(p => p.t === 'dimtxt'); if (meta.insp && q && D.t !== 'bc' && !['ref', 'basic'].includes(D.style)) { const w = Math.max(...o.ops.filter(p => p.t === 'dimtxt').map(p => tw(p.main, p.s) + (p.up ? Math.max(tw(p.up, p.s * 0.8), tw(p.lo, p.s * 0.8)) + 0.8 : 0))), u = q.an === 'start' ? w + 4 : q.an === 'end' ? -w - 4 : -w / 2 - 4, a = (q.rot || 0) * Math.PI / 180; insp.push({ no: num1(q.x + u * Math.cos(a) + 1.1 * Math.sin(a), q.y + u * Math.sin(a) - 1.1 * Math.cos(a)), dim: i, v: o.geo.v, ...(look.mt && !D.tol && D.t !== 'ang' ? { mt: look.mt(o.geo.v, D.t === 'dia' || !!D.dbl || /Ø$/.test(D.pre || '')) } : {}) }); } ops.push({ t: 'gend' }); });
  const detAt = [];
  // a detail that was never moved takes the free place nearest to what it shows
  const spot = (c, R) => { const T = [...Object.entries(maps).map(([n, m]) => { const g = A.g[n], w = m.w * m.S, h = m.h * m.S; return [m.x - (g?.l ?? 6), m.y - (g?.t ?? 6), m.x + w + (g?.r ?? 6), m.y + h + (g?.b ?? 10)]; }), ...(mapI ? [[mapI.x, mapI.y, mapI.x + mapI.w * mapI.S, mapI.y + mapI.h * mapI.S]] : []), [tbx - 2, tby - 2 - (bom.length ? bomH + 4 : 0), SW, SH], ...taken]; let best = null, bd = Infinity;
    for (let y = M + R + 3; y < SH - M - R - 9; y += 4) for (let x = M + R + 3; x < SW - M - R - 3; x += 4) { const d = Math.hypot(x - c[0], y - c[1]); if (d < bd && !T.some(t => x - R - 2 < t[2] && x + R + 2 > t[0] && y - R - 2 < t[3] && y + R + 8 > t[1])) { bd = d; best = [x, y]; } } best ||= [SW * 0.5, SH * 0.62]; taken.push([best[0] - R, best[1] - R, best[0] + R, best[1] + R + 7]); return best; }, taken = (meta.details || []).filter(q => q.x != null && maps[q.v]).map(q => { const R = q.r * maps[q.v].S * (q.s || 2); return [q.x - R, q.y - R, q.x + R, q.y + R + 7]; });
  (meta.details || []).forEach((D, i) => {
    const m = maps[D.v], V = PR?.[D.v]; if (!m || !V) return; const c = at(m, D.c), r = D.r * m.S, k = D.s || 2, R = r * k, [x, y] = D.x != null ? [D.x, D.y] : spot(c, R), l = D.l || 'BCDEFGHJKLMN'[i] || '?'; detAt[i] = [x, y]; ops.push({ t: 'circle', x: c[0], y: c[1], r, w: 0.3 }, { t: 'text', x: c[0] + r * 0.75 + 1, y: c[1] - r * 0.75 - 1, s: 4, txt: l, bold: true });
    const g = p => [x + (p[0] - D.c[0]) * m.S * k, y - (p[1] - D.c[1]) * m.S * k]; ops.push({ t: 'gstart', id: 'det' + i }, { t: 'circle', x, y, r: R, w: 0.35, fill: '#fff' }); for (const s of V.sec || []) { const q = s.loops.map(l => inRound(l, D.c, D.r)).filter(l => l.length > 2).map(l => l.map(g)); if (q.length) ops.push({ t: 'hatch', L: q, a: s.i % 2 ? -45 : 45, gap: 2.2 + (s.i % 3) * 0.5 }); } for (const [L, w, dash] of [[V.hid, 0.25, '2.2 1'], [V.vis, 0.5]]) { const q = L.flatMap(e => clipTo(e.pts, D.c, D.r)).map(P => P.map(g)); if (q.length && !(dash && D.v === 'section')) ops.push({ t: 'vec', w, dash, L: q }); } ops.push({ t: 'text', x, y: y + R + 5, s: 3.2, txt: `DETAIL ${l}  (${scaleLabel(+(S * k).toFixed(3))})`, a: 'middle', bold: true }, { t: 'gend' });
  });
  // every hole of one view in a table, measured from a corner of that view
  { const T = meta.htab, m = T && maps[T.v], V = T && PR?.[T.v]; if (m && V) { const b = V.bb, o = { bl: [b[0], b[1]], br: [b[2], b[1]], tl: [b[0], b[3]], tr: [b[2], b[3]], c: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] }[T.c] || [b[0], b[1]], tags = (meta.htags || []).filter(t => t.v === T.v), hit = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05, H = (V.ax || []).filter(c => c.k === 'x' && c.h).map(c => { const t = tags.find(t => t.at.some(p => hit(p, c.c))); return { c: c.c, r: c.h, t }; }); for (const h of H) h.txt = (h.t || H.find(q => q.t && Math.abs(q.r - h.r) < 1e-3)?.t)?.txt.replace(/^\d+× /, '').replace(/\n/g, ', ') || (q => { const s = q?.steps.reduce((a, b) => (a.d < b.d ? a : b)); return s && Math.abs(s.d - 2 * h.r) < 0.05 ? `Ø${f1(2 * h.r)} ${q.thru ? 'THRU' : '↧ ' + f1(s.z1 - s.z0)}` : 'Ø' + f1(2 * h.r); })(T.v === 'top' && (meta.holes || []).find(q => hit([q.x, q.y], h.c)));
      const G = []; for (const h of H) { const g = G.find(g => g[0].txt === h.txt); g ? g.push(h) : G.push([h]); } G.sort((p, q) => p[0].r - q[0].r); const rows = []; G.forEach((g, i) => g.sort((p, q) => p.c[0] - q.c[0] || p.c[1] - q.c[1]).forEach((h, j) => { const n = 'ABCDEFGHJKLMNPRSTUVWXYZ'[i % 23] + (j + 1), p = at(m, h.c), k = h.r * m.S * 0.72 + 1.6; ops.push({ t: 'text', x: p[0] + k, y: p[1] - k + 0.8, s: 3, txt: n, bold: true, bg: true }); rows.push([n, f1(h.c[0] - o[0]), f1(h.c[1] - o[1]), h.txt]); }));
      if (rows.length) { const W = [12, 19, 19, Math.max(30, ...rows.map(r => tw(r[3], 2.8) + 4))], w = W.reduce((s, v) => s + v), h = (rows.length + 1) * 5.6, free = [[M + 5, SH - M - 5 - h - (notes.length ? notes.length * 5 + 4 : 0)], [M + 5, M + 5], [SW - M - 5 - w, M + 5 + revH], [SW - M - 5 - w, tby - h - 5 - (bom.length ? bomH + 4 : 0)]].find(([x, y]) => !Object.values(box).some(q => x < q.x + q.w + 6 && x + w > q.x - 6 && y < q.y + q.h + 8 && y + h > q.y - 8)), x0 = T.x ?? (free || [M + 5])[0], y0 = T.y ?? (free || [0, M + 5])[1]; box.htab = { x: x0, y: y0, w, h }; const p = at(m, o); ops.push({ t: 'line', x1: p[0] - 3, y1: p[1], x2: p[0] + 3, y2: p[1], w: 0.5 }, { t: 'line', x1: p[0], y1: p[1] - 3, x2: p[0], y2: p[1] + 3, w: 0.5 }, { t: 'circle', x: p[0], y: p[1], r: 1.4, w: 0.35 }, { t: 'gstart', id: 'htab0' }); [['HOLE', 'X', 'Y', 'SIZE'], ...rows].forEach((R, i) => { const y = y0 + i * 5.6; let x = x0; ops.push({ t: 'rect', x: x0, y, w, h: 5.6, w2: i ? 0.25 : 0.4, fill: i ? '#fff' : '#eef0f3' }); R.forEach((t, j) => { if (j) ops.push({ t: 'line', x1: x, y1: y, x2: x, y2: y + 5.6, w: 0.25 }); ops.push({ t: 'text', x: x + 1.6, y: y + 3.9, s: i ? 2.8 : 2.4, txt: t, bold: !i }); x += W[j]; }); }); ops.push({ t: 'gend' }); } } }
  // the pieces to saw for a welded frame
  if (meta.cuts?.length) { const T = meta.ctab || {}, rows = meta.cuts.flatMap(c => cutRows(c, f1)); if (rows.length) { const H = ['QTY', 'SECTION', 'LENGTH', 'ENDS'], W = H.map((t, j) => Math.max(tw(t, 2.4), ...rows.map(r => tw(r[j], 2.8))) + 5), w = W.reduce((s, v) => s + v), h = (rows.length + 1) * 5.6, x0 = T.x ?? ([[M + 5, M + 5], [SW - M - 5 - w, M + 5 + revH], [M + 5, SH - M - 5 - h - (notes.length ? notes.length * 5 + 4 : 0)], [SW - M - 5 - w, tby - h - 5]].find(([x, y]) => !Object.values(box).some(q => x < q.x + q.w + 6 && x + w > q.x - 6 && y < q.y + q.h + 8 && y + h > q.y - 8)) || [M + 5, M + 5]), [X0, Y0] = Array.isArray(x0) ? x0 : [T.x, T.y]; box.ctab = { x: X0, y: Y0, w, h }; ops.push({ t: 'gstart', id: 'ctab0' }); [H, ...rows].forEach((R, i) => { const y = Y0 + i * 5.6; let x = X0; ops.push({ t: 'rect', x: X0, y, w, h: 5.6, w2: i ? 0.25 : 0.4, fill: i ? '#fff' : '#eef0f3' }); R.forEach((t, j) => { if (j) ops.push({ t: 'line', x1: x, y1: y, x2: x, y2: y + 5.6, w: 0.25 }); ops.push({ t: 'text', x: x + 1.6, y: y + 3.9, s: i ? 2.8 : 2.4, txt: t, bold: !i }); x += W[j]; }); }); ops.push({ t: 'gend' }); } }
  // GD&T frames and datum symbols (draggable on screen). at: the point on a view they belong to
  const lead = q => { if (!q?.a) return null; const m = maps[q.v], V = PR?.[q.v]; if (!m || !V) return null; const c = hold(q.a, V, anchors(V)); if (!c) return null; const p = at(m, c.p); if (c.k === 'c' && q.a.r) { const g = q.th ?? -0.8, R = c.r * m.S; return [p[0] + R * Math.cos(g), p[1] + R * Math.sin(g)]; } return q.d ? [p[0] + q.d[0] * m.S, p[1] - q.d[1] * m.S] : p; };
  (meta.gdt || []).forEach((g, i) => {
    const F = frameOps(g), k = g.at?.dm != null ? (meta.dims || []).findIndex(d => d.id === g.at.dm) : -1, under = k >= 0 && geos[k]?.t; let x, y; if (under) { const o = g.off || [0, 0]; x = under[0] - F.w / 2 + o[0]; y = under[1] + 2 + F.up + o[1]; } else { const tip = lead(g.at); x = tip && g.off ? tip[0] + g.off[0] : g.x ?? M + 20; y = tip && g.off ? tip[1] + g.off[1] : g.y ?? SH - M - TBH - 30 - i * 10; ops.push({ t: 'gstart', id: 'gdt' + i }); if (tip) { const L = tip[0] < x + F.w / 2, sx = L ? x : x + F.w, sy = y + 3.25, kx = sx + (L ? -4 : 4), l = Math.hypot(kx - tip[0], sy - tip[1]) || 1; ops.push({ t: 'line', x1: sx, y1: sy, x2: kx, y2: sy, w: 0.25 }, { t: 'line', x1: kx, y1: sy, x2: tip[0], y2: tip[1], w: 0.25 }, { t: 'arrow', x: tip[0], y: tip[1], dx: (kx - tip[0]) / l, dy: (sy - tip[1]) / l }); if (g.around) ops.push({ t: 'circle', x: kx, y: sy, r: 1.5, w: 0.25 }); } }
    if (under) ops.push({ t: 'gstart', id: 'gdt' + i }); ops.push(...F.at(x, y)); if (meta.insp) insp.push({ no: num1(x + F.w + 3.6, y + 3.25), gdt: i }); ops.push({ t: 'gend' });
  });
  (meta.datums || []).forEach((dt, i) => {
    const tip = lead(dt.at), x = tip && dt.off ? tip[0] + dt.off[0] : dt.x ?? M + 20 + i * 14, y = tip && dt.off ? tip[1] + dt.off[1] : dt.y ?? SH - M - TBH - 8;
    ops.push({ t: 'gstart', id: 'dat' + i }); if (tip) { const l = Math.hypot(x + 3.5 - tip[0], y + 3.5 - tip[1]) || 1, u = [(x + 3.5 - tip[0]) / l, (y + 3.5 - tip[1]) / l]; ops.push({ t: 'line', x1: tip[0] + u[0] * 2.6, y1: tip[1] + u[1] * 2.6, x2: x + 3.5, y2: y + 3.5, w: 0.35 }, { t: 'fill', pts: [[tip[0] - u[1] * 1.6, tip[1] + u[0] * 1.6], [tip[0] + u[1] * 1.6, tip[1] - u[0] * 1.6], [tip[0] + u[0] * 2.8, tip[1] + u[1] * 2.8]] }); } else ops.push({ t: 'line', x1: x + 3.5, y1: y + 7, x2: x + 3.5, y2: y + 11, w: 0.35 }, { t: 'tri', x: x + 3.5, y: y + 11 }); ops.push({ t: 'rect', x, y, w: 7, h: 7, w2: 0.35, fill: '#fff' }, { t: 'text', x: x + 3.5, y: y + 5.2, s: 4, txt: dt.l || 'A', a: 'middle', bold: true }, { t: 'gend' });
  });
  // BOM table above title block
  if (bom.length) { const TBW = BW, tbx = SW - M - BW;
    const cols = [['ITEM', 12], ['PART NO.', 28], ['DESCRIPTION', TBW - 12 - 28 - 12 - 34], ['QTY', 12], ['MATERIAL', 34]];
    let by = tby - bomH - 4; const bx = tbx;
    const rows = [cols.map(c => c[0]), ...bom.map(b => [String(b.item), b.partNo || '—', '· '.repeat(b.lvl || 0) + b.name, String(b.qty), b.material])];
    rows.forEach((r, i) => {
      let cx = bx; const y = by + i * rowH;
      ops.push({ t: 'rect', x: bx, y, w: TBW, h: rowH, w2: i === 0 ? 0.45 : 0.25, fill: i === 0 ? '#eef0f3' : null });
      cols.forEach((c, j) => { if (j) ops.push({ t: 'line', x1: cx, y1: y, x2: cx, y2: y + rowH, w: 0.25 }); ops.push({ t: 'text', x: cx + 1.6, y: y + rowH - 1.8, s: i ? 2.8 : 2.5, txt: r[j], bold: i === 0, clip: c[1] - 2 }); cx += c[1]; });
    });
  }
  // title block, drawn from its rows of boxes
  if (TBW) { ops.push({ t: 'rect', x: tbx, y: tby, w: TBW, h: TBH, w2: 0.5 }); let y = tby; TBD.rows.forEach((R, i) => { const sum = R.c.reduce((t, c) => t + (c.w || 1), 0) || 1; let x = tbx; R.c.forEach((c, j) => { const w = TBW * (c.w || 1) / sum; tbCell(ops, x, y, w, R.h, c, meta, { S, id: `tb${i}_${j}` }); x += w; }); y += R.h; }); }
  // what changed, in the top right corner
  if (meta.revs?.length) { const W = [12, 62, 24, 20], bw = W.reduce((a, b) => a + b), x0 = SW - M - bw; [['REV', 'DESCRIPTION', 'DATE', 'BY'], ...meta.revs.map(q => [q.r, q.d, q.t, q.b])].forEach((R, i) => { const y = M + i * 6; let x = x0; ops.push({ t: 'rect', x: x0, y, w: bw, h: 6, w2: i ? 0.25 : 0.4, fill: i ? '#fff' : '#eef0f3' }); R.forEach((t, j) => { if (j) ops.push({ t: 'line', x1: x, y1: y, x2: x, y2: y + 6, w: 0.25 }); ops.push({ t: 'text', x: x + 1.6, y: y + 4.2, s: i ? 2.8 : 2.5, txt: t || '', bold: !i, clip: W[j] - 2 }); x += W[j]; }); }); }
  // notes
  notes.forEach((n, i) => ops.push({ t: 'text', x: M + 6, y: SH - M - 6 - (notes.length - 1 - i) * 5, s: 3, txt: (i === 0 ? 'NOTES:  ' : '              ') + n }));
  if (!PR) ops.push({ t: 'text', x: M + 6, y: M + 6, s: 2.4, txt: 'VISIBLE EDGES ONLY', fill: '#5f6670' });
  return { W: SW, H: SH, ops, scale: S, maps, box, det: detAt, lost, labels, geos, insp, num: { uf, f1, f2, dual: meta.dual, ...look } };
}

const xe = s => String(s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
let hid = 0, twx = null; const tw = (t, s) => { if (!t) return 0; twx ||= document.createElement('canvas').getContext('2d'); twx.font = '100px "IBM Plex Sans",Arial,sans-serif'; return twx.measureText(t).width * s / 100; };
// the sheet as a DXF drawing (R12, millimetres of paper): lines, circles and text stay lines, circles and text
export function sheetDXF(sh) {
  const H = sh.H, E = [], n = v => (+v).toFixed(4), pt = (x, y, k = 0) => `${10 + k}\n${n(x)}\n${20 + k}\n${n(H - y)}\n${30 + k}\n0`, lay = (w, dash) => dash ? 'HIDDEN' : w >= 0.35 ? 'OUTLINE' : 'THIN';
  const L = (a, b, l) => { if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-5) E.push(`0\nLINE\n8\n${l}\n${pt(...a)}\n${pt(...b, 1)}`); }, chain = (P, l) => P.forEach((q, i) => i && L(P[i - 1], q, l)), solid = (P, l = 'SOLID') => E.push(`0\nSOLID\n8\n${l}\n${[P[0], P[1], P[P.length > 3 ? 3 : 2], P[2]].map((q, i) => pt(q[0], q[1], i)).join('\n')}`);
  const chars = t => [...String(t)].map(c => ({ '–': '-', '—': '-', '−': '-', '×': 'x', '’': "'", '…': '...', 'Ø': '%%c', '⌀': '%%c', '°': '%%d', '±': '%%p' })[c] || (c.charCodeAt(0) < 128 ? c : c.codePointAt(0) < 65536 ? '\\U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') : '?')).join('');
  const T = (x, y, s, t, a = 'start', rot = 0) => { if (!String(t ?? '').trim()) return; const j = a === 'middle' ? 1 : a === 'end' ? 2 : 0; E.push(`0\nTEXT\n8\nTEXT\n${pt(x, y)}\n40\n${n(s * 0.72)}\n1\n${chars(t)}\n50\n${n(-rot || 0)}\n72\n${j}${j ? '\n' + pt(x, y, 1) : ''}`); };
  for (const p of sh.ops) {
    if (p.t === 'line') L([p.x1, p.y1], [p.x2, p.y2], lay(p.w, p.dash)); else if (p.t === 'vec') p.L.forEach(l => chain(l, lay(p.w, p.dash)));
    else if (p.t === 'rect') chain([[p.x, p.y], [p.x + p.w, p.y], [p.x + p.w, p.y + p.h], [p.x, p.y + p.h], [p.x, p.y]], lay(p.w2)); else if (p.t === 'poly') chain([...p.pts, p.pts[0]], lay(p.w)); else if (p.t === 'fill') { for (let i = 1; i < p.pts.length - 1; i++) solid([p.pts[0], p.pts[i], p.pts[i + 1]]); }
    else if (p.t === 'circle') E.push(`0\nCIRCLE\n8\n${lay(p.w)}\n${pt(p.x, p.y)}\n40\n${n(p.r)}`); else if (p.t === 'tri') solid([[p.x - 1.8, p.y + 3], [p.x + 1.8, p.y + 3], [p.x, p.y]]);
    else if (p.t === 'arrow') { const h = p.h && headOf(p); if (h?.r) E.push(`0\nCIRCLE\n8\nTHIN\n${pt(p.x, p.y)}\n40\n${n(h.r)}`); else if (h) chain(h, 'THIN'); else { const ax = p.x + p.dx * 3, ay = p.y + p.dy * 3; solid([[p.x, p.y], [ax - p.dy * 0.9, ay + p.dx * 0.9], [ax + p.dy * 0.9, ay - p.dx * 0.9]]); } }
    else if (p.t === 'text') T(p.x, p.y, p.s, p.clip ? clip(p.txt, p.s, p.clip) : p.txt, p.a === 'middle' ? 'middle' : 'start', p.rot);
    else if (p.t === 'dimtxt') { const c = Math.cos((p.rot || 0) * Math.PI / 180), s = Math.sin((p.rot || 0) * Math.PI / 180), at = (u, v) => [p.x + u * c - v * s, p.y + u * s + v * c], w1 = tw(p.main, p.s), w2 = p.up ? Math.max(tw(p.up, p.s * 0.8), tw(p.lo, p.s * 0.8)) + 0.8 : 0, x0 = p.an === 'middle' ? -(w1 + w2) / 2 : p.an === 'end' ? -w1 - w2 : 0; T(...at(x0, 0), p.s, p.main, 'start', p.rot); if (p.up) { T(...at(x0 + w1 + 0.8, -1.9), p.s * 0.8, p.up, 'start', p.rot); T(...at(x0 + w1 + 0.8, 1), p.s * 0.8, p.lo, 'start', p.rot); } if (p.box) chain([[x0 - 1, -3.5], [x0 + w1 + w2 + 1, -3.5], [x0 + w1 + w2 + 1, 1.3], [x0 - 1, 1.3], [x0 - 1, -3.5]].map(q => at(...q)), 'THIN'); }
    else if (p.t === 'hatch') { const a = p.a * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), Q = p.L.map(l => l.map(q => [q[0] * c + q[1] * s, -q[0] * s + q[1] * c])), X = Q.flat().map(q => q[0]), hi = X.reduce((m, v) => Math.max(m, v), -Infinity); let k = Math.ceil(X.reduce((m, v) => Math.min(m, v), Infinity) / p.gap); for (; k * p.gap < hi; k++) { const x = k * p.gap + 1e-7, Y = []; for (const l of Q) l.forEach((q, i) => { const r = l[(i + 1) % l.length]; if ((q[0] < x) !== (r[0] < x)) Y.push(q[1] + (x - q[0]) / (r[0] - q[0]) * (r[1] - q[1])); }); Y.sort((u, v) => u - v); for (let i = 0; i + 1 < Y.length; i += 2) L([x * c - Y[i] * s, x * s + Y[i] * c], [x * c - Y[i + 1] * s, x * s + Y[i + 1] * c], 'HATCH'); } }
  }
  const LY = [['OUTLINE', 7, 'CONTINUOUS'], ['THIN', 7, 'CONTINUOUS'], ['HIDDEN', 8, 'DASHED'], ['HATCH', 8, 'CONTINUOUS'], ['TEXT', 7, 'CONTINUOUS'], ['SOLID', 7, 'CONTINUOUS']];
  return ['0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n4', `9\n$EXTMIN\n10\n0\n20\n0\n30\n0\n9\n$EXTMAX\n10\n${n(sh.W)}\n20\n${n(H)}\n30\n0\n0\nENDSEC`, '0\nSECTION\n2\nTABLES', '0\nTABLE\n2\nLTYPE\n70\n2\n0\nLTYPE\n2\nCONTINUOUS\n70\n0\n3\nSolid line\n72\n65\n73\n0\n40\n0\n0\nLTYPE\n2\nDASHED\n70\n0\n3\nHidden\n72\n65\n73\n2\n40\n3.0\n49\n2.0\n49\n-1.0\n0\nENDTAB', `0\nTABLE\n2\nLAYER\n70\n${LY.length}\n${LY.map(([a, c, t]) => `0\nLAYER\n2\n${a}\n70\n0\n62\n${c}\n6\n${t}`).join('\n')}\n0\nENDTAB\n0\nENDSEC`, '0\nSECTION\n2\nENTITIES', ...E, '0\nENDSEC\n0\nEOF\n'].join('\n');
}
export function sheetSVG(sh) {
  const o = sh.ops.map(p => {
    if (p.t === 'line') return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="#111" stroke-width="${p.w}"${p.dash ? ` stroke-dasharray="${p.dash}"` : ''}/>`;
    if (p.t === 'gstart' && p.still) return `<g data-tb="${p.id}" style="cursor:pointer">`;
    if (p.t === 'gstart') return `<g data-drag="${p.id}" style="cursor:move;touch-action:none"${p.col === '#d3342b' ? ' class="lost"' : ''}>`;
    if (p.t === 'vec') return `<path d="${p.L.map(l => 'M' + l.map(q => q[0].toFixed(3) + ' ' + q[1].toFixed(3)).join('L')).join('')}" fill="none" stroke="#111" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"${p.dash ? ` stroke-dasharray="${p.dash}"` : ''}/>`;
    if (p.t === 'hatch') { const id = 'h' + (hid++); return `<defs><pattern id="${id}" width="${p.gap}" height="${p.gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${p.a})"><line x1="0" y1="0" x2="0" y2="${p.gap}" stroke="#111" stroke-width="0.32"/></pattern></defs><path d="${p.L.map(l => 'M' + l.map(q => q[0].toFixed(3) + ' ' + q[1].toFixed(3)).join('L') + 'Z').join('')}" fill="url(#${id})" fill-rule="evenodd"/>`; }
    if (p.t === 'dimtxt') { const ft = `font-family="IBM Plex Sans,Arial,sans-serif" fill="${p.fill}" paint-order="stroke" stroke="#fff" stroke-width="1.4"`, w = tw(p.main, p.s), w2 = p.up ? Math.max(tw(p.up, p.s * 0.8), tw(p.lo, p.s * 0.8)) + 0.8 : 0, x0 = p.an === 'middle' ? p.x - (w + w2) / 2 : p.an === 'end' ? p.x - w - w2 : p.x; return `<g${p.rot ? ` transform="rotate(${p.rot} ${p.x} ${p.y})"` : ''}><rect x="${x0 - 2}" y="${p.y - 6}" width="${w + w2 + 4}" height="9" fill="transparent"/><text x="${x0}" y="${p.y}" font-size="${p.s}" ${ft}>${xe(p.main)}</text>${p.up ? `<text x="${x0 + w + 0.8}" y="${p.y - 1.9}" font-size="${p.s * 0.8}" ${ft}>${xe(p.up)}</text><text x="${x0 + w + 0.8}" y="${p.y + 1}" font-size="${p.s * 0.8}" ${ft}>${xe(p.lo)}</text>` : ''}${p.box ? `<rect x="${x0 - 1}" y="${p.y - 3.5}" width="${w + w2 + 2}" height="4.8" fill="none" stroke="${p.fill}" stroke-width="0.25"/>` : ''}</g>`; }
    if (p.t === 'gend') return '</g>';
    if (p.t === 'hit') return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="transparent"/>`;
    if (p.t === 'fill') return `<polygon points="${p.pts.map(q => q.join(',')).join(' ')}" fill="#111"/>`;
    if (p.t === 'tri') return `<polygon points="${p.x - 1.8},${p.y + 3} ${p.x + 1.8},${p.y + 3} ${p.x},${p.y}" fill="#111"/>`;
    if (p.t === 'rect') return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${p.fill || 'none'}" stroke="#111" stroke-width="${p.w2}"/>`;
    if (p.t === 'circle') return `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${p.fill || 'none'}" stroke="#111" stroke-width="${p.w}"/>`;
    if (p.t === 'poly') return `<polygon points="${p.pts.map(q => q.join(',')).join(' ')}" fill="none" stroke="#111" stroke-width="${p.w}"/>`;
    if (p.t === 'arrow' && p.h) { const H = headOf(p); return H.r ? `<circle cx="${p.x}" cy="${p.y}" r="${H.r}" fill="#111"/>` : `<path d="M${H.map(q => q.map(v => v.toFixed(3)).join(' ')).join('L')}" fill="none" stroke="#111" stroke-width="0.3"/>`; }
    if (p.t === 'arrow') { const L = 3, W = 0.9; const ax = p.x + p.dx * L, ay = p.y + p.dy * L; return `<polygon points="${p.x},${p.y} ${ax - p.dy * W},${ay + p.dx * W} ${ax + p.dy * W},${ay - p.dx * W}" fill="#111"/>`; }
    if (p.t === 'img') return `<image href="${p.src}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" preserveAspectRatio="none"/>`;
    if (p.t === 'text') { const tr = p.rot ? ` transform="rotate(${p.rot} ${p.x} ${p.y})"` : ''; let t = xe(p.txt); if (p.clip) t = xe(clip(p.txt, p.s, p.clip)); return `<text x="${p.x}" y="${p.y}" font-size="${p.s}" font-family="${p.sym ? 'DejaVu Sans,Segoe UI Symbol,Arial Unicode MS,' : ''}IBM Plex Sans,Arial,sans-serif" ${p.bold ? 'font-weight="600"' : ''} fill="${p.fill || '#111'}" text-anchor="${p.a === 'middle' ? 'middle' : 'start'}"${tr}${p.bg ? ' paint-order="stroke" stroke="#fff" stroke-width="1.6"' : ''}>${t}</text>`; }
    return '';
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sh.W} ${sh.H}" width="${sh.W}mm" height="${sh.H}mm"><rect width="${sh.W}" height="${sh.H}" fill="#fff"/>${o}</svg>`;
}
function clip(s, size, w) { s = String(s); const max = Math.floor(w / (size * 0.55)); return s.length > max ? s.slice(0, Math.max(1, max - 1)) + '…' : s; }

export async function sheetCanvas(sh, dpi = 200) {
  const k = dpi / 25.4; const c = document.createElement('canvas'); c.width = Math.round(sh.W * k); c.height = Math.round(sh.H * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.scale(k, k); x.lineCap = 'round';
  const imgs = await Promise.all(sh.ops.filter(p => p.t === 'img').map(p => new Promise(res => { const im = new Image(); im.onload = () => res([p, im]); im.src = p.src; })));
  const im = new Map(imgs);
  for (const p of sh.ops) {
    x.strokeStyle = '#111'; x.fillStyle = p.fill || '#111';
    if (p.t === 'fill') { x.fillStyle = '#111'; x.beginPath(); p.pts.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.closePath(); x.fill(); continue; }
    if (p.t === 'line') { x.lineWidth = p.w; x.setLineDash(p.dash ? p.dash.split(' ').map(Number) : []); x.beginPath(); x.moveTo(p.x1, p.y1); x.lineTo(p.x2, p.y2); x.stroke(); x.setLineDash([]); }
    else if (p.t === 'vec') { x.lineWidth = p.w; x.lineJoin = 'round'; x.setLineDash(p.dash ? p.dash.split(' ').map(Number) : []); x.beginPath(); for (const l of p.L) l.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.stroke(); x.setLineDash([]); }
    else if (p.t === 'hatch') { x.save(); x.beginPath(); let a = Infinity, b = Infinity, c2 = -Infinity, d2 = -Infinity; for (const l of p.L) { l.forEach((q, i) => { i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); a = Math.min(a, q[0]); c2 = Math.max(c2, q[0]); b = Math.min(b, q[1]); d2 = Math.max(d2, q[1]); }); x.closePath(); } x.clip('evenodd'); x.lineWidth = 0.16; x.beginPath(); const H = d2 - b, st = p.gap * Math.SQRT2; for (let q = Math.floor((a - H) / st) * st; q < c2 + H; q += st) { if (p.a > 0) { x.moveTo(q, b); x.lineTo(q - H, d2); } else { x.moveTo(q, b); x.lineTo(q + H, d2); } } x.stroke(); x.restore(); }
    else if (p.t === 'dimtxt') { x.save(); if (p.rot) { x.translate(p.x, p.y); x.rotate(p.rot * Math.PI / 180); x.translate(-p.x, -p.y); } const w = tw(p.main, p.s), w2 = p.up ? Math.max(tw(p.up, p.s * 0.8), tw(p.lo, p.s * 0.8)) + 0.8 : 0, x0 = p.an === 'middle' ? p.x - (w + w2) / 2 : p.an === 'end' ? p.x - w - w2 : p.x; x.textAlign = 'left'; const T = (t, a, b, s) => { x.font = `${s}px "IBM Plex Sans",Arial,sans-serif`; x.strokeStyle = '#fff'; x.lineWidth = 1.4; x.lineJoin = 'round'; x.strokeText(t, a, b); x.fillStyle = p.fill; x.fillText(t, a, b); }; T(p.main, x0, p.y, p.s); if (p.up) { T(p.up, x0 + w + 0.8, p.y - 1.9, p.s * 0.8); T(p.lo, x0 + w + 0.8, p.y + 1, p.s * 0.8); } if (p.box) { x.strokeStyle = p.fill; x.lineWidth = 0.25; x.strokeRect(x0 - 1, p.y - 3.5, w + w2 + 2, 4.8); } x.restore(); }
    else if (p.t === 'tri') { x.fillStyle = '#111'; x.beginPath(); x.moveTo(p.x - 1.8, p.y + 3); x.lineTo(p.x + 1.8, p.y + 3); x.lineTo(p.x, p.y); x.fill(); }
    else if (p.t === 'rect') { if (p.fill) { x.fillStyle = p.fill; x.fillRect(p.x, p.y, p.w, p.h); } x.lineWidth = p.w2; x.strokeRect(p.x, p.y, p.w, p.h); }
    else if (p.t === 'circle') { x.lineWidth = p.w; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 2 * Math.PI); if (p.fill) { x.fillStyle = p.fill; x.fill(); } x.stroke(); }
    else if (p.t === 'poly') { x.lineWidth = p.w; x.beginPath(); p.pts.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.closePath(); x.stroke(); }
    else if (p.t === 'arrow' && p.h) { const H = headOf(p); x.beginPath(); if (H.r) { x.fillStyle = '#111'; x.arc(p.x, p.y, H.r, 0, 7); x.fill(); } else { x.strokeStyle = '#111'; x.lineWidth = 0.3; H.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.stroke(); } }
    else if (p.t === 'arrow') { const L = 3, W = 0.9, ax = p.x + p.dx * L, ay = p.y + p.dy * L; x.fillStyle = '#111'; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(ax - p.dy * W, ay + p.dx * W); x.lineTo(ax + p.dy * W, ay - p.dx * W); x.fill(); }
    else if (p.t === 'img') x.drawImage(im.get(p), p.x, p.y, p.w, p.h);
    else if (p.t === 'text') {
      x.save(); x.translate(p.x, p.y); if (p.rot) x.rotate(p.rot * Math.PI / 180);
      x.font = `${p.bold ? 600 : 400} ${p.s}px ${p.sym ? '"DejaVu Sans","Segoe UI Symbol",' : ''}"IBM Plex Sans",Arial,sans-serif`; x.textAlign = p.a === 'middle' ? 'center' : 'left';
      const t = p.clip ? clip(p.txt, p.s, p.clip) : p.txt;
      if (p.bg) { x.strokeStyle = '#fff'; x.lineWidth = 1.6; x.strokeText(t, 0, 0); }
      x.fillStyle = p.fill || '#111'; x.fillText(t, 0, 0); x.restore();
    }
  }
  return c;
}
export async function sheetPNG(sh, dpi = 200) { const c = await sheetCanvas(sh, dpi); return new Promise(res => c.toBlob(res, 'image/png')); }

// ---------- sizes placed by the program ----------
// A first set of dimensions from what the views show: steps and lengths of a turned part, or edges, hole centres, diameters and radii of a block. Each size goes on one view only.
export function autoDims(views, show, S, tags = []) {
  const out = [], used = { X: [], Y: [], Z: [] }, AX = { front: ['X', 'Z'], top: ['X', 'Y'], right: ['Y', 'Z'] }, near = (a, b) => Math.abs(a - b) < 0.02, uniq = L => L.filter((v, i) => L.findIndex(w => near(v, w)) === i);
  const ref = (V, c) => ({ p: c.p, k: c.k, r: c.r, bb: V.bb }), pick = (V, i, val, lo) => anchors({ vis: V.vis, hid: [], ex: V.ex }).filter(c => near(c.p[i], val)).sort((a, b) => (a.p[1 - i] - b.p[1 - i]) * (lo ? 1 : -1))[0];
  const stack = (n, V, i, vals, lo, max = 7) => { // a baseline stack: every size from the same edge, shortest nearest the part. Edges closer than about 1.5 mm on the sheet (chamfers) are left to a note
    const a = pick(V, i, V.bb[i], lo); if (!a) return; let k = 0; const e = Math.max(0.05, 1.5 / S), all = vals.filter(v => v > V.bb[i] + e && v < V.bb[i + 2] - e).sort((p, q) => p - q).filter((v, j, L) => !j || v - L[j - 1] > Math.min(e, 1)), keep = all.length > max ? all.filter((_, j) => j % Math.ceil(all.length / max) === 0) : all;
    if (all.length > 4) { /* a long stack of baseline sizes is hard to read: many steps are given from one point, each at the end of its own line */ const gap = 4.2 / S, L = [V.bb[i]]; for (const v of [...all, V.bb[i + 2]]) { const last = v === V.bb[i + 2]; if (last) while (L.length > 1 && v - L[L.length - 1] < gap) L.pop(); if (v - L[L.length - 1] >= gap || last) L.push(v); } for (const v of L) { const b = v === V.bb[i] ? a : pick(V, i, v, lo); if (b) out.push({ v: n, t: i ? 'oy' : 'ox', a: ref(V, a), b: ref(V, b), e: i ? (lo ? 'l' : 'r') : lo ? 'b' : 't', off: 10 }); } return; }
    for (const v of [...keep, V.bb[i + 2]]) { const b = pick(V, i, v, lo); if (b) out.push({ v: n, t: i ? 'v' : 'h', a: ref(V, a), b: ref(V, b), e: i ? (lo ? 'l' : 'r') : lo ? 'b' : 't', off: 10 + 7 * k++ }); } };
  const main = show.front ? 'front' : show.top ? 'top' : 'right', M = views[main]; if (!M) return out;
  const f0 = v => String(+v.toFixed(2)), bevel = (n, V) => { const L = V.vis.filter(c => c.k === 'l' && Math.abs(Math.abs(c.pts[0][0] - c.pts[1][0]) - Math.abs(c.pts[0][1] - c.pts[1][1])) < 1e-4 && Math.abs(c.pts[0][0] - c.pts[1][0]) * S < 3), c = L.sort((a, b) => b.pts[0][0] + b.pts[0][1] - a.pts[0][0] - a.pts[0][1])[0]; if (c && Math.abs(c.pts[0][0] - c.pts[1][0]) > 0.04) { const w = Math.abs(c.pts[0][0] - c.pts[1][0]), P = c.pts[0][1] > c.pts[1][1] ? c.pts[0] : c.pts[1]; out.push({ v: n, t: 'note', a: { p: P, k: 'e', bb: V.bb }, txt: `${f0(w)} × 45°`, off: [7, -7] }); } };
  // hole callouts that belong to a view, in a column to its right
  const callouts = (n, V, full, seen) => { const drop = (c, x) => out.push({ v: n, a: { p: c.c, k: 'c', r: c.r, bb: V.bb, ...(c.free ? { free: 1 } : {}) }, ...x }); let j = 0; const row = (c, lines = 1) => { const y = -(V.bb[3] - c.c[1]) * S - 4 + j, k = out.filter(d => d.v === n && d.e === 'r' && d.t === 'v').length; j += 4.4 * lines + 3; return [k ? 14 + 7 * k : 8, y]; }; /* clear of the sizes standing on that side */ if (n === 'top' && !tags.some(t => t.v === 'top')) return;
    const by = (q, c) => q.at.some(p => Math.hypot(p[0] - c.c[0], p[1] - c.c[1]) < 0.05), one = L => L.filter((c, i) => L.findIndex(q => Math.hypot(q.c[0] - c.c[0], q.c[1] - c.c[1]) < 0.01) === i);
    for (const t of tags.filter(t => t.v === n)) { let G = full.filter(c => by(t, c)); if (!G.length && /FAR SIDE/.test(t.txt)) G = t.at.map(p => ({ c: p, r: 1 / S, free: 1 })); if (!G.length) continue; const r0 = Math.min(...G.map(c => c.r)); G.push(...full.filter(c => near(c.r, r0) && !tags.some(q => by(q, c)))); /* copies made by a pattern */ const c = G.sort((a, b) => b.c[0] + b.c[1] - a.c[0] - a.c[1] || a.r - b.r)[0], cnt = one(G).length; seen.push(...G.map(q => q.r)); const B = bolt(full, G); if (B) { drop({ c: B.c, r: B.R }, { t: 'bc', r: B.R }); out[out.length - 1].a = { p: B.c, k: 'c', bb: V.bb }; } const txt = (cnt > 1 ? cnt + '× ' : '') + t.txt.replace(/^\d+× /, '') + (B ? `\non Ø${f0(2 * B.R)} bolt circle${B.n > 1 ? ', ' + B.n + ' places' : ''}` : ''); drop(c, { t: 'note', txt, e: 'r', off: row(c, txt.split('\n').length) }); }
    if (n !== 'top') for (const r of uniq(full.map(c => c.r)).sort((a, b) => b - a).filter(r => !seen.some(q => near(q, r))).slice(0, 7)) { const G = full.filter(c => near(c.r, r)), c = G.sort((a, b) => b.c[0] + b.c[1] - a.c[0] - a.c[1])[0], cnt = uniq(G.map(q => q.c[0] * 1e4 + q.c[1])).length; const B = G.length > 2 && bolt(full, G); if (B && r * S > 0.8) { drop({ c: B.c }, { t: 'bc', r: B.R }); out[out.length - 1].a = { p: B.c, k: 'c', bb: V.bb }; drop(c, { t: 'note', e: 'r', txt: `${cnt}× Ø${f0(2 * r)}\non Ø${f0(2 * B.R)} bolt circle`, off: row(c, 2) }); continue; } if (r * S > 0.8 && !out.some(d => d.pre === 'Ø' && near(Math.abs(d.a.p[1] - d.b.p[1]), 2 * r))) drop(c, { t: 'dia', pre: cnt > 1 ? cnt + '×' : '', e: 'r', off: row(c) }); } };
  // three or more small circles at one distance from the middle of a bigger one
  const bolt = (full, G) => { const P = G.filter((c, i) => G.findIndex(q => Math.hypot(q.c[0] - c.c[0], q.c[1] - c.c[1]) < 0.01) === i); let best = null, n = 0; for (const b of full.filter((b, i) => full.findIndex(q => Math.hypot(q.c[0] - b.c[0], q.c[1] - b.c[1]) < 0.01) === i)) { if (P.some(c => Math.hypot(c.c[0] - b.c[0], c.c[1] - b.c[1]) < 0.01)) continue; const D = P.map(c => Math.hypot(c.c[0] - b.c[0], c.c[1] - b.c[1])).sort((a, b) => a - b); for (let i = 0; i + 2 < D.length; i++) if (D[i + 2] - D[i] < 0.02 && D.filter(d => Math.abs(d - D[i]) < 0.02).length >= 3) { const q = { c: b.c, R: D[i], k: D.filter(d => Math.abs(d - D[i]) < 0.02).length }; if (!best || q.R < best.R - 0.02) best = q; break; } } if (best) best.n = 1; return best; };
  const yc = (M.bb[1] + M.bb[3]) / 2, wide = M.bb[2] - M.bb[0], flat = M.vis.filter(c => c.k === 'l' && Math.abs(c.pts[0][1] - c.pts[1][1]) < 1e-6).map(c => ({ y: c.pts[0][1], a: Math.min(c.pts[0][0], c.pts[1][0]), b: Math.max(c.pts[0][0], c.pts[1][0]) })), axis = (M.ax || []).find(c => c.k === 'l' && Math.abs(c.a[1] - yc) < 1e-3 && Math.abs(c.b[1] - yc) < 1e-3 && c.b[0] - c.a[0] > 0.85 * wide);
  const upper = flat.filter(l => l.y > yc + 0.3 && l.b - l.a > 0.4), outer = l => { const c = (l.a + l.b) / 2; return !upper.some(q => q.y > l.y + 0.02 && q.a < c && q.b > c); }, steps = axis ? upper.filter(l => outer(l) && flat.some(q => Math.abs(q.y + l.y - 2 * yc) < 1e-3 && q.a < l.b && q.b > l.a)) : [], radii = uniq(steps.map(l => l.y - yc));
  if (axis && radii.length >= 2 && wide > (M.bb[3] - M.bb[1]) * 0.8) { // turned: diameters across the steps, lengths from the left end
    for (const r of radii) { const L = steps.filter(l => near(l.y - yc, r)).sort((p, q) => (q.b - q.a) - (p.b - p.a))[0]; if ((L.b - L.a) * S < 4.5) continue; const P = anchors({ vis: M.vis, hid: [] }), up = P.find(c => near(c.p[0], L.a) && near(c.p[1], yc + r)), dn = up && P.filter(c => near(c.p[1], yc - r)).sort((p, q) => Math.abs(p.p[0] - L.a) - Math.abs(q.p[0] - L.a))[0]; if (dn) out.push({ v: main, t: 'v', pre: 'Ø', a: ref(M, up), b: ref(M, dn), m: +((L.b - L.a) / 2).toFixed(4), off: 0 }); }
    stack(main, M, 0, uniq(steps.flatMap(l => [l.a, l.b])), true, 8); bevel(main, M); for (const n of ['top', 'right']) if (views[n] && show[n]) { const V = views[n], m = [(V.bb[0] + V.bb[2]) / 2, (V.bb[1] + V.bb[3]) / 2]; callouts(n, V, V.vis.filter(c => c.k === 'c' && c.full && Math.hypot(c.c[0] - m[0], c.c[1] - m[1]) > 0.02 || tags.some(t => t.v === n && t.at.some(p => Math.hypot(p[0] - c.c?.[0], p[1] - c.c?.[1]) < 0.05))), []); } return out; /* the steps' own rims have their diameters already */
  }
  for (const n of ['front', 'top', 'right']) { const V = views[n]; if (!V || !show[n]) continue; const H = V.bb[3] - V.bb[1], W = V.bb[2] - V.bb[0], full = V.vis.filter(c => c.k === 'c' && c.full);
    // holes on a bolt circle are placed by it; the sides of round bosses are placed by their centre and diameter
    const onB = new Set(); for (const r of uniq(full.map(c => c.r))) { const G = full.filter(c => near(c.r, r)); if (G.length < 3) continue; for (let k = 0; k < 4; k++) { const left = G.filter(c => !onB.has(c)), B = bolt(full, left); if (!B) break; left.filter(c => Math.abs(Math.hypot(c.c[0] - B.c[0], c.c[1] - B.c[1]) - B.R) < 0.02).forEach(c => onB.add(c)); } }
    const round = i => (V.ax || []).filter(c => c.k === 'l' && Math.abs(c.a[i] - c.b[i]) < 1e-6).flatMap(c => [c.a[i] - c.r, c.a[i] + c.r]), side = [round(0), round(1)];
    const vals = i => uniq([...full.filter(c => !onB.has(c)).map(c => c.c[i]), ...V.vis.filter(c => c.k === 'l' && Math.abs(c.pts[0][i] - c.pts[1][i]) < 1e-6 && !side[i].some(q => near(q, c.pts[0][i])) && Math.hypot(c.pts[0][0] - c.pts[1][0], c.pts[0][1] - c.pts[1][1]) > 0.14 * (i ? W : H)).map(c => c.pts[0][i])]);
    for (const i of [0, 1]) { const A = AX[n][i], fresh = vals(i).filter(v => !used[A].some(q => near(q, v))), first = !used[A].length; if (!first && !fresh.length) continue; stack(n, V, i, fresh, i ? n !== 'right' : n !== 'top'); used[A].push(...fresh, V.bb[i], V.bb[i + 2]); }
    callouts(n, V, full, []); if (n === main) bevel(n, V);
    const drop = (c, x) => out.push({ v: n, a: { p: c.c, k: 'c', r: c.r, bb: V.bb }, ...x }); let j = 0; const all = V.vis.filter(c => c.k === 'c' && !c.full && c.r * S > 1.2 && c.r < 0.4 * Math.max(W, H)), arcs = all.filter(c => !all.some(q => q.r > c.r + 0.02 && q.r < c.r + 3 && Math.hypot(q.c[0] - c.c[0], q.c[1] - c.c[1]) < 0.02)); for (const r of uniq(arcs.map(c => c.r)).slice(0, 3)) { const len = c => { let l = 0; const q = c.pts || []; for (let i = 1; i < q.length; i++) l += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); return l; }, mid = (a, b) => Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) < 0.05, G = arcs.filter(c => near(c.r, r) && !full.some(q => mid(q, c)) && !tags.some(t => t.v === n && t.at.some(q => Math.hypot(q[0] - c.c[0], q[1] - c.c[1]) < 0.05)) && !(n === 'top' && arcs.filter(q => near(q.r, r) && mid(q, c)).reduce((s, q) => s + len(q), 0) > 3.4 * r)); if (!G.length) continue; const sd = n === 'top' ? 1 : -1, c = G.sort((a, b) => sd * (a.c[0] - b.c[0]) + a.c[1] - b.c[1])[0], cnt = uniq(G.map(q => q.c[0] * 1e4 + q.c[1])).length; if (out.some(d => d.t === 'rad' && near(d.a.r, r))) continue; { let l = 0; const q = c.pts || []; for (let i = 1; i < q.length; i++) l += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (l > 3.4 * r) { if (n !== 'top') drop(c, { t: 'dia', pre: '', e: 'r', off: [8, -8 - 6 * j++] }); continue; } } /* more than half a circle is given as a diameter; in the top view the hole callout has it already */ drop(c, { t: 'rad', pre: cnt > 1 ? cnt + '×' : '', e: n === 'top' ? 'l' : 'r', ey: 'b', off: [n === 'top' ? 2 : 5, 6 + 6 * j++] }); }
  }
  return out;
}

// ---------- which component shows where ----------
// Colours every component by number and finds the spot in each view with the most of it around, for balloons to point at. Returns per component the best {v, p, r}
export function seeSpots(objs, names, sec) {
  const best = objs.map(() => []), rd = renderer();
  for (const n of names) { const like = n === 'section' ? ({ X: 'right', Y: 'front', Z: 'top' })[sec.axis] : n, b = projectBox(objs, VIEWS[like]), w = b.x1 - b.x0, h = b.y1 - b.y0, k = 900 / Math.max(w, h), W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(h * k));
    const cam = new THREE.OrthographicCamera(b.x0, b.x1, b.y1, b.y0, 1, 1), far = b.z0 - 100; cam.up.copy(b.u); cam.position.copy(b.d).multiplyScalar(far); cam.lookAt(cam.position.clone().add(b.d)); cam.near = 1; cam.far = b.z1 - far + 100; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const scene = new THREE.Scene(), cut = n === 'section' ? [new THREE.Plane(new THREE.Vector3(...({ X: [-1, 0, 0], Y: [0, 1, 0], Z: [0, 0, -1] })[sec.axis]), sec.axis === 'Y' ? -sec.pos : sec.pos)] : null;
    objs.forEach((o, i) => { if (cut && o.whole) { const q = o.geo.boundingBox.clone().applyMatrix4(o.matrix), a = sec.axis.toLowerCase(); if (sec.axis === 'Y' ? q.max.y <= sec.pos + 1e-4 : q.min[a] >= sec.pos - 1e-4) return; } const m = new THREE.Mesh(o.geo, new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Vector3(((i + 1) & 255) / 255, ((i + 1) >> 8) / 255, 0) } }, vertexShader: '#include <clipping_planes_pars_vertex>\nvoid main(){\n#include <begin_vertex>\n#include <project_vertex>\n#include <clipping_planes_vertex>\n}', fragmentShader: '#include <clipping_planes_pars_fragment>\nuniform vec3 c;void main(){\n#include <clipping_planes_fragment>\ngl_FragColor=vec4(c,1.);}', side: THREE.DoubleSide, clipping: true, clippingPlanes: cut && !o.whole ? cut : [] })); m.matrixAutoUpdate = false; m.matrix.copy(o.matrix); scene.add(m); });
    const T = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4); rd.localClippingEnabled = !!cut; rd.setRenderTarget(T); rd.setClearColor(0, 0); rd.clear(); rd.render(scene, cam); rd.readRenderTargetPixels(T, 0, 0, W, H, px); rd.setRenderTarget(null); T.dispose(); scene.traverse(o => o.material?.dispose());
    const id = new Uint16Array(W * H), d = new Uint16Array(W * H); for (let i = 0; i < W * H; i++) id[i] = px[4 * i] + 256 * px[4 * i + 1]; // distance to the nearest pixel of something else, in thirds of a pixel
    const pass = (i, q, c) => id[q] !== id[i] ? 0 : d[q] + c; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; d[i] = Math.min(pass(i, i - 1, 3), pass(i, i - W, 3), pass(i, i - W - 1, 4), pass(i, i - W + 1, 4)); if (id[i - 1] !== id[i] || id[i + 1] !== id[i] || id[i - W] !== id[i] || id[i + W] !== id[i]) d[i] = 0; } for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; d[i] = Math.min(d[i], pass(i, i + 1, 3), pass(i, i + W, 3), pass(i, i + W + 1, 4), pass(i, i + W - 1, 4)); }
    const top = new Map(); for (let i = 0; i < W * H; i++) if (id[i] && d[i] > (top.get(id[i])?.d ?? -1)) top.set(id[i], { d: d[i], i }); for (const [q, t] of top) best[q - 1].push({ v: n, r: t.d / 3 / k, p: [b.x0 + ((t.i % W) + 0.5) / k, b.y0 + (Math.floor(t.i / W) + 0.5) / k] });
  }
  return best;
}

// ---------- one size ----------
// m: {x, y, S, bb, w, h} and brk {i, a, b, g} for a long part drawn with its middle left out: from a to b shrinks to g
const sq = (m, i, v) => { const k = m.brk; return !k || k.i !== i ? v : v <= k.a ? v : v >= k.b ? v - (k.b - k.a) + k.g : k.a + (v - k.a) / (k.b - k.a) * k.g; }, unsq = (m, i, v) => { const k = m.brk; return !k || k.i !== i ? v : v <= k.a ? v : v >= k.a + k.g ? v + (k.b - k.a) - k.g : k.a + (v - k.a) / k.g * (k.b - k.a); };
export const onSheet = (m, p) => [m.x + (sq(m, 0, p[0]) - m.bb[0]) * m.S, m.y + (m.h - sq(m, 1, p[1]) + m.bb[1]) * m.S], offSheet = (m, p) => [unsq(m, 0, m.bb[0] + (p[0] - m.x) / m.S), unsq(m, 1, m.bb[1] + m.h - (p[1] - m.y) / m.S)];
const placed = (x, y, S, bb, brk) => ({ x, y, S, bb, brk, w: bb[2] - bb[0] - (brk?.i === 0 ? brk.b - brk.a - brk.g : 0), h: bb[3] - bb[1] - (brk?.i === 1 ? brk.b - brk.a - brk.g : 0) });
// the pieces of a line on either side of the break, and of a closed outline
const outOf = (pts, k) => { if (!k) return [pts]; const out = []; for (const side of [-1, 1]) { const at = side < 0 ? k.a : k.b, inn = p => side * (p[k.i] - at) >= -1e-9; let cur = null; for (let j = 0; j < pts.length; j++) { const p = pts[j], q = pts[j - 1]; if (j && inn(p) !== inn(q)) { const t = (at - q[k.i]) / (p[k.i] - q[k.i]), x = [q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]; if (inn(p)) { cur = [x]; out.push(cur); } else { cur.push(x); cur = null; } } if (inn(p)) { if (!cur) { cur = []; out.push(cur); } cur.push(p); } } } return out.filter(l => l.length > 1); };
// a closed outline cut to a circle
const inRound = (L, c, r, n = 48) => { for (let k = 0; k < n && L.length; k++) { const a = k / n * 2 * Math.PI, u = [Math.cos(a), Math.sin(a)], far = p => r - (p[0] - c[0]) * u[0] - (p[1] - c[1]) * u[1], o = []; for (let j = 0; j < L.length; j++) { const p = L[j], q = L[(j + 1) % L.length], a0 = far(p), b0 = far(q); if (a0 >= 0) o.push(p); if ((a0 >= 0) !== (b0 >= 0)) { const t = a0 / (a0 - b0); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } L = o; } return L; };
const clipLoop = (L, i, at, side) => { const o = []; for (let j = 0; j < L.length; j++) { const p = L[j], q = L[(j + 1) % L.length], a = side * (p[i] - at) >= 0, b = side * (q[i] - at) >= 0; if (a) o.push(p); if (a !== b) { const t = (at - p[i]) / (q[i] - p[i]); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o; };
// D: the size, m: where its view stands on the sheet {x, y, S, bb}, V: the view's lines, k: how numbers are written
export function drawDim(D, m, V, k) {
  const ops = [], L = anchors(V), at = p => onSheet(m, p), { uf, f1, f2 } = k; let A = grip(D.a, V, L), B = D.b ? grip(D.b, V, L) : null, G = A && (!D.b || B) && !['bc', 'surf', 'note'].includes(D.t) ? dimGeo(D, A, B) : null; const bad = !A || (D.b && !B) || (['ang', 'pl'].includes(D.t) && !G), col = bad ? '#d3342b' : '#111'; let label, geo = {}; if (G) geo.v = G.v; if (!A) A = rawEnd(D.a); if (D.b && !B) B = rawEnd(D.b); G ||= dimGeo(D, A, B) || { v: 0 };
  const line = (x1, y1, x2, y2, w = 0.25) => ops.push({ t: 'line', x1, y1, x2, y2, w }), arrow = (x, y, dx, dy) => ops.push({ t: 'arrow', x, y, dx, dy, ...(k.ah ? { h: k.ah } : {}) });
  const mt = !D.tol && !D.style && D.t !== 'ang' && k.mt ? k.mt : null, words = val => dimText({ ...D, uf, comma: k.comma, mt: mt?.(val, D.t === 'dia' || !!D.dbl || /Ø$/.test(D.pre || '')) }, val, f1), txt = (x, y, val, rot, an) => { const T = words(val); if (k.dual && D.t !== 'ang' && !T.up && !D.tol?.k && !D.style) T.main += f2(val).slice(f1(val).length); label ||= T.main + (T.up ? ` ${T.up} / ${T.lo}` : ''); if (bad) T.main = '? ' + T.main; geo.t = [x, y]; if (k.mt && D.t !== 'ang') geo.mt = k.mt(val, D.t === 'dia' || !!D.dbl || /Ø$/.test(D.pre || '')) || undefined; ops.push({ t: 'dimtxt', x, y, s: 3.2, ...T, rot, an, fill: col }); };
  // one length: its line, two arrows and the number. p, q: the ends on the sheet, u: the way from p to q, r: the angle the number is written at
  const span = (p, q, u, r, val, o = {}) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), T = words(val), w = tw(T.main, 3.2) + (T.up ? Math.max(tw(T.up, 2.56), tw(T.lo, 2.56)) + 0.8 : 0), lev = (D.tp || k.tp || 'above') === 'level', inl = lev || D.tp === 'in', need = inl ? (lev ? w * Math.abs(u[0]) + 5 * Math.abs(u[1]) : w) + 9 : 9, out = D.ar === 'out' || (D.ar !== 'in' && l < (inl ? Math.max(9, need) : 9)), h = out ? -1 : 1, z = out ? 6 : 0, away = D.ar !== 'in' && (inl ? l < need - 4 : l < 7);
    const a0 = [p[0] - u[0] * z, p[1] - u[1] * z], b0 = [q[0] + u[0] * (o.over ?? z), q[1] + u[1] * (o.over ?? z)], m0 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], ra = r * Math.PI / 180; arrow(p[0], p[1], u[0] * h, u[1] * h); if (!o.one) arrow(q[0], q[1], -u[0] * h, -u[1] * h);
    if (away) { line(a0[0], a0[1], b0[0], b0[1]); const c = [q[0] + u[0] * 7, q[1] + u[1] * 7]; if (lev || Math.abs(u[1]) < 0.02) txt(c[0] + (Math.abs(u[0]) < 0.4 ? 1.2 : 0), c[1] + 1.1 + (Math.abs(u[0]) < 0.4 ? u[1] * 2 : 0), val, 0, u[0] < -0.4 ? 'end' : 'start'); else if (Math.abs(u[0]) < 0.02) txt(p[0] + 1.1, Math.min(p[1], q[1]) - 7, val, -90, 'start'); else txt(q[0] + u[0] * 11 + Math.sin(ra) * 1.2, q[1] + u[1] * 11 - Math.cos(ra) * 1.2, val, r, 'middle'); return; }
    if (!inl) { line(a0[0], a0[1], b0[0], b0[1]); txt(m0[0] + Math.sin(ra) * 1.2, m0[1] - Math.cos(ra) * 1.2, val, r, 'middle'); return; }
    const gap = lev ? Math.min(Math.abs(u[0]) > 1e-6 ? (w / 2 + 1.2) / Math.abs(u[0]) : 1e9, Math.abs(u[1]) > 1e-6 ? (T.up ? 3.6 : 2.6) / Math.abs(u[1]) : 1e9) : w / 2 + 1.2; line(a0[0], a0[1], m0[0] - u[0] * gap, m0[1] - u[1] * gap); line(m0[0] + u[0] * gap, m0[1] + u[1] * gap, b0[0], b0[1]); const rt = lev ? 0 : ra; txt(m0[0] - Math.sin(rt) * 1.1, m0[1] + Math.cos(rt) * 1.1, val, lev ? 0 : r, 'middle'); };
  const end = (o = {}) => ({ ops, bad, label, geo: { ...geo, ...o } });
  if (D.t === 'ang') {
    if (!G.C) { const p = at(A.L[0]); txt(p[0], p[1], 0, 0, 'start'); return end(); } const C = at(G.C), u = [G.u[0], -G.u[1]], w = [G.w[0], -G.w[1]], R = Math.max(4, D.off ?? 14), a0 = Math.atan2(u[1], u[0]); let sw = Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]); if (D.g === -1) sw -= Math.sign(sw || 1) * 2 * Math.PI; const g = Math.sign(sw) || 1, P = t => [C[0] + R * Math.cos(t), C[1] + R * Math.sin(t)], tight = Math.abs(sw) * R < 8, pad = tight ? 5 / R : 0;
    for (const [E, d] of [[A.L, u], [B.L, w]]) { const T = E.map(p => { const q = at(p); return (q[0] - C[0]) * d[0] + (q[1] - C[1]) * d[1]; }), hi = Math.max(...T), lo = Math.min(...T), a = R > hi + 0.5 ? [Math.max(hi, 0) + 1, R + 1.5] : R < lo - 0.5 ? [lo - 1, R - 1.5] : null; if (a) line(C[0] + d[0] * a[0], C[1] + d[1] * a[0], C[0] + d[0] * a[1], C[1] + d[1] * a[1], 0.18); }
    const n = Math.max(6, Math.ceil(Math.abs(sw) / 0.05)), arc = (s, e) => ops.push({ t: 'vec', w: 0.25, L: [Array.from({ length: n + 1 }, (_, i) => P(s + (e - s) * i / n))] }); if (tight) { arc(a0 - g * pad, a0); arc(a0 + sw, a0 + sw + g * pad); arc(a0, a0 + sw); } else arc(a0, a0 + sw);
    for (const [t, d] of [[a0, g], [a0 + sw, -g]]) { const q = P(t), e = tight ? -d : d, h = t + e * 1.5 / R; arrow(q[0], q[1], -Math.sin(h) * e, Math.cos(h) * e); } const am = tight ? a0 + sw + g * (pad + 4 / R) : a0 + sw / 2, r = R + (tight ? 0 : 3.4 + 1.6 * Math.abs(Math.cos(am))), p = [C[0] + r * Math.cos(am), C[1] + r * Math.sin(am) + 1.1]; txt(p[0], p[1], G.v, 0, 'middle'); return end({ C, R, d: [G.d[0], -G.d[1]], e: [G.e[0], -G.e[1]] });
  }
  const pa = A.p, a = at(pa), pb = D.t === 'pl' ? G.foot || pa : B?.p, b = pb && at(pb), at0 = D.a.L ? a : dimAt({ ...D, a: A }, [a[0] - m.x, a[1] - m.y], m.w * m.S, m.h * m.S, m.S); if (!D.a.L) { at0[0] += m.x; at0[1] += m.y; }
  if (D.t === 'bc') { label = 'Bolt circle Ø' + f1(2 * D.r); const n = 72, R = D.r * m.S; ops.push({ t: 'vec', w: 0.18, dash: '7 1.2 1.2 1.2', L: [Array.from({ length: n + 1 }, (_, j) => [a[0] + R * Math.cos(j / n * 2 * Math.PI), a[1] + R * Math.sin(j / n * 2 * Math.PI)])] }); return end(); }
  if (D.t === 'surf' || D.t === 'note') label = String(D.txt || '').split('\n')[0];
  if (D.t === 'surf') { const [x, y] = D.d ? [a[0] + D.d[0] * m.S, a[1] - D.d[1] * m.S] : a, up = D.up ?? 1, X = (u, v) => up ? [x + u, y - v] : [x + v, y - u], K = [[-1.7, 2.9], [0, 0], [3.4, 5.8]].map(q => X(...q)), Q = [[-1.7, 2.9], [1.7, 2.9]].map(q => X(...q)); ops.push({ t: 'vec', w: 0.3, L: [K, Q, [[3.4, 5.8], [11, 5.8]].map(q => X(...q))] }); const T = X(4, 3.1); ops.push({ t: 'dimtxt', x: T[0], y: T[1], s: 2.6, main: D.txt || '', rot: up ? 0 : -90, an: 'start', fill: col }); return end(); }
  // welding symbol: what is below the line is on the side the arrow touches, above it the other side; size on the left, length on the right
  if (D.t === 'note' && D.wld) { const W = D.wld, r0 = A.k === 'c' ? (A.r || 0) * m.S : 0, [tx, ty] = at0, p = D.d ? [a[0] + D.d[0] * m.S, a[1] - D.d[1] * m.S] : a, l = Math.hypot(tx - p[0], ty - p[1]) || 1, u = [(tx - p[0]) / l, (ty - p[1]) / l], q = [p[0] + u[0] * r0, p[1] + u[1] * r0], s = tx >= p[0] ? 1 : -1, cw = t => String(t || '').length * 1.75, size = String(W.size || '').trim(), len = String(W.len || '').trim(), tail = String(W.tail || '').trim();
    const bw = W.k === 'plug' ? 5 : 3.6, R = Math.max(18, 5 + cw(size) + 1 + bw + 1 + cw(len) + 4), xl = s > 0 ? tx : tx - R, cx = xl + (s > 0 ? 5 : 3) + cw(size) + 1, vec = L => ops.push({ t: 'vec', w: 0.3, L });
    line(q[0], q[1], tx, ty, 0.2); arrow(q[0], q[1], u[0], u[1]); line(tx, ty, tx + R * s, ty, 0.3);
    for (const g of W.side === 'both' ? [1, -1] : W.side === 'other' ? [-1] : [1]) { const y = v => ty + g * v, c = cx + bw / 2; vec({ fillet: [[[cx, ty], [cx, y(3.6)], [cx + 3.6, ty]]], square: [[[c - 0.7, ty], [c - 0.7, y(3.6)]], [[c + 0.7, ty], [c + 0.7, y(3.6)]]], v: [[[c - 2, y(3.6)], [c, ty], [c + 2, y(3.6)]]], bevel: [[[c - 1.2, y(3.6)], [c - 1.2, ty], [c + 1.8, y(3.6)]]], plug: [[[cx, ty], [cx, y(2.8)], [cx + 5, y(2.8)], [cx + 5, ty]]] }[W.k] || [[[cx, ty], [cx, y(3.6)], [cx + 3.6, ty]]]); const by = g > 0 ? ty + 3.4 : ty - 1; if (size) ops.push({ t: 'dimtxt', x: cx - 1, y: by, s: 2.8, main: size, an: 'end', fill: col }); if (len) ops.push({ t: 'dimtxt', x: cx + bw + 1, y: by, s: 2.8, main: len, an: 'start', fill: col }); }
    if (W.round) vec([Array.from({ length: 25 }, (_, i) => [tx + 1.5 * Math.cos(i * Math.PI / 12), ty + 1.5 * Math.sin(i * Math.PI / 12)])]);
    if (W.site) vec([[[tx, ty], [tx, ty - 8], [tx + 3.4 * s, ty - 6.6], [tx, ty - 5.2]], ...Array.from({ length: 9 }, (_, i) => { const k = -1.2 + i * 0.3; return [[tx, ty - 6.6 + k], [tx + 3.4 * s * (1 - Math.abs(k) / 1.4), ty - 6.6 + k]]; })]);
    if (tail) { const e = tx + R * s; vec([[[e + 3 * s, ty - 3], [e, ty], [e + 3 * s, ty + 3]]]); ops.push({ t: 'dimtxt', x: e + 3.6 * s, y: ty + 1, s: 2.8, main: tail, an: s > 0 ? 'start' : 'end', fill: col }); }
    label = `Weld ${size}`.trim(); return end(); }
  if (D.t === 'note') { const q0 = A.k === 'c' ? (A.r || 0) * m.S : 0, [tx, ty] = at0, p = D.d ? [a[0] + D.d[0] * m.S, a[1] - D.d[1] * m.S] : a, l = Math.hypot(tx - p[0], ty - p[1]) || 1, u = [(tx - p[0]) / l, (ty - p[1]) / l], q = [p[0] + u[0] * q0, p[1] + u[1] * q0], s = tx >= p[0] ? 1 : -1; line(q[0], q[1], tx, ty, 0.2); line(tx, ty, tx + 3 * s, ty, 0.2); arrow(q[0], q[1], u[0], u[1]); String(D.txt || '').split('\n').forEach((t, j) => ops.push({ t: 'dimtxt', x: tx + 4 * s, y: ty + 1.1 + j * 4.2, s: 3, main: (bad && !j ? '? ' : '') + t, an: s > 0 ? 'start' : 'end', fill: col })); return end(); }
  if (D.t === 'dia' && D.ld === 'lin') { const R = (A.r ?? D.a.r) * m.S, y = at0[1], x1 = a[0] - R, x2 = a[0] + R, s = Math.sign(y - a[1]) || 1; for (const x of [x1, x2]) line(x, a[1] + s, x, y + s * 1.5, 0.18); span([x1, y], [x2, y], [1, 0], 0, 2 * (A.r ?? D.a.r)); return end(); }
  if (D.t === 'dia' || D.t === 'rad') { const r = A.r ?? D.a.r, R = r * m.S, [tx, ty] = at0, l = Math.hypot(tx - a[0], ty - a[1]) || 1, u = [(tx - a[0]) / l, (ty - a[1]) / l], e = [a[0] + u[0] * R, a[1] + u[1] * R], s = tx >= a[0] ? 1 : -1, inn = l < R; line(e[0], e[1], tx, ty); line(tx, ty, tx + 4 * s, ty); const two = D.ld === 'two' && D.t === 'dia', flip = (D.ar === 'in' || two) && !inn ? -1 : D.ar === 'out' && inn ? 1 : inn ? -1 : 1; if (two || (D.ar === 'in' && !inn)) { const g = two ? -R : D.t === 'rad' ? 0 : -R * 0.2; line(e[0], e[1], a[0] + u[0] * g, a[1] + u[1] * g); if (two) arrow(a[0] - u[0] * R, a[1] - u[1] * R, u[0], u[1]); } arrow(e[0], e[1], flip * u[0], flip * u[1]); txt(tx + 5 * s, ty + 1.1, D.t === 'dia' ? 2 * r : r, 0, s > 0 ? 'start' : 'end'); return end(); }
  if (D.t === 'ox' || D.t === 'oy') { const X = D.t === 'ox', c = b || a, o = dimAt({ ...D, t: X ? 'h' : 'v', a: { p: pa } }, [c[0] - m.x, c[1] - m.y], m.w * m.S, m.h * m.S, m.S); if (X) { const y = o[1] + m.y, s = Math.sign(y - c[1]) || 1; line(c[0], c[1] + s, c[0], y, 0.18); txt(c[0] + 1.1, y + s, G.v, -90, s > 0 ? 'end' : 'start'); } else { const x = o[0] + m.x, s = Math.sign(x - c[0]) || 1; line(c[0] + s, c[1], x, c[1], 0.18); txt(x + s, c[1] + 1.1, G.v, 0, s > 0 ? 'start' : 'end'); } return end(); }
  if (D.t === 'h') { const y = at0[1], x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]); for (const q of [a, b]) { const s = Math.sign(y - q[1]) || 1; line(q[0], q[1] + s, q[0], y + s * 1.5, 0.18); } span([x1, y], [x2, y], [1, 0], 0, G.v); return end(); }
  if (D.t === 'v') { const x = at0[0], y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]); for (const q of [a, b]) { const s = Math.sign(x - q[0]) || 1; line(q[0] + s, q[1], x + s * 1.5, q[1], 0.18); } span([x, y1], [x, y2], [0, 1], -90, G.v); return end(); }
  { // straight between two points, or square from a point to a line
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), e = D.t === 'pl' && G.e ? [G.e[0], -G.e[1]] : null, u = l > 1e-6 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : e ? [-e[1], e[0]] : [1, 0], n = [-u[1], u[0]], o = D.off ?? 12, p = [a[0] + n[0] * o, a[1] + n[1] * o], q = [b[0] + n[0] * o, b[1] + n[1] * o], s = Math.sign(o) || 1;
    if (Math.abs(o) > 1.2) { line(a[0] + n[0] * s, a[1] + n[1] * s, p[0] + n[0] * s * 1.5, p[1] + n[1] * s * 1.5, 0.18); let g = [b[0] + n[0] * s, b[1] + n[1] * s]; if (e) { const T = B.L.map(at).map(z => [(z[0] - b[0]) * n[0] + (z[1] - b[1]) * n[1], z]).sort((x, y) => x[0] - y[0]), z = s > 0 ? T[1] : T[0], far = s * z[0]; if (far >= s * o) g = null; else { const f = s * (Math.max(far, far < 0 ? far : 0) + 1); g = [b[0] + n[0] * f, b[1] + n[1] * f]; } } if (g) line(g[0], g[1], q[0] + n[0] * s * 1.5, q[1] + n[1] * s * 1.5, 0.18); }
    let r = Math.atan2(u[1], u[0]) * 180 / Math.PI; if (r > 90.001 || r <= -90.001) r += 180; if (Math.abs(r - 90) < 0.01) r = -90; span(p, q, u, r, G.v, D.dbl ? { one: 1, over: 5 } : {}); return end({ n });
  }
}
// other ends for a size line: open arrow, slash, dot
const headOf = p => { const n = [-p.dy, p.dx], at = (l, w) => [p.x + p.dx * l + n[0] * w, p.y + p.dy * l + n[1] * w]; return p.h === 'dot' ? { r: 0.7 } : p.h === 'slash' ? [at(-1.2, -1.2), at(1.2, 1.2)] : [at(2.8, 0.75), [p.x, p.y], at(2.8, -0.75)]; };
// the look of a few lines and words as SVG, for a preview over the sheet
export const opsSVG = ops => sheetSVG({ W: 1, H: 1, ops }).replace(/^<svg[^>]*><rect[^>]*\/>/, '').replace(/<\/svg>$/, '');

// ---------- title block ----------
// rows of boxes. f: what a box shows, l: its small heading, w: its share of the row, big: large text, v: words of its own
export const TBF = { title: ['Title', 'TITLE'], partno: ['Part or drawing number', 'PART / DWG NO.'], rev: ['Revision', 'REV'], material: ['Material', 'MATERIAL'], finish: ['Finish', 'FINISH'], mass: ['Mass', 'MASS (EST.)'], scale: ['Scale', 'SCALE'], units: ['Units', 'UNITS'], sheet: ['Sheet number and size', 'SHEET'], no: ['Sheet number', 'SHEET'], size: ['Sheet size', 'SIZE'], drawn: ['Drawn by', 'DRAWN'], date: ['Date', 'DATE'], checked: ['Checked by', 'CHECKED'], checkedD: ['Date checked', 'DATE'], approved: ['Approved by', 'APPROVED'], approvedD: ['Date approved', 'DATE'], project: ['Project', 'PROJECT'], company: ['Company', 'COMPANY'], address: ['Address', ''], tol: ['General tolerances', 'UNLESS STATED OTHERWISE'], proj: ['Projection symbol', 'THIRD ANGLE'], logo: ['Logo', ''], text: ['Your own words', ''] };
const row = (h, ...c) => ({ h, c: c.map(q => typeof q === 'string' ? { f: q } : q) });
export const TB0 = { n: 'Standard', w: 0, rows: [row(14, { f: 'title', big: 1 }), row(9.3, 'partno', 'material', 'mass'), row(9.3, 'scale', 'units', 'sheet'), row(9.4, 'drawn', 'date', 'proj')] };
export const TBS = [TB0,
  { n: 'Full', w: 190, rows: [row(13, { f: 'logo', w: 0.8 }, { f: 'company', w: 2.2, big: 1 }), row(17, { f: 'tol', w: 1.3 }, { f: 'title', w: 1.7, big: 1 }), row(9, 'partno', { f: 'rev', w: 0.35 }, { f: 'size', w: 0.55 }, { f: 'sheet', w: 0.8 }), row(9, 'material', 'finish', 'mass'), row(9, 'drawn', { f: 'date', w: 0.7 }, 'checked', { f: 'checkedD', w: 0.7 }), row(9, 'approved', { f: 'approvedD', w: 0.7 }, { f: 'scale', w: 0.7 }, { f: 'units', w: 0.5 }, { f: 'proj', w: 1 })] },
  { n: 'Strip', w: 260, rows: [row(10, { f: 'title', w: 2.4, big: 1 }, 'partno', { f: 'rev', w: 0.4 }, 'material'), row(8, 'drawn', 'date', { f: 'scale', w: 0.7 }, { f: 'units', w: 0.5 }, 'sheet', 'proj')] },
  { n: 'None', w: 0, rows: [] }];
const tbVal = (c, m, S) => { const T = m.tbv || {}, sz = ((SHEETS[m.sheet] || [])[2] || '').replace(/ \(.*/, ''); switch (c.f) { case 'title': return m.title || 'Untitled'; case 'partno': return m.partNo || '—'; case 'rev': return m.rev || '—'; case 'material': return m.material || '—'; case 'mass': return m.mass || '—'; case 'scale': return m.views && !['front', 'top', 'right', 'section'].some(k => m.views[k]) && !m.more?.length ? 'Not to scale' : scaleLabel(S); case 'units': return m.ul === 'in' ? 'inch' : m.ul || 'mm'; case 'sheet': return (m.no ? `${m.no[0]} of ${m.no[1]}  ·  ` : '') + sz; case 'no': return m.no ? `${m.no[0]} of ${m.no[1]}` : '1 of 1'; case 'size': return sz; case 'drawn': return m.drawnBy || '—'; case 'date': return m.date || ''; case 'project': return m.project || ''; case 'text': return c.v || ''; default: return T[c.f] || ''; } };
function tbCell(ops, x, y, w, h, c, m, o) {
  const F = TBF[c.f] || ['', ''], hd = c.l ?? (c.f === 'partno' && m.rev && !m.tb?.rows.some(r => r.c.some(q => q.f === 'rev')) ? F[1] + '  ·  REV ' + m.rev : c.f === 'proj' && m.first ? 'FIRST ANGLE' : F[1]); ops.push({ t: 'gstart', id: o.id, still: 1 }, { t: 'rect', x, y, w, h, w2: 0.25, fill: '#fff' }); if (hd) ops.push({ t: 'text', x: x + 1.5, y: y + 3.4, s: 2.1, txt: hd, fill: '#5f6670', clip: w - 2 });
  if (c.f === 'proj') { const k = Math.min(1, (w - (hd ? 24 : 6)) / 31, (h - 1) / 9), sx = x + w - 27 * k - 2, sy = y + h / 2; if (k > 0.35) ops.push({ t: 'poly', pts: (([a, b]) => [[sx, sy - a * k], [sx + 10 * k, sy - b * k], [sx + 10 * k, sy + b * k], [sx, sy + a * k]])(m.first ? [2.25, 4.5] : [4.5, 2.25]), w: 0.3 }, { t: 'circle', x: sx + 20 * k, y: sy, r: 4.5 * k, w: 0.3 }, { t: 'circle', x: sx + 20 * k, y: sy, r: 2.25 * k, w: 0.3 }); } /* a cone seen from the side and from its end: in third angle its small end faces the circles, in first angle its large end does */
  else if (c.f === 'logo') { const L = m.tbv?.logo; if (L?.src) { const k = Math.min((w - 3) / L.w, (h - 3) / L.h), a = L.w * k, b = L.h * k; ops.push({ t: 'img', x: x + (w - a) / 2, y: y + (h - b) / 2, w: a, h: b, src: L.src }); } else ops.push({ t: 'text', x: x + 1.5, y: y + h - 2.2, s: 2.4, txt: '', fill: '#5f6670' }); }
  else { const L = String(tbVal(c, m, o.S)).split('\n'), top = hd ? 4.2 : 1.2, big = c.big ? 5 : 3.1; if (L.length < 2) { const sz = Math.min(big, h - top - 1.4); ops.push({ t: 'text', x: x + 1.5, y: y + h - (h - top > 12 ? (h - top) / 2 - 1.2 : 2.2), s: sz, txt: L[0], bold: !!c.big, clip: w - 3 }); } else { const st = Math.min(3.6, (h - top - 0.8) / L.length), sz = Math.min(c.big ? 4 : 2.8, st * 0.84); L.forEach((t, i) => ops.push({ t: 'text', x: x + 1.5, y: y + top + st * (i + 0.8), s: sz, txt: t, bold: !!c.big && !i, clip: w - 3 })); } }
  ops.push({ t: 'gend' });
}

// ---------- frames of geometric tolerances ----------
// the characteristic symbols drawn as lines, so they look the same on every device and in every file. y runs down, 1 = the height of a symbol
const arcPts = (cx, cy, r, a, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }), ring = (r, cx = 0, cy = 0) => arcPts(cx, cy, r, 0, 360, 36);
const SYM = { '⌖': [ring(0.3), [[-0.52, 0], [0.52, 0]], [[0, -0.52], [0, 0.52]]], '⏥': [[[-0.55, 0.3], [-0.2, -0.3], [0.55, -0.3], [0.2, 0.3], [-0.55, 0.3]]], '⏤': [[[-0.52, 0], [0.52, 0]]], '○': [ring(0.38)], '⌭': [ring(0.26), [[-0.456, 0.33], [-0.009, -0.564]].map(p => [p[0], p[1]]), [[0.009, 0.564], [0.456, -0.33]]], '⌒': [arcPts(0, 0.2, 0.46, 180, 360)], '⌓': [[...arcPts(0, 0.2, 0.46, 180, 360), [-0.46, 0.2]]], '⟂': [[[0, 0.4], [0, -0.45]], [[-0.48, 0.4], [0.48, 0.4]]], '∥': [[[-0.38, 0.42], [-0.02, -0.42]], [[0.02, 0.42], [0.38, -0.42]]], '∠': [[[0.5, 0.36], [-0.5, 0.36], [0.4, -0.36]]], '◎': [ring(0.42), ring(0.2)], '⌯': [[[-0.26, -0.26], [0.26, -0.26]], [[-0.5, 0], [0.5, 0]], [[-0.26, 0.26], [0.26, 0.26]]], '↗': [[[-0.32, 0.42], [0.22, -0.26]]], '⌰': [[[-0.62, 0.42], [-0.12, -0.26]], [[-0.06, 0.42], [0.44, -0.26]], [[-0.62, 0.42], [-0.06, 0.42]]] };
const TIPS = { '↗': [[0.35, -0.42, 0.22, -0.26]], '⌰': [[0, -0.42, -0.12, -0.26], [0.56, -0.42, 0.44, -0.26]] };
function frameOps(g) {
  const H = 6.5, rows = [g, ...(g.t2 ? [{ sym: g.sym, ...g.t2 }] : [])], up = g.pre ? 4.6 : 0, wide = t => tw(t, 3.2) || t.length * 1.9;
  // a run of words and ringed letters
  const run = t => { const L = []; for (const c of String(t)) { const m = 'ⓂⓁⓈⓅⒻⓉⓊ'.indexOf(c); if (m >= 0) L.push({ r: 'MLSPFTU'[m] }); else if (L.length && L.at(-1).s != null) L.at(-1).s += c; else L.push({ s: c }); } return L; }, wOf = L => L.reduce((s, q) => s + (q.r ? 5 : wide(q.s)), 0);
  const T = rows.map(q => { const tol = run((q.dia ? 'Ø' : '') + (q.tol || '') + (q.mod ? ' ' + q.mod : '') + (q.mod === 'Ⓟ' && q.ph ? ' ' + q.ph : '')), D = String(q.dat || '').split(/[|,\s]+/).filter(Boolean).map(run); return { tol, D, tw: Math.max(11, wOf(tol) + 3), dw: D.map(d => Math.max(7, wOf(d) + 3)) }; }), same = rows.length > 1, tolW = Math.max(...T.map(q => q.tw)), dW = i => Math.max(...T.map(q => q.dw[i] || 0)), w = 8 + tolW + Math.max(...T.map(q => q.dw.reduce((s, _, i) => s + dW(i), 0)));
  const at = (x, y) => { const O = [], cell = (cx, cy, cw, L) => { O.push({ t: 'rect', x: cx, y: cy, w: cw, h: H, w2: 0.3, fill: '#fff' }); let u = cx + (cw - wOf(L)) / 2; for (const q of L) { if (q.r) { O.push({ t: 'circle', x: u + 2.5, y: cy + H / 2, r: 2.1, w: 0.25 }, { t: 'text', x: u + 2.5, y: cy + H / 2 + 0.95, s: 2.7, txt: q.r, a: 'middle' }); u += 5; } else { O.push({ t: 'text', x: u, y: cy + 4.45, s: 3.2, txt: q.s }); u += wide(q.s); } } };
    if (g.pre) O.push({ t: 'text', x, y: y - 1.6, s: 3.2, txt: g.pre }); O.push({ t: 'rect', x, y, w: 8, h: H * T.length, w2: 0.3, fill: '#fff' }); { const cx = x + 4, cy = y + H * T.length / 2, z = 4.4, S = SYM[g.sym] || SYM['⌖']; O.push({ t: 'vec', w: 0.32, L: S.map(l => l.map(p => [cx + p[0] * z, cy + p[1] * z])) }); for (const [a, b, c, d] of TIPS[g.sym] || []) { const l = Math.hypot(a - c, b - d), u = [(a - c) / l, (b - d) / l]; O.push({ t: 'fill', pts: [[a, b], [c - u[1] * 0.13, d + u[0] * 0.13], [c + u[1] * 0.13, d - u[0] * 0.13]].map(p => [cx + p[0] * z, cy + p[1] * z]) }); } }
    T.forEach((q, i) => { const cy = y + i * H; let cx = x + 8; cell(cx, cy, tolW, q.tol); cx += tolW; q.D.forEach((d, j) => { cell(cx, cy, dW(j), d); cx += dW(j); }); }); if (g.post) O.push({ t: 'text', x, y: y + H * T.length + 4, s: 3.2, txt: g.post }); return O; };
  return { w, h: H * T.length + (g.post ? 5 : 0), up, at, same };
}
