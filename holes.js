// What each hole type measures. One place for the 3D cut, the panel's summary line and the drawing callout. Everything here is in mm.
import { SCREWS, TAP, COARSE, UNC } from './kernel.js';
import * as STD from './standards.js';
const { THREADS, PORTS } = STD, DRILL = STD.DRILL || {}, CLEAR = STD.CLEAR || {}, SHCS = STD.SHCS || {}, CSK = STD.CSK || {};

export const FAMILIES = [['mc', 'Metric coarse'], ['mf', 'Metric fine'], ['unc', 'UNC'], ['unf', 'UNF'], ['unef', 'UNEF'], ['un', 'UN 8, 12 and 16 series'], ['g', 'BSP parallel (G)'], ['tr', 'Trapezoidal (Tr)'], ['acme', 'Acme']];
export const TAPERED = [['npt', 'NPT'], ['rc', 'BSPT (Rc)']];
export const famOf = k => THREADS[k]?.[0] || (k in COARSE ? 'mc' : k in UNC ? 'unc' : null);
export const sizesOf = fam => Object.keys(THREADS).filter(k => THREADS[k][0] === fam).sort((a, b) => THREADS[a][1] - THREADS[b][1] || THREADS[b][2] - THREADS[a][2]);
const SUF = { unc: ' UNC', unf: ' UNF', unef: ' UNEF', un: ' UN' };
export const threadLabel = k0 => { const k = sizeName(k0), t = THREADS[k]; if (!t) { const o = k in COARSE || k in UNC ? null : byName(k); return o ? `${o.fam === 'tr' ? 'Tr' : 'M'}${o.D} × ${o.P}` : k; } if (t[0] === 'mc') return `${k} × ${t[2]}`; if (t[0] === 'mf') return k.replace('x', ' × '); if (t[0] === 'tr') return k.replace('x', ' × '); return k + (SUF[t[0]] || ''); };
// a hole that is given a Ø and no screw size is that Ø, not the screw size a new hole starts with
export const ownDia = (p, was) => { if (p && p.d != null && String(p.d).trim() !== '' && p.std == null && !['tap', 'ttap', 'port', 'stack'].includes(p.kind ?? was?.kind)) p.std = 'custom'; return p; };
// Tr14×2, TR 14 x 2, m6, M8 x 1 and so on: the name the tables use, or what was typed when nothing matches
const NAMES = new Map(), plain = s => String(s).toLowerCase().replace(/[×*]/g, 'x').replace(/[\s-]+/g, '').replace(/,/g, '.').replace(/(unc|unf|unef|un)$/, '');
// a pitch the tables do not have: the shape of the thread follows from its name alone, its limits do not
const byName = k => { const m = /^(tr|m)(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)(p\d+)?$/.exec(plain(k)); if (!m || m[4] || !(+m[3] > 0 && +m[3] <= +m[2] / 3 && +m[2] <= 300)) return null; return { fam: m[1] === 'tr' ? 'tr' : 'mf', D: +m[2], P: +m[3], own: true }; };
export function sizeName(k) { if (k == null || THREADS[k] || k in COARSE || k in UNC || k === 'custom') return k; if (!NAMES.size) { for (const q of [...Object.keys(UNC), ...Object.keys(COARSE), ...Object.keys(THREADS)]) NAMES.set(plain(q), q); for (const q in COARSE) NAMES.set(plain(`${q}x${COARSE[q]}`), q); } return NAMES.get(plain(k)) || k; }
export const threadOf = k0 => { const k = sizeName(k0), t = THREADS[k]; if (t) return { fam: t[0], D: t[1], P: t[2], lo: t[3], hi: t[4] }; if (k in COARSE) return { fam: 'mc', D: parseFloat(k.slice(1)), P: COARSE[k] }; if (k in UNC) return { fam: 'unc', D: UNC[k][0], P: UNC[k][1] }; return byName(k);  };
// Tap drill: a listed drill where two charts agree. Otherwise the middle of the thread's minor diameter limits, and the panel says so.
export function drillOf(k0) { const k = sizeName(k0), s = TAP[k] ?? DRILL[k]?.[0]; if (s) return { d: s, name: DRILL[k]?.[1] || '', listed: true }; const t = threadOf(k); return t?.lo && t?.hi ? { d: (t.lo + t.hi) / 2, listed: false, lo: t.lo, hi: t.hi } : null; }
// Screws the hole can suit: [clearance close, normal, loose], head Ø and height, countersink Ø and angle
export const screwSizes = () => [...new Set([...Object.keys(SCREWS), ...Object.keys(CLEAR)])].sort((a, b) => (a[0] === 'M' ? 0 : 1) - (b[0] === 'M' ? 0 : 1) || mmOf(a) - mmOf(b));
const mmOf = k => { if (k[0] === 'M') return parseFloat(k.slice(1)); if (k[0] === '#') return 1.524 + 0.3302 * parseFloat(k.slice(1)); return k.split('-').reduce((s, q) => { const [a, b] = q.split('/'); return s + (b ? a / b : +a); }, 0) * 25.4; };
export function screwOf(k) {
  const s = SCREWS[k], c = CLEAR[k]; if (!s && !c) return null; const h = SHCS[k], q = CSK[k];
  return { clr: { close: c?.[0] ?? null, normal: c?.[1] ?? s?.clr ?? null, loose: c?.[2] ?? null }, head: h?.[0] ?? s?.head ?? null, headH: h?.[1] ?? s?.headH ?? null, csk: q?.[0] ?? s?.csk ?? null, ang: q?.[0] ? q[1] : 90, sure: !!q?.[0] };
}
export const portNames = std => Object.keys(PORTS).filter(k => !std || PORTS[k].std === std);
export const portOf = k => PORTS[k];
const f2 = v => String(+v.toFixed(2));

// p: the feature's settings. num(value, label) reads a number in mm, blank() tells if a box is empty. depth is worked out by the caller.
// Returns {prof: [[radius, height]…] from the bottom up, d: drill Ø, note, call: drawing text}
export function holeSpec(p, num, blank, o) { const q = shapeSpec(p, num, blank, o); q.prof = through(q.prof); q.len = o.through ? 0 : p.kind === 'stack' ? q.stack.reduce((s, x) => s + x.h, 0) : o.depth; if (!blank(p.fsd) && p.kind !== 'ttap' && p.kind !== 'port' && !/slot$/.test(p.kind || '')) { const D = num(p.fsd, 'Countersink on the far side'), A = blank(p.fsa) ? 90 : num(p.fsa, 'Angle', true); if (!o.through) throw new Error('A countersink on the far side needs a hole that goes through'); if (!(D > q.d)) throw new Error('The countersink on the far side must be wider than the hole'); if (!(A > 20 && A < 170)) throw new Error('Countersink angle must be 20 to 170'); q.far = { cd: D, ang: A, d: q.d }; } return q; }
// No edge may lie on the face the hole starts from: walls and cones carry straight on past it, so the cut always crosses the face cleanly
function through(pr) {
  const P = pr.filter((v, i) => !i || Math.abs(v[0] - pr[i - 1][0]) > 1e-9 || Math.abs(v[1] - pr[i - 1][1]) > 1e-9), k = P.findIndex((v, i) => i && Math.abs(v[1]) < 1e-9 && v[0] > 1e-9 && P[i + 1] && P[i + 1][1] > 0 && Math.abs(P[i + 1][0] - v[0]) < 1e-9);
  if (k > 0) { const [r0, y0] = P[k - 1], [r, y] = P[k], e = P[k + 1][1], s = y - y0 > 1e-9 ? (r - r0) / (y - y0) : 0; P.splice(k, 2, [r + s * e, e]); }
  return P.filter((v, i) => !(i && i < P.length - 1 && Math.abs(P[i - 1][0] - v[0]) < 1e-9 && Math.abs(P[i + 1][0] - v[0]) < 1e-9 && v[0] > 1e-9));
}
// thread classes that can be asked for on a drawing. They are words for the callout and change nothing in the model
export const classesOf = fam => ({ mc: ['6H', '6G', '5H', '4H', '7H'], mf: ['6H', '6G', '5H', '4H', '7H'], unc: ['1B', '2B', '3B'], unf: ['1B', '2B', '3B'], unef: ['2B', '3B'], un: ['2B', '3B'], tr: ['7H', '8H', '9H'], acme: ['2G', '3G', '4G'] }[fam] || []);
export const withClass = (name, fam, c) => !c || !classesOf(fam).includes(c) ? name : name + (['unc', 'unf', 'unef', 'un'].includes(fam) || fam === 'mc' || fam === 'mf' ? '-' : ' ') + c;
function shapeSpec(p, num, blank, o) {
  const kind = p.kind || 'simple', slot = /slot$/.test(kind), base = kind.replace('slot', '') || 'simple', comp = o.comp || 0, out = { slot: 0, call: [] }; let { depth } = o; const e = 0.01;
  if (slot) { out.slot = num(p.sl, 'Slot length'); if (!(out.slot > 0)) throw new Error('Slot length must be above 0'); }
  const tip = d => p.tip && !o.through ? d / 2 / Math.tan(59 * Math.PI / 180) : 0; // 118° drill point below the full depth
  const done = (d, top) => { const t = tip(d); out.d = d; out.prof = [[0, -depth - t], ...(t ? [[d / 2, -depth]] : [[d / 2, -depth]]), ...top, [top.length ? top[top.length - 1][0] : d / 2, e], [0, e]]; const ch = blank(p.ns) || /^cs/.test(base) ? 0 : num(p.ns, 'Entry chamfer'); if (ch > 0) { const r = top.length ? top[top.length - 1][0] : d / 2, y = top.length > 1 ? top[top.length - 2][1] : -depth; if (ch >= Math.abs(y)) throw new Error('Entry chamfer is deeper than the first step'); out.prof.splice(-2, 2, [r, -ch], [r + ch, 0], [r + ch, e], [0, e]); if (top.length && top[top.length - 1][1] === 0) out.prof.splice(out.prof.length - 5, 1); } return out; };
  if (base === 'tap') {
    const k = p.tsize || 'M6', q = drillOf(k), t = threadOf(k); if (!q) throw new Error('No tap drill size is confirmed for this thread. Use Simple and type the Ø'); if (o.through === false && !(depth > 0)) throw new Error('Depth must be above 0');
    out.thread = k; out.note = q.listed ? `Tap drill Ø${f2(q.d)}${q.name ? ` (${q.name})` : ''}` : `Drawn at Ø${f2(q.d)}, the middle of the minor Ø limits ${f2(q.lo)} to ${f2(q.hi)}. No drill size is confirmed`; const full = p.tgo === '2d' ? 2 * t.D : p.tgo === 'full' || blank(p.tdep) ? 0 : num(p.tdep, 'Thread depth'), own = blank(p.dd) ? 0 : num(p.dd, 'Drill Ø'), dr = own || q.d; if (full > depth + 1e-9) throw new Error(`The thread is deeper than the hole. Make the hole at least ${f2(full)} mm deep`); if (own && !(own < t.D && own > t.D - 1.6 * t.P)) throw new Error(`A drill of Ø${f2(own)} does not suit ${threadLabel(k)}: between Ø${f2(t.D - 1.6 * t.P)} and Ø${f2(t.D)} there is something to cut`); if (own) out.note = `Your own drill, Ø${f2(own)}. The table says Ø${f2(q.d)}${q.name ? ` (${q.name})` : ''}`; if (full && !o.through) out.note += `. Thread ${f2(full)} mm deep, ${f2(depth - full)} mm of drilled hole below it`;
    out.tap = { d: dr, D: t.D, name: withClass(threadLabel(k), t.fam, p.tcl), dep: full, bare: !q.listed && !own }; return done(dr, []);
  }
  if (base === 'ttap') {
    const k = p.tsize && THREADS[p.tsize]?.[4] && ['npt', 'rc'].includes(THREADS[p.tsize][0]) ? p.tsize : 'NPT 1/4-18', t = THREADS[k], L1 = t[4], L = Math.min(depth, o.through ? 2 * L1 : depth), r0 = t[3] / 2, r1 = r0 - L / 32; if (!(r1 > 0)) throw new Error('This tapered hole is too deep'); const Lm = L1 + 3 * t[2]; if (depth < Lm - 1e-9) throw new Error(`Make it at least ${f2(Lm)} mm deep: ${f2(L1)} hand-tight, plus 3 turns to seal`);
    out.d = 2 * r0; out.tap = { d: 2 * r0, name: k, dep: 0, taper: true }; out.note = `Ø${f2(2 * r0)} at the face, taper 1:16. Hand-tight length ${f2(L1)} mm, then about 3 turns to seal` + (DRILL[k.replace(/-[\d.]+$/, '')] ? `. Drill ${DRILL[k.replace(/-[\d.]+$/, '')][1]} in is shop practice for tapping without a reamer. Charts differ` : ''); out.prof = [[0, -depth], [r1, -depth], ...(depth > L + 1e-9 ? [[r1, -L]] : []), [r0, 0], [r0, e], [0, e]]; return out;
  }
  if (base === 'stack') { // as many diameters as wanted, from the face down. A second Ø makes a step a cone
    const S = Array.isArray(p.steps) ? p.steps : []; if (S.length < 2) throw new Error('Give at least two steps, from the face down, such as steps: [{ d: 20, h: 5 }, { d: 10 }]'); const pr = [[0, 0]]; let y = 0; const L = S.map((s, i) => { const a = num(s.d, `Ø of step ${i + 1}`), b = blank(s.d2) ? a : num(s.d2, `Second Ø of step ${i + 1}`), last = i === S.length - 1, h = blank(s.h) ? last ? depth - y : NaN : num(s.h, `Depth of step ${i + 1}`); if (!(a > 0 && b > 0)) throw new Error(`The Ø of step ${i + 1} must be above 0`); if (!(h > 0)) throw new Error(last ? 'The steps above it already reach the end of the hole' : `Give step ${i + 1} a depth`); y += h; if (last && !blank(s.h)) depth = y; else if (y > depth + 1e-9) throw new Error('The steps are deeper than the hole'); return { a: a + comp, b: b + comp, h, y }; });
    const l = L[L.length - 1], t = p.tip && !o.through ? l.b / 2 / Math.tan(59 * Math.PI / 180) : 0; out.d = Math.min(...L.map(q => q.b)); out.prof = [[0, -l.y - t], ...L.slice().reverse().flatMap(q => [[q.b / 2, -q.y], [q.a / 2, -(q.y - q.h)]]), [L[0].a / 2, e], [0, e]]; out.stack = L.map((q, i) => ({ d: q.a, d2: q.b, h: i === L.length - 1 && o.through ? 0 : q.h })); out.note = L.map((q, i) => `Ø${f2(q.a)}${q.b !== q.a ? ` to Ø${f2(q.b)}` : ''} ${i === L.length - 1 && o.through ? 'through' : `× ${f2(q.h)}`}`).join(', '); return out;
  }
  if (base === 'port') {
    const k = PORTS[p.port] ? p.port : Object.keys(PORTS)[3], q = PORTS[k], dr = drillOf(q.th), t = threadOf(q.th), d = dr ? dr.d : null; if (!d) throw new Error('No minor diameter is confirmed for this port thread'); const P = Math.max(q.drill, blank(p.depth) ? 0 : num(p.depth, 'Drill depth')), pass = blank(p.pass) ? 0 : num(p.pass, 'Passage depth'), sf = p.sf ? (blank(p.sfd) ? Math.min(1, q.sfd || 1) : num(p.sfd, 'Spotface depth')) : 0;
    const a = q.ca * Math.PI / 180, rc = q.cd / 2, pr = []; pr.push([0, -P - pass - (pass ? 0 : tip(d))]); const pd = pass && !blank(p.passd) ? num(p.passd, 'Passage diameter') : q.pass; if (pass && !(pd > 0 && pd < d)) throw new Error(`The passage must be smaller than the tap drill, Ø${f2(d)}`); if (pass) pr.push([pd / 2, -P - pass], [pd / 2, -P]); pr.push([d / 2, -P]); const rb = Math.max(d / 2, rc - q.cz * Math.tan(a)); pr.push([d / 2, -q.cz], [rb, -q.cz], [rc, 0]);
    if (sf) { for (const v of pr) v[1] -= sf; pr.push([q.sf / 2, -sf], [q.sf / 2, e]); } else pr.push([rc, e]); pr.push([0, e]); out.prof = pr.filter((v, i) => !i || Math.abs(v[0] - pr[i - 1][0]) > 1e-9 || Math.abs(v[1] - pr[i - 1][1]) > 1e-9); out.d = d;
    out.tap = { d, D: t.D, off: sf, name: `${k.replace(/^ISO 6149 |^ISO 1179 /, '')} port, ${q.std}, ${threadLabel(q.th)}`, dep: q.full, port: true }; out.note = `${threadLabel(q.th)}, full thread at least ${f2(q.full)} mm, tap drill at least ${f2(q.drill)} mm deep with a bottoming tap (deeper with a standard one), measured from the spotface${dr.listed ? '' : `. Bore drawn at Ø${f2(d)}, the middle of its limits`}${q.std === 'ISO 1179-1' ? '. Narrow spotface, for stud ends B and E' : ''}${pass || q.pass ? `, passage Ø${f2(pd)}` : ''}${q.tube ? `, for ${q.tube} in tube` : ''}`; return out;
  }
  const s = p.std && p.std !== 'custom' ? screwOf(p.std) : null; let d;
  if (s) { const fc = p.fitc || 'normal'; d = s.clr[fc]; if (d == null) throw new Error(`No ${fc} clearance size is confirmed for ${p.std}`); } else d = num(p.d, 'Diameter');
  if (!(d > 0)) throw new Error('Diameter must be above 0'); if (p.fit && p.fit !== 'none' && !s) d += 2 * o.fit(p.fit); d += comp;
  if (base === 'cb' || base === 'cbore') {
    if (s && (s.head == null || (s.headH == null && blank(p.cbh)))) throw new Error(`No screw head size is confirmed for ${p.std}`); const cd = (s ? s.head + Math.max(1, d - comp - mmOf(p.std)) : num(p.cbd, 'Counterbore Ø')) + comp, ch = (s && blank(p.cbh) ? s.headH : num(p.cbh, 'Counterbore depth')) + (blank(p.hc) ? 0 : num(p.hc, 'Head clearance')); if (!(cd > d && ch > 0)) throw new Error('Counterbore must be bigger than the hole'); if (ch >= depth) throw new Error('The counterbore is deeper than the hole');
    if (s) out.note = `Hole Ø${f2(d)}, counterbore Ø${f2(cd)} × ${f2(ch)} deep`; out.cb = { cd, ch }; const uh = blank(p.uh) ? 0 : num(p.uh, 'Countersink under the head'); if (uh && !(uh > d && uh < cd)) throw new Error('The countersink under the head must be wider than the hole and narrower than the counterbore'); if (uh && ch + (uh - d) / 2 >= depth) throw new Error('The countersink under the head is deeper than the hole'); return done(d, [...(uh ? [[d / 2, -ch - (uh - d) / 2], [uh / 2, -ch]] : [[d / 2, -ch]]), [cd / 2, -ch], [cd / 2, 0]]);
  }
  if (base === 'cs' || base === 'csink') {
    if (s && s.csk == null) throw new Error(`No flat head size is confirmed for ${p.std}`); const ang = s ? s.ang : blank(p.csa) ? 90 : num(p.csa, 'Angle', true), hc = blank(p.hc) ? 0 : num(p.hc, 'Head clearance'), cd = (s ? s.csk : num(p.csd, 'Countersink Ø')) + comp; if (!(cd > d)) throw new Error('Countersink must be bigger than the hole'); if (!(ang > 20 && ang < 170)) throw new Error('Countersink angle must be 20 to 170');
    const h = (cd - d) / 2 / Math.tan(ang * Math.PI / 360); if (h + hc >= depth) throw new Error('The countersink is deeper than the hole'); if (s) out.note = `Hole Ø${f2(d)}, countersink Ø${f2(cd)} × ${ang}°` + (s.sure ? '' : '. Only one source for this head Ø, so check it against your screw'); out.sink = { d, cd, ang }; return done(d, [[d / 2, -h - hc], [cd / 2, -hc], [cd / 2, 0]].filter((v, i) => i < 2 || hc));
  }
  if (s) out.note = `Hole Ø${f2(d)}`; return done(d, []);
}
export const morePoints = s => String(s || '').split(';').map(t => t.split(',').map(q => q.trim())).filter(q => q.length === 2 && q[0] !== '' && q[1] !== '');
