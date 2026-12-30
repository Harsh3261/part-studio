import { wordy } from './anchor.js';
import { ownDia } from './holes.js';
// A project written by hand or by a script can use other words than the app does. This puts right what is clear, and says what it could not use.
const NAMED = { right: 'YZ', left: 'YZ', yz: 'YZ', zy: 'YZ', x: 'YZ', front: 'XZ', back: 'XZ', xz: 'XZ', zx: 'XZ', y: 'XZ', top: 'XY', bottom: 'XY', xy: 'XY', yx: 'XY', z: 'XY' }, TURN = { XY: ['0', '0', '0'], XZ: ['90', '0', '0'], YZ: ['90', '0', '90'] };
export const planeOf = s => NAMED[String(s ?? '').trim().toLowerCase().replace(/^pl:/, '').replace(/[\s_-]*plane$/, '').trim()] || null;
export const KNOWN = new Set(['id', 'part', 'sub', 'x', 'y', 'z', 'rx', 'ry', 'rz', 'cfg', 'fixed', 'hide', 'sup', 'glass', 'look', 'flex', 'pat', 'n', 'name', 'color', 'clear', 'k', 'i', 'src', 'back', 'inner', 'pose', 'env', 'nobom', 'ref', 'of', 'fp']);
const three = v => Array.isArray(v) ? v.slice(0, 3) : v && typeof v === 'object' ? ['x', 'y', 'z'].map(k => v[k]) : null, num = v => { const q = typeof v === 'string' ? parseFloat(v) : v; return Number.isFinite(q) ? q : null; };
export function tidyProject(o, uid, types) {
  const say = [], odd = new Set(), byName = new Map(o.parts.map(p => [String(p.name || '').toLowerCase(), p.id])), ids = new Set(o.parts.map(p => p.id)), subs = new Set((o.subs || []).map(s => s.id)); let placed = 0, lost = 0, noPick = 0, dropped = 0;
  for (const p of o.parts) { const d = p.doc, L = d?.configs; if (Array.isArray(L) && L.length && (typeof d.cfg !== 'number' || !L[d.cfg])) d.cfg = Math.max(0, L.findIndex(c => c?.name === d.cfg)); } // the open configuration may be given by its name
  for (const p of o.parts) for (const f of p.doc?.features || []) { // a sketch or feature put on a plane by its everyday name
    if (f.type === 'hole' && f.p) ownDia(f.p); const on = f.p?.on, w = typeof on === 'string' ? on : on?.plane; if (!w || (p.doc.features.some(q => q.id === w))) continue; const k = planeOf(w); if (!k) continue; delete f.p.on; [f.p.rx, f.p.ry, f.p.rz] = TURN[k]; }
  for (const a of [o.asm, ...(o.subs || []).map(s => s.asm || s)]) {
    if (!a || !Array.isArray(a.items)) { if (a) a.items = []; continue; }
    a.items = a.items.filter(it => {
      if (!it || typeof it !== 'object') { lost++; return false; } it.id ||= uid();
      const p = three(it.pos ?? it.position ?? it.at ?? it.xyz), r = three(it.rot ?? it.rotation ?? it.angles), t = Array.isArray(it.T) && it.T.length >= 6 ? it.T : null; if (p || r || t) placed++;
      ['x', 'y', 'z'].forEach((k, i) => { const v = num(it[k]) ?? num(p?.[i]) ?? num(t?.[i]) ?? 0; if (it[k] !== v) it[k] = v; }); ['rx', 'ry', 'rz'].forEach((k, i) => { const v = num(it[k]) ?? num(r?.[i]) ?? num(t?.[3 + i]) ?? 0; if (it[k] !== v) it[k] = v; });
      for (const k of ['pos', 'position', 'at', 'xyz', 'rot', 'rotation', 'angles', 'T']) delete it[k]; for (const k in it) if (!KNOWN.has(k)) odd.add(k);
      if (it.sub != null) { if (subs.has(it.sub)) return true; lost++; return false; } if (!ids.has(it.part)) { const q = byName.get(String(it.part ?? it.name ?? '').toLowerCase()); if (!q) { lost++; return false; } it.part = q; } return true;
    });
    const have = new Set(a.items.map(i => i.id)), said = v => typeof v === 'string' ? v : v && typeof v === 'object' && !v.p && (v.item ?? v.part ?? v.component) != null && (v.face ?? v.place ?? v.at ?? v.on ?? v.ref) != null && typeof (v.face ?? v.place ?? v.at ?? v.on ?? v.ref) === 'string' ? `${v.item ?? v.part ?? v.component}: ${v.face ?? v.place ?? v.at ?? v.on ?? v.ref}` : null; a.mates = (Array.isArray(a.mates) ? a.mates : []).map(m => { if (m && typeof m === 'object' && m.a === undefined && said(m.mov) && (said(m.fix) || m.fix == null)) { const { mov, fix, mov2, fix2, ...z } = m; m = { ...z, a: said(mov), b: said(fix) ?? undefined, ...(said(mov2) ? { a2: said(mov2) } : {}), ...(said(fix2) ? { b2: said(fix2) } : {}) }; } /* an older way of writing it, in words */ if (!m || typeof m !== 'object' || (m.mov && types.has(m.type) && ['mov', 'fix', 'mov2', 'fix2', 'mid'].every(k => !m[k]?.a))) return m; try { const q = wordy(m, a.items, it => [it.name, o.parts.find(p => p.id === it.part)?.name, (o.subs || []).find(s => s.id === it.sub)?.name].filter(Boolean)); if (['mov', 'fix', 'mov2', 'fix2', 'mid'].some(k => q[k]?.a && !q[k].p)) q.new = 1; return q; } catch (e) { say.push('A mate was left out. ' + e.message); return null; } }).filter(m => { if (m === null) return false;
      if (!m || typeof m !== 'object' || !types.has(m.type) || !m.mov?.item || !have.has(m.mov.item) || m.fix?.item && !have.has(m.fix.item)) { dropped++; return false; } m.id ||= uid(); if (['mov', 'fix'].some(k => m[k]?.item && !placedRef(m[k], m.type))) noPick++; return true; });
  }
  if (lost) say.push(`${lost} component${lost > 1 ? 's' : ''} of a part that is not in the file ${lost > 1 ? 'were' : 'was'} left out`); if (dropped) say.push(`${dropped} mate${dropped > 1 ? 's' : ''} could not be read and ${dropped > 1 ? 'were' : 'was'} left out`); if (noPick) say.push(`${noPick} mate${noPick > 1 ? 's have' : ' has'} no face or edge picked yet. Open ${noPick > 1 ? 'them' : 'it'} in the mate list and pick again`); if (odd.size) say.push(`Not understood in the component list, so not used: ${[...odd].slice(0, 5).join(', ')}. A place is written x, y, z, rx, ry, rz`);
  return { say, placed };
}
// does a mate know where on the part it holds? A lock holds the whole part
export const placedRef = (s, type) => type === 'lock' || s.sk != null || s.a != null || s.ref != null || s.pick != null || Array.isArray(s.p) && s.p.length === 3 && s.p.every(v => Number.isFinite(+v));
