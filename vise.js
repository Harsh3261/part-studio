// Small bench vise sized for a 180 × 180 mm printer. An original design made of shared sizes. Not strength-tested: light duty only.
import { readable } from './reducer.js';
import { feat, newPart, partDoc, uid } from './defs.js';

export function viseProject({ open = 50, gap = 0.25, tight = 0.1 } = {}) {
  const shared = [['open', open], ['gap', gap], ['tight', tight], ['W', 70], ['sd', 20], ['sp', 5], ['bx', 'open+72'], ['px', 'bx+6']].map(([name, e]) => ({ name, expr: String(e) }));
  const bx = open + 72, px = bx + 6, L = bx + 34;
  const part = (name, no, color, material, f, note) => newPart(name, partDoc([], f), { partNo: no, color, material, note });
  const box = (n, op, p) => feat('box', n, op, p), cyl = (n, op, p) => feat('cylinder', n, op, p);
  // a closed outline with every corner placed by a dimension, so the sizes can be formulas
  const outline = P => ({ shape: 'sketch', ents: [{ t: 'poly', pts: P.map(p => [p[0], p[1], 0]) }], cons: P.flatMap((p, i) => [['dx', p[2] ?? String(Math.abs(p[0]))], ['dy', p[3] ?? String(Math.abs(p[1]))]].map(([t, v]) => ({ t, a: { k: 'org' }, b: { e: 0, k: 'pt', i }, v }))) });
  const g = gap, r2 = Math.SQRT2;
  const along = { rx: '90', rz: '90' };                       // sketch X → Y, sketch Y → Z, depth → X
  const peg = (n, p) => feat('hole', n, 'cut', { std: 'custom', d: '8+2*tight', depth: '7', ...p });
  const screwHole = (n, x, y) => feat('hole', n, 'cut', { std: 'M5', kind: 'csink', depth: '', x, y, z: '10' });
  const m1 = screwHole('Bench screw', '40', 'W/2-8'), m2 = screwHole('Bench screw 2', 'bx-13', 'W/2-8');
  const fp = peg('Pad peg hole', { x: '22', y: '20', z: '36', ry: '90' });
  const base = part('Base', 'BV-01', '#7f95b2', 'PETG', [
    box('Plate', 'add', { w: 'bx+34', d: 'W', h: '10', x: '(bx+34)/2' }), box('Fixed jaw', 'add', { w: '22', d: 'W', h: '54', x: '11' }),
    feat('extrude', 'Dovetail rail', 'add', { h: 'open+24.5', x: '21.5', ...along }, { shape: 'sketch', ents: [{ t: 'poly', pts: [[-11, 9, 0], [11, 9, 0], [17, 15, 0], [-17, 15, 0]] }] }),
    box('Nut block', 'add', { w: '34', d: '52', h: '60', x: 'bx+17' }), box('Nut pocket', 'cut', { w: '16.5', d: '32+2*gap', h: '60', x: 'px+8.25', z: '18' }),
    cyl('Screw clearance', 'cut', { d: 'sd+1.5', h: '60', x: 'bx-10', z: '34', ry: '90' }), box('Screw slot', 'cut', { w: '60', d: 'sd+1.5', h: '40', x: 'bx+20', z: '34' }),
    cyl('Pin hole', 'cut', { d: '6+2*0.15', h: '80', x: 'px+8.25', y: '40', z: '53.3', rx: '90' }), fp, feat('mirror', 'Second peg hole', '', { ref: fp.id, plane: 'XZ' }),
    m1, feat('mirror', 'Bench screw, other side', '', { ref: m1.id, plane: 'XZ' }), m2, feat('mirror', 'Bench screw 2, other side', '', { ref: m2.id, plane: 'XZ' }),
    feat('fillet', 'Jaw root', '', { r: '3', rule: 'pick', picks: [[22, 28, 10], [22, -28, 10]] }), feat('fillet', 'Block root', '', { r: '3', rule: 'pick', picks: [[bx, 22, 10], [bx, -22, 10]] }),
    feat('chamfer', 'First-layer chamfer', '', { r: '0.4', rule: 'bottom', curved: true })], 'Print flat, as drawn. No supports.');
  const jp = peg('Pad peg hole', { x: '20', y: '36', z: '0', rx: '180' });
  const jaw = part('Moving jaw', 'BV-02', '#c08a4e', 'PETG', [
    feat('extrude', 'Jaw with dovetail', 'add', { h: '24' }, outline([
      [-35, 54, 'W/2'], [-35, 10 + g, 'W/2', '10+gap'], [-(12 + g + g * r2), 10 + g, '12+gap+gap*sqrt(2)', '10+gap'], [-(17 + g + g * r2), 15 + g, '17+gap+gap*sqrt(2)', '15+gap'],
      [17 + g + g * r2, 15 + g, '17+gap+gap*sqrt(2)', '15+gap'], [12 + g + g * r2, 10 + g, '12+gap+gap*sqrt(2)', '10+gap'], [35, 10 + g, 'W/2', '10+gap'], [35, 54, 'W/2']])),
    feat('revolve', 'Collar pocket', 'cut', { y: '34' }, { shape: 'sketch', ents: [{ t: 'poly', pts: [[0, 12.5, 0], [9.25, 12.5, 0], [9.25, 15, 0], [6.25, 18, 0], [6.25, 25, 0], [0, 25, 0]] }] }),
    feat('extrude', 'Collar slot', 'cut', { h: '30', y: '34', rx: '90', flip: true }, { shape: 'sketch', ents: [{ t: 'poly', pts: [[-9.25, 12.5, 0], [9.25, 12.5, 0], [9.25, 15, 0], [6.25, 18, 0], [6.25, 25, 0], [-6.25, 25, 0], [-6.25, 18, 0], [-9.25, 15, 0]] }] }),
    jp, feat('mirror', 'Second peg hole', '', { ref: jp.id, plane: 'YZ' }), feat('chamfer', 'First-layer chamfer', '', { r: '0.4', rule: 'bottom', curved: true })], 'Print standing on its front face, as drawn. No supports.');
  const screw = part('Screw', 'BV-03', '#5d6672', 'PETG', [
    cyl('Collar', 'add', { d: '18', h: '2' }), cyl('Collar cone', 'add', { d: '18', d2: '12', h: '3', z: '2' }), cyl('Neck', 'add', { d: '12', h: '8', z: '4.5' }),
    feat('thread', 'Screw thread', 'add', { size: 'custom', form: 'trap', d: 'sd', pitch: 'sp', len: 'open+56', z: '12' }), feat('extrude', 'Knob hex', 'add', { h: '16.5', z: 'open+67.5' }, { shape: 'polygon', n: '6', d: '14', across: 'flats' }),
    box('Flat for printing', 'cut', { w: '60', d: '10', h: '300', y: '-12', z: '-5' })], 'Print lying on its flat. Layers then run along the screw, which is the strong way.');
  const nut = part('Nut', 'BV-04', '#a4abb5', 'PETG', [box('Block', 'add', { w: '32', d: '32', h: '16' }), feat('thread', 'Thread', 'cut', { size: 'custom', form: 'trap', d: 'sd', pitch: 'sp', len: '25', z: '-5', clr: 'gap' }), feat('chamfer', 'Outside edges', '', { r: '0.5', rule: 'vertical' })], 'Print flat with the hole upright.');
  const lobe = cyl('Finger groove', 'cut', { d: '14', h: '40', x: '29.5', z: '-5' });
  const knob = part('Knob', 'BV-05', '#c4453a', 'PETG', [cyl('Body', 'add', { d: '50', h: '16' }), lobe, feat('cpattern', 'Finger grooves', '', { ref: lobe.id, n: '8' }), feat('extrude', 'Hex hole', 'cut', { h: '30', z: '-5' }, { shape: 'polygon', n: '6', d: '14+2*tight', across: 'flats' }), feat('chamfer', 'Top edge', '', { r: '1.5', rule: 'top', curved: true }), feat('chamfer', 'First-layer chamfer', '', { r: '0.4', rule: 'bottom', curved: true })], 'Print flat. Press onto the screw last.');
  const pin = part('Nut pin', 'BV-06', '#5d6672', 'PETG', [cyl('Head', 'add', { d: '11', h: '3' }), cyl('Pin', 'add', { d: '6', h: '52', z: '3' }), feat('chamfer', 'Lead-in', '', { r: '0.8', rule: 'top', curved: true })], 'Print standing on its head, or lying down for more strength.');
  const pp = cyl('Peg', 'add', { d: '8', h: '6.5', x: '20', z: '2.5' });
  const pad = part('Soft pad', 'BV-07', '#3f454d', 'TPU', [box('Pad', 'add', { w: 'W-2', d: '30', h: '3', r: '2' }), pp, feat('mirror', 'Second peg', '', { ref: pp.id, plane: 'YZ' })], 'Print flat, pegs up. TPU grips best; PLA also works.');
  const tn = part('Test nut', 'BV-T1', '#a4abb5', 'PETG', [cyl('Ring', 'add', { d: '30', h: '8' }), feat('thread', 'Thread', 'cut', { size: 'custom', form: 'trap', d: 'sd', pitch: 'sp', len: '20', z: '-5', clr: 'gap' })], 'Print this and the test screw first. If they bind, raise gap by 0.05.');
  const ts = part('Test screw', 'BV-T2', '#5d6672', 'PETG', [feat('thread', 'Thread', 'add', { size: 'custom', form: 'trap', d: 'sd', pitch: 'sp', len: '20' }), box('Flat for printing', 'cut', { w: '60', d: '10', h: '60', y: '-12', z: '-5' })], 'Print lying on its flat, like the real screw.');
  screw.down = ts.down = 'front';
  const parts = [base, jaw, screw, nut, knob, pin, pad, tn, ts], items = [], mates = []; readable(shared, parts, { W: 'width', sd: 'screw_dia', sp: 'screw_pitch', bx: 'base_length', px: 'pad_x' });
  const put = (p, x, y, z, rx = 0, ry = 0, rz = 0, o = {}) => { const it = { id: uid(), part: p.id, x, y, z, rx, ry, rz, ...o }; items.push(it); return it; };
  const x0 = 28, b = put(base, 0, 0, 0, 0, 0, 0, { fixed: true }), j = put(jaw, x0, 0, 0, 90, 0, 90), n = put(nut, px + 0.5, 0, 34, 90, 0, 90), s = put(screw, x0 + 12.5, 0, 34, 90, 0, 90), k = put(knob, x0 + 12.5 + 68 + open, 0, 34, 90, 0, 90),
    pn = put(pin, px + 8.25, -29, 53.3, -90), p1 = put(pad, 25, 0, 36, 90, 0, -90), p2 = put(pad, 25, 0, 36, 90, 0, 90);
  const ref = (it, p, nn) => ({ item: it.id, p, n: nn || [0, 0, 1], ...(nn ? {} : { pick: p }) });
  const mate = (type, a, pa, c, pc, x = {}) => mates.push({ id: uid(), type, mov: ref(a, pa), fix: ref(c, pc), off: 0, flip: false, ...x });
  const width = (a, a1, a2, c, c1, c2) => mates.push({ id: uid(), type: 'width', mov: ref(a, a1), mov2: ref(a, a2), fix: ref(c, c1), fix2: ref(c, c2), off: 0, flip: false });
  mate('face', j, [0, 15 + g, 6], b, [60, 0, 15], { off: g }); width(j, [35, 45, 12], [-35, 45, 12], b, [70, 35, 5], [70, -35, 5]);
  mate('face', j, [30, 20, 0], b, [22, 30, 20], { off: 6, lim: [6, 6 + open], limX: ['6', '6+open'], name: 'Jaw' });
  mate('face', n, [12, -16, 8], b, [px + 8, 0, 18]); width(n, [16, 10, 8], [-16, 10, 8], b, [px + 8, 16 + g, 30], [px + 8, -16 - g, 30]); mate('face', n, [13, -13, 16], b, [px + 16.5, 14, 22]);
  mates.push({ id: uid(), type: 'axis', mov: ref(s, [0, 0, 0], [0, 0, 1]), fix: ref(n, [0, 0, 0], [0, 0, 1]), off: 0, flip: false });
  mate('face', s, [0, 4, 0], j, [0, 40, 12.5]);
  mates.push({ id: uid(), type: 'screw', mov: ref(s, [0, 0, 12], [0, 0, 1]), fix: ref(n, [0, 0, 0], [0, 0, 1]), pitch: 5, pitchX: 'sp', off: 0, flip: false });
  mates.push({ id: uid(), type: 'lock', mov: { item: k.id }, fix: { item: s.id }, rel: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 68 + open, 1], relX: '68+open' });
  mate('axis', pn, [3, 0, 30], b, [px + 8.25, 20, 53.3 + 3.15]); mate('face', pn, [4.2, 0, 3], b, [px + 8.25, -26, 48]);
  for (const [p, h, side, pt, hx] of [[p1, b, [22, 0, 30], [22, 20, 36], 0], [p2, j, [14, 45, 0], [20, 36, 0], 1]]) {
    mate('face', p, [0, 5, 3], h, side); const sx = hx ? 1 : -1; mate('axis', p, [sx * 20 + 4, 0, 6], h, hx ? [20 + 4 + tight, 36, 4] : [18, 24 + tight, 36]); mate('par', p, [0, 15, 1.5], h, hx ? [30, 54, 12] : [11, 0, 54]);
  }
  return { v: 1, name: 'Mini bench vise', parts, active: base.id, asm: { items, mates }, settings: { infill: 40, costKg: 25, currency: 'CAD', starters: 1, fits: { shared } }, printer: { name: 'Bambu Lab A1 mini', dims: [180, 180, 180] }, space: { bed: false, planes: false },
    dwg: { src: 'asm', sheet: 'ANSI-B', scale: 'auto', drawnBy: '', notes: 'Light duty. Not strength-tested\nAll dimensions in mm', views: { front: true, top: true, right: true, iso: true, section: false }, gdt: [], datums: [] } };
}
