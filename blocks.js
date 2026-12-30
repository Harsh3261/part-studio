// Blocks: a set of shapes held as one, put into a sketch as often as wanted and changed in one place.
// sk.blocks = [{ id, n: its name, ents, cons }], drawn round their own zero, which is where a block is held. In the sketch a block is a point that carries it:
// {t:'dot', pts:[[x, y, 0]], blk:{ b: the id of the block, a: turned by degrees, s: times as large, fl: turned over }}. a and s take sums and variables
import { copiesOf, shiftEnt, ellipse } from './skx.js';
import { solveSketch } from './solver.js';
import { plainWords } from './letters.js';

const r6 = v => +(+v).toFixed(6), had = new Map(), val = (v, d, num) => v === undefined || String(v).trim() === '' ? d : num(v);
// one shape made k times as large about zero
export const larger = (e, k) => { if (k === 1) return e; if (e.ell) return { ...e, ...ellipse(e.ell.c.map(v => v * k), e.ell.a * k, e.ell.b * k, e.ell.w, e.pts.length) }; return { ...e, ...(e.c ? { c: e.c.map(v => r6(v * k)), d: r6(e.d * k) } : {}), ...(e.pts ? { pts: e.pts.map(p => [r6(p[0] * k), r6(p[1] * k), r6((p[2] || 0) * k), ...p.slice(3)]) } : {}), ...(e.txt ? { txt: { ...e.txt, h: e.txt.h * k } } : {}) }; };
// the shapes of a block as its relations and sizes make them
export function inside(def, num) {
  const D = (def.cons || []).filter(c => !c.off), key = JSON.stringify([def.ents, D.map(c => ({ ...c, v: c.v === undefined ? 0 : num(c.v) }))]); let L = had.get(key); if (L) return L; L = def.ents || [];
  if (D.length) { const r = solveSketch(L, D, num, { dof: false }); if (!r.ok) throw new Error(`The relations in the block “${def.n}” cannot all be met with these values`); L = r.ents; } if (had.size > 40) had.clear(); had.set(key, L); return L;
}
export const placing = (e, num) => { const b = e.blk, a = val(b.a, 0, num), s = val(b.s, 1, num), w = a * Math.PI / 180, co = Math.cos(w) * s, si = Math.sin(w) * s, m = b.fl ? -1 : 1, [x, y] = e.pts[0]; if (!isFinite(a)) throw new Error('The angle of a block is not a number'); if (!(s > 0)) throw new Error('A block has to be more than 0 times as large'); return { a, s, at: p => [x + co * p[0] - si * p[1] * m, y + si * p[0] + co * p[1] * m] }; };
// the shapes of a block where it stands. all: its guide lines too
export function blockShapes(e, blocks, num, all) {
  const def = (blocks || []).find(b => b.id === e.blk.b); if (!def) throw new Error('A block in this sketch is gone. Delete the point it stood on'); const { a, s } = placing(e, num), w = a * Math.PI / 180, co = Math.cos(w), si = Math.sin(w), m = e.blk.fl ? -1 : 1, [x, y] = e.pts[0], turn = v => [co * v[0] - si * v[1] * m, si * v[0] + co * v[1] * m].map(r6);
  return inside(def, num).filter(q => all || !q.con && q.t !== 'cl').map(({ id, link, ...q }) => { void id; void link; if (q.txt) q = plainWords(q, num); return { ...shiftEnt(larger(q, s), p => [x + co * p[0] - si * p[1] * m, y + si * p[0] + co * p[1] * m], !!e.blk.fl, e.blk.fl ? a / 2 : a), ...(q.t0 ? { t0: turn(q.t0) } : {}), ...(q.t1 ? { t1: turn(q.t1) } : {}) }; });
}
// everything that follows an original: the copies of the patterns, and what the blocks hold (of: -1, s: the point that carries the block)
export function copiesIn(ents, sk, num) {
  const P = sk.pats?.length ? copiesOf(ents, sk.pats, num) : []; if (!ents.some(e => e.blk)) return P;
  return [...P, ...[...ents, ...P].flatMap((e, k) => e.blk && !e.con ? blockShapes(e, sk.blocks, num).map((q, i) => ({ ...q, of: -1, s: k < ents.length ? k : e.s, nth: i + 1 })) : [])];
}
