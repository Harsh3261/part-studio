// The groups of a side panel that fold open and shut. Which ones are open is remembered on this device.
export function folds(key) {
  let M = {}; try { const q = localStorage.getItem(key); M = q === '*' || localStorage.getItem('partstudio.folds') === '*' ? { '*': 1 } : JSON.parse(q || '{}'); } catch (e) { }
  const open = (id, def) => !!(M['*'] || (M[id] ?? def));
  return { fold: (id, t, h, def) => h ? `<details class="pg" data-sf="${id}" ${open(id, def) ? 'open' : ''}><summary>${t}</summary><div>${h}</div></details>` : '', kept: e => { const d = e.target; if (!d.dataset?.sf || M['*']) return; M[d.dataset.sf] = d.open; try { localStorage.setItem(key, JSON.stringify(M)); } catch (x) { } } };
}
// The head of every side panel: a picture, what it is for, then OK, Cancel and the rest. L: [data attribute, words, 'ok' | 'no' | '', switched off]
const X = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
export const cardHead = (pic, title, L) => `<div class="mhd">${pic}<b>${title}</b><span class="sp"></span>${L.filter(Boolean).map(([a, l, c = '', off]) => `<button class="btn ${c}" ${a} ${off ? 'disabled' : ''}>${c === 'ok' ? X('M5 13l5 5L19 7') : c === 'no' ? X('M6 6l12 12M18 6L6 18') : ''}<span>${l}</span></button>`).join('')}</div>`;
// on a PC the panels stand in the side pane, unless that is hidden
export const docked = () => { const c = document.documentElement.classList; return c.contains('pc') && !c.contains('nopan'); };
