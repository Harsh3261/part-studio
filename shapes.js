// Shapes that took a while to build are kept on this device, so that a large project stands there at once the next time it is opened.
// Nothing leaves the device. At most 200 MB are used, and what was not needed for the longest time goes first.
const NAME = 'partstudio-shapes', MAX = 2e8; let db = null, off = false;
const open = () => db ||= new Promise((res, rej) => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => { r.result.createObjectStore('out'); r.result.createObjectStore('idx'); }; r.onsuccess = () => { r.result.onclose = () => { db = null; }; res(r.result); }; r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked')); setTimeout(() => rej(new Error('timeout')), 3000); });
const tx = async (S, m, f) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(S, m), r = f(...S.map(s => t.objectStore(s))); t.oncomplete = () => res(r?.result); t.onerror = t.onabort = () => rej(t.error); }); };
const weigh = (o, d = 0) => !o || typeof o !== 'object' || d > 6 ? 8 : ArrayBuffer.isView(o) ? o.byteLength : Object.values(o).reduce((s, v) => s + weigh(v, d + 1), 16);
// two sums over the text, 106 bits together: short, and good enough to tell one part from another
function sum(s) { let a = 0xdeadbeef, b = 0x41c6ce57, c = 0x9e3779b9, d = 0x7f4a7c15; for (let i = 0; i < s.length; i++) { const q = s.charCodeAt(i); a = Math.imul(a ^ q, 2654435761); b = Math.imul(b ^ q, 1597334677); c = Math.imul(c ^ q, 2246822507) + (d >>> 13); d = Math.imul(d ^ q, 3266489909) + (c >>> 7); } return [a, b, c, d].map(v => (v >>> 0).toString(36)).join('.') + '.' + s.length.toString(36); }
export const SHAPES = {
  key: s => off ? null : sum(s),
  async get(k) { if (off || !k) return null; try { const o = await tx(['out'], 'readonly', s => s.get(k)); if (o) tx(['idx'], 'readwrite', s => { const r = s.get(k); r.onsuccess = () => { if (r.result) s.put({ ...r.result, t: Date.now() }, k); }; }).catch(() => { }); return o || null; } catch (e) { off = true; return null; } },
  async put(k, o) { if (off || !k) return; try { const n = weigh(o); if (n > MAX / 8) return; await tx(['out', 'idx'], 'readwrite', (s, i) => { s.put(o, k); i.put({ t: Date.now(), n }, k); }); await this.trim(); } catch (e) { if (e?.name === 'QuotaExceededError') this.clear().catch(() => { }); else off = true; } },
  async trim() { const L = await tx(['idx'], 'readonly', s => { const K = s.getAllKeys(), V = s.getAll(); return { get result() { return K.result.map((k, i) => [k, V.result[i]]); } }; }); let n = L.reduce((s, q) => s + q[1].n, 0); if (n < MAX) return; const go = []; for (const [k, v] of L.sort((a, b) => a[1].t - b[1].t)) { if (n < MAX * 0.8) break; n -= v.n; go.push(k); } if (go.length) await tx(['out', 'idx'], 'readwrite', (s, i) => { for (const k of go) { s.delete(k); i.delete(k); } }); },
  async clear() { await tx(['out', 'idx'], 'readwrite', (s, i) => { s.clear(); i.clear(); }); },
};
