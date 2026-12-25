// Assembly configurations and exploded views with steps.
import * as THREE from 'three';

const $ = s => document.querySelector(s), POS = ['x', 'y', 'z', 'rx', 'ry', 'rz'], AX = { '+X': [1, 0, 0], '-X': [-1, 0, 0], '+Y': [0, 1, 0], '-Y': [0, -1, 0], '+Z': [0, 0, 1], '-Z': [0, 0, -1] };
export function asmx(A) {
  const { esc, icon, toast } = A, asm = () => A.P.asm, nameOf = id => { const it = asm().items.find(i => i.id === id), p = it && A.itemName(it); return p || ''; };
  let pick = -1, cache = null, playing = null, amount = 0;

  // ---------- configurations: what is shown, left out, which size of each part, where it sits, and the mate distances ----------
  function store() {
    const a = asm(); if (!a.configs?.length) return; const c = a.configs[a.cfg || 0]; if (!c) { a.cfg = 0; return; }
    c.items = Object.fromEntries(a.items.map(i => [i.id, { ...(i.hide ? { h: 1 } : {}), ...(i.sup ? { s: 1 } : {}), ...(i.glass ? { g: 1 } : {}), ...(i.cfg ? { c: i.cfg } : {}), T: POS.map(k => +i[k] || 0) }]));
    c.mates = Object.fromEntries((a.mates || []).map(m => [m.id, { off: m.off, ...(m.ang != null ? { ang: m.ang } : {}), ...(m.sup ? { s: 1 } : {}) }]));
  }
  const put = (i, q) => { if (!q) return i; for (const [k, v] of [['hide', q.h], ['sup', q.s], ['glass', q.g]]) if (v) i[k] = true; else delete i[k]; if (q.c) i.cfg = q.c; else delete i.cfg; if (q.T) POS.forEach((k, j) => { i[k] = q.T[j]; }); return i; };
  async function show(n) {
    const a = asm(); if (!a.configs?.[n]) return; store(); a.cfg = n; const c = a.configs[n]; delete a.before; for (const i of a.items) put(i, c.items?.[i.id]); for (const m of a.mates || []) { const q = c.mates?.[m.id]; if (q) { m.off = q.off; if (q.ang != null) m.ang = q.ang; if (q.s) m.sup = true; else delete m.sup; } }
    amount = c.k || 0; await A.solveMates(); panel(); toast('Showing ' + c.name);
  }
  function add() { const a = asm(); if (!a.configs?.length) { a.configs = [{ name: 'Default' }]; a.cfg = 0; } store(); let n = a.configs.length + 1, nm; do nm = 'Configuration ' + n++; while (a.configs.some(c => c.name === nm)); a.configs.push({ ...JSON.parse(JSON.stringify(a.configs[a.cfg || 0])), name: nm }); a.cfg = a.configs.length - 1; A.commit(); panel(); toast(nm + ' added. What you hide, suppress or resize now belongs to it'); $('#asmX input[data-acn].on')?.select(); }
  // components as another configuration has them, without switching to it
  function itemsFor(name) { const a = A.main(), n = (a.configs || []).findIndex(c => c.name === name); if (n < 0 || n === (a.cfg || 0)) return { items: a.items, k: a.configs?.[a.cfg || 0]?.k ?? 0 }; const c = a.configs[n]; return { items: a.items.map(i => put({ ...i }, c.items?.[i.id])), k: c.k || 0 }; }

  // ---------- exploded view ----------
  // list: [{it}], boxes: world boxes. Steps the person made, or a first set worked out from the mates: everything leaves along its own axis, clear of what is in front of it
  function autoSteps(list, boxes) {
    if (list.length < 2) return []; const all = new THREE.Box3(); boxes.forEach(b => all.union(b)); const v = new THREE.Vector3(), vol = b => { b.getSize(v); return v.x * v.y * v.z; }, base = Math.max(0, list.findIndex(l => l.it.fixed)), b0 = list[base].it.fixed ? base : boxes.reduce((m, b, i) => vol(b) > vol(boxes[m]) ? i : m, 0), C = boxes[b0].getCenter(new THREE.Vector3()), gap = 0.06 * all.getSize(new THREE.Vector3()).length(), L = [];
    list.forEach(({ it }, i) => { if (i === b0) return; const src = it.pat ? asm().pats?.find(p => p.id === it.pat)?.src : it.id, ms = (asm().mates || []).filter(m => m.mov.item === src && ['axis', 'screw', 'lock'].includes(m.type)), m = ms.find(m => m.type !== 'lock'), o = boxes[i].getCenter(new THREE.Vector3()).sub(C); let n;
      if (m) n = new THREE.Vector3(...m.mov.n).transformDirection(A.mat4(A.P.asm.items.find(q => q.id === src))); else { const f = ms[0] && list.findIndex(l => l.it.id === ms[0].fix.item); const mm = f >= 0 && (asm().mates || []).find(q => q.mov.item === ms[0].fix.item && q.type === 'axis'); n = mm ? new THREE.Vector3(...mm.mov.n).transformDirection(A.mat4(list[f].it)) : new THREE.Vector3(...[0, 1, 2].map(k => k === [0, 1, 2].reduce((a, b) => Math.abs(o.getComponent(b)) > Math.abs(o.getComponent(a)) ? b : a) ? 1 : 0)); }
      const k = [0, 1, 2].reduce((a, b) => Math.abs(n.getComponent(b)) > Math.abs(n.getComponent(a)) ? b : a), s = Math.abs(o.getComponent(k)) < 0.02 * gap ? 1 : Math.sign(o.getComponent(k)); L.push({ i, k, s }); });
    const out = [], done = [{ i: b0, d: 0, k: -1 }], lo = q => q.s > 0 ? boxes[q.i].min.getComponent(q.k) : -boxes[q.i].max.getComponent(q.k), hi = (i, k, s) => s > 0 ? boxes[i].max.getComponent(k) : -boxes[i].min.getComponent(k), over = (i, j, k) => [0, 1, 2].every(c => c === k || (boxes[i].min.getComponent(c) < boxes[j].max.getComponent(c) - 1e-6 && boxes[j].min.getComponent(c) < boxes[i].max.getComponent(c) - 1e-6));
    for (const q of L.sort((a, b) => lo(a) - lo(b))) { let d = 0; for (const p of done) if ((p.k === -1 || (p.k === q.k && p.s === q.s)) && over(q.i, p.i, q.k)) d = Math.max(d, hi(p.i, q.k, q.s) + p.d + gap - lo(q)); d = Math.round(d || gap); done.push({ ...q, d }); const key = [q.k, q.s, d, list[q.i].it.part || list[q.i].it.sub].join(); let st = out.find(o => o.key === key); if (!st) out.push(st = { key, ids: [], d: [0, 1, 2].map(c => c === q.k ? q.s * d : 0) }); st.ids.push(list[q.i].it.id); }
    return out.sort((a, b) => Math.hypot(...b.d) - Math.hypot(...a.d)).map(({ ids, d }) => ({ ids, d }));
  }
  // steps run one after another; one marked w moves together with the step before it
  const groups = () => { const G = new Map(); cache.list.forEach(({ it }, i) => { const id = it.top || it.id, g = G.get(id); if (g) g.box.union(cache.boxes[i]); else G.set(id, { it: it.top ? asm().items.find(q => q.id === id) || it : it, box: cache.boxes[i].clone() }); }); const L = [...G.values()]; return [L.map(g => ({ it: g.it })), L.map(g => g.box)]; };
  const phases = S => { let n = -1; return { at: S.map((s, i) => (!i || !s.w ? ++n : n)), n: n + 1 }; };
  const steps = () => asm().ex?.length ? asm().ex : null, ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  // parts of a subassembly leave together with it
  function offsets(list, boxes, k) { if (!list.some(l => l.it.top)) return offsets1(list, boxes, k); const G = new Map(); list.forEach(({ it }, i) => { const id = it.top || it.id, g = G.get(id); if (g) g.box.union(boxes[i]); else G.set(id, { it: it.top ? asm().items.find(q => q.id === id) || it : it, box: boxes[i].clone(), n: G.size }); }); const L = [...G.values()], o = offsets1(L.map(g => ({ it: g.it })), L.map(g => g.box), k); return list.map(({ it }) => o[G.get(it.top || it.id).n]); }
  function offsets1(list, boxes, k) { const S = steps() || autoSteps(list, boxes), F = phases(S), n = F.n, m = new Map(); if (k > 0 && n) S.forEach((s, j) => { const t = ease(k * n - F.at[j]); if (t > 0) for (const id of s.ids) { const o = m.get(id) || [0, 0, 0]; m.set(id, o.map((v, c) => v + t * s.d[c])); } }); const src = it => it.pat && asm().pats?.find(p => p.id === it.pat)?.src; return list.map(({ it }) => m.get(it.id) || m.get(src(it)) || [0, 0, 0]); }
  // move what is on screen without building anything again
  function slide(k) { amount = k; const c = cache; if (!c || !A.V) return; const o = offsets(c.list, c.boxes, k); A.V.content.children.forEach(g => { const i = c.at.get(g.userData.id); if (i == null) return; g.matrix.copy(A.mat4(c.list[i].it)).premultiply(new THREE.Matrix4().makeTranslation(...o[i])); g.updateMatrixWorld(true); }); A.V.render(); }
  function drawn(list, boxes) { cache = { list, boxes, at: new Map(list.map((l, i) => [l.it.id, i])) }; return offsets(list, boxes, amount); }
  function play() { if (playing) { playing.stop = true; return; } const run = playing = {}, S = steps() || (cache && autoSteps(...groups())) || [], from = amount, to = amount > 0.5 ? 0 : 1, T = Math.min(14000, 800 * Math.max(2, phases(S).n)) * Math.abs(to - from), t0 = performance.now(), b = $('#exPlay'); if (b) b.textContent = 'Stop'; const st = () => { const u = Math.min(1, (performance.now() - t0) / T), sl = $('#explode'); slide(from + (to - from) * u); if (sl) sl.value = amount * 100; if (u >= 1 || run.stop || A.mode !== 'asm') { playing = null; keep(); if (to && A.V) A.V.view('fit'); return; } requestAnimationFrame(st); }; if (to && A.V) fitAll(); st(); }
  function fitAll() { const k = amount; slide(1); A.V.view('fit'); slide(k); }
  function keep() { const a = asm(); if (a.configs?.length) a.configs[a.cfg || 0].k = amount; A.commit(); panel(); }

  // ---------- panel ----------
  const dirOf = d => { const k = [0, 1, 2].reduce((a, b) => Math.abs(d[b]) > Math.abs(d[a]) ? b : a); return (d[k] < 0 ? '-' : '+') + 'XYZ'[k]; }, one = d => d.filter(v => Math.abs(v) > 1e-9).length <= 1;
  function panel() {
    const box = $('#asmX'); if (!box) return; const a = asm(), C = a.configs?.length ? a.configs : null, S = steps(), u = A.UF();
    box.innerHTML = `<h2 style="margin-top:12px">Assembly configurations</h2>${C ? `<ul class="pairs acl">${C.map((c, i) => { const q = Object.values(i === (a.cfg || 0) ? Object.fromEntries(a.items.map(t => [t.id, { h: t.hide, s: t.sup }])) : c.items || {}), h = q.filter(v => v.h).length, s = q.filter(v => v.s).length; return `<li style="display:flex;gap:6px;align-items:center"><button class="ib" data-acs="${i}" aria-label="Show ${esc(c.name)}" title="Show it">${i === (a.cfg || 0) ? '✓' : icon('eye', '')}</button><input data-acn="${i}" class="${i === (a.cfg || 0) ? 'on' : ''}" value="${esc(c.name)}" aria-label="Name" style="flex:1;min-width:0"><span class="note">${[h ? h + ' hidden' : '', s ? s + ' left out' : '', c.k > 0 ? 'exploded' : ''].filter(Boolean).join(', ')}</span><button class="ib" data-acd="${i}" aria-label="Delete ${esc(c.name)}" ${C.length < 2 ? 'disabled' : ''}>✕</button></li>`; }).join('')}</ul>` : ''}
    <button class="btn" data-acadd>Add configuration</button><p class="note">Each one remembers which components are hidden or suppressed, the size of each part, mate distances and whether it is exploded.</p>
    <h2 style="margin-top:12px">Exploded view</h2><div class="f"><label for="explode">Explode</label><input type="range" id="explode" min="0" max="100" value="${amount * 100}"></div>
    <div class="acts"><button class="btn" id="exPlay">${amount > 0.5 ? 'Play: put together' : 'Play: take apart'}</button><button class="btn" data-exnew>${S ? '+ Step' : 'Set the steps myself'}</button>${S ? '<button class="btn" data-exauto>Automatic again</button>' : ''}</div>
    ${S ? `<ol class="pairs exs">${S.map((s, i) => `<li class="${pick === i ? 'on' : ''}"><div style="display:flex;gap:5px;align-items:center"><select data-exa="${i}" aria-label="Direction">${Object.keys(AX).map(k => `<option ${one(s.d) && dirOf(s.d) === k ? 'selected' : ''}>${k}</option>`).join('')}${one(s.d) ? '' : '<option selected>mixed</option>'}</select><input data-exd="${i}" inputmode="decimal" value="${+(Math.hypot(...s.d) / u).toFixed(2)}" aria-label="Distance (${A.UL()})"><button class="btn ${pick === i ? 'on' : ''}" data-exp="${i}">${pick === i ? 'Done' : 'Parts'}</button><button class="ib" data-exu="${i}" aria-label="Earlier" ${i ? '' : 'disabled'}>↑</button><button class="ib" data-exx="${i}" aria-label="Delete step">✕</button></div>${i ? `<label class="note" style="display:inline-flex;gap:5px;align-items:center;float:right"><input type="checkbox" data-exw="${i}" ${s.w ? 'checked' : ''}> With the one before</label>` : ''}<span class="note">${s.ids.length ? esc([...new Set(s.ids.map(nameOf))].filter(Boolean).join(', ')) : 'Press Parts, then tap components'}</span></li>`).join('')}</ol>` : '<p class="note">Every component leaves along its own axis. Set the steps yourself to choose the order, direction and distance.</p>'}`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('#asmX button'); if (!b) return; const a = asm(), d = b.dataset, S = a.ex || [];
    if (b.id === 'exPlay') { play(); return; } if ('acadd' in d) { add(); return; } if (d.acs) { show(+d.acs); return; }
    if (d.acd) { const i = +d.acd, n = a.configs[i].name, cur = a.cfg || 0; if (i === cur) { const to = i ? i - 1 : 1; show(to).then(() => { a.configs.splice(i, 1); a.cfg = to > i ? to - 1 : to; A.commit(); panel(); toast('Deleted ' + n); }); return; } a.configs.splice(i, 1); a.cfg = cur > i ? cur - 1 : cur; A.commit(); panel(); toast('Deleted ' + n); return; }
    if ('exnew' in d) { if (!a.ex?.length) a.ex = cache ? autoSteps(...groups()) : []; else { a.ex.push({ ids: [], d: [0, 0, 50 * A.UF() / (A.UF() > 1 ? 25.4 : 1)] }); pick = a.ex.length - 1; toast('Tap the components that move in this step'); } A.commit(); panel(); slide(amount); return; }
    if ('exauto' in d) { delete a.ex; pick = -1; A.commit(); panel(); slide(amount); return; }
    if (d.exp) { pick = pick === +d.exp ? -1 : +d.exp; if (pick >= 0) toast('Tap components to add or remove them'); panel(); return; }
    if (d.exx) { S.splice(+d.exx, 1); pick = -1; if (!S.length) delete a.ex; } if (d.exu) { const i = +d.exu; [S[i - 1], S[i]] = [S[i], S[i - 1]]; pick = -1; } A.commit(); panel(); slide(amount);
  });
  document.addEventListener('input', e => { if (e.target.id === 'explode') slide(e.target.value / 100); });
  document.addEventListener('change', e => { const t = e.target, d = t.dataset, a = asm(); if (t.id === 'explode') { keep(); return; } if (!t.closest?.('#asmX')) return;
    if (d.acn) { const n = t.value.trim(), i = +d.acn; if (n && !a.configs.some((c, k) => k !== i && c.name === n)) { const was = a.configs[i].name; a.configs[i].name = n; A.renamed('asm|' + was, 'asm|' + n); } A.commit(); panel(); return; }
    if (d.exw) { const s = a.ex[+d.exw]; if (t.checked) s.w = 1; else delete s.w; A.commit(); panel(); slide(amount); return; }
    const i = +(d.exa ?? d.exd), s = a.ex?.[i]; if (!s) return; const v = A.lenOf($(`#asmX [data-exd="${i}"]`).value), ax = AX[$(`#asmX [data-exa="${i}"]`).value]; if (v > 0) { const l = Math.hypot(...s.d) || 1; s.d = ax ? ax.map(q => q * v) : s.d.map(q => q / l * v); } A.commit(); panel(); slide(amount); });
  // a component tapped while a step is open goes in or out of that step
  function tapped(id) { const s = asm().ex?.[pick]; if (!s || pick < 0) return false; const it = asm().items.find(i => i.id === id), all = it?.pat || asm().pats?.some(p => p.src === id) ? asm().items.filter(i => i.id === (it.pat ? asm().pats.find(p => p.id === it.pat)?.src : id) || (i.pat && i.pat === (it.pat || asm().pats.find(p => p.src === id)?.id))).map(i => i.id) : [id]; if (s.ids.includes(id)) s.ids = s.ids.filter(q => !all.includes(q)); else s.ids.push(...all.filter(q => !s.ids.includes(q))); A.commit(); panel(); slide(amount); return true; }
  return { store, show, add, itemsFor, offsets, drawn, slide, panel, tapped, play, get amount() { return amount; }, get playing() { return !!playing; }, set amount(v) { amount = v; }, reset() { pick = -1; cache = null; amount = asm().configs?.[asm().cfg || 0]?.k || 0; }, flat() { if (amount) { amount = 0; const s = $('#explode'); if (s) s.value = 0; } } };
}
