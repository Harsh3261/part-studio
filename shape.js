// Shaping a smooth body by hand: dots on its sections and outlines that are pulled in the view. The numbers in the panel follow, and the solid is rebuilt when the dot is let go.
import * as THREE from 'three';
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(...a);
const fieldOf = f => f?.type === 'surf' ? (f.p.src === 'edges' ? null : 'rows') : f?.type === 'smooth' ? ((f.p.kind || 'sizes') === 'sizes' ? 'secs' : 'outs') : null;
const read = (s, k) => (k === 'secs' ? [s] : String(s).split('|')).map(r => String(r).split(';').map(q => q.trim()).filter(Boolean).map(q => q.split(',').map(t => t.trim()))).filter(r => r.length);
const write = R => R.map(r => r.map(q => q.join(', ')).join('; ')).join(' | ');
// A: { V, svg, lay, bar, feature() -> {f, M, u} or null, ev, step() -> smallest step, change(f, done), toast }
export function shaper(A) {
  const V = A.V, host = V.host, dom = V.renderer.domElement; let S = null, H = [], on = null, g = null, sig = '';
  const NS = 'http://www.w3.org/2000/svg', w = p => [0, 4, 8].map(i => (S.M[i] * p[0] + S.M[i + 1] * p[1] + S.M[i + 2] * p[2]) * S.u + S.M[i + 3]), dir = d => [0, 4, 8].map(i => S.M[i] * d[0] + S.M[i + 1] * d[1] + S.M[i + 2] * d[2]);
  const num = R => R.map(r => r.map(q => (S.k === 'outs' && q[3] === 's' ? q.slice(0, 3) : q).map(t => { try { return +A.ev(t); } catch (e) { return NaN; } })));
  const put = (r, i, k, v) => { const s = A.step(); S.R[r][i][k] = String(+(Math.round(v / s) * s).toFixed(4)); };
  const half = () => S.f.type === 'smooth' && S.f.p.kind === 'half', closed = () => S.f.type === 'smooth';
  // the way an outline faces, and the middle of it
  const facing = r => { const P = S.N[r]; let n = [0, 0, 0]; const c = [0, 1, 2].map(k => P.reduce((s, q) => s + q[k], 0) / P.length); P.forEach((q, i) => { n = n.map((v, k) => v + cross(sub(q, c), sub(P[(i + 1) % P.length], c))[k]); }); const l = len(n); return { c, n: l > 1e-6 ? n.map(v => v / l) : [1, 0, 0] }; };
  function handles() {
    H = []; if (!S) return; S.N = num(S.R); if (S.N.flat(2).some(v => !isFinite(v))) { S = null; return; }
    if (S.k === 'secs') S.N[0].forEach((q, i) => { const [z, W, D, x = 0, y = 0] = q; H.push({ r: 0, i, k: 'w', p: [x + W / 2, y, z], d: [1, 0, 0] }, { r: 0, i, k: 'w2', p: [x - W / 2, y, z], d: [-1, 0, 0] }, { r: 0, i, k: 'd', p: [x, y - D / 2, z], d: [0, -1, 0] }, { r: 0, i, k: 'd2', p: [x, y + D / 2, z], d: [0, 1, 0] }, { r: 0, i, k: 'z', p: [x, y, z], d: [0, 0, 1], sq: 1 }); });
    else S.N.forEach((P, r) => { P.forEach((q, i) => H.push({ r, i, k: 'p', p: q })); if (closed()) { const F = facing(r); H.push({ r, i: -1, k: 'move', p: F.c, d: F.n, sq: 1 }); } });
  }
  // a smooth line through screen points
  const curve = (P, loop, sh = []) => { const n = P.length, at = i => loop ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))]; let s = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`; for (let i = 0; i < (loop ? n : n - 1); i++) { const b = at(i), c = at(i + 1), a = sh[i] ? b : at(i - 1), d = sh[(i + 1) % n] ? c : at(i + 2); s += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (d[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (d[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`; } return s; };
  const same = (a, b) => a && b && a.r === b.r && a.i === b.i && a.k === b.k, lit = h => on && h.r === on.r && (S.k !== 'secs' || h.i === on.i);
  function draw() {
    if (!S || !H.length) { if (sig) { A.svg.innerHTML = ''; sig = ''; } return; }
    const L = []; if (S.k === 'secs') { const e = { oval: 2, soft: 2.8, square: 5 }[S.f.p.round] || 2, pw = v => Math.sign(v) * Math.abs(v) ** (2 / e); S.N[0].forEach(([z, W, D, x = 0, y = 0], i) => L.push([curve(Array.from({ length: 24 }, (_, j) => V.toScreen(w([x + W / 2 * pw(Math.cos(j * Math.PI / 12)), y + D / 2 * pw(Math.sin(j * Math.PI / 12)), z]))), true), on?.i === i])); }
    else { S.N.forEach((P, r) => { const s0 = P.map((_, i) => S.k === 'outs' && S.R[r][i][3] === 's'), Q = half() ? [...P, ...P.filter(v => v[1] > 1e-6).reverse().map(v => [v[0], -v[1], v[2]])] : P, sh = half() ? [...s0, ...s0.filter((_, i) => P[i][1] > 1e-6).reverse()] : s0; L.push([curve(Q.map(q => V.toScreen(w(q))), closed(), sh), on?.r === r]); }); const n = S.N[0].length; if (S.N.length > 1 && S.N.every(r => r.length === n)) for (let i = 0; i < n; i++) L.push([curve(S.N.map(r => V.toScreen(w(r[i]))), false), false, 1]); }
    let s = L.map(([d, a, thin]) => `<path d="${d}" class="${a ? 'on' : ''}${thin ? ' thin' : ''}"/>`).join('');
    for (const h of H) { const q = V.toScreen(w(h.p)); h.s = q; const a = same(h, on), r = a ? 8 : lit(h) ? 6.5 : 4.5; s += h.sq ? `<rect x="${q[0] - r}" y="${q[1] - r}" width="${2 * r}" height="${2 * r}" transform="rotate(45 ${q[0]} ${q[1]})" class="${a ? 'on' : ''}"/>` : `<circle cx="${q[0]}" cy="${q[1]}" r="${r}" class="${a ? 'on' : ''}"/>`; }
    if (s !== sig) { sig = s; A.svg.innerHTML = s; }
  }
  // ---------- numbers and buttons for the chosen dot ----------
  function bar() {
    const b = A.bar; if (!S || !H.length) { b.classList.remove('show'); b.innerHTML = ''; return; } const h = on && H.find(q => same(q, on)); b.classList.add('show');
    if (!h) { b.innerHTML = '<span>Pull a dot to shape it. A diamond moves the whole section.</span>'; return; }
    const F = S.k === 'secs' ? [['Height', 0], ['Width', 1], ['Depth', 2]].map(([l, k]) => [l, k, S.R[0][h.i][k]]) : h.i < 0 ? [] : ['x', 'y', 'z'].map((l, k) => [l, k, S.R[h.r][h.i][k]]);
    b.innerHTML = F.map(([l, k, v]) => `<label>${l}<input data-sn="${k}" inputmode="decimal" value="${String(v).replace(/"/g, '')}"></label>`).join('') + (S.k === 'secs' ? '<button data-sa="sec">+ Section</button><button data-sa="delsec">Delete section</button>' : (h.i >= 0 ? (S.f.type === 'smooth' ? `<button data-sa="sharp" aria-pressed="${S.R[h.r][h.i][3] === 's'}">Sharp</button>` : '') + '<button data-sa="pt">+ Point</button><button data-sa="delpt">Delete point</button>' : '') + '<button data-sa="out">+ Outline</button><button data-sa="delout">Delete outline</button>');
  }
  const store = done => { S.f.p[S.k] = write(S.R); handles(); draw(); A.change(S.f, S.k, done); };
  A.bar.addEventListener('change', e => { const k = e.target.dataset.sn; if (k === undefined || !S || !on) return; const old = S.R[on.r][on.i][+k]; S.R[on.r][on.i][+k] = e.target.value.trim(); if (!num(S.R).flat(2).every(isFinite) || e.target.value.trim() === '') { S.R[on.r][on.i][+k] = old; e.target.value = old; A.toast('That is not a number'); return; } store(true); bar(); });
  A.bar.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
  A.bar.addEventListener('click', e => {
    const a = e.target.closest('[data-sa]')?.dataset.sa; if (!a || !S || !on) return; const { r, i } = on, R = S.R, N = S.N, mid = (p, q) => p.map((v, k) => { const s = A.step(); return String(+(Math.round((v + q[k]) / 2 / s) * s).toFixed(4)); });
    if (a === 'sec') { const L = N[0], j = i < L.length - 1 ? i : i - 1, full = q => [q[0], q[1], q[2], q[3] || 0, q[4] || 0]; const m = mid(full(L[j]), full(L[j + 1])); R[0].splice(j + 1, 0, +m[3] || +m[4] ? m : m.slice(0, 3)); on = { r: 0, i: j + 1, k: 'w' }; }
    else if (a === 'delsec') { if (R[0].length < 3) { A.toast('It needs at least 2 sections'); return; } R[0].splice(i, 1); on = null; }
    else if (a === 'sharp' && R[r][i][3] === 's') { /* the same line is taken off every outline, by its number */ const m = R[r].slice(0, i).filter(q => q[3] === 's').length; for (const q of R) { const j = q.map((v, z) => v[3] === 's' ? z : -1).filter(z => z >= 0)[m]; if (j != null) q[j] = q[j].slice(0, 3); } }
    else if (a === 'sharp') { if (R.some(q => q.length !== R[r].length)) { A.toast('Give every outline the same number of points first: the sharp line runs through all of them'); return; } for (const q of R) q[i] = [...q[i].slice(0, 3), 's']; }
    else if (a === 'pt') { const n = N[r].length, last = i === n - 1; if (last && (half() || !closed())) { R[r].splice(i, 0, mid(N[r][i - 1], N[r][i])); on = { r, i, k: 'p' }; } else { R[r].splice(i + 1, 0, mid(N[r][i], N[r][(i + 1) % n])); on = { r, i: i + 1, k: 'p' }; } }
    else if (a === 'delpt') { const n = R[r].length; if (n <= (closed() ? half() ? 3 : 4 : 2)) { A.toast('This one has no points to spare'); return; } if (half() && (i === 0 || i === n - 1)) { A.toast('The first and last points sit on the middle line and stay'); return; } R[r].splice(i, 1); on = null; }
    else if (a === 'out') { const j = r < R.length - 1 ? r : r - 1, n = Math.min(N[j].length, N[j + 1].length); if (N[j].length !== N[j + 1].length) { A.toast('Give this outline and the next the same number of points first'); return; } R.splice(j + 1, 0, Array.from({ length: n }, (_, k) => { const m = mid(N[j][k], N[j + 1][k]); return R[j][k][3] === 's' && R[j + 1][k][3] === 's' && S.k === 'outs' ? [...m, 's'] : m; })); on = { r: j + 1, i: closed() ? -1 : 0, k: closed() ? 'move' : 'p' }; }
    else if (a === 'delout') { if (R.length < 3) { A.toast('It needs at least 2 outlines'); return; } R.splice(r, 1); on = null; }
    store(true); bar();
  });
  // ---------- pulling ----------
  const near = e => { const b = host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, R = e.pointerType === 'mouse' ? 13 : 26; const v = V.camera.getWorldDirection(new THREE.Vector3()).toArray(); let m = null, d = R; for (const h of H) if (h.s && !(h.d && Math.abs(dot(dir(h.d), v)) > 0.94)) { /* one that would move straight at you is left alone */ const l = Math.hypot(h.s[0] - x, h.s[1] - y) - (lit(h) ? 4 : 0) - (h.sq ? 3 : 0); if (l < d) { d = l; m = h; } } return m; };
  const ray = (x, y) => { const b = dom.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((x - b.left) / b.width * 2 - 1, -(y - b.top) / b.height * 2 + 1), V.camera); return rc.ray; };
  const hitPlane = (x, y, n, p) => { const q = ray(x, y).intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(...n), new THREE.Vector3(...p)), new THREE.Vector3()); return q && q.toArray(); };
  host.addEventListener('pointerdown', e => {
    if (g || !S || !H.length || e.button || e.target !== dom || e.isPrimary === false) return; const h = near(e); if (!h) return; e.stopImmediatePropagation(); e.preventDefault(); V.controls.enabled = false; on = { r: h.r, i: h.i, k: h.k };
    const P = w(h.p), view = V.camera.getWorldDirection(new THREE.Vector3()).toArray(); let n = view, ax = h.d ? dir(h.d) : null; /* in the plane of its outline; seen edge-on, along the outline only */
    if (!ax) { const q = closed() ? facing(h.r).n : (v => { const l = [0, 1, 2].map(i => Math.abs(dot(v, dir([0, 1, 2].map(k => +(k === i)))))), m = l.indexOf(Math.max(...l)); return [0, 1, 2].map(k => +(k === m)); })(view), W = dir(q); if (Math.abs(dot(W, view)) > 0.2) n = W; else { ax = cross(view, W); const l = len(ax); ax = ax.map(v => v / l); } }
    g = { h, id: e.pointerId, P, n, ax, q0: hitPlane(e.clientX, e.clientY, n, P), N: JSON.parse(JSON.stringify(S.N)), x: e.clientX, y: e.clientY }; try { dom.setPointerCapture(e.pointerId); } catch (x) { } draw(); bar();
  }, true);
  addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) { if (!g && S && H.length && e.pointerType === 'mouse' && e.target === dom) dom.style.cursor = near(e) ? 'grab' : ''; return; }
    if (!g.go && Math.hypot(e.clientX - g.x, e.clientY - g.y) < (e.pointerType === 'mouse' ? 3 : 7)) return; g.go = true; const q = hitPlane(e.clientX, e.clientY, g.n, g.P); if (!q || !g.q0) return; let D = sub(q, g.q0); const { h, N } = g;
    if (g.ax) { const v = V.camera.getWorldDirection(new THREE.Vector3()).toArray(), f = 1 - dot(g.ax, v) ** 2; if (f < 0.06) return; const l = dot(D, g.ax) / f; D = g.ax.map(a => a * l); }
    const M = S.M, L = [0, 1, 2].map(k => (M[k] * D[0] + M[4 + k] * D[1] + M[8 + k] * D[2]) / S.u), min = A.step();
    if (S.k === 'secs') { const s = N[0][h.i], l = dot(L, h.d); if (h.k === 'z') { const a = h.i ? N[0][h.i - 1][0] + min : -Infinity, b = h.i < N[0].length - 1 ? N[0][h.i + 1][0] - min : Infinity; put(0, h.i, 0, Math.max(a, Math.min(b, s[0] + l))); } else { const k = h.k[0] === 'w' ? 1 : 2; put(0, h.i, k, Math.max(min, s[k] + 2 * l)); } }
    else if (h.i < 0) N[h.r].forEach((p, i) => p.forEach((v, k) => { if (Math.abs(L[k]) > 1e-9) put(h.r, i, k, v + L[k]); }));
    else { const p = N[h.r][h.i], mid = half() && (h.i === 0 || h.i === N[h.r].length - 1); [0, 1, 2].forEach(k => { if (Math.abs(L[k]) < 1e-9 || (k === 1 && mid)) return; put(h.r, h.i, k, k === 1 && half() ? Math.max(min, p[k] + L[k]) : p[k] + L[k]); }); }
    store(false);
  });
  const up = e => { if (!g || e.pointerId !== g.id) return; const go = g.go; g = null; V.controls.enabled = true; e.stopImmediatePropagation?.(); if (go) store(true); draw(); bar(); };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  return {
    // called whenever the chosen feature, its numbers or the view mode change
    sync() { if (g) return; const c = A.feature(), k = c && fieldOf(c.f); if (!k) { const had = S; S = null; H = []; on = null; draw(); if (had) { bar(); dom.style.cursor = ''; } return; } if (S?.f.id !== c.f.id || S.k !== k) on = null; S = { ...c, k, R: read(c.f.p[k] || '', k) }; handles(); if (on && !H.some(h => same(h, on))) on = null; draw(); if (!A.bar.contains(document.activeElement)) bar(); },
    draw, get dragging() { return !!g; }, get handles() { return H; }, get chosen() { return on; }
  };
}
