// Lengths pulled out of the model by hand: a closed area of a sketch becomes a solid, and the depth of a step follows its arrow.
// A ruler stands beside the arrow. On it the length catches on the marks, beside it the length is free. Under a finger it always catches, and a finger that has come to rest and goes on slowly gets finer steps.
import * as THREE from 'three';
import { depthIn } from './area.js';

// round marks for a ruler: fine ones at least gap pixels apart, longer ones, and those with a number. px: how long one unit is on the screen, least: the smallest step there is, s: the finer step of a slow finger
export function marks(px, gap, least = 0) {
  for (let p = 10 ** Math.floor(Math.log10(Math.max(gap / px, least, 1e-9))), i = 0; i < 40; i++, p *= 10) for (const [f, m, l] of [[1, 5, 10], [2, 10, 20], [5, 10, 50]]) if (f * p * px >= gap - 1e-9 && f * p >= least * 0.999) return { f: f * p, m: m * p, l: l * p, s: Math.max(least, f * p / 10) };
  return { f: 1, m: 5, l: 10, s: 1 };
}
const near = (v, s) => +(Math.round(v / s) * s).toFixed(9), isOn = (v, s) => Math.abs(v / s - Math.round(v / s)) < 1e-6;
const inLoop = (l, p) => l.c ? Math.hypot(p[0] - l.c[0], p[1] - l.c[1]) < l.c[2] : depthIn([{ loops: [l.p] }], p) > 0;
const keyAt = (S, p) => S.loops.map(l => inLoop(l, p) ? 1 : 0).join('');
// the areas an extrude of the whole sketch would take: inside one outline but not inside the next. null when outlines cross each other
function usual(S) {
  const rim = l => l.c ? Array.from({ length: 12 }, (_, i) => [l.c[0] + l.c[2] * Math.cos(i * Math.PI / 6), l.c[1] + l.c[2] * Math.sin(i * Math.PI / 6)]) : l.p, L = S.loops, out = []; if (L.length > 300) return null;
  for (let i = 0; i < L.length; i++) { const R = rim(L[i]); let k = ''; for (let j = 0; j < L.length; j++) { if (i === j) { k += 1; continue; } const n = R.filter(p => inLoop(L[j], p)).length; if (n && n < R.length) return null; k += n ? 1 : 0; } if ([...k].filter(c => c === '1').length % 2) out.push(k); } return out;
}

export function pulling(A) {
  const { V, lay } = A, NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), say = document.createElement('div'), V3 = p => new THREE.Vector3(...p); svg.id = 'pullSvg'; svg.setAttribute('aria-hidden', 'true'); lay.before(svg); say.id = 'pullSay'; say.setAttribute('aria-live', 'polite'); document.body.append(say);
  const least = () => 10 ** -A.dec(), RUL = 30, WIDE = 48, FAR = 62; let g = null;
  const ray = e => { const b = V.renderer.domElement.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), V.camera); return rc.ray; };
  const look = p => V.persp ? p.clone().sub(V.camera.position).normalize() : V.camera.getWorldDirection(new THREE.Vector3()), cam = (x, y) => new THREE.Vector3(x, y, 0).applyQuaternion(V.camera.quaternion);

  // ---------- one drag ----------
  // the flat in which the pointer is followed: through the foot of the length, along it, and turned to the eye. Seen from straight above the way up stands for the length
  function flat(q, touch) {
    const per = q.k / (q.two || 1), Z = V3(q.Z), P = V3(q.P), d = look(P), head = Math.abs(d.dot(Z)) > 0.98, D = head ? cam(0, 1) : Z, O = head ? P.clone().addScaledVector(D, -q.v * per) : P.clone().addScaledVector(Z, -q.v * per), W = new THREE.Vector3().crossVectors(D, d).normalize(), x = W.dot(cam(1, 0)), y = W.dot(cam(0, 1));
    // the ruler stands to the right of the pointer and to the left of a finger; beside a level arrow below it, or above a finger
    if ((Math.abs(x) > 0.35 ? x : -y) * (touch ? -1 : 1) < 0) W.negate(); const at = V.toScreen(P.clone().addScaledVector(W, (touch ? FAR : RUL) * V.mmPerPx(P) + WIDE * V.mmPerPx(P)).toArray()), w = V.host.clientWidth, h = V.host.clientHeight; if (at[0] < 4 || at[0] > w - 4 || at[1] < 4 || at[1] > h - 4) W.negate();
    return { per, O, D, W, N: new THREE.Vector3().crossVectors(D, W).normalize(), at: touch ? FAR : RUL };
  }
  const point = (F, a, b = 0) => F.O.clone().addScaledVector(F.D, a).addScaledVector(F.W, b);
  function local(F, e) { const r = ray(e), k = r.direction.dot(F.N); if (Math.abs(k) < 0.02) return null; const t = F.O.clone().sub(r.origin).dot(F.N) / k; if (!(t > 0)) return null; const p = r.origin.clone().addScaledVector(r.direction, t).sub(F.O); return [p.dot(F.D), p.dot(F.W)]; }
  // how many pixels one unit is, where the length ends now
  const unitPx = (F, v) => { const d = 20 * V.mmPerPx(point(F, v * F.per)) / F.per, a = V.toScreen(point(F, v * F.per).toArray()), b = V.toScreen(point(F, (v + d) * F.per).toArray()); return Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]) / d); };
  function ruler() { const px = unitPx(g.F, g.v); if (!g.M || px / g.px > 1.5 || px / g.px < 0.67) { g.px = px; g.M = marks(px, g.touch ? 7 : 6, least()); } return g.M; }
  function down(e, q) {
    if (g || q.ok && !q.ok()) return false; const touch = e.pointerType === 'touch', F = flat(q, touch), a = local(F, e); if (!a) return false;
    g = { q, F, touch, id: e.pointerId, x: e.clientX, y: e.clientY, v: q.v, v0: q.v, raw: q.v, off: a[0] - q.v * F.per, a: a[0], log: [], was: [], e, k: q.off, held: V.controls.enabled }; V.controls.enabled = false; /* a second finger does not turn the view meanwhile */ return true;
  }
  function move(e) {
    if (!g || e.pointerId !== g.id) return; if (!g.live) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < (g.touch ? 6 : 3)) return; g.live = true; document.body.classList.add('pulling'); g.q.start?.(); }
    g.e = e; const F = g.F, L = local(F, e); if (!L) return; const M = ruler(), mpp = V.mmPerPx(point(F, L[0])); let v, step;
    if (g.touch) {
      // a finger on its way gets the fine marks. Once it has rested for a moment it gets finer steps, for which it has to go further, until it goes fast again
      const t = e.timeStamp, da = L[0] - g.a; g.a = L[0]; g.log.push([t, e.clientX, e.clientY]); while (g.log.length > 2 && t - g.log[0][0] > 160) g.log.shift(); const [t0, x0, y0] = g.log[0], sp = Math.hypot(e.clientX - x0, e.clientY - y0) / Math.max(8, t - t0);
      if (g.slow) { if (sp > 0.1) { g.slow = false; rest(e); } } else if (!g.rest || Math.hypot(e.clientX - g.rest[0], e.clientY - g.rest[1]) > 5) rest(e);
      g.raw += da / F.per * (g.slow ? Math.min(0.35, M.s * g.px / 6) : 1); step = g.slow ? M.s : M.f; v = near(g.raw, step); g.on = true;
    } else { const b = L[1] / mpp; g.on = b > F.at - 5 && b < F.at + WIDE + 5; if (g.on) g.off = 0; step = g.on ? M.f : least(); v = near((L[0] - g.off) / F.per, step); }
    if (!g.q.neg && v < step) v = g.q.free ? 0 : near(step, step); if (!v && !g.q.free) v = g.raw < 0 || L[0] < 0 ? -step : step; if (g.q.max) v = Math.min(v, g.q.max);
    if (v !== g.v) { g.was = [e.timeStamp, g.v, e.clientX, e.clientY, g.was[0] ?? 0]; g.v = v; g.q.set(v); } draw(); V.render();
  }
  const free = m => { V.controls.enabled = m.held; document.body.classList.remove('pulling'); };
  let resting = 0; function rest(e) { const m = g; m.rest = [e.clientX, e.clientY]; clearTimeout(resting); resting = setTimeout(() => { if (g === m && !m.slow && m.M && m.M.s < m.M.f * 0.999) { m.slow = true; m.raw = m.v; draw(); } }, 420); }
  function up(e) {
    if (!g || e && e.pointerId !== g.id) return; const m = g;
    // the little jerk of a finger that lifts off does not count: what it rested on before stays
    if (e && m.touch && m.live && m.was.length && e.timeStamp - m.was[0] < 110 && m.was[0] - m.was[4] > 250 && Math.hypot(e.clientX - m.was[2], e.clientY - m.was[3]) < 8 && m.was[4]) { m.v = m.was[1]; m.q.set(m.v); }
    g = null; draw(); free(m); if (m.live) m.q.done(m.v, m.v !== m.v0, m.e); V.render();
  }
  function cancel() { if (!g) return; const m = g; g = null; draw(); free(m); if (m.live) { m.q.set(m.v0); m.q.done(m.v0, false, m.e); } V.render(); }
  lay.addEventListener('pointerdown', e => { const b = e.target.closest('.pull'); if (!b || e.button) return; e.preventDefault(); const q = A.entry(b); if (q && down(e, q)) lay.setPointerCapture(e.pointerId); });
  lay.addEventListener('pointermove', move); lay.addEventListener('pointerup', up); lay.addEventListener('pointercancel', e => { if (g && e.pointerId === g.id) cancel(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && g) { e.stopPropagation(); e.preventDefault(); cancel(); } }, true);

  // ---------- the ruler and the length ----------
  function draw() {
    if (!g?.live) { if (svg.firstChild) svg.replaceChildren(); say.classList.remove('show'); return; }
    const { F, M, v, touch } = g, mpp = V.mmPerPx(point(F, v * F.per)), S = (n, b) => V.toScreen(point(F, n * F.per, (F.at + b) * mpp).toArray()), px = g.px, w = V.host.clientWidth, h = V.host.clientHeight, lo0 = g.q.neg ? Math.min(0, v) - 70 / px : 0, hi0 = Math.max(v, g.v0, 0) + 170 / px, cut = g.q.cut?.(v), f = n => n.map(x => x.toFixed(1)).join(' ');
    let lo = Math.ceil(lo0 / M.f - 1e-6), hi = Math.floor(hi0 / M.f + 1e-6); if (hi - lo > 900) { lo = Math.max(lo, Math.round(v / M.f) - 450); hi = Math.min(hi, lo + 900); }
    const T = [[], [], []], N = [], a = S(lo * M.f, 0), b = S(hi * M.f, 0), c = S(hi * M.f, WIDE), d = S(lo * M.f, WIDE);
    for (let i = lo; i <= hi; i++) { const n = i * M.f, k = isOn(n, M.l) ? 2 : isOn(n, M.m) ? 1 : 0, p = S(n, 0); if (p[0] < -60 || p[0] > w + 60 || p[1] < -30 || p[1] > h + 30) continue; const q = S(n, [7, 12, 17][k]); T[k].push(`M${f(p.slice(0, 2))}L${f(q.slice(0, 2))}`); if (k === 2) { const t = S(n, 32); N.push(`<text x="${t[0].toFixed(1)}" y="${t[1].toFixed(1)}">${A.num(Math.abs(near(n, M.f)))}</text>`); } }
    const z = S(0, 0), m0 = S(v, 0), m1 = S(v, WIDE), m2 = S(v, -10);
    svg.innerHTML = `<g class="rul${g.on ? ' on' : ''}${cut ? ' cut' : ''}"><path class="bd" d="M${[a, b, c, d].map(p => f(p.slice(0, 2))).join('L')}Z"/><path class="t0" d="${T[0].join('')}"/><path class="t1" d="${T[1].join('')}${T[2].join('')}"/>${N.join('')}<path class="ln" d="M${f(z.slice(0, 2))}L${f(m0.slice(0, 2))}"/><path class="mk" d="M${f(m2.slice(0, 2))}L${f(m1.slice(0, 2))}"/></g>`;
    say.className = `show${touch ? ' big' : ''}${cut ? ' cut' : ''}`; say.innerHTML = `${cut === undefined ? '' : `<i>${cut ? 'Cut' : 'Add'}</i> `}<b>${A.num(Math.abs(v))}</b> ${A.unit()}${g.slow ? '<small>fine steps</small>' : ''}`; say.dataset.v = v;
    const e = g.e, r = say.getBoundingClientRect(), W = r.width, H = r.height, side = V.toScreen(point(F, v * F.per, 20 * mpp).toArray())[0] - V.toScreen(point(F, v * F.per).toArray())[0]; let x, y;
    if (touch) { x = e.clientX - W / 2; y = e.clientY - 66 - H; if (y < 6) { y = Math.max(6, e.clientY - H); x = e.clientX > innerWidth / 2 ? e.clientX - 76 - W : e.clientX + 76; } } else if (Math.abs(side) > 8) { x = side > 0 ? e.clientX - W - 18 : e.clientX + 18; y = e.clientY - H / 2; } else { x = e.clientX - W / 2; y = e.clientY - H - 20; }
    say.style.transform = `translate(${Math.round(Math.max(6, Math.min(innerWidth - W - 6, x)))}px,${Math.round(Math.max(6, Math.min(innerHeight - H - 6, y)))}px)`;
  }

  // ---------- areas of a sketch ----------
  let st = null, seq = 0, ghost = null; const skins = new Map(); // st: { id, S, R: [{ key, q, r }], whole, v, dir, side, ready }
  // the area of this sketch under the pointer. S: { id, M, loops } in the unit of the part
  function spot(S, e) {
    if (!S.M || !S.loops?.length) return null; const M = S.M, u = A.uk(), r = ray(e), X = i => new THREE.Vector3(M[i], M[4 + i], M[8 + i]), n = X(2), o = X(3).multiplyScalar(u), k = r.direction.dot(n); if (Math.abs(k) < 0.02) return null; const t = o.clone().sub(r.origin).dot(n) / k; if (!(t > 0)) return null;
    const p = r.origin.clone().addScaledVector(r.direction, t), w = p.clone().sub(o), q = [w.dot(X(0)) / u, w.dot(X(1)) / u], key = keyAt(S, q); return key.includes('1') ? { id: S.id, S, key, q, d: t, off: p => Math.abs(p.clone().sub(o).dot(n)) } : null;
  }
  // a place well inside an area: its middle where that lies inside, else the spot furthest from every line. All in mm
  function middle(r) {
    const T = r.tri, L = r.line, far = p => { let d = Infinity, c = false; for (let i = 0; i < L.length; i += 6) { const ax = L[i], ay = L[i + 1], bx = L[i + 3], by = L[i + 4], x = bx - ax, y = by - ay, t = Math.max(0, Math.min(1, ((p[0] - ax) * x + (p[1] - ay) * y) / (x * x + y * y || 1))); d = Math.min(d, Math.hypot(p[0] - ax - t * x, p[1] - ay - t * y)); if ((ay > p[1]) !== (by > p[1]) && p[0] < (bx - ax) * (p[1] - ay) / (by - ay) + ax) c = !c; } return c ? d : -d; };
    let w = 0, x = 0, y = 0; const C = []; for (let i = 0; i < T.length; i += 9) { const a = Math.abs((T[i + 3] - T[i]) * (T[i + 7] - T[i + 1]) - (T[i + 6] - T[i]) * (T[i + 4] - T[i + 1])) / 2, p = [(T[i] + T[i + 3] + T[i + 6]) / 3, (T[i + 1] + T[i + 4] + T[i + 7]) / 3]; w += a; x += a * p[0]; y += a * p[1]; C.push([a, p]); }
    let best = [x / w, y / w], d = far(best) * 1.6; for (const [, p] of C.sort((a, b) => b[0] - a[0]).slice(0, 60)) { const q = far(p); if (q > d) { d = q; best = p; } }
    const xs = [], ys = []; for (let i = 0; i < T.length; i += 3) { xs.push(T[i]); ys.push(T[i + 1]); } const x0 = Math.min(...xs.slice(0, 9000)), x1 = Math.max(...xs.slice(0, 9000)), y0 = Math.min(...ys.slice(0, 9000)), y1 = Math.max(...ys.slice(0, 9000)); if (L.length < 6 * 1500) for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const p = [x0 + (x1 - x0) * i / 16, y0 + (y1 - y0) * j / 16], q = far(p); if (q > d * 1.02) { d = q; best = p; } } return best;
  }
  function skin(S, pick) { // the flat skin of one area, or of all the sketch would make, from the engine
    const k = [A.key(), S.id, pick?.key || '*'].join('|'); let p = skins.get(k); if (!p) { if (skins.size > 60) skins.clear(); skins.set(k, p = A.ask(S.id, pick ? [pick.q] : []).then(r => { if (!r?.tri.length) return null; r.at = middle(r); r.m = new THREE.Matrix4().set(...r.M, 0, 0, 0, 1); return r; }).catch(() => null)); } return p;
  }
  // takes hold of a sketch: one area, one more, or all of it
  async function hold(id, pick, more) {
    const S = pick?.S || await A.sketch(id), my = ++seq; if (!S?.M || !S.loops?.length) { if (st?.id === id) drop(); return false; } let R = pick && S.loops.length > 1 ? [pick] : [];
    if (more && pick && st?.id === id && !st.whole) { const i = st.R.findIndex(q => q.key === pick.key); R = i < 0 ? [...st.R, pick] : st.R.filter((_, k) => k !== i); }
    const was = st?.id === id ? st : null; st = { id, S, R, whole: !R.length, v: 0, key: A.key(), several: was?.several, ready: false }; A.said?.(); const L = await Promise.all((R.length ? R : [null]).map(q => skin(S, q))); if (my !== seq || !st) return false;
    R.forEach((q, i) => { q.r = L[i]; }); const ok = L.filter(Boolean); if (!ok.length) { paint(); A.redraw(); return false; } st.L = ok; const sd = ok.map(r => r.side); st.side = sd.every(s => s === sd[0]) ? sd[0] : 0; st.dir = st.side === 1 ? -1 : 1; st.ready = true; build(); paint(); A.redraw(); return true;
  }
  const lit = () => st?.ready && !st.whole ? st.L.map(r => ({ k: 'plane', tri: r.tri, line: r.line, col: V.dark ? 0x6fb0ff : 0x1f6fd1, o: 0.36, M: r.m })) : [], paint = () => V.hi(lit(), 'pullA');
  // the spots that go into the step: none when it takes the whole sketch anyway
  function areas(S = st?.S, R = st?.R || []) {
    if (!S || !R.length) return null; const U = usual(S), K = R.map(q => q.key); if (U && U.length === K.length && U.every(k => K.includes(k))) return null; const u = A.uk(), r6 = v => +v.toFixed(4);
    return R.map(q => { const c = q.r && q.r.at.map(v => r6(v / u)); return c && keyAt(S, c) === q.key ? c : q.q.map(r6); });
  }
  function drop(force) { if (!st || st.wait && !force) return; const id = st.id; seq++; st = null; if (g?.q.sk) { const m = g; g = null; draw(); free(m); } if (ghost) { V.scene.remove(ghost); ghost.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); ghost = null; } paint(); V.render(); A.redraw(); A.gone?.(id); }
  // the light picture of the solid while it is pulled: one unit high, and only stretched from then on
  function build() {
    if (ghost) { V.scene.remove(ghost); ghost.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); } ghost = new THREE.Group(); ghost.visible = false; ghost.matrixAutoUpdate = false; const P = [], E = [];
    for (const { tri: T, line: L } of st.L) {
      for (let i = 0; i < T.length; i += 9) { P.push(T[i], T[i + 1], 0, T[i + 6], T[i + 7], 0, T[i + 3], T[i + 4], 0); P.push(T[i], T[i + 1], 1, T[i + 3], T[i + 4], 1, T[i + 6], T[i + 7], 1); } const at = new Map(), k = (x, y) => Math.round(x * 500) + ',' + Math.round(y * 500), put = (x, y, dx, dy) => { const q = k(x, y), l = Math.hypot(dx, dy) || 1; at.has(q) ? at.get(q).push([dx / l, dy / l, x, y]) : at.set(q, [[dx / l, dy / l, x, y]]); };
      for (let i = 0; i < L.length; i += 6) { const a = [L[i], L[i + 1]], b = [L[i + 3], L[i + 4]]; P.push(...a, 0, ...b, 0, ...b, 1, ...a, 0, ...b, 1, ...a, 1); E.push(...a, 0, ...b, 0, ...a, 1, ...b, 1); put(...a, b[0] - a[0], b[1] - a[1]); put(...b, a[0] - b[0], a[1] - b[1]); }
      for (const q of at.values()) if (q.length !== 2 || q[0][0] * q[1][0] + q[0][1] * q[1][1] > -0.9) E.push(q[0][2], q[0][3], 0, q[0][2], q[0][3], 1); // a line up at every corner
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); G.computeVertexNormals(); const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(new Float32Array(E), 3)); const no = () => { };
    const a = new THREE.Mesh(G, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false })), b = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthTest: false, depthWrite: false })), l = new THREE.LineSegments(e, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9, depthTest: false })); a.renderOrder = 10; b.renderOrder = 11; l.renderOrder = 12; for (const o of [a, b, l]) { o.raycast = no; o.frustumCulled = false; ghost.add(o); } V.scene.add(ghost);
  }
  const isCut = v => !!st?.side && v < 0;
  function grow(v) {
    if (!st.v !== !v) V.hi(v ? [] : lit(), 'pullA'); st.v = v; if (!ghost) return; const M = st.L[0].M, h = v * st.dir * A.uk(), cut = isCut(v), [a, b, l] = ghost.children; ghost.visible = v !== 0; if (!v) return; ghost.matrix.set(M[0], M[1], M[2] * h, M[3], M[4], M[5], M[6] * h, M[7], M[8], M[9], M[10] * h, M[11], 0, 0, 0, 1); ghost.matrixWorldNeedsUpdate = true;
    const c = cut ? 0xe0453a : 0x3b82f6; a.material.color.set(c); b.material.color.set(c); l.material.color.set(cut ? 0xb3261e : 0x1d5fc4); b.material.opacity = cut ? 0.34 : 0.14;
  }
  // the arrow that stands on the area, as one more entry in the list of arrows
  function arrow() {
    if (!st) return null; if (st.key !== A.key() && !st.wait) { if (!g) { const s = st; st.key = A.key(); st.ready = false; A.sketch(s.id).then(S => { if (st !== s) return; if (!S?.loops) { drop(); return; } const R = s.R.map(q => ({ ...q, S, key: keyAt(S, q.r ? q.r.at.map(v => v / A.uk()) : q.q) })).filter(q => q.key.includes('1')); st = { ...s, S, R }; hold(s.id, R[0] && { ...R[0] }, false); }); } return null; }
    if (!st.ready || st.wait) return null; const r = (st.R.at(-1)?.r || st.L.reduce((a, b) => b.tri.length > a.tri.length ? b : a)), M = r.M, me = st, n = [M[2], M[6], M[10]], o = [0, 1, 2].map(i => M[4 * i] * r.at[0] + M[4 * i + 1] * r.at[1] + M[4 * i + 3]), u = A.uk();
    return { sk: true, get P() { return o.map((c, i) => c + n[i] * me.v * me.dir * u); }, Z: n.map(c => c * me.dir), get way() { return me.v < 0 ? -1 : 1; }, k: u, get v() { return me.v; }, two: 1, neg: true, free: true, cut: isCut, label: 'Drag to extrude ' + A.name(me.id),
      set: v => { if (st === me) grow(v); }, done: (v, moved, e) => { if (st !== me) return; if (!v || !moved) { grow(0); A.redraw(); return; } me.wait = true; const L = areas(); A.redraw(); Promise.resolve(A.make({ id: me.id, h: Math.abs(v), flip: v * me.dir < 0, cut: isCut(v), areas: L, at: [e.clientX, e.clientY] })).finally(() => { if (st === me) drop(true); }); } };
  }
  return { hold, drop, spot, skin, arrow, areas, draw, cancel, one: p => areas(p.S, p.S.loops.length > 1 ? [p] : []), get busy() { return !!g; }, get live() { return !!g?.live; }, get grip() { return g?.k; }, get marks() { return g?.M; }, get on() { return !!g?.on; }, get slow() { return !!g?.slow; }, get id() { return st?.id; }, get state() { return st; }, get count() { return st && !st.whole ? st.R.length : 0; } };
}
