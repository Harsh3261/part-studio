// Which size of the model a size on the drawing really is. Two sizes with the same number are not the same size, so nothing is taken from the number alone: a copy of the part gets that one size a little larger,
// and what moves on the sheet hangs on it. The same way finds the sizes behind a drawn length that no single size of the model gives, and the value one of them needs for it.
export const pathTo = (root, o) => { const st = [[root, []]]; while (st.length) { const [q, p] = st.pop(); if (q === o) return p; if (q && typeof q === 'object' && p.length < 8) for (const k in q) if (q[k] && typeof q[k] === 'object') st.push([q[k], [...p, k]]); } return null; };
export const idOf = (f, path, k) => [f, path.join('.'), k].join('/');
// the document with some sizes changed. picks: [{ id, by }] or [{ id, to }], in the units of the document; id 'v/name' is a variable
export function vary(doc, picks) {
  const d = JSON.parse(JSON.stringify(doc)); for (const q of picks) { const [f, path, k] = String(q.id).split('/'), put = (o, key) => { o[key] = q.to != null ? String(q.to) : `(${String(o[key]).trim()}) + ${q.by}`; }; if (f === 'v') { const v = d.vars.find(v => v.name === path); if (v) put(v, 'expr'); continue; } let o = d.features.find(x => x.id === f); for (const s of path ? path.split('.') : []) o = o?.[s]; if (o && k in o) put(o, k); }
  return d;
}
const near = (a, b, e = 2e-5) => a != null && b != null && Math.abs(a - b) <= e;
// from many sizes the ones that move something, by halves: a half that moves nothing is done with. test(list) gives the drawn value with all of the list changed
export async function movers(all, v0, test, stop = () => false) {
  const out = []; const go = async (L, sure) => { if (!L.length || stop()) return; if (!sure || L.length === 1) { const v = await test(L); if (near(v, v0)) return false; if (L.length === 1) { if (v != null && isFinite(v)) out.push({ s: L[0], c: (v - v0) / L[0].by }); return true; } } const m = Math.ceil(L.length / 2), a = await go(L.slice(0, m)); await go(L.slice(m), a === false); return true; };
  await go(all); return out;
}
// the value of one size that brings the drawn one to `want`. test(value) gives the drawn value
export async function reach(x0, v0, c, want, test, digits = 4) {
  { const n = Math.round(c * 2) / 2; if (n && Math.abs(c - n) < 0.004 * Math.abs(n)) c = n; else { const i = Math.round(c / 25.4 * 2) / 2 * 25.4; if (i && Math.abs(c - i) < 0.004 * Math.abs(i)) c = i; } } // a plain one for one, seen through the engine's rounding
  const neat = x => { for (let d = 0; d < digits; d++) if (Math.abs(+x.toFixed(d) - x) * Math.abs(c) < 3e-4) return +x.toFixed(d); return +x.toFixed(digits); };
  let xa = x0, va = v0, x = x0 + (want - v0) / c, best = null; for (let i = 0; i < 7; i++) { const r = neat(x), v = await test(r); if (v == null || !isFinite(v)) { x = (x + xa) / 2; continue; } if (!best || Math.abs(v - want) < Math.abs(best.v - want)) best = { x: r, v }; if (Math.abs(v - want) < 6e-4) return best; const k = (v - va) / (r - xa); if (!isFinite(k) || Math.abs(k) < 1e-6) break; xa = r; va = v; x = r + (want - v) / k; } return best;
}
