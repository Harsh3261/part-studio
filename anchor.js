// Mates by name. A mate can hold on to a component by words instead of by something tapped: "top", "z axis", "Bore axis", "face at 10, 0, 5".
// Words are worked out again after every change, so a mate written by hand or by a script holds when sizes change and when the project is opened again.
import { resolveVars, evalExpr } from './kernel.js';
import { unitK } from './units.js';
const SIDE = { top: [2, 1], bottom: [2, -1], right: [0, 1], left: [0, -1], back: [1, 1], front: [1, -1] }, AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, PL = { xy: [0, 0, 1], top: [0, 0, 1], xz: [0, -1, 0], front: [0, -1, 0], yz: [1, 0, 0], right: [1, 0, 0] };
export const WORDS = 'origin; x axis, y axis, z axis; xy plane, xz plane, yz plane; top, bottom, left, right, front, back (the outermost flat side); “<step name> axis”, “<step name> top”, “<step name> bottom”, “<step name> axis 2” for the second hole of that step, “<step name> plane” for a plane or coordinate system of your own (“<step name> plane 3” in a row of them), “<step name> point” for a point; “face at x, y, z”, “edge at x, y, z”, “corner at x, y, z”';
// text -> { d: 'origin' | 'axis' | 'plane' | 'side' | 'step' | 'at', ... }; features: the steps of the part, to know their names
export function read(s, features = []) {
  if (s && typeof s === 'object') { if (s.step != null) { const f = features.find(q => q.id === s.step) || features.find(q => same(q.name, s.step)); if (!f) throw new Error(`the part has no step “${s.step}”. It has: ${names(features)}`); return { d: 'step', step: f.id, of: s.of || 'axis', n: s.n }; } if (Array.isArray(s.at)) return { d: 'at', at: s.at.map(Number), k: s.k || 'face' }; throw new Error('this place is not understood. Use one of: ' + WORDS); }
  const t = String(s ?? '').trim(), l = t.toLowerCase().replace(/\s+/g, ' '); let m;
  if (l === 'origin') return { d: 'origin' }; if ((m = /^([xyz])[ -]?axis$/.exec(l))) return { d: 'axis', n: AX[m[1]] }; if ((m = /^(xy|xz|yz|top|front|right) plane$/.exec(l))) return { d: 'plane', n: PL[m[1]] };
  if ((m = /^(face|edge|corner|axis) at \(?\s*(-?[\d.]+)\s*[, ]\s*(-?[\d.]+)\s*[, ]\s*(-?[\d.]+)\s*\)?$/.exec(l))) return { d: 'at', k: m[1], at: [+m[2], +m[3], +m[4]] };
  if ((m = /^(.*\S)\s+(axis|top|bottom|origin|start|end|plane|point)(?:\s+(\d+))?$/i.exec(t))) { const f = features.find(q => q.id === m[1]) || features.find(q => same(q.name, m[1])); if (f) { const of = m[2].toLowerCase(); return { d: 'step', step: f.id, of: of === 'start' ? 'bottom' : of === 'end' ? 'top' : of === 'point' ? 'origin' : of, n: m[3] ? +m[3] : undefined }; } }
  if ((m = /^(top|bottom|left|right|front|back)( side| face)?$/.exec(l))) return { d: 'side', side: m[1] }; { const f = features.find(q => q.id === t) || features.find(q => same(q.name, t)); if (f) return { d: 'step', step: f.id, of: f.type === 'plane' ? 'plane' : ['csys', 'point'].includes(f.type) ? 'origin' : 'axis' }; }
  throw Object.assign(new Error(`“${t}” is not a place on it. ${features.length ? `Its steps are: ${names(features)}. ` : ''}Use one of: ${WORDS}`), { word: t });
}
// The words name a step, and s.st keeps which one that was. When the step gets another name, the words get it too, and the mate holds
export function followName(s, features) {
  if (s?.a == null || !features) return; if (typeof s.a === 'object') { if (s.a.step != null) { const f = features.find(q => q.id === s.a.step) || features.find(q => same(q.name, s.a.step)); if (f) s.a.step = f.id; } return; }
  const f = s.st && features.find(q => q.id === s.st.id), was = s.st?.n, is = w => { try { return read(w, features); } catch (e) { return null; } };
  if (f && f.name !== was && same(s.a.slice(0, was.length), was)) { const rest = s.a.slice(was.length); s.a = is(f.name + rest)?.step === f.id ? f.name + rest : f.id + rest; s.st.n = f.name; return; }
  const q = is(s.a), n = q?.d === 'step' && features.find(x => x.id === q.step).name; if (n && same(s.a.slice(0, n.length), n)) s.st = { id: q.step, n }; else if (q) delete s.st;
}
const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase(), names = F => F.slice(0, 12).map(f => f.name).join(', ') + (F.length > 12 ? '…' : '');
const morePts = s => String(s || '').split(';').map(q => q.split(',').map(v => v.trim())).filter(q => q.length > 1 && q[0]);
// where it is, in mm, in the component's own axes. o: { doc, out, shared, refAt(q, k) -> { face, edge, point } }
export async function find(a, o) {
  const doc = o.doc, F = doc?.features || [], A = a?.d ? a : read(a, F), u = unitK(doc?.units), bb = o.out?.stats?.bb;
  if (A.d === 'origin') return { k: 'point', p: [0, 0, 0] }; if (A.d === 'axis') return { k: 'axis', p: [0, 0, 0], n: [...A.n], r: 0 }; if (A.d === 'plane') return { k: 'plane', p: [0, 0, 0], n: [...A.n] };
  if (A.d === 'side') { if (!bb) throw new Error('the part has no solid yet'); const [i, s] = SIDE[A.side], p = [0, 1, 2].map(k => (bb.min[k] + bb.max[k]) / 2), n = [0, 0, 0]; p[i] = s > 0 ? bb.max[i] : bb.min[i]; n[i] = s; return { k: 'plane', p, n }; }
  if (A.d === 'at') { const r = await o.refAt(A.at.map(v => v * u), A.k); if (!r) throw new Error(`there is no ${A.k === 'at' ? 'face' : A.k} at ${A.at.join(', ')}`); return { ...r, found: 1 }; }
  const f = F.find(q => q.id === A.step); if (!f) throw new Error('the step it held on to is gone'); if (f.off) throw new Error(`the step “${f.name}” is suppressed`); const M = o.out?.frames?.[f.id]; if (!M) throw new Error(o.out?.errors?.[f.id] ? `the step “${f.name}” fails` : `the step “${f.name}” has no axis of its own. Use “face at x, y, z” instead`);
  const sc = resolveVars(doc.vars || [], o.shared, doc.units).scope, ev = (e, d = 0) => { const s = String(e ?? '').trim(); return s === '' ? d : +evalExpr(s, sc); }, at = v => [0, 1, 2].map(i => (M[4 * i] * v[0] + M[4 * i + 1] * v[1] + M[4 * i + 2] * v[2] + M[4 * i + 3]) * u), n = [M[2], M[6], M[10]], p = f.p || {}; let c = [0, 0, 0];
  if (f.type === 'plane' && A.n > 1) { const q = (o.out?.planes || []).find(q => q.id === `${f.id}/${A.n}`); if (!q) throw new Error(`the step “${f.name}” has no plane number ${A.n}`); return { k: 'plane', p: [q.m[3], q.m[7], q.m[11]], n: [q.m[2], q.m[6], q.m[10]] }; }
  if (A.n > 1) { const q = morePts(p.more)[A.n - 2]; if (!q) throw new Error(`the step “${f.name}” has ${1 + morePts(p.more).length} place${morePts(p.more).length ? 's' : ''}, so there is no number ${A.n}`); c = [ev(q[0]) - ev(p.x), ev(q[1]) - ev(p.y), 0]; }
  if (f.type === 'box' && p.anchor === 'corner') c = [ev(p.w) / 2, ev(p.d) / 2, 0];
  if (A.of === 'origin') return { k: 'point', p: at(c) }; if (A.of === 'plane') return { k: 'plane', p: at([0, 0, 0]), n };
  if (A.of === 'axis') { const d = p.d ?? p.od ?? (f.sk?.shape === 'circle' ? f.sk.d : ''); let r = 0; try { r = ev(d) / 2 * u; } catch (e) { } if (f.type === 'hole' && (p.drl || p.std && p.std !== 'custom')) r = 0; return { k: 'axis', p: at(c), n, r: r > 0 ? r : 0 }; }
  const H = ['box', 'cylinder', 'tube'].includes(f.type) ? [p.anchor === 'center' ? -ev(p.h) / 2 : 0, p.anchor === 'center' ? ev(p.h) / 2 : ev(p.h)] : f.type === 'extrude' && ['blind', undefined, ''].includes(p.end) && !p.d2 ? (p.mid ? [-ev(p.h) / 2, ev(p.h) / 2] : p.flip ? [-ev(p.h), 0] : [0, ev(p.h)]) : f.type === 'extrude' && p.end === 'mid' ? [-ev(p.h) / 2, ev(p.h) / 2] : f.type === 'hole' ? [-ev(p.depth), 0] : null;
  if (!H || f.type === 'hole' && A.of === 'bottom' && p.end && p.end !== 'blind') throw new Error(`“${f.name}” has no flat ${A.of} that can be named. Use “face at x, y, z” instead`); const up = A.of === 'top'; return { k: 'plane', p: at([c[0], c[1], H[up ? 1 : 0]]), n: up ? n : n.map(v => -v) };
}
// other words for the mates
const TYPE = { 'follows a table': 'law', table: 'law', cam: 'law', 'cam table': 'law', 'along a path': 'path', 'path mate': 'path', 'on a path': 'path', 'coupled slides': 'link', coupler: 'link', 'linear coupler': 'link', coincident: 'face', touch: 'face', flush: 'face', concentric: 'axis', coaxial: 'axis', distance: 'dist', angle: 'ang', parallel: 'par', perpendicular: 'perp', square: 'perp', tangent: 'tan', symmetric: 'sym', 'rack and pinion': 'rack', 'universal joint': 'ujoint', cardan: 'ujoint', fasten: 'lock', fixed: 'lock' };
export const mateType = t => { const l = String(t ?? '').trim().toLowerCase(); return TYPE[l] || l; };
// { type: 'concentric', a: 'Pin: z axis', b: 'Plate: Bore axis' } as the app keeps it. items: the components; nameOf(item) -> its name and that of its part
// kid(it, name): the id of a part inside the subassembly it, which is written "Subassembly/Part: place"
export function wordy(m, items, nameOf, kid) {
  const side = (v, w) => { if (v && typeof v === 'object' && (v.item || v.a)) { const it = who(v.item, w); return { ...v, item: it, ...(v.a == null && v.at != null ? { a: v.at } : {}) }; } const s = String(v ?? ''), i = s.indexOf(':'); if (i < 0) return { ...whom(s, w), a: undefined }; return { ...whom(s.slice(0, i).trim(), w), a: s.slice(i + 1).trim() }; };
  const whom = (s, w) => { const c = s.indexOf('/'), sb = c > 0 && kid && !items.some(i => i.id === s || nameOf(i).some(n => same(n, s))) && items.find(i => i.sub && (i.id === s.slice(0, c).trim() || nameOf(i).some(n => same(n, s.slice(0, c))))); if (!sb) return { item: who(s, w) }; const k = kid(sb, s.slice(c + 1).trim()); if (!k) throw new Error(`${w}: there is no part “${s.slice(c + 1).trim()}” in “${s.slice(0, c).trim()}”`); return { item: sb.id, path: k }; };
  const who = (s, w) => { if (s == null || s === '' || /^(assembly|world|ground)$/i.test(s)) return null; const it = items.find(i => i.id === s) || items.find(i => nameOf(i).some(n => same(n, s))); if (!it) throw new Error(`${w}: there is no component “${s}”`); return it.id; };
  const q = { ...m, type: mateType(m.type) }; delete q.a; delete q.b; if (m.a !== undefined && m.b !== undefined) { q.mov = side(m.a, 'a'); q.fix = side(m.b, 'b'); } else { q.mov = side(m.mov, 'mov'); q.fix = side(m.fix, 'fix'); }
  for (const [k, v] of [['a2', 'mov2'], ['b2', 'fix2'], ['mid', 'mid']]) if (m[k] !== undefined) { q[v] = side(m[k], k); if (k !== v) delete q[k]; }
  if (q.distance != null) { q.off = +q.distance; delete q.distance; } if (q.angle != null) { q.ang = +q.angle; delete q.angle; } if (q.mov.item == null && q.fix?.item != null) [q.mov, q.fix] = [q.fix, q.mov]; return q;
}
