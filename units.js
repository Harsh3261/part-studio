// Millimetres and inches. Switching units rewrites the numbers so the part keeps its real size.
import { secKey, secName } from './profiles.js';
const LEN = {
  box: 'w d h r', cylinder: 'd h d2', sphere: 'd', tube: 'od id h', extrude: 'h thin thin2 tr tcap h2 toff toff2 fo hw hf', plane: 'off moff', sweep: 'pr br cd pitch pm pe ch thin', loft: 'h w2 h2 d2 r2 ox oy thin', point: 'x1 y1 z1 pd',
  space: 'pr', frame: 'fw fd fh w h t tf r ri r2 cap gs gt gap rin', ftrim: 'gap', gusset: 'a b t tip cut gap off', fcap: 't o w h r gap deep', weld: 's sag l p', smooth: 'bot top wall', labels: 'd th h', surf: 't', thicken: 't', dome: 'h',
  insert: 'd depth lead', hole: 'tdep d depth cbd cbh csd sl ns hc toff sfd pass passd dd fsd uh od ocd osd tadd', thread: 'd pitch len clr so uw ud', flange: 'h r s0 s1 rw rd cg crs', hem: 'h gap r s0 s1 rw rd cg crs', bend: 'off r jog', form: 'd l w h cr g t r', tabslot: 'sp l h over c s0 s1 g rel', lbend: 'aw ad adi ar bw bd bdi br ox oy h gp thin tr cr bwid bgap', rib: 't x1 y1 x2 y2', fillet: 'r r2 s0 s1', chamfer: 'r r3 s0 s1', shell: 't', moveface: 'd dx dy dz', reface: 'off', coat: 't', round: 'r', planecut: 'off', draft: 'nz', axis: 'x1 y1 z1', csys: '',
  lpattern: 'dx dy dz ex ey ez sp sp2 len len2 less less2', tpattern: 'sp', revolve: 'thin thin2 tr', part: 'gap', combine: 'gap', movebody: 'dx dy dz', fpattern: 'sp edge sd sl2 sdep', cpattern: 'cx cy', mirror: 'off off2'
};
const SKL = ['w', 'h', 'd', 'fillet', 'th', 'fo', 'gm', 'gb'], DIMS = ['len', 'dia', 'rad', 'alen', 'dist', 'dx', 'dy', 'pl', 'cr', 'ea', 'eb', 'cd', 'wall', 'plen'], PLAIN = /^[-+]?(\d+\.?\d*|\.\d+)$/;
// what is a length in the numbers of a curve that is given by a few of them. The others are angles and shares
const FORMS = { ell: 'x y d e', par: 'x y f a b', con: 'x1 y1 x2 y2 x3 y3' };
// the parts of a list between commas or semicolons, but not inside brackets
const parted = (s, c) => { const o = ['']; let d = 0; for (const q of String(s)) { if (q === '(') d++; if (q === ')') d--; if (q === c && !d) o.push(''); else o[o.length - 1] += q; } return o; };
// a formula times a number, without piling factor on factor when the unit is switched back and forth
const times = (s0, k) => { const s = String(s0 ?? '').trim(), m = s.match(/^\((.*)\)\*([\d.e+-]+)$/), f = m && whole(m[1]) ? +m[2] * k : k, b = m && whole(m[1]) ? m[1] : s; return Math.abs(f - 1) < 1e-9 ? b : `(${b})*${f}`; };
// a remembered face or edge holds plain positions in the part's own units
export const scaleRef = (r, k) => !r || typeof r !== 'object' ? r : Array.isArray(r) ? r.map(v => v * k) : { ...r, ...(r.at ? { at: r.at.map(v => v * k) } : {}), ...(r.mid ? { mid: r.mid.map(v => v * k) } : {}), ...(r.len != null ? { len: r.len * k } : {}), ...(r.rad != null ? { rad: r.rad * k } : {}), ...(r.eb ? { eb: r.eb.map(q => q.map(v => v * k)) } : {}), ...(r.bb ? { bb: r.bb.map(q => q.map(v => v * k)) } : {}) };
export const lengthKeys = t => (LEN[t] || '').split(' ').filter(Boolean).concat('x', 'y', 'z');
export function convertDoc(doc, to, nice) {
  const from = MM[doc.units] ? doc.units : 'mm'; if (from === to) return doc; const k = MM[from] / MM[to], dp = { mm: 8, cm: 9, m: 11, in: 10, ft: 11 }[to] || 10;
  const n = v => +(v * k).toFixed(dp), num = v => { v *= k; if (nice && to === 'in') { const s = Math.abs(v) >= 0.2 ? 0.05 : Math.abs(v) >= 0.02 ? 0.01 : 0.001; v = Math.round(v / s) * s; } return String(+v.toFixed(nice && to === 'in' ? 6 : dp)); };
  // a formula keeps its own numbers and says what unit they are in
  const ex1 = s0 => { const s = String(s0 ?? '').trim(); if (!s) return s0; if (PLAIN.test(s)) return num(+s); if (!/\w/.test(s.replace(/\d+\s+(?=\d+\/)|\d+\/(?=\d)/g, '').replace(UNIT, ''))) return s; const m = s.match(/^\((.*)\)(mm|cm|m|in|ft)$/); if (m && m[2] === to && whole(m[1])) return m[1]; if (m && whole(m[1])) return s; return `(${s.replace(UNIT, (a, b, c) => `${b}*${factor(c, from)}`)})${from}`; };
  const pt3 = p => p && p.map(n), ref = r => scaleRef(r, k);
  // the sizes of the solid above a step come in the unit of the part, so a formula that goes on counting in the old one has them turned back
  const up = 1 / k, ex = s => ex1(typeof s === 'string' ? s.replace(/\((size_[xyz]|area|volume)\*([\d.e+-]+)\)|\b(size_[xyz]|area|volume)\b/g, (a, q, c, w) => { w ||= q; if (doc.vars?.some(v => v.name === w)) return a; const z = (c ? +c : 1) * (w === 'volume' ? up ** 3 : w === 'area' ? up ** 2 : up); return Math.abs(z - 1) < 1e-9 ? w : `(${w}*${z})`; }) : s);
  const list = s => parted(s || '', ';').map(t => t.trim() ? parted(t, ',').map(q => q.trim() === 's' ? 's' : ex(q.trim())).join(', ') : t).join('; '), lines = s => parted(s, '|').map(r => { r = r.trim(); return r[0] === '~' ? '~' + list(r.slice(1)) : list(r); }).join(' | ');
  const ent = e => { const q = { ...e }; if (e.pts) q.pts = e.pts.map(p => [n(p[0]), n(p[1]), n(p[2] || 0), ...p.slice(3)]); if (e.c) { q.c = pt3(e.c); q.d = n(e.d); } if (e.ell) q.ell = { ...e.ell, c: pt3(e.ell.c), a: n(e.ell.a), b: n(e.ell.b) }; if (e.eq) { const F = FORMS[e.eq.by], w = s => { let t = String(s ?? ''), c = 1 / k; const X = [...new Set((t.match(/\(x\*[\d.e+-]+\)/g) || []))]; if (X.length === 1 && !/\bx\b/.test(t.split(X[0]).join(''))) { c *= +X[0].slice(3, -1); t = t.split(X[0]).join('x'); } return times(Math.abs(c - 1) < 1e-9 ? t : t.replace(/\bx\b/g, `(x*${c})`), k); }; q.eq = F ? { ...e.eq, ...Object.fromEntries(F.split(' ').filter(c => e.eq[c] != null).map(c => [c, ex(e.eq[c])])) } : e.eq.by === 't' ? { ...e.eq, x: times(e.eq.x, k), y: times(e.eq.y, k) } : { ...e.eq, y: w(e.eq.y), a: ex(e.eq.a), b: ex(e.eq.b) }; } if (e.txt) q.txt = { ...e.txt, h: ex(e.txt.h), ...(e.txt.up != null ? { up: ex(e.txt.up) } : {}) }; if (e.gear) q.gear = { ...e.gear, m: n(e.gear.m), b: n(e.gear.b || 0) }; if (e.link) q.link = { ...e.link, off: (e.link.off || 0) * k, eb: e.link.eb.map(p => p.map(v => v * k)), bb: e.link.bb.map(p => p.map(v => v * k)), g: ent(e.link.g) }; return q; };
  const skIn = s0 => { const s = { ...s0 }; if (s.ents) s.ents = s.ents.map(ent); if (s.pats) s.pats = s.pats.map(q => ({ ...q, ...(q.d != null ? { d: ex(q.d) } : {}), ...(q.d2 != null ? { d2: ex(q.d2) } : {}) })); if (s.areas) s.areas = s.areas.map(pt3); if (s.blocks) s.blocks = s.blocks.map(b => ({ ...b, ...skIn({ ents: b.ents, cons: b.cons }) })); /* what a block holds is drawn in the same unit */ if (s.pic) s.pic = { ...s.pic, x: n(s.pic.x || 0), y: n(s.pic.y || 0), w: n(s.pic.w) };
    if (s.cons) s.cons = s.cons.map(c => ({ ...c, ...(c.o ? { o: c.o.map(v => v * k) } : {}), ...(DIMS.includes(c.t) ? { v: ex(c.v) } : {}), ...(c.t === 'fix' ? { x: c.x * k, y: c.y * k, ...(c.x2 != null ? { x2: c.x2 * k, y2: c.y2 * k } : {}), ...(c.z != null && c.a.k === 'circ' ? { z: c.z * k } : {}), ...(Array.isArray(c.z) ? { z: [c.z[0] * k, c.z[1] * k, c.z[2]] } : {}) } : {}) })); return s; };
  const tols = o => { for (const [key, t] of Object.entries(o?.tol || {})) if (t && !/^r[xyz]$|angle|^a$|taper|twist|draft/.test(key)) for (const q of ['up', 'lo']) if (t[q] != null && PLAIN.test(String(t[q]))) { const v = +(t[q] * k).toFixed(to === 'mm' ? 4 : 7); t[q] = String(v); } };
  for (const f of doc.features) {
    if (['ftrim', 'gusset', 'fcap'].includes(f.type)) { const go = q => q && typeof q === 'object' && !Array.isArray(q) ? { ...q, ...(q.at ? { at: Array.isArray(q.at) ? q.at.map(v => +(v * k).toFixed(dp)) : ref(q.at) } : {}), ...(q.pc ? { pc: go(q.pc) } : {}) } : q; for (const x of ['who', 'by', 'at']) if (Array.isArray(f.p[x])) f.p[x] = f.p[x].map(go); }
    const p = f.p, sec = f.type === 'frame' ? secName(p) : ''; tols(p); tols(f.sk); for (const c of f.sk?.cons || []) if (!/^ang|^ew$/.test(c.t)) tols(c); for (const key of lengthKeys(f.type)) if (p[key] !== undefined) p[key] = ex(p[key]); if (f.type === 'lib') for (const v of p.lib?.vars || []) if (!v.num && p['v_' + v.name]) p['v_' + v.name] = ex(p['v_' + v.name]); /* the piece itself keeps its own unit */
    if (sec) p.sv = secKey(p); /* a standard section keeps its name */ if (f.type === 'sweep' && p.pts) p.pts = list(p.pts); if (f.type === 'sweep' && p.ptab) p.ptab = parted(p.ptab.replace(/\n/g, ';'), ';').map(r => { const q = parted(r, ','); return q.length === 2 ? `${q[0].trim()}, ${ex(q[1].trim())}` : r; }).join('; '); if (f.type === 'smooth' && p.secs) p.secs = list(p.secs); for (const q of ['pts', 'rows', 'outs']) if (['frame', 'surf', 'smooth', 'space'].includes(f.type) && p[q]) p[q] = lines(p[q]); if (p.picks) p.picks = p.picks.map(q => q?.r != null && String(q.r).trim() !== '' ? { ...ref(q), r: ex(q.r) } : ref(q)); if (Array.isArray(p.faces)) p.faces = p.faces.map(q => ({ ...q, at: ref(q.at), x: ex(q.x), y: ex(q.y) })); for (const [a, b] of [['vk', 'vv'], ['vk2', 'vv2']]) if (p[a] && p[b]) { const [w, q] = String(p[a]).split('.'), g = doc.features.find(x => x.id === p.ref); if (w === 'sk' ? SKL.includes(q) : lengthKeys(g?.type).includes(q)) p[b] = /\bcopy\b/.test(p[b]) ? ex(p[b]) : String(p[b]).split(/([;,\n])/).map(t => /^[;,\n]$/.test(t) || !t.trim() ? t : ex(t.trim())).join(''); } if (Array.isArray(p.bf)) p.bf = p.bf.map(ref); if (Array.isArray(p.thick)) p.thick = p.thick.map(q => ({ ...q, at: ref(q.at), v: ex(q.v) })); for (const k of ['steps', 'fsteps']) if (Array.isArray(p[k])) p[k] = p[k].map(q => ({ ...q, ...Object.fromEntries(['d', 'd2', 'h'].filter(c => q[c] != null).map(c => [c, ex(q[c])])) })); if (p.psk) p.psk = skIn(p.psk); if (f.type === 'tpattern' && p.pts) p.pts = String(p.pts).split(/[;\n]/).map(r => r.split(/[,\t]/).map((q, i) => q.trim() && i !== 2 ? ex(q.trim()) : q.trim()).join(', ')).join('; '); if (p.on?.face) p.on = { ...p.on, face: ref(p.on.face) }; for (const k of ['to', 'to2', 'vtx', 'vtx2', 'fpick', 'dp', 'dp2', 'upto', 'upto2', 'ed', 'c1', 'c2', 'c3', 'fa', 'fb', 'axp', 'np', 'tf', 'mp', 'mp2', 'dp3', 'sf', 'ef', 'ta']) if (p[k] && typeof p[k] === 'object') p[k] = ref(p[k]); if (['hole', 'form'].includes(f.type) && p.more) p.more = list(p.more);
    const s = f.sk; if (s) { for (const key of SKL) if (s[key] !== undefined && !['fo', 'gb'].includes(key) || s[key]) s[key] = ex(s[key]); if (s.cutouts) s.cutouts = list(s.cutouts); Object.assign(s, skIn(s)); if (s.loops) s.loops = s.loops.map(l => l.map(p => [n(p[0]), n(p[1]), ...p.slice(2)])); if (s.pts) s.pts = s.pts.map(p => [n(p[0]), n(p[1]), ...p.slice(2)]);
      }
  }
  if (doc.sheet) for (const q of ['r', 'rw', 'rd']) if (doc.sheet[q] != null) doc.sheet[q] = ex(doc.sheet[q]);
  doc.units = to; return doc;
}
function whole(s) { let d = 0; for (const c of s) { if (c === '(') d++; if (c === ')' && --d < 0) return false; } return d === 0; }
const MM = { mm: 1, cm: 10, m: 1000, in: 25.4, '"': 25.4, '″': 25.4, '”': 25.4, ft: 304.8, "'": 304.8, '′': 304.8, '’': 304.8, thou: 0.0254, mil: 0.0254 };
const factor = (u, to) => u === '°' || u === 'deg' ? 1 : MM[u] / (MM[to] || 1);
// a number, or a closing bracket, straight followed by a unit
// (written without look-behind, which older iPhones reject)
const UNIT = /((?:^|[^\w.])(?:\d+\.?\d*|\.\d+)|\))\s*(mm|cm|in|ft|thou|mil|m|deg|"|″|”|'|′|’|°)(?!\w)/g;
export const hasUnit = s => { UNIT.lastIndex = 0; const r = UNIT.test(s); UNIT.lastIndex = 0; return r; };
export const unitize = (s, to) => s.replace(/(^|[^\w.)])(\d+)\s+(\d+)\/(\d+)/g, '$1($2+$3/$4)').replace(UNIT, (a, b, u) => { const f = factor(u, to); return f === 1 ? b : `${b}*${f}`; });
// millimetres in one unit
export const unitK = u => MM[u] || 1;
export const UNITS = { mm: 'Millimetres', cm: 'Centimetres', m: 'Metres', in: 'Inches', ft: 'Feet' };
// the unit a STEP file was drawn in, as far as it is inches or feet: 'in', or null for millimetres and everything else. Every set of units of the file has to say so
export function stepUnit(text) {
  const ids = new Set(); let at = -1, n = 0; while (n < 200 && (at = text.indexOf('GLOBAL_UNIT_ASSIGNED_CONTEXT', at + 1)) >= 0) { n++; const m = /^[^(]*\(\s*\(([^)]*)\)/.exec(text.slice(at, at + 400)); for (const q of m ? m[1].split(',') : []) ids.add(q.trim()); }
  if (!ids.size) return null; let inch = 0, other = 0; for (const m of text.matchAll(/(#\d+)\s*=\s*(\((?:[^;']|'[^']*')*?LENGTH_UNIT(?:[^;']|'[^']*')*);/g)) { if (!ids.has(m[1])) continue; if (/CONVERSION_BASED_UNIT\s*\(\s*'\s*(inch|inches|in|foot|feet|ft)\s*'/i.test(m[2])) inch++; else other++; }
  return inch && !other ? 'in' : null;
}
// the usual sets: a length and a mass that belong together
export const SYSTEMS = { MMGS: ['mm', 'g', 'millimetre, gram'], 'MM KG': ['mm', 'kg', 'millimetre, kilogram'], CGS: ['cm', 'g', 'centimetre, gram'], MKS: ['m', 'kg', 'metre, kilogram'], IPS: ['in', 'lb', 'inch, pound'], FPS: ['ft', 'lb', 'foot, pound'] };
// A whole model in metres or feet has numbers too small for lofts and sweeps to stay exact: its parts keep millimetres or inches, everything that is read out changes
export const partUnit = u => ({ m: 'mm', ft: 'in' })[u] || u || 'mm';
const LB = 453.59237;
// a mass in grams, a volume in mm³ and an area in mm², written in the units of a system
export const massIn = (g, u) => { if (!isFinite(g)) return '—'; const f = (v, d) => String(+v.toFixed(d)); return u === 'kg' ? `${f(g / 1000, g < 100 ? 5 : 3)} kg` : u === 'lb' ? `${f(g / LB, g < 450 ? 4 : 3)} lb` : u === 'g!' ? `${f(g, 1)} g` : g >= 2000 ? `${f(g / 1000, 3)} kg` : `${f(g, 1)} g`; };
// a mass in a unit that was asked for, with so many decimals: null when the usual way of writing it will do
export const MASSU = { g: 1, kg: 1000, lb: LB, oz: LB / 16 };
export const massAs = (g, u, dc) => isFinite(g) ? `${dc === '' || dc == null ? +(g / MASSU[u]).toPrecision(6) : (g / MASSU[u]).toFixed(dc)} ${u}` : '—';
// a moment of inertia (g·mm² inside) in kg·mm² or lb·in²
export const inertiaAs = (v, u, dc) => { const x = ['lb', 'oz'].includes(u) ? v / (LB * 645.16) : v * 1e-3; return dc !== '' && dc != null ? x.toFixed(dc) : Math.abs(x) >= 1e6 || (x && Math.abs(x) < 1e-3) ? x.toExponential(3) : String(+x.toPrecision(5)); };
export const volIn = (v, len) => len === 'in' ? `${+(v / 16387.064).toFixed(4)} in³` : `${+(v / 1000).toFixed(3)} cm³`, areaIn = (a, len) => len === 'in' ? `${+(a / 645.16).toFixed(3)} in²` : `${+(a / 100).toFixed(2)} cm²`;
export const presIn = (p, u) => u === 'psi' ? `${Math.round(p * 145.03774).toLocaleString('en')} psi` : `${+p.toPrecision(3)} MPa`;
// a number typed with a decimal comma is a number, not a formula
export const dotted = v => String(v ?? '').replace(/^(\s*[-+]?\d*),(\d+\s*)$/, '$1.$2');
