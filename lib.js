// Standard parts: metric screws, nuts and washers with the standards' own sizes. Every size here agrees in two sources that do not copy each other's layout.
//   ISO 4017 hex head screw   s across flats, k head height        BOLTS parts library; Westfield Fasteners
//   ISO 4762 socket head      dk head, k head height, s key, t key depth    fasten.it; Farnell data sheet 11699
//   ISO 4032 hex nut          s across flats, m height (max)       Wermac; TorqBolt
//   ISO 7089 plain washer     d1 hole, d2 outside, h thickness     JC Fasteners; Westfield Fasteners
import { feat, partDoc } from './defs.js';
import { COARSE } from './kernel.js';
export const HEX = { M3: [5.5, 2], M4: [7, 2.8], M5: [8, 3.5], M6: [10, 4], M8: [13, 5.3], M10: [16, 6.4], M12: [18, 7.5], M16: [24, 10], M20: [30, 12.5], M24: [36, 15] };
export const SOCKET = { M3: [5.5, 3, 2.5, 1.3], M4: [7, 4, 3, 2], M5: [8.5, 5, 4, 2.5], M6: [10, 6, 5, 3], M8: [13, 8, 6, 4], M10: [16, 10, 8, 5], M12: [18, 12, 10, 6], M16: [24, 16, 14, 8], M20: [30, 20, 17, 10], M24: [36, 24, 19, 12] };
export const NUT = { M3: [5.5, 2.4], M4: [7, 3.2], M5: [8, 4.7], M6: [10, 5.2], M8: [13, 6.8], M10: [16, 8.4], M12: [18, 10.8], M16: [24, 14.8], M20: [30, 18], M24: [36, 21.5] };
export const WASHER = { M3: [3.2, 7, 0.5], M4: [4.3, 9, 0.8], M5: [5.3, 10, 1], M6: [6.4, 12, 1.6], M8: [8.4, 16, 1.6], M10: [10.5, 20, 2], M12: [13, 24, 2.5], M16: [17, 30, 3], M20: [21, 37, 3], M24: [25, 44, 4] };
export const LENGTHS = [4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150];
export const KINDS = [['hex', 'Hex head screw', 'ISO 4017', HEX, 1], ['socket', 'Socket head screw', 'ISO 4762', SOCKET, 1], ['nut', 'Hex nut', 'ISO 4032', NUT, 0], ['washer', 'Plain washer', 'ISO 7089', WASHER, 0]];
export const kindOf = k => KINDS.find(q => q[0] === k), hasL = k => !!kindOf(k)[4];
export const libName = (k, s, L) => `${kindOf(k)[1]} ${s}${hasL(k) ? ' × ' + L : ''}`, libNote = k => kindOf(k)[2];
const D = s => parseFloat(s.slice(1)), n = v => String(+(+v).toFixed(4));
// the part as ordinary features, so it opens and changes like any other. It stands on its bearing face at zero, shank down: at = a spot on the edge that meets the hole
export function libPart(kind, size, L, uid) {
  const d = D(size), T = kindOf(kind)[3][size]; if (!T) throw new Error('That size is not in the list'); let F, at;
  const thread = len => feat('thread', 'Thread', 'add', { size, fam: 'mc', len: n(len), z: n(-len), chamfer: 'start' });
  if (kind === 'hex') { F = [feat('extrude', 'Head', 'add', { h: n(T[1]) }, { shape: 'polygon', n: '6', d: n(T[0]), across: 'flats' }), thread(L)]; at = [d / 2, 0, 0]; }
  else if (kind === 'socket') { F = [feat('cylinder', 'Head', 'add', { d: n(T[0]), h: n(T[1]) }), feat('extrude', 'Socket', 'cut', { h: n(T[3]), z: n(T[1] - T[3]) }, { shape: 'polygon', n: '6', d: n(T[2]), across: 'flats' }), feat('chamfer', 'Head edge', '', { r: n(Math.max(0.2, 0.04 * d)), rule: 'top', curved: true }), thread(L)]; at = [d / 2, 0, 0]; }
  else if (kind === 'nut') { const m = d - 5 / 8 * Math.sqrt(3) * COARSE[size]; F = [feat('extrude', 'Nut', 'add', { h: n(T[1]) }, { shape: 'polygon', n: '6', d: n(T[0]), across: 'flats' }), feat('hole', 'Bore', 'cut', { std: 'custom', d: n(m), z: n(T[1]), end: 'all' }), feat('thread', 'Thread', 'cut', { size, fam: 'mc', len: n(T[1] + 0.02), z: '-0.01', clr: n(0.05) })]; F.splice(1, 1); at = [m / 2, 0, 0]; }
  else { F = [feat('extrude', 'Washer', 'add', { h: n(T[2]) }, { shape: 'circle', d: n(T[1]) }), feat('hole', 'Hole', 'cut', { std: 'custom', d: n(T[0]), z: n(T[2]), end: 'all' })]; at = [T[0] / 2, 0, 0]; }
  return { id: uid(), name: libName(kind, size, L), partNo: libNote(kind) + ' ' + size + (hasL(kind) ? ' × ' + L : ''), color: kind === 'socket' ? '#4d555f' : '#b9bec4', material: STEEL, kind: 'solid', doc: partDoc([], F), lib: { k: kind, s: size, L: hasL(kind) ? L : 0, at } };
}
export const STEEL = 'Steel, for fasteners', STEEL_MAT = { d: 7.85, g: 'Steel', n: 'The usual density of carbon steel, not a grade' };
