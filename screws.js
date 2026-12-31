// Which holes of an assembly want a screw, and which one: holes of several parts in one line, seen from their round faces alone. All in mm.
// Sizes come from the tables in the code: clearance holes, tapping drills, heads, nuts and washers. How far a screw reaches is a rule of thumb that can be changed.
import { screwOf, drillOf, threadOf } from './holes.js';
import { HEX, NUT, CSK, WASHER, LENGTHS, kindOf } from './lib.js';
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]);
const ap = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]], put = (M, v) => add(ap(M.R, v), M.t);
export const SIZES = Object.keys(HEX), dia = s => parseFloat(s.slice(1));
// holes in one line that touch end to end. leaves: { id, item, T, skin, part }
export function stacksOf(leaves) {
  const lines = []; for (const s of leaves) for (const r of s.skin?.rounds || []) { if (r.hole ? r.part < 0.9 : r.part < 0.5) continue; const n = ap(s.T.R, r.n), p = put(s.T, r.p), o = { s, src: r, r: r.r, hole: r.hole }; let L = lines.find(q => Math.abs(dot(q.n, n)) > 0.99999 && len(cross(sub(p, q.p), q.n)) < 0.06); if (!L) lines.push(L = { p: sub(p, mul(n, dot(p, n))), n, all: [] }); const sg = Math.sign(dot(L.n, n)), at = z => dot(add(p, mul(n, z)), L.n), a = at(r.lo), b = at(r.hi); L.all.push({ ...o, sg, lo: Math.min(a, b), hi: Math.max(a, b) }); }
  const out = []; for (const L of lines) { const H = L.all.filter(o => o.hole).sort((a, b) => a.lo - b.lo), B = L.all.filter(o => !o.hole); let run = []; const shut = () => { if (new Set(run.map(o => o.s.id)).size > 1) { const lo = Math.min(...run.map(o => o.lo)), hi = Math.max(...run.map(o => o.hi)), thin = Math.min(...run.map(o => o.r)); out.push({ p: L.p, n: L.n, segs: run, lo, hi, full: B.some(o => o.r <= thin * 1.25 && o.r > 0.6 * thin && Math.min(o.hi, hi) - Math.max(o.lo, lo) > 0.5) }); } run = []; }; let end = -Infinity; for (const o of H) { if (run.length && o.lo > end + 0.3) { shut(); end = -Infinity; } run.push(o); end = Math.max(end, o.hi); } shut(); } return out;
}
// what fits one line of holes. Gives null when no size in the tables does
export function planOf(S) {
  const by = new Map(); for (const o of S.segs) (by.get(o.s.id) || by.set(o.s.id, []).get(o.s.id)).push(o); const P = [...by.values()].map(L => { const m = L.reduce((a, b) => b.r < a.r - 1e-6 || (Math.abs(b.r - a.r) < 1e-6 && b.hi - b.lo > a.hi - a.lo) ? b : a); return { L, m, lo: Math.min(...L.map(o => o.lo)), hi: Math.max(...L.map(o => o.hi)) }; }).sort((a, b) => a.lo + a.hi - b.lo - b.hi); let best = null;
  for (const size of SIZES) { const d = dia(size), c = screwOf(size)?.clr, dr = drillOf(size)?.d; if (!c) continue; let off = 0, ok = true, th = []; P.forEach((q, i) => { const D = 2 * q.m.r; if (dr && Math.abs(D - dr) <= 0.03 * d) { th.push(i); off += Math.abs(D - dr) / d; } else if (D > (dr ?? 0.8 * d) && D <= 0.95 * d) { /* a screw that cuts its own thread, in plastic: a little wider than the drill for a tap */ th.push(i); off += 0.4 + Math.abs(D - 0.9 * d) / d; } else if (D >= (c.close ?? d * 1.03) - 0.02 * d && D <= Math.max(c.loose ?? 0, d * 1.2) + 0.02 * d) off += 0.3 * Math.abs(D - c.normal) / d; else ok = false; }); if (!ok || th.length > 1 || (th.length && th[0] !== 0 && th[0] !== P.length - 1) || th.length === P.length) continue; if (!best || off < best.off) best = { size, off, th: th.length ? th[0] : -1 }; }
  if (!best) return null; const { size, th } = best, d = dia(size), end = th === 0 ? 1 : th > 0 ? -1 : 0, cb = q => q && q.L.some(o => o.r > q.m.r * 1.3), z = S.n[2] || S.n[0] || S.n[1], side = end || (cb(P[P.length - 1]) && !cb(P[0]) ? 1 : cb(P[0]) && !cb(P[P.length - 1]) ? -1 : Math.sign(z) || 1);
  return sideOf(S, P, size, th, side);
}
// the same with the head on the other end; only where nothing is threaded
export const flipped = q => q.th < 0 ? sideOf(q.S, q.P, q.size, q.th, -q.side) : q;
function sideOf(S, P, size, th, side) {
  const Q = side > 0 ? [...P].reverse() : P, top = Q[0], bot = Q[Q.length - 1], up = mul(S.n, side), from = o => side > 0 ? o.hi : o.lo, to = o => side > 0 ? o.lo : o.hi, seat = from(top.m), wide = top.L.filter(o => o !== top.m && o.r > top.m.r * 1.3 && side * (from(o) - seat) > 1e-3), box = wide.length ? Math.max(...wide.map(o => side * (from(o) - seat))) : 0;
  const tap = th >= 0, gEnd = tap ? from(bot.m) : to(bot.m), grip = side * (seat - gEnd), depth = tap ? Math.abs(bot.m.hi - bot.m.lo) : 0; return { S, P, size, th, side, up, tap, at: add(S.p, mul(S.n, seat)), far: add(S.p, mul(S.n, gEnd)), grip, depth, host: top.m, last: bot.m, sunk: box ? { r: Math.min(...wide.map(o => o.r)), h: box } : null, full: S.full, parts: Q.map(q => q.m.s) };
}
// how far the top of a countersunk head stands above the edge of the hole its cone rests on
export const headUp = (q, o) => o?.k === 'csk' && CSK[o.size] ? Math.max(0, CSK[o.size][4] / 2 - q.host.r) : 0;
export const nutH = s => NUT[s]?.[1] ?? 0, washH = s => WASHER[s]?.[2] ?? 0;
// a length from the list. In a thread: about one and a half diameters deep, at least one, and never deeper than the hole. With a nut: two turns past it
export function lengthOf(q, size, o = {}) {
  const d = dia(size), w = o.k === 'csk' ? headUp(q, { ...o, size }) : o.wt ? washH(size) : 0, g = q.grip + w; if (q.tap) { const most = g + q.depth, best = Math.min(most, g + 1.5 * d), L = LENGTHS.filter(l => l <= most + 1e-6 && l > g + 0.5); if (!L.length) return null; const good = L.filter(l => l >= g + 0.95 * d /* a hair under one diameter in the thread is enough: a hundredth from a round beside the head must not ask for the next length */); return (good.length ? good : L).reduce((a, l) => Math.abs(l - best) < Math.abs(a - best) ? l : a); }
  const need = g + (o.wb ? washH(size) : 0) + (o.nut ? nutH(size) : 0) + 2 * (threadOf(size)?.P || 0); return LENGTHS.find(l => l >= need - 1e-6) ?? null;
}
// holes that take the same set: the same size through the same parts, starting on the same side of the same part
export function groupsOf(leaves, { of = null, full = false } = {}) {
  const G = new Map(), want = of && new Set(of); let odd = 0, taken = 0; const odds = new Map(); for (const S of stacksOf(leaves)) { if (want && !S.segs.some(o => want.has(o.s.item))) continue; const q = planOf(S); if (!q) { if (S.full && !full) { taken++; continue; } /* a pin or a shaft is in it */ odd++; const m = new Map(); for (const o of S.segs) m.set(o.s, Math.min(m.get(o.s) ?? Infinity, o.r)); const e = [...m].map(([s, r]) => ({ part: s.name || s.id, d: +(2 * r).toFixed(3) })).sort((a, b) => a.part < b.part ? -1 : 1), k = JSON.stringify(e), was = odds.get(k); if (was) was.holes++; else odds.set(k, { holes: 1, through: e }); continue; } if (q.full && !full) { taken++; continue; } const k = [q.host.s.id, q.size, q.tap, q.side * Math.sign(S.n[0] * 1e6 + S.n[1] * 1e3 + S.n[2] || 1), q.host.r.toFixed(3), dot(q.at, q.up).toFixed(2), q.grip.toFixed(2), q.depth.toFixed(1), q.parts.map(s => s.id).join('+'), q.up.map(v => v.toFixed(3)).join()].join('|'); (G.get(k) || G.set(k, []).get(k)).push(q); }
  const L = [...G.values()].sort((a, b) => b.length - a.length); L.odd = odd; L.odds = [...odds.values()].sort((a, b) => b.holes - a.holes); L.taken = taken; return L;
}
// what does not go together, in words
export function warn(q, o) {
  const d = dia(o.size), W = [], L = +o.L, T = kindOf(o.k)?.[3]?.[o.size], head = T ? T[0] / 2 * (o.k === 'hex' ? 2 / Math.sqrt(3) : 1) : 0, hw = o.k === 'csk' ? headUp(q, o) : o.wt ? washH(o.size) : 0, c = screwOf(o.size)?.clr; const thin = Math.min(...q.P.filter(p => p.m !== (q.tap ? q.last : null)).map(p => 2 * p.m.r)); if (thin < d) W.push(`${o.size} does not go through a hole of Ø${+thin.toFixed(2)}`); else if (c && thin < (c.close ?? 0) - 0.05) W.push(`Ø${+thin.toFixed(2)} is tight for ${o.size}`);
  if (q.tap) { const dr = drillOf(o.size)?.d; if (dr && Math.abs(2 * q.last.r - dr) > 0.05 * d) W.push(`the hole in ${q.last.s.name} is Ø${+(2 * q.last.r).toFixed(2)}, a thread ${o.size} takes ${dr}`); const e = L - q.grip - hw; if (e > q.depth + 1e-3) W.push(`it is ${+(e - q.depth).toFixed(2)} mm longer than the hole is deep`); else if (e < 0.8 * d) W.push(`only ${+Math.max(0, e).toFixed(2)} mm of it are in the thread`); }
  else { const need = q.grip + hw + (o.wb ? washH(o.size) : 0) + (o.nut ? nutH(o.size) : 0); if (L < need) W.push(`it is ${+(need - L).toFixed(2)} mm too short${o.nut ? ' for the nut' : ''}`); }
  if (q.sunk) { const r = Math.max(head, o.wt ? WASHER[o.size][1] / 2 : 0); if (r > q.sunk.r + 1e-3) W.push(`the ${r > head ? 'washer' : 'head'} does not fit into the recess of Ø${+(2 * q.sunk.r).toFixed(2)}`); } return W;
}
// where the pieces go: [{ role, k, L?, p, up, off, on }]; on: 'top' or 'bot', the face it sits against, off: how far above it
export function piecesOf(q, o) {
  const w = washH(o.size), P = []; let t = 0, b = 0; if (o.k === 'csk') t = headUp(q, o); else if (o.wt) { P.push({ role: 'wt', k: 'washer', off: 0, on: 'top' }); t = w; } P.unshift({ role: 'screw', k: o.k, L: o.L, off: t, on: 'top' }); if (!q.tap && o.wb) { P.push({ role: 'wb', k: 'washer', off: 0, on: 'bot' }); b = w; } if (!q.tap && o.nut) P.push({ role: 'nut', k: 'nut', off: b, on: 'bot' });
  return P.map(x => { const up = x.on === 'top' ? q.up : mul(q.up, -1); return { ...x, up, p: add(x.on === 'top' ? q.at : q.far, mul(up, x.off)) }; });
}
