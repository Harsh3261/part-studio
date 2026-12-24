// 3D viewport: physically based shading, studio environment, A1 mini plate, section, overhang map, measure, picking.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
export let BED = [180, 180, 180]; export let BEDNAME = 'Bambu Lab A1 mini';
const PLANES = { XY: { n: 'Top', c: 0x4a8fe0, r: [0, 0, 0] }, XZ: { n: 'Front', c: 0x4cbf6e, r: [Math.PI / 2, 0, 0] }, YZ: { n: 'Right', c: 0xe0524a, r: [0, Math.PI / 2, 0] } };

export function geoFromMesh(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  if (m.tri) g.setIndex(new THREE.BufferAttribute(m.tri, 1));
  const c = toCreasedNormals(g, 32 * Math.PI / 180);
  c.computeBoundingBox(); c.computeBoundingSphere();
  return c;
}
export function linesFrom(a) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); return g; }
export function edgesFrom(geo) { return new THREE.EdgesGeometry(geo, 28); }

function plateTexture(dark) {
  const [bx, by] = BED; const s = 2048 / Math.max(bx, by);
  const c = document.createElement('canvas'); c.width = Math.round(bx * s); c.height = Math.round(by * s);
  const x = c.getContext('2d');
  x.fillStyle = dark ? '#26282c' : '#c9cdd3'; x.fillRect(0, 0, c.width, c.height);
  const line = (a, b, cc, dd, major) => { x.strokeStyle = major ? (dark ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.25)') : (dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.09)'); x.lineWidth = major ? 3 : 2; x.beginPath(); x.moveTo(a, b); x.lineTo(cc, dd); x.stroke(); };
  for (let i = 0; i <= bx; i += 10) line(i * s, 0, i * s, c.height, i % 50 === 0);
  for (let i = 0; i <= by; i += 10) line(0, c.height - i * s, c.width, c.height - i * s, i % 50 === 0);
  x.fillStyle = dark ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.4)'; x.font = '600 40px "IBM Plex Sans",sans-serif';
  x.fillText(`${BEDNAME}  ·  ${bx} × ${by} mm`, 30, c.height - 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Viewer {
  constructor(host) {
    this.host = host;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.localClippingEnabled = true;
    host.prepend(r.domElement);
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.5, 20000);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.12; this.controls.screenSpacePanning = true;
    this.controls.addEventListener('change', () => this.render());
    this.key = new THREE.DirectionalLight(0xffffff, 1.6); this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.6;
    this.scene.add(this.key, this.key.target, new THREE.HemisphereLight(0xffffff, 0x444a55, 0.5));
    this.dark = matchMedia('(prefers-color-scheme: dark)').matches;
    this.bedOn = false; this.bed = new THREE.Group(); this.scene.add(this.bed); this.planes = new THREE.Group(); this.scene.add(this.planes); this.makeBed();
    this.content = new THREE.Group(); this.scene.add(this.content);
    this.overlay = new THREE.Group(); this.scene.add(this.overlay);
    this.clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e5); this.clipOn = false;
    this.showEdges = true; this.overhang = false;
    this.items = []; this.pickables = [];
    this.camera.position.set(220, -260, 200); this.controls.target.set(0, 0, 20);
    new ResizeObserver(() => this.resize()).observe(host); this.resize();
    const loop = () => { if (this.controls.update()) this.render(); requestAnimationFrame(loop); }; loop();
    // dragging a component (Move tool): it slides in the plane facing the viewer
    let mv = null; host.addEventListener('pointerdown', e => { if (!this.moveMode || e.target !== r.domElement) return; const h = this.raycast(e); if (!h || h.plane) return; this.controls.enabled = false; mv = { id: h.object.userData.id, s: h.point.clone(), pl: new THREE.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new THREE.Vector3()), h.point), n: 0 }; r.domElement.setPointerCapture(e.pointerId); }, true);
    r.domElement.addEventListener('pointermove', e => { if (!mv) return; const b = r.domElement.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), this.camera); const p = rc.ray.intersectPlane(mv.pl, new THREE.Vector3()); if (!p) return; mv.d = p.sub(mv.s); this.onMove && this.onMove(mv.id, mv.d, false); });
    const end = () => { if (!mv) return; const m = mv; mv = null; this.controls.enabled = true; if (m.d) this.onMove && this.onMove(m.id, m.d, true); }; r.domElement.addEventListener('pointerup', end); r.domElement.addEventListener('pointercancel', end);
    // hold to aim (touch): a crosshair above the finger picks what it points at when the finger lifts
    const aim = document.createElement('div'); aim.className = 'aim'; aim.innerHTML = '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="14"/><path d="M24 2v15M24 31v15M2 24h15M31 24h15"/><circle class="d" cx="24" cy="24" r="1.6"/></svg>'; host.append(aim); let am = null; const LIFT = 64;
    const showAim = () => { const b = host.getBoundingClientRect(); am.cx = am.x; am.cy = am.y - LIFT; aim.style.transform = `translate(${am.cx - b.left}px,${am.cy - b.top}px)`; };
    r.domElement.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || this.moveMode) return; if (am) { clearTimeout(am.t); if (am.on) aim.classList.remove('on'); this.controls.enabled = true; am = null; return; } am = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, on: false }; am.t = setTimeout(() => { if (!am) return; am.on = true; this.controls.enabled = false; aim.classList.add('on'); showAim(); }, 380); });
    r.domElement.addEventListener('pointermove', e => { if (!am || e.pointerId !== am.id) return; am.x = e.clientX; am.y = e.clientY; if (am.on) showAim(); else if (Math.hypot(am.x - am.sx, am.y - am.sy) > 8) { clearTimeout(am.t); am = null; } });
    const lift = e => { if (!am || e.pointerId !== am.id) return; clearTimeout(am.t); const a = am; am = null; if (!a.on) return; aim.classList.remove('on'); this.controls.enabled = true; down = null; if (e.type === 'pointerup') { const q = { clientX: a.cx, clientY: a.cy }; this.onPick && this.onPick(this.raycast(q), q); } }; r.domElement.addEventListener('pointerup', lift); r.domElement.addEventListener('pointercancel', lift); r.domElement.addEventListener('contextmenu', e => e.preventDefault());
    let down = null;
    r.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    r.domElement.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > (e.pointerType === 'mouse' ? 5 : 12)) return; // fingers wobble
      const hit = this.raycast(e); this.onPick && this.onPick(hit, e);
    });
  }
  setBed(name, dims, on) { BEDNAME = name; BED = dims; if (on !== undefined) this.bedOn = on; this.makeBed(); this.render(); }
  // open space: a floor grid sized to the model, the three axes, and the Top, Front and Right planes when asked for
  makeSpace() {
    const s = this.span || 100, st = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(v => s / v <= 14) || 1000, n = 12, R = n * st, P = [], Q = []; this.gridKey = st;
    for (let i = -n; i <= n; i++) { if (!i) continue; (i % 5 ? P : Q).push(i * st, -R, 0, i * st, R, 0, -R, i * st, 0, R, i * st, 0); }
    const L = (a, o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: this.dark ? 0x9aa4b2 : 0x5b6573, transparent: true, opacity: o, depthWrite: false })); l.renderOrder = -1; this.bed.add(l); }; L(P, 0.13); L(Q, 0.28);
    const ax = (c, a) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); this.bed.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: c }))); }; ax(0xe0524a, [-R, 0, 0, R, 0, 0]); ax(0x4cbf6e, [0, -R, 0, 0, R, 0]); ax(0x4a8fe0, [0, 0, 0, 0, 0, R * 0.5]);
  }
  setPlanes(on, extra = []) { // [{id, m, name, sel}] are the part's own planes
    for (const c of [...this.planes.children]) { this.planes.remove(c); c.geometry?.dispose(); }
    const s = Math.max(20, (this.span || 60) * 0.6), add = (id, name, col, set, sel) => { const g = new THREE.Group(); set(g); const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: sel ? 0.28 : 0.13, side: THREE.DoubleSide, depthWrite: false })); m.userData.plane = id; m.userData.name = name; const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.9 })); g.add(m, e); this.planes.add(g); };
    if (on) for (const k in PLANES) add(k, PLANES[k].n, PLANES[k].c, g => g.rotation.set(...PLANES[k].r)); for (const q of extra) add('pl:' + q.id, q.name, 0xb98cf0, g => { const m = q.m; g.matrixAutoUpdate = false; g.matrix.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1); }, q.sel); this.render();
  }
  mmPerPx(p) { return 2 * this.camera.position.distanceTo(p) * Math.tan(this.camera.fov * Math.PI / 360) / (this.host.clientHeight || 1); }
  toScreen(p) { const v = new THREE.Vector3(p[0], p[1], p[2]).project(this.camera); return [(v.x + 1) / 2 * this.host.clientWidth, (1 - v.y) / 2 * this.host.clientHeight, v.z]; }
  glow(a, col = 0xff7a1a) { const l = new THREE.LineSegments(linesFrom(new Float32Array(a)), new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true })); l.renderOrder = 11; this.overlay.add(l); this.render(); }
  setTheme(dark) { if (dark === this.dark) return; this.dark = dark; this.makeBed(); this.render(); }
  makeBed() {
    for (const c of [...this.bed.children]) { this.bed.remove(c); c.geometry?.dispose(); }
    if (!this.bedOn) { this.makeSpace(); return; }
    const tex = plateTexture(this.dark);
    const [bx, by, bz] = BED;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(bx, by, 2), [0, 0, 0, 0, 0, 0].map((_, i) => i === 4
      ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.1 })
      : new THREE.MeshStandardMaterial({ color: this.dark ? 0x1c1d20 : 0xa7acb3, roughness: 0.7 })));
    plate.position.z = -1.02; plate.receiveShadow = true; this.bed.add(plate);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(bx, by), new THREE.ShadowMaterial({ opacity: this.dark ? 0.45 : 0.25 }));
    sh.position.z = 0.01; sh.receiveShadow = true; this.bed.add(sh);
    const vol = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(bx, by, bz)), new THREE.LineDashedMaterial({ color: this.dark ? 0x5a6270 : 0x8a919b, dashSize: 4, gapSize: 3, transparent: true, opacity: 0.6 }));
    vol.position.z = bz / 2; vol.computeLineDistances(); this.bed.add(vol);
    const ax = (c, v) => { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0.05), new THREE.Vector3(...v)]); return new THREE.Line(g, new THREE.LineBasicMaterial({ color: c })); };
    this.bed.add(ax(0xe0524a, [25, 0, 0.05]), ax(0x4cbf6e, [0, 25, 0.05]), ax(0x4a8fe0, [0, 0, 25]));
  }
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.render();
  }
  render() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.renderer.render(this.scene, this.camera); this.onDraw && this.onDraw(); });
  }
  clear() {
    this.content.traverse(o => { if (o.userData.cap) { o.material.map.dispose(); o.material.dispose(); o.geometry.dispose(); } });
    for (const c of [...this.content.children]) this.content.remove(c);
    this.items = []; this.pickables = []; this.clearMeasure();
  }
  material(color, opts = {}) {
    return new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.02, clearcoat: 0.25, clearcoatRoughness: 0.5, side: THREE.FrontSide,
      clippingPlanes: this.clipOn ? [this.clip] : [], polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...opts });
  }
  // Cut faces: count back and front faces in the stencil buffer, then fill what is inside the solid with its own colour and hatching
  cap(it, g, bb) {
    const k = 10 + 3 * this.items.length, pass = (side, op) => { const m = new THREE.Mesh(it.geo, new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, clippingPlanes: [this.clip], stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op })); m.renderOrder = k; g.add(m); };
    pass(THREE.BackSide, THREE.IncrementWrapStencilOp); pass(THREE.FrontSide, THREE.DecrementWrapStencilOp);
    const c = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3()).length() * 1.1 || 1, flip = this.items.length % 2, col = new THREE.Color(it.color).lerp(new THREE.Color(0xffffff), 0.12), ln = col.clone().multiplyScalar(0.55);
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'); x.fillStyle = '#' + col.getHexString(); x.fillRect(0, 0, 32, 32); x.strokeStyle = '#' + ln.getHexString(); x.lineWidth = 2; x.beginPath(); for (const o of [-32, 0, 32]) { x.moveTo(o - 2, flip ? -2 : 34); x.lineTo(o + 34, flip ? 34 : -2); } x.stroke();
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(26, 26); tx.anisotropy = 4;
    const q = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp }));
    this.clip.projectPoint(c, q.position); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.clip.normal); q.renderOrder = k + 1; q.userData.cap = true; if (g.matrixAutoUpdate) g.add(q); else { q.applyMatrix4(g.matrix.clone().invert()); g.add(q); }
  }
  // items: [{id, geo, edges, color, matrix (THREE.Matrix4), sel, ghost}]
  setItems(items) {
    this.clear(); const bbAll = new THREE.Box3(); if (this.clipOn) for (const it of items) if (!it.hl && !it.ghost) { if (!it.geo.boundingBox) it.geo.computeBoundingBox(); const b = it.geo.boundingBox.clone(); bbAll.union(it.matrix ? b.applyMatrix4(it.matrix) : b); }
    for (const it of items) {
      const g = new THREE.Group(); g.userData.id = it.id;
      if (it.matrix) { g.matrixAutoUpdate = false; g.matrix.copy(it.matrix); }
      if (it.hl) { const l = new THREE.LineSegments(it.hl, new THREE.LineBasicMaterial({ color: 0xff7a1a, depthTest: false, transparent: true })); l.renderOrder = 9; g.add(l); this.content.add(g); continue; }
      if (it.ghost) {
        const m = new THREE.Mesh(it.geo, new THREE.MeshBasicMaterial({ color: it.color, transparent: true, opacity: 0.22, depthWrite: false }));
        const e = new THREE.LineSegments(it.edges, new THREE.LineBasicMaterial({ color: it.color, transparent: true, opacity: 0.85 }));
        g.add(m, e); this.content.add(g); continue;
      }
      let geo = it.geo;
      const see = it.glass || this.xray; const mat = this.material(it.color, it.sel ? { emissive: new THREE.Color(0x2a6fd6), emissiveIntensity: 0.35 } : {});
      if (see) { mat.transparent = true; mat.opacity = 0.22; mat.depthWrite = false; mat.side = THREE.DoubleSide; mat.clearcoat = 0; }
      if (this.overhang) { geo = this.overhangGeo(geo, it.matrix); mat.vertexColors = true; mat.color.set(0xffffff); }
      const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = !see; mesh.receiveShadow = !see; mesh.userData.id = it.id; mesh.userData.glass = !!it.glass; if (see) mesh.renderOrder = 3;
      g.add(mesh); this.pickables.push(mesh);
      if (this.clipOn && !see) this.cap(it, g, bbAll);
      if (this.showEdges && it.edges) g.add(new THREE.LineSegments(it.edges, new THREE.LineBasicMaterial({ color: this.dark ? 0x0b0c0e : 0x22262c, transparent: true, opacity: 0.75, clippingPlanes: this.clipOn ? [this.clip] : [] })));
      this.content.add(g); this.items.push(it);
    }
    const bb = this.bounds(); this.span = bb.isEmpty() ? 60 : Math.max(10, ...['x', 'y', 'z'].flatMap(k => [Math.abs(bb.min[k]), Math.abs(bb.max[k])]).map(q => q * 2)); if (!this.bedOn && [1, 2, 5, 10, 20, 50, 100, 200, 500].find(q => this.span / q <= 14) !== this.gridKey) this.makeBed();
    this.updateLight(); this.render();
  }
  overhangGeo(geo, matrix) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const p = g.attributes.position; const col = new Float32Array(p.count * 3);
    const base = new THREE.Color(0x9aa6b4), warn = new THREE.Color(0xf0a63a), bad = new THREE.Color(0xe0453a);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
    const nm = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;
    const box = new THREE.Box3().setFromBufferAttribute(p); if (matrix) box.applyMatrix4(matrix);
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      if (matrix) { a.applyMatrix4(matrix); b.applyMatrix4(matrix); c.applyMatrix4(matrix); }
      n.subVectors(c, b).cross(a.clone().sub(b)).normalize().negate();
      const minz = Math.min(a.z, b.z, c.z);
      let k = base; if (minz > box.min.z + 0.3) { if (n.z < -0.866) k = bad; else if (n.z < -0.707) k = warn; }
      for (let j = 0; j < 3; j++) { col[3 * (i + j)] = k.r; col[3 * (i + j) + 1] = k.g; col[3 * (i + j) + 2] = k.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  }
  bounds() {
    this.scene.updateMatrixWorld(true); const b = new THREE.Box3();
    this.content.traverse(o => { if (o.isMesh && o.userData.id && !o.userData.cap) { const bb = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox); b.union(bb.clone().applyMatrix4(o.matrixWorld)); } });
    return b;
  }
  updateLight() {
    const b = this.bounds(); const c = b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3());
    const r = b.isEmpty() ? 100 : Math.max(60, b.getSize(new THREE.Vector3()).length());
    this.key.position.set(c.x + r * 0.6, c.y - r * 0.9, c.z + r * 1.6); this.key.target.position.copy(c);
    const s = this.key.shadow.camera; s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = r * 5; s.updateProjectionMatrix();
  }
  view(name) {
    const b = this.bounds(); const empty = b.isEmpty();
    const c = empty ? new THREE.Vector3(0, 0, 0) : b.getCenter(new THREE.Vector3());
    const rad = empty ? 60 : Math.max(8, b.getSize(new THREE.Vector3()).length() / 2);
    const dirs = { iso: [1, -1.15, 0.85], top: [0, -0.0001, 1], front: [0, -1, 0], right: [1, 0, 0], back: [0, 1, 0], bottom: [0, 0.0001, -1] };
    const d = new THREE.Vector3(...(dirs[name] || dirs.iso)).normalize();
    const dist = rad / Math.sin(this.camera.fov * Math.PI / 360) * (this.camera.aspect < 1 ? 1.25 / this.camera.aspect : 1.1);
    if (name === 'fit') { const cur = this.camera.position.clone().sub(this.controls.target).normalize(); d.copy(cur); }
    this.controls.target.copy(c); this.camera.position.copy(c).addScaledVector(d, dist);
    this.camera.near = dist / 200; this.camera.far = dist * 20; this.camera.updateProjectionMatrix(); this.controls.update(); this.render();
  }
  // turn to look straight at a face
  look(n, p) {
    const d = new THREE.Vector3(...n).normalize(), dist = this.camera.position.distanceTo(this.controls.target); if (Math.abs(d.z) > 0.9999) d.y -= 1e-4;
    this.controls.target.set(...p); this.camera.position.set(...p).addScaledVector(d, dist); this.controls.update(); this.render();
  }
  setSection(on, axis, pos, flip) {
    this.clipOn = on;
    const n = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }[axis];
    const s = !!flip !== (axis === 'Y') ? 1 : -1; // the half that stays is the one facing the Right, Front or Top view
    this.clip.normal.set(n[0] * s, n[1] * s, n[2] * s); this.clip.constant = -s * pos;
  }
  raycast(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(v, this.camera);
    const hits = rc.intersectObjects(this.pickables, false).filter(h => !this.clipOn || this.clip.distanceToPoint(h.point) >= 0);
    if (!hits.length && this.planes.children.length) { const h = rc.intersectObjects(this.planes.children.flatMap(g => g.children.filter(c => c.isMesh)), false)[0]; if (h) return { plane: h.object.userData.plane, name: h.object.userData.name, point: h.point }; }
    // a tap goes through a transparent component to the solid one behind it
    return hits.find(h => !h.object.userData.glass) || hits[0] || null;
  }
  clearMeasure() { for (const c of [...this.overlay.children]) this.overlay.remove(c); this.render(); }
  marker(p, r) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff7a1a, depthTest: false }));
    m.position.copy(p); m.renderOrder = 10; this.overlay.add(m); this.render();
  }
  line(a, b) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xff7a1a, depthTest: false }));
    l.renderOrder = 10; this.overlay.add(l); this.render();
  }
}
