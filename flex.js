// Flexible subassemblies: the parts inside keep moving the way their own mates allow, so a shaft of a gearbox turns the whole machine.
// For the solver, a flexible component becomes its frame (everything inside that is fixed) plus its moving parts, with the inner mates in front of the outer ones.
import * as S from './mates.js';
import { poseM, after, inv, at, along, pathAt } from './subs.js';
const REFS = ['mov', 'mov2', 'fix', 'fix2', 'mid'], DER = ['tr', 'al', 'flip', 'ax', 'rel', 'a0', 'l0', 'k0', 'c0', 's0', 'dir', 'along', 'ang', 'phase', 'off', 'lockR', 'z0', 'th0', 'v0'], P6 = ['x', 'y', 'z', 'rx', 'ry', 'rz'], r9 = v => +(+v).toFixed(9);
const toPose = M => { const a = S.anglesOf(M.R); return { x: r9(M.t[0]), y: r9(M.t[1]), z: r9(M.t[2]), rx: r9(a[0]), ry: r9(a[1]), rz: r9(a[2]) }; }, unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
export function flexing(SB, keyOf, outside = () => []) {
  // what can move inside a flexible component
  // with several copies of one subassembly, each keeps the positions of its own inner parts (it.fp). With one, they are written into the subassembly itself
  const own = (it, c) => { if (!it.fp && !SB.twice(it)) return c; const o = Object.create(c); for (const k of P6) Object.defineProperty(o, k, { get: () => it.fp?.[c.id]?.[k] ?? c[k], set: v => { ((it.fp ||= {})[c.id] ||= Object.fromEntries(P6.map(q => [q, +c[q] || 0])))[k] = v; } }); return o; };
  const moving = it => { const a = it?.sub && it.flex && SB.asmOf(it.sub); if (!a) return null; let held = new Set((a.mates || []).filter(m => !m.sup && !m.bad).flatMap(S.itemsOf)), loose = false; if (!held.size) { /* nothing is mated inside, but several parts are held by parts outside, such as a cam and a valve grouped without their housing: they move the way those mates allow */ const o = new Set(); for (const m of outside()) if (!m.sup && !m.bad) for (const k of REFS) if (m[k]?.item === it.id && m[k].path) o.add(String(m[k].path).split('/')[0]); if (o.size > 1) { held = o; loose = true; } } const mv = new Map(a.items.filter(c => !c.fixed && !c.pat && !c.sup && held.has(c.id)).map(c => [c.id, own(it, c)])); mv.loose = loose; return mv; };
  function flat(items, mates, only) {
    const F = items.filter(i => i.sub && i.flex && !i.sup); if (!F.length) return null; const out = [...items], inner = [], kids = [], live = new Map(), outer = [], pair = new Map();
    for (const it of F) {
      const a = SB.asmOf(it.sub), mv = moving(it); if (!mv) continue; live.set(it.id, mv); const M = poseM(it), all = new Map(a.items.map(c => [c.id, c]));
      for (const c of mv.values()) { const px = { id: it.id + '/' + c.id, ...toPose(after(M, poseM(c))) }; out.push(px); kids.push({ px, c, it }); }
      if (!only) for (const m of a.mates || []) { if (m.sup || m.bad || !S.itemsOf(m).every(id => all.has(id) && !all.get(id).sup)) continue; const q = { ...m };
        for (const k of REFS) { const r = m[k]; if (!r) continue; if (mv.has(r.item)) { q[k] = { ...r, item: it.id + '/' + r.item }; continue; } const c = all.get(r.item), B = c && poseM(c); q[k] = { ...r, item: it.id, ...(B ? pathAt(B, r) : {}), ...(B && r.p ? { p: at(B, r.p) } : {}), ...(B && r.n ? { n: along(B, r.n), s: along(B, r.s || S.side(unit(r.n))) } : {}) }; if (B && k === 'fix') { if (m.ax) q.ax = along(B, m.ax); if (m.rel) { const e = m.rel, R = after(B, { R: [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]], t: [e[12], e[13], e[14]] }); q.rel = [R.R[0], R.R[3], R.R[6], 0, R.R[1], R.R[4], R.R[7], 0, R.R[2], R.R[5], R.R[8], 0, ...R.t, 1]; } } }
        inner.push(q); }
    }
    // mates of the open assembly that hold on to a part that moves inside
    for (const m of mates) { let q = m; for (const k of REFS) { const r = m[k], mv = r?.path && live.get(r.item), c = mv && mv.get(String(r.path).split('/')[0]); if (!c) continue; const B = inv(poseM(c)); if (mv.loose && r.n && !r.s) { /* a file of before: these parts stood still in the group, and their angles were told in its axes */ r.s = S.side(unit(r.n)); if (k === 'fix' && m.ax) m.ax = along(B, m.ax); } if (q === m) q = { ...m }; q[k] = { ...r, item: r.item + '/' + c.id, ...pathAt(B, r), ...(r.p ? { p: at(B, r.p) } : {}), ...(r.n ? { n: along(B, r.n) } : {}), ...(r.s ? { s: along(B, r.s) } : {}) }; pair.set(q[k], { r, c, it: items.find(i => i.id === r.item) }); } outer.push(q); }
    const back = () => {
      for (const { px, c, it } of kids) { const q = toPose(after(inv(poseM(it)), poseM(px))); for (const k of P6) if (Math.abs((+c[k] || 0) - q[k]) > 2e-7) c[k] = +q[k].toFixed(7); }
      for (const [q, { r, c }] of pair) { const B = poseM(c); Object.assign(r, pathAt(B, q)); if (q.p) r.p = at(B, q.p); if (q.n) r.n = along(B, q.n); if (r.s && q.s) r.s = along(B, q.s); if (r.key != null) r.key = keyOf(r); }
      outer.forEach((q, i) => { const m = mates[i]; if (q !== m) { for (const k of DER) if (q[k] !== undefined) m[k] = q[k]; if (m.lock && q.lock === undefined) delete m.lock; } });
    };
    // the group itself was moved by hand (was: where it stood). A part inside that hangs on something outside, and by no mate on what was moved, stays where it is in the world
    const stay = (id, was) => {
      const own = kids.filter(k => k.it.id === id); if (!own.length) return; const still = new Set(out.filter(i => i.fixed || i.pat).map(i => i.id)), mine = new Set(own.map(k => k.px.id)), all = [...inner, ...outer], W = poseM(was), seen = new Set();
      for (const { px } of own) { if (seen.has(px.id)) continue; const on = new Set([px.id]), go = [px.id]; let out1 = false; while (go.length) { const a = go.pop(); for (const m of all) { const L = S.itemsOf(m); if (!L.includes(a)) continue; for (const i of L) { if (!mine.has(i) && i !== id) out1 = true; if (!still.has(i) && !on.has(i)) { on.add(i); go.push(i); } } } } on.forEach(i => seen.add(i)); if (out1 && !on.has(id)) for (const k of own) if (on.has(k.px.id)) Object.assign(k.px, toPose(after(W, poseM(k.c)))); }
    };
    return { stay, items: out, mates: [...inner, ...outer], outer, back, of: m => outer[mates.indexOf(m)] || m, bad: r => ({ ok: r.ok, bad: new Map([...r.bad.keys()].map(m => outer.indexOf(m)).filter(i => i >= 0).map(i => [mates[i], true])) }) };
  }
  const read = (m, items, fn) => { const f = flat(items, [m], true); return f ? fn(f.outer[0], f.items) : fn(m, items); };
  return {
    moving, flat,
    begin: (m, items) => { const f = flat(items, [m], true); if (!f) return S.begin(m, items); S.begin(f.outer[0], f.items); if (f.outer[0] !== m) for (const k of DER) if (f.outer[0][k] !== undefined) m[k] = f.outer[0][k]; if (f.outer[0] !== m && m.lock && f.outer[0].lock === undefined) delete m.lock; return m; },
    reading: (m, items) => read(m, items, S.reading), spinNow: (m, items) => read(m, items, S.spinNow),
    settle: (items, mates, o = {}) => { const f = flat(items, mates); if (!f) return S.settle(items, mates, o); if (o.was && o.hold?.size === 1) f.stay([...o.hold][0], o.was); const r = S.settle(f.items, f.mates, { ...o, ...(o.drv ? { drv: o.drv.many ? { many: new Map([...o.drv.many].map(([m, v]) => [f.of(m), v])) } : { ...o.drv, m: f.of(o.drv.m) } } : {}) }); f.back(); return f.bad(r); },
    fit: (m, items, others, mover) => { const all = [...others.filter(o => o !== m), m], f = flat(items, all); if (!f) return S.fit(m, items, others, mover); const q = f.of(m), r = S.fit(q, f.items, f.mates.filter(x => x !== q), mover); f.back(); return f.bad(r); },
    drag: (items, mates, o, hold) => { const f = flat(items, mates); if (!f) return S.drag(items, mates, o, hold); const r = S.drag(f.items, f.mates, o, hold); f.back(); return r; },
    freedom: (items, mates) => { const f = flat(items, mates); return f ? S.freedom(f.items, f.mates) : S.freedom(items, mates); },
    // just made a group whose parts move: an angle mate then counts in the axes of the part inside
    awake: (it, mates) => { const mv = moving(it); if (mv && !mv.loose) for (const m of mates) { const c = m.ax && m.fix?.item === it.id && mv.get(String(m.fix.path).split('/')[0]); if (c) m.ax = along(inv(poseM(c)), m.ax); } },
    // the parts inside, for undoing a step of a drag
    kids: items => items.filter(i => i.sub && i.flex && !i.sup).flatMap(it => [...(moving(it)?.values() || [])].map(c => [it.id + '/' + c.id, c])),
    // switched on or off: what a mate holds is now told in the axes of the part inside, or of the group. mv: the parts that move inside. The line that angles are counted from stays the same one, so limits, teeth and tables go on from where they were
    renew: (id, mates, mv, on) => { for (const m of mates) if (REFS.some(k => m[k]?.item === id && m[k].path)) { if (mv) { for (const k of REFS) { const r = m[k], c = r?.item === id && r.path && mv.get(String(r.path).split('/')[0]); if (!c) continue; const B = poseM(c); if (r.n && !r.s) r.s = on ? S.side(unit(r.n)) : along(B, S.side(unit(along(inv(B), r.n)))); if (k === 'fix' && m.ax) m.ax = along(on ? inv(B) : B, m.ax); } delete m.rel; } else for (const k of ['rel', 'ax', 'a0', 'c0', 's0', 'l0', 'k0']) delete m[k]; if (m.lockR != null) { m.lock = true; delete m.lockR; delete m.z0; } } }
  };
}
