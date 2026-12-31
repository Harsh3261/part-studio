// The thin side of the frame tools: app.js asks here, and the rest (frameui.js) is fetched the first time a frame is open.
import { numberCuts, weldRows } from './defs.js';
const OURS = new Set(['frame', 'ftrim', 'gusset', 'fcap']), PICKS = new Set(['ftrim', 'gusset', 'fcap']);
export function frameHooks(A) {
  let U = null, job = null; const load = () => job ||= import('./frameui.js').then(m => { U = m.frameui(A); }).catch(() => { job = null; }), get = again => { if (U) return U; load().then(() => { if (U) again?.(); }); return null; };
  // the cut list of the frame a step belongs to
  const frameOf = f => { const o = A.out(), C = o?.cuts || {}; if (f.type === 'frame') return C[f.id] ? f.id : ''; const g = [...(f.p.who || []), ...(f.p.at || [])].map(q => q?.f).find(id => C[id]); if (g) return g; const F = A.doc().features, k = F.indexOf(f); return F.slice(0, k < 0 ? F.length : k).filter(x => C[x.id]).at(-1)?.id || ''; };
  const weldHTML = w => { const R = weldRows(w, A.len, A.mass()); return `<div class="grp">Welds</div><div id="cutBox"><table class="cutt"><tr><th>Beads</th><th>Size</th><th>Length</th>${A.mass() ? '<th>Mass</th>' : ''}</tr>${R.rows.map(r => `<tr><td>${r[0]}</td><td>${A.esc(r[1])}</td><td>${r[2]}</td>${A.mass() ? `<td>${r[3]}</td>` : ''}</tr>`).join('')}</table><p class="note">${A.esc(R.sum)}${A.mass() ? `, in ${A.esc(A.mat())}` : '. Choose a material to see the mass'}.</p><button class="btn" id="weldCopy" style="width:100%">Copy the weld table</button></div>`; };
  addEventListener('click', e => { if (!e.target.closest) return; if (e.target.closest('#weldCopy')) { const w = A.out()?.welds?.[A.sel()]; if (w) { const R = weldRows(w, A.len, A.mass()); A.copy([['Beads', 'Size', `Length (${A.DU()})`, ...(A.mass() ? ['Mass'] : [])], ...R.rows, [], [R.sum]].map(r => r.join('\t')).join('\n'), 'Weld table copied. Paste it into a sheet or a message'); } return; } if (e.target.closest('#props [data-frx],#props [data-frt],#props [data-frs],#props [data-frl],#props [data-cutr]')) { e.stopImmediatePropagation(); const u = get(() => U.click(e)); u?.click(e); } }, true);
  addEventListener('change', e => { if (e.target.matches?.('#props [data-k="where"]')) { const f = A.fOf(A.sel()); if (f?.type === 'weld') f.p.picks = []; } if (e.target.matches?.('#props [data-frp]')) { e.stopImmediatePropagation(); const v = e.target.value; get(() => U.plane(v))?.plane(v); } }, true);
  return {
    numbered: c => numberCuts(c || {}),
    field(k, label, f, hint) { const u = get(() => A.renderProps()); return u ? u.field(k, label, f, hint) : ''; },
    lists(f) { if (!f) return ''; if (f.type === 'weld') { const w = A.out()?.welds?.[f.id]; return w ? weldHTML(w) : ''; } if (!OURS.has(f.type)) return ''; const id = frameOf(f), o = A.out(), c = o?.cuts?.[id]; if (!c) return ''; numberCuts(o.cuts); return A.cut(c).replace('id="cutBox"', `id="cutBox" data-cutf="${id}"`) + (c.lap ? '<p class="note" id="cutLap">Some pieces run through each other. Trim one of them with Trim or extend, or the list asks for more than there is room for.</p>' : ''); },
    tags(f, put) { if (OURS.has(f.type) && A.out()) get(() => A.drawDims())?.tags(f, put); },
    // a tap on the model while one of these steps is open. true: it was for the step
    tap(f, hit) { if (!f || !PICKS.has(f.type) || !hit) return false; const u = get(() => { }); if (!u) return true; const p = hit.point ? [hit.point.x, hit.point.y, hit.point.z] : null, k = A.unitK(A.doc().units), n = hit.face?.normal; return u.tap(f, hit.plane ? { plane: hit.plane } : { point: p }, p && p.map(v => +(v / k).toFixed(4)), n ? [n.x, n.y, n.z] : [0, 0, 1]); },
    // a new step, for the piece, the corner or the end that lies nearest to p (mm)
    async add(type, p) { const g = p ? await this.at(p) : null, init = !g ? null : type === 'ftrim' ? { p: { who: [g.ref] } } : type === 'gusset' && g.corner ? { p: { at: [{ f: g.f, i: g.corner.k }] } } : type === 'fcap' && g.end ? { p: { at: [{ f: g.f, i: g.end.k }] } } : null; return A.add(type, init); },
    waits: f => !!f && PICKS.has(f.type) && !f.p.all && !(f.type === 'ftrim' ? (f.p.who || []).length && (f.p.by || []).length : (f.p.at || []).length),
    busy: f => !!f && PICKS.has(f.type), start(f) { if (PICKS.has(f?.type)) { get(() => { if (A.sel() === f.id) U.start(f); })?.start(f); if (f.type === 'ftrim') A.shut(); } },
    // for the right mouse button: what can be done where somebody pointed. p in mm
    async at(p) { if (!Object.values(A.out()?.cuts || {}).some(c => c.fr)) return null; await load(); return U?.near(p) || null; }, get ui() { return U; }, load };
}
