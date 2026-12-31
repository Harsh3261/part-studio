// Hands the open part over to Machining Studio. Both sites live at the same address, so in one browser they share the same store: the part is laid down there, and the other site picks it up.
// Nothing goes over the net. What a parcel holds is written down in HANDOVER.md, for the other side
export const STORE = 'studio-handover', TABLE = 'parts', FORM = 1, KEEP = 8, HOME = '../machining-studio/';
const open = () => new Promise((ok, no) => { const r = indexedDB.open(STORE, 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(TABLE)) r.result.createObjectStore(TABLE, { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); });
const run = async (mode, f) => { const d = await open(); try { return await new Promise((ok, no) => { const t = d.transaction(TABLE, mode), q = f(t.objectStore(TABLE)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
export const lay = async rec => { await run('readwrite', s => s.put(rec)); const all = (await run('readonly', s => s.getAll())).sort((a, b) => a.at < b.at ? 1 : -1); for (const q of all.filter((q, i) => i >= KEEP || q.id !== rec.id && q.key === rec.key)) await run('readwrite', s => s.delete(q.id)); return rec; };
export const lift = id => run('readonly', s => s.get(id));
const note = m => { try { const c = new BroadcastChannel(STORE); c.postMessage(m); c.close(); } catch (e) { } };
const SENT = 'partstudio.sent', sent = () => { try { return JSON.parse(localStorage.getItem(SENT)) || {}; } catch (e) { return {}; } }, keep = o => { try { localStorage.setItem(SENT, JSON.stringify(Object.fromEntries(Object.entries(o).slice(-20)))); } catch (e) { } };

// A: { modal, esc, toast, uid(), parcel() → everything but id and at, file(parcel), key(), sum() }
export function handover(A) {
  const there = async () => { try { return (await fetch(HOME, { method: 'HEAD', cache: 'no-store' })).ok; } catch (e) { return false; } };
  const pack = async pt => { const q = await A.parcel(pt); return { id: A.uid() + Date.now().toString(36), form: FORM, at: new Date().toISOString(), ...q }; };
  async function send(pt) { // for the button and for scripts
    const q = await pack(pt); await lay(q); const o = sent(); delete o[q.key]; o[q.key] = q.sum; keep(o); note({ type: 'part', id: q.id, key: q.key, sum: q.sum, name: q.name }); return { id: q.id, url: `${HOME}#part=${q.id}`, parcel: q }; }
  const words = q => [q.box.size.map(v => A.len(v)).join(' × ') + ' ' + A.unit(), q.holes.length ? `${q.holes.length} hole${q.holes.length > 1 ? 's' : ''}` : '', q.material?.name || '', q.mass ? A.mass(q.mass) : ''].filter(Boolean).map(A.esc).join(' · ');
  async function open() {
    let at = null, r; A.toast('Getting the part ready…'); try { const on = await there(); r = on ? await send() : { parcel: await pack() }; at = on; } catch (e) { A.toast(e.message); return; } const q = r.parcel;
    A.modal('Send to Machining Studio', `<p style="margin:0 0 2px;font-weight:600">${A.esc(q.name)}</p><p class="note" style="margin-top:0">${words(q)}</p>${at ? `<a class="btn pri" id="hoGo" href="${r.url}" target="_blank" rel="opener" style="display:block;text-align:center;text-decoration:none;line-height:32px">Open it in Machining Studio</a><p class="note">The exact shape, its holes with their threads, and the material go along. They stay on this device.</p>` : `<p class="note">Machining Studio cannot be reached from here just now. Save the part, and open the file there under Compare with a 3D model.</p>`}<button class="btn${at ? '' : ' pri'}" data-hofile style="width:100%">Save it as a STEP file</button>`, (e, close) => { if (e.target.closest('[data-hofile]')) { close(); A.file(q); } else if (e.target.closest('#hoGo')) setTimeout(close, 300); });
  }
  // the part was changed after it had been sent: the other side is told, so that it can say that its program is out of date
  let last = ''; function check() { const o = sent(), k = A.key(); if (!k || !(k in o)) return; const s = A.sum(); if (s === o[k] || last === k + s) return; last = k + s; note({ type: 'changed', key: k, sum: s, was: o[k] }); }
  return { open, send, check };
}
