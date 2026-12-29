// The groups of a side panel that fold open and shut. Which ones are open is remembered on this device.
export function folds(key) {
  let M = {}; try { const q = localStorage.getItem(key); M = q === '*' || localStorage.getItem('partstudio.folds') === '*' ? { '*': 1 } : JSON.parse(q || '{}'); } catch (e) { }
  const open = (id, def) => !!(M['*'] || (M[id] ?? def));
  return { fold: (id, t, h, def) => h ? `<details class="pg" data-sf="${id}" ${open(id, def) ? 'open' : ''}><summary>${t}</summary><div>${h}</div></details>` : '', kept: e => { const d = e.target; if (!d.dataset?.sf || M['*']) return; M[d.dataset.sf] = d.open; try { localStorage.setItem(key, JSON.stringify(M)); } catch (x) { } } };
}
