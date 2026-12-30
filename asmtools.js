// Tools for components in an assembly: several chosen at once, patterns and mirrored copies with picked directions, gaps between parts,
// and a part copied together with its mates. They all use the same side panel.
import * as THREE from 'three';
import { itemsOf } from './mates.js';
import { cardHead, folds } from './folds.js';

const V3 = v => new THREE.Vector3(...v), DIR = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, MIRR = { YZ: [1, 0, 0], XZ: [0, 1, 0], XY: [0, 0, 1] }, RAD = Math.PI / 180;
// ---------- where the copies of a pattern go ----------
// pose(id): the matrix of a component, also one inside a subassembly. A direction is 'X', 'Y', 'Z' or something picked on a component: { item, v, p }
export const dirOf = (q, pose) => { if (!q) return null; if (DIR[q]) return V3(DIR[q]); const M = pose(q.item), v = V3(q.v); return M ? v.transformDirection(M) : null; };
export const spotOf = (q, pose) => { const M = q?.item && pose(q.item); return M ? V3(q.p).applyMatrix4(M) : null; };
const rows = p => [p.b1 ? 2 * p.n - 1 : p.n, p.kind === 'lin' ? p.b2 ? 2 * (p.n2 || 1) - 1 : p.n2 || 1 : 1], nth = (i, n) => i < n ? i : n - 1 - i; // both ways: 0, 1, 2 and then -1, -2
export const countOf = p => { if (p.kind === 'mir') return 2; const [a, b] = rows(p); return p.kind === 'lin' && p.one2 ? a + b - 1 : a * b; };
const place2 = (p, k) => { const [a] = rows(p), i = p.one2 && k >= a ? 0 : k % a, j = p.one2 ? Math.max(0, k - a + 1) : Math.floor(k / a); return [nth(i, p.n), nth(j, p.n2 || 1)]; };
// a pattern that fills a length, or goes up to something that was picked: works out how many there are, or how far apart. span(ids, v): from where to where these components reach along v
export function layPat(p, pose, span, ev) {
  if (p.X && ev) for (const [k, q] of Object.entries(p.X)) { let x; try { x = +ev(q.x) * q.u; } catch (e) { x = NaN; } if (isFinite(x)) p[k] = k === 'n' || k === 'n2' ? Math.max(1, Math.round(x)) : x; } // typed as a sum or with a variable
  if (p.kind !== 'lin') return ''; let say = '';
  for (const q of [1, 2]) {
    const e = p['e' + q], s = q === 1 ? '' : '2'; if (!e || !p['d' + q]) continue; const v = dirOf(p['d' + q], pose); if (!v) continue; if (p['f' + q]) v.negate(); let T = p['L' + q];
    if (e === 'to') { const c = spotOf(p['to' + q], pose); if (!c) { say = 'Tap what it goes up to'; continue; } const w = span(p.srcs?.length ? p.srcs : [p.src], v); if (!w) continue; T = c.dot(v) - (p['at' + q] === 'mid' ? (w[0] + w[1]) / 2 : w[1]) - (p['o' + q] || 0); }
    if (!(T > 1e-6)) { say = e === 'to' ? 'That lies behind the first one. Tick “Other way”, or tap something else' : 'The length has to be more than 0'; continue; }
    const r = x => +x.toFixed(6); if (p['by' + q] === 'sp') { if (p['sp' + s] > 1e-6) p['n' + s] = Math.min(1001, Math.floor(T / p['sp' + s] + 1e-6) + 1); if (p['n' + s] < 2) say ||= 'Not one more fits in there at this spacing'; } else { if (p['n' + s] < 2) p['n' + s] = 2; p['sp' + s] = r(T / (p['n' + s] - 1)); }
  } return say;
}
export const leftOut = p => new Set(String(p.skip || '').split(/[ ,;]+/).filter(Boolean).map(Number)); // counted from 1, the original is 1
export function patMove(p, k, pose) {
  const M = new THREE.Matrix4();
  if (p.kind === 'lin') {
    const [i, j] = place2(p, k); if (!p.d1) return M.makeTranslation(p.dx * i + (p.ex || 0) * j, p.dy * i + (p.ey || 0) * j, p.dz * i + (p.ez || 0) * j);
    const a = dirOf(p.d1, pose), b = p.d2 && dirOf(p.d2, pose); if (!a || (p.d2 && !b)) return null; const v = a.multiplyScalar(i * p.sp * (p.f1 ? -1 : 1)); if (b) v.add(b.multiplyScalar(j * (p.sp2 || 0) * (p.f2 ? -1 : 1))); return M.makeTranslation(v.x, v.y, v.z);
  }
  if (p.kind === 'cir') {
    const pick = typeof p.axis === 'object' ? p.axis : null, v = dirOf(p.axis || 'Z', pose), c = pick ? spotOf(pick, pose) : V3({ X: [0, p.cx, p.cy], Y: [p.cx, 0, p.cy], Z: [p.cx, p.cy, 0] }[p.axis || 'Z']); if (!v || !c) return null; const a = (p.by === 'step' ? p.step : Math.abs(p.angle) >= 360 ? p.angle / p.n : p.angle / (p.n - 1)) * nth(k, p.n) * RAD * (p.f1 ? -1 : 1);
    return M.makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationAxis(v, a)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  }
  return M;
}
export const mirrorOf = (n, c) => { const d = 2 * n.dot(c); return new THREE.Matrix4().set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, d * n.x, -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, d * n.y, -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, d * n.z, 0, 0, 0, 1); };
export function mirPlane(p, pose) { if (p.pl && typeof p.pl === 'object') { const n = dirOf(p.pl, pose), c = spotOf(p.pl, pose); return n && c && { n, c: c.addScaledVector(n, p.off || 0) }; } const n = V3(MIRR[p.pl || 'YZ']); return { n, c: n.clone().multiplyScalar(p.off || 0) }; }
// a mirrored copy is a proper part again: it is reflected once more in its own axes, which changes nothing if the part is the same on both sides there (or if it is the opposite-hand part)
export function mirPose(p, S, how, pose) { const q = mirPlane(p, pose); if (!q) return null; const a = how?.k === 'opp' ? 0 : how?.a ?? 0, c = how?.k === 'opp' ? 0 : how?.c?.[a] ?? 0; return mirrorOf(q.n, q.c).multiply(S).multiply(mirrorOf(V3([0, 1, 2].map(i => +(i === a))), V3([0, 1, 2].map(i => i === a ? c : 0)))); }

// what is needed to find a picked place again when its part has changed
const held = r => ({ item: r.item, ...(r.path ? { path: r.path } : {}), ...(r.ref ? { k: r.k, ref: r.ref, ...(r.key ? { key: r.key } : {}) } : {}) });
export function asmtools(A) {
  const { $, esc, icon, toast } = A, box = $('#cmpCard'), F = folds('partstudio.cmpfolds'), items = () => A.P.asm.items, item = id => items().find(i => i.id === id), nm = id => { const i = item(id); return i ? A.itemName(i) : '(removed)'; }, U = () => A.UL(), show = v => +(v / A.UF()).toFixed(A.UF() > 1 ? 4 : 3), LN = { X: 'X', Y: 'Y', Z: 'Z' };
  let st = null, seq = 0;
  // ---------- opening and closing ----------
  function open(s) { if (st) shut(); A.begin(); st = { at: 'what', ...s, before: A.snapshot() }; if (st.p) push(); draw(); return true; }
  function shut() { st = null; box.classList.remove('show'); document.body.classList.remove('mating'); A.tags([]); A.lit([]); A.end(); }
  function cancel() { if (!st) return; const b = st.before, m = st.p || st.made; shut(); if (m) A.restore(b); else A.redraw(); }
  function ok() { if (!st) return; if (st.p) { const why = st.err; if (why) { toast(why); return; } shut(); A.solve(); return; } if (st.kind === 'copy') { copyNow(); return; } shut(); A.redraw(); }
  // ---------- patterns ----------
  const NEW = { lin: () => ({ n: 3, d1: 'X', sp: 20 * A.UF(), n2: 1, d2: '', sp2: 20 * A.UF() }), cir: () => ({ n: 4, axis: 'Z', cx: 0, cy: 0, angle: 360 }), mir: () => ({ n: 2, pl: 'YZ', off: 0, how: {} }) };
  function pattern(kind, srcs, old) { // old: the place of a pattern in the list, to change it
    if (old != null) { const p = A.P.asm.pats[old]; if (p.kind === 'lin' && !p.d1) { /* one from before directions could be picked */ const L = (x, y, z) => Math.hypot(x, y, z || 0), one = (x, y, z) => { const a = [x, y, z || 0], l = L(...a), i = a.findIndex(v => Math.abs(Math.abs(v) - l) < 1e-9 && l > 0); return i < 0 ? null : ['XYZ'[i], l, a[i] < 0]; }, a = one(p.dx, p.dy, p.dz), b = (p.n2 || 1) > 1 ? one(p.ex || 0, p.ey || 0, p.ez || 0) : ['', 0, false]; if (a && b) { [p.d1, p.sp, p.f1] = a; [p.d2, p.sp2, p.f2] = b; } } return open({ kind: 'pat', p, edit: true }); }
    const L = srcs.filter(id => item(id) && !item(id).pat); return open({ kind: 'pat', p: { id: A.uid(), kind, src: L[0], srcs: L, ...NEW[kind]() }, at: L.length ? { lin: 'd1', cir: 'axis', mir: 'pl' }[kind] : 'what' });
  }
  async function push() { // put the pattern as it is now into the assembly and show it
    const p = st.p, a = A.P.asm, my = ++seq; p.srcs = (p.srcs || [p.src]).filter(id => item(id)); p.src = p.srcs[0]; a.pats ||= []; const i = a.pats.findIndex(q => q.id === p.id); st.err = '';
    if (!p.srcs.length) { if (i >= 0) a.pats.splice(i, 1); A.drop(q => q.pat === p.id); st.err = 'Tap at least one part to repeat'; A.redraw(); draw(); return; } if (i < 0) a.pats.push(p); else a.pats[i] = p;
    if (p.kind === 'mir') { p.how ||= {}; for (const id of p.srcs) if (!p.how[id]) { p.how[id] = { k: 'turn', a: 0, c: [0, 0, 0], wait: 1 }; } const need = p.srcs.filter(id => p.how[id].wait); for (const id of need) { const it = item(id), s = it.part ? await A.sameSides(it).catch(() => null) : null; if (!st || my !== seq) return; const h = p.how[id]; delete h.wait; if (s) { h.c = s.c; h.ok = s.L; if (s.L.length) h.a = s.L[0]; else opposite(id); } } }
    const why = A.lay(p); if (why) st.err = why; else if (countOf(p) > 1000) st.err = 'That is more than 1000 copies'; else if (!(countOf(p) >= 2)) st.err = 'It takes at least 2, counting the first'; else if (p.kind === 'lin' && !(Math.abs(p.sp) > 0)) st.err = 'The spacing has to be more than 0'; else if (p.kind === 'cir' && !(Math.abs(p.by === 'step' ? p.step : p.angle) > 0)) st.err = 'The angle has to be more than 0'; else if (p.kind === 'cir' && p.b1 && Math.abs(p.by === 'step' ? p.step * (countOf(p) - 1) : 2 * p.angle) >= 360) st.err = 'Both ways would go round more than once. Take a smaller angle'; else if (!A.patOK(p)) st.err = 'What was picked for the direction is gone. Pick it again';
    if (!st.err) A.pats(); A.redraw().then(() => { if (st?.p === p) dots(); }); draw();
  }
  function opposite(id) { const p = st.p, it = item(id); if (!it?.part) return; p.how[id] = { ...p.how[id], k: 'opp', part: A.oppPart(it) }; }
  function dots() { // one on every copy, to leave it out or bring it back
    const p = st?.p; if (!p || p.kind === 'mir') { A.tags([]); return; } const out = leftOut(p), c = A.centreOf(p.src), L = []; if (!c) return; for (let k = 1; k < Math.min(countOf(p), 400); k++) { const M = patMove(p, k, A.pose); if (!M) break; const q = V3(c).applyMatrix4(M).toArray(), n = k + 1, off = out.has(n); L.push({ c: 'cdot' + (off ? ' off' : ''), h: '<i></i>', P: q, l: off ? `Copy ${n}: bring it back` : `Copy ${n}: leave it out`, fn: () => { out.has(n) ? out.delete(n) : out.add(n); p.skip = [...out].sort((a, b) => a - b).join(', '); push(); } }); } A.tags(L);
  }
  // ---------- a part copied with its mates ----------
  function copyWith(id) { const it = item(id); if (!it) { toast('Choose the part to copy first'); return false; } const L = (A.P.asm.mates || []).filter(m => !m.sup && !m.bad && itemsOf(m).includes(id) && m.type !== 'lock' && !m.mid && !(m.mov2 || m.fix2)); if (!L.length) { toast('No mate holds this part that a copy could use. Duplicate makes a loose copy'); return false; } return open({ kind: 'copy', id, rows: L.map(m => ({ m, mine: m.mov.item === id ? 'mov' : 'fix', same: false, r: null })), at: 0 }); }
  function copyNow() { const q = st, it = item(q.id), todo = q.rows.find(r => !r.same && !r.r); if (todo) { q.at = q.rows.indexOf(todo); toast('Tap the face for each mate, or tick “Same as the first”'); draw(); return; } const id = A.uid(), c = { ...it, id }; delete c.fixed; delete c.pat; delete c.name; items().push(c); const L = A.P.asm.mates, made = q.rows.map(({ m, mine, same, r }) => { const o = mine === 'mov' ? 'fix' : 'mov', n = { ...JSON.parse(JSON.stringify(m)), id: A.uid() }; n[mine] = { ...n[mine], item: id }; if (!same) n[o] = A.clean(r); return n; }); L.push(...made); q.made = 1;
    A.pick(id); A.solve().then(bad => { A.commit(); A.redraw(); const miss = made.filter(m => m.bad); toast(miss.length ? `${miss.length} mate${miss.length > 1 ? 's do' : ' does'} not work out there: ${miss[0].bad}` : 'Copied with its mates. Tap the next place, or press Done'); }); q.before = A.snapshot(); q.rows.forEach(r => { r.r = null; }); q.at = q.rows.findIndex(r => !r.same); q.n = (q.n || 0) + 1; draw(); }
  // ---------- taps on the model ----------
  async function tapped(hit) { // true: the tap was for this panel
    if (!st) return false; if (!hit?.object || hit.plane) return true; const lid = hit.object.userData.id, id = A.topId(lid), my = ++seq;
    if (st.kind === 'copy') { const q = st.rows[st.at]; if (!q) return true; const want = q.m.type === 'axis' ? 'round' : 'any'; let r; try { r = await A.read(hit, want); } catch (e) { toast(e.message); return true; } if (!st || my !== seq || !r) return true; if (r.miss) { toast(r.miss); return true; } if (r.item === st.id) { toast('Tap a face of the part it goes to, not of the one that is copied'); return true; } q.r = r; const n = st.rows.findIndex(x => !x.same && !x.r); st.at = n < 0 ? st.rows.length : n; draw(); return true; }
    if (!st.p) return true; const p = st.p;
    if (st.at === 'to1' || st.at === 'to2') { const r = await A.read(hit, 'any').catch(e => ({ miss: e.message })); if (!st || my !== seq || !r) return true; if (r.miss) { toast(r.miss); return true; } if (item(r.item)?.pat === p.id || p.srcs.includes(r.item)) { toast('Tap something on another part'); return true; } p[st.at] = { ...held(r), v: r.n || [0, 0, 1], p: r.p, what: `${r.what || 'Picked'}, ${nm(r.item)}` }; push(); return true; }
    if (st.at === 'what') { if (item(id)?.pat) { toast(item(id).pat === p.id ? 'That is one of the copies. Tap its dot to leave it out' : 'That one is a copy itself. Tap the first one instead'); return true; } p.srcs = p.srcs?.includes(id) ? p.srcs.filter(q => q !== id) : [...(p.srcs || []), id]; push(); return true; }
    if (item(id)?.pat === p.id) { toast('That is one of the copies. Tap something on another part'); return true; } const r = await A.dirAt(hit, st.at === 'pl' ? 'flat' : st.at === 'axis' ? 'axis' : 'dir').catch(e => ({ miss: e.message })); if (!st || my !== seq) return true; if (r.miss) { toast(r.miss); return true; } p[st.at] = { ...held(r), v: r.v, p: r.p, what: r.what }; if (st.at === 'pl') p.off = 0; push(); return true;
  }
  // ---------- gaps ----------
  const gaps = () => open({ kind: 'gap', lim: 0.5, all: A.chosen().length < 2, hid: false });
  async function findGaps() {
    const q = st, res = $('#gapRes'); q.busy = true; q.L = null; draw(); try { const L = await A.gaps({ lim: q.lim, only: q.all ? null : A.chosen().map(i => i.id), hidden: q.hid }, (n, m) => { const e = $('#gapSay'); if (e) e.textContent = `${n} of ${m} pairs looked at`; }); if (st !== q) return; q.L = L; } catch (e) { if (st !== q) return; toast(e.message === 'cancelled' ? 'Stopped' : e.message); } q.busy = false; draw(); void res; if (q.L?.length) lightGap(0);
  }
  function lightGap(i) { const g = st?.L?.[i]; if (!g) return; st.on = i; A.lit([g.a, g.b]); A.tags(g.p ? [{ c: 'etag own', h: esc(`${show(g.d)} ${U()}`), P: g.p[0].map((v, k) => (v + g.p[1][k]) / 2), l: 'Smallest gap', fn: () => { } }] : [], g.p); draw(); }
  // ---------- the panel ----------
  const btn = (k, on, l, t = '') => `<button class="${on ? 'on' : ''}" data-cx="${k}" title="${t}">${l}</button>`, num = (k, l, v, u) => `<div class="f"><label for="cx_${k}">${l}</label><input id="cx_${k}" data-cn="${k}" value="${esc(st.p?.X?.[k]?.x ?? v)}" ${st.p?.X?.[k] ? `title="${esc(v)}"` : ''} inputmode="decimal" autocomplete="off">${u ? `<div class="hint">${u}</div>` : ''}</div>`, tick = (k, l, on) => `<label class="mchk"><input type="checkbox" data-cc="${k}" ${on ? 'checked' : ''}> ${l}</label>`;
  const dirRow = (k, val, word) => `<div class="secrow"><div class="seg">${['X', 'Y', 'Z'].map(a => btn(`${k}:${a}`, val === a, a)).join('')}</div><button class="btn ${st.at === k || typeof val === 'object' ? 'on' : ''}" data-cat="${k}">${st.at === k ? (typeof val === 'object' && val ? esc(val.what || 'Picked') + ' ✓' : word[0]) : typeof val === 'object' && val ? esc(val.what || 'Picked') : word[1]}</button></div>`;
  const sel = (k, l, L, v) => `<div class="f"><label for="cx_${k}">${l}</label><select id="cx_${k}" data-cs="${k}">${L.map(([q, n]) => `<option value="${q}" ${q === (v || '') ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
  // how far a row goes: so many so far apart, over a length, or up to something on the model
  function howFar(p, q) {
    const s = q === 1 ? '' : '2', e = p['e' + q], by = p['by' + q], N = num('n' + s, q === 1 ? 'How many' : 'How many rows', p['n' + s], p['b' + q] ? 'On each side, counting the first' : 'Counting the first'), D = num('sp' + s, `Spacing (${U()})`, show(p['sp' + s])), T = p['to' + q];
    let h = sel('e' + q, 'How far', [['', 'So many, so far apart'], ['len', 'Over a length'], ['to', 'Up to something']], e); if (!e) h += N + D; else {
      if (e === 'len') h += num('L' + q, `First to last (${U()})`, show(p['L' + q] || 0)); if (e === 'to') h += `<button class="btn pk ${st.at === 'to' + q ? 'on' : ''}" data-cat="to${q}">${T ? esc(T.what) + (st.at === 'to' + q ? ' ✓' : ' · change') : st.at === 'to' + q ? 'Tap a face, an edge or a corner' : 'Choose a face, an edge or a corner'}</button>` + sel('at' + q, 'The last one reaches it with', [['', 'its side'], ['mid', 'its middle']], p['at' + q]) + num('o' + q, `Stop short by (${U()})`, show(p['o' + q] || 0));
      h += sel('by' + q, 'Fixed is', [['', 'how many'], ['sp', 'the spacing']], by) + (by === 'sp' ? D + `<p class="note" style="margin:0 0 6px">${p['n' + s]} fit in, counting the first.</p>` : N + `<p class="note" style="margin:0 0 6px">${show(p['sp' + s])} ${U()} from one to the next.</p>`); }
    return h + tick('b' + q, 'Both ways from the first', p['b' + q]);
  }
  function patHTML() {
    const p = st.p, S = p.srcs || [], out = leftOut(p); let h = F.fold('what', `What to repeat (${S.length})`, `${S.map(id => `<div class="pkr two"><button data-csel="${id}">${esc(nm(id))}</button><button class="ib" data-csx="${id}" aria-label="Take off the list">✕</button></div>`).join('')}<button class="btn pk ${st.at === 'what' ? 'on' : ''}" data-cat="what">${st.at === 'what' ? 'Tap parts to add or remove them' : 'Add more parts'}</button>`, true);
    if (p.kind === 'lin') {
      h += p.d1 ? F.fold('d1', 'Direction 1', dirRow('d1', p.d1, ['Tap an edge or a face…', 'Edge or face']) + tick('f1', 'Other way', p.f1) + howFar(p, 1), true) + F.fold('d2', 'Direction 2', dirRow('d2', p.d2 || '', ['Tap an edge or a face…', 'Edge or face']) + (p.d2 ? tick('f2', 'Other way', p.f2) + howFar(p, 2) + tick('one2', 'Only the first one makes a row here, so it is an L and not a grid', p.one2) + '<button class="btn" data-cx="d2:">No second direction</button>' : '<p class="note">Choose a direction to make rows.</p>'), !!p.d2)
        : F.fold('d1', 'Steps', num('n', 'How many', p.n, 'Counting the first') + ['dx', 'dy', 'dz'].map((k, i) => num(k, `Step ${'XYZ'[i]} (${U()})`, show(p[k]))).join('') + num('n2', 'Rows', p.n2 || 1) + ['ex', 'ey', 'ez'].map((k, i) => num(k, `Row step ${'XYZ'[i]} (${U()})`, show(p[k] || 0))).join(''), true);
    }
    if (p.kind === 'cir') { const ax = p.axis, names = { Z: ['X', 'Y'], X: ['Y', 'Z'], Y: ['X', 'Z'] }[ax]; h += F.fold('axis', 'Around', dirRow('axis', ax, ['Tap a hole, a shaft or a round edge…', 'Round face']) + (names ? num('cx', `Axis at ${names[0]} (${U()})`, show(p.cx)) + num('cy', `Axis at ${names[1]} (${U()})`, show(p.cy)) : '') + tick('f1', 'Other way round', p.f1), true) + F.fold('num', 'How many', num('n', 'How many', p.n, p.b1 ? 'On each side, counting the first' : 'Counting the first') + sel('by', 'Angle', [['', 'Evenly over an angle'], ['step', 'From one to the next']], p.by) + (p.by === 'step' ? num('step', 'From one to the next °', p.step) : num('angle', 'Over an angle of °', p.angle, '360 = evenly all the way round')) + tick('b1', 'Both ways from the first', p.b1), true); }
    if (p.kind === 'mir') {
      h += F.fold('pl', 'Mirror plane', `<div class="secrow"><div class="seg">${[['YZ', 'Right'], ['XZ', 'Front'], ['XY', 'Top']].map(([k, l]) => btn('pl:' + k, p.pl === k, l, `${k} plane of the assembly`)).join('')}</div></div><button class="btn pk ${st.at === 'pl' ? 'on' : ''}" data-cat="pl">${typeof p.pl === 'object' ? `${esc(p.pl.what || 'Flat face')} · change` : st.at === 'pl' ? 'Or tap a flat face' : 'Use a flat face'}</button>` + num('off', `Moved over by (${U()})`, show(p.off || 0)), true);
      h += F.fold('how', 'How each copy is made', S.map(id => { const q = p.how?.[id] || {}, it = item(id), same = !it?.part || !q.ok || q.ok.length; return `<div class="grp">${esc(nm(id))}</div><div class="seg">${btn(`turn:${id}`, q.k !== 'opp', 'Same part, turned')}${it?.part ? btn(`opp:${id}`, q.k === 'opp', 'Opposite hand') : ''}</div><p class="note" style="margin:3px 0 6px">${q.wait ? 'Looking at its shape…' : q.k === 'opp' ? `Uses a new part, ${esc(A.partName(q.part) || 'the opposite hand')}. It follows the first when that changes.` : same ? 'It is the same on both sides, so the same part fits.' : 'It is not the same on both sides, so a turned one is not a true mirror image.'}</p>${q.k !== 'opp' ? `<button class="btn" data-cx="next:${id}">Turn it another way</button>` : ''}`; }).join(''), true);
    }
    if (p.kind !== 'mir') h += F.fold('skip', `Left out${out.size ? ` (${out.size})` : ''}`, `<p class="note" style="margin:0 0 6px">${out.size ? 'Copies ' + [...out].join(', ') + '. ' : ''}Tap a dot on the model to leave that copy out, or to bring it back.</p>${out.size ? '<button class="btn" data-cx="all:">Bring them all back</button>' : ''}`, true);
    return h + (st.err ? `<p class="merr">${esc(st.err)}</p>` : '');
  }
  function draw() {
    if (!st) return; const foc = document.activeElement?.dataset?.cn; box.classList.add('show'); document.body.classList.add('mating'); let h = '';
    if (st.p) { const [i, t] = { lin: ['lpattern', 'Linear pattern'], cir: ['cpattern', 'Circular pattern'], mir: ['mirror', 'Mirror parts'] }[st.p.kind]; h = cardHead(icon(i), t, [st.edit && ['data-cdo="del"', 'Delete'], ['data-cdo="no"', 'Cancel', 'no'], ['data-cdo="ok"', 'OK', 'ok']]) + patHTML(); }
    if (st.kind === 'copy') h = cardHead(icon('insertC'), 'Copy with mates', [['data-cdo="no"', st.n ? 'Done' : 'Cancel', 'no'], ['data-cdo="ok"', 'Copy', 'ok', st.rows.some(r => !r.same && !r.r)]]) + `<p class="note" style="margin:4px 0 8px">A copy of <b>${esc(nm(st.id))}</b>. For each mate, tap where the copy goes.</p>${st.rows.map((q, i) => { const o = q.m[q.mine === 'mov' ? 'fix' : 'mov'], M = A.MATES[q.m.type]; return `<div class="cmrow ${i === st.at ? 'on' : ''}"><button data-crow="${i}">${icon(M[1], '')}<span><b>${M[0]}</b><small>${q.same ? 'Same as the first' : q.r ? esc(`${q.r.what || 'Picked'}, ${nm(q.r.item)}`) : `now on ${esc(o?.item ? nm(o.item) : 'the assembly')}: tap the new place`}</small></span></button><label class="mchk"><input type="checkbox" data-csame="${i}" ${q.same ? 'checked' : ''}> Same as the first</label></div>`; }).join('')}`;
    if (st.kind === 'gap') h = cardHead(icon('distM'), 'Gaps between parts', [['data-cdo="ok"', 'Done', 'ok']]) + num('lim', `Closer than (${U()})`, show(st.lim)) + tick('all', `All parts${A.chosen().length > 1 ? `, not only the ${A.chosen().length} chosen` : ''}`, st.all) + tick('hid', 'Hidden parts too', st.hid) + `<button class="btn pri" data-cx="gap:" style="width:100%;margin:6px 0" ${st.busy ? 'disabled' : ''}>${st.busy ? 'Looking…' : 'List the gaps'}</button><p class="note" id="gapSay"></p>${st.busy ? '<button class="btn" data-cx="stop:">Stop</button>' : ''}<div id="gapRes">${st.L ? st.L.length ? `<ul class="pairs">${st.L.map((g, i) => `<li><button class="lnkb ${st.on === i ? 'on' : ''}" data-cgap="${i}">${esc(g.la)} ↔ ${esc(g.lb)}<span>${g.d < 1e-6 ? 'touching' : `${show(g.d)} ${U()}`}</span></button></li>`).join('')}</ul>${st.L.cut ? '<p class="note">Only the first 200 are listed.</p>' : ''}` : '<p class="note" style="color:var(--ok)">No two parts are closer than that without touching.</p>' : ''}</div><p class="note">Parts that touch are left out. Overlaps have their own check.</p>`;
    const y = box.scrollTop; box.innerHTML = h; box.scrollTop = y; if (foc) { const i = box.querySelector(`[data-cn="${foc}"]`); i?.focus({ preventScroll: true }); }
  }
  box.addEventListener('toggle', F.kept, true);
  box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') cancel(); if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); } });
  box.addEventListener('change', e => {
    if (!st) return; const d = e.target.dataset; if (d.csame != null) { const q = st.rows[+d.csame]; q.same = e.target.checked; const n = st.rows.findIndex(x => !x.same && !x.r); st.at = n < 0 ? st.rows.length : n; draw(); return; }
    if (d.cc) { if (st.p) { st.p[d.cc] = e.target.checked; push(); } else { st[d.cc] = e.target.checked; draw(); } return; }
    if (d.cs) { const p = st.p, k = d.cs, v = e.target.value; if (v) p[k] = v; else delete p[k]; if (k[0] === 'e' && v === 'len') p['L' + k[1]] ||= +(p['sp' + (k[1] === '1' ? '' : '2')] * Math.max(1, p['n' + (k[1] === '1' ? '' : '2')] - 1)).toFixed(6); if (k[0] === 'e') st.at = v === 'to' ? 'to' + k[1] : 'd' + k[1]; if (k === 'by' && v === 'step') p.step ??= +(Math.abs(p.angle) >= 360 ? p.angle / p.n : p.angle / (p.n - 1)).toFixed(4); push(); return; }
    if (d.cn) { const len = !['n', 'n2', 'angle', 'step'].includes(d.cn), v = len ? A.lenOf(e.target.value) : A.numOf(e.target.value); if (!isFinite(v)) { toast('Type a number'); draw(); return; } if (st.p) { const t = e.target.value.trim(), X = st.p.X ||= {}; if (/[a-z_]/i.test(t.replace(/\b\d+(\.\d+)?\s*(mm|cm|in|m|ft)\b|\d[eE][-+]?\d/g, ''))) X[d.cn] = { x: t, u: len ? A.UF() : 1 }; else delete X[d.cn]; if (!Object.keys(X).length) delete st.p.X; st.p[d.cn] = ['n', 'n2'].includes(d.cn) ? Math.max(1, Math.round(v)) : v; push(); } else { if (!(v > 0)) { toast('Type a gap above 0'); draw(); return; } st[d.cn] = v; draw(); } }
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !st) return; const d = b.dataset, p = st.p; if (document.activeElement?.matches?.('input') && box.contains(document.activeElement)) document.activeElement.blur(); if (!st) return;
    if (d.cdo) { if (d.cdo === 'ok') ok(); if (d.cdo === 'no') { if (st.kind === 'copy' && st.n) { shut(); A.redraw(); } else cancel(); } if (d.cdo === 'del') { const id = p.id; A.P.asm.pats = A.P.asm.pats.filter(q => q.id !== id); A.drop(i => i.pat === id); A.commit(); shut(); A.redraw(); } return; }
    if (d.cat) { st.at = d.cat; draw(); return; } if (d.csx) { p.srcs = p.srcs.filter(q => q !== d.csx); push(); return; } if (d.csel) { A.lit([d.csel]); return; } if (d.crow) { st.at = +d.crow; const q = st.rows[st.at]; q.r = null; q.same = false; draw(); return; } if (d.cgap) { lightGap(+d.cgap); return; }
    if (d.cx) { const i = d.cx.indexOf(':'), k = d.cx.slice(0, i), v = d.cx.slice(i + 1); if (k === 'gap') { findGaps(); return; } if (k === 'stop') { A.stop(); return; } if (k === 'all') p.skip = ''; else if (k === 'turn') p.how[v] = { ...p.how[v], k: 'turn' }; else if (k === 'opp') opposite(v); else if (k === 'next') p.how[v].a = ((p.how[v].a ?? 0) + 1) % 3; else { p[k] = v; st.at = k; if (k === 'd2' && v && !(p.n2 > 1)) p.n2 = 2; if (k === 'd2' && !v) { p.n2 = 1; st.at = 'd1'; } } push(); }
  });
  return { look: it => A.sameSides(it), opp: it => A.oppPart(it), get on() { return !!st; }, get st() { return st; }, pattern, copyWith, gaps, tapped, cancel, ok, close: () => { if (st) cancel(); }, draw };
}
