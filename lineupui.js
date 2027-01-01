// The card "Mate what lines up": shows the mates that fit the way the parts stand now, each with a tick, and adds them in one step.
import { cardHead } from './folds.js';
import { lineUp } from './lineup.js';
const KIND = { shaft: ['Shafts in holes', ''], face: ['Faces that touch', ''], line: ['Holes in one line', ''], place: ['Place along the shaft', 'These stop a part from sliding. Untick what should slide.'], turn: ['Turns with its shaft', 'Untick what should turn freely on the shaft.'] };
// at: the step the engine is at, k of n, and for how many seconds it has been at this part
const lookWords = (k, n, name, at) => `Looking at part ${k} of ${n}${name ? `, “${name}”` : ''}${at?.of > 3 && at.k ? `, step ${at.k} of ${at.of}` : ''}${at?.s > 2 ? `, ${Math.round(at.s)} s` : ''}…`;
export function lineupui(A) {
  const { box, esc, icon, toast } = A, skins = new Map(); let st = null, seq = 0;
  const item = id => A.P.asm.items.find(i => i.id === id), name = id => { const i = item(id); return i ? A.itemName(i) : '(removed)'; }, partName = id => { const i = item(id); return i ? A.partName(i) : '(removed)'; }, stamp = () => JSON.stringify([A.P.open || 0, A.P.asm.items.map(i => [i.id, i.part, i.cfg, i.x, i.y, i.z, i.rx, i.ry, i.rz, i.fixed, i.sup, i.flex]), (A.P.asm.mates || []).map(m => [m.id, m.sup, m.lockR])]);
  // ---------- looking ----------
  // every part with its round and flat faces, read once for each shape. null: something else came in between
  // of: only these components. What neither lies near them nor shares a mate with them cannot line up with them, and is not read: in an engine that is the most of it
  function nearby(L, of) {
    if (!of?.length || !A.boxes || !A.active().some(i => i.fixed)) return L; const want = new Set(of), B = A.boxes(), on = L.filter(l => want.has(l.item)).map(l => B.get(l.id)); if (on.some(b => !b)) return L; const kin = new Set(A.usable().flatMap(m => { const q = ['mov', 'fix', 'mov2', 'fix2', 'mid'].map(k => m[k]?.item).filter(Boolean); return q.some(i => want.has(i)) ? q : []; }));
    return L.filter(l => { if (want.has(l.item) || kin.has(l.item)) return true; const b = B.get(l.id); return !b || on.some(o => [0, 1, 2].every(k => o[0][k] <= b[1][k] + 1 && b[0][k] <= o[1][k] + 1)); });
  }
  async function skinned(step, ok = () => true, of = null) {
    const L = nearby(A.leaves(), of), jobs = new Map(); for (const l of L) if (!jobs.has(l.key)) jobs.set(l.key, l); let k = 0; if (skins.size > 300) skins.clear();
    for (const [key, l] of jobs) { k++; if (l.mesh || skins.has(key)) continue; const told = () => step?.(k, jobs.size, lookWords(k, jobs.size, l.pt?.name, A.at?.())), tick = step && setInterval(told, 500); told(); let r = null; try { r = await A.skin(l); } catch (e) { if (e.message === 'cancelled') return null; } finally { clearInterval(tick); } if (!ok()) return null; skins.set(key, r); }
    step?.(0, 0); await new Promise(r => setTimeout(r)); return ok() ? L.map(l => ({ ...l, skin: skins.get(l.key) })) : null;
  }
  async function look(of, step, ok = () => true) {
    const L = await skinned(step, ok, of); if (!L) return null;
    return lineUp({ items: A.active(), mates: A.usable(), of, flat: A.FX.flat, begin: A.FX.begin, spinNow: A.FX.spinNow, uid: A.uid, leaves: L.map(l => ({ id: l.id, item: l.item, path: l.path, T: l.T, rel: l.rel, key: l.ref, lib: l.lib, part: l.key, moves: l.moves, skin: l.skin })) });
  }
  // ---------- adding ----------
  // one step for Undo. What cannot be met together with the rest is left out and told
  async function add(r, on) {
    const take = r.list.filter(on), ms = take.filter(c => c.kind !== 'turn').map(c => c.m), had = new Set((A.P.asm.mates || []).map(m => m.id)), turns = take.filter(c => c.kind === 'turn' && (had.has(c.m.id) || ms.includes(c.m))); if (r.hold && take.length && item(r.hold)) item(r.hold).fixed = true;
    const lock = v => turns.forEach(c => { if (v) c.m.lockR = c.lockR; else delete c.m.lockR; }); lock(true); const was = A.poses(), all = [...A.usable(), ...ms], q = A.FX.settle(A.active(), all); let left = ms, lost = [];
    if (q.bad.size) { const bad = new Set(q.bad.keys()); lost = take.filter(c => bad.has(c.m)); left = ms.filter(m => !bad.has(m)); A.toPoses(was); for (const c of turns) if (bad.has(c.m)) delete c.m.lockR; const w = A.FX.settle(A.active(), [...A.usable(), ...left]); if (w.bad.size) { left = left.filter(m => !w.bad.has(m)); A.toPoses(was); } }
    (A.P.asm.mates ||= []).push(...left); await A.solve(); return { added: take.filter(c => left.includes(c.m) || (c.kind === 'turn' && !lost.includes(c))), lost };
  }
  // ---------- the card ----------
  const groups = () => { const G = new Map(); st.r.list.forEach((c, i) => { const k = [c.kind, partName(c.mov), partName(c.fix), c.hole].join('|'); (G.get(k) || G.set(k, []).get(k)).push(i); }); return [...G]; };
  const say = (c, n = name) => { const [a, b] = [esc(n(c.mov)), esc(n(c.fix))]; return c.kind === 'shaft' && c.inside ? `<b>${b}</b> in <b>${a}</b>` : c.kind === 'shaft' ? `<b>${a}</b> ${c.hole === 'mov' ? 'on' : 'in'} <b>${b}</b>` : c.kind === 'face' ? `<b>${a}</b> against <b>${b}</b>` : c.kind === 'line' ? `<b>${a}</b> and <b>${b}</b>` : c.kind === 'turn' ? `<b>${a}</b> with <b>${b}</b>` : `<b>${a}</b> along <b>${b}</b>`; };
  const size = v => A.fmt(v) + ' ' + A.UL(), span = V => { const a = Math.min(...V), b = Math.max(...V); return A.fmt(a) === A.fmt(b) ? size(a) : `${A.fmt(a)} to ${size(b)}`; };
  const small = L => { const c = L[0]; if (c.kind === 'shaft') { const g = L.map(q => q.gap); return Math.max(...g) < -5e-4 ? `${span(g.map(v => -v))} thicker than the hole: a thread or a tight fit` : Math.max(...g.map(Math.abs)) < 5e-4 ? 'No room between them' : Math.min(...g) < 0 ? '' : `${span(g)} of room all round`; } if (c.kind === 'line') return `Holes Ø${A.fmt(2 * c.r[0])} and Ø${A.fmt(2 * c.r[1])}`; if (c.kind === 'place') return Math.max(...L.map(q => q.d)) < 5e-4 ? 'Level with a face of it' : `${span(L.map(q => q.d))} between two faces`; return ''; };
  const one = q => id => { const s = ['mov', 'fix'].find(k => st.r.list[q[0]][k] === id); return q.every(i => st.r.list[i][s] === id) ? name(id) : partName(id); }; // one and the same component goes by its own name
  const some = ids => { const m = new Map(); for (const id of ids) m.set(partName(id), (m.get(partName(id)) || 0) + 1); const L = [...m].map(([n, k]) => (k > 1 ? k + ' × ' : '') + esc(n)); return L.slice(0, 4).join(', ') + (L.length > 4 ? ` and ${L.length - 4} more` : ''); };
  function draw() {
    if (!st) return; const top = box.scrollTop, F = box.contains(document.activeElement) && document.activeElement, fk = F && Object.entries(F.dataset)[0], n = st.r ? st.on.size : 0; box.classList.add('show');
    const who = st.sel.length ? `<div class="onlyb" role="group" aria-label="Which components"><button data-lw="all" class="${st.of ? '' : 'on'}" aria-pressed="${!st.of}">All components</button><button data-lw="sel" class="${st.of ? 'on' : ''}" aria-pressed="${!!st.of}">${st.sel.length === 1 ? 'Only ' + esc(name(st.sel[0])) : `Only the ${st.sel.length} chosen`}</button></div>` : '';
    let h = cardHead(icon('mateV'), 'Mate what lines up', [['data-lu="ok"', n ? `Add ${n}` : 'Add', 'ok', !n || st.busy], ['data-lu="no"', 'Cancel', 'no']]) + who;
    if (!st.r) h += `<p class="lunote" role="status" data-lusay>${esc(st.say || 'Looking at how the parts stand…')}</p>`;
    else {
      const G = groups(), r = st.r; if (!r.list.length) h += `<p class="lunote">${st.of ? 'Nothing more lines up here' : (A.P.asm.mates || []).length ? 'Everything that lines up is mated already' : 'No shaft sits in a hole and no faces touch yet. Move the parts to where they belong, then try again'}.</p>`;
      else h += `<p class="lunote">These mates hold the parts the way they stand now. Tap a line to see its parts.</p>`;
      if (r.hold && r.list.length) h += `<p class="lunote"><b>${esc(name(r.hold))}</b> will be fixed in place, because nothing is yet.</p>`;
      for (const [k, [title, note]] of Object.entries(KIND)) { const L = G.filter(([, q]) => r.list[q[0]].kind === k); if (!L.length) continue; const all = L.flatMap(q => q[1]), on = all.filter(i => st.on.has(i)).length;
        h += `<div class="grp luhd"><label><input type="checkbox" data-lk="${k}" ${on === all.length ? 'checked' : ''} ${on && on < all.length ? 'data-some' : ''}>${title}</label><span>${on === all.length ? all.length : `${on} of ${all.length}`}</span></div>${note ? `<p class="lunote">${note}</p>` : ''}<ul class="mlist lulist">`;
        for (const [g, q] of L) { const c = r.list[q[0]], many = q.length > 1, o = q.filter(i => st.on.has(i)).length, open = st.open.has(g), s = small(q.map(i => r.list[i])); h += `<li class="${st.lit === g ? 'xon' : ''}"><input type="checkbox" data-lg="${esc(g)}" aria-label="Use ${many ? q.length + ' mates' : 'this mate'}" ${o === q.length ? 'checked' : ''} ${o && o < q.length ? 'data-some' : ''}><button class="mrow" data-ls="${esc(g)}"><span>${many ? q.length + ' × ' + say(c, one(q)) : say(c)}${s ? `<br><small>${s}</small>` : ''}</span></button>${many ? `<button class="ib" data-lo="${esc(g)}" aria-expanded="${open}" aria-label="${open ? 'Hide' : 'Show'} each one" title="${open ? 'Hide' : 'Show'} each one">${open ? '−' : '+'}</button>` : ''}${many && open ? `<div class="xedit">${q.map(i => `<div class="luone"><input type="checkbox" data-li="${i}" aria-label="Use this mate" ${st.on.has(i) ? 'checked' : ''}><button class="mrow" data-lt="${i}"><span>${say(r.list[i])}</span></button></div>`).join('')}</div>` : ''}</li>`; } h += '</ul>'; }
      if (r.alone.length) h += `<div class="grp">Lines up with nothing</div><button class="mrow" data-la><span>${some(r.alone)}<br><small>No shaft, hole or face of ${r.alone.length > 1 ? 'these fits' : 'it fits'} a neighbour. Tap to see where ${r.alone.length > 1 ? 'they are' : 'it is'}</small></span></button>`;
      if (r.meshes.length) h += `<p class="lunote">${r.meshes.length === 1 ? 'One component is' : r.meshes.length + ' components are'} a mesh. Its faces cannot be read, so mate ${r.meshes.length === 1 ? 'it' : 'them'} by hand.</p>`;
    }
    box.innerHTML = h; box.querySelectorAll('[data-some]').forEach(e => { e.indeterminate = true; }); box.scrollTop = top; if (fk) [...box.querySelectorAll(`[data-${fk[0]}]`)].find(e => e.dataset[fk[0]] === fk[1])?.focus({ preventScroll: true });
  }
  async function run() { const my = ++seq; A.halt?.(); /* another look that was still going on */ st.r = null; st.say = ''; st.at = stamp(); st.open.clear(); st.lit = null; draw(); const r = await look(st.of ? st.sel : null, (k, n, t) => { if (st && my === seq) { st.say = n ? t : 'Comparing the parts…'; const p = box.querySelector('[data-lusay]'); if (p) p.textContent = st.say; else draw(); } }, () => st && my === seq); if (!r || !st || my !== seq) return; st.r = r; st.on = new Set(r.list.flatMap((c, i) => c.on ? [i] : [])); draw(); }
  const light = (key, ids) => { st.lit = st.lit === key ? null : key; A.choose(st.lit ? [...new Set(ids)] : []); draw(); }, of = i => [st.r.list[i].mov, st.r.list[i].fix];
  function open() { if (st) return; if (A.active().length < 2) { toast('It takes at least two components'); return; } const sel = A.chosen(); A.begin(); st = { sel, of: sel.length > 0, open: new Set(), on: new Set(), r: null, lit: null, busy: false }; document.body.classList.add('mating'); run(); }
  function stop() { if (!st) return; st = null; seq++; A.halt?.(); box.classList.remove('show'); document.body.classList.remove('mating'); A.choose([]); A.end(); }
  async function ok() {
    if (!st?.r || st.busy || !st.on.size) return; st.busy = true; const { r, on } = st; const L = r.list, pick = c => on.has(L.indexOf(c)); let q; try { q = await add(r, pick); } finally { if (st) st.busy = false; } stop();
    const n = q.added.length; toast(`${n} mate${n === 1 ? '' : 's'} added${q.lost.length ? `. ${q.lost.length} could not be met together with the others and ${q.lost.length > 1 ? 'were' : 'was'} left out` : ''}. Undo takes ${n === 1 ? 'it' : 'them all'} out again`);
  }
  box.addEventListener('click', e => {
    if (!st) return; const b = e.target.closest('button'), d = b?.dataset; if (!d) return; if (d.lu === 'no') { stop(); return; } if (d.lu === 'ok') { ok(); return; }
    if (d.lw) { const w = d.lw === 'sel'; if (w !== st.of) { st.of = w; run(); } return; } if (!st.r) return; const G = new Map(groups());
    if (d.lo != null) { st.open.has(d.lo) ? st.open.delete(d.lo) : st.open.add(d.lo); draw(); } if (d.ls != null) light(d.ls, G.get(d.ls).flatMap(of)); if (d.lt != null) light('i' + d.lt, of(+d.lt)); if ('la' in d) light('alone', st.r.alone);
  });
  box.addEventListener('change', e => { if (!st?.r) return; const d = e.target.dataset, v = e.target.checked, L = d.li != null ? [+d.li] : d.lg != null ? new Map(groups()).get(d.lg) : d.lk ? st.r.list.flatMap((c, i) => c.kind === d.lk ? [i] : []) : []; for (const i of L) v ? st.on.add(i) : st.on.delete(i); /* a turn needs the mate it belongs to */ for (const i of [...st.on]) { const c = st.r.list[i]; if (c.kind === 'turn') { const j = st.r.list.findIndex(q => q.kind !== 'turn' && q.m === c.m); if (j >= 0 && !st.on.has(j)) { if (v && L.includes(i)) st.on.add(j); else st.on.delete(i); } } } draw(); });
  box.addEventListener('keydown', e => { if (!st) return; if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.stopPropagation(); ok(); } });
  addEventListener('keydown', e => { if (!st || document.querySelector('.modal.show') || e.target.matches?.('input:not([type=checkbox]),select,textarea')) return; if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); if (st.lit) light(st.lit, []); else stop(); } else if (e.key === 'Enter' && !e.target.closest?.('button,input')) { e.stopPropagation(); e.preventDefault(); ok(); } }, true);
  return { open, stop, look, skinned, add, refresh() { if (st && !st.busy && st.at !== stamp()) run(); }, get on() { return !!st; }, get state() { return st && { n: st.r?.list.length, on: st.on.size }; } };
}
