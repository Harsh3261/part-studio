// What a click means when it wants an edge: the nearest edge that can be seen within a few pixels of the pointer, on whichever side of it the pointer stands.
// Also the rows of picked edges and faces: which one is not there any more, and what takes its place.
import * as THREE from 'three';
export const NEAR = e => e?.pointerType === 'touch' ? 14 : 6; // px on the screen
// { i (place in pick.er), q [x, y, z] in the axes of the model, p (Vector3 in the world), px, it } or null
export function edgeNear(V, e, tol = NEAR(e), quick) {
  const r = V.renderer.domElement.getBoundingClientRect(), W = r.width, H = r.height, mx = e.clientX - r.left, my = e.clientY - r.top, L = []; V.camera.updateMatrixWorld();
  const PV = new THREE.Matrix4().multiplyMatrices(V.camera.projectionMatrix, V.camera.matrixWorldInverse), M = new THREE.Matrix4();
  for (const it of V.items) {
    const p = it.pick; if (!p?.lines || !p.er || it.glass || it.ghost) continue; M.copy(PV); if (it.matrix) M.multiply(it.matrix); const m = M.elements, a = p.lines, at = (k, o) => { const x = a[k], y = a[k + 1], z = a[k + 2], w = m[3] * x + m[7] * y + m[11] * z + m[15]; o[2] = w; o[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2 * W; o[1] = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2 * H; }, A = [0, 0, 0], B = [0, 0, 0];
    for (let i = 0; i < p.er.length && p.er[i] < p.sharp; i += 2) {
      let best = tol, hit = null; const s = 3 * p.er[i], n = 3 * p.er[i + 1];
      for (let k = s; k < s + n; k += 6) {
        at(k, A); at(k + 3, B); if (!(A[2] > 1e-9 && B[2] > 1e-9)) continue; if (Math.min(A[0], B[0]) - best > mx || Math.max(A[0], B[0]) + best < mx || Math.min(A[1], B[1]) - best > my || Math.max(A[1], B[1]) + best < my) continue;
        const vx = B[0] - A[0], vy = B[1] - A[1], t = Math.max(0, Math.min(1, ((mx - A[0]) * vx + (my - A[1]) * vy) / (vx * vx + vy * vy || 1))), d = Math.hypot(A[0] + t * vx - mx, A[1] + t * vy - my); if (d >= best) continue;
        const u = (t / B[2]) / ((1 - t) / A[2] + t / B[2]); best = d; hit = { i, it, px: d, sx: A[0] + t * vx, sy: A[1] + t * vy, q: [0, 1, 2].map(j => a[k + j] + u * (a[k + 3 + j] - a[k + j])) };
      }
      if (hit) L.push(hit);
    }
  }
  L.sort((a, b) => a.px - b.px); const rc = new THREE.Raycaster();
  for (const h of L.slice(0, quick ? 4 : 16)) {
    h.p = new THREE.Vector3(...h.q); if (h.it.matrix) h.p.applyMatrix4(h.it.matrix); if (!V.kept(h.p, h.it)) continue;
    // it can be seen when nothing stands in front of it, on the spot or a pixel beside it
    const px = V.mmPerPx(h.p); for (const [dx, dy] of quick ? [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]] : [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [2, 2], [-2, 2], [2, -2], [-2, -2]]) {
      rc.setFromCamera(new THREE.Vector2((h.sx + dx) / W * 2 - 1, 1 - (h.sy + dy) / H * 2), V.camera); const f = rc.intersectObjects(V.pickables, false).find(q => !q.object.userData.glass && V.kept(q.point, q.object.userData.it)), far = rc.ray.direction.dot(new THREE.Vector3().subVectors(h.p, rc.ray.origin));
      if (!f || f.distance > far - Math.max(4 * px, 1e-4 * far)) return h;
    }
  }
  return null;
}
// how far a spot on the model is from the nearest edge, in the axes and unit of the drawn lines
export function edgeGap(pick, x) {
  let b = Infinity; const L = pick?.lines; if (!L || !pick.er) return b;
  for (let i = 0; i < pick.er.length && pick.er[i] < pick.sharp; i += 2) for (let k = 3 * pick.er[i], n = k + 3 * pick.er[i + 1]; k < n; k += 6) { const ux = L[k + 3] - L[k], uy = L[k + 4] - L[k + 1], uz = L[k + 5] - L[k + 2], l = ux * ux + uy * uy + uz * uz || 1, w = Math.max(0, Math.min(1, ((x[0] - L[k]) * ux + (x[1] - L[k + 1]) * uy + (x[2] - L[k + 2]) * uz) / l)), d = Math.hypot(L[k] + w * ux - x[0], L[k + 1] + w * uy - x[1], L[k + 2] + w * uz - x[2]); if (d < b) b = d; }
  return b;
}
// is a spot on the skin of anything but these faces? (own: the numbers of the faces that a step made itself)
export function onOthers(pos, fid, own, q, tol) {
  const t = new THREE.Triangle(), p = new THREE.Vector3(...q), c = new THREE.Vector3(), mine = new Set(own);
  for (let i = 0; i < fid.length; i++) { if (mine.has(fid[i])) continue; const k = 9 * i; if ([0, 1, 2].some(j => Math.min(pos[k + j], pos[k + 3 + j], pos[k + 6 + j]) - tol > q[j] || Math.max(pos[k + j], pos[k + 3 + j], pos[k + 6 + j]) + tol < q[j])) continue; t.a.fromArray(pos, k); t.b.fromArray(pos, k + 3); t.c.fromArray(pos, k + 6); if (t.closestPointToPoint(p, c).distanceTo(p) < tol) return true; }
  return false;
}
// the picks of a step: a new one goes in, takes the place of one that is gone, or is sent away again when the solid has nothing there
export function pickList({ toast, part }) {
  let just = [], row = -1;
  const lostOf = (out, f) => (out?.lost?.[f?.id] || []).filter(z => z.k === 'picks').map(z => z.i).filter(i => i < (f.p.picks || []).length);
  const held = (p, q, tol) => { // an edge or face that is in the list already
    if (Array.isArray(p) || Array.isArray(p?.at) || !p?.mid) return false; if (p.k === 'line' && p.dir && p.len) { const v = q.map((x, i) => x - p.mid[i]), t = v.reduce((s, x, i) => s + x * p.dir[i], 0); return Math.abs(t) < p.len / 2 + tol && Math.hypot(...v.map((x, i) => x - t * p.dir[i])) < tol; }
    return !!p.eb && q.every((x, i) => x > p.eb[0][i] - tol && x < p.eb[1][i] + tol); };
  return {
    // the place in the list of the picked edge whose bright line lies under the pointer, nearer than px, or -1. Once the edge is rounded that line is all that is left of it to click on
    under(f, hl, u, V, e, px, tol) {
      const r = V.renderer.domElement.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; let best = Math.min(NEAR(e), px - 0.5), q = null;
      for (let k = 0; k + 5 < hl.length; k += 6) { const A = V.toScreen([hl[k], hl[k + 1], hl[k + 2]]), B = V.toScreen([hl[k + 3], hl[k + 4], hl[k + 5]]), x = B[0] - A[0], y = B[1] - A[1], t = Math.max(0, Math.min(1, ((mx - A[0]) * x + (my - A[1]) * y) / (x * x + y * y || 1))), d = Math.hypot(A[0] + t * x - mx, A[1] + t * y - my); if (d < best && A[2] < 1 && B[2] < 1) { best = d; q = [0, 1, 2].map(j => (hl[k + j] + t * (hl[k + 3 + j] - hl[k + j])) / u); } }
      if (!q) return -1; const size = p => p.k === 'line' ? p.len : Math.hypot(...p.eb[1].map((v, i) => v - p.eb[0][i])); return (f.p.picks || []).map((p, i) => [p, i]).filter(([p]) => held(p, q, tol)).sort((a, b) => size(a[0]) - size(b[0]))[0]?.[1] ?? -1;
    },
    lostOf, get row() { return row; }, set row(i) { row = i; },
    // returns what to say, or ''
    add(f, q, out, tol) {
      const L = f.p.picks ||= [], g = lostOf(out, f); if (g.length && !L.some((p, i) => !g.includes(i) && held(p, q, tol))) { const i = g.includes(row) ? row : g[0], own = L[i]?.r; L[i] = own != null && String(own).trim() !== '' ? { at: [...q], r: own } : q; just.push({ f: f.id, q: L[i], was: true }); row = -1; return i + 1; }
      L.push(q); just.push({ f: f.id, q }); return 0;
    },
    // after a rebuild: a pick that was just made and found nothing is taken off the list
    late(out) {
      if (!just.length || !out) return ''; const J = just; just = []; let say = ''; const F = part()?.doc?.features || [];
      for (const j of J) { const f = F.find(x => x.id === j.f), i = (f?.p.picks || []).indexOf(j.q); if (i < 0) continue; const flat = /run into each other smoothly/.test(out.errors?.[f.id] || ''); if (!flat && !lostOf(out, f).includes(i)) continue; f.p.picks.splice(i, 1); say = flat ? 'The faces run into each other smoothly there, so there is no edge to work on' : 'Nothing there that this step can take. Tap closer to an edge'; }
      return say;
    },
    forget() { just = []; row = -1; }
  };
}
// the place where an edge or face was that is gone: a broken red line for a moment
export function wasAt(V, p, u) {
  const L = p?.k === 'line' && p.dir && p.len ? [-1, 1].map(s => p.mid.map((x, i) => (x + s * p.dir[i] * p.len / 2) * u)) : null, g = new THREE.Group(), red = 0xd02b2b; if (L) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(L.map(q => new THREE.Vector3(...q))), new THREE.LineDashedMaterial({ color: red, depthTest: false, transparent: true, dashSize: p.len * u / 24, gapSize: p.len * u / 48 })); l.computeLineDistances(); g.add(l); }
  else if (p?.eb) { const b = p.eb, e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(...[0, 1, 2].map(i => Math.max(1e-3, (b[1][i] - b[0][i]) * u)))), new THREE.LineBasicMaterial({ color: red, depthTest: false, transparent: true })); e.position.set(...[0, 1, 2].map(i => (b[0][i] + b[1][i]) / 2 * u)); g.add(e); } else return;
  g.children.forEach(c => { c.renderOrder = 12; }); V.scene.add(g); V.render(); setTimeout(() => { V.scene.remove(g); g.children.forEach(c => { c.geometry.dispose(); c.material.dispose(); }); V.render(); }, 4000);
}
// How near an edge has to be to be taken instead of the face under the pointer, in px. A ring or a wall that looks narrow keeps its middle for itself:
// an edge never gets more than a third of what can be seen of the face there.
const RIMS = new WeakMap();
function rimOf(it, f) { // the outline of one face of the drawn net: pairs of points, in its own axes
  let m = RIMS.get(it.pick); if (!m) RIMS.set(it.pick, m = new Map()); if (m.has(f)) return m.get(f); const g = it.geo.attributes.position.array, I = it.geo.index?.array, F = it.pick.fid, E = new Map(), at = i => [g[3 * i], g[3 * i + 1], g[3 * i + 2]], key = p => p.map(v => Math.round(v * 1e4)).join();
  for (let t = 0; t < F.length; t++) if (F[t] === f) { const P = [0, 1, 2].map(k => at(I ? I[3 * t + k] : 3 * t + k)), K = P.map(key); for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { if (K[a] === K[b]) continue; const k = K[a] < K[b] ? K[a] + '|' + K[b] : K[b] + '|' + K[a]; if (E.has(k)) E.set(k, null); else E.set(k, [...P[a], ...P[b]]); } }
  const L = new Float32Array([...E.values()].filter(Boolean).flat()); m.set(f, L); return L;
}
// → { d: px from the nearest edge, room: px that the edges have } or null where that cannot be told
export function faceRoom(V, e, h) {
  const it = h?.object && V.items.find(i => i.id === h.object.userData.id); if (!it?.pick || !(h.faceIndex >= 0) || !it.pick.fid) return null; const L = rimOf(it, it.pick.fid[h.faceIndex]), r = V.renderer.domElement.getBoundingClientRect(), W = r.width, H = r.height, mx = e.clientX - r.left, my = e.clientY - r.top; if (!L.length || L.length > 120000) return null;
  V.camera.updateMatrixWorld(); const M = new THREE.Matrix4().multiplyMatrices(V.camera.projectionMatrix, V.camera.matrixWorldInverse); if (it.matrix) M.multiply(it.matrix); const m = M.elements, S = new Float64Array(L.length / 3 * 2); let bad = false;
  for (let i = 0, j = 0; i < L.length; i += 3, j += 2) { const x = L[i], y = L[i + 1], z = L[i + 2], w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (!(w > 1e-9)) { bad = true; break; } S[j] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2 * W - mx; S[j + 1] = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2 * H - my; } if (bad) return null;
  let d = Infinity, u = null; for (let j = 0; j < S.length; j += 4) { const vx = S[j + 2] - S[j], vy = S[j + 3] - S[j + 1], t = Math.max(0, Math.min(1, -(S[j] * vx + S[j + 1] * vy) / (vx * vx + vy * vy || 1))), x = S[j] + t * vx, y = S[j + 1] + t * vy, q = Math.hypot(x, y); if (q < d) { d = q; u = [x, y]; } } if (!u || d > 40 || d < 1e-6) return null;
  // the other side of the face: where the line from the nearest edge through the pointer goes out of it
  const a = -u[0] / d, b = -u[1] / d; let o = Infinity; for (let j = 0; j < S.length; j += 4) { const p = S[j] * b - S[j + 1] * a, q = S[j + 2] * b - S[j + 3] * a; if (p > 0 === q > 0) continue; const k = p / (p - q), t = (S[j] + k * (S[j + 2] - S[j])) * a + (S[j + 1] + k * (S[j + 3] - S[j + 1])) * b; if (t > 0.5 && t < o) o = t; }
  return { d, room: Math.max(0.8, 0.3 * (d + o)) };
}
// how far, in px along the surface, an edge and a corner may be from the pointer and still be taken. The distance that counts is the one that is seen
export function reachOf(V, e, h, touch) { const c = touch ? { point: 8, edge: 5.5 } : { point: 6, edge: 4.5 }, q = e && faceRoom(V, e, h); return !q ? c : { edge: q.d <= Math.min(c.edge, q.room) ? (touch ? 14 : 8) : 0, point: Math.min(c.point, 1.6 * q.room) }; }
