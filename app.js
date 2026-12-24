import * as THREE from 'three';
import { Viewer, geoFromMesh, edgesFrom, linesFrom } from './viewer.js';
import { convertDoc, hasUnit } from './units.js';
import { evalExpr, resolveVars, SCREWS, COARSE, TAP, tapName } from './kernel.js';
import { dimsOf } from './dims3d.js';
import { DEFS, GROUPS, icon, SHAPE_OPTS, SKETCH_FIELDS, feat, newPart, partDoc, TEMPLATES, sampleProject, blankProject, MATERIALS, PRINTERS, uid } from './defs.js';
import { viseProject } from './vise.js';
import { cylinderProject } from './cylinder.js';
import { openSketch } from './sketch.js';
import { anchors, edgeData, composeSheet, sheetSVG, sheetPNG, sheetCanvas, SHEETS, scaleLabel, findHoles } from './dwg.js';
import { zip, stl, threeMF, readSTL, readDXF, saveFile, b64, pdfFromJpeg } from './io.js';

{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fx = (v, d = 1) => (isFinite(v) ? (+v).toFixed(d) : '—');
const UF = () => P.units === 'in' ? 25.4 : 1, UL = () => P.units === 'in' ? 'in' : 'mm';
const L = (mm, d = 1) => fx(mm / UF(), P.units === 'in' ? d + 2 : d);
const narrow = () => matchMedia('(max-width:860px),(max-height:500px) and (pointer:coarse)').matches;
let toastT; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200); };

// ---------------- state ----------------
let P = null; let blobs = {}; let mode = 'part'; let sel = null; let asmSel = null; let rollback = null; let showTool = true;
const tabFor = { part: 'tree', asm: 'comp', dwg: 'dset', bom: 'bset' };
let undoS = [], redoS = [], last = '';
const part = () => P.parts.find(p => p.id === P.active) || P.parts[0];
// ---- configurations: the live doc holds the active configuration; others are stored as variable values + suppressed ids
const cfgs = pt => pt.kind === 'mesh' ? ['Default'] : (pt.doc.configs || []).map(c => c.name).length ? pt.doc.configs.map(c => c.name) : ['Default'];
const activeCfg = pt => pt.kind === 'mesh' ? 'Default' : (pt.doc.configs?.[pt.doc.cfg || 0]?.name || 'Default');
function storeCfg(d) { if (!d.configs?.length) return; const c = d.configs[d.cfg || 0]; c.vars = Object.fromEntries(d.vars.map(v => [v.name, v.expr])); c.off = d.features.filter(f => f.off).map(f => f.id); }
function docFor(pt, cfg) {
  if (pt.kind === 'mesh' || !cfg || cfg === activeCfg(pt) || !pt.doc.configs) return pt.doc;
  const c = pt.doc.configs.find(x => x.name === cfg); if (!c) return pt.doc;
  const d = JSON.parse(JSON.stringify(pt.doc)); const off = new Set(c.off || []);
  d.vars = d.vars.map(v => ({ ...v, expr: c.vars && v.name in c.vars ? c.vars[v.name] : v.expr })); d.features.forEach(f => { f.off = off.has(f.id); }); return d;
}
const cfgLabel = (pt, cfg) => cfgs(pt).length > 1 ? `${pt.name} (${cfg || activeCfg(pt)})` : pt.name;
const doc = () => part().doc;
const fOf = id => doc().features.find(f => f.id === id);

function snapshot() { return JSON.stringify(P); }
function commit() { if (P) for (const p of P.parts) if (p.doc?.configs?.length) storeCfg(p.doc); const s = snapshot(); if (s === last) return; if (last) undoS.push(last); if (undoS.length > 150) undoS.shift(); redoS = []; last = s; save(); updUndo(); }
function restore(s) { P = JSON.parse(s); last = s; if (!fOf(sel)) sel = null; save(); updUndo(); renderAll(); }
function undo() { if (!undoS.length) return; redoS.push(last); restore(undoS.pop()); }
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
  clearTimeout(saveT); saveT = setTimeout(async () => {
    const keep = {}; for (const k in blobs) if (usedBlob(k)) keep[k] = blobs[k]; const json = serialize(false); let ok = false;
    try { await DB.set('project', { json, blobs: keep, t: Date.now() }); ok = true; } catch (e) { }
    try { localStorage.setItem('partstudio.project', json); localStorage.setItem('partstudio.time', String(Date.now())); if (!ok && Object.keys(keep).length) throw 0; } catch (e) { if (!ok && !warnedQuota) { warnedQuota = true; toast('This browser is not keeping your work. Use File → Save project.'); } }
  }, 400);
}
// Work is kept in IndexedDB (room for imported solids); localStorage holds a copy without them.
const DB = {
  open() { return this.p ||= new Promise((res, rej) => { const r = indexedDB.open('partstudio', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); setTimeout(() => rej(new Error('timeout')), 3000); }); },
  async tx(m, f) { const d = await this.open(); return new Promise((res, rej) => { const t = d.transaction('kv', m), r = f(t.objectStore('kv')); t.oncomplete = () => res(r.result); t.onerror = t.onabort = () => rej(t.error); }); },
  get(k) { return this.tx('readonly', s => s.get(k)); }, set(k, v) { return this.tx('readwrite', s => s.put(v, k)); }
};
function loadProject(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  if (!o || !Array.isArray(o.parts) || !o.parts.length) throw new Error('This is not a Part Studio project');
  blobs = {}; for (const k in o.blobs || {}) { const v = o.blobs[k]; if (typeof v !== 'string') { blobs[k] = v; continue; } if (v.startsWith('u8:')) { blobs[k] = b64.dec(v.slice(3)); continue; } const u = b64.dec(v); blobs[k] = new Float32Array(u.buffer); }
  delete o.blobs;
  o.asm = o.asm || { items: [] }; o.asm.mates = o.asm.mates || []; o.units = o.units || 'mm'; o.space = o.space || { bed: false, planes: false }; o.printer = o.printer || { name: 'Bambu Lab A1 mini', dims: [180, 180, 180] }; o.settings = { infill: 15, costKg: 25, currency: 'CAD', ...(o.settings || {}) }; o.settings.fits = o.settings.fits || {}; o.settings.fits.shared = o.settings.fits.shared || [];
  o.dwg = { src: 'asm', sheet: 'ANSI-B', scale: 'auto', drawnBy: '', notes: 'General tolerances: ISO 2768-m\nAll dimensions in mm', views: { front: true, top: true, right: true, iso: true }, ...(o.dwg || {}) };
  if (!o.parts.find(p => p.id === o.active)) o.active = o.parts[0].id;
  P = o; undoS = []; redoS = []; last = snapshot(); sel = null; asmSel = null; rollback = null; cache = {}; geoCache = {}; updUndo();
}

// ---------------- kernel ----------------
const K = {
  seq: 0, pending: new Map(),
  spawn() {
    this.w = window.__PS_WORKER ? new Worker(URL.createObjectURL(new Blob([window.__PS_WORKER], { type: 'text/javascript' }))) : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.w.onmessage = e => { const p = this.pending.get(e.data.id); if (!p) return; this.pending.delete(e.data.id); if (e.data.fatal && e.data.trap) { this.restart(); if (!p.retried) { this.call(p.msg, true).then(p.res, p.rej); return; } p.rej(new Error('This step needs more memory than the browser allows. Suppress it or simplify the part')); return; }
      e.data.fatal ? p.rej(new Error(e.data.fatal)) : p.res(e.data);
      if (e.data.out?.heap > 6e8 && !this.pending.size) this.restart(); };
    this.w.onerror = e => { e.preventDefault?.(); const m = 'Geometry engine failed to start' + (e.message ? ': ' + e.message : ''); for (const p of this.pending.values()) p.rej(new Error(m)); this.pending.clear(); setStatus(m, 'bad'); };
  },
  call(msg, retried) { if (msg.opts) msg.opts.fits = P.settings.fits; else msg.fits = P.settings.fits; return new Promise((res, rej) => { const id = ++this.seq; this.pending.set(id, { res, rej, t: performance.now(), msg, retried }); this.w.postMessage({ ...msg, id }); }); },
  restart() { this.w.terminate(); for (const p of this.pending.values()) p.rej(new Error('cancelled')); this.pending.clear(); this.spawn(); }
};
K.spawn();
// If the engine never answers, say so instead of showing "Loading kernel…" forever.
setTimeout(() => { if (/Loading kernel/.test($('#stBuild').textContent)) setStatus('The geometry engine has not started. This viewer may block it — open Part Studio in Chrome, Edge or Safari.', 'bad'); }, 60000);
if (typeof WebAssembly !== 'object') setStatus('This browser has WebAssembly turned off, which the geometry engine needs.', 'bad');
const meshesFor = d => { const m = {}; for (const f of d.features) { if (f.type === 'stl' && blobs[f.id]) m[f.id] = { pos: blobs[f.id] }; if (f.type === 'step' && blobs[f.id]) m[f.id] = { raw: blobs[f.id] }; } return m; };
let cache = {}, geoCache = {};
const keyOf = (pt, cfg) => pt.kind === 'mesh' ? 'mesh:' + pt.id : JSON.stringify(docFor(pt, cfg)) + JSON.stringify(P.settings.fits);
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
    if (q.on && Array.isArray(f.p.on?.face)) { f.p.on.face = q.on; ch = true; } if (q.to && Array.isArray(f.p.to)) { f.p.to = q.to; ch = true; }
  } return ch;
}
async function outFor(pt, cfg, plain) {
  plain = plain && hasThread(pt); const key = keyOf(pt, cfg), id = ck(pt, cfg) + (plain ? '~' : '');
  if (cache[id]?.key === key) return cache[id].out;
  let out;
  if (pt.kind === 'mesh') { const s = blobs[pt.id]; out = s ? { mesh: { pos: s, tri: null }, stats: meshStats(s), errors: {} } : { mesh: null, stats: null, errors: { _: 'Mesh data missing' } }; }
  else out = (await K.call({ kind: 'build', doc: plain ? docS(pt, cfg) : docFor(pt, cfg), opts: { meshes: meshesFor(pt.doc) } })).out;
  if (!cfg && adopt(pt, out)) { cache[id] = { key: keyOf(pt, cfg), out }; commitQuiet(); return out; }
  cache[id] = { key, out }; return out;
}
function geoFor(pt, out, cfg, plain) {
  const key = keyOf(pt, cfg), id = ck(pt, cfg) + (plain && hasThread(pt) ? '~' : '');
  if (geoCache[id]?.key === key) return geoCache[id];
  if (!out?.mesh) return null;
  const geo = geoFromMesh(out.mesh); const g = { key, geo, edges: out.lines ? linesFrom(out.lines) : edgesFrom(geo), mesh: out.mesh, ed: null };
  geoCache[id] = g; return g;
}
const edFor = g => g.ed || (g.ed = edgeData(g.mesh.pos, g.mesh.tri));

// ---------------- viewer ----------------
let V;
try { V = new Viewer($('#view')); } catch (e) { $('#stBuild').textContent = '3D view needs WebGL, which this browser has turned off.'; }
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
new MutationObserver(() => V?.setTheme(isDark())).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => V?.setTheme(isDark()));
V?.setTheme(isDark());
function setStatus(t, cls = '') { const s = $('#stBuild'); s.textContent = t; s.className = 'pill ' + cls; }

// If rebuilding killed the page last time, open with the features rolled back instead of crashing again.
function crash(on) { try { on ? localStorage.setItem('partstudio.busy', String(1 + (+localStorage.getItem('partstudio.busy') || 0))) : localStorage.removeItem('partstudio.busy'); } catch (e) { } }
function commitQuiet() { last = snapshot(); save(); }
function setSpace() { V?.setBed(P.printer.name, P.printer.dims, !!P.space.bed); $('#tBed').classList.toggle('on', !!P.space.bed); $('#tPlanes').classList.toggle('on', !!P.space.planes); }
let needFit = true, buildSeq = 0, buildT = 0, busyT = 0;
function scheduleBuild(d = 150) { clearTimeout(buildT); buildT = setTimeout(buildActive, d); }
let activeOut = null;
async function buildActive() {
  if (mode !== 'part') return;
  const pt = part(); const my = ++buildSeq;
  if (pt.kind === 'mesh') { activeOut = await outFor(pt); renderPartView(); renderTree(); renderCheck(); return; }
  for (const p of K.pending.values()) if (p.msg.tag === 'active' && performance.now() - p.t > 15000) { K.restart(); break; }
  clearTimeout(busyT); busyT = setTimeout(() => setStatus(/Loading kernel/.test($('#stBuild').textContent) ? 'Loading kernel…' : 'Rebuilding…', 'busy'), 180); crash(1);
  try {
    const r = await K.call({ kind: 'build', tag: 'active', doc: pt.doc, opts: { ghost: sel, outline: true, rollback, meshes: meshesFor(pt.doc) } });
    crash(0); if (my !== buildSeq) return; clearTimeout(busyT);
    activeOut = r.out; let again = false; adopt(pt, r.out);
    for (const id in r.out.refs || {}) { const f = fOf(id), q = r.out.refs[id]; if (!f || (f.p.picks || []).length !== q.picks.length) continue; if (q.picks.some((v, i) => !Array.isArray(v) && Array.isArray(f.p.picks[i])) || q.drop.length || (q.on && Array.isArray(f.p.on?.face)) || (q.to && Array.isArray(f.p.to))) { if (f.p.picks) f.p.picks = q.picks.filter((v, i) => !q.drop.includes(i)); if (q.on && f.p.on?.face) f.p.on.face = q.on; if (q.to) f.p.to = q.to; again = again || q.drop.length > 0; commitQuiet(); } }
    if (again) { renderProps(); return buildActive(); }
    if (rollback == null) { cache[ck(pt)] = { key: keyOf(pt), out: { ...r.out, ghost: null } }; delete geoCache[ck(pt)]; }
    const nErr = Object.keys(r.out.errors).length + Object.keys(r.out.varErrors).length;
    setStatus(nErr ? `${nErr} problem${nErr > 1 ? 's' : ''} · ${r.out.ms} ms` : `Rebuilt in ${r.out.ms} ms${r.out.engine === 'mesh' ? ' · mesh engine' : ''}`, nErr ? 'bad' : '');
    renderPartView(); renderTree(); renderCheck(); renderPropsHints();
  } catch (e) { crash(0); if (my === buildSeq) clearTimeout(busyT); if (e.message !== 'cancelled' && my === buildSeq) setStatus(e.message, 'bad'); }
}
function renderPartView() {
  if (!V || mode !== 'part') return;
  const pt = part(); const out = activeOut; const items = [];
  if (out?.mesh) { const geo = geoFromMesh(out.mesh); items.push({ id: 'part', geo, edges: out.lines ? linesFrom(out.lines) : edgesFrom(geo), color: pt.color }); }
  if (out?.hl?.length) items.push({ id: 'hl', hl: linesFrom(out.hl) });
  if (out?.ghost && showTool) { const g = geoFromMesh(out.ghost); const f = fOf(sel); items.push({ id: 'ghost', ghost: true, geo: g, edges: edgesFrom(g), color: f && f.op === 'cut' ? 0xe0453a : 0x3b82f6 }); }
  V.setItems(items); const nf = pt.kind !== 'mesh' && !pt.doc.features.length; V.setPlanes(P.space.planes || nf || needPlane, (out?.planes || []).map(q => ({ ...q, name: fOf(q.id)?.name || 'Plane', sel: q.id === sel })).filter(q => P.space.planes || q.sel || needPlane)); drawDims();
  const st = out?.stats; $('#stDims').textContent = st ? `${L(st.bb.max[0] - st.bb.min[0])} × ${L(st.bb.max[1] - st.bb.min[1])} × ${L(st.bb.max[2] - st.bb.min[2])} ${UL()}` : 'No solid';
  if (needFit && (st || !pt.doc?.features?.length)) { needFit = false; V.view('iso'); }
  updSection();
}
// ---------------- working on the model: tap a face or edge, see and change its dimensions ----------------
let tapSeq = 0, tapAt = null;
async function probeTap(hit, q) {
  const my = ++tapSeq, pt = part(); let r; try { r = await K.call({ kind: 'probe', doc: pt.doc, q: hit.point.toArray(), tol: 14 * V.mmPerPx(hit.point), opts: { rollback, meshes: meshesFor(pt.doc) } }); } catch (e) { toast(e.message); return; }
  if (my !== tapSeq || !r.hit || mode !== 'part') return; const h = r.hit; h.n = hit.face?.normal.toArray(); h.at = hit.point.toArray(); if (want) { if (!h.flat) { toast('That face is not flat. Tap a flat one'); return; } const k = endWant(); tapAt = { ...h, q }; tapDo(k, { hit: h }); return; } sel = h.owner; tapAt = { ...h, q }; renderTree(); renderProps(); await buildActive(); V.clearMeasure(); V.glow(h.edge || h.face); tapbar({ hit: h, name: fOf(h.owner)?.name || 'Part' });
}
function tapbar(t) {
  const b = $('#tapbar'); if (!t) { b.classList.remove('show'); b.innerHTML = ''; tapAt = null; return; }
  const B = (k, l) => `<button class="btn" data-tap="${k}">${l}</button>`; let h = `<b>${esc(t.name)}${t.plane ? ' plane' : ''}</b>`;
  if (t.plane) h += B('sk', 'Sketch') + B('sketchcut', 'Sketch a cut') + B('look', 'Look straight at') + B('plane', 'New plane from this'); else { if (t.hit.edge) h += B('fillet', 'Fillet') + B('chamfer', 'Chamfer'); if (t.hit.flat) h += B('sk', 'Sketch') + B('sketchcut', 'Sketch a cut') + B('outline', 'Use outline') + B('hole', 'Hole') + B('text', 'Text') + B('plane', 'Plane') + B('look', 'Look straight at'); h += B('edit', 'Edit ' + esc(t.name)); }
  b.innerHTML = h; b.scrollLeft = 0; b.classList.add('show'); b.onclick = e => { const k = e.target.closest('[data-tap]')?.dataset.tap; if (k) tapDo(k, t); };
}
function setOnPlane(f, pl) { delete f.p.on; f.p.rx = f.p.ry = f.p.rz = '0'; if (/^pl:/.test(pl)) f.p.on = { plane: pl.slice(3) }; else { [f.p.rx, f.p.ry, f.p.rz] = { XY: ['0', '0', '0'], XZ: ['90', '0', '0'], YZ: ['90', '0', '90'] }[pl]; } }
async function startSketch(t, cut) {
  if (!activeOut?.stats) needFit = true; const f = addFeature('extrude', { p: { h: P.units === 'in' ? '0.5' : '10' }, sk: { shape: 'sketch', ents: [] } }, true); f.op = cut ? 'cut' : 'add'; if (t.plane) setOnPlane(f, t.plane); else { f.p.on = { face: t.q }; f.p.flip = !!cut; } f.name = (cut ? 'Cut-Extrude ' : 'Boss-Extrude ') + nEx();
  tapbar(null); await buildActive(); editSketch(f, true);
}
const nEx = () => doc().features.filter(x => x.type === 'extrude').length;
// a ribbon tool that needs a plane or face: use the one already tapped, or ask for one
let want = null;
function askPlane(k, label) {
  if (part().kind === 'mesh') { toast('Make the imported body editable first'); return; }
  if (tapAt?.flat) { tapDo(k, { hit: tapAt }); return; } want = k; needPlane = k !== 'outline'; renderPartView(); const b = $('#tapbar'); b.innerHTML = `<b>${esc(label)}: tap ${k === 'outline' ? 'a flat face' : 'a plane or a flat face'}</b><button class="btn" data-tap="stop">Cancel</button>`; b.classList.add('show'); b.onclick = e => { if (e.target.closest('[data-tap]')) { endWant(); tapbar(null); } };
}
function endWant() { if (!want) return null; const k = want; want = null; needPlane = false; renderPartView(); return k; }
function tapDo(k, t) {
  const at = tapAt, loc = at?.local, r = v => String(Math.round(v * 2) / 2);
  if (k === 'look') { if (t.plane) { const m = /^pl:/.test(t.plane) && activeOut?.planes?.find(q => q.id === t.plane.slice(3))?.m; V.look(m ? [m[2], m[6], m[10]] : { XY: [0, 0, 1], XZ: [0, -1, 0], YZ: [1, 0, 0] }[t.plane], m ? [m[3], m[7], m[11]] : [0, 0, 0]); } else V.look(t.hit.n, t.hit.at); drawDims(); return; }
  if (k === 'edit') { showTab('edit'); tapbar(null); $('#props').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
  if (k === 'sk' || k === 'sketchcut') { startSketch(t.plane ? t : { q: at.q }, k === 'sketchcut'); return; }
  if (k === 'plane') { const f = addFeature('plane', null, true); if (t.plane) { if (/^pl:/.test(t.plane)) f.p.on = { plane: t.plane.slice(3) }; else f.p.base = t.plane; } else f.p.on = { face: at.q }; tapbar(null); commit(); renderProps(); buildActive(); return; }
  if (k === 'fillet' || k === 'chamfer') { const f = addFeature(k, null, true); f.p.picks = [at.q]; if (P.units === 'in') f.p.r = '0.05'; tapbar(null); commit(); renderProps(); buildActive(); return; }
  if (k === 'hole' && t.plane) { const f = addFeature('hole', { p: { std: 'custom', d: P.units === 'in' ? '0.25' : '6', z: '0' } }, true); f.p.z = '0'; setOnPlane(f, t.plane); tapbar(null); commit(); renderProps(); buildActive(); return; }
  if (k === 'hole') { const f = addFeature('hole', { p: { std: 'custom', d: P.units === 'in' ? '0.25' : '6', z: '0', x: r(loc[0]), y: r(loc[1]) } }, true); f.p.z = '0'; f.p.on = { face: at.q }; tapbar(null); commit(); renderProps(); buildActive(); return; }
  if (k === 'outline') { const f = addFeature('extrude', { p: { h: P.units === 'in' ? '0.2' : '5' }, sk: { shape: 'face', fo: '', fh: 'keep' } }, true); f.name = 'Boss-Extrude ' + nEx(); f.p.on = { face: at.q }; tapbar(null); commit(); renderTree(); renderProps(); buildActive(); if (narrow()) showTab('edit'); return; }
  if (k === 'text') { const f = addFeature('extrude', { p: { h: P.units === 'in' ? '0.04' : '1', x: loc ? r(loc[0]) : '0', y: loc ? r(loc[1]) : '0', flip: true }, sk: { shape: 'text', text: 'TEXT', th: P.units === 'in' ? '0.3' : '8', talign: 'center' } }, true); f.op = 'cut'; f.name = 'Text'; if (t.plane) { setOnPlane(f, t.plane); f.op = 'add'; f.p.flip = false; } else f.p.on = { face: at.q }; tapbar(null); commit(); renderTree(); renderProps(); buildActive(); if (narrow()) showTab('edit'); }
}
let dims = [];
function drawDims() {
  const lay = $('#dimLay'), svg = $('#dimSvg'); const f = mode === 'part' && fOf(sel), M = activeOut?.frame; dims = []; if (f && M && V && !measOn && !picking(f) && !pickFor) { const sc = scope(), u = doc().units === 'in' ? 25.4 : 1, w = p => [0, 4, 8].map(i => (M[i] * p[0] + M[i + 1] * p[1] + M[i + 2] * p[2]) * u + M[i + 3]); let D = []; try { D = dimsOf(f, x => evalExpr(x, sc), activeOut.ents); } catch (e) { }
    if (f.type === 'hole' && !f.p.depth) D = D.filter(d => d.k !== 'depth'); dims = D.map(d => { const o = d.off.map(v => v / u * Math.min(3, Math.max(0.35, (V.span || 60) / 60))); return { ...d, A: w(d.a), B: w(d.b), P: w(d.a.map((v, i) => v + o[i])), Q: w(d.b.map((v, i) => v + o[i])), u }; }); }
  lay.querySelectorAll('.dim').forEach(e => e.remove()); svg.innerHTML = ''; dims.forEach((d, i) => { const b = document.createElement('button'); b.className = 'dim'; b.dataset.i = i; const raw = String(d.o[d.k]).trim(); b.innerHTML = `<span>${d.sym}${+d.v.toFixed(3)}</span>`; b.setAttribute('aria-label', `${d.name} ${+d.v.toFixed(3)}${/^[-\d.]+$/.test(raw) ? '' : ', set by ' + raw}`); lay.append(b); d.el = b; svg.insertAdjacentHTML('beforeend', '<line/><line class="x"/><line class="x"/><path/><path/>'); d.L = [...svg.children].slice(-5); }); placeDims();
}
function placeDims() {
  if (!V) return; const used = []; for (const d of dims) { const [a, b, p, q] = [d.A, d.B, d.P, d.Q].map(x => V.toScreen(x)); const S = (l, m, n) => { l.setAttribute('x1', m[0]); l.setAttribute('y1', m[1]); l.setAttribute('x2', n[0]); l.setAttribute('y2', n[1]); }; S(d.L[0], p, q); S(d.L[1], a, p); S(d.L[2], b, q); { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], T = (o, s) => l < 26 ? '' : `M${o[0]} ${o[1]}L${o[0] + s * u[0] * 9 - u[1] * 3} ${o[1] + s * u[1] * 9 + u[0] * 3}L${o[0] + s * u[0] * 9 + u[1] * 3} ${o[1] + s * u[1] * 9 - u[0] * 3}Z`; d.L[3].setAttribute('d', T(p, 1)); d.L[4].setAttribute('d', T(q, -1)); }
    const W = V.host.clientWidth, H = V.host.clientHeight, bar = $('#tapbar').classList.contains('show'), lo = narrow() ? 82 : 16, hi = Math.max(lo + 30, H - (bar ? 116 : narrow() ? 60 : 16)), fitY = v => Math.max(lo, Math.min(hi, v)); // clear of the buttons
    let x = Math.max(30, Math.min(W - 30, (p[0] + q[0]) / 2)), y = fitY((p[1] + q[1]) / 2); const dn = y + 60 > hi ? -1 : 1; for (let k = 0; k < 6; k++) { const c = used.find(r => Math.abs(r[0] - x) < 48 && Math.abs(r[1] - y) < 28); if (!c) break; y = fitY(c[1] + 30 * dn); if (Math.abs(y - c[1]) < 28) x = c[0] + (c[0] > W / 2 ? -52 : 52); } used.push([x, y]); d.el.style.left = x + 'px'; d.el.style.top = y + 'px'; d.at = [x, y]; d.dir = [q[0] - p[0], q[1] - p[1]]; }
}
if (V) V.onDraw = placeDims;
function closeDim() { $('.dimed')?.remove(); }
// a dimension that is just a variable name edits the variable, so everything that uses it follows
function dimTarget(d) { const raw = String(d.o[d.k]).trim(), v = doc().vars.find(x => x.name === raw) || P.settings.fits.shared.find(x => x.name === raw); return v ? { get: v.expr, set: x => { v.expr = x; }, name: `${d.name} = ${raw}` } : { get: raw, set: x => { d.o[d.k] = x; }, name: d.name }; }
function setDim(d, val, done) { dimTarget(d).set(val); if (done) { commit(); renderProps(); renderVars(); } }
function editDim(d) {
  closeDim(); const T = dimTarget(d), e = document.createElement('div'); e.className = 'dimed'; e.innerHTML = `<label for="dimIn">${esc(T.name)}</label><div class="r"><input id="dimIn" value="${esc(T.get)}" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn pri" aria-label="Set">OK</button></div><div class="hint"></div>`;
  const W = V.host.clientWidth, H = V.host.clientHeight; e.style.left = Math.max(114, Math.min(W - 114, d.at[0])) + 'px'; e.style.top = Math.max(56, Math.min(H - 60, d.at[1])) + 'px'; $('#dimLay').append(e); const inp = e.querySelector('input'); inp.focus({ preventScroll: true }); inp.select();
  const go = () => { const v = inp.value.trim(); try { evalExpr(v, scope()); } catch (er) { e.querySelector('.hint').textContent = er.message; e.querySelector('.hint').className = 'hint bad'; return; } closeDim(); setDim(d, v, true); buildActive(); }; e.querySelector('button').onclick = go; inp.onkeydown = ev => { if (ev.key === 'Enter') go(); if (ev.key === 'Escape') closeDim(); ev.stopPropagation(); };
}
{ let dr = null; const lay = $('#dimLay');
  lay.addEventListener('pointerdown', e => { const b = e.target.closest('.dim'); if (!b) return; const d = dims[+b.dataset.i]; b.setPointerCapture(e.pointerId); dr = { d, i: +b.dataset.i, x: e.clientX, y: e.clientY, v: d.v, dir: d.dir, moved: false, num: /^-?[\d.]+$/.test(dimTarget(d).get), t: 0 }; });
  lay.addEventListener('pointermove', e => { if (!dr) return; const dx = e.clientX - dr.x, dy = e.clientY - dr.y; if (!dr.moved && Math.hypot(dx, dy) < 7) return; if (!dr.num) { dr = null; toast('This size comes from a formula. Tap it to edit'); return; } dr.moved = true; const l2 = dr.dir[0] ** 2 + dr.dir[1] ** 2; if (l2 < 100) return; const st = doc().units === 'in' ? 0.05 : 0.5; let v = dr.v * (1 + (dx * dr.dir[0] + dy * dr.dir[1]) / l2); v = Math.round(v / st) * st; if (dr.v > 0) v = Math.max(st, v); const s = String(+v.toFixed(3)); const live = dims[dr.i] || dr.d; if (live.el) live.el.firstChild.textContent = live.sym + s; if (s !== dr.s) { dr.s = s; dr.keep = dr.d; dimTarget(dr.d).set(s); scheduleBuild(90); } });
  const up = () => { if (!dr) return; const { d, moved, i } = dr; dr = null; if (moved) { commit(); renderProps(); renderVars(); buildActive(); } else if (dims[i]) editDim(dims[i]); }; lay.addEventListener('pointerup', up); lay.addEventListener('pointercancel', () => { if (dr?.moved) commit(); dr = null; });
}
$('#tPlanes').onclick = () => { P.space.planes = !P.space.planes; setSpace(); commit(); renderPartView(); };
$('#tBed').onclick = () => { P.space.bed = !P.space.bed; setSpace(); commit(); };
// ---------------- measure ----------------
let measPk = [];
async function measureTap(hit) {
  const p = hit.point.toArray(), tol = 14 * V.mmPerPx(hit.point); if (measPk.length >= 2) measPk = []; let k;
  if (mode === 'asm') { const it = P.asm.items.find(i => i.id === hit.object.userData.id), pt = it && P.parts.find(q => q.id === it.part); if (!pt) return; if (pt.kind === 'mesh' || pt.doc.features.some(f => f.type === 'stl' && !f.off) || +$('#explode').value) { measOld(hit); return; } k = { doc: plainOn() ? docS(pt, it.cfg) : docFor(pt, it.cfg), meshes: meshesFor(pt.doc), T: [it.x, it.y, it.z, it.rx, it.ry, it.rz].map(Number), q: p, tol }; }
  else { if (activeOut?.engine !== 'exact') { measOld(hit); return; } k = { doc: rollback == null ? doc() : { ...doc(), features: doc().features.slice(0, rollback) }, meshes: meshesFor(doc()), q: p, tol }; }
  measPk.push(k); let r; try { r = await K.call({ kind: 'measure', picks: measPk }); } catch (e) { toast(e.message); measPk = []; return; }
  V.clearMeasure(); r.items.forEach((i, n) => { V.glow(i.line, n ? 0x22a06b : 0xff7a1a); if (i.kind === 'Point') V.marker(new THREE.Vector3(...i.line.slice(0, 3)), 4 * V.mmPerPx(hit.point)); });
  const val = ([n, v, t]) => `<div style="display:flex;gap:14px;justify-content:space-between"><span>${n}</span><b>${v == null ? '' : t === 'l' ? L(v, 3) + ' ' + UL() : t === 'a' ? fx(v, 2) + '°' : P.units === 'in' ? fx(v / 645.16, 4) + ' in²' : fx(v, 2) + ' mm²'}</b></div>`;
  $('#measBox').innerHTML = r.items.map((i, n) => `<div style="color:${n ? 'var(--ok)' : '#c74f00'};margin-top:${n ? 6 : 0}px">${i.kind}</div>${i.vals.map(val).join('')}`).join('') + (r.pair.length ? `<div style="border-top:1px solid var(--line);margin:6px 0 4px"></div>${r.pair.map(val).join('')}` : '<div class="note" style="margin:5px 0 0">Tap another face, edge or corner to compare.</div>');
}
function measOld(hit) {
  if (measPts.length >= 2) { measPts = []; V.clearMeasure(); } measPts.push(hit.point.clone()); V.marker(hit.point, 4 * V.mmPerPx(hit.point));
  if (measPts.length === 2) { const [a, b] = measPts; V.line(a, b); $('#measBox').innerHTML = `Distance ${L(a.distanceTo(b), 3)} ${UL()}<br>ΔX ${L(Math.abs(b.x - a.x), 3)}  ΔY ${L(Math.abs(b.y - a.y), 3)}  ΔZ ${L(Math.abs(b.z - a.z), 3)}`; } else $('#measBox').textContent = 'Point 1 set. Tap a second point.';
}

// ---------------- mode + tabs ----------------
function setMode(m) {
  mode = m; document.body.className = 'm-' + m + ' ' + sheet;
  for (const b of $('#modes').children) b.classList.toggle('on', b.dataset.m === m);
  $('#partSel').style.display = $('#bNewPart').style.display = m === 'part' ? '' : 'none';
  tabs(); measReset(); closeDim(); want = null; needPlane = false; tapbar(null); ribbon(); if (m !== 'part') { V?.setPlanes(false); drawDims(); }
  if (m === 'part') { needFit = true; renderTree(); renderProps(); renderVars(); buildActive(); }
  if (m === 'asm') { needFit = true; renderAsm(); if (P.asm.mates?.length) solveMates(); } else if (V) { V.moveMode = false; $('#tMove').classList.remove('on'); }
  if (m === 'dwg') { if (P.dwg.src === 'asm' ? !P.asm.items.length : !P.parts.some(p => p.id === P.dwg.src)) drawOf(P.active); renderDwg(); }
  if (m === 'bom') renderBom();
}
let activeTab = {};
function tabs() {
  const panes = $$('.pane').filter(p => p.dataset.m === mode);
  const cur = activeTab[mode] || tabFor[mode];
  const lone = panes.length === 1; $('#tabs').innerHTML = panes.map(p => `<button data-t="${p.dataset.p}" class="${p.dataset.p === cur ? 'on' : ''}">${p.dataset.t}</button>`).join('') + `<button id="grab" aria-label="${sheet === 'shut' ? 'Open panel' : sheet === 'tall' ? 'Close panel' : 'Taller panel'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="${sheet === 'tall' ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'}"/></svg></button>`;
  $('#tabs').style.display = lone && !narrow() ? 'none' : '';
  for (const p of $$('.pane')) { p.classList.toggle('vis', p.dataset.m === mode); p.classList.toggle('on', p.dataset.p === cur || panes.length === 1); }
}
// phone panel: shut, half or tall. It never moves by itself unless something needs filling in
let sheet = '';
function setSheet(s) { sheet = s; document.body.classList.remove('shut', 'tall'); if (s) document.body.classList.add(s); tabs(); }
function showTab(t) { activeTab[mode] = t; if (sheet === 'shut' && narrow()) sheet = ''; setSheet(sheet); }
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'grab') { setSheet(sheet === 'shut' ? '' : sheet === '' ? 'tall' : 'shut'); return; } if (narrow() && b.classList.contains('on') && sheet !== 'shut') { setSheet('shut'); return; } showTab(b.dataset.t); };
$('#dZoom').onclick = () => { const w = $('#sheetWrap'), big = document.body.classList.toggle('big'); $('#dZoom').textContent = big ? 'Zoom out' : 'Zoom in'; if (!big) w.scrollTo(0, 0); };
{ // keep the box being typed in above the phone's keyboard
  const vv = window.visualViewport; let up = false; const kb = () => { if (!narrow() || document.documentElement.classList.contains('sketching')) return; const now = window.innerHeight - vv.height > 120 && vv.scale < 1.05; const B = document.body; B.classList.toggle('kbup', now); B.style.height = now ? vv.height + 'px' : ''; B.style.top = now ? vv.offsetTop + 'px' : ''; if (now && !up) document.activeElement?.scrollIntoView?.({ block: 'center' }); up = now; }; vv?.addEventListener('resize', kb); vv?.addEventListener('scroll', kb);
}
$('#modes').onclick = e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); };

function renderPartSel() {
  $('#partSel').innerHTML = P.parts.map(p => `<option value="${esc(p.id)}" ${p.id === P.active ? 'selected' : ''}>${esc(cfgLabel(p))}</option>`).join('');
}
function setActive(id) { P.active = id; sel = null; rollback = null; needFit = true; activeOut = null; commit(); renderPartSel(); renderTree(); renderProps(); renderVars(); renderCheck(); buildActive(); }
$('#partSel').onchange = e => setActive(e.target.value);
$('#bNewPart').onclick = () => { const p = newPart('Part ' + (P.parts.length + 1), partDoc([], [], P.units)); P.parts.push(p); setActive(p.id); setMode('part'); };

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
  if (!fs.length) { ul.innerHTML = head + `<p class="note" style="margin-top:0">Empty part. Tap a plane in the view, or start here:</p><div class="startp"><button class="btn" data-start="XY">Top</button><button class="btn" data-start="XZ">Front</button><button class="btn" data-start="YZ">Right</button></div><p class="note">Draw a shape on a plane, then give it a depth. Add has boxes, cylinders and every other tool; File has templates.</p>`; return; }
  const at = rollback ?? fs.length, hb = (k, l, d, off) => `<button class="btn" data-step="${k}" aria-label="${l}" ${off ? 'disabled' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></button>`;
  const hist = `<div class="hist">${hb('first', 'First step', 'M18 6l-7 6 7 6 M7 6v12', at <= 1)}${hb('back', 'Back one step', 'M15 6l-7 6 7 6', at <= 1)}<span><b>Step ${at} of ${fs.length}</b>${at ? esc(fs[at - 1].name) : 'Nothing built yet'}</span>${hb('play', stepping ? 'Stop' : 'Play the build', stepping ? 'M8 6v12 M16 6v12' : 'M8 5l11 7-11 7z')}${hb('next', 'Forward one step', 'M9 6l7 6-7 6', rollback == null)}${hb('last', 'Last step', 'M6 6l7 6-7 6 M17 6v12', rollback == null)}</div>`;
  ul.innerHTML = hist + head + fs.map((f, i) => {
    const err = out.errors?.[f.id]; const ms = out.timing?.[f.id];
    const rolled = rollback != null && i >= rollback;
    const opL = f.op === 'cut' ? 'cut' : f.op === 'intersect' ? 'common' : f.op === 'add' ? '' : '';
    return `<li data-id="${f.id}" class="${f.id === sel ? 'sel' : ''} ${f.off ? 'off' : ''} ${rolled ? 'rolled' : ''}">${icon(f.type)}<span class="nm">${esc(f.name)}</span>${ms > 400 ? `<span class="ms">${(ms / 1000).toFixed(1)} s</span>` : ''}${opL ? `<span class="op ${f.op}">${opL}</span>` : ''}${err ? '<span class="err" title="' + esc(err) + '"></span>' : ''}<button class="ib" data-menu="${f.id}" aria-label="Feature menu"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button></li>${rollback === i + 1 ? '<div class="rollbar" title="Rolled back here"></div>' : ''}`;
  }).join('') + (rollback != null ? '<button class="btn" id="bRollFwd" style="margin-top:8px;width:100%">Roll forward to end</button>' : '');
  const rf = $('#bRollFwd'); if (rf) rf.onclick = () => { rollback = null; renderTree(); buildActive(); };
}
$('#tree').onclick = e => {
  const pl = e.target.closest('[data-plane]'); if (pl) { const k = pl.dataset.plane; if (want) { tapDo(endWant(), { plane: k }); return; } needPlane = true; renderPartView(); tapbar({ plane: k, name: { XZ: 'Front', XY: 'Top', YZ: 'Right' }[k] }); needPlane = false; return; }
  if (e.target.closest('[data-origin]')) { V?.view('fit'); return; }
  const st = e.target.closest('[data-start]'); if (st) { startSketch({ plane: st.dataset.start }); return; }
  const m = e.target.closest('[data-menu]'); if (m) { e.stopPropagation(); featMenu(m.dataset.menu, m); return; }
  const li = e.target.closest('li[data-id]'); if (!li) return;
  sel = li.dataset.id; renderTree(); renderProps(); tapbar(null); scheduleBuild(0); if (narrow()) showTab('edit');
};
function featMenu(id, anchor) {
  const fs = doc().features; const i = fs.findIndex(f => f.id === id); const f = fs[i];
  menu(anchor, [
    ['Edit', () => { sel = id; renderTree(); renderProps(); scheduleBuild(0); if (narrow()) showTab('edit'); }],
    [f.off ? 'Unsuppress' : 'Suppress', () => { f.off = !f.off; commit(); renderTree(); buildActive(); }],
    ['Move up', () => { if (i > 0) { fs.splice(i - 1, 0, fs.splice(i, 1)[0]); commit(); renderTree(); buildActive(); } }],
    ['Move down', () => { if (i < fs.length - 1) { fs.splice(i + 1, 0, fs.splice(i, 1)[0]); commit(); renderTree(); buildActive(); } }],
    ['Duplicate', () => dupFeature(f)],
    ['Roll back to here', () => { rollback = i + 1; renderTree(); buildActive(); }],
    ['Delete', () => delFeature(id)]
  ]);
}
function dupFeature(f) { const fs = doc().features; const c = JSON.parse(JSON.stringify(f)); c.id = uid(); c.name = f.name + ' copy'; if (blobs[f.id]) blobs[c.id] = blobs[f.id]; fs.splice(fs.indexOf(f) + 1, 0, c); sel = c.id; commit(); renderTree(); renderProps(); buildActive(); }
function delFeature(id) {
  const fs = doc().features; const i = fs.findIndex(f => f.id === id); if (i < 0) return;
  fs.splice(i, 1); for (const f of fs) if (f.p.ref === id) f.p.ref = '';
  if (sel === id) sel = null; if (rollback != null && rollback > fs.length) rollback = null;
  commit(); renderTree(); renderProps(); buildActive();
}
function menu(anchor, items) {
  closeMenu(); const m = document.createElement('div'); m.className = 'menu'; m.id = 'menu';
  m.innerHTML = items.map((it, i) => it ? `<button data-i="${i}">${esc(it[0])}</button>` : '<hr style="border:0;border-top:1px solid var(--line);margin:4px 0">').join('');
  document.body.append(m);
  const r = anchor.getBoundingClientRect(); const mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.max(6, Math.min(innerWidth - mw - 6, r.right - mw)) + 'px'; m.style.top = (r.bottom + mh + 6 > innerHeight ? Math.max(6, r.top - mh - 4) : r.bottom + 4) + 'px';
  m.onclick = e => { const b = e.target.closest('button'); if (!b) return; closeMenu(); items[+b.dataset.i][1](); };
  setTimeout(() => document.addEventListener('pointerdown', outside), 0);
}
function outside(e) { if (!e.target.closest('#menu')) closeMenu(); }
function closeMenu() { $('#menu')?.remove(); document.removeEventListener('pointerdown', outside); }

// ---------------- add feature ----------------
let modalEl = null;
function modal(title, html, onClick) {
  if (!modalEl) { modalEl = document.createElement('div'); modalEl.className = 'modal'; modalEl.innerHTML = '<div class="card"><div class="hd"><h3></h3><button class="btn" data-close>Close</button></div><div class="bd"></div></div>'; document.body.append(modalEl); }
  modalEl.querySelector('h3').textContent = title; modalEl.querySelector('.bd').innerHTML = html; modalEl.classList.add('show');
  modalEl.onclick = e => { if (e.target === modalEl || e.target.closest('[data-close]')) { modalEl.classList.remove('show'); return; } onClick && onClick(e, () => modalEl.classList.remove('show')); };
}
$('#bAdd').onclick = () => {
  if (part().kind === 'mesh') { toast('Make the imported body editable first'); return; }
  const html = GROUPS.map(g => `<div class="grp">${g}</div><div class="addgrid">${Object.entries(DEFS).filter(([, d]) => d.g === g && !d.noAdd).map(([t, d]) => `<button data-add="${t}">${icon(t, '')}${d.label}</button>`).join('')}</div>`).join('') + '<p class="note">New features go at the end of the tree. To insert one earlier, use Roll back to here first. Import STL or DXF from the File menu.</p>';
  modal('Add feature', html, (e, close) => { const b = e.target.closest('[data-add]'); if (b) { close(); addFeature(b.dataset.add); } });
};
function addFeature(type, init, quiet) {
  const fs = doc().features; const n = fs.filter(f => f.type === type).length + 1;
  const uu = doc().units === 'in' ? 25.4 : 1, f = feat(type, DEFS[type].label + ' ' + n, null); if (uu > 1) convertDoc({ units: 'mm', features: [f] }, 'in', true); Object.assign(f.p, init?.p); if (init?.sk) f.sk = { ...f.sk, ...JSON.parse(JSON.stringify(init.sk)) };
  if (DEFS[type].g === 'Patterns' && type !== 'mirror') { const i = sel ? fs.findIndex(x => x.id === sel) : fs.length - 1; for (let k = i; k >= 0; k--) if (DEFS[fs[k]?.type]?.solid) { f.p.ref = fs[k].id; break; } }
  if (type === 'hole' || type === 'thread' || type === 'insert') { const st = activeOut?.stats; if (st && type !== 'thread') f.p.z = fx(st.bb.max[2] / uu, uu > 1 ? 4 : 2).replace(/\.?0+$/, ''); }
  if (type === 'rib' && activeOut?.stats) f.p.z = fx(activeOut.stats.bb.max[2] / uu + 5 / uu, uu > 1 ? 4 : 2).replace(/\.?0+$/, '');
  const i = rollback != null ? rollback : fs.length;
  fs.splice(i, 0, f); if (rollback != null) rollback++;
  sel = f.id; if (quiet) { renderTree(); renderProps(); if (narrow()) showTab('edit'); return f; } tapbar(null); commit(); renderTree(); renderProps(); buildActive(); if (narrow()) showTab('edit');
  return f;
}

// ---------------- properties ----------------
function scope() { return resolveVars(doc().vars, P.settings.fits, doc().units).scope; }
function hintFor(v) {
  const s = String(v ?? '').trim(); if (s === '' || /^-?\d*\.?\d+$/.test(s)) return ['', ''];
  try { const v = +evalExpr(s, scope()).toFixed(4); return ['= ' + v + (hasUnit(s) && !/[°]|deg/.test(s) ? doc().units === 'in' ? ' in' : ' mm' : ''), '']; } catch (e) { return [e.message, 'bad']; }
}
function fieldHTML(key, label, kind, opts, val, hint, pre = '') {
  const id = 'fld_' + pre + key;
  if (kind === 's') return `<div class="f"><label for="${id}">${label}</label><select id="${id}" data-${pre ? 'sk' : 'k'}="${key}">${opts.map(o => `<option value="${esc(o[0])}" ${String(val) === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>${hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div>`;
  if (kind === 'c') return `<div class="f"><label for="${id}">${label}</label><input type="checkbox" id="${id}" data-${pre ? 'sk' : 'k'}="${key}" ${val ? 'checked' : ''} style="width:22px;height:22px"></div>`;
  const [h, cls] = kind === 't' ? ['', ''] : hintFor(val);
  return `<div class="f"><label for="${id}">${label}</label><input id="${id}" class="ex" data-${pre ? 'sk' : 'k'}="${key}" value="${esc(val)}" autocomplete="off" spellcheck="false" ${kind === 't' ? 'data-text="1"' : 'inputmode="text"'}><div class="hint ${cls}" data-h="${pre}${key}">${esc(h || hint || '')}</div></div>`;
}
let pickFor = null, needPlane = false;
const planeOpts = f => { const fs = doc().features, me = fs.indexOf(f); return fs.slice(0, me < 0 ? fs.length : me).filter(x => x.type === 'plane').map(x => ['pl:' + x.id, x.name]); };
const picking = f => f && ((['fillet', 'chamfer'].includes(f.type) && (f.p.rule || 'pick') === 'pick') || (['shell', 'draft'].includes(f.type) && f.p.open === 'pick'));
function renderProps() {
  const box = $('#props'); const pt = part();
  if (pt.kind === 'mesh') { box.innerHTML = '<h2>Imported body</h2><p class="note">Reference mesh from a STEP, IGES or STL file. Press Make editable in the feature tree to use it as the base of a feature-built part.</p>'; return; }
  const f = fOf(sel);
  if (!f) { box.innerHTML = `<h2>Property manager</h2><p class="note">Select a feature in the tree to edit it, or press Add.</p><div class="addgrid" style="margin-top:10px">${['extrude', 'revolve', 'box', 'cylinder', 'hole', 'thread'].map(t => `<button data-quick="${t}">${icon(t, '')}${DEFS[t].label}</button>`).join('')}</div>`; return; }
  const d = DEFS[f.type]; const p = f.p; let h = `<h2>${icon(f.type, 'ic')} ${esc(d.label)}<span class="sp"></span><label class="note" style="margin:0;display:flex;gap:6px;align-items:center"><input type="checkbox" id="pTool" ${showTool ? 'checked' : ''}> Show tool</label></h2>`;
  h += `<div class="f"><label for="pName">Name</label><input id="pName" value="${esc(f.name)}"></div>`;
  if (d.solid && !d.fixedOp) {
    const ops = d.threadOps ? [['add', 'External'], ['cut', 'Internal']] : [['add', 'Add'], ['cut', 'Cut'], ['intersect', 'Common']];
    h += `<div class="seg" id="pOp" style="margin:8px 0">${ops.map(o => `<button data-op="${o[0]}" class="${f.op === o[0] ? 'on' : ''} ${o[0] === 'cut' ? 'cut' : ''}">${o[1]}</button>`).join('')}</div>`;
  }
  const err = activeOut?.errors?.[f.id]; if (err) h += `<div class="errbox">${esc(err)}</div>`;
  if (d.sketch) {
    const s = f.sk;
    h += `<div class="grp">Sketch profile${d.revolve ? ' (X = radius, Y = height)' : ''}</div>` + fieldHTML('shape', 'Shape', 's', SHAPE_OPTS.filter(o => o[0] !== 'dxf' || s.shape === 'dxf'), s.shape, '', 'sk');
    for (const fd of SKETCH_FIELDS) if (!fd[4] || fd[4](s)) h += fieldHTML(fd[0], fd[1], fd[2], fd[3], s[fd[0]] ?? '', fd[5], 'sk');
    if (s.shape === 'sketch') { const n = (s.ents || []).length; h += `<p class="note">${n} outline${n === 1 ? '' : 's'} in the sketch.</p>`; }
    if (s.shape === 'dxf') h += `<p class="note">${(s.loops || []).length} outlines from DXF.</p>`;
    h += `<button class="btn" id="pSketch" style="width:100%;margin:6px 0 2px">${s.shape === 'sketch' ? 'Edit sketch' : 'Open in sketcher (converts to custom sketch)'}</button>`;
    h += '<div class="grp">Feature</div>';
  }
  for (const fd of d.fields) {
    const [k, label, kind = 'e', opts, show, hint] = fd; if (show && !show(p, f)) continue;
    if (fd[6] === 'planes') { h += fieldHTML(k, label, 's', opts.concat(planeOpts(f)), p[k] ?? '', hint); continue; }
    if (kind === 'r') {
      const fs = doc().features; const me = fs.indexOf(f);
      const o = (opts === 'body' ? [['body', 'Whole body so far']] : [['', '— pick —']]).concat(fs.slice(0, me).filter(x => DEFS[x.type].solid || ['lpattern', 'cpattern', 'mirror'].includes(x.type)).map(x => [x.id, x.name]));
      h += fieldHTML(k, label, 's', o, p[k] ?? '', hint); continue;
    }
    h += fieldHTML(k, label, kind, opts, p[k] ?? '', hint);
  }
  if (f.type === 'extrude' && p.end === 'to') h += `<div class="verdict mid" style="margin:8px 0">${pickFor?.k === 'to' ? 'Tap the face to stop at.' : p.to ? 'Face picked.' : 'No face picked yet.'}</div><button class="btn" data-pickf="to">${p.to ? 'Pick another face' : 'Pick the face'}</button>`;
  if (d.solid || d.place) h += `<div class="grp">Sits on</div><div class="f"><label for="pOn">Plane</label><select id="pOn"><option value="">${d.place === 'face' ? 'A main plane' : 'Part axes'}</option><option value="face" ${p.on?.face ? 'selected' : ''}>Picked face</option>${planeOpts(f).map(o => `<option value="${o[0]}" ${p.on?.plane === o[0].slice(3) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>${pickFor?.k === 'on' ? '<div class="verdict mid" style="margin:8px 0">Tap a flat face on the model.</div>' : p.on?.face ? '<button class="btn" data-pickf="on">Pick another face</button>' : ''}`;
  if (d.solid || d.place === 'full') {
    h += `<div class="grp">Position${p.on ? ' on that plane' : ''}</div><div class="trio">${['x', 'y', 'z'].map(k => `<input class="ex" data-k="${k}" value="${esc(p[k] ?? '0')}" aria-label="${k.toUpperCase()}" placeholder="${k.toUpperCase()}">`).join('')}</div>`;
    h += `<div class="grp">Rotation ° (about X, then Y, then Z)</div><div class="trio">${['rx', 'ry', 'rz'].map(k => `<input class="ex" data-k="${k}" value="${esc(p[k] ?? '0')}" aria-label="${k}" placeholder="${k}">`).join('')}</div>`;
    if (!p.on && (d.sketch || ['hole', 'thread', 'insert'].includes(f.type))) h += `<div class="seg" id="pPlane" style="margin-top:8px"><button data-pl="XY">Top (XY)</button><button data-pl="XZ">Front (XZ)</button><button data-pl="YZ">Right (YZ)</button></div>`;
  }
  if (picking(f)) h += `<div class="verdict mid" style="margin:8px 0">${(p.picks || []).length} ${['shell', 'draft'].includes(f.type) ? 'face' : 'edge'}${(p.picks || []).length === 1 ? '' : 's'} picked. Tap ${['shell', 'draft'].includes(f.type) ? 'a face' : 'near an edge'} in the 3D view to add it; tap it again to remove it.</div><button class="btn" id="pClrPicks">Clear picks</button>`;
  if (d.note) h += `<p class="note">${esc(d.note)}</p>`;
  h += `<div style="display:flex;gap:6px;margin-top:12px;flex-wrap:wrap"><button class="btn" id="pDup">Duplicate</button><button class="btn" id="pOff">${f.off ? 'Unsuppress' : 'Suppress'}</button><button class="btn" id="pDel" style="color:var(--cut)">Delete</button></div>`;
  box.innerHTML = h;
}
function renderPropsHints() {
  for (const el of $$('#props [data-h]')) {
    const inp = el.previousElementSibling; if (!inp || inp.dataset.text) continue; const [t, c] = hintFor(inp.value); if (t || c) { el.textContent = t; el.className = 'hint ' + c; }
  }
  const f = fOf(sel); const err = f && activeOut?.errors?.[f.id]; const eb = $('#props .errbox');
  if (err && !eb) renderProps(); else if (!err && eb) eb.remove(); else if (eb) eb.textContent = err;
}
const props = $('#props');
props.addEventListener('input', e => {
  const f = fOf(sel); if (!f) return; const t = e.target;
  if (t.id === 'pName') { f.name = t.value; renderTree(); return; }
  if (t.type === 'checkbox' || t.tagName === 'SELECT') return;
  if (t.dataset.k) f.p[t.dataset.k] = t.value; else if (t.dataset.sk) f.sk[t.dataset.sk] = t.value; else return;
  const h = t.nextElementSibling; if (h && !t.dataset.text && h.dataset.h !== undefined) { const [x, c] = hintFor(t.value); h.textContent = x; h.className = 'hint ' + c; }
  scheduleBuild(260);
});
props.addEventListener('change', e => {
  const t = e.target; if (t.id === 'pTool') { showTool = t.checked; buildActive(); return; }
  const f = fOf(sel); if (!f) return;
  if (t.id === 'pOn') { pickFor = null; if (!t.value) delete f.p.on; else if (t.value === 'face') { delete f.p.on; pickFor = { id: f.id, k: 'on' }; toast('Tap a flat face on the model'); } else f.p.on = { plane: t.value.slice(3) }; if (t.value) { f.p.rx = f.p.ry = f.p.rz = '0'; } commit(); renderProps(); if (!pickFor) buildActive(); return; }
  if (t.tagName === 'SELECT' || t.type === 'checkbox') {
    const v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.k) f.p[t.dataset.k] = v; else if (t.dataset.sk) f.sk[t.dataset.sk] = v;
    if (t.dataset.sk === 'shape' && v === 'text') { f.sk.text ||= 'TEXT'; f.sk.th ||= '8'; f.sk.talign ||= 'center'; }
    if (t.dataset.k === 'end' && v === 'to' && !f.p.to) { pickFor = { id: f.id, k: 'to' }; toast('Tap the face to stop at'); }
    if (f.type === 'hole' && t.dataset.k === 'std' && SCREWS[v]) { f.p.d = String(SCREWS[v].clr); f.p.cbd = String(SCREWS[v].head + 1); f.p.csd = String(SCREWS[v].csk); }
    if (f.type === 'hole' && f.p.std === 'custom') { try { const dd = evalExpr(f.p.d, scope()); if (!(evalExpr(f.p.cbd, scope()) > dd)) f.p.cbd = String(+(dd * 1.8).toFixed(2)); if (!(evalExpr(f.p.csd, scope()) > dd)) f.p.csd = String(+(dd * 2).toFixed(2)); if (!(evalExpr(f.p.cbh || '0', scope()) > 0)) f.p.cbh = String(+(dd * 0.9).toFixed(2)); } catch (e) { } }
    if (f.type === 'thread' && t.dataset.k === 'size' && v !== 'custom') f.p.d = v.slice(1);
    renderProps(); buildActive();
  }
  commit();
});
props.addEventListener('click', e => {
  const q = e.target.closest('[data-quick]'); if (q) { addFeature(q.dataset.quick); return; }
  const f = fOf(sel); if (!f) return;
  const pf = e.target.closest('[data-pickf]'); if (pf) { pickFor = { id: f.id, k: pf.dataset.pickf }; toast('Tap the face on the model'); renderProps(); return; }
  const op = e.target.closest('[data-op]'); if (op) { const was = f.op; f.op = op.dataset.op; if (f.p.on && f.type === 'extrude' && was !== f.op && (was === 'cut' || f.op === 'cut')) f.p.flip = f.op === 'cut'; commit(); renderProps(); renderTree(); buildActive(); return; }
  const pl = e.target.closest('[data-pl]'); if (pl) { const m = { XY: ['0', '0', '0'], XZ: ['90', '0', '0'], YZ: ['90', '0', '90'] }[pl.dataset.pl]; [f.p.rx, f.p.ry, f.p.rz] = m; if (f.type === 'hole' || f.type === 'insert') { const hm = { XY: ['0', '0', '0'], XZ: ['-90', '0', '0'], YZ: ['0', '90', '0'] }[pl.dataset.pl]; [f.p.rx, f.p.ry, f.p.rz] = hm; } commit(); renderProps(); buildActive(); return; }
  if (e.target.id === 'pSketch') editSketch(f);
  if (e.target.id === 'pClrPicks') { f.p.picks = []; commit(); renderProps(); buildActive(); }
  if (e.target.id === 'pDup') dupFeature(f);
  if (e.target.id === 'pDel') delFeature(f.id);
  if (e.target.id === 'pOff') { f.off = !f.off; commit(); renderProps(); renderTree(); buildActive(); }
});
function editSketch(f, fresh) {
  const s = f.sk; const sc = scope(); const ev = (x, d = 0) => { try { const v = evalExpr(x, sc); return isFinite(v) ? v : d; } catch (e) { return d; } };
  let ents = s.ents || [];
  if (s.shape === 'face') { ents = JSON.parse(JSON.stringify(activeOut?.loops || [])); if (s.fh === 'fill') ents = ents.slice(0, 1); }
  else if (s.shape !== 'sketch') {
    const rev = DEFS[f.type].revolve; const r = ev(s.fillet);
    if (s.shape === 'rect') { const w = ev(s.w, 20), h = ev(s.h, 10); const x0 = rev ? 0 : -w / 2, y0 = rev ? 0 : -h / 2; ents = [{ t: 'poly', pts: [[x0, y0, r], [x0 + w, y0, r], [x0 + w, y0 + h, r], [x0, y0 + h, r]] }]; }
    else if (s.shape === 'circle') ents = [{ t: 'circle', c: [rev ? ev(s.d, 10) / 2 : 0, rev ? ev(s.d, 10) / 2 : 0], d: ev(s.d, 10) }];
    else if (s.shape === 'polygon') { const n = Math.round(ev(s.n, 6)), d = ev(s.d, 10); const R = s.across === 'flats' ? d / 2 / Math.cos(Math.PI / n) : d / 2; ents = [{ t: 'poly', pts: Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 + i * 2 * Math.PI / n; return [+(R * Math.cos(a)).toFixed(4), +(R * Math.sin(a)).toFixed(4), r]; }) }]; }
    else if (s.shape === 'slot') { const Ls = ev(s.w, 30), d = ev(s.d, 10); ents = [{ t: 'poly', pts: [[-Ls / 2, -d / 2, d / 2], [Ls / 2, -d / 2, d / 2], [Ls / 2, d / 2, d / 2], [-Ls / 2, d / 2, d / 2]] }]; }
    else if (s.shape === 'dxf') ents = (s.loops || []).map(l => ({ t: 'poly', pts: l.map(p => [p[0], p[1], 0]) }));
    for (const part of String(s.shape === 'face' ? '' : s.cutouts || '').split(';')) { const n = part.split(',').map(t => ev(t.trim(), NaN)); if (n.length === 3 && n.every(isFinite) && n[2] > 0) ents.push({ t: 'circle', c: [n[0], n[1]], d: n[2] }); }
  }
  openSketch({ ev: x => evalExpr(x, sc), sk: { ...s, ents }, revolve: !!DEFS[f.type].revolve, refs: sel === f.id ? activeOut?.outline : null, loops: sel === f.id ? activeOut?.loops : null, fresh, title: `${f.name}: sketch`, onCancel: () => { if (fresh) delFeature(f.id); }, onDone: ns => { if (fresh && !ns.ents.length) { delFeature(f.id); return; } f.sk = { ...s, ...ns, shape: 'sketch', cutouts: '', fillet: '0' }; delete f.sk.loops; commit(); renderProps(); buildActive(); } });
}

// ---------------- variables + settings ----------------
function renderCfg() {
  const pt = part(); const box = $('#cfgBox'); if (!box) return;
  if (pt.kind === 'mesh') { box.innerHTML = ''; return; }
  const d = pt.doc; const list = d.configs || [];
  box.innerHTML = `<h2>Configurations<span class="sp"></span><button class="btn" id="cfgNew" style="height:32px">+ New</button></h2>
  ${list.length ? `<div style="display:flex;gap:6px"><select id="cfgSel" style="flex:1;height:38px;border:1px solid var(--line);background:var(--panel2);border-radius:7px;padding:0 8px;font-size:15px">${list.map((c, i) => `<option value="${i}" ${i === (d.cfg || 0) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><button class="btn" id="cfgRen">Rename</button><button class="btn" id="cfgDel" ${list.length < 2 ? 'disabled' : ''}>Delete</button></div>` : ''}
  <p class="note">${list.length ? 'Each configuration keeps its own variable values and suppressed features. Assemblies, drawings and the BOM can use any configuration.' : 'Make size variants of this part (for example M6 / M8, short / long) from the same feature tree.'}</p>`;
}
$('#cfgBox')?.addEventListener('click', e => {
  const pt = part(); const d = pt.doc; if (!d) return;
  if (e.target.id === 'cfgNew') { if (!d.configs?.length) { d.configs = [{ name: 'Default' }]; d.cfg = 0; } storeCfg(d); for (const it of P.asm.items) if (it.part === pt.id && !it.cfg) it.cfg = activeCfg(pt); const base = d.configs[d.cfg || 0]; let n = d.configs.length + 1, nm; do nm = 'Config ' + n++; while (d.configs.some(c => c.name === nm)); d.configs.push({ name: nm, vars: { ...base.vars }, off: [...(base.off || [])] }); d.cfg = d.configs.length - 1; commit(); renderCfg(); renderPartSel(); toast(`Made ${nm}. Change variables or suppress features — they apply to this configuration only.`); }
  if (e.target.id === 'cfgRen') { const c = d.configs[d.cfg || 0]; const inp = document.createElement('input'); inp.value = c.name; inp.style.cssText = 'height:38px;flex:1;font-size:15px;border:1px solid var(--acc);border-radius:7px;padding:0 8px;background:var(--panel2);color:var(--ink)'; const sel = $('#cfgSel'); sel.replaceWith(inp); inp.focus(); inp.select(); const done = () => { const v = inp.value.trim(); if (v && !d.configs.some((x, i) => i !== (d.cfg || 0) && x.name === v)) { for (const it of P.asm.items) if (it.part === pt.id && it.cfg === c.name) it.cfg = v; c.name = v; commit(); } renderCfg(); renderPartSel(); }; inp.onblur = done; inp.onkeydown = ev => { if (ev.key === 'Enter') inp.blur(); }; }
  if (e.target.id === 'cfgDel' && d.configs.length > 1) { const i = d.cfg || 0; const gone = d.configs[i].name; d.configs.splice(i, 1); for (const it of P.asm.items) if (it.part === pt.id && it.cfg === gone) delete it.cfg; d.cfg = 0; loadCfg(d); commit(); renderCfg(); renderVars(); renderTree(); buildActive(); toast('Deleted configuration ' + gone); }
});
$('#cfgBox')?.addEventListener('change', e => { if (e.target.id !== 'cfgSel') return; const d = doc(); storeCfg(d); const prev = activeCfg(part()); d.cfg = +e.target.value; loadCfg(d); for (const it of P.asm.items) if (it.part === part().id && !it.cfg) it.cfg = prev; commit(); renderVars(); renderTree(); renderProps(); renderPartSel(); buildActive(); });
function loadCfg(d) { const c = d.configs[d.cfg || 0]; if (!c) return; if (c.vars) d.vars.forEach(v => { if (v.name in c.vars) v.expr = c.vars[v.name]; }); if (c.off) { const off = new Set(c.off); d.features.forEach(f => { f.off = off.has(f.id); }); } }
function renderVars() {
  renderCfg();
  const d = doc(); const box = $('#vars');
  if (!d) { box.innerHTML = ''; return; }
  const r = resolveVars(d.vars, P.settings.fits, d.units);
  box.innerHTML = (d.vars.length ? '' : '<p class="empty">No variables. Add one, e.g. wall = 2.</p>') + d.vars.map((v, i) => {
    const err = r.errors[v.name]; return `<div class="row" data-i="${i}"><input class="ex" data-v="name" value="${esc(v.name)}" aria-label="Name" spellcheck="false"><input class="ex" data-v="expr" value="${esc(v.expr)}" aria-label="Value" spellcheck="false"><span class="val ${err ? 'bad' : ''}" title="${esc(err || '')}">${err ? 'error' : esc(fx(r.values[v.name], 3).replace(/\.?0+$/, ''))}</span><button class="ib" data-del="${i}" aria-label="Delete variable"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`;
  }).join('');
  { const S = P.settings.fits.shared, q = resolveVars([], P.settings.fits); $('#shared').innerHTML = (S.length ? '' : '<p class="note" style="margin:0">Sizes several parts use, such as a bore. Change it here and every part follows.</p>') + S.map((v, i) => { const er = q.errors[v.name]; return `<div class="row" data-i="${i}"><input class="ex" data-v="name" value="${esc(v.name)}" aria-label="Shared name" spellcheck="false"><input class="ex" data-v="expr" value="${esc(v.expr)}" aria-label="Shared value" spellcheck="false"><span class="val ${er ? 'bad' : ''}" title="${esc(er || '')}">${er ? 'error' : esc(fx(q.values[v.name], 3).replace(/\.?0+$/, ''))}</span><button class="ib" data-del="${i}" aria-label="Delete shared variable">✕</button></div>`; }).join(''); }
  $('#sPrinter').value = PRINTERS[P.printer.name] ? P.printer.name : 'custom'; $('#sBed').value = P.printer.dims.join(' × '); $('#sBed').disabled = !!PRINTERS[P.printer.name];
  $$('#fits input').forEach(i => { i.value = P.settings.fits[i.dataset.fit] ?? ''; });
  $('#sComp').value = d.holeComp ?? '0'; $('#sQual').value = d.quality || 'normal'; $('#sUnits').value = P.units; $('#sPU').value = d.units || 'mm';
}
$('#vars').addEventListener('input', e => { const row = e.target.closest('.row'); if (!row) return; doc().vars[+row.dataset.i][e.target.dataset.v] = e.target.value; scheduleBuild(300); });
$('#vars').addEventListener('change', () => { commit(); updVarVals(); renderPropsHints(); });
function updVarVals() { const d = doc(); const r = resolveVars(d.vars, P.settings.fits, d.units); $$('#vars .row').forEach(row => { const v = d.vars[+row.dataset.i]; if (!v) return; const err = r.errors[v.name]; const s = row.querySelector('.val'); s.className = 'val' + (err ? ' bad' : ''); s.title = err || ''; s.textContent = err ? 'error' : fx(r.values[v.name], 3).replace(/\.?0+$/, ''); }); }
$('#vars').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (!b) return; doc().vars.splice(+b.dataset.del, 1); commit(); renderVars(); buildActive(); });
$('#shared').addEventListener('change', e => { const row = e.target.closest('.row'); if (!row) return; P.settings.fits.shared[+row.dataset.i][e.target.dataset.v] = e.target.value.trim(); commit(); renderVars(); buildActive(); });
$('#shared').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (!b) return; P.settings.fits.shared.splice(+b.dataset.del, 1); commit(); renderVars(); buildActive(); });
$('#bShared').onclick = () => { const S = P.settings.fits.shared; let n = 1; while (S.some(v => v.name === 's' + n)) n++; S.push({ name: 's' + n, expr: '10' }); commit(); renderVars(); };
$('#bVar').onclick = () => { const d = doc(); let n = 1; while (d.vars.some(v => v.name === 'v' + n)) n++; d.vars.push({ name: 'v' + n, expr: '10' }); commit(); renderVars(); };
$('#sComp').onchange = e => { doc().holeComp = e.target.value; commit(); buildActive(); };
$('#fits').addEventListener('change', e => { const v = e.target.value.trim().replace(',', '.'); if (v !== '' && !(isFinite(+v) && Math.abs(+v) <= 2)) { toast('Enter the clearance per side in mm, for example 0.2'); e.target.value = P.settings.fits[e.target.dataset.fit] ?? ''; return; } P.settings.fits[e.target.dataset.fit] = v; commit(); updVarVals(); buildActive(); });
$('#sPrinter').onchange = e => { const n = e.target.value; P.printer = n === 'custom' ? { name: 'Custom printer', dims: [...P.printer.dims] } : { name: n, dims: PRINTERS[n] }; setSpace(); commit(); renderVars(); renderCheck(); };
$('#sBed').onchange = e => { const n = e.target.value.split(/[x×*, ]+/).map(Number).filter(v => v > 0); if (n.length === 3) { P.printer.dims = n; setSpace(); commit(); renderCheck(); } else toast('Enter the build volume as X × Y × Z in mm'); };
function convertPart(p, u) {
  if ((p.doc.units || 'mm') === u) return; convertDoc(p.doc, u);
}
function setUnits(u) {
  P.units = u; let form = false; for (const p of P.parts) if (p.doc?.features) { if ((p.doc.units || 'mm') !== u && (p.doc.vars.length || P.settings.fits.shared.length)) form = true; convertPart(p, u); }
  $('#stUnit').textContent = UL(); commit(); renderVars(); renderProps(); toast(`Now in ${u === 'in' ? 'inches' : 'millimetres'}. Real sizes did not change` + (form ? '. Variables keep their own numbers' : '')); setMode(mode); if (mode === 'part') { renderCheck(); buildActive(); }
}
$('#sUnits').onchange = e => setUnits(e.target.value); $('#stUnit').onclick = () => setUnits(P.units === 'in' ? 'mm' : 'in');
$('#sPU').onchange = e => { convertPart(part(), e.target.value); commit(); renderProps(); buildActive(); toast('This part is now in ' + (e.target.value === 'in' ? 'inches' : 'millimetres') + '. Its real size did not change'); };
$('#sQual').onchange = e => { doc().quality = e.target.value; commit(); buildActive(); };

// ---------------- check (mass, print fit) ----------------
function massOf(st, mat, infill) {
  if (!st) return null; const d = (MATERIALS[mat] || MATERIALS.PLA).d;
  const shell = Math.min(st.volume, st.area * 0.9); const v = shell + (st.volume - shell) * infill / 100; // mm³ of plastic
  const g = d * v / 1000; return { g, m: v / 1000 / 0.024053 / 100, solidG: d * st.volume / 1000 };
}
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
  <div class="f"><label for="cMat">Material</label><select id="cMat">${Object.keys(MATERIALS).map(m => `<option ${pt.material === m ? 'selected' : ''}>${m}</option>`).join('')}</select><div class="hint">${esc((MATERIALS[pt.material] || {}).note || '')}</div></div>
  <div class="f"><label for="cDown">Print with</label><select id="cDown">${[['', 'Bottom down, as drawn'], ['front', 'Front side down'], ['back', 'Back side down'], ['left', 'Left side down'], ['right', 'Right side down'], ['top', 'Top side down']].map(o => `<option value="${o[0]}" ${(pt.down || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>${pt.note ? `<div class="hint">${esc(pt.note)}</div>` : ''}</div>
  <div class="f"><label for="cCol">Colour</label><input id="cCol" type="color" value="${esc(pt.color)}" style="padding:3px"></div>
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 14px"><button class="btn" id="cDupP">Duplicate part</button><button class="btn" id="cDelP" style="color:var(--cut)" ${P.parts.length < 2 ? 'disabled' : ''}>Delete part</button></div>
  <h2>Print check · ${esc(P.printer.name)}</h2>`;
  if (!st) { h += '<p class="empty">No solid to check yet.</p>'; $('#check').innerHTML = h; return; }
  const tn = turnedOut(out, pt.down), tb = tn.stats.bb;
  const sx = st.bb.max[0] - st.bb.min[0], sy = st.bb.max[1] - st.bb.min[1], sz = st.bb.max[2] - st.bb.min[2];
  const [BX, BY, BZ] = P.printer.dims; const [px, py, pz] = [0, 1, 2].map(i => tb.max[i] - tb.min[i]), fits = (px <= BX && py <= BY || px <= BY && py <= BX) && pz <= BZ; const fitsRot = Math.hypot(px, py) <= Math.hypot(BX, BY) && pz <= BZ && !fits && Math.min(px, py) <= Math.min(BX, BY);
  const below = !pt.down && st.bb.min[2] < -0.01; const oh = overhangShare(tn);
  const issues = [];
  if (!fits) issues.push(fitsRot ? 'Too big for the plate straight on; it may fit turned diagonally.' : `Larger than the ${BX} × ${BY} × ${BZ} mm build volume. Split it with Plane cut.`);
  if (below) issues.push(`Part goes ${fx(-st.bb.min[2], 2)} mm below the plate. Slicers drop it to the plate on import, so the lowest point becomes the first layer.`);
  if (st.parts > 1) issues.push(`${st.parts} separate bodies — they will print as loose pieces.`);
  if (oh > 0.04) issues.push(`${fx(oh * 100, 0)}% of the surface overhangs more than 45° and will need supports or reorienting. Turn on Overhangs to see where.`);
  const pn = esc(P.printer.name); h += `<div class="verdict ${!fits ? 'bad' : issues.length ? 'mid' : 'good'}">${!fits ? `Does not fit the ${pn} as it is.` : issues.length ? `Fits the ${pn}, with notes below.` : `Fits the ${pn} and prints without supports in this orientation.`}</div>`;
  if (issues.length) h += `<ul class="note" style="padding-left:18px;margin:0 0 10px">${issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;
  const m = massOf(st, pt.material, S.infill);
  h += `<dl class="stats"><dt>Size X × Y × Z</dt><dd>${L(sx)} × ${L(sy)} × ${L(sz)} ${UL()}</dd><dt>Volume</dt><dd>${fx(st.volume / 1000, 2)} cm³</dd><dt>Surface area</dt><dd>${fx(st.area / 100, 1)} cm²</dd>
  <dt>Mass if solid</dt><dd>${fx(m.solidG, 1)} g</dd><dt>Printed mass (est.)</dt><dd>${fx(m.g, 1)} g</dd><dt>Filament (est.)</dt><dd>${fx(m.m, 2)} m</dd><dt>Cost (est.)</dt><dd>${fx(m.g / 1000 * S.costKg, 2)} ${esc(S.currency)}</dd>
  <dt>Overhang area</dt><dd>${fx(oh * 100, 0)} %</dd><dt>Triangles</dt><dd>${st.tris.toLocaleString()}</dd>${st.genus != null ? `<dt>Through-holes (genus)</dt><dd>${st.genus}</dd>` : ''}</dl>
  <p class="note">The estimate assumes about 0.9 mm of solid walls plus ${S.infill}% infill and a typical density of ${(MATERIALS[pt.material] || MATERIALS.PLA).d} g/cm³ (check your spool). Your slicer gives the real figure. Change infill and cost in the BOM tab.</p>`;
  const errs = Object.entries(out.errors || {}).filter(([k]) => fOf(k)); const vErr = Object.entries(out.varErrors || {});
  if (errs.length || vErr.length) h += `<h2 style="margin-top:14px">Problems</h2>${vErr.map(([k, v]) => `<div class="errbox">Variable ${esc(k)}: ${esc(v)}</div>`).join('')}${errs.map(([k, v]) => `<div class="errbox"><b>${esc(fOf(k).name)}</b>: ${esc(v)}</div>`).join('')}`;
  $('#check').innerHTML = h;
}
$('#check').addEventListener('input', e => { const pt = part(); if (e.target.id === 'cName') { pt.name = e.target.value; renderPartSel(); } if (e.target.id === 'cNo') pt.partNo = e.target.value; if (e.target.id === 'cCol') { pt.color = e.target.value; renderPartView(); } });
$('#check').addEventListener('change', e => { const pt = part(); if (e.target.id === 'cDown') { pt.down = e.target.value; renderCheck(); } if (e.target.id === 'cMat') { pt.material = e.target.value; renderCheck(); } commit(); });
$('#check').addEventListener('click', e => {
  const pt = part();
  if (e.target.id === 'cDupP') { const c = JSON.parse(JSON.stringify(pt)); c.id = uid(); c.name = pt.name + ' copy'; if (blobs[pt.id]) blobs[c.id] = blobs[pt.id]; for (const f of c.doc?.features || []) { const old = f.id; f.id = uid(); if (blobs[old]) blobs[f.id] = blobs[old]; for (const g of c.doc.features) if (g.p.ref === old) g.p.ref = f.id; } P.parts.push(c); setActive(c.id); }
  if (e.target.id === 'cDelP' && P.parts.length > 1) { const used = P.asm.items.filter(i => i.part === pt.id).length; P.parts = P.parts.filter(p => p !== pt); P.asm.items = P.asm.items.filter(i => i.part !== pt.id); toast(`Deleted ${pt.name}${used ? ` and ${used} assembly placement${used > 1 ? 's' : ''}` : ''}. Undo brings it back.`); setActive(P.parts[0].id); }
});

// ---------------- ribbon: every everyday tool one tap away ----------------
const RIB = {
  part: [[['a:sk', 'sketchV', 'Sketch'], ['a:sk', 'boss', 'Extruded boss'], ['a:sketchcut', 'cutx', 'Extruded cut'], ['f:revolve', 'revolve', 'Revolve'], ['f:sweep', 'sweep', 'Sweep'], ['f:loft', 'loft', 'Loft'], ['a:outline', 'outline', 'Use outline'], ['a:text', 'text', 'Text']], [['a:hole', 'hole', 'Hole'], ['f:thread', 'thread', 'Thread'], ['f:insert', 'insert', 'Insert hole']], [['e:fillet', 'fillet', 'Fillet'], ['e:chamfer', 'chamfer', 'Chamfer'], ['f:shell', 'shell', 'Shell'], ['f:draft', 'draft', 'Draft'], ['f:rib', 'rib', 'Rib']], [['f:lpattern', 'lpattern', 'Linear pattern'], ['f:cpattern', 'cpattern', 'Circular pattern'], ['f:mirror', 'mirror', 'Mirror'], ['a:plane', 'plane', 'Plane']], [['f:box', 'box', 'Box'], ['f:cylinder', 'cylinder', 'Cylinder'], ['c:bAdd', 'scale', 'All tools']]],
  asm: [[['c:bIns', 'insertC', 'Insert part'], ['c:tMove', 'moveV', 'Move']], [['m:face', 'faceM', 'Coincident'], ['m:axis', 'axisM', 'Concentric'], ['m:par', 'parM', 'Parallel'], ['m:ang', 'angM', 'Angle'], ['m:width', 'widthM', 'Width'], ['m:lock', 'lockM', 'Lock'], ['m:screw', 'thread', 'Screw']], [['s:hide', 'eyeOff', 'Hide'], ['s:glass', 'glassV', 'Transparent'], ['s:iso', 'soloV', 'Isolate'], ['s:lin', 'lpattern', 'Pattern']], [['c:iChk', 'clash', 'Interference'], ['c:tMeas', 'measureV', 'Measure']]],
  dwg: [[['c:dAddDim', 'dimV', 'Smart dimension'], ['c:dAddDet', 'detailV', 'Detail view'], ['c:dAddG', 'frameV', 'Tolerance frame'], ['c:dAddD', 'datumV', 'Datum']], [['c:dPdf', 'pdfV', 'Save PDF']]], bom: []
};
function ribbon() { const r = $('#ribbon'), G = RIB[mode] || []; r.style.display = G.length ? '' : 'none'; r.innerHTML = G.map(g => `<div class="rg">${g.map(([k, i, l]) => `<button data-r="${k}">${icon(i, '')}<span>${l}</span></button>`).join('')}</div>`).join(''); }
$('#ribbon').onclick = e => {
  const b = e.target.closest('[data-r]'); if (!b) return; const [k, v] = b.dataset.r.split(':'), l = b.textContent;
  if (k === 'c') { const t = $('#' + v); if (t) t.click(); else toast('Open the panel below first'); return; } if (k === 's') { const t = $(`[data-as="${v}"]`); if (t) t.click(); else toast('Tap a component first'); return; } if (k === 'm') { const t = $(`[data-mate="${v}"]`); if (t) t.click(); if (narrow()) showTab('inst'); return; }
  if (part().kind === 'mesh') { toast('Make the imported body editable first'); return; } if (k === 'a') { askPlane(v, l); return; }
  if (k === 'e' && tapAt?.edge) { tapDo(v, { hit: tapAt }); return; } if (k === 'e' || ['shell', 'draft', 'rib', 'lpattern', 'cpattern', 'mirror'].includes(v)) { if (!doc().features.length) { toast('Make a solid first'); return; } }
  if (v === 'revolve') { const f = addFeature('revolve', { sk: { shape: 'sketch', ents: [] } }, true); buildActive().then(() => editSketch(f, true)); return; } addFeature(v);
};
for (const [k, i] of [['iso', 'isoV'], ['top', 'topV'], ['front', 'frontV'], ['right', 'rightV'], ['fit', 'fitV']]) { const b = $(`.tools [data-v=${k}]`); b.innerHTML = icon(i, '') + `<span>${b.textContent}</span>`; }
for (const [k, i] of [['tSec', 'sectionV'], ['tMeas', 'measureV'], ['tOver', 'overV'], ['tEdge', 'edgesV'], ['tXray', 'glassV'], ['tMove', 'moveV'], ['tPlanes', 'planesV'], ['tBed', 'bedV']]) { const b = $('#' + k); b.innerHTML = icon(i, '') + `<span>${b.textContent}</span>`; }

// ---------------- viewport tools ----------------
$('.tools').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b && V) V.view(b.dataset.v); });
let secOn = false, secAxis = 'Z';
$('#tSec').onclick = () => { secOn = !secOn; $('#tSec').classList.toggle('on', secOn); $('#secbar').classList.toggle('show', secOn); updSection(true); };
$('#secAx').onclick = e => { const b = e.target.closest('button'); if (!b) return; secAxis = b.dataset.a; for (const c of $('#secAx').children) c.classList.toggle('on', c === b); updSection(true); };
$('#secPos').oninput = () => updSection(true); $('#secFlip').onchange = () => updSection(true);
function updSection(redraw) {
  if (!V) return; const b = V.bounds(); const i = { X: 0, Y: 1, Z: 2 }[secAxis];
  const lo = b.isEmpty() ? 0 : b.min.getComponent(i), hi = b.isEmpty() ? 1 : b.max.getComponent(i);
  const pos = lo + (hi - lo) * $('#secPos').value / 1000; $('#secVal').textContent = `${secAxis} = ${L(pos, 2)} ${UL()}`;
  const was = V.clipOn; V.setSection(secOn, secAxis, pos, $('#secFlip').checked);
  if (redraw || was !== secOn) { mode === 'asm' ? renderAsm() : renderPartView(); }
}
$('#tEdge').onclick = () => { V.showEdges = !V.showEdges; $('#tEdge').classList.toggle('on', V.showEdges); mode === 'asm' ? renderAsm() : renderPartView(); };
$('#tOver').onclick = () => { V.overhang = !V.overhang; $('#tOver').classList.toggle('on', V.overhang); mode === 'asm' ? renderAsm() : renderPartView(); };
let measOn = false, measPts = [];
$('#tMeas').onclick = () => { measOn = !measOn; $('#tMeas').classList.toggle('on', measOn); measReset(); if (measOn) { $('#measBox').classList.add('show'); $('#measBox').textContent = 'Tap a face, an edge or a corner.'; tapbar(null); } drawDims(); };
function measReset() { measPts = []; measPk = []; V?.clearMeasure(); if (!measOn) $('#measBox').classList.remove('show'); }
if (V) V.onPick = hit => {
  closeDim();
  if (measOn) { if (hit && !hit.plane) measureTap(hit); return; }
  if (mode === 'part') {
    if (want && hit?.plane) { if (want === 'outline') { toast('Tap a flat face of the solid'); return; } tapDo(endWant(), { plane: hit.plane, name: hit.name }); return; }
    if (hit?.plane) { if (pickFor?.k === 'on') { const f = fOf(pickFor.id); setOnPlane(f, hit.plane); pickFor = null; commit(); renderProps(); buildActive(); return; } if (/^pl:/.test(hit.plane)) { sel = hit.plane.slice(3); renderTree(); renderProps(); } tapbar({ plane: hit.plane, name: hit.name }); return; }
    const f = fOf(sel), u = doc()?.units === 'in' ? 25.4 : 1, q = hit && [hit.point.x / u, hit.point.y / u, hit.point.z / u].map(v => +v.toFixed(4));
    if (pickFor) { const g = fOf(pickFor.id); if (!hit || !g) return; if (pickFor.k === 'on') g.p.on = { face: q }; else g.p.to = q; pickFor = null; commit(); renderProps(); buildActive(); return; }
    if (hit && picking(f)) {
      f.p.picks = f.p.picks || []; const near = activeOut?.engine === 'exact' ? -1 : f.p.picks.findIndex(p0 => { const p = Array.isArray(p0) ? p0 : p0.mid; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 3 / u; });
      if (near >= 0) f.p.picks.splice(near, 1); else f.p.picks.push(q); commit(); renderProps(); buildActive(); return;
    }
    if (!hit) { tapbar(null); if (sel) { sel = null; renderTree(); renderProps(); buildActive(); } return; }
    if (part().kind !== 'mesh' && activeOut?.engine === 'exact') probeTap(hit, q); return;
  }
  if (mode === 'asm') { if (mateState) { mateClick(hit); return; } asmSel = hit ? hit.object.userData.id : null; renderAsm(); asmBar(); }
};

// ---------------- assembly ----------------
let mateState = null;
// suppressed components are left out of everything: view, mates, interference, mass, parts list and exports. Hidden ones are only not drawn.
const active = () => P.asm.items.filter(i => !i.sup);
// a length typed into a display-unit box, in mm: accepts sums and units, e.g. 1in + 3
const lenOf = s => { try { const v = evalExpr(s, resolveVars([], P.settings.fits, P.units).scope); return isFinite(v) ? v * UF() : NaN; } catch (e) { return NaN; } };
const mat4 = it => new THREE.Matrix4().compose(new THREE.Vector3(+it.x || 0, +it.y || 0, +it.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler((+it.rx || 0) * Math.PI / 180, (+it.ry || 0) * Math.PI / 180, (+it.rz || 0) * Math.PI / 180, 'ZYX')), new THREE.Vector3(1, 1, 1));
let asmSeq = 0;
async function asmGeos(items) {
  const res = [], all = new Set(items.map(i => i.part)).size, seen = new Set();
  for (const it of items) { if (!seen.has(it.part)) { seen.add(it.part); const p0 = P.parts.find(p => p.id === it.part), c0 = p0 && (cache[ck(p0, it.cfg) + '~'] || cache[ck(p0, it.cfg)]); if (all > 2 && mode === 'asm' && c0?.key !== (p0 && keyOf(p0, it.cfg))) setStatus(`Building part ${seen.size} of ${new Set(items.map(i => i.part)).size}…`, 'busy'); }
    const pt = P.parts.find(p => p.id === it.part); if (!pt) continue;
    try { const out = await outFor(pt, it.cfg, plainOn()); const g = geoFor(pt, out, it.cfg, plainOn()); if (g) res.push({ it, pt, g }); } catch (e) { if (e.message !== 'cancelled') toast(pt.name + ': ' + e.message); }
  }
  return res;
}
$('#cThr').onchange = e => { P.settings.realThreads = e.target.checked; projCache = null; commit(); renderAsm(); };
async function renderAsm() {
  $('#cThr').checked = !!P.settings.realThreads;
  renderComp(); renderInst(); renderMates(); renderMates();
  if (!V || mode !== 'asm') return; const my = ++asmSeq;
  const slow = setTimeout(() => setStatus('Building parts…', 'busy'), 180);
  const full = await asmGeos(active()); clearTimeout(slow); if (my !== asmSeq || mode !== 'asm') return; const list = full.filter(q => !q.it.hide);
  const k = +$('#explode').value / 100; let ctr = new THREE.Vector3();
  const boxes = list.map(({ it, g }) => g.geo.boundingBox.clone().applyMatrix4(mat4(it)));
  if (k) { const all = new THREE.Box3(); boxes.forEach(b => all.union(b)); ctr = all.getCenter(new THREE.Vector3()); }
  V.setItems(list.map(({ it, pt, g }, i) => { const m = mat4(it); if (k) { const off = boxes[i].getCenter(new THREE.Vector3()).sub(ctr).multiplyScalar(k * 1.5); m.premultiply(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z)); } return { id: it.id, geo: g.geo, edges: g.edges, color: pt.color, matrix: m, sel: it.id === asmSel, glass: it.glass }; }));
  const all = new THREE.Box3(); boxes.forEach(b => all.union(b));
  $('#stDims').textContent = all.isEmpty() ? 'Empty assembly' : `${L(all.max.x - all.min.x)} × ${L(all.max.y - all.min.y)} × ${L(all.max.z - all.min.z)} ${UL()}`;
  const bad = P.parts.filter(p => active().some(i => i.part === p.id && partErr(p, i.cfg))); renderComp();
  setStatus(bad.length ? `Problem in ${bad.map(p => p.name).join(', ')}` : `${P.asm.items.length} component${P.asm.items.length === 1 ? '' : 's'} · ${new Set(P.asm.items.map(i => i.part)).size} unique parts`, bad.length ? 'bad' : '');
  { const h = P.asm.items.filter(i => i.hide && !i.sup).length; $('#stHid').textContent = h ? `${h} hidden · ${P.asm.before ? 'Exit isolate' : 'Show all'}` : ''; $('#stHid').style.display = h ? '' : 'none'; }
  if (needFit) { needFit = false; V.view('iso'); }
}
const partErr = (pt, cfg) => { const o = (cache[ck(pt, cfg) + '~'] || cache[ck(pt, cfg)])?.out; return !!(o && Object.keys(o.errors || {}).length); };
function renderComp() {
  $('#insSel').innerHTML = P.parts.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  const cnt = {};
  $('#compList').innerHTML = P.asm.items.length ? P.asm.items.map(it => { const pt = P.parts.find(p => p.id === it.part); if (!pt) return ''; cnt[pt.id] = (cnt[pt.id] || 0) + 1; return `<li data-id="${it.id}" class="${it.id === asmSel ? 'sel' : ''} ${it.hide || it.sup ? 'dim' : ''}"><button class="ib eye" data-eye="${it.id}" aria-label="${it.hide ? 'Show' : 'Hide'}" ${it.sup ? 'disabled' : ''}>${icon(it.hide || it.sup ? 'eyeOff' : 'eye', '')}</button><span class="swatch" style="background:${esc(pt.color)}"></span><span class="nm">${esc(cfgLabel(pt, it.cfg))} &lt;${cnt[pt.id]}&gt;${partErr(pt, it.cfg) ? `<br><span style="color:var(--cut);font-size:12px">Problem in this part. Open it to fix</span>` : ''}</span><span class="q">${it.sup ? 'suppressed' : [it.fixed ? 'fixed' : '', it.glass ? 'transparent' : ''].filter(Boolean).join(', ') || `${L(it.x, 0)}, ${L(it.y, 0)}, ${L(it.z, 0)}`}</span></li>`; }).join('') : '<p class="empty">No components. Pick a part and press Insert.</p>';
}
$('#compList').onclick = e => { const eye = e.target.closest('[data-eye]'); if (eye) { const it = P.asm.items.find(i => i.id === eye.dataset.eye); it.hide = !it.hide; commit(); renderAsm(); return; } const li = e.target.closest('li[data-id]'); if (!li) return; asmSel = li.dataset.id; renderAsm(); if (narrow()) showTab('inst'); };
$('#bIns').onclick = () => { const it = { id: uid(), part: $('#insSel').value, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }; P.asm.items.push(it); asmSel = it.id; commit(); renderAsm(); };
$('#explode').oninput = () => renderAsm();
function renderInst() {
  const it = P.asm.items.find(i => i.id === asmSel); const box = $('#instProps');
  if (!it) { box.innerHTML = '<h2>Placement</h2><p class="note">Tap a component in the list or in the 3D view.</p>'; }
  else {
    const ipt = P.parts.find(p => p.id === it.part);
    box.innerHTML = `<h2>Placement</h2><div class="f"><label for="iPart">Part</label><select id="iPart">${P.parts.map(p => `<option value="${esc(p.id)}" ${p.id === it.part ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
    ${ipt && cfgs(ipt).length > 1 ? `<div class="f"><label for="iCfg">Configuration</label><select id="iCfg">${cfgs(ipt).map(c => `<option ${c === (it.cfg || activeCfg(ipt)) ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>` : ''}
    <div class="grp">Position (${UL()})</div><div class="trio">${['x', 'y', 'z'].map(k => `<input data-i="${k}" inputmode="decimal" value="${+(it[k] / UF()).toFixed(5)}" aria-label="${k}">`).join('')}</div>
    <div class="grp">Rotation ° (X, then Y, then Z)</div><div class="trio">${['rx', 'ry', 'rz'].map(k => `<input data-i="${k}" inputmode="decimal" value="${+it[k]}" aria-label="${k}">`).join('')}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button class="btn" id="iDrop">Drop to plate</button><button class="btn" id="iEdit">Edit part</button><button class="btn" id="iDup">Duplicate</button><button class="btn" id="iDel" style="color:var(--cut)">Remove</button></div>`;
  }
  box.innerHTML += asmExtras(it);
  $('#interf').innerHTML = `<h2>Interference</h2><button class="btn" id="iChk">Check interference</button><div id="iRes"></div><p class="note">Finds solid overlap between components. Matching threads show as overlap because the threads are not phase-matched.</p>`;
}
$('#instProps').addEventListener('input', e => { const it = P.asm.items.find(i => i.id === asmSel); const k = e.target.dataset.i; if (!it || !k) return; const pos = ['x', 'y', 'z'].includes(k), v = pos ? lenOf(e.target.value) : parseFloat(e.target.value); if (isFinite(v)) { it[k] = v; clearTimeout(typeT); typeT = setTimeout(async () => { const list = await asmGeos(active()); if (list.length) { renderAsmView(list); } }, 120); } });
let typeT = 0; const renderAsmView = () => { applyPats(); for (const g of V.content.children) { const q = P.asm.items.find(i => i.id === g.userData.id); if (q) { g.matrix.copy(mat4(q)); g.updateMatrixWorld(true); } } V.render(); };
$('#instProps').addEventListener('change', e => { const it = P.asm.items.find(i => i.id === asmSel); if (!it) return; if (e.target.id === 'iPart') { it.part = e.target.value; delete it.cfg; renderAsm(); } if (e.target.id === 'iCfg') { it.cfg = e.target.value; renderAsm(); } applyPats(); commit(); });
$('#instProps').addEventListener('click', async e => {
  const it = P.asm.items.find(i => i.id === asmSel); if (!it) return;
  if (e.target.id === 'iDel') { P.asm.items = P.asm.items.filter(i => i !== it); P.asm.mates = (P.asm.mates || []).filter(m => m.mov.item !== it.id && m.fix.item !== it.id); asmSel = null; commit(); renderAsm(); }
  if (e.target.id === 'iDup') { const c = { ...it, id: uid(), x: +it.x + 10 * UF() }; delete c.pat; delete c.fixed; P.asm.items.push(c); asmSel = c.id; commit(); renderAsm(); }
  if (await asmAction(e, it)) return;
  if (e.target.id === 'iEdit') { setActive(it.part); setMode('part'); }
  if (e.target.id === 'iDrop') { const pt = P.parts.find(p => p.id === it.part); const g = geoFor(pt, await outFor(pt, it.cfg), it.cfg); if (!g) return; const b = g.geo.boundingBox.clone().applyMatrix4(mat4(it)); it.z = +(+it.z - b.min.z).toFixed(4); commit(); renderAsm(); }
});
// ---------------- mates ----------------
function renderMates() {
  const ms = P.asm.mates || (P.asm.mates = []); const nm = id => { const it = P.asm.items.find(i => i.id === id); const pt = it && P.parts.find(p => p.id === it.part); return pt ? pt.name : '(removed)'; };
  $('#mates').innerHTML = `<h2>Mates</h2><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn ${mateState?.type === 'face' ? 'on' : ''}" data-mate="face">Face to face</button><button class="btn ${mateState?.type === 'axis' ? 'on' : ''}" data-mate="axis">Concentric</button><button class="btn ${mateState?.type === 'par' ? 'on' : ''}" data-mate="par">Parallel</button><button class="btn ${mateState?.type === 'ang' ? 'on' : ''}" data-mate="ang">Angle</button><button class="btn ${mateState?.type === 'width' ? 'on' : ''}" data-mate="width">Width</button><button class="btn ${mateState?.type === 'lock' ? 'on' : ''}" data-mate="lock">Lock</button><button class="btn ${mateState?.type === 'screw' ? 'on' : ''}" data-mate="screw">Screw</button>${ms.length ? '<button class="btn" id="mApply">Re-apply all</button>' : ''}</div>
  ${mateState ? `<div class="verdict mid" style="margin:8px 0">${mateState.type === 'width' ? ['Tap one side of the part to move.', 'Tap its opposite side.', 'Tap one side of the slot or gap it goes in.', 'Tap the opposite side of that slot.'][mateState.steps?.length || 0] : mateState.type === 'lock' ? (mateState.mov ? 'Tap the part to hold on to.' : 'Tap the part to lock.') : mateState.mov ? 'Now tap a ' + ({ face: 'flat face', axis: 'round face', screw: 'round face' }[mateState.type] || 'face') + ' on the part that stays put.' : 'Tap a ' + ({ face: 'flat face', axis: 'round face (hole, shaft, boss)', screw: 'round face of the screw' }[mateState.type] || 'face') + ' on the part to move.'} <a href="#" id="mCancel">Cancel</a></div>` : ''}
  ${ms.length ? '<ul class="pairs">' + ms.map((m, i) => `<li style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span style="flex:1;min-width:140px">${{ face: 'Face', axis: 'Concentric', par: 'Parallel', ang: 'Angle', width: 'Width', lock: 'Lock', screw: 'Screw' }[m.type]}: ${esc(nm(m.mov.item))} → ${esc(nm(m.fix.item))}${m.bad ? `<br><span style="color:var(--cut)">${esc(m.bad)}</span>` : ''}</span>${m.type === 'ang' ? `<input data-mang="${i}" value="${m.ang ?? 90}" inputmode="decimal" aria-label="Angle in degrees" title="Angle °" style="width:70px;height:44px;border:1px solid var(--line);background:var(--panel2);border-radius:6px;padding:0 6px">` : ''}${m.type === 'screw' ? `<input data-mpit="${i}" value="${+(m.pitch / UF()).toFixed(4)}" inputmode="decimal" aria-label="Travel per turn" title="Travel per turn (${UL()})" class="mli" style="width:70px">` : ''}${m.type === 'face' && !m.lim ? `<input data-moff="${i}" value="${+(m.off / UF()).toFixed(4)}" inputmode="decimal" aria-label="Offset" title="Offset (${UL()})" style="width:70px;height:34px;border:1px solid var(--line);background:var(--panel2);border-radius:6px;padding:0 6px">` : ''}${m.type === 'lock' ? '' : `<button class="btn" data-mflip="${i}" style="height:34px" title="Flip direction">Flip</button>`}<button class="ib" data-mdel="${i}" aria-label="Delete mate">✕</button>${m.type === 'face' ? `<label class="note" style="flex:1 0 100%;display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" data-mlim="${i}" ${m.lim ? 'checked' : ''} style="width:22px;height:22px"> Can slide between two limits</label>${m.lim ? `<div style="flex:1 0 100%;display:grid;grid-template-columns:70px 1fr 70px 52px;gap:6px;align-items:center"><input data-mlo="${i}" inputmode="decimal" value="${+(m.lim[0] / UF()).toFixed(4)}" aria-label="Lowest offset" class="mli"><input type="range" data-mrun="${i}" min="0" max="1000" value="${Math.round(1000 * (m.off - m.lim[0]) / ((m.lim[1] - m.lim[0]) || 1))}" aria-label="Position" style="width:100%;height:44px"><input data-mhi="${i}" inputmode="decimal" value="${+(m.lim[1] / UF()).toFixed(4)}" aria-label="Highest offset" class="mli"><button class="btn" data-mplay="${i}" style="height:44px">Play</button></div>` : ''}` : ''}</li>`).join('') + '</ul>' : '<p class="note">Mates snap one part to another. They move the first part you tap and follow when sizes change. Bolt in a hole: Concentric, then Face to face.</p>'}`;
}
function localRef(hit) {
  const it = P.asm.items.find(i => i.id === hit.object.userData.id); if (!it) return null;
  const inv = mat4(it).invert(); const pL = hit.point.clone().applyMatrix4(inv); const nL = hit.face.normal.clone().normalize();
  return { it, pL, nL, tri: hit.faceIndex };
}
function cylAxis(it, tri) {
  const pt = P.parts.find(p => p.id === it.part); const g = geoCache[ck(pt, it.cfg) + (plainOn() && hasThread(pt) ? '~' : '')]; if (!g) return null;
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
  const m3 = new THREE.Matrix3().set(Sxx, Sxy, Sx, Sxy, Syy, Sy, Sx, Sy, n).invert(); const sol = new THREE.Vector3(Sxz, Syz, Sz).applyMatrix3(m3);
  const cx = sol.x / 2, cy = sol.y / 2; const c = u.clone().multiplyScalar(cx).add(w.clone().multiplyScalar(cy));
  return { c, d };
}
async function mateClick(hit) {
  if (!hit) return; const r = localRef(hit); if (!r) return;
  if (mateState.type === 'lock') { if (!mateState.mov) { mateState.mov = { item: r.it.id }; renderMates(); return; } if (r.it.id === mateState.mov.item) { toast('Pick a different component'); return; } const A = P.asm.items.find(i => i.id === mateState.mov.item); P.asm.mates.push({ id: uid(), type: 'lock', mov: mateState.mov, fix: { item: r.it.id }, rel: mat4(r.it).invert().multiply(mat4(A)).toArray() }); mateState = null; await solveMates(); return; }
  let ref = { item: r.it.id, p: r.pL.toArray(), n: r.nL.toArray() }; const mp = P.parts.find(p => p.id === r.it.part); let ex = null;
  if (mp.kind !== 'mesh') try { ex = await K.call({ kind: 'faceRef', doc: docS(mp, r.it.cfg), meshes: meshesFor(mp.doc), pick: ref.p }); } catch (e) { toast(e.message); return; }
  if (!mateState) return; const FX = ex?.face;
  if (FX) { if (['face', 'width'].includes(mateState.type) && FX.type !== 'plane') { toast('That face is not flat. Tap a flat face.'); return; } if (['axis', 'screw'].includes(mateState.type) && FX.type !== 'axis') { toast('That face has no axis. Tap a round face: a hole, shaft or boss.'); return; } if (!FX.n) { toast('Tap a flat or round face'); return; } ref = { item: r.it.id, p: FX.p, n: FX.n, pick: FX.ref }; }
  else if (['axis', 'screw'].includes(mateState.type)) { const ax = cylAxis(r.it, r.tri); if (!ax) { toast('That face is flat. Click a round face: a hole, shaft or boss.'); return; } ref = { item: r.it.id, p: ax.c.toArray(), n: ax.d.toArray() }; }
  if (mateState.type === 'width') {
    const S = mateState.steps = mateState.steps || [], prev = S.length % 2 ? S[S.length - 1] : null;
    if (prev && (prev.item !== ref.item || Math.abs(prev.n.reduce((s, v, i) => s + v * ref.n[i], 0)) < 0.9999)) { toast('Tap the parallel face on the same component'); return; } if (S.length === 2 && ref.item === S[0].item) { toast('Now tap a face on the other component'); return; }
    S.push(ref); if (S.length < 4) { renderMates(); return; } P.asm.mates.push({ id: uid(), type: 'width', mov: S[0], mov2: S[1], fix: S[2], fix2: S[3], off: 0, flip: false }); mateState = null; await solveMates(); return;
  }
  if (!mateState.mov) { mateState.mov = ref; renderMates(); return; }
  if (ref.item === mateState.mov.item) { toast('Pick a face on a different component'); return; }
  const m = { id: uid(), type: mateState.type, mov: mateState.mov, fix: ref, off: 0, flip: false, ...(mateState.type === 'ang' ? { ang: 90 } : {}), ...(mateState.type === 'screw' ? { pitch: 2 * UF() } : {}) };
  P.asm.mates.push(m); mateState = null; await solveMates();
}
// how far a mate is from being met: [mm, degrees]
function mateErr(m) {
  const A = P.asm.items.find(i => i.id === m.mov.item), B = P.asm.items.find(i => i.id === m.fix.item); if (!A || !B || A.sup || B.sup || m.type === 'screw') return [0, 0]; if (m.type === 'lock') { const D = mat4(B).multiply(new THREE.Matrix4().fromArray(m.rel)).elements, E = mat4(A).elements; return [Math.max(...D.map((v, i) => Math.abs(v - E[i]))), 0]; } if (m.type === 'width') m = { ...m, mov: midOf(m.mov, m.mov2), fix: midOf(m.fix, m.fix2), off: 0 }; const w = (it, r) => { const M = mat4(it); return [new THREE.Vector3(...r.p).applyMatrix4(M), new THREE.Vector3(...r.n).transformDirection(M)]; }, [pa, na] = w(A, m.mov), [pb, nb] = w(B, m.fix), g = Math.acos(Math.min(1, Math.abs(na.dot(nb)))) * 180 / Math.PI, d = pa.sub(pb);
  if (m.type === 'ang') { const t = Math.abs(((m.ang ?? 90) % 180 + 180) % 180); return [0, Math.abs(g - Math.min(t, 180 - t))]; } if (m.type === 'par') return [0, g]; if (m.type === 'face' || m.type === 'width') return [Math.abs(d.dot(nb) - (m.off || 0)), g]; return [d.sub(nb.clone().multiplyScalar(d.dot(nb))).length(), g];
}
let mateSeq = 0;
async function solveMates(draw = true) {
  const ms = P.asm.mates || []; const my = ++mateSeq; if (ms.length) {
    for (const m of ms) { m.bad = ''; for (const s of [m.mov, m.mov2, m.fix, m.fix2]) { if (!s?.pick) continue; const it = P.asm.items.find(i => i.id === s.item), pt = it && P.parts.find(p => p.id === it.part); if (!pt || pt.kind === 'mesh' || it.sup) continue; const k = keyOf(pt, it.cfg); if (s.key === hash32(k)) continue; try { const r = await K.call({ kind: 'faceRef', doc: docS(pt, it.cfg), meshes: meshesFor(pt.doc), pick: s.pick }); if (my !== mateSeq) return; if (r.face?.n) { s.p = r.face.p; s.n = r.face.n; s.key = hash32(k); if (Array.isArray(s.pick)) s.pick = r.face.ref; } else if (!r.unavailable) m.bad = 'A face it used is gone. Delete this mate and make it again'; } catch (e) { return; } } }
    for (const m of ms) if (m.lim && m.limX) { const u = UF(), sc = resolveVars([], P.settings.fits).scope; try { m.lim = m.limX.map(x => evalExpr(x, sc)); } catch (e) { } }
    for (const m of ms) if (m.pitchX || m.relX) try { const v = evalExpr(m.pitchX || m.relX, resolveVars([], P.settings.fits).scope); if (m.pitchX) m.pitch = v; else m.rel[14] = v; } catch (e) { }
    const live = ms.filter(m => !m.bad); for (let i = 0; i < 40; i++) { for (const m of live) applyMate(m); if (live.every(m => { const e = mateErr(m); return e[0] < 1e-5 && e[1] < 1e-4; })) break; } for (const m of live) { const e = mateErr(m); if (e[0] > 1e-3 || e[1] > 0.01) m.bad = 'Cannot be met together with the others'; }
  }
  applyPats(); commit(); if (draw && mode === 'asm') renderAsm();
}
const hash32 = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = Math.imul(h, 33) ^ s.charCodeAt(i); return (h >>> 0).toString(36) + s.length; };
// the plane halfway between two parallel faces of one component
const midOf = (a, b) => ({ ...a, p: a.p.map((v, i) => (v + b.p[i]) / 2) });
function applyMate(m) {
  const A = P.asm.items.find(i => i.id === m.mov.item), B = P.asm.items.find(i => i.id === m.fix.item); if (!A || !B || A.sup || B.sup || A.fixed) return false;
  if (m.type === 'lock') { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), r = v => +(+v).toFixed(6); mat4(B).multiply(new THREE.Matrix4().fromArray(m.rel)).decompose(p, q, s); const e = new THREE.Euler().setFromQuaternion(q, 'ZYX'); Object.assign(A, { x: r(p.x), y: r(p.y), z: r(p.z), rx: r(e.x * 180 / Math.PI), ry: r(e.y * 180 / Math.PI), rz: r(e.z * 180 / Math.PI) }); return true; }
  if (m.type === 'screw') { // turning goes with travel: one turn per pitch
    const M = mat4(A), N = mat4(B), n = new THREE.Vector3(...m.fix.n).transformDirection(N), na = new THREE.Vector3(...m.mov.n).transformDirection(M), p = new THREE.Vector3(...m.mov.p).applyMatrix4(M), s = p.clone().sub(new THREE.Vector3(...m.fix.p).applyMatrix4(N)).dot(n);
    const side = v => { const u = new THREE.Vector3(...(Math.abs(v[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return u.addScaledVector(new THREE.Vector3(...v), -u.dot(new THREE.Vector3(...v))).normalize(); };
    const a = side(m.mov.n).transformDirection(M), b = side(m.fix.n).transformDirection(N), now = Math.atan2(new THREE.Vector3().crossVectors(b, a).dot(n), a.dot(b)), want = (m.flip ? -1 : 1) * 2 * Math.PI * s / m.pitch, q = new THREE.Quaternion().setFromAxisAngle(n, want - now).multiply(new THREE.Quaternion().setFromRotationMatrix(M));
    const T = p.sub(new THREE.Vector3(...m.mov.p).applyQuaternion(q)), e = new THREE.Euler().setFromQuaternion(q, 'ZYX'), r = v => +(+v).toFixed(6); Object.assign(A, { x: r(T.x), y: r(T.y), z: r(T.z), rx: r(e.x * 180 / Math.PI), ry: r(e.y * 180 / Math.PI), rz: r(e.z * 180 / Math.PI) }); return true;
  }
  if (m.type === 'width') m = { ...m, mov: midOf(m.mov, m.mov2), fix: midOf(m.fix, m.fix2), off: 0 };
  const MA = mat4(A), MB = mat4(B); const qA = new THREE.Quaternion().setFromRotationMatrix(MA), qB = new THREE.Quaternion().setFromRotationMatrix(MB);
  const nA = new THREE.Vector3(...m.mov.n).applyQuaternion(qA).normalize(), nB = new THREE.Vector3(...m.fix.n).applyQuaternion(qB).normalize();
  const pB = new THREE.Vector3(...m.fix.p).applyMatrix4(MB);
  if (m.type === 'ang') { let ax = new THREE.Vector3().crossVectors(nB, nA); if (ax.length() < 1e-6) ax.crossVectors(nB, Math.abs(nB.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)); ax.normalize(); const t = nB.clone().applyAxisAngle(ax, (m.ang ?? 90) * Math.PI / 180); if (m.flip) t.negate(); const [p0] = [new THREE.Vector3(...m.mov.p).applyMatrix4(MA)]; return turn(A, qA, nA, t, p0, m); }
  let target = m.type === 'face' ?  nB.clone().negate() : (nA.dot(nB) >= 0 ? nB.clone() : nB.clone().negate());
  if (m.flip) target.negate();
  if (m.type === 'par') return turn(A, qA, nA, target, new THREE.Vector3(...m.mov.p).applyMatrix4(MA), m);
  const q = new THREE.Quaternion().setFromUnitVectors(nA, target); const qN = q.multiply(qA);
  const T = new THREE.Vector3(+A.x, +A.y, +A.z); const pA = new THREE.Vector3(...m.mov.p).applyQuaternion(qN).add(T);
  if (m.type === 'face' || m.type === 'width') { const dist = nB.dot(pA.clone().sub(pB)); if (m.lim && drive !== m) m.off = +Math.max(Math.min(...m.lim), Math.min(Math.max(...m.lim), dist)).toFixed(6); T.add(nB.clone().multiplyScalar((m.off || 0) - dist)); }
  else { const dlt = pB.clone().sub(pA); const along = nB.clone().multiplyScalar(dlt.dot(nB)); T.add(dlt.sub(along)); }
  const e = new THREE.Euler().setFromQuaternion(qN, 'ZYX'); const r2 = v => +(+v).toFixed(6);
  Object.assign(A, { x: r2(T.x), y: r2(T.y), z: r2(T.z), rx: r2(e.x * 180 / Math.PI), ry: r2(e.y * 180 / Math.PI), rz: r2(e.z * 180 / Math.PI) });
  return true;
}
// turn a component about a point so direction n points along t
function turn(A, qA, n, t, p, m) { const q = new THREE.Quaternion().setFromUnitVectors(n, t).multiply(qA), T = p.clone().sub(new THREE.Vector3(...m.mov.p).applyQuaternion(q)), e = new THREE.Euler().setFromQuaternion(q, 'ZYX'), r = v => +(+v).toFixed(6); Object.assign(A, { x: r(T.x), y: r(T.y), z: r(T.z), rx: r(e.x * 180 / Math.PI), ry: r(e.y * 180 / Math.PI), rz: r(e.z * 180 / Math.PI) }); return true; }
// move parts without asking the engine: used while dragging, sliding and playing
let drive = null;
function relax() { const ms = (P.asm.mates || []).filter(m => !m.bad); for (let i = 0; i < 12; i++) { for (const m of ms) applyMate(m); if (ms.every(m => { const e = mateErr(m); return e[0] < 1e-4 && e[1] < 1e-3; })) break; } applyPats(); for (const g of V.content.children) { const it = P.asm.items.find(i => i.id === g.userData.id); if (it) { g.matrix.copy(mat4(it)); g.updateMatrixWorld(true); } } V.render(); }
function runTo(m, v) { drive = m; m.off = v; relax(); drive = null; }
let moveBase = null;
if (V) V.onMove = (id, d, done) => { const it = P.asm.items.find(i => i.id === id); if (!it) return; if (it.fixed || it.pat) { if (done) toast(it.fixed ? 'This component is fixed. Press Float first' : 'This copy follows its pattern'); return; } if (!moveBase || moveBase.id !== id) moveBase = { id, x: +it.x, y: +it.y, z: +it.z }; const r = v => Math.round(v * 100) / 100; it.x = r(moveBase.x + d.x); it.y = r(moveBase.y + d.y); it.z = r(moveBase.z + d.z); asmSel = id; const g = V.content.children.find(c => c.userData.id === id); if (P.asm.mates?.length) relax(); else if (g) { g.matrix.copy(mat4(it)); g.updateMatrixWorld(true); V.render(); } if (done) { moveBase = null; solveMates(); } };
$('#tMove').onclick = () => { V.moveMode = !V.moveMode; $('#tMove').classList.toggle('on', V.moveMode); if (V.moveMode) { $('#explode').value = 0; renderAsm(); toast('Drag a part to move it. Drag empty space to turn the view'); } };
$('#mates').addEventListener('click', e => {
  const b = e.target.closest('[data-mate]'); if (b) { mateState = mateState?.type === b.dataset.mate ? null : { type: b.dataset.mate }; $('#explode').value = 0; renderAsm(); renderMates(); return; }
  if (e.target.id === 'mCancel') { e.preventDefault(); mateState = null; renderMates(); return; }
  if (e.target.id === 'mApply') { for (const m of P.asm.mates) for (const s of [m.mov, m.mov2, m.fix, m.fix2]) if (s) delete s.key; solveMates(); return; }
  const pl = e.target.closest('[data-mplay]'); if (pl) { if (playing) { playing.stop = true; return; } const run = playing = {}; pl.textContent = 'Stop'; const done = () => { playing = null; const q = $(`[data-mplay="${pl.dataset.mplay}"]`); if (q) q.textContent = 'Play'; commit(); }; const m = P.asm.mates[+pl.dataset.mplay], [a, b] = m.lim, from = m.off, t0 = performance.now(), sl = $(`[data-mrun="${pl.dataset.mplay}"]`), D = 3600; const step = () => { const t = (performance.now() - t0) / D; if (run.stop && mode === 'asm') { done(); return; } if (t >= 1 || mode !== 'asm') { runTo(m, from); done(); return; } const s = (1 - Math.cos(t * 2 * Math.PI)) / 2; runTo(m, a + (b - a) * s); if (sl) sl.value = 1000 * s; requestAnimationFrame(step); }; step(); return; }
  const f = e.target.closest('[data-mflip]'); if (f) { const m = P.asm.mates[+f.dataset.mflip]; m.flip = !m.flip; solveMates(); return; }
  const d = e.target.closest('[data-mdel]'); if (d) { P.asm.mates.splice(+d.dataset.mdel, 1); commit(); renderMates(); }
});
$('#mates').addEventListener('input', e => { const i = e.target.dataset.mrun; if (i === undefined) return; const m = P.asm.mates[+i]; runTo(m, m.lim[0] + (m.lim[1] - m.lim[0]) * e.target.value / 1000); });
$('#mates').addEventListener('change', e => { const D = e.target.dataset; if (D.mrun !== undefined) { commit(); renderAsm(); return; } if (D.mlim !== undefined) { const m = P.asm.mates[+D.mlim]; if (e.target.checked) m.lim = [m.off || 0, (m.off || 0) + 20 * UF()]; else { delete m.lim; delete m.limX; } solveMates(); return; } if (D.mlo !== undefined || D.mhi !== undefined) { const m = P.asm.mates[+(D.mlo ?? D.mhi)], v = lenOf(e.target.value); if (isFinite(v)) { m.lim[D.mlo !== undefined ? 0 : 1] = v; delete m.limX; } solveMates(); return; } if (D.mpit !== undefined) { const v = lenOf(e.target.value); if (v > 0) { P.asm.mates[+D.mpit].pitch = v; delete P.asm.mates[+D.mpit].pitchX; solveMates(); } return; } const g = e.target.dataset.mang; if (g !== undefined) { const v = parseFloat(e.target.value); if (isFinite(v)) { P.asm.mates[+g].ang = v; solveMates(); } return; } const i = e.target.dataset.moff; if (i === undefined) return; const v = lenOf(e.target.value); if (!isFinite(v)) return; const m = P.asm.mates[+i]; m.off = v; solveMates(); });

// ---------------- hide, transparent, isolate, suppress, fix, patterns, mass ----------------
let allCopies = false;
function asmExtras(it) {
  const pats = P.asm.pats || []; let h = '';
  if (it) { const n = P.asm.items.filter(i => i.part === it.part).length;
    h += `<div class="grp">Show</div><div class="acts"><button class="btn" data-as="hide">${it.hide ? 'Show' : 'Hide'}</button><button class="btn ${it.glass ? 'on' : ''}" data-as="glass">Transparent</button><button class="btn" data-as="iso">Isolate</button><button class="btn ${it.sup ? 'on' : ''}" data-as="sup">${it.sup ? 'Unsuppress' : 'Suppress'}</button><button class="btn ${it.fixed ? 'on' : ''}" data-as="fix">${it.fixed ? 'Float' : 'Fix'}</button></div>
    ${n > 1 ? `<label class="note" style="display:flex;gap:8px;align-items:center;margin:8px 0 0"><input type="checkbox" data-as="all" ${allCopies ? 'checked' : ''} style="width:22px;height:22px"> Do it to all ${n} copies</label>` : ''}
    <div class="grp">Repeat</div><div class="acts"><button class="btn" data-as="lin">Linear pattern…</button><button class="btn" data-as="cir">Circular pattern…</button></div>`; }
  if (pats.length) h += `<h2 style="margin-top:14px">Component patterns</h2><ul class="pairs">${pats.map((p, i) => `<li style="display:flex;gap:6px;align-items:center"><span style="flex:1">${p.kind === 'cir' ? 'Circular' : 'Linear'}: ${esc(P.parts.find(q => q.id === P.asm.items.find(k => k.id === p.src)?.part)?.name || '(removed)')} × ${p.n}</span><button class="btn" data-as="pe" data-n="${i}" style="height:44px">Edit</button><button class="ib" data-as="pd" data-n="${i}" aria-label="Delete pattern">✕</button></li>`).join('')}</ul>`;
  return h + `<h2 style="margin-top:14px">Mass properties</h2><button class="btn" data-as="mass">Work out mass and centre</button><div id="massRes"></div>`;
}
// tapping a component offers what you can do with it, without moving the screen
function asmBar() {
  const it = P.asm.items.find(i => i.id === asmSel), b = $('#tapbar'); if (!it) { tapbar(null); return; } const pt = P.parts.find(p => p.id === it.part), B = (k, l) => `<button class="btn" data-ab="${k}">${l}</button>`;
  b.innerHTML = `<b>${esc(cfgLabel(pt, it.cfg))}</b>` + B('hide', 'Hide') + B('glass', it.glass ? 'Solid' : 'Transparent') + B('iso', 'Isolate') + B('edit', 'Edit part') + B('more', 'Placement'); b.scrollLeft = 0; b.classList.add('show');
  b.onclick = e => { const k = e.target.closest('[data-ab]')?.dataset.ab; if (!k) return; if (k === 'more') { tapbar(null); showTab('inst'); return; } tapbar(null); if (k === 'edit') { setActive(it.part); setMode('part'); return; } $(`#instProps [data-as="${k}"]`)?.click(); };
}
function setHidden(f) { for (const i of P.asm.items) f(i); commit(); renderAsm(); }
const showAll = () => { const s = P.asm.before; if (s) needFit = true; delete P.asm.before; setHidden(i => { if (s && i.id in s) i.hide = s[i.id]; else delete i.hide; }); $('#stHid').blur(); };
$('#stHid').onclick = showAll;
async function asmAction(e, it) {
  const b = e.target.closest('[data-as]'); if (!b) return false; const k = b.dataset.as; if (k === 'all') { allCopies = e.target.checked; return true; }
  const S = !it ? [] : allCopies ? P.asm.items.filter(i => i.part === it.part) : [it];
  if (k === 'hide') { const v = !it.hide; S.forEach(i => { i.hide = v; }); commit(); renderAsm(); }
  if (k === 'glass') { const v = !it.glass; S.forEach(i => { i.glass = v; }); commit(); renderAsm(); }
  if (k === 'iso') { P.asm.before = Object.fromEntries(P.asm.items.map(i => [i.id, !!i.hide])); const s = new Set(S.map(i => i.id)); needFit = true; setHidden(i => { i.hide = !s.has(i.id); }); toast('Showing only this. Tap Show all to bring the rest back'); }
  if (k === 'sup') { const v = !it.sup; S.forEach(i => { i.sup = v; }); await solveMates(); }
  if (k === 'fix') { const v = !it.fixed; S.forEach(i => { i.fixed = v; }); await solveMates(); }
  if (k === 'lin' || k === 'cir') patForm({ kind: k, src: it.pat ? P.asm.pats.find(p => p.id === it.pat)?.src || it.id : it.id, n: k === 'lin' ? 3 : 4, dx: k === 'lin' ? 20 * UF() : 0, dy: 0, dz: 0, axis: 'Z', cx: 0, cy: 0, angle: 360 });
  if (k === 'pe') patForm(P.asm.pats[+b.dataset.n], +b.dataset.n);
  if (k === 'pd') { const p = P.asm.pats.splice(+b.dataset.n, 1)[0]; dropItems(i => i.pat === p.id); commit(); renderAsm(); }
  if (k === 'mass') { const r = $('#massRes'); r.innerHTML = '<p class="note">Working…</p>'; let W = 0, V3 = 0; const c = [0, 0, 0]; for (const i of active()) { const pt = P.parts.find(p => p.id === i.part); if (!pt) continue; const o = await outFor(pt, i.cfg, plainOn()); if (!o?.mesh) continue; const q = centroid(o.mesh), rho = (MATERIALS[pt.material] || MATERIALS.PLA).d / 1000, w = q.v * rho, p = new THREE.Vector3(...q.c).applyMatrix4(mat4(i)); W += w; V3 += q.v; p.toArray().forEach((v, j) => { c[j] += v * w; }); }
    $('#massRes').innerHTML = W ? `<dl class="stats"><dt>Mass if solid</dt><dd>${fx(W, 1)} g</dd><dt>Volume</dt><dd>${fx(V3 / 1000, 2)} cm³</dd><dt>Centre of mass</dt><dd>${c.map(v => L(v / W, 2)).join(', ')} ${UL()}</dd></dl><p class="note">Uses each part's material. Hidden components count; suppressed ones do not.</p>` : '<p class="note">Nothing to weigh.</p>'; if (W) { V.clearMeasure(); V.marker(new THREE.Vector3(...c.map(v => v / W)), V.bounds().getSize(new THREE.Vector3()).length() / 90); } }
  return true;
}
$('#instProps').addEventListener('click', e => { if (!P.asm.items.some(i => i.id === asmSel)) asmAction(e, null); });
function centroid(m) { const { pos, tri } = m, n = tri ? tri.length / 3 : pos.length / 9, at = (t, k) => { const i = 3 * (tri ? tri[3 * t + k] : 3 * t + k); return [pos[i], pos[i + 1], pos[i + 2]]; }; let v = 0; const c = [0, 0, 0]; for (let t = 0; t < n; t++) { const [a, b, d] = [at(t, 0), at(t, 1), at(t, 2)], w = (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6; v += w; for (let j = 0; j < 3; j++) c[j] += w * (a[j] + b[j] + d[j]) / 4; } return { v, c: c.map(q => q / (v || 1)) }; }
function dropItems(f) { const gone = new Set(P.asm.items.filter(f).map(i => i.id)); P.asm.items = P.asm.items.filter(i => !gone.has(i.id)); P.asm.mates = (P.asm.mates || []).filter(m => !gone.has(m.mov.item) && !gone.has(m.fix.item)); if (gone.has(asmSel)) asmSel = null; }
function patForm(p, at) {
  const F = p.kind === 'lin' ? [['n', 'How many, counting the first'], ['dx', `Step X (${UL()})`, 1], ['dy', `Step Y (${UL()})`, 1], ['dz', `Step Z (${UL()})`, 1]] : [['n', 'How many, counting the first'], ['angle', 'Total angle °'], ['cx', `Axis position 1 (${UL()})`, 1], ['cy', `Axis position 2 (${UL()})`, 1]];
  modal(p.kind === 'lin' ? 'Linear component pattern' : 'Circular component pattern', (p.kind === 'cir' ? `<div class="f"><label for="pa_axis">Around</label><select id="pa_axis">${['Z', 'X', 'Y'].map(a => `<option ${a === p.axis ? 'selected' : ''}>${a}</option>`).join('')}</select></div>` : '') + F.map(([k, l, u]) => `<div class="f"><label for="pa_${k}">${l}</label><input id="pa_${k}" value="${u ? +(p[k] / UF()).toFixed(4) : p[k]}"></div>`).join('') + '<button class="btn pri" data-pok style="margin-top:8px">Apply</button><p class="note">The copies follow the first one when it moves or changes. Axis position is X, Y for Z; Y, Z for X; X, Z for Y.</p>', (e, close) => {
    if (!e.target.closest('[data-pok]')) return; const q = { ...p, id: p.id || uid() }; for (const [k, , u] of F) q[k] = u ? lenOf($('#pa_' + k).value) : parseFloat($('#pa_' + k).value); if (p.kind === 'cir') q.axis = $('#pa_axis').value; q.n = Math.round(q.n); if (!F.every(([k]) => isFinite(q[k])) || q.n < 2 || q.n > 200) { toast('Check the numbers: 2 to 200 copies'); return; }
    P.asm.pats = P.asm.pats || []; at == null ? P.asm.pats.push(q) : (P.asm.pats[at] = q); close(); applyPats(); commit(); renderAsm(); });
}
// copies made by a pattern sit where the pattern puts them, measured from the first
function applyPats() {
  for (const p of [...(P.asm.pats || [])]) {
    const src = P.asm.items.find(i => i.id === p.src); if (!src) { dropItems(i => i.pat === p.id); P.asm.pats = P.asm.pats.filter(q => q !== p); continue; }
    const mine = P.asm.items.filter(i => i.pat === p.id).sort((a, b) => a.k - b.k); if (mine.length > p.n - 1) { const cut = new Set(mine.slice(p.n - 1)); dropItems(i => cut.has(i)); }
    for (let k = 1; k < p.n; k++) {
      let it = mine[k - 1]; if (!it) { it = { id: uid(), pat: p.id, k, glass: src.glass, hide: src.hide }; P.asm.items.push(it); } it.part = src.part; if (src.cfg) it.cfg = src.cfg; else delete it.cfg;
      const M = new THREE.Matrix4(); if (p.kind === 'lin') M.makeTranslation(p.dx * k, p.dy * k, p.dz * k); else { const a = (p.angle >= 360 ? 360 / p.n : p.angle / (p.n - 1)) * k * Math.PI / 180, ax = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }[p.axis], c = { X: [0, p.cx, p.cy], Y: [p.cx, 0, p.cy], Z: [p.cx, p.cy, 0] }[p.axis]; M.makeTranslation(...c).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...ax), a)).multiply(new THREE.Matrix4().makeTranslation(...c.map(v => -v))); }
      const q = new THREE.Quaternion(), t = new THREE.Vector3(), r = v => +(+v).toFixed(6); M.multiply(mat4(src)).decompose(t, q, new THREE.Vector3()); const e = new THREE.Euler().setFromQuaternion(q, 'ZYX'); Object.assign(it, { x: r(t.x), y: r(t.y), z: r(t.z), rx: r(e.x * 180 / Math.PI), ry: r(e.y * 180 / Math.PI), rz: r(e.z * 180 / Math.PI) });
    }
  }
}
$('#tXray').onclick = () => { V.xray = !V.xray; $('#tXray').classList.toggle('on', V.xray); mode === 'asm' ? renderAsm() : renderPartView(); };

$('#interf').addEventListener('click', async e => {
  if (e.target.id !== 'iChk') return; const r = $('#iRes'); r.innerHTML = '<p class="note">Checking…</p>';
  const items = active().map(it => { const pt = P.parts.find(p => p.id === it.part); if (!pt) return null; const d = pt.kind === 'mesh' ? partDoc([], [{ id: pt.id, type: 'stl', op: 'add', p: { s: '100' } }]) : docFor(pt, it.cfg); const meshes = pt.kind === 'mesh' ? { [pt.id]: { pos: blobs[pt.id] } } : meshesFor(pt.doc); return { id: it.id, key: ck(pt, it.cfg), doc: d, meshes, T: [+it.x, +it.y, +it.z, +it.rx, +it.ry, +it.rz], label: cfgLabel(pt, it.cfg) }; }).filter(Boolean);
  try {
    const res = await K.call({ kind: 'interfere', items }); const pairs = res.pairs;
    r.innerHTML = pairs.length ? `<p class="note" style="color:var(--cut)">${pairs.length} interference${pairs.length > 1 ? 's' : ''} found.</p><ul class="pairs">${pairs.map(p => `<li>${esc(p.la)} ↔ ${esc(p.lb)} — ${fx(p.v, 2)} mm³</li>`).join('')}</ul>` : '<p class="note" style="color:var(--ok)">No interference between components.</p>'; if (res.fine) r.insertAdjacentHTML('beforeend', '<p class="note">Threaded parts were checked on a fine mesh, good to about 0.02 mm. Everything else is exact.</p>');
  } catch (err) { r.innerHTML = `<div class="errbox">${esc(err.message)}</div>`; }
});

// ---------------- drawing ----------------
const GDT = [['⌖', 'Position'], ['⏥', 'Flatness'], ['⏤', 'Straightness'], ['○', 'Circularity'], ['⌭', 'Cylindricity'], ['⌒', 'Profile of a line'], ['⌓', 'Profile of a surface'], ['⟂', 'Perpendicularity'], ['∥', 'Parallelism'], ['∠', 'Angularity'], ['◎', 'Concentricity'], ['⌯', 'Symmetry'], ['↗', 'Circular runout'], ['⌰', 'Total runout']];
{ let dg = null;
  $('#sheetWrap').addEventListener('pointerdown', e => { if (dwgAdd) return; const g = e.target.closest('[data-drag]'); const svg = $('#sheet'); if (!g || !svg) return; e.preventDefault(); const m = svg.getScreenCTM().inverse(); const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); dg = { g, id: g.dataset.drag, x: p.x, y: p.y, m, dx: 0, dy: 0 }; g.setPointerCapture?.(e.pointerId); });
  $('#sheetWrap').addEventListener('pointermove', e => { if (!dg) return; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(dg.m); dg.dx = p.x - dg.x; dg.dy = p.y - dg.y; dg.g.setAttribute('transform', `translate(${dg.dx} ${dg.dy})`); });
  $('#sheetWrap').addEventListener('pointerup', () => { if (!dg) return; const D = P.dwg; const i = +dg.id.slice(3); if (dg.id.startsWith('dim') || dg.id.startsWith('det')) { if (Math.hypot(dg.dx, dg.dy) > 0.5) { if (dg.id.startsWith('det')) { const q = D.details[i]; const [SW, SH] = SHEETS[D.sheet] || SHEETS['ANSI-B']; q.x = (q.x ?? SW * 0.5) + dg.dx; q.y = (q.y ?? SH * 0.62) + dg.dy; } else { const q = D.dims[i], m = lastSheet.maps[q.v]; if (q.b) { const a = shToS(m, q.a.p), b = shToS(m, q.b.p), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; q.off = (q.off ?? 12) + (q.t === 'h' ? dg.dy : q.t === 'v' ? dg.dx : (-(b[1] - a[1]) * dg.dx + (b[0] - a[0]) * dg.dy) / l); } else { const k = q.a.r * m.S; q.off = [(q.off?.[0] ?? k + 14) + dg.dx, (q.off?.[1] ?? -k - 8) + dg.dy]; } } dg = null; commit(); renderDwg(); } else dg = null; return; } const arr = dg.id.startsWith('gdt') ? D.gdt : D.datums; const o = arr && arr[i]; if (o && Math.hypot(dg.dx, dg.dy) > 0.5) { const [SW, SH] = SHEETS[D.sheet] || SHEETS['ANSI-B']; o.x = Math.max(0, Math.min(SW - 10, (o.x ?? 24) + dg.dx)); o.y = Math.max(0, Math.min(SH - 8, (o.y ?? 100) + dg.dy)); dg = null; commit(); renderDwg(); } else dg = null; });
}
let playing = null, dwgSeq = 0, lastSheet = null, dwgAdd = null, projCache = null;
// each model keeps its own dimensions, frames and details
function drawOf(src) { const D = P.dwg; D.sets = D.sets || {}; D.sets[D.src] = { dims: D.dims, details: D.details, gdt: D.gdt, datums: D.datums, title: D.title, secPos: D.secPos }; D.src = src; Object.assign(D, { dims: [], details: [], gdt: [], datums: [], title: '', secPos: null }, D.sets[D.src] || {}); dwgAdd = null; }
function renderDwgSet() {
  const D = P.dwg; const srcOpts = [['asm', 'Assembly'], ...P.parts.flatMap(p => cfgs(p).length > 1 ? cfgs(p).map(c => [p.id + '|' + c, `${p.name} (${c})`]) : [[p.id, p.name]])];
  $('#dwgSet').innerHTML = `<h2>Drawing</h2>
  <div class="f"><label for="dSrc">Model</label><select id="dSrc">${srcOpts.map(o => `<option value="${esc(o[0])}" ${D.src === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>
  <div class="f"><label for="dSheet">Sheet</label><select id="dSheet">${Object.entries(SHEETS).map(([k, v]) => `<option value="${k}" ${D.sheet === k ? 'selected' : ''}>${v[2]}</option>`).join('')}</select></div>
  <div class="f"><label for="dScale">Scale</label><select id="dScale"><option value="auto">Auto (largest that fits)</option>${[10, 5, 4, 2, 1, 0.5, 0.25, 0.2, 0.1].map(s => `<option value="${s}" ${String(D.scale) === String(s) ? 'selected' : ''}>${scaleLabel(s)}</option>`).join('')}</select></div>
  <div class="grp">Dimensions</div>
  ${dwgAdd ? `<div class="verdict mid" style="margin:6px 0">${dwgAdd.k === 'det' ? 'Tap the middle of the area to enlarge.' : dwgAdd.a ? 'Tap the second point.' : 'Tap a circle for its diameter, or tap two points.'}</div><button class="btn" id="dStop">Stop</button>` : '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0"><button class="btn pri" id="dAddDim">+ Dimension</button><button class="btn" id="dAddDet">+ Detail view</button></div>'}
  ${(D.dims || []).map((q, i) => `<div style="border-bottom:1px solid var(--line);padding:6px 0" data-dimrow="${i}"><div style="display:grid;grid-template-columns:1fr 1fr 44px;gap:5px"><select data-dd="${i}" data-ddk="t" aria-label="Direction" style="height:44px;min-width:0">${(q.b ? [['h', 'Horizontal'], ['v', 'Vertical'], ['a', 'Straight']] : [['dia', 'Diameter'], ['rad', 'Radius']]).map(o => `<option value="${o[0]}" ${q.t === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select><select data-dd="${i}" data-ddk="k" aria-label="Tolerance type" style="height:44px;min-width:0">${[['', 'No tolerance'], ['sym', '± equal'], ['dev', '+ and −'], ['lim', 'Limits'], ['basic', 'Basic'], ['ref', 'Reference']].map(o => `<option value="${o[0]}" ${(q.style || q.tol?.k || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select><button class="ib" data-ddel="${i}" aria-label="Delete dimension">✕</button></div>${q.tol?.k ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:5px"><input data-dd="${i}" data-ddk="up" value="${esc(q.tol.up || '')}" placeholder="${q.tol.k === 'sym' ? '± value' : 'Upper, e.g. 0.1'}" inputmode="text" aria-label="Upper" style="height:44px;min-width:0">${q.tol.k === 'sym' ? '' : `<input data-dd="${i}" data-ddk="lo" value="${esc(q.tol.lo || '')}" placeholder="Lower, e.g. -0.05" inputmode="text" aria-label="Lower" style="height:44px;min-width:0">`}</div>` : ''}<input data-dd="${i}" data-ddk="pre" value="${esc(q.pre || '')}" placeholder="Text before, e.g. 4×" aria-label="Text before" style="height:44px;width:100%;margin-top:5px"></div>`).join('')}
  ${(D.details || []).map((q, i) => `<div style="display:grid;grid-template-columns:1fr 1fr 44px;gap:5px;padding:6px 0;align-items:end"><label class="note">Detail ${'BCDEFGHJKLMN'[i]} radius<input data-dt="${i}" data-dtk="r" value="${+(q.r / UF()).toFixed(3)}" inputmode="decimal" style="height:44px;width:100%"></label><label class="note">Enlarge ×<input data-dt="${i}" data-dtk="s" value="${q.s}" inputmode="decimal" style="height:44px;width:100%"></label><button class="ib" data-dtdel="${i}" aria-label="Delete detail">✕</button></div>`).join('')}
  <div class="grp">Views (third-angle)</div>${['front', 'top', 'right', 'section', 'iso'].map(v => `<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-view="${v}" ${D.views[v] ? 'checked' : ''} style="width:20px;height:20px"> ${v === 'iso' ? 'Isometric (shaded)' : v === 'section' ? 'Section A–A (through the middle, seen from the front)' : v[0].toUpperCase() + v.slice(1)}</label>`).join('')}
  ${D.src !== 'asm' ? `<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="dHoles" ${D.holes !== false ? 'checked' : ''} style="width:20px;height:20px"> Centre marks and hole callouts (top view)</label>` : ''}
  <div class="grp">GD&amp;T</div>
  ${(D.gdt || []).map((g, i) => `<div style="border:1px solid var(--line);border-radius:8px;padding:6px;margin:6px 0;display:grid;grid-template-columns:minmax(0,1fr) 44px 58px 32px;gap:5px;align-items:center">
    <select data-g="${i}" data-gk="sym" aria-label="Characteristic" style="height:36px;min-width:0">${GDT.map(s => `<option value="${s[0]}" ${g.sym === s[0] ? 'selected' : ''}>${s[0]} ${s[1]}</option>`).join('')}</select>
    <label class="note" style="display:flex;align-items:center;gap:3px;margin:0"><input type="checkbox" data-g="${i}" data-gk="dia" ${g.dia ? 'checked' : ''}>Ø</label>
    <select data-g="${i}" data-gk="mod" aria-label="Material condition" style="height:36px"><option value="">—</option>${['Ⓜ', 'Ⓛ', 'Ⓢ'].map(m => `<option ${g.mod === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
    <button class="ib" data-gdel="${i}" aria-label="Delete frame">✕</button>
    <input data-g="${i}" data-gk="tol" value="${esc(g.tol)}" aria-label="Tolerance" placeholder="Tolerance" style="height:36px;min-width:0;grid-column:1/3">
    <input data-g="${i}" data-gk="dat" value="${esc(g.dat)}" placeholder="A|B|C" aria-label="Datums" style="height:36px;min-width:0;grid-column:3/5"></div>`).join('')}
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0"><button class="btn" id="dAddG">+ Frame</button><button class="btn" id="dAddD">+ Datum</button>${(D.datums || []).length ? `<input id="dDats" value="${esc((D.datums || []).map(d => d.l).join(' '))}" aria-label="Datum letters" style="width:90px;height:36px" title="Datum letters, space separated">` : ''}</div>
  <p class="note">Drag dimensions, frames, datum symbols and details on the sheet to place them.</p>
  <div class="grp">Lines and numbers</div>
  <label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="hidden" ${D.hidden !== false ? 'checked' : ''} style="width:20px;height:20px"> Hidden lines</label><label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="tangent" ${D.tangent ? 'checked' : ''} style="width:20px;height:20px"> Edges where a round starts</label><label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="auto" ${D.auto !== false ? 'checked' : ''} style="width:20px;height:20px"> Overall sizes</label>
  <label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="dual" ${D.dual ? 'checked' : ''} style="width:20px;height:20px"> Second unit in brackets [${UL() === 'in' ? 'mm' : 'in'}]</label>${D.src === 'asm' ? `<label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="balloons" ${D.balloons !== false ? 'checked' : ''} style="width:20px;height:20px"> Balloons</label><label class="note" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-dk="shown" ${D.shown ? 'checked' : ''} style="width:20px;height:20px"> Leave out hidden components</label>` : ''}
  <div class="f"><label for="dDec">Decimals</label><select id="dDec">${[0, 1, 2, 3, 4].map(n => `<option ${n === (D.dec ?? (UF() > 1 ? 3 : 2)) ? 'selected' : ''}>${n}</option>`).join('')}</select><div class="hint">${UF() > 1 ? 'Inch sizes keep their zeros.' : 'Zeros at the end are dropped.'}</div></div>
  ${D.views.section ? `<div class="f"><label for="dSec">Section at Y</label><input id="dSec" inputmode="decimal" value="${D.secPos ?? ''}" placeholder="Middle"></div>` : ''}
  <div class="f"><label for="dRev">Revision</label><input id="dRev" value="${esc(D.rev || '')}"></div>
  <div class="f"><label for="dTitle">Title</label><input id="dTitle" value="${esc(D.title || '')}" placeholder="Uses the model name"></div>
  <div class="f"><label for="dBy">Drawn by</label><input id="dBy" value="${esc(D.drawnBy || '')}"></div>
  <div class="f" style="align-items:start"><label for="dNotes">Notes</label><textarea id="dNotes" rows="3" style="width:100%;border:1px solid var(--line);background:var(--panel2);border-radius:6px;padding:6px 8px;font:15px 'IBM Plex Sans',sans-serif;color:var(--ink)">${esc(D.notes || '')}</textarea></div>
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button class="btn pri" id="dPdf">Save PDF</button><button class="btn" id="dPng">Save PNG</button><button class="btn" id="dSvg">Save SVG</button></div>
  <p class="note">Views show visible edges and silhouettes. Holes found in the top view get centre marks and callouts; the assembly drawing carries the BOM table.</p>`;
}
// where each parts-list item can be pointed at: the middle of its first component
function spots(list, bom) { return bom.map(b => { const q = list.find(l => cfgLabel(l.pt, l.it.cfg || activeCfg(l.pt)) === b.name); if (!q) return null; const g = q.g.geo.boundingBox.clone().applyMatrix4(mat4(q.it)); return { n: b.item, min: g.min.toArray(), max: g.max.toArray() }; }).filter(Boolean); }
async function renderDwg() {
  renderDwgSet(); const my = ++dwgSeq; const wrap = $('#sheetWrap'); wrap.innerHTML = '<p class="note" style="text-align:center;padding:40px">Building views…</p>';
  const D = P.dwg; let objs = [], meta = {};
  const isAsm = D.src === 'asm';
  const [srcId, srcCfg] = String(D.src).split('|');
  const items = isAsm ? active().filter(i => !(D.shown && i.hide)) : [{ id: 'one', part: srcId, cfg: srcCfg, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }];
  const list = await asmGeos(items); if (my !== dwgSeq) return;
  if (!list.length) { wrap.innerHTML = '<p class="note" style="text-align:center;padding:40px">Nothing to draw. Add components to the assembly or pick a part.</p>'; return; }
  objs = list.map(({ it, pt, g }) => ({ geo: g.geo, ed: edFor(g), matrix: mat4(it), color: pt.color }));
  const src = isAsm ? null : P.parts.find(p => p.id === srcId);
  if (!isAsm && !src) { wrap.innerHTML = '<p class="note" style="padding:40px;text-align:center">Pick a model.</p>'; return; }
  const bom = isAsm ? bomRows().filter(r => r.qty > 0).map((r, i) => ({ item: i + 1, partNo: r.pt.partNo, name: r.label, qty: r.qty, material: r.pt.material })) : [];
  const massTot = isAsm ? bomRows().reduce((s, r) => s + (r.m ? r.m.g * r.qty : 0), 0) : (() => { const o = (cache[ck(src, srcCfg)] || cache[ck(src, srcCfg) + '~'])?.out; const m = massOf(o?.stats, src.material, P.settings.infill); return m ? m.g : null; })();
  let holes = [], bbz = [0, 0];
  if (!isAsm && D.holes !== false && list[0]) { try { holes = findHoles(edFor(list[0].g)); } catch (e) { } const bb = list[0].g.geo.boundingBox; bbz = [bb.min.z, bb.max.z]; }
  let proj = null; const secPos = D.secPos != null && D.secPos !== '' ? +D.secPos * UF() : null;
  // quick shaded-line views first, then the exact ones: a big assembly can take several seconds
  const draw = (proj, wait) => {
  meta = { taps: src?.doc ? docFor(src, srcCfg).features.filter(f => f.type === 'hole' && f.p.kind === 'tap' && !f.off).map(f => { let dep = 0; try { dep = f.p.tdep ? evalExpr(f.p.tdep, resolveVars(docFor(src, srcCfg).vars, P.settings.fits, src.doc.units).scope) * (src.doc.units === 'in' ? 25.4 : 1) : 0; } catch (e) { } return { d: TAP[f.p.tsize], name: tapName(f.p.tsize), dep }; }) : [], proj, secPos, dec: D.dec, dual: D.dual, spots: isAsm && D.balloons !== false ? spots(list, bom) : [], auto: D.auto, rev: D.rev, dims: D.dims || [], details: D.details || [], holes, bbz, gdt: D.gdt || [], datums: D.datums || [], uf: UF(), ul: UL(), title: D.title || (isAsm ? P.name : cfgLabel(src, srcCfg)), partNo: isAsm ? '' : src.partNo, material: isAsm ? 'See BOM' : src.material, mass: massTot ? fx(massTot, 1) + ' g' : '—', drawnBy: D.drawnBy, date: new Date().toISOString().slice(0, 10), notes: D.notes, sheet: D.sheet, scale: D.scale, views: D.views, bom };
  try { lastSheet = composeSheet(objs, meta); } catch (e) { wrap.innerHTML = `<div class="errbox">${esc(e.message)}</div>`; return; }
  if (my !== dwgSeq) return;
  wrap.innerHTML = sheetSVG(lastSheet).replace('<svg ', '<svg id="sheet" '); if (lastSheet.lost.length) wrap.insertAdjacentHTML('afterbegin', `<div class="errbox">${lastSheet.lost.length} dimension${lastSheet.lost.length > 1 ? 's' : ''} lost the point ${lastSheet.lost.length > 1 ? 'they were' : 'it was'} attached to (shown in red). Delete and place again.</div>`); if (wait) wrap.insertAdjacentHTML('afterbegin', '<p class="note" id="dwgWait" style="text-align:center;margin:0 0 8px">Preview. Working out exact and hidden lines…</p>'); else showAnchors();
  };
  if (!list.some(q => q.pt.kind === 'mesh' || q.pt.doc.features.some(f => f.type === 'stl' && !f.off))) {
    const g = new Map(); for (const { it, pt } of list) { const k = ck(pt, it.cfg); if (!g.has(k)) g.set(k, { i: g.size, key: keyOf(pt, it.cfg) + plainOn(), doc: plainOn() ? docS(pt, it.cfg) : docFor(pt, it.cfg), meshes: meshesFor(pt.doc), places: [] }); g.get(k).places.push([it.x, it.y, it.z, it.rx, it.ry, it.rz].map(Number)); } const its = [...g.values()], mid = (() => { const b = new THREE.Box3(); list.forEach(({ it, g }) => b.union(g.geo.boundingBox.clone().applyMatrix4(mat4(it)))); return (b.min.y + b.max.y) / 2; })();
    const vs = ['front', 'top', 'right'].map(name => ({ name, hidden: D.hidden !== false, tangent: !!D.tangent })); if (D.views.section) vs.push({ name: 'section', axis: 'Y', pos: secPos ?? mid, tangent: !!D.tangent }); const key = JSON.stringify([its.map(q => [q.key, q.places]), vs]);
    try { if (projCache?.key !== key) { draw(null, true); await new Promise(r => setTimeout(r, 30)); const r = await K.call({ kind: 'project', items: its, views: vs }); if (my !== dwgSeq) return; projCache = { key, r: r.unavailable ? null : r }; } proj = projCache.r; } catch (e) { toast(e.message); }
  }
  draw(proj);
}
const shToS = (m, p) => [m.x + (p[0] - m.bb[0]) * m.S, m.y + (m.bb[3] - p[1]) * m.S];
function showAnchors() { const svg = $('#sheet'); if (!svg || !dwgAdd || dwgAdd.k === 'det') return; const V = projCache?.r?.views; let h = ''; for (const v in lastSheet.maps) { if (dwgAdd.a && dwgAdd.v !== v) continue; for (const c of anchors(V[v])) { const p = shToS(lastSheet.maps[v], c.p); h += `<circle cx="${p[0]}" cy="${p[1]}" r="0.9" fill="#c74f00"/>`; } } if (dwgAdd.a) { const p = shToS(lastSheet.maps[dwgAdd.v], dwgAdd.a.p); h += `<circle cx="${p[0]}" cy="${p[1]}" r="2" fill="none" stroke="#c74f00" stroke-width="0.7"/>`; } svg.insertAdjacentHTML('beforeend', `<g id="anch" pointer-events="none">${h}</g>`); }
$('#sheetWrap').addEventListener('click', e => {
  const svg = $('#sheet'); if (!dwgAdd || !svg || !lastSheet) return; const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()), D = P.dwg, V = projCache?.r?.views, tol = Math.max(3, 16 / svg.getScreenCTM().a);
  if (dwgAdd.k === 'det') { for (const v in lastSheet.maps) { const m = lastSheet.maps[v]; const u = m.bb[0] + (q.x - m.x) / m.S, w = m.bb[3] - (q.y - m.y) / m.S; if (u > m.bb[0] - 2 && u < m.bb[2] + 2 && w > m.bb[1] - 2 && w < m.bb[3] + 2) { D.details = D.details || []; D.details.push({ v, c: [+u.toFixed(3), +w.toFixed(3)], r: +(Math.max(m.bb[2] - m.bb[0], m.bb[3] - m.bb[1]) / 8).toFixed(2), s: 2 }); dwgAdd = null; commit(); renderDwg(); return; } } toast('Tap inside a view'); return; }
  let best = null, bd = tol; for (const v in lastSheet.maps) { if (dwgAdd.a && dwgAdd.v !== v) continue; const m = lastSheet.maps[v]; for (const c of anchors(V[v])) { const p = shToS(m, c.p), d = Math.hypot(p[0] - q.x, p[1] - q.y); if (d < bd) { bd = d; best = { v, c }; } } }
  if (!dwgAdd.a) { let rim = null, rd = Math.min(tol, best ? bd * 0.8 : tol); for (const v in lastSheet.maps) { const m = lastSheet.maps[v]; for (const c of V[v].vis) if (c.k === 'c') { const p = shToS(m, c.c), d = Math.abs(Math.hypot(p[0] - q.x, p[1] - q.y) - c.r * m.S); if (d < rd && c.pts.some(t => { const s = shToS(m, t); return Math.hypot(s[0] - q.x, s[1] - q.y) < tol * 1.5 + c.r * m.S * 0.2; })) { rd = d; rim = { v, c }; } } } if (rim) { D.dims = D.dims || []; D.dims.push({ v: rim.v, t: rim.c.full ? 'dia' : 'rad', a: { p: rim.c.c, k: 'c', r: rim.c.r, bb: lastSheet.maps[rim.v].bb } }); commit(); renderDwg(); return; } }
  if (!best) { toast('Tap one of the orange points'); return; } const ref = { p: best.c.p, k: best.c.k, r: best.c.r, bb: lastSheet.maps[best.v].bb };
  if (!dwgAdd.a) { dwgAdd.a = ref; dwgAdd.v = best.v; renderDwg(); return; } const dx = Math.abs(ref.p[0] - dwgAdd.a.p[0]), dy = Math.abs(ref.p[1] - dwgAdd.a.p[1]); if (dx < 1e-6 && dy < 1e-6) return; D.dims = D.dims || []; D.dims.push({ v: best.v, t: dy < 1e-6 || dx >= dy ? 'h' : 'v', a: dwgAdd.a, b: ref, off: dy < 1e-6 || dx >= dy ? 12 : -12 }); dwgAdd = { k: 'dim' }; commit(); renderDwg();
});
$('#dwgSet').addEventListener('change', e => {
  const D = P.dwg; const t = e.target;
  if (t.dataset.dk) D[t.dataset.dk] = t.checked; if (t.id === 'dDec') D.dec = +t.value; if (t.id === 'dSec') D.secPos = t.value.trim() === '' || !isFinite(+t.value) ? null : +t.value; if (t.id === 'dRev') D.rev = t.value.trim();
  if (t.dataset.dd !== undefined) { const q = D.dims[+t.dataset.dd], k = t.dataset.ddk; if (k === 't') { q.t = t.value; } else if (k === 'k') { delete q.style; if (['basic', 'ref'].includes(t.value)) { q.style = t.value; delete q.tol; } else q.tol = t.value ? { ...(q.tol || {}), k: t.value } : undefined; } else if (k === 'pre') q.pre = t.value; else { const v = t.value.trim().replace('−', '-').replace('±', ''); if (v && !isFinite(+v)) { toast('Type a number, for example 0.05'); t.value = q.tol[k] || ''; return; } q.tol[k] = v; } }
  if (t.dataset.dt !== undefined) { const v = t.dataset.dtk === 'r' ? lenOf(t.value) : parseFloat(t.value); if (v > 0) D.details[+t.dataset.dt][t.dataset.dtk] = v; }
  if (t.id === 'dSrc' && t.value !== D.src) drawOf(t.value); if (t.id === 'dSheet') D.sheet = t.value; if (t.id === 'dScale') D.scale = t.value === 'auto' ? 'auto' : +t.value;
  if (t.dataset.view) D.views[t.dataset.view] = t.checked; if (t.id === 'dHoles') D.holes = t.checked;
  if (t.dataset.g !== undefined) { const g = D.gdt[+t.dataset.g]; g[t.dataset.gk] = t.type === 'checkbox' ? t.checked : t.value; }
  if (t.id === 'dDats') { const ls = t.value.trim().split(/\s+/).filter(Boolean); D.datums = ls.map((l, i) => ({ ...(D.datums[i] || {}), l: l.slice(0, 2).toUpperCase() })); } if (t.id === 'dTitle') D.title = t.value; if (t.id === 'dBy') D.drawnBy = t.value; if (t.id === 'dNotes') D.notes = t.value;
  commit(); renderDwg();
});
$('#dwgSet').addEventListener('click', async e => {
  if (!lastSheet) return; const nm = (P.dwg.title || P.name || 'drawing').replace(/[^\w\- ]+/g, '').trim() || 'drawing';
  if (e.target.id === 'dPng') { const b = await sheetPNG(lastSheet, 200); saveFile(nm + '.png', b, toast); }
  if (e.target.id === 'dPdf') { const c = await sheetCanvas(lastSheet, 220); const url = c.toDataURL('image/jpeg', 0.93); const jpg = b64.dec(url.split(',')[1]); saveFile(nm + '.pdf', pdfFromJpeg(jpg, lastSheet.W, lastSheet.H, c.width, c.height), toast); }
  const D = P.dwg; const [SW, SH] = SHEETS[D.sheet] || SHEETS['ANSI-B'];
  if (e.target.id === 'dAddG') { D.gdt = D.gdt || []; D.gdt.push({ sym: '⌖', dia: true, tol: '0.1', mod: 'Ⓜ', dat: 'A|B|C', x: 24, y: SH - 75 - D.gdt.length * 10 }); commit(); renderDwg(); }
  if (e.target.id === 'dAddD') { D.datums = D.datums || []; const l = String.fromCharCode(65 + D.datums.length); D.datums.push({ l, x: 24 + D.datums.length * 14, y: SH - 95 }); commit(); renderDwg(); }
  const X = s => e.target.closest(s); if (e.target.id === 'dAddDim' || e.target.id === 'dAddDet') { if (!projCache?.r || !Object.keys(lastSheet.maps).length) { toast('Dimensions need the exact engine, and a front, top or right view'); return; } dwgAdd = { k: e.target.id === 'dAddDim' ? 'dim' : 'det' }; renderDwg(); if (narrow()) $('#view').scrollIntoView({ behavior: 'smooth' }); return; } if (e.target.id === 'dStop') { dwgAdd = null; renderDwg(); return; } if (X('[data-ddel]')) { D.dims.splice(+X('[data-ddel]').dataset.ddel, 1); commit(); renderDwg(); return; } if (X('[data-dtdel]')) { D.details.splice(+X('[data-dtdel]').dataset.dtdel, 1); commit(); renderDwg(); return; }
  const gd = e.target.closest('[data-gdel]'); if (gd) { D.gdt.splice(+gd.dataset.gdel, 1); commit(); renderDwg(); }
  if (e.target.id === 'dSvg') saveFile(nm + '.svg', new Blob([sheetSVG(lastSheet)], { type: 'image/svg+xml' }), toast);
});

// ---------------- BOM ----------------
function bomRows() {
  const used = P.asm.items.length > 0; const rows = [];
  for (const pt of P.parts) {
    const list = used ? [...new Set(active().filter(i => i.part === pt.id).map(i => i.cfg || activeCfg(pt)))] : [activeCfg(pt)];
    if (!list.length) list.push(activeCfg(pt));
    for (const cfg of list) {
      const qty = used ? active().filter(i => i.part === pt.id && (i.cfg || activeCfg(pt)) === cfg).length : 1;
      const kk = keyOf(pt, cfg), out = [cache[ck(pt, cfg)], cache[ck(pt, cfg) + '~']].find(c => c?.key === kk)?.out || null;
      rows.push({ pt, cfg, label: cfgLabel(pt, cfg), qty, st: out?.stats, m: massOf(out?.stats, pt.material, P.settings.infill) });
    }
  }
  return rows;
}
async function renderBom() {
  const S = P.settings;
  $('#bomSet').innerHTML = `<h2>Bill of materials</h2>
  <div class="f"><label for="bInf">Infill %</label><input id="bInf" inputmode="decimal" value="${S.infill}"></div>
  <div class="f"><label for="bCost">Filament cost / kg</label><input id="bCost" inputmode="decimal" value="${S.costKg}"></div>
  <div class="f"><label for="bCur">Currency</label><input id="bCur" value="${esc(S.currency)}"></div>
  <button class="btn pri" id="bCsv" style="margin-top:8px">Save CSV</button>
  <p class="note">Quantities come from the assembly. Mass, filament and cost are estimates from part volume and surface; slice for exact numbers.</p>`;
  const wrap = $('#bomWrap'); wrap.innerHTML = '<p class="note" style="padding:30px;text-align:center">Building parts…</p>';
  for (const pt of P.parts) for (const c of new Set([activeCfg(pt), ...P.asm.items.filter(i => i.part === pt.id).map(i => i.cfg || activeCfg(pt))])) { try { await outFor(pt, c); } catch (e) { } }
  if (mode !== 'bom') return;
  const rows = bomRows(); let tq = 0, tg = 0, tm = 0, tc = 0;
  const body = rows.map((r, i) => {
    const st = r.st; const sz = st ? `${L(st.bb.max[0] - st.bb.min[0])} × ${L(st.bb.max[1] - st.bb.min[1])} × ${L(st.bb.max[2] - st.bb.min[2])}` : '—';
    const g = r.m ? r.m.g * r.qty : 0, m = r.m ? r.m.m * r.qty : 0, c = g / 1000 * S.costKg; tq += r.qty; tg += g; tm += m; tc += c;
    return `<tr data-p="${esc(r.pt.id)}" style="${r.qty ? '' : 'opacity:.55'}"><td class="n">${i + 1}</td><td><input data-b="partNo" value="${esc(r.pt.partNo || '')}" aria-label="Part number"></td><td><input data-b="name" value="${esc(r.pt.name)}" aria-label="Name">${cfgs(r.pt).length > 1 ? `<div class="note" style="margin:2px 0 0">${esc(r.cfg)}</div>` : ''}</td><td class="n">${r.qty}</td>
    <td><select data-b="material" aria-label="Material">${Object.keys(MATERIALS).map(k => `<option ${k === r.pt.material ? 'selected' : ''}>${k}</option>`).join('')}</select></td><td><input type="color" data-b="color" value="${esc(r.pt.color)}" aria-label="Colour"></td>
    <td class="n">${sz}</td><td class="n">${st ? fx(st.volume / 1000, 2) : '—'}</td><td class="n">${r.m ? fx(r.m.g, 1) : '—'}</td><td class="n">${fx(g, 1)}</td><td class="n">${fx(m, 2)}</td><td class="n">${fx(c, 2)}</td></tr>`;
  }).join('');
  wrap.innerHTML = `<div class="scroll"><table class="bom"><thead><tr><th>Item</th><th>Part no.</th><th>Name</th><th>Qty</th><th>Material</th><th>Colour</th><th>Size ${UL()} (X × Y × Z)</th><th>Volume cm³</th><th>Mass each g</th><th>Total g</th><th>Filament m</th><th>Cost ${esc(S.currency)}</th></tr></thead><tbody>${body}</tbody>
  <tfoot><tr><td></td><td></td><td>Total</td><td class="n">${tq}</td><td></td><td></td><td></td><td></td><td></td><td class="n">${fx(tg, 1)}</td><td class="n">${fx(tm, 2)}</td><td class="n">${fx(tc, 2)}</td></tr></tfoot></table></div>`;
}
$('#bomWrap').addEventListener('change', e => { const tr = e.target.closest('tr[data-p]'); if (!tr) return; const pt = P.parts.find(p => p.id === tr.dataset.p); pt[e.target.dataset.b] = e.target.value; commit(); renderPartSel(); renderBom(); });
$('#bomSet').addEventListener('change', e => { const S = P.settings; if (e.target.id === 'bInf') S.infill = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)); if (e.target.id === 'bCost') S.costKg = parseFloat(e.target.value) || 0; if (e.target.id === 'bCur') S.currency = e.target.value; commit(); renderBom(); });
$('#bomSet').addEventListener('click', e => {
  if (e.target.id !== 'bCsv') return; const S = P.settings; const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Item', 'Part no.', 'Name', 'Qty', 'Material', `Size X ${UL()}`, `Size Y ${UL()}`, `Size Z ${UL()}`, 'Volume cm3', 'Mass each g (est.)', 'Total g (est.)', 'Filament m (est.)', `Cost ${S.currency} (est.)`].map(q).join(',')];
  bomRows().forEach((r, i) => { const st = r.st; const g = r.m ? r.m.g * r.qty : 0; lines.push([i + 1, r.pt.partNo, r.label, r.qty, r.pt.material, st ? L(st.bb.max[0] - st.bb.min[0], 2) : '', st ? L(st.bb.max[1] - st.bb.min[1], 2) : '', st ? L(st.bb.max[2] - st.bb.min[2], 2) : '', st ? fx(st.volume / 1000, 3) : '', r.m ? fx(r.m.g, 2) : '', fx(g, 2), r.m ? fx(r.m.m * r.qty, 2) : '', fx(g / 1000 * S.costKg, 2)].map(q).join(',')); });
  saveFile((P.name || 'bom').replace(/[^\w\- ]+/g, '') + ' BOM.csv', new Blob([lines.join('\r\n')], { type: 'text/csv' }), toast);
});

// ---------------- files ----------------
const fileName = s => (s || 'part').replace(/[^\w\- ]+/g, '').trim() || 'part';
async function partObj(pt, matrix, cfg) { const out = await outFor(pt, cfg); if (!out?.mesh) throw new Error(pt.name + ' has no solid'); return { name: pt.name, pos: out.mesh.pos, tri: out.mesh.tri, matrix: matrix ? matrix.elements : null }; }
async function asmObjs() { const objs = []; for (const it of active()) { const pt = P.parts.find(p => p.id === it.part); if (pt) objs.push(await partObj(pt, mat4(it), it.cfg)); } if (!objs.length) throw new Error('Assembly is empty'); return objs; }
// ---- parts laid out on the printer's bed: every copy the assembly needs, turned to its printing side, grouped by material
const DOWN = { '': [0, 0], front: [90, 0], back: [-90, 0], left: [0, -90], right: [0, 90], top: [180, 0] };
async function platesOf() {
  const [BX, BY, BZ] = P.printer.dims, gapP = 5, want = [], used = active();
  for (const pt of P.parts) for (const cfg of new Set(used.length ? used.filter(i => i.part === pt.id).map(i => i.cfg || activeCfg(pt)) : [activeCfg(pt)])) {
    const n = used.length ? used.filter(i => i.part === pt.id && (i.cfg || activeCfg(pt)) === cfg).length : 1, o = await partObj(pt, null, cfg), [rx, ry] = DOWN[pt.down || ''], R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx * Math.PI / 180, ry * Math.PI / 180, 0)), b = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < o.pos.length; i += 3) b.expandByPoint(v.set(o.pos[i], o.pos[i + 1], o.pos[i + 2]).applyMatrix4(R)); let s = b.getSize(new THREE.Vector3());
    if (s.y > s.x) { R.premultiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2)); b.set(new THREE.Vector3(b.min.y, -b.max.x, b.min.z), new THREE.Vector3(b.max.y, -b.min.x, b.max.z)); s = b.getSize(new THREE.Vector3()); }
    if (s.x > BX || s.y > BY || s.z > BZ) throw new Error(`${pt.name} is ${fx(s.x, 0)} × ${fx(s.y, 0)} × ${fx(s.z, 0)} mm, too big for the ${P.printer.name}`);
    for (let k = 0; k < n; k++) want.push({ o, R, b, s, name: cfgLabel(pt, cfg) + (n > 1 ? ' ' + (k + 1) : ''), mat: pt.material || 'PLA' });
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
async function saveStep(asm) {
  try {
    if ((asm ? P.asm.items.map(i => P.parts.find(p => p.id === i.part)) : [part()]).some(p => p?.kind === 'mesh')) throw new Error('Imported meshes have no exact surfaces, so they cannot go into a STEP file');
    let items; if (!asm) items = [{ doc: part().doc, meshes: meshesFor(part().doc), name: part().name, color: rgb(part().color) }];
    else { const g = new Map(); for (const it of active()) { const pt = P.parts.find(p => p.id === it.part); if (!pt) continue; const k = ck(pt, it.cfg); if (!g.has(k)) g.set(k, { doc: docFor(pt, it.cfg), meshes: meshesFor(pt.doc), name: cfgLabel(pt, it.cfg), color: rgb(pt.color), places: [] }); g.get(k).places.push([it.x, it.y, it.z, it.rx, it.ry, it.rz].map(Number)); } items = [...g.values()]; if (!items.length) throw new Error('Assembly is empty'); }
    toast('Writing STEP…'); const r = await K.call({ kind: 'exportStep', items, name: P.name }); saveFile(fileName(asm ? P.name : part().name) + '.step', new Blob([r.text], { type: 'model/step' }), toast);
  } catch (er) { toast(er.message); }
}
$('#bExport').onclick = e => menu(e.currentTarget, [
  [`${part().name} → STEP (exact, for CAD and machine shops)`, () => saveStep(false)],
  [`${part().name} → STL`, async () => { try { saveFile(fileName(part().name) + '.stl', new Blob([stl([await partObj(part())])]), toast); } catch (er) { toast(er.message); } }],
  [`${part().name} → 3MF`, async () => { try { saveFile(fileName(part().name) + '.3mf', threeMF([await partObj(part())]), toast); } catch (er) { toast(er.message); } }],
  null,
  ['Assembly → STEP (parts with names and colours)', () => saveStep(true)],
  ['Print plates → 3MF (parts laid flat, one plate per material)', printPlates],
  ['Assembly → 3MF (one object per part)', async () => { try { saveFile(fileName(P.name) + '.3mf', threeMF(await asmObjs()), toast); } catch (er) { toast(er.message); } }],
  ['Assembly → STL (merged)', async () => { try { saveFile(fileName(P.name) + '.stl', new Blob([stl(await asmObjs())]), toast); } catch (er) { toast(er.message); } }]
]);
$('#bFile').onclick = e => menu(e.currentTarget, [
  ['Templates…', showTemplates],
  ['Open project…', () => $('#fOpen').click()],
  ['Save project', () => saveFile(fileName(P.name) + '.partstudio.json', new Blob([serialize(true)], { type: 'application/json' }), toast)],
  null,
  ['Import STEP / IGES…', () => $('#fStep').click()],
  ['Import STL into this part…', () => $('#fStl').click()],
  ['Import DXF as sketch…', () => $('#fDxf').click()],
  null,
  ['New empty project', () => { const prev = last; loadProject(blankProject()); undoS = [prev]; updUndo(); afterLoad('part'); toast('Started a new project. Undo brings the old one back'); }],
  ['Hydraulic cylinder…', showCylinder],
  ['Mini bench vise (for the A1 mini)', () => { const prev = last; loadProject(viseProject()); undoS = [prev]; updUndo(); afterLoad('asm'); toast('Print the two test pieces first. Undo brings your project back'); }],
  ['Open sample assembly', () => { snapUndo(); loadProject(sampleProject()); afterLoad('asm'); }]
]);
function snapUndo() { const s = last; return s; }
function afterLoad(m) { $('#docName').value = P.name; $('#stUnit').textContent = UL(); setSpace(); renderPartSel(); if (narrow() && P.parts.some(p => p.kind === 'mesh' || p.doc.features.length)) sheet = 'shut'; needFit = true; activeOut = null; save(); setMode(m); }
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
$('#fOpen').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const prev = last; loadProject(await f.text()); undoS = [prev]; updUndo(); afterLoad(P.asm.items.length ? 'asm' : 'part'); toast('Opened ' + f.name); } catch (er) { toast(er.message); } };
$('#fStl').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (part().kind === 'mesh') { toast('Make the imported body editable first'); return; }
  try { const soup = readSTL(await f.arrayBuffer()); const nf = addFeature('stl'); nf.name = f.name.replace(/\.stl$/i, ''); blobs[nf.id] = soup; commit(); renderTree(); buildActive(); toast(`Imported ${(soup.length / 9).toLocaleString()} triangles`); } catch (er) { toast(er.message); }
};
$('#fDxf').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (part().kind === 'mesh') { toast('Make the imported body editable first'); return; }
  try {
    const r = readDXF(await f.text()); if (!r.loops.length) { toast('No closed outlines found in this DXF'); return; }
    const ents = r.loops.map(l => ({ t: 'poly', pts: l.map(p => [+p[0].toFixed(4), +p[1].toFixed(4), 0]) }));
    addFeature('extrude', { p: { h: '5' }, sk: { shape: 'sketch', ents } });
    toast(`${r.loops.length} outline${r.loops.length > 1 ? 's' : ''} imported${r.open ? `; ${r.open} open chain${r.open > 1 ? 's were' : ' was'} skipped` : ''}. Edit the sketch to change it.`);
  } catch (er) { toast('Could not read DXF: ' + er.message); }
};
$('#fStep').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const fmt = /\.(igs|iges)$/i.test(f.name) ? 'iges' : 'step'; setStatus('Reading ' + f.name + '…', 'busy'); toast('Reading ' + f.name + ' — large files take a while');
  if (fmt === 'step') {
    try {
      const r = await K.call({ kind: 'importStep', buffer: await f.arrayBuffer() });
      if (!r.unavailable) {
        const base = f.name.replace(/\.(step|stp)$/i, ''), many = r.solids.length > 1, ids = [];
        r.solids.forEach((q, i) => { const ft = feat('step', 'Imported solid', 'add'); blobs[ft.id] = new Uint8Array(q.bytes); const p = newPart(q.name || (many ? `${base} ${i + 1}` : base), partDoc([], [ft], 'mm'), { color: q.color ? '#' + q.color.map(c => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, '0')).join('') : '#9aa8b8' }); P.parts.push(p); ids.push(p.id); });
        if (many) for (const id of ids) P.asm.items.push({ id: uid(), part: id, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
        commit(); renderPartSel(); toast(`Imported ${many ? r.solids.length + ' exact solids' : 'an exact solid'} from ${f.name}`); if (many) { needFit = true; setMode('asm'); } else { setActive(ids[0]); setMode('part'); } return;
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
  w.postMessage({ format: fmt, buffer: buf }, [buf]);
};
function makeEditable() {
  const pt = part(); if (pt.kind !== 'mesh') return; const f = feat('stl', pt.name + ' body', 'add'); blobs[f.id] = blobs[pt.id];
  pt.kind = 'feature'; pt.doc = partDoc([], [f], 'mm'); commit(); sel = f.id; renderTree(); renderProps(); buildActive();
}

// ---------------- global ----------------
$('#docName').oninput = e => { P.name = e.target.value; }; $('#docName').onchange = commit;
$('#bUndo').onclick = undo; $('#bRedo').onclick = redo;
window.addEventListener('keydown', e => {
  if ($('#mSketch').classList.contains('show')) return; const inField = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inField) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inField) { e.preventDefault(); redo(); }
  if ((e.key === 'Delete') && !inField && mode === 'part' && sel) delFeature(sel);
  if (e.key === 'Escape') { closeMenu(); closeDim(); tapbar(null); if (pickFor) { pickFor = null; renderProps(); } modalEl?.classList.remove('show'); if (mateState) { mateState = null; renderMates(); } }
});
function renderAll() { $('#docName').value = P.name; $('#stUnit').textContent = UL(); renderPartSel(); setMode(mode); }

// ---------------- boot ----------------
let boot = null, startMode = 'part';
try { const d = await DB.get('project'); if (d?.json) { boot = JSON.parse(d.json); boot.blobs = d.blobs; if (+localStorage.getItem('partstudio.time') > d.t + 5000) boot = null; } } catch (e) { }
if (!boot) try { boot = localStorage.getItem('partstudio.project'); } catch (e) { }
// Before version 3 every new part began with a box nobody asked for. Clear the untouched ones, once per saved project.
function dropStarters() {
  if (P.settings.starters) return; let n = 0; P.settings.starters = 1; const std = { w: '30', d: '20', h: '10', r: '0' }, used = new Set(P.asm.items.map(i => i.part));
  for (const p of P.parts) { const F = p.doc?.features, f = F?.[0]; if (F?.length === 1 && f.type === 'box' && f.name === 'Box 1' && !used.has(p.id) && Object.entries(std).every(([k, v]) => String(f.p[k]) === v) && ['x', 'y', 'z', 'rx', 'ry', 'rz'].every(k => String(f.p[k]) === '0')) { p.doc.features = []; n++; } }
  last = snapshot(); save(); if (n) setTimeout(() => toast('Removed the starter block' + (n > 1 ? 's' : '') + ' from the older version'), 800);
}
try { if (boot) { loadProject(boot); dropStarters(); startMode = 'part'; } else { loadProject(blankProject()); P.settings.starters = 1; last = snapshot(); } } catch (e) { loadProject(blankProject()); }
try { if (+localStorage.getItem('partstudio.busy') >= 2) { localStorage.removeItem('partstudio.busy'); if (boot) { rollback = 0; toast('The last rebuild did not finish, so this part is rolled back. Roll forward, or suppress the heavy step first.'); } } } catch (e) { }
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.__PS_WORKER) navigator.serviceWorker.register('./sw.js').catch(() => { });
$('#docName').value = P.name; $('#stUnit').textContent = UL(); setSpace(); renderPartSel(); if (narrow() && P.parts.some(p => p.kind === 'mesh' || p.doc.features.length)) sheet = 'shut'; setMode(startMode);
window.__ps = { get P() { return P; }, K, V, setMode, setActive, addFeature, buildActive, get activeOut() { return activeOut; }, cache, get sheet() { return lastSheet; }, load: o => { loadProject(o); afterLoad('part'); },
  mate: async (t, a, b) => { mateState = { type: t }; for (const [id, p] of [a, b]) { const it = P.asm.items.find(i => i.id === id), v = new THREE.Vector3(...p).applyMatrix4(mat4(it)); await mateClick({ object: { userData: { id } }, point: v, face: { normal: new THREE.Vector3(0, 0, 1) }, faceIndex: 0 }); } } };
}
