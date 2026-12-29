import * as THREE from 'three';
import { Viewer, geoFromMesh, edgesFrom, linesFrom } from './viewer.js';
import { convertDoc, hasUnit, unitK, UNITS, SYSTEMS, partUnit, massIn, volIn, areaIn } from './units.js';
import { evalExpr, resolveVars, SCREWS } from './kernel.js';
import { KINDS, LENGTHS, kindOf, hasL, libName, libPart, pagesOf, STEEL, STEEL_MAT, NBR, NBR_MAT } from './lib.js';
import { dimsOf } from './dims3d.js';
import { DEFS, GROUPS, icon, SHAPE_OPTS, SKETCH_FIELDS, feat, newPart, partDoc, TEMPLATES, sampleProject, blankProject, MATERIALS, PRINTERS, uid, mustBeMore, cutRows } from './defs.js';
import { viseProject } from './vise.js';
import { cylinderProject } from './cylinder.js';
import { reducerProject } from './reducer.js';
import { MATLIB } from './standards.js';
import { holeSpec, threadOf, threadLabel, sizesOf, portNames, famOf } from './holes.js';
import { openSketch } from './sketch.js';
import { gearPts, polyFlat } from './curves.js';
import { desk, pullable } from './desk.js';
import { anchors, autoDims, dimShift, seeSpots, edgeData, composeSheet, sheetSVG, sheetDXF, cutThrough, sheetPNG, sheetCanvas, SHEETS, scaleLabel, findHoles, onSheet, offSheet } from './dwg.js';
import { sheetui, resolve, baseOf, rebase, nextLetter } from './sheet.js';
import { inspectui, lineOf } from './inspect.js';
import { splitui } from './split.js';
import { filmui } from './film.js';
import { tolHTML, tolSet, tolLine, limits } from './tol.js';
import { flatui } from './flat.js';
import { asmx } from './asmx.js';
import { itemsOf, anglesOf } from './mates.js';
import { flexing } from './flex.js';
import { bring } from './bring.js';
import { tidyProject, placedRef, planeOf } from './tidy.js';
import { hands } from './hands.js';
import { shaper } from './shape.js';
import { section } from './section.js';
import { printbox } from './printbox.js';
import { shelf } from './shelf.js';
import { fieldsOfPiece } from './flib.js';
import { find as findAnchor, read as readAnchor, wordy } from './anchor.js';
import { lint, inWords } from './lint.js';
import { takeApart } from './apart.js';
import { agent } from './agent.js';
import { fullcheck } from './fullcheck.js';
import { thickness } from './mesh.js';
import { mateui, MATES } from './mateui.js';
import { subs, at as moved, along as turned3, poseM, after, inv } from './subs.js';
import { tree, meets } from './collide.js';
import { measure } from './measure.js';
import { stress } from './stress.js';
import { dxf, zip, stl, obj, threeMF, readSTL, readDXF, saveFile, b64, pdfFromJpegs } from './io.js';

{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fx = (v, d = 1) => (isFinite(v) ? (+v).toFixed(d) : '—');
const UF = () => unitK(P.units), UL = () => P.units || 'mm', DU = () => partUnit(P.units), MU_ = () => P.massU || ({ in: 'lb', ft: 'lb', m: 'kg' })[P.units] || 'g', sysNow = () => Object.keys(SYSTEMS).find(k => SYSTEMS[k][0] === UL() && SYSTEMS[k][1] === MU_()) || 'Own';
// the note about units on a drawing says the unit that is in use
const unitNote = t => String(t || '').replace(/All dimensions in (mm|cm|m|inches|feet)\b/, 'All dimensions in ' + (({ in: 'inches', ft: 'feet' })[P.units] || UL()));
// a first value for a box: round in millimetres, round in inches, or the millimetres in another unit
const dv = (mm, inch, u = DU()) => u === 'in' ? inch : u && u !== 'mm' ? String(+(mm / unitK(u)).toPrecision(8)) : mm;
// how many decimals sizes are shown with. The model always keeps the exact value
const prec = () => ({ mm: 2, cm: 3, m: 5, in: 3, ft: 4, a: 2, z: false, ...P?.prec }), rnd = (v, d) => { if (!isFinite(v)) return '—'; const s = (+v).toFixed(d); return prec().z ? s.replace(/^-(0\.?0*)$/, '$1') : String(+s || 0); };
const nl = (v, u = P.units) => rnd(v, prec()[u || 'mm'] ?? 3), na = v => rnd(v, prec().a), isAng = q => /°|angle/i.test(q || '');
const L = mm => nl(mm / UF());
let sizeNow = () => {};
const narrow = () => matchMedia('(max-width:860px),(max-height:500px) and (pointer:coarse)').matches;
// people click with a mouse and tap with a finger
const words = t => typeof t === 'string' && document.documentElement.classList.contains('pc') && !matchMedia('(pointer:coarse)').matches ? t.replace(/\b([Tt])ap (?=(a|an|the|one|two|near|each|it|its|another|again|empty|inside|once|components|component|Show|to|on|your|Assembly|round|Parts)\b)/g, (m, c) => (c === 'T' ? 'Click ' : 'click ')) : t;
{ const fix = n => { const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); for (let t; (t = w.nextNode());) { if (!/[Tt]ap /.test(t.data)) continue; const v = words(t.data); if (v !== t.data) t.data = v; } }, ob = new MutationObserver(L => { for (const m of L) for (const n of m.addedNodes) if (n.nodeType === 1) fix(n); else if (n.nodeType === 3 && /[Tt]ap /.test(n.data)) { const v = words(n.data); if (v !== n.data) n.data = v; } }); for (const k of ['#props', '#mates', '#instProps', '#dwgSet', '#tapbar', '#tree', '#skPts', '#compList']) { const e = document.querySelector(k); if (e) ob.observe(e, { childList: true, subtree: true }); } }
const VERSION = '35'; // the same number as in sw.js
let toastT; const toast = m => { const t = $('#toast'); if (!m) { t.classList.remove('show'); return; } t.textContent = words(m); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200); };

// ---------------- state ----------------
let SEC = null; let P = null; let blobs = {}; let mode = 'part'; let sel = null; let asmSel = null, asmPart = null; let rollback = null; let showTool = true;
const tabFor = { part: 'tree', asm: 'comp', dwg: 'dset', bom: 'bset' };
let undoS = [], redoS = [], last = ''; let D = null, dimsOn = true; // D: the PC screen
const part = () => P.parts.find(p => p.id === P.active) || P.parts[0];
// ---- configurations: the live doc holds the active configuration; others are stored as variable values + suppressed ids
const cfgs = pt => pt.kind === 'mesh' ? ['Default'] : (pt.doc.configs || []).map(c => c.name).length ? pt.doc.configs.map(c => c.name) : ['Default'];
const activeCfg = pt => pt.kind === 'mesh' ? 'Default' : (pt.doc.configs?.[pt.doc.cfg || 0]?.name || 'Default');
function storeCfg(d) { if (!d.configs?.length) return; const c = d.configs[d.cfg || 0]; c.vars = Object.fromEntries(d.vars.map(v => [v.name, v.expr])); c.off = d.features.filter(f => f.off).map(f => f.id); }
// a part that starts from another part takes that part's steps along when it goes to the engine
function full(d, seen) { if (!d?.features?.some(f => f.type === 'part')) return d; seen ||= P.parts.filter(p => p.doc === d).map(p => p.id); return { ...d, features: d.features.map(f => { if (f.type !== 'part') return f; const [id, cfg] = String(f.p.src || '').split('|'), s = P.parts.find(p => p.id === id); return { ...f, p: { ...f.p, $doc: !s || s.kind === 'mesh' || seen.includes(id) ? null : full(docFor(s, cfg), [...seen, id]) } }; }) }; }
const fromParts = (pt, seen = new Set()) => { for (const f of pt?.doc?.features || []) if (f.type === 'part') { const id = String(f.p.src || '').split('|')[0]; if (id && !seen.has(id)) { seen.add(id); fromParts(P.parts.find(p => p.id === id), seen); } } return seen; }; // every part this one is made from
function docFor(pt, cfg) {
  if (pt.kind === 'mesh' || !cfg || cfg === activeCfg(pt) || !pt.doc.configs) return pt.doc;
  const c = pt.doc.configs.find(x => x.name === cfg); if (!c) return pt.doc;
  const d = JSON.parse(JSON.stringify(pt.doc)); const off = new Set(c.off || []);
  d.vars = d.vars.map(v => ({ ...v, expr: c.vars && v.name in c.vars ? c.vars[v.name] : v.expr })); d.features.forEach(f => { f.off = off.has(f.id); }); return d;
}
// material, colour and part number: the part's own, or the ones kept with a configuration
const prOf = p => ({ material: p.material, color: p.color, colSet: p.colSet, partNo: p.partNo }), propOf = (pt, cfg) => !pt.perCfg || !cfg || cfg === activeCfg(pt) ? pt : { ...pt, ...(pt.doc.configs?.find(c => c.name === cfg)?.pr || {}) };
const cfgLabel = (pt, cfg) => cfgs(pt).length > 1 ? `${pt.name} (${cfg || activeCfg(pt)})` : pt.name;
const NODOC = Object.freeze({ vars: Object.freeze([]), features: Object.freeze([]) }), doc = () => part().doc || NODOC; // an imported mesh has no steps of its own
// asked for a tool that needs steps, on a part that is only a mesh: say so, with the way on
function meshOnly() { const pt = part(); if (pt.kind !== 'mesh') return false; modal('This part is an imported mesh', `<p>${esc(pt.name)} has no steps or sizes to work on yet. Make it editable and it becomes the first step of the part, so you can cut, add and drill.</p><button class="btn pri" data-mk>Make editable</button> <button class="btn" data-close>Not now</button>`, (e, close) => { if (e.target.closest('[data-mk]')) { close(); if (mode !== 'part') setMode('part'); makeEditable(); } }); return true; }
const fOf = id => doc().features.find(f => f.id === id);

function snapshot() { return JSON.stringify(P); }
function commit() { typed = false; if (P) { for (const p of P.parts) if (p.doc?.configs?.length) { storeCfg(p.doc); if (p.perCfg) p.doc.configs[p.doc.cfg || 0].pr = prOf(p); } asmX.store(); } const s = snapshot(); if (s === last) return; if (last) undoS.push(last); if (undoS.length > 150) undoS.shift(); redoS = []; last = s; save(); updUndo(); if (mode === 'asm') sizeNow(); }
function restore(s) { const was = P?.active, fitWas = needFit, look = P && [P.asm, ...P.parts].map(o => [o === P.asm ? '' : o.id, o.sec, o.cuts]); P = JSON.parse(s); for (const [id, sec, cuts] of look || []) { const o = id ? P.parts.find(p => p.id === id) : P.asm; if (!o) continue; if (sec) o.sec = sec; else delete o.sec; if (cuts) o.cuts = cuts; else delete o.cuts; } SEC?.forget(); /* how it is cut open is a way of looking, not a step to undo */ last = look ? snapshot() : s; if (!fOf(sel)) sel = null; save(); updUndo(); renderAll(); if (P.active === was) needFit = fitWas; }
function undo() { if (!undoS.length) return; redoS.push(last); const s = undoS.pop(); if (ses && undoS.length < ses.undo) ses = null; pickFor = null; restore(s); }
// Editing a feature: every change shows on the model straight away. OK keeps it as one undo step; Cancel puts everything back, and a new feature goes away.
let ses = null;
function closeSes() { if (!ses) return; const s = ses; ses = null; if (undoS.length > s.undo + 1 && undoS[s.undo] === s.before) { undoS.length = s.undo + 1; updUndo(); } }
function syncSes() { const id = mode === 'part' && part().kind !== 'mesh' && fOf(sel) ? sel : null; if (ses && ses.id !== id) closeSes(); if (!ses && id) ses = { id, undo: undoS.length, before: last, fresh: false }; document.body.classList.toggle('editing', !!ses); }
function okEdit() { if (!ses) return; if (ses.fresh && (narrow() || doc()?.features.length < 2)) refit = true; if (document.activeElement?.closest?.('#props')) document.activeElement.blur(); commit(); pickFor = null; closeSes(); sel = null; tapbar(null); renderTree(); renderProps(); buildActive(); showTab('tree'); if (narrow()) setSheet('shut'); }
function cancelEdit() { if (!ses) return; const s = ses; ses = null; pickFor = null; tapbar(null); clearTimeout(buildT); const now = snapshot(); if (undoS.length >= s.undo) undoS.length = s.undo; if (now !== s.before) redoS = [now]; sel = null; activeTab.part = 'tree'; if (narrow()) sheet = 'shut'; const fit = needFit; restore(s.before); needFit = fit; if (now !== s.before) toast(s.fresh ? 'Cancelled. Redo brings it back' : 'Changes undone. Redo brings them back'); }
function redo() { if (!redoS.length) return; undoS.push(last); restore(redoS.pop()); }
function updUndo() { $('#bUndo').disabled = !undoS.length; $('#bRedo').disabled = !redoS.length; }
function serialize(withBlobs) {
  const o = JSON.parse(JSON.stringify(P));
  if (withBlobs) { o.blobs = {}; for (const k in blobs) if (usedBlob(k)) o.blobs[k] = (blobs[k] instanceof Uint8Array ? 'u8:' : '') + b64.enc(new Uint8Array(blobs[k].buffer, blobs[k].byteOffset, blobs[k].byteLength)); }
  return JSON.stringify(o);
}
function usedBlob(k) { return P.parts.some(p => p.id === k || p.doc?.features?.some(f => f.id === k)); }
let saveT, warnedQuota = false;
function save() {
  clearTimeout(saveT); saveT = setTimeout(async () => { saveT = 0;
    const keep = {}; for (const k in blobs) if (usedBlob(k)) keep[k] = blobs[k]; const json = serialize(false); let ok = false;
    try { await DB.set('project', { json, blobs: keep, t: Date.now() }); ok = true; } catch (e) { }
    try { localStorage.setItem('partstudio.project', json); localStorage.setItem('partstudio.time', String(Date.now())); if (!ok && Object.keys(keep).length) throw 0; } catch (e) { if (!ok && !warnedQuota) { warnedQuota = true; toast('This browser is not keeping your work. Use File → Save project.'); } }
    if (P && !(Date.now() - (kept[P.name] || 0) < 6e5)) keepVersion();
  }, 400);
}
// the page is being left: whatever still waits to be saved goes now
function flush() { if (!P || !saveT) return; clearTimeout(saveT); saveT = 0; try { localStorage.setItem('partstudio.project', serialize(false)); localStorage.setItem('partstudio.time', String(Date.now() + (Object.keys(blobs).some(usedBlob) ? 0 : 6000))); } catch (e) { } save(); }
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('storage', e => { if (e.key !== 'partstudio.project' || !e.newValue || flush.told) return; flush.told = 1; toast('Part Studio is open in another tab too. Work in one of them only: the last one to save wins'); });
// earlier versions: one every ten minutes of work, and one whenever another project is opened. The newest 20 stay
const kept = {}, worth = q => q.parts.some(p => p.kind === 'mesh' || p.doc?.features?.length);
async function keepVersion(q = P, b = blobs) {
  if (!q || !worth(q)) return; const json = JSON.stringify(q), t = Date.now(); kept[q.name] = t; const keep = {}; for (const k in b) if (q.parts.some(p => p.id === k || p.doc?.features?.some(f => f.id === k))) keep[k] = b[k];
  try { const L = (await DB.get('versions')) || [], was = L.find(v => v.name === q.name); if (was && was.n === json.length && (await DB.get('v' + was.t))?.json === json) return; await DB.set('v' + t, { json, blobs: keep }); L.unshift({ t, name: q.name, n: json.length, parts: q.parts.length, items: q.asm?.items?.length || 0 }); for (const v of L.splice(20)) await DB.del('v' + v.t); await DB.set('versions', L); } catch (e) { }
}
async function versions() {
  let L = []; try { L = (await DB.get('versions')) || []; } catch (e) { } const d = t => { const x = new Date(t), n = new Date(), y = new Date(n - 864e5), h = x.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); return (x.toDateString() === n.toDateString() ? 'Today' : x.toDateString() === y.toDateString() ? 'Yesterday' : x.toLocaleDateString([], { day: 'numeric', month: 'short' })) + ', ' + h; };
  modal('Earlier versions', `<p class="note" style="margin-top:0">Your work is saved on this device after every change. A version is also put aside every ten minutes, and whenever you open another project.</p>${L.length ? `<ul class="klist">${L.map(v => `<li><span><b>${esc(v.name)}</b><br><small>${d(v.t)} · ${v.parts} part${v.parts === 1 ? '' : 's'}${v.items ? `, ${v.items} in the assembly` : ''}</small></span><button class="btn" data-ver="${v.t}">Open</button></li>`).join('')}</ul>` : '<p class="note">Nothing yet.</p>'}<p class="note">These live in this browser only. For a copy that is safe from clearing the browser, use File, Save project.</p>`, async (e, close) => {
    const b = e.target.closest('[data-ver]'); if (!b) return; let v = null; try { v = await DB.get('v' + b.dataset.ver); } catch (x) { } if (!v) { toast('That version is not there any more'); return; } close(); const prev = last, q = JSON.parse(v.json); q.blobs = v.blobs; loadProject(q); undoS = [prev]; updUndo(); afterLoad(P.asm.items.length ? 'asm' : 'part'); toast('Opened. What you had before is in the same list');
  });
}
// Work is kept in IndexedDB (room for imported solids); localStorage holds a copy without them.
const DB = {
  open() { return this.p ||= new Promise((res, rej) => { const r = indexedDB.open('partstudio', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); setTimeout(() => rej(new Error('timeout')), 3000); }); },
  async tx(m, f) { const d = await this.open(); return new Promise((res, rej) => { const t = d.transaction('kv', m), r = f(t.objectStore('kv')); t.oncomplete = () => res(r.result); t.onerror = t.onabort = () => rej(t.error); }); },
  get(k) { return this.tx('readonly', s => s.get(k)); }, set(k, v) { return this.tx('readwrite', s => s.put(v, k)); }, del(k) { return this.tx('readwrite', s => s.delete(k)); }
};
const ENDWORD = { thru: 'all', through: 'all', 'through all': 'all', throughall: 'all', 'thru all': 'all', upto: 'to', midplane: 'mid' }; // other words for how far a cut goes
function loadProject(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  if (!o || !Array.isArray(o.parts) || !o.parts.length) throw new Error('This is not a Part Studio project');
  if (P && last) keepVersion(JSON.parse(last), blobs); /* what is open now goes to the earlier versions */
  blobs = {}; for (const k in o.blobs || {}) { const v = o.blobs[k]; if (typeof v !== 'string') { blobs[k] = v; continue; } if (v.startsWith('u8:')) { blobs[k] = b64.dec(v.slice(3)); continue; } const u = b64.dec(v); blobs[k] = new Float32Array(u.buffer); }
  delete o.blobs;
  o.asm = o.asm || { items: [] }; o.subs = Array.isArray(o.subs) ? o.subs : []; o.asm.mates = o.asm.mates || []; o.units = o.units || 'mm'; o.space = o.space || { bed: false, planes: false }; o.printer = o.printer || { name: 'Bambu Lab A1 mini', dims: [180, 180, 180] }; o.settings = { infill: 15, costKg: 25, currency: 'CAD', ...(o.settings || {}) }; o.settings.fits = o.settings.fits || {}; { const q = o.settings.fits.shared; o.settings.fits.shared = Array.isArray(q) ? q : q && typeof q === 'object' ? Object.entries(q).map(([name, v]) => ({ name, expr: String(v?.expr ?? v) })) : []; }
  o.dwg = { src: 'asm', sheet: 'ANSI-B', scale: 'auto', drawnBy: '', notes: 'General tolerances: ISO 2768-m\nAll dimensions in mm', views: { front: true, top: true, right: true, iso: true }, ...(o.dwg || {}) };
  { let n = 0; const good = L => { if (L === undefined) return undefined; const q = (Array.isArray(L) ? L : []).filter(s => s && Array.isArray(s.ids) && Array.isArray(s.d) && s.d.length === 3 && s.d.every(v => isFinite(+v))).map(s => ({ ...s, d: s.d.map(Number) })); if (!Array.isArray(L) || q.length < L.length) n++; return q.length ? q : undefined; }; for (const a of [o.asm, ...o.subs.map(s => s.asm || s), ...(o.asm.configs || [])]) if (a && 'ex' in a) { a.ex = good(a.ex); if (!a.ex) delete a.ex; }
    for (const p of o.parts) for (const f of p.doc?.features || []) for (const k of ['end', 'end2']) if (f.p && ENDWORD[String(f.p[k]).toLowerCase()]) f.p[k] = ENDWORD[String(f.p[k]).toLowerCase()];
    if (n) setTimeout(() => toast('Some steps of the exploded view could not be read, so they were left out. Each step is { ids: [components], d: [x, y, z] }'), 900); }
  { const T = tidyProject(o, uid, new Set(Object.keys(MATES))); if (T.say.length) { console.warn('Project:', T.say.join('. ')); setTimeout(() => toast(T.say.join('. ') + '.'), 1100); } }
  if (!o.parts.find(p => p.id === o.active)) o.active = o.parts[0].id;
  P = o; asmX.reset(); SEC?.forget(); undoS = []; redoS = []; last = snapshot(); sel = null; asmSel = null; rollback = null; cache = {}; geoCache = {}; updUndo();
}

// ---------------- kernel ----------------
const engine = lead => ({
  seq: 0, pending: new Map(), now: 0, // pending holds what waits as well as what runs; now is the one the engine is on
  // One thing at a time. What the open screen asked for goes before what an earlier screen left behind, and the open part goes before everything
  rank(p) { const k = p.msg.kind; return (p.scr === mode ? 10 : 0) + (p.msg.tag === 'active' ? 5 : k === 'build' ? p.msg.opts?.exact ? 0 : 3 : k === 'project' ? 2 : 4); },
  pump() {
    clearTimeout(this.stale); if (this.now && this.pending.has(this.now)) { const p = this.pending.get(this.now); if (lead && p.scr !== mode && [...this.pending.values()].some(q => q !== p && q.scr === mode)) this.stale = setTimeout(() => { if (this.pending.get(this.now) === p && p.scr !== mode) this.skip(); }, Math.max(0, 2500 - (performance.now() - p.t0))); return; }
    this.now = 0; let id = 0, best = -1; for (const [i, p] of this.pending) { const r = this.rank(p); if (r > best) { best = r; id = i; } } if (!id) return; const p = this.pending.get(id); this.now = id; p.t = p.t0 = performance.now(); this.w.postMessage({ ...p.msg, id });
  },
  // what runs belongs to a screen that was left, and something here is waiting for it: give it up
  skip() { const p = this.pending.get(this.now); if (!p) return; this.w.terminate(); this.pending.delete(this.now); this.now = 0; p.rej(new Error('cancelled')); this.spawn(); this.pump(); },
  spawn() {
    this.w = window.__PS_WORKER ? new Worker(URL.createObjectURL(new Blob([window.__PS_WORKER], { type: 'text/javascript' }))) : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.w.onmessage = e => { if (this.up) { this.up(); this.up = null; } const p = this.pending.get(e.data.id); if (!p) return; if (e.data.progress !== undefined) { p.t = performance.now(); if (e.data.progress?.step) p.step = e.data.progress.step; else this.told?.(e.data.progress); return; } this.pending.delete(e.data.id); if (e.data.fatal && e.data.trap) { this.restart(); if (!p.retried) { this.call(p.msg, true).then(p.res, p.rej); return; } p.rej(new Error('This step needs more memory than the browser allows. Suppress it or simplify the part')); return; }
      e.data.fatal ? p.rej(new Error(e.data.fatal)) : p.res(e.data);
      if (e.data.out?.heap > 6e8 && !this.pending.size) this.restart(); this.pump(); };
    this.w.onerror = e => { this.up?.(); this.up = null; e.preventDefault?.(); const m = 'Geometry engine failed to start' + (e.message ? ': ' + e.message : ''); for (const p of this.pending.values()) p.rej(new Error(m)); this.pending.clear(); this.now = 0; if (lead) setStatus(m, 'bad'); };
  },
  call(msg, retried) { if (!retried) { msg = { ...msg }; if (msg.doc) msg.doc = full(msg.doc); if (msg.items) msg.items = msg.items.map(i => i.doc ? { ...i, doc: full(i.doc) } : i); if (msg.picks) msg.picks = msg.picks.map(i => i?.doc ? { ...i, doc: full(i.doc) } : i); } if (msg.opts) msg.opts.fits = P.settings.fits; else msg.fits = P.settings.fits; return new Promise((res, rej) => { const id = ++this.seq; if (msg.tag === 'active') for (const [i, p] of this.pending) if (i !== this.now && p.msg.tag === 'active') { this.pending.delete(i); p.rej(new Error('cancelled')); } /* only the newest rebuild of the open part matters */ this.pending.set(id, { res, rej, t: performance.now(), msg, retried, scr: mode }); this.pump(); }); },
  restart() { this.w.terminate(); for (const p of this.pending.values()) p.rej(new Error('cancelled')); this.pending.clear(); this.now = 0; this.spawn(); }
}), K = engine(true);
K.spawn(); document.body.classList.add('booting'); { const up = () => document.body.classList.remove('booting'); setTimeout(up, 20000); K.up = up; }
// Many parts to build at once (an assembly just opened, a STEP file with a hundred parts): on a computer with cores to spare, helpers build them side by side. Phones keep to one, for their memory.
const crew = { L: [], n: () => window.__crew ?? (matchMedia('(pointer:coarse)').matches || (navigator.deviceMemory || 8) < 4 ? 0 : Math.max(0, Math.min(3, (navigator.hardwareConcurrency || 2) - 2))),
  async build(jobs, step) { // jobs: [[part, configuration, plain]]
    const todo = jobs.filter(([pt, cfg, plain]) => pt.kind !== 'mesh' && cache[ck(pt, cfg) + (plain && hasThread(pt) ? '~' : '')]?.key !== keyOf(pt, cfg)), n = Math.min(this.n(), Math.floor(todo.length / 2)); if (n < 1) return;
    clearTimeout(this.t); while (this.L.length < n) { const e = engine(false); e.spawn(); this.L.push(e); } const size = ([pt]) => pt.doc.features.reduce((s, f) => s + 2000 + (blobs[f.id]?.byteLength || 0), 0); todo.sort((a, b) => size(b) - size(a)); let done = 0, all = todo.length;
    const run = async e => { for (let j; (j = todo.shift());) { step?.(++done, all); try { await outFor(j[0], j[1], j[2], false, e); } catch (er) { if (er.message === 'cancelled') return; } } }; // a part that fails here is tried again, and named, by the ordinary way
    await Promise.all([K, ...this.L.slice(0, n)].map(run)); this.t = setTimeout(() => { for (const e of this.L) e.w.terminate(); this.L = []; }, 20000);
  } };
// If the engine never answers, say so instead of showing "Loading kernel…" forever.
setTimeout(() => { if (/Loading kernel/.test($('#stBuild').textContent)) setStatus('The geometry engine has not started. This viewer may block it — open Part Studio in Chrome, Edge or Safari.', 'bad'); }, 60000);
if (typeof WebAssembly !== 'object') setStatus('This browser has WebAssembly turned off, which the geometry engine needs.', 'bad');
const meshesFor = d => { const m = {}; for (const f of d.features) { if (f.type === 'stl' && blobs[f.id]) m[f.id] = { pos: blobs[f.id] }; if (f.type === 'step' && blobs[f.id]) m[f.id] = { raw: blobs[f.id] }; if (f.type === 'part') { const s = P.parts.find(p => p.id === String(f.p.src || '').split('|')[0]); if (s && s.doc && s.doc !== d) Object.assign(m, meshesFor(s.doc)); } } return m; };
let cache = {}, geoCache = {};
const keyOf = (pt, cfg) => pt.kind === 'mesh' ? 'mesh:' + pt.id : JSON.stringify(full(docFor(pt, cfg))) + JSON.stringify(P.settings.fits);
const ck = (pt, cfg) => pt.id + '|' + (cfg && cfg !== activeCfg(pt) ? cfg : '');
function meshStats(soup) {
  let v = 0, a = 0; const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < soup.length; i += 9) {
    const ax = soup[i], ay = soup[i + 1], az = soup[i + 2], bx = soup[i + 3], by = soup[i + 4], bz = soup[i + 5], cx = soup[i + 6], cy = soup[i + 7], cz = soup[i + 8];
    v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az;
    a += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
    for (let k = 0; k < 9; k += 3) for (let j = 0; j < 3; j++) { mn[j] = Math.min(mn[j], soup[i + k + j]); mx[j] = Math.max(mx[j], soup[i + k + j]); }
  }
  return { volume: Math.abs(v), area: a, tris: soup.length / 9, bb: { min: mn, max: mx }, parts: 1, mesh: true };
}
// Assemblies and drawings show threads as plain cylinders unless asked, as most CAD does: real helices make them many times slower.
// Interference, STEP, STL and 3MF always use the real thread.
const plainOn = () => !P.settings.realThreads, hasThread = pt => pt.kind !== 'mesh' && pt.doc.features.some(f => f.type === 'thread' && !f.off);
const docS = (pt, cfg) => { const d = docFor(pt, cfg); return hasThread(pt) ? { ...d, features: d.features.map(f => f.type === 'thread' ? { ...f, p: { ...f.p, simple: true } } : f) } : d; };
// The first good build turns a tapped point into a full description of that edge or face, so it can be found again after sizes change.
function adopt(pt, out) {
  let ch = false; for (const id in out?.refs || {}) {
    const f = pt.doc.features.find(q => q.id === id), q = out.refs[id]; if (!f || q.drop.length || (f.p.picks || []).length !== q.picks.length) continue;
    if (q.picks.some((v, i) => !Array.isArray(v) && Array.isArray(f.p.picks[i]))) { f.p.picks = q.picks; ch = true; }
    if (q.on && Array.isArray(f.p.on?.face)) { f.p.on.face = q.on; ch = true; } for (const k in q.x || {}) if (Array.isArray(f.p[k])) { f.p[k] = q.x[k]; ch = true; }
  } return ch;
}
async function outFor(pt, cfg, plain, again, by = K) {
  plain = plain && hasThread(pt); const key = keyOf(pt, cfg), id = ck(pt, cfg) + (plain ? '~' : '');
  if (cache[id]?.key === key) return cache[id].out;
  let out;
  if (pt.kind === 'mesh') { const s = blobs[pt.id]; out = s ? { mesh: { pos: s, tri: null }, stats: meshStats(s), errors: {} } : { mesh: null, stats: null, errors: { _: 'Mesh data missing' } }; }
  else out = (await by.call({ kind: 'build', doc: plain ? docS(pt, cfg) : docFor(pt, cfg), opts: { light: true, meshes: meshesFor(pt.doc) } })).out;
  if (!cfg && adopt(pt, out)) { cache[id] = { key: keyOf(pt, cfg), out }; commitQuiet(); return out; }
  if (pt.kind !== 'mesh' && !again && keyOf(pt, cfg) !== key) return outFor(pt, cfg, plain, true); // the part changed while it was being built
  cache[id] = { key, out }; return out;
}
function geoFor(pt, out, cfg, plain) {
  const key = keyOf(pt, cfg), id = ck(pt, cfg) + (plain && hasThread(pt) ? '~' : '');
  if (geoCache[id]?.key === key) return geoCache[id];
  if (!out?.mesh) return null;
  const geo = geoFromMesh(out.mesh); const g = { key, geo, edges: out.lines ? linesFrom(out.lines) : edgesFrom(geo), sharp: out.sharp, pick: pickOf(out), mesh: out.mesh, ed: null };
  geoCache[id] = g; return g;
}
const edFor = g => g.ed || (g.ed = edgeData(g.mesh.pos, g.mesh.tri));

// ---------------- viewer ----------------
let V;
const plainNote = why => { const n = $('#plain3d'); if (!why) { n?.remove(); return; } if (n) return; const d = document.createElement('div'); d.id = 'plain3d'; d.className = 'plain3d'; d.setAttribute('role', 'status'); d.innerHTML = '<span></span><button aria-label="Close this note">✕</button>'; d.firstChild.textContent = why; d.lastChild.onclick = () => d.remove(); $('#view').append(d); };
Viewer.plain = /[?&]plain3d\b/.test(location.search);
try { V = new Viewer($('#view')); if (V.why) plainNote(`Simple 3D view: this browser has no WebGL, so the picture is plainer and slower. Everything else works as usual. (${V.why.replace(/\.$/, '')})`); V.onSimple = on => plainNote(on ? 'The graphics card stopped answering, so the 3D view is drawn simply for now. Your model is safe. Reload the page to get the full view back' : ''); }
catch (e) { console.error(e); const t = 'The 3D view cannot start: ' + String(e?.message || e) + '. Close other tabs and reload, or try another browser.'; $('#stBuild').textContent = t; plainNote(t); }
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
new MutationObserver(() => V?.setTheme(isDark())).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => V?.setTheme(isDark()));
V?.setTheme(isDark());
function setStatus(t, cls = '') { const s = $('#stBuild'); s.textContent = t; s.className = 'pill ' + cls; }

// If rebuilding killed the page last time, open with the features rolled back instead of crashing again.
function crash(on) { try { on ? localStorage.setItem('partstudio.busy', String(1 + (+localStorage.getItem('partstudio.busy') || 0))) : localStorage.removeItem('partstudio.busy'); } catch (e) { } }
let typed = false; // something typed is in the model already, and still has to get its own step to undo
function commitQuiet() { if (typed) { commit(); return; } last = snapshot(); save(); }
function setSpace() { V?.setBed(P.printer.name, P.printer.dims, !!P.space.bed); $('#tBed').classList.toggle('on', !!P.space.bed); $('#tPlanes').classList.toggle('on', !!P.space.planes); }
let hadSolid = false, refit = false, needFit = true, buildSeq = 0, buildT = 0, busyT = 0;
// A free-form body's exact volume can take a second or more. The rebuild shows a close one at once, and this puts the exact one in its place when nothing else is going on
async function exactly(pt, out, cfg, plain) { if (!out?.stats?.rough) return out; const key = keyOf(pt, cfg), q = (await K.call({ kind: 'build', doc: plain ? docS(pt, cfg) : docFor(pt, cfg), opts: { exact: true, meshes: meshesFor(pt.doc) } })).out; if (q.stats && keyOf(pt, cfg) === key) { out.stats.volume = q.stats.volume; delete out.stats.rough; } return out; }
let surerT; function surer(pt, out) { clearTimeout(surerT); surerT = setTimeout(async () => { if (activeOut !== out || rollback != null || pickBase() != null) return; if (K.pending.size) { surer(pt, out); return; } try { await exactly(pt, out); } catch (e) { return; } if (activeOut === out) renderCheck(); }, 700); }
// A step the engine cannot finish (a hollow in a cast shape with hundreds of free-form faces, say) must not lock the app: after four seconds the status bar names the step, counts, and offers Stop
let longT; const running = () => [...K.pending.values()].find(p => p.msg.tag === 'active');
function longBuild(my) { clearInterval(longT); $('#stStop').hidden = true; const t0 = performance.now(); longT = setInterval(() => { const p = running(); if (my !== buildSeq || !p) { clearInterval(longT); $('#stStop').hidden = true; return; } const s = (performance.now() - t0) / 1000; if (s < 4 || /Loading kernel/.test($('#stBuild').textContent)) return; const f = fOf(p.step); setStatus(`Rebuilding${f ? ' ' + f.name : ''}… ${Math.round(s)} s`, 'busy'); $('#stStop').hidden = false; }, 500); }
function stopBuild() {
  const p = running(); if (!p) return; const f = fOf(p.step); buildSeq++; clearInterval(longT); clearTimeout(busyT); $('#stStop').hidden = true; K.restart(); crash(0);
  if (f) { f.off = true; commit(); toast(`${f.name} stopped and suppressed. Change it, then unsuppress it to try again`); setStatus(`${f.name} stopped`, 'bad'); } else { undo(); toast('Stopped, and the last change is taken back'); } renderTree(); renderProps(); buildActive();
}
function scheduleBuild(d = 150) { clearTimeout(buildT); buildT = setTimeout(buildActive, d); }
let activeOut = null;
let atFault = null; // the step the status bar is talking about: a tap goes there
function saidBuild(out) {
  const er = Object.keys(out.errors), vr = Object.keys(out.varErrors || {}), nErr = er.length + vr.length, wr = Object.keys(out.warns || {}).filter(k => fOf(k) && !fOf(k).off), nW = wr.length, short = t => t.length > 62 ? t.slice(0, 60).replace(/[\s,.;:]+\S*$/, '') + '…' : t, one = (id, t) => `${fOf(id)?.name || 'A step'}: ${short(String(t))}`;
  atFault = nErr ? er.length ? er.find(k => fOf(k)) || null : 'vars' : wr[0] || null;
  setStatus(nErr === 1 && er.length ? one(er[0], out.errors[er[0]]) : nErr ? `${nErr} problem${nErr > 1 ? 's' : ''} · ${out.ms} ms` : nW === 1 ? one(wr[0], out.warns[wr[0]]) : nW ? `${nW} steps to look at · ${out.ms} ms` : `Rebuilt in ${out.ms} ms${out.engine === 'mesh' ? ' · mesh engine' : ''}`, (nErr ? 'bad' : nW ? 'wrn' : '') + (atFault ? ' go' : ''));
  $('#stBuild').title = atFault && atFault !== 'vars' ? `${out.errors[atFault] || out.warns?.[atFault] || ''}  (press to go to the step)` : atFault ? 'Press to open Variables' : '';
}
$('#stBuild').addEventListener('click', () => { if (mode !== 'part' || !atFault || !$('#stBuild').classList.contains('go')) return; if (atFault === 'vars') { showTab('vars'); return; } if (fOf(atFault)) { if (sel !== atFault) select(atFault); showTab('edit'); } });
async function buildActive(kept) {
  if (mode !== 'part') return;
  const pt = part(); const my = ++buildSeq;
  if (pt.kind === 'mesh') { activeOut = await outFor(pt); renderPartView(); renderTree(); renderCheck(); return; }
  { const p = K.pending.get(K.now); if (p?.msg.tag === 'active' && performance.now() - p.t > 15000) K.restart(); }
  const hit = kept === true && !sel && rollback == null && pickBase() == null && cache[ck(pt)]; if (hit && hit.out.whole && hit.key === keyOf(pt)) { activeOut = { ...hit.out, errors: { ...hit.out.errors } }; clearTimeout(busyT); saidBuild(activeOut); renderPartView(); renderTree(); renderCheck(); renderPropsHints(); MS.refresh(); return; } // nothing changed since it was last built
  clearTimeout(busyT); busyT = setTimeout(() => setStatus(/Loading kernel/.test($('#stBuild').textContent) ? 'Loading kernel…' : 'Rebuilding…', 'busy'), 180); longBuild(my); crash(1);
  try {
    const before = pickBase(), rollback0 = rollback, r = await K.call({ kind: 'build', tag: 'active', doc: pt.doc, opts: { ghost: sel, outline: true, rollback: before ?? rollback, meshes: meshesFor(pt.doc) } });
    crash(0); if (my !== buildSeq) return; clearTimeout(busyT);
    activeOut = r.out; let again = false; if (adopt(pt, r.out)) commitQuiet();
    for (const id in r.out.refs || {}) { const f = fOf(id), q = r.out.refs[id]; if (!f || (f.p.picks || []).length !== q.picks.length) continue; if (q.picks.some((v, i) => !Array.isArray(v) && Array.isArray(f.p.picks[i])) || q.drop.length || (q.on && Array.isArray(f.p.on?.face))) { if (f.p.picks) f.p.picks = q.picks.filter((v, i) => !q.drop.includes(i)); if (q.on && f.p.on?.face) f.p.on.face = q.on; for (const k in q.x || {}) if (f.p[k]) f.p[k] = q.x[k]; again = again || q.drop.length > 0; commitQuiet(); } }
    if (again) { renderProps(); return buildActive(); }
    if (rollback0 == null && before == null) { cache[ck(pt)] = { key: keyOf(pt), out: { ...r.out, ghost: null, whole: true } }; delete geoCache[ck(pt)]; }
    if (waiting(fOf(sel))) delete r.out.errors[sel];
    saidBuild(r.out); $('#stStop').hidden = true;
    renderPartView(); renderTree(); renderCheck(); renderPropsHints(); MS.refresh(); if (r.out.stats?.rough) surer(pt, r.out);
  } catch (e) { crash(0); if (my === buildSeq) clearTimeout(busyT); if (e.message !== 'cancelled' && my === buildSeq) setStatus(e.message, 'bad'); }
}
// ---------------- what a click would take, lit up before the click ----------------
const pickOf = o => o.fid && o.lines ? { fid: o.fid, er: o.er, lines: o.lines, sharp: o.sharp } : null;
let hov = { key: '', t: 0, cost: 0 };
function hoverOff() { clearTimeout(hov.t); hov.t = 0; if (hov.key) { hov.key = ''; V.hi([], 'hoG'); } }
function hoverAt(e) {
  if (!V || (mode !== 'part' && mode !== 'asm') || modalEl?.classList.contains('show') || $('#mSketch').classList.contains('show') || V.areaOn || ST?.st?.r || HN?.busy) { hoverOff(); return; } const t0 = performance.now(), h = V.raycast(e), it = h?.object && !h.plane && V.items.find(i => i.id === h.object.userData.id), p = it?.pick; hov.cost = performance.now() - t0; if (!p || !h.face || V.overhang) { hoverOff(); return; }
  const M = it.matrix || null, q = h.point.clone(); if (M) q.applyMatrix4(M.clone().invert()); const x = [q.x, q.y, q.z], px = V.mmPerPx(h.point), one = only(), L = p.lines, near = (one ? 40 : 5) * px; let best = near, at = null, dot = null, bd = (one ? 40 : 7) * px;
  if (one !== 'face') for (let i = 0; i < p.er.length && p.er[i] < p.sharp; i += 2) { const s = 3 * p.er[i], n = 3 * p.er[i + 1]; if (one !== 'point') for (let k = s; k < s + n; k += 6) { const ux = L[k + 3] - L[k], uy = L[k + 4] - L[k + 1], uz = L[k + 5] - L[k + 2], l = ux * ux + uy * uy + uz * uz || 1, w = Math.max(0, Math.min(1, ((x[0] - L[k]) * ux + (x[1] - L[k + 1]) * uy + (x[2] - L[k + 2]) * uz) / l)), d = Math.hypot(L[k] + w * ux - x[0], L[k + 1] + w * uy - x[1], L[k + 2] + w * uz - x[2]); if (d < best) { best = d; at = i; } } if (one !== 'edge' && (MS.on || MU.on)) for (const k of [s, s + n - 3]) { const d = Math.hypot(L[k] - x[0], L[k + 1] - x[1], L[k + 2] - x[2]); if (d < bd && Math.hypot(L[s] - L[s + n - 3], L[s + 1] - L[s + n - 2], L[s + 2] - L[s + n - 1]) > 1e-6) { bd = d; dot = [L[k], L[k + 1], L[k + 2]]; } } }
  const f = p.fid[h.faceIndex], key = it.id + (dot ? 'p' + dot : at != null ? 'e' + at : one && one !== 'face' ? '' : 'f' + f); if (key === hov.key) return; if (key === it.id) { hoverOff(); return; } hov.key = key;
  if (dot) { V.hi([{ k: 'point', p: dot, col: 0xf08a24, M }], 'hoG'); return; } if (at != null) { V.hi([{ k: 'edge', line: L.subarray(3 * p.er[at], 3 * (p.er[at] + p.er[at + 1])), col: 0xf08a24, M }], 'hoG'); return; }
  const g = it.geo.attributes.position.array, T = []; for (let i = 0; i < p.fid.length; i++) if (p.fid[i] === f) for (let k = 0; k < 9; k++) T.push(g[9 * i + k]); V.hi([{ k: 'plane', tri: T, col: 0xf08a24, o: 0.2, M }], 'hoG');
}
// ---------------- what is shown besides the solid ----------------
const SHOW = (() => { try { return { tangent: 'on', ...JSON.parse(localStorage.getItem('partstudio.show') || '{}') }; } catch (e) { return { tangent: 'on' }; } })(), looksOf = new Map(); let looksN = 0;
const again = () => { V.tangent = SHOW.tangent; V.zebra = !!SHOW.zebra; V.noShadow = !!SHOW.noShadow; if (V.gridOff !== !!SHOW.noGrid) { V.gridOff = !!SHOW.noGrid; V.makeBed(); } mode === 'asm' ? renderAsm() : renderPartView(); };
function setShow(k, v) { SHOW[k] = v; try { localStorage.setItem('partstudio.show', JSON.stringify(SHOW)); } catch (e) { } again(); }
async function addLooks() {
  hoverOff();
  if (!V || !(SHOW.axes || SHOW.sketches || SHOW.origin)) return; const my = ++looksN, L = mode === 'asm' ? leaves().filter(i => !i.hide).map(i => ({ id: i.id, pt: P.parts.find(p => p.id === i.part), cfg: i.cfg })) : [{ id: 'part', pt: part() }];
  for (const { id, pt, cfg } of L) {
    if (!pt) continue; let q = null; if (SHOW.axes || SHOW.sketches) { if (pt.kind === 'mesh' || !pt.doc?.features?.length) q = { axes: null, sketches: [] }; else { const key = keyOf(pt, cfg); q = looksOf.get(key); if (!q) { try { q = await K.call({ kind: 'looks', doc: mode === 'asm' ? docS(pt, cfg) : pt.doc, meshes: meshesFor(pt.doc) }); } catch (e) { q = { axes: null, sketches: [] }; } if (looksOf.size > 80) looksOf.clear(); looksOf.set(key, q); } } }
    if (my !== looksN) return; V.extras(id, { axes: SHOW.axes ? q?.axes : null, sketches: SHOW.sketches ? q?.sketches : null, origin: SHOW.origin });
  }
}
// the list of things to show, the same on the PC and on the phone
const STYLES = [['edges', 'Shaded with edges'], ['shaded', 'Shaded'], ['hidden', 'Hidden lines removed'], ['dashed', 'Hidden lines visible'], ['wire', 'Wireframe']];
const styleItems = done => [...STYLES.map(([v, l]) => [l, () => { V.style = v; done?.(v); if (SHOW.zebra) setShow('zebra', false); else again(); }, { on: V.style === v && !SHOW.zebra }]), null, ...[['on', 'Smooth edges: shown'], ['faint', 'Smooth edges: faint'], ['off', 'Smooth edges: left out']].map(([v, l]) => [l, () => setShow('tangent', v), { on: SHOW.tangent === v }]), null, ['Zebra stripes, to check smoothness', () => setShow('zebra', !SHOW.zebra), { on: SHOW.zebra }]];
const showItems = () => [['Origin', () => setShow('origin', !SHOW.origin), { on: SHOW.origin }], ...(mode === 'part' ? [['Planes', () => $('#tPlanes').click(), { on: $('#tPlanes').classList.contains('on') }]] : []), ['Centre lines of round faces', () => setShow('axes', !SHOW.axes), { on: SHOW.axes }], ['Sketches', () => setShow('sketches', !SHOW.sketches), { on: SHOW.sketches }], ...(mode === 'part' ? [['Dimensions of the chosen feature', () => { dimsOn = !dimsOn; drawDims(); }, { on: dimsOn }]] : []), ['Grid', () => setShow('noGrid', !SHOW.noGrid), { on: !SHOW.noGrid }], ['Shadows', () => setShow('noShadow', !SHOW.noShadow), { on: !SHOW.noShadow }],
  ['Hide all of these', () => { dimsOn = false; Object.assign(SHOW, { origin: false, axes: false, sketches: false, noGrid: true }); if (P.space.planes) $('#tPlanes').click(); setShow('noShadow', true); }]];
function renderPartView() {
  if (!V || mode !== 'part') return;
  const pt = part(); const out = activeOut; const items = [];
  if (out?.mesh) { const geo = geoFromMesh(out.mesh); items.push({ id: 'part', geo, edges: out.lines ? linesFrom(out.lines) : edgesFrom(geo), sharp: out.sharp, pick: pickOf(out), color: pt.color, metal: metalOf(pt), clear: pt.clear, down: downM(pt) }); }
  if (out?.mine?.length && showTool) { const F = new Set(out.mine), T = []; for (let i = 0; i < out.fid.length; i++) if (F.has(out.fid[i])) T.push(out.mesh.tri[3 * i], out.mesh.tri[3 * i + 1], out.mesh.tri[3 * i + 2]); items.push({ id: 'ghost', ghost: true, geo: geoFromMesh({ pos: out.mesh.pos, tri: Uint32Array.from(T) }), edges: linesFrom(out.mineL), color: 0x3b82f6 }); }
  if (out?.hl?.length && (!out.mine?.length || !showTool || picking(fOf(sel)))) items.push({ id: 'hl', hl: linesFrom(out.hl) });
  if (out?.ghost && showTool) { const g = geoFromMesh(out.ghost); const f = fOf(sel); items.push({ id: 'ghost', ghost: true, geo: g, edges: edgesFrom(g), color: f && f.op === 'cut' ? 0xe0453a : 0x3b82f6 }); }
  if (TH.on && out?.mesh && items[0]?.id === 'part') { items.length = 1; items[0] = { ...items[0], geo: thinGeo(out), vcol: true, pick: null }; } thinCard();
  SEC?.apply(); V.setItems(items); addLooks(); const nf = pt.kind !== 'mesh' && !pt.doc.features.length; V.setPlanes(P.space.planes || nf || needPlane, (out?.planes || []).map(q => ({ ...q, name: fOf(q.id)?.name || 'Plane', sel: q.id === sel })).filter(q => P.space.planes || q.sel || needPlane)); drawDims();
  const st = out?.stats; sizeNow = () => { $('#stDims').textContent = st ? `${L(st.bb.max[0] - st.bb.min[0])} × ${L(st.bb.max[1] - st.bb.min[1])} × ${L(st.bb.max[2] - st.bb.min[2])} ${UL()}` : 'No solid'; }; sizeNow();
  if (st && !hadSolid) needFit = true; hadSolid = !!st;
  if (needFit && (st || !pt.doc?.features?.length)) { needFit = refit = false; V.view('iso'); } else if (refit && st) { refit = false; V.view('fit'); }
  updSection(); if (ST?.on) ST.repaint();
}
// ---------------- working on the model: tap a face or edge, see and change its dimensions ----------------
let tapSeq = 0, tapAt = null, tapPt = null;
async function probe(hit) { // what is under the pointer, without choosing it
  const pt = part(), u = unitK(doc()?.units), q = [hit.point.x / u, hit.point.y / u, hit.point.z / u].map(v => +v.toFixed(4)); if (pt.kind === 'mesh' || activeOut?.engine !== 'exact') return null;
  try { const r = await K.call({ kind: 'probe', doc: pt.doc, q: hit.point.toArray(), tol: 8 * V.mmPerPx(hit.point), opts: { rollback, meshes: meshesFor(pt.doc) } }); if (!r.hit) return null; const h = r.hit; h.n = hit.face?.normal.toArray(); h.at = hit.point.toArray(); tapAt = { ...h, q }; V.clearMeasure(); V.glow(h.edge || h.face); return { hit: h }; } catch (e) { return null; }
}
// something that sits on a round face: the angle around it, to the nearest 5 degrees, and the place along it
function sitRound(f, h, q) { const st = +dv('0.5', '0.05', doc().units); f.p.on = { face: q, round: true, ...(h.n && h.round.out[0] * h.n[0] + h.round.out[1] * h.n[1] + h.round.out[2] * h.n[2] < 0 ? { in: true } : {}) }; f.p.onA = String(((Math.round(h.round.ang / 5) * 5) % 360 + 360) % 360); if (f.type !== 'plane') { f.p.x = '0'; f.p.y = String(+(Math.round(h.round.y / st) * st).toFixed(4)); f.p.z = '0'; } }
// a thread on a shaft or in a hole: the size that fits it, from the end nearest the tap
function sitThread(f, h, q) {
  const R = h.round, u = unitK(doc().units), d = 2 * R.r * u, inside = !!h.n && R.out[0] * h.n[0] + R.out[1] * h.n[1] + R.out[2] * h.n[2] < 0, off = k => { const t = threadOf(k); return Math.abs(inside ? t.D - t.P - d : t.D - d); };
  f.p.tf = q; f.p.tin = inside; f.p.tflip = Math.abs(R.y - R.t[1]) < Math.abs(R.y - R.t[0]); f.p.len = ''; f.p.pitch = ''; f.op = inside ? 'cut' : 'add'; const best = (f.p.fam === 'custom' ? [] : [f.p.fam || 'mc', 'mc', 'unc', 'unf', 'mf']).map(m => sizesOf(m).filter(k => off(k) < Math.max(0.15, 0.03 * d)).sort((a, b) => off(a) - off(b))[0]).find(Boolean);
  if (best) { f.p.size = best; f.p.fam = threadOf(best).fam; } else { const m = sizesOf('mc').sort((a, b) => Math.abs(threadOf(a).D - d) - Math.abs(threadOf(b).D - d))[0], P = threadOf(m).P; f.p.size = 'custom'; f.p.fam = 'custom'; f.p.d = String(+((inside ? d + P : d) / u).toFixed(4)); f.p.pitch = String(+(P / u).toFixed(4)); }
}
async function probeTap(hit, q) {
  const my = ++tapSeq, pt = part(); let r; try { r = await K.call({ kind: 'probe', doc: pt.doc, q: hit.point.toArray(), tol: (D?.S.on ? 7 : 14) * V.mmPerPx(hit.point), opts: { rollback, meshes: meshesFor(pt.doc) } }); } catch (e) { toast(e.message); return; }
  if (my !== tapSeq || !r.hit || mode !== 'part') return; const h = r.hit; h.n = hit.face?.normal.toArray(); h.at = hit.point.toArray(); if (want) { if (!h.flat && !(h.round && ['hole', 'plane', 'text'].includes(want))) { toast(h.round && ['sk', 'sketchcut', 'revsk', 'revcutsk'].includes(want) ? 'That face is round. Make a plane on it first (Reference geometry, Plane), then sketch on the plane' : 'That face is not flat. Tap a flat one'); return; } const k = endWant(); tapAt = { ...h, q }; tapDo(k, { hit: h }); return; } sel = h.owner; tapAt = { ...h, q }; renderTree(); renderProps(); await buildActive(); V.clearMeasure(); V.glow(h.edge || h.face); tapbar({ hit: h, name: fOf(h.owner)?.name || 'Part' });
}
let planeAt = null; // the plane picked last, while its bar is open
function tapbar(t) { planeAt = t?.plane ? t : null;
  const b = $('#tapbar'); if (!t) { b.classList.remove('show'); b.innerHTML = ''; tapAt = null; return; }
  const TP = { sk: 'sketchV', sketchcut: 'cutx', look: 'normalV', plane: 'plane', fillet: 'fillet', chamfer: 'chamfer', outline: 'outline', hole: 'hole', text: 'text', edit: 'editV', dxf: 'dxfV', moveface: 'moveface', delface: 'delface' }, B = (k, l) => `<button class="btn" data-tap="${k}" title="${l}">${icon(TP[k], '')}<span>${l}</span></button>`; let h = `<b>${esc(t.name)}${t.plane ? ' plane' : ''}</b>`;
  if (t.plane) h += B('sk', 'Sketch') + B('sketchcut', 'Sketch a cut') + B('look', 'Look straight at') + B('plane', 'New plane from this'); else { if (t.hit.edge) h += B('fillet', 'Fillet') + B('chamfer', 'Chamfer'); if (t.hit.flat) h += B('sk', 'Sketch') + B('sketchcut', 'Sketch a cut') + B('outline', 'Use outline') + B('hole', 'Hole') + B('text', 'Text') + B('plane', 'Plane') + B('look', 'Look straight at') + B('dxf', 'Save as DXF'); else if (t.hit.round) h += B('hole', 'Hole') + B('text', 'Text') + B('plane', 'Plane'); h += B('moveface', 'Move face') + B('delface', 'Delete face'); h += B('edit', 'Edit ' + esc(t.name)); }
  b.innerHTML = h; b.scrollLeft = 0; b.classList.add('show'); b.classList.remove('ask'); b.style.left = b.style.top = ''; if (D?.S.on && tapPt) { const W = V.host.clientWidth, Hh = V.host.clientHeight; b.style.left = Math.max(8, Math.min(W - b.offsetWidth - 8, tapPt[0] + 14)) + 'px'; b.style.top = Math.max(48, Math.min(Hh - b.offsetHeight - 8, tapPt[1] - b.offsetHeight - 14)) + 'px'; } b.onclick = e => { const k = e.target.closest('[data-tap]')?.dataset.tap; if (k) tapDo(k, t); };
}
function setOnPlane(f, pl) { delete f.p.on; f.p.rx = f.p.ry = f.p.rz = '0'; if (/^pl:/.test(pl)) f.p.on = { plane: pl.slice(3) }; else { [f.p.rx, f.p.ry, f.p.rz] = { XY: ['0', '0', '0'], XZ: ['90', '0', '0'], YZ: ['90', '0', '90'] }[pl]; } }
async function startSketch(t, cut, turn) {
  if (!activeOut?.stats) needFit = true; const f = turn ? addFeature('revolve', { sk: { shape: 'sketch', ents: [] } }, true) : addFeature('extrude', { p: { h: dv('10', '0.5', doc().units) }, sk: { shape: 'sketch', ents: [] } }, true); f.op = cut ? 'cut' : 'add';
  if (turn) { delete f.p.on; const own = !t.plane || /^pl:/.test(t.plane); if (own) f.p.on = t.plane ? { plane: t.plane.slice(3) } : { face: t.q }; [f.p.rx, f.p.ry, f.p.rz] = own || t.plane === 'XY' ? ['-90', '0', '0'] : t.plane === 'YZ' ? ['0', '0', '90'] : ['0', '0', '0']; f.name = nextName(cut ? 'Cut-Revolve ' : 'Revolve ', f); } // the sketch stands on the plane, and turns about its upright axis
  else { if (t.plane) setOnPlane(f, t.plane); else { f.p.on = { face: t.q }; f.p.flip = !!cut; } f.name = nextName(cut ? 'Cut-Extrude ' : 'Boss-Extrude ', f); }
  tapbar(null); await buildActive(); editSketch(f, true);
}
const nextName = (w, f) => { const n = doc().features.filter(x => x !== f && x.name?.startsWith(w)).map(x => +x.name.slice(w.length) || 0); return w + (Math.max(0, ...n) + 1); };
// a ribbon tool that needs a plane or face: use the one already tapped, or ask for one
let want = null;
function askPlane(k, label) {
  if (meshOnly()) return;
  if (tapAt?.flat) { tapDo(k, { hit: tapAt }); return; } { const pl = planeAt || (fOf(sel)?.type === 'plane' ? { plane: 'pl:' + sel, name: fOf(sel).name } : null); if (pl && k !== 'outline' && k !== 'dxf') { tapDo(k, pl); return; } } if (ses) { commit(); closeSes(); sel = null; renderTree(); renderProps(); scheduleBuild(0); } want = k; needPlane = k !== 'outline' && k !== 'dxf'; if (D?.S.on && needPlane) showTab('tree'); renderPartView(); const b = $('#tapbar'); b.innerHTML = `<b>${esc(label)}: tap ${k === 'outline' || k === 'dxf' ? 'a flat face' : 'a plane or a flat face'}</b><button class="btn" data-tap="stop">Cancel</button>`; b.classList.add('show', 'ask'); b.style.left = b.style.top = ''; b.onclick = e => { if (e.target.closest('[data-tap]')) { endWant(); tapbar(null); } };
}
function endWant() { if (!want) return null; const k = want; want = null; needPlane = false; renderPartView(); return k; }
function tapDo(k, t) {
  const at = tapAt, loc = at?.local, r = v => String(Math.round(v * 2) / 2);
  if (k === 'look') { if (t.plane) { const m = /^pl:/.test(t.plane) && activeOut?.planes?.find(q => q.id === t.plane.slice(3))?.m; V.look(m ? [m[2], m[6], m[10]] : { XY: [0, 0, 1], XZ: [0, -1, 0], YZ: [1, 0, 0] }[t.plane], m ? [m[3], m[7], m[11]] : [0, 0, 0]); } else V.look(t.hit.n, t.hit.at); drawDims(); return; }
  if (k === 'edit') { showTab('edit'); tapbar(null); if (narrow()) $('#props').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
  if (k === 'dxf') { faceDXF(t.hit?.at || at.at); return; }
  if (k === 'revsk' || k === 'revcutsk') { startSketch(t.plane ? t : { q: at.q }, k === 'revcutsk', true); return; }
  if (k === 'sk' || k === 'sketchcut') { startSketch(t.plane ? t : { q: at.q }, k === 'sketchcut'); return; }
  if (k === 'plane') { const f = addFeature('plane', null, true); if (t.plane) { if (/^pl:/.test(t.plane)) f.p.on = { plane: t.plane.slice(3) }; else f.p.base = t.plane; } else if (t.hit?.round) sitRound(f, t.hit, at.q); else f.p.on = { face: at.q }; tapbar(null); commit(); renderProps(); buildActive(); return; }
  if (k === 'moveface' || k === 'delface' || k === 'thicken') { const f = addFeature(k, null, true); f.p.picks = [at.q]; if (k === 'moveface') f.p.d = dv('1', '0.05', doc().units); tapbar(null); commit(); renderProps(); buildActive(); if (narrow()) showTab('edit'); return; }
  if (k === 'fillet' || k === 'chamfer') { const f = addFeature(k, null, true); f.p.picks = [at.q]; if ((doc().units || 'mm') !== 'mm') f.p.r = dv('2', '0.05', doc().units); tapbar(null); commit(); renderProps(); buildActive(); return; }
  if (k === 'hole' && t.plane) { const f = addFeature('hole', { p: { std: 'custom', d: dv('6', '0.25', doc().units), z: '0' } }, true); f.p.z = '0'; setOnPlane(f, t.plane); tapbar(null); commit(); renderProps(); buildActive(); return; }
  if (k === 'hole' && !t.hit?.round && at?.q && !t.mid) { K.call({ kind: 'mateRefs', doc: doc(), meshes: meshesFor(doc()), q: at.q.map(v => v * unitK(doc().units)), tol: 0.4 }).then(r => { const e = r.refs?.edge, u = unitK(doc().units), n = t.hit?.n, far = V ? 26 * V.mmPerPx(new THREE.Vector3(...at.q.map(v => v * u))) : 0, d = e?.circ ? Math.abs(Math.hypot(...at.q.map((v, i) => v * u - e.p[i])) - e.r) : Infinity; tapDo(k, { ...t, mid: e?.circ && d < Math.min(far, e.r * 0.5) && (!n || !e.n || Math.abs(e.n[0] * n[0] + e.n[1] * n[1] + e.n[2] * n[2]) > 0.999) ? e.p.map(v => v / u) : 1 }); }, () => tapDo(k, { ...t, mid: 1 })); return; }
  if (k === 'hole') { const c = Array.isArray(t.mid) && at.M ? (d => [0, 1].map(j => String(+(at.M[j] * d[0] + at.M[4 + j] * d[1] + at.M[8 + j] * d[2]).toFixed(5))))(t.mid.map((v, i) => v - at.M[4 * i + 3])) : null; if (c) setTimeout(() => toast('Placed in the middle of the round edge there'), 0); const f = addFeature('hole', { p: { std: 'custom', d: dv('6', '0.25', doc().units), z: '0', x: c ? c[0] : loc ? r(loc[0]) : '0', y: c ? c[1] : loc ? r(loc[1]) : '0' } }, true); f.p.z = '0'; if (t.hit?.round) sitRound(f, t.hit, at.q); else f.p.on = { face: at.q }; tapbar(null); commit(); renderProps(); buildActive(); return; }
  if (k === 'lib' && libPut) { const { piece, sizes } = libPut; libPut = null; const f = addFeature('lib', { p: { lib: piece, ...sizes, x: loc ? r(loc[0]) : '0', y: loc ? r(loc[1]) : '0', z: '0' } }, true); f.name = nextName(piece.name + ' ', f); if (t.plane) { setOnPlane(f, t.plane); f.p.x = f.p.y = '0'; } else if (t.hit?.round) sitRound(f, t.hit, at.q); else f.p.on = { face: at.q }; tapbar(null); commit(); renderTree(); renderProps(); buildActive(); if (narrow()) showTab('edit'); return; }
  if (k === 'outline') { const f = addFeature('extrude', { p: { h: dv('5', '0.2', doc().units) }, sk: { shape: 'face', fo: '', fh: 'keep' } }, true); f.name = nextName('Boss-Extrude ', f); f.p.on = { face: at.q }; tapbar(null); commit(); renderTree(); renderProps(); buildActive(); if (narrow()) showTab('edit'); return; }
  if (k === 'text') { const f = addFeature('extrude', { p: { h: dv('1', '0.04', doc().units), x: loc ? r(loc[0]) : '0', y: loc ? r(loc[1]) : '0', flip: true }, sk: { shape: 'text', text: 'TEXT', th: dv('8', '0.3', doc().units), talign: 'center' } }, true); f.op = 'cut'; f.name = 'Text'; if (t.plane) { setOnPlane(f, t.plane); f.op = 'add'; f.p.flip = false; } else if (t.hit?.round) { sitRound(f, t.hit, at.q); f.p.flip = false; } else f.p.on = { face: at.q }; tapbar(null); commit(); renderTree(); renderProps(); buildActive(); if (narrow()) showTab('edit'); }
}
let dims = [], pulls = [];
function drawDims() {
  const lay = $('#dimLay'), svg = $('#dimSvg'); const f = mode === 'part' && fOf(sel), M = activeOut?.frame; dims = []; $$('#dimLay .pull').forEach(e => e.remove()); pulls = []; if (f && M && V && dimsOn && !want && !MS.on && !picking(f) && !pickFor) { const sc = scope(), u = unitK(doc().units), w = p => [0, 4, 8].map(i => (M[i] * p[0] + M[i + 1] * p[1] + M[i + 2] * p[2]) * u + M[i + 3]); let D = []; try { D = dimsOf(f, x => evalExpr(x, sc), activeOut.ents); } catch (e) { }
    if (f.type === 'hole' && !f.p.depth) D = D.filter(d => d.k !== 'depth'); dims = D.map(d => { const o = d.off.map(v => v / u * Math.min(3, Math.max(0.35, (V.span || 60) / 60))); return { ...d, f, A: w(d.a), B: w(d.b), P: w(d.a.map((v, i) => v + o[i])), Q: w(d.b.map((v, i) => v + o[i])), u }; }); }
  // an arrow to drag for each depth: along the feature's own axis, from the middle of its outline
  if (f && ses) for (const d of dims) if (d.pull) {
    const u = d.u, m = [0, 4, 8].map(i => M[i + 2]), E = f.sk?.shape === 'sketch' ? (activeOut.ents || f.sk.ents || []) : [], X = E.flatMap(e => e.c ? [e.c] : e.pts || []), mid = i => X.length ? (Math.min(...X.map(p => p[i])) + Math.max(...X.map(p => p[i]))) / 2 || 0 : 0, c = [mid(0), mid(1)], at = z => [0, 4, 8].map(i => (M[i] * c[0] + M[i + 1] * c[1] + M[i + 2] * z) * u + M[i + 3]), z1 = d.b[2], s = Math.sign(z1 - d.a[2]) || 1;
    const b = document.createElement('button'); b.className = 'pull'; b.setAttribute('aria-label', 'Drag to change ' + d.name.toLowerCase()); b.innerHTML = '<svg viewBox="0 0 44 44"><path d="M4 18h18v-8l18 12-18 12v-8H4z"/></svg>'; lay.append(b); pulls.push({ d, f, el: b, P: at(z1), Z: m.map(v => v * s), k: u }); b.dataset.pull = pulls.length - 1;
  }
  lay.querySelectorAll('.dim').forEach(e => e.remove()); svg.innerHTML = ''; dims.forEach((d, i) => { const b = document.createElement('button'); b.className = 'dim'; b.dataset.i = i; const raw = String(d.o[d.k]).trim(); const T = isAng(d.sym + d.name) ? na(d.v) : /instances|count|teeth/i.test(d.name) ? String(+d.v.toFixed(3)) : tolLine(d.o.tol?.[d.k], nl(d.v, doc().units), d.v * unitK(doc().units), unitK(doc().units)), eq = !/^[-\d.]+$/.test(raw); b.innerHTML = `<span>${eq ? '<i>Σ</i>' : ''}${d.sym}${T}</span>`; b.setAttribute('aria-label', `${d.name} ${T}${eq ? ', set by ' + raw : ''}`); lay.append(b); d.el = b; svg.insertAdjacentHTML('beforeend', '<line/><line class="x"/><line class="x"/><path/><path/>'); d.L = [...svg.children].slice(-5); }); placeDims(); SP?.sync();
}
function placeDims() {
  if (!V) return; for (const q of pulls) { const L0 = V.mmPerPx(new THREE.Vector3(...q.P)) * 40, a = V.toScreen(q.P), b = V.toScreen(q.P.map((v, i) => v + q.Z[i] * L0)), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); q.el.style.display = l < 8 ? 'none' : ''; if (l >= 8) q.el.style.transform = `translate(${a[0] + dx / l * 26 - 22}px,${a[1] + dy / l * 26 - 22}px) rotate(${Math.atan2(dy, dx)}rad)`; q.dir = [dx / 40, dy / 40]; } const used = []; for (const d of dims) { const [a, b, p, q] = [d.A, d.B, d.P, d.Q].map(x => V.toScreen(x)); const S = (l, m, n) => { l.setAttribute('x1', m[0]); l.setAttribute('y1', m[1]); l.setAttribute('x2', n[0]); l.setAttribute('y2', n[1]); }; S(d.L[0], p, q); S(d.L[1], a, p); S(d.L[2], b, q); { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], T = (o, s) => l < 26 ? '' : `M${o[0]} ${o[1]}L${o[0] + s * u[0] * 9 - u[1] * 3} ${o[1] + s * u[1] * 9 + u[0] * 3}L${o[0] + s * u[0] * 9 + u[1] * 3} ${o[1] + s * u[1] * 9 - u[0] * 3}Z`; d.L[3].setAttribute('d', T(p, 1)); d.L[4].setAttribute('d', T(q, -1)); }
    const W = V.host.clientWidth, H = V.host.clientHeight, bar = $('#tapbar').classList.contains('show'), lo = narrow() ? 82 : 16, hi = Math.max(lo + 30, H - (bar ? 116 : narrow() ? 60 : 16)), fitY = v => Math.max(lo, Math.min(hi, v)); // clear of the buttons
    let x = Math.max(30, Math.min(W - 30, (p[0] + q[0]) / 2)), y = fitY((p[1] + q[1]) / 2); const dn = y + 60 > hi ? -1 : 1; for (let k = 0; k < 6; k++) { const c = used.find(r => Math.abs(r[0] - x) < 48 && Math.abs(r[1] - y) < 28); if (!c) break; y = fitY(c[1] + 30 * dn); if (Math.abs(y - c[1]) < 28) x = c[0] + (c[0] > W / 2 ? -52 : 52); } used.push([x, y]); d.el.style.left = x + 'px'; d.el.style.top = y + 'px'; d.at = [x, y]; d.dir = [q[0] - p[0], q[1] - p[1]]; }
}
if (V) V.onDraw = () => { placeDims(); MS.place(); HN?.draw(); D?.triad(); SP?.draw(); SEC?.draw(); };
// dots to pull on a smooth body or a curved sheet
const SP = V && shaper({ V, svg: $('#shpSvg'), bar: $('#shpBar'), toast: m => toast(m), ev: t => evalExpr(t, scope()), step: () => { const k = V.mmPerPx(V.controls.target) / unitK(doc().units); return doc().units === 'in' ? (k > 0.02 ? 0.05 : 0.01) : k > 0.4 ? 1 : k > 0.12 ? 0.5 : 0.1; },
  feature: () => { const f = mode === 'part' && fOf(sel), M = activeOut?.frame; return f && M && dimsOn && !want && !MS.on && !pickFor && !f.off ? { f, M, u: unitK(doc().units) } : null; },
  change: (f, k, done) => { const box = $(`#props [data-k="${k}"]`); if (box) box.value = f.p[k]; if (done) { commit(); renderProps(); buildActive(); } else if ((activeOut?.ms || 1e9) < 250) scheduleBuild(80); } });
function closeDim() { const e = $('.dimed'); if (e) e.no ? e.no() : e.remove(); }
// a dimension that is just a variable name edits the variable, so everything that uses it follows
function dimTarget(d) { const raw = String(d.o[d.k]).trim(), v = doc().vars.find(x => x.name === raw) || P.settings.fits.shared.find(x => x.name === raw); return v ? { get: v.expr, set: x => { v.expr = x; }, name: `${d.name} = ${raw}` } : { get: raw, set: x => { d.o[d.k] = x; }, name: d.name }; }
function setDim(d, val, done) { dimTarget(d).set(val); if (done) { commit(); renderProps(); renderVars(); } }
function editDim(d) {
  closeDim(); const T = dimTarget(d), e = document.createElement('div'); e.className = 'dimed mod'; { const born = performance.now(); e.addEventListener('click', v => { if (performance.now() - born < 350) { v.stopPropagation(); v.preventDefault(); } }, true); } e.innerHTML = `<label for="dimIn">${esc(T.name)}</label><div class="r"><button class="btn" data-m="-1" aria-label="Smaller">−</button><input id="dimIn" value="${esc(T.get)}" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn" data-m="1" aria-label="Larger">+</button></div><div class="hint"></div>${plainNum(T.get) ? '' : `<button type="button" class="lnk" data-m="pl">Use a plain number</button>`}<div class="tolb">${tolHTML(d.o.tol?.[d.k], 'data-mt', isAng(d.sym + d.name))}</div><div class="r"><button class="btn ok" data-m="ok">OK</button><button class="btn no" data-m="no">Cancel</button></div>`; const tol0 = JSON.stringify(d.o.tol ?? null); let tl = d.o.tol?.[d.k];
  e.addEventListener('change', v => { const f = v.target.dataset.tf; if (!f) return; tl = tolSet(tl, f, v.target.value); e.querySelector('.tolb').innerHTML = tolHTML(tl, 'data-mt', isAng(d.sym + d.name)); if (f === 'k') e.querySelector('.tolb input')?.focus(); }); e.addEventListener('keydown', v => { if (!v.target.dataset.tf) return; v.stopPropagation(); if (v.key === 'Enter') { v.target.blur(); go(); } if (v.key === 'Escape') no(); });
  const W = V.host.clientWidth, H = V.host.clientHeight; e.style.left = Math.max(114, Math.min(W - 114, d.at[0])) + 'px'; e.style.top = Math.max(56, Math.min(H - 60, d.at[1])) + 'px'; $('#dimLay').append(e); const inp = e.querySelector('input'); inp.focus({ preventScroll: true }); inp.select(); { const [t, c] = hintFor(T.get), h = e.querySelector('.hint'); h.textContent = t; h.className = 'hint ' + c; }
  const bad = v => { const i = d.o === d.f?.sk, no = d.f ? sizeNo(d.f, d.k, v, i) : ''; const h = e.querySelector('.hint'); if (no) { h.textContent = no; h.className = 'hint bad'; } return no; }; const go = () => { const v = inp.value.trim(); if (bad(v)) { inp.focus(); inp.select(); return; } try { evalExpr(v, scope()); } catch (er) { e.querySelector('.hint').textContent = er.message; e.querySelector('.hint').className = 'hint bad'; return; } e.remove(); if (tl) d.o.tol = { ...(d.o.tol || {}), [d.k]: tl }; else if (d.o.tol) { delete d.o.tol[d.k]; if (!Object.keys(d.o.tol).length) delete d.o.tol; } const only = JSON.stringify(d.o.tol ?? null) !== tol0 && v === was; setDim(d, v, true); if (only) drawDims(); buildActive(); }, was = T.get, live = v => { let ok = !bad(v); try { evalExpr(v, scope()); } catch (er) { ok = false; } if (ok) { setDim(d, v); scheduleBuild(220); } }, no = () => { e.remove(); if (dimTarget(d).get !== was) { setDim(d, was); buildActive(); } }; e.no = no;
  const step = n => { let x; try { x = +evalExpr(inp.value, scope()); } catch (er) { return; } inp.value = String(+(x + n * (d.sym === '°' || /angle/i.test(d.name) ? 1 : +dv('1', '0.05', doc().units))).toFixed(4)); live(inp.value); };
  e.onclick = ev => { const m = ev.target.closest('[data-m]')?.dataset.m; if (m === 'ok') go(); else if (m === 'pl') { try { inp.value = String(+evalExpr(inp.value, scope()).toFixed(6)); ev.target.remove(); e.querySelector('.hint').textContent = ''; live(inp.value); inp.focus(); inp.select(); } catch (er) { } } else if (m === 'no') no(); else if (m) step(+m); }; inp.onkeydown = ev => { if (ev.key === 'Enter') go(); if (ev.key === 'Escape') no(); if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') { ev.preventDefault(); step((ev.key === 'ArrowUp' ? 1 : -1) * (ev.shiftKey ? 10 : 1)); } ev.stopPropagation(); };
}
{ let pu = null; const lay = $('#dimLay'); // the arrow: pixels along the axis become millimetres. Past zero it turns the feature round
  lay.addEventListener('pointerdown', e => { const b = e.target.closest('.pull'); if (!b) return; e.preventDefault(); const q = pulls[+b.dataset.pull], raw = dimTarget(q.d).get; if (!/^-?[\d.]+$/.test(raw)) { toast('This size comes from a formula. Tap the number to edit it'); return; } lay.setPointerCapture(e.pointerId); pu = { q, x: e.clientX, y: e.clientY, v: q.d.v, dir: q.dir, k: V.mmPerPx(new THREE.Vector3(...q.P)) / q.k, flip: !!q.f.p.flip, id: e.pointerId, i: +b.dataset.pull }; });
  lay.addEventListener('pointermove', e => { if (!pu || e.pointerId !== pu.id) return; const [a, b] = pu.dir, l = a * a + b * b; if (l < 1e-4) return; const f = pu.q.f, d = pu.q.d, st = doc().units === 'in' ? 0.05 : pu.k < 0.12 ? +dv('0.1', '0.05', doc().units) : +dv('0.5', '0.05', doc().units), two = f.p.end === 'mid' || f.p.mid ? 2 : 1; let v = Math.round((pu.v + ((e.clientX - pu.x) * a + (e.clientY - pu.y) * b) / l * pu.k * two) / st) * st; const neg = v < 0 && d.k === 'h' && two === 1; if (neg) v = -v; v = Math.max(st, v); const s = String(+v.toFixed(3)), key = s + neg; if (key === pu.s) return; pu.s = key; dimTarget(d).set(s); if (d.k === 'h' && f.type === 'extrude' && two === 1) f.p.flip = pu.flip !== neg; const box = $(`#props [data-k="${d.k}"]`); if (box) box.value = s; scheduleBuild(60); });
  const up = e => { if (!pu || e.pointerId !== pu.id) return; const m = pu.s; pu = null; if (m) { commit(); renderProps(); renderVars(); buildActive(); } }; lay.addEventListener('pointerup', up); lay.addEventListener('pointercancel', up);
}
{ let dr = null; const lay = $('#dimLay');
  lay.addEventListener('pointerdown', e => { const b = e.target.closest('.dim'); if (!b) return; { const l = lastTap, q = V.host.getBoundingClientRect(); if (l?.hit && performance.now() - l.t < 450 && Math.hypot(e.clientX - q.left - l.p[0], e.clientY - q.top - l.p[1]) < 26) { e.preventDefault(); lastTap = null; if (openHit(l.hit)) return; } } const d = dims[+b.dataset.i]; b.setPointerCapture(e.pointerId); dr = { d, i: +b.dataset.i, x: e.clientX, y: e.clientY, v: d.v, dir: d.dir, moved: false, num: /^-?[\d.]+$/.test(dimTarget(d).get), t: 0 }; });
  lay.addEventListener('pointermove', e => { if (!dr) return; const dx = e.clientX - dr.x, dy = e.clientY - dr.y; if (!dr.moved && Math.hypot(dx, dy) < 7) return; if (!dr.num) { dr = null; toast('This size comes from a formula. Tap it to edit'); return; } dr.moved = true; const l2 = dr.dir[0] ** 2 + dr.dir[1] ** 2; if (l2 < 100) return; const st = +dv('0.5', '0.05', doc().units); let v = dr.v * (1 + (dx * dr.dir[0] + dy * dr.dir[1]) / l2); v = Math.round(v / st) * st; if (dr.v > 0) v = Math.max(st, v); const s = String(+v.toFixed(3)); const live = dims[dr.i] || dr.d; if (live.el) live.el.firstChild.textContent = live.sym + s; if (s !== dr.s) { dr.s = s; dr.keep = dr.d; dimTarget(dr.d).set(s); scheduleBuild(90); } });
  const up = () => { if (!dr) return; const { d, moved, i } = dr; dr = null; if (moved) { commit(); renderProps(); renderVars(); buildActive(); } else if (dims[i]) editDim(dims[i]); }; lay.addEventListener('pointerup', up); lay.addEventListener('pointercancel', () => { if (dr?.moved) commit(); dr = null; });
}
$('#tPlanes').onclick = () => { P.space.planes = !P.space.planes; setSpace(); commit(); renderPartView(); };
$('#tBed').onclick = () => { P.space.bed = !P.space.bed; setSpace(); commit(); };
// ---------------- measure ----------------
// what each tapped thing belongs to, for measuring: the part's own model, and where it stands
const exactPart = pt => pt && pt.kind !== 'mesh' && !pt.doc.features.some(f => f.type === 'stl' && !f.off);
let onlyK = null; const only = v => { if (v === undefined) return onlyK; onlyK = v; const b = $('#stOnly'); b.style.display = v ? '' : 'none'; b.textContent = v ? `${{ edge: 'Edges', point: 'Corners', face: 'Faces' }[v]} only ✕` : ''; document.querySelectorAll('[data-only]').forEach(x => x.setAttribute('aria-pressed', String((x.dataset.only || null) === v))); return v; };
// pick only one kind of thing: a finger has no E, V, X keys
const onlyBar = () => `<div class="onlyb" role="group" aria-label="What to pick">${[['', 'Any'], ['face', 'Face'], ['edge', 'Edge'], ['point', 'Corner'], ['behind', 'Behind']].map(([k, l]) => `<button type="button" ${k === 'behind' ? 'title="Take the next face under the spot you just tapped" ' : ''}data-only="${k}" aria-pressed="${(k || null) === onlyK}">${l}</button>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-only]'); if (b) { if (b.dataset.only === 'behind') goBehind(); else only(b.dataset.only || null); } });
// the face wanted is covered by another one: take the next one under the same spot
let under = null;
function goBehind() {
  if (!under) { toast('Tap where it is first. Behind then takes what is covered there'); return; } if (under.L.length < 2) { toast('There is nothing behind that spot'); return; }
  under.n = (under.n + 1) % under.L.length; if (!under.n) toast('Back at the front one'); if (!onlyK) only('face'); const h = under.L[under.n];
  if (under.pose && MU.on) { toPoses(under.pose); applyPats(); place(); } if (MU.on) MU.again(h); else if (MS.on) MS.again(h);
} $('#stOnly').onclick = () => only(null);
const MSwhere = id => { if (id == null) { const d = doc(); return exactPart(part()) && activeOut?.engine === 'exact' ? { doc: rollback == null ? d : { ...d, features: d.features.slice(0, rollback) }, meshes: meshesFor(d), T: null } : null; } const it = SB.leaf(id), pt = it && P.parts.find(p => p.id === it.part); return exactPart(pt) ? { doc: plainOn() ? docS(pt, it.cfg) : docFor(pt, it.cfg), meshes: meshesFor(pt.doc), T: ['x', 'y', 'z', 'rx', 'ry', 'rz'].map(k => +it[k] || 0) } : null; };
const MSw = id => MSwhere(id), MS = measure({ units: () => $('#stUnit').click(), cutOf: hit => hit.cap != null ? SEC.spec(hit.object.userData.id === 'part' ? null : MSw(hit.object.userData.id)?.T) : undefined, withCut: (d, c) => withCut(d, c), onlyBar, only, na, soon: (p, ms = 7000) => new Promise((res, rej) => { const t = setTimeout(() => { K.restart(); rej(new Error('slow')); }, ms); p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); }), $, esc, icon, V, K, L: (v, d) => L(v, d), UL, UF, inch: () => P.units === 'in', lenOf: x => lenOf(x), numOf: x => { try { return +evalExpr(x, resolveVars([], P.settings.fits).scope); } catch (e) { return NaN; } }, toast: m => toast(m), mode: () => mode,
  idOf: h => mode === 'asm' ? h.object.userData.id : null, nameOf: id => { const it = id && SB.leaf(id); return it ? itemName(it) : ''; },
  where: id => MSwhere(id),
  canEdit: () => mode === 'part' && rollback == null && exactPart(part()), doc: () => doc(), shared: () => P.settings.fits.shared || [], withShared: (sh, fn) => { if (!sh) return fn(); const was = P.settings.fits; P.settings.fits = { ...was, shared: sh }; const r = fn(); P.settings.fits = was; return r; },
  owner: async q => (await K.call({ kind: 'probe', doc: part().doc, q, tol: 0.5, opts: { meshes: meshesFor(part().doc) } })).hit?.owner, setDoc: d => { const pt = part(); for (const [i, f] of d.features.entries()) if (f.type === 'moveface' && !pt.doc.features[i]) f.name = `Move face ${pt.doc.features.filter(x => x.type === 'moveface').length + 1}`; pt.doc = d; if (P.asm) commit(); renderTree(); renderProps(); renderVars(); }, setShared: (i, x) => { P.settings.fits.shared[i].expr = x; commit(); renderVars(); }, rebuilt: () => buildActive(),
  store: make => { const o = mode === 'asm' ? P.asm : part(); return make ? o.meas ||= [] : o.meas; }, commit: () => commit(), changed: () => { $('#tMeas').classList.toggle('on', MS.on); SEC?.slim(); if (MS.on) { tapbar(null); if (narrow()) { MS.sheet = MS.sheet ?? sheet; setSheet('shut'); } } else if (MS.sheet != null) { const q = MS.sheet; MS.sheet = null; setSheet(q); } drawDims(); D?.hud?.(); },
  mate: async (t, h) => { MU.start(t); for (const q of h) await MU.tapped(q); } });
// an edge seen against something further back counts as tapped even from a pixel or two outside it
async function edgeOf(hit, e) {
  const n = V.nearer(e, hit); if (!n) return hit; const px = V.mmPerPx(n.point), t = e.pointerType === 'touch' ? 10 : 7;
  const pick = (h, x) => { const id = mode === 'asm' ? h.object.userData.id : null, it = id && SB.leaf(id), pt = id ? P.parts.find(p => p.id === it?.part) : part(); return exactPart(pt) ? { doc: id ? (plainOn() ? docS(pt, it.cfg) : docFor(pt, it.cfg)) : pt.doc, meshes: meshesFor(pt.doc), T: id ? ['x', 'y', 'z', 'rx', 'ry', 'rz'].map(k => +it[k] || 0) : null, q: h.point.toArray(), ...x } : null; };
  const a = pick(n, { tol: t * px, lim: { point: t * px, edge: t * px } }), b = pick(hit, { tol: 0.01, as: 'face' }); if (!a || !b) return hit;
  try { // not when the edge bounds the surface that was tapped: then the tap was meant for that surface
    const r = await K.call({ kind: 'gauge', picks: [a, b] }), i = r.items?.[0]; if (!i || i.as === 'face') return hit; if (!(r.gap > 1e-4)) return hit; const L = i.line || [], M = i.M, w = k => new THREE.Vector3(...[0, 4, 8].map(q => M[q] * L[k] + M[q + 1] * L[k + 1] + M[q + 2] * L[k + 2] + M[q + 3])); let at = n.point, best = Infinity; for (let k = 0; k + 5 < L.length; k += 6) { const c = new THREE.Line3(w(k), w(k + 3)).closestPointToPoint(n.point, true, new THREE.Vector3()), d = c.distanceTo(n.point); if (d < best) { best = d; at = c; } } return { ...n, point: at };
  } catch (x) { return hit; }
}
async function measureTap(hit) { const id = mode === 'asm' ? hit.object.userData.id : null, it = id && SB.leaf(id); if (!exactPart(id ? P.parts.find(p => p.id === it?.part) : part()) || (mode === 'part' && activeOut?.engine !== 'exact')) { $('#measBox').classList.add('show'); measOld(hit); return; } $('#measBox').classList.remove('show'); MS.tap(hit); }
function measOld(hit) {
  if (measPts.length >= 2) { measPts = []; V.clearMeasure(); } measPts.push(hit.point.clone()); V.marker(hit.point, 4 * V.mmPerPx(hit.point));
  if (measPts.length === 2) { const [a, b] = measPts; V.line(a, b); $('#measBox').innerHTML = `Distance ${L(a.distanceTo(b), 3)} ${UL()}<br>ΔX ${L(Math.abs(b.x - a.x), 3)}  ΔY ${L(Math.abs(b.y - a.y), 3)}  ΔZ ${L(Math.abs(b.z - a.z), 3)}`; } else $('#measBox').textContent = 'Point 1 set. Tap a second point.';
}

// ---------------- mode + tabs ----------------
const MODES = { part: 'part', asm: 'asm', assembly: 'asm', dwg: 'dwg', drawing: 'dwg', bom: 'bom' };
function setMode(m) {
  if (!MODES[m]) { console.warn(`There is no screen called “${m}”. Use part, asm, dwg or bom`); return; } const was = mode; m = MODES[m];
  mode = m; document.body.className = 'm-' + m + ' ' + sheet + (K.up ? ' booting' : '');
  for (const b of $('#modes').children) b.classList.toggle('on', b.dataset.m === m);
  $('#partSel').style.display = $('#bNewPart').style.display = m === 'part' ? '' : 'none';
  tabs(); if (MS.on) MS.stop(); if (ST.on) ST.stop(); measReset(); closeDim(); want = null; needPlane = false; tapbar(null); ribbon(); if (m !== 'part') { V?.setPlanes(false); drawDims(); }
  if (m === 'dwg' && was === 'part') sheetFor(part());
  if (m === 'part') { needFit = true; renderTree(); renderProps(); renderVars(); buildActive(true); }
  if (m === 'asm') { needFit = true; renderAsm(); if (P.asm.mates?.length) solveMates(); } else if (V) { V.moveMode = false; $('#tMove').classList.remove('on'); }
  if (m === 'dwg') { if (isAsmSrc(P.dwg.src) ? !SB.asmOf(null).items.length : !P.parts.some(p => p.id === String(P.dwg.src).split('|')[0])) drawOf(P.active); renderDwg(); }
  if (m === 'bom') renderBom(); K.pump(); SEC?.show(); V?.hi([], 'clG'); thinCard();
}
let activeTab = {};
function tabs() {
  const panes = $$('.pane').filter(p => p.dataset.m === mode && !p.classList.contains('pconly'));
  const cur = activeTab[mode] || tabFor[mode]; if (D?.S.on) { D.tabs(cur); return; } document.body.classList.toggle('propopen', cur === 'edit' && mode === 'part');
  const lone = panes.length === 1; $('#tabs').innerHTML = panes.map(p => `<button data-t="${p.dataset.p}" class="${p.dataset.p === cur ? 'on' : ''}">${p.dataset.t}</button>`).join('') + `<button id="grab" aria-label="${sheet === 'shut' ? 'Open panel' : sheet === 'tall' ? 'Close panel' : 'Taller panel'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="${sheet === 'tall' ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'}"/></svg></button>`;
  $('#tabs').style.display = lone && !narrow() ? 'none' : '';
  for (const p of $$('.pane')) { p.classList.toggle('vis', p.dataset.m === mode); p.classList.toggle('on', p.dataset.p === cur || panes.length === 1); }
}
// phone panel: shut, half or tall. It never moves by itself unless something needs filling in
let sheet = '';
function setSheet(s) { sheet = s; document.body.classList.remove('shut', 'tall'); if (s) document.body.classList.add(s); tabs(); }
function showTab(t) { activeTab[mode] = t; if (sheet === 'shut' && narrow()) sheet = ''; setSheet(sheet); }
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'grab') { setSheet(sheet === 'shut' ? '' : sheet === '' ? 'tall' : 'shut'); return; } if (narrow() && b.classList.contains('on') && sheet !== 'shut') { setSheet('shut'); return; } showTab(b.dataset.t); };
$('#dZoom').onclick = () => { SH.zoom(SH.Z > 1.3 ? 1 : 2.6); if (SH.Z === 1) $('#sheetWrap').scrollTo(0, 0); };
{ // keep the box being typed in above the phone's keyboard
  const vv = window.visualViewport; let up = false; const kb = () => { if (!narrow() || document.documentElement.classList.contains('sketching')) return; const now = window.innerHeight - vv.height > 120 && vv.scale < 1.05; const B = document.body; B.classList.toggle('kbup', now); B.style.height = now ? vv.height + 'px' : ''; B.style.top = now ? vv.offsetTop + 'px' : ''; if (now && !up) document.activeElement?.scrollIntoView?.({ block: 'center' }); up = now; }; vv?.addEventListener('resize', kb); vv?.addEventListener('scroll', kb);
}
$('#modes').onclick = e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); };

function renderPartSel() {
  $('#partSel').innerHTML = P.parts.map(p => `<option value="${esc(p.id)}" ${p.id === P.active ? 'selected' : ''}>${esc(cfgLabel(p))}</option>`).join('');
}
function setActive(id) { P.active = id; sel = null; rollback = null; needFit = true; activeOut = null; commit(); renderPartSel(); renderTree(); renderProps(); renderVars(); renderCheck(); buildActive(); }
$('#partSel').onchange = e => setActive(e.target.value);
// the part's own card: name, number, material, colour, and copying or removing it
// the mirror image of a part, as a part of its own that follows the first
const FM = filmui({ esc, modal, toast, V: () => V, mode: () => mode, still: v => { document.body.classList.toggle('filming', v); if (!v) { V.render(); drawDims(); } }, moving: () => !!playing || asmX.playing, wide: () => V.wide(), moves: () => [...(P.asm.items.length > 1 ? [{ k: 'ex', l: 'Going apart and together again' }] : []), ...(P.asm.mates || []).map((m, i) => ({ m, i })).filter(({ m }) => !m.sup && !m.bad && (m.type === 'gear' || motion(m))).map(({ m, i }) => ({ k: 'm' + i, l: `${MATES[m.type][0]}: ${mateNames(m)}` }))], play: k => { if (k === 'ex') asmX.play(); else playMate(+k.slice(1)); }, save: (b, x) => saveFile((mode === 'asm' ? P.name || 'assembly' : part().name).replace(/[^\w\- ]+/g, '').trim() + x, b, toast) });
const SPL = splitui({ $, esc, modal, toast, UF: () => unitK(DU()), UL: DU, snug: () => { const v = P.settings.fits?.snug; return v == null || String(v).trim() === '' || !isFinite(+v) ? null : +(+v / UF()).toFixed(4); }, part: () => part(), box: () => activeOut?.stats?.bb && { min: [...activeOut.stats.bb.min], max: [...activeOut.stats.bb.max] }, num: s => lenOf(s) / UF(), srcOf: pt => pt.id + (cfgs(pt).length > 1 ? '|' + activeCfg(pt) : ''),
  cut: async (axis, pos) => { const pt = part(), r = await K.call({ kind: 'project', items: [{ i: 0, key: keyOf(pt), doc: docFor(pt), meshes: meshesFor(pt.doc), places: [[0, 0, 0, 0, 0, 0]] }], views: [{ name: 'section', axis, pos, whole: [] }] }); return r?.views?.section?.sec; },
  add: L => { const pt = part(), N = L.map(({ name, doc }) => { const c = newPart(name, doc); c.color = pt.color; c.colSet = pt.colSet; c.material = pt.material; P.parts.push(c); return c; }); commit(); setActive(N[0].id); setMode('part'); toast(`Made ${N.map(c => c.name).join(' and ')}. Both follow ${pt.name}.`); } });
const FLT = flatui({ esc, modal, toast, UF: () => unitK(DU()), UL: DU, commit, part: () => part(), save: (n, t) => saveFile(n.replace(/[^\w\-., ]+/g, ''), new Blob([t], { type: 'application/dxf' }), toast), unfold: async k => { const pt = part(), r = await K.call({ kind: 'unfold', doc: docFor(pt), meshes: meshesFor(pt.doc), k }); if (r.unavailable) throw new Error('This needs the exact engine'); return r.flat; }, add: (name, doc) => { const pt = part(), c = newPart(name, doc); c.color = pt.color; c.material = pt.material; P.parts.push(c); commit(); setActive(c.id); setMode('part'); toast(`Made ${name}. It keeps this shape if the bent part changes.`); } });
// about the centre of mass: along X, Y and Z, and the principal ones
async function inertiaOf(pt) { const box = $('#inRes'); box.innerHTML = '<p class="note">Working…</p>'; try { const r = await K.call({ kind: 'inertia', doc: docFor(pt), meshes: meshesFor(pt.doc) }); if (r.unavailable) throw new Error('This needs the exact engine'); const d = +matOf(pt.material).d || 0, k = d ? d * 1e-6 : 1, g = v => { const x = v * k; return Math.abs(x) >= 1e5 || (x && Math.abs(x) < 1e-3) ? x.toExponential(4) : String(+x.toPrecision(6)); }, un = d ? 'kg·mm²' : 'mm⁵, times the density', gy = v => fx(Math.sqrt(v / r.v) / UF(), UF() > 1 ? 4 : 2) + ' ' + UL(), I = [r.M[0], r.M[4], r.M[8]]; box.innerHTML = `<dl class="stats">${['X', 'Y', 'Z'].map((a, i) => `<dt>About ${a}</dt><dd>${g(I[i])}</dd>`).join('')}${r.main.map((m, i) => `<dt>${['Smallest', 'Middle', 'Largest'][i]}</dt><dd>${g(m.v)}</dd>`).join('')}<dt>Radius of gyration X, Y, Z</dt><dd>${I.map(gy).join(', ')}</dd></dl><p class="note">In ${un}, through the centre of mass${d ? `, for solid ${esc(pt.material)}` : ''}.</p>`; } catch (e) { box.innerHTML = `<div class="errbox">${esc(e.message)}</div>`; } }
function oppHand(pt) { if (pt.kind === 'mesh') { toast('An imported mesh cannot be mirrored this way'); return; } const c = newPart(pt.name + ' (opposite hand)', partDoc([], [feat('part', pt.name, 'add', { src: pt.id + (cfgs(pt).length > 1 ? '|' + activeCfg(pt) : ''), mir: 'YZ' })], DU())); c.color = pt.color; c.colSet = pt.colSet; c.material = pt.material; P.parts.push(c); commit(); setActive(c.id); setMode('part'); toast('It follows ' + pt.name + ' when that changes'); }
function delPart(pt) {
  const kid = P.parts.find(p => p !== pt && fromParts(p).has(pt.id)), used = SB.every().filter(i => i.part === pt.id).length; if (P.parts.length < 2) { toast('A project needs at least one part'); return false; }
  if (kid) { toast(`${kid.name} is made from this part. Delete that one first`); return false; } if (used) { toast(`${pt.name} is still used in the assembly. Remove it there first`); return false; }
  P.parts = P.parts.filter(p => p !== pt); P.active = P.parts[0].id; commit(); setActive(P.active); setMode('part'); toast(pt.name + ' deleted. Undo brings it back'); return true;
}
// the name in the tree becomes a box
function renamePart(at) {
  const pt = part(), i = document.createElement('input'); if (!at) return; i.className = 'ren'; i.value = pt.name; at.replaceWith(i); i.focus(); i.select(); let done = false;
  const end = ok => { if (done) return; done = true; const v = i.value.trim(); if (ok && v && v !== pt.name) { pt.name = v; commit(); renderPartSel(); renderCheck(); } renderTree(); };
  i.onblur = () => end(true); i.onclick = i.ondblclick = e => e.stopPropagation(); i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } if (e.key === 'Escape') end(false); };
}
function partCard() {
  const pt = part(), used = SB.every().filter(i => i.part === pt.id).length, f = (id, l, v, x = '') => `<div class="f"><label for="${id}">${l}</label><input id="${id}" value="${esc(v || '')}" ${x} autocomplete="off"></div>`;
  modal('This part', f('ptName', 'Name', pt.name) + f('ptNo', 'Part number', pt.partNo) + `<div class="f"><label for="ptMat">Material</label><select id="ptMat">${matOpts(pt.material)}</select></div><div class="f"><label for="ptCol">Colour</label><input type="color" id="ptCol" value="${esc(pt.color || '#8fa3b8')}"></div>` + f('ptNote', 'Note', pt.note) + `<div class="acts" style="margin-top:12px"><button class="btn pri" id="ptOk">OK</button><button class="btn" id="ptDup">Duplicate part</button><button class="btn" id="ptOpp">Opposite-hand part</button><button class="btn" id="ptDel" style="color:var(--cut)" ${P.parts.length < 2 ? 'disabled' : ''}>Delete part</button></div>${used ? `<p class="note">Used ${used} time${used > 1 ? 's' : ''} in the assembly.</p>` : ''}`, (e, close) => {
    const id = e.target.id, take = () => { const n = $('#ptName').value.trim(); if (n) pt.name = n; pt.partNo = $('#ptNo').value.trim(); if ($('#ptMat').value !== pt.material) setMat(pt, $('#ptMat').value); if ($('#ptCol').value !== pt.color) { pt.color = $('#ptCol').value; pt.colSet = true; } pt.note = $('#ptNote').value.trim(); };
    const show = () => { renderPartSel(); if (mode === 'part') { renderTree(); renderCheck(); renderPartView(); } else if (mode === 'bom') renderBom(); };
    if (id === 'ptOk') { take(); close(); commit(); show(); } if (id === 'ptDup') { take(); const c = JSON.parse(JSON.stringify(pt)); c.id = uid(); c.name = pt.name + ' copy'; if (blobs[pt.id]) blobs[c.id] = blobs[pt.id]; P.parts.push(c); close(); commit(); setActive(c.id); setMode('part'); }
    if (id === 'ptOpp') { take(); close(); oppHand(pt); }
    if (id === 'ptDel') { if (delPart(pt)) close(); }
  }); setTimeout(() => { const i = $('#ptName'); if (i && !matchMedia('(pointer:coarse)').matches) { i.focus(); i.select(); } }, 60);
}
$('#bNewPart').onclick = () => { const p = newPart('Part ' + (P.parts.length + 1), partDoc([], [], DU())); P.parts.push(p); setActive(p.id); setMode('part'); };

// ---------------- feature tree ----------------
// step through how the part was built, one feature at a time
let stepping = 0;
function stepTo(n) { const fs = doc().features; n = Math.max(1, Math.min(fs.length, n)); rollback = n >= fs.length ? null : n; sel = rollback == null ? null : fs[n - 1].id; tapbar(null); renderTree(); renderProps(); return buildActive(); }
$('#tree').addEventListener('click', async e => {
  const k = e.target.closest('[data-step]')?.dataset.step; if (!k) return; e.stopImmediatePropagation(); const n = doc().features.length, at = rollback ?? n; if (stepping) { stepping = 0; if (k === 'play') { renderTree(); return; } }
  if (k !== 'play') { stepTo({ first: 1, back: at - 1, next: at + 1, last: n }[k]); return; }
  const run = stepping = Date.now(), pid = P.active; for (let i = at >= n ? 1 : at; i <= n; i++) { if (stepping !== run || mode !== 'part' || P.active !== pid) return; if (i === n) stepping = 0; const t = performance.now(); await stepTo(i); await new Promise(r => setTimeout(r, Math.max(150, 800 - (performance.now() - t)))); }
}, true);
function renderTree() {
  const pt = part(); const ul = $('#tree');
  if (pt.kind === 'mesh') { ul.innerHTML = `<li class="sel">${icon('stl')}<span class="nm">${esc(pt.name)}</span><span class="op">mesh</span></li><p class="note">Imported body, shown as a reference mesh. Make it editable to add or cut features.</p><button class="btn" id="bEditable" style="margin-top:6px">Make editable</button>`; $('#bEditable').onclick = makeEditable; return; }
  const fs = pt.doc.features; const out = activeOut || {};
  const head = [['XZ', 'Front Plane'], ['XY', 'Top Plane'], ['YZ', 'Right Plane']].map(([k, n]) => `<li class="ref" data-plane="${k}">${icon('plane')}<span class="nm">${n}</span></li>`).join('') + `<li class="ref" data-origin>${icon('origin')}<span class="nm">Origin</span></li>`;
  if (!fs.length) { ul.innerHTML = (D?.S.on ? `<li class="ref root" data-n="part" title="Name, number, material">${icon('part')}<span class="nm">${esc(pt.name)}</span></li>` : '') + head + `<p class="note" style="margin-top:0">Empty part. Tap a plane in the view, or start here:</p><div class="startp"><button class="btn" data-start="XY">Top</button><button class="btn" data-start="XZ">Front</button><button class="btn" data-start="YZ">Right</button></div><p class="note">Draw a shape on a plane, then give it a depth. Add has boxes, cylinders and every other tool; File has templates.</p>`; return; }
  const at = rollback ?? fs.length, hb = (k, l, d, off) => `<button class="btn" data-step="${k}" aria-label="${l}" ${off ? 'disabled' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></button>`;
  const hist = `<div class="hist">${hb('first', 'First step', 'M18 6l-7 6 7 6 M7 6v12', at <= 1)}${hb('back', 'Back one step', 'M15 6l-7 6 7 6', at <= 1)}<span><b>Step ${at} of ${fs.length}</b>${at ? esc(fs[at - 1].name) : 'Nothing built yet'}</span>${hb('play', stepping ? 'Stop' : 'Play the build', stepping ? 'M8 6v12 M16 6v12' : 'M8 5l11 7-11 7z')}${hb('next', 'Forward one step', 'M9 6l7 6-7 6', rollback == null)}${hb('last', 'Last step', 'M6 6l7 6-7 6 M17 6v12', rollback == null)}</div>`;
  if (D?.S.on) { D.tree(ul, hist); return; }
  ul.innerHTML = hist + head + fs.map((f, i) => {
    const err = out.errors?.[f.id], wrn = !err && !f.off && out.warns?.[f.id]; const ms = out.timing?.[f.id];
    const rolled = rollback != null && i >= rollback;
    const opL = f.op === 'cut' ? 'cut' : f.op === 'intersect' ? 'common' : f.op === 'add' ? '' : '';
    return `<li data-id="${f.id}" class="${f.id === sel ? 'sel' : ''} ${f.off ? 'off' : ''} ${rolled ? 'rolled' : ''}">${icon(f.type)}<span class="nm">${esc(f.name)}</span>${ms > 400 ? `<span class="ms">${(ms / 1000).toFixed(1)} s</span>` : ''}${opL ? `<span class="op ${f.op}">${opL}</span>` : ''}${err || wrn ? `<span class="err${wrn ? ' wrn' : ''}" role="img" aria-label="${esc(err || wrn)}" title="${esc(err || wrn)}"></span>` : ''}<button class="ib" data-menu="${f.id}" aria-label="Feature menu"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button></li>${rollback === i + 1 ? '<div class="rollbar" title="Rolled back here"></div>' : ''}`;
  }).join('') + (rollback != null ? '<button class="btn" id="bRollFwd" style="margin-top:8px;width:100%">Roll forward to end</button>' : '');
  const rf = $('#bRollFwd'); if (rf) rf.onclick = () => { rollback = null; renderTree(); buildActive(); };
}
$('#tree').onclick = e => {
  const pl = e.target.closest('[data-plane]'); if (pl) { const k = pl.dataset.plane; if (want) { tapDo(endWant(), { plane: k }); return; } needPlane = true; renderPartView(); tapbar({ plane: k, name: { XZ: 'Front', XY: 'Top', YZ: 'Right' }[k] }); needPlane = false; return; }
  if (e.target.closest('[data-origin]')) { V?.view('fit'); return; }
  const st = e.target.closest('[data-start]'); if (st) { if (want) tapDo(endWant(), { plane: st.dataset.start }); else startSketch({ plane: st.dataset.start }); return; }
  const m = e.target.closest('[data-menu]'); if (m) { e.stopPropagation(); featMenu(m.dataset.menu, m); return; }
  const li = e.target.closest('li[data-id]'); if (!li) return;
  sel = li.dataset.id; renderTree(); renderProps(); tapbar(null); scheduleBuild(0); if (narrow()) showTab('edit');
};
function featMenu(id, anchor) {
  const fs = doc().features; const i = fs.findIndex(f => f.id === id); const f = fs[i];
  menu(anchor, [
    ['Edit', () => { sel = id; renderTree(); renderProps(); scheduleBuild(0); if (narrow()) showTab('edit'); }],
    [f.off ? 'Unsuppress' : 'Suppress', () => { f.off = !f.off; commit(); renderTree(); buildActive(); }],
    ['Move up', () => moveF(i, i - 1)],
    ['Move down', () => moveF(i, i + 1)],
    ['Duplicate', () => dupFeature(f)],
    ['Save to the library…', () => LB.save(f.id)],
    ['Roll back to here', () => { rollback = i + 1; renderTree(); buildActive(); }],
    ['Delete', () => delFeature(id)]
  ]);
}
function dupFeature(f) { const fs = doc().features; const c = JSON.parse(JSON.stringify(f)); c.id = uid(); c.name = f.name + ' copy'; if (blobs[f.id]) blobs[c.id] = blobs[f.id]; fs.splice(fs.indexOf(f) + 1, 0, c); sel = c.id; commit(); renderTree(); renderProps(); buildActive(); }
// steps that will not work any more without this one: they name it, sit on it, or need a solid that nothing else makes
function leansOn(id) {
  const fs = doc().features, i = fs.findIndex(f => f.id === id), out = []; if (i < 0) return out; const gone = new Set([id]); let solid = false;
  for (const f of fs) { if (gone.has(f.id) || f.off) continue; const makes = DEFS[f.type]?.solid && (f.op || 'add') === 'add', on = [...gone].some(g => usesF(f, g)); if (on || (fs.indexOf(f) > i && !solid && !makes && f.type !== 'plane')) { gone.add(f.id); out.push(f); } else if (makes) solid = true; }
  return out;
}
function delFeature(id) {
  const f = fOf(id); if (!f) return; const need = leansOn(id); D?.closeCtx?.(); if (!need.length) { dropFeatures([id]); return; }
  modal('Delete ' + f.name + '?', `<p style="margin-top:0">${need.length > 1 ? 'These steps need' : 'This step needs'} it and will not work without it:</p><ul class="lean">${need.map(q => `<li>${icon(q.type, 'ic')} ${esc(q.name)}</li>`).join('')}</ul><div class="acts"><button class="btn pri" data-dl="all">Delete ${need.length > 1 ? 'them all' : 'both'}</button><button class="btn" data-dl="one">Delete only ${esc(f.name)}</button><button class="btn" data-close>Cancel</button></div>`, (e, close) => { const k = e.target.closest('[data-dl]')?.dataset.dl; if (!k) return; close(); dropFeatures(k === 'all' ? [id, ...need.map(q => q.id)] : [id]); if (k === 'one') toast(`${need.map(q => q.name).join(', ')} ${need.length > 1 ? 'need' : 'needs'} a new place to stand. Undo brings ${f.name} back`); });
}
function dropFeatures(ids) {
  const fs = doc().features; for (const id of ids) { const i = fs.findIndex(f => f.id === id); if (i < 0) continue; fs.splice(i, 1); for (const f of fs) { if (f.p.refs) f.p.refs = f.p.refs.filter(q => q !== id); if (f.p.ref === id) f.p.ref = f.p.refs?.length ? f.p.refs.shift() : ''; } if (sel === id) sel = null; }
  if (rollback != null && rollback > fs.length) rollback = null; commit(); renderTree(); renderProps(); buildActive();
}
// items: [words, what to do, { i: picture, k: shortcut, on: tick, off: greyed, bad: red }] or null for a line. anchor: a button or a point
function menu(anchor, items, side) {
  closeMenu(); const m = document.createElement('div'); m.className = 'menu'; m.id = 'menu'; m.setAttribute('role', 'menu'); const pics = items.some(it => it?.[2]), pt = !anchor.getBoundingClientRect;
  m.innerHTML = items.map((it, i) => { if (!it) return '<hr>'; const o = it[2] || {}; return `<button role="menuitem" data-i="${i}" class="${o.bad ? 'bad' : ''}" ${o.off ? 'disabled' : ''}>${pics ? `<i class="pc">${o.on ? '✓' : o.i ? icon(o.i, '') : ''}</i>` : ''}<span>${esc(it[0])}</span>${o.k ? `<kbd>${esc(o.k)}</kbd>` : ''}</button>`; }).join('');
  document.body.append(m); const r = pt ? { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y } : anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.max(6, Math.min(innerWidth - mw - 6, side === 'left' || pt ? r.left : r.right - mw)) + 'px'; m.style.top = (r.bottom + mh + 6 > innerHeight ? Math.max(6, pt ? innerHeight - mh - 6 : r.top - mh - 4) : r.bottom + (pt ? 2 : 4)) + 'px';
  m.onclick = e => { const b = e.target.closest('button'); if (!b) return; closeMenu(); items[+b.dataset.i][1](); };
  setTimeout(() => document.addEventListener('pointerdown', outside), 0);
}
function outside(e) { if (!e.target.closest('#menu')) closeMenu(); }
function closeMenu() { $('#menu')?.remove(); document.removeEventListener('pointerdown', outside); }

// ---------------- add feature ----------------
let modalEl = null;
function askText(label, value, done) { const el = modal(label, `<div class="f"><input id="askT" value="${esc(value || '')}" aria-label="${esc(label)}"></div><div class="acts"><button class="btn pri" data-askok>OK</button></div>`, (e, close) => { if (e.target.closest('[data-askok]')) { const v = $('#askT').value; close(); done(v); } }); const i = $('#askT'); i.focus(); i.select(); i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-askok]').click(); } }; }
function modal(title, html, onClick) {
  if (!modalEl) { modalEl = document.createElement('div'); modalEl.className = 'modal'; modalEl.innerHTML = '<div class="card"><div class="hd"><h3></h3><button class="btn" data-close>Close</button></div><div class="bd"></div></div>'; document.body.append(modalEl); }
  modalEl.querySelector('.card').classList.remove('wide'); modalEl.querySelector('h3').textContent = title; modalEl.querySelector('.bd').innerHTML = html; modalEl.classList.add('show');
  modalEl.onclick = e => { if (e.target === modalEl || e.target.closest('[data-close]')) { modalEl.classList.remove('show'); return; } onClick && onClick(e, () => modalEl.classList.remove('show')); };
}
$('#bAdd').onclick = () => {
  if (meshOnly()) return;
  const html = GROUPS.map(g => `<div class="grp">${g}</div><div class="addgrid">${Object.entries(DEFS).filter(([, d]) => d.g === g && !d.noAdd).map(([t, d]) => `<button data-add="${t}">${icon(t, '')}${d.label}</button>`).join('')}</div>`).join('') + '<p class="note">New features go at the end of the tree. To insert one earlier, use Roll back to here first. Import STL or DXF from the File menu.</p>';
  modal('Add feature', html, (e, close) => { const b = e.target.closest('[data-add]'); if (b) { close(); addFeature(b.dataset.add); } });
};
function addFeature(type, init, quiet) {
  if (meshOnly()) return;
  const fs = doc().features; const n = fs.filter(f => f.type === type).length + 1;
  const uu = unitK(doc().units), f = feat(type, DEFS[type].label + ' ' + n, null); if (uu > 1) convertDoc({ units: 'mm', features: [f] }, doc().units, true); Object.assign(f.p, init?.p); if (init?.sk) f.sk = { ...f.sk, ...JSON.parse(JSON.stringify(init.sk)) }; if (init?.op) f.op = init.op;
  if (type === 'mirror' && sel && DEFS[fOf(sel)?.type]?.solid) f.p.ref = sel;
  else if (type === 'mirror' && fs.length > 1) { const q = fs[fs.length - 1]; if (DEFS[q.type]?.solid && !q.off) f.p.ref = q.id; }
  if (DEFS[type].g === 'Patterns' && type !== 'mirror') { const i = sel ? fs.findIndex(x => x.id === sel) : fs.length - 1; for (let k = i; k >= 0; k--) if (DEFS[fs[k]?.type]?.solid) { f.p.ref = fs[k].id; break; } }
  if (type === 'hole' && !f.p.end) f.p.end = 'all'; // a new hole goes through until told otherwise
  if (type === 'hole' || type === 'thread' || type === 'insert') { const st = activeOut?.stats; if (st && type !== 'thread') f.p.z = fx(st.bb.max[2] / uu, uu > 1 ? 4 : 2).replace(/\.?0+$/, ''); }
  if (type === 'labels' && activeOut?.stats) { const bb = activeOut.stats.bb, r = v => fx(v / uu, uu > 1 ? 3 : 1).replace(/\.0+$/, ''), q = [...fs].reverse().find(x => !x.off && (x.type === 'cylinder' || ['polygon', 'circle'].includes(x.sk?.shape))); f.op = 'cut'; f.p.z = r((bb.min[2] + bb.max[2]) / 2); if (q) { const flat = q.sk?.shape === 'polygon'; f.p.kind = flat ? 'flats' : 'round'; f.p.d = flat ? q.sk.across === 'flats' ? q.sk.d : String(+(evalExpr(q.sk.d, scope()) * Math.cos(Math.PI / evalExpr(q.sk.n, scope()))).toFixed(3)) : (q.sk ? q.sk.d : q.p.d); if (flat && /^\d+$/.test(String(q.sk.n))) { f.p.n = q.sk.n; f.p.list = Array.from({ length: +q.sk.n }, (_, i) => i).join(', '); if (+q.sk.n === 12) f.p.list = DEFS.labels.def.list; if (+q.sk.n === 7) f.p.list = 'MON, TUE, WED, THU, FRI, SAT, SUN'; } } { /* letters that fit */ const n = String(f.p.list).split(',').length, L = Math.max(...String(f.p.list).split(',').map(s => s.trim().length)), D = +evalExpr(f.p.d, scope()) || 0, one = Math.min(D * Math.tan(Math.PI / n) * 0.8 / L, (bb.max[2] - bb.min[2]) / uu * 0.55); if (one > 0) f.p.th = r(one * uu); } } /* starts on the drum that is there */
  if (type === 'rib' && activeOut?.stats) f.p.z = fx(activeOut.stats.bb.max[2] / uu + 5 / uu, uu > 1 ? 4 : 2).replace(/\.?0+$/, '');
  const i = rollback != null ? rollback : fs.length; closeSes(); ses = { id: f.id, undo: undoS.length, before: last, fresh: true };
  fs.splice(i, 0, f); if (rollback != null) rollback++;
  sel = f.id; if (quiet) { renderTree(); renderProps(); showTab('edit'); return f; } tapbar(null); commit(); renderTree(); renderProps(); buildActive(); showTab('edit');
  return f;
}

// ---------------- properties ----------------
function scope() { return resolveVars(doc().vars, P.settings.fits, doc().units).scope; }
const plainNum = s => /^-?\d*\.?\d+$/.test(s);
function hintFor(v) {
  const s = String(v ?? '').trim(); if (s === '' || plainNum(s)) return ['', ''];
  try { const v = +evalExpr(s, scope()).toFixed(4); return ['= ' + v + (hasUnit(s) && !/[°]|deg/.test(s) ? ' ' + (doc().units || 'mm') : ''), '']; } catch (e) { return [e.message, 'bad']; }
}
// A box shows its number. With a formula behind it there is a Σ, and the formula appears when the box is tapped, along with what its names stand for
function boxFor(raw, label) {
  const s = String(raw ?? '').trim(), [t, bad] = hintFor(s), ang = isAng(label), count = /instances|count|sides|teeth|number of|turns|rows|columns/i.test(label || ''); if (s === '' || bad) return { hint: bad ? esc(t) : '', bad: !!bad, show: '' };
  if (plainNum(s)) { const r = count ? s : ang ? na(+s) : nl(+s, doc().units); return { hint: '', show: +r !== +s ? r : '' }; }
  const sc = scope(), v = +evalExpr(s, sc), w = [...new Set(s.match(/[A-Za-z_]\w*/g) || [])].filter(n => typeof sc[n] === 'number' && n !== 'pi' && n !== 'inch').slice(0, 4), r = count ? String(+v.toFixed(3)) : ang ? na(v) : nl(v, doc().units), f = n => `${esc(n)} is ${+sc[n].toFixed(3)}`;
  return { show: 'Σ ' + r, hint: `<span class="fm">${esc(s)}</span><span class="eq">${esc(t)}${w.length ? '. ' + w.map(f).join(', ') : ''} <button type="button" class="lnk" data-plain="${+v.toFixed(6)}">Use ${r} instead</button></span>` };
}
const boxTrio = (k, v, label) => { const B = boxFor(v, label); return `<span class="nb"><input class="ex ${B.show ? 'fxd' : ''}" data-k="${k}" value="${esc(v)}" aria-label="${label}" autocomplete="off" spellcheck="false"><span class="nv" aria-hidden="true">${B.show}</span></span>`; };
function dressBox(inp) { const w = inp.parentElement, o = w?.querySelector(':scope > .nv'), h = w?.querySelector(':scope > .hint'); if (!o) return; const B = boxFor(inp.value, w.querySelector('label')?.textContent || inp.getAttribute('aria-label')); o.textContent = B.show; inp.classList.toggle('fxd', !!B.show); inp.classList.toggle('bad', !!B.bad && !h); if (h && (B.hint || h.dataset.auto)) { h.innerHTML = B.hint; h.className = 'hint' + (B.bad ? ' bad' : ''); h.dataset.auto = '1'; } }
// Settings sit in groups that fold. A group opens by itself when something in it is in use
const pgOpen = {};
const fieldsOf = f => f.type === 'lib' ? fieldsOfPiece(f.p.lib) : DEFS[f.type]?.fields || [];
function fieldsHTML(f, fields) {
  const p = { ...DEFS[f.type].def, ...f.p }; if (f.type === 'thread') p.fam = f.p.size === 'custom' ? 'custom' : f.p.fam || famOf(f.p.size) || 'mc'; if (f.type === 'hole' && !f.p.fam) p.fam = famOf(p.tsize) || 'mc'; if (f.p.mid === true && f.type === 'extrude') p.end = 'mid'; let h = '', g = null; const close = () => { if (g) h += '</div></details>'; g = null; };
  for (const fd of fields) {
    const [k, label, kind = 'e', opts, show, hint0] = fd, hint = typeof hint0 === 'function' ? hint0(p, f) : hint0;
    if (k === '#') { close(); if (kind && kind !== 'e' && !kind(p, f)) { g = false; continue; } const id = f.type + ':' + label, on = pgOpen[id] ?? !!(opts && opts(p, f)); h += `<details class="pg" data-pg="${esc(id)}" ${on ? 'open' : ''}><summary>${esc(label)}</summary><div>`; g = true; continue; }
    if (g === false || (show && !show(p, f))) continue; const o = typeof opts === 'function' ? opts(p, f) : opts;
    if (kind === 'i') { const v = p[k] || o[0][0], c = o.find(q => q[0] === v) || o[0]; h += `<div class="igl" id="lb_${k}">${esc(label)}: <b>${esc(c[1])}</b></div><div class="ig" role="radiogroup" aria-labelledby="lb_${k}">${o.map(q => `<button role="radio" aria-checked="${q[0] === c[0]}" class="${q[0] === c[0] ? 'on' : ''}" data-ik="${k}" data-iv="${q[0]}" title="${esc(q[1])}">${icon((k === 'kind' ? 'h_' : 'end_') + q[0], '')}<span>${esc(q[1]).replace(/Counter(?=[bs])/g, 'Counter&shy;')}</span></button>`).join('')}</div>`; continue; }
    if (kind === 'p') { const on = pickFor?.k === k; h += `<div class="f"><label>${esc(label)}</label><button class="btn pk ${on ? 'on' : ''} ${p[k] ? 'has' : ''}" data-pickf="${k}">${on ? (opts === 'vertex' ? 'Tap near a corner…' : opts === 'round' ? 'Tap a round face…' : 'Tap a face…') : p[k] ? 'Picked · change' : opts === 'vertex' ? 'Pick a corner' : opts === 'round' ? 'Pick a round face' : 'Pick a face'}</button></div>`; continue; }
    if (k === 'from' && p.from == null) p.from = 'plane'; if (kind === 's' && o && !o.some(q => q[0] === String(p[k] ?? ''))) { h += fieldHTML(k, label, 's', [[String(p[k] ?? ''), '— choose —'], ...o], p[k] ?? '', hint); continue; }
    if (fd[6] === 'planes') { h += fieldHTML(k, label, 's', o.concat(planeOpts(f)), p[k] ?? '', hint); continue; }
    if (kind === 'P') { const me = part(), L = P.parts.filter(q => q !== me && q.kind !== 'mesh' && !fromParts(q).has(me.id)).flatMap(q => cfgs(q).length > 1 ? cfgs(q).map(c => [q.id + '|' + c, cfgLabel(q, c)]) : [[q.id, q.name]]); h += fieldHTML(k, label, 's', [['', L.length ? '— pick —' : 'There is no other part yet'], ...L], p[k] ?? '', hint); continue; }
    if (kind === 'R') { const fs = doc().features, L = fs.slice(0, fs.indexOf(f)).filter(x => x.id !== p.ref && !x.off && (DEFS[x.type].solid || ['lpattern', 'cpattern', 'fpattern', 'mirror'].includes(x.type))), S = new Set(p[k] || []), n = L.filter(x => S.has(x.id)).length; if (!p.ref || p.ref === 'body' || !L.length) continue; h += `<details class="mdet refs" ${n || f._ro ? 'open' : ''}><summary>${esc(label)}${n ? ` ${n} more` : '…'}</summary>${L.map(x => `<label class="mchk"><input type="checkbox" data-refs="${esc(x.id)}" ${S.has(x.id) ? 'checked' : ''}> ${esc(x.name)}</label>`).join('')}</details>`; continue; }
    if (kind === 'r') { const fs = doc().features, me = fs.indexOf(f); h += fieldHTML(k, label, 's', (opts === 'body' ? [['body', 'Whole body so far']] : [['', '— pick —']]).concat(fs.slice(0, me).filter(x => DEFS[x.type].solid || ['lpattern', 'cpattern', 'fpattern', 'mirror'].includes(x.type)).map(x => [x.id, x.name])), p[k] ?? '', hint); continue; }
    h += fieldHTML(k, label, kind, o, p[k] ?? '', hint);
  }
  close(); return h;
}
function specOf(f, d, sc) { // a hole feature's sizes in mm
  const u = unitK(d.units), num = (v, l, raw) => { const x = +evalExpr(v, sc); return raw ? x : x * u; }, blank = v => String(v ?? '').trim() === '', thru = f.p.end ? f.p.end !== 'blind' : blank(f.p.depth);
  return holeSpec(f.p, num, blank, { comp: +evalExpr(d.holeComp || '0', sc) * u || 0, fit: n => +(P.settings.fits[n] || 0), depth: thru || blank(f.p.depth) ? 1000 : num(f.p.depth), through: thru });
}
// one entry per hole for the drawing's callouts: what it is and where it sits
function holeTags(d, out) {
  const sc = resolveVars(d.vars, P.settings.fits, d.units).scope, T = [];
  for (const f of d.features) if (f.type === 'hole' && !f.off) try { const s = specOf(f, d, sc), t = { d: s.tap?.port ? s.d : s.tap?.d ?? s.d, name: s.tap?.name || '', dep: s.tap?.dep || 0, bare: s.tap?.bare, taper: s.tap?.taper, port: s.tap?.port, sink: s.sink || null, cb: s.cb || null, thru: !s.len, len: s.len || 0 }, at = out?.holes?.[f.id]; if (at) for (const q of at) T.push({ ...t, f: f.id, x: q[0], y: q[1], z: q[2], nz: q[5], ax: [q[3], q[4], q[5]] }); else T.push(t); } catch (e) { }
  return T;
}
// what the hole or thread works out to, in words
function weldHTML(w, i) { const S = (k, l, L) => `<div class="f"><label>${l}</label><select data-wd="${i}" data-wk="${k}" aria-label="${l}">${L.map(([v, t]) => `<option value="${v}" ${w[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`, T = (k, l, h) => `<div class="f"><label>${l}</label><input data-wd="${i}" data-wk="${k}" aria-label="${l}" value="${esc(w[k] || '')}" placeholder="${h}"></div>`, C = (k, l) => `<label class="mchk"><input type="checkbox" data-wd="${i}" data-wk="${k}" ${w[k] ? 'checked' : ''}> ${l}</label>`;
  return `<div style="border-bottom:1px solid var(--line);padding:6px 0" data-dimrow="${i}">${S('k', 'Weld', [['fillet', 'Fillet'], ['square', 'Square butt'], ['v', 'V butt'], ['bevel', 'Bevel butt'], ['plug', 'Plug or slot']])}${S('side', 'Where', [['arrow', 'Arrow side'], ['other', 'Other side'], ['both', 'Both sides']])}${T('size', 'Size', '')}${T('len', 'Length, or length-pitch', 'all along')}${T('tail', 'Note at the tail', '')}${C('round', 'All around')}${C('site', 'Weld on site')}<p class="note">Below the line is the side the arrow touches, above it the other side (AWS style).</p><button class="btn" data-ddel="${i}" style="width:100%">Delete weld symbol</button></div>`; }
const cutF = v => fx(v / unitK(DU()), DU() === 'in' ? 3 : 1).replace(/\.0+$|(\.\d*?)0+$/, '$1');
function cutHTML(c) { const R = cutRows(c, cutF), tot = c.L.reduce((s, q) => s + q.n * q.len, 0); return `<div class="grp">Cut list</div><div id="cutBox"><table class="cutt"><tr><th>Qty</th><th>Length</th><th>Ends</th></tr>${R.map(r => `<tr><td>${r[0]}</td><td>${r[2]}</td><td>${esc(r[3])}</td></tr>`).join('')}</table><p class="note">${esc(R[0][1])}. ${cutF(tot)} ${DU()} in all, without saw cuts. Lengths are to the longest point.</p><button class="btn" id="cutCopy" style="width:100%">Copy the cut list</button></div>`; }
document.addEventListener('click', e => { if (e.target.closest('#cutCopy')) { const c = activeOut?.cuts?.[sel]; if (c) copyText([['Qty', 'Section', `Length (${DU()})`, 'Ends'], ...cutRows(c, cutF)].map(r => r.join('\t')).join('\n'), 'Cut list copied. Paste it into a sheet or a message'); } });
function sizeNote(f) {
  try {
    if (f.type === 'thread') { const t = f.p.size !== 'custom' && threadOf(f.p.size); return t ? `Ø${+t.D.toFixed(3)} mm, pitch ${+t.P.toFixed(3)} mm` + (t.fam !== 'mc' && t.fam !== 'mf' && t.fam !== 'tr' ? ` (${+(25.4 / t.P).toFixed(1)} per inch)` : '') : ''; }
    return f.type === 'hole' ? specOf(f, doc(), scope()).note || '' : '';
  } catch (e) { return ''; }
}
function fieldHTML(key, label, kind, opts, val, hint, pre = '') {
  const id = 'fld_' + pre + key;
  if (kind === 's') return `<div class="f"><label for="${id}">${label}</label><select id="${id}" data-${pre ? 'sk' : 'k'}="${key}">${opts.map(o => `<option value="${esc(o[0])}" ${String(val) === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`;
  if (kind === 'c') return `<div class="f"><label for="${id}">${label}</label><input type="checkbox" id="${id}" data-${pre ? 'sk' : 'k'}="${key}" ${val ? 'checked' : ''} style="width:22px;height:22px"></div>`;
  const B = kind === 't' ? { hint: '', show: '' } : boxFor(val, label);
  return `<div class="f ${kind === 't' ? '' : 'num'}"><label for="${id}">${label}</label><input id="${id}" class="ex ${B.show ? 'fxd' : ''}" data-${pre ? 'sk' : 'k'}="${key}" value="${esc(val)}" autocomplete="off" spellcheck="false" ${kind === 't' ? 'data-text="1"' : 'inputmode="text"'}><div class="hint ${B.bad ? 'bad' : ''}" data-h="${pre}${key}" ${B.hint ? 'data-auto="1"' : ''}>${B.hint || esc(hint || '')}</div>${kind === 't' ? '' : `<span class="nv" aria-hidden="true">${B.show}</span>`}</div>`;
}
let pickBy = 'edge'; // what one tap takes for a fillet or chamfer: an edge, all edges of a face, or one outline of it
async function roundFace(f, q, loop) {
  const i = doc().features.indexOf(f), id = f.id; let L; try { L = (await K.call({ kind: 'edgesRound', doc: { ...doc(), features: doc().features.slice(0, i) }, meshes: meshesFor(doc()), q, loop })).edges; } catch (e) { if (e.message !== 'cancelled') toast(e.message); return; } if (fOf(sel)?.id !== id) return; if (!L.length) { toast('That face has no sharp edges'); return; }
  const at = p => Array.isArray(p) ? p : p.mid, same = (a, b) => a && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-3, P = f.p.picks ||= [], miss = L.filter(m => !P.some(p => same(at(p), m))); if (miss.length) P.push(...miss); else f.p.picks = P.filter(p => !L.some(m => same(at(p), m))); commit(); renderProps(); buildActive(); toast(miss.length ? `${miss.length} edge${miss.length > 1 ? 's' : ''} added` : `${L.length} edge${L.length > 1 ? 's' : ''} taken off`);
}
let pickFor = null, needPlane = false;
const PICKS = { on: 'Tap a flat face to sit on', to: 'Tap the face to stop at', to2: 'Tap the face to stop at', vtx: 'Tap near a corner to stop level with it', vtx2: 'Tap near a corner to stop level with it', fpick: 'Tap where to start from', more: 'Tap the face where each hole goes', axp: 'Tap a round face: its axis is used', fa: 'Tap the first flat face', fb: 'Tap the second flat face', np: 'Tap the flat face where the size stays the same', tf: 'Tap a shaft or a hole, near the end the thread starts from' };
const pickBase = () => { if (!pickFor || pickFor.k === 'more') return null; const i = doc().features.findIndex(f => f.id === pickFor.id); return i < 0 ? null : rollback == null ? i : Math.min(i, rollback); };
function startPick(k, back) { const f = fOf(sel); if (!f) return; if (pickFor?.k === k) { endPick(); return; } if (!doc().features.indexOf(f) && k !== 'more') { toast('There is no solid to pick from yet'); return; } pickFor = { id: f.id, k, back, M: activeOut?.frame }; tapbar(null); renderProps(); buildActive(); if (narrow()) setSheet('shut'); pickBar(); }
function endPick(open = true) { const q = pickFor, f = q && fOf(q.id); if (f && q.back && !f.p[q.k]) { f.p[q.back[0]] = q.back[1]; commit(); } pickFor = null; // nothing picked: back to what it was
  tapbar(null); renderProps(); buildActive(); if (open && narrow()) showTab('edit'); }
function pickBar() { const b = $('#tapbar'); b.innerHTML = `<b>${PICKS[pickFor.k]}</b><button class="btn ${pickFor.k === 'more' ? 'pri' : ''}" data-tap="stop">${pickFor.k === 'more' ? 'Done' : 'Cancel'}</button>`; b.classList.add('show', 'ask'); b.style.left = b.style.top = ''; b.onclick = e => { if (e.target.closest('[data-tap]')) endPick(); }; }
async function pickHit(hit, q) {
  const f = fOf(pickFor.id), k = pickFor.k; if (!f) { pickFor = null; return; }
  if (hit?.plane) { if (k !== 'on') { toast(PICKS[k]); return; } setOnPlane(f, hit.plane); commit(); endPick(); return; } if (!hit) return;
  if (k === 'more') { const M = pickFor.M, u = unitK(doc().units); if (!M) return; const d = [0, 1, 2].map(i => hit.point.getComponent(i) - M[4 * i + 3]), l = [0, 1, 2].map(j => (M[j] * d[0] + M[4 + j] * d[1] + M[8 + j] * d[2]) / u); if (f.p.on?.round) { l[0] = 0; toast('Holes on a round face line up along it. A circular pattern takes them around'); } else if (Math.abs(l[2]) > 0.05 / u) { toast('Tap the same face as the first hole'); return; } const sc = scope(), o = ['x', 'y'].map(a => +evalExpr(f.p[a] || '0', sc)), st = +dv('0.5', '0.05', doc().units), s = [0, 1].map(j => +(Math.round((l[j] + o[j]) / st) * st).toFixed(4)); f.p.more = (String(f.p.more || '').trim() ? f.p.more.replace(/[;\s]*$/, '') + '; ' : '') + s.join(', '); commit(); renderProps(); buildActive(); pickBar(); return; }
  if (k === 'on') { f.p.on = { face: q }; if (['hole', 'plane'].includes(f.type) || f.sk?.shape === 'text') try { const r = await K.call({ kind: 'probe', doc: { ...doc(), features: doc().features.slice(0, doc().features.indexOf(f)) }, q: hit.point.toArray(), tol: 1, opts: { meshes: meshesFor(doc()) } }), h = r.hit; if (h && !h.flat && h.round) { h.n = hit.face?.normal.toArray(); sitRound(f, h, q); } } catch (e) { } }
  else if (k === 'tf') { try { const i = doc().features.indexOf(f), r = await K.call({ kind: 'probe', doc: { ...doc(), features: doc().features.slice(0, i) }, q: hit.point.toArray(), tol: 1, opts: { meshes: meshesFor(doc()) } }), h = r.hit; if (!h?.round) { toast('That face is not round. Tap a shaft or a hole'); return; } h.n = hit.face?.normal.toArray(); sitThread(f, h, q); } catch (e) { toast(e.message); return; } }
  else f.p[k] = q; commit(); endPick();
}
const sits = f => f.type !== 'plane' || (f.p.how || 'off') === 'off';
const planeOpts = f => { const fs = doc().features, me = fs.indexOf(f); return fs.slice(0, me < 0 ? fs.length : me).filter(x => x.type === 'plane').map(x => ['pl:' + x.id, x.name]); };
const byFace = t => ['shell', 'draft', 'thicken', 'moveface', 'delface', 'fpattern'].includes(t), picking = f => f && (['flange', 'fpattern'].includes(f.type) || (['fillet', 'chamfer'].includes(f.type) && (f.p.rule || 'pick') === 'pick') || (['shell', 'draft'].includes(f.type) && f.p.open === 'pick') || ['thicken', 'moveface', 'delface'].includes(f.type));
let propsOf = null; // whose settings the panel shows: another step starts at the top
function renderProps() {
  if (propsOf !== sel) { propsOf = sel; for (let e = $('#props'); e && e !== document.body; e = e.parentElement) if (e.scrollTop) e.scrollTop = 0; }
  const box = $('#props'); const pt = part();
  if (pt.kind === 'mesh') { box.innerHTML = '<h2>Imported body</h2><p class="note">Reference mesh from a STEP, IGES or STL file. Press Make editable in the feature tree to use it as the base of a feature-built part.</p>'; return; }
  syncSes(); const f = fOf(sel); if (!f && D?.S.on && !D.S.two && activeTab.part === 'edit') showTab('tree');
  if (!f) { box.innerHTML = `<h2>Settings</h2><p class="note">Select a feature in the tree to edit it, or start with one of these.</p><div class="addgrid" style="margin-top:10px">${['extrude', 'revolve', 'box', 'cylinder', 'hole', 'thread'].map(t => `<button data-quick="${t}">${icon(t, '')}${DEFS[t].label}</button>`).join('')}</div>`; return; }
  const d = DEFS[f.type]; const p = f.p, X = (d2, w = 2.2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${d2}"/></svg>`;
  let h = `<div class="phead"><h2>${icon(f.type, 'ic')}<input id="pName" value="${esc(f.name)}" aria-label="Name" spellcheck="false" autocomplete="off"></h2><div class="pact"><button class="btn ok" id="pOk" title="OK (Enter)">${X('M5 13l5 5L19 7', 2.6)}<span>OK</span></button><button class="btn no" id="pNo" title="Cancel (Esc)">${X('M6 6l12 12M18 6L6 18', 2.6)}<span>Cancel</span></button><button class="btn ${showTool ? 'on' : ''}" id="pEye" aria-pressed="${showTool}" title="Colour what this step adds or removes">${icon(showTool ? 'eye' : 'eyeOff', '')}<span>Preview</span></button></div></div>`;
  if (d.solid && !d.fixedOp && !p.tf) {
    const ops = d.threadOps ? [['add', 'External'], ['cut', 'Internal']] : [['add', 'Add'], ['cut', 'Cut'], ['intersect', 'Common']];
    h += `<div class="seg" id="pOp" style="margin:8px 0">${ops.map(o => `<button data-op="${o[0]}" class="${f.op === o[0] ? 'on' : ''} ${o[0] === 'cut' ? 'cut' : ''}">${o[1]}</button>`).join('')}</div>`;
  }
  const err = activeOut?.errors?.[f.id]; if (err) h += `<div class="errbox">${esc(err)}</div>`; else if (activeOut?.warns?.[f.id]) h += `<div class="errbox warn">${esc(activeOut.warns[f.id])}</div>`;
  if (d.sketch) {
    const s = f.sk;
    h += `<div class="grp">Sketch profile${d.revolve ? ' (X = radius, Y = height)' : ''}</div>` + fieldHTML('shape', 'Shape', 's', SHAPE_OPTS.filter(o => o[0] !== 'dxf' || s.shape === 'dxf'), s.shape, '', 'sk');
    for (const fd of SKETCH_FIELDS) if (!fd[4] || fd[4](s)) h += fieldHTML(fd[0], fd[1], fd[2], fd[3], s[fd[0]] ?? '', fd[5], 'sk');
    if (s.shape === 'sketch') { const n = (s.ents || []).filter(e => !e.con && e.t !== 'cl').length; h += `<p class="note">${n} outline${n === 1 ? '' : 's'} in the sketch.</p>`; }
    if (s.shape === 'dxf') h += `<p class="note">${(s.loops || []).length} outlines from DXF.</p>`;
    h += `<button class="btn" id="pSketch" style="width:100%;margin:6px 0 2px">${s.shape === 'sketch' ? 'Edit sketch' : 'Open in sketcher (converts to custom sketch)'}</button>`;
      }
  h += fieldsHTML(f, fieldsOf(f)); { const c = activeOut?.cuts?.[f.id]; if (c) h += cutHTML(c); } { const n = sizeNote(f); if (n || ['hole', 'thread'].includes(f.type)) h += `<p class="spec" id="pSpec">${esc(n)}</p>`; } if (f.type === 'hole') h += `<button class="btn ${pickFor?.k === 'more' ? 'on' : ''}" data-pickf="more" style="width:100%;margin:4px 0">${pickFor?.k === 'more' ? 'Tap the face to add holes…' : 'Add holes by tapping'}</button>`;
  const own = !(f.type === 'thread' && p.tf) && sits(f); if ((d.solid || d.place) && own) h += '<details class="pg" data-pg="' + (f.type + ':Placement') + '"' + ((pgOpen[f.type + ':Placement'] ?? !(['extrude', 'revolve'].includes(f.type) && f.sk?.shape === 'sketch')) ? ' open' : '') + '><summary>Placement</summary><div>';
  if ((d.solid || d.place) && own) h += `<div class="grp">Sits on</div><div class="f"><label for="pOn">Plane</label><select id="pOn"><option value="">${d.place === 'face' ? 'A main plane' : 'Part axes'}</option><option value="face" ${p.on?.face ? 'selected' : ''}>Picked face</option>${planeOpts(f).map(o => `<option value="${o[0]}" ${p.on?.plane === o[0].slice(3) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>${pickFor?.k === 'on' ? '<div class="verdict mid" style="margin:8px 0">Tap a flat face on the model.</div>' : p.on?.face ? '<button class="btn" data-pickf="on" style="width:100%">Pick another face</button>' : ''}${p.on?.round ? `<div class="f"><label>Angle around °</label>${boxTrio('onA', p.onA ?? '0', 'Angle around')}</div>` : ''}`;
  if ((d.solid || d.place === 'full') && own) {
    h += `<div class="grp">Position${p.on ? ' on that plane' : ''}</div><div class="trio">${['x', 'y', 'z'].map(k => boxTrio(k, p[k] ?? '0', k.toUpperCase())).join('')}</div>`;
    h += `<div class="grp">Rotation ° (about X, then Y, then Z)</div><div class="trio">${['rx', 'ry', 'rz'].map(k => boxTrio(k, p[k] ?? '0', 'Angle ' + k)).join('')}</div>`;
    if (!p.on && (d.sketch || ['hole', 'thread', 'insert'].includes(f.type))) h += `<div class="seg" id="pPlane" style="margin-top:8px"><button data-pl="XY">Top (XY)</button><button data-pl="XZ">Front (XZ)</button><button data-pl="YZ">Right (YZ)</button></div>`;
  }
  if ((d.solid || d.place) && own) h += '</div></details>';
  if (picking(f) && ['fillet', 'chamfer'].includes(f.type)) h += `<div class="grp">One tap takes</div><div class="seg" id="pBy">${[['edge', 'An edge'], ['loop', 'One outline'], ['face', 'All of a face']].map(([k, l]) => `<button data-pby="${k}" class="${pickBy === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (picking(f)) h += `<div class="verdict mid" style="margin:8px 0">${(p.picks || []).length} ${byFace(f.type) ? 'face' : 'edge'}${(p.picks || []).length === 1 ? '' : 's'} picked. Tap ${byFace(f.type) ? 'a face' : 'near an edge'} in the 3D view to add it; tap it again to remove it.</div><button class="btn" id="pClrPicks">Clear picks</button>`;
  { const n = typeof d.note === 'function' ? d.note(p) : d.note; if (n) h += `<p class="note">${esc(n)}</p>`; }
  h += `<div style="display:flex;gap:6px;margin-top:12px;flex-wrap:wrap"><button class="btn" id="pDup">Duplicate</button><button class="btn" id="pOff">${f.off ? 'Unsuppress' : 'Suppress'}</button><button class="btn" id="pDel" style="color:var(--cut)">Delete</button></div>`;
  box.innerHTML = h;
  tolNotes();
}
// a tolerance given to a size is shown under its box, with its limits; pressing it opens the size where it can be changed
function tolNotes() {
  $$('#props .tolnote').forEach(e => e.remove()); const f = fOf(sel); if (!f) return; const u = unitK(doc().units), n = (v, k = 4) => String(+v.toFixed(k));
  for (const [o, a] of [[f.p, 'k'], [f.sk, 'sk']]) for (const [k, t] of Object.entries(o?.tol || {})) {
    const i = t?.k && $(`#props [data-${a}="${k}"]`), row = i && i.closest('.f'); if (!row) continue; let v; try { v = +evalExpr(o[k], scope()); } catch (e) { continue; } const ang = /^a$|angle|taper|twist/.test(k), w = tolLine(t, nl(v, doc().units), v * (ang ? 1 : u), u, ang), L = limits(t, v * (ang ? 1 : u), u, ang), b = document.createElement('button');
    b.type = 'button'; b.className = 'tolnote'; b.textContent = w + (L.lo != null && L.hi != null ? ` · ${n(L.lo)} to ${n(L.hi)}` : ''); b.title = 'Change this tolerance'; b.onclick = () => { const d = dims.find(q => q.o === o && q.k === k); if (d) editDim(d); else toast('Show the sizes on the model, then double-click this one'); }; row.append(b);
  }
}
function renderPropsHints() {
  { const n = $('#pSpec'), f = fOf(sel); if (n && f) n.textContent = sizeNote(f); }
  for (const el of $$('#props [data-h]')) {
    const inp = el.previousElementSibling; if (inp && !inp.dataset.text) dressBox(inp);
  }
  $$('#props .nb input').forEach(dressBox);
  tolNotes();
  const f = fOf(sel), err = f && activeOut?.errors?.[f.id], tell = err || (f && activeOut?.warns?.[f.id]), eb = $('#props .errbox');
  if (tell && !eb) renderProps(); else if (!tell && eb) eb.remove(); else if (eb) { eb.textContent = tell; eb.classList.toggle('warn', !err); }
}
const props = $('#props');
// why a value cannot be this size, or ''. Looked at before the model is built, so that the part never disappears
function sizeNo(f, key, val, sk) { const v = String(val ?? '').trim(); if (!f || !v || !mustBeMore(f.type, key, sk)) return ''; if (f.type === 'extrude' && !sk && ['h', 'h2'].includes(key) && (key === 'h' ? !['blind', 'both', undefined, ''].includes(f.p.end) && f.p.end !== 'mid' : f.p.end !== 'both')) return ''; let x; try { x = +evalExpr(v, scope()); } catch (e) { return ''; } return isFinite(x) && x <= 0 ? 'It has to be more than 0' : ''; }
props.addEventListener('pointerdown', e => { const b = e.target.closest('[data-plain]'); if (!b) return; e.preventDefault(); const i = b.closest('.f').querySelector('input'); i.value = b.dataset.plain; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
props.addEventListener('change', e => { const id = e.target.dataset.refs; if (!id) return; e.stopImmediatePropagation(); const f = fOf(sel), S = new Set(f.p.refs || []); e.target.checked ? S.add(id) : S.delete(id); f.p.refs = doc().features.filter(x => S.has(x.id)).map(x => x.id); if (!f.p.refs.length) delete f.p.refs; commit(); renderProps(); buildActive(); }, true);
props.addEventListener('input', e => {
  const f = fOf(sel); if (!f) return; const t = e.target;
  if (t.id === 'pName') { f.name = t.value; renderTree(); return; }
  if (t.type === 'checkbox' || t.tagName === 'SELECT') return;
  const key = t.dataset.k || t.dataset.sk, box = t.dataset.k ? f.p : f.sk; if (!key) return;
  if (t._was === undefined || t._of !== f.id + key) { t._was = box[key]; t._of = f.id + key; } const no = sizeNo(f, key, t.value, !t.dataset.k); t._no = no; if (no) { const h = t.closest('.f')?.querySelector('.hint'); if (h) { h.textContent = no; h.className = 'hint bad'; } return; } box[key] = t.value; typed = true; save();
  if (!t.dataset.text) dressBox(t);
  scheduleBuild(260);
});
props.addEventListener('change', e => {
  const t = e.target;
  const f = fOf(sel); if (!f) return;
  if (t._no) { const key = t.dataset.k || t.dataset.sk, x = -evalExpr(t.value.trim(), scope()), box = t.dataset.k ? f.p : f.sk; t._no = ''; if (f.type === 'extrude' && key === 'h' && t.dataset.k && x > 0 && f.p.end !== 'mid' && !f.p.mid) { f.p.h = String(+x.toFixed(6)); f.p.flip = !f.p.flip; toast('Less than 0 turns the extrude round: it now goes the other way'); } else { box[key] = t._was; toast('It has to be more than 0, so the size is as it was'); } commit(); renderProps(); buildActive(); return; }
  if (t.dataset.k === 'axis' && t.value === 'pick') { const was = f.p.axis; f.p.axis = 'pick'; commit(); renderProps(); if (!f.p.axp) startPick('axp', ['axis', was]); else buildActive(); return; }
  if (t.id === 'pOn') { pickFor = null; if (!t.value) delete f.p.on; else if (t.value === 'face') { startPick('on'); return; } else f.p.on = { plane: t.value.slice(3) }; if (t.value) { f.p.rx = f.p.ry = f.p.rz = '0'; } commit(); renderProps(); buildActive(); return; }
  if (t.tagName === 'SELECT' || t.type === 'checkbox') {
    /* the panel is drawn again after a choice: the same list keeps the keyboard, or Enter would close the panel */ if (document.activeElement === t && (t.dataset.k || t.dataset.sk)) { const q = t.dataset.k ? `[data-k="${t.dataset.k}"]` : `[data-sk="${t.dataset.sk}"]`; queueMicrotask(() => { if (document.activeElement === document.body) $('#props ' + q)?.focus({ preventScroll: true }); }); }
    const v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.k) f.p[t.dataset.k] = v; else if (t.dataset.sk) f.sk[t.dataset.sk] = v;
    if (t.dataset.sk === 'shape' && v === 'gear') { f.sk.gm ||= dv('2', '0.1', doc().units); f.sk.gz ||= '20'; f.sk.ga ||= '20'; f.sk.gb ??= ''; }
    if (t.dataset.sk === 'shape' && v === 'text') { f.sk.text ||= 'TEXT'; f.sk.th ||= '8'; f.sk.talign ||= 'center'; }
    if (f.type === 'hole' && t.dataset.k === 'fam') f.p.tsize = sizesOf(v).find(k => threadOf(k).D >= (threadOf(f.p.tsize)?.D || 6) - 0.2) || sizesOf(v)[0];
    if (f.type === 'hole' && t.dataset.k === 'pstd') f.p.port = portNames(v)[2] || portNames(v)[0];
    if (f.type === 'thread' && t.dataset.k === 'fam') { if (v === 'custom') { const o = threadOf(f.p.size); f.p.size = 'custom'; if (o) { const u = unitK(doc().units); f.p.d = String(+(o.D / u).toFixed(4)); f.p.pitch = String(+(o.P / u).toFixed(4)); } } else { const D = threadOf(f.p.size)?.D || 6; f.p.size = sizesOf(v).find(k => threadOf(k).D >= D - 0.2) || sizesOf(v)[0]; f.p.pitch = ''; f.p.form = 'v'; } }
    if (t.dataset.k === 'from' && v !== 'plane') delete f.p.fpick;
    if (f.type === 'hole' && t.dataset.k === 'std' && SCREWS[v]) { f.p.d = String(SCREWS[v].clr); f.p.cbd = String(SCREWS[v].head + 1); f.p.csd = String(SCREWS[v].csk); }
    fillHole(f);
    if (f.type === 'thread' && t.dataset.k === 'size') f.p.pitch = '';
    renderProps(); buildActive();
  }
  commit();
});
props.addEventListener('toggle', e => { const d = e.target.closest?.('[data-pg]'); if (d) pgOpen[d.dataset.pg] = d.open; }, true);
props.addEventListener('click', e => {
  const q = e.target.closest('[data-quick]'); if (q) { addFeature(q.dataset.quick); return; }
  const f = fOf(sel); if (!f) return;
  if (e.target.closest('#pOk')) { okEdit(); return; } if (e.target.closest('#pNo')) { cancelEdit(); return; }
  if (e.target.closest('#pEye')) { showTool = !showTool; renderProps(); renderPartView(); return; }
  const im = e.target.closest('[data-ik]'); if (im) { const k = im.dataset.ik, v = im.dataset.iv; if (pickFor) { pickFor = null; tapbar(null); } const wasV = f.p[k], uD = doc().units, none = q => !String(f.p[q] ?? '').trim(); f.p[k] = v; if (/^end/.test(k)) { const q = k === 'end2' ? '2' : ''; if (v === 'blind') { if (f.type === 'hole' && none('depth')) f.p.depth = dv('10', '0.4', uD); if (f.type !== 'hole' && none('h' + q)) f.p['h' + q] = dv('10', '0.4', uD); } if (v === 'offset' && none('toff' + q)) f.p['toff' + q] = dv('5', '0.2', uD); } if (k === 'end' && f.type === 'extrude') f.p.mid = false; if (k === 'kind') { if (v === 'ttap' && !['npt', 'rc'].includes(famOf(f.p.tsize))) { f.p.fam = 'npt'; f.p.tsize = 'NPT 1/4-18'; } if (v === 'tap' && ['npt', 'rc', null].includes(famOf(f.p.tsize))) { f.p.fam = 'mc'; f.p.tsize = 'M6'; } if (v === 'tap') f.p.fam = famOf(f.p.tsize); if (v === 'port' && !f.p.port) { f.p.pstd = 'SAE J1926-1'; f.p.port = portNames('SAE J1926-1')[3]; } if (v === 'port') f.p.depth = ''; if (v === 'ttap' && (!f.p.end || f.p.end === 'blind') && !String(f.p.depth || '').trim()) f.p.end = 'all'; }
    const need = { to: ['to', 'end'], offset: ['to', 'end'], vertex: ['vtx', 'end'] }[v]; if (need && /^end/.test(k)) { const pk = need[0] + (k === 'end2' ? '2' : ''); commit(); if (!f.p[pk]) { startPick(pk, [k, wasV && !{ to: 1, offset: 1, vertex: 1 }[wasV] ? wasV : 'blind']); return; } } if (k === 'kind') fillHole(f); commit(); renderProps(); buildActive(); $(`#props [data-ik="${k}"][data-iv="${v}"]`)?.focus({ preventScroll: true }); return; }
  { const b = e.target.closest('[data-pby]'); if (b) { pickBy = b.dataset.pby; renderProps(); return; } }
  const pf = e.target.closest('[data-pickf]'); if (pf) { startPick(pf.dataset.pickf); return; }
  const op = e.target.closest('[data-op]'); if (op) { const was = f.op; f.op = op.dataset.op; if (f.p.on && f.type === 'extrude' && was !== f.op && (was === 'cut' || f.op === 'cut')) f.p.flip = f.op === 'cut'; commit(); renderProps(); renderTree(); buildActive(); return; }
  const pl = e.target.closest('[data-pl]'); if (pl) { const m = { XY: ['0', '0', '0'], XZ: ['90', '0', '0'], YZ: ['90', '0', '90'] }[pl.dataset.pl]; [f.p.rx, f.p.ry, f.p.rz] = m; if (f.type === 'hole' || f.type === 'insert') { const hm = { XY: ['0', '0', '0'], XZ: ['-90', '0', '0'], YZ: ['0', '90', '0'] }[pl.dataset.pl]; [f.p.rx, f.p.ry, f.p.rz] = hm; } commit(); renderProps(); buildActive(); return; }
  if (e.target.id === 'pSketch') editSketch(f);
  if (e.target.id === 'pClrPicks') { f.p.picks = []; commit(); renderProps(); buildActive(); }
  if (e.target.id === 'pDup') dupFeature(f);
  if (e.target.id === 'pDel') delFeature(f.id);
  if (e.target.id === 'pOff') { f.off = !f.off; commit(); renderProps(); renderTree(); buildActive(); }
});
const dropDraft = () => { try { localStorage.removeItem('partstudio.draft'); } catch (e) { } };
// a sketch that was open when the page closed or crashed
function offerDraft() {
  let q; try { q = JSON.parse(localStorage.getItem('partstudio.draft')); } catch (e) { } if (!q) return; const pt = P.parts.find(p => p.id === q.part); const g0 = pt?.doc?.features.find(f => f.id === q.f?.id), hollow = g0 && g0.sk?.shape === 'sketch' && !g0.sk.ents?.length; // a feature whose first sketch was never finished
  if (!pt?.doc || !(q.f?.sk?.ents?.length || q.f?.sk?.draft)) { dropDraft(); return; }
  modal('Your last sketch was not finished', `<p class="note" style="margin-top:0">The drawing in “${esc(q.f.name)}” was kept when the page closed.</p><div class="acts"><button class="btn pri" data-dr="y">Continue it</button><button class="btn" data-dr="n">Discard it</button></div>`, (e, close) => { const k = e.target.closest('[data-dr]')?.dataset.dr; if (!k) return; close(); dropDraft(); if (k === 'n') { if (hollow) { pt.doc.features = pt.doc.features.filter(f => f !== g0); if (sel === g0.id) sel = null; commit(); renderTree(); renderProps(); buildActive(); } return; } if (P.active !== pt.id) setActive(pt.id); if (mode !== 'part') setMode('part'); const g = fOf(q.f.id); if (g) g.sk = q.f.sk; else pt.doc.features.push(q.f); sel = q.f.id; commit(); renderTree(); renderProps(); showTab('edit'); buildActive().then(() => editSketch(fOf(q.f.id), hollow || !g)); });
}
// the part as seen from straight in front of a sketch: its edges, flattened onto the sketch plane
function edgesBehind(f) {
  const M = sel === f.id && activeOut?.frame, L = activeOut?.lines; if (!M || !L?.length || L.length > 3e6) return null; const u = unitK(doc().units), c = DEFS[f.type].revolve ? [0, 2] : [0, 1], out = new Float32Array(L.length / 3 * 2); let k = 0;
  const flat = (A, i) => { const x = A[i] - M[3], y = A[i + 1] - M[7], z = A[i + 2] - M[11]; return c.map(j => (x * M[j] + y * M[4 + j] + z * M[8 + j]) / u); }; for (let i = 0; i < L.length; i += 3) { const q = flat(L, i); out[k++] = q[0]; out[k++] = q[1]; }
  const { pos, tri } = activeOut.mesh || {}; if (tri && tri.length < 2.4e5) { const S = new Path2D(); for (let i = 0; i < tri.length; i += 3) { const [a, b, d] = [0, 1, 2].map(q => flat(pos, 3 * tri[i + q])); if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 1e-9) continue; S.moveTo(a[0], a[1]); S.lineTo(b[0], b[1]); S.lineTo(d[0], d[1]); S.closePath(); } out.shade = S; } return out;
}
function editSketch(f, fresh) {
  const s = f.sk; const sc = scope(); const ev = (x, d = 0) => { try { const v = evalExpr(x, sc); return isFinite(v) ? v : d; } catch (e) { return d; } };
  let ents = s.ents || [];
  if (s.shape === 'face') { ents = JSON.parse(JSON.stringify(activeOut?.loops || [])); if (s.fh === 'fill') ents = ents.slice(0, 1); }
  else if (s.shape !== 'sketch') {
    const rev = DEFS[f.type].revolve; const r = ev(s.fillet);
    if (s.shape === 'rect') { const w = ev(s.w, 20), h = ev(s.h, 10); const x0 = rev ? 0 : -w / 2, y0 = rev ? 0 : -h / 2; ents = [{ t: 'poly', pts: [[x0, y0, r], [x0 + w, y0, r], [x0 + w, y0 + h, r], [x0, y0 + h, r]] }]; }
    else if (s.shape === 'circle') ents = [{ t: 'circle', c: [rev ? ev(s.d, 10) / 2 : 0, rev ? ev(s.d, 10) / 2 : 0], d: ev(s.d, 10) }];
    else if (s.shape === 'polygon') { const n = Math.round(ev(s.n, 6)), d = ev(s.d, 10); const R = s.across === 'flats' ? d / 2 / Math.cos(Math.PI / n) : d / 2; ents = [{ t: 'poly', pts: Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + i * 2 * Math.PI / n; return [+(R * Math.cos(a)).toFixed(4), +(R * Math.sin(a)).toFixed(4), r]; }) }]; }
    else if (s.shape === 'gear') { try { ents = [{ t: 'poly', pts: gearPts(ev(s.gm, 2), ev(s.gz, 20), ev(s.ga || '20', 20), ev(s.gb || '0', 0)) }]; } catch (e) { toast(e.message); } }
    else if (s.shape === 'slot') { const Ls = ev(s.w, 30), d = ev(s.d, 10); ents = [{ t: 'poly', pts: [[-Ls / 2, -d / 2, d / 2], [Ls / 2, -d / 2, d / 2], [Ls / 2, d / 2, d / 2], [-Ls / 2, d / 2, d / 2]] }]; }
    else if (s.shape === 'dxf') ents = (s.loops || []).map(l => ({ t: 'poly', pts: l.map(p => [p[0], p[1], 0]) }));
    for (const part of String(s.shape === 'face' ? '' : s.cutouts || '').split(';')) { const n = part.split(',').map(t => ev(t.trim(), NaN)); if (n.length === 3 && n.every(isFinite) && n[2] > 0) ents.push({ t: 'circle', c: [n[0], n[1]], d: n[2] }); }
  }
  openSketch({ behind: edgesBehind(f), ev: x => evalExpr(x, sc), sk: { ...s, ents }, revolve: !!DEFS[f.type].revolve, refs: sel === f.id && !DEFS[f.type].revolve ? activeOut?.outline : null, loops: sel === f.id && !DEFS[f.type].revolve ? activeOut?.loops : null, fresh, unit: doc().units || 'mm', show: v => nl(v, doc().units), showA: na, title: `${f.name}: sketch`, onDraft: q => { try { localStorage.setItem('partstudio.draft', JSON.stringify({ part: P.active, name: P.name, f: { ...f, sk: { ...s, ...q, shape: 'sketch', cutouts: '', fillet: '0' } }, t: Date.now() })); } catch (e) { } }, onCancel: () => { dropDraft(); if (fresh) delFeature(f.id); }, onDone: ns => { dropDraft(); if (fresh && !ns.ents.length) { delFeature(f.id); toast('Nothing was drawn, so nothing was added'); return; } f.sk = { ...s, ...ns, shape: 'sketch', cutouts: '', fillet: '0' }; delete f.sk.loops; commit(); renderProps(); buildActive(); } });
}

// ---------------- variables + settings ----------------
function renderCfg() {
  const pt = part(); const box = $('#cfgBox'); if (!box) return;
  if (pt.kind === 'mesh') { box.innerHTML = ''; return; }
  const d = pt.doc; const list = d.configs || [];
  box.innerHTML = `<h2>Configurations<span class="sp"></span><button class="btn" id="cfgTab" style="height:32px">Size table</button><button class="btn" id="cfgNew" style="height:32px">+ New</button></h2>
  ${list.length ? `<div style="display:flex;gap:6px"><select id="cfgSel" style="flex:1;height:38px;border:1px solid var(--line);background:var(--panel2);border-radius:7px;padding:0 8px;font-size:15px">${list.map((c, i) => `<option value="${i}" ${i === (d.cfg || 0) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><button class="btn" id="cfgRen">Rename</button><button class="btn" id="cfgDel" ${list.length < 2 ? 'disabled' : ''}>Delete</button></div>` : ''}
  <p class="note">${list.length ? 'Each configuration keeps its own variable values and suppressed features. Assemblies, drawings and the BOM can use any configuration.' : 'Make size variants of this part (for example M6 / M8, short / long) from the same feature tree.'}</p>`;
}
$('#cfgBox')?.addEventListener('click', e => {
  const pt = part(); const d = pt.doc; if (!d) return;
  if (e.target.id === 'cfgNew') { if (!d.configs?.length) { d.configs = [{ name: 'Default' }]; d.cfg = 0; } storeCfg(d); for (const it of SB.every()) if (it.part === pt.id && !it.cfg) it.cfg = activeCfg(pt); const base = d.configs[d.cfg || 0]; let n = d.configs.length + 1, nm; do nm = 'Config ' + n++; while (d.configs.some(c => c.name === nm)); d.configs.push({ name: nm, vars: { ...base.vars }, off: [...(base.off || [])] }); d.cfg = d.configs.length - 1; commit(); renderCfg(); renderPartSel(); toast(`Made ${nm}. Change variables or suppress features — they apply to this configuration only.`); }
  if (e.target.id === 'cfgRen') { const c = d.configs[d.cfg || 0]; const inp = document.createElement('input'); inp.value = c.name; inp.style.cssText = 'height:38px;flex:1;font-size:15px;border:1px solid var(--acc);border-radius:7px;padding:0 8px;background:var(--panel2);color:var(--ink)'; const sel = $('#cfgSel'); sel.replaceWith(inp); inp.focus(); inp.select(); const done = () => { const v = inp.value.trim(); if (v && !d.configs.some((x, i) => i !== (d.cfg || 0) && x.name === v)) { for (const it of SB.every()) if (it.part === pt.id && it.cfg === c.name) it.cfg = v; c.name = v; commit(); } renderCfg(); renderPartSel(); }; inp.onblur = done; inp.onkeydown = ev => { if (ev.key === 'Enter') inp.blur(); }; }
  if (e.target.id === 'cfgDel' && d.configs.length > 1) { const i = d.cfg || 0; const gone = d.configs[i].name; d.configs.splice(i, 1); for (const it of SB.every()) if (it.part === pt.id && it.cfg === gone) delete it.cfg; d.cfg = 0; loadCfg(d); commit(); renderCfg(); renderVars(); renderTree(); buildActive(); toast('Deleted configuration ' + gone); }
});
$('#cfgBox')?.addEventListener('click', e => { if (e.target.id === 'cfgTab') sizeTable(); });
function renameCfg(i, v) { const pt = part(), d = pt.doc, c = d.configs?.[i]; if (!c || !v || d.configs.some((x, k) => k !== i && x.name === v)) return; for (const it of SB.every()) if (it.part === pt.id && it.cfg === c.name) it.cfg = v; c.name = v; commit(); renderCfg(); renderPartSel(); }
function dropCfg(i) { const pt = part(), d = pt.doc; if (!(d.configs?.length > 1)) return; const gone = d.configs[i].name, cur = d.cfg || 0; storeCfg(d); d.configs.splice(i, 1); for (const it of SB.every()) if (it.part === pt.id && it.cfg === gone) delete it.cfg; d.cfg = cur > i ? cur - 1 : cur === i ? 0 : cur; loadCfg(d); commit(); renderCfg(); renderVars(); renderTree(); renderPartSel(); buildActive(); toast('Deleted configuration ' + gone); }
// every configuration as a row, every variable as a column, like a design table
function sizeTable() {
  const pt = part(), d = pt.doc; if (!d) { toast('An imported mesh has no sizes to list'); return; } if (!d.configs?.length) { d.configs = [{ name: 'Default' }]; d.cfg = 0; } storeCfg(d); let feats = d.configs.some(c => c.off?.length); const sc = scope(), bad = v => { try { evalExpr(v, sc); return ''; } catch (e) { return 'bad'; } };
  const html = () => { const V0 = d.vars.map(v => v.name), F = feats ? d.features : []; return `<div class="scroll"><table class="bom st" id="stTab"><thead><tr><th></th><th>Configuration</th>${V0.map(n => `<th>${esc(n)}</th>`).join('')}${F.map(f => `<th class="ft">${esc(f.name)}</th>`).join('')}${pt.perCfg ? '<th>Part number</th><th>Material</th><th>Colour</th>' : ''}<th></th></tr></thead><tbody>${d.configs.map((c, i) => `<tr data-i="${i}" class="${i === (d.cfg || 0) ? 'cur' : ''}"><td><button class="ib" data-st="show" aria-label="Show ${esc(c.name)}" title="Show it">${i === (d.cfg || 0) ? '✓' : icon('eye', '')}</button></td><td><input data-n value="${esc(c.name)}" aria-label="Name"></td>${V0.map((n, k) => { const v = c.vars?.[n] ?? d.vars[k].expr; return `<td><input class="ex ${bad(v)}" data-v="${esc(n)}" value="${esc(v)}" aria-label="${esc(n)} of ${esc(c.name)}" autocomplete="off" spellcheck="false"></td>`; }).join('')}${F.map(f => `<td class="ft"><input type="checkbox" data-f="${f.id}" ${(c.off || []).includes(f.id) ? '' : 'checked'} aria-label="${esc(f.name)} in ${esc(c.name)}"></td>`).join('')}${pt.perCfg ? (q => `<td><input class="ex" data-pr="partNo" value="${esc(q.partNo || '')}" aria-label="Part number of ${esc(c.name)}"></td><td><select data-pr="material" aria-label="Material of ${esc(c.name)}" style="max-width:180px">${matOpts(q.material)}</select></td><td><input type="color" data-pr="color" value="${esc(q.color)}" aria-label="Colour of ${esc(c.name)}"></td>`)(propOf(pt, c.name)) : ''}<td><button class="ib" data-st="del" aria-label="Delete ${esc(c.name)}" ${d.configs.length < 2 ? 'disabled' : ''}>✕</button></td></tr>`).join('')}</tbody></table></div><div class="acts" style="margin-top:12px"><button class="btn pri" data-st="add">Add a size</button><button class="btn" data-st="var">Add a variable</button><button class="btn ${pt.perCfg ? 'on' : ''}" data-st="props">Material and number per size</button><button class="btn ${feats ? 'on' : ''}" data-st="feats">Show features</button><button class="btn" data-st="csv">Save as CSV</button></div><p class="note">${d.vars.length ? 'Each row is one size of this part. Values can be formulas, and you can paste cells copied from a spreadsheet.' : 'Add a variable first, use its name in a dimension, then give each row its own value.'}</p>`; };
  const done = i => { if (i == null || i === (d.cfg || 0)) loadCfg(d); commit(); renderVars(); renderTree(); renderProps(); renderPartSel(); buildActive(); }, again = () => { modalEl.querySelector('.bd').innerHTML = html(); wire(); }, wire = () => { const t = $('#stTab'); t.onchange = e => { const i = +e.target.closest('tr').dataset.i, c = d.configs[i], q = e.target; if (q.dataset.n !== undefined) { const was = c.name; renameCfg(i, q.value.trim()); q.value = c.name; if (c.name === was) return; } else if (q.dataset.v) { (c.vars ||= {})[q.dataset.v] = q.value.trim(); q.classList.toggle('bad', !!bad(q.value)); } else if (q.dataset.pr) { c.pr = { ...prOf(pt), ...(c.pr || {}), [q.dataset.pr]: q.value, ...(q.dataset.pr === 'color' ? { colSet: true } : {}) }; if (q.dataset.pr === 'material' && !c.pr.colSet) c.pr.color = LOOKS[matOf(q.value).g]?.[0] || c.pr.color; if (i === (d.cfg || 0)) Object.assign(pt, c.pr); commit(); renderCheck(); renderPartView(); return; } else if (q.dataset.f) { const o = new Set(c.off || []); q.checked ? o.delete(q.dataset.f) : o.add(q.dataset.f); c.off = [...o]; } done(i); };
    t.onpaste = e => { const q = e.target, x = e.clipboardData?.getData('text') || ''; if (!q.dataset?.v || !/[\t\n]/.test(x.trim())) return; e.preventDefault(); const n0 = d.vars.findIndex(v => v.name === q.dataset.v), i0 = +q.closest('tr').dataset.i; x.trim().split(/\r?\n/).forEach((l, a) => l.split('\t').forEach((v, b) => { const c = d.configs[i0 + a], n = d.vars[n0 + b]?.name; if (c && n) (c.vars ||= {})[n] = v.trim(); })); done(); again(); }; };
  modal('Size table: ' + pt.name, html(), e => { const k = e.target.closest('[data-st]')?.dataset.st; if (!k) return; const i = +e.target.closest('tr')?.dataset.i;
    if (k === 'show') setCfg(i); if (k === 'del') dropCfg(i); if (k === 'feats') feats = !feats; if (k === 'props') { pt.perCfg = !pt.perCfg; if (pt.perCfg) for (const c of d.configs) c.pr ||= prOf(pt); commit(); } if (k === 'add') { const b = d.configs[d.configs.length - 1]; let n = d.configs.length + 1, nm; do nm = 'Size ' + n++; while (d.configs.some(c => c.name === nm)); for (const it of SB.every()) if (it.part === pt.id && !it.cfg) it.cfg = activeCfg(pt); d.configs.push({ name: nm, vars: { ...b.vars }, off: [...(b.off || [])] }); done(); } if (k === 'var') { let n = 1; while (d.vars.some(v => v.name === 'v' + n)) n++; d.vars.push({ name: 'v' + n, expr: '10' }); for (const c of d.configs) (c.vars ||= {})['v' + n] = '10'; done(); }
    if (k === 'csv') { const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`; saveFile(fileName(pt.name) + ' sizes.csv', new Blob([[['Configuration', ...d.vars.map(v => v.name)], ...d.configs.map(c => [c.name, ...d.vars.map(v => c.vars?.[v.name] ?? v.expr)])].map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }), toast); return; } again(); }); modalEl.querySelector('.card').classList.add('wide'); wire();
}
$('#cfgBox')?.addEventListener('change', e => { if (e.target.id === 'cfgSel') setCfg(+e.target.value); });
function setCfg(i) { const d = doc(); if (!d.configs?.[i]) return; storeCfg(d); const pt = part(); if (pt.perCfg) d.configs[d.cfg || 0].pr = prOf(pt); const prev = activeCfg(pt); d.cfg = i; loadCfg(d); if (pt.perCfg && d.configs[i].pr) Object.assign(pt, d.configs[i].pr); for (const it of SB.every()) if (it.part === part().id && !it.cfg) it.cfg = prev; commit(); renderVars(); renderTree(); renderProps(); renderPartSel(); buildActive(); }
function loadCfg(d) { const c = d.configs[d.cfg || 0]; if (!c) return; if (c.vars) d.vars.forEach(v => { if (v.name in c.vars) v.expr = c.vars[v.name]; }); if (c.off) { const off = new Set(c.off); d.features.forEach(f => { f.off = off.has(f.id); }); } }
const same = (x, v) => /^\s*[-+]?[\d.]+\s*$/.test(x) && Math.abs(+x - v) < 1e-9 ? 'same' : ''; // a plain number needs no answer beside it
function renderVars() {
  renderCfg(); if (D?.S.on) D.cfgTree();
  const d = doc(); const box = $('#vars');
  if (!d) { box.innerHTML = ''; return; }
  const r = resolveVars(d.vars, P.settings.fits, d.units);
  box.innerHTML = (d.vars.length ? '' : '<p class="empty">No variables. Add one, e.g. wall = 2.</p>') + d.vars.map((v, i) => {
    const err = r.errors[v.name]; return `<div class="row" data-i="${i}"><input class="ex" data-v="name" value="${esc(v.name)}" aria-label="Name" spellcheck="false"><input class="ex" data-v="expr" value="${esc(v.expr)}" aria-label="Value" spellcheck="false"><span class="val ${err ? 'bad' : same(v.expr, r.values[v.name])}" title="${esc(err || '')}">${err ? 'error' : esc(String(+(+r.values[v.name]).toFixed(3)))}</span><button class="ib" data-del="${i}" aria-label="Delete variable"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`;
  }).join('');
  varNotes(); { const S = P.settings.fits.shared, q = resolveVars([], P.settings.fits); $('#shared').innerHTML = (S.length ? '' : '<p class="note" style="margin:0">Sizes several parts use, such as a bore. Change it here and every part follows.</p>') + S.map((v, i) => { const er = q.errors[v.name]; return `<div class="row" data-i="${i}"><input class="ex" data-v="name" value="${esc(v.name)}" aria-label="Shared name" spellcheck="false"><input class="ex" data-v="expr" value="${esc(v.expr)}" aria-label="Shared value" spellcheck="false"><span class="val ${er ? 'bad' : same(v.expr, q.values[v.name])}" title="${esc(er || '')}">${er ? 'error' : esc(fx(q.values[v.name], 3).replace(/\.?0+$/, ''))}</span><button class="ib" data-del="${i}" aria-label="Delete shared variable">✕</button></div>`; }).join(''); }
  $('#sPrinter').value = PRINTERS[P.printer.name] ? P.printer.name : 'custom'; $('#sBed').value = P.printer.dims.join(' × '); $('#sBed').disabled = !!PRINTERS[P.printer.name];
  $$('#fits input').forEach(i => { i.value = P.settings.fits[i.dataset.fit] ?? ''; });
  $('#sComp').value = d.holeComp ?? '0'; $('#sQual').value = d.quality || 'normal'; $('#sUnits').value = P.units; $('#sPU').value = d.units || 'mm'; { const q = prec(); $('#sDecL').value = q[UL()]; $('#sDecA').value = q.a; $('#sDecZ').checked = q.z; }
}
$('#vars').addEventListener('input', e => { const row = e.target.closest('.row'); if (!row) return; doc().vars[+row.dataset.i][e.target.dataset.v] = e.target.value; typed = true; save(); scheduleBuild(300); });
$('#vars').addEventListener('focusin', e => { if (e.target.dataset.v === 'name') e.target.dataset.was = e.target.value; });
$('#vars').addEventListener('change', e => { const t = e.target, was = t.dataset.was, now = t.value.trim(); if (t.dataset.v === 'name' && was && now !== was && /^[A-Za-z_]\w*$/.test(now)) { renameVar(doc(), was, now); t.dataset.was = now; scheduleBuild(0); } commit(); updVarVals(); renderPropsHints(); });
// a renamed variable keeps every size that uses it
function eachExpr(d, fn) { // every place in a part that can hold a formula
  for (const v of d.vars) fn(v, 'expr', 'variable ' + v.name); fn(d, 'holeComp', 'hole compensation');
  for (const f of d.features) { for (const fd of fieldsOf(f)) if ((fd[2] || 'e') === 'e') fn(f.p, fd[0], f.name); for (const k of ['x', 'y', 'z', 'rx', 'ry', 'rz', 'onA', 'more']) fn(f.p, k, f.name); if (f.sk) { for (const k in f.sk) if (!['shape', 'text', 'talign', 'font', 'fh'].includes(k)) fn(f.sk, k, f.name); for (const c of f.sk.cons || []) fn(c, 'v', f.name); } }
  for (const c of d.configs || []) for (const k in c.vars || {}) fn(c.vars, k, 'configuration ' + c.name);
}
const wordOf = n => new RegExp('\\b' + n + '\\b'); // names are plain words
function usesOf(d, name) { const L = new Set(); if (/^[A-Za-z_]\w*$/.test(name)) { const re = wordOf(name); eachExpr(d, (o, k, w) => { if (typeof o?.[k] === 'string' && re.test(o[k]) && !(k === 'expr' && o.name === name)) L.add(w); }); } return [...L]; }
function sharedUses(name) { const L = P.parts.filter(p => p.doc && usesOf(p.doc, name).length && !p.doc.vars.some(v => v.name === name)).map(p => p.name); const re = wordOf(name); for (const v of P.settings.fits.shared) if (v.name !== name && re.test(v.expr)) L.push('shared ' + v.name); const walk = o => { for (const k in o) if (typeof o[k] === 'string' ? k !== 'name' && k !== 'id' && re.test(o[k]) : o[k] && typeof o[k] === 'object' && walk(o[k])) return true; return false; }; if (walk({ m: P.asm.mates, s: (P.subs || []).map(q => q.mates) })) L.push('the mates'); return L; }
function renameVar(d, was, now) {
  const re = new RegExp('\\b' + was + '\\b', 'g'); eachExpr(d, (o, k) => { if (typeof o?.[k] === 'string' && !(k === 'expr' && o.name === now)) o[k] = o[k].replace(re, now); });
  for (const c of d.configs || []) if (c.vars && was in c.vars) { if (/^[A-Za-z_]\w*$/.test(now)) c.vars[now] = c.vars[was]; delete c.vars[was]; }
}
// a variable that sizes hang on is not thrown away without asking
function dropVar(name, uses, value, put, drop) {
  if (!uses.length) { drop(); return; } const n = uses.length > 4 ? uses.slice(0, 3).join(', ') + ` and ${uses.length - 3} more` : uses.join(', ');
  modal(`Delete ${name}?`, `<p>It is used by ${esc(n)}. Without it ${uses.length > 1 ? 'these' : 'this'} cannot be worked out.</p>${value == null ? '' : `<button class="btn pri" data-vk="put">Put its value, ${esc(String(value))}, in its place</button> `}<button class="btn" data-vk="drop">Delete anyway</button> <button class="btn" data-close>Keep it</button>`, (e, close) => { const k = e.target.closest('[data-vk]')?.dataset.vk; if (!k) return; close(); if (k === 'put') put(String(value)); drop(); });
}
// under the list: names used twice, and names nothing uses
function varNotes() {
  const d = doc(), N = d.vars.map(v => v.name.trim()), twice = [...new Set(N.filter((n, i) => n && N.indexOf(n) !== i))], idle = [...new Set(N)].filter(n => n && !usesOf(d, n).length), box = $('#varNote') || (() => { const p = document.createElement('div'); p.id = 'varNote'; $('#vars').after(p); return p; })();
  box.innerHTML = (twice.length ? `<p class="note" style="color:var(--cut)">${twice.map(esc).join(', ')}: this name is there twice, and only the last one counts. Rename one.</p>` : '') + (idle.length ? `<p class="note">Not used by any size yet: ${idle.map(esc).join(', ')}.</p>` : ''); return twice;
}
function updVarVals() { const d = doc(); const r = resolveVars(d.vars, P.settings.fits, d.units); $$('#vars .row').forEach(row => { const v = d.vars[+row.dataset.i]; if (!v) return; const err = r.errors[v.name]; const s = row.querySelector('.val'); s.className = 'val ' + (err ? 'bad' : same(v.expr, r.values[v.name])); s.title = err || ''; s.textContent = err ? 'error' : fx(r.values[v.name], 3).replace(/\.?0+$/, ''); }); varNotes(); }
$('#vars').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (!b) return; const d = doc(), i = +b.dataset.del, v = d.vars[i], r = resolveVars(d.vars, P.settings.fits, d.units), two = d.vars.filter(q => q.name === v.name).length > 1, val = r.errors[v.name] ? null : +(+r.values[v.name]).toFixed(6); dropVar(v.name, two ? [] : usesOf(d, v.name), val, n => renameVar(d, v.name, n), () => { d.vars.splice(d.vars.indexOf(v), 1); commit(); renderVars(); renderProps(); buildActive(); }); });
$('#shared').addEventListener('change', e => { const row = e.target.closest('.row'); if (!row) return; P.settings.fits.shared[+row.dataset.i][e.target.dataset.v] = e.target.value.trim(); commit(); setTimeout(() => { const n = document.activeElement?.closest?.('#shared .row') ? [+document.activeElement.closest('.row').dataset.i, document.activeElement.dataset.v] : null; renderVars(); if (n?.[1]) { const i = $(`#shared .row[data-i="${n[0]}"] [data-v=${n[1]}]`); i?.focus(); i?.select(); } buildActive(); }, 0); });
$('#shared').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (!b) return; const S = P.settings.fits.shared, v = S[+b.dataset.del]; dropVar(v.name, sharedUses(v.name), null, null, () => { S.splice(S.indexOf(v), 1); commit(); renderVars(); buildActive(); }); });
$('#bShared').onclick = () => { const S = P.settings.fits.shared; let n = 1; while (S.some(v => v.name === 's' + n)) n++; S.push({ name: 's' + n, expr: '10' }); commit(); renderVars(); newRow('#shared'); };
$('#bVar').onclick = () => { const d = doc(); let n = 1; while (d.vars.some(v => v.name === 'v' + n)) n++; d.vars.push({ name: 'v' + n, expr: '10' }); commit(); renderVars(); newRow('#vars'); };
function newRow(box) { const i = [...$$(box + ' .row [data-v=name]')].pop(); if (i) { i.focus(); i.select(); } }
$('#sComp').onchange = e => { doc().holeComp = e.target.value; commit(); buildActive(); };
$('#fits').addEventListener('change', e => { const v = e.target.value.trim().replace(',', '.'); if (v !== '' && !(isFinite(+v) && Math.abs(+v) <= 2)) { toast('Enter the clearance per side in mm, for example 0.2'); e.target.value = P.settings.fits[e.target.dataset.fit] ?? ''; return; } P.settings.fits[e.target.dataset.fit] = v; commit(); updVarVals(); buildActive(); });
$('#sPrinter').onchange = e => { const n = e.target.value; P.printer = n === 'custom' ? { name: 'Custom printer', dims: [...P.printer.dims] } : { name: n, dims: PRINTERS[n] }; setSpace(); commit(); renderVars(); renderCheck(); };
$('#sBed').onchange = e => { const n = e.target.value.split(/[x×*, ]+/).map(Number).filter(v => v > 0); if (n.length === 3) { P.printer.dims = n; setSpace(); commit(); renderCheck(); } else toast('Enter the build volume as X × Y × Z in mm'); };
function convertPart(p, u) {
  if ((p.doc.units || 'mm') === u) return; convertDoc(p.doc, u);
}
function setUnits(u) {
  P.units = u; const du = DU(); let form = false; for (const p of P.parts) if (p.doc?.features) { if ((p.doc.units || 'mm') !== du && (p.doc.vars.length || P.settings.fits.shared.length)) form = true; convertPart(p, du); }
  $('#stUnit').textContent = sysNow() === 'Own' ? UL() : `${sysNow()} · ${UL()}`; commit(); renderVars(); renderProps(); toast(`Now in ${UNITS[u].toLowerCase()}. Real sizes did not change` + (form ? '. Variables keep their own numbers' : '') + (du !== u ? `. The boxes of a part stay in ${UNITS[du].toLowerCase()}, so that its shape stays exact; type 0.03${u} to enter ${UNITS[u].toLowerCase()}` : '')); setMode(mode); if (mode === 'part') { renderCheck(); buildActive(); }
}
$('#sUnits').onchange = e => setUnits(e.target.value); function setPrec(k, v) { P.prec = { ...prec(), [k]: v }; commit(); renderVars(); renderProps(); drawDims(); MS.redraw(); if (mode === 'asm') renderMates?.(); else if (mode === 'dwg') renderDwg(); else renderCheck(); sizeNow(); }
$('#stUnit').onclick = () => { const k = UL(), q = prec(); menu($('#stUnit'), [...Object.entries(SYSTEMS).map(([n, [l, m, t]]) => [`${n}: ${t}`, () => { P.massU = m; if (l !== UL()) setUnits(l); else { commit(); renderAll(); } }, { on: sysNow() === n }]), null, ['Mass in: ' + ({ g: 'grams, kilograms when large', kg: 'kilograms', lb: 'pounds' })[MU_()], () => menu($('#stUnit'), [['g', 'Grams, kilograms when large'], ['kg', 'Kilograms'], ['lb', 'Pounds']].map(([k, l]) => [l, () => { P.massU = k; commit(); renderAll(); }, { on: MU_() === k }]), 'left')], null, ...[0, 1, 2, 3, 4, 5].map(n => [n ? `${n} decimal${n > 1 ? 's' : ''}, like ${(12.34567).toFixed(n)}` : 'No decimals, like 12', () => setPrec(k, n), { on: q[k] === n }]), null, ['Keep zeros at the end', () => setPrec('z', !q.z), { on: q.z }], ['Angle decimals: ' + q.a, () => menu($('#stUnit'), [0, 1, 2, 3, 4].map(n => [`${(30.12345).toFixed(n)}°`, () => setPrec('a', n), { on: prec().a === n }]), 'left')]], 'left'); };
$('#sDecL').onchange = e => setPrec(UL(), +e.target.value); $('#sDecA').onchange = e => setPrec('a', +e.target.value); $('#sDecZ').onchange = e => setPrec('z', e.target.checked);
$('#sPU').onchange = e => { convertPart(part(), e.target.value); commit(); renderProps(); buildActive(); toast('This part is now in ' + UNITS[e.target.value].toLowerCase() + '. Its real size did not change'); };
$('#sQual').onchange = e => { doc().quality = e.target.value; commit(); buildActive(); };

// ---------------- check (mass, print fit) ----------------
// Three kinds of material: printing filaments, a library of engineering materials, and the ones added by hand (kept in the project)
const LOOKS = { Steel: ['#8f98a3', 1], Stainless: ['#b4bbc3', 1], 'Cast iron': ['#646a71', 0], Aluminium: ['#c5cad1', 1], 'Copper alloy': ['#b88752', 1], Titanium: ['#9d9c9f', 1], Plastic: ['#d9dde2', 0], Rubber: ['#2c2f33', 0] };
const USUAL = { Steel: 7.85, 'Cast iron': 7.1, Aluminium: 2.7, Rubber: 1.2 }; // for grades whose own density is not confirmed: the everyday figure for the family, said so where it is used
function matOf(n) { const c = P.settings.mats?.[n], l = MATLIB[n], f = MATERIALS[n]; return c ? { ...(l || {}), ...c, g: c.g || l?.g || (f ? 'Printing filament' : 'My materials'), mine: true } : f ? { ...f, g: 'Printing filament', print: true } : l ? (l.d == null && USUAL[l.g] ? { ...l, d: USUAL[l.g], usual: true } : l) : { d: null, g: '' }; }
const matList = () => { const G = { 'My materials': Object.keys(P.settings.mats || {}).filter(k => !MATLIB[k] && !MATERIALS[k]), 'Printing filament': Object.keys(MATERIALS) }; for (const k in MATLIB) (G[MATLIB[k].g] ||= []).push(k); return Object.entries(G).filter(g => g[1].length); };
const matOpts = v => matList().map(([g, L]) => `<optgroup label="${g}">${L.map(k => `<option ${k === v ? 'selected' : ''}>${esc(k)}</option>`).join('')}</optgroup>`).join('') + (matOf(v).g ? '' : `<option selected>${esc(v)}</option>`);
function setMat(pt, n) { pt.material = n; const k = LOOKS[matOf(n).g]; if (k && !pt.colSet) pt.color = k[0]; projCache = null; commit(); if (mode === 'part') { renderPartView(); renderTree(); renderCheck(); } else if (mode === 'asm') renderAsm(); }
const metalOf = pt => !!LOOKS[matOf(pt.material).g]?.[1];
function massOf(st, mat, infill) {
  if (!st) return null; const q = matOf(mat), d = q.d; if (!(d > 0)) return null; const solidG = d * st.volume / 1000; if (!q.print) return { g: solidG, m: 0, solidG };
  const shell = Math.min(st.volume, st.area * 0.9), v = shell + (st.volume - shell) * infill / 100; // mm³ of plastic
  return { g: d * v / 1000, m: v / 1000 / 0.024053 / 100, solidG, print: true };
}
function matFacts(n) {
  const m = matOf(n), r = []; if (m.d) r.push(['Density', `${m.d} g/cm³`]); if (m.E) r.push(['Stiffness (E)', `${m.E} GPa`]); if (m.nu) r.push(['Poisson’s ratio', m.nu]); if (m.a) r.push(['Expansion', `${m.a} × 10⁻⁶ /K`]); if (m.s?.[0]) r.push(['Yield', `${m.s[0]} MPa`]); if (m.s?.[1]) r.push(['Tensile', `${m.s[1]} MPa`]);
  const s = m.s && (m.s[2] || m.s[3] || m.s[4]) ? [m.s[2], m.s[3], m.s[4]].filter(Boolean).join('. ') : '';
  return `${r.length ? `<dl class="stats">${r.map(q => `<dt>${q[0]}</dt><dd>${esc(q[1])}</dd>`).join('')}</dl>` : ''}${s ? `<p class="note">Strength is for: ${esc(s)}.</p>` : ''}${m.n || m.note ? `<p class="note">${esc(m.n || m.note)}</p>` : ''}${m.usual ? `<p class="note">No density is confirmed for this grade, so the everyday figure for ${esc(m.g.toLowerCase())} is used. Type the value from your certificate below to replace it.</p>` : m.d ? '' : '<p class="note">No density is confirmed for this one, so mass is left out. Type the value from your certificate below.</p>'}`;
}
function pickMaterial(pt = part(), done) {
  let cur = pt.material, q = '';
  const list = () => matList().map(([g, L]) => { const F = L.filter(k => (k + ' ' + g).toLowerCase().includes(q)); return F.length ? `<div class="grp">${g}</div>${F.map(k => `<button class="mrow ${k === cur ? 'on' : ''}" data-mat="${esc(k)}"><span>${esc(k)}</span><small>${matOf(k).d ? matOf(k).d + ' g/cm³' : 'no density'}</small></button>`).join('')}` : ''; }).join('') || '<p class="note">Nothing by that name. Add it as your own.</p>';
  const facts = () => { const m = matOf(cur); return `<h2>${esc(cur)}</h2>${matFacts(cur)}<div class="f"><label for="mDen">Density g/cm³</label><input id="mDen" inputmode="decimal" value="${m.d ?? ''}"><div class="hint">Change it to use your own figure in this project.</div></div><button class="btn pri" id="mUse" style="width:100%;margin-top:8px">Use for ${esc(pt.name)}</button>${m.mine ? `<button class="btn" id="mDrop" style="width:100%;margin-top:6px">${MATLIB[cur] ? 'Back to the library value' : 'Delete this material'}</button>` : ''}`; };
  const form = `<div class="f"><label for="mN">Name</label><input id="mN" autocomplete="off"></div><div class="f"><label for="mD">Density g/cm³</label><input id="mD" inputmode="decimal"></div><div class="f"><label for="mL">Looks like</label><select id="mL"><option value="">Plain colour</option>${Object.keys(LOOKS).map(k => `<option>${k}</option>`).join('')}</select></div><div class="f"><label for="mY">Yield MPa</label><input id="mY" inputmode="decimal"></div><div class="f"><label for="mT">Tensile MPa</label><input id="mT" inputmode="decimal"></div><div class="f"><label for="mS">Where from</label><input id="mS" autocomplete="off" placeholder="Certificate, datasheet"></div><button class="btn pri" id="mAdd" style="width:100%;margin-top:8px">Add material</button>`;
  modal('Material', `<div class="mats"><div><input id="mQ" class="mq" placeholder="Search materials" aria-label="Search materials" autocomplete="off"><div id="mList">${list()}</div></div><div><div id="mFacts">${facts()}</div><details class="pg"><summary>Add my own material</summary><div>${form}</div></details></div></div>`, (e, close) => {
    const r = e.target.closest('[data-mat]'); if (r) { cur = r.dataset.mat; $('#mList').innerHTML = list(); $('#mFacts').innerHTML = facts(); if (narrow()) $('#mFacts').scrollIntoView({ block: 'start', behavior: 'smooth' }); return; } const nm = v => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) && x > 0 ? x : null; };
    if (e.target.id === 'mUse') { const d = nm($('#mDen').value), m = matOf(cur); if (d && (d !== m.d || m.usual)) (P.settings.mats ||= {})[cur] = { ...(P.settings.mats?.[cur] || {}), d, g: m.g === 'Printing filament' ? undefined : m.g, print: m.print, n: 'Density typed by you' }; setMat(pt, cur); close(); done?.(); }
    if (e.target.id === 'mDrop') { delete P.settings.mats[cur]; if (!matOf(cur).g) { for (const p of P.parts) if (p.material === cur) p.material = 'PLA'; cur = 'PLA'; } commit(); $('#mList').innerHTML = list(); $('#mFacts').innerHTML = facts(); renderCheck(); }
    if (e.target.id === 'mAdd') { const n = $('#mN').value.trim(), d = nm($('#mD').value); if (!n) { toast('Give the material a name'); return; } if (matOf(n).g) { toast('That name is already in the list'); return; } if (!d) { toast('Type its density in g/cm³'); return; } const y = nm($('#mY').value), t = nm($('#mT').value), from = $('#mS').value.trim(); (P.settings.mats ||= {})[n] = { d, g: $('#mL').value || undefined, ...(y || t ? { s: [y, t, '', '', from] } : {}), n: from ? 'From: ' + from : '' }; cur = n; commit(); $('#mList').innerHTML = list(); $('#mFacts').innerHTML = facts(); toast('Added. It is saved with this project'); }
  }); $('#mQ').oninput = e => { q = e.target.value.trim().toLowerCase(); $('#mList').innerHTML = list(); };
}
const downM = pt => { const d = DOWN[pt.down || '']; return pt.down && d ? new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(d[0] * Math.PI / 180, d[1] * Math.PI / 180, 0)) : null; };
// the part turned the way it will be printed
function turnedOut(out, down) {
  if (!down || !out?.mesh) return out; const [rx, ry] = DOWN[down], M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx * Math.PI / 180, ry * Math.PI / 180, 0)), p = out.mesh.pos, q = new Float32Array(p.length), v = new THREE.Vector3(), b = new THREE.Box3();
  for (let i = 0; i < p.length; i += 3) { b.expandByPoint(v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(M)); q[i] = v.x; q[i + 1] = v.y; q[i + 2] = v.z; } return { ...out, mesh: { ...out.mesh, pos: q }, stats: { ...out.stats, bb: { min: b.min.toArray(), max: b.max.toArray() } } };
}
function overhangShare(out) {
  if (!out?.mesh) return 0; const { pos, tri } = out.mesh; let tot = 0, bad = 0; const zmin = out.stats.bb.min[2];
  const n = tri ? tri.length / 3 : pos.length / 9;
  for (let t = 0; t < n; t++) {
    const ia = tri ? tri[3 * t] : 3 * t, ib = tri ? tri[3 * t + 1] : 3 * t + 1, ic = tri ? tri[3 * t + 2] : 3 * t + 2;
    const ax = pos[3 * ia], ay = pos[3 * ia + 1], az = pos[3 * ia + 2], bx = pos[3 * ib] - ax, by = pos[3 * ib + 1] - ay, bz = pos[3 * ib + 2] - az, cx = pos[3 * ic] - ax, cy = pos[3 * ic + 1] - ay, cz = pos[3 * ic + 2] - az;
    const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx; const A = Math.hypot(nx, ny, nz) / 2; if (!A) continue; tot += A;
    if (nz / (2 * A) < -0.707 && Math.min(az, az + bz, az + cz) > zmin + 0.3) bad += A;
  }
  return tot ? bad / tot : 0;
}
function renderCheck() {
  const pt = part(); const out = activeOut; const st = out?.stats; const S = P.settings;
  let h = `<h2>Part properties</h2>
  <div class="f"><label for="cName">Part name</label><input id="cName" value="${esc(pt.name)}"></div>
  <div class="f"><label for="cNo">Part number</label><input id="cNo" value="${esc(pt.partNo || '')}"></div>
  <div class="f"><label for="cMat">Material</label><button class="btn pk has" id="cMat">${esc(pt.material)}</button></div>
  ${matFacts(pt.material)}
  <div class="f"><label for="cDown">Print with</label><select id="cDown">${[['', 'Bottom down, as drawn'], ['front', 'Front side down'], ['back', 'Back side down'], ['left', 'Left side down'], ['right', 'Right side down'], ['top', 'Top side down']].map(o => `<option value="${o[0]}" ${(pt.down || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>${pt.note ? `<div class="hint">${esc(pt.note)}</div>` : ''}</div>
  <div class="f"><label for="cCol">Colour</label><input id="cCol" type="color" value="${esc(pt.color)}" style="padding:3px"></div>
  ${clearRow('cClr', pt.clear, 'Transparency')}
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 14px"><button class="btn" id="cDupP">Duplicate part</button><button class="btn" id="cOppP">Opposite-hand part</button><button class="btn" id="cDelP" style="color:var(--cut)" ${P.parts.length < 2 ? 'disabled' : ''}>Delete part</button></div>
`;
  if (!st) { h += '<p class="empty">No solid to check yet.</p>'; $('#check').innerHTML = h; return; }
  const mq = massOf(st, pt.material, S.infill), pr = matOf(pt.material).print || pt.printChk, cen = out.mesh ? centroid(out.mesh).c : null;
  h += `<h2>Mass properties</h2><dl class="stats"><dt>Mass${mq?.print ? ' if solid' : ''}</dt><dd>${mq ? massIn(mq.solidG, MU_()) : 'no density'}</dd><dt>Volume</dt><dd>${st.rough ? 'about ' : ''}${volIn(st.volume, UL())}</dd><dt>Surface area</dt><dd>${areaIn(st.area, UL())}</dd>${cen ? `<dt>Centre of mass</dt><dd>${cen.map(v => L(v, 2)).join(', ')}</dd>` : ''}<dt>Size X × Y × Z</dt><dd>${[0, 1, 2].map(i => L(st.bb.max[i] - st.bb.min[i])).join(' × ')} ${UL()}</dd></dl><button class="btn" id="cInert" style="margin:4px 0">Moments of inertia</button><div id="inRes"></div>${mq && matOf(pt.material).usual ? `<p class="note">No density is confirmed for this grade, so the everyday figure for ${esc(matOf(pt.material).g.toLowerCase())} is used: ${matOf(pt.material).d} g/cm³.</p>` : ''}`;
  const probs = () => { const errs = Object.entries(out.errors || {}).filter(([k]) => fOf(k)), vErr = Object.entries(out.varErrors || {}), wr = Object.entries(out.warns || {}).filter(([k]) => fOf(k)); return errs.length || vErr.length || wr.length ? `<h2 style="margin-top:14px">Problems</h2>${vErr.map(([k, v]) => `<div class="errbox">Variable ${esc(k)}: ${esc(v)}</div>`).join('')}${errs.map(([k, v]) => `<div class="errbox"><b>${esc(fOf(k).name)}</b>: ${esc(v)}</div>`).join('')}${wr.map(([k, v]) => `<div class="errbox warn"><b>${esc(fOf(k).name)}</b>: ${esc(v)}</div>`).join('')}` : ''; };
  if (!pr) { $('#check').innerHTML = h + '<button class="btn" id="cAny" style="margin-top:12px">Check it for 3D printing too</button>' + probs(); return; }
  h += `<h2 style="margin-top:16px">Print check · ${esc(P.printer.name)}</h2>`;
  const tn = turnedOut(out, pt.down), tb = tn.stats.bb;
  const sx = st.bb.max[0] - st.bb.min[0], sy = st.bb.max[1] - st.bb.min[1], sz = st.bb.max[2] - st.bb.min[2];
  const [BX, BY, BZ] = P.printer.dims; const [px, py, pz] = [0, 1, 2].map(i => tb.max[i] - tb.min[i]), fits = (px <= BX && py <= BY || px <= BY && py <= BX) && pz <= BZ; const fitsRot = Math.hypot(px, py) <= Math.hypot(BX, BY) && pz <= BZ && !fits && Math.min(px, py) <= Math.min(BX, BY);
  const below = !pt.down && st.bb.min[2] < -0.01; const oh = overhangShare(tn);
  const issues = [];
  if (!fits) issues.push(fitsRot ? 'Too big for the plate straight on; it may fit turned diagonally.' : `Larger than the ${BX} × ${BY} × ${BZ} mm build volume. Split into two parts cuts it and adds pins that line the halves up.`);
  if (below) issues.push(`Part goes ${fx(-st.bb.min[2], 2)} mm below the plate. Slicers drop it to the plate on import, so the lowest point becomes the first layer.`);
  if (pz > 40 && pz > 6 * Math.min(px, py)) issues.push(`Tall and thin (${fx(pz, 0)} mm high on ${fx(Math.min(px, py), 0)} mm): use a brim, or lay it down.`);
  if (st.parts > 1) issues.push(`${st.parts} separate bodies — they will print as loose pieces.`);
  if (oh > 0.04) issues.push(`${fx(oh * 100, 0)}% of the surface overhangs more than 45° and will need supports or reorienting. Turn on Overhangs to see where.`);
  const pn = esc(P.printer.name); h += `<div class="verdict ${!fits ? 'bad' : issues.length ? 'mid' : 'good'}">${!fits ? `Does not fit the ${pn} as it is.` : issues.length ? `Fits the ${pn}, with notes below.` : `Fits the ${pn} and prints without supports in this orientation.`}</div>`;
  if (issues.length) h += `<ul class="note" style="padding-left:18px;margin:0 0 10px">${issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;
  const m = mq?.print ? mq : null;
  h += `<dl class="stats">${m ? `<dt>Printed mass (est.)</dt><dd>${fx(m.g, 1)} g</dd><dt>Filament (est.)</dt><dd>${fx(m.m, 2)} m</dd><dt>Cost (est.)</dt><dd>${fx(m.g / 1000 * S.costKg, 2)} ${esc(S.currency)}</dd>` : ''}
  <dt>Overhang area</dt><dd>${fx(oh * 100, 0)} %</dd><dt>Triangles</dt><dd>${st.tris.toLocaleString()}</dd>${st.genus != null ? `<dt>Through-holes (genus)</dt><dd>${st.genus}</dd>` : ''}</dl>
  ${m ? `<p class="note">The estimate assumes about 0.9 mm of solid walls plus ${S.infill}% infill and a typical density of ${matOf(pt.material).d} g/cm³ (check your spool). Your slicer gives the real figure. Change infill and cost in the BOM tab.</p>` : ''}`;
  h += probs();
  $('#check').innerHTML = h;
}
$('#check').addEventListener('input', e => { const pt = part(); if (e.target.id === 'cName') { pt.name = e.target.value; renderPartSel(); } if (e.target.id === 'cNo') pt.partNo = e.target.value; if (e.target.id === 'cCol') { pt.color = e.target.value; pt.colSet = true; renderPartView(); } if (e.target.id === 'cClr') setClear(pt, e.target); });
$('#check').addEventListener('change', e => { const pt = part(); if (e.target.id === 'cDown') { pt.down = e.target.value; renderCheck(); if (V.overhang) renderPartView(); } commit(); });
$('#check').addEventListener('click', e => {
  const pt = part(); if (e.target.id === 'cMat') { pickMaterial(pt); return; } if (e.target.id === 'cAny') { pt.printChk = !pt.printChk; commit(); renderCheck(); return; }
  if (e.target.id === 'cOppP') { oppHand(pt); return; } if (e.target.id === 'cInert') { inertiaOf(pt); return; }
  if (e.target.id === 'cDupP') { const c = JSON.parse(JSON.stringify(pt)); c.id = uid(); c.name = pt.name + ' copy'; if (blobs[pt.id]) blobs[c.id] = blobs[pt.id]; for (const f of c.doc?.features || []) { const old = f.id; f.id = uid(); if (blobs[old]) blobs[f.id] = blobs[old]; for (const g of c.doc.features) if (g.p.ref === old) g.p.ref = f.id; } P.parts.push(c); setActive(c.id); }
  if (e.target.id === 'cDelP' && P.parts.length > 1) { const kid = P.parts.find(p => p !== pt && fromParts(p).has(pt.id)); if (kid) { toast(`${kid.name} is made from this part. Delete that one first`); return; } const used = SB.every().filter(i => i.part === pt.id).length; P.parts = P.parts.filter(p => p !== pt); for (const a of [P.asm, P.root, ...SB.all().map(q => q.asm)].filter(Boolean)) a.items = a.items.filter(i => i.part !== pt.id); toast(`Deleted ${pt.name}${used ? ` and ${used} assembly placement${used > 1 ? 's' : ''}` : ''}. Undo brings it back.`); setActive(P.parts[0].id); }
});

// ---------------- ribbon: every everyday tool one tap away ----------------
const RIB = {
  part: [[['a:sk', 'sketchV', 'Sketch'], ['x:smart', 'dimV', 'Smart dimension'], ['a:sk', 'boss', 'Extruded boss'], ['a:sketchcut', 'cutx', 'Extruded cut'], ['a:revsk', 'revolve', 'Revolve'], ['f:sweep', 'sweep', 'Sweep'], ['f:loft', 'loft', 'Loft'], ['a:outline', 'outline', 'Use outline'], ['a:text', 'text', 'Text']], [['a:hole', 'hole', 'Hole'], ['f:thread', 'thread', 'Thread'], ['f:insert', 'insert', 'Insert hole']], [['e:fillet', 'fillet', 'Fillet'], ['e:chamfer', 'chamfer', 'Chamfer'], ['f:shell', 'shell', 'Shell'], ['f:draft', 'draft', 'Draft'], ['f:rib', 'rib', 'Rib'], ['e:moveface', 'moveface', 'Move face'], ['e:delface', 'delface', 'Delete face']], [['f:frame', 'frame', 'Welded frame'], ['f:smooth', 'smooth', 'Smooth body'], ['f:labels', 'labels', 'Labels around'], ['f:surf', 'surf', 'Curved sheet'], ['e:thicken', 'thicken', 'Thicken face']], [['f:lpattern', 'lpattern', 'Linear pattern'], ['f:cpattern', 'cpattern', 'Circular pattern'], ['f:fpattern', 'fpattern', 'Fill a face'], ['f:mirror', 'mirror', 'Mirror'], ['a:plane', 'plane', 'Plane'], ['x:split', 'planecut', 'Split in two']], [['f:flange', 'flange', 'Edge flange'], ['x:flat', 'flatV', 'Flat pattern']], [['f:box', 'box', 'Box'], ['f:cylinder', 'cylinder', 'Cylinder'], ['c:bAdd', 'scale', 'All tools']], [['c:tMeas', 'measureV', 'Measure'], ['x:lib', 'lib', 'Library'], ['x:stress', 'stressV', 'Stress check'], ['x:thin', 'overV', 'Wall thickness'], ['x:print', 'pdfV', 'Save for printing']]],
  asm: [[['c:bIns', 'insertC', 'Insert part'], ['m:new', 'mateV', 'Mate'], ['c:tMove', 'moveV', 'Move']], [['s:hide', 'eyeOff', 'Hide'], ['s:glass', 'glassV', 'Transparent'], ['s:iso', 'soloV', 'Isolate'], ['s:lin', 'lpattern', 'Pattern'], ['x:sub', 'subV', 'Subassembly']], [['c:iChk', 'clash', 'Interference'], ['c:tMeas', 'measureV', 'Measure'], ['x:film', 'filmV', 'Video']]],
  dwg: [[['c:dAuto', 'autoV', 'Dimension for me'], ['c:dAddDim', 'dimV', 'Smart dimension'], ['c:dMeas', 'measureV', 'Measure'], ['c:dAddNote', 'noteV', 'Note'], ['c:dAddWeld', 'weldV', 'Weld symbol'], ['x:cut', 'sectionV', 'Section'], ['x:det', 'detailV', 'Detail view'], ['c:dAddG', 'frameV', 'Tolerance frame'], ['c:dAddD', 'datumV', 'Datum']], [['c:dPdf', 'pdfV', 'Save PDF']]], bom: []
};
function ribbon() { if (D?.S.on) { D.ribbon(); D.hud(); return; } const r = $('#ribbon'), G = RIB[mode] || []; r.style.display = G.length ? '' : 'none'; r.innerHTML = G.map(g => `<div class="rg">${g.map(([k, i, l]) => `<button data-r="${k}">${icon(i, '')}<span>${l}</span></button>`).join('')}</div>`).join(''); }
$('#ribbon').onclick = e => {
  const b = e.target.closest('[data-r]'); if (b) runCmd(b.dataset.r, b.textContent);
};
function newRevolve(cut) { const pl = planeAt; tapbar(null); const f = addFeature('revolve', { sk: { shape: 'sketch', ents: [] } }, true); if (cut) { f.op = 'cut'; f.name = f.name.replace('Revolve', 'Cut-Revolve'); } if (pl) { setOnPlane(f, pl.plane); commit(); } buildActive().then(() => editSketch(f, true)); }
function runCmd(key, l) {
  const [k, v] = key.split(':'); if (MS.on && (['a', 'f', 'e', 'm'].includes(k) || ['c:bIns', 'c:tMove', 'x:stress', 'x:sub'].includes(key))) MS.stop(); if (mode === 'asm' && ['iChk'].includes(v)) showTab('inst');
  if (key === 'x:smart') { smartDim(); return; } if (key === 'x:split') { SPL.open(); return; } if (key === 'x:flat') { FLT.open(); return; } if (key === 'x:film') { FM.open(); return; } if (key === 'x:cut' || key === 'x:det') { D.sheetTool(v); return; } if (key === 'x:lib') { LB.open(); return; } if (key === 'x:qa') { FC.open(); return; } if (key === 'x:thin') { wallThick(); return; } if (key === 'x:print') { PB.open('part'); return; } if (key === 'x:stress') { ST.start(); return; } if (k === 'c') { const t = $('#' + v); if (t) t.click(); else toast('Open the panel below first'); return; } if (k === 's') { const t = $(`[data-as="${v}"]`); if (t) t.click(); else toast('Tap a component first'); return; } if (key === 'x:sub') { newSub(); return; } if (k === 'm') { MU.start(v === 'new' ? null : v); return; }
  if (meshOnly()) return; if (k === 'a') { askPlane(v, l); return; }
  if (k === 'e' && ['thicken', 'moveface', 'delface'].includes(v)) { if (tapAt?.q) { tapDo(v, { hit: tapAt }); return; } if (!doc().features.length) { toast('Make a solid first'); return; } addFeature(v); return; } if (k === 'e' && tapAt?.edge) { tapDo(v, { hit: tapAt }); return; } if (k === 'e' || ['shell', 'draft', 'rib', 'thicken', 'moveface', 'delface', 'lpattern', 'cpattern', 'fpattern', 'mirror'].includes(v)) { if (!doc().features.length) { toast('Make a solid first'); return; } }
  if (v === 'revolve') { newRevolve(); return; } if (v === 'thread' && activeOut?.stats) { const t = tapAt?.round ? tapAt : null; const f = addFeature(v, null, !!t); if (t) { sitThread(f, t, t.q); tapbar(null); commit(); renderProps(); buildActive(); } else startPick('tf'); return; } addFeature(v);
}
for (const [k, i] of [['iso', 'isoV'], ['top', 'topV'], ['front', 'frontV'], ['right', 'rightV'], ['fit', 'fitV']]) { const b = $(`.tools [data-v=${k}]`); b.innerHTML = icon(i, '') + `<span>${b.textContent}</span>`; }
for (const [k, i] of [['tSec', 'sectionV'], ['tMeas', 'measureV'], ['tOver', 'overV'], ['tEdge', 'edgesV'], ['tLook', 'styleV'], ['tShow', 'eye'], ['tXray', 'glassV'], ['tMove', 'moveV'], ['tPlanes', 'planesV'], ['tBed', 'bedV']]) { const b = $('#' + k); b.innerHTML = icon(i, '') + `<span>${b.textContent}</span>`; }

// ---------------- viewport tools ----------------
$('.tools').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b && V) V.view(b.dataset.v); });
$('#tSec').onclick = () => SEC.toggle();
const withCut = (d, cut) => cut ? { ...d, features: [...d.features, { id: '~cut', name: 'Cut', type: 'viewcut', op: '', p: { cut } }] } : d; // the engine makes the same cut, so its faces are real
SEC = section({ V, bar: $('#secbar'), svg: $('#secSvg'), esc, toast, L: v => L(v, 2), UL, UF, narrow, shown: () => P && (mode === 'part' || mode === 'asm') && !ST?.st?.r, busy: () => HN?.busy || !!V.areaOn, measuring: () => MS.on || MU?.on, store: () => mode === 'asm' ? P.asm : part(), quiet: () => commitQuiet(), redraw: () => { mode === 'asm' ? renderAsm() : mode === 'part' && renderPartView(); $('#tSec').classList.toggle('on', SEC.on); },
  num: t => { try { return evalExpr(String(t), scopeNow()) * UF(); } catch (e) { return NaN; } }, deg: t => { try { return +evalExpr(String(t), scopeNow()); } catch (e) { return NaN; } }, parts: () => mode !== 'asm' ? null : [...new Set(leaves().map(i => i.part))].map(id => P.parts.find(p => p.id === id)).filter(Boolean).map(p => ({ id: p.id, name: p.name })), partOf: id => SB.leaf(id)?.part,
  refs: async hit => { const id = mode === 'asm' ? hit.object.userData.id : null, w = MSw(id); if (!w) return null; const q = w.T ? new THREE.Vector3(...hit.point.toArray()).applyMatrix4(poseM4(w.T).invert()).toArray() : hit.point.toArray(), r = await K.call({ kind: 'mateRefs', doc: w.doc, meshes: w.meshes, q, tol: 0.4 }), f = r.refs?.face; if (!f) return null; if (w.T) { const M = poseM4(w.T); f.p = new THREE.Vector3(...f.p).applyMatrix4(M).toArray(); if (f.n) f.n = new THREE.Vector3(...f.n).transformDirection(M).toArray(); } f.at = hit.point.toArray(); return { face: f }; },
  slice: async cut => { const w = MSw(null); if (!w) throw new Error('This part has no exact faces to work with'); const { r, unavailable } = await K.call({ kind: 'slice', doc: w.doc, meshes: w.meshes, cut }); if (unavailable) throw new Error('This needs the exact engine'); const u = UF(), i4 = v => { const x = v / u ** 4; return `${x >= 1e4 || x < 0.01 ? x.toExponential(4).replace('e+', ' × 10^').replace('e-', ' × 10^-') : +x.toPrecision(5)} ${UL()}⁴`; }; return [['Area', areaIn(r.area, UL())], ['Length round it', `${L(r.per, 2)} ${UL()}`], ['Centre', r.c.map(v => L(v, 2)).join(', ')], ['Second moment, stiffest way', i4(r.max)], ['Second moment, weakest way', i4(r.min)], ['Polar, both together', i4(r.polar)]]; },
  draws: (q, f) => { if (q.k === 'pick' || q.a || q.b) { toast('The drawing takes a straight X, Y or Z cut from here. For any other line use Section View on the Drawing tab'); return; } const src = mode === 'asm' ? 'asm' : part().id; if (mode === 'part') sheetFor(part()); if (String(P.dwg.src).split('|')[0] !== src && P.dwg.src !== src) drawOf(src); const D = P.dwg; D.views.section = true; D.secAxis = q.k; D.secPos = +(f.off / UF()).toFixed(5); if (SEC.S.whole?.length) D.whole = [...SEC.S.whole]; commit(); setMode('dwg'); } });
const poseM4 = T => mat4({ x: T[0], y: T[1], z: T[2], rx: T[3], ry: T[4], rz: T[5] }), scopeNow = () => mode === 'part' ? scope() : resolveVars([], P.settings.fits).scope;
function updSection() { if (!SEC) return; SEC.after(); $('#tSec').classList.toggle('on', SEC.on); }
if (V) { const c = V.renderer?.domElement || V.host.querySelector('canvas'); let ev = null, raf = 0; const go = () => { raf = 0; hov.t = 0; if (ev) hoverAt(ev); }; c.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; if (e.buttons) { hoverOff(); return; } ev = { clientX: e.clientX, clientY: e.clientY }; if (hov.cost > 25) { clearTimeout(hov.t); hov.t = setTimeout(go, 90); } else if (!raf) raf = requestAnimationFrame(go); }); for (const t of ['pointerdown', 'pointerleave', 'wheel']) c.addEventListener(t, () => { ev = null; hoverOff(); }, { passive: true }); }
$('#tLook').onclick = e => menu(e.currentTarget, styleItems(), 'left'); $('#tShow').onclick = e => menu(e.currentTarget, showItems(), 'left'); V.tangent = SHOW.tangent; V.zebra = !!SHOW.zebra; V.noShadow = !!SHOW.noShadow; V.gridOff = !!SHOW.noGrid; if (V.gridOff) V.makeBed();
$('#tEdge').onclick = () => { V.showEdges = !V.showEdges; $('#tEdge').classList.toggle('on', V.showEdges); mode === 'asm' ? renderAsm() : renderPartView(); };
$('#tOver').onclick = () => { V.overhang = !V.overhang; $('#tOver').classList.toggle('on', V.overhang); mode === 'asm' ? renderAsm() : renderPartView(); };
// ---------------- wall thickness, in colour ----------------
const TH = { on: false, lim: 1.2, of: null, geo: null, t: null };
function thinGeo(out) {
  if (TH.of !== out || TH.was !== TH.lim) { if (TH.of !== out) { const r = thickness(out.mesh.pos, out.mesh.tri); TH.pos = r.pos; TH.t = r.t; } TH.of = out; TH.was = TH.lim; const n = TH.t.length, C = new Float32Array(9 * n), c = [new THREE.Color(0xd92b2b), new THREE.Color(0xf09a2e), new THREE.Color(0x9fb0c2), new THREE.Color(0x7f93a8)]; let all = 0, thin = 0; const S = []; for (let i = 0; i < n; i++) { const t = TH.t[i], k = t < 0.67 * TH.lim ? c[0] : t < TH.lim * 0.995 ? c[1] : t < 2 * TH.lim ? c[2] : c[3]; for (let j = 0; j < 3; j++) { C[9 * i + 3 * j] = k.r; C[9 * i + 3 * j + 1] = k.g; C[9 * i + 3 * j + 2] = k.b; } const o = 9 * i, p = TH.pos, a = Math.hypot((p[o + 4] - p[o + 1]) * (p[o + 8] - p[o + 2]) - (p[o + 5] - p[o + 2]) * (p[o + 7] - p[o + 1]), (p[o + 5] - p[o + 2]) * (p[o + 6] - p[o]) - (p[o + 3] - p[o]) * (p[o + 8] - p[o + 2]), (p[o + 3] - p[o]) * (p[o + 7] - p[o + 1]) - (p[o + 4] - p[o + 1]) * (p[o + 6] - p[o])) / 2; all += a; if (t < TH.lim * 0.995) thin += a; if (isFinite(t)) S.push([t, a]); }
    S.sort((x, y) => x[0] - y[0]); let w = 0; TH.min = S[0]?.[0]; for (const [t, a] of S) { w += a; if (w > Math.min(0.0005 * all, 2)) { TH.min = t; break; } } /* a sliver right at a corner is not a wall */ TH.share = all ? thin / all : 0; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(TH.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); TH.geo = g; }
  return TH.geo;
}
function thinCard() { const b = $('#thinCard'); b.classList.toggle('show', TH.on && mode === 'part' && !!activeOut?.mesh); if (!b.classList.contains('show')) return; b.innerHTML = `<div><b>Wall thickness</b><span>${TH.share > 0.0005 ? `Thinnest about <b>${L(TH.min, 2)} ${UL()}</b>. ${Math.max(1, Math.round(TH.share * 100))}% of the skin is under the limit.` : `Nothing under the limit. Thinnest about ${L(TH.min, 2)} ${UL()}.`} Tap the part to read a spot.</span></div><label>Limit <input id="thLim" inputmode="decimal" value="${+(TH.lim / UF()).toFixed(3)}"> ${UL()}</label><button class="ib" id="thX" aria-label="Close wall thickness"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`; }
function wallThick(on) { if (on === undefined) on = !TH.on; if (on && mode !== 'part') setMode('part'); if (on && part().kind === 'mesh') { /* a scan can be checked too */ } TH.on = on; if (on) { if (V.overhang) $('#tOver').click(); if (MS.on) MS.stop(); setStatus('Measuring the walls…', 'busy'); } $('#tThin')?.classList.toggle('on', on); setTimeout(() => { renderPartView(); if (on && activeOut) saidBuild(activeOut.varErrors ? activeOut : { errors: {}, ms: 0, ...activeOut }); }, 30); }
$('#thinCard').addEventListener('change', e => { if (e.target.id !== 'thLim') return; const v = lenOf(e.target.value); if (!(v > 0)) { toast('Type a thickness above 0'); thinCard(); return; } TH.lim = v; renderPartView(); }); $('#thinCard').addEventListener('click', e => { if (e.target.closest('#thX')) wallThick(false); });
let measPts = [];
$('#tMeas').onclick = () => { MS.on && !MS.smart ? MS.stop() : MS.start(false); measReset(); };
// ---------- stress check ----------
const ST = stress({ box: $('#feaCard'), get V() { return V; }, esc, toast, part, L: v => L(v), UL, len: mm => { const v = mm / UF(); return Math.abs(v) >= 0.01 ? L(mm) : String(+v.toPrecision(2)); }, matOf, commit: () => commit(), small: () => narrow() || matchMedia('(pointer:coarse)').matches, num: x => { try { return +evalExpr(String(x), scope()); } catch (e) { return NaN; } },
  face: async (q, ref) => { const r = await K.call({ kind: 'mateRefs', doc: part().doc, meshes: meshesFor(part().doc), q, tol: 0.4, ...(ref ? { ref, show: true } : {}) }); return r.refs?.face; },
  solve: async (q, told) => { K.told = told; try { return (await K.call({ kind: 'fea', doc: part().doc, meshes: meshesFor(part().doc), q })).r; } finally { K.told = null; } }, stop: () => { cache = {}; geoCache = {}; K.restart(); },
  begin: () => { if (MS.on) MS.stop(); if (ses) okEdit(); sel = null; tapbar(null); closeDim(); renderTree(); renderPartView(); if (narrow()) { ST.sheet = sheet; setSheet('shut'); } $('#tStress')?.classList.add('on'); }, done: () => { renderPartView(); if (narrow() && ST.sheet) setSheet(ST.sheet); },
  plain: () => renderPartView(), show: (pos, col, tri) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(tri, 1)); g.computeVertexNormals(); V.setItems([{ id: 'fea', geo: g, edges: new THREE.BufferGeometry(), color: 0xffffff, vcol: true }]); } });
function smartDim() { if (mode === 'dwg') { $('#dAddDim')?.click(); return; } if (mode === 'part' && meshOnly()) return; MS.on && MS.smart ? MS.stop() : MS.start(true); measReset(); }
function measReset() { measPts = []; V?.clearMeasure(); $('#measBox').classList.remove('show'); }
// double-click: straight to the settings of the feature under the pointer, with its sizes on the model. In an assembly it opens that part there
let lastTap = null;
function openHit(hit) {
  if (mode === 'part') { if (picking(fOf(sel)) || part().kind === 'mesh' || activeOut?.engine !== 'exact') return false; const my = ++tapSeq; probe(hit).then(o => { if (!o || my !== tapSeq || mode !== 'part') return; const id = o.hit.owner; if (!fOf(id)) return; tapbar(null); V.clearMeasure(); if (sel !== id) { sel = id; renderTree(); renderProps(); } buildActive(); showTab('edit'); }); return true; }
  if (mode !== 'asm') return false; const it = SB.leaf(hit.object.userData.id), pt = it && P.parts.find(p => p.id === it.part); if (!pt) return false; const cfg = it.cfg, l = hit.object.worldToLocal(hit.point.clone());
  (async () => { let id = null; if (pt.kind !== 'mesh') try { id = (await K.call({ kind: 'probe', doc: plainOn() ? docS(pt, cfg) : docFor(pt, cfg), q: l.toArray(), tol: 1, opts: { meshes: meshesFor(pt.doc) } })).hit?.owner; } catch (e) { } if (mode !== 'asm') return; setActive(pt.id); if (cfg && cfg !== activeCfg(pt)) setCfg(cfgs(pt).indexOf(cfg)); setMode('part'); toast(`Opened ${pt.name}. Assembly takes you back`); if (id && fOf(id)) { sel = id; renderTree(); renderProps(); buildActive(); showTab('edit'); } })(); return true;
}
if (V) V.onPick = (hit, ev) => {
  if (SEC?.picking) { SEC.pick(hit); return; }
  if (TH.on && mode === 'part' && !MS.on) { if (hit?.object && hit.faceIndex >= 0) { const t = TH.t[hit.faceIndex]; toast(isFinite(t) ? `${L(t, 2)} ${UL()} thick here` : 'No wall behind this spot'); } return; }
  if (MS.on && ev && hit?.cap == null && SEC?.on && only() !== 'face') hit = V.cutNear(ev, hit) || hit;
  if (hit?.cap != null) { if (MS.on) { under = null; MS.tap(hit); } else if (MU.on || want || pickFor || picking(fOf(sel))) toast('That is the cut face of the section, not a face of the part. Tap the part itself'); return; }
  if (MU.on) seating = null; if (mode === 'asm' && seating && ev && !HN?.busy) { const id = seating; seatAt(id, [ev.clientX, ev.clientY]).then(ok => { if (ok) seating = null; else toast('No round hole there. Tap closer to the rim'); }).catch(e => toast(e.message)); return; }
  if (mode === 'asm' && hit?.object && asmX.tapped(SB.topId(hit.object.userData.id))) return;
  if (ev) { const b = V.host.getBoundingClientRect(), t = performance.now(), l = lastTap; tapPt = [ev.clientX - b.left, ev.clientY - b.top]; lastTap = { t, p: tapPt, hit: hit && !hit.plane ? hit : null }; if (l && t - l.t < 420 && Math.hypot(l.p[0] - tapPt[0], l.p[1] - tapPt[1]) < (ev.pointerType === 'touch' ? 26 : 8) && hit && !hit.plane && !MS.on && !want && !pickFor && !MU.on) { lastTap = null; if (openHit(hit)) return; } }
  closeDim();
  if (ST.on) { ST.tapped(hit); return; }
  if (MS.on || MU.on) under = hit && ev && !hit.plane ? { L: V.through(ev), n: 0, pose: mode === 'asm' ? poses() : null } : null;
  if (MS.on) { if (hit && !hit.plane) edgeOf(hit, ev).then(measureTap); else MS.tap(null); return; }
  if (mode === 'part') {
    if (want && hit?.plane) { if (want === 'outline' || want === 'dxf') { toast('Tap a flat face of the solid'); return; } tapDo(endWant(), { plane: hit.plane, name: hit.name }); return; }
    if (hit?.plane) { if (pickFor) { pickHit(hit); return; } if (/^pl:/.test(hit.plane)) { sel = hit.plane.slice(3); renderTree(); renderProps(); } tapbar({ plane: hit.plane, name: hit.name }); return; }
    const f = fOf(sel), u = unitK(doc()?.units), q = hit && [hit.point.x / u, hit.point.y / u, hit.point.z / u].map(v => +v.toFixed(4));
    if (pickFor) { pickHit(hit, q); return; }
    if (hit && picking(f) && ['fillet', 'chamfer'].includes(f.type) && pickBy !== 'edge') { roundFace(f, q, pickBy === 'loop'); return; }
    if (hit && picking(f)) {
      f.p.picks = f.p.picks || []; const near = activeOut?.engine === 'exact' ? -1 : f.p.picks.findIndex(p0 => { const p = Array.isArray(p0) ? p0 : p0.mid; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 3 / u; });
      if (near >= 0) f.p.picks.splice(near, 1); else f.p.picks.push(q); commit(); renderProps(); buildActive(); return;
    }
    if (!hit) { if (want) return; tapbar(null); if (D?.S.on && !D.S.two && ses && document.body.classList.contains('propopen')) return; if (sel) { sel = null; renderTree(); renderProps(); buildActive(); } return; }
    if (part().kind !== 'mesh' && activeOut?.engine === 'exact') probeTap(hit, q); return;
  }
  if (mode === 'asm') { if (MU.on) { if (hit && ev) edgeOf(hit, ev).then(h => MU.tapped(h)); else MU.tapped(hit); return; } asmSel = hit ? SB.topId(hit.object.userData.id) : null; asmPart = hit ? hit.object.userData.id : null; renderAsm(); asmBar(); }
};

// ---------------- assembly ----------------
// suppressed components are left out of everything: view, mates, interference, mass, parts list and exports. Hidden ones are only not drawn.
const active = () => P.asm.items.filter(i => !i.sup), SB = subs({ get P() { return P; }, uid }), FX = flexing(SB, () => 0), { settle, begin, drag, freedom, reading, spinNow } = FX, leaves = (items = P.asm.items) => SB.leaves(items), subName = it => SB.get(it.sub)?.name || 'Subassembly', itemName = it => it.sub ? subName(it) : cfgLabel(P.parts.find(p => p.id === it.part), it.cfg);
const asmX = asmx({ itemName: it => itemName(it), main: () => SB.asmOf(null), topId: id => SB.topId(id), get P() { return P; }, get V() { return V; }, get mode() { return mode; }, esc, icon, toast, mat4: i => mat4(i), cfgLabel, commit, solveMates: () => solveMates(), lenOf: v => lenOf(v), UF, UL, renamed: (a, b) => { const D = P.dwg, f = q => { if (q.src === a) q.src = b; }; f(D); (D.pages || []).forEach(f); if (D.sets?.[a]) { D.sets[b] = D.sets[a]; delete D.sets[a]; } } });
// a length typed into a display-unit box, in mm: accepts sums and units, e.g. 1in + 3
const lenOf = s => { try { const v = evalExpr(s, resolveVars([], P.settings.fits, P.units).scope); return isFinite(v) ? v * UF() : NaN; } catch (e) { return NaN; } };
const mat4 = it => new THREE.Matrix4().compose(new THREE.Vector3(+it.x || 0, +it.y || 0, +it.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler((+it.rx || 0) * Math.PI / 180, (+it.ry || 0) * Math.PI / 180, (+it.rz || 0) * Math.PI / 180, 'ZYX')), new THREE.Vector3(1, 1, 1));
let asmSeq = 0;
async function asmGeos(items) {
  const res = [], all = new Set(items.map(i => i.part)).size, seen = new Set();
  if (all > 3) await crew.build([...new Map(items.map(i => [i, P.parts.find(p => p.id === i.part)]).filter(q => q[1]).map(([i, pt]) => [ck(pt, i.cfg), [pt, i.cfg, plainOn()]])).values()], (k, n) => { if (mode === 'asm') setStatus(`Building part ${k} of ${n}…`, 'busy'); });
  for (const it of items) { if (!seen.has(it.part)) { seen.add(it.part); const p0 = P.parts.find(p => p.id === it.part), c0 = p0 && (cache[ck(p0, it.cfg) + '~'] || cache[ck(p0, it.cfg)]); if (all > 2 && mode === 'asm' && c0?.key !== (p0 && keyOf(p0, it.cfg))) setStatus(`Building part ${seen.size} of ${new Set(items.map(i => i.part)).size}…`, 'busy'); }
    const pt = P.parts.find(p => p.id === it.part); if (!pt) continue;
    try { const out = await outFor(pt, it.cfg, plainOn()); const g = geoFor(pt, out, it.cfg, plainOn()); if (g) res.push({ it, pt, g }); } catch (e) { if (e.message !== 'cancelled') toast(pt.name + ': ' + e.message); }
  }
  return res;
}
$('#cThr').onchange = e => { P.settings.realThreads = e.target.checked; projCache = null; commit(); renderAsm(); };
async function renderAsm() {
  $('#cThr').checked = !!P.settings.realThreads;
  renderComp(); renderInst(); renderMates(); if (MU?.on) MU.marks();
  if (!V || mode !== 'asm') return; const my = ++asmSeq;
  const slow = setTimeout(() => setStatus('Building parts…', 'busy'), 180);
  const full = await asmGeos(leaves()); clearTimeout(slow); if (my !== asmSeq || mode !== 'asm') return; const list = full.filter(q => !q.it.hide);
  const boxes = list.map(({ it, g }) => g.geo.boundingBox.clone().applyMatrix4(mat4(it)));
  const off = asmX.drawn(list, boxes); asmX.panel();
  SEC?.apply(); V.setItems(list.map(({ it, pt, g }, i) => { const m = mat4(it).premultiply(new THREE.Matrix4().makeTranslation(...off[i])), q = propOf(pt, it.cfg); return { id: it.id, geo: g.geo, edges: g.edges, sharp: g.sharp, pick: g.pick, look: it.look || P.asm.items.find(i => i.id === SB.topId(it.id))?.look, color: q.color, metal: metalOf(q), matrix: m, sel: (it.top || it.id) === asmSel, glass: it.glass, clear: pt.clear }; })); addLooks();
  asmSize(list);
  const bad = P.parts.filter(p => leaves().some(i => i.part === p.id && partErr(p, i.cfg))); renderComp();
  setStatus(bad.length ? `Problem in ${bad.map(p => p.name).join(', ')}` : `${P.asm.items.length} component${P.asm.items.length === 1 ? '' : 's'} · ${new Set(leaves().map(i => i.part)).size} unique parts`, bad.length ? 'bad' : '');
  { const h = P.asm.items.filter(i => i.hide && !i.sup).length; $('#stHid').textContent = h ? `${h} hidden · ${P.asm.before ? 'Exit isolate' : 'Show all'}` : ''; $('#stHid').style.display = h ? '' : 'none'; }
  if (needFit) { needFit = false; V.view('iso'); } updSection(); MS.refresh();
}
// a hole with sizes of its own always has a head big enough to draw
function fillHole(f) { if (f.type === 'hole' && f.p.std === 'custom') { try { const dd = evalExpr(f.p.d, scope()); if (!(evalExpr(f.p.cbd, scope()) > dd)) f.p.cbd = String(+(dd * 1.8).toFixed(2)); if (!(evalExpr(f.p.csd, scope()) > dd)) f.p.csd = String(+(dd * 2).toFixed(2)); if (!(evalExpr(String(f.p.cbh || '').trim() || '0', scope()) > 0)) f.p.cbh = String(+(dd * 0.9).toFixed(2)); } catch (e) { } } }
const waiting = f => ses?.fresh && ses.id === f?.id && picking(f) && !(f.p.picks || []).length; // a new feature that is still being told where to go
const partErr = (pt, cfg) => { const o = (cache[ck(pt, cfg) + '~'] || cache[ck(pt, cfg)])?.out; return !!(o && Object.keys(o.errors || {}).length); };
const held = id => { const f = dofs().get(id); return !f ? '' : f.n === 6 ? 'free' : !f.n ? 'held' : 'can ' + [f.slide ? 'slide' : '', f.turn ? 'turn' : ''].filter(Boolean).join(' and '); };
function renderComp() {
  { const S = SB.all().filter(q => SB.fits(q.id)), was = $('#insSel').value, o = p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`; $('#insSel').innerHTML = S.length ? `<optgroup label="Parts">${P.parts.map(o).join('')}</optgroup><optgroup label="Subassemblies">${S.map(q => `<option value="sub:${esc(q.id)}">${esc(q.name)}</option>`).join('')}</optgroup>` : `<optgroup label="Parts">${P.parts.map(o).join('')}</optgroup>`; $('#insSel').insertAdjacentHTML('beforeend', `<optgroup label="Another project, as a subassembly">${BRING.map(([n], i) => `<option value="prj:${i}">${esc(n)}</option>`).join('')}<option value="prj:file">From a file…</option></optgroup><optgroup label="Standard parts"><option value="std">Screw, nut or washer…</option></optgroup>`); const L = [...$('#insSel').options].map(q => q.value), first = P.parts.find(p => (p.kind === 'mesh' || p.doc?.features.length) && !P.asm.items.some(i => i.part === p.id)) || P.parts.find(p => p.kind === 'mesh' || p.doc?.features.length); $('#insSel').value = insPick && L.includes(was) ? was : first?.id ?? L[0]; } { const b = $('#stSub'); b.style.display = P.open ? '' : 'none'; b.textContent = P.open ? `‹ Back to ${P.name}` : ''; }
  if (D?.S.on) { D.comp($('#compList')); return; }
  const cnt = {};
  $('#compList').innerHTML = P.asm.items.length ? P.asm.items.map(it => { const pt = P.parts.find(p => p.id === it.part), ck2 = it.sub || it.part; if (!pt && !it.sub) return ''; cnt[ck2] = (cnt[ck2] || 0) + 1; if (it.sub) return `<li data-id="${it.id}" class="${it.id === asmSel ? 'sel' : ''} ${it.hide || it.sup ? 'gone' : ''}"><button class="ib eye" data-eye="${it.id}" aria-label="${it.hide ? 'Show' : 'Hide'}" ${it.sup ? 'disabled' : ''}>${icon(it.hide || it.sup ? 'eyeOff' : 'eye', '')}</button>${icon('subV')}<span class="nm">${esc(subName(it))} &lt;${cnt[ck2]}&gt;</span><span class="q">${it.sup ? 'suppressed' : it.fixed ? 'fixed' : held(it.id)}</span></li>`; return `<li data-id="${it.id}" class="${it.id === asmSel ? 'sel' : ''} ${it.hide || it.sup ? 'gone' : ''}"><button class="ib eye" data-eye="${it.id}" aria-label="${it.hide ? 'Show' : 'Hide'}" ${it.sup ? 'disabled' : ''}>${icon(it.hide || it.sup ? 'eyeOff' : 'eye', '')}</button><span class="swatch" style="background:${esc(pt.color)}"></span><span class="nm">${esc(cfgLabel(pt, it.cfg))} &lt;${cnt[ck2]}&gt;${partErr(pt, it.cfg) ? `<br><span style="color:var(--cut);font-size:12px">Problem in this part. Open it to fix</span>` : ''}</span><span class="q">${it.sup ? 'suppressed' : [it.fixed ? 'fixed' : it.pat ? 'pattern' : held(it.id), it.glass ? 'transparent' : ''].filter(Boolean).join(', ')}</span></li>`; }).join('') : '<p class="empty">No components. Pick a part and press Insert.</p>';
}
$('#compList').onclick = e => { const eye = e.target.closest('[data-eye]'); if (eye) { const it = P.asm.items.find(i => i.id === eye.dataset.eye); it.hide = !it.hide; commit(); renderAsm(); return; } const li = e.target.closest('li[data-id]'); if (!li) return; asmSel = li.dataset.id; renderAsm(); if (narrow()) showTab('inst'); };
const BRING = [['Gear reducer', () => reducerProject()], ['Hydraulic cylinder', () => cylinderProject()], ['Mini bench vise', () => viseProject()]];
async function bringIn(o) { // another project becomes a subassembly here
  if (!o || !Array.isArray(o.parts) || !o.parts.length) throw new Error('This is not a Part Studio project'); if ((o.units || 'mm') !== P.units) for (const p of o.parts) if (p.doc?.features) convertPart(p, DU()); const bl = o.blobs || {}; delete o.blobs; const box = V.bounds(), n0 = P.asm.items.length, r = bring(P, o, uid);
  for (const k in bl) { const to = r.blobs.find(q => q[0] === k)?.[1] || k; if (typeof bl[k] !== 'string') blobs[to] = bl[k]; else if (bl[k].startsWith('u8:')) blobs[to] = b64.dec(bl[k].slice(3)); else blobs[to] = new Float32Array(b64.dec(bl[k]).buffer); }
  renderPartSel(); if (mode !== 'asm') setMode('asm'); await asmGeos(leaves()); if (n0 && !box.isEmpty()) { const b = new THREE.Box3(); for (const q of leaves([r.inst])) { const g = geoSeen(P.parts.find(p => p.id === q.part), q.cfg); if (g?.geo) b.union(g.geo.boundingBox.clone().applyMatrix4(mat4(q))); } if (!b.isEmpty()) r.inst.x = Math.ceil(box.max.x - b.min.x + 0.15 * (b.max.x - b.min.x)); }
  asmSel = r.inst.id; needFit = !n0 || !(HN && !matchMedia('(pointer:coarse)').matches); commit(); await solveMates(); if (n0 && !needFit && HN) setTimeout(() => HN.carry(r.inst.id), 0); const q = Object.entries(r.renamed); toast(`${r.sub.name} is in, as one component` + (q.length ? `. ${q.length} shared size${q.length > 1 ? 's' : ''} got a new name, because the old one was taken` : '')); return r;
}
let insPick = false; $('#insSel').addEventListener('change', () => { insPick = true; });
$('#bIns').onclick = () => { if (MU?.on) MU.stop(); const pick = $('#insSel').value; if (pick === 'std') { stdParts(); return; } if (pick === 'prj:file') { $('#fBring').click(); return; } if (pick.startsWith('prj:')) { bringIn(BRING[+pick.slice(4)][1]()).catch(e => toast(e.message)); return; } const it = { id: uid(), ...(pick.startsWith('sub:') ? { sub: pick.slice(4) } : { part: pick }), x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }; if (!P.asm.items.length) { it.fixed = true; toast('The first part stays put. Mate the others to it'); } P.asm.items.push(it); asmSel = it.id; if (it.fixed) { commit(); renderAsm(); return; } putBeside(it).catch(e => toast(e.message)); };
// a new component stands clear of the others. With a mouse it then follows the pointer until it is clicked down
async function putBeside(it) {
  const box = new THREE.Box3(); for (const c of V.content.children) box.expandByObject(c); await asmGeos(leaves([it])); const b = new THREE.Box3(); for (const q of leaves([it])) { const g = geoSeen(P.parts.find(p => p.id === q.part), q.cfg); if (g?.geo) { if (!g.geo.boundingBox) g.geo.computeBoundingBox(); b.union(g.geo.boundingBox.clone().applyMatrix4(mat4(q))); } }
  if (!box.isEmpty() && !b.isEmpty()) { it.x = Math.ceil(box.max.x - b.min.x + 15); it.y = Math.round((box.min.y + box.max.y) / 2 - (b.min.y + b.max.y) / 2); it.z = Math.round(Math.max(0, box.min.z) - b.min.z); }
  const hold = !matchMedia('(pointer:coarse)').matches && HN; if (!hold) needFit = true; commit(); await renderAsm(); if (hold && asmSel === it.id) { HN.carry(it.id); toast('Click where it should go. Enter puts it here beside the others, O at the origin, Esc leaves it out'); }
}
// ---------- screws, nuts and washers ----------
let std = { k: 'hex', s: 'M6', L: 20 }, seating = null;
function stdParts() {
  if (MU?.on) MU.stop();
  const html = () => { const K = kindOf(std.k), T = K[3], G = pagesOf(std.k), page = G && (G.find(g => g[0] === std.g) || G.find(g => g[1].includes(std.s)) || G[0]), v = T?.[std.s], u = { hex: v => `${v[0]} across flats, head ${v[1]}`, socket: v => `head Ø${v[0]} × ${v[1]}, ${v[2]} key`, nut: v => `${v[0]} across flats, ${v[1]} high`, washer: v => `Ø${v[0]} hole, Ø${v[1]} × ${v[2]}`, bearing: v => `shaft Ø${v[0]}, housing Ø${v[1]}, ${v[2]} wide`, ringe: v => `groove Ø${v[0]}, ring ${v[1]} thick`, ringi: v => `groove Ø${v[0]}, ring ${v[1]} thick` }[std.k];
    const chips = (a, k, on) => `<div class="chips">${a.map(x => `<button class="btn ${x === on ? 'on' : ''}" data-std="${k}:${x}">${x}</button>`).join('')}</div>`, ready = std.k !== 'oring' || (+std.od > 0 && +std.cs > 0 && +std.cs < +std.od), note = std.k === 'bearing' ? 'Shaft, housing and width agree in at least two sources for every size. The balls and raceways inside are drawn simply; every maker has its own.' : std.k === 'oring' ? 'Drawn at its free size. In a groove it is squeezed, so an overlap with the groove is right.' : std.k.startsWith('ring') ? 'Sizes agree in two sources each. The ring is drawn as it sits in its groove. The groove’s width is not given here: take it from the maker.' : 'Sizes are the standard’s nominal or largest ones, checked in two sources each. Threads show plain until you switch on Show real threads.';
    return `<div class="chips" style="margin-bottom:10px">${KINDS.map(q => `<button class="btn ${q[0] === std.k ? 'on' : ''}" data-std="k:${q[0]}">${q[1]}</button>`).join('')}</div>${std.k === 'oring' ? `<div class="f"><label for="stOd">Inside diameter (mm)</label><input id="stOd" inputmode="decimal" value="${esc(std.od || '')}"></div><div class="f"><label for="stCs">Thickness (mm)</label><input id="stCs" inputmode="decimal" value="${esc(std.cs || '')}"></div>` : `<div class="grp">${std.k === 'bearing' ? 'Series' : std.k === 'ringe' ? 'Shaft diameter (mm)' : std.k === 'ringi' ? 'Bore diameter (mm)' : 'Size'}</div>${G ? chips(G.map(g => g[0]), 'g', page[0]) + `<div style="height:8px"></div>` : ''}${chips(G ? page[1] : Object.keys(T), 's', std.s)}`}${K[4] ? `<div class="grp">Length under the head (mm)</div>${chips(LENGTHS.filter(L => L >= parseFloat(std.s.slice(1)) && L <= 12 * parseFloat(std.s.slice(1))), 'L', std.L)}` : ''}${std.k === 'oring' ? '' : `<p style="margin:12px 0 8px"><b>${esc(libName(std.k, std.s, std.L))}</b><br><span class="note">${K[2]}: ${v ? u(v) + ' mm' : ''}</span></p>`}<button class="btn pri" data-std="go" ${ready ? '' : 'disabled'}>Insert</button><p class="note">${note}</p>`; };
  modal('Standard parts', html(), async (e, close) => { const b = e.target.closest('[data-std]'); if (!b) return; const [k, v] = b.dataset.std.split(':'); if (k === 'go') { close(); try { await insertStd(std.k, std.k === 'oring' ? `${+std.od}×${+std.cs}` : std.s, std.L); } catch (er) { toast(er.message); } return; } if (k === 'L') std.L = +v; else std[k] = v; if (k === 'k' && kindOf(v)[3] && !kindOf(v)[3][std.s]) { std.s = { bearing: '6204', ringe: '20', ringi: '47' }[v] || 'M6'; std.g = null; } if (k === 'g') { const g = pagesOf(std.k).find(q => q[0] === v); if (!g[1].includes(std.s)) std.s = g[1][0]; } if (!hasL(std.k)) { modalEl.querySelector('.bd').innerHTML = html(); return; } const L = LENGTHS.filter(q => q >= parseFloat(std.s.slice(1)) && q <= 12 * parseFloat(std.s.slice(1))); if (!L.includes(std.L)) std.L = L.reduce((a, q) => Math.abs(q - 2.5 * parseFloat(std.s.slice(1))) < Math.abs(a - 2.5 * parseFloat(std.s.slice(1))) ? q : a); modalEl.querySelector('.bd').innerHTML = html(); });
  modalEl.oninput = e => { const k = { stOd: 'od', stCs: 'cs' }[e.target.id]; if (!k) return; std[k] = e.target.value.replace(',', '.'); const b = modalEl.querySelector('[data-std=go]'); b.disabled = !(+std.od > 0 && +std.cs > 0 && +std.cs < +std.od); };
}
async function insertStd(k, s, L) {
  let pt = P.parts.find(p => p.lib && p.lib.k === k && p.lib.s === s && (p.lib.L || 0) === (hasL(k) ? L : 0)); if (!pt) { pt = libPart(k, s, L, uid); if (DU() !== 'mm') convertPart(pt, DU()); (P.settings.mats ||= {})[STEEL] ||= { ...STEEL_MAT }; if (k === 'oring') P.settings.mats[NBR] ||= { ...NBR_MAT }; P.parts.push(pt); renderPartSel(); }
  if (mode !== 'asm') setMode('asm'); const it = { id: uid(), part: pt.id, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }; if (!P.asm.items.length) it.fixed = true; P.asm.items.push(it); asmSel = it.id; await putBeside(it); if (P.asm.items.length > 1 && pt.lib.at) seatAsk(it.id);
}
// the next click on a hole puts it there
function seatAsk(id) { seating = id; const it = P.asm.items.find(i => i.id === id); if (HN?.busy) { toast('Click a hole and it goes in. Click empty space to just put it down. Esc leaves it out'); return; } const b = $('#tapbar'); const pl = P.parts.find(p => p.id === it.part)?.lib, wh = pl && (Array.isArray(pl.at?.[0]) ? 'Tap the shoulder it sits against, for' : pl.k?.startsWith('ring') ? 'Tap the groove’s edge for' : 'Tap the hole for'); b.innerHTML = `<b>${wh || 'Tap the hole for'} ${esc(itemName(it))}</b><button class="btn" data-tap="stop">Not now</button>`; b.classList.add('show', 'ask'); b.style.left = b.style.top = ''; b.onclick = e => { if (e.target.closest('[data-tap]')) { seating = null; tapbar(null); } }; if (narrow()) setSheet('shut'); }
async function seatAt(id, at) {
  const it = P.asm.items.find(i => i.id === id), pt = it && P.parts.find(p => p.id === it.part); if (!pt?.lib?.at) return false; const r = await MU.seat(at, id, pt.lib.at); if (!r) return false; commit(); await solveMates(); asmSel = id; await renderAsm();
  const n = (P.asm.pats || []).some(p => p.src === id) ? 0 : 1, d = parseFloat(pt.lib.s.slice(1)), own = Array.isArray(pt.lib.at[0]) || pt.lib.k.startsWith('ring') ? [pt.lib.at].flat(Array.isArray(pt.lib.at[0]) ? 1 : 0).map(q => 2 * Math.hypot(q[0], q[1])) : null, fits = own ? own.some(q => Math.abs(q - r.d) < 0.5) : pt.lib.k === 'washer' || pt.lib.k === 'nut' || r.d >= d * 0.8 && r.d < d * 1.35; toast(`${itemName(it)} is ${own ? 'in place' : 'in the hole'}.${fits ? '' : ` ${own ? 'That edge' : 'The hole'} is Ø${L(r.d)}, so check the size.`}`); if (n && !own) seatMore(id); return true;
}
// after the first one: offer the rest of the holes
function seatMore(id) { const b = $('#tapbar'); b.innerHTML = '<b>In</b><button class="btn pri" data-sm="all">Fill the matching holes</button><button class="btn" data-sm="one">Another one</button><button class="btn" data-sm="no">Done</button>'; b.classList.add('show', 'ask'); b.style.left = b.style.top = ''; b.onclick = async e => { const k = e.target.closest('[data-sm]')?.dataset.sm; if (!k) return; tapbar(null); asmSel = id; if (k === 'all') { await fillHoles(P.asm.items.find(i => i.id === id)); } if (k === 'one') { const it = P.asm.items.find(i => i.id === id), pt = P.parts.find(p => p.id === it?.part); if (pt) await insertStd(pt.lib.k, pt.lib.s, pt.lib.L); } }; }
let carried = null; function carryBy(id, d, done, ev) {
  const it = P.asm.items.find(i => i.id === id); if (!it) return; carried = carried?.id === id ? carried : { id, x: +it.x, y: +it.y, z: +it.z }; if (!d) { P.asm.items = P.asm.items.filter(i => i !== it); asmSel = null; carried = null; seating = null; commit(); renderAsm(); return; }
  const r = v => Math.round(v * 100) / 100; it.x = r(carried.x + d.x); it.y = r(carried.y + d.y); it.z = r(carried.z + d.z); applyPats(); place(); if (done) { carried = null; commit(); const s = seating === id && ev; seating = null; if (s) seatAt(id, [ev.clientX, ev.clientY]).then(ok => { if (!ok) renderAsm(); }).catch(e => toast(e.message)); else renderAsm(); }
}
// exactly where it was modelled, and held there: for parts drawn in place, such as the panels of one body
function atOrigin(id) { const it = P.asm.items.find(i => i.id === id); if (!it) return; Object.assign(it, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, fixed: true }); carried = null; seating = null; asmSel = id; commit(); applyPats(); renderAsm(); toast(`${itemName(it)} is at the origin and fixed`); }
function renderInst() {
  const it = P.asm.items.find(i => i.id === asmSel); const box = $('#instProps');
  if (!it) { box.innerHTML = '<h2>Placement</h2><p class="note">Tap a component in the list or in the 3D view.</p>'; }
  else {
    const ipt = P.parts.find(p => p.id === it.part);
    box.innerHTML = `<h2>Placement</h2>${it.sub ? `<div class="f"><label for="iSubN">Subassembly</label><input id="iSubN" value="${esc(subName(it))}"></div><div class="acts"><button class="btn" id="iSubO">Open subassembly</button><button class="btn" id="iSubD">Break it up</button></div><label class="note" style="display:flex;gap:8px;align-items:center;margin:8px 0 0"><input type="checkbox" id="iFlex" ${it.flex ? 'checked' : ''} style="width:20px;height:20px"> Parts inside can move, as their own mates allow</label>` : `<div class="f"><label for="iPart">Part</label><select id="iPart">${P.parts.map(p => `<option value="${esc(p.id)}" ${p.id === it.part ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><div class="hint">Choose another part to swap it. Its mates move over to the matching faces.</div></div>${P.asm.items.filter(q => q.part === it.part).length > 1 ? `<label class="note" style="display:flex;gap:8px;align-items:center;margin:0 0 6px"><input type="checkbox" id="iAll" style="width:20px;height:20px"> Swap every copy of it</label>` : ''}`}
    ${ipt && cfgs(ipt).length > 1 ? `<div class="f"><label for="iCfg">Configuration</label><select id="iCfg">${cfgs(ipt).map(c => `<option ${c === (it.cfg || activeCfg(ipt)) ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>` : ''}
    <div class="grp">Position (${UL()})</div><div class="trio">${['x', 'y', 'z'].map(k => `<input data-i="${k}" inputmode="decimal" value="${+(it[k] / UF()).toFixed(5)}" aria-label="${k}">`).join('')}</div>
    <div class="grp">Rotation ° (X, then Y, then Z)</div><div class="trio">${['rx', 'ry', 'rz'].map(k => `<input data-i="${k}" inputmode="decimal" value="${+it[k]}" aria-label="${k}">`).join('')}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button class="btn" id="iDrop">Drop to plate</button><button class="btn" id="iOrg">To the origin, fixed</button>${it.sub ? '' : '<button class="btn" id="iEdit">Edit part</button>'}<button class="btn" id="iDup">Duplicate</button><button class="btn" id="iDel" style="color:var(--cut)">Remove</button></div>`;
  }
  box.innerHTML += asmExtras(it);
  $('#interf').innerHTML = `<h2>Interference</h2><button class="btn" id="iChk">Check interference</button> <button class="btn" id="iApt" title="Takes the parts away one by one, without passing through each other">Can it be put together?</button><div id="iRes"></div><div id="aRes"></div><p class="note">Finds solid overlap between components, and components that nothing comes near. Threads that match are listed apart, as they overlap whenever one is not turned to suit the other.</p>`;
}
$('#instProps').addEventListener('input', e => { const it = P.asm.items.find(i => i.id === asmSel); const k = e.target.dataset.i; if (!it || !k) return; const pos = ['x', 'y', 'z'].includes(k), v = pos ? lenOf(e.target.value) : parseFloat(e.target.value); if (isFinite(v)) { it[k] = v; clearTimeout(typeT); typeT = setTimeout(async () => { const list = await asmGeos(active()); if (list.length) { renderAsmView(list); } }, 120); } });
let typeT = 0; const renderAsmView = () => { applyPats(); place(); MS.refresh(); };
$('#instProps').addEventListener('change', async e => { const it = P.asm.items.find(i => i.id === asmSel); if (!it) return; if (e.target.id === 'gClr') { commit(); return; } if (e.target.dataset.i && (P.asm.mates || []).some(m => !m.sup && itemsOf(m).includes(it.id))) { clearTimeout(typeT); await solveMates(); renderAsm(); } if (e.target.id === 'iFlex') { if (e.target.checked) it.flex = true; else delete it.flex; FX.renew(it.id, P.asm.mates || []); for (const m of P.asm.mates || []) if (!m.sup && itemsOf(m).includes(it.id)) begin(m, active()); await solveMates(); toast(it.flex ? 'Drag a shaft or slide inside it and it moves on its own mates' : 'It moves as one piece again'); return; } if (e.target.id === 'iPart') { swapPart(it, e.target.value, $('#iAll')?.checked); return; } if (e.target.id === 'iSubN') { const n = e.target.value.trim(); if (n) SB.get(it.sub).name = n; commit(); renderComp(); return; } if (e.target.id === 'iCfg') { it.cfg = e.target.value; solveMates(); return; } applyPats(); commit(); });
// another part in the same place. Mates look for the matching face on the new part and say so when there is none
async function swapPart(it, to, every) {
  const from = it.part, S = every ? P.asm.items.filter(i => i.part === from) : [it], ids = new Set(S.map(i => i.id)); for (const i of S) { i.part = to; delete i.cfg; } for (const m of P.asm.mates || []) for (const k of ['mov', 'mov2', 'fix', 'fix2', 'mid']) if (m[k] && ids.has(m[k].item)) delete m[k].key;
  await solveMates(); const n = (P.asm.mates || []).filter(m => m.bad && itemsOf(m).some(i => ids.has(i))).length; toast(n ? `Swapped. ${n} mate${n > 1 ? 's need' : ' needs'} a new face: open ${n > 1 ? 'them' : 'it'} in the mates list` : 'Swapped. Its mates still hold'); if (n) showTab('inst');
}
$('#instProps').addEventListener('click', async e => {
  const it = P.asm.items.find(i => i.id === asmSel); if (!it) return;
  if (e.target.id === 'iSubO') { openSub(it.sub); return; } if (e.target.id === 'iSubD') { const n = subName(it); SB.dissolve(it.id); asmSel = null; await solveMates(); toast(n + ' is separate parts again'); return; }
  if (e.target.id === 'iDel') { P.asm.items = P.asm.items.filter(i => i !== it); P.asm.mates = (P.asm.mates || []).filter(m => !itemsOf(m).includes(it.id)); asmSel = null; SB.tidy(); commit(); renderAsm(); }
  if (e.target.id === 'iDup') { const c = { ...it, id: uid(), x: +it.x + 10 * UF() }; delete c.pat; delete c.fixed; P.asm.items.push(c); asmSel = c.id; commit(); renderAsm(); }
  if (await asmAction(e, it)) return;
  if (e.target.id === 'iEdit') { setActive(it.part); setMode('part'); }
  if (e.target.id === 'iOrg') { if ((P.asm.mates || []).some(m => itemsOf(m).includes(it.id) && !m.sup)) toast('Its mates hold it. Suppress them first'); else atOrigin(it.id); return; }
  if (e.target.id === 'iDrop' && it.sub) { const b = new THREE.Box3(); for (const g of V.content.children) if (SB.topId(g.userData.id) === it.id) b.expandByObject(g); if (!b.isEmpty()) { it.z = +(+it.z - b.min.z).toFixed(4); commit(); await solveMates(); renderAsm(); } return; }
  if (e.target.id === 'iDrop') { const pt = P.parts.find(p => p.id === it.part); const g = geoFor(pt, await outFor(pt, it.cfg), it.cfg); if (!g) return; const b = g.geo.boundingBox.clone().applyMatrix4(mat4(it)); it.z = +(+it.z - b.min.z).toFixed(4); commit(); await solveMates(); renderAsm(); }
});
// ---------------- subassemblies ----------------
function openSub(id) { if (MU.on) MU.stop(); asmX.store(); SB.open(id || null); asmSel = null; needFit = true; asmX.reset(); tapbar(null); commit(); if (mode !== 'asm') setMode('asm'); else { renderAsm(); solveMates(); } if (id) toast(`Editing ${SB.get(id).name}. Every copy of it changes too`); }
$('#stSub').onclick = () => openSub(null);
function newSub() {
  const L = P.asm.items.filter(i => !i.pat); if (L.length < 2) { toast('Insert at least two components first'); return; } const near = new Set(asmSel ? [asmSel, ...(P.asm.mates || []).filter(m => m.type === 'lock' && itemsOf(m).includes(asmSel)).flatMap(itemsOf)] : []); let n = SB.all().length + 1; const cnt = {};
  modal('New subassembly', `<p class="note" style="margin-top:0">The parts you tick become one component that moves as one piece. Their mates to each other go with them.</p><div class="f"><label for="sbN">Name</label><input id="sbN" value="Subassembly ${n}"></div><div class="sublist">${L.map(i => { const k = i.sub || i.part; cnt[k] = (cnt[k] || 0) + 1; return `<label><input type="checkbox" value="${i.id}" ${near.has(i.id) ? 'checked' : ''}> ${esc(itemName(i))} &lt;${cnt[k]}&gt;</label>`; }).join('')}</div><button class="btn pri" data-sbok style="margin-top:10px">Make subassembly</button>`, (e, close) => {
    if (!e.target.closest('[data-sbok]')) return; const ids = [...modalEl.querySelectorAll('.sublist input:checked')].map(q => q.value), src = new Set(ids), pats = (P.asm.pats || []).filter(p => src.has(p.src)); if (ids.length < 2) { toast('Tick at least two'); return; } for (const p of pats) for (const i of P.asm.items) if (i.pat === p.id) ids.push(i.id);
    const r = SB.make(ids, $('#sbN').value.trim() || 'Subassembly'); close(); if (!r) return; asmSel = r.inst.id; solveMates().then(() => toast(`${r.sub.name} made. Press Open to work inside it`)); });
}
// ---------------- mates ----------------
function renderMates() {
  const ms = P.asm.mates || (P.asm.mates = []), on = m => m.type === 'gear' || motion(m), dot = m => m.bad ? `<span class="bad">${esc(m.bad)}</span>` : '';
  $('#mates').innerHTML = `<h2>Mates<span class="sp"></span><button class="btn pri" data-mate="new">${icon('mateV', '')} Mate</button></h2>
  ${ms.length ? '<ul class="mlist">' + ms.map((m, i) => `<li class="${m.sup ? 'off' : ''}"><button class="mrow" data-medit="${i}" title="Open to change it">${icon(MATES[m.type][1], '')}<span><b>${MATES[m.type][0]}</b>${mateSize(m)}<br><small>${esc(mateNames(m))}</small>${dot(m)}</span></button><button class="ib" data-msup="${i}" aria-label="${m.sup ? 'Use this mate' : 'Suppress this mate'}" title="${m.sup ? 'Use this mate' : 'Suppress this mate'}">${icon(m.sup ? 'eyeOff' : 'eye', '')}</button><button class="ib" data-mdel="${i}" aria-label="Delete mate">✕</button>${on(m) && !m.sup && !m.bad ? `<div class="mplay"><button class="btn" data-mplay="${i}">Play</button><input type="range" data-mrun="${i}" min="0" max="1000" value="${m.type === 'gear' ? 500 : runPos(m)}" aria-label="Move it"></div>` : ''}</li>`).join('') + '</ul>' : '<p class="note">Press Mate, then tap a face, edge or corner on two parts.</p>'}`;
}
const mateNames = m => [...new Set([m.mov, m.fix, m.mid].filter(Boolean).map(r => { const it = r.item && P.asm.items.find(i => i.id === r.item); return !r.item ? 'Assembly' : it ? itemName(it) : '(removed)'; }))].join(' and ');
const mateSize = m => { const q = v => `${L(v)} ${UL()}`; return m.lim ? ` ${q(m.lim[0])} to ${q(m.lim[1])}` : m.alim ? ` ${+m.alim[0].toFixed(2)}° to ${+m.alim[1].toFixed(2)}°` : m.type === 'ang' ? ` ${+(+m.ang).toFixed(3)}°` : m.type === 'dist' || (m.type === 'face' && m.off) ? ` ${q(Math.abs(m.off))}` : m.type === 'gear' ? ` ${m.za} : ${m.zb}` : m.type === 'screw' ? ` ${q(m.pitch)} a turn` : m.type === 'rack' ? ` ⌀${q(m.dia)}` : ''; };
function localRef(hit) {
  const it = SB.leaf(hit.object.userData.id); if (!it) return null;
  const inv = mat4(it).invert(); const pL = hit.point.clone().applyMatrix4(inv); const nL = hit.face.normal.clone().normalize();
  return { it, pL, nL, tri: hit.faceIndex };
}
function cylAxis(it, tri) {
  const pt = P.parts.find(p => p.id === it.part); const g = geoSeen(pt, it.cfg); if (!g) return null;
  const { pos, tri: T } = g.mesh; const nt = T ? T.length / 3 : pos.length / 9; const V = (t, k) => { const i = T ? T[3 * t + k] : 3 * t + k; return new THREE.Vector3(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); };
  if (!g.adj) { const key = v => Math.round(v.x * 1e3) + ',' + Math.round(v.y * 1e3) + ',' + Math.round(v.z * 1e3); const E = new Map(); g.adj = Array.from({ length: nt }, () => []); g.nrm = []; for (let t = 0; t < nt; t++) { const a = V(t, 0), b = V(t, 1), c = V(t, 2); g.nrm.push(b.clone().sub(a).cross(c.clone().sub(a)).normalize()); const ks = [key(a), key(b), key(c)]; for (let k = 0; k < 3; k++) { const e = [ks[k], ks[(k + 1) % 3]].sort().join('|'); const o = E.get(e); if (o !== undefined) { g.adj[t].push(o); g.adj[o].push(t); } else E.set(e, t); } } }
  const seen = new Set([tri]), q = [tri]; const cos = Math.cos(25 * Math.PI / 180);
  while (q.length && seen.size < 4000) { const t = q.pop(); for (const o of g.adj[t]) if (!seen.has(o) && g.nrm[o].dot(g.nrm[t]) > cos) { seen.add(o); q.push(o); } }
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const t of seen) { const n = g.nrm[t]; const v = [n.x, n.y, n.z]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] += v[i] * v[j]; }
  // smallest eigenvector via inverse iteration on M + tiny shift
  let x = new THREE.Vector3(0.31, 0.47, 0.83); const A = new THREE.Matrix3().set(M[0][0] + 1e-6, M[0][1], M[0][2], M[1][0], M[1][1] + 1e-6, M[1][2], M[2][0], M[2][1], M[2][2] + 1e-6); const Ai = A.clone().invert();
  for (let i = 0; i < 30; i++) x.applyMatrix3(Ai).normalize();
  let spread = 0; for (const t of seen) spread = Math.max(spread, Math.abs(g.nrm[t].dot(g.nrm[tri]) - 1)); if (spread < 0.05) return null; // flat region
  const d = x; const u = new THREE.Vector3().crossVectors(d, Math.abs(d.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)).normalize(), w = new THREE.Vector3().crossVectors(d, u);
  let Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0, Sxz = 0, Syz = 0, Sz = 0, n = 0;
  for (const t of seen) for (let k = 0; k < 3; k++) { const p = V(t, k); const X = p.dot(u), Y = p.dot(w), Z = X * X + Y * Y; Sx += X; Sy += Y; Sxx += X * X; Syy += Y * Y; Sxy += X * Y; Sxz += X * Z; Syz += Y * Z; Sz += Z; n++; }
  const m3 = new THREE.Matrix3().set(Sxx, Sxy, Sx, Sxy, Syy, Sy, Sx, Sy, n).invert(); const sol = new THREE.Vector3(Sxz, Syz, Sz).applyMatrix3(m3), r = Math.sqrt(Math.max(0, sol.z + (sol.x * sol.x + sol.y * sol.y) / 4));
  const cx = sol.x / 2, cy = sol.y / 2; const c = u.clone().multiplyScalar(cx).add(w.clone().multiplyScalar(cy));
  return { c, d, r };
}
// teeth of a part drawn with the Spur gear shape
function teethOf(id) { const it = SB.leaf(id), pt = it && P.parts.find(p => p.id === it.part); if (!pt?.doc) return 0; const d = docFor(pt, it.cfg), f = d.features.find(f => f.sk?.shape === 'gear' && !f.off); try { return f ? Math.round(evalExpr(f.sk.gz, resolveVars(d.vars, P.settings.fits, d.units).scope)) : 0; } catch (e) { return 0; } }
// the pitch diameter of a part drawn with the Spur gear shape
function pitchDia(id) { const it = SB.leaf(id), pt = it && P.parts.find(p => p.id === it.part); if (!pt?.doc) return 0; const d = docFor(pt, it.cfg), f = d.features.find(f => f.sk?.shape === 'gear' && !f.off); try { const s = resolveVars(d.vars, P.settings.fits, d.units).scope; return f ? evalExpr(f.sk.gz, s) * evalExpr(f.sk.gm, s) * (unitK(d.units)) : 0; } catch (e) { return 0; } }
const usable = () => usableIn(P.asm);
// what can be played: from, to and where it stands now
function motion(m) { const v = () => { try { return reading(m, active()); } catch (e) { return 0; } }; if (m.sup || m.bad) return null; if (m.lim) return { lo: Math.min(...m.lim), hi: Math.max(...m.lim), v: v() }; if (m.alim) return { lo: Math.min(...m.alim), hi: Math.max(...m.alim), v: v() }; if (m.type === 'hinge') return { lo: -180, hi: 180, v: v() }; if (m.type === 'slot' && !m.at) { const a = m.fix.p, b = m.fix2.p, n = m.fix.n, d = b.map((q, i) => q - a[i]), h = d.reduce((s, q, i) => s + q * n[i], 0); return { lo: 0, hi: Math.hypot(...d.map((q, i) => q - h * n[i])), v: v() }; } if (m.type === 'rack') { const x = v(), t = Math.PI * m.dia / 2; return { lo: x - t, hi: x + t, v: x }; } if (m.type === 'screw') { const x = v(); return { lo: x - 2 * m.pitch, hi: x + 2 * m.pitch, v: x }; } return null; }
const runPos = m => { const q = motion(m); return q && q.hi > q.lo ? Math.round(1000 * Math.max(0, Math.min(1, (q.v - q.lo) / (q.hi - q.lo)))) : 0; };
// turn a component about an axis fixed in space
function spin(it, c, N, rad) { const M = mat4(it), q = new THREE.Quaternion().setFromAxisAngle(N, rad), R = new THREE.Quaternion().setFromRotationMatrix(M), p = new THREE.Vector3().setFromMatrixPosition(M).sub(c).applyQuaternion(q).add(c), e = new THREE.Euler().setFromQuaternion(q.multiply(R), 'ZYX'), r = v => +(+v).toFixed(7); Object.assign(it, { x: r(p.x), y: r(p.y), z: r(p.z), rx: r(e.x * 180 / Math.PI), ry: r(e.y * 180 / Math.PI), rz: r(e.z * 180 / Math.PI) }); }
// turn the shaft that starts a gear train; everything geared or locked to it follows
function driveGear(m, deg) { let id = m.fix.item; const all = usable(); for (let k = 0; k < 20; k++) { const l = all.find(q => (q.type === 'lock' || q.type === 'gear') && q.mov.item === id); if (!l) break; id = l.fix.item; } const it = P.asm.items.find(i => i.id === id), B = P.asm.items.find(i => i.id === m.fix.item); if (!it || !B) return; const N = new THREE.Vector3(...m.fix.n).transformDirection(mat4(B)), c = new THREE.Vector3(...m.fix.p).applyMatrix4(mat4(B)), max = 90 / Math.max(4, ...all.filter(q => q.type === 'gear').map(q => q.zb)), n = Math.max(1, Math.ceil(Math.abs(deg) / max)); for (let i = 0; i < n; i++) { spin(it, c, N, deg / n * Math.PI / 180); settle(active(), all, { hold: new Set([id]) }); } applyPats(); place(); }
// what the words of a mate stand for now
async function anchorAt(pt, it, w) { const doc = pt.kind === 'mesh' ? null : docFor(pt, it.cfg), out = await outFor(pt, it.cfg, plainOn()); const g = await findAnchor(w, { doc, out, shared: P.settings.fits, refAt: async (q, k) => { const r = (await K.call({ kind: 'mateRefs', doc: docS(pt, it.cfg), meshes: meshesFor(pt.doc), q, tol: 0.4 })).refs; return r && (k === 'corner' ? r.point : k === 'edge' ? r.edge : k === 'axis' ? (r.face?.k === 'axis' ? r.face : r.edge?.circ ? r.edge : null) : r.face); } }); return { ...g }; }
let mateSeq = 0;
// find the faces, edges and corners that an assembly's mates hold on to again, if their part has changed. Says whether anything had; null: overtaken
async function mateFaces(a, my) {
  const ms = a.mates || []; let fresh = false;
  for (const m of ms) { m.bad = ['mov', 'fix'].some(k => m[k]?.item && !placedRef(m[k], m.type)) ? 'No face or edge is picked for it. Open it and pick again' : ''; if (m.bad) continue; for (const s of [m.mov, m.mov2, m.fix, m.fix2, m.mid]) { if (!s?.item || !(s.ref || s.pick || s.a != null)) continue; const id = s.item + (s.path ? '/' + s.path : ''), it = SB.leaf(id, a), pt = it && P.parts.find(p => p.id === it.part), B = s.path ? SB.rel(id, a) : null; if (s.path && !it && a.items.some(i => i.id === s.item && !i.sup)) { m.bad = 'The part it used is no longer in the subassembly. Open it and pick again'; continue; } if (!pt || pt.kind === 'mesh' || it.sup) continue; const k = hash32(keyOf(pt, it.cfg) + (B ? JSON.stringify(B) : '')); if (s.key === k) continue; if (s.a != null) { try { const g = await anchorAt(pt, it, s.a); if (my !== mateSeq) return null; fresh = true; if (B) { g.p = moved(B, g.p); if (g.n) g.n = turned3(B, g.n); } const back = g.n && s.n && g.k !== 'plane' && g.n.reduce((t, v, i) => t + v * s.n[i], 0) < 0; if (g.found) { delete s.a; if (g.ref) s.ref = g.ref; } s.k = g.k; s.p = g.p; if (g.n) s.n = back ? g.n.map(v => -v) : g.n; else delete s.n; if (g.r) s.r = g.r; else delete s.r; if (g.circ) s.circ = g.circ; s.key = k; } catch (e) { if (e.message === 'cancelled' || my !== mateSeq) return null; m.bad = `${itemName(a.items.find(q => q.id === s.item) || it)}: ${e.message}`; } continue; }
    try { const r = s.ref ? await K.call({ kind: 'mateRefs', doc: docS(pt, it.cfg), meshes: meshesFor(pt.doc), ref: s.ref }) : await K.call({ kind: 'faceRef', doc: docS(pt, it.cfg), meshes: meshesFor(pt.doc), pick: s.pick }), f = s.ref ? r.refs && (r.refs.face || r.refs.edge || r.refs.point) : r.face?.n && r.face; if (my !== mateSeq) return null; fresh = true; if (f) { if (B) { f.p = moved(B, f.p); if (f.n) f.n = turned3(B, f.n); } const back = s.ref && f.n && s.n && f.k !== 'plane' && f.n.reduce((t, v, i) => t + v * s.n[i], 0) < 0; s.p = f.p; if (f.n) s.n = back ? f.n.map(v => -v) : f.n; if (f.r) s.r = f.r; s.key = k; if (Array.isArray(s.pick)) s.pick = f.ref; } else if (!r.unavailable) m.bad = `${{ point: 'A corner', line: 'An edge' }[s.k] || 'A face'} it used is gone. Open it and pick again`; } catch (e) { if (e.message === 'cancelled' || my !== mateSeq) return null; console.warn('Mate:', e); m.bad = 'What it holds on to could not be read. Open it and pick again'; } } }
  for (const m of ms) if (m.lim && m.limX) { const u = UF(), sc = resolveVars([], P.settings.fits).scope; try { m.lim = m.limX.map(x => evalExpr(x, sc)); } catch (e) { } }
  for (const m of ms) if (m.pitchX || m.relX) try { const v = evalExpr(m.pitchX || m.relX, resolveVars([], P.settings.fits).scope); if (m.pitchX) m.pitch = v; else if (m.rel) m.rel[14] = v; } catch (e) { }
  for (const m of ms) if (m.type === 'lock' && !m.rel && !m.bad) begin(m, a.items.filter(i => !i.sup)); // made before a subassembly was: it holds the parts as they stand now
  for (const m of ms) if (m.type === 'ang' && !m.ax && !m.bad) { if (m.flip) { m.ang = 180 - m.ang; m.flip = false; } begin(m, a.items.filter(i => !i.sup)); }
  return fresh;
}
// a pattern that follows the holes of the part it is mated to: look them up again when that part has changed
async function holePats(a, my) {
  for (const p of a.pats || []) { if (p.kind !== 'hol') continue; const H = hostHole(p.src, a), it = H && SB.leaf(H.item + (H.path ? '/' + H.path : ''), a), pt = it && P.parts.find(q => q.id === it.part); if (!pt || pt.kind === 'mesh') continue; const k = hash32(keyOf(pt, it.cfg) + JSON.stringify(H.ref)); p.host = H.item + (H.path ? '/' + H.path : ''); if (p.key === k) continue;
    try { const r = await K.call({ kind: 'likeHoles', doc: docS(pt, it.cfg), meshes: meshesFor(pt.doc), ref: H.ref }); if (my != null && my !== mateSeq) return false; if (r.holes) { p.pts = r.holes.pts; p.n = p.pts.length; p.key = k; } } catch (e) { console.warn(e); } } return true;
}
async function fillHoles(it) {
  const src = it.pat ? P.asm.pats.find(p => p.id === it.pat)?.src || it.id : it.id; if (!hostHole(src)) { toast('Put it in one hole first, with a Concentric mate. Then this fills the holes like it'); return; } if ((P.asm.pats || []).some(p => p.src === src && p.kind === 'hol')) { toast('The holes like it are filled already'); return; }
  const p = { id: uid(), kind: 'hol', src, n: 1 }; (P.asm.pats ||= []).push(p); await holePats(P.asm); if (p.n < 2) { P.asm.pats = P.asm.pats.filter(q => q !== p); toast('There is no other hole of that size at that level'); return; } applyPats(); commit(); await renderAsm(); toast(`${p.n - 1} more, one in every hole of that size at that level`);
}
const hostHole = (id, a = P.asm) => { for (const m of a.mates || []) { if (!(m.type === 'axis' || (m.type === 'face' && m.mov.circ && m.fix?.circ)) || m.sup) continue; const o = m.mov.item === id ? m.fix : m.fix.item === id ? m.mov : null; if (o?.ref) return o; } return null; };
const usableIn = a => (a.mates || []).filter(m => !m.sup && !m.bad && itemsOf(m).every(id => { const i = a.items.find(q => q.id === id); return i && !i.sup; }));
// two gears just mated: turn one by part of a tooth until the teeth pass each other with the least overlap
async function lineUp(m) {
  const A = SB.leaf(m.mov.item), B = SB.leaf(m.fix.item); if (!A || !B || m.same || A.sub || B.sub || !(m.za > 0)) return; const D = [A, B].map(it => P.parts.find(p => p.id === it.part)); if (D.some(p => !p?.doc || !teethOf(A.id) || !teethOf(B.id))) return;
  const as = (it, pt, T) => ({ id: it.id, key: ck(pt, it.cfg), doc: docFor(pt, it.cfg), meshes: meshesFor(pt.doc), T, label: '' }), T6 = q => ['x', 'y', 'z', 'rx', 'ry', 'rz'].map(k => +q[k]), M = mat4(A), n = new THREE.Vector3(...(m.mov.n || [0, 0, 1])).transformDirection(M), c = new THREE.Vector3(...(m.mov.p || [0, 0, 0])).applyMatrix4(M), nb = new THREE.Vector3(...(m.fix.n || [0, 0, 1])).transformDirection(mat4(B)), sg = Math.abs(n.dot(nb)) > 0.996 && n.dot(nb) < 0 ? -1 : 1, step = 360 / m.za, vol = async k => { const q = { ...A }; if (k) spin(q, c, n, sg * k * step * Math.PI / 180); const r = await K.call({ kind: 'interfere', items: [as(A, D[0], T6(q)), as(B, D[1], T6(B))] }); return r.pairs.reduce((s, p) => s + p.v, 0); };
  try { const v0 = await vol(0); if (v0 < 0.01) return; let best = [v0, 0]; for (const k of [0.5, 0.25, 0.75, 0.125, 0.375, 0.625, 0.875]) { const v = await vol(k); if (v < best[0] - 1e-3) best = [v, k]; if (v < 0.01) break; } for (const s of [0.0625, 0.03125, 0.015625, 0.0078, 0.0039]) for (const q of [1, -1]) { if (best[0] < 0.01) break; const k = best[1] + q * s, v = await vol(k); if (v < best[0] - 1e-3) best = [v, k]; } if (!best[1] || best[0] > 0.5 * v0 || !P.asm.mates.includes(m)) return; m.phase = +(((m.phase || 0) + best[1] * step) % step).toFixed(5); commit(); if (!MU.previewing) { await solveMates(); MU.rebase(); commit(); } toast(`Teeth lined up: turned by ${fx(best[1] * step, 2)}°`); } catch (e) { }
}
async function solveMates(draw = true) {
  const my = ++mateSeq, seen = new Set();
  // the subassemblies in use first, the innermost before the ones that hold them
  const inner = async a => { for (const it of a.items) { const b = it.sub && !it.sup && !seen.has(it.sub) && SB.asmOf(it.sub); if (!b) continue; seen.add(it.sub); if (!await inner(b)) return false; const was = (b.mates || []).map(m => m.bad), f = await mateFaces(b, my); if (f === null) return false; if (!f) (b.mates || []).forEach((m, i) => { m.bad ||= was[i] || ''; }); if (f && b.mates?.length) for (const m of settle(b.items.filter(i => !i.sup), usableIn(b)).bad.keys()) m.bad = 'Cannot be met together with the others'; applyPats(b); } return true; };
  if (!await inner(P.asm)) return;
  if (P.asm.mates?.length) { if (await mateFaces(P.asm, my) === null) return; for (const m of P.asm.mates) if (m.new && !m.bad) { delete m.new; if (usable().includes(m)) FX.fit(m, active(), usable().filter(q => q !== m && !q.new)); } const r = settle(active(), usable()); for (const m of r.bad.keys()) m.bad = 'Cannot be met together with the others'; }
  if (await holePats(P.asm, my) === false) return; applyPats(); commit(); if (draw && mode === 'asm') renderAsm();
}
const hash32 = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = Math.imul(h, 33) ^ s.charCodeAt(i); return (h >>> 0).toString(36) + s.length; };
// put the parts where they are now without asking the engine: used while dragging, sliding and playing
function place() { const L = SB.all().length ? new Map(leaves().map(i => [i.id, i])) : null; for (const g of V.content.children) { const it = L ? L.get(g.userData.id) : P.asm.items.find(i => i.id === g.userData.id); if (it) { g.matrix.copy(mat4(it)); g.updateMatrixWorld(true); } } V.render(); }
function runTo(m, v) { if (m.type === 'gear') return; settle(active(), usable(), { drv: { m, v } }); applyPats(); place(); }
const topM = new Map(), MU = mateui({ onlyBar, only, lineUp: m => lineUp(m), FX, get P() { return P; }, $, esc, icon, toast, V, K, UF, UL, lenOf, uid, cfgLabel, localRef, cylAxis, meshesFor, teethOf, pitchDia, docS: (p, c) => docS(p, c), pats: () => applyPats(), dofs: () => dofs(), keyFor: (p, c) => hash32(keyOf(p, c)), spinNow: m => spinNow(m, active()), numOf: s => { try { return +evalExpr(s, resolveVars([], P.settings.fits).scope); } catch (e) { return NaN; } },
  span: () => { const s = V.bounds().getSize(new THREE.Vector3()).length(); return Math.max(20, s * 0.6); }, shown: id => V.content.children.find(c => c.userData.id === id)?.matrix || topM.get(id) || mat4(P.asm.items.find(i => i.id === id)), leaf: id => SB.leaf(id), rel: id => SB.rel(id), topId: id => SB.topId(id), itemName: it => itemName(it),
  blend: (a, b, e, all) => { topM.clear(); for (const g of V.content.children) { const id = g.userData.id, tid = SB.topId(id), p = a.get(tid), q = b.get(tid); if (!p || !q || (!all && p.every((v, i) => v === q[i]) && tid === id)) continue; const M = [p, q].map(v => { const t = new THREE.Vector3(), r = new THREE.Quaternion(); mat4(Object.fromEntries(['x', 'y', 'z', 'rx', 'ry', 'rz'].map((k, i) => [k, v[i]]))).decompose(t, r, new THREE.Vector3()); return [t, r]; }); g.matrix.compose(M[0][0].lerp(M[1][0], e), M[0][1].slerp(M[1][1], e), new THREE.Vector3(1, 1, 1)); if (tid !== id) { topM.set(tid, g.matrix.clone()); const B = SB.rel(id); if (B) g.matrix.multiply(new THREE.Matrix4().set(B.R[0], B.R[1], B.R[2], B.t[0], B.R[3], B.R[4], B.R[5], B.t[1], B.R[6], B.R[7], B.R[8], B.t[2], 0, 0, 0, 1)); } g.updateMatrixWorld(true); } V.render(); },
  outline: async (pt, it, r) => { const o = Array.isArray(r.pick) ? { q: r.pick, tol: 1e-3 } : { ref: r.ref || r.pick, show: true }; if (!o.ref && !o.q) return null; const x = (await K.call({ kind: 'mateRefs', doc: docS(pt, it.cfg), meshes: meshesFor(pt.doc), ...o })).refs; return x && (r.k === 'point' ? x.point : r.k === 'line' || r.circ ? x.edge : x.face); },
  begin: () => { HN?.putDown(); asmX.flat(); if (V.moveMode) $('#tMove').click(); if (MS.on) MS.stop(); asmSel = null; tapbar(null); if (narrow()) { MU.sheet = MU.sheet ?? sheet; setSheet('shut'); } renderAsm(); }, done: () => { if (MU.sheet != null) { const q = MU.sheet; MU.sheet = null; setSheet(q); } renderMates(); D?.S.on && renderComp(); }, changed: () => { commit(); renderAsm(); } });
// what each part can still do, worked out once for each arrangement
let dofC = {}; function dofs() { const ms = usable(), key = JSON.stringify([ms, P.asm.items.map(i => [i.id, i.fixed, i.sup, i.pat, i.flex, i.x, i.y, i.z, i.rx, i.ry, i.rz])]); if (dofC.key !== key) { let m = new Map(); try { m = freedom(active(), ms); } catch (e) { console.warn(e); } dofC = { key, m }; } return dofC.m; }
let grab = null, stopTouch = false, clashM = null; try { stopTouch = localStorage.getItem('partstudio.stop') === '1'; } catch (e) { }
const POS6 = ['x', 'y', 'z', 'rx', 'ry', 'rz'], poses = () => new Map([...P.asm.items.map(i => [i.id, i]), ...FX.kids(P.asm.items)].map(([id, i]) => [id, POS6.map(k => i[k])])), toPoses = S => { for (const [id, i] of [...P.asm.items.map(q => [q.id, q]), ...FX.kids(P.asm.items)]) { const p = S.get(id); if (p) POS6.forEach((k, j) => { i[k] = p[j]; }); } };
// the first two parts that run into each other now and did not before
function runsInto(start) {
  const L = leaves().filter(i => !i.hide).map(it => { const pt = P.parts.find(p => p.id === it.part), g = pt && geoSeen(pt, it.cfg); return g?.mesh ? { it, id: it.id, top: SB.topId(it.id), T: g.tree ||= tree(g.mesh.pos, g.mesh.tri), M: poseM(it) } : null; }).filter(Boolean), tol = 0.12;
  const go = new Set(P.asm.items.filter(i => { const p = start.get(i.id); return p && POS6.some((k, j) => Math.abs(+i[k] - +p[j]) > 1e-9); }).map(i => i.id)); let before = null;
  for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) { const A = L[a], B = L[b]; if (A.top === B.top || !(go.has(A.top) || go.has(B.top))) continue; const Q = after(inv(A.M), B.M); if (!meets(A.T, B.T, Q.R, Q.t, tol)) continue;
    const key = A.id + '|' + B.id; if (!grab.was.has(key)) { if (!before) { const now = poses(); toPoses(grab.start); before = new Map(leaves().map(i => [i.id, poseM(i)])); toPoses(now); } const q = after(inv(before.get(A.id)), before.get(B.id)); grab.was.set(key, meets(A.T, B.T, q.R, q.t, tol)); } if (grab.was.get(key)) continue; return go.has(A.top) ? [A.it, B.it] : [B.it, A.it]; } return null;
}
const moveBy = (id, d, done, s) => {
  const lid = id; id = SB.topId(id); const it = P.asm.items.find(i => i.id === id); if (!it) return; const kid = FX.moving(it)?.get(lid.split('/')[1]), did = kid ? id + '/' + kid.id : id; if (!kid && (it.fixed || it.pat)) { if (done) toast(it.fixed ? 'This component is fixed. Press Float first' : 'This copy follows its pattern'); return; }
  if (grab?.id !== did) grab = { id: did, x: +it.x, y: +it.y, z: +it.z, p: s.clone().applyMatrix4(mat4(kid ? SB.leaf(did) || it : it).invert()).toArray(), at: [0, 0, 0], start: poses(), was: new Map() }; const ms = usable(), r = v => Math.round(v * 100) / 100, held = kid || ms.some(m => itemsOf(m).includes(id)), dv = d.toArray();
  const to = v => { if (held) drag(active(), ms, { id: did, p: grab.p, to: s.toArray().map((q, i) => q + v[i]) }); else { it.x = r(grab.x + v[0]); it.y = r(grab.y + v[1]); it.z = r(grab.z + v[2]); } applyPats(); };
  if (!done) { let hit = null; if (!stopTouch) { to(dv); grab.at = dv; } else { // in short steps, so nothing jumps through a thin wall; then closer and closer to where they touch
    const from = grab.at, mix = k => from.map((v, i) => v + (dv[i] - v) * k), n = Math.min(10, Math.max(1, Math.ceil(Math.hypot(...dv.map((v, i) => v - from[i])) / 4))); let ok = 0; for (let k = 1; k <= n && !hit; k++) { const S = poses(); to(mix(k / n)); hit = runsInto(S); if (!hit) { ok = k / n; continue; } toPoses(S); let lo = ok, hi = k / n; for (let c = 0; c < 6; c++) { const m = (lo + hi) / 2, S2 = poses(); to(mix(m)); if (runsInto(S2)) { toPoses(S2); hi = m; } else lo = m; } ok = lo; } grab.at = mix(ok); }
    const msg = hit ? `Touches ${itemName(hit[1])}` : ''; if (msg && msg !== clashM) navigator.vibrate?.(12); clashM = msg; const q = $('#mvMsg'); if (q) q.textContent = msg; }
  asmSel = id; applyPats(); place(); if (done) { if (clashM && !V.moveMode) toast(`${clashM}, so it stopped. Move Component has the switch for that`); grab = null; clashM = null; solveMates().then(() => tooFar(id)); }
};
if (V) V.onMove = moveBy;
// turning by hand: a little at a time, and the mates pull it back onto what they allow
function turnBy(id, axis, deg, done, c, o = {}) {
  const lid = id; id = SB.topId(id); const it = P.asm.items.find(i => i.id === id); if (!it) return; if ((it.fixed || it.pat) && !FX.moving(it)?.get(lid.split('/')[1])) { if (done) toast(it.fixed ? 'This component is fixed. Press Float first' : 'This copy follows its pattern'); return; } if (done) { grab = null; clashM = null; asmSel = id; applyPats(); place(); solveMates(); return; }
  const kid = FX.moving(it)?.get(lid.split('/')[1]), ms = usable(), held = kid || ms.some(m => itemsOf(m).includes(id)), F = held && !kid && dofs().get(id); if (!grab) grab = { turn: true, start: poses() };
  if (held && o.pull && (kid || (F && F.turn === 1 && !F.slide))) { const q = o.pull(); if (!q) return; if (!grab.id) grab = null; moveBy(lid, q.d, false, q.s); return; } // one way to turn: follow the hand
  const S = poses(), M = mat4(it), C = new THREE.Vector3(...(c || centreOf(id) || [+it.x, +it.y, +it.z])), Rm = new THREE.Matrix4().makeTranslation(C.x, C.y, C.z).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...axis), deg * Math.PI / 180)).multiply(new THREE.Matrix4().makeTranslation(-C.x, -C.y, -C.z)).multiply(M), e = Rm.elements, a = anglesOf([e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]]), v = x => +x.toFixed(7);
  it.x = v(e[12]); it.y = v(e[13]); it.z = v(e[14]); it.rx = v(a[0]); it.ry = v(a[1]); it.rz = v(a[2]); if (held && settle(active(), ms).bad.size) toPoses(S); applyPats(); if (stopTouch) { const hit = runsInto(S), msg = hit ? `Touches ${itemName(hit[1])}` : ''; if (hit) toPoses(S); if (msg && msg !== clashM) navigator.vibrate?.(12); clashM = msg; const q = $('#mvMsg'); if (q) q.textContent = msg; } asmSel = id; applyPats(); place();
}
// the middle of a component as it stands
function geoSeen(pt, cfg) { return geoCache[ck(pt, cfg) + (plainOn() && hasThread(pt) ? '~' : '')]; } // the shape on the screen: threaded parts are drawn plain unless asked otherwise
const centreOf = id => { const it = P.asm.items.find(i => i.id === id); if (!it) return null; const b = new THREE.Box3(); for (const q of leaves([{ ...it, sup: false }])) { const pt = P.parts.find(p => p.id === q.part), g = pt && geoSeen(pt, q.cfg); if (g?.geo) { if (!g.geo.boundingBox) g.geo.computeBoundingBox(); b.union(g.geo.boundingBox.clone().applyMatrix4(mat4(q))); } } return b.isEmpty() ? null : b.getCenter(new THREE.Vector3()).toArray(); };
// a small slip of the hand can send a part a long way off, and then it seems to be gone
function tooFar(id) { const c = centreOf(id), b = new THREE.Box3(); if (!c) return; for (const i of P.asm.items) { if (i.id === id || i.sup || i.hide) continue; const q = centreOf(i.id); if (q) b.expandByPoint(new THREE.Vector3(...q)); } if (b.isEmpty()) return; const s = Math.max(b.getSize(new THREE.Vector3()).length(), 60), d = b.distanceToPoint(new THREE.Vector3(...c)); if (d > 6 * s) toast(`${itemName(P.asm.items.find(i => i.id === id))} is now far from the rest. Undo brings it back`); }
let handsOn = true; try { handsOn = localStorage.getItem('partstudio.hands') !== '0'; } catch (e) { }
const stuckWhy = id => { const top = SB.topId(id), it = P.asm.items.find(i => i.id === top); if (!it) return ''; if (FX.moving(it)?.get(String(id).split('/')[1])) return ''; return it.fixed ? `${itemName(it)} is fixed, so it stays. ${narrow() ? 'Press Float' : 'Right-click it and choose Float'} to move it` : it.pat ? 'This copy follows its pattern. Move the first one instead' : ''; };
const HN = V && hands({ V, origin: id => atOrigin(id), svg: $('#hndSvg'), chip: $('#hndChip'), toast: m => toast(m), on: () => mode === 'asm' && !MU.on && !MS.on && !asmX.amount && !modalEl?.classList.contains('show'), free: () => handsOn, top: id => SB.topId(id), selected: () => asmSel, stuck: id => stuckWhy(id), move: (id, d, done, s) => moveBy(id, d, done, s), turn: turnBy, carry: carryBy, centre: () => asmSel && centreOf(asmSel), shown: () => mode === 'asm' && !!asmSel && !MU.on && !MS.on && (V.moveMode || matchMedia('(pointer:coarse)').matches) && !stuckWhy(asmSel) && !asmX.amount,
  cancel: () => { if (grab?.start) toPoses(grab.start); grab = null; clashM = null; applyPats(); place(); toast('Put back'); }, copy: id => { const it = P.asm.items.find(i => i.id === SB.topId(id)), c = { ...it, id: uid() }; delete c.pat; delete c.fixed; P.asm.items.push(c); asmSel = c.id; renderAsm(); return c.id; }, mate: async (a, b) => { MU.start(null); await MU.tapped(a); await MU.tapped(b); },
  L: v => L(v), UL, UF, na: v => na(v), lenOf: x => lenOf(x), numOf: x => { try { return +evalExpr(x, resolveVars([], P.settings.fits).scope); } catch (e) { return NaN; } } });
// How big the assembly is, read from where the parts stand now, so it is right after a drag or a mate too. The box round a turned part is bigger than the part, so those go by their points; the ones that reach an outer side are then asked for exactly
const extents = new Map();
function asmSize(list) {
  const geoOf = new Map(list.map(q => [q.it.id, q])), tag = {}; asmSize.tag = tag;
  sizeNow = () => {
    const all = new THREE.Box3(), now = new Map(leaves().map(i => [i.id, i])), late = [], v = new THREE.Vector3(), put = () => { $('#stDims').textContent = all.isEmpty() ? 'Empty assembly' : ['x', 'y', 'z'].map(k => L(Math.round((all.max[k] - all.min[k]) * 10) / 10)).join(' × ') + ' ' + UL(); };
    for (const [id, { g, pt }] of geoOf) if (now.has(id)) { const it = now.get(id), m = mat4(it), b = g.geo.boundingBox.clone().applyMatrix4(m); if ([0, 1, 2, 4, 5, 6, 8, 9, 10].every(i => { const x = Math.abs(m.elements[i]); return x < 1e-9 || x > 1 - 1e-9; })) all.union(b); else late.push({ g, m, b, it, pt }); }
    const out = late.filter(q => !all.containsBox(q.b)); for (const q of out) { const p = q.g.geo.attributes.position; q.own = new THREE.Box3(); for (let i = 0; i < p.count; i++) q.own.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(q.m)); all.union(q.own); } put();
    const edge = out.filter(q => q.pt.kind !== 'mesh' && ['x', 'y', 'z'].some(k => q.own.min[k] < all.min[k] + 0.3 || q.own.max[k] > all.max[k] - 0.3)); if (!edge.length || edge.length > 40) return;
    for (const q of edge) q.key = keyOf(q.pt, q.it.cfg) + '|' + [q.it.rx, q.it.ry, q.it.rz].join(); const ask = edge.filter(q => !extents.has(q.key)), add = () => { if (asmSize.tag !== tag || mode !== 'asm') return; for (const q of edge) { const e = extents.get(q.key); if (!e) continue; const o = new THREE.Vector3(+q.it.x || 0, +q.it.y || 0, +q.it.z || 0); all.expandByPoint(v.set(...e.min).add(o)); all.expandByPoint(v.set(...e.max).add(o)); } put(); };
    if (!ask.length) { add(); return; } const run = asmSize.run = {}; setTimeout(async () => { if (asmSize.run !== run || asmSize.tag !== tag) return; try { const r = await K.call({ kind: 'extents', items: ask.map(q => ({ doc: docS(q.pt, q.it.cfg), meshes: meshesFor(q.pt.doc), T: [0, 0, 0, +q.it.rx || 0, +q.it.ry || 0, +q.it.rz || 0] })) }); if (r.boxes) r.boxes.forEach((b, i) => extents.set(ask[i].key, b)); if (extents.size > 400) extents.clear(); } catch (e) { return; } if (asmSize.run === run) add(); }, 250);
  };
  sizeNow();
}
function moveBar() { const b = $('#tapbar'); if (!V.moveMode) { tapbar(null); return; } b.innerHTML = `<b>Moving parts</b><label class="mvs"><input type="checkbox" id="mvStop" ${stopTouch ? 'checked' : ''}> Stop when they touch</label>${narrow() ? '' : `<label class="mvs"><input type="checkbox" id="mvFree" ${handsOn ? 'checked' : ''}> Drag without this tool too</label>`}<span id="mvMsg"></span><button class="btn" data-mvdone>Done</button>`; b.classList.add('show'); b.classList.remove('ask'); b.style.left = b.style.top = ''; b.onclick = e => { if (e.target.closest('[data-mvdone]')) $('#tMove').click(); }; b.onchange = e => { if (e.target.id === 'mvFree') { handsOn = e.target.checked; try { localStorage.setItem('partstudio.hands', handsOn ? '1' : '0'); } catch (er) { } return; } if (e.target.id !== 'mvStop') return; stopTouch = e.target.checked; try { localStorage.setItem('partstudio.stop', stopTouch ? '1' : '0'); } catch (er) { } }; }
$('#tMove').onclick = () => { if (MU.on) MU.stop(); V.moveMode = !V.moveMode; $('#tMove').classList.toggle('on', V.moveMode); if (V.moveMode) { asmX.flat(); renderAsm(); toast(narrow() ? 'Drag a part to move it. Drag empty space to turn the view' : 'Drag a part to slide it, right-drag to turn it. Pick one for its handles'); } V.render(); moveBar(); };
$('#mates').addEventListener('click', e => {
  const b = e.target.closest('[data-mate]'); if (b) { MU.start(b.dataset.mate === 'new' ? null : b.dataset.mate); return; } const ed = e.target.closest('[data-medit]'); if (ed) { MU.edit(P.asm.mates[+ed.dataset.medit]); return; }
  const pl = e.target.closest('[data-mplay]'); if (pl) { playMate(+pl.dataset.mplay); return; }
  const su = e.target.closest('[data-msup]'); if (su) { mateSup(+su.dataset.msup); return; } const d = e.target.closest('[data-mdel]'); if (d) mateDel(+d.dataset.mdel);
});
const mateSup = i => { const m = P.asm.mates[i]; m.sup = !m.sup; if (!m.sup) delete m.sup; solveMates(); }, mateDel = i => { P.asm.mates.splice(i, 1); solveMates(); };
function playMate(i) {
  if (playing) { playing.stop = true; return; } const run = playing = {}, m = P.asm.mates[i], lab = t => { const q = $(`[data-mplay="${i}"]`); if (q) q.textContent = t; }, done = () => { playing = null; lab('Play'); commit(); }; lab('Stop');
  if (m.type === 'gear') { const full = 360 * (m.zb >= m.za ? 1 : Math.min(6, m.za / m.zb)); let last = performance.now(), sum = 0; const step = () => { const t = performance.now(), dg = Math.min(6, (t - last) * 0.06); last = t; const end = sum + dg >= full, q = end ? full - sum : dg; if (mode === 'asm') driveGear(m, q); sum += q; if (end || run.stop || mode !== 'asm') { done(); return; } requestAnimationFrame(step); }; step(); return; }
  const q = motion(m); if (!q) { done(); return; } const D = 3600, from = Math.max(q.lo, Math.min(q.hi, q.v)), c = (q.lo + q.hi) / 2, h = (q.hi - q.lo) / 2, ph = Math.asin(Math.max(-1, Math.min(1, (from - c) / (h || 1)))), t0 = performance.now(); const step = () => { const t = (performance.now() - t0) / D; if (run.stop && mode === 'asm') { done(); return; } if (t >= 1 || mode !== 'asm') { runTo(m, from); done(); return; } const v = c + h * Math.sin(ph + t * 2 * Math.PI); runTo(m, v); const sl = $(`[data-mrun="${i}"]`); if (sl) sl.value = 1000 * (v - q.lo) / (q.hi - q.lo || 1); requestAnimationFrame(step); }; step();
}
{ let R = null; $('#mates').addEventListener('input', e => { const i = e.target.dataset.mrun; if (i === undefined) return; const m = P.asm.mates[+i], x = +e.target.value; if (R?.m !== m) R = { m, q: motion(m), x: 500 }; if (m.type === 'gear') { driveGear(m, (x - R.x) * 0.72); R.x = x; return; } runTo(m, R.q.lo + (R.q.hi - R.q.lo) * x / 1000); });
  $('#mates').addEventListener('change', e => { if (e.target.dataset.mrun !== undefined) { R = null; commit(); renderAsm(); } }); }

// ---------------- hide, transparent, isolate, suppress, fix, patterns, mass ----------------
let allCopies = false;
// a slider for how much shines through, in percent
const clearRow = (id, v, label) => `<div class="f"><label for="${id}">${label} <output>${v || 0}%</output></label><input type="range" id="${id}" min="0" max="90" step="5" value="${v || 0}"></div>`;
function setClear(pt, el) { const v = +el.value, had = !!pt.clear; if (v) pt.clear = v; else delete pt.clear; el.closest('.f').querySelector('output').textContent = v + '%'; if (had !== !!v || !V?.fade(() => true, pt)) renderPartView(); }
function asmExtras(it) {
  const pats = P.asm.pats || []; let h = '';
  if (it) { const n = P.asm.items.filter(i => i.part === it.part && i.sub === it.sub).length;
    h += `<div class="grp">Show</div><div class="acts"><button class="btn" data-as="hide">${it.hide ? 'Show' : 'Hide'}</button><button class="btn ${it.glass ? 'on' : ''}" data-as="glass">Transparent</button><button class="btn" data-as="iso">Isolate</button><button class="btn ${it.sup ? 'on' : ''}" data-as="sup">${it.sup ? 'Unsuppress' : 'Suppress'}</button><button class="btn ${it.fixed ? 'on' : ''}" data-as="fix">${it.fixed ? 'Float' : 'Fix'}</button></div>${it.glass ? clearRow('gClr', typeof it.glass === 'number' ? it.glass : 80, 'How transparent') : ''}
    ${n > 1 ? `<label class="note" style="display:flex;gap:8px;align-items:center;margin:8px 0 0"><input type="checkbox" data-as="all" ${allCopies ? 'checked' : ''} style="width:22px;height:22px"> Do it to all ${n} copies</label>` : ''}
    <div class="grp">Group</div><div class="acts"><button class="btn" data-as="sub">Make a subassembly…</button></div><div class="grp">Repeat</div><div class="acts"><button class="btn" data-as="hol">Fill the matching holes</button><button class="btn" data-as="lin">Linear pattern…</button><button class="btn" data-as="cir">Circular pattern…</button></div>`; }
  if (pats.length) h += `<h2 style="margin-top:14px">Component patterns</h2><ul class="pairs">${pats.map((p, i) => `<li style="display:flex;gap:6px;align-items:center"><span style="flex:1">${p.kind === 'cir' ? 'Circular' : p.kind === 'hol' ? 'In matching holes' : 'Linear'}: ${esc((q => q ? itemName(q) : '(removed)')(P.asm.items.find(k => k.id === p.src)))} × ${p.n * (p.n2 || 1)}</span>${p.kind === 'hol' ? '' : `<button class="btn" data-as="pe" data-n="${i}" style="height:44px">Edit</button>`}<button class="ib" data-as="pd" data-n="${i}" aria-label="Delete pattern">✕</button></li>`).join('')}</ul>`;
  return h + `<h2 style="margin-top:14px">Mass properties</h2><button class="btn" data-as="mass">Work out mass and centre</button><div id="massRes"></div>`;
}
// tapping a component offers what you can do with it, without moving the screen
function asmBar() {
  const it = P.asm.items.find(i => i.id === asmSel), b = $('#tapbar'); if (!it) { tapbar(null); return; } const B = (k, l) => `<button class="btn" data-ab="${k}">${l}</button>`;
  b.innerHTML = `<b>${esc(itemName(it))}</b>` + B('mate', 'Mate') + B('hide', 'Hide') + B('glass', it.glass ? 'Solid' : 'Transparent') + B('iso', 'Isolate') + (it.sub ? B('sub', 'Open') : '') + B('edit', 'Edit part') + B('more', 'Placement'); b.scrollLeft = 0; b.classList.add('show');
  b.onclick = e => { const k = e.target.closest('[data-ab]')?.dataset.ab; if (!k) return; if (k === 'more') { tapbar(null); showTab('inst'); return; } tapbar(null); if (k === 'mate') { MU.start(); return; } if (k === 'sub') { openSub(it.sub); return; } if (k === 'edit') { setActive(it.sub ? SB.leaf(asmPart)?.part || P.active : it.part); setMode('part'); return; } $(`#instProps [data-as="${k}"]`)?.click(); };
}
function setHidden(f) { for (const i of P.asm.items) f(i); commit(); renderAsm(); }
const showAll = () => { const s = P.asm.before; if (s) needFit = true; delete P.asm.before; setHidden(i => { if (s && i.id in s) i.hide = s[i.id]; else delete i.hide; }); $('#stHid').blur(); };
$('#stHid').onclick = showAll;
async function asmAction(e, it) {
  const b = e.target.closest('[data-as]'); if (!b) return false; const k = b.dataset.as; if (k === 'all') { allCopies = e.target.checked; return true; }
  const S = !it ? [] : allCopies ? P.asm.items.filter(i => i.part === it.part && i.sub === it.sub) : [it];
  if (k === 'hide') { const v = !it.hide; S.forEach(i => { i.hide = v; }); commit(); renderAsm(); }
  if (k === 'glass') { const v = !it.glass && 80; S.forEach(i => { if (v) i.glass = v; else delete i.glass; }); commit(); renderAsm(); }
  if (k === 'iso') { P.asm.before = Object.fromEntries(P.asm.items.map(i => [i.id, !!i.hide])); const s = new Set(S.map(i => i.id)); needFit = true; setHidden(i => { i.hide = !s.has(i.id); }); toast('Showing only this. Exit isolate, at the bottom of the window, brings the rest back'); }
  if (k === 'sup') { const v = !it.sup; S.forEach(i => { i.sup = v; }); await solveMates(); }
  if (k === 'fix') { const v = !it.fixed; S.forEach(i => { i.fixed = v; }); await solveMates(); }
  if (k === 'sub') { newSub(); return true; }
  if (k === 'lin' || k === 'cir') patForm({ kind: k, src: it.pat ? P.asm.pats.find(p => p.id === it.pat)?.src || it.id : it.id, n: k === 'lin' ? 3 : 4, dx: k === 'lin' ? 20 * UF() : 0, dy: 0, dz: 0, n2: 1, ex: 0, ey: 20 * UF(), ez: 0, axis: 'Z', cx: 0, cy: 0, angle: 360 });
  if (k === 'hol') { await fillHoles(it); return true; }
  if (k === 'pe') patForm(P.asm.pats[+b.dataset.n], +b.dataset.n);
  if (k === 'pd') { const p = P.asm.pats.splice(+b.dataset.n, 1)[0]; dropItems(i => i.pat === p.id); commit(); renderAsm(); }
  if (k === 'mass') { const r = $('#massRes'); r.innerHTML = '<p class="note">Working…</p>'; let W = 0, V3 = 0; const none = new Set(), c = [0, 0, 0]; for (const i of leaves()) { const pt = P.parts.find(p => p.id === i.part); if (!pt) continue; const o = await exactly(pt, await outFor(pt, i.cfg, plainOn()), i.cfg, plainOn()); if (!o?.mesh) continue; const q = centroid(o.mesh), rho = matOf(propOf(pt, i.cfg).material).d / 1000 || 0, w = q.v * rho, p = new THREE.Vector3(...q.c).applyMatrix4(mat4(i)); W += w; V3 += q.v; if (!rho) none.add(pt.name); p.toArray().forEach((v, j) => { c[j] += v * w; }); }
    $('#massRes').innerHTML = W ? `<dl class="stats"><dt>Mass if solid</dt><dd>${massIn(W, MU_())}</dd><dt>Volume</dt><dd>${volIn(V3, UL())}</dd><dt>Centre of mass</dt><dd>${c.map(v => L(v / W, 2)).join(', ')} ${UL()}</dd></dl><p class="note">Uses each part's material. Hidden components count; suppressed ones do not.${none.size ? ` No density is set for ${esc([...none].join(', '))}, so ${none.size > 1 ? 'they are' : 'it is'} not in the mass.` : ''}</p>` : '<p class="note">Nothing to weigh.</p>'; if (W) { V.clearMeasure(); V.marker(new THREE.Vector3(...c.map(v => v / W)), V.bounds().getSize(new THREE.Vector3()).length() / 90); } }
  return true;
}
$('#instProps').addEventListener('input', e => { if (e.target.id !== 'gClr') return; const it = P.asm.items.find(i => i.id === asmSel), v = Math.max(5, +e.target.value); if (!it) return; const S = allCopies ? P.asm.items.filter(i => i.part === it.part && i.sub === it.sub) : [it]; S.forEach(i => { i.glass = v; }); e.target.closest('.f').querySelector('output').textContent = v + '%'; const ids = new Set(S.map(i => i.id)); V?.fade(id => ids.has(SB.topId(id)), it); });
$('#instProps').addEventListener('click', e => { if (!P.asm.items.some(i => i.id === asmSel)) asmAction(e, null); });
function centroid(m) { const { pos, tri } = m, n = tri ? tri.length / 3 : pos.length / 9, at = (t, k) => { const i = 3 * (tri ? tri[3 * t + k] : 3 * t + k); return [pos[i], pos[i + 1], pos[i + 2]]; }; let v = 0; const c = [0, 0, 0]; for (let t = 0; t < n; t++) { const [a, b, d] = [at(t, 0), at(t, 1), at(t, 2)], w = (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6; v += w; for (let j = 0; j < 3; j++) c[j] += w * (a[j] + b[j] + d[j]) / 4; } return { v, c: c.map(q => q / (v || 1)) }; }
function dropItems(f) { const gone = new Set(P.asm.items.filter(f).map(i => i.id)); P.asm.items = P.asm.items.filter(i => !gone.has(i.id)); P.asm.mates = (P.asm.mates || []).filter(m => !itemsOf(m).some(i => gone.has(i))); if (gone.has(asmSel)) asmSel = null; }
function patForm(p, at) { if (p.kind === 'lin') p = { n2: 1, ex: 0, ey: 0, ez: 0, ...p };
  const F = p.kind === 'lin' ? [['n', 'How many, counting the first'], ['dx', `Step X (${UL()})`, 1], ['dy', `Step Y (${UL()})`, 1], ['dz', `Step Z (${UL()})`, 1], ['n2', 'Rows, counting the first'], ['ex', `Row step X (${UL()})`, 1], ['ey', `Row step Y (${UL()})`, 1], ['ez', `Row step Z (${UL()})`, 1]] : [['n', 'How many, counting the first'], ['angle', 'Total angle °'], ['cx', `Axis position 1 (${UL()})`, 1], ['cy', `Axis position 2 (${UL()})`, 1]];
  modal(p.kind === 'lin' ? 'Linear component pattern' : 'Circular component pattern', (p.kind === 'cir' ? `<div class="f"><label for="pa_axis">Around</label><select id="pa_axis">${['Z', 'X', 'Y'].map(a => `<option ${a === p.axis ? 'selected' : ''}>${a}</option>`).join('')}</select></div>` : '') + F.map(([k, l, u]) => `<div class="f"><label for="pa_${k}">${l}</label><input id="pa_${k}" value="${u ? +(p[k] / UF()).toFixed(4) : p[k]}"></div>`).join('') + '<button class="btn pri" data-pok style="margin-top:8px">Apply</button><p class="note">The copies follow the first one when it moves or changes. Axis position is X, Y for Z; Y, Z for X; X, Z for Y.</p>', (e, close) => {
    if (!e.target.closest('[data-pok]')) return; const q = { ...p, id: p.id || uid() }; for (const [k, , u] of F) q[k] = u ? lenOf($('#pa_' + k).value) : parseFloat($('#pa_' + k).value); if (p.kind === 'cir') q.axis = $('#pa_axis').value; q.n = Math.round(q.n); if (p.kind === 'lin') q.n2 = Math.max(1, Math.round(q.n2 || 1)); if (!F.every(([k]) => isFinite(q[k])) || q.n * (q.n2 || 1) < 2 || q.n * (q.n2 || 1) > 200) { toast('Check the numbers: 2 to 200 copies'); return; }
    P.asm.pats = P.asm.pats || []; at == null ? P.asm.pats.push(q) : (P.asm.pats[at] = q); close(); applyPats(); commit(); renderAsm(); });
}
// copies made by a pattern sit where the pattern puts them, measured from the first
function applyPats(a = P.asm) {
  const drop = f => a === P.asm ? dropItems(f) : (a.items = a.items.filter(i => !f(i)));
  for (const p of [...(a.pats || [])]) {
    const src = a.items.find(i => i.id === p.src); if (!src) { drop(i => i.pat === p.id); a.pats = a.pats.filter(q => q !== p); continue; }
    const mine = a.items.filter(i => i.pat === p.id).sort((a, b) => a.k - b.k); const N = p.n * (p.kind === 'lin' ? p.n2 || 1 : 1), host = p.kind === 'hol' && p.host ? SB.leaf(p.host, a) : null; if (p.kind === 'hol' && (!host || !p.pts)) continue; if (mine.length > N - 1) { const cut = new Set(mine.slice(N - 1)); drop(i => cut.has(i)); }
    for (let k = 1; k < N; k++) {
      let it = mine[k - 1]; if (!it) { it = { id: uid(), pat: p.id, k, glass: src.glass, hide: src.hide }; a.items.push(it); } if (src.sub) { it.sub = src.sub; delete it.part; } else { it.part = src.part; delete it.sub; } if (src.cfg) it.cfg = src.cfg; else delete it.cfg;
      const M = new THREE.Matrix4(); if (p.kind === 'lin') { const i = k % p.n, j = Math.floor(k / p.n); M.makeTranslation(p.dx * i + (p.ex || 0) * j, p.dy * i + (p.ey || 0) * j, p.dz * i + (p.ez || 0) * j); } else if (host) { const H = mat4(host), v = new THREE.Vector3(...p.pts[k]).applyMatrix4(H).sub(new THREE.Vector3(...p.pts[0]).applyMatrix4(H)); M.makeTranslation(v.x, v.y, v.z); } else { const a = (p.angle >= 360 ? 360 / p.n : p.angle / (p.n - 1)) * k * Math.PI / 180, ax = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }[p.axis], c = { X: [0, p.cx, p.cy], Y: [p.cx, 0, p.cy], Z: [p.cx, p.cy, 0] }[p.axis]; M.makeTranslation(...c).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...ax), a)).multiply(new THREE.Matrix4().makeTranslation(...c.map(v => -v))); }
      const q = new THREE.Quaternion(), t = new THREE.Vector3(), r = v => +(+v).toFixed(6); M.multiply(mat4(src)).decompose(t, q, new THREE.Vector3()); const e = new THREE.Euler().setFromQuaternion(q, 'ZYX'); Object.assign(it, { x: r(t.x), y: r(t.y), z: r(t.z), rx: r(e.x * 180 / Math.PI), ry: r(e.y * 180 / Math.PI), rz: r(e.z * 180 / Math.PI) });
    }
  }
}
$('#tXray').onclick = () => { V.xray = !V.xray; $('#tXray').classList.toggle('on', V.xray); mode === 'asm' ? renderAsm() : renderPartView(); };

let lastClash = null;
// the places where components run into each other, seen through everything. i: one of them, -1: all
function lightClash(i) {
  if (!V) return; const L = (lastClash?.pairs || []).filter((p, k) => p.mesh && (i < 0 || k === i)), out = []; let c = null; for (const p of L.slice(0, 60)) { const m = poseM4(p.T); if (p.base) m.multiply(poseM4(p.base).invert()); const { pos, tri } = p.mesh, T = new Float32Array(tri.length * 3); for (let k = 0; k < tri.length; k++) for (let q = 0; q < 3; q++) T[3 * k + q] = pos[3 * tri[k] + q]; out.push({ k: 'plane', tri: T, col: 0xe02020, o: i < 0 ? 0.75 : 0.9, M: m }); if (i >= 0) c = new THREE.Box3().setFromArray(T).applyMatrix4(m); }
  V.hi(out, 'clG'); if (c && !c.isEmpty()) { const s = c.getSize(new THREE.Vector3()).length(), k = V.span || 100; V.view('fit'); V.closer(c.getCenter(new THREE.Vector3()), Math.max(0.04, Math.min(0.8, 5 * s / k))); }
}
$('#interf').addEventListener('click', e => { const b = e.target.closest('[data-cl],[data-clok],[data-clno]'); if (!b || !lastClash) return; const d = b.dataset; if (d.cl) { lightClash(+d.cl); return; } const p = d.clok ? lastClash.pairs[+d.clok] : lastClash.okay[+d.clno], k = lastClash.part2(p), S = new Set(P.asm.okay || []); d.clok ? S.add(k) : S.delete(k); P.asm.okay = [...S]; if (!S.size) delete P.asm.okay; commit(); $('#iChk').click(); });
async function overlaps() {
  const items = leaves().map(it => { const pt = P.parts.find(p => p.id === it.part); if (!pt) return null; const d = pt.kind === 'mesh' ? partDoc([], [{ id: pt.id, type: 'stl', op: 'add', p: { s: '100' } }]) : docFor(pt, it.cfg); const meshes = pt.kind === 'mesh' ? { [pt.id]: { pos: blobs[pt.id] } } : meshesFor(pt.doc); return { id: it.id, key: ck(pt, it.cfg), doc: d, meshes, T: [+it.x, +it.y, +it.z, +it.rx, +it.ry, +it.rz], label: cfgLabel(pt, it.cfg) }; }).filter(Boolean);
  const res = await K.call({ kind: 'interfere', items }), lidOf = r => r.item + (r.path ? '/' + r.path : ''), screwed = new Set((P.asm.mates || []).filter(m => m.type === 'screw' && !m.sup && !m.bad && m.mov && m.fix).flatMap(m => [lidOf(m.mov) + ' ' + lidOf(m.fix), lidOf(m.fix) + ' ' + lidOf(m.mov)])); for (const p of res.pairs) if (screwed.has(p.a + ' ' + p.b)) p.thr = p.sc = 1; /* one is screwed into the other by a mate */
  const part2 = p => [SB.leaf(p.a)?.part, SB.leaf(p.b)?.part].sort().join('|'), fine0 = new Set(P.asm.okay || []), all = res.pairs.filter(p => !p.thr); return { res, thr: res.pairs.filter(p => p.thr), okay: all.filter(p => fine0.has(part2(p))), pairs: all.filter(p => !fine0.has(part2(p))), part2 };
}
$('#interf').addEventListener('click', async e => {
  if (e.target.id !== 'iChk') return; const r = $('#iRes'); r.innerHTML = '<p class="note">Checking…</p>'; setStatus('Checking for overlaps…', 'busy');
  try {
    const { res, thr, okay, pairs, part2 } = await overlaps(); lastClash = { pairs, okay, part2 };
    r.innerHTML = (pairs.length ? `<p class="note" style="color:var(--cut)">${pairs.length} interference${pairs.length > 1 ? 's' : ''} found, in red on the model. Tap one to look at it.</p><ul class="pairs">${pairs.map((p, i) => `<li><button class="lnkb" data-cl="${i}">${esc(p.la)} ↔ ${esc(p.lb)}<span>${fx(p.v, 2)} mm³</span></button><button class="btn" data-clok="${i}" title="These two are meant to overlap, such as a press fit">Meant to be</button></li>`).join('')}</ul>` : '<p class="note" style="color:var(--ok)">No interference between components.</p>') + (okay.length ? `<details class="mdet"><summary>${okay.length} meant to be, not counted</summary><ul class="pairs">${okay.map((p, i) => `<li>${esc(p.la)} ↔ ${esc(p.lb)} — ${fx(p.v, 2)} mm³ <button class="btn" data-clno="${i}">Count it again</button></li>`).join('')}</ul></details>` : ''); lightClash(-1); { const held = new Set((P.asm.mates || []).filter(m => !m.sup).flatMap(m => itemsOf(m))), loose = P.asm.items.filter(i => !i.sup && !i.fixed && !i.pat && !held.has(i.id)); if (loose.length && P.asm.items.length > 1) r.insertAdjacentHTML('beforeend', `<p class="note">No mate and not fixed, so nothing here holds ${loose.length > 1 ? 'these' : 'this one'} in place: ${loose.map(i => esc(itemName(i))).join(', ')}.</p>`); }
    { const hid = leaves().filter(i => i.hide || SB.top?.(i.id)?.hide).length; if (hid) r.insertAdjacentHTML('beforeend', `<p class="note">${hid} hidden component${hid > 1 ? 's were' : ' was'} checked too. Suppress ${hid > 1 ? 'them' : 'it'} to leave ${hid > 1 ? 'them' : 'it'} out.</p>`); } if (thr.length) r.insertAdjacentHTML('beforeend', `<details class="mdet"><summary>${thr.length} matching thread${thr.length > 1 ? 's' : ''}, not counted</summary><ul class="pairs">${thr.map(p => `<li>${esc(p.la)} ↔ ${esc(p.lb)} — ${fx(p.v, 2)} mm³${p.sc ? ' (Screw mate)' : ''}</li>`).join('')}</ul><p class="note">Same thread on the same line, or joined by a Screw mate. The overlap is the threads not being turned to suit each other, but look here if a volume seems too large: a head pressed into a face would hide in it.</p></details>`);
    if (res.far?.length) r.insertAdjacentHTML('beforeend', `<p class="note" style="color:var(--cut)">Nothing within 0.35 mm of ${res.far.length > 1 ? 'these' : 'this one'}, so ${res.far.length > 1 ? 'they may be' : 'it may be'} hanging in the air:</p><ul class="pairs">${res.far.map(p => `<li>${esc(p.la)} — ${fx(p.gap, 2)} mm away</li>`).join('')}</ul>`); if (res.farCut) r.insertAdjacentHTML('beforeend', '<p class="note">Too many components to look for hanging ones in all of them.</p>');
    if (res.fine) r.insertAdjacentHTML('beforeend', '<p class="note">Threaded parts were checked on a fine mesh, good to about 0.02 mm. Everything else is exact.</p>'); setStatus(pairs.length ? `${pairs.length} interference${pairs.length > 1 ? 's' : ''}` : 'Ready', pairs.length ? 'bad' : ''); toast(pairs.length ? `${pairs.length} overlap${pairs.length > 1 ? 's' : ''} found: ${pairs[0].la} and ${pairs[0].lb}${pairs.length > 1 ? ', and more in the list' : ''}` : 'No interference between components'); r.scrollIntoView({ block: 'nearest' });
  } catch (err) { r.innerHTML = `<div class="errbox">${esc(err.message === 'cancelled' ? 'The check was stopped by a change to the model. Press it again' : err.message)}</div>`; setStatus('Check stopped', 'bad'); }
});

// ---------------- drawing ----------------
const GDT = [['⌖', 'Position'], ['⏥', 'Flatness'], ['⏤', 'Straightness'], ['○', 'Circularity'], ['⌭', 'Cylindricity'], ['⌒', 'Profile of a line'], ['⌓', 'Profile of a surface'], ['⟂', 'Perpendicularity'], ['∥', 'Parallelism'], ['∠', 'Angularity'], ['◎', 'Concentricity'], ['⌯', 'Symmetry'], ['↗', 'Circular runout'], ['⌰', 'Total runout']];
{ let dg = null;
  $('#sheetWrap').addEventListener('pointerdown', e => { if (SH.on || e.button) return; const g = e.target.closest('[data-drag]'); const svg = $('#sheet'); if (!g || !svg) return; e.preventDefault(); const m = svg.getScreenCTM().inverse(); const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); dg = { g, id: g.dataset.drag, x: p.x, y: p.y, m, dx: 0, dy: 0 }; g.setPointerCapture?.(e.pointerId); });
  $('#sheetWrap').addEventListener('pointermove', e => { if (!dg) return; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(dg.m); dg.dx = p.x - dg.x; dg.dy = p.y - dg.y; if (dg.id.startsWith('vw') && !e.altKey) snapView(dg); dg.g.setAttribute('transform', `translate(${dg.dx} ${dg.dy})`); });
  $('#sheetWrap').addEventListener('pointerup', () => {
    if (!dg) return; const D = P.dwg, q = dg, i = +q.id.slice(3), kind = q.id.slice(0, 3), [SW, SHt] = SHEETS[D.sheet] || SHEETS['ANSI-B']; dg = null; if (Math.hypot(q.dx, q.dy) <= 0.5) { if (q.id.startsWith('vw')) { if (dwgSel >= 0) pickSize(-1); SH.choose(q.id.slice(2)); return; } const n = kind === 'dim' ? i : -1; if (n !== dwgSel) { SH.sel = null; SH.after(); pickSize(n); } return; }
    const mv = q.id.startsWith('vw') && (D.more || []).find(v => v.id === q.id.slice(2)); if (mv) { const b = lastSheet.box[mv.id]; mv.x = +(b.x + b.w / 2 + q.dx).toFixed(2); mv.y = +(b.y + b.h / 2 + q.dy).toFixed(2); } else if (q.id.startsWith('vw')) { const n = q.id.slice(2), o = (D.pos ||= {})[n] || [0, 0]; D.pos[n] = [+(o[0] + q.dx).toFixed(2), +(o[1] + q.dy).toFixed(2)]; }
    else if (kind === 'cta') { const b = lastSheet.box.ctab; D.ctab = { x: +(b.x + q.dx).toFixed(2), y: +(b.y + q.dy).toFixed(2) }; }
    else if (kind === 'hta') { const b = lastSheet.box.htab; D.htab.x = +(b.x + q.dx).toFixed(2); D.htab.y = +(b.y + q.dy).toFixed(2); }
    else if (kind === 'det') { const t = D.details[i]; const o = lastSheet.det?.[i] || [SW * 0.5, SHt * 0.62]; t.x = (t.x ?? o[0]) + q.dx; t.y = (t.y ?? o[1]) + q.dy; }
    else if (kind === 'dim') { const t = D.dims[i], m = lastSheet.maps[t.v]; if (!SH.dragged(i, q.dx, q.dy)) dimShift(t, q.dx, q.dy, m.S); }
    else { const o = (kind === 'gdt' ? D.gdt : D.datums)?.[i]; if (!o) return; if (o.at && o.off) o.off = [o.off[0] + q.dx, o.off[1] + q.dy]; else { o.x = Math.max(0, Math.min(SW - 10, (o.x ?? 24) + q.dx)); o.y = Math.max(0, Math.min(SHt - 8, (o.y ?? 100) + q.dy)); } }
    commit(); renderDwg(); });
}
// a view moved near the middle line of another one lines up with it. Alt held: anywhere
function snapView(d) { const b = lastSheet?.box[d.id.slice(2)], svg = $('#sheet'); svg.querySelector('#snap')?.remove(); if (!b) return; const c = [b.x + b.w / 2 + d.dx, b.y + b.h / 2 + d.dy], tol = 7 / svg.getScreenCTM().a; let h = ''; const L = Object.entries(lastSheet.box).filter(([k]) => k !== d.id.slice(2)).map(([, q]) => [q.x + q.w / 2, q.y + q.h / 2]); for (const k of [0, 1]) { const z = L.filter(q => Math.abs(q[k] - c[k]) < tol).sort((p, q) => Math.abs(p[k] - c[k]) - Math.abs(q[k] - c[k]))[0]; if (!z) continue; if (k) d.dy += z[1] - c[1]; else d.dx += z[0] - c[0]; c[k] = z[k]; h += `<line x1="${z[0]}" y1="${z[1]}" x2="${k ? c[0] : z[0]}" y2="${k ? z[1] : c[1]}" stroke="#1f6fd1" stroke-width=".35" stroke-dasharray="2 1.5"/>`; } if (h) svg.insertAdjacentHTML('beforeend', `<g id="snap" pointer-events="none">${h}</g>`); }
// the size being edited: marked on the sheet, open in the panel
let dwgSel = -1; function pickSize(i) { dwgSel = i; for (const g of $$('#sheet g.pick')) g.classList.remove('pick'); $(`#sheet [data-drag="dim${i}"]`)?.classList.add('pick'); renderDwgSet(); $('#dwgSet .cur')?.scrollIntoView({ block: 'nearest' }); SH.bar(); }
let playing = null, dwgSeq = 0, lastSheet = null, projCache = null, lastMore = new Map();
// What one sheet holds. The sheet on screen lives directly in P.dwg; the others wait in P.dwg.pages
const PGK = ['src', 'sheet', 'scale', 'views', 'dims', 'details', 'gdt', 'datums', 'title', 'secPos', 'secAxis', 'pos', 'notes', 'holes', 'auto', 'hidden', 'tangent', 'balloons', 'whole', 'names', 'centres', 'tab', 'turn', 'teeth', 'vs', 'list', 'more', 'vw', 'htab', 'ctab', 'cutl', 'exp'], PG0 = () => ({ dims: [], details: [], gdt: [], datums: [], title: '', secPos: null });
const pgOf = D => JSON.parse(JSON.stringify(Object.fromEntries(PGK.filter(k => D[k] !== undefined).map(k => [k, D[k]]))));
function pages() { const D = P.dwg; if (!D.pages?.length) { D.pages = [{}]; D.page = 0; } D.page = Math.min(D.page || 0, D.pages.length - 1); D.pages[D.page] = pgOf(D); return D.pages; }
function pageLoad(q) { dwgSel = -1; const D = P.dwg; for (const k of PGK) delete D[k]; Object.assign(D, PG0(), JSON.parse(JSON.stringify(q))); SH.stop(true); SH.sel = null; }
function pageGo(i) { pages(); const D = P.dwg; if (!D.pages[i] || i === D.page) return; D.page = i; pageLoad(D.pages[i]); commit(); renderDwg(); }
function pageNew() { const L = pages(), D = P.dwg, used = new Set(L.map(q => q.src)), next = P.parts.find(p => p.kind !== 'mesh' && p.doc.features.length && !used.has(p.id) && !cfgs(p).some(c => used.has(p.id + '|' + c))), src = next ? (cfgs(next).length > 1 ? next.id + '|' + activeCfg(next) : next.id) : D.src; L.push({ src, sheet: D.sheet, scale: 'auto', views: { front: true, top: true, right: true, iso: true, section: false }, notes: D.notes }); D.page = L.length - 1; pageLoad(L[D.page]); commit(); renderDwg(); }
// from a part to the drawing: its own sheet, if it has one
const ofPart = (q, p) => String(q.src).split('|')[0] === p?.id;
function sheetFor(p) { const D = P.dwg, L = D.pages?.length ? pages() : [D], i = L.findIndex(q => ofPart(q, p)); if (i < 0 || ofPart(D, p) || i === (D.page || 0)) return; D.page = i; pageLoad(L[i]); commitQuiet(); }
function pageOf(p) { const L = pages(), D = P.dwg, c = cfgs(p).length > 1 ? p.id + '|' + activeCfg(p) : p.id; L.push({ src: c, sheet: D.sheet, scale: 'auto', views: { front: true, top: true, right: true, iso: true, section: false }, notes: D.notes }); }
function pageShow(i) { const D = P.dwg, q = D.pages[i]; D.page = i; pageLoad(q); commit(); renderDwg(); }
function pageAll() { const L = pages(), D = P.dwg, miss = P.parts.filter(p => p.kind !== 'mesh' && p.doc?.features?.length && !L.some(q => ofPart(q, p))); if (!miss.length) { toast('Every part has a sheet already'); return; } const n = L.length; miss.forEach(pageOf); pageShow(n); toast(`${miss.length} sheet${miss.length > 1 ? 's' : ''} added. Save PDF puts them all in one file`); }
function pageDrop() { const L = pages(), D = P.dwg; if (L.length < 2) return; L.splice(D.page, 1); D.page = Math.max(0, D.page - 1); pageLoad(L[D.page]); commit(); renderDwg(); toast('Sheet deleted. Undo brings it back.'); }
const isAsmSrc = src => String(src).split('|')[0] === 'asm', srcName = src => { if (isAsmSrc(src)) return 'Assembly' + (src.includes('|') ? ` (${src.slice(4)})` : ''); const [i, c] = String(src).split('|'), p = P.parts.find(q => q.id === i); return p ? cfgLabel(p, c) : 'Missing model'; };
const pageBar = () => { const L = P.dwg.pages?.length ? pages() : [P.dwg]; return `<div class="pgs">${L.map((q, i) => `<button data-pg="${i}" class="${i === (P.dwg.page || 0) ? 'on' : ''}">${i + 1}. ${esc(q.tab || q.title || srcName(q.src))}</button>`).join('')}${(p => p && p.kind !== 'mesh' && p.doc?.features?.length && !L.some(q => ofPart(q, p)) ? `<button data-pg="part">+ Sheet of ${esc(p.name)}</button>` : '')(part())}<button data-pg="new" aria-label="Add a sheet">+ Sheet</button>${P.parts.filter(p => p.kind !== 'mesh' && p.doc?.features?.length && !L.some(q => ofPart(q, p))).length > 1 ? '<button data-pg="all">+ A sheet for every part</button>' : ''}</div>`; };
// each model keeps its own dimensions, frames and details
const SETK = ['dims', 'details', 'gdt', 'datums', 'title', 'secPos', 'secAxis', 'pos', 'whole', 'auto', 'turn', 'more', 'vw', 'htab', 'ctab', 'cutl'];
function drawOf(src) { const D = P.dwg; D.sets = D.sets || {}; D.sets[D.src] = Object.fromEntries(SETK.filter(k => D[k] !== undefined).map(k => [k, D[k]])); D.src = src; for (const k of SETK) delete D[k]; Object.assign(D, PG0(), D.sets[D.src] || {}); SH.stop(true); SH.sel = null; }
// one frame of geometric tolerance in the panel
const DMOD = [['', '—'], ['Ⓜ', 'Ⓜ max. material'], ['Ⓛ', 'Ⓛ least material'], ['Ⓢ', 'Ⓢ regardless of size'], ['Ⓟ', 'Ⓟ projected zone'], ['Ⓕ', 'Ⓕ free state'], ['Ⓣ', 'Ⓣ tangent plane']], datOf = s => { const L = String(s || '').split(/[|,\s]+/).filter(Boolean).map(q => { const m = q.match(/[ⓂⓁ]$/); return [m ? q.slice(0, -1) : q, m ? m[0] : '']; }); while (L.length < 3) L.push(['', '']); return L.slice(0, 3); };
function frameHTML(g, i, D) {
  const line = (q, k) => `<div class="gl"><label class="mchk"><input type="checkbox" data-g="${i}" data-gk="${k}dia" ${q.dia ? 'checked' : ''}>Ø</label><input data-g="${i}" data-gk="${k}tol" value="${esc(q.tol ?? '')}" aria-label="Tolerance" placeholder="Tolerance" inputmode="decimal"><select data-g="${i}" data-gk="${k}mod" aria-label="Modifier">${DMOD.map(([m, l]) => `<option value="${m}" ${(q.mod || '') === m ? 'selected' : ''}>${l}</option>`).join('')}</select></div>${q.mod === 'Ⓟ' ? `<div class="f"><label>Projected height</label><input data-g="${i}" data-gk="${k}ph" value="${esc(q.ph || '')}" inputmode="decimal"></div>` : ''}<div class="gd">${datOf(q.dat).map(([l, m], n) => `<span><input data-g="${i}" data-gk="${k}d${n}" value="${esc(l)}" maxlength="3" aria-label="Datum ${n + 1}" placeholder="${'ABC'[n]}"><select data-g="${i}" data-gk="${k}m${n}" aria-label="Datum ${n + 1} modifier">${['', 'Ⓜ', 'Ⓛ'].map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${x || '—'}</option>`).join('')}</select></span>`).join('')}</div>`;
  return `<div class="gfr"><div class="gh"><select data-g="${i}" data-gk="sym" aria-label="Characteristic">${GDT.map(s => `<option value="${s[0]}" ${g.sym === s[0] ? 'selected' : ''}>${s[0]} ${s[1]}</option>`).join('')}</select><button class="ib" data-gdel="${i}" aria-label="Delete frame">✕</button></div>${line(g, '')}${g.t2 ? `<div class="note" style="margin:6px 0 2px">Second line</div>${line(g.t2, '2')}` : ''}<div class="gt"><input data-g="${i}" data-gk="pre" value="${esc(g.pre || '')}" placeholder="Words above" aria-label="Words above"><input data-g="${i}" data-gk="post" value="${esc(g.post || '')}" placeholder="Words below" aria-label="Words below"></div><div class="tbar"><button class="btn" data-lead="gdt${i}">${g.at ? 'Point it somewhere else' : 'Point it at the part or a size'}</button><button class="btn" data-g2="${i}">${g.t2 ? 'One line' : '+ Second line'}</button><button class="btn ${g.around ? 'on' : ''}" data-gar="${i}">All around</button></div></div>`;
}
function renderDwgSet() {
  const D = P.dwg; const isA = isAsmSrc(D.src), srcOpts = [['asm', P.asm.configs?.length > 1 ? 'Assembly (as shown now)' : 'Assembly'], ...(P.asm.configs?.length > 1 ? P.asm.configs.map(c => ['asm|' + c.name, `Assembly (${c.name})`]) : []), ...P.parts.flatMap(p => cfgs(p).length > 1 ? cfgs(p).map(c => [p.id + '|' + c, `${p.name} (${c})`]) : [[p.id, p.name]])];
  $('#dwgSet').innerHTML = `<h2>Drawing</h2>${SH.viewHTML()}
  ${P.dwg.pages?.length > 1 ? `<div class="f"><label for="dTab">Sheet name</label><div style="display:flex;gap:6px"><input id="dTab" value="${esc(D.tab || '')}" placeholder="${esc(D.title || srcName(D.src))}" style="flex:1;min-width:0"><button class="btn" id="dPgDel">Delete sheet</button></div></div>` : ''}
  <div class="f"><label for="dSrc">Model</label><select id="dSrc">${srcOpts.map(o => `<option value="${esc(o[0])}" ${D.src === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>
  ${!isA ? `<div class="f"><label for="dTurn">Model lies</label><select id="dTurn">${[['0,0,0', 'As modelled'], ['180,-90,0', 'Z to the right'], ['0,-90,0', 'Z to the left'], ['90,0,0', 'Z to the front'], ['-90,0,0', 'Z to the back'], ['180,0,0', 'Upside down'], ['0,0,90', 'Turned a quarter'], ['90,0,90', 'Z to the front, turned']].map(([k, l]) => `<option value="${k}" ${(D.turn || '0,0,0') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}
  <div class="f"><label for="dSheet">Sheet</label><select id="dSheet">${Object.entries(SHEETS).map(([k, v]) => `<option value="${k}" ${D.sheet === k ? 'selected' : ''}>${v[2]}</option>`).join('')}</select></div>
  <div class="f"><label for="dScale">Scale</label><select id="dScale"><option value="auto">Auto (largest that fits)</option>${[10, 5, 4, 3, 2, 1, 0.5, 1 / 3, 0.25, 0.2, 0.1].map(s => `<option value="${s}" ${String(D.scale) === String(s) ? 'selected' : ''}>${scaleLabel(s)}</option>`).join('')}</select></div>
  <div class="grp">Dimensions</div>
  <div class="tbar"><button class="btn pri" id="dAddDim">Smart Dimension</button><button class="btn" id="dMeas">Measure</button><button class="btn" id="dAuto">Dimension it for me</button><button class="btn" id="dFrom">From one point</button><button class="btn" id="dAddNote">+ Note</button><button class="btn" id="dAddSurf">+ Surface finish</button><button class="btn" id="dAddWeld">+ Weld symbol</button></div>
  ${(D.dims || []).length ? '<p class="note" style="margin:6px 0 2px">Tap a size on the sheet, or here, to change it.</p>' : ''}<div class="dl">${(D.dims || []).map((q, i) => i !== dwgSel ? `<button data-dsel="${i}">${esc(lastSheet?.labels?.[i] || q.txt || (q.t === 'bc' ? 'Bolt circle' : 'Size'))}</button>` : `<div class="cur"><b>${esc(lastSheet?.labels?.[i] || q.txt || 'Size')}</b>${q.t === 'bc' ? `<div class="note" style="display:flex;justify-content:space-between;align-items:center">Bolt circle Ø${+(2 * q.r / UF()).toFixed(3)}<button class="ib" data-ddel="${i}" aria-label="Delete bolt circle">✕</button></div>` : q.wld ? weldHTML(q.wld, i) : q.t === 'note' || q.t === 'surf' ? `<div style="border-bottom:1px solid var(--line);padding:6px 0;display:grid;grid-template-columns:1fr 44px;gap:5px" data-dimrow="${i}"><textarea data-dd="${i}" data-ddk="txt" rows="${Math.min(4, String(q.txt || '').split('\n').length)}" aria-label="Note" style="width:100%;min-height:44px;border:1px solid var(--line);background:var(--panel2);border-radius:6px;padding:10px 8px;font:15px 'IBM Plex Sans',sans-serif;color:var(--ink)">${esc(q.txt || '')}</textarea><button class="ib" data-ddel="${i}" aria-label="Delete note">✕</button></div>` : `<div style="border-bottom:1px solid var(--line);padding:6px 0" data-dimrow="${i}"><div style="display:grid;grid-template-columns:1fr 44px;gap:5px"><select data-dd="${i}" data-ddk="t" aria-label="Direction" style="height:44px;min-width:0">${(q.t === 'ang' ? [['ang', 'This side'], ['big', '360° less it']] : q.t === 'pl' ? [['pl', 'To the line'], ...(q.b.cl ? [['dbl', 'Ø across it']] : [])] : q.t === 'ox' || q.t === 'oy' ? [[q.t, 'Ordinate']] : q.b ? [['h', 'Horizontal'], ['v', 'Vertical'], ['a', 'Straight']] : [['dia', 'Diameter'], ['rad', 'Radius']]).map(o => `<option value="${o[0]}" ${(q.dbl ? 'dbl' : q.g === -1 ? 'big' : q.t) === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select><button class="ib" data-ddel="${i}" aria-label="Delete dimension">✕</button></div>${tolHTML(q.style ? { k: q.style } : q.tol?.k === 'none' ? null : q.tol || lastSheet?.geos?.[i]?.mt, `data-dd="${i}" data-ddk="tol"`, q.t === 'ang')}${!q.tol && !q.style && lastSheet?.geos?.[i]?.mt ? '<p class="note" style="margin:2px 0">This tolerance comes from the model. Change it here for this drawing only.</p>' : ''}<div class="ddx"><input data-dd="${i}" data-ddk="pre" value="${esc(q.pre || '')}" placeholder="Before, e.g. 4×" aria-label="Text before"><input data-dd="${i}" data-ddk="post" value="${esc(q.post || '')}" placeholder="After, e.g. TYP" aria-label="Text after"><select data-dd="${i}" data-ddk="dc" aria-label="Decimals">${['', 0, 1, 2, 3, 4].map(n => `<option value="${n}" ${String(q.dc ?? '') === String(n) ? 'selected' : ''}>${n === '' ? 'Decimals: as the sheet' : n + ' decimals'}</option>`).join('')}</select>${q.t === 'ox' || q.t === 'oy' ? '' : `<select data-dd="${i}" data-ddk="ar" aria-label="Arrows">${[['', 'Arrows: where they fit'], ['in', 'Arrows inside'], ['out', 'Arrows outside']].map(o => `<option value="${o[0]}" ${(q.ar || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>`}${q.t === 'dia' ? `<select data-dd="${i}" data-ddk="ld" aria-label="Leader">${[['', 'One arrow and a leader'], ['two', 'Two arrows across'], ['lin', 'As a length beside it']].map(o => `<option value="${o[0]}" ${(q.ld || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>` : q.b && q.t !== 'ang' && !/^o/.test(q.t) ? `<select data-dd="${i}" data-ddk="tp" aria-label="Where the number stands">${[['', 'Number: as the sheet'], ['above', 'Above the line'], ['in', 'In the line'], ['level', 'In the line, level']].map(o => `<option value="${o[0]}" ${(q.tp || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>` : ''}</div></div>`}</div>`).join('')}</div>
  ${(D.details || []).map((q, i) => `<div style="display:grid;grid-template-columns:1fr 1fr 44px;gap:5px;padding:6px 0;align-items:end"><label class="note">Detail ${q.l || 'BCDEFGHJKLMN'[i]} radius<input data-dt="${i}" data-dtk="r" value="${+(q.r / UF()).toFixed(3)}" inputmode="decimal" style="height:44px;width:100%"></label><label class="note">Enlarge ×<input data-dt="${i}" data-dtk="s" value="${q.s}" inputmode="decimal" style="height:44px;width:100%"></label><button class="ib" data-dtdel="${i}" aria-label="Delete detail">✕</button></div>`).join('')}
  <div class="grp">Views (${D.look?.first ? 'first' : 'third'}-angle)</div><div class="f"><label for="dProj">Seen from the right</label><select id="dProj"><option value="">Drawn on the right: third angle</option><option value="1" ${D.look?.first ? 'selected' : ''}>Drawn on the left: first angle</option></select></div>${SH.addHTML()}${['front', 'top', 'right', 'section', 'iso'].map(v => `<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-view="${v}" ${D.views[v] ? 'checked' : ''} style="width:20px;height:20px"> ${v === 'iso' ? 'Isometric (shaded)' : v === 'section' ? 'Section A–A' : v[0].toUpperCase() + v.slice(1)}</label>`).join('')}
  ${!isA ? `<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="dHoles" ${D.holes !== false ? 'checked' : ''} style="width:20px;height:20px"> Centre marks and hole callouts (top view)</label>` : ''}${!isA && P.parts.find(p => String(D.src).split('|')[0] === p.id)?.doc?.features?.some(f => f.type === 'frame' && !f.off) ? `<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="dCut" ${D.cutl !== false ? 'checked' : ''} style="width:20px;height:20px"> Cut list on the sheet</label>` : ''}
  <div class="grp">GD&amp;T</div>
  ${(D.gdt || []).map((g, i) => frameHTML(g, i, D)).join('')}
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0"><button class="btn" id="dAddG">+ Frame</button><button class="btn" id="dAddD">+ Datum</button>${(D.datums || []).length ? `<input id="dDats" value="${esc((D.datums || []).map(d => d.l).join(' '))}" aria-label="Datum letters" style="width:90px;height:36px" title="Datum letters, space separated">` : ''}${(D.datums || []).map((d, i) => `<button class="btn" data-lead="dat${i}">${esc(d.l)}: ${d.at ? 'move' : 'point at'}</button>`).join('')}</div>
  <p class="note">Drag anything on the sheet to place it. Tap a view or a box of the title block for its settings.</p>${Object.keys(D.pos || {}).length ? '<button class="btn" id="dPos0">Put the views back in line</button>' : ''}
  <div class="grp">Inspection</div><label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="insp" ${D.insp ? 'checked' : ''} style="width:20px;height:20px"> Number every size on the sheet</label><button class="btn" id="dInsp">Inspection sheet</button>
  <div class="grp">Lines and numbers</div>
  ${P.parts.some(p => p.doc?.features.some(f => f.sk?.shape === 'gear')) ? `<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="dTeeth" ${D.teeth === 'all' ? 'checked' : ''} style="width:20px;height:20px"> Show every gear tooth</label>` : ''}<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="hidden" ${D.hidden !== false ? 'checked' : ''} style="width:20px;height:20px"> Hidden lines</label><label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="tangent" ${D.tangent ? 'checked' : ''} style="width:20px;height:20px"> Edges where a round starts</label><label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="auto" ${D.auto !== false ? 'checked' : ''} style="width:20px;height:20px"> Overall sizes</label>
  <label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="dual" ${D.dual ? 'checked' : ''} style="width:20px;height:20px"> Second unit in brackets [${UL() === 'in' ? 'mm' : 'in'}]</label>${isA ? `<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="dList" ${D.list !== false ? 'checked' : ''} style="width:20px;height:20px"> Parts list</label>${D.list !== false && SB.all().length ? `<div class="f"><label for="dBomT">List</label><select id="dBomT">${BOMT.map(([k, l]) => `<option value="${k}" ${(D.bomT || 'top') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="balloons" ${D.balloons !== false ? 'checked' : ''} style="width:20px;height:20px"> Balloons</label><label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="exp" ${D.exp ? 'checked' : ''} style="width:20px;height:20px"> Exploded</label><label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="shown" ${D.shown ? 'checked' : ''} style="width:20px;height:20px"> Leave hidden components off the parts list</label>` : ''}
  <div class="f"><label for="dStd">Way of writing sizes</label><select id="dStd">${Object.entries(DSTD).map(([k, q]) => `<option value="${k}" ${stdNow() === k ? 'selected' : ''}>${q[0]}</option>`).join('')}${stdNow() ? '' : '<option value="" selected>My own mix</option>'}</select></div>
  <div class="f"><label for="dTp">Numbers stand</label><select id="dTp">${[['above', 'Above the line, along it'], ['in', 'In the line, along it'], ['level', 'In the line, always level']].map(([k, l]) => `<option value="${k}" ${(D.look?.tp || 'above') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <div class="f"><label for="dAh">Line ends</label><select id="dAh">${[['', 'Filled arrows'], ['open', 'Open arrows'], ['slash', 'Slashes'], ['dot', 'Dots']].map(([k, l]) => `<option value="${k}" ${(D.look?.ah || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="dComma" ${D.look?.comma ? 'checked' : ''} style="width:20px;height:20px"> Decimal comma</label>${isA ? '' : `<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="dMtol" ${D.look?.mtol !== false ? 'checked' : ''} style="width:20px;height:20px"> Tolerances from the model</label>`}
  <div class="f"><label for="dDec">Decimals</label><select id="dDec">${[0, 1, 2, 3, 4, 5].map(n => `<option ${n === (D.dec ?? prec()[UL()]) ? 'selected' : ''}>${n}</option>`).join('')}</select><div class="hint">${UL() === 'in' ? 'Inch sizes keep their zeros.' : 'Zeros at the end are dropped.'}</div></div>
  ${D.views.section ? `<div class="f"><label for="dSecA">Section across</label><select id="dSecA">${[['Y', 'Y (seen from the front)'], ['X', 'X (seen from the right)'], ['Z', 'Z (seen from the top)']].map(([k, l]) => `<option value="${k}" ${(D.secAxis || 'Y') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="f"><label for="dSec">Section at ${D.secAxis || 'Y'} (${UL()})</label><input id="dSec" inputmode="decimal" value="${D.secPos ?? ''}" placeholder="Automatic"></div><div class="f"><label for="dSecS">Section size</label><select id="dSecS">${[[1, 'Same as the sheet'], [2, '2 times larger'], [2.5, '2.5 times larger'], [4, '4 times larger'], [0.5, 'Half']].map(([k, l]) => `<option value="${k}" ${(D.vs?.section || 1) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}${isA && cutsAny(D) ? `<details ${(D.whole || []).length ? 'open' : ''}><summary class="note">Parts left whole where a view is cut (shafts, keys, screws, pins)</summary>${P.parts.map(p => `<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-whole="${p.id}" ${(D.whole || []).includes(p.id) ? 'checked' : ''} style="width:20px;height:20px"> ${esc(p.name)}</label>`).join('')}</details>` : ''}
  <div class="grp">Title block</div>
  <div class="f"><label for="dTitle">Title</label><input id="dTitle" value="${esc(D.title || '')}" placeholder="Uses the model name"></div>
  <div class="f"><label for="dBy">Drawn by</label><input id="dBy" value="${esc(D.drawnBy || '')}"></div>
  <div class="f"><label for="dRev">Revision</label><input id="dRev" value="${esc(D.rev || '')}"></div>
  ${SH.tbHTML()}
  <div class="f" style="align-items:start"><label for="dNotes">Notes</label><textarea id="dNotes" rows="3" style="width:100%;border:1px solid var(--line);background:var(--panel2);border-radius:6px;padding:6px 8px;font:15px 'IBM Plex Sans',sans-serif;color:var(--ink)">${esc(unitNote(D.notes || ''))}</textarea></div>
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button class="btn pri" id="dPdf">Save PDF${P.dwg.pages?.length > 1 ? `, ${P.dwg.pages.length} sheets` : ''}</button>${P.dwg.pages?.length > 1 ? '<button class="btn" id="dEarlier">Move sheet earlier</button><button class="btn" id="dLater">Move sheet later</button>' : ''}<button class="btn" id="dPng">Save PNG</button><button class="btn" id="dSvg">Save SVG</button><button class="btn" id="dDxf">Save DXF</button></div>
  <p class="note">Views show visible edges and silhouettes. Holes found in the top view get centre marks and callouts; the assembly drawing carries the BOM table.</p>`;
}
// the usual ways of writing sizes. Each is a set of the switches below it, which can still be changed one by one
const DSTD = { iso: ['ISO', { tp: 'above' }], ansi: ['ANSI / ASME', { tp: 'level' }], din: ['DIN, decimal comma', { tp: 'above', comma: true }] }, stdNow = () => { const L = P.dwg.look || {}, is = q => (L.tp || 'above') === (q.tp || 'above') && (L.ah || '') === (q.ah || '') && !!L.comma === !!q.comma; return Object.keys(DSTD).find(k => is(DSTD[k][1])) || ''; };
// tolerances given to sizes of the model, looked up by value: a drawn size of the same value and kind shows the same one
const DIAK = new Set(['d', 'od', 'id', 'd2', 'cbd', 'csd', 'cd']);
function tolsOf(pt, cfg) {
  const d = docFor(pt, cfg), L = []; let sc; try { sc = resolveVars(d.vars, P.settings.fits, d.units).scope; } catch (e) { return null; } const put = (o, dia) => { for (const [k, t] of Object.entries(o?.tol || {})) { if (!t?.k) continue; try { const v = evalExpr(o[k], sc) * unitK(d.units); if (isFinite(v)) L.push({ v, dia: dia(k), t }); } catch (e) { } } };
  for (const f of d.features) { if (f.off) continue; put(f.p, k => DIAK.has(k) && f.type !== 'box'); if (f.sk) { put(f.sk, k => k === 'd' && f.sk.shape === 'circle'); for (const c of f.sk.cons || []) if (!/^ang/.test(c.t)) put(c, () => c.t === 'dia' || !!c.dbl); } }
  return L.length ? (v, dia) => { const m = L.filter(q => q.dia === dia && Math.abs(q.v - v) < 2e-4); return m.length && m.every(q => JSON.stringify(q.t) === JSON.stringify(m[0].t)) ? m[0].t : null; } : null;
}
// where each parts-list balloon points: the view and the spot where that part shows best
function spots(list, objs, bom, D, sec) {
  const flat = ['section', 'front', 'right', 'top'].filter(n => D.views[n]), names = flat.length ? flat : ['iso'], see = seeSpots(objs, names, sec), W = { section: 1.6, front: 1.1, right: 1, top: 1, iso: 1 };
  const subsListed = bom.some(b => b.sub); return bom.map(b => { let best = null; if (b.lvl) return null; list.forEach((l, i) => { const deep = String(l.it.id).includes('/'); if (b.sub ? deep && SB.asmOf(null).items.find(q => q.id === l.it.id.split('/')[0])?.sub === b.sub : cfgLabel(l.pt, l.it.cfg || activeCfg(l.pt)) === b.name && (!deep || !subsListed)) for (const q of see[i]) if (!best || q.r * W[q.v] > best.r * W[best.v]) best = q; }); return best && best.r > (best.v === 'iso' ? 0.6 : 0.15) ? { n: b.item, v: best.v, p: best.p } : null; }).filter(Boolean);
}
const projMap = new Map(); // exact views already worked out, so changing sheets and saving is quick
// One finished sheet from its settings. show(sheet) gets the quick preview first when the exact views take a while
async function sheetOf(D, no, alive = () => true, show, cnt0 = 0) {
  const isAsm = isAsmSrc(D.src), [srcId, srcCfg] = String(D.src).split('|'), src = isAsm ? null : P.parts.find(p => p.id === srcId); if (!isAsm && !src) return { msg: 'Pick a model.' };
  const T0 = (!isAsm && D.turn || '0,0,0').split(',').map(Number), turned = T0.some(q => q);
  const from = isAsm && (D.src === 'asm' ? { items: SB.asmOf(null).items, k: 0 } : asmX.itemsFor(D.src.slice(4))), items = isAsm ? leaves(from.items.filter(i => !i.sup && !i.hide)).filter(i => !i.hide) : [{ id: 'one', part: srcId, cfg: srcCfg, x: 0, y: 0, z: 0, rx: T0[0], ry: T0[1], rz: T0[2] }], list = await asmGeos(items); if (!alive()) return null;
  // an exploded configuration is drawn exploded
  if (isAsm && D.exp) from.k = 1;
  if (isAsm && from.k > 0 && list.length) { const o = asmX.offsets(list, list.map(({ it, g }) => g.geo.boundingBox.clone().applyMatrix4(mat4(it))), from.k); list.forEach((l, i) => { l.it = { ...l.it, x: +l.it.x + o[i][0], y: +l.it.y + o[i][1], z: +l.it.z + o[i][2] }; }); }
  if (!list.length) return { msg: 'Nothing to draw. Add components to the assembly or pick a part.' };
  const cut = new Set(D.whole || []), objs = list.map(({ it, pt, g }) => ({ geo: g.geo, ed: edFor(g), matrix: mat4(it), color: propOf(pt, it.cfg).color, whole: cut.has(pt.id) }));
  for (const l of new Map(list.filter(l => hasThread(l.pt)).map(l => [ck(l.pt, l.it.cfg), l])).values()) try { await outFor(l.pt, l.it.cfg); } catch (e) { } if (!alive()) return null;
  const rows = isAsm ? bomList(D.shown ? from.items.filter(i => !i.hide) : from.items, D.bomT || 'top') : [], full = rows.map(r => ({ item: r.no, lvl: r.lvl, sub: r.sub, partNo: r.pr.partNo, name: r.label, qty: r.qty, material: r.pr.material }));
  const massTot = isAsm ? rows.filter(r => !r.lvl).reduce((s, r) => s + (r.m ? r.m.g * r.qty : 0), 0) : massOf((cache[ck(src, srcCfg)] || cache[ck(src, srcCfg) + '~'])?.out?.stats, propOf(src, srcCfg).material, P.settings.infill)?.g ?? null;
  let holes = [], bbz = [0, 0]; if (!isAsm && !turned && D.holes !== false) { try { holes = findHoles(objs[0].ed); } catch (e) { } const bb = objs[0].geo.boundingBox; bbz = [bb.min.z, bb.max.z]; }
  const ax = D.secAxis || 'Y', al = ax.toLowerCase(), box = new THREE.Box3(); objs.forEach(o => box.union(o.geo.boundingBox.clone().applyMatrix4(o.matrix))); const secPos = D.secPos != null && D.secPos !== '' ? +D.secPos * UF() : (m => { if (isAsm || turned || !D.views.section) return m; try { return cutThrough(objs[0].geo, objs[0].ed, ax, m); } catch (e) { return m; } })((box.min[al] + box.max[al]) / 2);
  const taps = src?.doc ? holeTags(docFor(src, srcCfg), list[0]?.out || cache[ck(src, srcCfg)]?.out || cache[ck(src, srcCfg) + '~']?.out) : []; if (turned) { const M = objs[0].matrix, v = new THREE.Vector3(); for (const t of taps) if (t.ax) { v.set(t.x, t.y, t.z).applyMatrix4(M); [t.x, t.y, t.z] = v.toArray(); v.set(...t.ax).transformDirection(M); t.ax = v.toArray(); t.nz = t.ax[2]; t.turned = 1; } }
  for (const q of [...(D.dims || []), ...(D.gdt || [])]) q.id ||= uid(); const meta = { insp: P.dwg.insp, inspFrom: cnt0, cuts: D.cutl === false || isAsm ? null : Object.values((list[0]?.out || cache[ck(src, srcCfg)]?.out || cache[ck(src, srcCfg) + '~']?.out)?.cuts || {}), ctab: D.ctab, htab: D.htab, htags: D.htab ? viewTags(taps, true) : null, taps: turned ? [] : taps, secPos, secAxis: ax, pos: D.pos, names: D.names, centres: D.centres, vs: D.vs, no, dec: P.dwg.dec ?? prec()[UL()], tp: P.dwg.look?.tp, ah: P.dwg.look?.ah, comma: P.dwg.look?.comma, mt: !isAsm && P.dwg.look?.mtol !== false ? tolsOf(src, srcCfg) : null, dual: P.dwg.dual, auto: D.auto, rev: P.dwg.rev, dims: D.dims || [], details: D.details || [], bbz, gdt: D.gdt || [], datums: D.datums || [], uf: UF(), ul: UL(), title: D.title || (isAsm ? P.name : cfgLabel(src, srcCfg)), partNo: isAsm ? '' : propOf(src, srcCfg).partNo, material: isAsm ? 'See parts list' : propOf(src, srcCfg).material, mass: rows.some(r => !r.m) ? 'Not known for every part' : massTot ? massIn(massTot, MU_()) : '—', drawnBy: P.dwg.drawnBy, tb: P.dwg.tb, tbv: P.dwg.tbv, revs: P.dwg.revs, project: P.name, vw: D.vw, date: P.dwg.date || (t => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`)(new Date()), notes: unitNote(D.notes), first: D.look?.first, sheet: D.sheet, scale: D.scale, views: D.views, bom: D.list === false ? [] : full };
  const done = new Map(), gone = [], make = (proj, sp) => composeSheet(objs, { ...meta, more: [...done.values()], holes: JSON.parse(JSON.stringify(holes)), proj, spots: sp || [] }); let proj = null;
  if (!list.some(q => q.pt.kind === 'mesh' || q.pt.doc.features.some(f => f.type === 'stl' && !f.off))) {
    const g = new Map(); for (const { it, pt } of list) { const k = ck(pt, it.cfg); if (!g.has(k)) g.set(k, { i: g.size, pid: pt.id, key: keyOf(pt, it.cfg) + plainOn(), doc: plainOn() ? docS(pt, it.cfg) : docFor(pt, it.cfg), meshes: meshesFor(pt.doc), places: [] }); g.get(k).places.push([it.x, it.y, it.z, it.rx, it.ry, it.rz].map(Number)); }
    const lines = n => { const w = D.vw?.[n] || {}; return { refs: [...(D.dims || []), ...(D.gdt || []).map(q => q.at || {}), ...(D.datums || []).map(q => q.at || {})].some(q => q.v === n) || (D.more || []).some(q => q.from === n), hidden: w.hid != null ? !!w.hid : D.hidden !== false && !w.bo, /* a view that is cut open shows no hidden lines unless asked to */ tangent: w.tan != null ? !!w.tan : !!D.tangent, ...(w.bo && n !== 'section' && n !== 'iso' ? { bo: w.bo } : {}) }; };
    // gears are drawn the usual way outside sections: outside circle and pitch line in place of every tooth
    const its = [...g.values()], flat = D.teeth === 'all' ? its : its.map(q => { const G = q.doc.features.filter(f => f.sk?.shape === 'gear' && !f.off); if (!G.length) return q; const sc = resolveVars(q.doc.vars, P.settings.fits, q.doc.units).scope, u = unitK(q.doc.units); try { return { ...q, key: q.key + 'flat', tips: G.map(f => { const m = evalExpr(f.sk.gm, sc) * u, z = Math.round(evalExpr(f.sk.gz, sc)); return [m * (z / 2 + 1), m * z / 2]; }), doc: { ...q.doc, features: q.doc.features.map(f => f.sk?.shape === 'gear' ? { ...f, sk: { ...f.sk, flat: true } } : f) } }; } catch (e) { return q; } });
    const jobs = [flat, its].map((g, k) => [g, ['front', 'top', 'right'].filter(n => !!D.vw?.[n]?.bo === !!k && (D.views[n] || !isAsm || (D.more || []).some(q => q.from === n))).map(name => ({ name, ...lines(name), ...(k ? { whole: its.filter(q => cut.has(q.pid)).map(q => q.i) } : {}) }))]); if (D.views.section) jobs.push([its, [{ name: 'section', axis: ax, pos: secPos, whole: its.filter(q => cut.has(q.pid)).map(q => q.i), tangent: lines('section').tangent, hidden: D.vw?.section?.hid === 1 }]]);
    let shown = !show; const ask = async (its, vs) => { const key = JSON.stringify([its.map(q => [q.key, q.places]), vs]); let r = projMap.get(key);
      if (r === undefined) try { if (!shown) { shown = true; show(make(null)); await new Promise(r => setTimeout(r, 30)); } r = await K.call({ kind: 'project', items: its, views: vs }); if (!alive()) return false; r = r.unavailable ? null : r; projMap.set(key, r); if (projMap.size > 60) projMap.delete(projMap.keys().next().value); } catch (e) { toast(e.message); r = null; }
      if (r) proj = { ...r, views: { ...proj?.views, ...r.views } }; return true; };
    for (const [its, vs] of jobs) if (vs.length && await ask(its, vs) === false) return null;
    // views added by hand, one after the other, as one can be taken from another
    const T = turned ? v => new THREE.Vector3(...v).transformDirection(objs[0].matrix).toArray() : null; if (proj) for (const q of D.more || []) { const r = resolve(q, baseOf(D, done), id => proj.views[id], T); if (!r || r.lost) { gone.push(q); continue; } done.set(q.id, r); if (await ask(r.at || D.vw?.[q.id]?.bo ? its : flat, [{ name: 'free', id: q.id, d: r.d, x: r.xv, ...lines(q.id), ...(D.vw?.[q.id]?.bo ? { whole: its.filter(w => cut.has(w.pid)).map(w => w.i) } : {}), ...(r.at ? { at: r.at, steps: r.steps, whole: its.filter(w => cut.has(w.pid)).map(w => w.i), hidden: D.vw?.[q.id]?.hid === 1 } : {}) }]) === false) return null; if (!proj.views[q.id]) { gone.push(q); done.delete(q.id); } }
  }
  return { sheet: make(proj, isAsm && D.balloons !== false ? spots(list, objs, full, D, { axis: ax, pos: secPos }) : []), proj, taps, done, gone };
}
async function renderDwg() {
  if (!P.dwg.views?.section && keepWhole(P.dwg)) commitQuiet();
  renderDwgSet(); const my = ++dwgSeq, wrap = $('#sheetWrap'), D = P.dwg, note = t => { wrap.innerHTML = pageBar() + `<p class="note" style="text-align:center;padding:40px">${t}</p>`; }; note('Building views…');
  const paint = (sh, wait, gone = []) => { lastSheet = sh; wrap.innerHTML = pageBar() + (sh.lost.length ? `<div class="errbox">${sh.lost.length} dimension${sh.lost.length > 1 ? 's' : ''} lost the point ${sh.lost.length > 1 ? 'they were' : 'it was'} attached to (shown in red). Delete and place again.</div>` : '') + (gone.length ? `<div class="errbox">${gone.map(q => q.l ? `View ${q.l}` : q.name).join(', ')}: what it was taken from is not there any more, so it cannot be drawn. <button class="btn" data-gone>Delete ${gone.length > 1 ? 'them' : 'it'}</button></div>` : '') + (wait ? '<p class="note" id="dwgWait" style="text-align:center;margin:0 0 8px">Preview. Working out exact and hidden lines…</p>' : '') + sheetSVG(sh).replace('<svg ', '<svg id="sheet" '); };
  try { const n = D.pages?.length || 1, o = await sheetOf(D, n > 1 ? [(D.page || 0) + 1, n] : null, () => my === dwgSeq, sh => my === dwgSeq && paint({ ...sh, lost: [] }, true), P.dwg.insp && n > 1 ? await countBefore(D.page || 0) : 0); if (!o || my !== dwgSeq) return; if (o.msg) { note(o.msg); return; } projCache = { r: o.proj }; lastMore = o.done; tagsNow = o.taps; lastSheet = o.sheet; if (freshNotes()) { renderDwg(); return; } paint(o.sheet, false, o.gone); if (o.proj) rebase(D, o.proj.views); SH.after(); if (dwgSel >= (D.dims || []).length) dwgSel = -1; renderDwgSet(); if (dwgSel >= 0) $(`#sheet [data-drag="dim${dwgSel}"]`)?.classList.add('pick'); }
  catch (e) { wrap.innerHTML = pageBar() + `<div class="errbox">${esc(e.message)}</div>`; }
}
let tagsNow = [];
// hole callouts for the front and right views, one per hole feature
function viewTags(from = tagsNow, all) {
  const n1 = v => { v /= UF(); return UF() > 1 ? v.toFixed(P.dwg.dec ?? prec().in) : String(+v.toFixed(P.dwg.dec ?? prec().mm)); }, G = new Map();
  // a blind hole that opens away from the eye is marked, because its circle on this view is not its mouth
  for (const t of from) { if (!t.ax) continue; const v = Math.abs(t.ax[1]) > 0.999 ? 'front' : Math.abs(t.ax[0]) > 0.999 ? 'right' : (t.turned || all) && Math.abs(t.ax[2]) > 0.999 ? 'top' : ''; if (!v) continue; const far = (!t.thru || t.port) && (v === 'front' ? t.ax[1] > 0 : v === 'right' ? t.ax[0] < 0 : t.ax[2] < 0), k = v + far + JSON.stringify([t.name, +t.d.toFixed(4), t.dep, t.thru, +(t.len || 0).toFixed(3), t.cb, t.sink]); if (!G.has(k)) G.set(k, { v, t, far, at: [] }); G.get(k).at.push(v === 'front' ? [t.x, t.z] : v === 'top' ? [t.x, t.y] : [t.y, t.z]); }
  return [...G.values()].map(({ v, t, at, far }) => { const x = at.length > 1 ? at.length + '× ' : '', dr = `Ø${n1(t.d)}${t.thru ? ' THRU' : t.len ? ' ↧ ' + n1(t.len) : ''}`, L = [x + (t.name ? t.name + (t.dep ? ' ↧ ' + n1(t.dep) : t.thru && !t.taper ? ' THRU' : '') : dr)]; if (t.port) { const q = t.name.split(', '); L.splice(0, 1, x + q[0], [q.slice(2).join(', '), t.dep ? '↧ ' + n1(t.dep) : ''].filter(Boolean).join(' '), q[1]); } if (t.name && !t.bare && !t.taper && !t.port) L.push(dr); if (t.cb) L.push(`⌴ Ø${n1(t.cb.cd)} ↧ ${n1(t.cb.ch)}`); if (t.sink) L.push(`⌵ Ø${n1(t.sink.cd)} × ${t.sink.ang}°`); if (far) L[L.length - 1] += ', FAR SIDE'; return { v, at, txt: L.join('\n') }; });
}
// Notes that Dimension it for me wrote (hole callouts, chamfers, bolt circles) follow the model, as long as nobody has rewritten them
function freshNotes() {
  const D = P.dwg, V = projCache?.r?.views, N = (D.dims || []).filter(d => d.au && (d.t === 'note' && d.g || d.t === 'bc')); if (!V || !lastSheet || !N.length) return false; let L; try { L = autoDims(V, D.views, lastSheet.scale, isAsmSrc(D.src) ? [] : viewTags()); } catch (e) { return false; } let ch = false; const used = new Set(), mid = (q, d) => { const b = V[d.v]?.bb; return b && q.a?.p ? [(q.a.p[0] - (q.a.bb || b)[0]) / ((q.a.bb || b)[2] - (q.a.bb || b)[0] || 1), (q.a.p[1] - (q.a.bb || b)[1]) / ((q.a.bb || b)[3] - (q.a.bb || b)[1] || 1)] : [0, 0]; };
  for (const v of new Set(N.map(d => d.v))) for (const t of ['note', 'bc']) { const O = N.filter(d => d.v === v && d.t === t), F = L.filter(d => d.v === v && d.t === t); for (const d of O) { const i = O.indexOf(d), q = O.length === F.length ? F[i] : F.filter(x => !used.has(x)).sort((x, y) => { const p = mid(d, d), a = mid(x, d), b = mid(y, d); return Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1]); })[0]; if (!q) continue; used.add(q); if (t === 'bc') { if (Math.abs((d.r || 0) - q.r) > 1e-4) { d.r = q.r; ch = true; } continue; } if (d.txt === d.g && q.txt !== d.txt) { d.txt = d.g = q.txt; ch = true; } } }
  if (ch) commitQuiet(); return ch;
}
async function autoDimension() {
  const D = P.dwg; if (!isAsmSrc(D.src) && !D.turn && !(D.dims || []).some(d => !d.au)) { // a long turned part is drawn lying down, as it sits in the lathe
    const [id, cfg] = String(D.src).split('|'), pt = P.parts.find(p => p.id === id), st = pt && (cache[ck(pt, cfg)] || cache[ck(pt, cfg) + '~'])?.out?.stats, s = st && [0, 1, 2].map(i => st.bb.max[i] - st.bb.min[i]); const f1 = pt?.doc?.features.find(f => !f.off), lathe = f1 && (f1.type === 'revolve' || ['cylinder', 'tube', 'cone'].includes(f1.type)); if (s && Math.abs(s[0] - s[1]) < 0.01 * s[0] && s[2] > (lathe ? 0.85 : 1.5) * s[0]) { D.turn = '180,-90,0'; D.dims = (D.dims || []).filter(d => !d.au); await renderDwg(); } }
  const V = projCache?.r?.views; if (!V || !lastSheet) { toast('This needs the exact engine and a front, top or right view'); return; }
  const mine = (D.dims || []).filter(d => !d.au), L = autoDims(V, D.views, lastSheet.scale, isAsmSrc(D.src) ? [] : viewTags()); if (!L.length) { toast('Switch on a front, top or right view first'); return; }
  D.dims = [...mine, ...L.map(d => ({ ...d, au: 1, ...(d.t === 'note' ? { g: d.txt } : {}) }))]; D.auto = false; commit(); renderDwg(); toast(`Placed ${L.length} sizes. Drag, change or delete any of them.`);
}
const shToS = onSheet;
const SH = sheetui({ $, esc, toast, uid, len: s => lenOf(s), narrow: () => narrow() && sheet === 'shut', dimSel: () => dwgSel, dimDel: () => D.dimDel(), open: () => showTab('dset'), get wrap() { return $('#sheetWrap'); }, D: () => P.dwg, project: () => P.dwg, sheet: () => lastSheet, views: () => projCache?.r?.views, num: () => lastSheet.num, base: () => baseOf(P.dwg, lastMore), exact: () => !!projCache?.r, commit, draw: () => renderDwg(), panel: () => renderDwgSet(), pick: i => { dwgSel = i; for (const g of $$('#sheet g.pick')) g.classList.remove('pick'); renderDwgSet(); }, toSheet: () => { if (narrow() && sheet !== 'shut') setSheet('shut'); }, ask: (l, v, f) => askText(l, v, f), camera: () => { const m = V.camera.matrixWorld.elements; return { d: [m[8], m[9], m[10]].map(v => +v.toFixed(9)), x: [m[0], m[1], m[2]].map(v => +v.toFixed(9)) }; }, old: placeOld });
// a detail, a note, a surface mark, or what a frame or datum belongs to
function placeOld(st, p, e, done) {
  const D = P.dwg, V = projCache?.r?.views, q = { x: p[0], y: p[1] }, svg = $('#sheet'), tol = Math.max(3, 16 / svg.getScreenCTM().a);
  if (st.k === 'det') { for (const v in lastSheet.maps) { const m = lastSheet.maps[v]; const [u, w] = offSheet(m, p); if (u > m.bb[0] - 2 && u < m.bb[2] + 2 && w > m.bb[1] - 2 && w < m.bb[3] + 2) { D.details = D.details || []; { const r = +(Math.max(m.bb[2] - m.bb[0], m.bb[3] - m.bb[1]) / 8).toFixed(2); let c = [u, w], d = r * 0.75; /* onto the middle of a hole near the tap, else a corner */ for (const L of [V[v].vis.filter(q => q.k === 'c').map(q => q.c), V[v].vis.filter(q => q.k === 'l').flatMap(q => q.pts)]) { for (const q of L) { const e = Math.hypot(q[0] - u, q[1] - w); if (e < d) { d = e; c = q; } } if (d < r * 0.75) break; } D.details.push({ v, l: nextLetter(D), c: [+c[0].toFixed(3), +c[1].toFixed(3)], r, s: 2 }); } done(); commit(); renderDwg(); return true; } } toast('Tap inside the front, top, right or section view'); return true; }
  if (st.k === 'lead' && st.on === 'gdt') { const g = document.elementsFromPoint(e.clientX, e.clientY).map(n => n.closest?.('[data-drag^="dim"]')).find(Boolean); if (g) { const d = D.dims[+g.dataset.drag.slice(3)], o = D.gdt[st.i]; if (d) { d.id ||= uid(); o.at = { dm: d.id }; delete o.off; done(); commit(); renderDwg(); return true; } } }
  let hit = null, hd = tol * 1.5; for (const v in lastSheet.maps) { const m = lastSheet.maps[v]; for (const c of V[v].vis) for (let i = 1; i < c.pts.length; i++) { const a = shToS(m, c.pts[i - 1]), b = shToS(m, c.pts[i]), l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((q.x - a[0]) * (b[0] - a[0]) + (q.y - a[1]) * (b[1] - a[1])) / l2)), z = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], d = Math.hypot(z[0] - q.x, z[1] - q.y); if (d < hd) { hd = d; hit = { v, c, z }; } } }
  if (!hit) { toast('Tap an edge or a circle'); return true; } const m = lastSheet.maps[hit.v], w = offSheet(m, hit.z), round = hit.c.k === 'c', A = round ? { p: hit.c.c, k: 'c', r: hit.c.r } : anchors(V[hit.v]).reduce((a, b) => (!a || Math.hypot(b.p[0] - w[0], b.p[1] - w[1]) < Math.hypot(a.p[0] - w[0], a.p[1] - w[1]) ? b : a), null), at = { v: hit.v, a: { p: A.p, k: A.k, r: A.r, bb: m.bb } }; if (round) at.th = Math.atan2(hit.z[1] - shToS(m, A.p)[1], hit.z[0] - shToS(m, A.p)[0]); else at.d = [w[0] - A.p[0], w[1] - A.p[1]];
  const isNote = st.k === 'note'; if (isNote) { const p0 = shToS(m, A.p); D.dims = D.dims || []; D.dims.push(st.surf ? { v: hit.v, t: 'surf', a: at.a, d: at.d || [Math.cos(at.th) * A.r, -Math.sin(at.th) * A.r], txt: 'Ra 3.2' } : { v: hit.v, t: 'note', a: at.a, ...(at.d ? { d: at.d } : {}), txt: st.weld ? 'Weld' : 'Note', ...(st.weld ? { wld: { k: 'fillet', side: 'arrow', size: '', len: '' } } : {}), off: [hit.z[0] - p0[0] + 14, hit.z[1] - p0[1] - 12] }); } else { const o = (st.on === 'gdt' ? D.gdt : D.datums)[st.i]; o.at = at; o.off = st.on === 'gdt' ? [12, -16] : [-3.5, 8]; }
  const n = D.dims?.length - 1; done(); if (isNote) dwgSel = n; commit(); renderDwg(); if (isNote) { const t = $(`textarea[data-dd="${n}"]`); t?.focus(); t?.select(); } return true;
}
$('#sheetWrap').addEventListener('click', e => { if (e.target.closest('[data-pg]')) return; if (e.target.closest('[data-gone]')) { P.dwg.more = P.dwg.more.filter(q => lastMore.has(q.id)); commit(); renderDwg(); return; } if (SH.on) { SH.click(e); return; } const t = e.target.closest('[data-tb]'); if (t) { if (dwgSel >= 0) pickSize(-1); SH.choose(t.dataset.tb); return; } if (!e.target.closest('[data-drag]') && (SH.sel || dwgSel >= 0) && e.target.closest('#sheet')) { SH.sel = null; SH.after(); pickSize(-1); } });
$('#dwgSet').addEventListener('change', e => {
  const D = P.dwg; const t = e.target; if (SH.changed(t)) return;
  if (['dStd', 'dTp', 'dAh', 'dComma', 'dMtol', 'dProj'].includes(t.id)) { const L = D.look = { ...(D.look || {}) }; if (t.id === 'dProj') { if (t.value) L.first = true; else delete L.first; } if (t.id === 'dStd') { const q = DSTD[t.value]; if (q) Object.assign(L, { tp: '', ah: '', comma: false }, q[1]); } if (t.id === 'dTp') L.tp = t.value; if (t.id === 'dAh') L.ah = t.value; if (t.id === 'dComma') L.comma = t.checked; if (t.id === 'dMtol') L.mtol = t.checked; commit(); renderDwg(); return; }
  if (t.dataset.dk) D[t.dataset.dk] = t.checked; if (t.id === 'dDec') D.dec = +t.value; if (t.id === 'dSec') D.secPos = t.value.trim() === '' || !isFinite(+t.value) ? null : +t.value; if (t.id === 'dRev') D.rev = t.value.trim();
  if (t.dataset.wd !== undefined) { const W = D.dims[+t.dataset.wd].wld, k = t.dataset.wk, v = t.type === 'checkbox' ? t.checked : t.value.trim(); if (v) W[k] = v; else delete W[k]; commit(); renderDwg(); return; }
  if (t.dataset.dd !== undefined) { const q = D.dims[+t.dataset.dd], k = t.dataset.ddk; if (k === 'tol') { const from = lastSheet?.geos?.[+t.dataset.dd]?.mt, was = q.style ? { k: q.style } : q.tol || from, n = tolSet(was, t.dataset.tf, t.value); delete q.style; delete q.tol; if (!n) { if (from) q.tol = { k: 'none' }; } else if (n.k === 'basic' || n.k === 'ref') q.style = n.k; else q.tol = n; commit(); renderDwg(); return; } if (['ar', 'ld', 'tp'].includes(k)) { if (t.value) q[k] = t.value; else delete q[k]; commit(); renderDwg(); return; } if (k === 't') { if (q.t === 'pl') { if (t.value === 'dbl') q.dbl = 1; else delete q.dbl; } else if (q.t === 'ang') { if (t.value === 'big') q.g = -1; else delete q.g; } else { q.t = t.value; delete q.e; delete q.off; } } else if (k === 'post') { if (t.value) q.post = t.value; else delete q.post; } else if (k === 'dc') { if (t.value === '') delete q.dc; else q.dc = +t.value; } else if (k === 'k') { delete q.style; if (['basic', 'ref'].includes(t.value)) { q.style = t.value; delete q.tol; } else q.tol = t.value ? { ...(q.tol || {}), k: t.value } : undefined; } else if (k === 'pre') q.pre = t.value; else if (k === 'txt') q.txt = t.value; else { const v = t.value.trim().replace('−', '-').replace('±', ''); if (v && !isFinite(+v)) { toast('Type a number, for example 0.05'); t.value = q.tol[k] || ''; return; } q.tol[k] = v; } }
  if (t.dataset.dt !== undefined) { const v = t.dataset.dtk === 'r' ? lenOf(t.value) : parseFloat(t.value); if (v > 0) D.details[+t.dataset.dt][t.dataset.dtk] = v; }
  if (t.id === 'dSrc' && t.value !== D.src) drawOf(t.value); if (t.id === 'dSheet') D.sheet = t.value; if (t.id === 'dScale') D.scale = t.value === 'auto' ? 'auto' : +t.value;
  if (t.dataset.view) { D.views[t.dataset.view] = t.checked; keepWhole(D); } /* shafts, keys and fasteners are not cut, as on any section drawing */ if (t.id === 'dSecA') { D.secAxis = t.value; D.secPos = null; } if (t.id === 'dTeeth') D.teeth = t.checked ? 'all' : undefined; if (t.id === 'dTurn') { D.turn = t.value === '0,0,0' ? undefined : t.value; D.dims = (D.dims || []).filter(d => !d.au); } if (t.id === 'dSecS') D.vs = { ...(D.vs || {}), section: +t.value }; if (t.id === 'dList') D.list = t.checked; if (t.id === 'dBomT') D.bomT = t.value; if (t.id === 'dTab') D.tab = t.value.trim(); if (t.dataset.whole) { const L = new Set(D.whole || []); t.checked ? L.add(t.dataset.whole) : L.delete(t.dataset.whole); D.whole = [...L]; } if (t.id === 'dHoles') D.holes = t.checked; if (t.id === 'dCut') D.cutl = t.checked;
  if (t.dataset.g !== undefined) { const G = D.gdt[+t.dataset.g], two = t.dataset.gk[0] === '2', g = two ? G.t2 : G, k = two ? t.dataset.gk.slice(1) : t.dataset.gk, v = t.value.trim(); if (/^[dm]\d$/.test(k)) { const L = datOf(g.dat); L[+k[1]][k[0] === 'd' ? 0 : 1] = k[0] === 'd' ? v.toUpperCase() : v; g.dat = L.filter(q => q[0]).map(q => q.join('')).join('|'); } else if (t.type === 'checkbox') g[k] = t.checked; else if (k === 'tol' && v && !/^[-+.\d,/ ]+$/.test(v)) { toast('Type a number, for example 0.05'); t.value = g.tol || ''; return; } else g[k] = v; }
  if (t.id === 'dDats') { const ls = t.value.trim().split(/\s+/).filter(Boolean); D.datums = ls.map((l, i) => ({ ...(D.datums[i] || {}), l: l.slice(0, 2).toUpperCase() })); } if (t.id === 'dTitle') D.title = t.value; if (t.id === 'dBy') D.drawnBy = t.value; if (t.id === 'dNotes') D.notes = t.value;
  commit(); renderDwg();
});
// numbers run on from sheet to sheet
const countOf = q => (q.dims || []).filter(d => d.t !== 'bc' && !['ref', 'basic'].includes(d.style)).length + (q.gdt || []).length, countBefore = i => pages().slice(0, i).reduce((n, q) => n + countOf(q), 0);
const IN = inspectui({ $, esc, modal, toast, commit, store: () => P.dwg.meas ||= { n: 1, v: {} }, save: t => saveFile((P.name || 'drawing').replace(/[^\w\- ]+/g, '').trim() + ' inspection.csv', new Blob([t], { type: 'text/csv' }), toast), rows: async () => { const D = P.dwg, was = D.insp, L = D.pages?.length ? pages() : [D], out = [], names = Object.fromEntries(GDT); D.insp = true; try { for (let i = 0; i < L.length; i++) { const q = i === (D.page || 0) ? D : { ...PG0(), ...L[i] }, o = await sheetOf(q, null, undefined, undefined, out.length); if (o?.sheet) out.push(...o.sheet.insp.map(k => ({ ...lineOf(q, k, o.sheet.labels[k.dim], UF(), names), sheet: i + 1 }))); } } finally { D.insp = was; } return out; } });
// every sheet of the project, one page each
const cutsAny = D => D.views.section || (D.more || []).some(q => q.kind === 'cut') || Object.values(D.vw || {}).some(w => w?.bo), WHOLE = /\b(shaft|axle|spindle|key|bolt|screw|stud|pin|dowel|rivet|nut|washer|ball)s?\b/i, keepWhole = D => { if (isAsmSrc(D.src) && !D.whole && cutsAny(D)) { D.whole = P.parts.filter(p => WHOLE.test(p.name) && !/bearing/i.test(p.name)).map(p => p.id); return true; } return false; }; // shafts, keys and fasteners are not cut, as on any section drawing
let pdfOn = null; // the PDF being made: { stop }
async function drawingPDF(job = {}) {
  const D = P.dwg, L = D.pages?.length ? pages() : [pgOf(D)], out = []; let cnt = 0;
  for (let i = 0; i < L.length; i++) { if (job.stop) throw new Error('stopped'); if (L.length > 1) setStatus(`Drawing sheet ${i + 1} of ${L.length}…`, 'busy'); job.at?.(i + 1, L.length); await new Promise(r => setTimeout(r, 0)); const o = await sheetOf({ ...Object.fromEntries(Object.entries(D).filter(([k]) => !PGK.includes(k))), ...PG0(), ...L[i] }, L.length > 1 ? [i + 1, L.length] : null, undefined, undefined, cnt); if (!o?.sheet) continue; cnt += o.sheet.insp.length; out.push(o.sheet); }
  if (!out.length) throw new Error('there is nothing on the drawing yet'); const { vectorPDF } = await import('./pdf.js'), r = await vectorPDF(out, { title: D.title || P.name || 'Drawing' }); setStatus('Ready'); return r;
}
$('#sheetWrap').addEventListener('click', e => { const k = e.target.closest('[data-pg]')?.dataset.pg; if (k == null) return; e.stopImmediatePropagation(); k === 'new' ? pageNew() : k === 'all' ? pageAll() : k === 'part' ? (pageOf(part()), pageShow(P.dwg.pages.length - 1)) : pageGo(+k); }, true);
$('#dwgSet').addEventListener('click', async e => {
  if (e.target.id === 'dPgDel') { pageDrop(); return; } { const b = e.target.closest('button'); if (b && SH.clicked(b)) return; } if (e.target.closest('[data-dsel]')) { pickSize(+e.target.closest('[data-dsel]').dataset.dsel); return; } if (!lastSheet) return; const nm = (P.dwg.title || P.name || 'drawing').replace(/[^\w\- ]+/g, '').trim() || 'drawing';
  if (e.target.id === 'dPng') { const b = await sheetPNG(lastSheet, 200); saveFile(nm + '.png', b, toast); }
  if (e.target.id === 'dEarlier' || e.target.id === 'dLater') { const L = pages(), D = P.dwg, i = D.page, j = i + (e.target.id === 'dLater' ? 1 : -1); if (j < 0 || j >= L.length) { toast(j < 0 ? 'This is already the first sheet' : 'This is already the last sheet'); return; } [L[i], L[j]] = [L[j], L[i]]; D.page = j; commit(); renderDwg(); return; }
  if (e.target.id === 'dPdf') {
    if (pdfOn) { pdfOn.stop = true; e.target.textContent = 'Stopping…'; return; } const b = e.target, was = b.textContent, many = P.dwg.pages?.length > 1; pdfOn = { at: (i, n) => { const q = $('#dPdf'); if (q) q.textContent = n > 1 ? `Sheet ${i} of ${n}… Stop` : 'Making the PDF… Stop'; } };
    try { const pdf = await drawingPDF(pdfOn); if (pdfOn.stop) throw new Error('stopped'); await saveFile((many ? (P.name || nm).replace(/[^\w\- ]+/g, '').trim() || nm : nm) + '.pdf', pdf, toast); setStatus('PDF saved'); }
    catch (er) { const halt = er.message === 'stopped'; if (!halt) console.error('PDF:', er); setStatus(halt ? 'Ready' : 'The PDF was not made', halt ? '' : 'bad'); toast(halt ? 'Stopped. No PDF was saved' : `The PDF was not made: ${er.message === 'cancelled' ? 'the model changed meanwhile. Press Save PDF again' : er.message}`); }
    finally { pdfOn = null; const q = $('#dPdf'); if (q) q.textContent = was; } return; }
  if (e.target.id === 'dAuto') { autoDimension(); return; } if (e.target.id === 'dPos0') { delete P.dwg.pos; commit(); renderDwg(); return; }
  if (e.target.id === 'dAddNote' || e.target.id === 'dAddSurf' || e.target.id === 'dAddWeld' || e.target.closest('[data-lead]')) { if (!projCache?.r) { toast('This needs the exact engine'); return; } const l = e.target.closest('[data-lead]')?.dataset.lead; if (l) SH.start('lead', { on: l.slice(0, 3), i: +l.slice(3) }); else SH.start('note', { surf: e.target.id === 'dAddSurf', weld: e.target.id === 'dAddWeld' }); return; }
  const D = P.dwg, tall = (SHEETS[D.sheet] || SHEETS['ANSI-B'])[1];
  if (e.target.id === 'dAddG') { D.gdt = D.gdt || []; D.gdt.push({ sym: '⌖', dia: true, tol: '0.1', mod: 'Ⓜ', dat: 'A|B|C', x: 24, y: tall - 75 - D.gdt.length * 10 }); commit(); renderDwg(); }
  if (e.target.id === 'dAddD') { D.datums = D.datums || []; const l = String.fromCharCode(65 + D.datums.length); D.datums.push({ l, x: 24 + D.datums.length * 14, y: tall - 95 }); commit(); renderDwg(); }
  const X = s => e.target.closest(s); if (e.target.id === 'dAddDim' || e.target.id === 'dAddDet') { if (!projCache?.r || !Object.keys(lastSheet.maps).length) { toast('Dimensions need the exact engine, and a front, top or right view'); return; } SH.start(e.target.id === 'dAddDim' ? 'dim' : 'det'); return; } if (X('[data-ddel]')) { D.dims.splice(+X('[data-ddel]').dataset.ddel, 1); dwgSel = -1; commit(); renderDwg(); return; } if (X('[data-dtdel]')) { D.details.splice(+X('[data-dtdel]').dataset.dtdel, 1); commit(); renderDwg(); return; }
  { const b = X('[data-g2]'), a = X('[data-gar]'); if (b) { const g = D.gdt[+b.dataset.g2]; if (g.t2) delete g.t2; else g.t2 = { dia: g.dia, tol: '', mod: '', dat: String(g.dat || '').split('|')[0] }; commit(); renderDwg(); return; } if (a) { const g = D.gdt[+a.dataset.gar]; if (!g.at?.a) { toast('Point the frame at an edge first'); return; } g.around = !g.around; commit(); renderDwg(); return; } } if (e.target.id === 'dInsp') { IN.open(); return; } if (e.target.id === 'dMeas' || e.target.id === 'dFrom') { if (!projCache?.r || !Object.keys(lastSheet.maps).length) { toast('This needs the exact engine, and a front, top or right view'); return; } SH.start(e.target.id === 'dMeas' ? 'meas' : 'from'); return; }
  const gd = e.target.closest('[data-gdel]'); if (gd) { D.gdt.splice(+gd.dataset.gdel, 1); commit(); renderDwg(); }
  if (e.target.id === 'dDxf') saveFile(nm + '.dxf', new Blob([sheetDXF(lastSheet)], { type: 'application/dxf' }), m => toast(`${m}. Lines and text at the size of the paper; shaded pictures are left out`));
  if (e.target.id === 'dSvg') saveFile(nm + '.svg', new Blob([sheetSVG(lastSheet)], { type: 'image/svg+xml' }), toast);
});

// ---------------- BOM ----------------
function bomRows(items) {
  const main = SB.asmOf(null).items, act = items ? items.filter(i => !i.sup) : leaves(main), used = main.length > 0; const rows = [];
  for (const pt of P.parts) {
    const list = used ? [...new Set(act.filter(i => i.part === pt.id).map(i => i.cfg || activeCfg(pt)))] : [activeCfg(pt)];
    if (!list.length) list.push(activeCfg(pt));
    for (const cfg of list) {
      const qty = used ? act.filter(i => i.part === pt.id && (i.cfg || activeCfg(pt)) === cfg).length : 1;
      const kk = keyOf(pt, cfg), out = [cache[ck(pt, cfg)], cache[ck(pt, cfg) + '~']].find(c => c?.key === kk)?.out || null;
      const pr = propOf(pt, cfg); rows.push({ pt, pr, cfg, label: cfgLabel(pt, cfg), qty, st: out?.stats, m: massOf(out?.stats, pr.material, P.settings.infill) });
    }
  }
  return rows;
}
// the parts list three ways: every part, only what this assembly is made of, or both with the parts of each subassembly set in under it
const BOMT = [['top', 'Top level: a subassembly is one line'], ['parts', 'Parts only'], ['indent', 'Indented: subassemblies and their parts']];
function bomList(items, type) {
  const act = items.filter(i => !i.sup), subs = act.some(i => i.sub); if (!subs || type === 'parts') return bomRows(leaves(act)).filter(r => r.qty > 0).map((r, i) => ({ ...r, no: String(i + 1), lvl: 0 }));
  const level = (its, pre, lvl) => { const R = bomRows(its).filter(r => r.qty > 0), G = new Map(); for (const i of its) if (i.sub) G.set(i.sub, [...(G.get(i.sub) || []), i]); const out = [];
    for (const [id, L] of G) { const a = SB.all().find(q => q.id === id), P1 = bomRows(leaves(L.slice(0, 1))).filter(r => r.qty > 0); R.push({ sub: id, pr: { partNo: a?.no || '', material: 'Subassembly', color: '' }, label: subName(L[0]), qty: L.length, m: P1.every(r => r.m) ? { g: P1.reduce((s, r) => s + r.m.g * r.qty, 0) } : null }); }
    R.forEach((r, i) => { const no = pre + (i + 1); out.push({ ...r, no, lvl }); if (r.sub && type === 'indent') out.push(...level(SB.asmOf(r.sub).items.filter(q => !q.sup), no + '.', lvl + 1)); }); return out; }; return level(act, '', 0);
}
async function renderBom() {
  const S = P.settings;
  $('#bomSet').innerHTML = `<h2>Bill of materials</h2>
  <div class="f"><label for="bInf">Infill %</label><input id="bInf" inputmode="decimal" value="${S.infill}"></div>
  <div class="f"><label for="bCost">Filament cost / kg</label><input id="bCost" inputmode="decimal" value="${S.costKg}"></div>
  <div class="f"><label for="bCur">Currency</label><input id="bCur" value="${esc(S.currency)}"></div>
  <button class="btn pri" id="bCsv" style="margin-top:8px">Save CSV</button>
  <p class="note">Quantities come from the assembly. For printed parts, mass, filament and cost are estimates from volume and surface; slice for exact numbers. For other materials the mass is volume × density.</p>`;
  const wrap = $('#bomWrap'); wrap.innerHTML = '<p class="note" style="padding:30px;text-align:center">Building parts…</p>';
  for (const pt of P.parts) for (const c of new Set([activeCfg(pt), ...leaves().filter(i => i.part === pt.id).map(i => i.cfg || activeCfg(pt))])) { if (mode !== 'bom') return; try { await exactly(pt, await outFor(pt, c), c); } catch (e) { } }
  if (mode !== 'bom') return;
  const rows = bomRows(); let tq = 0, tg = 0, tm = 0, tc = 0;
  const body = rows.map((r, i) => {
    const st = r.st; const sz = st ? `${L(st.bb.max[0] - st.bb.min[0])} × ${L(st.bb.max[1] - st.bb.min[1])} × ${L(st.bb.max[2] - st.bb.min[2])}` : '—';
    const g = r.m ? r.m.g * r.qty : 0, m = r.m ? r.m.m * r.qty : 0, c = r.m?.print ? g / 1000 * S.costKg : 0; tq += r.qty; tg += g; tm += m; tc += c;
    return `<tr data-p="${esc(r.pt.id)}" style="${r.qty ? '' : 'opacity:.55'}"><td class="n">${i + 1}</td><td><input data-b="partNo" value="${esc(r.pr.partNo || '')}" aria-label="Part number"></td><td><input data-b="name" value="${esc(r.pt.name)}" aria-label="Name">${cfgs(r.pt).length > 1 ? `<div class="note" style="margin:2px 0 0">${esc(r.cfg)}</div>` : ''}</td><td class="n">${r.qty}</td>
    <td><select data-b="material" aria-label="Material">${matOpts(r.pr.material)}</select></td><td><input type="color" data-b="color" value="${esc(r.pr.color)}" aria-label="Colour"></td>
    <td class="n">${sz}</td><td class="n">${st ? fx(st.volume / 1000, 2) : '—'}</td><td class="n">${r.m ? fx(r.m.g, 1) : '—'}</td><td class="n">${r.m ? fx(g, 1) : '—'}</td><td class="n">${r.m?.print ? fx(m, 2) : '—'}</td><td class="n">${r.m?.print ? fx(c, 2) : '—'}</td></tr>`;
  }).join('');
  wrap.innerHTML = `<div class="scroll"><table class="bom"><thead><tr><th>Item</th><th>Part no.</th><th>Name</th><th>Qty</th><th>Material</th><th>Colour</th><th>Size ${UL()} (X × Y × Z)</th><th>Volume cm³</th><th>Mass each g</th><th>Total g</th><th>Filament m</th><th>Cost ${esc(S.currency)}</th></tr></thead><tbody>${body}</tbody>
  <tfoot><tr><td></td><td></td><td>Total</td><td class="n">${tq}</td><td></td><td></td><td></td><td></td><td></td><td class="n">${fx(tg, 1)}</td><td class="n">${fx(tm, 2)}</td><td class="n">${fx(tc, 2)}</td></tr></tfoot></table></div>`;
}
$('#bomWrap').addEventListener('change', e => { const tr = e.target.closest('tr[data-p]'); if (!tr) return; const pt = P.parts.find(p => p.id === tr.dataset.p), k = e.target.dataset.b; if (k === 'material') setMat(pt, e.target.value); else { pt[k] = e.target.value; if (k === 'color') pt.colSet = true; } commit(); renderPartSel(); renderBom(); });
$('#bomSet').addEventListener('change', e => { const S = P.settings; if (e.target.id === 'bInf') S.infill = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)); if (e.target.id === 'bCost') S.costKg = parseFloat(e.target.value) || 0; if (e.target.id === 'bCur') S.currency = e.target.value; commit(); renderBom(); });
$('#bomSet').addEventListener('click', e => {
  if (e.target.id !== 'bCsv') return; const S = P.settings; const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Item', 'Part no.', 'Name', 'Qty', 'Material', `Size X ${UL()}`, `Size Y ${UL()}`, `Size Z ${UL()}`, 'Volume cm3', 'Mass each g (est.)', 'Total g (est.)', 'Filament m (est.)', `Cost ${S.currency} (est.)`].map(q).join(',')];
  bomRows().forEach((r, i) => { const st = r.st; const g = r.m ? r.m.g * r.qty : 0; lines.push([i + 1, r.pr.partNo, r.label, r.qty, r.pr.material, st ? L(st.bb.max[0] - st.bb.min[0], 2) : '', st ? L(st.bb.max[1] - st.bb.min[1], 2) : '', st ? L(st.bb.max[2] - st.bb.min[2], 2) : '', st ? fx(st.volume / 1000, 3) : '', r.m ? fx(r.m.g, 2) : '', r.m ? fx(g, 2) : '', r.m?.print ? fx(r.m.m * r.qty, 2) : '', r.m?.print ? fx(g / 1000 * S.costKg, 2) : ''].map(q).join(',')); });
  saveFile((P.name || 'bom').replace(/[^\w\- ]+/g, '') + ' BOM.csv', new Blob([lines.join('\r\n')], { type: 'text/csv' }), toast);
});

// ---------------- files ----------------
function saveProject() { saveFile(fileName(P.name) + '.partstudio.json', new Blob([serialize(true)], { type: 'application/json' }), toast); }
const fileName = s => (s || 'part').replace(/[^\w\- ]+/g, '').trim() || 'part';
async function partObj(pt, matrix, cfg) { const out = await outFor(pt, cfg); if (!out?.mesh) throw new Error(pt.name + ' has no solid'); const er = pt.kind !== 'mesh' && Object.keys(out.errors || {}).find(k => pt.doc.features.some(f => f.id === k && !f.off)); if (er) throw new Error(`${pt.name} was not saved, because its step “${pt.doc.features.find(f => f.id === er).name}” fails: ${out.errors[er]}. Fix it, or suppress it if the part is right without it`); return { name: pt.name, pos: out.mesh.pos, tri: out.mesh.tri, matrix: matrix ? matrix.elements : null, color: pt.color, mat: pt.material }; }
// one part for the printer: turned the way it is set to print, and standing on the plate
async function printObj(pt, quiet) {
  const o = await partObj(pt); if (!pt.down) return o; const [rx, ry] = DOWN[pt.down], R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx * Math.PI / 180, ry * Math.PI / 180, 0)), v = new THREE.Vector3(); let z = Infinity;
  for (let i = 0; i < o.pos.length; i += 3) z = Math.min(z, v.set(o.pos[i], o.pos[i + 1], o.pos[i + 2]).applyMatrix4(R).z); if (!quiet) toast(`${pt.name} is saved with its ${pt.down} side down, as set under Print with`); return { ...o, matrix: R.premultiply(new THREE.Matrix4().makeTranslation(0, 0, -z)).elements };
}
async function asmObjs() { const objs = []; for (const it of leaves()) { const pt = P.parts.find(p => p.id === it.part); if (pt) objs.push(await partObj(pt, mat4(it), it.cfg)); } if (!objs.length) throw new Error('Assembly is empty'); return objs; }
// ---- parts laid out on the printer's bed: every copy the assembly needs, turned to its printing side, grouped by material
const DOWN = { '': [0, 0], front: [90, 0], back: [-90, 0], left: [0, -90], right: [0, 90], top: [180, 0] };
async function platesOf() {
  const [BX, BY, BZ] = P.printer.dims, gapP = 5, want = [], used = leaves(), pp = P.parts.filter(p => matOf(p.material).print || p.printChk), left = pp.length ? P.parts.filter(p => !pp.includes(p) && (!used.length || used.some(i => i.part === p.id))) : []; if (left.length) toast(`Left out: ${left.map(p => p.name).join(', ')}, which ${left.length > 1 ? 'are' : 'is'} not a printing material`);
  for (const pt of pp.length ? pp : P.parts) for (const cfg of new Set(used.length ? used.filter(i => i.part === pt.id).map(i => i.cfg || activeCfg(pt)) : [activeCfg(pt)])) {
    const n = used.length ? used.filter(i => i.part === pt.id && (i.cfg || activeCfg(pt)) === cfg).length : 1, o = await partObj(pt, null, cfg), [rx, ry] = DOWN[pt.down || ''], R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx * Math.PI / 180, ry * Math.PI / 180, 0)), b = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < o.pos.length; i += 3) b.expandByPoint(v.set(o.pos[i], o.pos[i + 1], o.pos[i + 2]).applyMatrix4(R)); let s = b.getSize(new THREE.Vector3());
    if (s.y > s.x) { R.premultiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2)); b.set(new THREE.Vector3(b.min.y, -b.max.x, b.min.z), new THREE.Vector3(b.max.y, -b.min.x, b.max.z)); s = b.getSize(new THREE.Vector3()); }
    if (s.x > BX || s.y > BY || s.z > BZ) throw new Error(`${pt.name} is ${fx(s.x, 0)} × ${fx(s.y, 0)} × ${fx(s.z, 0)} mm, too big for the ${P.printer.name}`);
    for (let k = 0; k < n; k++) want.push({ o, R, b, s, name: cfgLabel(pt, cfg) + (n > 1 ? ' ' + (k + 1) : ''), mat: propOf(pt, cfg).material || 'PLA' });
  }
  const plates = [];
  for (const mat of [...new Set(want.map(w => w.mat))]) for (const w of want.filter(q => q.mat === mat).sort((a, b) => b.s.y - a.s.y || b.s.x - a.s.x)) { // rows, tallest first
    let done = false; for (const p of plates.filter(q => q.mat === mat)) { for (const r of p.rows) if (r.x + w.s.x <= BX && w.s.y <= r.h) { w.at = [r.x, r.y]; r.x += w.s.x + gapP; done = true; break; } if (!done && p.y + w.s.y <= BY) { p.rows.push({ y: p.y, h: w.s.y, x: w.s.x + gapP }); w.at = [0, p.y]; p.y += w.s.y + gapP; done = true; } if (done) { p.items.push(w); break; } }
    if (!done) { w.at = [0, 0]; plates.push({ mat, rows: [{ y: 0, h: w.s.y, x: w.s.x + gapP }], y: w.s.y + gapP, items: [w] }); }
  }
  for (const p of plates) { const W = Math.max(...p.items.map(w => w.at[0] + w.s.x)), H = Math.max(...p.items.map(w => w.at[1] + w.s.y)), ox = (BX - W) / 2, oy = (BY - H) / 2; p.objs = p.items.map(w => ({ name: w.name, pos: w.o.pos, tri: w.o.tri, matrix: new THREE.Matrix4().makeTranslation(ox + w.at[0] - w.b.min.x, oy + w.at[1] - w.b.min.y, -w.b.min.z).multiply(w.R).elements })); }
  return plates;
}
async function printPlates() {
  try { toast('Laying out plates…'); const pl = await platesOf(); if (!pl.length) throw new Error('Nothing to print'); const nm = (p, i) => `${fileName(P.name)} plate ${i + 1} ${p.mat.replace(/[^\w-]+/g, ' ').trim()}.3mf`;
    if (pl.length === 1) saveFile(nm(pl[0], 0), threeMF(pl[0].objs), toast); else { const f = []; for (const [i, p] of pl.entries()) f.push({ name: nm(p, i), data: new Uint8Array(await threeMF(p.objs).arrayBuffer()) }); saveFile(fileName(P.name) + ' print plates.zip', zip(f), toast); }
    toast(`${pl.length} plate${pl.length > 1 ? 's' : ''} for the ${P.printer.name}`);
  } catch (er) { toast(er.message); }
}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
async function faceDXF(q) {
  try { const r = await K.call({ kind: 'faceFlat', doc: part().doc, meshes: meshesFor(part().doc), q }), L = r.flat.loops, X = L.flatMap(e => e.t === 'circle' ? [[e.c[0] - e.d / 2, e.c[1] - e.d / 2]] : polyFlat(e.pts)), x0 = Math.min(...X.map(p => p[0])), y0 = Math.min(...X.map(p => p[1])), mv = L.map(e => e.t === 'circle' ? { ...e, c: [e.c[0] - x0, e.c[1] - y0] } : { ...e, pts: e.pts.map(p => [p[0] - x0, p[1] - y0, ...p.slice(2)]) }); saveFile(fileName(part().name) + ' face.dxf', new Blob([dxf([{ name: 'CUT', loops: mv }], DU())], { type: 'application/dxf' }), toast); toast(`DXF saved in ${UNITS[DU()].toLowerCase()}: ${L.length} outline${L.length > 1 ? 's' : ''}`); tapbar(null); } catch (er) { toast(er.message); }
}
async function stepText(asm, pt = part()) {
  if ((asm ? leaves().map(i => P.parts.find(p => p.id === i.part)) : [pt]).some(p => p?.kind === 'mesh')) throw new Error('Imported meshes have no exact surfaces, so they cannot go into a STEP file');
  let items; if (!asm) items = [{ doc: pt.doc, meshes: meshesFor(pt.doc), name: pt.name, color: rgb(pt.color) }];
  else { const g = new Map(); for (const it of leaves()) { const pt = P.parts.find(p => p.id === it.part); if (!pt) continue; const k = ck(pt, it.cfg); if (!g.has(k)) g.set(k, { doc: docFor(pt, it.cfg), meshes: meshesFor(pt.doc), name: cfgLabel(pt, it.cfg), color: rgb(pt.color), places: [] }); g.get(k).places.push([it.x, it.y, it.z, it.rx, it.ry, it.rz].map(Number)); } items = [...g.values()]; if (!items.length) throw new Error('Assembly is empty'); }
  return (await K.call({ kind: 'exportStep', items, name: asm ? P.name : pt.name })).text;
}
async function saveStep(asm) { try { toast('Writing STEP…'); const t = await stepText(asm); saveFile(fileName(asm ? P.name : part().name) + '.step', new Blob([t], { type: 'model/step' }), toast); toast('STEP file saved'); } catch (er) { toast(er.message); } }
let libPut = null; // the piece that waits for a face
const LB = shelf({ modal, body: () => modalEl?.classList.contains('show') ? modalEl.querySelector('.bd') : null, esc, toast, DB, uid, DEFS, doc, feats: () => doc().features, shared: () => P.settings.fits, meshGeo: geoFromMesh, num: t => { try { return +evalExpr(String(t), scopeNow()); } catch (e) { return NaN; } }, save: (n, b) => saveFile(n, b, toast), build: async (d, opts) => (await K.call({ kind: 'build', doc: d, opts: { ...opts, meshes: meshesFor(d) } })).out,
  spot: async (d, q) => { if (Array.isArray(q)) return q; const r = (await K.call({ kind: 'mateRefs', doc: d, meshes: meshesFor(d), ref: q, show: true })).refs, u = unitK(d.units), L = r?.edge?.line, m = L?.length >= 6 ? 6 * Math.floor(L.length / 12) : 0; return L?.length >= 6 ? [0, 1, 2].map(i => (L[m + i] + L[m + 3 + i]) / 2 / u) : r?.face?.at ? Array.from(r.face.at, v => v / u) : null; },
  place: (piece, sizes) => { if (mode !== 'part') setMode('part'); if (meshOnly()) return; libPut = { piece, sizes }; askPlane('lib', piece.name); } });
const PB = printbox({ modal, esc, toast, L: v => L(v, 1), UL, stl, threeMF, zip, file: fileName, name: () => P.name, body: () => modalEl?.classList.contains('show') ? modalEl.querySelector('.bd') : null, busy: t => setStatus(t || 'Ready', t ? 'busy' : ''), part, plate: () => P.printer.dims, printer: () => P.printer.name, build: pt => outFor(pt), warn: (pt, out) => { const er = pt.kind !== 'mesh' && Object.keys(out.errors || {}).find(k => pt.doc.features.some(f => f.id === k && !f.off)); return er ? `The step “${pt.doc.features.find(f => f.id === er).name}” fails: ${out.errors[er]}. Fix it, or suppress it if the part is right without it` : ''; },
  parts: () => { const U = leaves(SB.asmOf(null).items), n = pt => U.filter(i => i.part === pt.id).length; return P.parts.filter(pt => (pt.kind === 'mesh' || pt.doc.features.length) && (!U.length || n(pt)) && !pt.lib).map(pt => ({ pt, n: U.length ? n(pt) : 1 })); }, quality: (L, v) => { for (const pt of L) if (pt.doc) { if (v === 'normal') delete pt.doc.quality; else pt.doc.quality = v; } commit(); if (mode === 'part') buildActive(); }, down: (pt, k) => { if (k) pt.down = k; else delete pt.down; commit(); if (mode === 'part') { renderCheck(); if (V?.overhang) renderPartView(); } }, obj: (pt, q) => printObj(pt, q), plates: () => printPlates(), save: (n, b) => saveFile(n, b, toast) });
$('#bExport').onclick = e => menu(e.currentTarget, [
  ['Save for printing…', () => PB.open('part')],
  ['Full check…', () => FC.open()],
  null,
  [`${part().name} → STEP (exact, for CAD and machine shops)`, () => saveStep(false)],
  [`${part().name} → STL`, async () => { try { saveFile(fileName(part().name) + '.stl', new Blob([stl([await printObj(part())])]), toast); } catch (er) { toast(er.message); } }],
  [`${part().name} → 3MF`, async () => { try { saveFile(fileName(part().name) + '.3mf', threeMF([await printObj(part())]), toast); } catch (er) { toast(er.message); } }],
  [`${part().name} → OBJ`, async () => { try { saveFile(fileName(part().name) + '.obj', new Blob([obj([await partObj(part())])], { type: 'model/obj' }), toast); } catch (er) { toast(er.message); } }],
  ['Flat face → DXF (laser, waterjet, router)', () => { if (mode !== 'part') setMode('part'); askPlane('dxf', 'DXF'); }],
  null,
  ['Assembly → STEP (parts with names and colours)', () => saveStep(true)],
  ['Print plates → 3MF (parts laid flat, one plate per material)', printPlates],
  ['Assembly → 3MF (one object per part)', async () => { try { saveFile(fileName(P.name) + '.3mf', threeMF(await asmObjs()), toast); } catch (er) { toast(er.message); } }],
  ['Assembly → OBJ (one group per part)', async () => { try { saveFile(fileName(P.name) + '.obj', new Blob([obj(await asmObjs())], { type: 'model/obj' }), toast); } catch (er) { toast(er.message); } }],
  ['Assembly → STL (merged)', async () => { try { saveFile(fileName(P.name) + '.stl', new Blob([stl(await asmObjs())]), toast); } catch (er) { toast(er.message); } }],
  null,
  ['Record a video of the 3D window…', () => FM.open()]
]);
$('#bFile').onclick = e => menu(e.currentTarget, [
  ['Library of reusable pieces…', () => { if (mode !== 'part') setMode('part'); LB.open(); }],
  ['Templates…', showTemplates],
  ['Open project…', () => $('#fOpen').click()],
  ['Insert a project as a subassembly…', () => $('#fBring').click()],
  ['Save project', saveProject],
  ['Earlier versions…', () => versions()],
  ...(window.__simple && !matchMedia('(max-width:860px)').matches ? [['Full PC layout', () => simple(false)]] : []),
  null,
  ['Copy instructions for an AI', () => aiCopy()],
  ['Paste from an AI…', () => aiPaste()],
  null,
  ['Import STEP / IGES…', () => $('#fStep').click()],
  ['Import STL into this part…', () => $('#fStl').click()],
  ['Import DXF as sketch…', () => $('#fDxf').click()],
  null,
  ['This part: name, number, material…', () => partCard()],
  ['Parts in this project…', () => partsCard()],
  ['New empty project', () => newProject()],
  null,
  ['Example: hydraulic cylinder…', showCylinder],
  ['Example: gear reducer', () => { const prev = last; loadProject(reducerProject()); undoS = [prev]; updUndo(); afterLoad('asm'); toast('Gear reducer opened. Example proportions, not a design'); }],
  ['Example: mini bench vise', () => { const prev = last; loadProject(viseProject()); undoS = [prev]; updUndo(); afterLoad('asm'); toast('Print the two test pieces first. Undo brings your project back'); }],
  ['Open sample assembly', () => { snapUndo(); loadProject(sampleProject()); afterLoad('asm'); }],
  null,
  ['Part Studio, version ' + VERSION, () => toast(`Version ${VERSION}. If a newer one is out, it comes in the next time you open the page`)]
]);
// ---------------- projects written by an AI ----------------
async function copyText(t, done) { try { await navigator.clipboard.writeText(t); toast(done); } catch (e) { modal('Copy this', `<textarea class="aibox" readonly>${esc(t)}</textarea><p class="note">Select it all and copy it.</p>`); const b = modalEl.querySelector('textarea'); b.focus(); b.select(); } }
async function aiCopy() { const m = await import('./ai.js'); copyText(m.aiGuide(DU()), 'Copied. Paste it into the AI, then describe what you want to make'); }
function aiPaste() {
  modal('Paste from an AI', `<p class="note" style="margin-top:0">Paste the whole answer here. Your project now open is replaced; Undo brings it back.</p><textarea class="aibox" id="aiTxt" placeholder='{"v":2,"name":…' aria-label="The project, as text" spellcheck="false" autocapitalize="off" autocorrect="off"></textarea><div class="errbox" id="aiErr" hidden></div><div class="acts" style="margin-top:10px">${navigator.clipboard?.readText ? '<button class="btn" id="aiClip">Paste</button>' : ''}<button class="btn pri" id="aiGo">Open it</button><button class="btn" id="aiHow">Copy instructions for an AI</button></div>`, async (e, close) => {
    const bad = t => { const b = $('#aiErr'); b.hidden = false; b.textContent = t; }; if (e.target.id === 'aiHow') { aiCopy(); return; }
    if (e.target.id === 'aiClip') { try { $('#aiTxt').value = await navigator.clipboard.readText(); } catch (x) { bad('This browser did not allow it. Press and hold in the box, then Paste.'); } return; }
    if (e.target.id !== 'aiGo') return; let r; try { r = (await import('./ai.js')).readAI($('#aiTxt').value); } catch (x) { bad(x.message); return; }
    close(); const prev = last; loadProject(r.project); undoS = [prev]; updUndo(); afterLoad(P.asm.items.length > 1 ? 'asm' : 'part'); aiCheck(r.say);
  });
}
// build every part once and say plainly what failed, in words that can go straight back to the AI
async function aiCheck(say = []) {
  const L = [...say]; let steps = 0; for (const pt of P.parts) { if (pt.kind === 'mesh') continue; const n = Object.fromEntries(pt.doc.features.map((f, i) => [f.id, `${pt.name}, step ${i + 1} (${f.name})`])); steps += pt.doc.features.length; try { const r = (await K.call({ kind: 'build', doc: pt.doc, opts: { meshes: meshesFor(pt.doc) } })).out; for (const [k, v] of Object.entries(r.varErrors || {})) L.push(`${pt.name}, variable ${k}: ${v}`); for (const [k, v] of Object.entries(r.errors || {})) L.push(`${n[k] || pt.name}: ${v}`); for (const [k, v] of Object.entries(r.warns || {})) L.push(`${n[k] || pt.name}: ${v}`); if (r.stats?.parts > 1) L.push(`${pt.name}: this comes out as ${r.stats.parts} separate pieces`); } catch (e) { L.push(`${pt.name}: ${e.message}`); } }
  const many = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`; modal(L.length ? 'Opened, with something to fix' : 'Opened', `<p class="note" style="margin-top:0">${many(P.parts.length, 'part')}, ${many(steps, 'step')}. ${L.length ? '' : 'Every step was built.'}</p>${L.length ? `<ul class="ailist">${L.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<p class="note">A file can be built without a fault and still not fit where it goes. Before you make it, check which faces have to sit flat, how it goes together, and the sizes against what you measured.</p><div class="acts"><button class="btn pri" id="aiOk">OK</button>${L.length ? '<button class="btn" id="aiBack">Copy this list for the AI</button>' : ''}</div>`, (e, close) => { if (e.target.id === 'aiOk') close(); if (e.target.id === 'aiBack') { copyText(`Part Studio opened the project “${P.name}” but reported this:\n- ${L.join('\n- ')}\nPlease correct it and send the whole file again.`, 'Copied. Paste it to the AI'); close(); } });
}
function snapUndo() { const s = last; return s; }
function afterLoad(m) { applyPats(); $('#docName').value = P.name; $('#stUnit').textContent = sysNow() === 'Own' ? UL() : `${sysNow()} · ${UL()}`; setSpace(); renderPartSel(); if (narrow() && P.parts.some(p => p.kind === 'mesh' || p.doc.features.length)) sheet = 'shut'; needFit = true; activeOut = null; save(); setMode(m); }
function showCylinder() {
  const F = [['bore', 'Bore', 40], ['rod', 'Rod diameter', 22], ['stroke', 'Stroke', 100], ['wall', 'Tube wall', 5]];
  modal('Hydraulic cylinder', `<p class="note" style="margin-top:0">Makes a tie-rod cylinder: 9 parts, 19 components, mated, with a sliding rod. Change the sizes later under Variables → Shared by all parts. Example proportions only: no strength, pressure or seal checks.</p>${F.map(([k, l, v]) => `<div class="f"><label for="cy_${k}">${l} (mm)</label><input id="cy_${k}" inputmode="decimal" value="${v}"></div>`).join('')}<div class="errbox" id="cyE" style="display:none"></div><button class="btn pri" data-cyl style="height:44px;margin-top:8px">Build it</button><p class="note">Replaces this project. Undo brings the old one back.</p>`, (e, close) => {
    if (!e.target.closest('[data-cyl]')) return; const o = Object.fromEntries(F.map(([k]) => [k, parseFloat($('#cy_' + k).value)])), er = !Object.values(o).every(v => v > 0) ? 'Every size must be above 0' : o.rod < 16 ? 'Rod diameter must be at least 16 for these proportions' : o.rod > o.bore - 14 ? 'The rod must be at least 14 mm smaller than the bore' : o.stroke < 10 || o.stroke > 1500 ? 'Stroke must be 10 to 1500' : o.wall < 2 ? 'Tube wall must be at least 2' : ''; if (er) { $('#cyE').textContent = er; $('#cyE').style.display = 'block'; return; }
    close(); const prev = last; loadProject(cylinderProject(o)); undoS = [prev]; updUndo(); afterLoad('asm');
  });
}
function showTemplates() {
  modal('Templates', `<div class="tpl">${TEMPLATES.map(t => `<button data-tpl="${t.id}"><b>${esc(t.name)}</b><span>${esc(t.desc)}</span></button>`).join('')}</div><p class="note">Part templates are added to this project as a new part. The sample assembly replaces the project (your current one stays in Undo).</p>`, (e, close) => {
    const b = e.target.closest('[data-tpl]'); if (!b) return; close(); const t = TEMPLATES.find(x => x.id === b.dataset.tpl);
    if (t.project) { const prev = last; loadProject(sampleProject()); undoS = [prev]; updUndo(); afterLoad('asm'); return; }
    const p = t.make(); P.parts.push(p); setActive(p.id); setMode('part'); renderPartSel();
  });
}
// Phones grey out files whose type they do not know, STEP and DXF among them, so there every file can be picked. What it is, is read from the file itself
if (navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches) for (const id of ['fOpen', 'fBring', 'fStl', 'fStep', 'fDxf']) $('#' + id).removeAttribute('accept');
async function kindOfFile(f) {
  const h = new Uint8Array(await f.slice(0, 1024).arrayBuffer()), t = new TextDecoder('latin1').decode(h).replace(/^\u00ef\u00bb\u00bf/, '').trimStart(), n = f.name.toLowerCase(); if (/^ISO-10303-21/i.test(t)) return 'step'; if (t[0] === '{') return 'json'; if (/\.(igs|iges)$/.test(n) || /^.{72}S\s*1\s*$/m.test(t)) return 'iges'; if (/\.dxf$/.test(n) || /^(999[\s\S]*?)?0\s*[\r\n]+\s*SECTION/.test(t)) return 'dxf'; if (/\.stl$/.test(n) || /^solid\s/.test(t) || (f.size > 84 && f.size === 84 + 50 * new DataView(h.buffer).getUint32(80, true))) return 'stl'; if (/\.(step|stp)$/.test(n)) return 'step'; if (/\.(json|partstudio)$/.test(n)) return 'json'; return null;
}
// one way in for every file, whichever menu entry or drop it came from
async function takeFile(f, want) {
  if (!f) return; let k; try { k = await kindOfFile(f); } catch (er) { toast('The phone could not hand over that file. If it is in iCloud, open it once in Files so it downloads, then try again'); return; }
  if (!k) { toast(/\.(sldprt|sldasm|ipt|iam|prt|x_t|x_b|catpart|3dm|f3d)$/i.test(f.name) ? 'That format belongs to another CAD program. Save it there as STEP, then import that' : 'This file is not a project, STEP, IGES, STL or DXF'); return; }
  if (k === 'json') { if (want === 'bring') { try { await bringIn(JSON.parse(await f.text())); } catch (er) { toast(er.message); } } else await openFile(f); return; } if (k === 'dxf') await dxfFile(f); else if (k === 'stl') await stlFile(f); else await stepFile(f, k);
}
for (const [id, w] of [['fOpen', 'open'], ['fBring', 'bring'], ['fStl', 'stl'], ['fStep', 'step'], ['fDxf', 'dxf']]) $('#' + id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; takeFile(f, w); };
if (V) { const h = V.host.parentElement; h.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file')) e.preventDefault(); }); h.addEventListener('drop', e => { const f = e.dataTransfer?.files?.[0]; if (f) { e.preventDefault(); takeFile(f); } }); }
async function openFile(f) { try { const prev = last; loadProject(await f.text()); undoS = [prev]; updUndo(); afterLoad(P.asm.items.length ? 'asm' : 'part'); toast('Opened ' + f.name); } catch (er) { toast(er.message); } }
async function stlFile(f) {
  if (meshOnly()) return;
  try { const soup = readSTL(await f.arrayBuffer()); const nf = addFeature('stl'); nf.name = f.name.replace(/\.stl$/i, ''); blobs[nf.id] = soup; commit(); renderTree(); buildActive(); toast(`Imported ${(soup.length / 9).toLocaleString()} triangles`); } catch (er) { toast(er.message); }}
async function dxfFile(f) {
  if (meshOnly()) return;
  try {
    const r = readDXF(await f.text()), n = r.loops.length + r.rounds.length; if (!n) { toast('No closed outlines found in this DXF'); return; } const u = UF(), q = v => +(v / u).toFixed(u > 1 ? 6 : 5);
    const ents = [...r.loops.map(l => ({ t: 'poly', pts: l.map(p => [q(p[0]), q(p[1]), 0, ...(p[2] ? [+p[2].toFixed(9)] : [])]) })), ...r.rounds.map(o => ({ t: 'circle', c: o.c.map(q), d: q(o.d) }))];
    addFeature('extrude', { p: { h: u > 1 ? '0.2' : '5' }, sk: { shape: 'sketch', ents } });
    toast(`${n} outline${n > 1 ? 's' : ''} imported${r.open ? `; ${r.open} open one${r.open > 1 ? 's were' : ' was'} left out` : ''}${r.skipped ? '; blocks were left out, so explode them in the drawing first' : ''}. Edit the sketch to change it.`);
  } catch (er) { toast('Could not read DXF: ' + er.message); }}
// a file can join this project or start a new one. An empty project is simply filled
const worked = () => P.asm.items.length || (P.subs || []).length || P.parts.some(p => p.kind === 'mesh' || p.doc.features.length);
function whereTo(name, what) {
  if (!worked()) return Promise.resolve('add');
  return new Promise(done => { modal('Where should it go?', `<p style="margin-top:0"><b>${esc(name)}</b><br><span class="note">${esc(what)}. This project already has ${P.parts.length} part${P.parts.length > 1 ? 's' : ''}.</span></p><div class="stackb"><button class="btn pri" data-w="new">Start a new project with it</button><button class="btn" data-w="add">Add it to this project</button></div><p class="note">Undo brings this project back.</p>`, (e, close) => { const b = e.target.closest('[data-w]'); if (b) { close(); done(b.dataset.w); done = () => { }; } }); const m = modalEl, o = new MutationObserver(() => { if (!m.classList.contains('show')) { o.disconnect(); setTimeout(() => done(null), 0); } }); o.observe(m, { attributes: true, attributeFilter: ['class'] }); });
}
const usedIn = id => SB.every().filter(i => i.part === id).length;
function dropEmptyParts() { P.parts = P.parts.filter(p => p.kind === 'mesh' || p.doc.features.length || p.doc.vars.length || usedIn(p.id)); }
// every part of the project in one list, to open, tick and remove
function partsCard() {
  let tick = new Set(); const draw = () => { const n = tick.size, L = P.parts.map(p => { const u = usedIn(p.id); return `<div class="prow"><label><input type="checkbox" data-pt="${esc(p.id)}" ${tick.has(p.id) ? 'checked' : ''}><i style="background:${esc(p.color || '#8fa3b8')}"></i><span><b>${esc(p.name)}</b><em>${u ? `${u} in the assembly` : p.kind !== 'mesh' && !p.doc.features.length ? 'Empty' : 'Not in the assembly'}</em></span></label><button class="btn" data-po="${esc(p.id)}">Open</button></div>`; }).join(''); modalEl.querySelector('.bd').innerHTML = `<div class="acts" style="margin:0 0 8px"><button class="btn" data-pa="all">Tick all</button><button class="btn" data-pa="free">Tick the unused</button><button class="btn" data-pa="none" ${n ? '' : 'disabled'}>Untick</button></div><div class="plist">${L}</div><div class="stackb" style="margin-top:10px"><button class="btn" style="color:var(--cut)" data-pa="del" ${n ? '' : 'disabled'}>${n ? `Remove ${n} part${n > 1 ? 's' : ''}` : 'Remove the ticked parts'}</button><button class="btn" data-pa="new">Start an empty project</button></div><p class="note">A removed part also leaves the assembly, with its mates. Undo brings it back.</p>`; };
  modal('Parts in this project', '', (e, close) => {
    const c = e.target.closest('[data-pt]'); if (c) { c.checked ? tick.add(c.dataset.pt) : tick.delete(c.dataset.pt); draw(); return; } const o = e.target.closest('[data-po]'); if (o) { close(); setActive(o.dataset.po); setMode('part'); return; }
    const a = e.target.closest('[data-pa]')?.dataset.pa; if (!a) return; if (a === 'all') tick = new Set(P.parts.map(p => p.id)); if (a === 'none') tick.clear(); if (a === 'free') tick = new Set(P.parts.filter(p => !usedIn(p.id)).map(p => p.id)); if (a === 'new') { close(); newProject(); return; } if (a === 'del') { const n = tick.size; close(); removeParts(tick); toast(`${n} part${n > 1 ? 's' : ''} removed. Undo brings ${n > 1 ? 'them' : 'it'} back`); return; } draw();
  }); draw();
}
function removeParts(S) {
  for (const a of [P.asm, P.root, ...(P.subs || []).map(q => q.asm)]) { if (!a?.items) continue; const gone = new Set(a.items.filter(i => S.has(i.part)).map(i => i.id)); if (!gone.size) continue; a.items = a.items.filter(i => !gone.has(i.id)); a.mates = (a.mates || []).filter(m => !itemsOf(m).some(i => gone.has(i))); a.pats = (a.pats || []).filter(p => !gone.has(p.src)); for (const x of a.ex || []) x.ids = x.ids.filter(q => !gone.has(q)); }
  // a subassembly with nothing left in it goes too
  for (let again = true; again;) { again = false; const none = new Set((P.subs || []).filter(q => q.id !== P.open && !q.asm?.items?.length).map(q => q.id)); for (const a of [P.asm, P.root, ...(P.subs || []).map(q => q.asm)]) { const gone = new Set((a?.items || []).filter(i => none.has(i.sub)).map(i => i.id)); if (gone.size) { again = true; a.items = a.items.filter(i => !gone.has(i.id)); a.mates = (a.mates || []).filter(m => !itemsOf(m).some(i => gone.has(i))); } } } SB.tidy();
  P.parts = P.parts.filter(p => !S.has(p.id)); if (!P.parts.length) P.parts.push(blankProject().parts[0]); if (!P.parts.some(p => p.id === P.active)) P.active = P.parts[0].id; asmSel = null; sel = null; activeOut = null; needFit = true; commit(); renderPartSel(); setMode(mode); if (mode === 'part') buildActive();
}
function newProject() { const prev = last; loadProject(blankProject()); undoS = [prev]; updUndo(); afterLoad('part'); toast('Started a new project. Undo brings the old one back'); }
async function stepFile(f, fmt) {
  setStatus('Reading ' + f.name + '…', 'busy'); toast('Reading ' + f.name + ' — large files take a while');
  if (fmt === 'step') {
    try {
      const r = await K.call({ kind: 'importStep', buffer: await f.arrayBuffer() });
      if (!r.unavailable) {
        const base = f.name.replace(/\.(step|stp)$/i, ''), copies = r.root.kids.length > 1 || r.root.kids.some(q => q.a != null), hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
        const go = await whereTo(f.name, `${r.parts.length} different part${r.parts.length > 1 ? 's' : ''}`); if (!go) { setStatus('Nothing imported'); return; } const undo = last; if (go === 'new') { loadProject(blankProject()); P.name = base; } dropEmptyParts(); if (!P.parts.length && /^(untitled.*)?$/i.test(P.name.trim())) { P.name = base; $('#docName').value = base; }
        const seen = {}, ids = r.parts.map((q, i) => { let name = q.name || (r.parts.length > 1 ? `${base} ${i + 1}` : base); if (seen[name]) name += ' ' + ++seen[name]; else seen[name] = 1; const ft = feat('step', 'Imported solid', 'add'); blobs[ft.id] = new Uint8Array(q.bytes); const p = newPart(name, partDoc([], [ft], 'mm'), { color: q.color ? hex([...q.color]) : '#9aa8b8' }); P.parts.push(p); return p.id; }), sid = r.subs.map(() => uid());
        const items = k => k.map((q, i) => { const a = anglesOf([0, 1, 2, 4, 5, 6, 8, 9, 10].map(n => q.M[n])), v = x => +(+x).toFixed(7); return { id: uid(), ...(q.a != null ? { sub: sid[q.a] } : { part: ids[q.p] }), x: v(q.M[3]), y: v(q.M[7]), z: v(q.M[11]), rx: v(a[0]), ry: v(a[1]), rz: v(a[2]), ...(i ? {} : { fixed: true }) }; });
        r.subs.forEach((q, i) => { if (q.kids.length) (P.subs ||= []).push({ id: sid[i], name: q.name || `${base} group ${i + 1}`, asm: { items: items(q.kids), mates: [] } }); }); const n = SB.leaves(items(r.root.kids)).length;
        if (copies) { if (go === 'new' || !P.asm.items.length) P.asm.items.push(...items(r.root.kids)); else { const q = { id: uid(), name: r.root.name || base, asm: { items: items(r.root.kids), mates: [] } }; (P.subs ||= []).push(q); P.asm.items.push({ id: uid(), sub: q.id, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }); } } SB.tidy();
        if (!P.parts.some(p => p.id === P.active)) P.active = ids[0]; commit(); if (go === 'new') { undoS = [undo]; updUndo(); $('#docName').value = P.name; } renderPartSel(); toast(copies ? `${n} component${n > 1 ? 's' : ''} from ${r.parts.length} different part${r.parts.length > 1 ? 's' : ''}, in place. Undo takes them out again` : `Imported ${base}. Undo takes it out again`); if (copies) { needFit = true; setMode('asm'); } else { setActive(ids[0]); setMode('part'); } return;
      }
    } catch (er) { toast(er.message); setStatus(er.message, 'bad'); return; }
  }
  const w = window.__PS_STEP ? new Worker(URL.createObjectURL(new Blob([window.__PS_STEP], { type: 'text/javascript' }))) : new Worker(new URL('./step-worker.js', import.meta.url)); const buf = await f.arrayBuffer();
  w.onmessage = ev => {
    w.terminate(); const d = ev.data; if (d.error) { toast(d.error); setStatus(d.error, 'bad'); return; }
    if (!d.parts.length) { toast('No solids in this file'); return; }
    const base = f.name.replace(/\.(step|stp|iges|igs)$/i, ''); const ids = [];
    d.parts.forEach((pp, i) => { const id = uid(); blobs[id] = pp.soup; const col = pp.color ? '#' + pp.color.map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('') : '#9aa8b8'; P.parts.push({ id, name: pp.name || (d.parts.length > 1 ? `${base} ${i + 1}` : base), kind: 'mesh', partNo: '', material: 'PLA', color: col, doc: null }); ids.push(id); });
    if (d.parts.length > 1) for (const id of ids) P.asm.items.push({ id: uid(), part: id, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    commit(); renderPartSel(); toast(`Imported ${d.parts.length} bod${d.parts.length > 1 ? 'ies' : 'y'} from ${f.name}`);
    if (d.parts.length > 1) { needFit = true; setMode('asm'); } else setActive(ids[0]);
  };
  w.onerror = er => { w.terminate(); toast('STEP reader failed: ' + (er.message || 'unknown error')); };
  w.postMessage({ format: fmt, buffer: buf }, [buf]);}
function makeEditable() {
  const pt = part(); if (pt.kind !== 'mesh') return; const f = feat('stl', pt.name + ' body', 'add'); blobs[f.id] = blobs[pt.id];
  pt.kind = 'feature'; pt.doc = partDoc([], [f], 'mm'); commit(); sel = f.id; renderTree(); renderProps(); buildActive();
}

// ---------------- global ----------------
$('#docName').oninput = e => { P.name = e.target.value; const r = $('#compList .root .nm'); if (r && !P.asm.open && !P.open) r.textContent = P.name; }; $('#docName').onchange = commit;
$('#stStop').onclick = stopBuild; $('#bUndo').onclick = undo; $('#bRedo').onclick = redo;
window.addEventListener('keydown', e => {
  if (e.target !== document.activeElement && e.target.matches?.('input,textarea,select')) return; // a box that took this key itself and closed
  if ($('#mSketch').classList.contains('show')) return; const inField = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
  if (inField && e.key === 'Enter' && document.activeElement.closest('#props') && document.activeElement.type !== 'checkbox') { document.activeElement.blur(); e.preventDefault(); return; }
  if (D?.S.on && (!inField || ((e.ctrlKey || e.metaKey) && 'ksob'.includes(e.key.toLowerCase()))) && D.key(e)) { e.preventDefault(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inField) { e.preventDefault(); if (!e.shiftKey && MS.on && MS.back()) return; e.shiftKey ? redo() : undo(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inField) { e.preventDefault(); redo(); }
  if ((e.key === 'Delete') && !inField && mode === 'part' && sel) delFeature(sel);
  if (e.key === 'Delete' && !inField && mode === 'asm' && asmSel) { const it = P.asm.items.find(i => i.id === asmSel), n = it && itemName(it); $('#iDel')?.click(); if (n) toast(`Removed ${n}. Undo brings it back`); return; }
  if (e.key === 'Enter' && ses && !e.ctrlKey && e.target.closest?.('#props [data-ik], #props .ig')) { e.preventDefault(); okEdit(); return; }
  if (MU.on && !e.target.matches?.('input,select')) { if (e.key === 'Escape') { if (!MU.stepBack()) MU.stop(); return; } if (e.key === 'Enter') { if (MU.ok()) e.preventDefault(); return; } }
  if (e.key === 'Escape' && !$('#stStop').hidden) { stopBuild(); return; }
  if (e.key === 'Escape') { if (SEC?.stopPick()) return; if ($('#menu') || $('.dimed') || $('#ctx')) { closeMenu(); closeDim(); D?.closeCtx(); return; } if (want) { endWant(); tapbar(null); return; } if (MS.on && !modalEl?.classList.contains('show')) { MS.stop(); return; } if (ST.on && !modalEl?.classList.contains('show')) { ST.stop(); return; } if (V?.moveMode && mode === 'asm') { $('#tMove').click(); return; } if (modalEl?.classList.contains('show')) { modalEl.classList.remove('show'); return; } if (!pickFor && !MU.on && ses && document.body.classList.contains('propopen') && mode === 'part' && !D?.S.two) { cancelEdit(); return; } tapbar(null); if (pickFor) { endPick(); return; } modalEl?.classList.remove('show');  }
});
function renderAll() { $('#docName').value = P.name; $('#stUnit').textContent = sysNow() === 'Own' ? UL() : `${sysNow()} · ${UL()}`; renderPartSel(); setMode(mode); }

// ---------------- the PC screen ----------------
const usesF = (f, id) => JSON.stringify([f.p.ref, f.p.refs, f.p.on?.plane, f.p.base]).includes(id);
function moveF(i, j) { const fs = doc().features; if (j < 0 || j >= fs.length || i === j) return; const f = fs[i], over = fs.slice(Math.min(i, j), Math.max(i, j) + 1).filter(x => x !== f), dep = over.find(x => j < i ? usesF(f, x.id) : usesF(x, f.id)); if (dep) { toast(j < i ? `${f.name} needs ${dep.name}, so it stays after it` : `${dep.name} needs ${f.name}, so it stays after it`); renderTree(); return; } fs.splice(j, 0, fs.splice(i, 1)[0]); commit(); renderTree(); buildActive(); }
function select(id) { sel = id; renderTree(); renderProps(); tapbar(null); scheduleBuild(0); }
function editColour() {
  const pt = part(), was = pt.color, C = ['#8f98a3', '#b4bbc3', '#c5cad1', '#646a71', '#2c2f33', '#d9dde2', '#b88752', '#c4453a', '#3f7fd0', '#2f9e6b', '#7a5cc4', '#d9739a']; modal('Appearance: ' + pt.name, `<div class="sws">${C.map(c => `<button data-sw="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div><div class="f"><label for="apC">Any colour</label><input type="color" id="apC" value="${esc(was)}" style="padding:3px"></div><button class="btn" data-sw="mat">Use the material’s own colour</button>${clearRow('apT', pt.clear, 'Transparency')}`, e => { const c = e.target.closest('[data-sw]')?.dataset.sw; if (!c) return; if (c === 'mat') { pt.colSet = false; pt.color = LOOKS[matOf(pt.material).g]?.[0] || '#8fb3d9'; } else { pt.color = c; pt.colSet = true; } $('#apC').value = pt.color; commit(); renderPartView(); renderCheck(); }); $('#apC').oninput = e => { pt.color = e.target.value; pt.colSet = true; renderPartView(); }; $('#apC').onchange = () => { commit(); renderCheck(); }; $('#apT').oninput = e => setClear(pt, e.target); $('#apT').onchange = () => { commit(); renderCheck(); };
}
$('#ver').textContent = VERSION; let simple; D = desk({ fullCheck: () => FC.open(), putTogether: () => { showTab('inst'); FC.apart($('#aRes')); setTimeout(() => $('#aRes').scrollIntoView({ block: 'nearest' }), 50); }, library: () => LB.open(), wallThick: () => wallThick(), printBox: () => PB.open('part'), DU, renamePart, split: () => SPL.open(), film: () => FM.open(), flat: () => FLT.open(), get SH() { return SH; }, sheetTool: k => { if (!projCache?.r || !lastSheet || !Object.keys(lastSheet.maps).length) { toast('This needs the exact engine, and a front, top or right view'); return; } SH.start(k); }, dimDel: () => { if (dwgSel < 0 || !P.dwg.dims[dwgSel]) return false; P.dwg.dims.splice(dwgSel, 1); dwgSel = -1; commit(); renderDwg(); return true; }, styleItems, showItems, only, onlyBar, picking: () => MS.on || MU.on, topId: id => SB.topId(id), sketching: () => $('#mSketch').classList.contains('show'), partCard: () => partCard(), oppHand: () => oppHand(part()), delPart: () => delPart(part()), smartDim: () => smartDim(), MATES, itemName: it => itemName(it), subs: () => SB.all(), subOf: it => SB.asmOf(it.sub), openSub: id => openSub(id), newSub: () => newSub(), dofs, freeText: id => MU.freeText(id), editMate: i => MU.edit(P.asm.mates[i]), mateSup, mateDel, simple: () => simple(true), stress: () => ST.start(), $, $$, esc, icon, V, menu, modal, toast, DEFS, get P() { return P; }, get mode() { return mode; }, get sel() { return sel; }, get asmSel() { return asmSel; }, get activeOut() { return activeOut; }, get rollback() { return rollback; }, get pickFor() { return pickFor; }, get showTool() { return showTool; }, get dimsOn() { return dimsOn; }, get editing() { return !!ses; },
  doc, part, fOf, cfgs, cfgLabel, activeCfg, partErr, addFeature, newRevolve, stdParts, editSketch, showTab, sizeTable, pickMaterial, commit, renderAsm, renderPartView, renderTree, setActive, setMode, saveProject, drawDims, runCmd, editColour, tapDo, select, moveF, dupFeature, delFeature, endPick, okEdit, probe, storeCfg, setCfg, renameCfg, dropCfg,
  lookAtSel: () => { const M = activeOut?.frame; if (tapAt?.n) V.look(tapAt.n, tapAt.at); else if (M) V.look([M[2], M[6], M[10]], [M[3], M[7], M[11]]); else { toast('Click a flat face or a feature first'); return; } drawDims(); },
  pageNew, explode: () => asmX.play(), rebuild: () => { cache = {}; geoCache = {}; projCache = null; K.restart(); mode === 'asm' ? renderAsm() : buildActive(); }, toggleDims: () => { dimsOn = !dimsOn; drawDims(); }, togglePreview: () => { showTool = !showTool; renderProps(); renderPartView(); }, edit: id => { if (sel !== id) select(id); showTab('edit'); }, suppress: id => { const f = fOf(id); if (!f) return; f.off = !f.off; commit(); renderTree(); renderProps(); buildActive(); }, roll: n => { rollback = n; if (n != null && doc().features.findIndex(f => f.id === sel) >= n) sel = null; renderTree(); renderProps(); buildActive(); }, selectItem: id => { asmSel = id; renderAsm(); } });
$('#okY').onclick = okEdit; $('#okN').onclick = cancelEdit; $('#qSave').onclick = saveProject; $('#qReb').onclick = () => D.run(Object.keys(D.C).find(k => k.startsWith('x:rebuild')));
{ const mq = matchMedia('(max-width:860px),(max-height:500px) and (pointer:coarse)'); const fit = () => D.place(!mq.matches && !window.__simple); mq.addEventListener('change', () => { fit(); if (P) setMode(mode); }); fit(); simple = on => { window.__simple = on; try { localStorage.setItem('partstudio.simple', on ? '1' : ''); } catch (e) { } fit(); setMode(mode); toast(on ? 'Simple layout. File → Full PC layout brings the other one back' : 'Full PC layout'); }; }

// ---------------- boot ----------------
let boot = null, startMode = 'part';
try { const d = await DB.get('project'); if (d?.json) { boot = JSON.parse(d.json); boot.blobs = d.blobs; if (+localStorage.getItem('partstudio.time') > d.t + 5000) boot = null; } } catch (e) { }
if (!boot) try { boot = localStorage.getItem('partstudio.project'); } catch (e) { }
// Before version 3 every new part began with a box nobody asked for. Clear the untouched ones, once per saved project.
function dropStarters() {
  if (P.settings.starters) return; let n = 0; P.settings.starters = 1; const std = { w: '30', d: '20', h: '10', r: '0' }, used = new Set(SB.every().map(i => i.part));
  for (const p of P.parts) { const F = p.doc?.features, f = F?.[0]; if (F?.length === 1 && f.type === 'box' && f.name === 'Box 1' && !used.has(p.id) && Object.entries(std).every(([k, v]) => String(f.p[k]) === v) && ['x', 'y', 'z', 'rx', 'ry', 'rz'].every(k => String(f.p[k]) === '0')) { p.doc.features = []; n++; } }
  last = snapshot(); save(); if (n) setTimeout(() => toast('Removed the starter block' + (n > 1 ? 's' : '') + ' from the older version'), 800);
}
try { if (boot) { loadProject(boot); dropStarters(); startMode = 'part'; } else { loadProject(blankProject()); P.settings.starters = 1; last = snapshot(); } } catch (e) { loadProject(blankProject()); }
try { if (+localStorage.getItem('partstudio.busy') >= 2) { localStorage.removeItem('partstudio.busy'); if (boot) { rollback = 0; toast('The last rebuild did not finish, so this part is rolled back. Roll forward, or suppress the heavy step first.'); } } } catch (e) { }
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.__PS_WORKER) navigator.serviceWorker.register('./sw.js').catch(() => { });
$('#docName').value = P.name; $('#stUnit').textContent = sysNow() === 'Own' ? UL() : `${sysNow()} · ${UL()}`; setSpace(); renderPartSel(); if (narrow() && P.parts.some(p => p.kind === 'mesh' || p.doc.features.length)) sheet = 'shut'; setMode(startMode); K.call({ kind: 'hello' }).catch(() => K.up?.()); offerDraft();
const quiet = async () => { for (let i = 0; i < 600; i++) { await new Promise(r => setTimeout(r, i < 3 ? 0 : 25)); if (!K.pending.size && !drawing) return; } }; let drawing = 0;
const tieList = () => { const T = [], ax = (s) => { const it = s?.item && SB.leaf(s.item); if (!it || !s.n) return null; return new THREE.Vector3(...s.n).transformDirection(mat4(it)).toArray(); }; for (const m of P.asm.mates || []) { if (m.sup || m.bad || !m.mov?.item || !m.fix?.item) continue; const id = s => s.item + (s.path ? '/' + s.path : ''); T.push([id(m.mov), id(m.fix), m.type === 'screw' ? 'screw' : 'axis', ['axis', 'screw', 'hinge', 'slot'].includes(m.type) || m.type === 'face' || m.type === 'dist' ? ax(m.fix) : null]); } return T; };
async function sheetFile(kind, pt) { const was = P.dwg; if (pt && !(P.dwg.src === pt.id)) { P.dwg = { ...clone(was), src: pt.id, pages: undefined, dims: [], gdt: [], datums: [], details: [], more: [], notes: was.notes, auto: true, title: '' }; } try { if (kind === 'pdf') return await drawingPDF({}); const o = await sheetOf(P.dwg, null); if (!o?.sheet) throw new Error(o?.msg || 'There is no drawing to save'); return kind === 'svg' ? sheetSVG(o.sheet) : kind === 'dxf' ? sheetDXF(o.sheet) : await sheetPNG(o.sheet, 200); } finally { P.dwg = was; } }
const clone = o => JSON.parse(JSON.stringify(o)), API = agent({ VERSION, get P() { return P; }, uid, part, outFor: (pt, cfg, plain) => outFor(pt, cfg, plain && plainOn()), solve: () => solveMates(mode === 'asm'), leaves, subName, label: (pt, c) => cfgLabel(pt, c), mat4, meshGeo: geoFromMesh, massOf: (pt, out) => { const m = massOf(out.stats, propOf(pt).material, P.settings.infill); return m && (m.print ? m.g : m.solidG); }, prints: (pt, size) => !!pt.printChk || !!matOf(pt.material).print && !pt.lib && (!!P.space?.bed || !size || Math.max(...size) <= Math.hypot(...P.printer.dims.slice(0, 2))), ties: tieList, overlaps, freeText: id => { const f = dofs().get(id); return f ?? null; }, fileName, printObj: pt => printObj(pt, true), asmObjs, obj, stepText: pt => stepText(!pt, pt || undefined), sheetFile, save: (n, b) => saveFile(n, b, toast), b64: b => b64.enc(b), serialize, snapshot, breathe: () => new Promise(r => setTimeout(r, 0)), idle: quiet,
  restore: s => { P = JSON.parse(s); if (last !== s && undoS.includes(s)) { while (last !== s) last = undoS.pop(); save(); updUndo(); } }, changed: () => { commit(); renderPartSel(); renderTree(); renderVars(); if (mode === 'part') { needFit = true; buildActive(); } else if (mode === 'asm') { needFit = true; renderAsm(); } }, redraw: () => { if (mode === 'asm') renderAsm(); else if (mode === 'part') { renderPartView(); renderTree(); renderCheck(); } }, open: o => { const prev = last; loadProject(o); undoS = prev ? [prev] : []; updUndo(); afterLoad(P.asm.items.length ? 'asm' : 'part'); }, undo: () => undo(), redo: () => redo(),
  cutOut: async (pt, c, it) => { const i = 'xyz'.indexOf(String(c.axis || 'y').toLowerCase()), n = new THREE.Vector3(), p = new THREE.Vector3(); if (i < 0) throw new Error('A cut goes square to x, y or z'); n.setComponent(i, (c.flip ? -1 : 1) * [-1, 1, -1][i]); p.setComponent(i, +c.at || 0); if (it) { const M = mat4(it).invert(); p.applyMatrix4(M); n.transformDirection(M); } const out = (await K.call({ kind: 'build', doc: withCut(docFor(pt, it?.cfg), { planes: [{ p: p.toArray(), n: n.toArray() }] }), opts: { light: true, meshes: meshesFor(pt.doc) } })).out; if (!out.mesh && it) return null; return out; },
  drawing: async (o, pt) => { const src = pt ? pt.id : 'asm'; if (P.dwg.src !== src) drawOf(src); if (o.sheet) { if (!SHEETS[o.sheet]) throw new Error(`There is no sheet “${o.sheet}”. There are: ${Object.keys(SHEETS).join(', ')}`); P.dwg.sheet = o.sheet; } if (o.scale) P.dwg.scale = o.scale === 'auto' ? 'auto' : +o.scale; if (o.views) for (const k of ['front', 'top', 'right', 'iso', 'section']) P.dwg.views[k] = Array.isArray(o.views) ? o.views.includes(k) : o.views[k] ?? P.dwg.views[k]; for (const k of ['title', 'notes', 'drawnBy', 'rev']) if (o[k] !== undefined) P.dwg[k] = String(o[k]); commit(); setMode('dwg'); await quiet(); if (o.auto) { await autoDimension(); await quiet(); } } });
const FC = fullcheck({ modal, body: () => modalEl?.classList.contains('show') ? modalEl.querySelector('.bd') : null, esc, toast, api: API, save: (n, b) => saveFile(n, b, toast), L: v => L(v, 1), UL, get P() { return P; }, topId: id => SB.topId(id), commit, showEx: () => { asmX.amount = 1; renderAsm(); showTab('comp'); } });
$('#interf').addEventListener('click', e => { if (e.target.id === 'iApt') FC.apart($('#aRes')); }); pullable(['measCard', 'mateBox', 'feaCard'], right => { if (!V) return; V.inset = right ? right - V.host.getBoundingClientRect().left + 10 : 0; if (right) V.roomFor(V.inset); });
window.PartStudio = API; window.__ps = { api: API, FC, lint, takeApart, LB, TH, wallThick, PB, get SEC() { return SEC; }, get SP() { return SP; }, outFor, commit, select, SH, ST, HN, MU, stdParts, insertStd, moveBy, turnBy, MS, bringIn, FX, smartDim, SB, openSub, newSub, swapPart, leaves, bomRows, asmX, driveGear, renderAsm, updSection,  get D() { return D; }, get ses() { return ses; }, get sel() { return sel; }, get P() { return P; }, K, V, setMode, setActive, addFeature, buildActive, get activeOut() { return activeOut; }, cache, get sheet() { return lastSheet; }, load: o => { loadProject(o); afterLoad('part'); },
  runTo, motion, usable, mate: async (t, ...L) => { MU.start(t); for (const [id, p] of L) { const it = SB.leaf(id), v = new THREE.Vector3(...p).applyMatrix4(mat4(it)); await MU.tapped({ object: { userData: { id } }, point: v, face: { normal: new THREE.Vector3(0, 0, 1) }, faceIndex: 0 }); } const m = MU.st?.m, err = MU.st?.err; if (m && !err) MU.ok(); MU.stop(); return err || (m ? '' : 'nothing made'); } };
}
