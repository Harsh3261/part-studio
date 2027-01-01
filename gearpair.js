// How far apart the shafts of two gears stand. The teeth are involutes, so the exact distance follows from the teeth, the module, the pressure angle, the helix and the profile shifts of both:
// inv aw = inv a + 2 tan a (x1 + x2) / (z1 + z2), and the distance is that of the unshifted pair times cos a / cos aw. A ring with its teeth inside counts with a minus.
const RAD = Math.PI / 180, inv = a => Math.tan(a) - a;
// the angle whose involute is v, for v >= 0
export function angleOfInv(v) { if (!(v >= 0)) return NaN; if (v < 1e-15) return 0; let a = Math.min(1.4, Math.cbrt(3 * v)); for (let i = 0; i < 60; i++) { const t = Math.tan(a), d = (t - a - v) / (t * t || 1e-30); a = Math.max(1e-9, Math.min(1.55, a - d)); if (Math.abs(d) < 1e-15) break; } return a; }
// { a: the distance, a0: without any shift, aw: the angle the teeth press at, in degrees } in the unit of the module
export function gearGap(m, z1, z2, x1 = 0, x2 = 0, angle = 20, helix = 0) {
  const S = z1 + z2, al = angle * RAD, be = helix * RAD, at = Math.atan(Math.tan(al) / Math.cos(be)); if (!(m > 0) || ![z1, z2, x1, x2].every(isFinite) || !(Math.abs(S) > 0.5) || !(angle > 5 && angle < 40) || !(Math.abs(helix) < 60)) throw new Error('A gear distance needs the module, the teeth of both wheels, and then their profile shifts');
  const a0 = m * Math.abs(S) / 2 / Math.cos(be), v = inv(at) + 2 * Math.tan(al) * (x1 + x2) / S, aw = angleOfInv(v); if (!isFinite(aw) || aw < 1e-4) throw new Error('With shifts this far below nought these two wheels cannot run together'); return { a: a0 * Math.cos(at) / Math.cos(aw), a0, aw: aw / RAD };
}
// the same as a word in a formula: gearDist(module, teeth, teeth, shift, shift, pressure angle, helix)
export const gearDist = (m, z1, z2, x1 = 0, x2 = 0, angle = 20, helix = 0) => gearGap(m, z1, z2, x1, x2, angle, helix).a;
// what a gear step says of its wheel. val: text to a number
export const wheelOf = (sk, val) => { const n = (v, d) => { const x = String(v ?? '').trim() === '' ? d : +val(v); if (!isFinite(x)) throw new Error('not a number'); return x; }; return { k: sk.gk || '', m: n(sk.gm, 2), z: Math.round(n(sk.gz, 20)), a: n(sk.ga, 20), x: sk.gk ? 0 : n(sk.gx, 0), h: sk.gk === 'rack' || sk.gk === 'bevel' ? 0 : n(sk.gh, 0), b: n(sk.gb, 0) }; };
// a pair of them: W1, W2 as above. The module of the second is given in the unit of the first
export function pairOf(A, B) {
  if ([A, B].some(w => w.k === 'rack' || w.k === 'bevel')) return { no: 'Only wheels on shafts side by side have such a distance' }; if (A.k === 'in' && B.k === 'in') return { no: 'Two rings do not run together' };
  if (Math.abs(A.m - B.m) > 1e-6 * A.m) return { no: `Their modules differ: ${+A.m.toFixed(4)} and ${+B.m.toFixed(4)}` }; if (Math.abs(A.a - B.a) > 1e-6) return { no: 'Their pressure angles differ' }; if (Math.abs(Math.abs(A.h) - Math.abs(B.h)) > 1e-6) return { no: 'Their helix angles differ' };
  const ring = A.k === 'in' ? A : B.k === 'in' ? B : null, s = w => w === ring ? -1 : 1; if (ring && ring.z <= (ring === A ? B : A).z) return { no: 'The ring needs more teeth than the wheel inside it' }; const args = [A.m, s(A) * A.z, s(B) * B.z, s(A) * A.x, s(B) * B.x, A.a, Math.abs(A.h)];
  try { return { ...gearGap(...args), args }; } catch (e) { return { no: e.message }; }
}
// the formula for it, without the values at the end that are the usual ones
export const gapText = args => { const L = args.map(v => String(+(+v).toFixed(6))); if (L[6] === '0') { L.pop(); if (L[5] === '20') { L.pop(); if (L[4] === '0') { L.pop(); if (L[3] === '0') L.pop(); } } } return `gearDist(${L.join(', ')})`; };
