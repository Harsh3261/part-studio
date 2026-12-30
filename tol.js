// Tolerances of a size: the kinds, ISO 286 fits, how they are written and what limits they give. Used on the model, in sketches, on drawings and by the inspection sheet
// BEGIN DATA ISO 286-1 base tables, micrometres, from SPC Tools (tests/fits.test.js there checks them against published ISO 286-2 values). Sizes over .. up to, mm
const R = [[0, 3], [3, 6], [6, 10], [10, 18], [18, 30], [30, 50], [50, 80], [80, 120], [120, 180], [180, 250], [250, 315], [315, 400], [400, 500]];
const IT = { 4: [3, 4, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20], 5: [4, 5, 6, 8, 9, 11, 13, 15, 18, 20, 23, 25, 27], 6: [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36, 40], 7: [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57, 63], 8: [14, 18, 22, 27, 33, 39, 46, 54, 63, 72, 81, 89, 97], 9: [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140, 155], 10: [40, 48, 58, 70, 84, 100, 120, 140, 160, 185, 210, 230, 250], 11: [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360, 400] };
const ES = { d: [-20, -30, -40, -50, -65, -80, -100, -120, -145, -170, -190, -210, -230], e: [-14, -20, -25, -32, -40, -50, -60, -72, -85, -100, -110, -125, -135], f: [-6, -10, -13, -16, -20, -25, -30, -36, -43, -50, -56, -62, -68], g: [-2, -4, -5, -6, -7, -9, -10, -12, -14, -15, -17, -18, -20], h: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
const EI = { k: [0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 5], m: [2, 4, 6, 7, 8, 9, 11, 13, 15, 17, 20, 21, 23], n: [4, 8, 10, 12, 15, 17, 20, 23, 27, 31, 34, 37, 40], p: [6, 12, 15, 18, 22, 26, 32, 37, 43, 50, 56, 62, 68] };
// END DATA
export const HOLES = ['H6', 'H7', 'H8', 'H9', 'H10', 'H11', 'G6', 'G7', 'F7', 'F8', 'E8', 'JS7', 'K7', 'M7', 'N7', 'P7'], SHAFTS = ['h6', 'h7', 'h8', 'h9', 'h11', 'g6', 'f7', 'e8', 'd9', 'js6', 'k6', 'm6', 'n6', 'p6'];
// upper and lower deviation in millimetres of a class such as H7 or g6 at a size in millimetres; null where it is not covered
export function fitDev(cls, D) {
  const m = /^([A-Za-z]{1,2})(\d{1,2})$/.exec(String(cls || '').trim()); if (!m || !(D > 0)) return null; const r = R.findIndex(q => D > q[0] && D <= q[1]), g = +m[2]; if (r < 0 || !IT[g]) return null;
  const t = IT[g][r], low = m[1].toLowerCase(), hole = m[1] !== low, o = (up, lo) => ({ up: up / 1000, lo: lo / 1000 }); if (hole && m[1] !== m[1].toUpperCase()) return null;
  if (low === 'js') return o(t / 2, -t / 2); if (!hole) { if (ES[low]) return o(ES[low][r], ES[low][r] - t); if (EI[low]) { const e = low === 'k' && g > 7 ? 0 : EI[low][r]; return o(e + t, e); } return null; }
  if (ES[low]) return o(-ES[low][r] + t, -ES[low][r]); if (!EI[low] || (low !== 'p' && g > 8)) return null; const d = r > 0 && (low !== 'p' || g <= 7) && IT[g - 1] ? t - IT[g - 1][r] : 0; let u = -EI[low][r] + d; if (low === 'm' && g === 6 && r === 10) u = -9; return o(u, u - t);
}
// a class with no numbers on file here, such as N9 or r6: whoever draws types them from a table of their own
const noFile = (c, v) => { c = String(c || '').trim(); return !!c && !/\//.test(c) && !(v > 0 ? fitDev(c, v) : fitDev(c, 10) || fitDev(c, 100)); };
const devOf = (t, v, uf) => fitDev(t.c, v) || (noFile(t.c, v) && (num(t.up) != null || num(t.lo) != null) ? { up: (num(t.up) || 0) * uf, lo: (num(t.lo) || 0) * uf } : null);
export const KINDS = [['', 'No tolerance'], ['sym', '± equal'], ['dev', '+ and −'], ['lim', 'Limits'], ['min', 'MIN'], ['max', 'MAX'], ['fit', 'Fit'], ['fitv', 'Fit with its numbers'], ['basic', 'Basic'], ['ref', 'Reference']];
const num = x => { const v = parseFloat(String(x ?? '').replace(',', '.').replace('−', '-')); return isFinite(v) ? v : null; }, dec = s => (String(s).split('.')[1] || '').length;
const sg = x => { const s = String(x).replace('−', '-'), v = num(s); return (v > 0 && !/^\+/.test(s) ? '+' : '') + s; }, trim = v => String(+v.toFixed(4)), even = (a, b) => { const n = Math.max(dec(a), dec(b)), f = s => num(s) === 0 ? '0' : /^[+\-−]?[\d.,]+$/.test(s) && dec(s) < n ? s + (dec(s) || /\./.test(s) ? '' : '.') + '0'.repeat(n - dec(s)) : s; return [f(a), f(b)]; };
// t: the tolerance, n: the size as written, v: the size in mm (or degrees), uf: mm per unit
export function tolParts(t, n, v, uf = 1, ang = false) {
  if (!t?.k) return { main: n }; const c = String(t.c || '').trim(); if (t.k === 'sym') return { main: t.up ? `${n} ±${String(t.up).replace(/^[+±-]/, '')}${ang ? '°' : ''}` : n }; if (t.k === 'dev') return t.up || t.lo ? (([up, lo]) => ({ main: n, up, lo }))(even(sg(t.up || '0'), sg(t.lo || '0'))) : { main: n };
  if (t.k === 'lim') { if (!t.up && !t.lo) return { main: n }; const d = Math.max(dec(String(n).replace(/[^\d.].*$/, '')), dec(t.up || '0'), dec(t.lo || '0')), b = v / (ang ? 1 : uf); return { main: '', up: (b + (num(t.up) || 0)).toFixed(d), lo: (b + (num(t.lo) || 0)).toFixed(d) }; }
  if (t.k === 'min') return { main: n + ' MIN' }; if (t.k === 'max') return { main: n + ' MAX' }; if (t.k === 'fit') return { main: c ? `${n} ${c}` : n };
  if (t.k === 'fitv' && /\//.test(c) && !ang) { /* hole and shaft together, each with its limits */ const L = c.split('/').map(q => q.trim()).slice(0, 2), w = q => { const f = fitDev(q, v); return f ? `${q} ${even(sg(trim(f.up / uf)), sg(trim(f.lo / uf))).join(' / ')}` : q; }; return { main: n, up: w(L[0]), lo: w(L[1] || '') }; }
  if (t.k === 'fitv') { const f = !ang && devOf(t, v, uf); return f ? (([up, lo]) => ({ main: `${n} ${c}`, up, lo }))(even(sg(trim(f.up / uf)), sg(trim(f.lo / uf)))) : { main: c ? `${n} ${c}` : n }; } if (t.k === 'ref') return { main: `(${n})` }; return { main: n, box: t.k === 'basic' };
}
// on one line, for a label on the model or in a sketch
export function tolLine(t, n, v, uf, ang) { const p = tolParts(t, n, v, uf, ang); return p.box ? `[${p.main}]` : p.up ? (p.main ? `${p.main} ${p.up === '+' + p.lo.slice(1) && /^-/.test(p.lo) ? '±' + p.up.slice(1) : `${p.up} / ${p.lo}`}` : `${p.up} – ${p.lo}`) : p.main; }
// lower and upper limit in the unit of the size; null where there is none
export function limits(t, v, uf = 1, ang = false) {
  const b = v / (ang ? 1 : uf), r = x => +x.toFixed(9), a = num(t?.up), l = num(t?.lo); if (!t?.k) return { lo: null, hi: null }; if (t.k === 'sym') return a == null ? { lo: null, hi: null } : { lo: r(b - Math.abs(a)), hi: r(b + Math.abs(a)) };
  if (t.k === 'dev' || t.k === 'lim') return a == null && l == null ? { lo: null, hi: null } : { lo: r(b + Math.min(a ?? 0, l ?? 0)), hi: r(b + Math.max(a ?? 0, l ?? 0)) }; if (t.k === 'min') return { lo: r(b), hi: null }; if (t.k === 'max') return { lo: null, hi: r(b) };
  if (t.k === 'fit' || t.k === 'fitv') { const f = !ang && devOf(t, v, uf); if (f) return { lo: r(b + f.lo / uf), hi: r(b + f.up / uf) }; } return { lo: null, hi: null };
}
// the controls. a: extra attribute that names the box, so that whoever shows them can read them back
export function tolHTML(t, a, ang, v) {
  t ||= {}; const k = t.k || '', inp = (f, v, ph, more = '') => `<input ${a} data-tf="${f}" value="${String(v || '').replace(/"/g, '&quot;')}" placeholder="${ph}" aria-label="${ph}" autocomplete="off" autocapitalize="off" spellcheck="false" ${more}>`;
  return `<div class="tolr"><select ${a} data-tf="k" aria-label="Tolerance">${KINDS.filter(q => !ang || !/^fit/.test(q[0])).map(([o, l]) => `<option value="${o}" ${o === k ? 'selected' : ''}>${l}</option>`).join('')}</select>${k === 'sym' ? inp('up', t.up, '± how much') : k === 'dev' || k === 'lim' ? inp('up', t.up, 'Upper, 0.1') + inp('lo', t.lo, 'Lower, -0.05') : /^fit/.test(k) ? inp('c', t.c, 'Class, H7, g6 or H7/g6', 'list="tolCls"') + `<datalist id="tolCls">${[...HOLES, ...SHAFTS].map(c => `<option>${c}</option>`).join('')}</datalist>` : ''}${k === 'fitv' && noFile(t.c, v) ? inp('up', t.up, 'Upper, 0.1') + inp('lo', t.lo, 'Lower, -0.05') : ''}</div>${k === 'fitv' && noFile(t.c, v) ? `<p class="note" style="margin:4px 0">There are no numbers on file for ${String(t.c).replace(/[<>&]/g, '')}${v > 500 ? ' at this size' : ''}. Type the two limits from your own table.</p>` : ''}`;
}
// read one of the controls back into the tolerance; gives the new one, or undefined for none
export function tolSet(t, f, v) { const q = { ...(t || {}) }; if (f === 'k') { q.k = v; if (!v) return undefined; if (!/^fit/.test(v)) delete q.c; else q.c ||= 'H7'; if (!['sym', 'dev', 'lim'].includes(v)) { delete q.up; delete q.lo; } if (v === 'sym') delete q.lo; } else { v = String(v).trim().replace(',', '.').replace('−', '-'); if (f === 'c') { const m = /^([a-z]+)\s*(\d+)$/i.exec(v); if (m) v = m[1] + m[2]; if (v !== q.c) { delete q.up; delete q.lo; } } if (v) q[f] = v; else delete q[f]; } return q; }
