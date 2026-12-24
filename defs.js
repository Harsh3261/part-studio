// Feature definitions, materials, templates and the sample project.
import { SCREWS, COARSE, UNC, TAP, tapName } from './kernel.js';

const blank = () => '';
export const MATERIALS = {
  PLA: { d: 1.24, note: 'Prints on any printer' },
  PETG: { d: 1.27, note: 'Prints on any printer; slightly flexible, tougher than PLA' },
  TPU: { d: 1.21, note: 'Flexible; print slowly, direct drive preferred' },
  ABS: { d: 1.04, note: 'Needs an enclosed printer' },
  ASA: { d: 1.07, note: 'Needs an enclosed printer; UV resistant' },
  'PA (nylon)': { d: 1.14, note: 'Needs an enclosure and dry filament' },
  'PLA-CF': { d: 1.29, note: 'Needs a hardened nozzle' },
  'PETG-CF': { d: 1.3, note: 'Needs a hardened nozzle' }
};
// Build volumes in mm (X, Y, Z) from the makers' published specifications.
export const PRINTERS = {
  'Bambu Lab A1 mini': [180, 180, 180], 'Bambu Lab A1': [256, 256, 256], 'Bambu Lab P1S / P1P / X1': [256, 256, 256],
  'Prusa MINI+': [180, 180, 180], 'Prusa MK4 / MK4S': [250, 210, 220], 'Creality Ender-3 V2': [220, 220, 250]
};

const SHAPES = [['rect', 'Rectangle'], ['circle', 'Circle'], ['slot', 'Slot'], ['polygon', 'Regular polygon'], ['sketch', 'Custom sketch'], ['text', 'Text'], ['face', 'Outline of a face'], ['dxf', 'Imported DXF']];
const screwOpts = [['custom', 'Custom Ø'], ...Object.keys(SCREWS).map(k => [k, k + ' clearance'])];
const threadOpts = [...Object.keys(COARSE).map(k => [k, k + ' × ' + COARSE[k]]), ...Object.keys(UNC).map(k => [k, k + ' UNC']), ['custom', 'Custom']];

// field: [key, label, kind ('e' expr | 's' select | 'c' check | 'r' feature ref), options, showIf(p, f)]
export const DEFS = {
  box: { label: 'Box', g: 'Primitives', solid: true, def: { w: '30', d: '20', h: '10', r: '0', anchor: 'bottom' },
    fields: [['w', 'Width (X)'], ['d', 'Depth (Y)'], ['h', 'Height (Z)'], ['r', 'Corner radius'], ['anchor', 'Origin', 's', [['bottom', 'Bottom centre'], ['center', 'Centre'], ['corner', 'Corner']]]] },
  cylinder: { label: 'Cylinder', g: 'Primitives', solid: true, def: { d: '20', h: '10', d2: '', anchor: 'bottom' },
    fields: [['d', 'Diameter'], ['h', 'Height'], ['d2', 'Top Ø (cone)', 'e', null, null, 'Blank = same as bottom'], ['anchor', 'Origin', 's', [['bottom', 'Bottom centre'], ['center', 'Centre']]]] },
  sphere: { label: 'Sphere', g: 'Primitives', solid: true, def: { d: '20' }, fields: [['d', 'Diameter']] },
  tube: { label: 'Tube', g: 'Primitives', solid: true, def: { od: '20', id: '14', h: '10' }, fields: [['od', 'Outside Ø'], ['id', 'Inside Ø'], ['h', 'Height']] },
  extrude: { label: 'Extrude', g: 'Sketch', solid: true, sketch: true, def: { h: '10', end: 'blind', flip: false, taper: '', twist: '0', mid: false, thin: '', thinSide: 'in' },
    defSk: { shape: 'rect', w: '30', h: '20', d: '20', n: '6', across: 'flats', fillet: '0', cutouts: '', ents: [{ t: 'poly', pts: [[-15, -10, 0], [15, -10, 0], [15, 10, 0], [-15, 10, 0]] }] },
    fields: [['end', 'Ends at', 's', [['blind', 'A set depth'], ['all', 'Through all'], ['to', 'A picked face']]], ['h', 'Depth', 'e', null, p => (p.end || 'blind') === 'blind'], ['flip', 'Reverse direction', 'c', null, p => !p.mid], ['mid', 'Both directions', 'c', null, p => p.end !== 'to'],
      ['thin', 'Thin wall', 'e', null, null, 'Blank = solid. Walls follow the outline'], ['thinSide', 'Wall goes', 's', [['in', 'Inside'], ['out', 'Outside'], ['mid', 'Both sides']], p => String(p.thin ?? '').trim() !== ''],
      ['taper', 'Top size %', 'e', null, p => (p.end || 'blind') === 'blind', 'Blank = 100 (straight)'], ['twist', 'Twist °', 'e', null, p => (p.end || 'blind') === 'blind']] },
  revolve: { label: 'Revolve', g: 'Sketch', solid: true, sketch: true, revolve: true, def: { angle: '360' },
    defSk: { shape: 'sketch', w: '10', h: '20', d: '10', n: '6', fillet: '0', cutouts: '', ents: [{ t: 'poly', pts: [[0, 0, 0], [12, 0, 0], [12, 4, 0], [6, 8, 0], [6, 20, 0], [0, 20, 0]] }] },
    fields: [['angle', 'Angle °']] },
  plane: { label: 'Plane', g: 'Sketch', def: { base: 'XY', off: '20', ax: '0', ay: '0' }, fields: [['base', 'Start from', 's', [['XY', 'Top'], ['XZ', 'Front'], ['YZ', 'Right']], p => !p.on], ['off', 'Offset'], ['ax', 'Tilt about X °'], ['ay', 'Tilt about Y °']], place: 'face', note: 'A flat working plane to sketch on, extrude from or mirror about. Offset first, then tilt.' },
  sweep: { label: 'Sweep', g: 'Sketch', solid: true, sketch: true, def: { path: 'points', pts: '0,0,0; 0,0,30; 30,0,30', pr: '10', br: '30', ba: '90', cd: '20', pitch: '5', ch: '30', hand: 'right' },
    defSk: { shape: 'circle', w: '6', h: '6', d: '8', n: '6', across: 'flats', fillet: '0', cutouts: '', ents: [{ t: 'circle', c: [0, 0], d: 8 }] },
    fields: [['path', 'Path', 's', [['points', 'Straights with bends'], ['arc', 'Single bend'], ['helix', 'Coil (spring)']]],
      ['pts', 'Path points', 't', null, p => p.path === 'points', 'x, y, z; x, y, z …'], ['pr', 'Bend radius', 'e', null, p => p.path === 'points', '0 = mitred corners'],
      ['br', 'Bend radius', 'e', null, p => p.path === 'arc'], ['ba', 'Bend angle °', 'e', null, p => p.path === 'arc'],
      ['cd', 'Coil Ø (centre)', 'e', null, p => p.path === 'helix'], ['pitch', 'Pitch', 'e', null, p => p.path === 'helix'], ['ch', 'Height', 'e', null, p => p.path === 'helix'], ['hand', 'Hand', 's', [['right', 'Right-hand'], ['left', 'Left-hand']], p => p.path === 'helix']],
    note: 'Pushes the profile along a path: pipes, handles, springs, grooves. For a hollow pipe add a round cut-out at 0, 0 in the profile.' },
  loft: { label: 'Loft', g: 'Sketch', solid: true, sketch: true, def: { h: '30', s2: 'circle', w2: '20', h2: '20', d2: '20', n2: '6', r2: '0', ox: '0', oy: '0', rot: '0' },
    defSk: { shape: 'rect', w: '30', h: '30', d: '30', n: '6', across: 'flats', fillet: '0', cutouts: '', ents: [{ t: 'poly', pts: [[-15, -15, 0], [15, -15, 0], [15, 15, 0], [-15, 15, 0]] }] },
    fields: [['h', 'Height'], ['s2', 'Top shape', 's', [['rect', 'Rectangle'], ['circle', 'Circle'], ['slot', 'Slot'], ['polygon', 'Regular polygon']]],
      ['w2', 'Top width', 'e', null, p => p.s2 === 'rect' || p.s2 === 'slot'], ['h2', 'Top height', 'e', null, p => p.s2 === 'rect'], ['d2', 'Top size', 'e', null, p => p.s2 !== 'rect'], ['n2', 'Top sides', 'e', null, p => p.s2 === 'polygon'], ['r2', 'Top corner radius', 'e', null, p => p.s2 === 'rect' || p.s2 === 'polygon'],
      ['ox', 'Top shift X'], ['oy', 'Top shift Y'], ['rot', 'Top turn °']],
    note: 'Blends the bottom profile into the top shape: funnels, adapters, transitions. For a hollow part, cut a second, smaller loft.' },
  insert: { label: 'Insert hole', g: 'Features', solid: true, fixedOp: 'cut', def: { d: '', depth: '', lead: '', z: '0' }, fields: [['d', 'Hole Ø'], ['depth', 'Hole depth'], ['lead', 'Lead-in chamfer', 'e', null, null, 'Blank = none']],
    note: 'Hole for a heat-set threaded insert. Copy the hole Ø and depth from the datasheet of the insert you have: the right size differs between makers, even for the same thread. Starts at the position point and goes down (−Z).' },
  hole: { label: 'Hole', g: 'Features', solid: true, fixedOp: 'cut', def: { std: 'M3', fit: 'none', kind: 'simple', tsize: 'M6', tdep: '', d: '3.4', depth: '', cbd: '6.5', cbh: '3', csd: '6.72', z: '0' },
    fields: [['kind', 'Type', 's', [['simple', 'Simple'], ['cbore', 'Counterbore (socket head)'], ['csink', 'Countersink 90°'], ['tap', 'Tapped']]],
      ['tsize', 'Thread', 's', Object.keys(TAP).map(k => [k, tapName(k)]), p => p.kind === 'tap', 'The model shows the tap drill hole; the drawing calls out the thread'], ['tdep', 'Thread depth', 'e', null, p => p.kind === 'tap', 'For the drawing callout. Blank = full depth'],
      ['std', 'Size', 's', screwOpts, p => p.kind !== 'tap'], ['d', 'Diameter', 'e', null, p => p.std === 'custom' && p.kind !== 'tap'], ['fit', 'Fit', 's', [['none', 'As drawn'], ['press', 'Press'], ['snug', 'Snug'], ['slide', 'Sliding'], ['loose', 'Loose']], p => p.std === 'custom' && p.kind !== 'tap', 'Adds your printer’s clearance to each side'],
      ['depth', 'Depth', 'e', null, null, 'Blank = through all'],
      ['cbd', 'Counterbore Ø', 'e', null, p => p.kind === 'cbore' && p.std === 'custom'], ['cbh', 'Counterbore depth', 'e', null, p => p.kind === 'cbore', 'Blank = head height'],
      ['csd', 'Countersink Ø', 'e', null, p => p.kind === 'csink' && p.std === 'custom']],
    note: 'The hole starts at the position point and goes down (−Z). Rotate it to drill sideways. Clearance sizes are ISO 273 medium; counterbores fit ISO 4762 heads + 1 mm; countersinks fit ISO 10642 heads.' },
  thread: { label: 'Thread', g: 'Features', solid: true, threadOps: true, def: { size: 'M8', form: 'v', d: '8', pitch: '', len: '12', hand: 'right', clr: '0.15' },
    fields: [['size', 'Size', 's', threadOpts], ['form', 'Shape', 's', [['v', 'Standard 60° V'], ['trap', 'Trapezoidal 45°, for printed screws']]], ['d', 'Major Ø', 'e', null, p => p.size === 'custom'], ['pitch', 'Pitch', 'e', null, null, 'Blank = standard coarse pitch. In inch parts: 1/20 for 20 TPI'],
      ['len', 'Length'], ['hand', 'Hand', 's', [['right', 'Right-hand'], ['left', 'Left-hand']]], ['clr', 'Radial clearance', 'e', null, (p, f) => f.op === 'cut', 'Internal threads only']],
    note: 'Helical ISO 68-1 style profile, made for printing — not gauge-accurate. Starts at the position point and runs up (+Z). External threads are chamfered at both ends. Below about M5 printed threads are weak; print large threads with 0.12–0.16 mm layers.' },
  rib: { label: 'Rib', g: 'Features', def: { t: '3', x1: '-10', y1: '0', x2: '10', y2: '0', walls: false, z: '10' }, place: 'full', fields: [['t', 'Thickness'], ['x1', 'Start X'], ['y1', 'Start Y'], ['x2', 'End X'], ['y2', 'End Y'], ['walls', 'Extend to walls', 'c']],
    note: 'A thin web that starts at its position height and runs down until it meets the part. Set the position Z to the height of its top edge.' },
  draft: { label: 'Draft', g: 'Features', def: { a: '3', open: 'sides', neutral: 'bottom', picks: [] }, fields: [['a', 'Angle °'], ['open', 'Faces', 's', [['sides', 'All flat upright sides'], ['pick', 'Picked on the model']]], ['neutral', 'Size stays the same at', 's', [['bottom', 'Bottom'], ['top', 'Top']]]], note: 'Tilts upright sides so a moulded or cast part releases. A negative angle leans them outward. Add draft before fillets.' },
  fillet: { label: 'Fillet', g: 'Features', def: { r: '2', r2: '', rule: 'pick', curved: true, picks: [] },
    fields: [['r', 'Radius'], ['r2', 'End radius', 'e', null, null, 'Blank = same all along'], ['rule', 'Edges', 's', [['pick', 'Picked on the model'], ['top', 'All top edges'], ['bottom', 'All bottom edges'], ['vertical', 'All vertical edges'], ['outside', 'All outside edges'], ['inside', 'All inside edges'], ['all', 'All edges']]], ['curved', 'Include curved edges', 'c', null, p => (p.rule || 'pick') !== 'pick' && p.rule !== 'vertical']],
    note: 'Rounds straight and curved edges, including hole rims. Tap near an edge in the 3D view to add it; tap it again to remove it. Edges that run smoothly into the picked one are rounded with it.' },
  chamfer: { label: 'Chamfer', g: 'Features', def: { r: '1', rule: 'pick', curved: true, picks: [] },
    fields: [['r', 'Size'], ['rule', 'Edges', 's', [['pick', 'Picked on the model'], ['top', 'All top edges'], ['bottom', 'All bottom edges'], ['vertical', 'All vertical edges'], ['outside', 'All outside edges'], ['inside', 'All inside edges'], ['all', 'All edges']]], ['curved', 'Include curved edges', 'c', null, p => (p.rule || 'pick') !== 'pick' && p.rule !== 'vertical']],
    note: 'Equal-distance chamfer on straight and curved edges, including hole rims. A bottom-edge chamfer of about 0.4 mm also hides elephant foot.' },
  shell: { label: 'Shell', g: 'Features', def: { t: '2', open: 'top' },
    fields: [['t', 'Wall'], ['open', 'Open face', 's', [['none', 'Closed (hollow)'], ['top', 'Top'], ['bottom', 'Bottom'], ['pick', 'Picked on the model']]]],
    note: 'Hollows the whole solid built so far. Put Shell before holes and small details.' },
  round: { label: 'Round edges', g: 'Features', def: { r: '1' }, fields: [['r', 'Radius']],
    note: 'Rounds every outside edge of the solid built so far. Inside corners stay sharp.' },
  planecut: { label: 'Plane cut', g: 'Features', def: { axis: 'Z', off: '5', keep: 'below' },
    fields: [['axis', 'Plane normal', 's', [['X', 'X'], ['Y', 'Y'], ['Z', 'Z']]], ['off', 'Offset'], ['keep', 'Keep', 's', [['below', 'Below / behind'], ['above', 'Above / in front']]]],
    note: 'Cuts the solid with a flat plane — handy for splitting tall parts or test-printing a section.' },
  lpattern: { label: 'Linear pattern', g: 'Patterns', def: { ref: '', n: '3', dx: '10', dy: '0', dz: '0', n2: '1', ex: '0', ey: '10' },
    fields: [['ref', 'Feature to repeat', 'r'], ['n', 'Count (dir. 1)'], ['dx', 'Spacing X'], ['dy', 'Spacing Y'], ['dz', 'Spacing Z'], ['n2', 'Count (dir. 2)'], ['ex', 'Dir. 2 spacing X'], ['ey', 'Dir. 2 spacing Y'], ['skip', 'Skip copies', 't', null, null, 'e.g. 3, 5. The original is 1; the second direction counts first']] },
  cpattern: { label: 'Circular pattern', g: 'Patterns', def: { ref: '', n: '6', angle: '360', axis: 'Z', cx: '0', cy: '0' },
    fields: [['ref', 'Feature to repeat', 'r'], ['n', 'Count'], ['angle', 'Total angle °'], ['axis', 'Around', 's', [['Z', 'Z axis'], ['X', 'X axis'], ['Y', 'Y axis']]], ['cx', 'Axis position 1'], ['cy', 'Axis position 2'], ['skip', 'Skip copies', 't', null, null, 'e.g. 3, 5. The original is 1']], note: 'Axis position is X, Y for the Z axis; Y, Z for the X axis; X, Z for the Y axis.' },
  mirror: { label: 'Mirror', g: 'Patterns', def: { ref: 'body', plane: 'YZ', off: '0' },
    fields: [['ref', 'Mirror', 'r', 'body'], ['plane', 'Mirror plane', 's', [['YZ', 'YZ (flip X)'], ['XZ', 'XZ (flip Y)'], ['XY', 'XY (flip Z)']], null, null, 'planes'], ['off', 'Plane offset']] },
  scale: { label: 'Scale', g: 'Other', def: { sx: '100', sy: '', sz: '' }, fields: [['sx', 'Scale X %'], ['sy', 'Scale Y %', 'e', null, null, 'Blank = same as X'], ['sz', 'Scale Z %', 'e', null, null, 'Blank = same as X']],
    note: 'Scales the whole solid — use it for shrink compensation.' },
  step: { label: 'Imported solid', g: 'Other', solid: true, noAdd: true, def: {}, fields: [], note: 'Exact solid from a STEP file. You can cut, round and add to it, but its original sketches are not in the file.' },
  stl: { label: 'Imported mesh', g: 'Other', solid: true, noAdd: true, def: { s: '100' }, fields: [['s', 'Scale %']] }
};
export const GROUPS = ['Sketch', 'Primitives', 'Features', 'Patterns', 'Other'];

export const ICONS = {
  box: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8',
  cylinder: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3v12c0 1.7-3.1 3-7 3s-7-1.3-7-3z M5 6c0 1.7 3.1 3 7 3s7-1.3 7-3',
  sphere: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M3 12c0 2 4 3.5 9 3.5s9-1.5 9-3.5',
  tube: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3v12c0 1.7-3.1 3-7 3s-7-1.3-7-3z M9 6c0-.8 1.3-1.3 3-1.3s3 .5 3 1.3-1.3 1.3-3 1.3-3-.5-3-1.3',
  extrude: 'M4 15h10l6-4H10z M4 15V7l6-4h10v8 M14 15V7 M14 7l6-4 M4 7h10',
  revolve: 'M12 3v18 M8 5c-3 1-4 4-4 7s1 6 4 7 M16 5c3 1 4 4 4 7s-1 6-4 7 M17 3l-1 2 2 1',
  plane: 'M4 9l9-4 7 6-9 4z M4 9v6l7 6 9-4v-6',
  rib: 'M4 20V4h4v12h12v4z M8 8l8 8',
  draft: 'M6 20L9 4h6l3 16z M3 20h18',
  text: 'M5 6h14 M12 6v13 M9 19h6',
  sweep: 'M4 18c0-9 4-12 12-12 M8 18c0-6 2-8 8-8 M4 18h4 M16 6v4',
  loft: 'M3 19h18L15 6H9z M9 6h6',
  insert: 'M7 4h10v14H7z M7 8h10 M7 11h10 M7 14h10 M12 18v3',
  step: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8',
  hole: 'M3 9l9-4 9 4v6l-9 4-9-4z M9 10.5c0 .8 1.3 1.5 3 1.5s3-.7 3-1.5-1.3-1.5-3-1.5-3 .7-3 1.5',
  thread: 'M8 3h8v18H8z M8 6l8 2 M8 10l8 2 M8 14l8 2 M8 18l8 2',
  shell: 'M3 8h18v12H3z M6 8v9h12V8',
  round: 'M4 20V10a6 6 0 0 1 6-6h10',
  fillet: 'M4 20V12a8 8 0 0 1 8-8h8 M4 20h16',
  chamfer: 'M4 20V10l6-6h10 M4 20h16',
  planecut: 'M3 14l18-4 M6 18l4-8h8l-4 8z',
  lpattern: 'M3 9h4v4H3z M10 9h4v4h-4z M17 9h4v4h-4z',
  cpattern: 'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2.1 2.1 M16.3 16.3l2.1 2.1 M5.6 18.4l2.1-2.1 M16.3 7.7l2.1-2.1',
  mirror: 'M12 3v18 M9 6L4 12l5 6z M15 6l5 6-5 6z',
  scale: 'M4 20h7v-7H4z M4 4h16v16 M14 10l6-6 M15 4h5v5',
  stl: 'M4 18l8-14 8 14z M8 11h8',
  part: 'M4 8l8-4 8 4v8l-8 4-8-4z',
  boss: 'M3 17l7 4 11-5-7-4z M10 21v-9 M21 16V7l-7-4-11 5v9 M3 8l7 4 11-5 M12 8.6V5.4 M10.6 6.6L12 5.2l1.4 1.4',
  cutx: 'M3 9l8-5 10 4v8l-9 5-9-4z M3 9l9 4 9-5 M12 13v8 M9.5 7.2l5 2 M9.5 9.2l5-2',
  outline: 'M3 7l8-4 10 4-9 5z M12 12v9 M3 7v9l9 5 9-5V7 M7 7l4.3-2.1L17 7l-5 2.6z',
  isoV: 'M12 3l8 4.5v9L12 21l-8-4.5v-9z M12 12l8-4.5 M12 12L4 7.5 M12 12v9',
  topV: 'M12 3l8 4.5-8 4.5-8-4.5z|M4 7.5v9l8 4.5 8-4.5v-9 M12 12v9',
  frontV: 'M4 7.5l8 4.5v9l-8-4.5z|M4 7.5L12 3l8 4.5v9L12 21 M12 12l8-4.5',
  rightV: 'M20 7.5L12 12v9l8-4.5z|M20 7.5L12 3 4 7.5v9l8 4.5 M12 12L4 7.5',
  fitV: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5 M8.5 8.5h7v7h-7z',
  sectionV: 'M4 8l8-4.5L20 8v8l-8 4.5L4 16z M12 3.5v17 M12 8l5-2.8 M12 12.5l8-4.5 M12 17l8-4.5',
  measureV: 'M3 15.5L15.5 3 21 8.5 8.5 21z M7 11.5l2 2 M10 8.5l3 3 M13 5.5l2 2',
  overV: 'M4 5h16v4H13v11H9V9H4z M16 12v5 M14.5 15.5L16 17l1.5-1.5',
  edgesV: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8',
  planesV: 'M3 9l9-4 9 4-9 4z M3 15l9 4 9-4 M3 12l9 4 9-4',
  bedV: 'M3 14l9-5 9 5-9 5z M3 14v2l9 5 9-5v-2 M12 3v4 M10 5l2 2 2-2',
  moveV: 'M12 3v18 M3 12h18 M9.5 5.5L12 3l2.5 2.5 M9.5 18.5L12 21l2.5-2.5 M5.5 9.5L3 12l2.5 2.5 M18.5 9.5L21 12l-2.5 2.5',
  sketchV: 'M4 20l1-4L16 5l3 3L8 19z M14 7l3 3 M12 20h8',
  origin: 'M12 12V4 M12 12l7 4 M12 12l-7 4 M10.8 5.2L12 4l1.2 1.2',
  faceM: 'M3 5h7v14H3z M14 5h7v14h-7z M10 12h4', axisM: 'M12 2v20 M12 6a6 3 0 1 0 0 6a6 3 0 1 0 0-6 M12 14a4 2 0 1 0 0 4a4 2 0 1 0 0-4', parM: 'M6 20L12 4 M12 20l6-16', angM: 'M4 19h16 M4 19L16 6 M10 19a8 8 0 0 0-2-5',
  eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6', eyeOff: 'M4 4l16 16 M9 5.6c1-.4 2-.6 3-.6 4 0 7 2 10 7-1 1.700-2 3-3.200 4 M6 7.500c-1.500 1.100-2.800 2.600-4 4.500 3 5 6 7 10 7 1.700 0 3.200-.4 4.600-1.100', glassV: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8 M4 16l8-4 8 4 M12 4v8', soloV: 'M8 10l4-2 4 2v4l-4 2-4-2z M3 7V3h4 M17 3h4v4 M21 17v4h-4 M7 21H3v-4', widthM: 'M4 4v16 M20 4v16 M9 8h6v8H9z M4 12h5 M15 12h5', lockM: 'M6 11h12v9H6z M8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  clash: 'M4 4h10v10H4z M10 10h10v10H10z', insertC: 'M4 8l6-3 6 3v7l-6 3-6-3z M18 14v7 M14.5 17.5h7', dimV: 'M4 6v12 M20 6v12 M4 12h16 M7 9.5L4 12l3 2.5 M17 9.5l3 2.5-3 2.5', detailV: 'M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12 M14.5 14.5L20 20 M7.5 10h5', frameV: 'M3 8h18v8H3z M9 8v8 M16 8v8 M6 10v4 M4.5 12h3', datumV: 'M7 4h10v8H7z M12 12v5 M9 20l3-3 3 3z', pdfV: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 13h7 M9 17h5'
};
export const icon = (t, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${(ICONS[t] || ICONS.part).split("|").map((d, i, a) => `<path d="${d}"${a.length > 1 && !i ? ' fill="currentColor" fill-opacity=".45"' : ""}/>`).join("")}</svg>`;

export const SHAPE_OPTS = SHAPES;
export const SKETCH_FIELDS = [
  ['w', 'Width', 'e', null, s => s.shape === 'rect'], ['h', 'Height', 'e', null, s => s.shape === 'rect'],
  ['w', 'Length', 'e', null, s => s.shape === 'slot'], ['d', 'Width', 'e', null, s => s.shape === 'slot'],
  ['d', 'Diameter', 'e', null, s => s.shape === 'circle'],
  ['n', 'Sides', 'e', null, s => s.shape === 'polygon'], ['d', 'Size', 'e', null, s => s.shape === 'polygon'],
  ['across', 'Size is across', 's', [['flats', 'Flats'], ['corners', 'Corners']], s => s.shape === 'polygon'],
  ['fillet', 'Corner radius', 'e', null, s => ['rect', 'slot', 'polygon'].includes(s.shape)],
  ['text', 'Text', 't', null, s => s.shape === 'text'], ['th', 'Letter height', 'e', null, s => s.shape === 'text'], ['talign', 'Align', 's', [['center', 'Centre'], ['left', 'Left'], ['right', 'Right']], s => s.shape === 'text'],
  ['fo', 'Offset', 'e', null, s => s.shape === 'face', 'Plus = larger, minus = smaller, blank = same size'], ['fh', 'Holes in that face', 's', [['keep', 'Leave open'], ['fill', 'Fill in']], s => s.shape === 'face'],
  ['join', 'Overlapping outlines', 's', [['cut', 'Cut out where they overlap'], ['join', 'Join into one']], s => s.shape === 'sketch' && (s.ents || []).length > 1],
  ['cutouts', 'Round cut-outs', 't', null, s => ['rect', 'circle', 'slot', 'polygon'].includes(s.shape), 'x, y, Ø; x, y, Ø …']
];

let n = 0;
export const uid = () => Date.now().toString(36).slice(-5) + (n++).toString(36) + Math.random().toString(36).slice(2, 5);

export function feat(type, name, op, p = {}, sk) {
  const d = DEFS[type];
  const f = { id: uid(), type, name, op: op || (d.fixedOp || (d.solid ? 'add' : '')), off: false, p: { ...d.def, x: '0', y: '0', z: d.def.z ?? '0', rx: '0', ry: '0', rz: '0', ...p } };
  if (d.sketch) f.sk = JSON.parse(JSON.stringify({ ...d.defSk, ...(sk || {}) }));
  return f;
}
export const partDoc = (vars = [], features = [], units = 'mm') => ({ vars, features, holeComp: '0', quality: 'normal', units });
export function newPart(name, doc, extra = {}) { return { id: uid(), name, kind: 'feature', partNo: '', material: 'PLA', color: '#8fa7c4', doc: doc || partDoc(), ...extra }; }

// ---------- Templates ----------
function plate() {
  const v = [{ name: 'L', expr: '80' }, { name: 'W', expr: '50' }, { name: 'T', expr: '6' }, { name: 'inset', expr: '8' }];
  const h = feat('hole', 'Bolt hole', 'cut', { std: 'custom', d: '9', x: '-L/2+inset', y: '-W/2+inset', z: 'T' });
  return newPart('Base plate', partDoc(v, [
    feat('box', 'Plate', 'add', { w: 'L', d: 'W', h: 'T', r: '5' }), h,
    feat('lpattern', 'Hole pattern', '', { ref: h.id, n: '2', dx: 'L-2*inset', dy: '0', n2: '2', ex: '0', ey: 'W-2*inset' }),
    feat('extrude', 'Centre slot', 'cut', { h: 'T' }, { shape: 'slot', w: '36', d: '10' })
  ]), { partNo: 'PS-100', color: '#8fa7c4' });
}
function spacer() {
  const v = [{ name: 'H', expr: '10' }];
  return newPart('Spacer', partDoc(v, [feat('tube', 'Spacer', 'add', { od: '14', id: '9', h: 'H' })]), { partNo: 'PS-101', color: '#d9924a' });
}
function bolt() {
  const v = [{ name: 'L', expr: '25' }, { name: 'AF', expr: '13' }, { name: 'k', expr: '5.3' }];
  return newPart('Hex bolt M8', partDoc(v, [
    feat('extrude', 'Head', 'add', { h: 'k' }, { shape: 'polygon', n: '6', d: 'AF', across: 'flats' }),
    feat('thread', 'Thread M8', 'add', { size: 'M8', len: 'L', z: 'k' })
  ]), { partNo: 'PS-102', color: '#6f7782', note: 'Head AF 13, k 5.3 per ISO 4017 nominal' });
}
function nut() {
  const v = [{ name: 'AF', expr: '13' }, { name: 'm', expr: '6.8' }];
  return newPart('Hex nut M8', partDoc(v, [
    feat('extrude', 'Body', 'add', { h: 'm' }, { shape: 'polygon', n: '6', d: 'AF', across: 'flats' }),
    feat('thread', 'Thread M8', 'cut', { size: 'M8', len: 'm' })
  ]), { partNo: 'PS-103', color: '#a4abb5' });
}
function box() {
  const v = [{ name: 'L', expr: '90' }, { name: 'W', expr: '60' }, { name: 'H', expr: '35' }, { name: 'wall', expr: '2' }];
  const so = feat('tube', 'Standoff', 'add', { od: '7', id: '2.5', h: '8', x: '-L/2+wall+5', y: '-W/2+wall+5', z: 'wall' });
  return newPart('Project box', partDoc(v, [
    feat('box', 'Outer', 'add', { w: 'L', d: 'W', h: 'H', r: '5' }),
    feat('shell', 'Hollow', '', { t: 'wall', open: 'top' }), so,
    feat('lpattern', 'Standoffs', '', { ref: so.id, n: '2', dx: 'L-2*wall-10', n2: '2', ey: 'W-2*wall-10' }),
    feat('box', 'USB opening', 'cut', { w: '12', d: 'wall*4', h: '6', r: '0', y: '-W/2', z: 'wall+10' })
  ]), { partNo: 'PS-200' });
}
function standoff() {
  const v = [{ name: 'AF', expr: '5.5' }, { name: 'L', expr: '20' }];
  return newPart('Hex standoff M3', partDoc(v, [
    feat('extrude', 'Body', 'add', { h: 'L' }, { shape: 'polygon', n: '6', d: 'AF', across: 'flats' }),
    feat('hole', 'Tap hole', 'cut', { std: 'custom', d: '2.5', z: 'L' })
  ]), { partNo: 'PS-201', note: '2.5 mm = ISO tap drill for M3 × 0.5' });
}
function knob() {
  const r = feat('revolve', 'Body', 'add', {}, { shape: 'sketch', ents: [{ t: 'poly', pts: [[0, 0, 0], [15, 0, 1], [15, 12, 0], [12, 16, 2], [0, 16, 0]] }] });
  const g = feat('cylinder', 'Grip flute', 'cut', { d: '3', h: '12', x: '15.6' });
  return newPart('Knob', partDoc([], [r, g,
    feat('cpattern', 'Flutes', '', { ref: g.id, n: '18' }),
    feat('cylinder', 'Shaft bore', 'cut', { d: '6.2', h: '12' }),
    feat('box', 'D flat', 'add', { w: '7', d: '2', h: '12', y: '2.6' })
  ]), { partNo: 'PS-202', color: '#3c4a5c', note: 'For a 6 mm D-shaft' });
}
function bracket() {
  const v = [{ name: 't', expr: '4' }, { name: 'a', expr: '40' }, { name: 'b', expr: '30' }, { name: 'w', expr: '25' }];
  const e = feat('extrude', 'L profile', 'add', { h: 'w', mid: true, rx: '90' }, { shape: 'sketch', ents: [{ t: 'poly', pts: [[0, 0, 1], [40, 0, 1], [40, 4, 1], [4, 4, 3], [4, 30, 1], [0, 30, 1]] }] });
  return newPart('L bracket', partDoc(v, [e,
    feat('hole', 'Base hole', 'cut', { std: 'M4', kind: 'csink', x: '26', y: '0', z: 't' }),
    feat('hole', 'Wall hole', 'cut', { std: 'M4', kind: 'csink', x: 't', y: '0', z: '19', ry: '90' })
  ]), { partNo: 'PS-203', note: 'Profile sketch uses fixed numbers; edit it in the sketch' });
}
function fitTest() {
  const v = [{ name: 'D', expr: '8' }, { name: 'first', expr: '0.05' }, { name: 'step', expr: '0.05' }, { name: 'T', expr: '8' }]; const f = [feat('box', 'Block', 'add', { w: '8*(D+5)', d: 'D+10', h: 'T' })];
  for (let i = 0; i < 8; i++) f.push(feat('cylinder', `Hole ${i + 1}`, 'cut', { d: `D+2*(first+${i}*step)`, h: 'T+2', x: `(${i}-3.5)*(D+5)`, z: '-1' }));
  f.push(feat('box', 'Corner mark (hole 1)', 'cut', { w: '4', d: '4', h: 'T+2', x: '-4*(D+5)', y: '-(D+10)/2', z: '-1', rz: '45' }));
  f.push(feat('cylinder', 'Pin', 'add', { d: 'D', h: 'T+10', y: '-(D+10)/2-D' }), feat('cylinder', 'Pin grip', 'add', { d: 'D+6', h: '3', y: '-(D+10)/2-D-1' }));
  return newPart('Fit test', partDoc(v, f), { partNo: 'PS-204', note: 'Holes get 0.05 mm more clearance per side each step' });
}
function spring() { return newPart('Spring', partDoc([{ name: 'wire', expr: '3' }, { name: 'coil', expr: '20' }, { name: 'pitch', expr: '6' }], [feat('sweep', 'Coil', 'add', { path: 'helix', cd: 'coil', pitch: 'pitch', ch: '30' }, { shape: 'circle', d: 'wire' })]), { partNo: 'PS-205' }); }
function pipe() { return newPart('Bent pipe', partDoc([{ name: 'OD', expr: '12' }, { name: 'ID', expr: '8' }, { name: 'R', expr: '20' }], [feat('sweep', 'Pipe', 'add', { path: 'points', pts: '0,0,0; 0,0,50; 50,0,50; 50,50,50', pr: 'R' }, { shape: 'circle', d: 'OD', cutouts: '0, 0, ID' })]), { partNo: 'PS-206' }); }
function funnel() { return newPart('Square to round adapter', partDoc([{ name: 'A', expr: '50' }, { name: 'D', expr: '30' }, { name: 'H', expr: '40' }, { name: 'wall', expr: '2' }], [
  feat('loft', 'Outside', 'add', { h: 'H', s2: 'circle', d2: 'D' }, { shape: 'rect', w: 'A', h: 'A', fillet: '4' }), feat('loft', 'Inside', 'cut', { h: 'H', s2: 'circle', d2: 'D-2*wall' }, { shape: 'rect', w: 'A-2*wall', h: 'A-2*wall', fillet: '2' })]), { partNo: 'PS-207' }); }
export const TEMPLATES = [
  { id: 'fit', name: 'Fit test', desc: 'Eight holes and a pin to find your printer’s press, snug, sliding and loose clearances.', make: fitTest },
  { id: 'spring', name: 'Spring', desc: 'Coil swept along a helix.', make: spring },
  { id: 'pipe', name: 'Bent pipe', desc: 'Hollow pipe through two bends.', make: pipe },
  { id: 'adapter', name: 'Square to round adapter', desc: 'Hollow loft from a square to a circle.', make: funnel },
  { id: 'sample', name: 'Sample clamp assembly', desc: 'Plate, spacers, M8 bolts and nuts placed in an assembly, with a drawing and BOM.', project: true },
  { id: 'plate', name: 'Base plate', desc: 'Plate with a 2×2 hole pattern and a slot.', make: plate },
  { id: 'box', name: 'Project box', desc: 'Shelled enclosure with standoffs and a USB opening.', make: box },
  { id: 'bracket', name: 'L bracket', desc: 'Sketched L profile with countersunk M4 holes.', make: bracket },
  { id: 'standoff', name: 'Hex standoff M3', desc: 'Hex body with an M3 tap hole.', make: standoff },
  { id: 'bolt', name: 'Hex bolt M8', desc: 'Hex head with a printable M8 thread.', make: bolt },
  { id: 'nut', name: 'Hex nut M8', desc: 'Hex nut with an internal M8 thread.', make: nut },
  { id: 'knob', name: 'Knob', desc: 'Revolved knob with flutes and a D-shaft bore.', make: knob },
  { id: 'blank', name: 'Blank part', desc: 'Empty feature tree.', make: () => newPart('Part', partDoc([], [])) }
];

export function sampleProject() {
  const P = plate(), S = spacer(), B = bolt(), N = nut();
  const items = [];
  const xs = [-32, 32], ys = [-17, 17];
  for (const x of xs) for (const y of ys) {
    items.push({ id: uid(), part: N.id, x, y, z: 0, rx: 0, ry: 0, rz: 0 });
    items.push({ id: uid(), part: S.id, x, y, z: 6.8, rx: 0, ry: 0, rz: 0 });
    items.push({ id: uid(), part: B.id, x, y, z: 28.1, rx: 180, ry: 0, rz: 0 });
  }
  items.unshift({ id: uid(), part: P.id, x: 0, y: 0, z: 16.8, rx: 0, ry: 0, rz: 0 });
  return {
    v: 1, name: 'Clamp assembly', parts: [P, S, B, N], active: P.id,
    asm: { items }, settings: { infill: 15, costKg: 25, currency: 'CAD' },
    dwg: { src: 'asm', sheet: 'ANSI-B', scale: 'auto', drawnBy: '', notes: 'General tolerances: ISO 2768-m\nAll dimensions in mm', views: { front: true, top: true, right: true, iso: true, section: false }, gdt: [], datums: [] }
  };
}
export const blankProject = () => { const p = newPart('Part 1', partDoc([], [])); return { v: 1, name: 'Untitled', parts: [p], active: p.id, asm: { items: [] }, settings: { starters: 1 } }; };
export { blank };
