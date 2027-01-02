// Geometry worker. Uses the exact engine (OpenCascade); the mesh engine (Manifold) serves parts that contain an imported
// mesh, and is the fallback on browsers that cannot run the exact engine.
let mesh = null, exact = null, why = '', memory = null;
const b64 = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
async function unzip(u) { return u[0] === 0x1f && u[1] === 0x8b ? new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : u; }
async function meshEngine() {
  return mesh ||= (async () => {
    const [{ default: Module }, k] = await Promise.all([import('./manifold.js'), import('./kernel.js')]);
    const W = self.__WASM_B64 ? await Module({ wasmBinary: b64(self.__WASM_B64), locateFile: f => f }) : await Module({ locateFile: f => new URL(f, import.meta.url).href });
    W.setup(); return { W, ...k };
  })();
}
// a page that starts this worker again hands over the engine it compiled the first time, which saves the download, the unpacking and the compiling
const again = self.name === 'given' ? new Promise(r => { self.hand = r; self.onmessageerror = () => r(null); setTimeout(() => r(null), 4000); /* it never came: load it again */ }) : null;
// while the file is still coming in it is already unpacked and compiled, where that is known to work
const flows = typeof WebAssembly.compileStreaming === 'function' && /Chrome|Firefox/.test(self.navigator?.userAgent || '');
async function engineModule() {
  if (again) { const m = await again; if (m) return m; }
  let raw; if (self.__OCCT_KERNEL_B64) raw = b64(self.__OCCT_KERNEL_B64); else {
    const get = async () => { const r = await fetch(new URL('./vendor/occt/occt-wasm.wasm.gz', import.meta.url)); if (!r.ok) throw new Error('download failed (' + r.status + ')'); return r; };
    if (flows) try { return await WebAssembly.compileStreaming(new Response((await get()).body.pipeThrough(new DecompressionStream('gzip')), { headers: { 'Content-Type': 'application/wasm' } })); } catch (e) { if (/download failed/.test(e.message)) throw e; }
    raw = new Uint8Array(await (await get()).arrayBuffer());
  }
  return WebAssembly.compile(await unzip(raw));
}
async function exactEngine() {
  return exact ||= (async () => {
    try {
      const [mod, { OcctKernel }, glue, B] = await Promise.all([engineModule(), import('./vendor/occt/index.js'), import('./vendor/occt/occt-wasm.js'), import('./brep.js')]); if (!again) try { self.postMessage({ mod }); } catch (e) { /* this browser keeps it here */ }
      const log = console.log; console.log = (...a) => /\*\*\*|Transfer|^\s*$/.test(a.join(' ')) ? 0 : log(...a);
      // keep hold of the engine's memory so its size can be reported
      const createModule = o => glue.default({ ...o, instantiateWasm(imp, done) { WebAssembly.instantiate(mod, imp).then(inst => { memory = Object.values(inst.exports).find(v => v instanceof WebAssembly.Memory) || Object.values(imp).flatMap(m => Object.values(m)).find(v => v instanceof WebAssembly.Memory); done(inst, mod); }).catch(fail); return {}; } });
      let fail; const failed = new Promise((_, rej) => { fail = rej; });
      const K = await Promise.race([OcctKernel.init({ createModule }), failed]); return { K, B, X: new B.Exact(K) };
    } catch (e) { why = String(e?.message || e); return null; }
  })();
}
exactEngine(); // it is always needed, so it does not wait for the first question
// Stop without starting afresh. While the engine works no message reaches it, so each job comes with an address (a blob) that the page takes back when Stop is pressed. Between two steps the engine looks whether it is still there.
// What was built so far then stays. A step that does not end in time is still ended the hard way, by the page
const there = u => { try { const q = new XMLHttpRequest(); q.open('GET', u, false); q.send(); return q.status === 200 || q.status === 0 && q.response === '1'; } catch (e) { return false; } };
try { const u = URL.createObjectURL(new Blob(['1'])), a = there(u); URL.revokeObjectURL(u); if (a && !there(u)) self.postMessage({ soft: true }); } catch (e) { /* not in this browser */ }
const halting = u => { if (!u) return null; let gone = false, t = performance.now(); return last => { if (!gone && !last && performance.now() - t > 150) { gone = !there(u); t = performance.now(); } if (gone) throw Object.assign(new Error('cancelled'), { stopped: true }); }; };
const send = m => m && [m.pos.buffer, m.tri.buffer];
self.onmessage = async e => { let undo = null;
  const { id, kind, doc, opts = {}, items, fits } = e.data; if ('given' in e.data) { self.hand?.(e.data.given); return; }
  try {
    const x = await exactEngine(); if (x) { x.X.halt = halting(e.data.flag); const mark = x.X.K.checkpoint(); undo = () => x.X.free(mark); let at = performance.now(); x.X.said = step => { if (performance.now() - at > 120) { at = performance.now(); self.postMessage({ id, progress: { step } }); } }; /* which step of which part, for whoever waits */ } const t0 = performance.now(); const need = d => (d.features || []).some(f => f.type === 'stl' && !f.off);
    if (kind === 'hello') { self.postMessage({ id, engine: x ? 'exact' : 'mesh', why }); return; }
    if (kind === 'interfere') { if (x && !items.some(i => need(i.doc))) { const r = x.X.interfere(items, fits, (n, m, w) => self.postMessage({ id, progress: { n, m, w } })), q = r.mesh, thr = new Set(r.thr), far = r.far, farCut = r.farCut; delete r.mesh; const fine = !!q || !!r.fine, unsure = r.unsure || []; delete r.fine; delete r.unsure; if (q) { const m = await meshEngine(); q.keep = (k, v) => x.X.overl.pair.set(k, v); const O = m.meshOverlap(m.W, q, (n, m, w) => { x.X.halt?.(); if (w?.ids && (thr.has(w.ids.join(' ')) || thr.has(w.ids[1] + ' ' + w.ids[0]))) return; self.postMessage({ id, progress: { n, m, w } }); }), un = p => !thr.has(p.a + ' ' + p.b) && !thr.has(p.b + ' ' + p.a); r.push(...O); if (e.data.sure) { /* thinner than the net can tell: the exact solids are asked */ const s = x.X.spotCheck(items, fits, O.slim.filter(g => g.also.some(un)), Math.max(2500, 0.08 * (performance.now() - t0))); /* a big check may look a little longer */ r.push(...s.found); unsure.push(...s.unsure); } } self.postMessage({ id, pairs: r.map(p => thr.has(p.a + ' ' + p.b) || thr.has(p.b + ' ' + p.a) ? { ...p, thr: 1 } : p), unsure: unsure.map(g => ({ ...g, also: g.also.filter(p => !thr.has(p.a + ' ' + p.b) && !thr.has(p.b + ' ' + p.a)) })).filter(g => g.also.length), fine, far, farCut }); } else { const m = await meshEngine(); self.postMessage({ id, pairs: m.interfere(m.W, items, fits), approx: true }); } return; }
    if (kind === 'exactPair') { if (!x || items.some(i => need(i.doc))) throw new Error('This needs exact solids. An imported mesh (STL, 3MF) has none'); self.postMessage({ id, r: x.X.exactPair(items[0], items[1], fits) }); return; }
    if (kind === 'sides') { if (!x || need(doc)) { self.postMessage({ id, r: null }); return; } self.postMessage({ id, r: x.X.sides(doc, e.data.meshes, fits) }); return; }
    if (kind === 'gaps') { if (!x || items.some(i => need(i.doc))) throw new Error('Gaps need exact solids. Imported meshes have none'); self.postMessage({ id, ...x.X.gaps(items, e.data.lim, fits, (n, m) => { x.X.halt?.(); self.postMessage({ id, progress: { n, m } }); }, e.data.on) }); return; }
    if (kind === 'steps') { if (!x || need(doc)) throw new Error('This needs an exact solid, such as one from a STEP file. A mesh (STL, 3MF) only has triangles'); const R = await import('./rebuild.js'), r = x.X.toSteps(doc, e.data.meshes, fits, R, said => self.postMessage({ id, progress: { said } })); self.postMessage({ id, r }); return; }
    if (kind === 'compare') { // two parts laid over each other
      const C = await import('./compare.js'), say = p => self.postMessage({ id, progress: p }), skin = async q => { if (q.pos) return { pos: q.pos, tri: null }; const d = { ...q.doc, quality: 'fine' }; let o; if (x && !need(d)) o = x.X.build(d, { meshes: q.meshes, fits: q.fits || fits }); else { const m = await meshEngine(); o = m.build(m.W, d, { meshes: q.meshes, fits: q.fits || fits }); } if (!o.mesh?.pos?.length) throw new Error(`${q.name} has no solid to compare`); return { pos: Float32Array.from(o.mesh.pos), tri: o.mesh.tri && Uint32Array.from(o.mesh.tri) }; };
      const A = await skin(e.data.a); say({ n: 0.05 }); let B = await skin(e.data.b); say({ n: 0.1, said: e.data.how === 'best' ? 'Finding the best fit…' : 'Measuring the distances…' }); const l = C.lay(A, B, e.data.how, n => say({ n: 0.1 + 0.4 * n })); B = l.B; say({ n: 0.5, said: 'Measuring the distances…' });
      const a = C.apart(A, B, n => say({ n: 0.5 + 0.25 * n })), b = C.apart(B, A, n => say({ n: 0.75 + 0.25 * n })), t = Math.acos(Math.max(-1, Math.min(1, (l.R[0] + l.R[4] + l.R[8] - 1) / 2))) * 180 / Math.PI; self.postMessage({ id, a, b, moved: l.t, turned: t, R: l.R }, [a, b].flatMap(q => [q.pos.buffer, q.tri.buffer, q.d.buffer, q.w.buffer, q.norm.buffer, q.seam.buffer])); return; }
    if (kind === 'extents') { self.postMessage({ id, boxes: x && !items.some(i => need(i.doc)) ? x.X.extents(items, fits) : null }); return; }
    if (kind === 'probe') { self.postMessage({ id, hit: x && !need(doc) ? x.X.probe(doc, opts, e.data.q, e.data.tol) : null }); return; }
    if (kind === 'inertia') { if (!x) { self.postMessage({ id, unavailable: true }); return; } self.postMessage({ id, ...x.X.inertia(e.data.doc, e.data.meshes, fits) }); return; }
    if (kind === 'unfold') { if (!x) { self.postMessage({ id, unavailable: true }); return; } self.postMessage({ id, flat: x.X.unfold(e.data.doc, e.data.meshes, fits, e.data.k, e.data.base) }); return; }
    if (kind === 'gauge') { if (!x) { self.postMessage({ id, unavailable: true }); return; } x.X.said = step => self.postMessage({ id, progress: { step } }); try { self.postMessage({ id, ...x.X.gauge(e.data.picks, fits) }); } finally { x.X.said = null; } return; }
    if (kind === 'measure') { if (!x) { self.postMessage({ id, unavailable: true }); return; } self.postMessage({ id, ...x.X.measure(e.data.picks, fits) }); return; }
    if (kind === 'faceRef') { self.postMessage({ id, face: x && !need(doc) ? x.X.faceRef(doc, e.data.meshes, e.data.pick, fits) : null, unavailable: !x || need(doc) }); return; }
    if (kind === 'onFace') { if (!x || need(doc)) { self.postMessage({ id, unavailable: true }); return; } const W = await import('./onface.js'); self.postMessage({ id, r: x.X.holding(() => W.onFace(x.X, doc, e.data.meshes, e.data.asks, fits)) }); return; }
    if (kind === 'mateRefs') { if (!x || need(doc)) { self.postMessage({ id, unavailable: true }); return; } self.postMessage({ id, refs: x.X.mateRefs(doc, e.data.meshes, { q: e.data.q, tol: e.data.tol, ref: e.data.ref, show: e.data.show, any: e.data.any }, fits) }); return; }
    if (kind === 'path') { if (!x || need(doc)) { self.postMessage({ id, r: { miss: 'A mesh has no edges to follow' } }); return; } const W = await import('./pathread.js'); self.postMessage({ id, r: W.readPath(x.X, doc, e.data.meshes, e.data.o, fits) }); return; }
    if (kind === 'skins') { if (!x || need(doc)) { self.postMessage({ id, unavailable: true }); return; } const r = x.X.skins(doc, e.data.meshes, fits); self.postMessage({ id, r }, r ? r.flats.map(f => f.T.buffer) : []); return; }
    if (kind === 'bare') { if (!x || need(doc)) { self.postMessage({ id, unavailable: true }); return; } const r = x.X.bare(doc, e.data.meshes, fits, e.data); self.postMessage({ id, r }, r ? [r.pos.buffer, r.nor.buffer, r.tri.buffer] : []); return; }
    if (kind === 'slice') { if (!x || need(doc)) { self.postMessage({ id, unavailable: true }); return; } self.postMessage({ id, r: x.X.slice(doc, e.data.meshes, e.data.cut, fits) }); return; }
    if (kind === 'likeHoles') { if (!x || need(doc)) { self.postMessage({ id, unavailable: true }); return; } self.postMessage({ id, holes: x.X.likeHoles(doc, e.data.meshes, e.data.ref, fits) }); return; }
    if (kind === 'fem') { if (!x) throw new Error('A stress check needs the exact engine, which is not there on this device'); const W = await import('./femwork.js'), r = e.data.q.study === 'pick' ? W.pick(x.X, e.data.q, fits) : W.work(x.X, e.data.q, fits, p => self.postMessage({ id, progress: p })); self.postMessage({ id, r }, [...new Set([r.X, r.tri, r.part, r.U, ...Object.values(r.F), ...(r.modes || [])].filter(Boolean).map(a => a.buffer))]); return; }
    if (kind === 'looks') { if (!x || need(doc)) { self.postMessage({ id, axes: new Float32Array(0), sketches: [] }); return; } self.postMessage({ id, ...x.X.looks(doc, e.data.meshes, fits) }); return; }
    if (kind === 'areas') { self.postMessage({ id, r: x && !need(doc) ? x.X.areasIn(doc, e.data.meshes, e.data.sk, e.data.picks, fits) : null }); return; }
    if (kind === 'stepIn') { self.postMessage({ id, q: x && !need(doc) ? x.X.stepIn(doc, e.data.meshes, e.data.ring, e.data.lo, e.data.hi, fits) : null }); return; }
    if (kind === 'edgesRound') { if (!x || need(doc)) { self.postMessage({ id, edges: [] }); return; } self.postMessage({ id, edges: x.X.edgesRound(doc, e.data.meshes, e.data.q, e.data.loop, fits, e.data.wide) }); return; }
    if (kind === 'edgesFlat') { self.postMessage({ id, edges: x && !need(doc) ? x.X.edgesFlat(doc, e.data.meshes, e.data.M, fits) : [] }); return; }
    if (kind === 'edges2d') { if (!x || need(doc)) { self.postMessage({ id, edges: [] }); return; } self.postMessage({ id, edges: x.X.edgesSeen(doc, e.data.meshes, e.data.feat, fits, e.data.how) }); return; }
    if (kind === 'faceFlat') { if (!x || need(doc)) throw new Error('A flat outline needs the exact engine'); self.postMessage({ id, flat: x.X.faceFlat(doc, e.data.meshes, e.data.q, fits) }); return; }
    if (kind === 'project') { if (!x || items.some(i => need(i.doc))) { self.postMessage({ id, unavailable: true }); return; } self.postMessage({ id, ...x.X.project(items, e.data.views, fits) }); return; }
    if (kind === 'exportStep') { if (!x) throw new Error('STEP needs the exact engine, which this browser cannot run'); self.postMessage({ id, text: x.X.exportStep(items, e.data.name, fits, e.data.unit) }); return; }
    if (kind === 'importStep') { if (!x) { self.postMessage({ id, unavailable: true }); return; } const s = x.X.importStep(e.data.buffer); self.postMessage({ id, ...s, heap: memory?.buffer.byteLength || 0 }, [...new Set(s.parts.map(q => q.bytes.buffer))]); return; }
    let out; if (x && !need(doc)) out = x.X.build(doc, e.data.tag === 'active' ? { ...opts, on: step => self.postMessage({ id, progress: { step } }) } : opts); else { const m = await meshEngine(); out = m.build(m.W, doc, opts); out.engine = 'mesh'; }
    out.ms = Math.round(performance.now() - t0); out.heap = memory?.buffer.byteLength || 0;
    self.postMessage({ id, out }, [...send(out.mesh) || [], ...send(out.ghost) || []]);
  } catch (err) { if (err?.stopped) { try { undo?.(); } catch (e) { } self.postMessage({ id, stopped: true }); return; } const m = String(err?.message || err); self.postMessage({ id, fatal: m, at: err?.at, trap: /out of memory|memory access|unreachable|table index|call stack/i.test(m) || err instanceof WebAssembly.RuntimeError || err instanceof RangeError }); }
};
