// Bring another project into this one as a subassembly: its parts, its shared sizes and its assembly, with mates.
const WORDS = new Set(['shape', 'rule', 'end', 'kind', 'fam', 'tsize', 'std', 'plane', 'axis', 'ref', 'across', 'text', 'pstd', 'port', 'fitc', 'hd', 'sec', 'sv', 'tat', 'picks', 'on', 'id', 'type', 'name', 'to', 'to2', 'how', 'form', 'size', 'font', 'talign']);
const swap = (s, M) => typeof s === 'string' ? s.replace(/[A-Za-z_]\w*/g, w => Object.hasOwn(M, w) ? M[w] : w) : s;
// give shared sizes other names, everywhere they are used
export function renameShared(o, M) {
  if (!Object.keys(M).length) return; const walk = (q, m) => { for (const k in q) if (!WORDS.has(k)) q[k] = swap(q[k], m); };
  for (const v of o.settings?.fits?.shared || []) { v.expr = swap(v.expr, M); v.name = M[v.name] || v.name; }
  for (const p of o.parts) { const d = p.doc; if (!d) continue; const own = new Set((d.vars || []).map(v => v.name)), m = Object.fromEntries(Object.entries(M).filter(([k]) => !own.has(k))); (d.vars || []).forEach(v => { v.expr = swap(v.expr, m); }); for (const c of d.configs || []) for (const k in c.vars || {}) c.vars[k] = swap(c.vars[k], m); for (const f of d.features || []) { walk(f.p, m); if (f.sk) { walk(f.sk, m); (f.sk.cons || []).forEach(c => { c.v = swap(c.v, m); }); } } if (d.holeComp) d.holeComp = swap(d.holeComp, m); }
  for (const a of [o.asm, ...(o.subs || []).map(s => s.asm)]) for (const m of a?.mates || []) { if (m.limX) m.limX = m.limX.map(x => swap(x, M)); for (const k of ['pitchX', 'relX']) if (m[k]) m[k] = swap(m[k], M); }
}
export function bring(P, o, uid) {
  o = JSON.parse(JSON.stringify(o)); if (o.root) { const s = (o.subs || []).find(q => q.id === o.open); if (s) s.asm = o.asm; o.asm = o.root; delete o.root; delete o.open; } if (!o.asm?.items?.length) o.asm = { items: (o.parts || []).slice(0, 1).map(p => ({ id: uid(), part: p.id, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, fixed: true })), mates: [] };
  const taken = new Set([...(P.settings.fits.shared || []).map(v => v.name), ...P.parts.flatMap(p => (p.doc?.vars || []).map(v => v.name))]), inside = new Set([...(o.settings?.fits?.shared || []).map(v => v.name), ...o.parts.flatMap(p => (p.doc?.vars || []).map(v => v.name))]), M = {};
  for (const v of o.settings?.fits?.shared || []) if (taken.has(v.name)) { let n = 2; while (taken.has(v.name + '_' + n) || inside.has(v.name + '_' + n)) n++; M[v.name] = v.name + '_' + n; inside.add(M[v.name]); } renameShared(o, M);
  const pid = new Map(o.parts.map(p => [p.id, uid()])), sid = new Map((o.subs || []).map(s => [s.id, uid()])), blobs = []; for (const p of o.parts) { if (p.kind === 'mesh') blobs.push([p.id, pid.get(p.id)]); p.id = pid.get(p.id); for (const f of p.doc?.features || []) if (f.type === 'part' && f.p.src) { const [a, c] = f.p.src.split('|'); f.p.src = (pid.get(a) || a) + (c ? '|' + c : ''); } }
  const fix = a => { for (const i of a.items) { if (i.part) i.part = pid.get(i.part); if (i.sub) i.sub = sid.get(i.sub); } for (const i of a.items) if (i.part && !o.parts.some(p => p.id === i.part)) i.gone = true; a.items = a.items.filter(i => !i.gone); return a; };
  const subs = (o.subs || []).map(s => ({ ...s, id: sid.get(s.id), asm: fix(s.asm) })), main = { id: uid(), name: o.name || 'Subassembly', asm: fix(o.asm) }; if (!main.asm.items.some(i => i.fixed)) main.asm.items[0].fixed = true; delete main.asm.cfg;
  P.parts.push(...o.parts); (P.subs ||= []).push(...subs, main); (P.settings.fits.shared ||= []).push(...(o.settings?.fits?.shared || [])); for (const k in o.settings?.mats || {}) (P.settings.mats ||= {})[k] ||= o.settings.mats[k];
  const inst = { id: uid(), sub: main.id, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, ...(P.asm.items.length ? {} : { fixed: true }) }; P.asm.items.push(inst); return { inst, sub: main, renamed: M, blobs };
}
