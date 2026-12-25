// Millimetres and inches. Switching units rewrites the numbers so the part keeps its real size.
const LEN = {
  box: 'w d h r', cylinder: 'd h d2', sphere: 'd', tube: 'od id h', extrude: 'h thin h2 toff toff2 fo', plane: 'off', sweep: 'pr br cd pitch ch', loft: 'h w2 h2 d2 r2 ox oy',
  insert: 'd depth lead', hole: 'tdep d depth cbd cbh csd sl ns hc toff sfd pass', thread: 'd pitch len clr', flange: 'h r s0 s1', rib: 't x1 y1 x2 y2', fillet: 'r r2', chamfer: 'r', shell: 't', moveface: 'd', round: 'r', planecut: 'off',
  lpattern: 'dx dy dz ex ey', fpattern: 'sp edge', cpattern: 'cx cy', mirror: 'off'
};
const SKL = ['w', 'h', 'd', 'fillet', 'th', 'fo', 'gm', 'gb'], DIMS = ['len', 'dia', 'rad', 'dist', 'dx', 'dy', 'pl'], PLAIN = /^[-+]?(\d+\.?\d*|\.\d+)$/;
// a remembered face or edge holds plain positions in the part's own units
export const scaleRef = (r, k) => !r || typeof r !== 'object' ? r : Array.isArray(r) ? r.map(v => v * k) : { ...r, ...(r.mid ? { mid: r.mid.map(v => v * k) } : {}), ...(r.len != null ? { len: r.len * k } : {}), ...(r.rad != null ? { rad: r.rad * k } : {}), ...(r.eb ? { eb: r.eb.map(q => q.map(v => v * k)) } : {}), ...(r.bb ? { bb: r.bb.map(q => q.map(v => v * k)) } : {}) };
export const lengthKeys = t => (LEN[t] || '').split(' ').filter(Boolean).concat('x', 'y', 'z');
export function convertDoc(doc, to, nice) {
  const from = doc.units === 'in' ? 'in' : 'mm'; if (from === to) return doc; const k = to === 'in' ? 1 / 25.4 : 25.4;
  const n = v => +(v * k).toFixed(to === 'in' ? 10 : 8), num = v => { v *= k; if (nice) { const s = Math.abs(v) >= 0.2 ? 0.05 : Math.abs(v) >= 0.02 ? 0.01 : 0.001; v = Math.round(v / s) * s; } return String(+v.toFixed(nice ? 6 : to === 'in' ? 10 : 8)); };
  // a formula keeps its own numbers and says what unit they are in
  const ex = s0 => { const s = String(s0 ?? '').trim(); if (!s) return s0; if (PLAIN.test(s)) return num(+s); if (!/\w/.test(s.replace(/\d+\s+(?=\d+\/)|\d+\/(?=\d)/g, '').replace(UNIT, ''))) return s; const m = s.match(/^\((.*)\)(mm|in)$/); if (m && m[2] === to && whole(m[1])) return m[1]; if (m && whole(m[1])) return s; return `(${s.replace(UNIT, (a, b, c) => `${b}*${factor(c, from)}`)})${from}`; };
  const pt3 = p => p && p.map(n), ref = r => scaleRef(r, k);
  const list = s => String(s || '').split(';').map(t => t.trim() ? t.split(',').map(q => ex(q.trim())).join(', ') : t).join('; ');
  const ent = e => { const q = { ...e }; if (e.pts) q.pts = e.pts.map(p => [n(p[0]), n(p[1]), n(p[2] || 0), ...p.slice(3)]); if (e.c) { q.c = pt3(e.c); q.d = n(e.d); } if (e.link) q.link = { ...e.link, off: (e.link.off || 0) * k, eb: e.link.eb.map(p => p.map(v => v * k)), bb: e.link.bb.map(p => p.map(v => v * k)), g: ent(e.link.g) }; return q; };
  const tols = o => { for (const [key, t] of Object.entries(o?.tol || {})) if (t && !/^r[xyz]$|angle|^a$|taper|twist|draft/.test(key)) for (const q of ['up', 'lo']) if (t[q] != null && PLAIN.test(String(t[q]))) { const v = +(t[q] * k).toFixed(to === 'in' ? 5 : 4); t[q] = String(v); } };
  for (const f of doc.features) {
    const p = f.p; tols(p); tols(f.sk); for (const c of f.sk?.cons || []) if (!/^ang/.test(c.t)) tols(c); for (const key of lengthKeys(f.type)) if (p[key] !== undefined) p[key] = ex(p[key]);
    if (f.type === 'sweep' && p.pts) p.pts = list(p.pts); if (p.picks) p.picks = p.picks.map(ref); if (p.on?.face) p.on = { ...p.on, face: ref(p.on.face) }; for (const k of ['to', 'to2', 'vtx', 'vtx2', 'fpick']) if (p[k]) p[k] = ref(p[k]); if (f.type === 'hole' && p.more) p.more = list(p.more);
    const s = f.sk; if (s) { for (const key of SKL) if (s[key] !== undefined && !['fo', 'gb'].includes(key) || s[key]) s[key] = ex(s[key]); if (s.cutouts) s.cutouts = list(s.cutouts); if (s.ents) s.ents = s.ents.map(ent); if (s.loops) s.loops = s.loops.map(l => l.map(p => [n(p[0]), n(p[1]), ...p.slice(2)])); if (s.pts) s.pts = s.pts.map(p => [n(p[0]), n(p[1]), ...p.slice(2)]);
      if (s.cons) s.cons = s.cons.map(c => ({ ...c, ...(DIMS.includes(c.t) ? { v: ex(c.v) } : {}), ...(c.t === 'fix' ? { x: c.x * k, y: c.y * k, ...(c.x2 != null ? { x2: c.x2 * k, y2: c.y2 * k } : {}), ...(c.z != null && c.a.k === 'circ' ? { z: c.z * k } : {}) } : {}) })); }
  }
  doc.units = to; return doc;
}
function whole(s) { let d = 0; for (const c of s) { if (c === '(') d++; if (c === ')' && --d < 0) return false; } return d === 0; }
const MM = { mm: 1, cm: 10, m: 1000, in: 25.4, '"': 25.4, '″': 25.4, '”': 25.4, ft: 304.8, "'": 304.8, '′': 304.8, '’': 304.8, thou: 0.0254, mil: 0.0254 };
const factor = (u, to) => u === '°' || u === 'deg' ? 1 : MM[u] / (to === 'in' ? 25.4 : 1);
// a number, or a closing bracket, straight followed by a unit
// (written without look-behind, which older iPhones reject)
const UNIT = /((?:^|[^\w.])(?:\d+\.?\d*|\.\d+)|\))\s*(mm|cm|in|ft|thou|mil|m|deg|"|″|”|'|′|’|°)(?!\w)/g;
export const hasUnit = s => { UNIT.lastIndex = 0; const r = UNIT.test(s); UNIT.lastIndex = 0; return r; };
export const unitize = (s, to) => s.replace(/(^|[^\w.)])(\d+)\s+(\d+)\/(\d+)/g, '$1($2+$3/$4)').replace(UNIT, (a, b, u) => { const f = factor(u, to); return f === 1 ? b : `${b}*${f}`; });
// millimetres in one unit
export const unitK = u => MM[u] || 1;
