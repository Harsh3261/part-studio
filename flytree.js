// On a computer: while a panel stands where the tree was, the tree waits folded at the top left of the view. A click on the name of the part, or the key C, opens it, and what is clicked there goes into the panel.
export function flyTree({ $, esc, icon, on, mode, name, tab, nopan }) {
  const main = $('main'), view = $('#view'), box = document.createElement('div'); box.id = 'flyT'; box.innerHTML = '<button type="button" id="flyB" aria-expanded="false" title="The tree (C)"><i>▸</i><span></span></button><div class="in"></div>'; view.append(box);
  const btn = box.firstChild, inn = box.lastChild; let el = null, mark = null, open = false;
  const cards = () => [...main.children].some(c => c.id !== 'view' && c.classList.contains('show') && c.offsetWidth) || !!$('#secbar.show')?.offsetWidth && $('#secbar').getBoundingClientRect().left < 40;
  function need() { // the tree that is wanted here, or nothing
    const m = mode(); if (!on() || m !== 'part' && m !== 'asm' || document.documentElement.classList.contains('skpc')) return null; const t = $(m === 'part' ? '#tree' : '#compList'), pane = (el === t ? mark.parentNode : t).closest('.pane'); if (nopan()) return t;
    return cards() || !pane.offsetWidth && tab() === (m === 'part' ? 'edit' : 'inst') ? t : null;
  }
  function back() { if (!el) return; mark.replaceWith(el); el = mark = null; }
  function sync() {
    const t = need(); if (t !== el) { back(); if (t) { mark = document.createComment(''); t.replaceWith(mark); el = t; inn.append(t); } else open = false; }
    box.classList.toggle('on', !!el); box.classList.toggle('open', !!el && open); btn.setAttribute('aria-expanded', String(!!el && open)); btn.firstChild.textContent = open ? '▾' : '▸'; if (el) btn.lastChild.textContent = name();
  }
  const flip = v => { if (!el) return false; open = v ?? !open; sync(); if (open) inn.querySelector('li.sel')?.scrollIntoView({ block: 'nearest' }); return true; };
  btn.onclick = () => flip(); let due = 0; const soon = () => { if (due) return; due = requestAnimationFrame(() => { due = 0; sync(); }); }, mo = new MutationObserver(soon);
  for (const e of [document.documentElement, document.body, ...main.children, ...main.querySelectorAll('.pane'), $('#secbar')]) if (e && e !== box) mo.observe(e, { attributes: true, attributeFilter: ['class'] });
  return { sync, flip, has: e => !!el && (!e || inn.contains(e)), get open() { return open; } };
}
