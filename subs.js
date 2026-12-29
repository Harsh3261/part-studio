// Subassemblies. An assembly is { items, mates, pats, ex, configs }. One is open for editing (P.asm); the others wait in P.subs, and the main one in P.root while a subassembly is open.
// A component is a part ({ part }) or a subassembly ({ sub }), which moves as one piece. A part inside is named by its path: component/part.
import { rotOf, anglesOf } from './mates.js';
const mul3 = (A, B) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j]); return r; }, ap = (R, v) => [0, 1, 2].map(i => R[3 * i] * v[0] + R[3 * i + 1] * v[1] + R[3 * i + 2] * v[2]), tr = R => [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
export const poseM = i => ({ R: rotOf(i.rx, i.ry, i.rz), t: [+i.x || 0, +i.y || 0, +i.z || 0] }), after = (A, B) => ({ R: mul3(A.R, B.R), t: ap(A.R, B.t).map((v, i) => v + A.t[i]) }), inv = A => { const R = tr(A.R); return { R, t: ap(R, A.t).map(v => -v) }; }, at = (A, p) => ap(A.R, p).map((v, i) => v + A.t[i]), along = (A, n) => ap(A.R, n);
const r9 = v => +(+v).toFixed(9), toPose = M => { const a = anglesOf(M.R); return { x: r9(M.t[0]), y: r9(M.t[1]), z: r9(M.t[2]), rx: r9(a[0]), ry: r9(a[1]), rz: r9(a[2]) }; };
const REFS = ['mov', 'mov2', 'fix', 'fix2', 'mid'];
export function subs(A) {
  const P = () => A.P, all = () => P().subs || (P().subs = []), get = id => all().find(s => s.id === id), asmOf = id => id == null ? (P().open ? P().root : P().asm) : id === P().open ? P().asm : get(id)?.asm;
  // every component of every assembly
  const every = () => [P().asm, P().root, ...all().map(s => s.asm)].filter(Boolean).flatMap(a => a.items || []);
  // parts only, wherever they are: a part keeps its own record, one inside a subassembly gets a copy that says where it ends up
  function leaves(items = P().asm.items, M = null, pre = '', top = null, seen = []) {
    const out = []; for (const it of items) { if (it.sup) continue; const id = pre + it.id, T = M ? after(M, poseM(it)) : null, up = top || it; if (it.sub) { if (seen.includes(it.sub)) continue; const a = asmOf(it.sub); if (a) out.push(...leaves(it.flex && it.fp ? a.items.map(c => it.fp[c.id] ? { ...c, ...it.fp[c.id] } : c) : a.items, T || poseM(it), id + '/', { ...up, hide: up.hide || it.hide, glass: up.glass || it.glass }, [...seen, it.sub])); continue; } out.push(M ? { ...it, ...toPose(T), id, top: up.id, hide: it.hide || up.hide || undefined, glass: it.glass || up.glass || undefined, fixed: undefined, pat: undefined } : it); } return out;
  }
  const twice = it => P().asm.items.filter(i => i.sub === it.sub && i.flex).length > 1;
  const topId = id => String(id).split('/')[0];
  // the part behind a path, with where it stands in the open assembly
  function leaf(id, a = P().asm) { const s = String(id).split('/'), it = a.items.find(i => i.id === s[0]); if (!it || s.length === 1) return it?.sub ? null : it || null; return leaves([{ ...it, sup: false }]).find(l => l.id === id) || null; }
  // where a part inside stands, seen from the subassembly it came in with
  function rel(id, a0 = P().asm) { const s = String(id).split('/'); if (s.length === 1) return null; const top = a0.items.find(i => i.id === s[0]); let a = asmOf(top?.sub), M = null; for (const k of s.slice(1)) { const it = a?.items.find(i => i.id === k); if (!it) return null; const q = !M && top.flex && top.fp?.[k] ? { ...it, ...top.fp[k] } : it; M = M ? after(M, poseM(q)) : poseM(q); a = it.sub ? asmOf(it.sub) : null; } return M; }
  function open(id) { const p = P(); if ((p.open || null) === (id || null)) return; if (p.open) get(p.open).asm = p.asm; else p.root = p.asm; if (id) { p.open = id; const s = get(id); p.asm = s.asm; s.asm = null; } else { delete p.open; p.asm = p.root; delete p.root; } }
  const holds = (a, id, seen = new Set()) => (a?.items || []).some(i => i.sub && (i.sub === id || (!seen.has(i.sub) && seen.add(i.sub) && holds(asmOf(i.sub), id, seen))));
  // a subassembly may not end up inside itself
  const fits = id => id !== P().open && !(P().open && holds(asmOf(id), P().open));
  const pathRef = (r, f) => r && f(r);
  // take components out of the open assembly and put them in a new one, which takes their place
  function make(ids, name) {
    const a = P().asm, S = new Set(ids), mine = a.items.filter(i => S.has(i.id)); if (mine.length < 2) return null; const pats = (a.pats || []).filter(p => (p.srcs?.length ? p.srcs : [p.src]).every(q => S.has(q)) && a.items.every(i => i.pat !== p.id || S.has(i.id))), inside = m => { const k = REFS.map(q => m[q]).filter(Boolean); return k.length && k.every(r => r.item && S.has(r.item)); };
    const sub = { id: A.uid(), name, asm: { items: mine.map(i => ({ ...i })), mates: (a.mates || []).filter(inside), pats } }, inst = { id: A.uid(), sub: sub.id, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, ...(mine.some(i => i.fixed) ? { fixed: true } : {}) }; if (!sub.asm.items.some(i => i.fixed)) sub.asm.items[0].fixed = true;
    for (const m of a.mates || []) { if (inside(m)) continue; let hit = false; for (const k of REFS) { const r = m[k]; if (!r?.item || !S.has(r.item)) continue; hit = true; const M = poseM(mine.find(i => i.id === r.item)); m[k] = { ...r, path: r.item + (r.path ? '/' + r.path : ''), item: inst.id, ...(r.p ? { p: at(M, r.p) } : {}), ...(r.n ? { n: along(M, r.n) } : {}) }; delete m[k].key; } if (hit && m.type === 'lock') { delete m.rel; delete m.relX; } }
    const i0 = a.items.findIndex(i => S.has(i.id)); a.mates = (a.mates || []).filter(m => !inside(m)); a.pats = (a.pats || []).filter(p => !pats.includes(p)); a.items = a.items.filter(i => !S.has(i.id)); a.items.splice(Math.min(i0, a.items.length), 0, inst); for (const s of a.ex || []) if (s.ids.some(q => S.has(q))) s.ids = [...s.ids.filter(q => !S.has(q)), inst.id]; all().push(sub); return { sub, inst };
  }
  // the other way: its parts come back as components of the open assembly
  function dissolve(id) {
    const a = P().asm, it = a.items.find(i => i.id === id), s = it?.sub && asmOf(it.sub); if (!s) return false; const M = poseM(it), names = new Map(s.items.map(i => [i.id, A.uid()])), move = r => r && { ...r, item: r.item ? names.get(r.item) || r.item : r.item };
    const back = s.items.map(i => ({ ...i, id: names.get(i.id), ...toPose(after(M, poseM(i))), fixed: it.fixed && i.fixed ? true : undefined, ...(it.hide ? { hide: true } : {}) })); for (const m of a.mates || []) for (const k of REFS) { const r = m[k]; if (r?.item !== id) continue; if (m.type === 'lock') { delete m.rel; delete m.relX; } const [h, ...rest] = String(r.path || '').split('/'), c = s.items.find(i => i.id === h); if (!c) { m[k] = { ...r, item: back[0].id }; continue; } const B = inv(poseM(c)); m[k] = { ...r, item: names.get(h), ...(r.p ? { p: at(B, r.p) } : {}), ...(r.n ? { n: along(B, r.n) } : {}) }; if (rest.length) m[k].path = rest.join('/'); else delete m[k].path; delete m[k].key; }
    const pn = new Map((s.pats || []).map(p => [p.id, A.uid()])); for (const b of back) if (b.pat) { b.pat = pn.get(b.pat); if (b.of) b.of = names.get(b.of); } const i0 = a.items.indexOf(it); a.items.splice(i0, 1, ...back); a.pats = [...(a.pats || []), ...(s.pats || []).map(p => ({ ...p, id: pn.get(p.id), src: names.get(p.src), ...(p.srcs ? { srcs: p.srcs.map(q => names.get(q)) } : {}), ...(p.how ? { how: Object.fromEntries(Object.entries(p.how).map(([k, v]) => [names.get(k) || k, v])) } : {}), ...Object.fromEntries(['d1', 'd2', 'axis', 'pl'].filter(k => p[k]?.item).map(k => [k, { ...p[k], item: names.get(p[k].item) || p[k].item }])) }))]; a.mates = [...(a.mates || []), ...(s.mates || []).map(m => ({ ...m, id: A.uid(), ...Object.fromEntries(REFS.filter(k => m[k]).map(k => [k, move(m[k])])) }))]; for (const e of a.ex || []) if (e.ids.includes(id)) e.ids = [...e.ids.filter(q => q !== id), ...back.map(b => b.id)]; tidy(); return true;
  }
  // subassemblies nothing uses any more go away
  function tidy() { const p = P(); if (!p.subs?.length) return; const used = new Set(p.open ? [p.open] : []), walk = a => (a?.items || []).forEach(i => { if (i.sub && !used.has(i.sub)) { used.add(i.sub); walk(asmOf(i.sub)); } }); walk(asmOf(null)); if (p.open) walk(p.asm); const gone = p.subs.filter(s => !used.has(s.id)); if (gone.length) p.subs = p.subs.filter(s => used.has(s.id)); }
  return { twice, all, get, asmOf, every, leaves, leaf, rel, topId, open, fits, make, dissolve, tidy, pathRef };
}
