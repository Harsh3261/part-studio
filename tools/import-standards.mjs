// Makes standards.js from Harsh's own verified data (SPC Tools) and the checked size tables in tools/sizes/.
// Run: node tools/import-standards.mjs /path/to/spc-tools/index.html
// Values are copied by script, never retyped. A size missing from the sources stays missing here.
import fs from 'fs';
const src = fs.readFileSync(process.argv[2], 'utf8');
const grab = n => { const i = src.indexOf('var ' + n + ' = '); if (i < 0) throw new Error('missing ' + n); const st = i + ('var ' + n + ' = ').length, end = src.indexOf(src[st] === '{' ? '};' : '];', st) + 1; return eval('(' + src.slice(st, end) + ')'); };
const mm = v => +(v * 25.4).toFixed(5), T = {};
const iso = grab('TH_261');
for (const r of grab('TH_M')) { const [, D, P, , , , , , lo, hi] = r, coarse = iso[String(D)]?.[0] === P && D !== 35; // M35 × 1.5 is a preferred size but not a coarse thread
  T[coarse ? 'M' + D : `M${D}x${P}`] = [coarse ? 'mc' : 'mf', D, P, lo, hi]; }
for (const r of [...grab('TH_U'), ...grab('TH_U_ADD')]) { const s = String(r[3]).toUpperCase(), fam = { UNC: 'unc', UNF: 'unf', UNEF: 'unef' }[s] || (/^1-(1\/8|1\/4|3\/8|1\/2)-12/.test(r[0]) ? 'unf' : 'un'); const size = r[0].replace(/\s*(\d+-)?UN[A-Z]*.*$/, '').trim(); T[size] = [fam, mm(r[1]), +(25.4 / r[2]).toFixed(6), mm(r[13]), mm(r[14])]; }
for (const r of grab('TH_BSP2')) { const k = r[0].split(' ')[0]; T[k] = ['g', r[3], r[2], r[6], r[7]]; }
for (const r of grab('TH_A2')) T[r[0]] = ['acme', mm(r[1][1]), +(25.4 / +r[0].split('-').pop()).toFixed(6), mm(r[6][0]), mm(r[6][1])];
if (T['Acme 5-2']) T['Acme 5-2'][4] = null; // the source breaks the tolerance rule every other size follows, so its upper limit stays blank until the printed table is read
for (const r of grab('TH_TR2')) { const m = r[0].match(/Tr(\d+)\s*×\s*([\d.]+)/); T[`Tr${m[1]}x${m[2]}`] = ['tr', +m[1], +m[2], r[6][0], r[6][1]]; }
// tapered pipe: [family, major at the face, pitch, minor at the face, hand-tight length]; taper is 1:16 on the diameter
const f = (o, k) => parseFloat(o.fields.find(x => x[0].startsWith(k))[1]);
for (const o of grab('TH_NPT')) { const P = 25.4 / f(o, 'Threads per inch'), E1 = f(o, 'E1') * 25.4, h = f(o, 'Thread height') * 25.4; if (f(o, 'Pipe OD') > 4.6) continue; T[o.label] = ['npt', +(E1 + h).toFixed(4), +P.toFixed(6), +(E1 - h).toFixed(4), mm(f(o, 'L1'))]; }
for (const o of grab('TH_BSPT')) T[o.label.replace('BSPT R', 'Rc')] = ['rc', f(o, 'Major diameter'), f(o, 'Pitch'), f(o, 'Minor diameter'), f(o, 'Basic gauge length')];
// hydraulic ports, in mm: [thread key, name, passage, full thread min, chamfer Ø, chamfer depth, chamfer angle per side, spotface Ø, spotface depth, tap drill depth min]
const ports = {};
for (const r of grab('PT_J1926')) { const k = r[2].replace(/\s*UN[A-Z]*-2B/, '').trim(); ports[`SAE ${r[0].replace('−', '-')}`] = { std: 'SAE J1926-1', tube: r[1], th: k, pass: mm(r[3]), full: mm(r[4]), cz: mm(r[5]), cd: mm(r[9]), ca: r[11], sf: mm(r[10]), sfd: mm(r[8]), drill: mm(r[7]) }; }
for (const r of grab('PT_6149')) { const [D, P] = r[0].replace('M', '').split(' × ').map(Number), k = T['M' + D]?.[2] === P ? 'M' + D : `M${D}x${P}`; if (T[k]?.[3] == null) { console.log('left out, no confirmed minor diameter:', r[0]); continue; } ports[`ISO 6149 M${D}×${P}`] = { std: 'ISO 6149-1', th: k, D, P, pass: r[3], full: r[8], cz: r[5], cd: r[4], ca: r[9], sf: r[1], sfd: r[7], drill: r[6] }; }
for (const r of grab('PT_1179')) { if (r[5] == null) continue; ports[`ISO 1179 ${r[0]}`] = { std: 'ISO 1179-1', th: 'G' + r[0].slice(2).replace(' ', '-'), pass: r[2], full: r[8], cd: r[3], cz: r[7], ca: 0, sf: r[5], sfd: 0, drill: r[9] }; }
for (const [n, p] of Object.entries(ports)) if (!T[p.th]) { if (p.D) { T[p.th] = ['mf', p.D, p.P, null, null]; } else console.log('port without thread row', n, p.th); }
const read = n => { const p = new URL('./sizes/' + n, import.meta.url); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
const H0 = read('hole_sizes.json'), M = read('materials.json'), one = o => Object.entries(o || {}).filter(([, v]) => v && Object.values(v).some(x => typeof x === 'number'));
const conv = (v, k) => v[k] == null ? null : v.unit === 'in' ? +(v[k] * 25.4).toFixed(4) : v[k];
const H = H0; // coarse sizes the thread tables lack: the pitch and drill are in two charts, the minor diameter limits stay blank
for (const [k, D, P] of [['M18', 18, 2.5], ['M33', 33, 3.5]]) if (!T[k] && H?.tap?.[k]?.d) T[k] = ['mc', D, P, null, null];
// coarse sizes named by their own pitch: usable as outside threads and callouts. Their minor diameter limits are not confirmed, so no tap drill is offered
for (const [k, D, n] of [['1-1/8-7', 1.125, 7], ['1-1/4-7', 1.25, 7], ['1-3/8-6', 1.375, 6], ['1-1/2-6', 1.5, 6], ['1-3/4-5', 1.75, 5], ['2-4.5', 2, 4.5]]) T[k] ||= ['unc', mm(D), +(25.4 / n).toFixed(6), null, null];
for (const D of [7, 39, 45, 52, 60, 64]) if (iso[D]?.[0] > 0) T['M' + D] ||= ['mc', D, iso[D][0], null, null]; // coarse pitches from the ISO 261 table
const norm = k => k.replace(/\s*×\s*/g, 'x').replace(/^G /, 'G');
let out = `// Generated by tools/import-standards.mjs. Do not edit by hand.
// Threads and ports: from SPC Tools (ASME B1.1, ISO 965-2, ISO 261, ISO 228-1, ASME B1.5, ISO 2904, ASME B1.20.1, ISO 7-1, SAE J1926-1, ISO 6149-1, ISO 1179-1), two sources each.
// [family, major Ø mm, pitch mm, internal minor Ø min, max]; tapered pipe: [family, major Ø at the face, pitch, minor Ø at the face, hand-tight length]
export const THREADS = ${JSON.stringify(T).replace(/\],"/g, '],\n"')};
export const PORTS = ${JSON.stringify(ports).replace(/\},"/g, '},\n"')};
`;
if (H) { const tap = {}, clear = {}, shcs = {}, csk = {}, hex = {};
  for (const [k, v] of one(H.tap)) tap[norm(k)] = v.drill ? [conv(v, 'd'), v.drill] : [conv(v, 'd')];
  for (const [k, v] of one(H.clear)) clear[k] = v.unit === 'in' ? [conv(v, 'close'), conv(v, 'normal'), conv(v, 'loose')] : [conv(v, 'fine'), conv(v, 'medium'), conv(v, 'coarse')];
  for (const [k, v] of one(H.shcs)) shcs[k] = [conv(v, 'head'), conv(v, 'height')]; for (const [k, v] of one(H.csk)) csk[k] = [conv(v, 'head'), v.angle]; for (const [k, v] of one(H.hex)) hex[k] = [conv(v, 'af'), conv(v, 'height')];
  out += `// Drills, clearance holes and heads: tools/sizes/hole_sizes.json lists the two sources for every value.
export const DRILL = ${JSON.stringify(tap)};
// clearance Ø: [close, normal, loose]
export const CLEAR = ${JSON.stringify(clear)};
export const SHCS = ${JSON.stringify(shcs)};
export const CSK = ${JSON.stringify(csk)};
export const HEX = ${JSON.stringify(hex)};
`; }
if (M) { // 304: three US tables agree on 8.0 and EN 10088-1 prints 7.9, so the value is kept and the difference is shown
  const lib = {}, say = { 304: 'US tables give 8.0; EN 10088-1 gives 7.9' }; if (M['304']) M['304'].density ??= 8;
  for (const g of ['Steel', 'Stainless', 'Cast iron', 'Aluminium', 'Copper alloy', 'Titanium', 'Plastic', 'Rubber']) for (const [k, v] of Object.entries(M)) if (v?.group === g) { const s = v.strength; lib[/^\d{3}$/.test(k) ? k + ' stainless' : /^\d{4}$/.test(k) ? k + ' aluminium' : k] = { g, d: v.density ?? null, E: v.E ?? null, nu: v.nu ?? null, a: v.cte ?? null, ...(s?.yield ? { s: [s.yield, s.tensile, s.condition || '', s.basis || '', s.spec || ''] } : {}), ...(say[k] || v.say ? { n: say[k] || v.say } : /density: WEAK/.test(v.note || '') ? { n: 'The two density sources may share an origin' } : {}) }; }
  out += `// Density g/cm³, modulus GPa, Poisson, expansion 1e-6/K, strength MPa [yield, tensile, condition, basis, spec]: tools/sizes/materials.json lists the sources. null = not confirmed by two sources.
export const MATLIB = ${JSON.stringify(lib).replace(/\},"/g, '},\n"')};
`; }
fs.writeFileSync(new URL('../standards.js', import.meta.url), out); const c = {}; for (const v of Object.values(T)) c[v[0]] = (c[v[0]] || 0) + 1; console.log(c, 'ports', Object.keys(ports).length, (out.length / 1000).toFixed(1) + ' kB');
