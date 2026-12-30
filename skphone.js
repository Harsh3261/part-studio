// The sketch on a phone: the same places, names and order of steps as the sketch on a PC (skbar.js), made for one hand.
// Cross at the top left, tick at the top right, the name of the sketch and its state between them; Fit and the grid on the drawing;
// the tools at the foot in the order of the ribbon, with the kinds of a tool behind a second tap or a press that lasts, and all of them at once behind All tools.
import { KINDS } from './skshapes.js';
const D = document, H = D.documentElement, $ = s => D.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const line = (d, w = 1.7) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d.split('|').map(p => `<path d="${p}"/>`).join('')}</svg>`;
const PIC = { ok: 'M5 13l5 5L20 6', no: 'M6 6l12 12 M18 6L6 18', undo: 'M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5 M20 9H10a6 6 0 0 0 0 12h3', fit: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5 M8 8h8v8H8z', grid: 'M4 4h16v16H4z M4 9.500h16 M4 15h16 M9.500 4v16 M15 4v16', pict: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M15.500 9h.01', clear: 'M5 7h14 M9 7V4h6v3 M7 7l1 13h8l1-13', all: 'M5 5h4v4H5z M15 5h4v4h-4z M5 15h4v4H5z M15 15h4v4h-4z', up: 'M6 15l6-6 6 6', relate: 'M6 4v16h14 M6 14h6v6' };
// the groups, the order and the names of the tab Sketch on a PC; Select and Smart Dimension come first, because a finger needs them most
const ROW = [[['select', 'Select'], ['dim', 'Smart Dimension']], [['line', 'Line'], ['rect', 'Rectangle'], ['slot', 'Slot'], ['circle', 'Circle'], ['arc', 'Arc'], ['polygon', 'Polygon'], ['spline', 'Spline'], ['ellipse', 'Ellipse'], ['fillet', 'Fillet'], ['cline', 'Centre line'], ['point', 'Point'], ['text', 'Text'], ['gear', 'Gear'], ['areas', 'Areas']], [['trim', 'Trim Entities'], ['convert', 'Convert Entities'], ['offset', 'Offset Entities'], ['mirror', 'Mirror Entities'], ['pattern', 'Sketch Pattern'], ['move', 'Move Entities']], [['relate', 'Relations'], ['@grid', 'Grid', 'grid'], ['@pict', 'Picture', 'pict'], ['@clear', 'Clear All', 'clear']]];
const NAME = Object.fromEntries(ROW.flat().map(([k, l]) => [k, l])), KEEP = ['line', 'rect', 'slot', 'circle', 'arc', 'polygon', 'spline'], LS = 'partstudio.skkinds';
// S: the same as for skbar, and kinds (which kind each tool draws), stat(), ents(), nameOf(k), linked(e), culprits(), drop(relation), take(k), define(), drawing() whether a shape is begun, say(text)
export function skphone(S) {
  if (H.classList.contains('pc')) return null;
  const { bar, modal, cv } = S, side = modal.querySelector('.pts'), panel = $('#skPts'), card = modal.querySelector('.card'), hd = modal.querySelector('.hd'), has = k => k[0] === '@' || S.tools.includes(k), was = [];
  const ab = new AbortController(), on = (e, t, f, o = {}) => e.addEventListener(t, f, { signal: ab.signal, ...o });
  // the kinds chosen by hand last time
  let last = {}; try { last = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { } for (const k of KEEP) if (KINDS[k].some(q => q[0] === last[k]) && !(k === 'rect' && last[k] === 'm')) S.kinds[k] = last[k]; else if (last[k] !== 'm') delete last[k];
  const kindOf = k => k === 'rect' && (S.tool() === 'crect' || S.tool() !== 'rect' && last.rect === 'm') ? 'm' : S.kind(k), pictOf = k => KEEP.includes(k) ? line(KINDS[k].find(q => q[0] === kindOf(k))?.[2] || KINDS[k][0][2]) : S.svg(k);

  // ---------- the head ----------
  const dress = (b, h, t) => { was.push([b, b.innerHTML, b.className, b.title]); b.innerHTML = h; b.title = t; b.setAttribute('aria-label', t); }, ok = $('#skOk'), no = $('#skCancel'), un = $('#skUndo'), fitB = $('#skFit'), gridB = $('#skGrid');
  dress(ok, `${line(PIC.ok, 2.6)}<span>Done</span>`, 'Leave the sketch and keep it'); dress(no, `${line(PIC.no, 2.4)}<span>Cancel</span>`, 'Leave the sketch and throw the changes away'); dress(un, line(PIC.undo), 'Undo'); dress(fitB, line(PIC.fit), 'Fit'); dress(gridB, `${line(PIC.grid)}<span></span>`, 'Steps of the grid');
  const state = D.createElement('button'); state.id = 'skState'; state.className = 'skst'; state.setAttribute('aria-expanded', 'false'); state.innerHTML = `<b></b><span><i></i><em></em></span>`; const re = D.createElement('button'); re.id = 'skRedo'; re.className = 'btn onlyN'; re.title = 'Redo'; re.setAttribute('aria-label', 'Redo'); re.innerHTML = line(PIC.redo); no.after(state); un.after(re);
  // what stands on the drawing
  const hud = D.createElement('div'); hud.className = 'skpin'; hud.append(fitB, gridB); card.append(hud);

  // ---------- the tools at the foot ----------
  const but = ([k, l, p], big) => `<button ${k[0] === '@' ? `data-do="${k.slice(1)}"` : `data-${big ? 'pick' : 'tool'}="${k}"`} title="${esc(l)}" class="${KINDS[k] ? 'kd' : ''}" ${KINDS[k] ? 'aria-haspopup="menu"' : ''} ${has(k) ? '' : 'disabled'}>${p ? line(PIC[p]) : S.svg(k)}<span>${l}</span></button>`;
  bar.innerHTML = ROW.map(g => g.filter(t => has(t[0])).map(t => but(t)).join('')).join('<i class="sks"></i>') + `<button class="skmoreb" data-do="all" aria-haspopup="menu" aria-expanded="false" title="All tools">${line(PIC.all)}<span>All tools</span></button><button data-tool="crect" hidden></button><button data-tool="undo" hidden></button>`;
  const edge = () => bar.classList.toggle('atend', bar.scrollLeft + bar.clientWidth > bar.scrollWidth - 8); on(bar, 'scroll', edge, { passive: true });

  // ---------- lists that open over the drawing ----------
  let fly = null; const shut = () => { fly?.el.remove(); if (fly) { state.setAttribute('aria-expanded', 'false'); bar.querySelector('.skmoreb').setAttribute('aria-expanded', 'false'); } fly = null; };
  function sheet(key, cls, html, at) { // at: the button it belongs to; it stands above it, or below it when it is in the upper half
    shut(); const el = D.createElement('div'); el.className = 'skpop ' + cls; el.innerHTML = html; card.append(el); const c = card.getBoundingClientRect(), r = at?.getBoundingClientRect(), b = bar.getBoundingClientRect(), v = cv.getBoundingClientRect(), foot = !r || r.top > b.top - 4 ? b.top : r.top, up = foot - v.top - 12, dn = r ? b.top - r.bottom - 12 : 0;
    if (cls === 'menu' && Math.max(up, dn) < Math.min(el.scrollHeight, v.height - 12)) { el.style.top = v.top - c.top + 6 + 'px'; el.style.maxHeight = v.height - 12 + 'px'; } else if (r && r.top < c.top + c.height / 2) { el.style.top = r.bottom - c.top + 6 + 'px'; el.style.maxHeight = dn + 'px'; } else { el.style.bottom = c.bottom - foot + 6 + 'px'; el.style.maxHeight = up + 'px'; }
    if (r && cls === 'menu') el.style.left = Math.max(v.left - c.left + 8, Math.min(v.right - c.left - el.offsetWidth - 8, r.left - c.left + r.width / 2 - el.offsetWidth / 2)) + 'px'; el.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); fly = { key, el, at }; return el;
  }
  const row = (a, l, d, on1) => `<button role="menuitem" ${a} class="${on1 ? 'on' : ''}">${line(d)}<span>${esc(l)}</span>${on1 ? line('M5 13l5 5L20 6', 2.2) : ''}</button>`;
  function kinds(k, at) { if (fly?.key === k) { shut(); return; } const el = sheet(k, 'menu', `<div class="hdl">${esc(NAME[k])}</div>` + KINDS[k].map(([q, l, d]) => row(`data-fk="${q}"`, l, d, (S.tool() === k || k === 'rect' && S.tool() === 'crect' || KEEP.includes(k)) && kindOf(k) === q)).join(''), at); el.onclick = e => { const q = e.target.closest('[data-fk]')?.dataset.fk; if (!q) return; shut(); if (KEEP.includes(k)) { last[k] = q; try { localStorage.setItem(LS, JSON.stringify(last)); } catch (x) { } } choose(k, q); }; }
  function grid(at) { if (fly?.key === '@grid') { shut(); return; } const el = sheet('@grid', 'menu', '<div class="hdl">Grid</div>' + S.snaps().map(v => row(`data-fk="${v}"`, v ? `${v} ${S.unit}` : 'Off', PIC.grid, v === S.snap())).join(''), at); el.onclick = e => { const q = e.target.closest('[data-fk]')?.dataset.fk; if (q === undefined) return; shut(); S.setSnap(+q); draw(); }; }
  const choose = (k, q) => { S.setTool(k === 'rect' && q === 'm' ? 'crect' : k); if (!(k === 'rect' && q === 'm')) panel.querySelector(`[data-knd="${q}"]`)?.click(); reach(true); };
  function all() { if (fly?.key === '@all') { shut(); return; } const el = sheet('@all', 'all', ROW.map(g => `<div class="g">${g.map(t => but(t, 1)).join('')}</div>`).join('')); bar.querySelector('.skmoreb').setAttribute('aria-expanded', 'true'); const t = S.tool(); el.querySelector(`[data-pick="${t === 'crect' ? 'rect' : t}"]`)?.classList.add('on'); el.onclick = e => { const b = e.target.closest('button'), k = b?.dataset.pick; if (k) { shut(); tool(k); reach(true); } else if (b) doIt(b.dataset.do, null); }; }
  const doIt = (k, b) => { if (k === 'all') all(); else if (k === 'grid') grid(b || bar.querySelector('.skmoreb')); else if (k === 'pict') { shut(); S.picture(); } else if (k === 'clear') { shut(); if (!S.ents().length) { S.say('There is nothing drawn yet'); return; } S.clear(); S.say('Everything is removed. Undo brings it back'); } };
  const tool = k => k === 'rect' && last.rect === 'm' ? S.setTool('crect') : S.setTool(k);
  // one tap takes the tool, a second one or a press that lasts shows its kinds
  let down = null, hold = 0, held = false; on(bar, 'pointerdown', e => { const b = e.target.closest('button'); held = false; clearTimeout(hold); down = b ? { b, x: e.clientX, y: e.clientY, on: b.classList.contains('on') } : null; const k = b?.dataset.tool; if (k && KINDS[k]) hold = setTimeout(() => { held = true; kinds(k, b); }, 430); });
  on(bar, 'pointermove', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 9) { clearTimeout(hold); } }); for (const t of ['pointerup', 'pointercancel']) on(bar, t, () => clearTimeout(hold)); on(bar, 'contextmenu', e => e.preventDefault());
  on(bar, 'click', e => {
    const b = e.target.closest('button'); if (!b) return; if (held) { held = false; e.stopImmediatePropagation(); return; } if (b.dataset.do) { e.stopImmediatePropagation(); doIt(b.dataset.do, b); return; }
    const k = b.dataset.tool, mine = down?.b === b, again = mine && down.on; down = null; if (!mine) return; e.stopImmediatePropagation(); if (again && KINDS[k]) { kinds(k, b); return; } shut(); tool(k);
  }, { capture: true });
  // a tool that stands in sight stays where it is, so that the second tap finds it
  function reach(far) { const t = S.tool(), b = bar.querySelector(`[data-tool="${t === 'crect' ? 'rect' : t}"]`); if (!b || t === 'select') return; const r = b.getBoundingClientRect(), q = bar.getBoundingClientRect(), l = q.left + 74, z = q.right - 66; if (r.left >= l - 2 && r.right <= z + 2) return; bar.scrollTo({ left: bar.scrollLeft + (r.left + r.right) / 2 - (l + z) / 2, behavior: far ? 'auto' : 'smooth' }); }

  // ---------- the state, in words, and what is still free ----------
  const freeOf = (e, l) => { if (!l) return ''; if (e.t === 'circle') return l.c && l.d ? 'its place and its size' : l.c ? 'its place' : l.d ? 'its size' : ''; if (!l.pts) return l.c || l.d ? 'its place or size' : ''; const n = l.pts.filter(Boolean).length, m = l.pts.length, a = l.arc?.some(Boolean); if (!n && !a) return ''; if (m === 1) return 'its place'; if (e.ell || e.gear || e.txt) return 'its place or size'; if (!n) return 'its bend'; if (m === 2) return n === 2 ? 'both ends' : 'one end'; return n === m ? 'its place or size' : `${n} of its ${m} points`; };
  function why() {
    if (fly?.key === '@state') { shut(); return; } const q = S.state(), E = S.ents(); if (E.length && S.stat().dof == null) S.probe(); const st = S.stat(); let h = '';
    if (!E.length) h = '<p>Nothing is drawn yet. Choose a tool below and tap the drawing.</p>';
    else if (q.k === 'bad') { const C = S.culprits(); h = `<p>These relations or sizes contradict each other. ${C.length ? 'Delete one of them:' : 'Delete the last one you added, or tap Undo.'}</p>${C.map((c, i) => `<div class="fr"><span>${esc(S.word(c))}</span><button class="btn no" data-kill="${i}">Delete</button></div>`).join('')}`; el(h, C); return; }
    else if (st.dof === 0) h = '<p>Every line has its size and its place. Nothing can move by itself any more.</p>';
    else { const L = E.map((e, k) => [k, S.linked(e) || e.eq ? '' : freeOf(e, st.loose?.[k])]).filter(z => z[1]); h = `<p>${st.dof === 1 ? 'One size or relation is' : `${st.dof} sizes or relations are`} still missing. The sketch can be used as it is. What is drawn in blue can still move:</p>${L.slice(0, 40).map(([k, t]) => `<button class="fr" data-ent="${k}"><b>${esc(S.nameOf(k))}</b><span>${t}</span></button>`).join('')}<button class="btn pri" data-def>Fully define it</button>`; }
    el(h);
    function el(html, C) { const p = sheet('@state', 'state', `<div class="hdl"><i class="${q.k}"></i>${esc(q.t)}<button class="btn" data-x>Close</button></div>${html}`, state); state.setAttribute('aria-expanded', 'true'); p.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x !== undefined) shut(); else if (b.dataset.ent) { shut(); S.take(+b.dataset.ent); } else if (b.dataset.kill) { shut(); S.drop(C[+b.dataset.kill]); if (S.state().k === 'bad') why(); } else if (b.dataset.def !== undefined) { shut(); S.define(); } }; }
  }
  state.onclick = why; re.onclick = () => { shut(); S.redo(); }; gridB.onclick = () => grid(gridB); on(un, 'click', shut, { capture: true });
  // the cross: two taps, but not a double tap
  let asked = 0; on(no, 'click', e => { shut(); if (no.classList.contains('ask') && e.isTrusted && performance.now() - asked < 260) { e.stopImmediatePropagation(); return; } setTimeout(() => { if (no.classList.contains('ask')) asked = performance.now(); }, 0); }, { capture: true });
  on(card, 'pointerdown', e => { if (fly && !fly.el.contains(e.target) && !fly.at?.contains(e.target) && !e.target.closest('.skmoreb')) { const k = fly.key; if (e.target.closest(`[data-tool="${k}"],[data-kl]`)) return; shut(); } }, { capture: true });

  // ---------- the panel above the tools ----------
  const acts = modal.querySelector('.skacts'), rel = D.createElement('button'), del = $('#skDel'); rel.className = 'btn'; rel.id = 'skRelB'; dress(del, line(PIC.clear), 'Delete'); rel.title = 'Relations'; rel.setAttribute('aria-label', 'Relations'); rel.innerHTML = line(PIC.relate); acts.prepend(rel); rel.onclick = () => S.setTool('relate');
  const DRAWS = new Set(['line', 'rect', 'crect', 'slot', 'circle', 'arc', 'polygon', 'spline', 'ellipse', 'cline', 'point', 'text', 'gear']);
  function picked() {
    const t = S.tool(), k = t === 'crect' ? 'rect' : t, chosen = S.pick() > 0 && (t === 'select' || S.onSize()); modal.classList.toggle('haspick', chosen); modal.classList.toggle('draws', DRAWS.has(t)); del.hidden = !chosen; rel.hidden = !chosen || !S.relatable();
    const T = panel.querySelector('.skk'); if (T && KINDS[k]) { const q = KINDS[k].find(z => z[0] === S.kind(k)) || KINDS[k][0], b = D.createElement('button'); b.className = 'btn skkind'; b.dataset.kl = k; b.setAttribute('aria-haspopup', 'menu'); b.innerHTML = `${line(q[2])}<span>${esc(q[1])}</span>${line(PIC.up, 2)}`; b.onclick = e => { e.stopPropagation(); kinds(k, b); }; T.before(b); }
    // what to tap comes first, in one sentence; the rest of it stands behind More, under the name of the tool
    if (!panel.firstElementChild?.matches('.note,.relsay,.skh')) { let m = null; for (const n of panel.querySelectorAll('.note')) { if (n.closest('.pg:not([open]),[data-sf=sk-all]')) continue; m = /(?:^|\s)((?:Tap|Choose)\b[^.]*\.)/.exec(n.textContent); if (m) { if (!m.index) n.classList.add('long'); break; } } const h = D.createElement('div'); h.className = 'hint1'; h.innerHTML = `<b>${esc(NAME[k] || S.title())}</b>${m ? `<span>${esc(m[1])}</span>` : ''}`; panel.prepend(h); }
    { const f = panel.firstElementChild; if (f?.matches('.note,.relsay') && f.childNodes.length > 1) { const w = D.createElement('span'); w.append(...f.childNodes); f.append(w); } } // one piece of text, in the middle of its row
    const c = panel.querySelector('.mchk [data-so=con]'); if (c && DRAWS.has(t)) { const l = c.parentElement; l.classList.add('conc'); l.lastChild.textContent = ' Construction'; l.title = 'Draw as construction'; }
    more();
  }
  const more = () => panel.classList.toggle('mo', panel.scrollTop + panel.clientHeight < panel.scrollHeight - 6); on(panel, 'scroll', more, { passive: true });

  // ---------- each time it is drawn ----------
  let said = '', gs = '', pk = ''; const nm = state.querySelector('b'), em = state.querySelector('em'); function draw() {
    const q = S.state(), n = S.title(), t = n + '|' + q.t; if (t !== said) { said = t; nm.textContent = n; nm.classList.toggle('lg', n.length > 15); em.textContent = q.t; state.dataset.k = q.k; state.setAttribute('aria-label', `${n}: ${q.t}. Show what is still free`); if (fly?.key === '@state') shut(); }
    const g = S.snap() ? `${S.snap()} ${S.unit}` : 'Off'; if (g !== gs) { gs = g; gridB.querySelector('span').textContent = g; } un.disabled = !S.canUndo(); re.disabled = !S.canRedo();
    const z = KEEP.map(kindOf).join(); if (z !== pk) { pk = z; for (const k of KEEP) { const b = bar.querySelector(`[data-tool="${k}"] svg`); if (b) b.outerHTML = pictOf(k); } }
  }
  modal.classList.add('skpn'); requestAnimationFrame(edge);
  return {
    draw, tool: () => { if (fly && fly.key !== '@state') shut(); if (modal.classList.contains('more')) { modal.classList.remove('more'); $('#skMore').textContent = 'More'; } /* another tool: the drawing comes back */ reach(); }, picked, shut,
    // how much of the drawing the panel covers: [at the foot, at the right]. It grows when something is drawn, so the most it takes counts: nothing slips under it later
    cover() { if (modal.classList.contains('more')) return [0, 0]; const r = cv.getBoundingClientRect(), p = side.getBoundingClientRect(); return p.width > r.width * 0.7 ? [Math.max(0, r.bottom - p.top, parseFloat(getComputedStyle(side).maxHeight) || 0), 0] : [0, Math.max(0, r.right - p.left)]; },
    close() { shut(); ab.abort(); clearTimeout(hold); for (const [b, h, c, t] of was) { b.innerHTML = h; b.className = c; b.title = t; b.removeAttribute('aria-label'); b.hidden = false; b.disabled = false; } no.before(gridB, fitB); for (const e of [state, re, hud, rel]) e.remove(); modal.classList.remove('skpn', 'haspick', 'draws'); }
  };
}
