// Names while a formula is typed: the variables, and the sizes of all steps. A size that is chosen gets a name, which can be used in any formula.
// The list opens after = or a sign such as + or /, and while a name is typed. It never gets in the way: typing goes on, Enter means OK as before.
const BOX = '#props input.ex:not([data-text]),#dimIn,#vars input[data-v=expr]', MAX = 60;
// a formula that ends in = or in a sign waits for its next name
export const halfTyped = t => /^\s*=\s*$|[+\-*\/^,(]\s*$/.test(t) && !/^\s*$/.test(t);
// what stands before the caret: a word that is being typed, or a place where a name can go
export function placeOf(text) {
  const w = /(^|[^\w.])([A-Za-z_]\w*)$/.exec(text); if (w && !/\d\s*$/.test(text.slice(0, text.length - w[2].length))) return { word: w[2], from: text.length - w[2].length };
  if (/^\s*=\s*$/.test(text) || (/[+\-*\/^<>,(]\s*$/.test(text) && !/^\s*[-+(]*\s*$/.test(text))) return { word: '', from: text.length }; return null;
}
// the rows that fit a word: names of variables, or a size by its step, its label or its number
export function fitting(word, vars, steps) {
  const q = word.toLowerCase(), has = s => !q || String(s).toLowerCase().split(/[^a-z0-9]+/i).some(p => p.startsWith(q)) || String(s).toLowerCase().includes(q) && q.length > 2, out = []; let n = 0;
  const V = vars.filter(v => has(v.name) || v.of && has(v.of)); if (V.length) out.push({ h: 'Variables' }, ...V.slice(0, 20).map(v => ({ v })));
  for (const s of steps) { const all = has(s.name), L = s.sizes.filter(z => all || has(z.l)); if (!L.length || n >= MAX) continue; out.push({ h: s.name }); for (const z of L.slice(0, MAX - n)) { out.push({ s, z }); n++; } } return out;
}
export function sizePick(A) {
  const { esc, words } = A; let box = null, el = null, L = [], at = -1, P = null, shut = '', only = '';
  const close = () => { el?.remove(); el = null; L = []; at = -1; P = null; only = ''; };
  const bare = () => { const v = box.value.replace(/^\s*=\s*/, ''); if (v !== box.value) { box.value = v; if (box.isConnected) { const s = shut; shut = v; box.dispatchEvent(new Event('input', { bubbles: true })); shut = s; } } };
  const ours = i => i?.matches?.(BOX) && !i.disabled && !i.readOnly;
  function place() {
    if (!el || !box?.isConnected) return close(); const r = box.getBoundingClientRect(), vv = window.visualViewport, T = vv?.offsetTop || 0, H = T + (vv?.height || innerHeight), below = H - r.bottom - 8, above = r.top - T - 8, up = below < 150 && above > below, w = Math.max(230, Math.min(340, r.width + 60));
    el.style.width = w + 'px'; el.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left)) + 'px'; el.style.maxHeight = Math.max(96, Math.min(300, up ? above : below)) + 'px'; el.style.top = up ? '' : r.bottom + 4 + 'px'; el.style.bottom = up ? innerHeight - r.top + 4 + 'px' : '';
  }
  function show(force) {
    if (!ours(box) || document.activeElement !== box) return close(); const t = box.value.slice(0, box.selectionStart ?? box.value.length), p = placeOf(t) || (force ? { word: '', from: t.length } : null); if (!p || shut === box.value) return close(); const inVars = !!box.closest('#vars'), me = inVars ? box.closest('.row')?.querySelector('[data-v=name]')?.value : '';
    const vars = A.vars().filter(v => v.name && v.name !== me), S = A.steps(box), rows = fitting(p.word, only ? [] : vars, only ? S.filter(s => s.id === only) : S); if (!rows.length || rows.length === 2 && rows[1].v?.name === p.word) return close(); P = p; L = rows.filter(r => !r.h); at = -1;
    if (!el) { el = document.createElement('div'); el.id = 'szList'; el.setAttribute('role', 'listbox'); el.setAttribute('aria-label', 'Names for the formula'); document.body.append(el); el.addEventListener('mousedown', e => e.preventDefault()); el.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) take(L[+b.dataset.n]); }); }
    let k = 0; el.innerHTML = rows.map(r => r.h ? `<div class="h">${esc(r.h)}</div>` : r.v ? `<button type="button" role="option" data-n="${k++}"><b>${esc(r.v.name)}</b><i>${esc(r.v.val ?? '')}</i>${r.v.of ? `<small>${esc(r.v.of)}</small>` : ''}</button>` : `<button type="button" role="option" data-n="${k++}"><b>${esc(r.z.l)}</b><i>${esc(r.z.val)}</i></button>`).join('') + (p.word ? '' : `<p>${words(A.pc() ? 'Click a size here or on the model. It gets a name for the formula' : 'Tap a size. It gets a name for the formula')}</p>`); el.scrollTop = 0; place();
  }
  let took = -1e9; function put(name) {
    if (!box) return; took = performance.now(); const p = P || { from: box.selectionStart ?? box.value.length }, end = box.selectionStart ?? box.value.length, t = box.value.slice(0, p.from).replace(/^\s*=\s*/, '') + name, v = t + box.value.slice(end); box.value = v; box.focus({ preventScroll: true }); try { box.setSelectionRange(t.length, t.length); } catch (e) { } shut = v; close(); box.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const take = r => { if (!r) return; if (r.v) return put(r.v.name); const n = A.nameOf(r.s.id, r.z.i); if (n) put(n); };
  // a size on the model, clicked while a name is wanted
  const wants = () => !!(el && P && !P.word);
  document.addEventListener('focusin', e => { if (ours(e.target)) { const same = el && box && !box.isConnected && box.id && box.id === e.target.id; /* the panel was drawn again meanwhile */ if (box !== e.target && !same) close(); box = e.target; shut = ''; if (same) setTimeout(show, 0); /* the caret is put back right after */ } else if (!el?.contains(e.target)) { close(); } });
  document.addEventListener('focusout', e => { if (e.target !== box) return; const was = box; setTimeout(() => { if (was === box && document.activeElement !== box && box.isConnected) bare(); if (document.activeElement !== box && !el?.contains(document.activeElement)) close(); }, 0); }, true);
  document.addEventListener('input', e => { if (e.target === box) { if (shut !== box.value) shut = ''; show(); } });
  document.addEventListener('keydown', e => {
    if (e.target !== box || !box) return; if (e.key === 'Enter' && at < 0) { bare(); close(); return; } if (!el) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); shut = box.value; close(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); const B = [...el.querySelectorAll('[data-n]')]; at = Math.max(-1, Math.min(B.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); B.forEach((b, i) => { b.classList.toggle('on', i === at); b.setAttribute('aria-selected', i === at); }); B[at]?.scrollIntoView({ block: 'nearest' }); return; }
    if ((e.key === 'Enter' || e.key === 'Tab') && at >= 0) { e.preventDefault(); e.stopImmediatePropagation(); take(L[at]); }
  }, true);
  window.visualViewport?.addEventListener('resize', place); document.addEventListener('scroll', e => { if (el && !el.contains(e.target)) place(); }, true);
  // a step clicked in the tree meanwhile: only its sizes
  document.addEventListener('pointerdown', e => { const li = wants() && e.target.closest?.('#tree li[data-id],#flyT li[data-id]'); if (!li) return; e.stopImmediatePropagation(); const id = li.dataset.id; if (A.steps(box).find(s => s.id === id)?.sizes.length) { only = id; show(true); } const eat = v => { v.preventDefault(); v.stopImmediatePropagation(); }; document.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', eat, true), 500); }, true);
  document.addEventListener('mousedown', e => { if ((el || performance.now() - took < 400) && e.target.closest?.('#tree li[data-id],#flyT,#dimLay .dim')) e.preventDefault(); }, true); // the box keeps the keyboard
  return { close, wants, put, name: (id, i) => A.nameOf(id, i), open: i => { if (!ours(i)) return; box = i; shut = ''; i.focus({ preventScroll: true }); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) { } show(true); } };
}
