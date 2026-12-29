// Draws a three.js scene with the processor alone, for browsers without WebGL and for when the graphics card gives up.
// Flat colours, simple light, no shadows; hidden surfaces, cut faces, see-through parts and lines come out right.
import * as THREE from 'three';
const G22 = v => Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2) * 255;
const means = new WeakMap(); // the average colour of a picture stands in for it
function mean(tex) { const im = tex?.image; if (!im) return null; if (means.has(im)) return means.get(im); let c = null; try { const k = document.createElement('canvas'); k.width = k.height = 1; const x = k.getContext('2d'); x.drawImage(im, 0, 0, 1, 1); c = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); } catch (e) { } means.set(im, c); return c; }
export class SoftRenderer {
  constructor() {
    this.soft = true; this.domElement = document.createElement('canvas'); this.x = this.domElement.getContext('2d'); this.shadowMap = {}; this.capabilities = { getMaxAnisotropy: () => 1 }; this.localClippingEnabled = false; this.bg = [0, 0, 0, 0]; this.target = null; this.setSize(300, 150, false);
  }
  setPixelRatio() { }
  getContext() { return null; }
  setSize(w, h, style) { const c = this.domElement; c.width = Math.max(1, Math.floor(w)); c.height = Math.max(1, Math.floor(h)); if (style !== false) { c.style.width = w + 'px'; c.style.height = h + 'px'; } this.own = this.sheet(c.width, c.height); this.own.im = this.x.createImageData(c.width, c.height); this.own.px = this.own.im.data; }
  sheet(W, H) { return { W, H, z: new Float32Array(W * H), px: null }; }
  setClearColor(c, a = 1) { const q = new THREE.Color(c); this.bg = [q.r * 255, q.g * 255, q.b * 255, a * 255]; }
  setRenderTarget(t) { this.target = t; if (t) { t.soft = this.sheet(t.width, t.height); t.soft.px = new Uint8ClampedArray(4 * t.width * t.height); } }
  readRenderTargetPixels(t, x, y, w, h, out) { const { W, H, px } = t.soft; for (let j = 0; j < h; j++) { const s = 4 * ((H - 1 - y - j) * W + x); out.set(px.subarray(s, s + 4 * w), 4 * j * w); } }
  clear() { const s = this.target?.soft || this.own, [r, g, b, a] = this.bg; s.z.fill(2); if (!a && !r && !g && !b) s.px.fill(0); else for (let i = 0; i < s.px.length; i += 4) { s.px[i] = r; s.px[i + 1] = g; s.px[i + 2] = b; s.px[i + 3] = a; } }
  dispose() { }
  render(scene, cam) {
    this.clear(); const S = this.S = this.target?.soft || this.own; scene.updateMatrixWorld(); if (!cam.parent) cam.updateMatrixWorld(); const PV = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), L = [], q = new THREE.Vector3(); this.V = cam.matrixWorldInverse.elements; this.near = cam.isPerspectiveCamera ? cam.near : -Infinity;
    const walk = (o, order) => { if (!o.visible) return; if (o.isMesh || o.isLine) for (const m of Array.isArray(o.material) ? o.material.map((m, i) => [m, i]) : [[o.material, -1]]) { if (!m[0] || m[0].visible === false) continue; L.push({ o, m: m[0], g: m[1], r: o.renderOrder, t: m[0].transparent ? 1 : 0, d: m[0].transparent ? q.setFromMatrixPosition(o.matrixWorld).applyMatrix4(PV).z : 0, n: L.length }); } for (const c of o.children) walk(c, order); }; walk(scene, 0);
    L.sort((a, b) => a.t - b.t || a.r - b.r || (a.t ? b.d - a.d : 0) || a.n - b.n);
    for (const e of L) { if (e.o.isInstancedMesh) { const M = new THREE.Matrix4(); for (let i = 0; i < e.o.count; i++) { e.o.getMatrixAt(i, M); this.mesh(e, M.premultiply(e.o.matrixWorld), PV); } } else if (e.o.isMesh) this.mesh(e, e.o.matrixWorld, PV); else this.lines(e, PV); }
    if (S === this.own) this.x.putImageData(S.im, 0, 0);
  }
  planes(m) { return this.localClippingEnabled && m.clippingPlanes?.length ? m.clippingPlanes : null; }
  // what stays of a cut polygon: all of the planes' good sides, or, for a corner cut, any of them (pieces: this one's good side, then the rest by the next plane)
  keep(D, n, corner) { if (!corner) { for (let z = 0; z < n && D.length; z++) D = this.cut(D, 7 + z, 0); return D.length ? [D] : []; } const out = []; for (let z = 0; z < n && D.length; z++) { const a = this.cut(D, 7 + z, 0); if (a.length) out.push(a); D = this.cut(D.map(q => { q = q.slice(); q[7 + z] = -q[7 + z]; return q; }), 7 + z, 0).map(q => { q = q.slice(); q[7 + z] = -q[7 + z]; return q; }); } return out; }
  // corners cut off by the plane where the distance d (one per corner, at place k) is below lim
  cut(P, k, lim) { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], u = a[k] >= lim, v = b[k] >= lim; if (u) out.push(a); if (u !== v) { const t = (lim - a[k]) / (b[k] - a[k]); out.push(a.map((x, j) => x + t * (b[j] - x))); } } return out; }
  mesh({ o, m, g }, W, PV) {
    if (m.isShadowMaterial || m.stencilWrite || m.colorWrite === false && m.depthWrite === false) return; const geo = o.geometry, P = geo.attributes.position; if (!P) return; const I = geo.index?.array, N = !m.flatShading && geo.attributes.normal, C = m.vertexColors && geo.attributes.color, M = new THREE.Matrix4().multiplyMatrices(PV, W).elements, w = W.elements, V = this.V, S = this.S, hw = S.W / 2, hh = S.H / 2, cp = this.planes(m);
    const flat = m.isMeshBasicMaterial || m.isShaderMaterial, hex = m.color ? m.color.getHex() : 0xffffff; let col = m.isShaderMaterial ? m.uniforms.c.value.toArray().map(v => v * 255) : C ? [255, 255, 255] : [hex >> 16 & 255, hex >> 8 & 255, hex & 255]; if (m.map) { const a = mean(m.map); if (a) col = col.map((v, i) => v * a[i] / 255); } if (m.emissive && m.emissiveIntensity) { const e = m.emissive.getHex(); if (e) col = col.map((v, i) => Math.min(255, v * 0.8 + (e >> (16 - 8 * i) & 255) * m.emissiveIntensity * 0.8)); }
    const n = P.count, X = new Float32Array(4 * n), pa = P.array, st = P.isInterleavedBufferAttribute ? 0 : 3, get = (A, i, k) => k === 0 ? A.getX(i) : k === 1 ? A.getY(i) : A.getZ(i), flip = w[0] * (w[5] * w[10] - w[6] * w[9]) - w[4] * (w[1] * w[10] - w[2] * w[9]) + w[8] * (w[1] * w[6] - w[2] * w[5]) < 0;
    const px = m.userData?.px, sh = !flat || px ? new Float32Array(3 * n) : null;
    for (let i = 0; i < n; i++) { const x = st ? pa[3 * i] : get(P, i, 0), y = st ? pa[3 * i + 1] : get(P, i, 1), z = st ? pa[3 * i + 2] : get(P, i, 2); X[4 * i] = M[0] * x + M[4] * y + M[8] * z + M[12]; X[4 * i + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; X[4 * i + 2] = M[2] * x + M[6] * y + M[10] * z + M[14]; X[4 * i + 3] = M[3] * x + M[7] * y + M[11] * z + M[15];
      if (sh && N) { const a = N.getX(i), b = N.getY(i), c = N.getZ(i), u = w[0] * a + w[4] * b + w[8] * c, v = w[1] * a + w[5] * b + w[9] * c, t = w[2] * a + w[6] * b + w[10] * c, l = Math.hypot(u, v, t) || 1; for (let k = 0; k < 3; k++) sh[3 * i + k] = (V[k] * u + V[4 + k] * v + V[8 + k] * t) / l; if (px) { const h = Math.hypot(sh[3 * i], sh[3 * i + 1]); if (h > 1e-4) { X[4 * i] += sh[3 * i] / h * px.x * X[4 * i + 3]; X[4 * i + 1] += sh[3 * i + 1] / h * px.y * X[4 * i + 3]; } } } }
    // light from over the left shoulder; a and b and c is a normal as the viewer sees it
    const lit = (a, b, c) => { const l = Math.max(0, -0.35 * a + 0.55 * b + 0.76 * c); return 0.46 + 0.1 * b + 0.5 * l; };
    const al = m.transparent ? m.opacity : 1, wr = m.depthWrite !== false, test = m.depthTest !== false, front = m.side !== THREE.BackSide, back = m.side !== THREE.FrontSide, show = m.colorWrite !== false, off = m.polygonOffset ? m.polygonOffsetFactor || 1 : 0; let a0 = geo.drawRange.start, a1 = Math.min(I ? I.length : n, a0 + geo.drawRange.count); if (g >= 0) { const G = geo.groups.filter(q => q.materialIndex === g); if (!G.length) return; for (const q of G) run(this, q.start, q.start + q.count); } else run(this, a0, a1);
    function run(T, s0, s1) {
      for (let t = s0; t + 2 < s1; t += 3) {
        const i = I ? I[t] : t, j = I ? I[t + 1] : t + 1, k = I ? I[t + 2] : t + 2, id = [i, j, k], wa = X[4 * i + 3], wb = X[4 * j + 3], wc = X[4 * k + 3]; let Q = null;
        if (wa < T.near || wb < T.near || wc < T.near) { if (wa < T.near && wb < T.near && wc < T.near) continue; Q = 1; }
        const ax = X[4 * i] / wa, ay = X[4 * i + 1] / wa, bx = X[4 * j] / wb, by = X[4 * j + 1] / wb, cx = X[4 * k] / wc, cy = X[4 * k + 1] / wc; if (!Q) { if (ax < -1 && bx < -1 && cx < -1 || ax > 1 && bx > 1 && cx > 1 || ay < -1 && by < -1 && cy < -1 || ay > 1 && by > 1 && cy > 1) continue; }
        let see = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay) > 0; if (flip) see = !see; let F = null; if (Q) see = true; else if (see ? !front : !back) { if (see || !cp || flat) continue; F = col.map(v => Math.min(255, v * 0.72 + 40)); } /* the inside of a solid, seen through the cut, is painted as the cut face */
        const cols = id.map(v => { let c = C ? [G22(C.getX(v)), G22(C.getY(v)), G22(C.getZ(v))] : col; if (F) return F; if (flat) return c; let l; if (N) { const s = see ? 1 : -1; l = lit(s * sh[3 * v], s * sh[3 * v + 1], s * sh[3 * v + 2]); } else { const p = id.map(q => [0, 1, 2].map(z => get(P, q, z))), e = p[1].map((x, z) => x - p[0][z]), f = p[2].map((x, z) => x - p[0][z]), r = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], u = [0, 1, 2].map(z => w[z] * r[0] + w[4 + z] * r[1] + w[8 + z] * r[2]), h = Math.hypot(...u) || 1, s = (see ? 1 : -1) / h; l = lit(...[0, 1, 2].map(z => s * (V[z] * u[0] + V[4 + z] * u[1] + V[8 + z] * u[2]))); } return c.map(x => x * l); });
        let D = id.map((v, z) => [X[4 * v], X[4 * v + 1], X[4 * v + 2], X[4 * v + 3], ...cols[z]]); if (cp) { const ps = id.map(v => [0, 1, 2].map(z => w[z] * get(P, v, 0) + w[4 + z] * get(P, v, 1) + w[8 + z] * get(P, v, 2) + w[12 + z])); D.forEach((q, z) => { for (const c of cp) q.push(c.normal.x * ps[z][0] + c.normal.y * ps[z][1] + c.normal.z * ps[z][2] + c.constant); }); }
        for (D of cp ? T.keep(D, cp.length, m.clipIntersection && cp.length > 1) : [D]) {
        if (Q && D.length) D = T.cut(D, 3, T.near); if (D.length < 3) continue; const R = D.map(q => [(q[0] / q[3] + 1) * hw, (1 - q[1] / q[3]) * hh, q[2] / q[3], q[4], q[5], q[6]]); for (let z = 1; z + 1 < R.length; z++) T.tri(R[0], R[z], R[z + 1], al, test, wr, show, off, F); }
      }
    }
  }
  tri(a, b, c, al, test, wr, show, off, F) {
    const { W, H, z: Z, px } = this.S, ar = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(ar) < 1e-9) return; const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5));
    const gx = k => ((b[k] - a[k]) * (c[1] - a[1]) - (c[k] - a[k]) * (b[1] - a[1])) / ar, gy = k => ((c[k] - a[k]) * (b[0] - a[0]) - (b[k] - a[k]) * (c[0] - a[0])) / ar, zx = gx(2), zy = gy(2), rx = gx(3), ry = gy(3), ux = gx(4), uy = gy(4), vx = gx(5), vy = gy(5), bias = off ? off * Math.max(Math.abs(zx), Math.abs(zy)) + 1e-6 : 0;
    const E = [[a, b], [b, c], [c, a]];
    for (let y = y0; y <= y1; y++) {
      const Y = y + 0.5; let l = Infinity, r = -Infinity; for (const [p, q] of E) { if ((p[1] <= Y) === (q[1] <= Y)) continue; const x = p[0] + (Y - p[1]) / (q[1] - p[1]) * (q[0] - p[0]); if (x < l) l = x; if (x > r) r = x; }
      const x0 = Math.max(0, Math.ceil(l - 0.5)), x1 = Math.min(W - 1, Math.ceil(r - 0.5) - 1); if (x1 < x0) continue; const dx = x0 + 0.5 - a[0], dy = Y - a[1]; let z = a[2] + zx * dx + zy * dy + bias, R = a[3] + rx * dx + ry * dy, G = a[4] + ux * dx + uy * dy, B = a[5] + vx * dx + vy * dy;
      for (let x = x0, i = y * W + x0; x <= x1; x++, i++, z += zx, R += rx, G += ux, B += vx) { if (test && z > Z[i] || z < -1.001 || z > 1.001) continue; if (wr) Z[i] = z; if (!show) continue; const o = 4 * i; if (F && (x + y) % 9 < 2) { px[o] = F[0] * 0.6; px[o + 1] = F[1] * 0.6; px[o + 2] = F[2] * 0.6; px[o + 3] = 255; } else if (al >= 1) { px[o] = R; px[o + 1] = G; px[o + 2] = B; px[o + 3] = 255; } else mix(px, o, R, G, B, al); }
    }
  }
  lines(e, PV, only) {
    const { o, m } = e; if (m.colorWrite === false) return; if (only == null && m.clipIntersection && this.planes(m)?.length > 1) { m.clippingPlanes.forEach((_, i) => this.lines(e, PV, i)); return; } const geo = o.geometry, P = geo.attributes.position; if (!P) return; const I = geo.index?.array, M = new THREE.Matrix4().multiplyMatrices(PV, o.matrixWorld).elements, w = o.matrixWorld.elements, cp = only == null ? this.planes(m) : [m.clippingPlanes[only]], { W, H, z: Z, px } = this.S, h = m.color.getHex(), r = h >> 16 & 255, g = h >> 8 & 255, b = h & 255, al = m.transparent ? m.opacity : 1, test = m.depthTest !== false, far = m.depthFunc === THREE.GreaterDepth, seg = o.isLineSegments, n = I ? I.length : P.count, s0 = geo.drawRange.start, s1 = Math.min(n, s0 + geo.drawRange.count), near = this.near;
    const at = i => { const v = I ? I[i] : i, x = P.getX(v), y = P.getY(v), z = P.getZ(v), q = [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14], M[3] * x + M[7] * y + M[11] * z + M[15]]; if (cp) for (const c of cp) q.push(c.normal.x * (w[0] * x + w[4] * y + w[8] * z + w[12]) + c.normal.y * (w[1] * x + w[5] * y + w[9] * z + w[13]) + c.normal.z * (w[2] * x + w[6] * y + w[10] * z + w[14]) + c.constant); return q; };
    for (let i = s0; i + 1 < s1; i += seg ? 2 : 1) {
      let A = at(i), B = at(i + 1), gone = false; const trim = (k, lim) => { const u = A[k] >= lim, v = B[k] >= lim; if (u && v) return; if (!u && !v) { gone = true; return; } const t = (lim - A[k]) / (B[k] - A[k]), q = A.map((x, j) => x + t * (B[j] - x)); if (u) B = q; else A = q; }; if (near > 0) trim(3, near); for (let k = 4; k < A.length && !gone; k++) trim(k, 0); if (gone) continue;
      let ax = (A[0] / A[3] + 1) * W / 2, ay = (1 - A[1] / A[3]) * H / 2, az = A[2] / A[3], bx = (B[0] / B[3] + 1) * W / 2, by = (1 - B[1] / B[3]) * H / 2, bz = B[2] / B[3], t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay, lim = (p, q) => { if (Math.abs(p) < 1e-12) { if (q < 0) t0 = 2; return; } const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); }; lim(-dx, ax); lim(dx, W - 1e-3 - ax); lim(-dy, ay); lim(dy, H - 1e-3 - ay); if (t0 > t1) continue;
      const N = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * (t1 - t0))), tie = 2e-6; let was = -1; for (let k = 0; k <= N; k++) { const t = t0 + (t1 - t0) * k / N, x = ax + t * dx | 0, y = ay + t * dy | 0, j = y * W + x, z = az + t * (bz - az); if (j === was || x < 0 || y < 0 || x >= W || y >= H) continue; was = j; if (test && (far ? z <= Z[j] + tie : z > Z[j] + tie) || z < -1 || z > 1) continue; mix(px, 4 * j, r, g, b, al); if (m.depthWrite !== false && !far && al >= 1) Z[j] = Math.min(Z[j], z); }
    }
  }
}
function mix(px, o, r, g, b, a) { const d = px[o + 3] / 255, t = a + d * (1 - a); if (t <= 0) return; px[o] = (r * a + px[o] * d * (1 - a)) / t; px[o + 1] = (g * a + px[o + 1] * d * (1 - a)) / t; px[o + 2] = (b * a + px[o + 2] * d * (1 - a)) / t; px[o + 3] = 255 * t; }
