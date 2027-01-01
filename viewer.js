// 3D viewport: physically based shading, studio environment, A1 mini plate, section, overhang map, measure, picking.
import * as THREE from 'three';
import { SoftRenderer } from './soft.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
export let BED = [180, 180, 180]; export let BEDNAME = 'Bambu Lab A1 mini';
const PLANES = { XY: { n: 'Top', c: 0x4a8fe0, r: [0, 0, 0] }, XZ: { n: 'Front', c: 0x4cbf6e, r: [Math.PI / 2, 0, 0] }, YZ: { n: 'Right', c: 0xe0524a, r: [0, Math.PI / 2, 0] } };

export function geoFromMesh(m) {
  if (m.pk) return geoPacked(m.pk);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  if (m.tri) g.setIndex(new THREE.BufferAttribute(m.tri, 1));
  const c = toCreasedNormals(g, 32 * Math.PI / 180);
  c.computeBoundingBox(); c.computeBoundingSphere();
  return c;
}
// the same from a packed shape (pack.js): corners that are shared, short numbers, normals in a byte each
export function geoPacked(p) { const g = new THREE.BufferGeometry(), A = THREE.BufferAttribute; g.setAttribute('position', new A(p.pos, 3)); g.setAttribute('normal', new A(p.nor, 4, true)); g.setIndex(new A(p.idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g; }
export function linesPacked(p, geo) { const g = new THREE.BufferGeometry(); g.setAttribute('position', geo.attributes.position); g.setIndex(new THREE.BufferAttribute(p.li, 1)); return g; }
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

// the closed areas of flat lines, as triangles: outlines, with what lies inside them cut out by turns. line: pairs of points
export function areaOf(line) {
  const n = line.length / 6; if (n < 3 || n > 6000) return null; const P = i => [line[3 * i], line[3 * i + 1], line[3 * i + 2]], key = p => p.map(v => Math.round(v * 200)).join(), at = new Map(), used = new Uint8Array(n), near = p => { const c = p.map(v => Math.round(v * 200)); let L = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) L = L.concat(at.get([c[0] + x, c[1] + y, c[2] + z].join()) || []); return L; }, D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let i = 0; i < 2 * n; i++) { const k = key(P(i)); at.has(k) ? at.get(k).push(i) : at.set(k, [i]); } const loops = [];
  for (let s = 0; s < n; s++) { if (used[s]) continue; const L = [P(2 * s)]; let e = 2 * s + 1, ok = false; used[s] = 1; for (let g = 0; g < n; g++) { const p = P(e); if (D(p, L[0]) < 0.005) { ok = true; break; } L.push(p); const nx = near(p).filter(i => !used[i >> 1] && D(P(i), p) < 0.005); if (nx.length !== 1) break; used[nx[0] >> 1] = 1; e = nx[0] ^ 1; } if (ok && L.length > 2) loops.push(L); }
  if (!loops.length) return null; const nrm = L => { let v = [0, 0, 0]; L.forEach((a, i) => { const b = L[(i + 1) % L.length]; v[0] += (a[1] - b[1]) * (a[2] + b[2]); v[1] += (a[2] - b[2]) * (a[0] + b[0]); v[2] += (a[0] - b[0]) * (a[1] + b[1]); }); return v; }; let N = [0, 0, 0]; for (const L of loops) { const v = nrm(L); if (Math.hypot(...v) > Math.hypot(...N)) N = v; } const l = Math.hypot(...N); if (l < 1e-9) return null; N = N.map(v => v / l); const o = loops[0][0]; for (const L of loops) for (const p of L) if (Math.abs((p[0] - o[0]) * N[0] + (p[1] - o[1]) * N[1] + (p[2] - o[2]) * N[2]) > 0.02) return null;
  const ax = Math.abs(N[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0], U = new THREE.Vector3(...ax).cross(new THREE.Vector3(...N)).normalize(), V = new THREE.Vector3(...N).cross(U), S = loops.map(L => { const Q = L.map(p => new THREE.Vector2((p[0] - o[0]) * U.x + (p[1] - o[1]) * U.y + (p[2] - o[2]) * U.z, (p[0] - o[0]) * V.x + (p[1] - o[1]) * V.y + (p[2] - o[2]) * V.z)); return { L, Q, a: Math.abs(THREE.ShapeUtils.area(Q)) }; }).filter(s => s.a > 1e-6).sort((a, b) => b.a - a.a), has = (Q, p) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i].y > p.y) !== (Q[j].y > p.y) && p.x < (Q[j].x - Q[i].x) * (p.y - Q[i].y) / (Q[j].y - Q[i].y) + Q[i].x) c = !c; return c; };
  S.forEach((s, i) => { const up = S.slice(0, i).filter(q => has(q.Q, s.Q[0])); s.d = up.length; s.p = up.at(-1); s.H = []; if (s.d % 2) s.p.H.push(s); }); const out = [];
  for (const s of S) if (!(s.d % 2)) { const V3 = [...s.L, ...s.H.flatMap(h => h.L)]; for (const t of THREE.ShapeUtils.triangulateShape(s.Q.slice(), s.H.map(h => h.Q.slice()))) for (const i of t) out.push(...V3[i]); } return out.length ? new Float32Array(out) : null;
}
export class Viewer {
  constructor(host) {
    this.host = host;
    let r; try { if (Viewer.plain) throw new Error('Simple 3D was asked for'); r = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true }); } catch (e) { console.error('The 3D view falls back to simple drawing:', e); this.why = String(e?.message || e); r = new SoftRenderer(); } this.renderer = r; this.gl = r.soft ? null : r;
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; if (r.debug) r.debug.checkShaderErrors = false; r.domElement.addEventListener('webglcontextrestored', () => { this.light(); this.stale = true; this.render(); }); r.localClippingEnabled = true;
    host.prepend(r.domElement);
    this.scene = new THREE.Scene();
    if (!r.soft) this.light();
    /* the graphics card can be taken away (a sleeping tab, too little memory). The view carries on drawn simply, and goes back by itself when the card returns */
    r.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); console.error('The 3D view lost its WebGL context'); clearTimeout(this._lost); this._lost = setTimeout(() => this.simple(true), 600); }); r.domElement.addEventListener('webglcontextrestored', () => { clearTimeout(this._lost); this.simple(false); });
    this.camera = this.pcam = new THREE.PerspectiveCamera(35, 1, 0.5, 20000); this.ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20000); this.ohh = 100; this.style = 'edges'; this.hist = [];
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.12; this.controls.screenSpacePanning = true;
    this.controls.addEventListener('change', () => { this.went = true; this.render(); }); this.controls.addEventListener('start', () => this.keep()); this.controls.zoomToCursor = true;
    // mouse: left or middle drag turns, Ctrl + middle or right drag slides, Shift + middle zooms, wheel zooms at the pointer
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
    // which button does what follows the program the person is used to; OrbitControls itself swaps turning and sliding when Ctrl or Shift is held
    this.mstyle = 'sw'; let mid = 0, chord = null; r.domElement.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; const M = THREE.MOUSE, B = this.controls.mouseButtons, c = e.ctrlKey || e.metaKey, s = e.shiftKey, m = this.mstyle;
      B.MIDDLE = m === 'sw' ? (s ? M.DOLLY : M.ROTATE) : m === 'bl' ? (c ? M.DOLLY : M.ROTATE) : M.PAN; B.RIGHT = m === 'fc' && c ? M.ROTATE : M.PAN; if (e.button !== 1) return; e.preventDefault(); const t = performance.now(); if (t - mid < 350) { mid = 0; this.view('fit'); } else mid = t; }, true);
    r.domElement.addEventListener('pointermove', e => { if (this.mstyle !== 'fc' || e.pointerType === 'touch' || (e.buttons & 5) !== 5 && !((e.buttons & 6) === 6)) { if (chord) { chord = null; this.controls._panStart?.set(e.clientX, e.clientY); this.controls.enablePan = true; } return; } this.controls.enablePan = false; if (chord) this.turn((chord[0] - e.clientX) * 0.4, (chord[1] - e.clientY) * 0.4); chord = [e.clientX, e.clientY]; }, true); r.domElement.addEventListener('wheel', () => { const t = performance.now(); if (t - (this._wh || 0) > 600) this.keep(); this._wh = t; }, { capture: true, passive: true });
    this.key = new THREE.DirectionalLight(0xffffff, 1.6); this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.6;
    this.scene.add(this.key, this.key.target, new THREE.HemisphereLight(0xffffff, 0x444a55, 0.5));
    this.dark = matchMedia('(prefers-color-scheme: dark)').matches;
    this.bedOn = false; this.bed = new THREE.Group(); this.scene.add(this.bed); this.planes = new THREE.Group(); this.scene.add(this.planes); this.makeBed();
    this.content = new THREE.Group(); this.scene.add(this.content); this.many = new THREE.Group(); this.scene.add(this.many); this.bundles = []; this.stale = true; this.scene.onBeforeRender = (r, sc, cam) => this.before(cam);
    this.overlay = new THREE.Group(); this.scene.add(this.overlay);
    this.clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e5); this.clipOn = false; this.cuts = [this.clip]; this.sec = { corner: false, cap: true, hatch: true, col: null, whole: null }; this.caps = [];
    this.showEdges = true; this.overhang = false;
    this.items = []; this.pickables = [];
    this.camera.position.set(220, -260, 200); this.controls.target.set(0, 0, 20);
    new ResizeObserver(() => this.resize()).observe(host); this.resize();
    const loop = t => { this.gap = t - (this.tick || t); this.tick = t; if (this.controls.update()) this.render(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    // hold to aim (touch): a crosshair above the finger picks what it points at when the finger lifts
    const aim = document.createElement('div'); aim.className = 'aim'; aim.innerHTML = '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="14"/><path d="M24 2v15M24 31v15M2 24h15M31 24h15"/><circle class="d" cx="24" cy="24" r="1.6"/></svg>'; host.append(aim); let am = null; const LIFT = 64;
    const showAim = () => { const b = host.getBoundingClientRect(); am.cx = am.x; am.cy = am.y - LIFT; aim.style.transform = `translate(${am.cx - b.left}px,${am.cy - b.top}px)`; };
    r.domElement.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || this.moveMode) return; if (am) { clearTimeout(am.t); if (am.on) aim.classList.remove('on'); this.controls.enabled = true; am = null; return; } am = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, on: false }; am.t = setTimeout(() => { if (!am) return; am.on = true; this.controls.enabled = false; aim.classList.add('on'); showAim(); }, 380); });
    r.domElement.addEventListener('pointermove', e => { if (!am || e.pointerId !== am.id) return; am.x = e.clientX; am.y = e.clientY; if (am.on) showAim(); else if (Math.hypot(am.x - am.sx, am.y - am.sy) > 8) { clearTimeout(am.t); am = null; } });
    const lift = e => { if (!am || e.pointerId !== am.id) return; clearTimeout(am.t); const a = am; am = null; if (!a.on) return; aim.classList.remove('on'); this.controls.enabled = true; down = null; if (e.type === 'pointerup') { const q = { clientX: a.cx, clientY: a.cy, held: true }; this.onPick && this.onPick(this.raycast(q), q); } }; r.domElement.addEventListener('pointerup', lift); r.domElement.addEventListener('pointercancel', lift); r.domElement.addEventListener('contextmenu', e => e.preventDefault());
    // a touch must not turn into a second, late click on whatever has just appeared under the finger
    r.domElement.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); r.domElement.addEventListener('pointerdown', () => { const a = document.activeElement; if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) a.blur(); }, true);
    let down = null;
    r.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    r.domElement.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > (e.pointerType === 'mouse' ? 5 : 12)) return; // fingers wobble
      if (e.button === 1) return; if (e.button === 2) { this.onMenu && this.onMenu(this.raycast(e), e); return; } if (this.areaOn) return;
      const hit = this.raycast(e); this.onPick && this.onPick(hit, e);
    });
  }
  // the light of the room is a picture on the graphics card. It is gone when the card was taken away, and the model came back dark
  light() { this.scene.environment = new THREE.PMREMGenerator(this.gl).fromScene(new RoomEnvironment(), 0.04).texture; }
  simple(on) { /* a second picture over the dead one; the pointer still goes to the one underneath */
    if (!this.gl || on === !!this.renderer.soft) return; if (on) { const s = new SoftRenderer(), c = this.gl.domElement, d = s.domElement; d.className = 'softgl'; d.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; c.after(d); s.localClippingEnabled = true; this.renderer = s; } else { this.renderer.domElement.remove(); this.renderer = this.gl; } this.stale = true; this.asOne(!on); this.onSimple && this.onSimple(on); this.resize(); this.render(); }
  // ---- camera: perspective or parallel, earlier views, zoom to an area, small turns ----
  get persp() { return this.camera === this.pcam; }
  setPersp(on) {
    if (on === this.persp) return; const from = this.camera, to = on ? this.pcam : this.ocam, t = this.controls.target, d = from.position.clone().sub(t), dist = d.length() || 1, k = Math.tan(this.pcam.fov * Math.PI / 360); d.normalize();
    if (on) { const D = this.ohh / this.ocam.zoom / k; to.position.copy(t).addScaledVector(d, D); to.near = D / 200; to.far = D * 20; } else { this.ohh = dist * k; this.ocam.zoom = 1; const D = Math.max(dist, (this.span || 60) * 6); to.position.copy(t).addScaledVector(d, D); to.near = 0.01; to.far = D * 6; }
    to.up.copy(from.up); this.camera = to; this.controls.object = to; this.resize(); this.controls.update(); this.render();
  }
  tick = 0;
  state() { return { at: ++this.tick, p: this.camera.position.clone(), t: this.controls.target.clone(), z: this.camera.zoom, h: this.ohh, o: !this.persp }; }
  keep() { this.rest?.(); const s = this.state(), l = this.hist[this.hist.length - 1]; if (l && l.p.distanceTo(s.p) < 1e-6 && l.t.distanceTo(s.t) < 1e-6 && l.z === s.z) return; this.hist.push(s); if (this.hist.length > 30) this.hist.shift(); }
  prev() { const s = this.hist.pop(); return s ? this.back(s) : false; }
  back(s) { if (s.o === this.persp) this.setPersp(!s.o); this.camera.position.copy(s.p); this.controls.target.copy(s.t); this.camera.zoom = s.z; this.ohh = s.h; this.resize(); this.controls.update(); this.render(); return true; }
  // go close to a spot, keeping the direction; prev() brings the earlier view back
  // a box now covers px of the window from the left: move the model aside, and back a little if it does not fit beside it
  roomFor(px) {
    if (this.bounds().isEmpty()) return; const W = this.host.clientWidth, span = () => { this.camera.updateMatrixWorld(); let a = Infinity, b = -Infinity; for (const p of this.outline()) { const x = this.toScreen(p.toArray())[0]; if (x < a) a = x; if (x > b) b = x; } return [a, b]; }; let [a, b] = span(); const free = W - px; if (a >= px || free < 160 || b < 0 || a > W) return; if (a < -0.25 * W && b > 1.25 * W) return; // looked at from close by: leave it
    if (b - a > free - 24) { this.closer(this.controls.target.clone(), Math.min(2.5, (b - a) / (free - 24))); [a, b] = span(); } const dx = px + (free - (b - a)) / 2 - a, c = this.camera, t = this.controls.target, r = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0), k = -dx * this.mmPerPx(t); c.position.addScaledVector(r, k); t.addScaledVector(r, k); this.controls.update(); this.render();
  }
  closer(p, f) { this.keep(); const c = this.camera, t = this.controls.target, d = p.clone().sub(t); c.position.add(d); t.copy(p); if (this.persp) c.position.sub(t).multiplyScalar(f).add(t); else { c.zoom /= f; c.updateProjectionMatrix(); } this.controls.update(); this.render(); }
  zoomBy(k) { this.keep(); if (this.persp) { const t = this.controls.target; this.camera.position.sub(t).multiplyScalar(1 / k).add(t); } else { this.camera.zoom *= k; this.camera.updateProjectionMatrix(); } this.controls.update(); this.render(); }
  mouse(style) { this.mstyle = style; }
  turn(a, b, roll = 0) { // degrees: around the vertical, up and down, around the line of sight
    this.keep(); const t = this.controls.target, s = new THREE.Spherical(), q = new THREE.Quaternion().setFromUnitVectors(this.camera.up, new THREE.Vector3(0, 1, 0)), d = this.camera.position.clone().sub(t).applyQuaternion(q); s.setFromVector3(d); s.theta -= a * Math.PI / 180; s.phi = Math.max(1e-4, Math.min(Math.PI - 1e-4, s.phi - b * Math.PI / 180)); this.camera.position.copy(t).add(d.setFromSpherical(s).applyQuaternion(q.invert())); this.controls.update(); this.render();
  }
  slide(dx, dy) { this.keep(); const k = this.mmPerPx(this.controls.target), v = new THREE.Vector3(-dx * k, dy * k, 0).applyQuaternion(this.camera.quaternion); this.camera.position.add(v); this.controls.target.add(v); this.controls.update(); this.render(); }
  area(done) { // drag a box, and it fills the view
    if (this.areaOn) return; this.areaOn = true; this.controls.enabled = false; const el = this.renderer.domElement, box = document.createElement('div'); box.className = 'zbox'; this.host.append(box); el.style.cursor = 'zoom-in'; let s = null; const at = e => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const dn = e => { s = at(e); el.setPointerCapture(e.pointerId); }, mv = e => { if (!s) return; const q = at(e); box.style.cssText = `display:block;left:${Math.min(s[0], q[0])}px;top:${Math.min(s[1], q[1])}px;width:${Math.abs(q[0] - s[0])}px;height:${Math.abs(q[1] - s[1])}px`; };
    const end = () => { el.removeEventListener('pointerdown', dn); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); removeEventListener('keydown', esc, true); box.remove(); el.style.cursor = ''; this.controls.enabled = true; setTimeout(() => { this.areaOn = false; done && done(); }, 0); }, esc = e => { if (e.key === 'Escape') { e.stopPropagation(); end(); } };
    const up = e => { if (!s) return; const q = at(e), w = Math.abs(q[0] - s[0]), h = Math.abs(q[1] - s[1]); if (w > 6 && h > 6) { const W = this.host.clientWidth, H = this.host.clientHeight; this.keep(); const st = this.hist.pop(); this.slide(W / 2 - (s[0] + q[0]) / 2, H / 2 - (s[1] + q[1]) / 2); this.zoomBy(Math.min(W / w, H / h)); while (this.hist.length && this.hist[this.hist.length - 1].at > st.at) this.hist.pop(); this.hist.push(st); } end(); };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); addEventListener('keydown', esc, true); return end;
  }
  setBed(name, dims, on) { BEDNAME = name; BED = dims; if (on !== undefined) this.bedOn = on; this.makeBed(); this.render(); }
  // open space: a floor grid sized to the model, the three axes, and the Top, Front and Right planes when asked for
  makeSpace() {
    const s = this.span || 100, st = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(v => s / v <= 14) || 1000, n = 12, R = n * st, P = [], Q = []; this.gridKey = st;
    for (let i = -n; i <= n; i++) { if (!i) continue; (i % 5 ? P : Q).push(i * st, -R, 0, i * st, R, 0, -R, i * st, 0, R, i * st, 0); }
    const L = (a, o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: this.dark ? 0x9aa4b2 : 0x5b6573, transparent: true, opacity: o, depthWrite: false })); l.renderOrder = -1; this.bed.add(l); }; if (!this.gridOff) { L(P, 0.13); L(Q, 0.28); } if (this.xyzOff) return;
    const ax = (c, a) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); this.bed.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: c }))); }; ax(0xe0524a, [-R, 0, 0, R, 0, 0]); ax(0x4cbf6e, [0, -R, 0, 0, R, 0]); ax(0x4a8fe0, [0, 0, 0, 0, 0, R * 0.5]);
  }
  // the lines of an item: smooth joins as they are, faint, or not at all
  wires(it, mat) {
    const g = it.edges, n = it.sharp; if (!g?.attributes.position) return []; /* a result can be shown without its edges */ const all = g.index ? g.index.count : g.attributes.position.count, part = (a, c) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', g.attributes.position); if (g.index) q.setIndex(g.index); q.setDrawRange(a, c); q.userData.lent = true; return q; }; const F = this.lod && it.far, fe = F?.edges, away = (o, a, c) => { if (!fe) return o; if (a == null) { o.userData.far = fe; return o; } const q = new THREE.BufferGeometry(); q.setAttribute('position', fe.attributes.position); q.setIndex(fe.index); q.setDrawRange(a, c); q.userData.lent = true; o.userData.far = q; return o; };
    if (n == null || n >= all || this.tangent === 'on' || !this.tangent) return [away(new THREE.LineSegments(g, mat))];
    const out = [away(new THREE.LineSegments(part(0, n), mat), 0, F?.sharp)]; if (this.tangent === 'faint') { const m = mat.clone(); m.transparent = true; m.opacity = 0.22; out.push(away(new THREE.LineSegments(part(n, all - n), m), F?.sharp, fe ? fe.index.count - F.sharp : 0)); } return out;
  }
  // centre lines, sketches and origins on top of the model. They hang on the part they belong to, so they move with it
  // the sketch whose closed area lies under the pointer
  areaAt(e) { const L = []; this.content.traverse(c => { if (c.userData.area) L.push(c); }); if (!L.length) return null; const b = this.renderer.domElement.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), this.camera); let best = null; for (const m of L) { const H = []; THREE.Mesh.prototype.raycast.call(m, rc, H); for (const h of H) if (!best || h.distance < best.d) best = { d: h.distance, id: m.userData.area }; } return best?.id || null; }
  extras(id, X) {
    let g = this.content.children.find(c => c.userData.id === id); if (!g) { if (id !== 'part' || !(X.made?.length || X.sketches?.length || X.axes?.length || X.origin)) return; g = new THREE.Group(); g.userData.id = id; this.content.add(g); } /* sketches and axes show before there is a solid */ for (const c of g.children.filter(c => c.userData.extra)) { g.remove(c); c.geometry?.dispose(); c.material?.dispose(); }
    const put = (a, col, dash, over) => { if (!a?.length) return; const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(a, 3)); const s = this.span || 60, l = new THREE.LineSegments(q, dash ? new THREE.LineDashedMaterial({ color: col, dashSize: s / 40, gapSize: s / 130, depthTest: !over, transparent: true, opacity: 0.95 }) : new THREE.LineBasicMaterial({ color: col, depthTest: !over, transparent: true })); if (dash) l.computeLineDistances(); l.renderOrder = 8; l.userData.extra = true; g.add(l); };
    for (const q of X.made || []) { const s = this.span || 60, m = q.m, o = [m[3], m[7], m[11]], v = k => [m[k], m[4 + k], m[8 + k]], line = (k, a, b) => new Float32Array([...o.map((t, i) => t + v(k)[i] * a), ...o.map((t, i) => t + v(k)[i] * b)]); if (q.pt) { const r = s * 0.022, col = q.sel ? 0x1f6fd1 : this.dark ? 0xc9a2ff : 0x7a4fd0, a = []; for (const k of [0, 1, 2]) a.push(...line(k, -r * 1.7, r * 1.7)); put(new Float32Array(a), col, false, true); const b = new THREE.Mesh(new THREE.SphereGeometry(r * 0.45, 12, 8), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true })); b.position.set(...o); b.renderOrder = 9; b.userData.extra = true; b.raycast = () => { }; g.add(b); } else if (q.cs) [0xe0524a, 0x2f9e58, 0x3f83d8].forEach((c, k) => { const l = s * (q.sel ? 0.2 : 0.15), up = new THREE.Vector3(0, 1, 0), rod = new THREE.CylinderGeometry(l * 0.022, l * 0.022, l * 0.82, 8), tip = new THREE.ConeGeometry(l * 0.07, l * 0.2, 14); rod.translate(0, l * 0.41, 0); tip.translate(0, l * 0.9, 0); for (const y of [rod, tip]) { const e = new THREE.Mesh(y, new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.95 })); e.quaternion.setFromUnitVectors(up, new THREE.Vector3(...v(k)).normalize()); e.position.set(...o); e.renderOrder = 9; e.userData.extra = true; e.raycast = () => { }; g.add(e); } }); else put(line(2, -s * 0.62, s * 0.62), q.sel ? 0x1f6fd1 : this.dark ? 0xc9a2ff : 0x7a4fd0, !q.sel, true); }
    put(X.axes, this.dark ? 0xffa14a : 0xb4530a, true, true); for (const k of X.sketches || []) { put(k.line, k.dim ? (this.dark ? 0x9aa6b4 : 0x5f6f82) : this.dark ? 0x6fb0ff : 0x1f5fd0, false, true); if (k.line?.length) g.children[g.children.length - 1].userData.sk = true; if (k.fill) { const T = areaOf(k.line); if (T) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(T, 3)); const m = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color: this.dark ? 0x6fb0ff : 0x1f5fd0, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 7; m.raycast = () => { }; m.userData.extra = true; m.userData.area = k.id; g.add(m); } } } if (X.origin) { const r = (this.span || 60) * 0.06; put(new Float32Array([0, 0, 0, r, 0, 0]), 0xe0524a, false, true); put(new Float32Array([0, 0, 0, 0, r, 0]), 0x2f9e58, false, true); put(new Float32Array([0, 0, 0, 0, 0, r]), 0x3f83d8, false, true); } if (X.mid) { const r = (this.span || 60) * 0.035, [x, y, z] = X.mid, a = []; for (let k = 0; k < 24; k++) for (const f of [t => [Math.cos(t), Math.sin(t), 0], t => [Math.cos(t), 0, Math.sin(t)], t => [0, Math.cos(t), Math.sin(t)]]) for (const t of [k, k + 1]) { const q = f(t * Math.PI / 12); a.push(x + r * q[0], y + r * q[1], z + r * q[2]); } for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) a.push(x - 1.6 * r * d[0], y - 1.6 * r * d[1], z - 1.6 * r * d[2], x + 1.6 * r * d[0], y + 1.6 * r * d[1], z + 1.6 * r * d[2]); put(new Float32Array(a), 0xd6336c, false, true); } this.render();
  }
  setPlanes(on, extra = []) { // [{id, m, name, sel}] are the part's own planes
    for (const c of [...this.planes.children]) { this.planes.remove(c); c.geometry?.dispose(); }
    const s = Math.max(20, (this.span || 60) * 0.6), add = (id, name, col, set, sel) => { const g = new THREE.Group(); set(g); const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: sel ? 0.28 : 0.13, side: THREE.DoubleSide, depthWrite: false })); m.userData.plane = id; m.userData.name = name; const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.9 })); g.add(m, e); this.planes.add(g); };
    if (on) for (const k in PLANES) if (on === true || on.has(k)) add(k, PLANES[k].n, PLANES[k].c, g => g.rotation.set(...PLANES[k].r)); for (const q of extra) add('pl:' + q.id, q.name, 0xb98cf0, g => { const m = q.m; g.matrixAutoUpdate = false; g.matrix.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1); }, q.sel); this.render();
  }
  // back off along the way it looks now, until the whole model stays in the picture from every side
  wide() { const b = new THREE.Box3().setFromObject(this.content); if (b.isEmpty()) return; const q = b.getBoundingSphere(new THREE.Sphere()), R = q.radius * 1.04, w = (this.host.clientWidth || 1) / (this.host.clientHeight || 1), d = this.camera.position.clone().sub(this.controls.target).normalize(); this.controls.target.copy(q.center); if (this.persp) { const h = this.camera.fov * Math.PI / 360; this.camera.position.copy(q.center).addScaledVector(d, R / Math.sin(Math.min(h, Math.atan(Math.tan(h) * w)))); } else { const D = Math.max(R * 12, 100); this.ohh = R / Math.min(1, w); this.ocam.zoom = 1; this.ocam.near = 0.01; this.ocam.far = D * 4; this.ocam.position.copy(q.center).addScaledVector(d, D); this.resize(); } this.controls.update(); }
  // is all of the model inside the window? null when there is none
  shows(low = this.low?.() || 0) { const b = this.bounds(); if (b.isEmpty()) return null; this.camera.updateMatrixWorld(); const w = this.host.clientWidth, h = this.host.clientHeight, t = Math.min(this.top?.() || 0, h * 0.4) - 12, lo = h - low + 12, P = this.camera.projectionMatrix.clone().multiply(this.camera.matrixWorldInverse), v = new THREE.Vector3(), M = new THREE.Matrix4(); let ok = true, n = 0, solid = false; const look = o => { const p = o.geometry.attributes.position, st = Math.max(1, Math.ceil(n / 3000)); M.multiplyMatrices(P, o.matrixWorld); for (let i = 0; ok && i < p.count; i += st) { v.fromBufferAttribute(p, i).applyMatrix4(M); const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; if (v.z > 1 || x < -4 || x > w + 4 || y < t || y > lo) ok = false; } }; this.content.traverse(o => { if (o.isMesh && o.userData.id && !o.userData.cap) { solid = true; n += o.geometry.attributes.position.count; } }); this.content.traverse(o => { if (ok && (solid ? o.isMesh && o.userData.id && !o.userData.cap : o.userData.sk)) look(o); }); return ok; }
  mmPerPx(p) { if (!this.persp) return 2 * this.ohh / this.ocam.zoom / (this.host.clientHeight || 1); return 2 * this.camera.position.distanceTo(p) * Math.tan(this.camera.fov * Math.PI / 360) / (this.host.clientHeight || 1); }
  toScreen(p) { const v = new THREE.Vector3(p[0], p[1], p[2]).project(this.camera); return [(v.x + 1) / 2 * this.host.clientWidth, (1 - v.y) / 2 * this.host.clientHeight, v.z]; }
  glow(a, col = 0xff7a1a) { const l = new THREE.LineSegments(linesFrom(new Float32Array(a)), new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true })); l.renderOrder = 11; this.overlay.add(l); this.render(); }
  // thin broken lines on the model, such as the ways the parts of an exploded view took. L: ends of straight pieces, or null
  // solid: pairs of points drawn as full lines, such as the springs of a motion study
  trail(L, solid) {
    for (const k of ['trailL', 'trailS']) { const o = this[k]; if (o) { this.scene.remove(o); o.geometry.dispose(); o.material.dispose(); this[k] = null; } } if (solid?.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(solid), 3)); const l = this.trailS = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: this.dark ? 0x7fb2ff : 0x1c5fb8 })); l.frustumCulled = false; l.renderOrder = 4; this.scene.add(l); } if (!L?.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(L), 3)); const s = (this.span || 60) / 90, l = this.trailL = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color: this.dark ? 0x9aa4b2 : 0x5b6573, dashSize: s, gapSize: s * 0.6, transparent: true, opacity: 0.8, depthWrite: false })); l.computeLineDistances(); l.frustumCulled = false; l.renderOrder = 4; this.scene.add(l);
  }
  // things picked on a model: faces tinted, edges drawn thick, corners as a dot, each in its own colour. L: [{ tri, line, p, k, n, plane, col, M }]
  hi(L, own = 'hiG') {
    if (!this[own]) { this[own] = new THREE.Group(); this.scene.add(this[own]); } const G = this[own]; for (const c of [...G.children]) { G.remove(c); c.geometry?.dispose(); c.material?.dispose(); } const k = this.mmPerPx(this.controls.target), up = new THREE.Vector3(0, 1, 0); if (own === 'hiG') { this.hiL = L; this.hiK = k; }
    for (const q of L) { const put = (g, o, r) => { const m = g.isObject3D ? g : new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: q.col, transparent: true, opacity: o, depthTest: false, side: THREE.DoubleSide })); m.renderOrder = r; if (q.M) { m.matrixAutoUpdate = false; m.matrix.copy(q.M); } G.add(m); return m; };
      if (q.tri) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q.tri), 3)); put(g, q.o || 0.42, 12); }
      if (q.plane && q.k === 'plane') { const g = new THREE.PlaneGeometry(q.plane, q.plane); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...q.n))); put(g, 0.22, 12); }
      const line = q.plane && q.k === 'line' ? [-1, 1].flatMap(s => q.n.map((v, i) => q.p[i] + s * v * q.plane)) : q.k !== 'point' && q.line, n = line ? line.length / 6 : 0;
      if (n) { const I = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1), new THREE.MeshBasicMaterial({ color: q.col, depthTest: false, transparent: true, opacity: 0.95 }), n), a = new THREE.Vector3(), b = new THREE.Vector3(), M = new THREE.Matrix4(), w = (q.tri ? 1 : 2.2) * k; for (let i = 0; i < n; i++) { a.fromArray(line, 6 * i); b.fromArray(line, 6 * i + 3); const l = a.distanceTo(b) || 1e-9, d = b.clone().sub(a).divideScalar(l); M.compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, d), new THREE.Vector3(w, l, w)); I.setMatrixAt(i, M); } I.frustumCulled = false; put(I, 1, 13); }
      if (q.arrow) { // always the same size on the screen: a shaft and a head, tip at p, seen through everything
        const L = 58 * k, H = 17 * k, g1 = new THREE.CylinderGeometry(2.6 * k, 2.6 * k, L - H, 10), g2 = new THREE.ConeGeometry(7.5 * k, H, 16); g1.translate(0, -(L + H) / 2, 0); g2.translate(0, -H / 2, 0); const Q = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(...q.arrow.d)); for (const g of [g1, g2]) { g.applyQuaternion(Q); g.translate(...q.arrow.p.map((v, i) => v + (q.arrow.off ? q.arrow.d[i] * L : 0))); put(g, 0.95, 15); } }
      if (q.k === 'point' || q.k === 'ball') { const g = new THREE.SphereGeometry(6 * k, 18, 12); g.translate(...q.p); put(g, 0.95, 14); } } this.render();
  }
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
  // a panel that opens or closes on a phone changes the height a lot. The part keeps its size on the screen, and is made smaller only if it would no longer fit. Going back gives the old view again
  // on a phone the row of tools lies over the top of the window: a part that was all in sight is not pushed behind it when the window gets smaller, or a hole just put on its top could not be seen
  stay(w, h) {
    const [w0, h0] = this.was || [0, 0]; this.was = [w, h]; if (!(w0 > 40 && h0 > 40 && w > 40 && h > 40) || (w === w0 && h === h0)) return; const t = this.controls.target, d0 = this.slid; this.slid = null; if (d0 && d0.t.distanceTo(t) < 1e-9 + 1e-9 * t.length()) { t.sub(d0.v); this.camera.position.sub(d0.v); }
    const tv = Math.tan(this.pcam.fov * Math.PI / 360), P = this.persp, size = () => P ? this.pcam.position.distanceTo(t) : this.ohh / this.ocam.zoom, was = size(), M = this.seen ||= new Map(), key = w + 'x' + h, same = this.stood && Math.abs(this.stood - was) < 1e-6 * was; if (!same) M.clear(); M.set(w0 + 'x' + h0, was);
    const tp = h < h0 - 40 && !document.documentElement.classList.contains('pc') && !document.body.classList.contains('m-asm') ? Math.min(this.top?.() || 0, h * 0.4) : 0, e = this.camera.matrixWorld.elements, Y = new THREE.Vector3(e[4], e[5], e[6]);
    let to = M.get(key), Q = [], down = 0; if (!to || tp) try { Q = this.outline(); } catch (e) { }
    const X = new THREE.Vector3(e[0], e[1], e[2]), Z = new THREE.Vector3(e[8], e[9], e[10]), L = Q.map(q => { const v = q.clone().sub(t); return [v.dot(X), v.dot(Y), v.dot(Z)]; }), at = (d, z) => P ? Math.max(1e-6, d - z) * tv : d, over = (d, W, H) => { let m = 0; for (const [x, y, z] of L) { const s = at(d, z); m = Math.max(m, Math.abs(x) / (s * W / H), Math.abs(y) / s); } return m; }, whole = L.length > 0 && over(was, w0, h0) < 1.03;
    if (!to) { to = was * h / h0 * (w === w0 ? 1 : Math.min(w0, h0) / Math.min(w, h)); if (whole) for (let i = 0; i < 6; i++) { const m = over(to, w, h); if (m <= 0.96) break; to *= m / 0.95; } }
    if (tp && whole) { const lo = this.low?.() || 0, room = h - tp - 8 - Math.max(8, lo > 110 ? 0 : lo - 4) /* the size and the unit stand along the foot */, ends = () => { let a = -Infinity, b = Infinity; for (const [, y, z] of L) { const k = y / at(to, z); a = Math.max(a, k); b = Math.min(b, k); } return [a, b]; }; let [a, b] = ends(); for (let i = 0; i < 6 && (a - b) * h / 2 > room; i++) { to *= (a - b) * h / 2 / room * 1.01; [a, b] = ends(); } down = Math.max(0, tp + 8 - h / 2 * (1 - a)); }
    if (P) this.pcam.position.sub(t).multiplyScalar(to / was).add(t); else this.ocam.zoom = this.ohh / to; this.stood = size();
    if (down) { const v = Y.normalize().multiplyScalar(down / h * 2 * (P ? to * tv : to)); this.camera.position.add(v); t.add(v); this.slid = { v, t: t.clone() }; }
  }
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return;
    // the card below grows after a tap: for a moment the picture stays exactly where it was, so that a quick second tap hits what one sees
    const rest = (this.holdTill || 0) - performance.now(), was = this.was; if (rest > 0 && was?.[0] === w && (was[1] !== h || this.lagging)) { this.renderer.setSize(w, h, false); for (const c of [this.pcam, this.ocam]) c.setViewOffset(w, was[1], 0, 0, w, h); this.lagging = true; clearTimeout(this.holdT); this.holdT = setTimeout(() => this.resize(), rest + 20); this.render(); return; }
    if (this.lagging) { this.lagging = false; clearTimeout(this.holdT); this.pcam.clearViewOffset(); this.ocam.clearViewOffset(); }
    this.stay(w, h);
    this.renderer.setSize(w, h, false); this.pcam.aspect = w / h; this.pcam.updateProjectionMatrix(); const o = this.ocam; o.top = this.ohh; o.bottom = -this.ohh; o.right = this.ohh * w / h; o.left = -o.right; o.updateProjectionMatrix(); this.render();
  }
  render() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; if (this.hiL?.length) { const k = this.mmPerPx(this.controls.target) / this.hiK; if (k > 1.25 || k < 0.8) this.hi(this.hiL); } this.turning = this.went || this.runs(); this.pace(); const t0 = performance.now(); requestAnimationFrame(() => { this.cost = performance.now() - t0; }); this.renderer.render(this.scene, this.camera); if (this.used) { for (const m of this.used) m.dispose(); this.used = null; } if (this.gone) this.free(); this.onDraw && this.onDraw(); });
  }
  // shapes that were in the last picture and are not in this one leave the graphics card. They go back to it by themselves when they are shown again
  free() {
    const old = this.gone, live = new Set(), att = new Set(), hold = g => { if (!g || live.has(g)) return; live.add(g); if (g.index) att.add(g.index); for (const k in g.attributes) att.add(g.attributes[k]); }; this.gone = null; for (const G of [this.content, this.many]) G.traverse(o => { hold(o.geometry); hold(o.userData.far); });
    for (const g of old) { if (live.has(g)) continue; if (g.userData.lent) { if (att.has(g.index)) g.setIndex(null); for (const k in g.attributes) if (att.has(g.attributes[k])) g.deleteAttribute(k); } else if (att.has(g.index) || Object.values(g.attributes).some(a => att.has(a))) continue; g.dispose(); }
  }
  // When a picture takes long, the view turns with a coarser one and gets sharp again as soon as it stands still
  pace() {
    const r = this.renderer; if (r.soft) return; const go = this.went || this.runs(); this.went = false; this.slow = go && Math.max(this.gap, this.cost || 0) > 80 ? (this.slow || 0) + 1 : 0; if (go && this.slow > 2 && !this.coarse) { this.coarse = r.getPixelRatio(); r.setPixelRatio(this.coarse * 0.5); this.controls.enableDamping = false; /* running on for ten more slow pictures helps nobody */ }
    if (this.coarse) { clearTimeout(this.sharpT); this.sharpT = setTimeout(() => this.sharp(), this.while(250)); }
  }
  sharp() { if (!this.coarse) return; this.renderer.setPixelRatio(this.coarse); this.coarse = 0; this.slow = 0; this.controls.enableDamping = true; this.render(); }
  // ---- many equal components: the graphics card gets them in one go ----
  // The groups in content stay, for picking, moving and measuring. Here copies with the same shape and look become one drawing call; their places are taken from the groups for every picture
  bundle(plain) {
    for (const L of plain.values()) {
      if (L.length < 3) continue; const n = L.length, at = new THREE.InstancedBufferAttribute(new Float32Array(16 * n), 16), objs = L[0].parts.map(p => { const m = p.material.clone(); m.clippingPlanes = p.material.clippingPlanes; const G = this.lod && p.userData.far || p.geometry, o = p.isMesh ? new THREE.InstancedMesh(G, m, 0) : new THREE.LineSegments(G, m); if (!p.isMesh) { o.isInstancedMesh = true; o.instanceColor = o.morphTexture = null; } o.instanceMatrix = at; o.count = n; o.frustumCulled = false; o.castShadow = p.castShadow; o.receiveShadow = p.receiveShadow; o.renderOrder = p.renderOrder; o.matrixAutoUpdate = false; this.many.add(o); return o; });
      this.bundles.push({ L, at, objs });
    }
    this.asOne(!this.renderer.soft);
  }
  asOne(on) { this.many.visible = on; for (const b of this.bundles) for (const { parts } of b.L) for (const p of parts) p.material.visible = !on; }
  // before every picture: places that changed, the shadows if anything moved, and only those cut faces that the cut goes through
  before(cam) {
    if (this.renderer.soft) return; if (this.lod && !this.scene.onAfterRender.on) { this.scene.onAfterRender = () => this.lod?.after(); this.scene.onAfterRender.on = true; } const d = cam.getWorldDirection(this.dirV ||= new THREE.Vector3()), side = !this.dirW || this.dirW.dot(d) < 0.97; if (side) (this.dirW ||= new THREE.Vector3()).copy(d); const anew = this.stale; let moved = anew; this.stale = false;
    if (!this.lod) for (const { L, at, objs } of this.bundles) {
      let mv = false; for (const o of objs) if (o.count !== L.length) { o.count = L.length; mv = true; } for (const q of L) { const e = q.g.matrixWorld.elements, w = q.at ||= new Float64Array(16); for (let k = 0; k < 16; k++) if (w[k] !== e[k]) { w.set(e); mv = true; break; } } if (!mv && !side) continue; moved ||= mv;
      for (const q of L) q.far = q.at[12] * d.x + q.at[13] * d.y + q.at[14] * d.z; L.sort((a, b) => a.far - b.far); L.forEach((q, i) => at.array.set(q.at, 16 * i)); at.needsUpdate = true; // the nearest first: what they cover is not worked out at all
    }
    for (const m of this.pickables) { if (m.userData.one && !this.lod) continue; const e = m.matrixWorld.elements, w = m.userData.at ||= new Float64Array(16); for (let k = 0; k < 16; k++) if (w[k] !== e[k]) { w.set(e); moved = true; break; } }
    for (const c of this.caps) { const v = c.pl.intersectsBox(c.box.copy(c.it.geo.boundingBox).applyMatrix4(c.g.matrixWorld)); c.q.visible = v; for (const p of c.pass) p.visible = v; }
    if (moved) { const t = performance.now(); this.run = !anew && t - (this.movedAt || 0) < this.while(400) ? (this.run || 0) + 1 : 0; this.movedAt = t; }
    // while a large machine runs, the shadows follow twice a second and once more when it stands still: they cost as much as the picture itself
    let dark = moved; if (moved && this.lod && this.run >= 2) { if (this.movedAt - (this.darkAt || 0) < Math.max(500, 6 * (this.cost || 0))) dark = false; clearTimeout(this.darkT); this.darkT = setTimeout(() => { this.stale = true; this.render(); }, this.while(260)); }
    if (dark) this.darkAt = performance.now(); if (this.lod?.before(cam, dark)) dark = true; if (dark) this.renderer.shadowMap.needsUpdate = true;
  }
  // do the parts of a large assembly move just now?
  runs() { return !!this.lod && this.run >= 2 && performance.now() - this.movedAt < this.while(400); }
  while(ms) { return Math.max(ms, Math.min(9000, 3 * (this.cost || 0))); } // a slow device takes longer between two pictures
  clear() {
    for (const { objs } of this.bundles) for (const o of objs) { this.many.remove(o); o.dispatchEvent({ type: 'dispose' }); (this.used ||= []).push(o.material); } this.bundles = []; this.stale = true; this.trail(null); // the looks go after the next picture, so that their programs are not made again
    for (const G of [this.content, this.many]) G.traverse(o => { if (o.geometry && !o.userData.cap && !o.userData.extra) { (this.gone ||= new Set()).add(o.geometry); if (o.userData.far) this.gone.add(o.userData.far); } }); this.content.traverse(o => { if (o.userData.cap) { o.material.dispose(); o.geometry.dispose(); } }); for (const t of this.hatchTx?.values() || []) t.dispose(); this.hatchTx = new Map();
    for (const c of [...this.content.children]) this.content.remove(c);
    this.items = []; this.pickables = []; this.caps = []; this.clearMeasure();
  }
  // how much of it can be seen: a component made transparent, see-through for all, or a part that is clear itself (percent)
  solidity(it) { return typeof it.glass === 'number' ? 1 - it.glass / 100 : it.glass || this.xray ? 0.22 : it.clear ? 1 - it.clear / 100 : 1; }
  // while a slider moves: only the materials change
  fade(ok, q) { let hit = false; for (const m of this.pickables) if (ok(m.userData.id) && m.material.transparent) { m.material.opacity = this.solidity(q); hit = true; } if (hit) this.render(); return hit; }
  material(color, opts = {}) {
    return new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.02, clearcoat: 0.25, clearcoatRoughness: 0.5, side: THREE.FrontSide, clipShadows: true,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...opts });
  }
  // the cutting planes that count for an item: a part left whole has none
  cutBy(it) { return this.clipOn && !(this.sec.whole && this.sec.whole(it)) ? { clippingPlanes: this.cuts, clipIntersection: this.sec.corner && this.cuts.length > 1 } : { clippingPlanes: [], clipIntersection: false }; }
  // is this spot still there, or was it cut away?
  kept(p, it) { if (!this.clipOn || it && this.sec.whole && this.sec.whole(it)) return true; const f = q => q.distanceToPoint(p) >= -1e-6; return this.sec.corner && this.cuts.length > 1 ? this.cuts.some(f) : this.cuts.every(f); }
  // Which hatching each cut part gets: never the one of a part it touches, and the same for every copy of a part where that is possible. 0 to 5: direction, spacing and how light
  hatches(items) {
    const out = new Map(), L = [], first = new Map(), pad = 1e-3; if (!this.clipOn || !this.sec.cap) return out;
    for (const it of items) { if (it.hl || it.ghost || !this.cutBy(it).clippingPlanes.length) continue; const b = it.geo.boundingBox.clone(); if (it.matrix) b.applyMatrix4(it.matrix);
      const near = new Set(); for (const q of L) if (q.b.intersectsBox(b)) near.add(q.h); let h = first.get(it.geo) ?? 0; for (let k = 0; near.has(h) && k < 6; k++) h = (k + (first.get(it.geo) ?? 0) + 1) % 6; if (!first.has(it.geo)) first.set(it.geo, h); b.expandByScalar(pad); L.push({ b, h }); out.set(it, h); }
    return out;
  }
  // Cut faces: count back and front faces in the stencil buffer, then fill what is inside the solid with its own colour and hatching. One fill for each cutting plane
  cap(it, g, bb) {
    const c = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3()).length() * 1.1 || 1, h = this.hatch?.get(it) || 0, flip = h & 1, gap = [26, 40, 19][(h >> 1) % 3], col = this.sec.col ? new THREE.Color(this.sec.col) : new THREE.Color(it.color).lerp(new THREE.Color(0xffffff), [0.12, 0.12, 0.34, 0.34, 0, 0][h % 6]), ln = col.clone().multiplyScalar(0.55); const tk = [h, col.getHexString()].join(); let tx = this.hatchTx.get(tk) || null;
    if (this.sec.hatch && !tx) { const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'); x.fillStyle = '#' + col.getHexString(); x.fillRect(0, 0, 32, 32); x.strokeStyle = '#' + ln.getHexString(); x.lineWidth = 2; x.beginPath(); for (const o of [-32, 0, 32]) { x.moveTo(o - 2, flip ? -2 : 34); x.lineTo(o + 34, flip ? 34 : -2); } x.stroke();
      tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(gap, gap); tx.anisotropy = 4; this.hatchTx.set(tk, tx); }
    this.cuts.forEach((pl, i) => {
      const k = 10 + 3 * this.caps.length, P = [], pass = (side, op) => { const m = new THREE.Mesh(it.geo, new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, clippingPlanes: [pl], stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op })); m.renderOrder = k; if (this.lod && it.far) m.userData.far = it.far.geo; g.add(m); P.push(m); };
      pass(THREE.BackSide, THREE.IncrementWrapStencilOp); pass(THREE.FrontSide, THREE.DecrementWrapStencilOp);
      const others = this.cuts.filter(q => q !== pl).map(q => this.sec.corner ? this.anti(q) : q), q = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ ...(tx ? { map: tx } : { color: col }), side: THREE.DoubleSide, clippingPlanes: others, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp }));
      q.renderOrder = k + 1; q.userData.cap = true; g.add(q); const e = { q, pl, g, c, it, pass: P, box: new THREE.Box3() }; this.caps.push(e); this.seat(e); });
  }
  // the other side of a plane, kept in step with it
  anti(p) { p.anti ||= new THREE.Plane(); p.anti.normal.copy(p.normal).negate(); p.anti.constant = -p.constant; return p.anti; }
  seat({ q, pl, g, c }) { q.position.set(0, 0, 0); q.quaternion.identity(); q.scale.set(1, 1, 1); pl.projectPoint(c, q.position); q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), pl.normal); if (!g.matrixAutoUpdate) q.applyMatrix4(g.matrix.clone().invert()); }
  // planes: [{ n, p }] with n pointing to the side that stays. While dragging only the planes move, nothing is made again
  setCuts(on, planes = [], opt = {}) {
    this.clipOn = !!on && planes.length > 0; Object.assign(this.sec, opt); while (this.cuts.length < planes.length) this.cuts.push(new THREE.Plane()); if (planes.length) this.cuts.length = planes.length;
    planes.forEach((q, i) => { const pl = this.cuts[i]; pl.normal.set(...q.n).normalize(); pl.constant = -pl.normal.dot(new THREE.Vector3(...q.p)); this.anti(pl); }); this.clip = this.cuts[0]; this.stale = true; for (const e of this.caps) this.seat(e); this.render();
  }
  // items: [{id, geo, edges, color, matrix (THREE.Matrix4), sel, ghost}]
  setItems(items) {
    this.clear(); const bbAll = new THREE.Box3(); if (this.clipOn) for (const it of items) if (!it.hl && !it.ghost) { if (!it.geo.boundingBox) it.geo.computeBoundingBox(); const b = it.geo.boundingBox.clone(); bbAll.union(it.matrix ? b.applyMatrix4(it.matrix) : b); }
    this.hatch = this.hatches(items); const plain = new Map();
    for (const it of items) {
      const g = new THREE.Group(); g.userData.id = it.id;
      if (it.matrix) { g.matrixAutoUpdate = false; g.matrix.copy(it.matrix); }
      if (it.hl) { const l = new THREE.LineSegments(it.hl, new THREE.LineBasicMaterial({ color: 0xff7a1a, depthTest: false, transparent: true })); l.renderOrder = 9; g.add(l); this.content.add(g); continue; }
      if (it.ghost) {
        const m = new THREE.Mesh(it.geo, new THREE.MeshBasicMaterial({ color: it.color, transparent: true, opacity: it.op ?? 0.22, depthWrite: false }));
        const e = new THREE.LineSegments(it.edges, new THREE.LineBasicMaterial({ color: it.lcol ?? it.color, transparent: true, opacity: it.lop ?? 0.85 }));
        g.add(m, e); this.content.add(g); continue;
      }
      let geo = it.geo;
      const see = it.glass || this.xray || it.clear, cb = this.cutBy(it), cutIt = cb.clippingPlanes.length > 0; const mat = this.material(it.color, { ...cb, ...(it.metal ? { metalness: 0.75, roughness: 0.34, clearcoat: 0 } : {}), ...(it.sel ? { emissive: new THREE.Color(0x2a6fd6), emissiveIntensity: 0.35 } : {}) });
      if (see) { mat.transparent = true; mat.opacity = this.solidity(it); mat.depthWrite = false; mat.side = THREE.DoubleSide; mat.clearcoat = 0; }
      if (it.tint) { mat.vertexColors = true; mat.color.set(0xffffff); } if (this.zebra && !it.vcol) this.stripes(mat); if (it.vcol) { mat.vertexColors = true; mat.flatShading = true; mat.clearcoat = 0; mat.roughness = 0.9; mat.metalness = 0; }
      const line = !it.vcol && !see && !this.overhang && !this.zebra && ['hidden', 'dashed', 'wire'].includes(it.look || this.style); const style = it.look || this.style; if (this.overhang) { geo = this.overhangGeo(geo, it.down || it.matrix); mat.vertexColors = true; mat.color.set(0xffffff); }
      const mesh = new THREE.Mesh(geo, it.map ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, ...cb, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }) : line ? new THREE.MeshBasicMaterial({ color: this.dark ? 0x202328 : 0xffffff, toneMapped: false, ...cb, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, colorWrite: style !== 'wire', depthWrite: style !== 'wire' }) : mat); mesh.castShadow = mesh.receiveShadow = !see && !line && !this.noShadow; mesh.userData.id = it.id; mesh.userData.it = it; if (this.lod && it.far && geo === it.geo) mesh.userData.far = it.far.geo; mesh.userData.glass = !!it.glass; if (see) mesh.renderOrder = 3;
      g.add(mesh); this.pickables.push(mesh);
      if (cutIt && !see && this.sec.cap) this.cap(it, g, bbAll); if (cutIt && !this.sec.cap && !see) mesh.material.side = THREE.DoubleSide;
      if (line) {
        const ink = it.sel ? 0x2a6fd6 : this.dark ? 0xe6e8eb : 0x15181c;
        if (it.edges) { for (const w of this.wires(it, new THREE.LineBasicMaterial({ color: ink, ...cb }))) g.add(w); if (style === 'dashed') for (const h of this.wires(it, new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity: 0.28, depthFunc: THREE.GreaterDepth, depthWrite: false, ...cb }))) { h.renderOrder = 2; g.add(h); } }
        if (style !== 'wire') { const m = new THREE.Mesh(geo, this.rim(ink, cb)); if (mesh.userData.far) m.userData.far = mesh.userData.far; g.add(m); }
      } else if (it.sel && !it.map) { // what is chosen stands out: bright edges, a line round it, and a hint of them through whatever is in front
        const ink = 0x0a6cff; if (it.edges) { for (const w of this.wires(it, new THREE.LineBasicMaterial({ color: ink, ...cb }))) g.add(w); for (const h of this.wires(it, new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity: 0.3, depthFunc: THREE.GreaterDepth, depthWrite: false, ...cb }))) { h.renderOrder = 2; g.add(h); } } if (!see) g.add(new THREE.Mesh(geo, this.rim(ink, cb)));
      } else {
        const W = style !== 'shaded' && this.showEdges && it.edges ? this.wires(it, new THREE.LineBasicMaterial({ color: this.dark ? 0x0b0c0e : 0x22262c, transparent: true, opacity: 0.75, ...cb })) : []; for (const w of W) g.add(w);
        if (!see && !it.map && !it.vcol && !it.tint && !it.sel && !this.zebra && !this.overhang) { const k = [geo.id, it.edges?.id, W.length, it.color, !!it.metal, cutIt].join(); (plain.get(k) || plain.set(k, []).get(k)).push({ g, parts: [mesh, ...W] }); }
      }
      this.content.add(g); this.items.push(it);
    }
    for (const L of plain.values()) if (L.length > 2) for (const q of L) q.parts[0].userData.one = true; this.bundle(plain);
    const bb = this.bounds(); this.span = bb.isEmpty() ? 60 : Math.max(10, ...['x', 'y', 'z'].flatMap(k => [Math.abs(bb.min[k]), Math.abs(bb.max[k])]).map(q => q * 2)); if (!this.bedOn && [1, 2, 5, 10, 20, 50, 100, 200, 500].find(q => this.span / q <= 14) !== this.gridKey) this.makeBed();
    this.updateLight(); this.render();
  }
  // outline of round shapes, which have no edge of their own there: the back faces drawn a hair larger
  rim(col, cb) {
    const m = new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide, ...cb });
    m.onBeforeCompile = s => { s.uniforms.px = { get value() { return m.userData.px; } }; s.vertexShader = 'uniform vec2 px;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vec3 nn = normalize(normalMatrix * normal); vec2 o = length(nn.xy) > 1e-4 ? normalize(nn.xy) : vec2(0.0); gl_Position.xy += o * px * gl_Position.w;'); };
    m.userData.px = new THREE.Vector2(2.4 / (this.host.clientWidth || 1), 2.4 / (this.host.clientHeight || 1)); return m;
  }
  // black and white stripes that a mirror-like surface would show: a kink or a sudden change of curvature breaks them
  stripes(mat) {
    mat.color.set(0xffffff); mat.metalness = 0; mat.roughness = 1; mat.clearcoat = 0; mat.onBeforeCompile = s => { s.vertexShader = 'varying vec3 zN; varying vec3 zV;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n zN = normalize(normalMatrix * objectNormal); zV = normalize(mvPosition.xyz);'); s.fragmentShader = 'varying vec3 zN; varying vec3 zV;\n' + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n vec3 zr = reflect(normalize(zV), normalize(zN)); float zq = asin(clamp(zr.y, -1.0, 1.0)) * 9.0; float zw = max(fwidth(zq), 1e-3); float zs = smoothstep(-zw, zw, sin(zq * 2.0)); gl_FragColor = vec4(mix(vec3(0.06), vec3(0.97), zs), gl_FragColor.a);'); };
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
      n.subVectors(c, b).cross(a.clone().sub(b)).normalize(); /* outwards: what faces down hangs over */
      const minz = Math.min(a.z, b.z, c.z);
      let k = base; if (minz > box.min.z + 0.3) { if (n.z < -0.866) k = bad; else if (n.z < -0.707) k = warn; }
      for (let j = 0; j < 3; j++) { col[3 * (i + j)] = k.r; col[3 * (i + j) + 1] = k.g; col[3 * (i + j) + 2] = k.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  }
  bounds() {
    this.scene.updateMatrixWorld(true); const b = new THREE.Box3();
    this.content.traverse(o => { if (o.isMesh && o.userData.id && !o.userData.cap) { const bb = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox); b.union(bb.clone().applyMatrix4(o.matrixWorld)); } });
    if (b.isEmpty()) this.content.traverse(o => { if (o.userData.sk) b.union(new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position)); }); return b; // nothing solid yet: the sketches
  }
  // points the model reaches to: its corners, thinned out when there are very many
  outline() {
    const L = [], out = []; let n = 0; this.scene.updateMatrixWorld(true); this.content.traverse(o => { if (o.isMesh && o.userData.id && !o.userData.cap) { L.push(o); n += o.geometry.attributes.position.count; } }); if (!L.length) this.content.traverse(o => { if (o.userData.sk) { L.push(o); n += o.geometry.attributes.position.count; } }); const step = Math.max(1, Math.ceil(n / 30000));
    for (const o of L) { const q = o.geometry.attributes.position; for (let i = 0; i < q.count; i += step) out.push(new THREE.Vector3().fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld)); if (step > 1) { const b = o.geometry.boundingBox || (o.geometry.computeBoundingBox(), o.geometry.boundingBox), m = b.getCenter(new THREE.Vector3()); for (const k of ['x', 'y', 'z']) for (const e of ['min', 'max']) { const p = m.clone(); p[k] = b[e][k]; out.push(p.applyMatrix4(o.matrixWorld)); } } }
    return out;
  }
  updateLight() {
    const b = this.bounds(); const c = b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3());
    const r = b.isEmpty() ? 100 : Math.max(60, b.getSize(new THREE.Vector3()).length());
    this.key.position.set(c.x + r * 0.6, c.y - r * 0.9, c.z + r * 1.6); this.key.target.position.copy(c);
    const s = this.key.shadow.camera; s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = r * 5; s.updateProjectionMatrix();
  }
  view(name) { this.square(name); if (this.inset) this.roomFor(this.inset); }
  // the same, but turning there in a quarter of a second, so that the eye can follow
  glide(name) {
    this.rest?.(); const t = this.controls.target, get = () => ({ p: this.camera.position.clone(), t: t.clone(), q: this.camera.quaternion.clone(), z: this.ocam.zoom, h: this.ohh, d: this.camera.position.distanceTo(t) }), a = get(); this.view(name); const b = get(); if (matchMedia('(prefers-reduced-motion:reduce)').matches || !a.p.toArray().every(isFinite) || a.q.angleTo(b.q) < 1e-3 && a.p.distanceTo(b.p) < 1e-6) return;
    const T0 = performance.now(), ms = 260, back = new THREE.Vector3(), per = this.persp, half = a.h / a.z, put = k => { const w = a.q.clone().slerp(b.q, k); t.lerpVectors(a.t, b.t, k); const D = a.d + (b.d - a.d) * k; this.camera.quaternion.copy(w); this.camera.position.copy(t).add(back.set(0, 0, D).applyQuaternion(w)); if (!per) { this.ocam.zoom = b.z * b.h / (half + (b.h / b.z - half) * k); this.ocam.updateProjectionMatrix(); } this.camera.updateMatrixWorld(); }; let run = 0;
    this.rest = () => { cancelAnimationFrame(run); this.rest = null; this.camera.position.copy(b.p); t.copy(b.t); this.camera.quaternion.copy(b.q); if (!per) { this.ocam.zoom = b.z; this.ocam.updateProjectionMatrix(); } this.controls.update(); this.render(); };
    const step = () => { const k = Math.min(1, (performance.now() - T0) / ms), s = k * k * (3 - 2 * k); if (k >= 1) { this.rest?.(); return; } put(s); this.render(); run = requestAnimationFrame(step); }; put(0); run = requestAnimationFrame(step); this.renderer.domElement.addEventListener('pointerdown', () => this.rest?.(), { once: true, capture: true });
  }
  // move the picture up by so many pixels, for a card that comes up from below
  lift(px) { const H = this.host.clientHeight; if (H < 20) return; const c = this.camera, t = this.controls.target, h = this.persp ? c.position.distanceTo(t) * Math.tan(this.pcam.fov * Math.PI / 360) : this.ohh / this.ocam.zoom, u = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion).multiplyScalar(-px / H * 2 * h); c.position.add(u); t.add(u); this.controls.update(); this.render(); }
  square(name) {
    const b = this.bounds(); const empty = b.isEmpty();
    const c = empty ? new THREE.Vector3(0, 0, 0) : b.getCenter(new THREE.Vector3());
    const rad = empty ? 40 : Math.max(8, b.getSize(new THREE.Vector3()).length() / 2);
    const dirs = { iso: [1, -1.15, 0.85], top: [0, -0.0001, 1], front: [0, -1, 0], right: [1, 0, 0], back: [0, 1, 0], left: [-1, 0, 0], bottom: [0, -0.0001, -1] /* X to the right and the front edge on top, as the view from below stands under the front view on a drawing */ };
    const d = new THREE.Vector3(...(Array.isArray(name) ? name : dirs[name] || dirs.iso)).normalize(); if (Array.isArray(name) && Math.abs(d.z) > 0.9999) d.set(...dirs[d.z > 0 ? 'top' : 'bottom']).normalize(); // a direction, as from the view cube
    if (Math.abs(this.host.clientWidth / (this.host.clientHeight || 1) - this.pcam.aspect) > 1e-3) this.resize(); /* the window may have changed shape a moment ago */
    this.keep(); const as = this.pcam.aspect, sphere = rad / Math.sin(this.pcam.fov * Math.PI / 360) * (as < 1 ? 1.25 / as : 1.1);
    if (name === 'fit') { const cur = this.camera.position.clone().sub(this.controls.target).normalize(); d.copy(cur); }
    // as close as the outline of the model allows from this side, with its middle in the middle of the window
    let dist = sphere, half = rad * (as < 1 ? 1.12 / as : 1.12); if (!empty) {
      const up = Math.abs(d.z) > 0.9999 ? new THREE.Vector3(0, Math.sign(d.z), 0) : new THREE.Vector3(0, 0, 1), x = new THREE.Vector3().crossVectors(up, d).normalize(), y = new THREE.Vector3().crossVectors(d, x), tv = Math.tan(this.pcam.fov * Math.PI / 360), th = tv * as, Q = this.outline().map(p => { p.sub(c); return [p.dot(x), p.dot(y), p.dot(d)]; });
      const lim = k => { let a = Infinity, e = -Infinity; for (const q of Q) { if (q[k] < a) a = q[k]; if (q[k] > e) e = q[k]; } return [a, e]; }, [x0, x1] = lim(0), [y0, y1] = lim(1); let mx = (x0 + x1) / 2, my = (y0 + y1) / 2; const H = this.host.clientHeight || 1, T = Math.min(this.top?.() || 0, H * 0.4), B = this.under = Math.min(this.low?.() || 0, 0.72 * H - T), fy = 1 - (T + B) / H, need = () => { let n = -Infinity; for (const [a, e, z] of Q) n = Math.max(n, Math.abs(a - mx) / th * 1.12 + z, Math.abs(e - my) / (tv * fy) * (T + B ? 1.04 : 1.12) + z); return n; }; // buttons over the top of the window and a card over the bottom take that much of it away
      if (this.persp) for (let k = 0; k < 8; k++) { const D = need(); let a0 = Infinity, a1 = -Infinity, e0 = Infinity, e1 = -Infinity, za = 1, zb = 1, zc = 1, zd = 1; for (const [a, e, z] of Q) { const w = D - z, u = (a - mx) / w, v = (e - my) / w; if (u < a0) { a0 = u; za = w; } if (u > a1) { a1 = u; zb = w; } if (v < e0) { e0 = v; zc = w; } if (v > e1) { e1 = v; zd = w; } } mx += (a0 + a1) / (1 / za + 1 / zb); my += (e0 + e1) / (1 / zc + 1 / zd); } /* near things look larger, so the middle is not the middle of the sizes */
      half = Math.max((y1 - y0) / 2 / fy, (x1 - x0) / 2 / as, 2) * 1.15; dist = Math.max(need(), rad * 0.05 + 2); c.addScaledVector(x, mx).addScaledVector(y, my + (T - B) / H * (this.persp ? tv * dist : half)); }
    this.controls.target.copy(c); if (!this.persp) { const D = Math.max(rad * 12, 100); this.ohh = half; this.ocam.zoom = 1; this.ocam.near = 0.01; this.ocam.far = D * 4; this.ocam.position.copy(c).addScaledVector(d, D); this.resize(); this.controls.update(); return; } this.camera.position.copy(c).addScaledVector(d, dist);
    this.camera.near = dist / 200; this.camera.far = dist * 20; this.camera.updateProjectionMatrix(); this.controls.update(); this.render();
  }
  // turn to look straight at a face
  look(n, p) {
    const d = new THREE.Vector3(...n).normalize(), dist = this.camera.position.distanceTo(this.controls.target); if (Math.abs(d.z) > 0.9999) d.y -= 1e-4;
    this.controls.target.set(...p); this.camera.position.set(...p).addScaledVector(d, dist); this.controls.update(); this.render();
  }
  raycast(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster(), cast = (dx, dy) => { rc.setFromCamera(new THREE.Vector2((e.clientX + dx - rect.left) / rect.width * 2 - 1, -(e.clientY + dy - rect.top) / rect.height * 2 + 1), this.camera); return rc.intersectObjects(this.pickables, false).filter(h => this.kept(h.point, h.object.userData.it)); };
    let hits = cast(0, 0); // edges and corners on the outline: look a little way around the pointer too
    for (const r of e.pointerType === 'touch' ? [4, 8, 12] : [2.5, 5]) for (let k = 0; k < 8 && !hits.length; k++) hits = cast(r * Math.cos(k * Math.PI / 4), r * Math.sin(k * Math.PI / 4)); if (!hits.length) cast(0, 0);
    if (!hits.length && this.planes.children.length && !this.planesDead) { const h = rc.intersectObjects(this.planes.children.flatMap(g => g.children.filter(c => c.isMesh)), false)[0]; if (h) return { plane: h.object.userData.plane, name: h.object.userData.name, point: h.point }; }
    const cap = this.clipOn && this.sec.cap ? this.onCut(e, rc) : null; if (cap && !(hits[0] && hits[0].distance < cap.distance)) return cap;
    // a tap goes through a transparent component to the solid one behind it
    return hits.find(h => !h.object.userData.glass) || hits[0] || null;
  }
  // the cut face under the pointer, if there is material there: { object, point, distance, cap }
  onCut(e, rc) {
    const b = this.renderer.domElement.getBoundingClientRect(); rc.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), this.camera); const R = rc.ray, d = R.direction, out = [];
    this.cuts.forEach((pl, i) => { const s = pl.normal.dot(d); if (s < 1e-6) return; const t = -pl.distanceToPoint(R.origin) / s; if (t <= 0) return; const p = R.at(t, new THREE.Vector3()); if (this.cuts.every((q, j) => j === i || (this.sec.corner ? q.distanceToPoint(p) < 0 : q.distanceToPoint(p) >= -1e-6))) out.push({ p, t, i, n: pl.normal }); }); out.sort((a, c) => a.t - c.t);
    for (const { p, t, i, n } of out) for (const m of this.pickables) { if (m.userData.glass || !this.cutBy(m.userData.it).clippingPlanes.length) continue; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); if (m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).expandByScalar(1e-6).containsPoint(p) && this.inside(m, p, d)) return { object: m, point: p, distance: t, cap: i, n: n.toArray(), face: null, faceIndex: -1 }; } return null;
  }
  // a tap just beside the line where the cut meets a wall means that line
  cutNear(e, hit) { if (!this.clipOn || !this.sec.cap) return null; const rc = new THREE.Raycaster(); for (const r of e.pointerType === 'touch' ? [4, 8, 12] : [2.5, 5]) for (let k = 0; k < 8; k++) { const c = this.onCut({ clientX: e.clientX + r * Math.cos(k * Math.PI / 4), clientY: e.clientY + r * Math.sin(k * Math.PI / 4) }, rc); if (c && (!hit?.object || c.distance <= hit.distance + 14 * this.mmPerPx(c.point))) return c; } return null; }
  // is a spot inside a closed mesh? Count the skins a line from it goes through
  inside(m, p, d) { const rc = new THREE.Raycaster(p, d.clone().add(new THREE.Vector3(1.37e-4, 2.11e-4, -1.73e-4)).normalize()), s = m.material.side; m.material.side = THREE.DoubleSide; let L; try { L = rc.intersectObject(m, false); } finally { m.material.side = s; } let k = 0, last = -1; for (const h of L) { if (h.distance - last > 1e-6) k++; last = h.distance; } return k % 2 === 1; }
  // every face under a spot on the screen, the nearest first, so a tap can go on to the ones that are covered
  through(e, all) { // all: also those that look away, such as the underside
    const b = this.renderer.domElement.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), this.camera);
    const L = [], M = all ? this.pickables.map(m => [m.material, m.material.side]) : []; for (const [m] of M) m.side = THREE.DoubleSide; let R; try { R = rc.intersectObjects(this.pickables, false); } finally { for (const [m, k] of M.reverse()) m.side = k; } for (const h of R) { if (!this.kept(h.point, h.object.userData.it) || !h.face) continue; const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (!all && n.dot(rc.ray.direction) > -1e-3 && !(h.object.matrixWorld.determinant() < 0)) continue; const l = L[L.length - 1]; if (l && l.object === h.object && h.distance - l.distance < 1e-3) continue; L.push(h); } return L;
  }
  // a tap just outside an outline lands on what is behind it: is there something clearly in front, a few pixels away?
  nearer(e, hit) {
    if (!hit?.object || !e) return null; const rect = this.renderer.domElement.getBoundingClientRect(), rc = new THREE.Raycaster(), touch = e.pointerType === 'touch', jump = 14 * this.mmPerPx(hit.point); let best = null;
    for (const r of touch ? [4, 8] : [2.5, 5]) { for (let k = 0; k < 8; k++) { rc.setFromCamera(new THREE.Vector2((e.clientX + r * Math.cos(k * Math.PI / 4) - rect.left) / rect.width * 2 - 1, -(e.clientY + r * Math.sin(k * Math.PI / 4) - rect.top) / rect.height * 2 + 1), this.camera); const h = rc.intersectObjects(this.pickables, false).find(q => !q.object.userData.glass && this.kept(q.point, q.object.userData.it)); if (h && h.distance < hit.distance - jump && (!best || h.distance < best.distance)) best = h; } if (best) return best; } return null;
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
