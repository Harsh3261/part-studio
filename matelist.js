// The list of mates: what does not hold comes first, then the mates of the chosen component, then those that can be played, then the rest, by kind or by component. With a box to find one.
export const F = { q: '', by: 'kind', shut: new Set(), open: new Set() };
const FEW = 8; // so many still read well as one plain list
export function mateList(ms, A) {
  const { esc, icon, MATES, names, size, ends, sel, itemName, row } = A, W = F.q.trim().toLowerCase().split(/\s+/).filter(Boolean), said = m => `${m.name || ''} ${MATES[m.type][0]} ${size(m)} ${names(m)}`.toLowerCase(), all = ms.map((m, i) => ({ m, i })), hit = W.length ? all.filter(({ m }) => { const t = said(m); return W.every(w => t.includes(w)); }) : all;
  const li = ({ m, i }) => row(m, i), ul = L => `<ul class="mlist">${L.map(li).join('')}</ul>`, find = ms.length > FEW ? `<div class="mfind"><input autocapitalize="off" autocorrect="off" data-mq value="${esc(F.q)}" placeholder="Find a mate or a part" aria-label="Find a mate" autocomplete="off" spellcheck="false">${W.length ? '' : `<select data-mby aria-label="In what order">${[['kind', 'By kind'], ['part', 'By part'], ['made', 'As made']].map(([k, l]) => `<option value="${k}" ${F.by === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`}</div>` : '';
  if (W.length) return find + (hit.length ? `<p class="mcnt">${hit.length} of ${ms.length}</p>${ul(hit)}${hit.length > 1 ? `<div class="acts">${hit.some(({ m }) => !m.sup) ? `<button class="btn" data-mall="sup">Suppress these ${hit.length}</button>` : `<button class="btn" data-mall="use">Use these ${hit.length} again</button>`}<button class="btn" data-mall="del" style="color:var(--cut)">Delete these ${hit.length}</button></div>` : ''}` : '<p class="note">No mate by that name.</p>');
  const bad = all.filter(({ m }) => m.bad), mine = sel.size ? all.filter(({ m }) => !m.bad && ends(m).some(i => sel.has(i))) : [], left = all.filter(({ m }) => !m.bad && !(sel.size && ends(m).some(i => sel.has(i)))), plays = ms.length > FEW ? left.filter(({ m }) => !m.sup && A.plays(m)) : [], many = plays.length > 12, rest = many ? left : left.filter(q => !plays.includes(q)), h = (t, n) => `<div class="grp mgrp">${t}<span>${n}</span></div>`; let o = find;
  if (bad.length) o += h('Does not hold', bad.length) + ul(bad);
  if (mine.length) o += h(`On ${sel.size > 1 ? `the ${sel.size} chosen` : esc(itemName([...sel][0]))}`, mine.length) + ul(mine);
  if (plays.length && !many) o += h('Can be moved here', plays.length) + ul(plays);
  if (!rest.length) return o; if (ms.length <= FEW || F.by === 'made') return o + (bad.length || mine.length || plays.length ? h('Others', rest.length) : '') + ul(rest);
  const G = new Map(); for (const r of rest) for (const k of F.by === 'part' ? ends(r.m).length ? ends(r.m) : [''] : [r.m.type]) (G.get(k) || G.set(k, []).get(k)).push(r);
  for (const [k, L] of G) { const id = F.by + ':' + k, open = F.open.has(id) || (!F.shut.has(id) && (G.size === 1 || rest.length <= 20)); o += `<details class="mdet mgr" data-mgr="${esc(id)}" ${open ? 'open' : ''}><summary>${F.by === 'part' ? esc(k ? itemName(k) : 'Assembly') : icon(MATES[k][1], '') + MATES[k][0]}<span>${L.length}</span></summary>${open ? ul(L) : ''}</details>`; }
  return o;
}
// the mate that stands in the way of m: the one without which it can be met. all: the mates that count, m among them. fits(list): can these be met together?
export function foeOf(m, all, ends, fits, ms = 400) {
  const t0 = performance.now(), mine = new Set(ends(m)), near = all.filter(o => o !== m && ends(o).some(i => mine.has(i))), far = all.filter(o => o !== m && !near.includes(o)); let n = 0;
  for (const o of [...near.reverse(), ...far]) { if (n++ && performance.now() - t0 > ms) return null; if (fits(all.filter(q => q !== o))) return o; } return null;
}
