// The exploded view made by hand: choose a component, or several, and pull an arrow. Every pull is a step that can be named, changed and taken away again.
import * as THREE from 'three';
import { cardHead } from './folds.js';
const COL = ['#d8453f', '#2f9e55', '#3b7fd4'], NAME = ['X', 'Y', 'Z'], E3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], DIR = ['+X', '-X', '+Y', '-Y', '+Z', '-Z'];
const nice = v => { const p = 10 ** Math.floor(Math.log10(v)), k = v / p; return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * p; }, same = (a, b) => a.length === b.length && a.every(q => b.includes(q));
export function pullApart(A) {
  const { V, box, svg, X, esc, icon, toast } = A, dom = V.gl?.domElement || V.renderer.domElement, host = V.host; let st = null, g = null;
  const asm = () => A.P.asm, item = id => asm().items.find(i => i.id === id), steps = () => asm().ex || [], only = d => { const k = [0, 1, 2].filter(i => Math.abs(d[i]) > 1e-9); return k.length === 1 ? k[0] : -1; }, coarse = () => matchMedia('(pointer:coarse)').matches;
  // ---------- opening and closing ----------
  function open() { if (st) return; if (asm().items.length < 2) { toast('It takes at least two components'); return; } A.begin(); st = { sel: [], at: -1, more: false }; document.body.classList.add('mating'); if (!asm().ex) { asm().ex = X.auto(); st.auto = JSON.stringify(asm().ex); A.commit(); } X.slide(1); A.fit(); draw(); }
  function stop() { if (!st) return; if (g) end(true); const own = st.auto; st = null; if (asm()?.ex && (!asm().ex.length || JSON.stringify(asm().ex) === own)) delete asm().ex; /* nothing changed: it stays the automatic one */ box.classList.remove('show'); document.body.classList.remove('mating'); A.choose([]); X.keep(); arrows(); A.end(); }
  // ---------- choosing ----------
  const family = id => { const it = item(id), p = it && (asm().pats || []).find(q => q.id === it.pat || (q.srcs?.length ? q.srcs : [q.src]).includes(id)); return p ? asm().items.filter(i => i.pat === p.id || (p.srcs?.length ? p.srcs : [p.src]).includes(i.id)).filter(i => i.part === it.part && i.sub === it.sub).map(i => i.id) : [id]; };
  // a tap takes a component with the copies of its pattern; one more tap on it takes only that one
  async function along2(hit) { const i = st.pick, s = steps()[i]; st.pick = null; if (!s || !hit) return; const v = await A.dirAt(hit).catch(e => ({ miss: e.message })); if (!st) return; if (!v || v.miss) { toast(v?.miss || 'There is no direction in that'); return; } const l = Math.hypot(...s.d), g = v.d[0] * s.d[0] + v.d[1] * s.d[1] + v.d[2] * s.d[2] < -1e-9 ? -1 : 1; s.d = v.d.map(q => +(q * l * g).toFixed(6)); kept(); }
  function tapped(id, ev, hit) {
    if (!st) return false; if (st.pick != null) { along2(hit); return true; } if (!id) { if (!st.more) { set([]); st.at = -1; draw(); } return true; } const F = family(id), add = st.more || ev && (ev.ctrlKey || ev.metaKey || ev.shiftKey), has = st.sel.includes(id);
    if (add) set(has ? st.sel.filter(q => !F.includes(q)) : [...st.sel, ...F.filter(q => !st.sel.includes(q))]); else set(has && F.length > 1 && same(st.sel, F) ? [id] : F); st.at = steps().findLastIndex(s => same(s.ids, st.sel)); draw(); return true;
  }
  const set = L => { st.sel = L; A.choose(L); };
  // ---------- the panel ----------
  const count = ids => { const m = new Map(); for (const id of ids) { const i = item(id), n = i && A.itemName(i); if (n) m.set(n, (m.get(n) || 0) + 1); } const L = [...m].map(([n, k]) => (k > 1 ? k + ' × ' : '') + n); return L.length > 3 ? L.slice(0, 2).join(', ') + ` and ${L.length - 2} more` : L.join(', '); };
  const way = d => { const k = only(d); return k < 0 ? 'Slanted' : (d[k] < 0 ? '−' : '+') + NAME[k]; }, far = d => +(Math.hypot(...d) / A.UF()).toFixed(A.UF() > 1 ? 3 : 2), name = s => s.n || count(s.ids) || 'Nothing in it yet';
  function draw() {
    if (!st) return; const S = steps(), was = box.contains(document.activeElement) && document.activeElement.dataset, focus = was && Object.keys(was)[0], top = box.querySelector('.xlist')?.scrollTop; box.classList.add('show');
    box.innerHTML = `${cardHead(icon('explodeV'), 'Exploded view', [['data-xc="done"', 'Done', 'ok']])}
      <div class="mchips" style="grid-template-columns:1fr;margin-bottom:8px"><div class="mchip ${st.sel.length ? 'has' : 'on'}"><i>${st.sel.length || '?'}</i><span>${st.sel.length ? `<b>${esc(count(st.sel))}</b>Pull an arrow` : A.words('Tap a component, then pull one of its arrows')}</span></div></div>
      <div class="acts"><button class="btn ${st.more ? 'on' : ''}" data-xc="more">${A.words('Choose several')}</button><button class="btn" data-xc="play">${X.playing ? 'Stop' : X.amount > 0.5 ? 'Play: put together' : 'Play: take apart'}</button></div>
      <div class="grp">Steps, in the order they come apart</div>${S.length ? `<ul class="mlist xlist">${S.map((s, i) => `<li class="${i === st.at ? 'xon' : ''}"><button class="mrow" data-xs="${i}" aria-expanded="${i === st.at}"><span><b>${i + 1}. ${esc(name(s))}</b><br><small>${way(s.d)} ${far(s.d)} ${A.UL()}${s.w && i ? ', together with the one before' : ''}</small></span></button><button class="ib" data-xu="${i}" aria-label="Earlier" title="Earlier" ${i ? '' : 'disabled'}>↑</button><button class="ib" data-xx="${i}" aria-label="Delete step ${i + 1}" title="Delete">✕</button>${i === st.at ? `<div class="xedit"><label><span>Name</span><input data-xn="${i}" value="${esc(s.n || '')}" placeholder="${esc(count(s.ids))}" autocomplete="off"></label><label><span>Way</span><select data-xa="${i}">${only(s.d) < 0 ? '<option selected>Slanted</option>' : ''}${DIR.map(k => `<option value="${k}" ${only(s.d) >= 0 && way(s.d).replace('−', '-') === k ? 'selected' : ''}>${k.replace('-', '−')}</option>`).join('')}<option value="pick">Along an edge or a face…</option><option value="turn">The other way round</option></select></label><label><span>Distance (${A.UL()})</span><input data-xd="${i}" inputmode="decimal" value="${far(s.d)}" autocomplete="off"></label>${i ? `<label class="tickl"><input type="checkbox" data-xw="${i}" ${s.w ? 'checked' : ''}>Together with the one before</label>` : ''}</div>` : ''}</li>`).join('')}</ul>` : '<p class="note">No steps yet. Each pull makes one.</p>'}
      <div class="acts" style="margin-top:10px"><button class="btn" data-xc="auto">Start from the automatic one</button>${S.length ? '<button class="btn" data-xc="none">Remove all steps</button>' : ''}</div><label class="tickl"><input type="checkbox" data-xl ${asm().exl === false ? '' : 'checked'}>Thin lines from where each one belongs</label>`;
    if (top) box.querySelector('.xlist').scrollTop = top; if (focus) box.querySelector(`[data-${focus}="${was[focus]}"]`)?.focus({ preventScroll: true }); arrows();
  }
  const kept = () => { A.commit(); X.slide(X.amount > 0 ? 1 : 0); X.panel(); draw(); };
  box.addEventListener('click', e => {
    if (!st) return; const b = e.target.closest('button'), d = b?.dataset; if (!d) return; const S = steps();
    if (d.xc === 'done') { stop(); return; } if (d.xc === 'more') { st.more = !st.more; draw(); return; } if (d.xc === 'play') { X.play(); draw(); return; }
    if (d.xc === 'auto') { asm().ex = X.auto(); st.at = -1; set([]); kept(); return; } if (d.xc === 'none') { asm().ex = []; st.at = -1; kept(); toast('All steps are gone. Undo brings them back'); return; }
    if (d.xs != null) { const i = +d.xs; if (st.at === i) st.at = -1; else { st.at = i; X.slide(1); set(S[i].ids.filter(item)); } draw(); return; }
    if (d.xx != null) { const i = +d.xx; S.splice(i, 1); if (S[0]) delete S[0].w; st.at = -1; kept(); return; } if (d.xu != null) { const i = +d.xu; [S[i - 1], S[i]] = [S[i], S[i - 1]]; delete S[0].w; if (st.at === i) st.at--; else if (st.at === i - 1) st.at++; kept(); }
  });
  box.addEventListener('change', e => {
    if (!st) return; const t = e.target, d = t.dataset, s = steps()[+(d.xn ?? d.xa ?? d.xd ?? d.xw)]; if ('xl' in d) { if (t.checked) delete asm().exl; else asm().exl = false; kept(); return; } if (!s) return;
    if (d.xn != null) { const n = t.value.trim(); if (n) s.n = n; else delete s.n; } if (d.xw != null) { if (t.checked) s.w = 1; else delete s.w; }
    if (d.xa != null && t.value === 'pick') { st.pick = +d.xa; toast('Tap a straight edge, a flat face or something round. It goes along that'); draw(); return; } if (d.xa != null && t.value === 'turn') s.d = s.d.map(q => -q);
    if (d.xa != null && DIR.includes(t.value)) { const l = Math.hypot(...s.d), k = NAME.indexOf(t.value[1]); s.d = [0, 1, 2].map(i => i === k ? (t.value[0] === '-' ? -l : l) : 0); }
    if (d.xd != null) { const v = A.lenOf(t.value), l = Math.hypot(...s.d); if (!(v > 0)) { toast('Type a distance above 0'); draw(); return; } s.d = s.d.map(q => q / l * v); } kept();
  });
  box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') e.target.blur(); if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); } });
  // ---------- the arrows ----------
  const NS = 'http://www.w3.org/2000/svg', el = (n, a, to = svg) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); to.append(e); return e; };
  const H = [0, 1, 2, 3, 4, 5].map(j => { const i = j >> 1, G = el('g', { class: 'arm', 'data-h': j }); return { i, s: j & 1 ? -1 : 1, G, hit: el('path', { class: 'hit' }, G), l: el('path', { stroke: COL[i], class: 'ln' }, G), t: el('path', { fill: COL[i] }, G) }; }), say = el('text', { class: 'say' });
  const ray = e => { const b = dom.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1), V.camera); return rc.ray; };
  const along = (r, c, n) => { const w = r.origin.clone().sub(c), b = r.direction.dot(n), k = 1 - b * b; return k < 1e-4 ? null : (w.dot(n) - b * w.dot(r.direction)) / k; };
  const tip = (c, i, l) => { const o = V.toScreen(c.toArray()), p = V.toScreen(c.clone().addScaledVector(new THREE.Vector3(...E3[i]), l).toArray()); return [o, p, Math.hypot(p[0] - o[0], p[1] - o[1])]; };
  function arrows() {
    const c = st && st.sel.length && X.amount > 0.99 && !X.playing && (!g || g.i != null) ? X.spot(st.sel) : null; svg.classList.toggle('show', !!c); if (!c) return; const C = new THREE.Vector3(...c), big = coarse(), L = (big ? 84 : 74) * V.mmPerPx(C);
    for (const h of H) { const [o, p, l] = tip(C, h.i, h.s * L), on = l >= 18 && (!g || g.i === h.i); h.G.style.display = on ? '' : 'none'; if (!on) continue; const x = (p[0] - o[0]) / l, y = (p[1] - o[1]) / l, s = big ? 9 : 7; h.hit.setAttribute('d', `M${o[0] + x * l * 0.42} ${o[1] + y * l * 0.42}L${p[0] + x * 12} ${p[1] + y * 12}`); h.l.setAttribute('d', `M${o[0] + x * 9} ${o[1] + y * 9}L${p[0]} ${p[1]}`); h.t.setAttribute('d', `M${p[0] + x * s * 1.9} ${p[1] + y * s * 1.9}L${p[0] - y * s * 0.8} ${p[1] + x * s * 0.8}L${p[0] + y * s * 0.8} ${p[1] - x * s * 0.8}Z`); }
    say.textContent = g?.step ? `${way(g.step.d)} ${far(g.step.d)} ${A.UL()}` : ''; const o = V.toScreen(c); say.setAttribute('x', o[0]); say.setAttribute('y', o[1] - (big ? 112 : 98));
  }
  svg.addEventListener('touchstart', e => { if (e.target.closest('[data-h]')) e.preventDefault(); }, { passive: false }); // or the browser takes the finger for scrolling
  svg.addEventListener('pointerdown', e => { const h = e.target.closest('[data-h]')?.dataset.h; if (h == null || g || !st) return; e.stopPropagation(); e.preventDefault(); const c = X.spot(st.sel); if (!c) return; g = { pid: e.pointerId, x: e.clientX, y: e.clientY, thr: 3 }; if (e.pointerType !== 'touch') { hold(+h >> 1, new THREE.Vector3(...c), e); return; } Object.assign(g, { thr: 9, id: st.sel[0], p: new THREE.Vector3(...c), e, near: +h >> 1 }); V.controls.enabled = false; /* a finger covers more than one arrow: the way it goes decides */ });
  // the component itself can be pulled too: it goes along the arrow that fits the hand best
  host.addEventListener('pointerdown', e => {
    if (g) { if (e.pointerId !== g.pid) end(true); return; } if (!st || e.button || e.target !== dom || X.playing || e.ctrlKey || e.metaKey || e.shiftKey) return; const h = V.raycast(e), id = h?.object && !h.plane ? A.top(h.object.userData.id) : null; if (!id || e.pointerType === 'touch' && !st.sel.includes(id)) return;
    g = { pid: e.pointerId, x: e.clientX, y: e.clientY, thr: e.pointerType === 'touch' ? 9 : 5, id, p: h.point.clone(), e }; V.controls.enabled = false;
  }, true);
  function hold(i, c, e) { const n = new THREE.Vector3(...E3[i]), v = along(ray(e), c, n); if (v == null) { g = null; V.controls.enabled = true; return false; } Object.assign(g, { i, n, c, v0: v }); V.controls.enabled = false; return true; }
  addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.pid) return; if (!g.live) { const dx = e.clientX - g.x, dy = e.clientY - g.y, l = Math.hypot(dx, dy); if (l < g.thr) return; if (g.i == null) { if (!st.sel.includes(g.id)) { set(family(g.id)); st.at = steps().findLastIndex(s => same(s.ids, st.sel)); } let best = null; for (const i of [0, 1, 2]) { const [o, p, q] = tip(g.p, i, 60 * V.mmPerPx(g.p)); if (q < 14) continue; const f = Math.abs((p[0] - o[0]) * dx + (p[1] - o[1]) * dy) / q / l + (i === g.near ? 0.2 : 0); if (!best || f > best[1]) best = [i, f]; } if (!best || !hold(best[0], g.p, g.e)) { end(true); return; } } g.live = true; document.body.classList.add('grabbing'); if (X.amount < 1) X.slide(1); }
    g.last = e; g.raf ||= requestAnimationFrame(() => { if (!g) return; g.raf = 0; to(g.last); });
  });
  function to(e) {
    const v = along(ray(e), g.c, g.n); if (v == null) return; const S = asm().ex ||= []; if (!g.step) { const s = S[st.at]; if (s && same(s.ids, st.sel) && only(s.d) === g.i) { g.step = s; g.from = s.d[g.i]; g.was = s.d.slice(); } else { g.step = { ids: st.sel.slice(), d: [0, 0, 0] }; S.push(g.step); st.at = S.length - 1; g.from = 0; } }
    const u = A.UF(), r = nice(V.mmPerPx(g.c) * 3 / u), q = g.from + v - g.v0, k = e.shiftKey ? q : Math.round(q / u / r) * r * u; g.step.d = [0, 1, 2].map(i => i === g.i ? +k.toFixed(6) : 0); X.slide(1); arrows();
  }
  function end(back) {
    const m = g; if (!m) return; if (m.raf) { cancelAnimationFrame(m.raf); if (!back) { m.raf = 0; to(m.last); } } g = null; V.controls.enabled = true; document.body.classList.remove('grabbing'); if (!m.step) { arrows(); return; }
    if (back && m.was) m.step.d = m.was; else if (back || !m.step.d.some(v => Math.abs(v) > 1e-9)) { asm().ex = steps().filter(s => s !== m.step); st.at = -1; } A.commit(); X.slide(1); X.panel(); draw();
  }
  addEventListener('pointerup', e => { if (g && e.pointerId === g.pid) end(); }); addEventListener('pointercancel', e => { if (g && e.pointerId === g.pid) end(true); });
  addEventListener('keydown', e => { if (!st || e.target.matches?.('input,select,textarea') || document.querySelector('.modal.show')) return; const own = f => { e.stopPropagation(); e.preventDefault(); f(); }; if (e.key === 'Escape') own(() => { if (g) end(true); else if (st.sel.length) { set([]); st.at = -1; draw(); } else stop(); }); if (e.key === 'Delete') own(() => { if (st.at >= 0) { steps().splice(st.at, 1); st.at = -1; kept(); } }); if (e.key === 'Enter' && !e.target.closest?.('button')) own(stop); }, true);
  return { open, stop, tapped, arrows, /* after Undo, or when the picture was made again */ refresh() { if (!st || g) return; st.sel = st.sel.filter(item); if (st.at >= steps().length) st.at = -1; draw(); }, get on() { return !!st; }, get busy() { return !!g?.live; } };
}
