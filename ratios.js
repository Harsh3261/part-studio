// Where the numbers of a gear, rack or belt mate come from: the teeth or the size of the parts. They follow when a part changes or is swapped. What was typed by hand stays, and it is told when the parts say something else.
// m.own keeps what the parts said when they were last looked at: { za: [step, number, which one, teeth inside], zb, dia }, for a belt { r: radii, r0: radii it was made for, z: [za, zb], t: thickness, p: pitch }. m.by is the component of the belt: the mate goes and sleeps with it
import { itemsOf } from './mates.js';
import { beltTeeth } from './belt.js';
const near = (a, b) => Math.abs(a - b) < 1e-4, idOf = r => r.item + (r.path ? '/' + r.path : ''), odd = new WeakMap();
export const oddOf = m => odd.get(m) || '', tied = m => m.by ? [...itemsOf(m), m.by] : itemsOf(m);
// the wheels drawn in a part. val(text) gives a number, u: mm in one unit of the part
export const gearsOf = (F, val, u = 1) => F.filter(f => f.sk?.shape === 'gear' && !f.off).map(f => { try { const z = Math.round(val(f.sk.gz)), he = ['', undefined, 'in'].includes(f.sk.gk) && f.sk.gh ? val(f.sk.gh) * Math.PI / 180 : 0; return { id: f.id, z, dia: f.sk.gk === 'rack' ? 0 : z * val(f.sk.gm) / Math.cos(he) * u, in: f.sk.gk === 'in' ? 1 : 0 }; } catch (e) { return null; } }).filter(g => g?.z > 0);
const typed = (m, k) => !!m.X?.[k];
// a: the assembly. A: { gears(id), name(id), len(mm), begin(mate) }. Gives the mates whose teeth have to be lined up again
export function follow(a, A) {
  const again = []; let belts = null;
  for (const m of a.mates || []) {
    odd.delete(m); if (m.sup || (m.type !== 'gear' && m.type !== 'rack')) continue;
    if (m.same && m.name === 'Belt' && !m.by) { belts ||= a.items.filter(i => A.isBelt(i)); if (belts.length === 1) m.by = belts[0].id; } // made before 52
    if (m.own?.r) { const o = m.own, r = [m.mov.r, m.fix.r]; if (!r.every(v => v > 0)) continue;
      if (r.some((v, i) => Math.abs(v - o.r[i]) > 1e-6)) { const z = beltTeeth(r[0] + o.t / 2, r[1] + o.t / 2, o.p); if (m.za === o.z[0] && m.zb === o.z[1] && !typed(m, 'za') && !typed(m, 'zb')) { [m.za, m.zb] = z; delete m.c0; A.begin(m); } o.z = z; o.r = r; }
      if (Math.abs(m.za * o.z[1] / m.zb / o.z[0] - 1) > 1e-3) odd.set(m, `The wheels ask for ${o.z.join(' : ')}, this mate counts ${m.za} : ${m.zb}`); else if (o.r.some((v, i) => Math.abs(v - o.r0[i]) > 1e-4)) odd.set(m, `The belt was made for wheels of ⌀${A.len(2 * o.r0[0])} and ⌀${A.len(2 * o.r0[1])}. Make it again`); continue; }
    const S = m.type === 'rack' ? [['dia', m.fix]] : [['za', m.mov], ['zb', m.fix]], say = []; let teeth = false, ring = false;
    for (const [k, r] of S) { const G = r?.item ? A.gears(idOf(r)) : [], v = g => k === 'dia' ? g.dia : g.z, L = G.filter(g => v(g) > 0); if (!L.length || !(m[k] > 0)) continue; const o = m.own?.[k], g = o ? L.find(q => q.id === o[0]) || L[o[2]] || L[0] : L.find(q => near(v(q), m[k])) || L[0];
      if (o && !near(v(g), o[1]) && near(m[k], o[1]) && !typed(m, k)) { m[k] = v(g); teeth = true; } if (o && g.in !== (o[3] || 0)) ring = true; (m.own ||= {})[k] = [g.id, v(g), L.indexOf(g), g.in]; if (!L.some(q => near(v(q), m[k]))) say.push([k, r, v(g)]); }
    if (ring) { if (m.own.za?.[3]) m.ring = 'a'; else if (m.own.zb?.[3]) m.ring = 'b'; else delete m.ring; } if (teeth && m.same) { delete m.c0; A.begin(m); } else if ((teeth || ring) && m.phase) again.push(m);
    if (say.length && (m.type === 'rack' || Math.abs((m.own.za?.[1] ?? m.za) * m.zb / (m.own.zb?.[1] ?? m.zb) / m.za - 1) > 1e-6)) odd.set(m, say.map(([k, r, z]) => k === 'dia' ? `${A.name(r)} is ⌀${A.len(z)} at its teeth, this mate counts ⌀${A.len(m.dia)}` : `${A.name(r)} has ${z} teeth, this mate counts ${m[k]}`).join('. '));
  }
  return again;
}
// take what the parts say after all
export function take(m) { if (m.own?.z) [m.za, m.zb] = m.own.z; for (const k of ['za', 'zb', 'dia']) if (Array.isArray(m.own?.[k])) m[k] = m.own[k][1]; for (const k of ['za', 'zb', 'dia']) if (m.X) delete m.X[k]; if (m.X && !Object.keys(m.X).length) delete m.X; if (m.same) delete m.c0; }
