// Mating by hand: tap two things and the part moves there at once. Only the mates that make sense for those two are offered,
// the likeliest one is already chosen, and the panel says what the part can still do afterwards.
import * as THREE from 'three';
import { itemsOf } from './mates.js';
export const MATES = {
  face: ['Coincident', 'faceM', 'Two faces touch, or an edge or corner sits on something'], axis: ['Concentric', 'axisM', 'Round things share one centre line'], dist: ['Distance', 'distM', 'Keep them this far apart'], ang: ['Angle', 'angM', 'Keep them at this angle'], par: ['Parallel', 'parM', 'Same direction, any distance'], perp: ['Perpendicular', 'perpM', 'Square to each other'], tan: ['Tangent', 'tanM', 'A round face just touches'], lock: ['Lock', 'lockM', 'Move as one'],
  width: ['Width', 'widthM', 'Centre a tab in a gap'], sym: ['Symmetric', 'symM', 'Mirror each other about a plane'], hinge: ['Hinge', 'hingeM', 'Swings, and nothing else'], slot: ['Slot', 'slotM', 'A pin or bolt in a slot'], gear: ['Gear', 'gearV', 'One turns the other'], rack: ['Rack and pinion', 'rackM', 'Turning becomes sliding'], screw: ['Screw', 'thread', 'Turning moves it along']
};
const COL = [0x2f7fe0, 0xc2459a, 0x2f7fe0, 0xc2459a], STD = ['face', 'axis', 'dist', 'ang', 'par', 'perp', 'tan', 'lock'], MORE = ['width', 'sym', 'hinge', 'slot', 'gear', 'rack', 'screw'];
const SLOTS = {
  width: [['mov', 'side', 'One side of the tab'], ['mov2', 'flat', 'Its other side'], ['fix', 'flat', 'One side of the gap'], ['fix2', 'flat', 'The other side of the gap']],
  sym: [['mov', 'any', 'A face, edge or corner'], ['fix', 'any', 'The matching one on the other part'], ['mid', 'flat', 'What is in the middle: a flat face or a plane']],
  hinge: [['mov', 'round', 'The hole or pin of the part that swings'], ['fix', 'round', 'The pin or hole it swings on'], ['mov2', 'flat', 'A flat side of the part that swings'], ['fix2', 'flat', 'The flat side it sits against']],
  slot: [['mov', 'round', 'The pin or bolt'], ['fix', 'round', 'A round end of the slot'], ['fix2', 'round', 'The other round end']],
  gear: [['mov', 'round', 'The gear that is turned: tap its bore'], ['fix', 'round', 'The gear that turns it: tap its bore']], rack: [['mov', 'line', 'The rack: tap an edge along it'], ['fix', 'round', 'The pinion: tap its bore']],
  screw: [['mov', 'round', 'The screw'], ['fix', 'round', 'The nut or threaded hole']], lock: [['mov', 'comp', 'The part to hold'], ['fix', 'comp', 'The part it holds on to']]
};
const PLANES = { Front: ['plane', [0, -1, 0]], Top: ['plane', [0, 0, 1]], Right: ['plane', [1, 0, 0]], 'X axis': ['line', [1, 0, 0]], 'Y axis': ['line', [0, 1, 0]], 'Z axis': ['line', [0, 0, 1]], Origin: ['point', null] };
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), POSE = ['x', 'y', 'z', 'rx', 'ry', 'rz'], lineLike = r => r.k === 'line' || r.k === 'axis';

export function mateui(A) {
  const { $, esc, icon } = A, box = $('#mateBox'), items = () => A.P.asm.items, item = id => items().find(i => i.id === id), live = () => items().filter(i => !i.sup), { fit, settle, begin, freedom, reading } = A.FX, kids = () => A.FX.kids(live());
  let st = null, seq = 0; const lid = r => r.path ? r.item + '/' + r.path : r.item;
  const nm = id => { if (!id) return 'Assembly'; const it = item(id); return it ? A.itemName(it) : '(removed)'; };
  const usable = m => !m.sup && !m.bad && itemsOf(m).every(id => { const i = item(id); return i && !i.sup; }), others = () => (A.P.asm.mates || []).filter(m => m !== st?.edit && usable(m));
  const save = () => ({ pose: new Map([...items().map(i => [i.id, i]), ...kids()].map(([id, i]) => [id, POSE.map(k => i[k])])), al: (A.P.asm.mates || []).map(m => [m, m.al, m.flip]) }), load = b => { for (const [id, i] of [...items().map(q => [q.id, q]), ...kids()]) { const p = b.pose.get(id); if (p) POSE.forEach((k, j) => { i[k] = p[j]; }); } for (const [m, al, f] of b.al) { if (al === undefined) delete m.al; else m.al = al; m.flip = f; } };
  const len = v => +(v / A.UF()).toFixed(A.UF() > 1 ? 4 : 3);

  // ---------------- what fits two picks, the likeliest first ----------------
  function can(a, b) {
    if (!a || !b) return []; const pl = r => r.k === 'plane', cyl = r => (r.k === 'axis' && !r.circ && r.r) || r.k === 'ball', dir = r => !!r.n, one = (f, g) => (f(a) && g(b)) || (f(b) && g(a)), round = lineLike(a) && lineLike(b) && (a.k === 'axis' || b.k === 'axis'), touch = one(cyl, r => pl(r) || r.k === 'line' || cyl(r)), o = [];
    if (round) o.push('axis'); if (!round || (a.circ && b.circ)) o.push('face'); if (touch) o.push('tan'); o.push('dist'); if (dir(a) && dir(b)) o.push('ang', 'par', 'perp'); o.push('lock');
    const first = a.circ && b.circ ? 'face' : round ? 'axis' : touch && one(cyl, pl) ? 'tan' : 'face'; return [first, ...STD.filter(k => k !== first && o.includes(k))];
  }
  // ---------------- reading a tap ----------------
  const good = (r, want) => !!r && (want === 'any' || (want === 'flat' ? r.k === 'plane' : want === 'side' ? r.k === 'plane' || (r.k === 'axis' && !r.circ) : want === 'round' ? r.k === 'axis' : want === 'line' ? lineLike(r) : false));
  const MISS = { flat: 'Tap a flat face', side: 'Tap a flat or round face', round: 'Tap something round: a hole, a shaft or a round edge', line: 'Tap a straight edge' };
  async function read(hit, want, reach) {
    const lid = hit.object.userData.id, id = A.topId(lid), path = lid === id ? null : lid.slice(id.length + 1), it = A.leaf(lid), pt = it && A.P.parts.find(p => p.id === it.part), B = path && A.rel(lid); if (!pt) return null; if (want === 'comp') { const kid = path && A.FX.moving(items().find(i => i.id === id))?.get(path.split('/')[0]); return { item: id, ...(kid ? { path: kid.id, p: [+kid.x || 0, +kid.y || 0, +kid.z || 0] } : { p: [0, 0, 0] }), k: 'comp', what: 'Whole part', alt: {} }; } const loc = A.localRef(hit), touch = matchMedia('(pointer:coarse)').matches; let R = null;
    if (pt.kind !== 'mesh') { const r = await A.K.call({ kind: 'mateRefs', doc: A.docS(pt, it.cfg), meshes: A.meshesFor(pt.doc), q: loc.pL.toArray(), tol: (reach || (touch ? 14 : 8)) * A.V.mmPerPx(hit.point) }); if (r.refs) { R = r.refs; const k = A.keyFor(pt, it.cfg); for (const q of Object.values(R)) { if (q.p) q.key = k; if (q.end) q.end.key = k; } } }
    if (!R) { const ax = A.cylAxis(loc.it, loc.tri); R = { face: ax ? { k: 'axis', p: ax.c.toArray(), n: ax.d.toArray(), r: ax.r, what: 'Round face' } : { k: 'plane', p: loc.pL.toArray(), n: loc.nL.toArray(), what: 'Flat face' } }; }
    const px = A.V.mmPerPx(hit.point), lim = touch ? { point: 8, edge: 5.5 } : { point: 6, edge: 4.5 }, sure = k => good(R[k], want) && (k === 'face' || R[k].d <= lim[k] * px), any = k => good(R[k], want), pick = ['point', 'edge', 'face'].find(sure) || ['face', 'edge', 'point'].find(any); if (!pick) return { miss: MISS[want] || 'Nothing to hold on to there' }; for (const k in R) if (!good(R[k], want)) delete R[k]; if (path) for (const q of Object.values(R)) lift(q, B, path); return { ...R[pick], item: id, alt: R, as: pick };
  }
  // something on a part inside a subassembly, told in the subassembly's own axes
  const lift = (q, B, path) => { const at = p => [0, 1, 2].map(i => B.R[3 * i] * p[0] + B.R[3 * i + 1] * p[1] + B.R[3 * i + 2] * p[2] + B.t[i]), run = a => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) o.set(at([a[i], a[i + 1], a[i + 2]]), i); return o; }; q.path = path; q.p = at(q.p); if (q.n) q.n = at(q.n).map((v, i) => v - B.t[i]); delete q.key; for (const k of ['line', 'tri']) if (q[k]) q[k] = run(q[k]); if (q.end) lift(q.end, B, path); };
  async function tapped(hit) {
    if (!st) return; if (!hit || !hit.object) return; const S = slots(), i = st.at, my = ++seq; let r; try { r = await read(hit, S[i][1]); } catch (e) { A.toast(e.message); return; } if (!st || my !== seq || !r) return; if (r.miss) { A.toast(r.miss); return; }
    put(i, r);
  }
  // put a screw, nut or washer into the hole at a spot on the screen: its rim meets the rim of the hole, its head on the outside
  async function seat(at, id, q) {
    const px = [0, 8, 16, 28, 44, 64], mine = A.V.pickables.filter(c => c.userData.id && A.topId(c.userData.id) === id), glass = mine.map(c => c.userData.glass), dir = A.V.camera.getWorldDirection(new THREE.Vector3()), seen = []; mine.forEach(c => { c.userData.glass = true; });
    try {
      for (const r of px) for (let k = 0; k < (r ? 8 : 1); k++) { const h = A.V.raycast({ clientX: at[0] + r * Math.cos(k * Math.PI / 4), clientY: at[1] + r * Math.sin(k * Math.PI / 4) }); if (!h?.object || h.plane || A.topId(h.object.userData.id) === id || !h.face) continue; const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(dir) > -0.05 || seen.some(s => s.o === h.object && s.n.dot(n) > 0.9999 && Math.abs(s.h.point.clone().sub(h.point).dot(n)) < 0.02)) continue; seen.push({ o: h.object, n, h }); }
      const b = A.V.host.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((at[0] - b.left) / b.width * 2 - 1, -(at[1] - b.top) / b.height * 2 + 1), A.V.camera);
      for (const s of seen.slice(0, 10)) {
        const p = rc.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(s.n, s.h.point), new THREE.Vector3()); if (!p) continue; const r = await read({ ...s.h, point: p }, 'any', 60), f = r?.alt?.face; let e = r?.alt?.edge; if (!e?.circ || f?.k !== 'plane' || Math.abs(dot(e.n, f.n)) < 0.999) continue;
        const it = items().find(i => i.id === id), pt = A.P.parts.find(x => x.id === it.part), big = pt.lib && ['hex', 'socket'].includes(pt.lib.k) && parseFloat(pt.lib.s.slice(1)), h = items().find(i => i.id === r.item), hp = h && A.P.parts.find(x => x.id === h.part);
        if (big && 2 * e.r > 1.3 * big && hp?.doc && hp.kind !== 'mesh' && !r.path) try { // the rim of a counterbore: go down to its floor
          const q2 = (await A.K.call({ kind: 'stepIn', doc: A.docS(hp, h.cfg), meshes: A.meshesFor(hp.doc), ring: { p: e.p, n: e.n, r: e.r }, lo: 0.95 * big, hi: 1.3 * big })).q, d = q2 && (await A.K.call({ kind: 'mateRefs', doc: A.docS(hp, h.cfg), meshes: A.meshesFor(hp.doc), q: q2, tol: 0.4 })).refs?.edge; if (d?.circ && 2 * d.r <= 1.3 * big) e = { ...d, key: e.key }; } catch (x) { }
        const own = (await A.K.call({ kind: 'mateRefs', doc: A.docS(pt, it.cfg), meshes: A.meshesFor(pt.doc), q: Array.isArray(q[0]) ? q.reduce((a, b) => Math.abs(Math.hypot(a[0], a[1]) - e.r) <= Math.abs(Math.hypot(b[0], b[1]) - e.r) ? a : b) : q, tol: 0.6 })).refs?.edge; if (!own?.circ) return null;
        const clean = ({ alt, as, line, tri, end, at, d, ...x }) => x, m = { id: A.uid(), type: 'face', mov: { ...clean(own), item: id, key: A.keyFor(pt, it.cfg) }, fix: { ...clean(e), item: r.item }, al: Math.sign(own.n[2] || 1) * Math.sign(dot(e.n, f.n) || 1) };
        const P0 = save(), res = fit(m, live(), others()); if ([...res.bad.keys()].some(o => !o.bad)) { load(P0); continue; } (A.P.asm.mates ||= []).push(m); A.pats(); return { m, host: r.item, d: 2 * e.r };
      }
    } finally { mine.forEach((c, i) => { c.userData.glass = glass[i]; }); } return null;
  }
  const slots = () => SLOTS[st.type] && !STD.slice(0, 7).includes(st.type) ? SLOTS[st.type] : [['mov', 'any', 'What to move: tap a face, edge or corner'], ['fix', 'any', 'Where it goes: tap another part']];
  function put(i, r) {
    const S = slots(), key = S[i][0], pk = st.picks, grp = k => k === 'mid' ? 'mid' : k.replace('2', ''), mate = { mov: 'fix', fix: 'mov' }[grp(key)]; undo();
    if (key === 'mid' && st.picks.mov && r.item && [pk.mov?.item, pk.fix?.item].includes(r.item)) { A.toast('Tap a face on a third part, or choose one of the assembly planes'); return; }
    if (mate) { const o = pk[mate] || pk[mate + '2']; if (o && o.item === r.item) { if (!S.some(([k]) => k === grp(key) + '2')) { pk[mate] = r; delete pk[key]; st.at = S.findIndex(([k]) => k === key); st.say = 'Same part, so I changed the first pick. Now tap another part.'; draw(); return; } A.toast('That is the same part. Tap the other one'); return; } const own = pk[grp(key)] && grp(key) !== key ? pk[grp(key)] : null; if (own && own.item !== r.item) { A.toast('Tap the same part as before: ' + nm(own.item)); return; } }
    if (key.endsWith('2') && st.type !== 'slot') { const o = pk[key.slice(0, -1)]; if (o?.k === 'plane' && r.k === 'plane' && ['width'].includes(st.type) && Math.abs(dot(o.n, r.n)) < 0.9999) { A.toast('Tap the face parallel to the first one'); return; } }
    pk[key] = r; st.say = ''; if (st.type === 'slot' && key === 'fix' && r.end) pk.fix2 = { ...r.end, item: r.item }; if (st.type === 'width' && key === 'mov' && r.k === 'axis') pk.mov2 = { skip: true, item: r.item };
    const next = S.findIndex(([k]) => !pk[k]); st.at = next < 0 ? S.length - 1 : next; if (next < 0) { if (!st.type || st.auto) { const o = can(pk.mov, pk.fix); st.type = st.want && o.includes(st.want) ? st.want : o[0]; st.auto = true; guess(); } else make(); } else draw();
  }
  // ---------------- trying it ----------------
  function undo() { if (st?.base) load(st.base); st.m = null; st.err = ''; }
  // the likeliest mate first; if the mates already there rule it out, the next one that does work
  function guess() { if (st.type === 'lock') { make(); return; } const O = can(st.picks.mov, st.picks.fix), first = st.type; if (!st.want) for (const k of [first, ...O.filter(k => k !== first && ['face', 'axis', 'tan'].includes(k))]) { const P0 = save(); load(st.base); st.type = k; const ok = make(false, true); load(P0); if (ok) { make(); return; } } st.type = first; make(); }
  function make(keep, dry) {
    const pk = st.picks, S = slots(); if (S.some(([k]) => !pk[k])) { if (dry) return false; draw(); return; } const P0 = save(); load(st.base);
    const clean = r => { const { alt, as, line, tri, end, at, d, skip, what, ...q } = r; return { ...q, what }; }; let m = keep && st.m; if (!m) {
      m = { id: st.edit?.id || A.uid(), type: st.type }; for (const [k] of S) if (!pk[k].skip) m[k] = clean(pk[k]);
      if (STD.includes(m.type)) { // the part that is free to move is the one that moves
        const F = freedom(live(), others()), f = id => { const i = id && item(id); return !i || i.fixed ? -1 : F.get(id)?.n ?? 6; }; if (f(m.mov.item) < 0 || (f(m.mov.item) === 0 && f(m.fix.item) > 0) || (f(m.fix.item) === 6 && f(m.mov.item) < 6)) [m.mov, m.fix] = [m.fix, m.mov]; if (f(m.mov.item) < 0) { st.m = null; if (dry) return true; st.err = 'Both parts are fixed in place. Float one of them first.'; draw(); return; } }
      if (m.type === 'dist') { begin(m, live()); m.off = Math.abs(+(reading(m, live()) / A.UF()).toFixed(A.UF() > 1 ? 3 : 2)) * A.UF(); } if (m.type === 'ang') { begin(m, live()); m.ang = Math.round(Math.abs(reading(m, live())) * 10) / 10; }
      if (m.type === 'gear') { m.za = A.teethOf(lid(m.mov)) || 20; m.zb = A.teethOf(lid(m.fix)) || 20; } if (m.type === 'screw') m.pitch = 2 * A.UF(); if (m.type === 'rack') m.dia = A.pitchDia(lid(m.fix)) || 2 * (m.fix.r || 10);
    }
    let r; if (keep) { r = settle(live(), [...others(), m], { mover: m.mov.item });
      const wrong = q => q.bad.has(m) || [...q.bad.keys()].some(o => !o.bad), two = itemsOf(m), axes = others().filter(o => o.al && o.type === 'axis' && itemsOf(o).every(i => two.includes(i))); if (wrong(r) && axes.length) { // the shaft has to turn round in its hole as well
        const P2 = save(); load(st.base); axes.forEach(o => { o.al = -o.al; }); const q = settle(live(), [...others(), m], { mover: m.mov.item }); if (!wrong(q)) r = q; else load(P2); } if (!r.ok && !r.bad.has(m)) r.fresh = [...r.bad.keys()]; } else r = fit(m, live(), others()); if (dry) return !(r.bad.has(m) || [...r.bad.keys()].some(o => !o.bad)); A.pats(); st.m = m; const bad = r.bad.has(m) || [...r.bad.keys()].some(o => !o.bad); st.err = bad ? 'This does not work together with ' + clash(m) : ''; if (bad) { load(st.base); st.m = m; }
    glide(P0); draw();
  }
  function clash(m) { const L = others().filter(o => itemsOf(o).some(i => itemsOf(m).includes(i))); const b = save(); let who = null; for (const o of L) { load(st.base); const c = { ...m }; const r = fit(c, live(), others().filter(q => q !== o)); if (!r.bad.size) { who = o; break; } } load(b); return who ? `“${title(who)}”. Suppress or change that one, or pick something else.` : 'the mates already there.'; }
  const title = m => `${MATES[m.type][0]}: ${nm(m.mov.item)}, ${nm(m.fix?.item)}`;
  function glide(P0) { // show the move rather than jump
    const P1 = save(), cut = glide.busy /* the move before this one was cut short, so parts can be shown half way */, T = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 260, t0 = performance.now(), my = ++glide.n; const step = () => { if (my !== glide.n) return; const k = T ? Math.min(1, (performance.now() - t0) / T) : 1, e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k); glide.busy = k < 1; A.blend(P0.pose, P1.pose, e, cut); marks(); if (k < 1) requestAnimationFrame(step); }; step();
  } glide.n = 0;
  // ---------------- picture ----------------
  function marks() { if (!A.V) return; A.V.hi(st ? slots().map(([k], i) => { const r = st.picks[k]; if (!r || r.skip) return null; const it = r.item && item(r.item); return { k: r.k, tri: r.k === 'comp' ? null : r.tri, line: r.line, p: r.p, plane: r.plane, n: r.n, col: COL[k === 'mid' ? 0 : k.startsWith('mov') ? 0 : 1], M: it ? A.shown(it.id) : null }; }).filter(Boolean) : []); }
  const freeText = id => { const i = item(id); if (!i) return ''; if (i.fixed) return `${nm(id)} is fixed.`; const f = (st ? freedom(live(), [...others(), ...(st.m && !st.err ? [st.m] : [])]) : A.dofs()).get(id); if (!f) return ''; if (!f.n) return `${nm(id)} is fully held.`; if (f.n === 6) return `${nm(id)} is free to move.`; const w = []; if (f.slide) w.push(f.slide > 1 ? `slide ${f.slide} ways` : 'slide'); if (f.turn) w.push(f.turn > 1 ? `turn ${f.turn} ways` : 'turn'); return `${nm(id)} can still ${w.join(' and ')}.`; };
  function draw() {
    box.classList.toggle('show', !!st); document.body.classList.toggle('mating', !!st); if (!st) { marks(); A.done(); return; } const S = slots(), pk = st.picks, m = st.m, full = S.every(([k]) => pk[k]), cur = S[st.at], ty = st.type;
    const chip = ([k, , l], i) => { const r = pk[k]; if (r?.skip) return ''; return `<button class="mchip c${k === 'mid' ? 2 : k.startsWith('mov') ? 0 : 1} ${r ? 'has' : ''} ${i === st.at && !(full && !st.re) ? 'on' : ''}" data-mk="${i}"><i>${i + 1}</i><span>${r ? `<b>${esc(r.what || 'Picked')}</b>${esc(nm(r.item))}` : esc(l)}</span></button>`; };
    const last = pk[S[full ? st.at : Math.max(0, st.at - 1)]?.[0]], alts = last?.alt && Object.keys(last.alt).length > 1 ? `<div class="mseg" role="group" aria-label="What to use there">${['face', 'edge', 'point'].filter(k => last.alt[k]).map(k => `<button data-malt="${k}" class="${last.as === k ? 'on' : ''}">${{ face: 'Face', edge: 'Edge', point: 'Corner' }[k]}</button>`).join('')}</div>` : '';
    const tiles = full && STD.includes(ty) && ty !== 'lock' || (full && st.auto) ? `<div class="mtiles">${can(pk.mov, pk.fix).map(k => tile(k, k === ty)).join('')}</div>` : '';
    const head = st.edit ? 'Edit mate' : ty && !st.auto ? MATES[ty][0] : 'Mate', did = st.added && !Object.keys(pk).length;
    box.innerHTML = `<div class="mhd"><b>${head}</b><span class="sp"></span>${st.edit ? '<button class="btn" data-mdo="del">Delete</button>' : ''}<button class="btn no" data-mdo="no">${did ? 'Done' : 'Cancel'}</button><button class="btn ok" data-mdo="ok" ${m && !st.err ? '' : 'disabled'}>${st.edit ? 'OK' : 'Add'}</button></div>
      ${st.say ? `<p class="msay">${esc(st.say)}</p>` : ''}<div class="mchips n${S.length}">${S.map(chip).join('')}</div>${alts}${tiles}${m ? vals(m) : ''}${st.err ? `<p class="merr">${esc(st.err)}</p>` : m && full ? `<p class="mfree">${esc([...new Set([m.mov.item])].map(freeText).join(' '))}</p>` : ''}
      ${full ? '' : `<details class="mdet" ${st.pl ? 'open' : ''}><summary>Use a plane, an axis or the origin</summary><div class="mplanes"><select id="mPlOf" aria-label="Whose planes"><option value="">Assembly</option>${live().map(i => `<option value="${i.id}" ${i.id === st.plOf ? 'selected' : ''}>${esc(nm(i.id))}</option>`).join('')}</select>${Object.keys(PLANES).map(k => `<button class="btn" data-mpl="${k}">${k}</button>`).join('')}</div></details>`}
      ${!Object.keys(pk).length && !st.edit ? `<details class="mdet" ${st.more ? 'open' : ''}><summary>Mates that move: hinge, gear, slot and others</summary><div class="mtiles more">${[...MORE, 'lock'].map(k => tile(k, k === ty, 1)).join('')}</div></details>` : ''}`;
    marks(); A.V?.render();
  }
  const tile = (k, on, big) => `<button data-mt="${k}" class="${on ? 'on' : ''}" title="${esc(MATES[k][2])}">${icon(MATES[k][1], '')}<span>${MATES[k][0]}</span>${big ? `<small>${esc(MATES[k][2])}</small>` : ''}</button>`;
  function vals(m) {
    const num = (k, l, v, u) => `<label class="mnum"><span>${l}</span><input data-mv="${k}" value="${v}" inputmode="decimal" autocomplete="off"><em>${u}</em></label>`, b = (k, l) => `<button class="btn" data-mf="${k}">${l}</button>`, chk = (k, l, on) => `<label class="mchk"><input type="checkbox" data-mc="${k}" ${on ? 'checked' : ''}> ${l}</label>`, U = A.UL(), t = m.type; let h = '', side = '';
    const plane = m.mov.k === 'plane' || m.fix?.k === 'plane' || !m.mov.k, both = (m.mov.k === 'plane' || !m.mov.k || m.mov.circ) && (m.fix?.k === 'plane' || !m.fix?.k || m.fix?.circ);
    if (t === 'dist' || (t === 'face' && (m.off || m.lim))) { h = m.lim ? num('lo', 'From', len(m.lim[0]), U) + num('hi', 'to', len(m.lim[1]), U) : num('off', t === 'dist' ? 'Distance' : 'Offset', len(m.off || 0), U); side = (plane && t === 'dist' ? b('flip', 'Other side') : '') + (both ? b(t === 'dist' ? 'al' : 'flip', 'Turn it round') : '') + chk('lim', 'Can move between two limits', !!m.lim); }
    if (t === 'face' && !m.off && !m.lim) side = both ? b(m.mov.circ && m.fix.circ ? 'al' : 'flip', 'Flip') : lineLike(m.mov) && lineLike(m.fix) ? b('al', 'Turn it round') : '';
    if (t === 'ang') { h = m.alim ? num('alo', 'From', +m.alim[0].toFixed(3), '°') + num('ahi', 'to', +m.alim[1].toFixed(3), '°') : num('ang', 'Angle', +(m.ang ?? 90), '°'); side = b('flip', 'Other way') + chk('alim', 'Can move between two limits', !!m.alim); }
    if (t === 'axis') side = (m.mov.n && m.fix.n ? b('al', 'Turn it round') : '') + chk('spin', 'Stop it turning', m.lockR != null); if (t === 'par' || t === 'width' || t === 'slot') side = b('al', 'Turn it round'); if (t === 'perp' && (m.mov.k === 'plane') !== (m.fix.k === 'plane')) side = b('al', 'Turn it round'); if (t === 'tan') side = b('flip', plane ? 'Other side' : m.flip ? 'Outside' : 'Inside');
    if (t === 'hinge') { if (m.alim) h = num('alo', 'From', +m.alim[0].toFixed(3), '°') + num('ahi', 'to', +m.alim[1].toFixed(3), '°'); side = b('al', 'Turn it round') + chk('alim', 'Swings between two limits', !!m.alim); }
    if (t === 'slot') { side = `<select data-mv="at" aria-label="Where in the slot"><option value="">Free to slide</option><option value="mid" ${m.at === 'mid' ? 'selected' : ''}>In the middle</option><option value="dist" ${m.at === 'dist' ? 'selected' : ''}>At a distance</option></select>` + (m.at === 'dist' ? num('off', 'From the first end', len(m.off || 0), U) : '') + side; }
    if (t === 'gear') { h = num('za', 'Teeth, turned', m.za, '') + num('zb', 'Teeth, turning it', m.zb, ''); side = chk('same', 'Same direction (belt or inside gear)', !!m.same); } if (t === 'rack') { h = num('dia', 'Pitch diameter', len(m.dia), U); side = b('flip', 'Reverse'); } if (t === 'screw') { h = num('pitch', 'Travel per turn', len(m.pitch), U); side = b('flip', m.flip ? 'Right hand' : 'Left hand'); }
    return h || side ? `<div class="mvals">${h}${side}</div>` : '';
  }
  // ---------------- buttons ----------------
  const D = e => e.target.closest('button')?.dataset || {};
  box.addEventListener('click', e => {
    if (!st) return; const d = D(e);
    if (d.mk != null) { st.at = +d.mk; st.re = true; draw(); return; } if (d.malt) { const S = slots(), full = S.every(([k]) => st.picks[k]), k = S[full ? st.at : Math.max(0, st.at - 1)][0], r = st.picks[k]; undo(); st.picks[k] = { ...r.alt[d.malt], item: r.item, alt: r.alt, as: d.malt }; if (full) { const o = can(st.picks.mov, st.picks.fix); if (st.auto) { st.type = o[0]; guess(); } else make(); } else draw(); return; }
    if (d.mt) { const more = MORE.includes(d.mt) || d.mt === 'lock'; if (more && !(st.auto && d.mt === 'lock')) { undo(); if (!st.auto && st.type === d.mt) { st.type = null; st.auto = true; } else { st.type = d.mt; st.auto = false; st.picks = {}; st.at = 0; st.more = false; } draw(); return; } undo(); st.type = d.mt; st.want = d.mt; if (d.mt === 'lock') { st.auto = true; } make(); return; }
    if (d.mpl) { const id = $('#mPlOf').value || null, [k, n] = PLANES[d.mpl], S = slots(), w = S[st.at][1], r = { item: id, k, p: [0, 0, 0], ...(n ? { n } : {}), what: d.mpl, plane: k === 'plane' ? A.span() : k === 'line' ? A.span() : 0, alt: {} }; if (w === 'comp') { A.toast('Tap a part'); return; } if (!good(r, w === 'line' ? 'line' : w)) { A.toast(MISS[w] || 'That cannot be used here'); return; } st.pl = true; st.plOf = id; put(st.at, r); return; }
    if (d.mf) { const m = st.m; m.set = true; if (d.mf === 'al') { m.al = -(m.al || 1); } else m.flip = !m.flip; if (m.type === 'screw' || m.type === 'rack') { delete m.a0; load(st.base); begin(m, live()); } make(true); return; }
    if (d.mdo === 'ok') ok(); if (d.mdo === 'no') stop(); if (d.mdo === 'del') { const m = st.edit; load(st.base); st = null; A.P.asm.mates = A.P.asm.mates.filter(q => q !== m); A.changed(); draw(); }
  });
  box.addEventListener('change', e => {
    if (!st) return; const c = e.target.dataset.mc, v = e.target.dataset.mv, m = st.m; if (e.target.id === 'mPlOf') { st.plOf = e.target.value; st.pl = true; return; } if (!m) return; const u = A.UF();
    if (c) { const on = e.target.checked; if (c === 'lim') { if (on) { const x = m.off || 0; m.lim = [x, x + 20 * u]; } else { m.off = +reading(m, live()).toFixed(4); delete m.lim; delete m.limX; } } if (c === 'alim') { if (on) { const x = m.type === 'ang' ? m.ang ?? 90 : 0; m.alim = m.type === 'ang' ? [x, x + 45] : [-45, 45]; } else { if (m.type === 'ang') m.ang = +reading(m, live()).toFixed(2); delete m.alim; } } if (c === 'spin') { if (on) m.lockR = A.spinNow(m); else delete m.lockR; } if (c === 'same') { if (on) { m.same = true; delete m.c0; begin(m, live()); } else { delete m.same; delete m.c0; } } make(true); return; }
    if (v) { if (v === 'at') { if (e.target.value) m.at = e.target.value; else delete m.at; make(true); return; } const ang = ['ang', 'alo', 'ahi'].includes(v), cnt = v === 'za' || v === 'zb', x = ang ? A.numOf(e.target.value) : cnt ? Math.round(+e.target.value) : A.lenOf(e.target.value); if (!isFinite(x) || (cnt && x < 1) || (['dia', 'pitch'].includes(v) && x <= 0)) { A.toast('That is not a number I can use'); draw(); return; }
      if (v === 'lo' || v === 'hi') { m.lim[v === 'lo' ? 0 : 1] = x; delete m.limX; } else if (v === 'alo' || v === 'ahi') m.alim[v === 'alo' ? 0 : 1] = x; else if (v === 'off' && m.type === 'dist' && x < 0) { m.flip = !m.flip; m.off = -x; } else m[v] = x; if (v === 'pitch') { delete m.pitchX; delete m.a0; load(st.base); begin(m, live()); } make(true); }
  });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.dispatchEvent(new Event('change', { bubbles: true })); if (st?.m && !st.err) ok(); } });
  box.addEventListener('focusin', e => { if (e.target.matches('.mnum input')) e.target.select(); });
  box.addEventListener('toggle', e => { if (!st) return; if (e.target.querySelector?.('.mplanes')) st.pl = e.target.open; else if (e.target.matches?.('.mdet')) st.more = e.target.open; }, true);
  function ok() { const m = st?.m; if (!m || st.err) return false; const L = A.P.asm.mates || (A.P.asm.mates = []); delete m.bad; if (st.edit) { L[L.indexOf(st.edit)] = m; } else L.push(m); const t = `${MATES[m.type][0]} ${st.edit ? 'changed' : 'added'}. `, e = st.edit; const say = t + freeText(m.mov.item) + (e ? '' : ' Tap two more things, or press Done.'); A.changed(); if (e) { st = null; draw(); A.toast(say); return true; } st = { picks: {}, at: 0, type: null, auto: true, added: true, say, base: save() }; draw(); return true; }
  function stop() { if (!st) return; const was = save(); load(st.base); st = null; glide(was); draw(); }
  function start(type) { if (st) { if (st.edit) stop(); else if (type && MORE.includes(type)) { undo(); } } st = { picks: {}, at: 0, type: type && (MORE.includes(type) || type === 'lock') ? type : null, want: type, auto: !(type && (MORE.includes(type) || type === 'lock')), base: save() }; if (live().length < 2) { st = null; A.toast('Insert at least two parts first'); draw(); return; } A.begin(); draw(); }
  function edit(m) { if (st) stop(); st = { edit: m, type: m.type, auto: false, picks: {}, at: 0, base: save() }; for (const [k] of slots()) st.picks[k] = m[k] ? { ...m[k], what: m[k].what || (m.type === 'lock' ? 'Whole part' : { plane: 'Flat face', axis: 'Round face', line: 'Edge', point: 'Corner', ball: 'Ball' }[m[k].k] || (['axis', 'screw', 'gear'].includes(m.type) ? 'Round face' : 'Flat face')), alt: {} } : { skip: true }; st.at = slots().length - 1; st.m = JSON.parse(JSON.stringify({ ...m, bad: undefined })); st.err = m.bad || ''; A.begin(); draw(); for (const [k] of slots()) { const r = st.picks[k], it = r.item && A.leaf(lid(r)), pt = it && A.P.parts.find(p => p.id === it.part), my = st; if (pt && pt.kind !== 'mesh' && r.p && r.k !== 'comp') A.outline(pt, it, r).then(q => { if (q && st === my) { if (r.path) lift(q, A.rel(lid(r)), r.path); r.line = q.line; r.tri = q.tri; marks(); A.V.render(); } }, () => { }); } }
  return { tapped, seat, start, stop, edit, ok, title, freeText, get on() { return !!st; }, get st() { return st; }, marks, redraw: draw, usable };
}
