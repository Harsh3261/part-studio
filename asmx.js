// Assembly configurations and exploded views with steps.
import * as THREE from 'three';

const $ = s => document.querySelector(s), POS = ['x', 'y', 'z', 'rx', 'ry', 'rz'];
export function asmx(A) {
  const { esc, icon, toast } = A, asm = () => A.P.asm, nameOf = id => { const it = asm().items.find(i => i.id === id), p = it && A.itemName(it); return p || ''; };
  let cache = null, playing = null, amount = 0;

  // ---------- configurations: what is shown, left out, which size of each part, where it sits, and the mate distances ----------
  function store() {
    const a = asm(); if (!a.configs?.length) return; const c = a.configs[a.cfg || 0]; if (!c) { a.cfg = 0; return; }
    c.items = Object.fromEntries(a.items.map(i => [i.id, { ...(i.hide ? { h: 1 } : {}), ...(i.sup ? { s: 1 } : {}), ...(i.glass ? { g: i.glass } : {}), ...(i.cfg ? { c: i.cfg } : {}), T: POS.map(k => +i[k] || 0) }]));
    c.mates = Object.fromEntries((a.mates || []).map(m => [m.id, { off: m.off, ...(m.ang != null ? { ang: m.ang } : {}), ...(m.sup ? { s: 1 } : {}) }]));
  }
  const put = (i, q) => { if (!q) return i; for (const [k, v] of [['hide', q.h], ['sup', q.s], ['glass', q.g]]) if (v) i[k] = k === 'glass' && v !== 1 ? v : true; else delete i[k]; if (q.c) i.cfg = q.c; else delete i.cfg; if (q.T) POS.forEach((k, j) => { i[k] = q.T[j]; }); return i; };
  const wear = (m, q) => { if (q) { m.off = q.off; if (q.ang != null) m.ang = q.ang; if (q.s) m.sup = true; else delete m.sup; } return m; };
  async function show(n) {
    const a = asm(); if (!a.configs?.[n]) return; store(); a.cfg = n; const c = a.configs[n]; delete a.before; for (const i of a.items) put(i, c.items?.[i.id]); for (const m of a.mates || []) wear(m, c.mates?.[m.id]);
    amount = c.k || 0; await A.solveMates(); panel(); toast('Showing ' + c.name);
  }
  function add() { const a = asm(); if (!a.configs?.length) { a.configs = [{ name: 'Default' }]; a.cfg = 0; } store(); let n = a.configs.length + 1, nm; do nm = 'Configuration ' + n++; while (a.configs.some(c => c.name === nm)); a.configs.push({ ...JSON.parse(JSON.stringify(a.configs[a.cfg || 0])), name: nm }); a.cfg = a.configs.length - 1; A.commit(); panel(); toast(nm + ' added. What you hide, suppress or resize now belongs to it'); $('#asmX input[data-acn].on')?.select(); }
  // components as another configuration has them, without switching to it
  function itemsFor(name) { const a = A.main(), n = (a.configs || []).findIndex(c => c.name === name); if (n < 0 || n === (a.cfg || 0)) return { items: a.items, k: a.configs?.[a.cfg || 0]?.k ?? 0 }; const c = a.configs[n]; return { items: a.items.map(i => put({ ...i }, c.items?.[i.id])), k: c.k || 0, mates: JSON.parse(JSON.stringify(a.mates || [])).map(m => wear(m, c.mates?.[m.id])), pats: JSON.parse(JSON.stringify(a.pats || [])) }; }

  // ---------- exploded view ----------
  // list: [{it}], boxes: world boxes. Steps the person made, or a first set worked out from the mates: everything leaves along its own axis, clear of what is in front of it
  function autoSteps(list, boxes) { const p = asm().exa; return p && p.key === keyOf(list) ? p.steps : ruleSteps(list, boxes); }
  function ruleSteps(list, boxes) {
    if (list.length < 2) return []; const all = new THREE.Box3(); boxes.forEach(b => all.union(b)); const v = new THREE.Vector3(), vol = b => { b.getSize(v); return v.x * v.y * v.z; }, base = Math.max(0, list.findIndex(l => l.it.fixed)), b0 = list[base].it.fixed ? base : boxes.reduce((m, b, i) => vol(b) > vol(boxes[m]) ? i : m, 0), C = boxes[b0].getCenter(new THREE.Vector3()), gap = 0.06 * all.getSize(new THREE.Vector3()).length(), L = [];
    list.forEach(({ it }, i) => { if (i === b0) return; const src = it.pat ? asm().pats?.find(p => p.id === it.pat)?.src : it.id, ms = (asm().mates || []).filter(m => m.mov.item === src && ['axis', 'screw', 'lock'].includes(m.type) && Array.isArray(m.mov.n)), m = ms.find(m => m.type !== 'lock'), o = boxes[i].getCenter(new THREE.Vector3()).sub(C); let n;
      if (m) n = new THREE.Vector3(...m.mov.n).transformDirection(A.mat4(A.P.asm.items.find(q => q.id === src))); else { const f = ms[0] && list.findIndex(l => l.it.id === ms[0].fix.item); const mm = f >= 0 && (asm().mates || []).find(q => q.mov.item === ms[0].fix.item && q.type === 'axis' && Array.isArray(q.mov.n)); n = mm ? new THREE.Vector3(...mm.mov.n).transformDirection(A.mat4(list[f].it)) : new THREE.Vector3(...[0, 1, 2].map(k => k === [0, 1, 2].reduce((a, b) => Math.abs(o.getComponent(b)) > Math.abs(o.getComponent(a)) ? b : a) ? 1 : 0)); }
      const k = [0, 1, 2].reduce((a, b) => Math.abs(n.getComponent(b)) > Math.abs(n.getComponent(a)) ? b : a), s = Math.abs(o.getComponent(k)) < 0.02 * gap ? 1 : Math.sign(o.getComponent(k)); L.push({ i, k, s }); });
    const out = [], done = [{ i: b0, d: 0, k: -1 }], lo = q => q.s > 0 ? boxes[q.i].min.getComponent(q.k) : -boxes[q.i].max.getComponent(q.k), hi = (i, k, s) => s > 0 ? boxes[i].max.getComponent(k) : -boxes[i].min.getComponent(k), over = (i, j, k) => [0, 1, 2].every(c => c === k || (boxes[i].min.getComponent(c) < boxes[j].max.getComponent(c) - 1e-6 && boxes[j].min.getComponent(c) < boxes[i].max.getComponent(c) - 1e-6));
    /* what reaches out furthest leaves first and ends up furthest: a screw comes off before the cover it holds */ const top = q => Math.round(hi(q.i, q.k, q.s) * 1e3); for (const q of L.sort((a, b) => top(a) - top(b) || lo(a) - lo(b))) { let d = 0; for (const p of done) if ((p.k === -1 || (p.k === q.k && p.s === q.s)) && over(q.i, p.i, q.k)) d = Math.max(d, hi(p.i, q.k, q.s) + p.d + gap - lo(q)); d = Math.round(d || gap); done.push({ ...q, d }); const key = [q.k, q.s, d, list[q.i].it.part || list[q.i].it.sub].join(); let st = out.find(o => o.key === key); if (!st) out.push(st = { key, ids: [], d: [0, 1, 2].map(c => c === q.k ? q.s * d : 0) }); st.ids.push(list[q.i].it.id); }
    return out.sort((a, b) => Math.hypot(...b.d) - Math.hypot(...a.d)).map(({ ids, d }) => ({ ids, d }));
  }
  // the same from the order in which the parts really come free (apart.js): no part goes through another. It is worked out when somebody pulls the slider or presses Play, and kept with the project, so that a drawing looks the same tomorrow
  const keyOf = list => { let h = 5381; const s = JSON.stringify(list.map(({ it }) => [it.id, it.part || it.sub, it.cfg || '', ...POS.map(k => Math.round((+it[k] || 0) * 100) / 100)])); for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return list.length + '.' + h; };
  function orderSteps(R, list, boxes) {
    const at = new Map(list.map((l, i) => [l.it.id, i])), all = new THREE.Box3(); boxes.forEach(b => all.union(b)); const gap = 0.06 * all.getSize(new THREE.Vector3()).length(), side = (i, n, s) => ['x', 'y', 'z'].reduce((q, k, c) => q + n[c] * ((s > 0) === (n[c] > 0) ? boxes[i].max[k] : boxes[i].min[k]), 0), hi = (i, n) => side(i, n, 1), lo = (i, n) => side(i, n, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const across = n => { const k = [0, 1, 2].reduce((a, b) => Math.abs(n[b]) < Math.abs(n[a]) ? b : a), e = [0, 1, 2].map(i => i === k ? 1 : 0), u = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]], l = Math.hypot(...u), U = u.map(v => v / l); return [U, [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]]]; }, over = (i, j, n) => across(n).every(u => lo(i, u) < hi(j, u) - 1e-6 && lo(j, u) < hi(i, u) - 1e-6);
    const seen = new Set(), out = [], tops = ids => [...new Set(ids.map(A.topId))].map(i => at.get(i)).filter(i => i != null), what = i => list[i].it.part || list[i].it.sub;
    const run = (order, still) => {
      const L = []; for (const s of order) { const I = tops(s.ids).filter(i => !seen.has(i)); if (!I.length) continue; I.forEach(i => seen.add(i)); L.push({ I, n: s.dir, s }); }
      // the last one that leaves stays nearest; what left before it in the same direction ends up beyond it
      const put = still.map(i => ({ i, n: null, d: 0 })); for (let q = L.length - 1; q >= 0; q--) { const { I, n } = L[q]; let d = gap; for (const p of put) { const e = p.n && dot(p.n, n) > 0.999 ? p.d : 0; /* it comes clear of all that still stands there when it leaves, also of what goes another way later */ for (const i of I) if (over(i, p.i, n) && hi(p.i, n) + e > lo(i, n)) d = Math.max(d, hi(p.i, n) + e + gap - lo(i, n)); } L[q].d = d = Math.round(d); for (const i of I) put.push({ i, n, d }); }
      L.forEach(({ I, n, d, s }, q) => {
        if (s.how === 'corner' && s.by > 0) { out.push({ ids: I.map(i => list[i].it.id), d: n.map(v => +(v * s.by).toFixed(3)) }); let m = s.then2, e = gap; for (const i of I) for (let j = 0; j < list.length; j++) if (!I.includes(j) && !seen.has(j)) e = Math.max(e, hi(j, m) + gap - lo(i, m)); out.push({ ids: I.map(i => list[i].it.id), d: m.map(v => +(v * Math.round(e)).toFixed(3)) }); return; }
        const same = out.find(o => o.n && dot(o.n, n) > 0.999 && o.dd === d && o.what === what(I[0]) && I.length === 1 && !s.then && L.slice(o.q + 1, q).every(p => p.I.every(j => !over(I[0], j, n) || hi(j, n) <= lo(I[0], n)))); if (same) { same.ids.push(list[I[0]].it.id); return; }
        out.push({ ids: I.map(i => list[i].it.id), d: n.map(v => +(v * d).toFixed(3)), n, n0: n, dd: d, q, what: what(I[0]) }); if (Array.isArray(s.then) && s.then.length && s.then[0].ids) { const own = new Set(s.then.flatMap(t => tops(t.ids))), was = out.length; for (const i of own) seen.delete(i); run(s.then, I.filter(i => !own.has(i))); for (let k = was; k < out.length; k++) out[k].n = null; }
      });
    };
    const out0 = new Set((R.order || []).flatMap(s => tops(s.ids))), still = list.map((_, i) => i).filter(i => !out0.has(i)); run(R.order || [], still);
    // the boxes make a slanted way look longer than it is: equal parts round a middle, such as the cylinders of a radial engine, all go as far as the one that stands straight
    const straight = n => n.some(v => Math.abs(v) > 0.999); for (const o of out) if (o.n0 && !straight(o.n0)) { const L = out.filter(w => w.n0 && w.what === o.what && straight(w.n0)); if (L.length) { const d = Math.min(o.dd, ...L.map(w => w.dd)); o.d = o.n0.map(v => +(v * d).toFixed(3)); } }
    // what the check could not free goes the plain way, after all others
    const stuck = new Set((R.stuck || []).flatMap(s => tops(s.ids || []))); if (stuck.size) for (const s of ruleSteps(list, boxes)) { const ids = s.ids.filter(id => stuck.has(at.get(id))); if (ids.length) out.push({ ids, d: s.d }); }
    return out.map(({ ids, d }) => ({ ids, d }));
  }
  let job = null, none = ''; // none: where nothing was found in the time there is. It is not tried again
  // works the ways out if that has not been done for what stands there now. Never fails: without an answer the plain rule stays
  async function plan(L0, B0) { // L0, B0: what a sheet shows, when nothing of it has been on the screen yet
    if (!L0 && !cache || steps() || !A.apart) return; const [list, boxes] = groups(L0 ? { list: L0, boxes: B0 } : cache), key = keyOf(list); if (list.length < 3 || list.length > 150 || asm().exa?.key === key || none === key) return; if (job?.key === key) return job.p;
    const a = asm(), say = setTimeout(() => { was = A.busy?.(true); }, 400); let was = ''; job = { key }; job.p = (async () => { try { const R = await A.apart(list.length > 60 ? 9000 : 5000); if (asm() !== a || steps()) return; if (!R?.order?.length || R.late) { none = key; return; } const S = orderSteps(R, list, boxes); if (!S.length || S.length > 120) return; a.exa = { key, steps: S }; if (amount > 0) slide(amount); } catch (e) { console.warn('explode', e); } finally { clearTimeout(say); A.busy?.(false, was); job = null; } })(); return job.p;
  }
  // steps run one after another; one marked w moves together with the step before it
  const groups = (c = cache) => { const G = new Map(); c.list.forEach(({ it }, i) => { const id = it.top || it.id, g = G.get(id); if (g) g.box.union(c.boxes[i]); else G.set(id, { it: it.top ? asm().items.find(q => q.id === id) || it : it, box: c.boxes[i].clone() }); }); const L = [...G.values()]; return [L.map(g => ({ it: g.it })), L.map(g => g.box)]; };
  const phases = S => { let n = -1; return { at: S.map((s, i) => (!i || !s.w ? ++n : n)), n: n + 1 }; };
  const steps = () => asm().ex || null, ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  // how every component has moved after a part k of all steps, as a matrix over its place. Parts of a subassembly move together with it
  function moves(list, boxes, k) { if (!list.some(l => l.it.top)) return moves1(list, boxes, k); const G = new Map(); list.forEach(({ it }, i) => { const id = it.top || it.id, g = G.get(id); if (g) g.box.union(boxes[i]); else G.set(id, { it: it.top ? asm().items.find(q => q.id === id) || it : it, box: boxes[i].clone(), n: G.size }); }); const L = [...G.values()], o = moves1(L.map(g => ({ it: g.it })), L.map(g => g.box), k); return list.map(({ it }) => o[G.get(it.top || it.id).n]); }
  // a step: d, the way it goes; a, how far it turns (°), round v through its own middle, or round an axis of a component: on { item, v, p } in the axes of that one. each: every component round its own middle
  function moves1(list, boxes, k) {
    const M = list.map(() => new THREE.Matrix4()); if (!(k > 0)) return M; const S = steps() || autoSteps(list, boxes), F = phases(S), src = it => it.pat && asm().pats?.find(p => p.id === it.pat)?.src, own = new Set(S.flatMap(s => s.ids)), key = list.map(({ it }) => own.has(it.id) ? it.id : src(it)), V3 = q => new THREE.Vector3(...q), mid = I => { const b = new THREE.Box3(); I.forEach(i => b.union(boxes[i])); return b.getCenter(new THREE.Vector3()); };
    S.forEach((s, j) => { const t = ease(k * F.n - F.at[j]); if (!(t > 0)) return; const I = list.map((_, i) => i).filter(i => s.ids.includes(key[i])); if (!I.length) return; const go = new THREE.Matrix4().makeTranslation(...s.d.map(v => t * v)), h = s.a && s.on ? list.findIndex(l => l.it.id === s.on.item) : -1, turn = (p, v) => { const c = p.toArray(); return new THREE.Matrix4().makeTranslation(...c).multiply(new THREE.Matrix4().makeRotationAxis(v.normalize(), t * s.a * Math.PI / 180)).multiply(new THREE.Matrix4().makeTranslation(...c.map(v => -v))); };
      let T = null; if (s.a && h >= 0) { const m = A.mat4(list[h].it).premultiply(M[h]); T = turn(V3(s.on.p).applyMatrix4(m), V3(s.on.v).transformDirection(m)); } else if (s.a && !s.each) T = turn(mid(I).applyMatrix4(M[I[0]]), V3(s.v || [0, 0, 1]));
      I.forEach(i => { const Q = s.a ? T || turn(mid([i]).applyMatrix4(M[i]), V3(s.v || [0, 0, 1])) : null; if (Q) M[i].premultiply(Q); M[i].premultiply(go); }); });
    return M;
  }
  // move what is on screen without building anything again
  function slide(k) { amount = k; const c = cache; if (!c || !A.V) return; const o = moves(c.list, c.boxes, k); A.V.content.children.forEach(g => { const i = c.at.get(g.userData.id); if (i == null) return; g.matrix.copy(A.matS(c.list[i].it)).premultiply(o[i]); g.updateMatrixWorld(true); }); trails(); A.slid?.(); A.V.render(); }
  function drawn(list, boxes) { cache = { list, boxes, at: new Map(list.map((l, i) => [l.it.id, i])) }; return moves(list, boxes, amount); }
  // thin lines from where a component belongs to where it stands now, by way of its steps
  function trails() {
    if (!A.V?.trail) return; if (!cache || !(amount > 0) || asm().exl === false) { A.V.trail(null); return; } const [list, boxes] = groups(), S = steps() || autoSteps(list, boxes), F = phases(S), n = 24, L = [], mid = boxes.map(b => b.getCenter(new THREE.Vector3())), was = mid.map(p => p.toArray()), all = amount * F.n, on = v => { const M = moves1(list, boxes, v / F.n); mid.forEach((c, i) => { const q = c.clone().applyMatrix4(M[i]).toArray(); if (Math.hypot(...q.map((v, k) => v - was[i][k])) < 1e-6) return; L.push(...was[i], ...q); was[i] = q; }); };
    for (let p = 0; p < F.n && p < all; p++) { const curved = F.at.some((q, j) => q === p && S[j].a), to = Math.min(1, all - p); if (curved) for (let j = 1; j <= n; j++) on(p + to * j / n); else on(p + to); } /* a turn leaves along an arc */ A.V.trail(L);
  }
  // the middle of some components, as they stand on the screen
  function spot(ids) { const c = cache; if (!c) return null; const S = new Set(ids), o = moves(c.list, c.boxes, amount), b = new THREE.Box3(), v = new THREE.Vector3(); c.list.forEach(({ it }, i) => { if (S.has(it.top || it.id)) b.union(c.boxes[i].clone().applyMatrix4(o[i])); }); return b.isEmpty() ? null : b.getCenter(v).toArray(); }
  const auto = () => cache ? autoSteps(...groups()) : [];
  let home = null; // the view before it was pulled apart
  async function play() { if (playing) { playing.stop = true; return; } const run = playing = {}; if (amount < 0.5) await plan(); /* back together needs nothing worked out */ if (run.stop) { playing = null; panel(); return; } const S = steps() || (cache && autoSteps(...groups())) || [], from = amount, to = amount > 0.5 ? 0 : 1, T = Math.min(14000, 800 * Math.max(2, phases(S).n)) * Math.abs(to - from), t0 = performance.now(), b = $('#exPlay'); if (b) b.textContent = 'Stop'; const st = () => { const u = Math.min(1, (performance.now() - t0) / T), sl = $('#explode'); slide(from + (to - from) * u); if (sl) sl.value = amount * 100; if (u >= 1 || run.stop || A.mode !== 'asm') { playing = null; keep(); if (to && A.V) { A.V.view('fit'); if (home) home.far = A.V.state(); } else if (A.V && u >= 1 && home && A.mode === 'asm') { /* together again: the view from before, or the whole of it if somebody looked round in the meantime */ const s = A.V.state(), f = home.far, still = f && s.p.distanceTo(f.p) < 1e-6 && s.t.distanceTo(f.t) < 1e-6 && s.z === f.z && s.h === f.h; if (still) { A.V.keep(); A.V.back(home); } else A.V.view('fit'); home = null; } A.after?.(); return; } requestAnimationFrame(st); }; if (to && A.V) { home = from > 0 ? home : A.V.state(); fitAll(); } st(); }
  function fitAll() { const k = amount; slide(1); A.V.view('fit'); slide(k); }
  function keep() { const a = asm(); if (a.configs?.length) a.configs[a.cfg || 0].k = amount; A.commit(); panel(); }

  // ---------- panel ----------
  function panel() {
    const box = $('#asmX'); if (!box) return; const a = asm(), C = a.configs?.length ? a.configs : null, S = steps(), u = A.UF();
    box.innerHTML = `<h2 style="margin-top:12px">Assembly configurations</h2>${C ? `<ul class="pairs acl">${C.map((c, i) => { const q = Object.values(i === (a.cfg || 0) ? Object.fromEntries(a.items.map(t => [t.id, { h: t.hide, s: t.sup }])) : c.items || {}), h = q.filter(v => v.h).length, s = q.filter(v => v.s).length; return `<li style="display:flex;gap:6px;align-items:center"><button class="ib" data-acs="${i}" aria-label="Show ${esc(c.name)}" title="Show it">${i === (a.cfg || 0) ? '✓' : icon('eye', '')}</button><input data-acn="${i}" class="${i === (a.cfg || 0) ? 'on' : ''}" value="${esc(c.name)}" aria-label="Name" style="flex:1;min-width:0"><span class="note">${[h ? h + ' hidden' : '', s ? s + ' left out' : '', c.k > 0 ? 'exploded' : ''].filter(Boolean).join(', ')}</span><button class="ib" data-acd="${i}" aria-label="Delete ${esc(c.name)}" ${C.length < 2 ? 'disabled' : ''}>✕</button></li>`; }).join('')}</ul>` : ''}
    <button class="btn" data-acadd>Add configuration</button><p class="note">Each one remembers which components are hidden or suppressed, the size of each part, mate distances and whether it is exploded.</p>
    <h2 style="margin-top:12px">Exploded view</h2><div class="f"><label for="explode">Explode</label><input type="range" id="explode" min="0" max="100" value="${amount * 100}"></div>
    <div class="acts"><button class="btn" id="exPlay">${amount > 0.5 ? 'Play: put together' : 'Play: take apart'}</button><button class="btn" data-expull>Pull apart by hand…</button></div>
    <p class="note">${S?.length ? `${S.length} step${S.length > 1 ? 's' : ''} of your own: ${esc(S.slice(0, 4).map((s, i) => s.n || [...new Set(s.ids.map(nameOf))].filter(Boolean).slice(0, 2).join(', ') || 'Step ' + (i + 1)).join(' → '))}${S.length > 4 ? ' …' : ''}` : 'Every component leaves the way it can come out. Pull them apart by hand to choose the order, the way and the distance.'}</p>`;
  }
  // a configuration goes. The sheets that show it are named first, and show its neighbour afterwards
  async function drop(i, sure) {
    const a = asm(), n = a.configs[i]?.name, main = a === A.main(), to = i ? i - 1 : 1, next = a.configs[to]?.name, S = main ? A.shown('asm|' + n) : []; if (!next) return;
    if (S.length && !sure) { A.modal(`Delete ${esc(n)}?`, `<p>${esc(n)} is on sheet${S.length > 1 ? 's' : ''} ${S.join(', ')}. ${esc(next)} takes its place there.</p><button class="btn pri" data-ac>Delete it</button> <button class="btn" data-close>Keep it</button>`, (e, close) => { if (e.target.closest('[data-ac]')) { close(); drop(i, true); } }); return; }
    const cur = a.cfg || 0; if (i === cur) await show(to); a.configs.splice(i, 1); const k = i === cur ? to : cur; a.cfg = k > i ? k - 1 : k; if (main) { A.renamed('asm|' + n, 'asm|' + next); if (a.configs.length < 2) A.renamed('asm|' + next, 'asm'); } A.commit(); panel(); toast('Deleted ' + n);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('#asmX button'); if (!b) return; const a = asm(), d = b.dataset, S = a.ex || [];
    if (b.id === 'exPlay') { play(); return; } if ('acadd' in d) { add(); return; } if (d.acs) { show(+d.acs); return; }
    if (d.acd) { drop(+d.acd); return; }
    if ('expull' in d) A.pull();
  });
  document.addEventListener('input', e => { if (e.target.id === 'explode') { slide(e.target.value / 100); plan(); } });
  document.addEventListener('change', e => { const t = e.target, d = t.dataset, a = asm(); if (t.id === 'explode') { keep(); return; } if (!t.closest?.('#asmX')) return;
    if (d.acn) { const n = t.value.trim(), i = +d.acn; if (n && !a.configs.some((c, k) => k !== i && c.name === n)) { const was = a.configs[i].name; a.configs[i].name = n; if (a === A.main()) A.renamed('asm|' + was, 'asm|' + n); } A.commit(); panel(); return; }
  });
  return { store, show, add, itemsFor, moves, get steps() { return steps(); }, drawn, slide, panel, trails, spot, auto, plan, keep, play, get amount() { return amount; }, get playing() { return !!playing; }, set amount(v) { amount = v; }, reset() { cache = null; amount = asm().configs?.[asm().cfg || 0]?.k || 0; }, flat() { if (amount) { amount = 0; const s = $('#explode'); if (s) s.value = 0; } } };
}
