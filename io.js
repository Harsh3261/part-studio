// File formats: STL (read/write), 3MF, ZIP (store), DXF (read), downloads, base64.
import { bulgeArc, bulgeThrough } from './curves.js';

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
const enc = new TextEncoder();

export function zip(files) { // files: [{name, data: Uint8Array|string}]
  const now = new Date(), tm = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, dt = Math.max(0, now.getFullYear() - 1980) << 9 | now.getMonth() + 1 << 5 | now.getDate(); // the date the way zip files write it
  const parts = [], central = [], used = new Set(), own = n => { let q = n, k = 2; while (used.has(q.toLowerCase())) { q = n.replace(/(\.[^.\/]*)?$/, e => ` (${k})${e}`); k++; } used.add(q.toLowerCase()); return q; }; let off = 0; // two files of one name would lie over each other
  for (const f of files) {
    const name = enc.encode(own(f.name)), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); /* names are UTF-8 */ h.setUint16(8, 0, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true); h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true); c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const csize = central.reduce((s, a) => s + a.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}

// objects: [{name, pos: Float32Array (indexed verts), tri: Uint32Array, matrix?: number[16] column-major}]
function tx(m, x, y, z) { return m ? [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]] : [x, y, z]; }

// Wavefront OBJ: one group per part, corners shared, millimetres, Z up
export function obj(objects) {
  const L = ['# Part Studio, millimetres, Z up']; let base = 1; for (const ob of objects) { const P = ob.pos, T = ob.tri, at = new Map(), ids = [], n = P.length / 3; L.push(`o ${String(ob.name || 'part').replace(/\s+/g, '_')}`); let k = 0; for (let i = 0; i < n; i++) { const v = tx(ob.matrix, P[3 * i], P[3 * i + 1], P[3 * i + 2]).map(q => +q.toFixed(5)), key = v.join(' '); if (!at.has(key)) { at.set(key, k++); L.push('v ' + key); } ids.push(at.get(key)); } const m = T ? T.length : n; for (let i = 0; i < m; i += 3) { const t = [0, 1, 2].map(j => ids[T ? T[i + j] : i + j] + base); if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) L.push('f ' + t.join(' ')); } base += k; }
  return L.join('\n') + '\n';
}
export function stl(objects) {
  const nTri = objects.reduce((s, o) => s + (o.tri ? o.tri.length / 3 : o.pos.length / 9), 0);
  const buf = new ArrayBuffer(84 + nTri * 50), dv = new DataView(buf);
  const head = enc.encode('Part Studio binary STL, units mm'); new Uint8Array(buf, 0, head.length).set(head);
  dv.setUint32(80, nTri, true); let o = 84;
  for (const ob of objects) {
    const P = ob.pos, T = ob.tri, n = T ? T.length / 3 : P.length / 9;
    for (let i = 0; i < n; i++) {
      const v = [0, 1, 2].map(k => { const id = T ? T[3 * i + k] : 3 * i + k; return tx(ob.matrix, P[3 * id], P[3 * id + 1], P[3 * id + 2]); });
      const ux = v[1][0] - v[0][0], uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2], wx = v[2][0] - v[0][0], wy = v[2][1] - v[0][1], wz = v[2][2] - v[0][2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1;
      dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true); o += 12;
      for (const p of v) { dv.setFloat32(o, p[0], true); dv.setFloat32(o + 4, p[1], true); dv.setFloat32(o + 8, p[2], true); o += 12; }
      o += 2;
    }
  }
  return new Uint8Array(buf);
}

export function threeMF(objects) {
  const xe = s => String(s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
  // each colour and material once, as the base materials of the 3MF core standard
  const mats = [], mk = ob => { if (!/^#[0-9a-f]{6}$/i.test(ob.color || '')) return -1; const n = ob.mat || 'Plastic', c = ob.color.toUpperCase(); let i = mats.findIndex(m => m[0] === n && m[1] === c); if (i < 0) i = mats.push([n, c]) - 1; return i; }, mi = objects.map(mk), MID = objects.length + 1;
  let res = mats.length ? `<basematerials id="${MID}">${mats.map(([n, c]) => `<base name="${xe(n)}" displaycolor="${c}FF"/>`).join('')}</basematerials>` : '', build = '';
  objects.forEach((ob, k) => {
    const P = ob.pos, T = ob.tri; const id = k + 1; const nv = P.length / 3;
    const vs = new Array(nv); for (let i = 0; i < nv; i++) { const p = tx(ob.matrix, P[3 * i], P[3 * i + 1], P[3 * i + 2]); vs[i] = `<vertex x="${+p[0].toFixed(5)}" y="${+p[1].toFixed(5)}" z="${+p[2].toFixed(5)}"/>`; }
    const ts = []; const nt = T ? T.length / 3 : nv / 3; for (let i = 0; i < nt; i++) ts.push(T ? `<triangle v1="${T[3 * i]}" v2="${T[3 * i + 1]}" v3="${T[3 * i + 2]}"/>` : `<triangle v1="${3 * i}" v2="${3 * i + 1}" v3="${3 * i + 2}"/>`);
    res += `<object id="${id}" type="model" name="${xe(ob.name)}"${mi[k] >= 0 ? ` pid="${MID}" pindex="${mi[k]}"` : ''}><mesh><vertices>${vs.join('')}</vertices><triangles>${ts.join('')}</triangles></mesh></object>`;
    build += `<item objectid="${id}"/>`;
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Application">Part Studio</metadata><resources>${res}</resources><build>${build}</build></model>`;
  return zip([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>' },
    { name: '3D/3dmodel.model', data: model }
  ]);
}

export function readSTL(buf) { // -> Float32Array triangle soup
  const dv = new DataView(buf);
  if (buf.byteLength >= 84) {
    const n = dv.getUint32(80, true);
    if (84 + n * 50 === buf.byteLength) {
      const out = new Float32Array(n * 9);
      for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) out[9 * i + k] = dv.getFloat32(84 + i * 50 + 12 + k * 4, true);
      return out;
    }
  }
  const txt = new TextDecoder().decode(buf); const re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g; const v = []; let m;
  while ((m = re.exec(txt))) v.push(+m[1], +m[2], +m[3]);
  if (!v.length || v.length % 9) throw new Error('Not a readable STL file');
  return new Float32Array(v);
}

// Outlines to DXF, R12 so that every cutter's software reads it: true lines, arcs and circles, no chains of short lines.
// layers: [{ name, colour, loops: [{ t: 'circle', c, d } | { t: 'poly', pts: [[x, y, _, bend]], open }] }]. Sizes come in mm and go out in the unit asked for
// a zip read back: the files in it whose name fits. Packed ones are unpacked by the browser
export async function unzip(buf, want) { const b = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder(); let e = b.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('This file is damaged: its table of contents is missing'); const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = []; for (let i = 0; i < n && dv.getUint32(p, true) === 0x02014b50; i++) { const how = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), a = dv.getUint16(p + 28, true), x = dv.getUint16(p + 30, true), c = dv.getUint16(p + 32, true), at = dv.getUint32(p + 42, true), name = dec.decode(b.subarray(p + 46, p + 46 + a)); p += 46 + a + x + c; if (!want(name)) continue; const s = at + 30 + dv.getUint16(at + 26, true) + dv.getUint16(at + 28, true); let d = b.subarray(s, s + size); if (how === 8) d = new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); else if (how) throw new Error('This file is packed in a way that cannot be read here'); out.push({ name, text: dec.decode(d) }); } return out; }
// 3MF → [{ name, soup (triangles in mm, where they stand), color }]. Objects can be made of other objects, also from other files in it
export async function read3MF(buf) {
  const F = await unzip(buf, n => /\.model$/i.test(n)); if (!F.length) throw new Error('There is no model in this 3MF file'); const attr = (s, k) => (new RegExp(`(?:^|\\s)(?:\\w+:)?${k}\\s*=\\s*"([^"]*)"`).exec(s) || [])[1], MM3 = { micron: 1e-3, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 }, mat = s => { const v = String(s || '').trim().split(/\s+/).map(Number); return v.length === 12 && v.every(isFinite) ? v : [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; }, mul = (a, b) => { const o = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) o.push(a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c] + (r === 3 ? b[9 + c] : 0)); return o; }, text = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const files = new Map(); for (const f of F) { const t = f.text, k = MM3[attr((/<(?:\w+:)?model\b[^>]*>/.exec(t) || [''])[0], 'unit') || 'millimeter'] || 1, obs = new Map(), cols = new Map(); for (const m of t.matchAll(/<(?:\w+:)?basematerials\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?basematerials>/g)) cols.set(attr(m[1], 'id'), [...m[2].matchAll(/displaycolor\s*=\s*"(#[0-9a-f]{6})/gi)].map(q => q[1])); for (const m of t.matchAll(/<(?:\w+:)?object\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?object>/g)) { const V = [], T = [], C = []; for (const v of m[2].matchAll(/<(?:\w+:)?vertex\b([^>]*)>/g)) V.push(+attr(v[1], 'x') * k, +attr(v[1], 'y') * k, +attr(v[1], 'z') * k); for (const v of m[2].matchAll(/<(?:\w+:)?triangle\b([^>]*)>/g)) T.push(+attr(v[1], 'v1'), +attr(v[1], 'v2'), +attr(v[1], 'v3')); for (const c of m[2].matchAll(/<(?:\w+:)?component\b([^>]*)>/g)) C.push({ id: attr(c[1], 'objectid'), path: attr(c[1], 'path'), m: mat(attr(c[1], 'transform')) }); obs.set(attr(m[1], 'id'), { V, T, C, type: attr(m[1], 'type'), name: text(attr(m[1], 'name') || ''), color: cols.get(attr(m[1], 'pid'))?.[+attr(m[1], 'pindex') || 0] }); } const items = [...t.matchAll(/<(?:\w+:)?item\b([^>]*)>/g)].map(q => ({ id: attr(q[1], 'objectid'), path: attr(q[1], 'path'), m: mat(attr(q[1], 'transform')) })); files.set('/' + f.name.replace(/^\//, ''), { obs, items, k }); }
  const main = [...files].find(([, f]) => f.items.length) || [...files][0], out = [], walk = (file, id, M, put, deep) => { const o = files.get(file)?.obs.get(id), k = files.get(file)?.k || 1; if (!o || deep > 12) return; for (const v of o.T) { const p = o.V.slice(3 * v, 3 * v + 3); for (let c = 0; c < 3; c++) put.push(p[0] * M[c] + p[1] * M[3 + c] + p[2] * M[6 + c] + M[9 + c]); } for (const c of o.C) { const q = c.m.slice(); for (let i = 9; i < 12; i++) q[i] *= k; walk(c.path || file, c.id, mul(q, M), put, deep + 1); } };
  for (const it of main[1].items.length ? main[1].items : [...main[1].obs.keys()].map(id => ({ id, m: mat() }))) { const file = it.path || main[0], o = files.get(file)?.obs.get(it.id); if (!o || o.type === 'support' || o.type === 'other') continue; const M = it.m.slice(); for (let i = 9; i < 12; i++) M[i] *= main[1].k; const put = []; walk(file, it.id, M, put, 0); if (put.length) out.push({ name: o.name, color: o.color, soup: Float32Array.from(put) }); } return out;
}
export function dxf(layers, unit = 'mm') {
  const k = unit === 'in' ? 1 / 25.4 : unit === 'cm' ? 0.1 : 1, f = v => { const s = (v * k).toFixed(6).replace(/0+$/, '').replace(/\.$/, '.0'); return s === '-0.0' ? '0.0' : s; }, deg = v => { let a = v * 180 / Math.PI % 360; if (a < 0) a += 360; return a.toFixed(6); }, o = [], put = (...a) => { for (let i = 0; i < a.length; i += 2) o.push(String(a[i]), String(a[i + 1])); }, B = [Infinity, Infinity, -Infinity, -Infinity], see = (x, y) => { B[0] = Math.min(B[0], x); B[1] = Math.min(B[1], y); B[2] = Math.max(B[2], x); B[3] = Math.max(B[3], y); }, E = [];
  for (const l of layers) for (const e of l.loops) { if (e.t === 'circle') { E.push([0, 'CIRCLE', 8, l.name, 10, f(e.c[0]), 20, f(e.c[1]), 30, '0.0', 40, f(e.d / 2)]); see(e.c[0] - e.d / 2, e.c[1] - e.d / 2); see(e.c[0] + e.d / 2, e.c[1] + e.d / 2); continue; }
    e.pts.forEach((p, i) => { if (e.open && i === e.pts.length - 1) return; const q = e.pts[(i + 1) % e.pts.length], b = p[3] || 0; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-7) return; see(p[0], p[1]); see(q[0], q[1]); if (Math.abs(b) < 1e-7) { E.push([0, 'LINE', 8, l.name, 10, f(p[0]), 20, f(p[1]), 30, '0.0', 11, f(q[0]), 21, f(q[1]), 31, '0.0']); return; } const a = bulgeArc(p, q, b), s = Math.atan2(p[1] - a.c[1], p[0] - a.c[0]), t = Math.atan2(q[1] - a.c[1], q[0] - a.c[0]); a.pts.forEach(v => see(v[0], v[1])); E.push([0, 'ARC', 8, l.name, 10, f(a.c[0]), 20, f(a.c[1]), 30, '0.0', 40, f(a.r), 50, deg(b > 0 ? s : t), 51, deg(b > 0 ? t : s)]); }); }
  put(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, unit === 'in' ? 1 : unit === 'cm' ? 5 : 4, 9, '$MEASUREMENT', 70, unit === 'in' ? 0 : 1, 9, '$EXTMIN', 10, f(B[0]), 20, f(B[1]), 30, '0.0', 9, '$EXTMAX', 10, f(B[2]), 20, f(B[3]), 30, '0.0', 0, 'ENDSEC');
  put(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 1, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, '0.0', 0, 'ENDTAB', 0, 'TABLE', 2, 'LAYER', 70, layers.length); for (const l of layers) put(0, 'LAYER', 2, l.name, 70, 0, 62, l.colour || 7, 6, 'CONTINUOUS'); put(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES'); for (const e of E) put(...e); put(0, 'ENDSEC', 0, 'EOF'); return o.join('\r\n') + '\r\n';
}

// DXF -> closed outlines and circles in mm. Lines, arcs, circles, polylines with bulges, whole and part ellipses, and splines as they really run
export function readDXF(text) {
  const L = text.split(/\r?\n/); const pairs = [];
  for (let i = 0; i + 1 < L.length; i += 2) pairs.push([parseInt(L[i].trim(), 10), L[i + 1].trim()]);
  let units = 4, unitSaid = false; for (let i = 0; i < pairs.length - 1; i++) if (pairs[i][1] === '$INSUNITS') { units = parseInt(pairs[i + 1][1], 10); unitSaid = units in { 1: 1, 2: 1, 4: 1, 5: 1, 6: 1 }; break; }
  const k = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 }[units] || 1;
  let i = pairs.findIndex(p => p[0] === 2 && p[1] === 'ENTITIES'); if (i < 0) i = 0;
  const ents = []; let cur = null;
  for (; i < pairs.length; i++) {
    const [c, v] = pairs[i];
    if (c === 0) { if (v === 'ENDSEC') break; cur = { type: v, d: [] }; ents.push(cur); continue; }
    if (cur) cur.d.push([c, v]);
  }
  // an outline is a list of [x, y, b]: b bends the piece to the next point into an arc (tan of a quarter of its angle, as DXF writes it), so arcs stay arcs
  const segs = [], rings = [], rounds = [], RD = Math.PI / 180;
  const arc = (cx, cy, r, a1, a2) => { let da = a2 - a1; while (da <= 1e-9) da += 360; while (da > 360 + 1e-9) da -= 360; const n = da > 180 ? 2 : 1, b = Math.tan(da / n * RD / 4), at = q => { const a = (a1 + da * q / n) * RD; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }; return Array.from({ length: n + 1 }, (_, q) => [...at(q), q < n ? b : 0]); };
  // any curve as a chain of arcs that never strays more than a couple of microns from it
  const arcs = (f, t0, t1, n0) => { const out = []; 
    const off = (a, b, k, p) => { const x = b[0] - a[0], y = b[1] - a[1], c = Math.hypot(x, y); if (Math.abs(k) < 1e-9) return Math.abs((p[0] - a[0]) * y - (p[1] - a[1]) * x) / (c || 1); const th = 4 * Math.atan(k), r = c / (2 * Math.sin(th / 2)), h = r * Math.cos(th / 2), cx = (a[0] + b[0]) / 2 - y / c * h, cy = (a[1] + b[1]) / 2 + x / c * h; return Math.abs(Math.hypot(p[0] - cx, p[1] - cy) - Math.abs(r)); };
    const cut = (u, v, a, b, d) => { const m = f((u + v) / 2), k = Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9 ? 0 : bulgeThrough(a, m, b), e = Math.max(off(a, b, k, f(u + (v - u) / 4)), off(a, b, k, f(u + (v - u) * 3 / 4))); if (d < 9 && e * Math.abs(unit) > 0.002) { cut(u, (u + v) / 2, a, m, d + 1); cut((u + v) / 2, v, m, b, d + 1); } else out.push([a[0], a[1], k]); };
    for (let q = 0; q < n0; q++) { const u = t0 + (t1 - t0) * q / n0, v = t0 + (t1 - t0) * (q + 1) / n0; cut(u, v, f(u), f(v), 0); } out.push([...f(t1), 0]); return out; };
  const unit = k, g = (e, c) => { const f = e.d.find(p => p[0] === c); return f ? parseFloat(f[1]) : 0; }, all = (e, c) => e.d.filter(p => p[0] === c).map(p => parseFloat(p[1]));
  const put = (vs, closed) => { const P = vs.filter((p, a) => !a || Math.hypot(p[0] - vs[a - 1][0], p[1] - vs[a - 1][1]) > 1e-9); if (closed) { if (P.length > 1 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 1e-9) P.pop(); rings.push(P); } else if (P.length > 1) segs.push(P); };
  let skipped = 0; for (let j = 0; j < ents.length; j++) {
    const e = ents[j], mir = g(e, 230) < 0 ? -1 : 1; // drawn seen from behind
    if (e.type === 'LINE') segs.push([[g(e, 10), g(e, 20), 0], [g(e, 11), g(e, 21), 0]]);
    else if (e.type === 'CIRCLE') rounds.push({ c: [mir * g(e, 10), g(e, 20)], d: 2 * g(e, 40) });
    else if (e.type === 'ARC') { const a = arc(mir * g(e, 10), g(e, 20), g(e, 40), mir < 0 ? 180 - g(e, 51) : g(e, 50), mir < 0 ? 180 - g(e, 50) : g(e, 51)); segs.push(a); }
    else if (e.type === 'ELLIPSE') { const cx = g(e, 10), cy = g(e, 20), mx = g(e, 11), my = g(e, 21), ra = g(e, 40) || 1, a = g(e, 41); let b = e.d.some(p => p[0] === 42) ? g(e, 42) : 2 * Math.PI; if (b <= a) b += 2 * Math.PI; const full = b - a > 2 * Math.PI - 1e-6, P = arcs(t => [cx + mx * Math.cos(t) - my * ra * mir * Math.sin(t), cy + my * Math.cos(t) + mx * ra * mir * Math.sin(t)], a, b, full ? 8 : Math.max(1, Math.ceil((b - a) / (Math.PI / 4)))); put(P, full); }
    else if (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') {
      const vs = []; let flags = g(e, 70); if (e.type === 'POLYLINE') { while (j + 1 < ents.length && ents[j + 1].type === 'VERTEX') { j++; if (g(ents[j], 70) & 16) continue; vs.push([mir * g(ents[j], 10), g(ents[j], 20), mir * g(ents[j], 42)]); } } else for (const [c, v] of e.d) { if (c === 10) vs.push([mir * parseFloat(v), 0, 0]); if (c === 20 && vs.length) vs[vs.length - 1][1] = parseFloat(v); if (c === 42 && vs.length) vs[vs.length - 1][2] = mir * parseFloat(v); }
      put(vs, flags & 1); }
    else if (e.type === 'SPLINE') { const P = []; for (const [c, v] of e.d) { if (c === 10) P.push([parseFloat(v), 0]); if (c === 20 && P.length) P[P.length - 1][1] = parseFloat(v); } const p = g(e, 71) || 3, U = all(e, 40), W = all(e, 41); if (P.length <= p || U.length !== P.length + p + 1) { const F = []; for (const [c, v] of e.d) { if (c === 11) F.push([parseFloat(v), 0, 0]); if (c === 21 && F.length) F[F.length - 1][1] = parseFloat(v); } if (F.length > 1) segs.push(F); else skipped++; continue; }
      const at = t => { let s = p; while (s < P.length - 1 && t >= U[s + 1]) s++; const D = Array.from({ length: p + 1 }, (_, q) => { const w = W.length === P.length ? W[s - p + q] : 1, r = P[s - p + q]; return [r[0] * w, r[1] * w, w]; }); for (let r = 1; r <= p; r++) for (let q = p; q >= r; q--) { const lo = U[s - p + q], hi = U[s + 1 + q - r], a = hi > lo ? (t - lo) / (hi - lo) : 0; D[q] = D[q].map((v, z) => (1 - a) * D[q - 1][z] + a * v); } return [D[p][0] / D[p][2], D[p][1] / D[p][2]]; };
      const K = [...new Set(U.slice(p, P.length + 1))]; let Q = []; for (let q = 0; q + 1 < K.length; q++) { const s = arcs(at, K[q], K[q + 1] - (q + 2 < K.length ? 1e-12 * (K[q + 1] - K[q]) : 0), 2); if (Q.length) Q.pop(); Q.push(...s); } put(Q, Q.length > 2 && Math.hypot(Q[0][0] - Q[Q.length - 1][0], Q[0][1] - Q[Q.length - 1][1]) < 1e-7); }
    else if (e.type === 'INSERT') skipped++;
  }
  // chain open pieces into outlines: the ends that meet first, then those with ever larger gaps, always the nearest first. How far the drawing lies from zero says nothing about a gap
  const unitMM = Math.abs(k), back = s => s.map((p, a) => [p[0], p[1], a ? -s[a - 1][2] : 0]).reverse().map((p, a, L) => [p[0], p[1], a + 1 < L.length ? p[2] : 0]), join = (a, b) => [...a.slice(0, -1), ...b.map((p, i) => i ? p : [a[a.length - 1][0], a[a.length - 1][1], p[2]])], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), all2 = segs.flat(), side = all2.length ? Math.max(...[0, 1].map(q => all2.reduce((m, p) => Math.max(m, p[q]), -Infinity) - all2.reduce((m, p) => Math.min(m, p[q]), Infinity))) : 0;
  let pool = segs.map((s, i) => ({ L: s.slice(), S: [i] })), gap = 0; const levels = [1e-4, 1e-3, 1e-2, 5e-2].map(v => v / unitMM); { const t = Math.min(5e-3 * side, 0.5 / unitMM); if (t > levels[3]) levels.push(t); }
  for (const t of levels) {
    const grid = new Map(), key = p => [Math.floor(p[0] / t / 2), Math.floor(p[1] / t / 2)], add = (c, s, p) => { const e = { c, s, p }, q = key(p).join(); (grid.get(q) || grid.set(q, new Set()).get(q)).add(e); c[s] = e; }, del = e => grid.get(key(e.p).join())?.delete(e), ends = c => { add(c, 'A', c.L[0]); add(c, 'B', c.L[c.L.length - 1]); };
    const near = e => { const [x, y] = key(e.p); let best = null, bd = t; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of grid.get([x + i, y + j].join()) || []) if (q.c !== e.c) { const d = far(q.p, e.p); if (d <= bd) { bd = d; best = q; } } return best && { e: best, d: bd }; };
    const long = c => c.L.reduce((s, p, i) => i ? s + far(p, c.L[i - 1]) : 0, 0), shuts = c => c.L.length > 3 || c.L.length > 2 && c.L.some(p => p[2]); for (const c of pool) ends(c);
    for (const c of pool) { if (c.gone) continue; for (let n = 0; n < 1e5; n++) { const own = far(c.A.p, c.B.p), a = near(c.B), b = a ? null : near(c.A); if (shuts(c) && own <= t && own < 0.02 * long(c) && own <= (a?.d ?? b?.d ?? Infinity)) { gap = Math.max(gap, own); del(c.A); del(c.B); c.L.pop(); c.L.S = c.S; rings.push(c.L); c.gone = true; break; } const f = a || b; if (!f) break; gap = Math.max(gap, f.d); const o = f.e.c; if (b) { c.L = back(c.L); } c.L = join(c.L, f.e === o.A ? o.L : back(o.L)); c.S.push(...o.S); for (const e of [c.A, c.B, o.A, o.B]) del(e); o.gone = true; ends(c); } }
    pool = pool.filter(c => !c.gone);
  }
  // lines that branch: where more than two of them meet, the way round the outside is the outline, and what lies inside it or ends nowhere is left out
  if (pool.length && segs.length < 4000) {
    const left = new Set(pool.flatMap(c => c.S)), T = levels[3], N = [], node = p => { let b = -1, bd = T; N.forEach((q, i) => { const d = far(q, p); if (d <= bd) { bd = d; b = i; } }); return b < 0 ? N.push(p) - 1 : b; };
    const All = segs.map((s, i) => ({ s, i, a: node(s[0]), b: node(s[s.length - 1]) })); { /* whatever hangs together with a line that was left over is looked at again as a whole */ const on = new Set(All.filter(e => left.has(e.i)).flatMap(e => [e.a, e.b])); for (let n = -1; n !== on.size;) { n = on.size; for (const e of All) if (on.has(e.a) || on.has(e.b)) { on.add(e.a); on.add(e.b); } } All.forEach(e => { e.on = on.has(e.a); }); }
    let Ed = All.filter(e => e.on && e.a !== e.b); for (let i = rings.length - 1; i >= 0; i--) if (rings[i].S?.some(k => All[k].on)) { rings[i].again = true; } for (let n = -1; n !== Ed.length;) { n = Ed.length; const D = new Map(); for (const e of Ed) for (const k of [e.a, e.b]) D.set(k, (D.get(k) || 0) + 1); Ed = Ed.filter(e => D.get(e.a) > 1 && D.get(e.b) > 1); }
    let found = false; const way = (e, k) => { const s = e.a === k ? e.s : back(e.s), b = s[0][2] || 0; return { e, s, to: e.a === k ? e.b : e.a, w: Math.atan2(s[1][1] - s[0][1], s[1][0] - s[0][0]) - 2 * Math.atan(b) }; }, TAU = 2 * Math.PI;
    for (let g = 0; Ed.length && g < 200; g++) { const S = [...new Set(Ed.flatMap(e => [e.a, e.b]))].sort((x, y) => N[x][0] - N[y][0] || N[x][1] - N[y][1])[0], out = [], used = new Set(), twice = new Set(), gone = new Set() /* gone along one way: the line itself, the other way: its points */; let at = S, from = Math.PI, ok = false; for (let n = 0; n <= 2 * Ed.length; n++) { const W = Ed.filter(e => e.a === at || e.b === at).map(e => way(e, at)).filter(q => !gone.has(q.e.a === at ? q.e : q.e.s)).map(q => ({ ...q, t: ((q.w - from) % TAU + TAU) % TAU || TAU })).sort((x, y) => x.t - y.t)[0]; if (!W) break; gone.add(W.e.a === at ? W.e : W.e.s); if (used.has(W.e)) { used.delete(W.e); twice.add(W.e); } else used.add(W.e); out.push([W.s, W.e]); const l = W.s, m = l[l.length - 1], z = l[l.length - 2]; from = Math.atan2(z[1] - m[1], z[0] - m[0]) + 2 * Math.atan(z[2] || 0); at = W.to; if (at === S) { ok = true; break; } }
      for (const e of twice) used.add(e); const O = out.filter(q => !twice.has(q[1])).map(q => q[0]), one = O.every((s, i) => !i || far(s[0], O[i - 1][O[i - 1].length - 1]) <= 2 * T); if (ok && one && O.length > 1) { const L = O.reduce((a, b) => join(a, b)); L.pop(); if (L.length > 2 || L.some(p => p[2])) { rings.push(L); found = true; pool.length = Math.max(0, pool.length - 1); } } const box = out.flatMap(q => q[0]), x0 = Math.min(...box.map(p => p[0])) - T, x1 = Math.max(...box.map(p => p[0])) + T, y0 = Math.min(...box.map(p => p[1])) - T, y1 = Math.max(...box.map(p => p[1])) + T; Ed = Ed.filter(e => !used.has(e) && !(ok && e.s.every(p => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1))); }
    if (found) for (let i = rings.length - 1; i >= 0; i--) if (rings[i].again) rings.splice(i, 1);
  }
  const open = pool.length;
  const ok = rings.filter(l => l.length > 2 || l.length === 2 && l.some(p => p[2])); return { loops: ok.map(l => l.map(p => [p[0] * k, p[1] * k, p[2]])), rounds: rounds.filter(q => q.d > 0).map(q => ({ c: q.c.map(v => v * k), d: q.d * k })), open, skipped, units: k, said: unitSaid, gap: gap * unitMM };
}

export const b64 = {
  enc(u8) { let s = ''; const C = 0x8000; for (let i = 0; i < u8.length; i += C) s += String.fromCharCode.apply(null, u8.subarray(i, i + C)); return btoa(s); },
  dec(s) { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
};

const ALLOWED = 'gif png jpg jpeg webp mp4 webm mov txt json md docx pptx epub csv ttf html svg pdf xlsx zip fig'.split(' ');
// Save a file. Inside Claude the page uses the downloads capability (STL/3MF go inside a .zip there); elsewhere a normal download.
export async function saveFile(name, data, toast) {
  const blob = data instanceof Blob ? data : new Blob([data]);
  const host = window.claude && typeof window.claude.use === 'function';
  if (host) {
    let dl = null; try { dl = await window.claude.use('downloads'); } catch (e) { }
    if (dl) {
      let fname = name, payload = blob; const ext = name.split('.').pop().toLowerCase();
      if (!ALLOWED.includes(ext)) { fname = name + '.zip'; payload = zip([{ name, data: new Uint8Array(await blob.arrayBuffer()) }]); toast && toast('Saved inside a .zip — unzip it, then open the file in your slicer'); }
      try { await dl.save({ filename: fname, data: payload }); return true; }
      catch (e) { if (e && e.code === 'declined') return false; if (e && e.code === 'host_unavailable') { toast && toast('This app cannot save files here. Open the page in a browser to save.'); return false; } }
    }
  }
  // a file that does not say what it is gets a guess from Safari, and with it an ending of its own behind ours
  const url = URL.createObjectURL(blob.type ? blob : blob.slice(0, blob.size, /\.csv$/i.test(name) ? 'text/csv' : 'application/octet-stream')); const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); return true;
}

// Single-page PDF holding a JPEG of the sheet at its real size.
// pages: [{jpg, w, h (mm), pw, ph (pixels)}]
export function pdfFromJpegs(pages) {
  const parts = [], offs = []; let len = 0; const push = s => { const b = typeof s === 'string' ? enc.encode(s) : s; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); (Array.isArray(body) ? body : [body]).forEach(push); push('\nendobj\n'); };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'); obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + 3 * i} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  pages.forEach((p, i) => { const n = 3 + 3 * i, W = (p.w * 72 / 25.4).toFixed(2), H = (p.h * 72 / 25.4).toFixed(2), cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`);
    obj(n + 1, [`<< /Type /XObject /Subtype /Image /Width ${p.pw} /Height ${p.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpg.length} >>\nstream\n`, p.jpg, '\nendstream']); obj(n + 2, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`); });
  const N = 3 + 3 * pages.length, xref = len; push(`xref\n0 ${N}\n0000000000 65535 f \n${Array.from({ length: N - 1 }, (_, i) => String(offs[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${N} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
