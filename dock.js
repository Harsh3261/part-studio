// PC: the strip of boxes at the right edge of the window. A click on a picture in it opens a box beside the view, a second click closes it.
// What stands in the boxes is what a phone shows as dialogs: modal() in app.js asks take() where to draw. Two boxes are made here: the parts to put in an assembly, and the views for a sheet
import * as THREE from 'three';
import { ICONS, icon } from './defs.js';
import { SoftRenderer } from './soft.js';
import { LOOK } from './sheet.js';
Object.assign(ICONS, {
  paintV: 'M4 5h12v5H4z M16 7.500h4v6h-9v3 M9.500 16.500h3V21h-3z', // appearance: a roller
  cardV: 'M4 5h16v14H4z M7.500 9.500a1.700 1.700 0 1 0 3.400 0a1.700 1.700 0 1 0-3.400 0 M6.500 16c.4-3 5-3 5.400 0 M14.500 9h3 M14.500 12.500h3 M14.500 16h3',
  partsV: 'M3 8l5-2.500L13 8v5l-5 2.500L3 13z M3 8l5 2.500L13 8 M8 10.500v5 M16.500 5.500h5 M16.500 9.500h5 M16.500 13.500h5 M5 19h16.500', viewsV: 'M4 4h6.500v6.500H4z M13.500 4H20v6.500h-6.500z M4 13.500h6.500V20H4z M16.750 13l3.500 2v3.500l-3.500 2-3.500-2V15z M13.250 15l3.500 1.750 3.500-1.750 M16.750 16.750v3.750',
  helpV: 'M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 1 0 0-17 M9.300 9.800a2.700 2.700 0 1 1 4 2.300c-.9.500-1.300 1-1.300 2 M12 17v.2'
});
// A: { $, esc, toast, modal, store, on(), mode(), get P, part(), used(pt), hash(text), keyOf(pt), lib(), mat(), col(), prop(), std(), help(), subs(), cfgs(pt), cfgNow(pt), shapeKey(src), shapeOf(src), insert(id, cfg, at), addView(look, at), moreViews(button), dialog() -> the ordinary dialog, back() }
export function dock(A) {
  const { $, esc, store } = A, H = document.documentElement, W0 = 300, J = JSON.stringify, clamp = (a, x, b) => Math.max(a, Math.min(b, x)); let w = clamp(240, +store.get('dkw', W0) || W0, 560);
  // k: key, i: picture, l: words of the button, t: title of the dialog it was, open: draws it, sig: what it shows (when that changes it is drawn again), typed: boxes whose words outlive that, enter: what Enter presses
  const B = {
    lib: { i: 'lib', l: 'Library', t: 'Library', open: () => A.lib(), enter: '[data-lb=put]' },
    mat: { i: 'matV', l: 'Material', t: 'Material', open: () => A.mat(), sig: p => [p.id, p.name, p.material, A.P.settings.mats], typed: '.pg input', enter: i => i.closest('.pg') ? '#mAdd' : i.id === 'mDen' ? '#mUse' : '' },
    col: { i: 'paintV', l: 'Appearance', t: 'Appearance: ', open: () => A.col(), sig: p => [p.id, p.name, p.color, p.colSet, p.clear, p.material] },
    prop: { i: 'cardV', l: 'Properties', t: 'This part', open: () => A.prop(), sig: p => [p.id, p.name, p.partNo, p.material, p.color, p.note, p.props, A.P.props, A.P.parts.length, A.used(p)], typed: 'input', enter: '#ptOk' },
    std: { i: 'thread', l: 'Standard parts', t: 'Standard parts', open: () => A.std(), enter: '[data-std=go]' },
    parts: { i: 'partsV', l: 'Parts of this project', t: 'Parts of this project', open: () => partsBox(), sig: () => [A.P.parts.map(p => [p.id, p.name, p.color, A.keyOf(p), A.cfgs(p)]), A.subs()] },
    views: { i: 'viewsV', l: 'Views', t: 'Views', open: () => viewsBox(), sig: () => [A.P.dwg.src, A.shapeKey(A.P.dwg.src)] }
  }, SETS = { part: ['lib', 'mat', 'col', 'prop'], asm: ['std', 'parts'], dwg: ['views'], bom: [] }, open = {};
  for (const k in B) B[k].k = k; const is = (b, t) => b.t.endsWith(' ') ? t.startsWith(b.t) : t === b.t, set = () => A.on() ? SETS[A.mode()] || [] : [], cur = () => { const k = open[A.mode()]; return set().includes(k) ? B[k] : null; }, busy = () => H.classList.contains('skpc');
  const strip = document.createElement('nav'), el = document.createElement('aside'); strip.id = 'dkstrip'; strip.setAttribute('aria-label', 'Boxes at the right'); el.id = 'dock';
  el.innerHTML = `<div id="dkz" title="Drag to resize"></div><div class="card"><div class="hd"><h3></h3><button class="btn" data-close title="Close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="bd"></div></div>`; $('main').append(el, strip); const bd = el.querySelector('.bd'), h3 = el.querySelector('h3');
  let sig = '', was = null, quiet = 0, dirty = false, stale = false, mode = '', T = 0, down = false;
  const keyOf = b => b?.sig ? J(b.sig(A.part())) : '';

  // ---------- the strip and the room the box takes ----------
  let drawn = '';
  function layout() {
    const L = set(), b = cur(); if (drawn !== L.join()) { drawn = L.join(); strip.innerHTML = L.length ? L.map(k => `<button data-dk="${k}" title="${B[k].l}" aria-label="${B[k].l}" aria-controls="dock">${icon(B[k].i, '')}</button>`).join('') + '<button data-dk="help" title="Keyboard, mouse and help (?)" aria-label="Keyboard, mouse and help">' + icon('helpV', '') + '</button>' : ''; }
    for (const q of strip.querySelectorAll('[data-dk]')) { const on = q.dataset.dk === b?.k; q.classList.toggle('on', on); if (q.dataset.dk !== 'help') q.setAttribute('aria-expanded', on); }
    const lw = $('#lsz').offsetParent ? $('#lsz').getBoundingClientRect().right : 0, rest = innerWidth - lw - (H.classList.contains('two') ? 320 : 0) - 34 - w;
    H.classList.toggle('dkstrip', L.length > 0); H.classList.toggle('dkopen', !!b); H.classList.toggle('dkover', !!b && (innerWidth < 1200 || rest < 380)); H.style.setProperty('--dkw', Math.min(w, innerWidth * 0.6) + 'px'); el.setAttribute('aria-label', b?.l || '');
  }
  function shut() { open[A.mode()] = null; empty(); layout(); }
  function empty() { bd.innerHTML = ''; h3.textContent = ''; el.onclick = null; el.oninput = el.onchange = bd.oninput = bd.onchange = null; dirty = stale = false; sig = ''; }
  strip.onclick = e => { const k = e.target.closest('[data-dk]')?.dataset.dk; if (!k) return; if (k === 'help') { A.help(); return; } if (open[A.mode()] === k) shut(); else B[k].open(); };
  { const z = el.querySelector('#dkz'); let d = null; z.onpointerdown = e => { if (e.button) return; d = [e.clientX, w]; z.setPointerCapture(e.pointerId); e.preventDefault(); }; z.onpointermove = e => { if (!d) return; w = Math.round(clamp(240, d[1] - e.clientX + d[0], 560)); H.style.setProperty('--dkw', w + 'px'); }; z.onpointerup = z.onpointercancel = () => { if (!d) return; d = null; store.set('dkw', w); layout(); }; z.ondblclick = () => { w = W0; store.set('dkw', w); layout(); }; }
  addEventListener('resize', layout); $('#lsz').addEventListener('pointerup', () => setTimeout(layout, 0));

  // ---------- what modal() draws into ----------
  // the element for a dialog of this name, or null when it stays a dialog
  function take(title) {
    if (busy()) return null; const b = set().map(k => B[k]).find(b => is(b, title)); if (!b || quiet && b !== cur()) return null;
    if (cur() !== b) { empty(); open[A.mode()] = b.k; bd.scrollTop = 0; } mode = A.mode(); layout(); return el;
  }
  function fill(title, html, onClick) {
    const g = A.dialog(), b = cur(); if (g && !g.classList.contains('show') && Object.values(B).some(q => is(q, g.querySelector('h3').textContent))) g.querySelector('.bd').innerHTML = ''; // the same boxes must not be in the page twice
    h3.textContent = title; bd.innerHTML = html; dirty = stale = false; sig = keyOf(b); was = A.P; bd.dataset.of = A.part().id;
    el.onclick = e => { if (e.target.closest('[data-close]')) { shut(); return; } onClick?.(e, () => { if (b.sig) later(true); }); }; // done with it: the box stays and shows how things are now
  }
  // an ordinary dialog comes up. If it shows the same thing, the box makes room until it is gone
  function aside(title) { const b = cur(); if (b && is(b, title)) { bd.innerHTML = '<p class="note">It is open in the middle of the window.</p>'; stale = true; } }
  const field = () => { const a = document.activeElement; return el.contains(a) && a.matches('input,select,textarea') ? a : null; };
  // something may have changed: draw the box again if it shows it, but not under the fingers of someone who types
  function sync(force) {
    clearTimeout(T); T = 0; const m = A.mode(), g = A.dialog(); if (m !== mode || !!cur() !== !!h3.textContent) { mode = m; empty(); layout(); if (cur() && !busy()) redraw(); return; } layout();
    const b = cur(); if (!b || busy()) return; if (stale) { if (!g?.classList.contains('show')) redraw(); return; } if (!b.sig) return; if (!force && was === A.P && keyOf(b) === sig) { dirty = false; return; } if (down) { dirty = true; return; }
    if (!force && was === A.P && field()) { dirty = true; return; } redraw(force);
  }
  let hard = false; const later = force => { hard ||= !!force; if (T) return; T = setTimeout(() => { const f = hard; hard = false; sync(f); }, 0); };
  function redraw(force) {
    const b = cur(), a = document.activeElement, mine = el.contains(a) && a !== el, L = [...el.querySelectorAll('button,input,select,textarea,summary')], at = mine ? [a.id, L.indexOf(a), a.selectionStart, a.selectionEnd] : null, search = bd.querySelector('.mq,[data-lbf]')?.value, tops = [bd, ...bd.querySelectorAll('.mats>div:first-child')].map(q => q.scrollTop), folds = [...bd.querySelectorAll('details')].map(d => d.open), id0 = bd.dataset.of, id1 = A.part().id;
    const typed = !force && b.typed && id0 === id1 ? [...bd.querySelectorAll(b.typed)].filter(i => i.id && ['text', ''].includes(i.getAttribute('type') || '') && i.value !== i.defaultValue).map(i => [i.id, i.value]) : [];
    let r; quiet++; const done = () => { quiet--; A.back(); }; try { r = b.open(); } catch (e) { console.warn(e); } if (r?.then) r.then(done, done); else done();
    bd.querySelectorAll('details').forEach((d, i) => { if (folds[i]) d.open = true; }); for (const [i, v] of typed) { const q = bd.querySelector('#' + CSS.escape(i)); if (q) q.value = v; } { const q = bd.querySelector('.mq,[data-lbf]'); if (q && search && search !== q.value) { q.value = search; q.dispatchEvent(new Event('input', { bubbles: true })); } } [bd, ...bd.querySelectorAll('.mats>div:first-child')].forEach((q, i) => { q.scrollTop = tops[i] || 0; });
    if (at && document.activeElement !== a) { const M = [...el.querySelectorAll('button,input,select,textarea,summary')], q = at[0] && bd.querySelector('#' + CSS.escape(at[0])) || M[at[1]]; q?.focus({ preventScroll: true }); try { if (at[2] != null) q.setSelectionRange(at[2], at[3]); } catch (e) { } }
  }
  // whatever is done in the box belongs to the box, also when a dialog was open in between
  for (const t of ['pointerdown', 'click', 'input', 'change', 'keydown']) el.addEventListener(t, () => A.mine(el), true);
  el.addEventListener('pointerdown', () => { down = true; }, true); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { if (!down) return; down = false; if (dirty) later(); }, true);
  el.addEventListener('focusout', () => { if (dirty) later(); });
  el.addEventListener('keydown', e => { const i = field(), b = cur(); if (!i || !b) return; if (e.key === 'Escape') { e.stopPropagation(); i.blur(); } else if (e.key === 'Enter' && i.tagName === 'INPUT' && !['checkbox', 'color', 'range'].includes(i.type) && !i.matches('.mq,[data-lbf]')) { const s = typeof b.enter === 'function' ? b.enter(i) : b.enter, q = s && bd.querySelector(s); if (q && !q.disabled) { e.preventDefault(); e.stopPropagation(); i.blur(); q.click(); } } });
  $('#view').addEventListener('pointerdown', () => { if (el.contains(document.activeElement)) document.activeElement.blur(); }, true); // the keys belong to the view again
  { let sk = busy(); new MutationObserver(() => { const s = busy(); if (s === sk) return; sk = s; strip.inert = s; if (!s) later(); }).observe(H, { attributes: true, attributeFilter: ['class'] }); }

  // ---------- small pictures, drawn without the graphics card ----------
  let R = null, run = 0; const pics = new Map(), keep = (k, v) => { if (pics.size > 240) pics.delete(pics.keys().next().value); pics.set(k, v); return v; };
  // where a round face bends out of sight it has no edge of its own: a line goes where the depth jumps. T: near to far, D: how deep the thing is
  function rims({ W, H: N, z, px, im }, T, D) {
    const lim = Math.max(0.02 * D, 1e-6) * 2 / T, out = []; for (let y = 1; y < N - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, q = z[i]; if (q >= 1.9) continue; for (const s of [1, W]) { const a = z[i - s], b = z[i + s]; if (a >= 1.9 || b >= 1.9 || a - q > lim && a - 2 * q + b > lim || b - q > lim && a - 2 * q + b > lim) { out.push(4 * i); break; } } }
    for (const o of out) { px[o] = 0x15; px[o + 1] = 0x18; px[o + 2] = 0x1c; px[o + 3] = 255; } R.x.putImageData(im, 0, 0);
  }
  // L: [{ geo, edges, sharp, matrix, color }]; look: a key of LOOK; ink: as lines on paper, else shaded. Gives the picture and how large the thing is across and up
  function snap(L, look, ink, pw = 132, ph = 96) {
    if (!L.length) return null; const [d, x] = LOOK[look].map(v => Array.isArray(v) ? new THREE.Vector3(...v) : v), up = new THREE.Vector3().crossVectors(d, x), p = new THREE.Vector3(), lo = [1 / 0, 1 / 0, 1 / 0], hi = [-1 / 0, -1 / 0, -1 / 0];
    for (const o of L) { if (!o.geo.boundingBox) o.geo.computeBoundingBox(); const b = o.geo.boundingBox; for (let i = 0; i < 8; i++) { p.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrix); [x, up, d].forEach((v, k) => { const t = p.dot(v); lo[k] = Math.min(lo[k], t); hi[k] = Math.max(hi[k], t); }); } }
    const W = Math.max(hi[0] - lo[0], 1e-6), Q = Math.max(hi[1] - lo[1], 1e-6), D = Math.max(hi[2] - lo[2], 1e-6), k = Math.max(W / (pw - 14), Q / (ph - 14)), hw = k * pw / 2, hh = k * ph / 2, c = new THREE.Vector3().addScaledVector(x, (lo[0] + hi[0]) / 2).addScaledVector(up, (lo[1] + hi[1]) / 2).addScaledVector(d, (lo[2] + hi[2]) / 2), far = D + hw + hh;
    const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, far * 0.1, far * 3); cam.up.copy(up); cam.position.copy(c).addScaledVector(d, far * 1.5); cam.lookAt(c); const sc = new THREE.Scene(), own = [];
    for (const o of L) { const m = ink ? new THREE.MeshBasicMaterial({ color: 0xffffff }) : new THREE.MeshLambertMaterial({ color: new THREE.Color(o.color || '#9fb4c9') }); m.polygonOffset = true; m.polygonOffsetFactor = 1; m.side = THREE.DoubleSide; const M = new THREE.Mesh(o.geo, m); M.matrixAutoUpdate = false; M.matrix.copy(o.matrix); sc.add(M); own.push(m);
      if (o.edges) { const g = new THREE.BufferGeometry(); g.setAttribute('position', o.edges.attributes.position); if (o.edges.index) g.setIndex(o.edges.index); if (o.sharp != null) g.setDrawRange(0, o.sharp); const n = new THREE.LineBasicMaterial({ color: ink ? 0x15181c : 0x2b3440 }), S = new THREE.LineSegments(g, n); S.matrixAutoUpdate = false; S.matrix.copy(o.matrix); sc.add(S); own.push(n, g); } }
    R ||= new SoftRenderer(); R.setSize(pw * 2, ph * 2, false); R.setClearColor(0xffffff, ink ? 1 : 0); R.render(sc, cam); if (ink) rims(R.own, far * 2.9, D); const url = R.domElement.toDataURL('image/png'); own.forEach(m => m.dispose()); return { url, w: W, h: Q, k: 1 / k };
  }
  const rest = () => new Promise(r => setTimeout(r, 0));
  // jobs: [key, shape (what is to be drawn), look, ink]: one after the other, for as long as the box is there
  async function draw(jobs) { const my = ++run, b0 = cur(); let L = null, at = null; for (const [key, src, look, ink] of jobs) { if (pics.has(key)) continue; await rest(); if (my !== run || cur() !== b0) return; if (at !== src) { L = await A.shapeOf(src).catch(() => []); at = src; if (my !== run) return; } let s = null; try { s = snap(L, look, ink); } catch (e) { console.warn('Small picture:', e); } keep(key, s); const i = bd.querySelector(`[data-pk="${CSS.escape(key)}"]`); if (i) show(i, s); } }
  const show = (i, s) => { if (s) i.src = s.url; else i.closest('button').classList.add('none'); }, img = key => { const s = pics.get(key); return `<img alt="" draggable="false" data-pk="${esc(key)}" src="${s?.url || ''}">`; };

  // ---------- assembly: the parts of this project ----------
  function partsBox() {
    const jobs = [], one = (id, name, key, cf = '') => { jobs.push([key, id, 'isoR', false]); return `<div class="dkp"><button data-dp="${esc(id)}" title="${esc(name)}">${img(key)}<span>${esc(name)}</span></button>${cf}</div>`; }, S = A.subs();
    const P1 = A.P.parts.map(p => { const C = A.cfgs(p); return one(p.id, p.name, 'p' + p.id + A.hash(A.keyOf(p) + p.color), C.length > 1 ? `<select data-dc="${esc(p.id)}" aria-label="Configuration of ${esc(p.name)}">${C.map(c => `<option ${c === A.cfgNow(p) ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''); }).join(''), P2 = S.map(q => one('sub:' + q.id, q.name, 's' + q.id + A.hash(A.shapeKey('sub:' + q.id)))).join('');
    A.modal(B.parts.t, `<p class="note">Click a part, then click where it goes. Or drag it into the view.</p>${S.length ? '<div class="grp">Parts</div>' : ''}<div class="dkg">${P1}</div>${S.length ? `<div class="grp">Subassemblies</div><div class="dkg">${P2}</div>` : ''}`, e => { const b = e.target.closest('[data-dp]'); if (b && !drag.just) A.insert(b.dataset.dp, cfgOf(b)); }); draw(jobs);
  }
  const cfgOf = b => b.parentElement.querySelector('select')?.value;

  // ---------- drawing: the views ----------
  const VIEWS = [['front', 'Front'], ['top', 'Top'], ['right', 'Right'], ['left', 'Left'], ['back', 'Back'], ['bottom', 'Bottom'], ['isoR', 'Isometric']];
  function viewsBox() {
    const src = A.P.dwg.src, k0 = 'v' + A.hash(src + A.shapeKey(src)), jobs = VIEWS.map(([k]) => [k0 + k, src, k, true]);
    A.modal(B.views.t, `<p class="note">Click a view to put it on the sheet, or drag it to its place.</p><div class="dkg ink">${VIEWS.map(([k, l]) => `<div class="dkp"><button data-dv="${k}" title="${l}">${img(k0 + k)}<span>${l}</span></button></div>`).join('')}</div><button class="btn" data-dm style="width:100%;margin-top:10px">More views…</button>`, e => { const b = e.target.closest('[data-dv]'), m = e.target.closest('[data-dm]'); if (m) A.moreViews(m); if (b && !drag.just) A.addView(b.dataset.dv); }); draw(jobs);
  }

  // ---------- pulling a picture out of the box ----------
  const drag = { just: false }; let G = null;
  bd.addEventListener('pointerdown', e => { const b = e.target.closest('[data-dv],[data-dp]'); drag.just = false; if (!b || e.button || !e.isPrimary) return; if (e.pointerType === 'touch') return; G = { b, x: e.clientX, y: e.clientY, id: e.pointerId, view: b.dataset.dv, part: b.dataset.dp }; });
  // is the pointer over the place where it can go? For a view that is the paper, and its middle there in millimetres
  const over = e => { if (G.view) { const s = $('#sheet'), r = s?.getBoundingClientRect(), v = $('#view').getBoundingClientRect(); if (!r || e.clientX < Math.max(r.left, v.left) || e.clientX > Math.min(r.right, edge()) || e.clientY < Math.max(r.top, v.top) || e.clientY > Math.min(r.bottom, v.bottom)) return null; const m = s.getScreenCTM(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return { at: [p.x, p.y], a: m.a }; } const r = $('#view').getBoundingClientRect(); return e.clientX > r.left && e.clientX < edge() && e.clientY > r.top && e.clientY < r.bottom ? { at: { clientX: e.clientX, clientY: e.clientY } } : null; }, edge = () => H.classList.contains('dkover') ? el.getBoundingClientRect().left : $('#view').getBoundingClientRect().right;
  const end = () => { G?.g?.remove(); document.body.classList.remove('dkdrag'); G = null; };
  addEventListener('pointermove', e => {
    if (!G || e.pointerId !== G.id) return; if (!G.g) { if (Math.hypot(e.clientX - G.x, e.clientY - G.y) < 6) return; const i = G.b.querySelector('img'), s = pics.get(i.dataset.pk), g = document.createElement('div'); g.id = 'dkghost'; g.innerHTML = s ? `<img alt="" src="${s.url}">` : `<span>${esc(G.b.textContent)}</span>`; document.body.append(g); G.g = g; G.s = s; document.body.classList.add('dkdrag'); }
    const o = over(e), z = G.view && G.s && o ? A.viewScale() * o.a / (G.s.k) : 1; G.g.classList.toggle('no', !o); G.g.style.left = e.clientX + 'px'; G.g.style.top = e.clientY + 'px'; G.g.style.setProperty('--z', clamp(0.2, z, 12)); G.g.classList.toggle('real', !!(G.view && o)); // over the paper it is as large as it will be
  }, true);
  addEventListener('pointerup', e => { if (!G || e.pointerId !== G.id) return; const q = G; if (!q.g) { G = null; return; } const o = over(e); drag.just = true; setTimeout(() => { drag.just = false; }, 0); const c = q.part && cfgOf(q.b); end(); if (!o) return; if (q.view) A.addView(q.view, o.at); else A.insert(q.part, c, o.at); }, true);
  addEventListener('pointercancel', end, true); addEventListener('keydown', e => { if (G?.g && e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); drag.just = true; end(); } }, true);
  return { el, take, takes: t => !busy() && set().some(k => is(B[k], t)), fill, aside, sync: later, layout, shut, get quiet() { return quiet > 0; }, get open() { return cur()?.k || null; }, body: t => cur() && h3.textContent === t ? bd : null };
}
