// The sheet metal tools as they are started: from the tool tabs, a picked edge or the right-click menu.
export const SHEETS = new Set(['flange', 'bend', 'hem', 'unfold', 'fold', 'lbend', 'form', 'tabslot']);
export function bentui(A) {
  const solid = () => { if (A.doc().features.some(f => !f.off)) return true; A.toast('Make a sheet first, such as a base flange'); return false; }, NAME = { flange: 'Edge flange ', hem: 'Hem ', mitred: 'Mitred flange ' };
  // on: spots on edges that are picked already
  function make(k, on = []) {
    if (!solid()) return null; const f = A.addFeature(k === 'mitred' ? 'flange' : k, null, true); if (!f) return null; f.name = A.nextName(NAME[k], f); if (k === 'mitred') { f.p.corner = 'square'; A.pickAll('loop'); } else A.pickAll('edge'); if (on.length) f.p.picks = on; A.tapbar(null); A.again(); A.showTab('edit'); return f;
  }
  const isSheet = () => { const d = A.doc(), s = A.out()?.stats?.bb; if (!d?.features?.length || !s) return false; if (d.features.some(f => SHEETS.has(f.type) || f.p?.sm)) return true; const L = [0, 1, 2].map(i => s.max[i] - s.min[i]).sort((a, b) => a - b); return L[0] < 0.12 * L[1]; };
  // where flanges meet: open the step that has more than one edge, at that choice
  function corner() {
    const L = A.doc().features.filter(f => ['flange', 'hem'].includes(f.type) && (f.p.picks || []).length > 1 && !f.off), f = L.find(f => f.id === A.sel) || L.at(-1); if (!f) { A.toast('Corners belong to a flange with more than one edge. Pick two edges that meet in one Edge flange first'); return; }
    A.select(f.id); A.showTab('edit'); setTimeout(() => { const s = A.$('#fld_corner'); if (!s) return; const d = s.closest('details'); if (d) d.open = true; s.scrollIntoView({ block: 'center' }); s.focus({ preventScroll: true }); s.closest('.f')?.classList.add('hot'); setTimeout(() => s.closest('.f')?.classList.remove('hot'), 1600); }, 60);
  }
  const flatNow = () => { let on = false; for (const f of A.doc().features) { if (f.off) continue; if (f.type === 'unfold') on = true; if (f.type === 'fold') on = false; } return on; };
  return { isSheet, corner, flatNow, start: k => make(k), edge: (k, q) => make(k, q ? [q] : []), can: k => { if (!solid()) return false; if (k === 'fold' && !flatNow()) { A.toast('Unfold the sheet first. Fold then bends it up again, with what was cut in between'); return false; } if (k === 'unfold' && flatNow()) { A.toast('The sheet lies flat already. Fold it before you unfold it again'); return false; } return true; } };
}
