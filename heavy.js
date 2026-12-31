// Large assemblies: a lighter picture, and a page that stays within the memory of a phone.
// Every part has two shapes for the screen: the usual one, and a far one with a fraction of the triangles. The far one is drawn as long as the difference is smaller than a point of the screen.
// Only the picture changes. Picking, measuring, mass, drawings and files go on using the usual shape and the exact solid.
import * as THREE from 'three';
const FINE = 0.7, TURN = 2.5, TINY = 0.6, GPU = 48e6, MOST = 3e6; // points of the screen the far shape may be off, standing and turning; smaller than this is not drawn; bytes and triangles of usual shapes on the graphics card
export class Lod {
  constructor(V) { this.V = V; this.sw = []; this.fam = new Map(); this.fr = new THREE.Frustum(); this.M = new THREE.Matrix4(); this.S = new THREE.Sphere(); this.n = 0; this.said = { fine: 0, far: 0, out: 0 }; }
  // before a picture: 0 not to be seen, 1 far shape, 2 usual shape
  before(cam, moved) {
    const V = this.V, pr = V.coarse || V.renderer.getPixelRatio(), H = V.host.clientHeight * pr, P = cam.isPerspectiveCamera, k = P ? H / (2 * Math.tan(cam.fov * Math.PI / 360)) : H * cam.zoom / (2 * V.ohh), lim = V.turning ? TURN : FINE, e = cam.matrixWorld.elements, dx = -e[8], dy = -e[9], dz = -e[10], S = this.S, c = S.center; let rough = false, tris = 0; this.n++; this.sw.length = 0; const say = this.said = { fine: 0, far: 0, out: 0 };
    this.fr.setFromProjectionMatrix(this.M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
    const see = m => { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); c.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld); S.radius = g.boundingSphere.radius; const z = (c.x - e[12]) * dx + (c.y - e[13]) * dy + (c.z - e[14]) * dz; m.userData.z = z; const px = P ? k / Math.max(z - S.radius, 1e-3) : k, it = m.userData.it, f = it?.far; if (!this.fr.intersectsSphere(S) || S.radius * (P ? k / Math.max(z, 1e-3) : k) < TINY) { say.out++; return 0; } if (!f || !m.userData.far) return 1; const off = f.dev * px; if (off <= lim) { if (off > FINE) rough = true; say.far++; return 1; } const t = g.index.count / 3; if (tris + t > MOST) { say.far++; return 1; } tris += t; say.fine++; return 2; };
    const away = g => { for (const o of g.children) if (o.userData.far) { o.userData.near = o.geometry; o.geometry = o.userData.far; this.sw.push(o); } }, near = g => { for (const o of g.children) { const a = o.geometry?.attributes.position; if (!a) continue; let f = this.fam.get(a); if (!f) this.fam.set(a, f = { L: new Set(), b: a.array.byteLength + (o.geometry.attributes.normal?.array.byteLength || 0) + (o.geometry.index?.array.byteLength || 0) }); f.L.add(o.geometry); f.t = this.n; } }, one = new Set();
    for (const b of V.bundles) { const A = b.at.array; let n = 0; for (const q of b.L) q.z ??= 0; b.L.sort((p, q) => p.z - q.z); /* the nearest first, going by the picture before */
      for (const q of b.L) { const m = q.parts[0], s = see(m); q.z = m.userData.z; one.add(m); for (const p of q.parts) p.material.visible = s === 2; if (s === 2) { near(q.g); if (!moved) continue; } if (s || moved) { A.set(m.matrixWorld.elements, 16 * n++); } }
      b.at.needsUpdate = true; for (const o of b.objs) o.count = n; }
    for (const m of V.pickables) if (!one.has(m)) { if (see(m) === 2) near(m.parent); else away(m.parent); }
    if (rough) { clearTimeout(this.t); this.t = setTimeout(() => V.render(), 170); }
    let sum = 0; for (const f of this.fam.values()) sum += f.b; if (sum > GPU) for (const [a, f] of [...this.fam].sort((p, q) => p[1].t - q[1].t)) { if (sum < GPU * 0.7 || f.t === this.n) break; for (const g of f.L) g.dispose(); this.fam.delete(a); sum -= f.b; } this.bytes = sum;
  }
  after() { for (const o of this.sw) o.geometry = o.userData.near; this.sw.length = 0; }
  reset() { this.fam.clear(); }
}

// ---- the app side: when an assembly counts as large, what it needs, and what happens after the page was closed all of a sudden ----
const PARTS = 60, PCS = 150, TRIS = 1.5e6; // on a phone. A computer takes three times as much, and four times the triangles
const BASE = 260, PER = 24, LINE = 45e3, GUESS = 9000; // MB the page takes with nothing in it, bytes for a triangle and for the lines and lists of a part, triangles of a part nobody has built yet
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
export function heavy(A) {
  const phone = A.phone(), V = A.V, H = {
    on: false, built: 0, heap: phone ? 3e8 : 6e8, mb: 0, told: null, sure: '', no: '', // no: not now, until the tab is opened again
    // what this assembly takes: parts that differ, pieces, triangles in the picture, MB for the whole page. Parts that were built before are known, the others are guessed from their size in the file
    weigh(L) {
      const seen = new Map(); let tris = 0, own = 0, sure = 0; for (const i of L) { const k = i.part + '|' + (i.cfg || ''); let t = seen.get(k); if (t === undefined) { const n = A.tris(i); if (n) sure++; t = n || Math.max(GUESS, A.bytes(i) / 12); seen.set(k, t); own += PER * t + LINE + 2 * A.bytes(i); if (!n) t = 0; } tris += t; }
      return { parts: seen.size, pieces: L.length, tris, sure, mb: Math.round(BASE + own / 1e6) };
    },
    large(w) { const k = phone ? 1 : 3; return w.parts >= PARTS * k || w.pieces >= PCS * k || w.tris > TRIS * (phone ? 1 : 4); },
    // is the lighter picture on for these components? Chosen by hand it stays that way, otherwise the size decides
    look(L) {
      const w = this.weigh(L), set = A.P().settings.light, was = this.on; this.w = w; this.mb = w.mb; this.on = set ? set === 'on' : this.large(w) || this.after?.name === A.P().name && w.pieces > 20; if (this.on !== was || !!V.lod !== this.on) { V.lod = this.on ? new Lod(V) : null; if (phone) { const s = V.key.shadow, n = this.on ? 1024 : 2048; if (s.mapSize.x !== n) { s.mapSize.set(n, n); s.map?.dispose(); s.map = null; } } }
      this.mark(); return this.on;
    },
    // are hidden components left unbuilt? Yes, as soon as all of them together would be a large assembly
    spare(L) { return this.on || this.sure === A.P().name || this.large(this.weigh(L)); },
    // on a phone the engine starts afresh now and then while hundreds of parts are built: it keeps the memory of all of them otherwise
    due() { return this.on && phone && this.built >= 60; },
    // one short line, once for each project, with the way to switch it off
    line() {
      const p = A.P(), k = p.name + '|' + this.on; if (!this.on) { A.note(''); return; } if (p.settings.light || this.told?.has(k)) return; (this.told ||= new Set()).add(k); // once for a project, not after every look into a subassembly
      A.note(this.after?.name === p.name ? 'The page closed all of a sudden, most likely for lack of memory. Now it is drawn lighter. Sizes and files stay exact' : 'Large assembly: drawn lighter. Sizes and files stay exact', [['Switch off', () => A.set('off')]]);
    },
    limit() { const l = store.get('partstudio.limit'), n = navigator.deviceMemory; return Math.min(l || Infinity, phone ? n && n < 4 ? 500 : 1000 : Math.max(1500, (n || 8) * 500)); },
    // may it be drawn? Asked once for a project that needs more than this device is likely to give, or that closed the page twice
    async may(L) {
      const k = A.P().name, w = this.w, twice = this.after?.name === k && this.after.n > 1; if (this.sure === k || w.pieces < 20 || !(w.mb > this.limit() || twice)) return true; if (this.no === k) return false; const r = await A.ask(twice ? 'This assembly closed the page twice' : 'This assembly may be too large for this device', `<p>${twice ? 'The browser closed the page while the assembly was on the screen, most likely for lack of memory. Your work is safe.' : `It has ${w.pieces} components of ${w.parts} different parts and needs about ${w.mb >= 1000 ? (w.mb / 1000).toFixed(1) + ' GB' : w.mb + ' MB'} of memory. The browser may close the page.`}</p><p class="note">Hidden components take no memory. Hide them all, and show the ones you need in the list.</p>`, [['hide', 'Hide all and choose'], ['go', 'Draw it lighter'], ['no', 'Not now']]);
      if (r === 'hide') { this.sure = k; A.hideAll(); return true; } if (r === 'go') { this.sure = k; if (A.P().settings.light === 'off') A.P().settings.light = 'on'; this.look(L); return true; } this.no = k; return false;
    },
    // a mark that is taken away when the page is left in the ordinary way. Found at the next start, it says that the page was closed all of a sudden
    mark() { store.set('partstudio.alive', !document.hidden && (this.on || this.w?.parts > 20) ? { n: A.P().name, mb: this.mb, t: Date.now() } : null); },
    // found at the start: count it for this project, and trust this device with a little less from now on
    sudden(m) { const s = store.get('partstudio.sudden'), n = s?.name === m.n && Date.now() - s.t < 864e5 ? s.n + 1 : 1; store.set('partstudio.sudden', { name: m.n, n, t: Date.now() }); if (m.mb > BASE) store.set('partstudio.limit', Math.max(400, Math.round(Math.min(store.get('partstudio.limit') || Infinity, m.mb * (n > 1 ? 0.8 : 1.2))))); this.after = { n, name: m.n }; },
    // it stood for a while: the device can take it
    calm() { clearTimeout(this.ct); this.ct = setTimeout(() => { if (document.hidden) return; store.set('partstudio.sudden', null); const l = store.get('partstudio.limit'); if (l && this.mb > l * 0.9) store.set('partstudio.limit', Math.round(this.mb * 1.3)); }, 60000); },
    // after the shapes are there and nothing else is going on: the engine starts afresh, which gives back what it took for a few hundred parts, and parts that have no far shape yet get one
    rest(L) {
      clearTimeout(this.rt); if (!this.on) return; const my = this.my = {}; this.calm(); this.rt = setTimeout(async () => {
        if (this.built > 5 && !A.busy()) { this.built = 0; A.fresh(); } A.tidy(L);
        const todo = L.filter(i => A.lacks(i)); let n = 0; for (const i of todo) { if (my !== this.my || !this.on || !A.here()) return; if (A.busy()) { await new Promise(r => setTimeout(r, 600)); if (my !== this.my) return; } if (await A.far(i)) n++; if (n && n % 25 === 0) A.redraw(); } if (n % 25) A.redraw();
      }, 2500); },
  };
  // another project is opened: what was known belongs to the one before
  addEventListener('ps-other', () => { clearTimeout(H.rt); clearTimeout(H.ct); H.my = null; H.on = false; H.w = null; H.sure = H.no = ''; V.lod = null; store.set('partstudio.alive', null); }); return H;
}
