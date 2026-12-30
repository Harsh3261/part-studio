// The mate “Along a path”: what the mate panel needs to pick a path, to show it and to set where on it a point is, and how a path is found again after its part has changed
import { at } from './subs.js';
import { pathFor } from './path.js';
const r5 = v => v.map(x => +(+x).toFixed(5) + 0), seen = (B, L) => { if (!B) return L; const o = new Float32Array(L.length); for (let i = 0; i < L.length; i += 3) o.set(at(B, [L[i], L[i + 1], L[i + 2]]), i); return o; };
// the path as lines, in the axes of what the mate holds
export const lineOf = r => { const G = pathFor(r); return G ? seen(r.on, G.line()) : null; };
const what = r => r.sk ? `Line in ${r.name}` : r.of > 1 ? `Path of ${r.of} edges` : 'Edge';
// what the engine said, as something a mate can hold on to. B: where the part is in the component, when it is inside one
const taken = (r, B) => ({ k: 'curve', segs: r.segs, p0: r5(r.p), dir: r5(r.dir), p: r5(B ? at(B, r.p) : r.p), of: r.of, ...(B ? { on: B } : {}), ...(r.refs ? { ref: r.refs[0], ...(r.refs.length > 1 ? { more: r.refs.slice(1) } : {}) } : {}) });
// a tap on an edge, or a sketch from the list. ask(o) puts the question to the engine
export async function pick(ask, o, B) { const r = await ask(o); if (!r || r.miss) return { miss: r?.miss || 'There is no edge there' }; const q = { ...taken(r, B), ...(o.sk ? { sk: o.sk, n: r.n, name: r.name } : {}), ...(o.how === 'one' ? { how: 'one' } : {}), alt: {} }; q.what = what(q); q.line = lineOf(q); return q; }
export const sketches = ask => ask({ list: true }).then(r => r?.list || [], () => []);
// after a size of its part has changed: the same edges or the same sketch once more. Gives what is wrong, or nothing
export async function again(s, ask, B) { const r = await ask({ ...(s.sk ? { sk: s.sk, n: s.n } : { ref: s.ref, how: s.how, more: s.more }), ...(s.p0 ? { was: { p: s.p0, dir: s.dir } } : {}) }); if (!r || r.miss) return (r?.miss || 'The path is gone') + '. Open it and pick again'; const { ref, more, ...q } = taken(r, B); if (!s.ref || Array.isArray(s.ref)) Object.assign(s, { ref, more }); if (!more) delete s.more; if (!s.ref) delete s.ref; Object.assign(s, q); if (s.sk) { s.name = r.name; s.n = r.n; } s.what = what(s); return ''; }
// the boxes of the panel
export function boxes(m, { num, pickOf, chk, len, U, turn }) {
  const G = pathFor(m.fix); if (!G) return ''; const f = m.fix, cor = G.corners.length;
  return pickOf('at', 'Where on the path', [['', 'Free to run along it'], ['dist', 'At a distance from its start'], ['pct', 'At a percentage of it']], m.at) + (m.at === 'dist' ? num('off', 'From the start', len(m.off || 0), U) : m.at === 'pct' ? num('pct', 'From the start', +(m.pct ?? 50).toFixed(3), '%') : '')
    + (!f.sk ? pickOf('how', 'The path is', [['', 'this edge and those that go on smoothly'], ['one', 'this edge only'], ...(f.more ? [['more', `these ${f.more.length + 1} edges`]] : [])], f.more ? 'more' : f.how) + `<button class="btn${turn.adding ? ' pri' : ''}" data-mf="join">${turn.adding ? 'Tap an edge that joins on' : 'Add another edge'}</button>` : f.of > 1 ? pickOf('nth', 'Which line', Array.from({ length: f.of }, (_, i) => [String(i), `Line ${i + 1}`]), String(f.n || 0)) : '')
    + chk('rev', 'From the other end', !!m.rev) + pickOf('turnP', 'The part', [['', 'is free to turn'], ['keep', 'keeps its direction'], ['path', 'turns with the path']], m.turn === true ? 'path' : m.turn) + `<span class="note">${len(G.L)} ${U} long${G.closed ? ', and it comes round' : ''}.${m.turn === true && cor ? ` It has ${cor === 1 ? 'a sharp corner' : cor + ' sharp corners'}, where the part turns all at once.` : ''}</span>`;
}
// the length the mate can run, for the slider and for a motor
export const span = m => { const G = pathFor(m.fix); return G && { lo: 0, hi: G.L, ring: G.closed }; };
// words for a path: “edge at x, y, z” (with only: true for that edge alone), “sketch Track”, “line 2 of sketch Track”. F: the steps of the part, u: mm in one unit of it
export function inWords(r, F, u, only) {
  const w = String(r.a ?? '').trim(), e = /^edge at \(?\s*(-?[\d.]+)\s*[, ]\s*(-?[\d.]+)\s*[, ]\s*(-?[\d.]+)\s*\)?$/i.exec(w), { a, ...q } = r; if (e) return { ...q, k: 'curve', ref: [+e[1] * u, +e[2] * u, +e[3] * u], ...(only ? { how: 'one' } : {}) };
  const s = /^(?:line (\d+) of )?(?:sketch )?(.+)$/i.exec(w), n = s && s[2].trim().toLowerCase(), f = s && (F.find(f => f.id === s[2].trim()) || F.find(f => f.name?.toLowerCase() === n)); if (!f) throw new Error(`“${w}” is no path on it. Use “edge at x, y, z” for a run of edges, or “sketch <step name>” for a line in a sketch. Its steps are: ${F.map(f => f.name).join(', ')}`); return { ...q, k: 'curve', sk: f.id, ...(s[1] ? { n: +s[1] - 1 } : {}) };
}
