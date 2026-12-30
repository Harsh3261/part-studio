// Sketching on a PC happens inside the normal screen: the ribbon shows the sketch tools, the tree stays at the left until a tool needs its panel,
// the tick and the cross stand at the top right of the picture, and the bar at the foot says where the pointer is and whether the sketch is fully defined.
// The sketch window lies over the screen and leaves the rest of it free. Phones keep their own full screen (nothing of this runs there).
import { KINDS } from './skshapes.js';
const D = document, H = D.documentElement, $ = s => D.querySelector(s), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const line = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d.split('|').map(p => `<path d="${p}"/>`).join('')}</svg>`;
const PIC = { exit: 'M4 20h9 M4 20l1-4L16 5l3 3L8 19z M15 20l3 2 4-7', pict: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M15.500 9h.01', clear: 'M5 7h14 M9 7V4h6v3 M7 7l1 13h8l1-13', grid: 'M4 4h16v16H4z M4 9.500h16 M4 15h16 M9.500 4v16 M15 4v16', fit: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5 M8 8h8v8H8z', ok: 'M5 13l5 5L20 6', no: 'M6 6l12 12 M18 6L6 18' };
// S: what the sketch gives: bar, cv, side, modal, svg(tool), tools (the ones there are), letter(tool), tool(), setTool, pick() how many things are chosen, undo, redo, ok(then), cancel, fit, snaps, snap, setSnap, picture, clear, state(), where(), unit, name, id
export function skbar(S) {
  if (!H.classList.contains('pc')) return null;
  const { bar, modal, cv } = S, side = modal.querySelector('.pts'), has = k => S.tools.includes(k), tip = (k, l) => `${l}${S.letter(k) ? ` (${S.letter(k).toUpperCase()})` : ''}`, more = (k, l) => KINDS[k] ? `<button class="ar" data-fly="${k}" aria-haspopup="menu" aria-label="Kinds of ${esc(l.toLowerCase())}" title="More kinds">▾</button>` : '';
  const big = (k, l) => `<div class="skb"><button class="big" data-tool="${k}" title="${esc(tip(k, l))}" ${has(k) ? '' : 'disabled'}>${S.svg(k)}<span>${l}</span></button>${more(k, l)}</div>`, ico = (k, l) => has(k) ? `<div class="skb ic"><button data-tool="${k}" title="${esc(tip(k, l))}" aria-label="${esc(l)}">${S.svg(k)}</button>${more(k, l)}</div>` : '', txt = (k, l) => `<div class="skb tx"><button data-tool="${k}" title="${esc(tip(k, l))}">${S.svg(k)}<span>${l}</span></button>${more(k, l)}</div>`, act = (k, l, p, m = '') => `<div class="skb tx"><button data-do="${k}" title="${esc(l)}">${line(PIC[p])}<span>${l}</span></button>${m}</div>`;
  bar.classList.add('skrib'); bar.innerHTML = `<div class="rg"><div class="skb"><button class="big" data-do="ok" title="Leave the sketch and keep it">${line(PIC.exit)}<span>Exit Sketch</span></button></div>${big('dim', 'Smart Dimension')}</div>
    <div class="rg"><div class="icg">${ico('line', 'Line')}${ico('rect', 'Rectangle')}${ico('slot', 'Slot')}${ico('circle', 'Circle')}${ico('arc', 'Arc')}${ico('polygon', 'Polygon')}${ico('spline', 'Spline')}${ico('ellipse', 'Ellipse')}${ico('fillet', 'Fillet')}${ico('cline', 'Centre line')}${ico('point', 'Point')}${ico('text', 'Text')}${ico('select', 'Select')}${ico('gear', 'Gear')}${ico('areas', 'Areas')}</div></div>
    <div class="rg">${big('trim', 'Trim Entities')}${big('convert', 'Convert Entities')}${big('offset', 'Offset Entities')}<div class="stk">${txt('mirror', 'Mirror Entities')}${txt('pattern', 'Sketch Pattern')}${txt('move', 'Move Entities')}</div></div>
    <div class="rg">${big('relate', 'Relations')}<div class="stk">${act('grid', 'Grid', 'grid', '<button class="ar" data-fly="@grid" aria-haspopup="menu" aria-label="Steps of the grid">▾</button>')}${act('pict', 'Picture', 'pict')}${act('clear', 'Clear All', 'clear')}</div></div>
    <button data-tool="crect" hidden></button><button data-tool="undo" hidden></button>`;
  // the frame round the drawing
  const hud = D.createElement('div'); hud.className = 'skhud'; hud.innerHTML = `<button data-do="fit" title="Fit (F)" aria-label="Fit">${line(PIC.fit)}</button><button data-fly="@grid" title="Steps of the grid" aria-haspopup="menu">${line(PIC.grid)}<span></span></button>`; modal.append(hud);
  let stat = $('#skStat'); if (!stat) { stat = D.createElement('span'); stat.id = 'skStat'; stat.className = 'pcon'; $('#stUnit').before(stat); }
  const ok = $('#skOk'), no = $('#skCancel'), dress = (b, p, t) => { b.dataset.was = b.textContent; b.innerHTML = line(p) + `<span>${b.textContent}</span>`; b.title = t; }; dress(ok, PIC.ok, 'Leave the sketch and keep it'); dress(no, PIC.no, 'Leave the sketch and throw the changes away');
  // ---------- places ----------
  const R = s => $(s)?.getBoundingClientRect(), put = (e, l, t, w, h) => { e.style.left = l + 'px'; e.style.top = t + 'px'; if (w != null) e.style.width = w + 'px'; if (h != null) e.style.height = h + 'px'; };
  function place() {
    const r = R('#ribbon'), v = R('#view'), c = R('#colL'), t = R('#tabs'); if (!v?.width) return; if (r?.height) put(bar, r.left, r.top, r.width, r.height); else put(bar, 0, v.top - 90, innerWidth, 86);
    put(cv, v.left, v.top, v.width, v.height); /* with a panel open the column itself can be without a size: what is left of the view counts then */ const has = c?.width > 40, cl = has ? c.left : 0, top = Math.max(has ? c.top : v.top, t?.bottom || 0); put(side, cl, top, has ? c.width : v.left - cl, (has ? c.bottom : v.bottom) - top); hud.style.left = v.left + v.width / 2 + 'px'; hud.style.top = v.top + 8 + 'px'; no.style.left = v.right - 44 + 'px'; ok.style.left = v.right - 84 + 'px'; ok.style.top = no.style.top = v.top + 8 + 'px';
  }
  const ro = new ResizeObserver(place); for (const s of ['#ribbon', '#view', '#colL', '#tabs']) if ($(s)) ro.observe($(s)); addEventListener('resize', place);
  // ---------- tree or panel at the left ----------
  let mine = null; const tabs = $('#tabs'), was = tabs.innerHTML; // null: by itself, else what was asked for
  const showSide = () => { const on = mine ?? (S.tool() !== 'select' || S.pick() > 0); modal.classList.toggle('treeon', !on); for (const b of tabs.querySelectorAll('[data-t]')) b.classList.toggle('on', b.dataset.t === (on ? 'edit' : 'tree')); const n = tabs.querySelector('b'); if (n) n.textContent = on ? 'Sketch' : 'Features'; };
  // ---------- which tab of the ribbon ----------
  const nav = $('#cmdTabs'), names = () => [...nav.querySelectorAll('[data-ct]')], cur = () => nav.querySelector('[aria-selected="true"]')?.dataset.ct, home = cur(); let sel = false; if (names().some(b => b.dataset.ct === 'Sketch')) { sel = true; nav.querySelector('[data-ct="Sketch"]').click(); }
  const undoB = $('#bUndo'), redoB = $('#bRedo'), dis = [undoB.disabled, redoB.disabled];
  const say = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(say.t); say.t = setTimeout(() => t.classList.remove('show'), 3200); };
  // ---------- lists behind the small arrows ----------
  let fly = null; const shut = () => { fly?.remove(); fly = null; };
  function open(b) {
    const k = b.dataset.fly, same = fly?.k === k; shut(); if (same) return; fly = D.createElement('div'); fly.k = k; fly.className = 'skfly'; fly.setAttribute('role', 'menu'); const L = k === '@grid' ? S.snaps().map(v => [String(v), v ? `${v} ${S.unit}` : 'Off', PIC.grid, v === S.snap()]) : KINDS[k].map(([q, l, d]) => [q, l, d, S.kind(k) === q]);
    fly.innerHTML = L.map(([q, l, d, on]) => `<button role="menuitem" data-fk="${esc(q)}" class="${on ? 'on' : ''}">${line(d)}<span>${esc(l)}</span></button>`).join(''); modal.append(fly); const r = (b.closest('.skb') || b).getBoundingClientRect(); fly.style.left = Math.min(innerWidth - fly.offsetWidth - 6, r.left) + 'px'; fly.style.top = r.bottom + 2 + 'px';
    fly.onclick = e => { const q = e.target.closest('[data-fk]')?.dataset.fk; if (q === undefined) return; shut(); if (k === '@grid') { S.setSnap(+q); draw(); return; } S.setTool(k === 'rect' && q === 'm' ? 'crect' : k); if (!(k === 'rect' && q === 'm')) side.querySelector(`[data-knd="${q}"]`)?.click(); };
  }
  const DO = { ok: () => S.ok(), fit: S.fit, pict: S.picture, clear: S.clear, grid: () => open(bar.querySelector('[data-fly="@grid"]')) };
  const click = e => { const f = e.target.closest('[data-fly]'), d = e.target.closest('[data-do]'); if (f) { e.stopPropagation(); open(f); } else if (d) { e.stopPropagation(); DO[d.dataset.do]?.(); } };
  bar.addEventListener('click', click, true); hud.addEventListener('click', click);
  // ---------- the rest of the screen, while a sketch is open ----------
  const FEAT = ['a:sk|', 'a:sketchcut|', 'a:revsk|', 'a:revcutsk|']; const cap = e => {
    if (fly && !e.target.closest('.skfly,[data-fly]')) shut(); if (e.type !== 'click') return; const stop = () => { e.stopImmediatePropagation(); e.preventDefault(); };
    if (e.target.closest('#bUndo')) { stop(); S.undo(); return; } if (e.target.closest('#bRedo')) { stop(); S.redo(); return; }
    const t = e.target.closest('#tabs [data-t]'); if (t) { stop(); if (t.dataset.t === 'tree') mine = false; else if (t.dataset.t === 'edit') mine = true; else { say('Leave the sketch first: the tick at the top right'); return; } showSide(); return; }
    if (e.target.closest('#tTwo')) { stop(); return; } const c = e.target.closest('#ribbon [data-c],#ribbon [data-list]'); if (c) { stop(); const q = c.dataset.c || '', k = FEAT.find(f => q.startsWith(f)); if (k) S.ok(k.slice(2, -1)); else if (q.startsWith('c:') || q.startsWith('x:smart')) { if (q.startsWith('x:smart')) { nav.querySelector('[data-ct="Sketch"]')?.click(); S.setTool('dim'); } else say('Leave the sketch first: the tick at the top right'); } else say('Leave the sketch first: the tick at the top right, or Exit Sketch'); return; }
    if (e.target.closest('#cmdTabs [data-ct]')) setTimeout(() => modal.classList.toggle('offtab', sel && cur() !== 'Sketch'), 0);
  }; addEventListener('click', cap, true); addEventListener('pointerdown', cap, true);
  const row = () => { const T = $('#tree'); T?.querySelectorAll('.insk').forEach(l => l.classList.remove('insk')); T?.querySelector(`li[data-sk="${S.id}"],li[data-id="${S.id}"]`)?.classList.add('insk'); };
  let last = '', said = ''; function draw() {
    const q = S.state(), p = S.where(), t = `${p ? `<b>${esc(p)}</b>` : ''}<b class="${q.k}">${esc(q.t)}</b><b>Editing ${esc(S.name)}</b>`; if (t !== last) { last = t; stat.innerHTML = t; } const g = S.snap() ? `${S.snap()} ${S.unit}` : 'Off'; if (g !== said) { said = g; hud.querySelector('span').textContent = g; }
    undoB.disabled = !S.canUndo(); redoB.disabled = !S.canRedo();
  }
  S.frame?.tree(); modal.classList.add('inpc'); H.classList.add('skpc'); place(); requestAnimationFrame(place); row(); showSide(); $('#stTip').textContent = 'Choose a tool above, or press L for lines, R for a rectangle, C for a circle';
  // ---------- the right button ----------
  const usedK = 'partstudio.pc.sklast', used = () => { try { return JSON.parse(localStorage.getItem(usedK)) || []; } catch (e) { return []; } };
  const toolItem = k => { const b = bar.querySelector(`[data-tool="${k}"]`); return b && [b.title.replace(/\s*\(.*$/, '') || b.textContent.trim(), () => S.setTool(k), { svg: b.querySelector('svg')?.outerHTML || '', k: S.letter(k).toUpperCase() || undefined, on: S.tool() === k }]; };
  function menu(e, tag) {
    const at = { x: e.clientX, y: e.clientY }, go = (n, L) => () => S.frame.menu(at, [[n, () => { }, { h: 1 }], ...L.filter(Boolean)]), act = k => pan.querySelector(`[data-act="${k}"]:not([disabled])`), A = (k, n, i) => { const b = act(k); return b && [n || b.innerText.trim(), () => act(k)?.click(), i ? { i } : {}]; }, L = [], bar1 = [], T = S.tool(), pan = side; const tools = ['Sketch tools…', go('Sketch tools', S.tools.map(toolItem)), { i: 'sketchV' }], ui = used().map(toolItem).filter(Boolean), last = ui.length > 1 && ['Used last…', go('Used last', ui), { i: 'prevV' }];
    if (tag >= 0) { const c = S.tag(tag); L.push([c.say, () => { }, { h: 1 }]); if (c.dim) L.push(['Change it…', () => S.tagOpen(tag), { i: 'dimV' }], !c.ro && [c.ref ? 'Let it drive the sketch' : 'Only show it, do not drive', () => S.tagLead(tag), { i: 'measureV' }], A('szback', 'Number back in its place', 'prevV')); L.push(['Delete', () => S.tagDel(tag), { i: 'delV', bad: 1 }], null); }
    else if (T !== 'select') {
      const n = S.drafting(), l = bar.querySelector(`[data-tool="${T}"]`)?.title.replace(/\s*\(.*$/, '') || 'Tool'; L.push([l, () => { }, { h: 1 }]); if (n) L.push(A('leave', 'End it here', 'checkV'), A('shut', 'Close the outline', 'checkV'), ['Take the last point back', () => S.undo(), { i: 'prevV' }], ['Give this one up', () => { S.setTool(T); }, { i: 'delV' }]); if (!n && KINDS[T]) L.push(...KINDS[T].map(([q, w, d]) => [w, () => { if (T === 'rect' && q === 'm') S.setTool('crect'); else pan.querySelector(`[data-knd="${q}"]`)?.click(); }, S.kind(T) === q ? { on: true } : { svg: line(d) }]));
      L.push(['Stop this tool', () => S.setTool('select'), { i: 'checkV', k: 'Esc' }], null);
    } else if (S.chosen()) {
      const con = S.conOf(); for (const b of pan.querySelectorAll('.reltiles [data-rel]')) bar1.push([b.querySelector('span')?.textContent || b.innerText.trim(), () => b.isConnected ? b.click() : pan.querySelector(`[data-rel="${b.dataset.rel}"]`)?.click(), { svg: b.querySelector('svg')?.outerHTML || '' }]);
      if (con != null) L.push(['Construction, a guide only', () => S.setCon(!con), { on: con }]); L.push(S.chosen() === 1 && ['Everything joined to it', () => { if (S.chain() < 2) say('Nothing else is joined to it'); }, { i: 'autoV' }], ['Smart Dimension', () => S.setTool('dim'), { i: 'dimV' }], null, A('split', 'Split it here', 'planecut'), A('shut', 'Close this outline', 'checkV'), A('t:offset', 'Offset…', 'shell'), A('t:mirror', 'Mirror…', 'mirror'), A('t:pattern', 'Repeat…', 'lpattern'), A('t:move', 'Move or copy…', 'moveV'), A('copy', 'Copy', 'part'), null, A('define', null, 'checkV'), S.relsOf().length > 0 && [`Take its relations off (${S.relsOf().length})`, () => S.freeIt(), { i: 'lockM' }], null);
      for (const k of ['delseg', 'delpt', 'delent', 'delall']) { const q = A(k, null, 'delV'); if (q) { q[2].bad = 1; L.push(q); } } L.push(null);
    } else L.push(A('define', 'Fully define it', 'checkV'), A('check', 'Check the sketch', 'repairV'), S.count() > 0 && ['Choose everything', () => S.all(), { i: 'autoV', k: 'Ctrl+A' }], null);
    if (S.chosen() && S.chosen() < S.count() && T === 'select') L.push(['Choose the others instead', () => S.turnRound(), { i: 'autoV' }]);
    L.push(tools, last, null, ['Zoom to Fit', S.fit, { i: 'fitV', k: 'Shift+F' }]); if (tag < 0 && !S.chosen()) L.push(['Relation signs', () => S.setOpt('rel', S.opt().rel === false), { on: S.opt().rel !== false }], ['Sizes', () => S.setOpt('dim', S.opt().dim === false), { on: S.opt().dim !== false }]);
    L.push(null, ['Exit Sketch', () => S.ok(), { i: 'checkV' }], !S.drafting() && ['Extruded Boss/Base', () => S.ok('sk'), { i: 'boss' }], !S.drafting() && ['Extruded Cut', () => S.ok('sketchcut'), { i: 'cutx' }]); const M = L.filter(q => q !== false && q !== undefined), O = M.filter((q, i, a) => q !== null || i > 0 && a[i - 1] !== null && i < a.length - 1);
    O.bar = bar1; S.frame.menu(at, O);
  }
  return { draw, menu, tool(t) { mine = null; showSide(); if (t && t !== 'select') { try { localStorage.setItem(usedK, JSON.stringify([t, ...used().filter(x => x !== t)].slice(0, 6))); } catch (e) { } } }, picked: showSide, place, close() {
    ro.disconnect(); removeEventListener('resize', place); removeEventListener('click', cap, true); removeEventListener('pointerdown', cap, true); bar.removeEventListener('click', click, true); shut(); hud.remove(); stat.innerHTML = ''; modal.classList.remove('inpc', 'treeon', 'offtab'); H.classList.remove('skpc'); bar.classList.remove('skrib'); for (const e of [bar, cv, side, ok, no]) for (const k of ['left', 'top', 'width', 'height']) e.style[k] = ''; for (const b of [ok, no]) { b.textContent = b.dataset.was; b.title = ''; }
    undoB.disabled = dis[0]; redoB.disabled = dis[1]; tabs.innerHTML = was; S.frame?.back(); row(); D.querySelectorAll('#tree .insk').forEach(l => l.classList.remove('insk')); $('#stTip').textContent = ''; if (sel && home && home !== 'Sketch') nav.querySelector(`[data-ct="${home}"]`)?.click();
  } };
}
