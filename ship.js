// A project file that brings its built shapes along: a large machine then stands there at once on the next device, instead of being built again step by step.
// In front stands what it is, behind it everything pressed together: the project as text, the list of shapes, and their numbers one after the other.
export const MARK = 'PSSH1\n', FMT = 1; // FMT goes up when a built shape looks different inside. Shapes of another FMT are left out, the project opens all the same
const KIND = [Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray], ODD = { NaN: NaN, Infinity: Infinity, '-Infinity': -Infinity };
// numbers in long rows go out of the tree and into one line of bytes
export function split(o) {
  const B = []; let at = 0; const walk = v => {
    if (typeof v === 'number' && !Number.isFinite(v)) return { $n: String(v) }; if (!v || typeof v !== 'object') return v;
    if (ArrayBuffer.isView(v)) { const k = KIND.indexOf(v.constructor); if (k < 0) throw new Error('unknown row'); const pad = (8 - at % 8) % 8; if (pad) { B.push(new Uint8Array(pad)); at += pad; } B.push(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); const r = { $a: [k, at, v.length] }; at += v.byteLength; return r; }
    if (Array.isArray(v)) return v.map(walk); const p = Object.getPrototypeOf(v); if (p !== Object.prototype && p !== null) throw new Error('unknown thing'); const r = {}; for (const k in v) if (v[k] !== undefined && typeof v[k] !== 'function') r[k] = walk(v[k]); return r;
  }; return { tree: walk(o), bytes: B, size: at };
}
export function join(tree, buf, base) {
  const walk = v => { if (!v || typeof v !== 'object') return v; if (Array.isArray(v)) return v.map(walk); if (Array.isArray(v.$a)) { const [k, at, n] = v.$a, T = KIND[k]; if (!T || !(at >= 0) || !(n >= 0) || base + at + n * T.BYTES_PER_ELEMENT > buf.byteLength) throw new Error('The file is not whole'); const o = base + at; return new T(buf.slice(o, o + n * T.BYTES_PER_ELEMENT)); } if ('$n' in v) return ODD[v.$n]; const r = {}; for (const k of Object.keys(v)) if (k !== '__proto__') r[k] = walk(v[k]); return r; };
  return walk(tree);
}
// L: [{ id, cfg, plain, sum, out }] → a file
export async function wrap(text, L, version) {
  if (!('CompressionStream' in globalThis)) throw new Error('This browser is too old for it. Save project works'); const E = new TextEncoder(), shapes = [], bytes = []; let at = 0;
  for (const q of L) { let s; try { s = split(q.out); } catch (e) { continue; } const pad = (8 - at % 8) % 8; if (pad) { bytes.push(new Uint8Array(pad)); at += pad; } shapes.push({ id: q.id, cfg: q.cfg || '', plain: !!q.plain, sum: q.sum, at, tree: s.tree }); bytes.push(...s.bytes); at += s.size; }
  const head = E.encode(JSON.stringify({ fmt: FMT, version, project: text, shapes })), n = new Uint8Array(8); new DataView(n.buffer).setUint32(0, head.length, true); const fill = new Uint8Array((8 - head.length % 8) % 8);
  const Z = await new Response(new Blob([n, head, fill, ...bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).blob(); return { blob: new Blob([MARK, Z], { type: 'application/octet-stream' }), shapes: shapes.length, raw: at };
}
export async function unwrap(file) {
  if (!('DecompressionStream' in globalThis)) throw new Error('This browser is too old for this file'); let buf; try { buf = await new Response(file.slice(MARK.length).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); } catch (e) { throw new Error('The file is not whole. Copy it again'); }
  const n = new DataView(buf).getUint32(0, true); let h; try { h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))); } catch (e) { throw new Error('The file is not whole. Copy it again'); }
  const base = 8 + n + (8 - n % 8) % 8, shapes = []; if (h.fmt === FMT) for (const q of h.shapes || []) try { shapes.push({ id: q.id, cfg: q.cfg, plain: q.plain, sum: q.sum, out: join(q.tree, buf, base + q.at) }); } catch (e) { } return { text: h.project, shapes, version: h.version };
}
