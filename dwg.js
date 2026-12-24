// 2D drawings: third-angle orthographic views with visible edges and silhouettes, overall dimensions, title block, BOM table.
import * as THREE from 'three';

export const SHEETS = { 'ANSI-A': [279.4, 215.9, 'ANSI A (11 × 8.5 in)'], 'ANSI-B': [431.8, 279.4, 'ANSI B (17 × 11 in)'], A4: [297, 210, 'A4'], A3: [420, 297, 'A3'] };
const SCALES = [10, 5, 4, 2, 1, 0.5, 0.25, 0.2, 0.1, 0.05];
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
    let err = 0, inward = 0, angs = [];
    for (const t of reg) { const v = tv[3 * t]; const X = P[3 * v], Y = P[3 * v + 1]; err = Math.max(err, Math.abs(Math.hypot(X - cx, Y - cy) - r)); const mx = (P[3 * tv[3 * t]] + P[3 * tv[3 * t + 1]] + P[3 * tv[3 * t + 2]]) / 3, my = (P[3 * tv[3 * t] + 1] + P[3 * tv[3 * t + 1] + 1] + P[3 * tv[3 * t + 2] + 1]) / 3; inward += (N[3 * t] * (cx - mx) + N[3 * t + 1] * (cy - my)) > 0 ? 1 : -1; angs.push(Math.atan2(my - cy, mx - cx)); }
    if (!(r > 0.2) || err > Math.max(0.05, r * 0.04)) continue;
    angs.sort((a, b2) => a - b2); let gap = 0; for (let i = 0; i < angs.length; i++) gap = Math.max(gap, (i ? angs[i] - angs[i - 1] : angs[0] + 2 * Math.PI - angs[angs.length - 1])); if (gap > 1.2) continue; // must go most of the way round
    cyl.push({ x: cx, y: cy, d: 2 * r, z0, z1, hole: inward > 0 });
  }
  // group coaxial cylinders
  const holes = [];
  for (const c of cyl.filter(c => c.hole)) { let h = holes.find(h => Math.hypot(h.x - c.x, h.y - c.y) < 0.02); if (!h) { h = { x: c.x, y: c.y, steps: [] }; holes.push(h); } h.steps.push(c); }
  for (const h of holes) h.steps.sort((a, b) => b.z1 - a.z1);
  // a hole is through when nothing solid crosses its axis within it or just past its ends (far enough to see a drill point)
  if (holes.length) for (const h of holes) {
    const z0 = Math.min(...h.steps.map(s => s.z0)), z1 = Math.max(...h.steps.map(s => s.z1)), e = 0.35 * Math.min(...h.steps.map(s => s.d)) + 0.05; h.thru = true;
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
export function renderView(objs, name, pxPerMm, shaded, clip) {
  const view = VIEWS[name]; const b = projectBox(objs, view);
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
    const mat = shaded ? new THREE.MeshLambertMaterial({ color: new THREE.Color(o.color).lerp(new THREE.Color(0xffffff), 0.35), polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 })
      : new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, clippingPlanes: cp });
    g.add(new THREE.Mesh(o.geo, mat));
    const inv = new THREE.Matrix3().setFromMatrix4(o.matrix).invert();
    const dl = b.d.clone().applyMatrix3(inv).normalize();
    g.add(new THREE.LineSegments(lineGeo(o.ed, dl), new THREE.LineBasicMaterial({ color: 0x111111, clippingPlanes: cp })));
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
  const L = [], seen = new Set(), put = (p, k, r) => { const q = k + p.map(v => v.toFixed(3)); if (seen.has(q)) return; seen.add(q); L.push({ p, k, r }); };
  for (const c of [...view.vis, ...view.hid]) { if (c.k === 'c') put(c.c, 'c', c.r); if (!c.full) { put(c.pts[0], 'e'); put(c.pts[c.pts.length - 1], 'e'); } } return L;
}
// find the same point again after the model changed; null when it is gone
export function hold(ref, view, list) {
  const b = view.bb, o = ref.bb, size = Math.hypot(b[2] - b[0], b[3] - b[1]); let best = null, bs = Infinity;
  for (const c of list) { if (c.k !== ref.k) continue; let s = c.k === 'c' && ref.r ? 1e-3 * Math.abs(c.r - ref.r) : 0; for (let i = 0; i < 2; i++) { const p = ref.p[i], x = c.p[i], w = o[i + 2] - o[i] || 1; s += Math.min(Math.abs(x - p), Math.abs(x - b[i] - (p - o[i])), Math.abs(b[i + 2] - x - (o[i + 2] - p)), Math.abs(x - (b[i] + (p - o[i]) / w * (b[i + 2] - b[i])))); } if (s < bs) { bs = s; best = c; } }
  return best && bs < 0.02 * size + 0.02 ? best : null;
}
export function dimText(d, v, f) {
  const n = f(v), t = d.tol || {}, pre = (d.pre ? d.pre + ' ' : '') + (d.t === 'dia' ? 'Ø' : d.t === 'rad' ? 'R' : ''); const num = x => parseFloat(x), sg = x => (num(x) > 0 ? '+' : num(x) < 0 ? '' : '') + x;
  if (t.k === 'sym' && t.up) return { main: `${pre}${n} ±${t.up}` }; if (t.k === 'dev' && (t.up || t.lo)) return { main: pre + n, up: sg(t.up || '0'), lo: sg(t.lo || '0') };
  if (t.k === 'lim' && (t.up || t.lo)) { const dp = Math.max(...[n, t.up || '0', t.lo || '0'].map(s => (String(s).split('.')[1] || '').length)); const u = d.uf || 1; return { main: pre, up: (v / u + (num(t.up) || 0)).toFixed(dp), lo: (v / u + (num(t.lo) || 0)).toFixed(dp) }; }
  return { main: d.style === 'ref' ? `(${pre}${n})` : pre + n };
}
const clipTo = (pts, c, r) => { // parts of a polyline inside a circle
  const out = []; let cur = null; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], fx = a[0] - c[0], fy = a[1] - c[1], A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - r * r, D = B * B - 4 * A * C; if (A < 1e-14 || D <= 0) { cur = null; continue; } const s = Math.sqrt(D), t0 = Math.max(0, (-B - s) / 2 / A), t1 = Math.min(1, (-B + s) / 2 / A); if (t0 >= t1) { cur = null; continue; } const P = t => [a[0] + dx * t, a[1] + dy * t]; if (cur && t0 === 0) cur.push(P(t1)); else { cur = [P(t0), P(t1)]; out.push(cur); } if (t1 < 1) cur = null; } return out;
};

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
export function composeSheet(objs, meta) {
  const [SW, SH] = SHEETS[meta.sheet] || SHEETS['ANSI-B']; const ops = [];
  const uf = meta.uf || 1; const dec = meta.dec ?? (uf > 1 ? 3 : 2); const f1 = v => { v /= uf; return uf > 1 ? v.toFixed(dec) : String(+v.toFixed(dec)); }; const f2 = v => meta.dual ? `${f1(v)} [${uf > 1 ? +v.toFixed(2) : (v / 25.4).toFixed(3)}]` : f1(v); const PR = meta.proj?.views, maps = {};
  const M = 10; ops.push({ t: 'rect', x: M, y: M, w: SW - 2 * M, h: SH - 2 * M, w2: 0.6 });
  const TBW = Math.min(180, SW * 0.45), TBH = 42; const tbx = SW - M - TBW, tby = SH - M - TBH;
  const bom = meta.bom || []; const rowH = 6; const bomH = bom.length ? (bom.length + 1) * rowH : 0;
  const ext = n => PR?.[n] ? { w: PR[n].bb[2] - PR[n].bb[0], h: PR[n].bb[3] - PR[n].bb[1] } : viewExtent(objs, n);
  const fr = ext('front'), tp = ext('top'), rt = ext('right');
  const v = meta.views; const gap = 18;
  const areaW = SW - 2 * M - 20, areaH = SH - 2 * M - TBH - 16;
  const needW = (v.front || v.top ? fr.w : 0) + (v.right ? rt.w : 0) + (v.section ? fr.w : 0) , needH = (v.front || v.right ? fr.h : 0) + (v.top ? tp.h : 0);
  const nGapW = 1 + (v.right ? 1 : 0) + (v.section ? 1 : 0) + 1, nGapH = 1 + (v.top ? 1 : 0) + 1;
  const isoShare = v.iso ? (v.section ? 0.8 : 0.74) : 1;
  const fitS = Math.min((areaW * isoShare - nGapW * gap) / Math.max(needW, 1), (areaH - nGapH * gap) / Math.max(needH, 1));
  const S = meta.scale === 'auto' ? (SCALES.find(s => s <= fitS) || 0.02) : +meta.scale;
  const ppm = Math.min(9 * S, 2600 / Math.max(fr.w, tp.w, rt.w, fr.h, 1)); // render px per model mm
  const x0 = M + 10 + gap, yBase = M + 8 + (v.top ? tp.h * S + gap : 0) + gap; // front view top-left
  const fw = fr.w * S, fh = fr.h * S;
  const vec = (V, x, y, only) => { const m = p => [x + (p[0] - V.bb[0]) * S, y + (V.bb[3] - p[1]) * S], put = (L, w, dash) => L.length && ops.push({ t: 'vec', w, dash, L: L.map(c => c.pts.map(m)) });
    if (V.sec) V.sec.forEach((s, i) => ops.push({ t: 'hatch', L: s.loops.map(l => l.map(m)), a: s.i % 2 ? -45 : 45, gap: 2.2 + (s.i % 3) * 0.5 })); if (!only) put(V.hid, 0.25, '2.2 1'); put(V.smooth, 0.13); put(V.vis, 0.5); };
  const place = (name, x, y, shaded) => { if (PR?.[name] && !shaded) { maps[name] = { x, y, S, bb: PR[name].bb }; vec(PR[name], x, y); return; } const r = renderView(objs, name, ppm, shaded); const pw = r.w * S, ph = r.h * S; ops.push({ t: 'img', x: x - (pw - r.ext.w * S) / 2, y: y - (ph - r.ext.h * S) / 2, w: pw, h: ph, src: r.url }); return r; };
  const auto = meta.auto !== false; if (v.front) { place('front', x0, yBase); if (auto) { dimH(ops, x0, x0 + fw, yBase + fh + 10, yBase + fh, f2(fr.w)); dimV(ops, yBase, yBase + fh, x0 - 10, x0, f2(fr.h)); } ops.push({ t: 'text', x: x0 + fw / 2, y: yBase + fh + 19, s: 3, txt: 'FRONT', a: 'middle' }); }
  if (v.top) { const ty = yBase - gap - tp.h * S; place('top', x0, ty); if (auto) dimV(ops, ty, ty + tp.h * S, x0 - 10, x0, f2(tp.h)); ops.push({ t: 'text', x: x0 + tp.w * S / 2, y: ty - 4, s: 3, txt: 'TOP', a: 'middle' }); }
  let rEnd = x0 + fw;
  if (v.right) { const rx = x0 + fw + gap + 6; place('right', rx, yBase); if (auto) dimH(ops, rx, rx + rt.w * S, yBase + fh + 10, yBase + fh, f2(rt.w)); ops.push({ t: 'text', x: rx + rt.w * S / 2, y: yBase + fh + 19, s: 3, txt: 'RIGHT', a: 'middle' }); rEnd = rx + rt.w * S; }
  const bx4 = (n, q) => PR?.[n] ? { x0: PR[n].bb[0], y0: PR[n].bb[1], x1: PR[n].bb[2], y1: PR[n].bb[3] } : projectBox(objs, VIEWS[n]); const tb = v.top || v.section ? bx4('top') : { x0: 0, y0: 0, x1: 0, y1: 0 };
  if (v.section) {
    const yc = meta.secPos ?? (tb.y0 + tb.y1) / 2; const sx = rEnd + gap + 6;
    if (PR?.section) { maps.section = { x: sx, y: yBase, S, bb: PR.section.bb }; vec(PR.section, sx, yBase, true); } else { const r = renderView(objs, 'front', ppm, false, { n: [0, 1, 0], c: -yc }); const pw = r.w * S, ph = r.h * S;
    ops.push({ t: 'img', x: sx - (pw - r.ext.w * S) / 2, y: yBase - (ph - r.ext.h * S) / 2, w: pw, h: ph, src: r.url }); }
    ops.push({ t: 'text', x: sx + fw / 2, y: yBase + fh + 19, s: 3.2, txt: 'SECTION A–A', a: 'middle', bold: true }); rEnd = sx + fw;
    if (v.top) { // cutting-plane line on the top view
      const ty = yBase - gap - tp.h * S; const ly = ty + (tb.y1 - yc) * S; const xa = x0 - 5, xb = x0 + tp.w * S + 5;
      ops.push({ t: 'line', x1: xa, y1: ly, x2: xb, y2: ly, w: 0.45, dash: '6 1.5 1.5 1.5' });
      for (const xx of [xa, xb]) { ops.push({ t: 'line', x1: xx, y1: ly, x2: xx, y2: ly - 6, w: 0.35 }, { t: 'arrow', x: xx, y: ly - 6, dx: 0, dy: 1 }, { t: 'text', x: xx, y: ly - 8, s: 3.5, txt: 'A', a: 'middle', bold: true }); }
    }
  }
  // centre marks and hole callouts on the top view
  if (v.top && (meta.holes?.length || meta.taps?.some(t => t.taper))) { meta.holes = meta.holes || [];
    const ty = yBase - gap - tp.h * S; const map = (X, Y) => [x0 + (X - tb.x0) * S, ty + (tb.y1 - Y) * S];
    { // which hole feature made each hole: by position first, then by diameter if only one answer fits
      const T = meta.taps || [], near = (t, h) => Math.hypot(t.x - h.x, t.y - h.y) < 0.05 && Math.abs(t.nz) > 0.999, dm = (t, h) => h.steps.some(s => Math.abs(s.d - t.d) < 0.06);
      for (const h of meta.holes) { const a = T.find(t => t.x != null && near(t, h) && (t.taper || dm(t, h))); if (a) { h.spec = a; continue; } const c = T.filter(t => dm({ d: t.d }, { steps: [h.steps.reduce((p, q) => (p.d < q.d ? p : q))] })); h.spec = c.length && c.every(t => t.name === c[0].name && t.dep === c[0].dep && (t.sink?.cd === c[0].sink?.cd)) && (c[0].name || c[0].sink) ? c[0] : null; }
      for (const t of T) if (t.taper && t.x != null && Math.abs(t.nz) > 0.999 && !meta.holes.some(h => near(t, h))) meta.holes.push({ x: t.x, y: t.y, thru: false, steps: [{ d: t.d, z0: t.z - 1, z1: t.z }], spec: t });
    }
    const sig = h => (h.spec?.name || '') + (h.spec?.sink ? 'V' : '') + h.steps.map(s => s.d.toFixed(3) + '/' + (s.z1 - s.z0).toFixed(3)).join(';');
    const groups = new Map(); for (const h of meta.holes) { const k = sig(h); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(h); }
    for (const h of meta.holes) { const [cx, cy] = map(h.x, h.y); const R = Math.max(...h.steps.map(s => s.d)) / 2 * S + 2; ops.push({ t: 'line', x1: cx - R, y1: cy, x2: cx + R, y2: cy, w: 0.18, dash: '4 1 1 1' }, { t: 'line', x1: cx, y1: cy - R, x2: cx, y2: cy + R, w: 0.18, dash: '4 1 1 1' }); }
    const tx0 = x0 + tp.w * S + 12, tags = [];
    for (const hs of groups.values()) {
      const h = hs.reduce((a, b) => (b.x > a.x + 1e-6 || (Math.abs(b.x - a.x) < 1e-6 && b.y > a.y) ? b : a)); const main = h.steps.reduce((a, b) => (a.d < b.d ? a : b)); const lines = [];
      const lo = Math.min(...h.steps.map(s => s.z0)), hi = Math.max(...h.steps.map(s => s.z1)), thru = h.thru, near = h.steps.filter(s => Math.abs(s.d - main.d) < 0.02), mz = [Math.min(...near.map(s => s.z0)), Math.max(...near.map(s => s.z1))];
      const tp = h.spec, nx = hs.length > 1 ? hs.length + '× ' : '', dr = `Ø${f1(tp && !tp.port ? tp.d : main.d)} ${thru ? 'THRU' : '↧ ' + f1(mz[1] - mz[0])}`;
      if (tp?.name) { lines.push(nx + tp.name + (tp.dep ? ' ↧ ' + f1(tp.dep) : tp.taper ? '' : thru ? ' THRU' : tp.bare ? ' ↧ ' + f1(mz[1] - mz[0]) : '')); if (!tp.bare && !tp.taper && !tp.port) lines.push(dr); } else lines.push(nx + dr); if (tp?.sink) lines.push(`⌵ Ø${f1(tp.sink.cd)} × ${tp.sink.ang}°`);
      if (!tp?.port) for (const s of h.steps) if (s.d > main.d + 0.02 && (s.z1 >= hi - 0.05 || s.z0 <= lo + 0.05)) lines.push(`⌴ Ø${f1(s.d)} ↧ ${f1(s.z1 - s.z0)}`);
      const [cx, cy] = map(h.x, h.y); tags.push({ cx, cy, R: main.d / 2 * S, lines, h: lines.length * 4.2 + 2.6 });
    }
    // one column beside the view, top hole first, kept above the view below. Leaders then cross as little as they can
    tags.sort((a, b) => (a.cy - ty) / (tx0 - a.cx) - (b.cy - ty) / (tx0 - b.cx) || b.cx - a.cx); const sum = tags.reduce((q, t) => q + t.h, 0), room = yBase - 9 - 20, sq = Math.min(1, room / sum), H = sum * sq, top = Math.max(20, Math.min(yBase - 9 - H, ty + tp.h * S / 2 - H / 2)), fs = sq < 1 ? Math.max(2.2, 3 * sq) : 3; let y = top;
    for (const t of tags) {
      const ly = y + 2.4; y += t.h * sq; const l = Math.hypot(tx0 - 1 - t.cx, ly - t.cy) || 1, dx = (tx0 - 1 - t.cx) / l, dy = (ly - t.cy) / l, ax = t.cx + dx * t.R, ay = t.cy + dy * t.R;
      ops.push({ t: 'line', x1: ax, y1: ay, x2: tx0 - 1, y2: ly, w: 0.2 }, { t: 'line', x1: tx0 - 1, y1: ly, x2: tx0 + 2, y2: ly, w: 0.2 }, { t: 'arrow', x: ax, y: ay, dx, dy });
      t.lines.forEach((q, i) => ops.push({ t: 'text', x: tx0 + 3, y: ly + 1.2 + i * 4.2 * sq, s: fs, txt: q }));
    }
  }
  // dimensions placed by hand, and detail views
  const lost = [], at = (m, p) => [m.x + (p[0] - m.bb[0]) * m.S, m.y + (m.bb[3] - p[1]) * m.S];
  { // balloons: numbers matching the parts list, in a column beside the side view (or the front view)
    const vn = maps.right ? 'right' : maps.front ? 'front' : null, m = maps[vn]; if (m && meta.spots?.length) {
      const h = vn === 'right' ? 1 : 0, P = meta.spots.map(s => { const u = (s.min[h] + s.max[h]) / 2, off = (s.max[h] - s.min[h]) * 0.3, z = (s.min[2] + s.max[2]) / 2; return { n: s.n, p: at(m, [u + off, z]) }; }).sort((a, b) => a.p[1] - b.p[1]);
      const X = m.x + (m.bb[2] - m.bb[0]) * m.S + 13, y0 = m.y, H = (m.bb[3] - m.bb[1]) * m.S, st = Math.max(8.5, H / P.length), top = y0 + H / 2 - st * (P.length - 1) / 2;
      P.forEach((q, i) => { const y = top + i * st, d = Math.hypot(X - q.p[0], y - q.p[1]) || 1; ops.push({ t: 'line', x1: q.p[0], y1: q.p[1], x2: X - (X - q.p[0]) / d * 3.6, y2: y - (y - q.p[1]) / d * 3.6, w: 0.18 }, { t: 'circle', x: q.p[0], y: q.p[1], r: 0.5, w: 0.5 }, { t: 'circle', x: X, y, r: 3.6, w: 0.25 }, { t: 'text', x: X, y: y + 1.1, s: 3.1, txt: String(q.n), a: 'middle' }); });
    }
  }
  (meta.dims || []).forEach((D, i) => {
    const m = maps[D.v], V = PR?.[D.v]; if (!m || !V) return; const L = anchors(V), A = hold(D.a, V, L), B = D.b ? hold(D.b, V, L) : null; const bad = !A || (D.b && !B); if (bad) lost.push(i); const pa = (A || D.a).p, pb = D.b ? (B || D.b).p : null, a = at(m, pa), b = pb && at(m, pb), col = bad ? '#d3342b' : '#111';
    ops.push({ t: 'gstart', id: 'dim' + i, col }); const txt = (x, y, val, rot, an) => { const T = dimText({ ...D, uf }, val, f1); if (meta.dual && D.t !== 'ang' && !D.tol && !D.style) T.main += f2(val).slice(f1(val).length); if (bad) { T.main = '? ' + T.main; } ops.push({ t: 'dimtxt', x, y, s: 3.2, ...T, rot, an, box: D.style === 'basic', fill: col }); };
    if (D.t === 'dia' || D.t === 'rad') { const r = (A?.r ?? D.a.r), k = r * m.S, tx = a[0] + (D.off?.[0] ?? k + 14), ty = a[1] + (D.off?.[1] ?? -k - 8), l = Math.hypot(tx - a[0], ty - a[1]) || 1, u = [(tx - a[0]) / l, (ty - a[1]) / l], e = [a[0] + u[0] * k, a[1] + u[1] * k], s = tx >= a[0] ? 1 : -1; ops.push({ t: 'line', x1: e[0], y1: e[1], x2: tx, y2: ty, w: 0.25 }, { t: 'line', x1: tx, y1: ty, x2: tx + 4 * s, y2: ty, w: 0.25 }, { t: 'arrow', x: e[0], y: e[1], dx: u[0], dy: u[1] }); txt(tx + 5 * s, ty + 1.1, D.t === 'dia' ? 2 * r : r, 0, s > 0 ? 'start' : 'end'); }
    else if (D.t === 'h') { const y = a[1] + (D.off ?? 12), x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]); for (const q of [a, b]) { const s = Math.sign(y - q[1]) || 1; ops.push({ t: 'line', x1: q[0], y1: q[1] + s * 1, x2: q[0], y2: y + s * 1.5, w: 0.18 }); } const tight = x2 - x1 < 9, o = tight ? -1 : 1; ops.push({ t: 'line', x1: tight ? x1 - 6 : x1, y1: y, x2: tight ? x2 + 6 : x2, y2: y, w: 0.25 }, { t: 'arrow', x: x1, y, dx: o, dy: 0 }, { t: 'arrow', x: x2, y, dx: -o, dy: 0 }); txt((x1 + x2) / 2, y - 1.2, Math.abs(pb[0] - pa[0]), 0, 'middle'); }
    else if (D.t === 'v') { const x = a[0] + (D.off ?? 12), y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]); for (const q of [a, b]) { const s = Math.sign(x - q[0]) || 1; ops.push({ t: 'line', x1: q[0] + s * 1, y1: q[1], x2: x + s * 1.5, y2: q[1], w: 0.18 }); } const tight = y2 - y1 < 9, o = tight ? -1 : 1; ops.push({ t: 'line', x1: x, y1: tight ? y1 - 6 : y1, x2: x, y2: tight ? y2 + 6 : y2, w: 0.25 }, { t: 'arrow', x, y: y1, dx: 0, dy: o }, { t: 'arrow', x, y: y2, dx: 0, dy: -o }); txt(x - 1.2, (y1 + y2) / 2, Math.abs(pb[1] - pa[1]), -90, 'middle'); }
    else { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-u[1], u[0]], o = D.off ?? 12, p = [a[0] + n[0] * o, a[1] + n[1] * o], q = [b[0] + n[0] * o, b[1] + n[1] * o], s = Math.sign(o) || 1; for (const [f, g] of [[a, p], [b, q]]) ops.push({ t: 'line', x1: f[0] + n[0] * s, y1: f[1] + n[1] * s, x2: g[0] + n[0] * s * 1.5, y2: g[1] + n[1] * s * 1.5, w: 0.18 }); ops.push({ t: 'line', x1: p[0], y1: p[1], x2: q[0], y2: q[1], w: 0.25 }, { t: 'arrow', x: p[0], y: p[1], dx: u[0], dy: u[1] }, { t: 'arrow', x: q[0], y: q[1], dx: -u[0], dy: -u[1] }); let r = Math.atan2(u[1], u[0]) * 180 / Math.PI; if (r > 90 || r <= -90) r += 180; const ra = r * Math.PI / 180; txt((p[0] + q[0]) / 2 + Math.sin(ra) * 1.2, (p[1] + q[1]) / 2 - Math.cos(ra) * 1.2, Math.hypot(pb[0] - pa[0], pb[1] - pa[1]), r, 'middle'); }
    ops.push({ t: 'gend' });
  });
  (meta.details || []).forEach((D, i) => {
    const m = maps[D.v], V = PR?.[D.v]; if (!m || !V) return; const c = at(m, D.c), r = D.r * m.S, k = D.s || 2, R = r * k, x = D.x ?? SW * 0.5, y = D.y ?? SH * 0.62, l = 'BCDEFGHJKLMN'[i] || '?'; ops.push({ t: 'circle', x: c[0], y: c[1], r, w: 0.3 }, { t: 'text', x: c[0] + r * 0.75 + 1, y: c[1] - r * 0.75 - 1, s: 4, txt: l, bold: true });
    const g = p => [x + (p[0] - D.c[0]) * m.S * k, y - (p[1] - D.c[1]) * m.S * k]; ops.push({ t: 'gstart', id: 'det' + i }, { t: 'circle', x, y, r: R, w: 0.35, fill: '#fff' }); for (const [L, w, dash] of [[V.hid, 0.25, '2.2 1'], [V.vis, 0.5]]) { const q = L.flatMap(e => clipTo(e.pts, D.c, D.r)).map(P => P.map(g)); if (q.length && !(dash && D.v === 'section')) ops.push({ t: 'vec', w, dash, L: q }); } ops.push({ t: 'text', x, y: y + R + 5, s: 3.2, txt: `DETAIL ${l}  (${scaleLabel(+(S * k).toFixed(3))})`, a: 'middle', bold: true }, { t: 'gend' });
  });
  // GD&T frames and datum symbols (draggable on screen)
  (meta.gdt || []).forEach((g, i) => {
    const x = g.x ?? M + 20, y = g.y ?? SH - M - TBH - 30 - i * 10; const H = 6.5;
    const tolTxt = (g.dia ? 'Ø' : '') + (g.tol || '') + (g.mod ? ' ' + g.mod : ''); const tw = Math.max(12, tolTxt.length * 2.1 + 4);
    const dats = String(g.dat || '').split(/[|,\s]+/).filter(Boolean);
    let cx = x; ops.push({ t: 'gstart', id: 'gdt' + i });
    ops.push({ t: 'rect', x: cx, y, w: 8, h: H, w2: 0.3, fill: '#fff' }, { t: 'text', x: cx + 4, y: y + 4.7, s: 4.2, txt: g.sym || '⌖', a: 'middle', sym: true }); cx += 8;
    ops.push({ t: 'rect', x: cx, y, w: tw, h: H, w2: 0.3, fill: '#fff' }, { t: 'text', x: cx + tw / 2, y: y + 4.5, s: 3.2, txt: tolTxt, a: 'middle', sym: true }); cx += tw;
    for (const dd of dats) { ops.push({ t: 'rect', x: cx, y, w: 7, h: H, w2: 0.3, fill: '#fff' }, { t: 'text', x: cx + 3.5, y: y + 4.5, s: 3.2, txt: dd, a: 'middle', sym: true }); cx += 7; }
    ops.push({ t: 'gend' });
  });
  (meta.datums || []).forEach((dt, i) => {
    const x = dt.x ?? M + 20 + i * 14, y = dt.y ?? SH - M - TBH - 8;
    ops.push({ t: 'gstart', id: 'dat' + i }, { t: 'rect', x, y, w: 7, h: 7, w2: 0.35, fill: '#fff' }, { t: 'text', x: x + 3.5, y: y + 5.2, s: 4, txt: dt.l || 'A', a: 'middle', bold: true }, { t: 'line', x1: x + 3.5, y1: y + 7, x2: x + 3.5, y2: y + 11, w: 0.35 }, { t: 'tri', x: x + 3.5, y: y + 11 }, { t: 'gend' });
  });
  if (v.iso) {
    const used = rEnd + gap;
    const bx = Math.max(used, SW * 0.58), bw = SW - M - 8 - bx, bh = (tby - (bom.length ? bomH + 8 : 0)) - M - 12;
    if (bw > 30 && bh > 30) {
      const ie = ext('iso'); const iS = Math.min(bw / ie.w, bh / ie.h); const r = renderView(objs, 'iso', Math.min(10, 2000 / Math.max(ie.w, ie.h)), true);
      const pw = r.w * iS, ph = r.h * iS; ops.push({ t: 'img', x: bx + (bw - pw) / 2, y: M + 8 + (bh - ph) / 2, w: pw, h: ph, src: r.url });
      ops.push({ t: 'text', x: bx + bw / 2, y: M + 8 + bh + 2, s: 3, txt: 'ISOMETRIC (NOT TO SCALE)', a: 'middle' });
    }
  }
  // BOM table above title block
  if (bom.length) {
    const cols = [['ITEM', 12], ['PART NO.', 28], ['DESCRIPTION', TBW - 12 - 28 - 12 - 34], ['QTY', 12], ['MATERIAL', 34]];
    let by = tby - bomH - 4; const bx = tbx;
    const rows = [cols.map(c => c[0]), ...bom.map(b => [String(b.item), b.partNo || '—', b.name, String(b.qty), b.material])];
    rows.forEach((r, i) => {
      let cx = bx; const y = by + i * rowH;
      ops.push({ t: 'rect', x: bx, y, w: TBW, h: rowH, w2: i === 0 ? 0.45 : 0.25, fill: i === 0 ? '#eef0f3' : null });
      cols.forEach((c, j) => { if (j) ops.push({ t: 'line', x1: cx, y1: y, x2: cx, y2: y + rowH, w: 0.25 }); ops.push({ t: 'text', x: cx + 1.6, y: y + rowH - 1.8, s: i ? 2.8 : 2.5, txt: r[j], bold: i === 0, clip: c[1] - 2 }); cx += c[1]; });
    });
  }
  // title block
  ops.push({ t: 'rect', x: tbx, y: tby, w: TBW, h: TBH, w2: 0.5 });
  const cell = (x, y, w, h, label, val, big) => { ops.push({ t: 'rect', x, y, w, h, w2: 0.25 }, { t: 'text', x: x + 1.5, y: y + 3.4, s: 2.1, txt: label, fill: '#5f6670' }, { t: 'text', x: x + 1.5, y: y + h - 2.2, s: big ? 5 : 3.1, txt: val, bold: big, clip: w - 3 }); };
  cell(tbx, tby, TBW, 14, 'TITLE', meta.title || 'Untitled', true);
  const c3 = TBW / 3;
  cell(tbx, tby + 14, c3, 9.3, meta.rev ? 'PART / DWG NO.  ·  REV ' + meta.rev : 'PART / DWG NO.', meta.partNo || '—'); cell(tbx + c3, tby + 14, c3, 9.3, 'MATERIAL', meta.material || '—'); cell(tbx + 2 * c3, tby + 14, c3, 9.3, 'MASS (EST.)', meta.mass || '—');
  cell(tbx, tby + 23.3, c3, 9.3, 'SCALE', scaleLabel(S)); cell(tbx + c3, tby + 23.3, c3, 9.3, 'UNITS', meta.ul === 'in' ? 'inch' : 'mm'); cell(tbx + 2 * c3, tby + 23.3, c3, 9.3, 'SHEET', (SHEETS[meta.sheet] || [])[2] || '');
  cell(tbx, tby + 32.6, c3, 9.4, 'DRAWN', meta.drawnBy || '—'); cell(tbx + c3, tby + 32.6, c3, 9.4, 'DATE', meta.date || '');
  // third-angle symbol
  const sx = tbx + 2 * c3 + 6, sy = tby + 37.3;
  ops.push({ t: 'text', x: tbx + 2 * c3 + 1.5, y: tby + 36, s: 2.1, txt: 'THIRD ANGLE', fill: '#5f6670' });
  ops.push({ t: 'poly', pts: [[sx + 24, sy - 3], [sx + 34, sy - 4.5], [sx + 34, sy + 4.5], [sx + 24, sy + 3]], w: 0.3 });
  ops.push({ t: 'circle', x: sx + 44, y: sy, r: 4.5, w: 0.3 }, { t: 'circle', x: sx + 44, y: sy, r: 2.2, w: 0.3 });
  // notes
  const notes = String(meta.notes || '').split('\n').filter(Boolean);
  notes.forEach((n, i) => ops.push({ t: 'text', x: M + 6, y: SH - M - 6 - (notes.length - 1 - i) * 5, s: 3, txt: (i === 0 ? 'NOTES:  ' : '              ') + n }));
  if (!PR) ops.push({ t: 'text', x: M + 6, y: M + 6, s: 2.4, txt: 'VISIBLE EDGES ONLY', fill: '#5f6670' });
  return { W: SW, H: SH, ops, scale: S, maps, lost };
}

const xe = s => String(s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
let hid = 0, twx = null; const tw = (t, s) => { if (!t) return 0; twx ||= document.createElement('canvas').getContext('2d'); twx.font = '100px "IBM Plex Sans",Arial,sans-serif'; return twx.measureText(t).width * s / 100; };
export function sheetSVG(sh) {
  const o = sh.ops.map(p => {
    if (p.t === 'line') return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="#111" stroke-width="${p.w}"${p.dash ? ` stroke-dasharray="${p.dash}"` : ''}/>`;
    if (p.t === 'gstart') return `<g data-drag="${p.id}" style="cursor:move;touch-action:none"${p.col === '#d3342b' ? ' class="lost"' : ''}>`;
    if (p.t === 'vec') return `<path d="${p.L.map(l => 'M' + l.map(q => q[0].toFixed(3) + ' ' + q[1].toFixed(3)).join('L')).join('')}" fill="none" stroke="#111" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"${p.dash ? ` stroke-dasharray="${p.dash}"` : ''}/>`;
    if (p.t === 'hatch') { const id = 'h' + (hid++); return `<defs><pattern id="${id}" width="${p.gap}" height="${p.gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${p.a})"><line x1="0" y1="0" x2="0" y2="${p.gap}" stroke="#111" stroke-width="0.32"/></pattern></defs><path d="${p.L.map(l => 'M' + l.map(q => q[0].toFixed(3) + ' ' + q[1].toFixed(3)).join('L') + 'Z').join('')}" fill="url(#${id})" fill-rule="evenodd"/>`; }
    if (p.t === 'dimtxt') { const ft = `font-family="IBM Plex Sans,Arial,sans-serif" fill="${p.fill}" paint-order="stroke" stroke="#fff" stroke-width="1.4"`, w = tw(p.main, p.s), w2 = p.up ? Math.max(tw(p.up, p.s * 0.8), tw(p.lo, p.s * 0.8)) + 0.8 : 0, x0 = p.an === 'middle' ? p.x - (w + w2) / 2 : p.an === 'end' ? p.x - w - w2 : p.x; return `<g${p.rot ? ` transform="rotate(${p.rot} ${p.x} ${p.y})"` : ''}><rect x="${x0 - 2}" y="${p.y - 6}" width="${w + w2 + 4}" height="9" fill="transparent"/><text x="${x0}" y="${p.y}" font-size="${p.s}" ${ft}>${xe(p.main)}</text>${p.up ? `<text x="${x0 + w + 0.8}" y="${p.y - 1.9}" font-size="${p.s * 0.8}" ${ft}>${xe(p.up)}</text><text x="${x0 + w + 0.8}" y="${p.y + 1}" font-size="${p.s * 0.8}" ${ft}>${xe(p.lo)}</text>` : ''}${p.box ? `<rect x="${x0 - 1}" y="${p.y - 3.5}" width="${w + w2 + 2}" height="4.8" fill="none" stroke="${p.fill}" stroke-width="0.25"/>` : ''}</g>`; }
    if (p.t === 'gend') return '</g>';
    if (p.t === 'tri') return `<polygon points="${p.x - 1.8},${p.y + 3} ${p.x + 1.8},${p.y + 3} ${p.x},${p.y}" fill="#111"/>`;
    if (p.t === 'rect') return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${p.fill || 'none'}" stroke="#111" stroke-width="${p.w2}"/>`;
    if (p.t === 'circle') return `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${p.fill || 'none'}" stroke="#111" stroke-width="${p.w}"/>`;
    if (p.t === 'poly') return `<polygon points="${p.pts.map(q => q.join(',')).join(' ')}" fill="none" stroke="#111" stroke-width="${p.w}"/>`;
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
    if (p.t === 'line') { x.lineWidth = p.w; x.setLineDash(p.dash ? p.dash.split(' ').map(Number) : []); x.beginPath(); x.moveTo(p.x1, p.y1); x.lineTo(p.x2, p.y2); x.stroke(); x.setLineDash([]); }
    else if (p.t === 'vec') { x.lineWidth = p.w; x.lineJoin = 'round'; x.setLineDash(p.dash ? p.dash.split(' ').map(Number) : []); x.beginPath(); for (const l of p.L) l.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.stroke(); x.setLineDash([]); }
    else if (p.t === 'hatch') { x.save(); x.beginPath(); let a = Infinity, b = Infinity, c2 = -Infinity, d2 = -Infinity; for (const l of p.L) { l.forEach((q, i) => { i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); a = Math.min(a, q[0]); c2 = Math.max(c2, q[0]); b = Math.min(b, q[1]); d2 = Math.max(d2, q[1]); }); x.closePath(); } x.clip('evenodd'); x.lineWidth = 0.16; x.beginPath(); const H = d2 - b, st = p.gap * Math.SQRT2; for (let q = Math.floor((a - H) / st) * st; q < c2 + H; q += st) { if (p.a > 0) { x.moveTo(q, b); x.lineTo(q - H, d2); } else { x.moveTo(q, b); x.lineTo(q + H, d2); } } x.stroke(); x.restore(); }
    else if (p.t === 'dimtxt') { x.save(); if (p.rot) { x.translate(p.x, p.y); x.rotate(p.rot * Math.PI / 180); x.translate(-p.x, -p.y); } const w = tw(p.main, p.s), w2 = p.up ? Math.max(tw(p.up, p.s * 0.8), tw(p.lo, p.s * 0.8)) + 0.8 : 0, x0 = p.an === 'middle' ? p.x - (w + w2) / 2 : p.an === 'end' ? p.x - w - w2 : p.x; x.textAlign = 'left'; const T = (t, a, b, s) => { x.font = `${s}px "IBM Plex Sans",Arial,sans-serif`; x.strokeStyle = '#fff'; x.lineWidth = 1.4; x.lineJoin = 'round'; x.strokeText(t, a, b); x.fillStyle = p.fill; x.fillText(t, a, b); }; T(p.main, x0, p.y, p.s); if (p.up) { T(p.up, x0 + w + 0.8, p.y - 1.9, p.s * 0.8); T(p.lo, x0 + w + 0.8, p.y + 1, p.s * 0.8); } if (p.box) { x.strokeStyle = p.fill; x.lineWidth = 0.25; x.strokeRect(x0 - 1, p.y - 3.5, w + w2 + 2, 4.8); } x.restore(); }
    else if (p.t === 'tri') { x.fillStyle = '#111'; x.beginPath(); x.moveTo(p.x - 1.8, p.y + 3); x.lineTo(p.x + 1.8, p.y + 3); x.lineTo(p.x, p.y); x.fill(); }
    else if (p.t === 'rect') { if (p.fill) { x.fillStyle = p.fill; x.fillRect(p.x, p.y, p.w, p.h); } x.lineWidth = p.w2; x.strokeRect(p.x, p.y, p.w, p.h); }
    else if (p.t === 'circle') { x.lineWidth = p.w; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 2 * Math.PI); if (p.fill) { x.fillStyle = p.fill; x.fill(); } x.stroke(); }
    else if (p.t === 'poly') { x.lineWidth = p.w; x.beginPath(); p.pts.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.closePath(); x.stroke(); }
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
