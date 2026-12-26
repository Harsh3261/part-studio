// 2D sketcher: polylines with per-corner fillets, rectangles, circles; drag, snap, dimension by typing, trace an image.
import { sketchLoops } from './kernel.js';
import { gearPts, bulgeArc, bulgeThrough, splineSample, trimPieces, trimRuns, pruneLoose, closeLoops, offsetEnt, linkTo, isLinked, holdLinks } from './curves.js';
import { solveSketch, CONS, remapCons, valid, isArc, isLine, isRound, isPoint, sides } from './solver.js';

import { unitK } from './units.js';
import { tolHTML, tolSet, tolLine } from './tol.js';

const $ = s => document.querySelector(s);
const clone = o => JSON.parse(JSON.stringify(o));
let fdig = 3; const fmt = v => String(+(+v).toFixed(fdig));

export function openSketch({ sk, revolve, title, unit = 'mm', show = fmt, showA = fmt, behind = null, onDone, onCancel, onDraft, ev, refs, loops: faceLoops }) {
  faceLoops = faceLoops || [];
  refs = (refs || []).filter(l => l.length > 1); const refPts = refs.flatMap(l => [l[0], l[l.length - 1]]); let polyN = 6, live = null, gearV = { m: unit === 'in' ? 0.1 : 2 / unitK(unit), z: 20, a: 20, b: 0 }, loupeC = null;
  const flat = (pts, open) => pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length]; if (open && i === pts.length - 1) return [[p[0], p[1]]]; return Math.abs(p[3] || 0) > 1e-6 ? bulgeArc(p, q, p[3]).pts.slice(0, -1) : [[p[0], p[1]]]; });
  const Lref = r => { if (r.k === 'ax') return [[0, 0], r.i ? [0, 1] : [1, 0]]; const e = ents[r.e]; return [e.pts[r.i], e.pts[(r.i + 1) % e.pts.length]]; }, Aref = r => bulgeArc(...Lref(r), ents[r.e].pts[r.i][3]), Pref = r => r.k === 'org' ? [0, 0] : r.k === 'actr' || r.k === 'seg' ? Aref(r).c : r.k === 'ctr' || r.k === 'circ' ? ents[r.e].c : ents[r.e].pts[r.i], Rref = r => r.k === 'circ' ? ents[r.e].d / 2 : Aref(r).r;
  const segPts = (e, i) => { const p = e.pts[i], q = e.pts[(i + 1) % e.pts.length]; return Math.abs(p[3] || 0) > 1e-6 ? bulgeArc(p, q, p[3]).pts : [p, q]; };
  const modal = $('#mSketch'), cv = $('#skc'), side = $('#skPts');
  $('#skT').textContent = title;
  let ents = clone(sk.ents || []);
  for (const e of ents) if (e.pts) e.pts = e.pts.map(p => [p[0], p[1], p[2] || 0, ...(p[3] ? [p[3]] : [])]);
  fdig = unit === 'mm' ? 3 : 4; const inch = unit === 'in' || unit === 'ft', mk = inch ? (unit === 'ft' ? 1 / 12 : 1) : 1 / unitK(unit), sc = (a, b) => (inch ? a : b).map(v => +(v * mk).toPrecision(6)); /* steps in round numbers of the unit in use */ let tool = 'select', snap = sc([0.125], [1])[0], sel = null, draft = sk.draft ? clone(sk.draft) : null, hover = null, finger = matchMedia('(pointer:coarse)').matches, loupe = null, over = null, place = null;
  const near = v => finger ? v * 1.8 : v; // fingers need bigger targets
  let cons = clone(sk.cons || []), picks = [], stat = { dof: null, ok: true };
  const evx = v => { try { return ev ? ev(v) : parseFloat(v); } catch (e) { return NaN; } };
  const solve = drag => { if (!cons.length) { stat = { dof: null, ok: true }; return; } const r = solveSketch(ents, holdLinks(ents, cons), evx, drag ? { drag } : {}); ents = r.ents.map((e, k) => e.pts ? { ...e, pts: e.pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), ...p.slice(2, 3), ...(p[3] ? [+p[3].toFixed(9)] : [])]) } : { ...e, c: [+e.c[0].toFixed(6), +e.c[1].toFixed(6)], d: +e.d.toFixed(6) }); stat = { dof: r.dof, ok: r.ok }; };
  const V = { s: 4, ox: 0, oy: 0 }; // px per mm, origin in px
  let img = null, imgW = parseFloat($('#skImgW').value) || +(100 / unitK(unit)).toFixed(3), imgO = 0.5;
  const ctx = cv.getContext('2d');
  const hist = []; let future = []; const now = () => JSON.stringify({ ents, cons, draft }), push = () => { hist.push(now()); future = []; if (hist.length > 80) hist.shift(); };
  const back = (from, to) => { if (!from.length) return; to.push(now()); const h = JSON.parse(from.pop()); ents = h.ents; cons = h.cons; sel = null; picks = []; place = null; draft = h.draft || null; solve(); refresh(); };
  // undo takes back the last point of a line being drawn before it touches anything finished
  const undo = () => { if (tool === 'trim' && trim?.hist?.length) { trim.E = trim.hist.pop(); trim.cut--; refresh(); return; } if (draft) { if (draft.t === 'line') { if (draft.mid) draft.mid = null; else { draft.pts.pop(); const l = draft.pts[draft.pts.length - 1]; if (l) l.length = Math.min(l.length, 3); else draft = null; } } else draft = null; refresh(); return; } back(hist, future); }, redo = () => { if (!draft) back(future, hist); };

  // ----- click a dimension on the drawing to change it, a relation to remove it -----
  let hits = [], curC = -1, mod = null, modG = 1; // modG: which way round the open angle was counted when its box opened
  const tagAt = (x, y) => { let b = null, bd = Infinity; for (const h of hits) { if (tool === 'dim' && !h.dim) continue; const q = !h.dim ? 1 : finger ? 13 : 3, dx = Math.abs(x - h.x) - h.w / 2, dy = Math.abs(y - h.y) - 9; if (dx < q && dy < q) { const d = Math.hypot(x - h.x, y - h.y); if (d < bd) { bd = d; b = h; } } } return b; };
  function openMod(i) {
    closeMod(true); const c = cons[i], D = c && CONS[c.t]; if (!D) return; const box = document.createElement('div'), card = modal.querySelector('.card'), h = hits.find(q => q.i === i); box.className = 'mod'; mod = { i, c, was: c.v, box, before: JSON.stringify({ ents, cons }) };
    const kinds = c.ref ? [] : ['dx', 'dy', 'dist'].includes(c.t) ? [['dx', '↔ Across'], ['dy', '↕ Up'], ['dist', '⤢ Straight']] : across(c) ? [['pl', 'To the line'], ['dbl', 'Ø Across it']] : c.t === 'dia' ? [['dfull', 'Ø Diameter'], ['dhalf', 'R Radius']] : c.t === 'rad' || c.t === 'alen' ? [['rad', 'R Radius'], ['alen', 'Arc length']] : c.t === 'ang2' && c.q || c.t === 'ang3' ? (s => [['now', `${showA(s)}°`], ...(c.t === 'ang2' ? [['b', `${showA(s > 180 ? s - 180 : 180 - s)}° beside`]] : []), ['r', `${showA(360 - s)}° ${s > 180 ? 'inside' : 'around'}`]])(nowOf(c)) : [], isK = k => k === 'now' ? true : k === 'b' || k === 'r' ? false : k === 'dhalf' ? !!c.half : k === 'dfull' ? !c.half : k === 'dbl' ? !!c.dbl : k === 'pl' ? !c.dbl : k === c.t;
    box.innerHTML = c.ref ? `<label>${D.label}, for reference</label><p class="note" style="margin:0 0 8px">${c.t.startsWith('ang') ? showA(nowOf(c)) + '°' : show(nowOf(c))}. Other sizes or relations set this one, so it follows them.</p><div class="r"><button class="btn" data-m="drive">Make it drive</button><button class="btn no" data-m="del">Delete</button><button class="btn" data-m="no">Close</button></div>` : D.dim ? `${kinds.length ? `<div class="mk">${kinds.map(k => `<button class="btn ${isK(k[0]) ? 'on' : ''}" data-m="k:${k[0]}">${k[1]}</button>`).join('')}</div>` : ''}<label for="modIn">${D.label}</label><div class="r"><button class="btn" data-m="-1" aria-label="Smaller">−</button><input id="modIn" value="${String(c.v).replace(/"/g, '&quot;')}" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn" data-m="1" aria-label="Larger">+</button></div><div class="hint"></div><div class="tolb">${tolHTML(c.tol?.v, 'data-mt', c.t.startsWith('ang'))}</div><div class="r"><button class="btn ok" data-m="ok">OK</button><button class="btn no" data-m="no">Cancel</button><button class="btn" data-m="del">Delete</button></div>${tool === 'dim' && c.t === 'len' && !ents[c.a.e].link ? '<button class="btn" data-m="to" style="width:100%;margin-top:6px">Measure to another edge</button>' : ''}${tool === 'dim' && ['dist', 'dx', 'dy'].includes(c.t) && isPoint(c.a) && isPoint(c.b) ? '<button class="btn" data-m="to3" style="width:100%;margin-top:6px">Angle with a third point</button>' : ''}` : `<label>${D.label}</label><div class="r"><button class="btn no" data-m="del">Delete relation</button><button class="btn" data-m="no">Close</button></div>`;
    card.append(box); const cr = cv.getBoundingClientRect(), k = card.getBoundingClientRect(), W = box.offsetWidth, H = box.offsetHeight, px = cr.left - k.left + (h ? h.x : cr.width / 2), py = cr.top - k.top + (h ? h.y : cr.height / 2); box.style.left = Math.max(cr.left - k.left + 6, Math.min(cr.right - k.left - W - 6, px - W / 2)) + 'px'; box.style.top = (phone() ? cr.top - k.top + 10 : Math.max(cr.top - k.top + 6, py + 18 + H > cr.bottom - k.top ? py - H - 18 : py + 18)) + 'px';
    box.addEventListener('change', e => { const f = e.target.dataset.tf; if (!f) return; const t = tolSet(c.tol?.v, f, e.target.value); if (t) c.tol = { v: t }; else delete c.tol; box.querySelector('.tolb').innerHTML = tolHTML(t, 'data-mt', c.t.startsWith('ang')); if (f === 'k') box.querySelector('.tolb input')?.focus(); draw(); }); box.addEventListener('keydown', e => { if (!e.target.dataset.tf) return; e.stopPropagation(); if (e.key === 'Enter') { e.target.blur(); closeMod(true); } if (e.key === 'Escape') closeMod(false); });
    const inp = box.querySelector('#modIn'), hint = box.querySelector('.hint'), say = (t, bad) => { if (hint) { hint.textContent = t; hint.className = 'hint' + (bad ? ' bad' : ''); } };
    const tryIt = v => { const x = evx(v); if (!isFinite(x)) { say('Not a number', true); return false; } const old = JSON.stringify({ ents, v: c.v, g: c.g }), turn = c.q || c.t === 'ang3'; if (turn && Math.abs(x) >= 360) { say('Between 0 and 360', true); return false; } if (turn && (Math.abs(x) < 0.005 || Math.abs(Math.abs(x) - 180) < 0.005)) { say('That lays one line on the other. Use Parallel or Collinear', true); return false; } { const no = sizeNo(c, x); if (no) { say(no, true); return false; } } if (mod?.base) ents = JSON.parse(mod.base); if (turn) c.g = x < 0 ? -modG : modG; resize(c, turn && x < 0 ? (/^-[\d.]+$/.test(v) ? v.slice(1) : `-(${v})`) : v, turn ? Math.abs(x) : x); if (!stat.ok) { const o = JSON.parse(old); ents = o.ents; c.v = o.v; if (o.g !== undefined) c.g = o.g; solve(); say('The other relations do not allow that', true); return false; } say(/^-?[\d.]+$/.test(v) ? '' : '= ' + fmt(x)); draw(); return true; };
    modG = c.g || 1; mod.base = JSON.stringify(ents); mod.tryIt = tryIt; mod.inp = inp; if (inp) { inp.focus({ preventScroll: true }); inp.select(); inp.oninput = () => tryIt(inp.value.trim()); inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); closeMod(true); } if (e.key === 'Escape') closeMod(false); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); step((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)); } }; }
    const step = n => { const x = evx(inp.value); if (!isFinite(x)) return; const v = fmt(x + n * (D.label.startsWith('Angle') ? 1 : snap || 1)); if (tryIt(v)) inp.value = v; };
    box.onclick = e => { const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return; if (m === 'ok') closeMod(true); else if (m === 'no') closeMod(false); else if (m === 'drive') { const s = mod; mod = null; box.remove(); const at = cons.indexOf(c), keep = JSON.stringify({ ents, cons }); delete c.ref; c.v = fmt(nowOf(c)); const f0 = stat.dof; solve(); if (!stat.ok || stat.dof === f0) { const o = JSON.parse(keep); ents = o.ents; cons = o.cons; solve(); refresh(); toastS('Delete one of the sizes or relations that set it first, then make this one drive'); } else { hist.push(s.before); refresh(); openMod(at); } }
      else if (m.startsWith('k:')) { const k = m.slice(2), s = mod, was = JSON.stringify({ ents, cons }); if (isK(k)) return; mod = null; box.remove(); if (k === 'b' || k === 'r') { angWay(c, k); delete c.o; solve(); refresh(); openMod(i); if (mod) mod.before = s.before; return; } if (k === 'dbl') c.dbl = true; else if (k === 'dhalf') c.half = true; else if (k === 'dfull') delete c.half; else if (k === 'pl') delete c.dbl; else c.t = k; c.v = fmt(nowOf(c)); solve(); if (!stat.ok) { const o = JSON.parse(was); ents = o.ents; cons = o.cons; solve(); toastS('That does not work with the relations already there'); } refresh(); openMod(i); if (mod) mod.before = s.before; } else if (m === 'to') { const s = mod; mod = null; box.remove(); const a = s.c.a; cons.splice(i, 1); solve(); picks = [a]; refresh(); toastS('Now tap the other edge, corner or centre'); } else if (m === 'to3') { const s = mod; mod = null; box.remove(); cons.splice(i, 1); hist.pop(); solve(); picks = [s.c.a, s.c.b]; refresh(); toastS('Now tap the third point. The angle sits at the first one'); } else if (m === 'del') { const s = mod; mod = null; box.remove(); hist.push(s.before); cons.splice(i, 1); solve(); refresh(); } else step(+m); }; draw();
  }
  // give a size a new value. The solver takes the nearest answer, which can fold a long outline over itself; then what lies beyond the size is moved along first, as a person would do it
  // why a value cannot be a size here, or ''. Nought would lay two corners of one outline on each other, and the shape would be gone
  const sizeNo = (c, x) => { if (['len', 'dia', 'rad', 'alen'].includes(c.t)) return x > 0 ? '' : 'It has to be more than 0'; if (['dist', 'dx', 'dy', 'pl'].includes(c.t)) { if (x < 0 && nowOf(c) >= 0) return 'A size cannot be less than 0. To change the side, drag it across'; if (Math.abs(x) < 1e-9 && c.a?.e === c.b?.e && c.a?.k !== 'ax' && c.b?.k !== 'ax' && c.a?.k !== 'org' && c.b?.k !== 'org') return 'Nought would close this outline up. It has to be more than 0'; } return ''; };
  function resize(c, v, to) {
    const base = clone(ents), from = nowOf(c), lines = E => E.flatMap(e => e.pts && e.pts.length > 1 ? e.pts.map((p, i) => { const q = e.pts[(i + 1) % e.pts.length]; return [q[0] - p[0], q[1] - p[1]]; }) : []), L0 = lines(base), folds = () => stat.ok ? lines(ents).filter((q, i) => L0[i] && q[0] * L0[i][0] + q[1] * L0[i][1] < -1e-9).length : 1e3;
    // the first size of a new sketch sets its scale, so it can be drawn at any size and typed in afterwards
    if (mod?.fresh && from > 1e-9 && to > 0 && !c.t.startsWith('ang')) { const k = to / from; for (const e of ents) { if (e.pts) for (const p of e.pts) { p[0] *= k; p[1] *= k; if (p[2]) p[2] *= k; } else { e.c = [e.c[0] * k, e.c[1] * k]; e.d *= k; } } c.v = v; solve(); if (stat.ok) return; ents = clone(base); }
    if (c.t.startsWith('ang')) { // turn an arm about its corner, the way a hand would, and keep whichever start leaves the other sides most like they were
      const g1 = c.g, ln = E => E.flatMap(e => !e.pts || e.pts.length < 2 ? [] : e.pts.map((q, i) => { const r = e.pts[(i + 1) % e.pts.length]; return Math.hypot(r[0] - q[0], r[1] - q[1]); })), l0 = ln(base), bend = () => ln(ents).reduce((t, l, i) => t + Math.abs(l - l0[i]) / (l0[i] || 1) + (l < 0.02 * l0[i] ? 50 : 0), 0); if (c.g) c.g = modG; const from2 = nowOf(c), k0 = c.g || 1, d = ((g1 || 1) * to - k0 * from2) * Math.PI / 180, C0 = c.q || c.t === 'ang3' ? arms(c).C : null; c.g = g1; if (c.g === undefined) delete c.g; const W = [];
      const ends = r => r?.k === 'seg' && ents[r.e].pts ? [ents[r.e].pts[r.i], ents[r.e].pts[(r.i + 1) % ents[r.e].pts.length]] : r?.k === 'pt' && ents[r.e].pts ? [null, ents[r.e].pts[r.i]] : null, turnBy = (r, w, flip) => { const E = ends(r); if (!E) return false; let [p, q] = flip ? [E[1], E[0]] : E; if (!p) p = C0; else if (C0 && Math.hypot(p[0] - C0[0], p[1] - C0[1]) > Math.hypot(q[0] - C0[0], q[1] - C0[1])) [p, q] = [q, p]; if (!p) return false; const x = q[0] - p[0], y = q[1] - p[1], cs = Math.cos(w), sn = Math.sin(w); q[0] = p[0] + x * cs - y * sn; q[1] = p[1] + x * sn + y * cs; return true; };
      c.v = v; for (const f of [() => c.t === 'ang' ? turnBy(c.a, to * Math.PI / 180 - nowOf(c) * Math.PI / 180) : turnBy(c.t === 'ang3' ? c.m : c.b, d), () => c.t !== 'ang' ? turnBy(c.t === 'ang3' ? c.b : c.a, -d) : turnBy(c.a, (to - nowOf(c)) * Math.PI / 180, true), () => true]) { ents = clone(base); if (!f()) continue; solve(); if (stat.ok) W.push([bend(), ents, stat]); } if (W.length) { W.sort((a, b) => a[0] - b[0]); [, ents, stat] = W[0]; } else { ents = clone(base); solve(); } return;
    }
    c.v = v; solve(); const n = folds(); if (!n || !['len', 'dx', 'dy', 'dist', 'pl'].includes(c.t)) return; const first = ents, st = stat;
    let A, B;
    ents = clone(base); { const g = r => { const s = ents; ents = base; const q = r(); ents = s; return q; }; if (c.t === 'len') [A, B] = g(() => Lref(c.a).map(p => [p[0], p[1]])); else if (c.t !== 'pl') { [A, B] = g(() => [Pref(c.a), Pref(c.b)].map(p => [p[0], p[1]])); if (c.t === 'dx') B[1] = A[1]; if (c.t === 'dy') B[0] = A[0]; } else [B, A] = g(() => { const P = Pref(c.a), [p, q] = Lref(c.b), x = q[0] - p[0], y = q[1] - p[1], k = ((P[0] - p[0]) * x + (P[1] - p[1]) * y) / (x * x + y * y || 1); return [[P[0], P[1]], [p[0] + k * x, p[1] + k * y]]; }); }
    let D = [B[0] - A[0], B[1] - A[1]]; const m = Math.hypot(...D); if (m > 1e-9) { D = [D[0] / m, D[1] / m]; let a = A[0] * D[0] + A[1] * D[1], b = B[0] * D[0] + B[1] * D[1], k = (to - from) / (c.dbl ? 2 : 1); if (Math.abs(a) > Math.abs(b)) { D = [-D[0], -D[1]]; b = -a; } const mv = p => { if (p[0] * D[0] + p[1] * D[1] > b - 1e-6) { p[0] += D[0] * k; p[1] += D[1] * k; } }; for (const e of ents) if (!e.link) e.pts ? e.pts.forEach(mv) : e.c && mv(e.c); solve(); }
    if (folds() >= n) { ents = first; stat = st; }
  }
  function closeMod(ok) {
    if (!mod) return; const s = mod; mod = null; s.box.remove(); if (ok && s.inp && !s.tryIt(s.inp.value.trim())) ok = false; const now = JSON.stringify({ ents, cons }); if (!ok && s.c.v !== undefined) { const o = JSON.parse(s.before); ents = o.ents; cons = o.cons; solve(); } else if (now !== s.before) hist.push(s.before); refresh(); if (ok && now !== s.before) keepVisible();
  }

  // ----- tools bar -----
  const bar = $('#skTools');
  const TOOLS = [['select', 'Select'], ['line', 'Line'], ['arc', 'Arc'], ['cline', 'Centre line'], ['rect', 'Rectangle'], ['crect', 'Centre rectangle'], ['circle', 'Circle'], ['slot', 'Slot'], ['polygon', 'Polygon'], ['gear', 'Gear'], ['spline', 'Spline'], ['fillet', 'Fillet'], ['trim', 'Trim'], ['dim', 'Dimension'], ['relate', 'Relations'], ...(faceLoops.length ? [['convert', 'Convert entities']] : [])];
  const IC = { select: 'M6 3l12 9-6 1 3 7-3 1-3-7-3 4z', line: 'M5 19L19 5 M3.500 19a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0 M17.500 5a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0', arc: 'M4 18C5 9 12 5 20 6', cline: 'M4 20l3-3 M9.500 14.500l.5-.5 M12.500 11.500l3-3 M18 6l2-2', rect: 'M4 6h16v12H4z', crect: 'M4 6h16v12H4z M12 10v4 M10 12h4', circle: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16 M12 11v2 M11 12h2', slot: 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7z', polygon: 'M12 3l8 4.600v8.800L12 21l-8-4.600V7.600z', gear: 'M12 8.500a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7 M10.500 3h3l.6 2.600 2 .9 2.300-1.400 2.100 2.100-1.400 2.300.9 2 2.600.6v3', spline: 'M3 17C7 3 11 21 15 11s5-5 6-6', fillet: 'M4 20V12a8 8 0 0 1 8-8h8', trim: 'M4 4l16 16 M20 4l-6.500 6.500 M10.500 13.500L4 20 M4 12h4 M16 12h4', dim: 'M4 6v12 M20 6v12 M4 12h16 M7 9.500L4 12l3 2.500 M17 9.500l3 2.500-3 2.500', relate: 'M7 4v16 M4 20h16 M7 14h6v6', convert: 'M4 8l8-4 8 4-8 4z M4 15l8 4 8-4 M12 12v7', undo: 'M9 7L4 12l5 5 M4 12h10a6 6 0 0 1 0 8' };
  const LET = { line: 'l', arc: 'a', rect: 'r', circle: 'c', fillet: 'f', dim: 'd', select: 's', relate: 'k', cline: 'e', trim: 't', slot: 'o', polygon: 'p', spline: 'b' }; // one letter each, as in the bigger programs
  const btn = (k, l) => `<button data-tool="${k}" title="${l}${LET[k] ? ` (${LET[k].toUpperCase()})` : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[k]}"/></svg><span>${l}</span></button>`;
  bar.innerHTML = TOOLS.map(t => btn(t[0], t[1])).join('') + btn('undo', 'Undo');
  const setTool = t => { closeMod(true); place = null; if (t === 'undo') { undo(); return; } if (!(draft?.t === 'line' && !draft.sp && (t === 'line' || t === 'arc'))) finishDraft(); else draft.mid = null; if (tool === 'trim' && trim?.cut) { const L = trimRest(); if (L) { trimKeep(L); toastS('Trimmed. The loose ends were left out'); } else toastS('Trim was not finished, so the outlines are back as they were'); } trim = null; tool = t; if (t === 'trim') startTrim(); picks = []; sel = null; for (const b of bar.children) b.classList.toggle('on', b.dataset.tool === t); const on = bar.querySelector('.on'); if (on && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: on.offsetLeft - bar.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth' }); refresh(); };
  bar.onclick = e => { const b = e.target.closest('button'); if (b) setTool(b.dataset.tool); };

  const sz = () => { const r = cv.getBoundingClientRect(); const d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; ctx.setTransform(d, 0, 0, d, 0, 0); return r; };
  const toS = (x, y) => [V.ox + x * V.s, V.oy - y * V.s];
  const toW = (px, py) => [(px - V.ox) / V.s, (V.oy - py) / V.s];
  const gsnap = () => { if (!snap) return 0; for (const k of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]) if (snap * k * V.s >= 3) return snap * k; return snap * 1000; }; // zoomed far out, a grid finer than three dots on the screen only gives odd numbers
  const sn = v => { const g = gsnap(); return g ? Math.round(v / g) * g : Math.round(v * 1000) / 1000; };
  const phone = () => matchMedia('(max-width:860px),(max-height:500px) and (pointer:coarse)').matches;
  // the drawing stays where it is when the screen area changes (keyboard, address bar)
  let lastR = null; const resized = () => { const o = lastR, r = sz(); if (o && r.width && (o.width !== r.width || o.height !== r.height)) { V.ox += (r.width - o.width) / 2; if (r.width !== o.width) V.oy += (r.height - o.height) / 2; } lastR = r; draw(); };
  function fit() {
    const r = sz(); const L = [...sketchLoops({ ents, all: true }).flat(), ...ents.flatMap(e => e.t === 'cl' ? e.pts : [])]; if (draft && draft.pts) L.push(...draft.pts);
    if (refs.length) L.push(...refs.flat()); if (behind?.length && !(L.length && refs.length)) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < behind.length; i += 2) { a = Math.min(a, behind[i]); c = Math.max(c, behind[i]); b = Math.min(b, behind[i + 1]); d = Math.max(d, behind[i + 1]); } L.push([a, b], [c, d]); } if (L.length) { const X = L.map(p => p[0]), Y = L.map(p => p[1]), a = Math.min(...X), c = Math.max(...X), b = Math.min(...Y), d = Math.max(...Y), w = Math.max(c - a, d - b, 1); if (a > -1.6 * w && c < 1.6 * w && b > -1.6 * w && d < 1.6 * w) L.push([0, 0]); } /* the origin stays in reach, to measure from */  if (!L.length) { const r = (inch ? 1 : 20) * mk; L.push([-r, -r], [r, r]); }
    if (revolve) L.push([0, 0]);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of L) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const lo = (inch ? 0.4 : 10) * mk, w = Math.max(lo, x1 - x0), h = Math.max(lo, y1 - y0);
    const wide = r.width > r.height * 1.5 && phone(), H = r.height - (phone() && !wide ? 130 : 0), W = r.width - (wide ? 290 : 0); V.s = Math.min(W / (w * 1.4), H / (h * 1.4)); V.ox = W / 2 - (x0 + x1) / 2 * V.s; V.oy = H / 2 + (y0 + y1) / 2 * V.s; draw();
  }
  function gridStep() { const raw = 40 / V.s; const st = sc([0.0625, 0.125, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100], [0.1, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000]); return st.find(s => s >= raw * 0.9999) || 5000 * mk; }
  const probe = document.createElement('i'); probe.style.display = 'none'; document.body.append(probe);
  const cssCache = {}; const css = n => cssCache[n] || (probe.style.color = `var(${n})`, cssCache[n] = getComputedStyle(probe).color);
  // Smart Dimension, before the click: what is under the pointer, and what clicking it would measure
  function peek(h) {
    const c = mod?.first && cons.includes(mod.c) ? mod.c : chain && cons.includes(chain) ? chain : null, first = picks[0] || (c ? c.t === 'dia' ? { k: 'ctr', e: c.a.e } : c.t === 'rad' ? { ...c.a, k: 'actr' } : c.a : null);
    const arc = r => r.k === 'seg' && isArc(ents, r), line = r => r.k === 'ax' || (r.k === 'seg' && !arc(r)), point = r => r.k === 'circ' ? { k: 'ctr', e: r.e } : arc(r) ? { ...r, k: 'actr' } : r;
    const len = r => { const [p, q] = Lref(r); return Math.hypot(q[0] - p[0], q[1] - p[1]); };
    if (!first || JSON.stringify(first) === JSON.stringify(h)) return h.k === 'circ' ? 'Diameter ' + show(ents[h.e].d) : arc(h) ? 'Radius ' + show(Rref(h)) : h.k === 'seg' ? 'Length ' + show(len(h)) : h.k === 'ax' ? 'Axis' : 'Point: now click a second thing';
    if (line(first) && line(h)) { if (first.k === 'ax' || h.k === 'ax') return 'Distance or angle to the axis'; return +between(first, h) < 0.01 ? 'Distance ' + show(toLine({ k: 'pt', e: first.e, i: first.i }, h)) : 'Angle ' + showA(+between(first, h)) + '°'; }
    if (line(h)) return 'Distance ' + show(toLine(point(first), h));
    if (line(first)) return 'Distance ' + show(toLine(point(h), first));
    const A = Pref(point(first)), B = Pref(point(h)), dx = Math.abs(B[0] - A[0]), dy = Math.abs(B[1] - A[1]);
    return 'Distance ' + show(Math.hypot(dx, dy)) + (dx > 1e-6 && dy > 1e-6 ? '   across ' + show(dx) + '   up ' + show(dy) : '');
  }
  function drawPeek() {
    if (place?.at) { ctx.save(); ctx.font = '12px "IBM Plex Sans",sans-serif'; ctx.fillStyle = '#4a5563'; ctx.textAlign = 'left'; ctx.fillText('Click to place, or type the size', Math.min(place.at[0] + 18, cv.clientWidth - 190), place.at[1] + 30); ctx.restore(); return; }
    if (tool !== 'dim' || !over || drag) return; let t; try { t = peek(over.h); } catch (e) { return; }
    ctx.save(); ctx.font = '600 12.5px "IBM Plex Mono",monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; const w = ctx.measureText(t).width + 14, W = cv.clientWidth, x = over.x + 16 + w > W ? over.x - 16 - w : over.x + 16, y = over.y > 34 ? over.y - 20 : over.y + 26;
    ctx.fillStyle = '#1f2a37'; ctx.fillRect(x, y - 11, w, 22); ctx.fillStyle = '#fff'; ctx.fillText(t, x + 7, y + 0.5); ctx.restore();
  }
  function draw() {
    const r = cv.getBoundingClientRect(); const W = r.width, H = r.height;
    ctx.clearRect(0, 0, W, H);
    if (img) { const [ix, iy] = toS(-imgW / 2, imgW * img.height / img.width / 2); ctx.globalAlpha = imgO; ctx.drawImage(img, ix, iy, imgW * V.s, imgW * img.height / img.width * V.s); ctx.globalAlpha = 1; }
    const st = gridStep(); const [wx0, wy1] = toW(0, 0), [wx1, wy0] = toW(W, H);
    ctx.lineWidth = 1;
    for (let x = Math.floor(wx0 / st) * st; x <= wx1; x += st) { const [px] = toS(x, 0); ctx.strokeStyle = Math.abs(x / (st * 5) - Math.round(x / (st * 5))) < 1e-6 ? 'rgba(128,140,155,.35)' : 'rgba(128,140,155,.14)'; ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke(); }
    for (let y = Math.floor(wy0 / st) * st; y <= wy1; y += st) { const [, py] = toS(0, y); ctx.strokeStyle = Math.abs(y / (st * 5) - Math.round(y / (st * 5))) < 1e-6 ? 'rgba(128,140,155,.35)' : 'rgba(128,140,155,.14)'; ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke(); }
    const [ox, oy] = toS(0, 0);
    ctx.strokeStyle = '#e0524a'; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(W, oy); ctx.stroke();
    ctx.strokeStyle = revolve ? '#4a8fe0' : '#4cbf6e'; ctx.setLineDash(revolve ? [8, 5] : []); ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, H); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = css('--mute'); ctx.font = '12px "IBM Plex Mono",monospace'; ctx.fillText(revolve ? 'axis' : 'Y', ox + 5, 14); ctx.fillText('X', W - 14, oy - 5);
    ctx.fillText(`grid ${st} ${unit}${snap && gsnap() > snap * 1.001 ? `, points land on ${+gsnap().toFixed(3)}` : ''}`, 8, H - 8);
    if (behind?.shade) { const [ox1, oy1] = toS(0, 0), [ux, uy] = toS(1, 1); ctx.save(); ctx.transform(ux - ox1, 0, 0, uy - oy1, ox1, oy1); ctx.globalAlpha = 0.09; ctx.fillStyle = css('--mute'); ctx.fill(behind.shade); ctx.restore(); }
    if (behind?.length) { ctx.strokeStyle = css('--mute'); ctx.globalAlpha = 0.38; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < behind.length; i += 4) { const [x, y] = toS(behind[i], behind[i + 1]), [x2, y2] = toS(behind[i + 2], behind[i + 3]); ctx.moveTo(x, y); ctx.lineTo(x2, y2); } ctx.stroke(); ctx.globalAlpha = 1; }
    // the face being drawn on
    if (refs.length) { ctx.strokeStyle = 'rgba(128,140,155,.9)'; ctx.lineWidth = 1.5; for (const l of refs) { ctx.beginPath(); l.forEach((p, i) => { const [x, y] = toS(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); } }
    // profile fill
    const loops = sketchLoops({ ents: tool === 'trim' && trim ? ents.filter((e, i) => !trim.used.includes(i)) : ents });
    ctx.beginPath(); for (const l of loops) { l.forEach((p, i) => { const [x, y] = toS(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); }
    ctx.fillStyle = 'rgba(90,156,240,.18)'; ctx.fill('evenodd'); const ink = !stat.ok ? '#d9534a' : cons.length && stat.dof === 0 ? css('--ink') : css('--acc'); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke(); // blue while something can still move, dark when fully defined, red on a conflict
    if (tool === 'trim' && trim) { ctx.lineWidth = 3; const G = trimRuns(trim.E), no = [...new Set(G)]; trim.E.forEach((e, i) => { ctx.strokeStyle = no.indexOf(G[i]) % 2 ? '#22a06b' : css('--acc'); ctx.beginPath(); pcs(e).forEach((p, j) => { const [x, y] = toS(p[0], p[1]); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); for (const p of [e.a, e.b]) { const [x, y] = toS(p[0], p[1]); ctx.fillStyle = css('--ink'); ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); } }); return; }
    // construction polygon + vertices
    for (const e of ents) if (e.con || e.t === 'cl') { ctx.save(); ctx.setLineDash([14, 4, 3, 4]); ctx.strokeStyle = !stat.ok ? '#d9534a' : 'rgba(110,125,145,.95)'; ctx.lineWidth = 1.5; ctx.beginPath(); if (e.t === 'circle') { const [x, y] = toS(...e.c); ctx.arc(x, y, e.d / 2 * V.s, 0, 7); } else (e.t === 'cl' ? e.pts : [...(e.t === 'spline' ? splineSample(e.pts) : flat(e.pts)), e.pts[0]]).forEach((p, i) => { const [x, y] = toS(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.restore(); }
    if (tool === 'relate' || tool === 'dim') for (const [ei, e] of ents.entries()) if (e.t === 'poly') e.pts.forEach((p, i) => { if (!isArc(ents, { k: 'seg', e: ei, i })) return; const [x, y] = toS(...Aref({ k: 'seg', e: ei, i }).c); ctx.strokeStyle = css('--mute'); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.stroke(); });
    // a size that is shown already is not written a second time along the line
    const sized = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return cons.some(c => (c.t === 'len' && Math.abs(nowOf(c) - l) < 1e-4) || (c.t === 'rad' && Math.abs(p[3] || 0) > 1e-6 && Math.abs(bulgeArc(p, q, p[3]).r - nowOf(c)) < 1e-4)); };
    const soft = []; // lengths nobody asked for: written last, and only where there is room
    ents.forEach((e, ei) => {
      const isSel = sel && sel.e === ei;
      if (e.pts) {
        ctx.setLineDash([3, 4]); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(128,140,155,.6)'; ctx.beginPath();
        e.pts.forEach((p, i) => { const [x, y] = toS(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
        if (sides(e)) e.pts.slice(0, sides(e)).forEach((p, i) => {
          const q = e.pts[(i + 1) % e.pts.length]; const [x1, y1] = toS(p[0], p[1]), [x2, y2] = toS(q[0], q[1]);
          if (isSel && sel.k === 'seg' && sel.i === i) { ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 3; ctx.beginPath(); segPts(e, i).forEach((r, j) => { const [x, y] = toS(r[0], r[1]); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); }
          if ((isSel || ents.length === 1) && !e.gear && !sized(p, q)) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > 0 && Math.hypot(x2 - x1, y2 - y1) > 46) { ctx.fillStyle = css('--ink'); ctx.font = '11.5px "IBM Plex Mono",monospace'; ctx.textAlign = 'center'; const nx = -(y2 - y1), ny = x2 - x1, nl = Math.hypot(nx, ny); const ar = Math.abs(p[3] || 0) > 1e-6 ? bulgeArc(p, q, p[3]) : null, mm = ar ? toS(ar.m[0], ar.m[1]) : [(x1 + x2) / 2, (y1 + y2) / 2]; soft.push([ar ? 'R' + show(ar.r) : show(L), mm, [nx / nl, ny / nl]]); ctx.textAlign = 'start'; } }
        });
        if (e.gear && e.pts.length > 40 && !(isSel && sel.k !== 'ent')) return; /* a gear is one thing, not two hundred corners */
        e.pts.forEach((p, i) => { const [x, y] = toS(p[0], p[1]); const s = isSel && sel.k === 'pt' && sel.i === i; ctx.fillStyle = s ? '#ff7a1a' : css('--panel'); ctx.strokeStyle = s ? '#ff7a1a' : css('--acc'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, s ? 6 : 4.5, 0, 7); ctx.fill(); ctx.stroke(); if (p[2] > 0) { ctx.fillStyle = css('--mute'); ctx.font = '11px "IBM Plex Mono",monospace'; ctx.fillText('R' + show(p[2]), x + 7, y - 7); } });
      } else if (e.t === 'circle') {
        const [x, y] = toS(e.c[0], e.c[1]); ctx.strokeStyle = isSel ? '#ff7a1a' : ink; ctx.lineWidth = isSel ? 3 : 1.5;
        if (!e.con || isSel) { ctx.beginPath(); ctx.arc(x, y, e.d / 2 * V.s, 0, 7); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.stroke();
        if (!cons.some(c => c.t === 'dia' && c.a.e === ei)) { ctx.fillStyle = css('--ink'); ctx.font = '11.5px "IBM Plex Mono",monospace'; ctx.fillText('Ø' + show(e.d), x + e.d / 2 * V.s * 0.72 + 4, y - e.d / 2 * V.s * 0.72 - 4); }
      }
    });
    // relations and dimensions
    const Pw = Pref, far = () => { const a = toW(0, 0), b = toW(W, H); return [a, b]; }, Sw = r => { if (r.k !== 'ax') return Lref(r); const [a, b] = far(); return r.i ? [[0, b[1] + (a[1] - b[1]) * 0.12], [0, a[1]]] : [[a[0] + (b[0] - a[0]) * 0.8, 0], [b[0], 0]]; };
    let refTag = false; const tag = (x, y, t, dim, put) => { ctx.font = (dim ? '600 ' : '') + '11.5px "IBM Plex Mono",monospace'; const w = ctx.measureText(t).width + 8; if (!dim) { const over = () => hits.find(h => !h.t && Math.abs(h.x - x) < (h.w + w) / 2 + 1 && Math.abs(h.y - y) < 19); for (let k = 0, h; k < 6 && (h = over()); k++) x = h.x + (h.w + w) / 2 + 2; } /* signs stand beside each other, not on top */ if (curC >= 0) hits.push({ x, y, w, i: curC, dim, put }); const lit = mod && mod.i === curC; ctx.fillStyle = lit ? css('--acc') : dim ? (refTag ? '#6b737d' : '#b04a00') : css('--panel'); ctx.strokeStyle = dim ? 'transparent' : css('--line'); ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - 9, w, 18, 4) : ctx.rect(x - w / 2, y - 9, w, 18); ctx.fill(); ctx.stroke(); ctx.fillStyle = dim || lit ? '#fff' : css('--ink'); ctx.textAlign = 'center'; ctx.fillText(t, x, y + 4); ctx.textAlign = 'start'; };
    const segMid = (r, off, t = 0.5) => { if (isArc(ents, r)) { const g = Aref(r), m = toS(...g.m), c = toS(...g.c), l = Math.hypot(m[0] - c[0], m[1] - c[1]) || 1; return [m[0] + (m[0] - c[0]) / l * Math.abs(off), m[1] + (m[1] - c[1]) / l * Math.abs(off)]; } const [p, q] = Sw(r); const [x1, y1] = toS(p[0], p[1]), [x2, y2] = toS(q[0], q[1]); const nx = -(y2 - y1), ny = x2 - x1, nl = Math.hypot(nx, ny) || 1; return [x1 + (x2 - x1) * t + nx / nl * off, y1 + (y2 - y1) * t + ny / nl * off]; };
    const strokes = c => { ctx.setLineDash([]); ctx.lineWidth = 1; ctx.strokeStyle = ctx.fillStyle = c.ref ? '#6b737d' : '#b04a00'; }, line = (a, b) => { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }, arrow = (p, u) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - u[0] * 9 - u[1] * 3, p[1] - u[1] * 9 + u[0] * 3); ctx.lineTo(p[0] - u[0] * 9 + u[1] * 3, p[1] - u[1] * 9 - u[0] * 3); ctx.fill(); };
    const mid0 = (() => { let a = [Infinity, Infinity], b = [-Infinity, -Infinity]; for (const e of ents) for (const p of e.pts || [[e.c[0] - e.d / 2, e.c[1] - e.d / 2], [e.c[0] + e.d / 2, e.c[1] + e.d / 2]]) { a = [Math.min(a[0], p[0]), Math.min(a[1], p[1])]; b = [Math.max(b[0], p[0]), Math.max(b[1], p[1])]; } return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; })();
    // a linear size as a draughtsman draws it: extension lines, arrows, and the number on the line, outside the outline until it is dragged somewhere else
    const dimLine = (c, A, B, u, val) => {
      if (!u) { const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; u = [(B[0] - A[0]) / l, (B[1] - A[1]) / l]; } let n = [-u[1], u[0]]; const a = [A[0] * u[0] + A[1] * u[1], A[0] * n[0] + A[1] * n[1]], b = [B[0] * u[0] + B[1] * u[1], B[0] * n[0] + B[1] * n[1]], m = mid0[0] * n[0] + mid0[1] * n[1], hi = (a[1] + b[1]) / 2 >= m - 1e-9, edge = hi ? Math.max(a[1], b[1]) : Math.min(a[1], b[1]), W2 = (p, q) => toS(u[0] * p + n[0] * q, u[1] * p + n[1] * q);
      ctx.font = '600 11.5px "IBM Plex Mono",monospace'; const w = ctx.measureText(val).width + 8, len = Math.abs(b[0] - a[0]) * V.s; let off = c.o ? a[1] + c.o[0] : 0, along = (a[0] + b[0]) / 2 + (c.o ? c.o[1] : 0), T; const room = len > w + 26 || Math.abs(u[1]) > 0.7 && len > 44;
      if (!c.o) for (let k = 0; k < 9; k++) { off = edge + (hi ? 1 : -1) * (26 + k * 21) / V.s; if (!room) along = (a[0] + b[0]) / 2; T = W2(along, off); if (!hits.some(h => h.dim && Math.abs(h.x - T[0]) < (h.w + w) / 2 + 2 && Math.abs(h.y - T[1]) < 19)) break; } T = W2(along, off);
      const P = W2(a[0], off), Q = W2(b[0], off), ext = (p, q) => { const f = W2(p[0], p[1]), l = Math.hypot(q[0] - f[0], q[1] - f[1]); if (l < 6) return; const d = [(q[0] - f[0]) / l, (q[1] - f[1]) / l]; line([f[0] + d[0] * 4, f[1] + d[1] * 4], [q[0] + d[0] * 5, q[1] + d[1] * 5]); }; strokes(c); ctx.globalAlpha = 0.55; ext(a, P); ext(b, Q); ctx.globalAlpha = 1;
      const l = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1, d = [(Q[0] - P[0]) / l, (Q[1] - P[1]) / l], s0 = (T[0] - P[0]) * d[0] + (T[1] - P[1]) * d[1], lo = Math.min(room ? 0 : -18, s0), up = Math.max(room ? l : l + 18, s0); line([P[0] + d[0] * lo, P[1] + d[1] * lo], [P[0] + d[0] * up, P[1] + d[1] * up]); arrow(P, room ? [-d[0], -d[1]] : d); arrow(Q, room ? d : [-d[0], -d[1]]); tag(T[0], T[1], val, true, { c, u, n, a, mid: (a[0] + b[0]) / 2 });
    };
    const placed = {}; hits = [];
    cons.forEach((c, ci) => { curC = ci;
      if (!valid(c.a, ents) || (c.b && !valid(c.b, ents)) || (c.m && !valid(c.m, ents)) || c.auto) return;
      const D = CONS[c.t]; const sh = c.t.startsWith('ang') ? showA : show, val0 = D.dim ? (c.ref ? `(${sh(nowOf(c))})` : (c.dbl ? 'Ø' : '') + (/^-?[\d.]+$/.test(String(c.v)) ? sh(+c.v) : `Σ ${sh(evx(c.v))}`)) : ''; const val = val0 && c.tol?.v ? tolLine(c.tol.v, val0.replace(/°$/, ''), c.t.startsWith('ang') ? nowOf(c) : nowOf(c) * (unitK(unit)), unitK(unit), c.t.startsWith('ang')).replace(/°$/, '') : val0; refTag = !!c.ref;
      if (c.t === 'len' && !isArc(ents, c.a)) { const [p, q] = Lref(c.a); dimLine(c, p, q, null, val); return; }
      if (c.t === 'len') { const [x, y] = segMid(c.a, -16); tag(x, y, val, true); return; }
      if (c.t === 'ang') { const [x, y] = segMid(c.a, -16); tag(x, y, val + '°', true); return; }
      if (c.t === 'dia') { const e = ents[c.a.e], o = c.o || [e.d / 2 * 0.71 + 20 / V.s, e.d / 2 * 0.71 + 16 / V.s], l = Math.hypot(...o) || 1, m = toS(e.c[0], e.c[1]), t = toS(e.c[0] + o[0], e.c[1] + o[1]), r = e.d / 2 * V.s, u = [o[0] / l, -o[1] / l], rim = [m[0] + u[0] * r, m[1] + u[1] * r], out = l * V.s > r; strokes(c); line([m[0] - u[0] * r, m[1] - u[1] * r], out ? t : rim); arrow(rim, u); arrow([m[0] - u[0] * r, m[1] - u[1] * r], [-u[0], -u[1]]); tag(t[0], t[1], (c.half ? 'R' : 'Ø') + val, true, { c, m: e.c }); return; }
      if (c.t === 'alen') { if (!isArc(ents, c.a)) return; const g = Aref(c.a), m = toS(...g.m), o = toS(...g.c), l = Math.hypot(m[0] - o[0], m[1] - o[1]) || 1; tag(m[0] + (m[0] - o[0]) / l * 20, m[1] + (m[1] - o[1]) / l * 20, '⌒ ' + val, true); return; }
      if (c.t === 'rad') { if (!isArc(ents, c.a)) return; const g = Aref(c.a), a = toS(...g.c), b = toS(...g.m); strokes(c); line(a, b); const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; arrow(b, [(b[0] - a[0]) / l, (b[1] - a[1]) / l]); tag(a[0] + (b[0] - a[0]) * 0.6, a[1] + (b[1] - a[1]) * 0.6, 'R' + val, true); return; }
      if (c.t === 'dist' || c.t === 'dx' || c.t === 'dy') { dimLine(c, Pw(c.a), Pw(c.b), c.t === 'dx' ? [1, 0] : c.t === 'dy' ? [0, 1] : null, val); return; }
      if (c.t === 'pl') { const p = Pw(c.a), [m, n] = Lref(c.b), l2 = (n[0] - m[0]) ** 2 + (n[1] - m[1]) ** 2 || 1, t = ((p[0] - m[0]) * (n[0] - m[0]) + (p[1] - m[1]) * (n[1] - m[1])) / l2, f = [m[0] + t * (n[0] - m[0]), m[1] + t * (n[1] - m[1])], L = Math.sqrt(l2), u = [-(n[1] - m[1]) / L, (n[0] - m[0]) / L]; dimLine(c, c.dbl ? [2 * f[0] - p[0], 2 * f[1] - p[1]] : f, p, u, val); return; }
      if (c.t === 'ang3' || c.q) {
        const { C, u, w } = arms(c); if (!C) { const [x, y] = segMid(c.b, 18); tag(x, y, val + '°', true); return; } const S0 = toS(...C), sz = nowOf(c), g = -(c.g || 1), A0 = Math.atan2(-u[1], u[0]), d = g * sz * Math.PI / 180;
        const span = (r, v) => { if (r.k === 'ax') return [0, 0]; const e = c.t === 'ang3' ? [[...C], Pw(r)] : Lref(r), k = e.slice(0, 2).map(p => ((p[0] - C[0]) * v[0] + (p[1] - C[1]) * v[1]) * V.s); return [Math.min(...k), Math.max(...k)]; }, sa = span(c.b && c.t === 'ang3' ? c.b : c.a, u), sb = span(c.t === 'ang3' ? c.m : c.b, w), far = [sa, sb].map(q => q[1] > 0 ? q[1] : 90).concat(90);
        const R = c.o ? Math.max(18, Math.hypot(...c.o) * V.s) : Math.max(34, Math.min(90, Math.max(Math.min(...far) * 0.6, sa[0] > 0 ? sa[0] + 14 : 0, sb[0] > 0 ? sb[0] + 14 : 0))), arm = (v, q) => { const p = k => [S0[0] + v[0] * k, S0[1] - v[1] * k]; if (R > q[1] + 1) line(p(Math.max(q[1], 0) + 4), p(R + 6)); else if (R < q[0] - 1) line(p(q[0] - 4), p(R - 6)); };
        strokes(c); ctx.globalAlpha = 0.55; arm(u, sa); arm(w, sb); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(S0[0], S0[1], R, A0, A0 + d, d < 0); ctx.stroke(); const s = Math.sign(d) || 1, at = th => [S0[0] + Math.cos(th) * R, S0[1] + Math.sin(th) * R]; if (Math.abs(d) * R > 24) { arrow(at(A0), [Math.sin(A0) * s, -Math.cos(A0) * s]); arrow(at(A0 + d), [-Math.sin(A0 + d) * s, Math.cos(A0 + d) * s]); } const M = at(A0 + d / 2); tag(M[0], M[1], val + '°', true, { c, m: C, ang: true }); return;
      }
      if (c.t === 'ang2') {
        const [p, q] = Lref(c.a), [m, n] = Lref(c.b), a = [q[0] - p[0], q[1] - p[1]], b = [n[0] - m[0], n[1] - m[1]], X = a[0] * b[1] - a[1] * b[0]; if (Math.abs(X) < 1e-9) { const [x, y] = segMid(c.b, 18); tag(x, y, val + '°', true); return; }
        const t = ((m[0] - p[0]) * b[1] - (m[1] - p[1]) * b[0]) / X, C = [p[0] + a[0] * t, p[1] + a[1] * t], S0 = toS(...C), to = (k, l, r) => { const q = r.k === 'ax' ? [C[0] + (r.i ? 0 : 1), C[1] + (r.i ? 1 : 0)] : [(k[0] + l[0]) / 2, (k[1] + l[1]) / 2], s = toS(...q); return [Math.atan2(s[1] - S0[1], s[0] - S0[0]), Math.hypot(s[0] - S0[0], s[1] - S0[1])]; };
        const A = to(p, q, c.a), B = to(m, n, c.b), wrap = v => Math.atan2(Math.sin(v), Math.cos(v)); let d = wrap(B[0] - A[0]); const want = nowOf(c) * Math.PI / 180; if (Math.abs(Math.abs(d) - want) > 0.02) { B[0] += Math.PI; d = wrap(B[0] - A[0]); } const R = c.o ? Math.max(18, Math.hypot(...c.o) * V.s) : Math.max(34, Math.min(90, Math.min(c.a.k === 'ax' ? 90 : A[1], c.b.k === 'ax' ? 90 : B[1])));
        strokes(c); ctx.beginPath(); ctx.arc(S0[0], S0[1], R, A[0], A[0] + d, d < 0); ctx.stroke(); const g = Math.sign(d) || 1, at = th => [S0[0] + Math.cos(th) * R, S0[1] + Math.sin(th) * R]; arrow(at(A[0]), [Math.sin(A[0]) * g, -Math.cos(A[0]) * g]); arrow(at(A[0] + d), [-Math.sin(A[0] + d) * g, Math.cos(A[0] + d) * g]); const M = at(A[0] + d / 2); tag(M[0], M[1], val + '°', true, { c, m: C }); return;
      }
      if (c.t === 'reg') { const P = ents[c.a.e].pts, [x, y] = toS(P.reduce((a, p) => a + p[0], 0) / P.length, P.reduce((a, p) => a + p[1], 0) / P.length); tag(x - 14, y + 14, D.sym, false); return; }
      if (c.t === 'cen') { const q = Pw(c.m), [x, y] = toS(q[0], q[1]); tag(x - 14, y + 14, D.sym, false); return; }
      let x, y; const lean = r => r.k === 'seg' || r.k === 'ax'; if (lean(c.a)) [x, y] = segMid(c.a, 16, 0.24); else if (c.a.k === 'circ') { const e = ents[c.a.e]; [x, y] = toS(e.c[0] - e.d / 2 * 0.71, e.c[1] + e.d / 2 * 0.71); x -= 10; y -= 10; } else { const p = Pw(c.a); [x, y] = toS(p[0], p[1]); x += 14; y += 14; }
      const key = Math.round(x / 8) + ',' + Math.round(y / 8); placed[key] = (placed[key] || 0) + 1; x += (placed[key] - 1) * 20;
      tag(x, y, D.sym, false);
      if (c.b && lean(c.b)) { const [x2, y2] = segMid(c.b, 16, 0.24); tag(x2, y2, D.sym, false); }
    });
    curC = -1;
    const ov = tool === 'dim' && over && !drag ? over : null;
    for (const p of ov ? [...picks, ov.h] : picks) {
      ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 3.5;
      if (p.k === 'ax') { ctx.beginPath(); p.i ? (ctx.moveTo(ox, 0), ctx.lineTo(ox, H)) : (ctx.moveTo(0, oy), ctx.lineTo(W, oy)); ctx.stroke(); }
      else if (p.k === 'seg' && valid(p, ents)) { ctx.beginPath(); segPts(ents[p.e], p.i).forEach((q, i) => { const A = toS(q[0], q[1]); i ? ctx.lineTo(...A) : ctx.moveTo(...A); }); ctx.stroke(); }
      else if (p.k === 'circ' && valid(p, ents)) { const e = ents[p.e]; const [x, y] = toS(e.c[0], e.c[1]); ctx.beginPath(); ctx.arc(x, y, e.d / 2 * V.s, 0, 7); ctx.stroke(); }
      else if (valid(p, ents)) { const q = Pw(p); const [x, y] = toS(q[0], q[1]); ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); }
    }
    { const used = hits.map(h => [h.x - (h.w || 20) / 2, h.y - 9, h.x + (h.w || 20) / 2, h.y + 9]); ctx.font = '11.5px "IBM Plex Mono",monospace'; ctx.fillStyle = css('--ink'); ctx.textAlign = 'center'; for (const [t, m, n] of soft) { const w = ctx.measureText(t).width / 2 + 3; for (const d of [12, -12]) { const x = m[0] + n[0] * d, y = m[1] + n[1] * d, r = [x - w, y - 8, x + w, y + 8]; if (used.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue; used.push(r); ctx.fillText(t, x, y + 4); break; } } ctx.textAlign = 'start'; }
    if (cons.length) { const t = !stat.ok ? 'Conflict' : stat.dof === 0 ? 'Fully defined' : `${stat.dof} DOF`; ctx.font = '600 12px "IBM Plex Sans",sans-serif'; const w = ctx.measureText(t).width + 16; ctx.fillStyle = !stat.ok ? '#d9534a' : stat.dof === 0 ? '#23804b' : '#8a5a00'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W - w - 8, 8, w, 22, 11) : ctx.rect(W - w - 8, 8, w, 22); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(t, W - w, 23); }
    // draft
    if (draft) {
      ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 2; ctx.beginPath();
      const pts = draft.t === 'cl' ? [draft.a, hover].filter(Boolean) : draft.t === 'line' ? (draft.sp ? (draft.pts.length > 1 && hover ? [...splineSample([...draft.pts, hover]), draft.pts[0]] : [...draft.pts, hover].filter(Boolean)) : draft.mid && hover ? [...flat(draft.pts, true), ...bulgeArc(draft.pts[draft.pts.length - 1], hover, bulgeThrough(draft.pts[draft.pts.length - 1], draft.mid, hover) || 1e-5).pts] : [...flat(draft.pts, true), hover].filter(Boolean)) : draft.t === 'shape' && hover ? [...flat(shapeOf(draft, hover)), shapeOf(draft, hover)[0]] : draft.t === 'rect' && hover ? [draft.a, [hover[0], draft.a[1]], hover, [draft.a[0], hover[1]], draft.a] : [];
      pts.forEach((p, i) => { const [x, y] = toS(p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
      if (draft.t === 'circle' && hover) { const [x, y] = toS(draft.c[0], draft.c[1]); ctx.beginPath(); ctx.arc(x, y, Math.hypot(hover[0] - draft.c[0], hover[1] - draft.c[1]) * V.s, 0, 7); ctx.stroke(); }
      for (const p of [...(draft.pts || []), ...(draft.mid ? [draft.mid] : [])]) { const [x, y] = toS(p[0], p[1]); ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); }
    }
    if (draft && hover && (fin || !finger)) { const u = v => show(Math.abs(v)), a = draft.a || draft.c || draft.p?.[0] || draft.pts?.[draft.pts.length - 1]; if (a) { const dx = hover[0] - a[0], dy = hover[1] - a[1], t = draft.t === 'rect' ? `${u(dx)} × ${u(dy)}` : draft.kind === 'crect' ? `${u(2 * dx)} × ${u(2 * dy)}` : draft.t === 'circle' ? 'Ø' + u(2 * Math.hypot(dx, dy)) : u(Math.hypot(dx, dy)); live = t; } } else live = null;
    if (live && finger) { ctx.font = '600 17px "IBM Plex Mono",monospace'; const w = ctx.measureText(live).width + 24; ctx.fillStyle = css('--acc'); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - w / 2, 10, w, 34, 8) : ctx.rect(W / 2 - w / 2, 10, w, 34); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(live, W / 2, 33); ctx.textAlign = 'left'; }
    if (hover && finger && (fin || draft)) { const [x, y] = toS(hover[0], hover[1]); ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x + 14, y); ctx.moveTo(x, y - 14); ctx.lineTo(x, y + 14); ctx.stroke(); }
    if (loupe && finger) { // what is under the finger, magnified beside it
      const R = 52, k = 2, d = devicePixelRatio || 1, [lx, ly] = loupe, cx = Math.max(R + 6, Math.min(W - R - 6, lx)), cy = ly - 105 > R ? ly - 105 : ly + 105; loupeC = loupeC || document.createElement('canvas'); loupeC.width = loupeC.height = 2 * R * d; const g = loupeC.getContext('2d'); g.fillStyle = css('--panel'); g.fillRect(0, 0, 2 * R * d, 2 * R * d); g.drawImage(cv, (lx - R / k) * d, (ly - R / k) * d, 2 * R / k * d, 2 * R / k * d, 0, 0, 2 * R * d, 2 * R * d);
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip(); ctx.drawImage(loupeC, cx - R, cy - R, 2 * R, 2 * R); ctx.restore(); ctx.strokeStyle = css('--acc'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    }
    if (hover && tool !== 'select' && !finger) { const [x, y] = toS(hover[0], hover[1]); ctx.fillStyle = css('--mute'); ctx.font = '11.5px "IBM Plex Mono",monospace'; ctx.fillText(`${show(hover[0])}, ${show(hover[1])}${hint ? '  ' + hint : ''}`, x + 10, y + 18); if (live) { ctx.font = '600 13px "IBM Plex Mono",monospace'; ctx.fillStyle = css('--acc'); ctx.fillText(live, x + 10, y + 34); } }
    drawPeek();
  }

  // ----- hit testing -----
  // Convert edges: copy an outline of the face underneath into this sketch
  const isCopy = l => ents.some(e => e.t === l.t && (l.t === 'circle' ? Math.hypot(e.c[0] - l.c[0], e.c[1] - l.c[1]) < 1e-3 && Math.abs(e.d - l.d) < 1e-3 : e.pts.length === l.pts.length && e.pts.every((p, i) => Math.hypot(p[0] - l.pts[i][0], p[1] - l.pts[i][1]) < 1e-3)));
  const loopAt = (px, py, r) => { let best = null, bd = r; for (const l of faceLoops) { const P = sketchLoops({ ents: [l] })[0] || []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], [x1, y1] = toS(p[0], p[1]), [x2, y2] = toS(q[0], q[1]), dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(px - x1 - t * dx, py - y1 - t * dy); if (d < bd) { bd = d; best = l; } }); } return best; };
  function convert(px, py) { const best = loopAt(px, py, near(18)); if (best) convertAll([best]); else toastS('Tap one of the grey outlines'); }
  function convertAll(L) { const N = L.filter(l => !isCopy(l)); if (!N.length) { toastS('Already in this sketch'); return; } push(); ents.push(...N.map(l => linkTo(l, faceLoops))); sel = N.length === 1 ? { e: ents.length - 1, k: N[0].t === 'circle' ? 'circ' : 'ent' } : null; solve(); refresh(); }
  function hit(px, py) {
    let best = null, bd = near(14);
    { const [ox, oy] = toS(0, 0); const d = Math.hypot(ox - px, oy - py); if (d < near(10)) { bd = d; best = { k: 'org' }; } }
    ents.forEach((e, ei) => {
      // a corner takes at most a third of a short side, and a centre half of a small circle, so the line or rim can still be tapped
      if (e.pts) { const S = e.pts.map(p => toS(p[0], p[1])), n = S.length, gap = (i, j) => Math.hypot(S[i][0] - S[j][0], S[i][1] - S[j][1]); S.forEach(([x, y], i) => { const d = Math.hypot(x - px, y - py), room = n < 2 ? 99 : Math.max(7, 0.33 * Math.min(gap(i, (i + 1) % n), gap(i, (i - 1 + n) % n))); if (d < bd && d < room) { bd = d; best = { e: ei, k: 'pt', i }; } }); }
      else { const [x, y] = toS(e.c[0], e.c[1]); const d = Math.hypot(x - px, y - py); if (d < bd && d < Math.max(7, e.d / 4 * V.s)) { bd = d; best = { e: ei, k: 'ctr' }; } }
    });
    if (tool === 'relate' || tool === 'dim') ents.forEach((e, ei) => { if (e.t === 'poly') e.pts.forEach((p, i) => { if (!isArc(ents, { k: 'seg', e: ei, i })) return; const [x, y] = toS(...Aref({ k: 'seg', e: ei, i }).c), d = Math.hypot(x - px, y - py); if (d < Math.min(bd, near(10))) { bd = d; best = { e: ei, k: 'actr', i }; } }); });
    if (best && best.k !== 'org') return best; const orgHit = best; bd = near(10);
    ents.forEach((e, ei) => {
      const nearest = (P, f) => { for (let j = 1; j < P.length; j++) { const [x1, y1] = toS(P[j - 1][0], P[j - 1][1]), [x2, y2] = toS(P[j][0], P[j][1]), dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(px - x1 - t * dx, py - y1 - t * dy); if (d < bd) { bd = d; best = f(); } } };
      if (sides(e)) e.pts.slice(0, sides(e)).forEach((p, i) => nearest(segPts(e, i), () => ({ e: ei, k: 'seg', i }))); else if (e.t === 'spline') { const P = splineSample(e.pts); nearest([...P, P[0]], () => ({ e: ei, k: 'ent' })); }
      else { const [x, y] = toS(e.c[0], e.c[1]); const d = Math.abs(Math.hypot(x - px, y - py) - e.d / 2 * V.s); if (d < bd) { bd = d; best = { e: ei, k: 'circ' }; } }
    });
    if (!orgHit && !best && (tool === 'relate' || tool === 'dim')) { const [ox, oy] = toS(0, 0); if (Math.abs(py - oy) < near(6)) return { k: 'ax', i: 0 }; if (Math.abs(px - ox) < near(6)) return { k: 'ax', i: 1 }; }
    return orgHit || best;
  }
  let hint = ''; // what the last point caught on
  function snapPt(px, py, exclude) {
    let [x, y] = toW(px, py); if (free) { hint = ''; const p = draft?.pts?.[0]; if (p && Math.hypot(...toS(p[0], p[1]).map((v, i) => v - [px, py][i])) < near(8)) return [p[0], p[1]]; return [revolve ? Math.max(0, sn(x)) : sn(x), sn(y)]; }
    let best = null, bd = near(10); // snap to existing vertices
    for (const p of refPts) { const [sx, sy] = toS(p[0], p[1]); const d = Math.hypot(sx - px, sy - py); if (d < bd) { bd = d; best = [p[0], p[1]]; } }
    ents.forEach((e, ei) => { if (e.pts) e.pts.forEach((p, i) => { if (exclude && exclude.e === ei && exclude.i === i) return; const [sx, sy] = toS(p[0], p[1]); const d = Math.hypot(sx - px, sy - py); if (d < bd) { bd = d; best = [p[0], p[1]]; } }); });
    for (const p of draft?.pts || []) { const [sx, sy] = toS(p[0], p[1]); const d = Math.hypot(sx - px, sy - py); if (d < bd) { bd = d; best = [p[0], p[1]]; } }
    ents.forEach((e, ei) => { if (e.t === 'circle' && !(exclude?.k === 'ctr' && exclude.e === ei)) { const [sx, sy] = toS(...e.c), d = Math.hypot(sx - px, sy - py); if (d < bd) { bd = d; best = [e.c[0], e.c[1]]; } } });
    hint = best ? 'corner' : ''; if (best) return best; { const [sx, sy] = toS(0, 0); if (Math.hypot(sx - px, sy - py) < near(8)) { hint = 'origin'; return [0, 0]; } }
    bd = near(8); ents.forEach((e, ei) => { for (let i = 0; i < sides(e); i++) { if (exclude && exclude.e === ei) continue; const r = { k: 'seg', e: ei, i }, m = isArc(ents, r) ? Aref(r).m : Lref(r)[0].slice(0, 2).map((v, j) => (v + Lref(r)[1][j]) / 2), [sx, sy] = toS(...m), d = Math.hypot(sx - px, sy - py); if (d < bd) { bd = d; best = [+m[0].toFixed(6), +m[1].toFixed(6)]; } } }); if (best) { hint = 'middle'; return best; }
    const gx = sn(x), gy = sn(y), [gsx, gsy] = toS(gx, gy); bd = near(6); if (!exclude) ents.forEach((e, ei) => { const put = q => { const [sx, sy] = toS(...q), d = Math.hypot(sx - px, sy - py); if (d < bd) { bd = d; best = q; } }; for (let i = 0; i < sides(e); i++) { const r = { k: 'seg', e: ei, i }; if (isArc(ents, r)) { const g = Aref(r), l = Math.hypot(x - g.c[0], y - g.c[1]) || 1, q = [g.c[0] + (x - g.c[0]) / l * g.r, g.c[1] + (y - g.c[1]) / l * g.r]; if (segPts(e, i).some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) < g.r * 0.2)) put(q); } else { const [a, b] = Lref(r), dx = b[0] - a[0], dy = b[1] - a[1], t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1); if (t > 0 && t < 1) { const g = Math.abs(dy) < 1e-9 ? [Math.max(Math.min(a[0], b[0]), Math.min(Math.max(a[0], b[0]), gx)), a[1]] : Math.abs(dx) < 1e-9 ? [a[0], Math.max(Math.min(a[1], b[1]), Math.min(Math.max(a[1], b[1]), gy))] : null, [qx, qy] = g ? toS(...g) : [1e9, 0]; put(g && Math.hypot(qx - px, qy - py) < near(6) ? g : [a[0] + t * dx, a[1] + t * dy]); } } } if (e.t === 'circle') { const l = Math.hypot(x - e.c[0], y - e.c[1]) || 1; put([e.c[0] + (x - e.c[0]) / l * e.d / 2, e.c[1] + (y - e.c[1]) / l * e.d / 2]); } });
    if (best && Math.hypot(gsx - px, gsy - py) > 2) { hint = 'edge'; return best.map(v => +v.toFixed(6)); } hint = '';
    x = sn(x); y = sn(y);
    const last = draft?.t === 'line' ? draft.pts[draft.pts.length - 1] : null; // horizontal/vertical inference
    if (draft?.t === 'cl') { if (Math.abs((y - draft.a[1]) * V.s) < 7) y = draft.a[1]; if (Math.abs((x - draft.a[0]) * V.s) < 7) x = draft.a[0]; }
    if (last) { const near4 = snap && !finger ? 4 : 7; /* the grid has already taken out the shake of the hand: one step up is meant */ if (Math.abs((y - last[1]) * V.s) < near4) y = last[1]; if (Math.abs((x - last[0]) * V.s) < near4) x = last[0]; }
    if (revolve) x = Math.max(0, x);
    return [x, y];
  }

  const closable = () => draft && draft.t === 'line' && (draft.pts.length >= 3 || (!draft.sp && draft.pts.length === 2 && draft.pts.some(p => p[3])));
  // relations a drawn shape gets by itself: level and upright lines stay so, and whatever was placed on the origin stays there
  function auto(e, org = true) {
    const en = ents[e], z = p => Math.abs(p[0]) < 1e-9 && Math.abs(p[1]) < 1e-9, add = c => { const k = cons.length; cons.push(c); const keep = JSON.stringify(ents); solve(); if (!stat.ok) { cons.length = k; ents = JSON.parse(keep); solve(); } };
    if (en.t === 'circle') { if (org && z(en.c)) add({ t: 'coin', a: { k: 'ctr', e }, b: { k: 'org' } }); else { const i = org ? en.c.findIndex(v => Math.abs(v) < 1e-9) : -1; if (i >= 0) add({ t: 'on', a: { k: 'ctr', e }, b: { k: 'ax', e: 0, i: i ? 0 : 1 } }); touch(e, add); } return; } if (en.t === 'cl') { const [p, q] = en.pts; if (Math.abs(p[1] - q[1]) < 1e-7) add({ t: 'h', a: { k: 'seg', e, i: 0 } }); else if (Math.abs(p[0] - q[0]) < 1e-7) add({ t: 'v', a: { k: 'seg', e, i: 0 } }); if (Math.abs(p[0] + q[0]) < 1e-9 && Math.abs(p[1] + q[1]) < 1e-9) add({ t: 'mid', a: { k: 'org' }, b: { k: 'seg', e, i: 0 } }); else { const i = en.pts.findIndex(z); if (i >= 0) add({ t: 'coin', a: { k: 'pt', e, i }, b: { k: 'org' } }); } touch(e, add); return; } if (en.t !== 'poly' || en.pts.length > 40) return;
    en.pts.forEach((p, i) => { const q = en.pts[(i + 1) % en.pts.length], dx = Math.abs(p[0] - q[0]), dy = Math.abs(p[1] - q[1]); if (Math.abs(p[3] || 0) > 1e-6) return; if (dy < 1e-7 && dx > 1e-6) add({ t: 'h', a: { k: 'seg', e, i } }); else if (dx < 1e-7 && dy > 1e-6) add({ t: 'v', a: { k: 'seg', e, i } }); });
    en.pts.forEach((p, i) => { const j = (i + 1) % en.pts.length, a = { k: 'seg', e, i }, b = { k: 'seg', e, i: j }, A = isArc(ents, a), B = isArc(ents, b); if (!A && !B) return; const q = en.pts[j], dir = (r, end) => { const [m, n] = Lref(r); if (!isArc(ents, r)) return Math.atan2(n[1] - m[1], n[0] - m[0]); const g = Aref(r), o = end ? n : m; return Math.atan2(o[1] - g.c[1], o[0] - g.c[0]) + Math.sign(g.sweep) * Math.PI / 2; }, d = dir(a, true) - dir(b, false); void q; if (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 0.07) add({ t: 'tan', a, b }); });
    touch(e, add);
    if (org) { const i = en.pts.findIndex(z); if (i >= 0) add({ t: 'coin', a: { k: 'pt', e, i }, b: { k: 'org' } }); }
  }
  // a new point placed exactly on something already drawn stays on it
  function touch(e, add) {
    const mine = ents[e].pts ? ents[e].pts.map((p, i) => [{ k: 'pt', e, i }, p]) : [[{ k: 'ctr', e }, ents[e].c]]; if (mine.length > 12) return; const at = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 2e-6;
    for (const [a, p] of mine) { let hit = null; ents.forEach((o, k) => { if (k === e || hit) return; if (o.pts) o.pts.forEach((q, i) => { if (at(p, q)) hit = { t: 'coin', a, b: { k: 'pt', e: k, i } }; }); else if (at(p, o.c)) hit = { t: 'coin', a, b: { k: 'ctr', e: k } }; });
      if (!hit) ents.forEach((o, k) => { if (k === e || hit) return; for (let i = 0; i < sides(o) && !hit; i++) { const b = { k: 'seg', e: k, i }; if (isArc(ents, b)) { const g = Aref(b); if (Math.abs(Math.hypot(p[0] - g.c[0], p[1] - g.c[1]) - g.r) < 2e-6 && segPts(o, i).some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < g.r * 0.1)) hit = { t: 'on', a, b }; continue; } const [m, n] = Lref(b); if (at(p, [(m[0] + n[0]) / 2, (m[1] + n[1]) / 2])) hit = { t: 'mid', a, b }; else if (toLine(a, b) < 2e-6 && (p[0] - m[0]) * (p[0] - n[0]) + (p[1] - m[1]) * (p[1] - n[1]) < 0) hit = { t: 'on', a, b }; } if (!hit && o.t === 'circle' && Math.abs(Math.hypot(p[0] - o.c[0], p[1] - o.c[1]) - o.d / 2) < 2e-6) hit = { t: 'on', a, b: { k: 'circ', e: k } }; }); if (hit) add(hit); }
  }
  function finishDraft() {
    if (closable()) { push(); ents.push(draft.sp ? { t: 'spline', pts: draft.pts.map(p => [p[0], p[1], 0]) } : { t: 'poly', pts: draft.pts.map(p => [p[0], p[1], 0, ...(p[3] ? [p[3]] : [])]) }); auto(ents.length - 1); sel = { e: ents.length - 1, k: 'ent' }; }
    draft = null;
  }
  // corners of a shape being placed: slot (two centres, then width), polygon (centre, corner), centre rectangle
  function shapeOf(d, h) {
    const r = v => Math.round(v * 1e4) / 1e4; if (d.kind === 'crect') { const x = Math.abs(h[0] - d.p[0][0]), y = Math.abs(h[1] - d.p[0][1]), [a, b] = d.p[0]; return [[a - x, b - y, 0], [a + x, b - y, 0], [a + x, b + y, 0], [a - x, b + y, 0]]; }
    if (d.kind === 'polygon') { const [a, b] = d.p[0], R = Math.hypot(h[0] - a, h[1] - b), t = Math.atan2(h[1] - b, h[0] - a); return Array.from({ length: polyN }, (_, i) => [r(a + R * Math.cos(t + i * 2 * Math.PI / polyN)), r(b + R * Math.sin(t + i * 2 * Math.PI / polyN)), 0]); }
    const [a, b] = [d.p[0], d.p[1] || h], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], w = d.p[1] ? Math.max(0.05, Math.abs((h[0] - a[0]) * u[1] - (h[1] - a[1]) * u[0])) : Math.max(0.5, 6 / V.s), nx = u[1] * w, ny = -u[0] * w; return [[r(a[0] + nx), r(a[1] + ny), 0], [r(b[0] + nx), r(b[1] + ny), 0, 1], [r(b[0] - nx), r(b[1] - ny), 0], [r(a[0] - nx), r(a[1] - ny), 0, 1]];
  }

  // ----- pointer -----
  // A finger draws by dragging (down = first point, lift = second) or by tapping each point. Two fingers move and zoom.
  // A mouse draws the same two ways. It pans with the middle or right button, or by dragging empty space with Select.
  const DRAW = new Set(['line', 'cline', 'arc', 'spline', 'rect', 'crect', 'circle', 'slot', 'polygon', 'gear']);
  const ptrs = new Map(); let drag = null, pinch = null, fin = null;
  let free = false; // Ctrl held: the point goes where the pointer is, on the grid, and catches on nothing
  const at = e => { free = (e.ctrlKey || e.metaKey) && DRAW.has(tool); const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const lay = on => modal.classList.toggle('drawing', on);
  const dropAll = () => { ptrs.clear(); pinch = null; drag = null; fin = null; loupe = null; hover = null; lay(false); };
  let multi = false;
  cv.onpointerdown = e => {
    multi = e.ctrlKey || e.metaKey || e.shiftKey;
    if (place && e.pointerType === 'mouse' && !e.button) { e.preventDefault(); putDown(); return; } if (place && e.pointerType !== 'mouse') place = null;
    if (e.isPrimary) dropAll(); // a touch the phone interrupted never sends its end, so start clean
    const [x, y] = at(e); finger = e.pointerType !== 'mouse'; let tg = !e.button && ptrs.size === 0 && ['select', 'dim', 'relate'].includes(tool) ? tagAt(x, y) : null;
    if (tg) { const h = hit(x, y), q = h?.k === 'pt' ? ents[h.e].pts[h.i] : h?.k === 'ctr' ? ents[h.e].c : null, d = q ? Math.hypot(...toS(q[0], q[1]).map((v, i) => v - [x, y][i])) : 99; if (d < (tg.dim ? 3 : finger ? 9 : 6)) tg = null; } // a corner under a relation sign can still be picked
    chain = null; if (mod) { if (tg && tg.i === mod.i) { e.preventDefault(); return; } const m = mod, as = m.inp && m.inp.value.trim() === String(m.was); closeMod(true); if (m.first && as && !tg) chain = m.c; } if (document.activeElement?.tagName === 'INPUT') document.activeElement.blur(); try { cv.setPointerCapture(e.pointerId); } catch (er) { } ptrs.set(e.pointerId, [x, y]);
    if (ptrs.size === 2) {
      if (fin?.began) { draft = fin.before; } if (drag?.kind === 'pt') hist.pop(); drag = null; fin = null; loupe = null; hover = null; lay(false);
      const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, s: V.s, ox: V.ox, oy: V.oy, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 }; draw(); return;
    }
    if (ptrs.size > 2) return; if (tg) { drag = { kind: tg.put ? 'dim' : 'pan', x, y, ox: V.ox, oy: V.oy, moved: false, tg }; return; } const h = hit(x, y);
    if (e.button) { drag = { kind: 'pan', x, y, ox: V.ox, oy: V.oy, moved: false, h: null, only: true }; return; }
    if (DRAW.has(tool)) { fin = { x, y, h, moved: false, began: false, before: draft && clone(draft) }; hover = snapPt(x, y); draw(); return; }
    if (tool === 'select' && !multi && h && (h.k === 'pt' || h.k === 'ctr')) { push(); drag = { kind: 'pt', h, moved: false, x, y }; sel = h; picks = [h]; refresh(); }
    else drag = { kind: 'pan', x, y, ox: V.ox, oy: V.oy, moved: false, h };
  };
  function dragDim(x, y) { let { c, u, n, a, mid, m } = drag.tg.put; const p = toW(x, y); if (['dx', 'dy', 'dist'].includes(c.t) && isPoint(c.a) && isPoint(c.b) && (c.ref || /^-?[\d.]+$/.test(String(c.v)))) { const A = Pref(c.a), B = Pref(c.b), g = 6 / V.s, inx = p[0] > Math.min(A[0], B[0]) - g && p[0] < Math.max(A[0], B[0]) + g, iny = p[1] > Math.min(A[1], B[1]) - g && p[1] < Math.max(A[1], B[1]) + g, w = Math.abs(A[0] - B[0]), h = Math.abs(A[1] - B[1]), t = inx && !iny && w > 1e-6 ? 'dx' : iny && !inx && h > 1e-6 ? 'dy' : inx && iny && w > 1e-6 && h > 1e-6 ? 'dist' : c.t; if (t !== c.t) { if (!drag.put) { drag.put = true; push(); } c.t = t; c.v = fmt(nowOf(c)); delete c.o; draw(); const z = hits.find(q => q.i === cons.indexOf(c)); if (z?.put) { drag.tg = z; ({ c, u, n, a, mid, m } = z.put); } } } if (!drag.put) { drag.put = true; push(); } if (drag.tg.put.ang) { if (c.t === 'ang2' && sizeOf(c) < 180) { const was = [...c.q], n = sector({ ...c }, p); if (Math.hypot(p[0] - m[0], p[1] - m[1]) * V.s > 14 && (n.q[0] !== was[0] || n.q[1] !== was[1])) { if (n.q[0] * n.q[1] !== was[0] * was[1]) c.v = c.ref ? fmt(sizeOf(n)) : less(180, c.v); c.q = n.q; c.g = n.g; } } c.o = [p[0] - m[0], p[1] - m[1]]; draw(); return; } c.o = m ? [p[0] - m[0], p[1] - m[1]] : [p[0] * n[0] + p[1] * n[1] - a[1], p[0] * u[0] + p[1] * u[1] - mid]; draw(); }
  // a new size between two things hangs on the mouse: where it goes decides across, up or straight, and the next click puts it down
  function carry(x, y) { const z = hits.find(q => q.i === cons.indexOf(place.c)); if (!z?.put) return; drag = { kind: 'dim', tg: z, moved: true, put: true }; try { dragDim(x, y); } finally { drag = null; } place.at = [x, y]; draw(); }
  function putDown() { const c = place.c; place = null; if (cons.includes(c)) openNew(c); refresh(); }
  cv.onpointerleave = () => { if (over) { over = null; draw(); } };
  cv.onpointermove = e => {
    const [x, y] = at(e); if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [x, y]); else if (e.pointerType !== 'mouse') return;
    if (pinch) { if (ptrs.size < 2) return; const [a, b] = [...ptrs.values()], k = Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d; V.s = Math.max(0.02 / mk, Math.min(4000 / mk, pinch.s * k)); const q = V.s / pinch.s; V.ox = (a[0] + b[0]) / 2 - (pinch.cx - pinch.ox) * q; V.oy = (a[1] + b[1]) / 2 - (pinch.cy - pinch.oy) * q; draw(); return; }
    if (fin) {
      if (!fin.moved && Math.hypot(x - fin.x, y - fin.y) < (finger ? 9 : 4)) return;
      if (!fin.moved) { fin.moved = true; if (finger) lay(true); if (!draft) { fin.began = true; tap(fin.x, fin.y, fin.h, true); } }
      hover = snapPt(x, y); if (finger) loupe = [x, y]; draw(); return;
    }
    if (place && !cons.includes(place.c)) place = null; if (place && !drag) { hover = null; over = null; carry(x, y); return; }
    hover = tool !== 'select' && !finger ? snapPt(x, y) : null;
    over = null; if (tool === 'dim' && !drag && e.pointerType === 'mouse' && !tagAt(x, y)) { let h = hit(x, y); if (h) over = { h, x, y }; }
    if (!drag) { draw(); return; }
    if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) > (finger ? 9 : 4)) { drag.moved = true; if (finger && drag.kind === 'pt') lay(true); }
    if (drag.kind === 'pt' && drag.moved) {
      const p = snapPt(x, y, drag.h.k === 'pt' ? drag.h : null); const en = ents[drag.h.e]; if (finger) loupe = [x, y];
      if (cons.length) solve({ ref: drag.h, x: p[0], y: p[1], w: 1 });
      else if (drag.h.k === 'pt') { en.pts[drag.h.i][0] = p[0]; en.pts[drag.h.i][1] = p[1]; } else en.c = [p[0], p[1]];
      draw(); if (!finger) inspector();
    } else if (drag.kind === 'dim' && drag.moved) { dragDim(x, y);
    } else if (drag.kind === 'pan' && drag.moved) { V.ox = drag.ox + x - drag.x; V.oy = drag.oy + y - drag.y; draw(); }
  };
  cv.onpointerup = e => {
    over = null;
    const [x, y] = at(e); if (!ptrs.delete(e.pointerId)) return; if (pinch) { if (!ptrs.size) pinch = null; drag = null; return; }
    if (fin) {
      const f = fin; fin = null; loupe = null; lay(false); hover = null;
      if (f.moved) tap(x, y, hit(x, y), true);
      else tap(f.x, f.y, f.h, true);
      if (draft) draw(); return;
    }
    const d = drag; drag = null; loupe = null; lay(false); if (!d) return;
    if (d.kind === 'pt') { if (!d.moved) hist.pop(); else if (cons.length) settle(); refresh(); return; }
    if (d.moved || d.only) return; if (d.tg) { openMod(d.tg.i); return; }
    tap(d.x, d.y, d.h);
  };
  cv.ontouchend = e => { if (e.cancelable) e.preventDefault(); }; cv.oncontextmenu = e => e.preventDefault(); cv.onpointercancel = e => { if (fin?.began) draft = fin.before; if (drag?.kind === 'pt') hist.pop(); dropAll(); refresh(); };
  cv.onwheel = e => { e.preventDefault(); const k = Math.exp(-e.deltaY * 0.0015); V.ox = e.offsetX - (e.offsetX - V.ox) * k; V.oy = e.offsetY - (e.offsetY - V.oy) * k; V.s *= k; draw(); };
  cv.ondblclick = () => { if (tool === 'line' || tool === 'spline') { finishDraft(); refresh(); } };

  // Trim: outlines are cut where they cross; tap the pieces you do not want until what is left closes
  let trim = null;
  const solid = () => ents.map(e => e.con || e.t === 'cl' ? { t: 'spline', pts: [] } : e); function startTrim() { const t = trimPieces(solid()); trim = t.used.length ? { E: t.pieces, used: t.used, cut: 0 } : null; if (!trim) toastS('Trim needs two outlines that cross each other'); }
  const pcs = e => e.k ? bulgeArc(e.a, e.b, e.k).pts : [e.a, e.b];
  function trimTap(px, py) {
    if (!trim) { startTrim(); refresh(); return; } let bi = -1, bd = near(16); trim.E.forEach((e, i) => { const P = pcs(e).map(p => toS(p[0], p[1])); for (let j = 1; j < P.length; j++) { const [x1, y1] = P[j - 1], dx = P[j][0] - x1, dy = P[j][1] - y1, t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(px - x1 - t * dx, py - y1 - t * dy); if (d < bd) { bd = d; bi = i; } } });
    if (bi < 0) return; const G = trimRuns(trim.E), E = trim.E.filter((e, i) => G[i] !== G[bi]); if (!E.length) { toastS('That would remove everything'); return; } (trim.hist ||= []).push(trim.E); trim.E = E; trim.cut++; const L = closeLoops(E); if (L) trimKeep(L); refresh();
  }
  // what closes once the loose ends are gone, if anything does
  const trimRest = () => { if (!trim?.cut) return null; const E = pruneLoose(trim.E), L = E.length ? closeLoops(E) : null; return L?.length ? L : null; };
  function trimKeep(L) { push(); const keep = ents.map((e, i) => i).filter(i => !trim.used.includes(i)), n0 = cons.length; cons = remapCons(cons, r => r.k === 'org' || r.k === 'ax' ? r : keep.includes(r.e) ? { ...r, e: keep.indexOf(r.e) } : null); ents = [...keep.map(i => ents[i]), ...L]; if (cons.length < n0) toastS('Relations on the trimmed outlines were removed'); trim = null; const t = trimPieces(solid()); if (t.used.length) trim = { E: t.pieces, used: t.used, cut: 0 }; solve(); }
  let chain = null; // a size just placed and left as it was: the next pick measures from it, instead of starting another
  function tap(px, py, h, quiet) {
    if (tool === 'trim') { trimTap(px, py); return; }
    if (tool === 'convert') { convert(px, py); return; }
    const p = snapPt(px, py);
    if (tool === 'select' && multi) { if (h) { if (!picks.length && sel) picks = [sel]; const k = picks.findIndex(q => JSON.stringify(q) === JSON.stringify(h)); k >= 0 ? picks.splice(k, 1) : picks.push(h); if (picks.length > 3) picks.shift(); } sel = null; refresh(); return; }
    if (tool === 'select') { sel = h && !['org', 'ax'].includes(h.k) ? h : null; picks = h ? [h] : []; refresh(); return; }
    if (!h && (tool === 'relate' || tool === 'dim') && faceLoops.length) { const l = loopAt(px, py, near(8)); if (l && !isCopy(l)) { push(); ents.push({ ...linkTo(l, faceLoops), con: true }); solve(); h = hit(px, py); toastS('That outline of the solid is now a construction line here. It follows the solid'); } }
    if (tool === 'relate') { if (!h) { picks = []; } else { const same = picks.findIndex(q => JSON.stringify(q) === JSON.stringify(h)); if (same >= 0) picks.splice(same, 1); else { picks.push(h); if (picks.length > 3) picks.shift(); } } sel = null; refresh(); return; }
    if (tool === 'dim') {
      if (chain && h && cons.includes(chain) && JSON.stringify(h) !== JSON.stringify(chain.a)) { const c = chain; cons.splice(cons.indexOf(c), 1); hist.pop(); solve(); picks = [c.t === 'dia' ? { k: 'ctr', e: c.a.e } : c.t === 'rad' ? { ...c.a, k: 'actr' } : c.a]; } chain = null;
      if (!h) { picks = []; refresh(); return; } if (h.k === 'circ' && picks.length) h = { k: 'ctr', e: h.e };
      const cur = (r) => { if (r.k === 'seg') { const e = ents[r.e], p = e.pts[r.i], q = e.pts[(r.i + 1) % e.pts.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); } return 0; };
      if (h.k === 'seg' && !picks.length && isArc(ents, h)) { addCons({ t: 'rad', a: h, v: fmt(Rref(h)) }, true); return; } if (h.k === 'ax') { if (picks.length && picks[0].k !== 'ax') { const a = picks[0]; picks = []; if (isPoint(a) && a.k !== 'org') addCons({ t: 'pl', a, b: h, v: fmt(toLine(a, h)) }, true); else if (a.k === 'seg' && !isArc(ents, a)) lineTo(a, h); else if (a.k === 'circ' || a.k === 'seg') addCons({ t: 'pl', a: { ...a, k: a.k === 'circ' ? 'ctr' : 'actr' }, b: h, v: fmt(toLine({ ...a, k: a.k === 'circ' ? 'ctr' : 'actr' }, h)) }, true); else refresh(); } else { picks = [h]; refresh(); } return; } if (picks.length && picks[0].k === 'ax' && isPoint(h) && h.k !== 'org') { const b = picks[0]; picks = []; addCons({ t: 'pl', a: h, b, v: fmt(toLine(h, b)) }, true); return; } if (picks.length && picks[0].k === 'ax' && h.k === 'seg' && !isArc(ents, h)) { const b = picks[0]; picks = []; lineTo(h, b); return; }
      if (h.k === 'seg' && !picks.length) { addCons({ t: 'len', a: h, v: fmt(cur(h)) }, true); return; }
      if (h.k === 'circ' && !picks.length) { addCons({ t: 'dia', a: h, v: fmt(ents[h.e].d) }, true); return; }
      if (isPoint(h)) {
        if (!picks.length) { picks = [h]; refresh(); return; }
        if (picks.length === 2 && picks.every(isPoint)) { const [a, b] = picks; if ([a, b].some(q => JSON.stringify(q) === JSON.stringify(h))) return; picks = []; const c = { t: 'ang3', a, b, m: h, g: 1 }; if (sizeOf(c) > 180) c.g = -1; c.v = fmt(sizeOf(c)); addCons(c, true); return; }
        const a = picks[0], P = Pref; if (a.k === 'seg') { picks = []; addCons({ t: 'pl', a: h, b: a, v: fmt(toLine(h, a)) }, true); return; } const pa = P(a), pb = P(h);
        const dx = Math.abs(pb[0] - pa[0]), dy = Math.abs(pb[1] - pa[1]); const t = dy < 1e-6 ? 'dx' : dx < 1e-6 ? 'dy' : dx >= dy ? 'dx' : 'dy';
        picks = []; addCons({ t, a, b: h, v: fmt(t === 'dx' ? dx : dy) }, true); return;
      }
      if (h.k === 'seg' && picks.length && picks[0].k === 'seg') { const A = picks[0]; if (A.e === h.e && A.i === h.i) { picks = []; addCons({ t: 'len', a: h, v: fmt(cur(h)) }, true, true); return; } picks = []; if (+between(A, h) < 0.01) { const a = { k: 'pt', e: A.e, i: A.i }; addCons({ t: 'pl', a, b: h, v: fmt(toLine(a, h)) }, true); } else addCons(newAng(A, h), true); return; }
      if (h.k === 'seg' && picks.length && picks[0].k !== 'circ') { const a = picks[0]; if (a.k === 'pt' && a.e === h.e && (a.i === h.i || a.i === (h.i + 1) % ents[h.e].pts.length)) { toastS('That corner is on this line'); return; } picks = []; addCons({ t: 'pl', a, b: h, v: fmt(toLine(a, h)) }, true); return; }
      return;
    }
    if (tool === 'fillet') { if (h && h.k === 'pt') { sel = h; const pt = ents[h.e].pts[h.i]; if (!(pt[2] > 0)) { push(); pt[2] = Math.max(snap || 1, 1); } refresh(); setTimeout(() => { const i = side.querySelector('[data-k=r]'); i && (i.focus(), i.select()); }, 30); } return; }
    if (tool === 'line' || tool === 'arc' || tool === 'spline') {
      if (!draft) { draft = { t: 'line', pts: [[p[0], p[1], 0]], sp: tool === 'spline' }; refresh(); return; }
      const P = draft.pts, a = P[P.length - 1], f = P[0], home = Math.hypot((p[0] - f[0]) * V.s, (p[1] - f[1]) * V.s) < near(12);
      if (tool === 'arc') { if (!draft.mid) { draft.mid = p; refresh(); return; } const b = bulgeThrough(a, draft.mid, home ? f : p); draft.mid = null; if (b) a[3] = +b.toFixed(8); if (home) { finishDraft(); refresh(); return; } P.push([p[0], p[1], 0]); refresh(); return; }
      if (home && closable()) finishDraft(); else if (Math.hypot(p[0] - a[0], p[1] - a[1]) > 1e-6) P.push([p[0], p[1], 0]);
      refresh(); return;
    }
    if (tool === 'gear') { let P; try { P = gearPts(gearV.m, gearV.z, gearV.a, gearV.b); } catch (e) { toastS(e.message); return; } push(); ents.push({ t: 'poly', pts: P.map(q => [+(q[0] + p[0]).toFixed(6), +(q[1] + p[1]).toFixed(6), 0, ...(q[3] ? [q[3]] : [])]), gear: { ...gearV } }); tool = 'select'; sel = { e: ents.length - 1, k: 'ent' }; toastS(`Gear with ${gearV.z} teeth, pitch Ø ${show(gearV.m * gearV.z)}, outside Ø ${show(gearV.m * (gearV.z + 2))}`); refresh(); return; }
    if (['crect', 'slot', 'polygon'].includes(tool)) {
      if (!draft) { draft = { t: 'shape', kind: tool, p: [p] }; draw(); return; }
      if (Math.hypot(p[0] - draft.p[0][0], p[1] - draft.p[0][1]) < 1e-6) return; if (tool === 'slot' && !draft.p[1]) { draft.p.push(p); draw(); return; }
      const pts = shapeOf(draft, p), draft0 = draft.p[0]; draft = null; if (tool === 'crect' && (pts[0][0] === pts[1][0] || pts[1][1] === pts[2][1])) { draw(); return; } const how = tool, mid = [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2]; push(); ents.push({ t: 'poly', pts }); if (how !== 'polygon') auto(ents.length - 1); else { // it stays regular, whatever is sized or dragged
        const n0 = cons.length, e = ents.length - 1, C = draft0, at = q => q && Math.hypot(q[0] - C[0], q[1] - C[1]) < 1e-6; let m = at([0, 0]) ? { k: 'org' } : null; ents.forEach((o, k) => { if (m || k === e) return; if (o.t === 'circle' && at(o.c)) m = { k: 'ctr', e: k }; (o.pts || []).forEach((q, i) => { if (!m && at(q)) m = { k: 'pt', e: k, i }; }); }); cons.push({ t: 'reg', a: { k: 'pt', e, i: 0 }, ...(m ? { m } : {}) });
        const i = pts.findIndex((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.abs(p[1] - q[1]) < 1e-3 || Math.abs(p[0] - q[0]) < 1e-3; }); if (i >= 0) cons.push({ t: Math.abs(pts[i][1] - pts[(i + 1) % pts.length][1]) < 1e-3 ? 'h' : 'v', a: { k: 'seg', e, i } }); solve(); if (!stat.ok) { cons.splice(n0); solve(); } }
      if (how === 'crect') { const e = ents.length - 1, at = q => q && Math.hypot(q[0] - mid[0], q[1] - mid[1]) < 1e-6; let m = at([0, 0]) ? { k: 'org' } : null; ents.forEach((o, k) => { if (m || k === e) return; if (o.t === 'circle' && at(o.c)) m = { k: 'ctr', e: k }; (o.pts || []).forEach((q, i) => { if (!m && at(q)) m = { k: 'pt', e: k, i }; }); }); if (m) { const k = cons.length, keep = JSON.stringify(ents); cons.push({ t: 'cen', a: { k: 'pt', e, i: 0 }, b: { k: 'pt', e, i: 2 }, m }); solve(); if (!stat.ok) { cons.length = k; ents = JSON.parse(keep); solve(); } }
        else for (const j of [0, 1]) if (Math.abs(mid[j]) < 1e-9) { cons.push({ t: 'sym', a: { k: 'pt', e, i: 1 }, b: { k: 'pt', e, i: j ? 2 : 0 }, m: { k: 'ax', e: 0, i: j ? 0 : 1 } }); solve(); if (!stat.ok) { cons.pop(); solve(); } } } sel = { e: ents.length - 1, k: 'ent' }; refresh(); return;
    }
    if (tool === 'rect') {
      if (!draft) { draft = { t: 'rect', a: p }; draw(); return; }
      const a = draft.a; draft = null; if (a[0] === p[0] || a[1] === p[1]) { draw(); return; }
      push(); ents.push({ t: 'poly', pts: [[a[0], a[1], 0], [p[0], a[1], 0], [p[0], p[1], 0], [a[0], p[1], 0]] }); auto(ents.length - 1); sel = { e: ents.length - 1, k: 'ent' }; refresh(); return;
    }
    if (tool === 'cline') { if (!draft) { draft = { t: 'cl', a: p }; draw(); return; } const a = draft.a; draft = null; if (Math.hypot(a[0] - p[0], a[1] - p[1]) < 1e-6) { draw(); return; } push(); ents.push({ t: 'cl', pts: [[a[0], a[1], 0], [p[0], p[1], 0]] }); auto(ents.length - 1); sel = { e: ents.length - 1, k: 'seg', i: 0 }; refresh(); return; }
    if (tool === 'circle') {
      if (!draft) { draft = { t: 'circle', c: p }; draw(); return; }
      const c = draft.c; draft = null; const d = 2 * Math.hypot(p[0] - c[0], p[1] - c[1]); if (d <= 0) { draw(); return; }
      push(); ents.push({ t: 'circle', c, d: +fmt(d) }); auto(ents.length - 1); sel = { e: ents.length - 1, k: 'circ' }; refresh();
    }
  }

  // after a drag: round off what the solver left over, as long as every relation still holds
  function settle() { const keep = JSON.stringify(ents), g = snap || 0.01, rd = v => { const q = Math.round(v / g) * g; return Math.abs(q - v) < 0.012 * (inch ? 0.04 : 1) * mk ? +q.toFixed(6) : v; }; for (const e of ents) { if (e.pts) for (const p of e.pts) { p[0] = rd(p[0]); p[1] = rd(p[1]); } else { e.c = e.c.map(rd); e.d = rd(e.d); } } const want = JSON.stringify(ents); solve(); if (!stat.ok) { ents = JSON.parse(keep); solve(); } return want; }
  const between = (a, b) => { const d = r => { const [p, q] = Lref(r); return [q[0] - p[0], q[1] - p[1]]; }, u = d(a), v = d(b); return fmt(Math.atan2(Math.abs(u[0] * v[1] - u[1] * v[0]), Math.abs(u[0] * v[0] + u[1] * v[1])) * 180 / Math.PI); }; // the acute angle, which is what the relation holds
  // an angle between two lines, or at a point between two others: where it sits, the way each arm runs, and how large it is from the first to the second
  const arms = c => { const d = r => { const [p, q] = Lref(r), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; }; if (c.t === 'ang3') { const C = Pref(c.a), n = r => { const p = Pref(r), l = Math.hypot(p[0] - C[0], p[1] - C[1]) || 1; return [(p[0] - C[0]) / l, (p[1] - C[1]) / l]; }; return { C, u: n(c.b), w: n(c.m) }; }
    const a = d(c.a), b = d(c.b), [p] = Lref(c.a), [m] = Lref(c.b), X = a[0] * b[1] - a[1] * b[0], q = c.q || [1, 1], t = Math.abs(X) < 1e-7 ? null : ((m[0] - p[0]) * b[1] - (m[1] - p[1]) * b[0]) / X; return { C: t == null ? null : [p[0] + a[0] * t, p[1] + a[1] * t], u: a.map(z => z * q[0]), w: b.map(z => z * q[1]), a, b }; };
  const turnOf = (u, w) => Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]) * 180 / Math.PI, sizeOf = c => { const { u, w } = arms(c), t = (((c.g || 1) * turnOf(u, w)) % 360 + 360) % 360; return t > 359.9995 ? 0 : t; };
  // which of the four angles: the one that holds the spot `to`, or without a spot the one the lines themselves enclose
  function sector(c, to) {
    const { C, a, b } = arms({ ...c, q: [1, 1] }); if (!C) { c.q = [1, 1]; c.g = 1; return c; } const sg = (r, d) => { if (r.k === 'ax') return 0; const [p, q] = Lref(r), x = ((p[0] + q[0]) / 2 - C[0]) * d[0] + ((p[1] + q[1]) / 2 - C[1]) * d[1]; return x < -1e-9 ? -1 : 1; };
    if (to) { const X = a[0] * b[1] - a[1] * b[0], x = to[0] - C[0], y = to[1] - C[1]; c.q = [(x * b[1] - y * b[0]) / X < 0 ? -1 : 1, (a[0] * y - a[1] * x) / X < 0 ? -1 : 1]; }
    else { c.q = [sg(c.a, a), sg(c.b, b)]; const near = c.q[0] || c.q[1] || 1, k = a[0] * b[0] + a[1] * b[1] < 0 ? -1 : 1; if (!c.q[0]) c.q[0] = near * k; if (!c.q[1]) c.q[1] = (c.q[0] || 1) * k; }
    const { u, w } = arms(c); c.g = turnOf(u, w) < 0 ? -1 : 1; return c;
  }
  const newAng = (a, b) => { const c = sector({ t: 'ang2', a, b }); c.v = fmt(sizeOf(c)); return c; };
  // the same angle told another way: b beside it on the straight line, r the long way round
  const less = (n, v) => /^-?[\d.]+$/.test(String(v).trim()) ? fmt(n - +v) : `${n}-(${v})`;
  const angWay = (c, k) => { if (k === 'r') { c.g = -(c.g || 1); c.v = less(360, c.v); } else { if (sizeOf(c) > 180) angWay(c, 'r'); c.q = [c.q[0], -c.q[1]]; c.g = -(c.g || 1); c.v = less(180, c.v); } };
  const toLine = (r, l) => { const p = Pref(r), [a, b] = Lref(l), x = b[0] - a[0], y = b[1] - a[1]; return Math.abs((p[0] - a[0]) * y - (p[1] - a[1]) * x) / (Math.hypot(x, y) || 1); };
  const across = c => c.t === 'pl' && (c.b.k === 'ax' || ents[c.b.e]?.t === 'cl' || ents[c.b.e]?.con), nowOf = c => { const d = (a, b) => { const p = Pref(a), q = Pref(b); return [Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])]; }; switch (c.t) { case 'len': { const [p, q] = Lref(c.a); return Math.hypot(q[0] - p[0], q[1] - p[1]); } case 'ang': { const [p, q] = Lref(c.a); return Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI; } case 'dia': return ents[c.a.e].d / (c.half ? 2 : 1); case 'rad': return Rref(c.a); case 'alen': { const [p, q] = Lref(c.a); return Math.abs(bulgeArc(p, q, p[3]).r * 4 * Math.atan(p[3])); } case 'dx': return d(c.a, c.b)[0]; case 'dy': return d(c.a, c.b)[1]; case 'dist': return Math.hypot(...d(c.a, c.b)); case 'pl': return toLine(c.a, c.b) * (c.dbl ? 2 : 1); case 'ang2': return c.q ? sizeOf(c) : +between(c.a, c.b); case 'ang3': return sizeOf(c); } return 0; };
  // from a straight side to a line or an axis: the distance when they run the same way, the angle when they do not
  function lineTo(a, b) { if (+between(a, b) < 0.01) { const p = { k: 'pt', e: a.e, i: a.i }; addCons({ t: 'pl', a: p, b, v: fmt(toLine(p, b)) }, true); } else addCons(newAng(a, b), true); }
  function addCons(c, focus, again) {
    if (revolve && c.t === 'pl' && !c.ref) { // in a turned sketch, a size measured to the axis is a diameter
      const lies = r => r.k === 'ax' ? r.i === 1 : Lref(r).every(p => Math.abs(p[0]) < 1e-7); if (c.a.k === 'pt' && !lies(c.b) && Math.abs(Pref(c.a)[0]) < 1e-7 && c.b.k === 'seg' && Math.abs(Lref(c.b)[0][0] - Lref(c.b)[1][0]) < 1e-7) { c.a = { k: 'pt', e: c.b.e, i: c.b.i }; c.b = { k: 'ax', e: 0, i: 1 }; } if (lies(c.b)) { c.b = { k: 'ax', e: 0, i: 1 }; c.dbl ??= true; c.v = fmt(nowOf(c)); } }
    const free = stat.dof; push(); if (c.t === 'fix') { const r = c.a; if (r.k === 'seg') { const [p, q] = Lref(r); Object.assign(c, { x: p[0], y: p[1], x2: q[0], y2: q[1], ...(p[3] ? { z: p[3] } : {}) }); } else { const p = Pref(r); c.x = p[0]; c.y = p[1]; if (r.k === 'circ') c.z = ents[r.e].d; } }
    cons.push(c); solve(); if (!stat.ok) { cons.pop(); solve(); if (CONS[c.t].dim && !cons.some(q => q.ref && q.t === c.t && JSON.stringify([q.a, q.b]) === JSON.stringify([c.a, c.b]))) { c.ref = true; c.v = fmt(nowOf(c)); cons.push(c); focus = false; solve(); toastS('The other sizes already set this one, so it is shown in brackets for reference'); } else toastS('That does not work with the relations already there, so it was not added'); } else if (CONS[c.t].dim && free != null && stat.dof === free) { if (c.t === 'len' && tool === 'dim' && !again) { cons.pop(); hist.pop(); solve(); picks = [c.a]; refresh(); toastS('Its length is set already. Tap another edge, corner or centre to measure to it, or this one again to note its length'); return; } c.ref = true; c.v = fmt(nowOf(c)); focus = false; toastS('The other sizes already set this one, so it is shown in brackets for reference'); solve(); }
    picks = []; refresh();
    if (focus && CONS[c.t].dim && cons[cons.length - 1] === c) { if (tool === 'dim' && !finger && c.b && !c.ref) { place = { c }; draw(); inspector(); return; } openNew(c); }
  }
  function openNew(c) {
    { openMod(cons.indexOf(c)); if (mod && !behind?.length && !behind?.shade && !refs.length && !faceLoops.length && cons.every(q => q === c || !CONS[q.t].dim && q.t !== 'fix') && !ents.some(e => e.link)) mod.fresh = true; if (mod && ['len', 'dia', 'rad'].includes(c.t)) mod.first = true; }
  }
  function toastS(m) { const t = document.getElementById('toast'); if (t) { t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); } }
  // the relations that make sense for what is picked, the likeliest first
  const third = () => { if (picks.length !== 3) return null; const L = picks.filter(p => isLine(ents, p)), m = L.length === 1 ? L[0] : L.find(p => p.k === 'ax') || L.find(p => ents[p.e]?.t === 'cl' || ents[p.e]?.con) || (L.length === 3 ? picks[2] : null), o = picks.filter(p => p !== m); return m && (o.every(isPoint) || o.every(p => isRound(ents, p)) || o.every(p => isLine(ents, p) && p.k !== 'ax')) ? { m, a: o[0], b: o[1] } : null; };
  function relOptions() {
    const li = r => isLine(ents, r), ro = r => isRound(ents, r); if (picks.length === 3) return third() ? ['sym'] : [];
    if (picks.length === 1) { const p = picks[0]; return p.k === 'ax' || p.k === 'org' ? [] : p.k === 'circ' ? ['dia', 'fix'] : ro(p) ? ['rad', 'fix'] : li(p) ? ['h', 'v', 'len', 'ang', 'fix'] : ['fix']; }
    if (picks.length !== 2) return []; let [a, b] = picks; if (JSON.stringify(a) === JSON.stringify(b)) return [];
    if (li(a) && li(b)) { if (a.k === 'ax' && b.k === 'ax') return []; const g = +between(a, b), o = ['par', 'perp', ...(a.k === 'ax' || b.k === 'ax' ? [] : ['eq']), 'col', g < 0.01 ? 'pl' : 'ang2'], q = b.k === 'ax' ? a : b, l = b.k === 'ax' ? b : a; const near = g < 12 && Math.max(...Lref(q).map(p => Math.abs((p[0] - Lref(l)[0][0]) * (Lref(l)[1][1] - Lref(l)[0][1]) - (p[1] - Lref(l)[0][1]) * (Lref(l)[1][0] - Lref(l)[0][0])) / Math.hypot(Lref(l)[1][0] - Lref(l)[0][0], Lref(l)[1][1] - Lref(l)[0][1]))) * V.s < 26; const f = near ? 'col' : g > 50 ? 'perp' : 'par'; return [f, ...o.filter(t => t !== f)]; }
    if (ro(a) && ro(b)) return ['conc', 'eq', 'tan', 'cor', 'dist']; if ((ro(a) && li(b)) || (ro(b) && li(a))) return ['tan']; if (isPoint(a) && isPoint(b)) return a.k === 'org' && b.k === 'org' ? [] : ['coin', 'hv', 'vv', 'dist', 'dx', 'dy', ...(a.k !== 'org' && b.k !== 'org' ? ['sy', 'sx'] : [])];
    if (isPoint(b)) [a, b] = [b, a]; if (isPoint(a) && li(b)) return b.k === 'ax' ? (a.k === 'org' ? [] : ['on', 'pl']) : ['on', 'mid', 'pl']; if (isPoint(a) && ro(b)) return ['on', 'conc']; return [];
  }
  function makeRel(t) {
    let [a, b] = picks, v, x = {}; const cen = r => r.k === 'circ' ? { k: 'ctr', e: r.e } : r.k === 'seg' && isArc(ents, r) ? { k: 'actr', e: r.e, i: r.i } : r, line = r => isLine(ents, r);
    if (t === 'sym') { const q = third(); [a, b] = [q.a, q.b]; x.m = q.m; if (line(a)) { const l = Lref(q.m), L = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), u = [(l[1][0] - l[0][0]) / L, (l[1][1] - l[0][1]) / L], mir = p => { const d = [p[0] - l[0][0], p[1] - l[0][1]], k = d[0] * u[0] + d[1] * u[1]; return [l[0][0] + 2 * k * u[0] - d[0], l[0][1] + 2 * k * u[1] - d[1]]; }, [p, q2] = Lref(a).map(mir), [m, n] = Lref(b), D = (g, h) => Math.hypot(g[0] - h[0], g[1] - h[1]); if (D(p, n) + D(q2, m) < D(p, m) + D(q2, n)) x.x2 = 1; } }
    if (t === 'tan') { if (isRound(ents, a) && isRound(ents, b)) { const p = Pref(a), q = Pref(b); if (Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.max(Rref(a), Rref(b))) x.in = true; } else if (isRound(ents, a)) [a, b] = [b, a]; }
    if (['mid', 'pl', 'on'].includes(t) && !isPoint(a)) { if (isPoint(b)) [a, b] = [b, a]; else if (line(b)) { if (a.k === 'ax') [a, b] = [b, a]; a = { k: 'pt', e: a.e, i: a.i }; } }
    if (t === 'conc' || t === 'dist') { a = cen(a); b = cen(b); } if (a.k === 'org' && b && !line(b) && !isRound(ents, b)) [a, b] = [b, a]; if (t === 'col' && a.k === 'ax') [a, b] = [b, a];
    const len = () => { const [p, q] = Lref(a); return [q[0] - p[0], q[1] - p[1]]; }, d2 = () => { const p = Pref(a), q = Pref(b); return [q[0] - p[0], q[1] - p[1]]; };
    if (t === 'len') v = fmt(Math.hypot(...len())); if (t === 'ang') v = fmt(Math.atan2(len()[1], len()[0]) * 180 / Math.PI); if (t === 'dia') v = fmt(ents[a.e].d); if (t === 'rad') v = fmt(Rref(a)); if (t === 'ang2') { const q = newAng(a, b); v = q.v; x = { q: q.q, g: q.g }; } if (t === 'pl') v = fmt(toLine(a, b)); if (t === 'dist') v = fmt(Math.hypot(...d2())); if (t === 'dx' || t === 'dy') v = fmt(Math.abs(d2()[t === 'dx' ? 0 : 1]));
    addCons({ t, a, b, v, ...x }, true);
  }
  const refName = r => r.k === 'org' ? 'origin' : r.k === 'ax' ? (r.i ? 'Y axis' : 'X axis') : r.k === 'actr' ? `arc centre ${r.e + 1}.${r.i + 1}` : isArc(ents, r) ? `arc ${r.e + 1}.${r.i + 1}` : ents[r.e]?.t === 'cl' && r.k === 'seg' ? `centre line ${r.e + 1}` : r.k === 'pt' ? `corner ${r.e + 1}.${r.i + 1}` : r.k === 'seg' ? `line ${r.e + 1}.${r.i + 1}` : r.k === 'ctr' ? `centre ${r.e + 1}` : `circle ${r.e + 1}`;
  function consList() {
    if (!cons.length) return '<p class="note">No relations yet. Use Dimension and Relations to fully define the sketch.</p>';
    return '<div style="max-height:260px;overflow:auto">' + cons.map((c, i) => c.auto || !valid(c.a, ents) || (c.b && !valid(c.b, ents)) ? '' : `<div class="f" style="grid-template-columns:minmax(0,1fr) ${CONS[c.t].dim ? '96px' : ''} 32px;margin:3px 0"><span style="font-size:13px">${CONS[c.t].label} <span class="note">${c.t === 'reg' ? 'outline ' + (c.a.e + 1) : c.t === 'cen' ? refName(c.m) : `${refName(c.a)}${c.b ? ' · ' + refName(c.b) : ''}${c.m ? ' about ' + refName(c.m) : ''}`}</span></span>${c.ref ? `<span class="note" style="margin:0;text-align:right">(${c.t.startsWith('ang') ? showA(nowOf(c)) : show(nowOf(c))})</span>` : CONS[c.t].dim ? `<input data-cv="${i}" value="${String(c.v).replace(/"/g, '&quot;')}" spellcheck="false" style="height:34px">` : ''}<button class="ib" data-cdel="${i}" aria-label="Delete relation">✕</button></div>`).join('') + '</div>';
  }
  function remapDelPt(e, i, n) { cons = remapCons(cons, r => { if (r.k === 'org' || r.e !== e) return r; if (r.k === 'pt') return r.i === i ? null : { ...r, i: r.i > i ? r.i - 1 : r.i }; if (r.k === 'seg' || r.k === 'actr') { if (r.i === i || r.i === (i - 1 + n) % n) return null; return { ...r, i: r.i > i ? r.i - 1 : r.i }; } return r; }); }
  function remapDelEnt(e) { cons = remapCons(cons, r => r.k === 'org' || r.k === 'ax' ? r : r.e === e ? null : { ...r, e: r.e > e ? r.e - 1 : r.e }); }
  function remapSplit(e, i) { cons = remapCons(cons, r => { if (r.k === 'org' || r.e !== e) return r; if (r.k === 'pt') return { ...r, i: r.i > i ? r.i + 1 : r.i }; if (r.k === 'seg' || r.k === 'actr') return r.i === i ? null : { ...r, i: r.i > i ? r.i + 1 : r.i }; return r; }); }

  const RI = { h: 'M4 12h16 M4 9v6 M20 9v6', v: 'M12 4v16 M9 4h6 M9 20h6', coin: 'M4 20L20 4 M12 9.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5', on: 'M4 20L20 4 M12 9.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5', mid: 'M4 17h16 M12 17l-4-8h8z', col: 'M3 21l7-7 M14 10l7-7', par: 'M5 20L13 4 M11 20l8-16', perp: 'M12 4v16 M4 20h16', tan: 'M3 20h18 M12 6a7 7 0 1 0 0 14a7 7 0 1 0 0-14', eq: 'M6 9h12 M6 15h12', conc: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16 M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6', cor: 'M4.500 15A8 8 0 0 1 12 4 M12 20a8 8 0 0 0 7.500-11 M12 11v2 M11 12h2', sym: 'M12 3v4 M12 10v4 M12 17v4 M8 8L4 12l4 4 M16 8l4 4-4 4', fix: 'M12 5a2 2 0 1 0 0 4a2 2 0 1 0 0-4 M12 9v11 M5 14c1 4 4 6 7 6s6-2 7-6', hv: 'M3 12h18 M7 9.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5 M17 9.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5', vv: 'M12 3v18 M12 4.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5 M12 14.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5', sy: 'M12 3v18 M8 8L4 12l4 4 M16 8l4 4-4 4', sx: 'M3 12h18 M8 8l4-4 4 4 M8 16l4 4 4-4', len: 'M4 6v12 M20 6v12 M4 12h16', dia: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16 M6 18L18 6', rad: 'M4 18A14 14 0 0 1 18 4 M18 18L8 8', ang: 'M4 19h16 M4 19L16 6 M10 19a8 8 0 0 0-2-5', ang2: 'M4 19h16 M4 19L16 6 M10 19a8 8 0 0 0-2-5', dist: 'M5 19L19 5 M3 17l4 4 M17 3l4 4', dx: 'M4 6v12 M20 6v12 M4 12h16', dy: 'M6 4h12 M6 20h12 M12 4v16', pl: 'M4 20h16 M12 5v15 M12 3.500a1.500 1.500 0 1 0 0 3a1.500 1.500 0 1 0 0-3' };
  const NAMES = { len: 'Length…', dia: 'Diameter…', rad: 'Radius…', ang: 'Angle…', ang2: 'Angle…', dist: 'Distance…', dx: 'Across…', dy: 'Up…', pl: 'Distance…', hv: 'Level', vv: 'In line above', sy: 'Mirror left/right', sx: 'Mirror up/down', on: 'Coincident' };
  const relTiles = () => { const o = relOptions(); return o.length ? `<div class="reltiles">${o.map(t => `<button data-rel="${t}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${RI[t]}"/></svg><span>${NAMES[t] || CONS[t].label}</span></button>`).join('')}</div>` : ''; };
  // ----- inspector -----
  const row = (label, k, v, extra = '') => `<div class="f"><label>${label}</label><input data-k="${k}" inputmode="decimal" value="${fmt(v)}" ${extra}></div>`;
  // an upright rectangle, whichever corner it was drawn from
  function rectOf(e) { if (e.t !== 'poly' || e.pts.length !== 4 || e.pts.some(p => p[3])) return null; const X = e.pts.map(p => p[0]), Y = e.pts.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), on = (v, a, b) => Math.abs(v - a) < 1e-6 || Math.abs(v - b) < 1e-6; return x1 - x0 > 1e-9 && y1 - y0 > 1e-9 && e.pts.every((p, i) => { const q = e.pts[(i + 1) % 4]; return on(p[0], x0, x1) && on(p[1], y0, y1) && (Math.abs(p[0] - q[0]) < 1e-6) !== (Math.abs(p[1] - q[1]) < 1e-6); }) ? { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 } : null; }
  function inspector() {
    let h = tool === 'trim' ? `<p class="note">${trim ? 'Tap each piece you do not want. When the rest closes into an outline, it is kept.' : 'Draw two outlines that cross, then use Trim.'}</p>${trimRest() ? '<button class="btn pri" id="skRest">Keep what closes, drop the loose ends</button>' : ''}` : tool === 'convert' ? '<p class="note">Tap a grey outline to copy it into this sketch. The copy follows the part when its size changes, and so does an offset of it. Moving or editing the copy ends the link.</p><button class="btn" id="skConvAll">Copy every outline</button>' : tool === 'gear' ? `<div class="gt">${[['m', 'Module'], ['z', 'Teeth'], ['a', 'Pressure angle °'], ['b', 'Backlash']].map(([k, l]) => `<label class="note">${l}<input data-gv="${k}" inputmode="decimal" value="${gearV[k]}"></label>`).join('')}</div><p class="note">Pitch Ø ${show(gearV.m * gearV.z)}, outside Ø ${show(gearV.m * (gearV.z + 2))}. Tap where its middle goes. Two gears mesh only with the same module.</p>`: tool === 'polygon' ? `<div class="f"><label>Sides</label><input data-pn inputmode="numeric" value="${polyN}"></div><p class="note">Tap the centre, then a corner.</p>` : tool === 'slot' ? '<p class="note">Tap one end’s centre, the other end’s centre, then the width.</p>' : tool === 'crect' ? '<p class="note">Tap the centre, then a corner.</p>' : tool === 'arc' && !draft ? '<p class="note">Tap the start, a point the arc passes through, then the end. Keep adding lines or arcs until the outline closes.</p>' : '';
    if (draft && draft.t === 'line') h += `<p class="note">Drawing a line: ${draft.pts.length} point${draft.pts.length === 1 ? '' : 's'}. ${tool === 'arc' ? 'Tap a point the arc passes through, then its end.' : 'Tap the first point to close.'}${draft.sp ? '' : ' Switch between Line and Arc as you go.'}</p><button class="btn pri" id="skFinish" ${closable() ? '' : 'disabled'}>Close outline</button>`;
    else if (!sel && phone()) h += `<p class="note">${DRAW.has(tool) ? (['line', 'arc', 'spline'].includes(tool) ? 'Drag to draw a line, or tap each point.' : tool === 'slot' ? '' : 'Drag to draw. ') : tool === 'select' ? 'Tap a line, corner or circle to change it. Drag a corner to move it. ' : ''}${ents.length ? 'An outline inside another becomes a hole. ' : ''}Two fingers move and zoom.</p>`;
    else if (!sel) h += `<p class="note">${ents.length} outline${ents.length === 1 ? '' : 's'}. Outlines inside another outline become holes. Pick a tool above, or tap a corner, line or circle to edit it.</p>`;
    else {
      const e = ents[sel.e];
      const R = rectOf(e); if (R && sel.k !== 'pt') h += `<h2 style="font-size:13px">Rectangle</h2>` + row('Width', 'rw', R.w) + row('Height', 'rh', R.h);
      if (sides(e) && sel.k === 'pt') { const p = e.pts[sel.i]; h += `<h2 style="font-size:13px">${e.t === 'cl' ? 'End' : 'Corner'} ${sel.i + 1}</h2>` + row('X', 'x', p[0]) + row('Y', 'y', p[1]) + (e.t === 'cl' ? '' : row('Fillet R', 'r', p[2] || 0)); }
      else if (sides(e) && sel.k === 'seg') {
        const p = e.pts[sel.i], q = e.pts[(sel.i + 1) % e.pts.length]; const L = Math.hypot(q[0] - p[0], q[1] - p[1]); const A = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
        h += `<h2 style="font-size:13px">${e.t === 'cl' ? 'Centre line' : `Line ${sel.i + 1} → ${(sel.i + 1) % e.pts.length + 1}`}</h2>` + row('Length', 'len', L, 'data-focus') + row('Angle °', 'ang', A) + (e.t === 'cl' ? '' : row('Bend into arc °', 'swp', Math.atan(p[3] || 0) * 720 / Math.PI)) + (p[3] ? `<p class="note">Arc radius ${fmt(bulgeArc(p, q, p[3]).r)}. 0° makes it straight.</p>` : '') +
          `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0"><button class="btn" data-act="hz">Horizontal</button><button class="btn" data-act="vt">Vertical</button>${e.t === 'cl' ? '' : '<button class="btn" data-act="split">Split</button>'}</div><p class="note">Changing length or angle moves the end corner.</p>`;
      } else if (e.t === 'circle') h += `<h2 style="font-size:13px">Circle</h2>` + row('Centre X', 'cx', e.c[0]) + row('Centre Y', 'cy', e.c[1]) + row('Diameter', 'd', e.d, 'data-focus');
      else if (!R) h += `<p class="note">Outline selected.</p>`;
      if (isLinked(e)) h += '<p class="note" style="color:var(--ok)">Linked to the part: this outline follows when its size changes.</p><button class="btn" data-act="unlink">Break link</button>';
      h += `<label class="concheck"><input type="checkbox" data-con ${e.con || e.t === 'cl' ? 'checked' : ''} ${e.t === 'cl' ? 'disabled' : ''}> Construction only: a guide, not part of the shape</label>`; if (e.t !== 'cl') h += `<div class="grp">Whole outline</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0"><button class="btn" data-act="mirx">Mirror copy left–right</button><button class="btn" data-act="miry">Mirror copy up–down</button><button class="btn" data-act="copy">Copy</button></div>` + (e.t === 'spline' ? '' : row('Offset copy by', 'off', 0)) + row('Rotate by °', 'rot', 0) + `<div class="f"><label>Copies around origin</label><input data-k="circ" inputmode="numeric" value="" placeholder="e.g. 6"></div>`;
      h += `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${sel.k === 'pt' && e.t !== 'cl' ? '<button class="btn" data-act="delpt">Delete corner</button>' : ''}<button class="btn" data-act="delent">${e.t === 'cl' ? 'Delete centre line' : 'Delete outline'}</button></div>`;
    }
    const st = !cons.length ? '' : !stat.ok ? '<div class="errbox">Relations conflict. Delete the last one you added.</div>' : stat.dof === 0 ? '<div class="verdict good" style="margin:8px 0">Fully defined</div>' : `<div class="verdict mid" style="margin:8px 0">Under-defined: ${stat.dof} degree${stat.dof === 1 ? '' : 's'} of freedom</div>`;
    const pickN = picks.length, near2 = picks.map(refName).join(' and ');
    if (tool === 'relate' || (tool === 'select' && pickN > 1)) h = `<p class="relsay">${!pickN ? 'Tap a line, corner, circle or axis.' : pickN === 1 ? `<b>${near2}</b>. Choose below, or tap a second thing.` : `<b>${near2}</b>${relOptions().length ? '' : '. Nothing fits these together. Tap one again to drop it.'}${pickN === 2 && picks.every(p => isPoint(p) || isRound(ents, p) || isLine(ents, p)) && relOptions().length ? ' For Symmetric, tap a centre line too.' : ''}`}</p>` + relTiles() + (tool === 'relate' ? '' : h);
    else if (place) h = `<p class="note">Move the mouse to choose where it goes${['dx', 'dy', 'dist'].includes(place.c.t) ? ', and whether it reads across, up or straight' : ''}. Click to put it down, or just type the size. Esc drops it.</p>` + h;
    else if (tool === 'dim' && pickN) h = `<p class="note">Tap a second thing to measure from ${refName(picks[0])}.</p>` + h; else if (tool === 'cline') h = '<p class="note">A centre line guides the sketch and is never cut or extruded. Use it for symmetry and spacing.</p>' + h;
    h += st + `<div class="grp skrel">Relations and dimensions</div>` + consList() + `<p class="note" style="margin-top:10px">Dimension values accept variables, e.g. <span class="mono">L/2</span>. Snap: grid and existing corners.</p>`;
    side.innerHTML = h; const ca = $('#skConvAll'); if (ca) ca.onclick = () => convertAll(faceLoops);
    const rest = $('#skRest'); if (rest) rest.onclick = () => { const L = trimRest(); if (L) trimKeep(L); refresh(); }; const fin = $('#skFinish'); if (fin) fin.onclick = () => { finishDraft(); refresh(); };
  }
  const nudge = () => { sel = { e: ents.length - 1, k: ents[ents.length - 1].t === 'circle' ? 'circ' : 'ent' }; };
  const mapEnt = (e, f, flip) => e.pts ? { ...e, pts: e.pts.map(p => { const q = f(p); return [+q[0].toFixed(6), +q[1].toFixed(6), p[2] || 0, ...(p[3] ? [flip ? -p[3] : p[3]] : [])]; }) } : { ...e, c: f(e.c).map(v => +v.toFixed(6)) };
  const spin = (e, a) => { const c = Math.cos(a), s = Math.sin(a); return mapEnt(e, p => [c * p[0] - s * p[1], s * p[0] + c * p[1]]); };
  side.onchange = e => {
    if (e.target.dataset.con !== undefined && sel) { push(); const en = ents[sel.e]; if (e.target.checked) en.con = true; else delete en.con; refresh(); return; }
    if (e.target.dataset.gv) { const k = e.target.dataset.gv, v = parseFloat(String(e.target.value).replace(',', '.')); if (isFinite(v)) { const was = gearV[k]; gearV[k] = k === 'z' ? Math.round(v) : v; try { gearPts(gearV.m, gearV.z, gearV.a, gearV.b); } catch (x) { gearV[k] = was; toastS(x.message); } } refresh(); return; }
    if (e.target.dataset.pn !== undefined) { const v = Math.round(+e.target.value); if (v >= 3 && v <= 60) polyN = v; e.target.value = polyN; draw(); return; }
    if (sel && ['off', 'rot', 'circ'].includes(e.target.dataset.k)) { const k = e.target.dataset.k, v = evx(e.target.value), en = ents[sel.e]; if (!isFinite(v) || !v) return; if (k === 'off') { let o = offsetEnt(en, v); if (o && isLinked(en)) o = { ...o, link: { ...en.link, off: en.link.off + v, g: clone({ ...o, link: undefined }) } }; else if (o) delete o.link; if (!o) { toastS('This outline cannot be offset by that much'); return; } push(); ents.push(o); nudge(); } else if (k === 'rot') { push(); ents[sel.e] = spin(en, v * Math.PI / 180); cons = cons.filter(c => !(c.a.e === sel.e && ['h', 'v', 'ang', 'dx', 'dy', 'hv', 'vv', 'fix'].includes(c.t))); } else { const n = Math.round(v); if (n < 2 || n > 200) { toastS('Copies must be 2 to 200'); return; } push(); for (let i = 1; i < n; i++) ents.push(spin(en, i * 2 * Math.PI / n)); } solve(); refresh(); keepVisible(); return; }
    if (e.target.dataset.cv !== undefined) { const c = cons[+e.target.dataset.cv], v = e.target.value.trim(), x = evx(v), no = !isFinite(x) ? 'That value is not a number' : sizeNo(c, x); if (no) { toastS(no); refresh(); return; } push(); const old = c.v, was = clone(ents); resize(c, v, x); if (!stat.ok && !c.t.startsWith('ang')) { ents = clone(was); c.v = old; solve(); const y = nowOf(c); for (let k = 1; k <= 16; k++) { const z = k < 16 ? y + (x - y) * k / 16 : x; resize(c, k < 16 ? String(z) : v, z); if (!stat.ok) break; } } if (!stat.ok) { ents = was; c.v = old; solve(); hist.pop(); toastS('That value cannot be met with the other relations'); } refresh(); keepVisible(); return; }
    const k = e.target.dataset.k; if (!k || !sel) return; const v = evx(e.target.value); if (!isFinite(v)) return;
    push(); const en = ents[sel.e];
    const RC = (k === 'rw' || k === 'rh') && rectOf(en), raw = e.target.value.trim(); if (RC && !(v > 0) || en.t === 'circle' && k === 'd' && !(v > 0)) { hist.pop(); toastS('It has to be more than 0'); refresh(); return; }
    // a size typed for a whole rectangle or circle is a dimension from then on, the same as one placed with the tool
    const typed = (t, a, mine) => { const had = cons.find(c => !c.ref && mine(c)), was = clone(ents), old = had?.v, c = had || { t, a, v: raw }; if (!had) { const free = stat.dof; cons.push(c); solve(); if (!stat.ok || stat.dof === free) { cons.pop(); ents = clone(was); solve(); return false; } } if (had) resize(c, raw, v); if (!stat.ok) { ents = was; if (had) had.v = old; else cons.pop(); solve(); return false; } return true; };
    if (RC) { const j = k === 'rw' ? 0 : 1, a = j ? RC.y0 : RC.x0, b = j ? RC.y1 : RC.x1, mid = Math.abs(a + b) < 1e-6, was = clone(ents), side = en.pts.findIndex((p, i) => Math.abs(p[j] - en.pts[(i + 1) % 4][j]) > 1e-6); for (const p of en.pts) p[j] = +(mid ? (Math.abs(p[j] - a) < 1e-6 ? -v / 2 : v / 2) : Math.abs(p[j] - a) < 1e-6 ? a : a + v).toFixed(6); const E = sel.e; if (!typed('len', { k: 'seg', e: E, i: side }, c => c.t === 'len' && c.a.e === E && c.a.i % 2 === side % 2)) { ents = was; solve(); hist.pop(); toastS('Other sizes or relations set this one'); } refresh(); keepVisible(); return; }
    if (sel.k === 'pt') { const p = en.pts[sel.i]; if (k === 'x') p[0] = revolve ? Math.max(0, v) : v; if (k === 'y') p[1] = v; if (k === 'r') p[2] = Math.max(0, v); }
    else if (sel.k === 'seg') {
      const p = en.pts[sel.i], q = en.pts[(sel.i + 1) % en.pts.length]; let L = Math.hypot(q[0] - p[0], q[1] - p[1]), A = Math.atan2(q[1] - p[1], q[0] - p[0]);
      if (k === 'len' && v > 0) L = v; if (k === 'swp') { if (Math.abs(v) >= 359) { toastS('An arc can turn up to 359°'); refresh(); return; } p[3] = Math.tan(v * Math.PI / 720); if (Math.abs(p[3]) < 1e-6) p.length = 3; refresh(); keepVisible(); return; } if (k === 'ang') A = v * Math.PI / 180;
      q[0] = +fmt(p[0] + L * Math.cos(A)); q[1] = +fmt(p[1] + L * Math.sin(A)); if (revolve) q[0] = Math.max(0, q[0]);
    } else if (en.t === 'circle') { if (k === 'cx') en.c[0] = v; if (k === 'cy') en.c[1] = v; if (k === 'd') { const was = clone(ents), E = sel.e; en.d = v; if (!typed('dia', { k: 'circ', e: E }, c => ['dia', 'rad'].includes(c.t) && c.a.e === E)) { ents = was; solve(); hist.pop(); toastS('Other sizes or relations set this one'); } refresh(); keepVisible(); return; } }
    // a typed position is kept as typed; whatever is related to it moves along instead of meeting it half way
    const held = sel.k === 'pt' && (k === 'x' || k === 'y') ? { ref: { k: 'pt', e: sel.e, i: sel.i }, x: en.pts[sel.i][0], y: en.pts[sel.i][1], w: 1e4 } : en.t === 'circle' && (k === 'cx' || k === 'cy') ? { ref: { k: 'ctr', e: sel.e }, x: en.c[0], y: en.c[1], w: 1e4 } : null;
    solve(held); if (held) for (let t = 0; t < 4 && stat.ok; t++) { const en = ents[sel.e], q = sel.k === 'pt' ? en.pts[sel.i] : en.c; if (Math.abs(q[0] - held.x) + Math.abs(q[1] - held.y) < 1e-9) break; q[0] = held.x; q[1] = held.y; solve(held); } refresh();
  };
  side.onclick = e => {
    const rb = e.target.closest('[data-rel]'); if (rb) { makeRel(rb.dataset.rel); return; }
    const cd = e.target.closest('[data-cdel]'); if (cd) { push(); cons.splice(+cd.dataset.cdel, 1); solve(); refresh(); return; }
    const a = e.target.closest('[data-act]')?.dataset.act; if (!a || !sel) return; const en = ents[sel.e]; push();
    if (a === 'unlink') { delete en.link; } else if (a === 'delent') { remapDelEnt(sel.e); ents.splice(sel.e, 1); sel = null; }
    else if (a === 'delpt') { const n0 = en.pts.length; remapDelPt(sel.e, sel.i, n0); en.pts.splice(sel.i, 1); if (en.t === 'cl' || en.pts.length < (en.t === 'poly' && en.pts.some(p => p[3]) ? 2 : 3)) { remapDelEnt(sel.e); ents.splice(sel.e, 1); } sel = null; }
    else if (a === 'mirx' || a === 'miry' || a === 'copy') { ents.push(a === 'copy' ? mapEnt(clone(en), p => [p[0] + (snap || 1) * 5, p[1] + (snap || 1) * 5]) : mapEnt(clone(en), a === 'mirx' ? p => [-p[0], p[1]] : p => [p[0], -p[1]], true)); nudge(); }
    else if (a === 'hz' || a === 'vt') { hist.pop(); picks = [sel]; makeRel(a === 'hz' ? 'h' : 'v'); return; }
    else if (a === 'split') { remapSplit(sel.e, sel.i); const p = en.pts[sel.i], q = en.pts[(sel.i + 1) % en.pts.length]; if (p[3]) { const m = bulgeArc(p, q, p[3]).m, hb = Math.tan(Math.atan(p[3]) / 2); p[3] = hb; en.pts.splice(sel.i + 1, 0, [m[0], m[1], 0, hb]); } else en.pts.splice(sel.i + 1, 0, [+fmt((p[0] + q[0]) / 2), +fmt((p[1] + q[1]) / 2), 0]); sel = { e: sel.e, k: 'pt', i: sel.i + 1 }; }
    refresh();
  };
  function refresh() { draw(); inspector(); }
  function keepVisible() { const r = cv.getBoundingClientRect(); const out = sketchLoops({ ents, all: true }).flat().some(p => { const [x, y] = toS(p[0], p[1]); return x < 10 || y < 10 || x > r.width - 10 || y > r.height - 10; }); if (out) fit(); }
  // sketches from before: say which of the four angles is held
  for (const c of cons) if (c.t === 'ang2' && !c.q && valid(c.a, ents) && valid(c.b, ents)) { const v = evx(c.v); sector(c); if (Math.abs(sizeOf(c) - v) > Math.abs(180 - sizeOf(c) - v)) { c.q[1] = -c.q[1]; c.g = -c.g; } }
  solve();

  // ----- header controls -----
  { const V4 = sc([0.0625, 0.125, 0.5, 0], [0.5, 1, 5, 0]); [...$('#skSnap').children].forEach((b, i) => { b.dataset.s = V4[i]; b.textContent = V4[i] ? String(V4[i]) : 'Off'; }); }
  for (const b of $('#skSnap').children) { b.classList.toggle('on', +b.dataset.s === snap); b.onclick = () => { snap = +b.dataset.s; for (const c of $('#skSnap').children) c.classList.toggle('on', c === b); }; }
  $('#skFit').onclick = fit; $('#skUndo').onclick = () => setTool('undo'); const SN = sc([0.125, 0.25, 0.5, 1, 0, 0.0625], [1, 5, 0, 0.5]), showSnap = () => { $('#skGrid').textContent = snap ? 'Grid ' + snap : 'Grid off'; }; showSnap(); $('#skGrid').onclick = () => { snap = SN[(SN.indexOf(snap) + 1) % SN.length]; showSnap(); for (const b of $('#skSnap').children) b.classList.toggle('on', +b.dataset.s === snap); };
  $('#skMore').onclick = () => { modal.classList.toggle('more'); $('#skMore').textContent = modal.classList.contains('more') ? 'Less' : 'More'; };
  $('#skDel').onclick = () => { if (!sel) return; const b = side.querySelector('[data-act=delpt]') || side.querySelector('[data-act=delent]'); b && b.click(); };
  $('#skClear').onclick = () => { push(); ents = []; cons = []; sel = null; picks = []; draft = null; solve(); refresh(); };
  $('#skImg').onclick = () => $('#fImg').click();
  $('#fImg').onchange = e => { const f = e.target.files[0]; if (!f) return; const im = new Image(); im.onload = () => { img = im; $('#skImgSet').style.display = 'block'; draw(); }; im.src = URL.createObjectURL(f); e.target.value = ''; };
  $('#skImgU').textContent = `(${unit})`; $('#skImgW').oninput = e => { imgW = parseFloat(e.target.value) || 100; draw(); };
  $('#skImgO').oninput = e => { imgO = e.target.value / 100; draw(); };
  let sure = false; const first = now(), close = ok => {
    if (ok && draft && !closable()) { toastS(draft.t === 'line' ? 'This line does not make a closed outline yet. Add points, or press Undo to remove it' : 'Finish the shape first, or press Undo to remove it'); return; }
    if (!ok && now() !== first && !sure) { sure = true; const b = $('#skCancel'), t = b.textContent; b.textContent = 'Throw away?'; setTimeout(() => { sure = false; b.textContent = t; }, 3500); return; }
    closeMod(ok);
    finishDraft(); if (ok && trim?.cut) { const L = trimRest(); if (!L) { toastS('Finish trimming first: tap the pieces that are too many, or pick another tool to cancel'); return; } trimKeep(L); }
    clearInterval(draftT); removeEventListener('pagehide', keepDraft); modal.classList.remove('show'); window.removeEventListener('keydown', key); ro.disconnect(); vv?.removeEventListener('resize', kb); vv?.removeEventListener('scroll', kb); modal.style.height = modal.style.top = ''; modal.classList.remove('kb', 'more', 'drawing'); document.documentElement.classList.remove('sketching');
    for (const e of ents) if (e.link && !isLinked(e)) delete e.link; if (ok) onDone({ ...sk, draft: undefined, shape: 'sketch', ents, cons }); else onCancel && onCancel();
  };
  $('#skOk').onclick = () => close(true); $('#skCancel').onclick = () => close(false);
  const key = e => {
    if (e.target.tagName === 'INPUT') { if (e.key === 'Enter') e.target.blur(); return; }
    if (place) { if (e.key === 'Escape') { e.preventDefault(); undo(); return; } if (e.key === 'Enter' || /^[\d.]$/.test(e.key) && !e.ctrlKey && !e.metaKey) { if (e.key === 'Enter') e.preventDefault(); putDown(); return; } }
    if (e.key === 'Escape') { if (closable()) { finishDraft(); toastS('Outline closed. Undo opens it again'); refresh(); } else if (draft) { draft = null; refresh(); } else setTool('select'); }
    if (e.key === 'Enter' && !draft && !e.target.closest?.('button')) { e.preventDefault(); $('#skOk').click(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') $('#skDel').click();
    if ((e.ctrlKey || e.metaKey) && ['z', 'Z', 'y'].includes(e.key)) { e.preventDefault(); e.key === 'y' || e.shiftKey ? redo() : undo(); }
    if (!e.altKey && !e.ctrlKey && !e.metaKey) { const k = e.key.toLowerCase(), a = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (a) { e.preventDefault(); V.ox += a[0] * 40; V.oy += a[1] * 40; draw(); return; } if (k === 'z') { const f = e.shiftKey ? 1.25 : 0.8, x = cv.clientWidth / 2, y = cv.clientHeight / 2; V.ox = x - (x - V.ox) * f; V.oy = y - (y - V.oy) * f; V.s *= f; draw(); return; } if (k === 'f' && e.shiftKey) { fit(); return; } }
    const m = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && Object.keys(LET).find(k => LET[k] === e.key.toLowerCase()); if (m && TOOLS.some(t => t[0] === m)) setTool(m);
  };
  let lastDraft = now(); const keepDraft = () => { const j = now(); if (j === lastDraft) return; lastDraft = j; onDraft && onDraft({ ents, cons, ...(draft?.t === 'line' ? { draft: clone(draft) } : {}) }); }, draftT = setInterval(keepDraft, 1200); addEventListener('pagehide', keepDraft); // kept in case the page closes
  window.addEventListener('keydown', key); const ro = new ResizeObserver(resized); ro.observe(cv);
  // keep the size boxes above the phone's keyboard
  const vv = window.visualViewport, kb = () => { if (!phone()) return; const up = window.innerHeight - vv.height > 120; modal.classList.toggle('kb', up); modal.style.height = up ? vv.height + 'px' : ''; modal.style.top = up ? vv.offsetTop + 'px' : ''; }; vv?.addEventListener('resize', kb); vv?.addEventListener('scroll', kb); document.documentElement.classList.add('sketching');
  window.__sk = { toS, solve, refresh, get hits() { return hits; }, get ents() { return ents; }, get cons() { return cons; }, get stat() { return stat; }, get placing() { return !!place; }, get trim() { return trim; } };
  modal.classList.add('show'); setTool(draft ? draft.sp ? 'spline' : 'line' : ents.length ? 'select' : 'rect'); requestAnimationFrame(fit);
}
