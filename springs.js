// Springs that follow: a component that is squeezed or pulled along one of its own axes, so that its far end stays on a face of another component while the machine moves.
// it.str = { to: that component, or 'group/part' for a part inside a subassembly, p: a spot of the face in its axes, ax: 0 | 1 | 2 (which axis of the spring is its length), o: where the near end is along that axis, l: how long it is drawn, below 0 when the far end lies on the other side }
// What is drawn changes its length. The part itself stays as it was made: its weight, drawings and exported files keep the drawn length.
import { cardHead } from './folds.js';
import { poseM, after, inv, at, along } from './subs.js';
export const LOW = 0.05, TOP = 20;
// how long it is now, from where the two stand: me, to: { R, t }. Below 0: the face has gone past the near end
export const lengthNow = (s, me, to) => (at(inv(me), at(to, s.p))[s.ax] - s.o) * Math.sign(s.l);
export const ratioNow = (s, me, to) => { const k = lengthNow(s, me, to) / Math.abs(s.l); return isFinite(k) ? Math.min(TOP, Math.max(LOW, k)) : 1; };
// where a component, or a part inside a subassembly ('group/part'), stands in the axes of the assembly L belongs to. null: it is gone or switched off
export function stands(SB, L, id) { let T = null, up = null; for (const k of String(id).split('/')) { let c = L?.find(i => i.id === k); if (!c || c.sup) return null; if (up?.flex && up.fp?.[k]) c = { ...c, ...up.fp[k] }; T = T ? after(T, poseM(c)) : poseM(c); up = c; L = c.sub ? SB.asmOf(c.sub)?.items : null; } return T; }
// every spring of an assembly and of what is inside it: Map(path → { s, k: drawn length × this, now: length, id, to })
export function springsIn(SB, items) {
  const out = new Map(), walk = (L, M, pre, seen) => { const of = i => M ? after(M, poseM(i)) : poseM(i);
    for (const it of L) { if (it.sup) continue; const s = it.str, to = s?.l && stands(SB, L, s.to); if (to) { const a = of(it), b = M ? after(M, to) : to; out.set(pre + it.id, { s, k: ratioNow(s, a, b), now: lengthNow(s, a, b), id: pre + it.id, to: pre + s.to }); }
      if (it.sub && !seen.includes(it.sub)) { const q = SB.asmOf(it.sub); if (q) walk(it.flex && it.fp ? q.items.map(c => it.fp[c.id] ? { ...c, ...it.fp[c.id] } : c) : q.items, of(it), pre + it.id + '/', [...seen, it.sub]); } } };
  walk(items, null, '', []); return out;
}
export const anySpring = P => [P.asm, P.root, ...(P.subs || []).map(s => s.asm)].some(a => a?.items?.some(i => i.str));
// box: [lo, hi] of the spring in its own axes. spot, n: the face its far end is to stay on, as it stands in the room. Gives { ax, o, l } or { bad }
export function lay(me, box, spot, n) {
  const I = inv(me), d = along(I, n), q = at(I, spot), ax = [0, 1, 2].reduce((a, i) => Math.abs(d[i]) > Math.abs(d[a]) ? i : a, 0), len = Math.hypot(...d) || 1, L = box[1][ax] - box[0][ax]; if (Math.abs(d[ax]) / len < 0.9) return { bad: 'That face does not stand square to the length of the spring' }; if (!(L > 1e-6)) return { bad: 'It has no length that way' };
  const far = Math.abs(q[ax] - box[1][ax]) <= Math.abs(q[ax] - box[0][ax]), s = far ? { ax, o: box[0][ax], l: L } : { ax, o: box[1][ax], l: -L }, now = (q[ax] - s.o) * Math.sign(s.l); return now < LOW * L ? { bad: 'The face has to lie beyond the near end of the spring' } : { ...s, now };
}
// how hard a coil of round wire is, N/mm: G·d⁴ / (8·D³·n). d: wire, D: middle of the coil, n: turns, G in MPa
export const coilRate = (d, D, n, G) => G * d ** 4 / (8 * D ** 3 * n);
export function springui(A) {
  const { box, esc, icon, toast } = A; let st = null; const nm = id => A.name(id), item = id => A.asm().items.find(i => i.id === id), fmt = v => { const u = v / A.UF(); return `${+u.toFixed(A.UF() === 1 ? 1 : 2)} ${A.UL()}`; };
  function open(id) { if (st) stop(); A.begin(); const it = item(id); st = { id: it && !it.sub ? it.id : null, err: '' }; document.body.classList.add('mating'); box.classList.add('show'); draw(); }
  function stop() { if (!st) return; st = null; A.V?.hi?.([]); box.classList.remove('show'); document.body.classList.remove('mating'); A.end(); }
  const where = id => stands(A.SB, A.asm().items, id);
  // r: a flat or round face as a tap reads it: { item, path, p, n }, with p and n in the axes of the item. In a group whose parts move it is the part inside that is followed
  function set(id, r) {
    const it = item(id), to = item(r.item); if (!it || !to) throw new Error('That component is not there any more'); if (it.sub) throw new Error('A spring is one part, not a subassembly'); if (it.id === to.id) throw new Error('Tap a face of another component'); const b = A.boxOf(it); if (!b) throw new Error(`${nm(id)} has no shape yet`);
    const M = poseM(to), q = lay(poseM(it), b, at(M, r.p), along(M, r.n)); if (q.bad) throw new Error(q.bad); const kid = to.flex && r.path ? to.id + '/' + String(r.path).split('/')[0] : '', K = kid && where(kid); it.str = { to: K ? kid : to.id, p: (K ? at(inv(K), at(M, r.p)) : r.p).map(v => +(+v).toFixed(6)), ax: q.ax, o: +q.o.toFixed(6), l: +q.l.toFixed(6) }; A.commit(); A.redraw(); return facts(it);
  }
  function free(id) { const it = item(id); if (!it?.str) return false; delete it.str; A.commit(); A.redraw(); return true; }
  // what there is to say about it now
  function facts(it) { const s = it.str, to = s && where(s.to); if (!to) return null; const now = lengthNow(s, poseM(it), to), drawn = Math.abs(s.l), c = A.coil(it); return { to: s.to, drawn, now, k: now / drawn, ...(c ? { rate: c.rate, usual: c.usual, force: c.rate * (drawn - now) } : {}) }; }
  const words = f => `Drawn ${fmt(f.drawn)}, now ${fmt(f.now)}${Math.abs(f.k - 1) < 5e-4 ? '' : `: ${f.k < 1 ? 'squeezed' : 'pulled'} by ${fmt(Math.abs(f.drawn - f.now))}`}`;
  async function tapped(hit) {
    if (!st || !hit?.object) return; const top = A.topId(hit.object.userData.id); st.err = ''; if (!st.id || !item(st.id)) { const it = item(top); if (!it || it.sub) st.err = 'Tap the spring: a part that stands in this assembly by itself'; else st.id = it.id; draw(); return; }
    if (top === st.id) { st.err = 'Tap a face of the other part, the one that the far end of the spring rests on'; draw(); return; } const mine = st; let r; try { r = await A.read(hit); } catch (e) { toast(e.message); return; } if (st !== mine) return; if (!r || r.miss || !r.n) { st.err = r?.miss || 'Tap a flat face'; draw(); return; }
    try { set(st.id, r); } catch (e) { st.err = e.message; } draw();
  }
  function draw() {
    if (!st) return; const it = st.id && item(st.id), f = it?.str && facts(it), top = box.scrollTop;
    box.innerHTML = cardHead(icon('springV'), 'Spring that follows', [['data-sg="ok"', 'Done', 'ok']]) + `<p class="note" style="margin-top:0">${!it ? A.words('Tap the spring') : f ? `<b>${esc(nm(it.id))}</b> stays on <b>${esc(nm(f.to))}</b>` : A.words(`Now tap the face that the far end of ${esc(nm(it.id))} rests on`)}</p>
      ${st.err ? `<div class="errbox">${esc(st.err)}</div>` : ''}${f ? `<p><b>${esc(words(f))}</b></p>${f.rate ? `<p class="note">A coil like this gives about ${+f.rate.toPrecision(3)} N a mm${f.usual ? ', if it is steel' : ''}${f.force > 0 ? `, so it pushes with ${+f.force.toPrecision(3)} N now` : f.force < 0 ? `, so it pulls with ${+(-f.force).toPrecision(3)} N now` : ''}. That counts every turn as drawn and takes the drawn length as the free one.</p>` : ''}<p class="note">${A.words('Tap another face to change where it ends.')}</p><div class="acts"><button class="btn" data-sg="free">Keep it as drawn</button></div>` : ''}
      <p class="note">Its near end stays where its mates hold it, and its length follows when something moves. Weight, drawings and exported files keep the drawn length. The overlap check leaves it out while it is squeezed.</p>`; box.scrollTop = top;
  }
  box.addEventListener('click', e => { const k = e.target.closest('[data-sg]')?.dataset.sg; if (!k || !st) return; if (k === 'ok') stop(); else if (k === 'free') { free(st.id); draw(); } });
  return { open, stop, tapped, set, free, facts, words, get on() { return !!st; } };
}
