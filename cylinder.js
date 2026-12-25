// Tie-rod hydraulic cylinder built from shared sizes. The proportions are examples for modelling practice, not a design:
// nothing here is a strength, pressure, seal or tolerance calculation.
import { readable } from './reducer.js';
import { feat, newPart, partDoc, uid } from './defs.js';

export function cylinderProject({ bore = 40, rod = 22, stroke = 100, wall = 5 } = {}) {
  const S = { bore, rod, stroke, wall }, shared = [['bore', bore], ['rod', rod], ['stroke', stroke], ['wall', wall], ['tubeOD', 'bore+2*wall'], ['lip', 4], ['pisL', 30], ['tubeL', 'stroke+pisL'], ['capA', 'tubeOD+26'], ['capT', 26], ['tieX', 'capA/2-9'], ['spig', 'round(rod*0.6)'], ['rodL', 'tubeL-lip+capT+22-pisL']].map(([name, e]) => ({ name, expr: String(e) }));
  const tubeOD = bore + 2 * wall, lip = 4, pisL = 30, tubeL = stroke + pisL, capA = tubeOD + 26, capT = 26, tieX = capA / 2 - 9, spig = Math.round(rod * 0.6), rodL = tubeL - lip + capT + 22 - pisL;
  const part = (name, no, color, f, note) => newPart(name, partDoc([], f), { partNo: no, color, note, material: 'PLA' });
  const drill = (n, p) => feat('hole', n, 'cut', { std: 'custom', kind: 'simple', depth: '', ...p });
  // side port with a cross drilling that reaches the chamber
  const side = pz => ({ on: { face: [capA / 2, 1, pz] } });
  const tie = drill('Tie-rod hole', { d: '9', x: 'tieX', y: 'tieX', z: 'capT+1' }), tieB = drill('Tie-rod hole', { d: '9', x: 'tieX', y: 'tieX', z: '1' });
  const lug = feat('extrude', 'Clevis lug', 'add', { h: '12', x: '8', y: '0', z: '-capT', rx: '90', rz: '90' }, { shape: 'sketch', ents: [{ t: 'poly', pts: [[-16, 0.5, 0], [-16, -18, 0, 1], [16, -18, 0], [16, 0.5, 0]] }] });
  const base = part('Base cap', 'HC-101', '#7f95b2', [
    feat('box', 'Cap block', 'add', { w: 'capA', d: 'capA', h: 'capT', r: '6', z: '-capT' }), feat('cylinder', 'Tube recess', 'cut', { d: 'tubeOD+0.2', h: 'lip+1', z: '-lip' }),
    tieB, feat('cpattern', 'Tie-rod holes', '', { ref: tieB.id, n: '4' }),
    feat('hole', 'Port', 'cut', { kind: 'tap', tsize: 'M12', tdep: '12', depth: '15', x: '0', y: '-capT/2-2', z: '0', ...side(-capT / 2 - 2) }), feat('cylinder', 'Cross drilling', 'cut', { d: '6', h: 'capA/2', x: '0', z: '-capT/2-2', ry: '90' }), feat('cylinder', 'Drilling to chamber', 'cut', { d: '6', h: 'capT/2+2-lip+1', z: '-capT/2-2' }),
    lug, feat('mirror', 'Second lug', '', { ref: lug.id, plane: 'YZ' }), feat('cylinder', 'Clevis pin hole', 'cut', { d: '12', h: '60', x: '-30', z: '-capT-18', ry: '90' }), feat('fillet', 'Lug fillets', '', { r: '2.5', rule: 'inside', curved: false })]);
  base.doc.features.splice(9, 0); base.doc.features.pop();
  const head = part('Head cap', 'HC-102', '#7f95b2', [
    feat('box', 'Cap block', 'add', { w: 'capA', d: 'capA', h: 'capT', r: '6' }), feat('cylinder', 'Gland boss', 'add', { d: 'rod+22', h: '10', z: 'capT' }), feat('cylinder', 'Tube recess', 'cut', { d: 'tubeOD+0.2', h: 'lip+1', z: '-1' }),
    feat('fillet', 'Boss root', '', { r: '2', rule: 'pick', picks: [[(rod + 22) / 2, 0, capT]] }), drill('Rod bore', { d: 'rod+0.2', z: 'capT+11' }),
    feat('tube', 'Rod seal groove', 'cut', { od: 'rod+8', id: 'rod-2', h: '5', z: '20' }), feat('tube', 'Wiper groove', 'cut', { od: 'rod+6', id: 'rod-2', h: '4', z: 'capT+3' }),
    tie, feat('cpattern', 'Tie-rod holes', '', { ref: tie.id, n: '4' }),
    feat('hole', 'Port', 'cut', { kind: 'tap', tsize: 'M12', tdep: '12', depth: '14', x: '0', y: '12', z: '0', ...side(12) }), feat('cylinder', 'Cross drilling', 'cut', { d: '5', h: 'capA/2-(bore+rod)/4', x: '(bore+rod)/4', z: '12', ry: '90' }), feat('cylinder', 'Drilling to chamber', 'cut', { d: '5', h: '12-lip+1', x: '(bore+rod)/4', z: 'lip-1' }),
    feat('chamfer', 'Boss chamfer', '', { r: '1', rule: 'top', curved: true })]);
  const tube = part('Tube', 'HC-103', '#a9b3be', [feat('tube', 'Tube', 'add', { od: 'tubeOD', id: 'bore', h: 'tubeL' }), feat('chamfer', 'End chamfers', '', { r: '0.8', rule: 'all', curved: true })]);
  const piston = part('Piston', 'HC-104', '#c08a4e', [feat('cylinder', 'Piston body', 'add', { d: 'bore-0.2', h: 'pisL' }), drill('Rod spigot bore', { d: 'spig+0.1', z: 'pisL+1' }), feat('cylinder', 'Bolt recess', 'cut', { d: 'spig+9', h: '8.5', z: '-1' }),
    feat('tube', 'Seal groove', 'cut', { od: 'bore+2', id: 'bore-9', h: '5', z: '11' }), feat('tube', 'Wear ring groove', 'cut', { od: 'bore+2', id: 'bore-5', h: '4', z: '21' }), feat('chamfer', 'Top chamfer', '', { r: '1', rule: 'pick', picks: [[bore / 2 - 0.1, 0, pisL]] }), feat('chamfer', 'Bottom chamfer', '', { r: '1', rule: 'pick', picks: [[bore / 2 - 0.1, 0, 0]] })]);
  const flat = feat('box', 'Wrench flat', 'cut', { w: 'rod', d: '10', h: '12', y: 'rod/2+5-1.5', z: 'pisL+rodL-14' });
  const rodP = part('Piston rod', 'HC-105', '#c9cfd6', [feat('cylinder', 'Rod', 'add', { d: 'rod', h: 'rodL', z: 'pisL' }), feat('cylinder', 'Spigot', 'add', { d: 'spig', h: 'pisL-8', z: '8' }), feat('thread', 'Rod-end thread', 'add', { size: 'custom', d: 'rod-6', pitch: '2', len: '18', z: 'pisL+rodL' }),
    feat('thread', 'Bolt thread', 'cut', { size: 'M8', len: '20', clr: '0.15', z: '7.5' }), flat, feat('mirror', 'Second flat', '', { ref: flat.id, plane: 'XZ' })]);
  const bolt = part('Piston bolt M8', 'HC-106', '#5d6672', [feat('cylinder', 'Head', 'add', { d: 'spig+7', h: '6' }), feat('extrude', 'Hex socket', 'cut', { h: '4', z: '0' }, { shape: 'polygon', n: '6', d: '6', across: 'flats' }), feat('thread', 'Thread', 'add', { size: 'M8', len: '18', z: '6' })]);
  const eye = part('Rod eye', 'HC-107', '#7f95b2', [feat('cylinder', 'Shank', 'add', { d: 'rod+6', h: '34' }), feat('cylinder', 'Eye', 'add', { d: 'rod+18', h: '16', x: '-8', z: '34+rod/2', ry: '90' }), feat('cylinder', 'Pin hole', 'cut', { d: '12', h: '40', x: '-20', z: '34+rod/2', ry: '90' }), feat('thread', 'Thread', 'cut', { size: 'custom', d: 'rod-6', pitch: '2', len: '22', clr: '0.2' }), feat('chamfer', 'Shank chamfer', '', { r: '1', rule: 'pick', picks: [[(rod + 6) / 2, 0, 0]] })]);
  // thread starts sit whole pitches from the nut faces, so the threads mesh
  const topZ = 'tubeL-2*lip+capT', tieL = '(tubeL-2*lip+2*capT+9.3+9.3)';
  const tierod = part('Tie rod M8', 'HC-108', '#5d6672', [feat('cylinder', 'Shank', 'add', { d: '6.6', h: tieL }), feat('thread', 'Bottom thread', 'add', { size: 'M8', len: '16.25' }), feat('thread', 'Top thread', 'add', { size: 'M8', len: '14.3', z: tieL + '-14.3' })]);
  const nut = part('Hex nut M8', 'HC-109', '#a4abb5', [feat('extrude', 'Hexagon', 'add', { h: '6.8' }, { shape: 'polygon', n: '6', d: '13', across: 'flats' }), feat('thread', 'Thread', 'cut', { size: 'M8', len: '6.8' })]);
  const parts = [base, tube, head, piston, rodP, bolt, eye, tierod, nut], items = [], mates = []; readable(shared, parts, { tubeOD: 'tube_outside', pisL: 'piston_length', tubeL: 'tube_length', capA: 'cap_size', capT: 'cap_thick', tieX: 'tie_rod', spig: 'spigot', rodL: 'rod_length' }); const put = (p, x, y, z, rx = 0) => { const it = { id: uid(), part: p.id, x, y, z, rx, ry: 0, rz: 0 }; items.push(it); return it; };
  const top = tubeL - 2 * lip, h1 = put(base, 0, 0, 0), t1 = put(tube, 0, 0, -lip), h2 = put(head, 0, 0, top), p1 = put(piston, 0, 0, -lip), r1 = put(rodP, 0, 0, -lip), b1 = put(bolt, 0, 0, -lip + 1.5), e1 = put(eye, 0, 0, -lip + pisL + rodL);
  const mate = (type, a, pa, b, pb, x = {}) => mates.push({ id: uid(), type, mov: { item: a.id, p: pa, n: [0, 0, 1], pick: pa }, fix: { item: b.id, p: pb, n: [0, 0, 1], pick: pb }, off: 0, flip: false, ...x });
  mate('axis', t1, [0, tubeOD / 2, tubeL / 2], h1, [0, tubeOD / 2 + 0.1, -2]); mate('face', t1, [0, tubeOD / 2 - wall / 2, 0], h1, [0, bore / 4, -lip]);
  mate('axis', h2, [0, rod / 2 + 0.1, 17], t1, [0, tubeOD / 2, tubeL / 2]); mate('par', h2, [0, capA / 2, 6], h1, [0, capA / 2, -6]); mate('face', h2, [0, tubeOD / 2 - wall / 2, lip], t1, [0, tubeOD / 2 - wall / 2, tubeL]);
  mate('axis', p1, [0, bore / 2 - 0.1, 17.5], t1, [0, bore / 2, tubeL / 2]); mate('face', p1, [0, bore / 2 - 2, 0], h1, [0, bore / 4, -lip], { lim: [0, stroke], limX: ['0', 'stroke'], name: 'Stroke' });
  mate('axis', r1, [0, rod / 2, pisL + rodL / 2], p1, [0, spig / 2 + 0.05, 15]); mate('face', r1, [0, (rod + spig) / 4, pisL], p1, [0, (rod + spig) / 4, pisL]);
  mate('axis', b1, [0, (spig + 7) / 2, 5], p1, [0, (spig + 9) / 2, 4]); mate('face', b1, [0, (spig + 7) / 2 - 1.2, 6], p1, [0, (spig + 7) / 2 - 1.2, 7.5]);
  mate('axis', e1, [0, (rod + 6) / 2, 12], r1, [0, rod / 2, pisL + rodL / 2]); mate('face', e1, [0, rod / 2 - 1, 0], r1, [0, rod / 2 - 2, pisL + rodL]);
  for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const x = sx * tieX, y = sy * tieX, hole = [x, y + 4.5, -10], tr = put(tierod, x, y, -capT - 9.3), n1 = put(nut, x, y, -capT - 6.8), n2 = put(nut, x, y, top + capT);
    mate('axis', tr, [0, 3.3, 60], h1, hole); mate('face', tr, [0, 1, 0], h1, [x, y - sy * 7, -capT], { flip: true, off: 9.3 });
    for (const [n, f, z, zp] of [[n1, h1, 6.8, -capT], [n2, h2, 0, capT]]) { mate('axis', n, [0, 0, 0], h1, hole); mates[mates.length - 1].mov = { item: n.id, p: [0, 0, 0], n: [0, 0, 1] }; mate('face', n, [0, 5.5, z], f, [x, y - sy * 7, zp]); }
  }
  items[0].fixed = true;
  return { v: 1, name: 'Hydraulic cylinder', parts, active: base.id, asm: { items, mates }, settings: { infill: 15, costKg: 25, currency: 'CAD', fits: { shared } }, sizes: S,
    dwg: { src: 'asm', sheet: 'ANSI-B', scale: 'auto', drawnBy: '', notes: 'Example proportions, not a design\nAll dimensions in mm', views: { front: true, top: true, right: true, iso: true, section: false }, gdt: [], datums: [] } };
}
