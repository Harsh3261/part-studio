// Feature definitions, materials, templates and the sample project.
import { SCREWS, COARSE, UNC } from './kernel.js';
import { FAMILIES, TAPERED, classesOf, famOf, sizesOf, threadLabel, screwSizes, portNames, drillOf, threadOf, screwOf, cbOf } from './holes.js';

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

const SHAPES = [['rect', 'Rectangle'], ['circle', 'Circle'], ['slot', 'Slot'], ['polygon', 'Regular polygon'], ['gear', 'Spur gear'], ['sketch', 'Custom sketch'], ['text', 'Text'], ['face', 'Outline of a face'], ['dxf', 'Imported DXF'], ['use', 'The sketch of another step']];
const screwOpts = () => [['custom', 'Custom Ø'], ...screwSizes().map(k => [k, 'For ' + k + ' screw'])];
// Field kinds: 'i' picture buttons, 'p' something picked on the model. A row starting with '#' opens a group: ['#', title, show, always open?]
export const ENDS = [['blind', 'Blind'], ['all', 'Through all'], ['next', 'Up to next'], ['vertex', 'Up to vertex'], ['to', 'Up to surface'], ['offset', 'Offset from surface'], ['mid', 'Mid plane'], ['both', 'Through all, both']];
const LOFTS = [['two', 'This shape and a top shape'], ['many', 'Sketches I pick, two or more']];
const isEnd = (k, ...v) => p => v.includes(p[k] || 'blind'), full = v => String(v ?? '').trim() !== '';
const holeEnds = ENDS.filter(e => !['mid', 'both'].includes(e[0])), HOLES = [['simple', 'Hole'], ['cbore', 'Counterbore'], ['csink', 'Countersink'], ['tap', 'Straight tap'], ['ttap', 'Tapered tap'], ['slot', 'Slot'], ['cbslot', 'Counterbore slot'], ['csslot', 'Countersink slot'], ['port', 'Hydraulic port'], ['stack', 'Stepped']];
const blankIs = v => v ? `Blank = ${+v.toFixed(3)} mm, from the table` : 'Blank = from the table', fromTable = p => screwed(p) && p.std !== 'custom';
const screwed = p => !['tap', 'ttap', 'port', 'stack'].includes(p.kind || 'simple'), custom = p => screwed(p) && p.std === 'custom', isCb = p => ['cbore', 'cbslot'].includes(p.kind), isCs = p => ['csink', 'csslot'].includes(p.kind);
const threadFams = [...FAMILIES, ['custom', 'Custom']];

// field: [key, label, kind ('e' expr | 's' select | 'c' check | 'r' feature ref), options, showIf(p, f)]
// sizes that make no shape at 0 or below. A blank box is left to the step itself
const FREE = v => !/^\s*(0+([.,]0*)?)?\s*$/.test(String(v ?? '')); // something other than nothing or 0 is typed
const MORE0 = { box: 'w d h', cylinder: 'd h', sphere: 'd', tube: 'od id h', extrude: 'h h2 thin', hole: 'd depth cbd cbh csd sl', thread: 'd pitch len', insert: 'd depth', fillet: 'r', chamfer: 'r', round: 'r', shell: 't', rib: 't', flange: 'h r', loft: 'h w2 h2 d2', sweep: 'cd pitch ch', lpattern: 'n n2', cpattern: 'n', fpattern: 'sp sd', coat: 't', scale: 's' }, SK0 = 'w h d th gm gz n';
export const mustBeMore = (type, key, sk) => (sk ? SK0 : MORE0[type] || '').split(' ').includes(key);
const two2 = p => p.dir === 'pick' ? !!p.dp2 : full(p.n2) && String(p.n2).trim() !== '1';
export const DEFS = {
  box: { label: 'Box', g: 'Primitives', solid: true, def: { w: '30', d: '20', h: '10', r: '0', anchor: 'bottom' },
    fields: [['w', 'Width (X)'], ['d', 'Depth (Y)'], ['h', 'Height (Z)'], ['r', 'Corner radius'], ['anchor', 'Origin', 's', [['bottom', 'Bottom centre'], ['center', 'Centre'], ['corner', 'Corner']]]] },
  cylinder: { label: 'Cylinder', g: 'Primitives', solid: true, def: { d: '20', h: '10', d2: '', anchor: 'bottom' },
    fields: [['d', 'Diameter'], ['h', 'Height'], ['d2', 'Top Ø (cone)', 'e', null, null, 'Blank = same as bottom'], ['anchor', 'Origin', 's', [['bottom', 'Bottom centre'], ['center', 'Centre']]]] },
  sphere: { label: 'Sphere', g: 'Primitives', solid: true, def: { d: '20' }, fields: [['d', 'Diameter']] },
  tube: { label: 'Tube', g: 'Primitives', solid: true, def: { od: '20', id: '14', h: '10', anchor: 'bottom' }, fields: [['od', 'Outside Ø'], ['id', 'Inside Ø'], ['h', 'Height'], ['anchor', 'Origin', 's', [['bottom', 'Bottom centre'], ['center', 'Centre']]]] },
  extrude: { label: 'Extrude', g: 'Sketch', solid: true, sketch: true, def: { h: '10', end: 'blind', flip: false, taper: '', twist: '0', mid: false, thin: '', thinSide: 'in', h2: '10' },
    defSk: { shape: 'rect', w: '30', h: '20', d: '20', n: '6', across: 'flats', fillet: '0', cutouts: '', ents: [{ t: 'poly', pts: [[-15, -10, 0], [15, -10, 0], [15, 10, 0], [-15, 10, 0]] }] },
    fields: [['#', 'From', null, p => p.from && p.from !== 'plane'], ['from', 'Start at', 's', [['plane', 'Sketch plane'], ['offset', 'Offset from it'], ['vertex', 'Level with a corner'], ['face', 'A parallel face']]], ['fo', 'Start offset', 'e', null, p => p.from === 'offset'], ['fpick', 'Corner', 'p', 'vertex', p => p.from === 'vertex'], ['fpick', 'Face', 'p', 'face', p => p.from === 'face'],
      ['#', 'Direction 1', null, () => true], ['end', 'End condition', 'i', ENDS], ['h', 'Depth', 'e', null, isEnd('end', 'blind', 'mid')], ['flat', 'Keep the letters flat', 'c', null, (p, f) => !!p.on?.round && f?.sk?.shape === 'text' && isEnd('end', 'blind')(p)], ['to', 'Face', 'p', 'face', isEnd('end', 'to', 'offset')], ['vtx', 'Corner', 'p', 'vertex', isEnd('end', 'vertex')], ['toff', 'Offset distance', 'e', null, isEnd('end', 'offset')], ['trev', 'Reverse offset', 'c', null, isEnd('end', 'offset')],
      ['flip', 'Reverse direction', 'c', null, p => !isEnd('end', 'mid', 'both')(p)], ['draft', 'Draft °', 'e', null, p => !isEnd('end', 'both')(p), 'Blank = straight sides'], ['dout', 'Draft outward', 'c', null, p => full(p.draft)],
      ['#', 'Direction 2', p => !isEnd('end', 'mid', 'both')(p), p => p.d2], ['d2', 'Also go the other way', 'c', null, p => !isEnd('end', 'mid', 'both')(p)], ...[['end2', 'End condition', 'i', holeEnds, () => true], ['h2', 'Depth', 'e', null, isEnd('end2', 'blind')], ['to2', 'Face', 'p', 'face', isEnd('end2', 'to', 'offset')], ['vtx2', 'Corner', 'p', 'vertex', isEnd('end2', 'vertex')], ['toff2', 'Offset distance', 'e', null, isEnd('end2', 'offset')], ['trev2', 'Reverse offset', 'c', null, isEnd('end2', 'offset')], ['draft2', 'Draft °', 'e', null, () => true, 'Blank = straight sides'], ['dout2', 'Draft outward', 'c', null, p => full(p.draft2)]].map(([k, l, t, o, w, h]) => [k, l, t, o, p => p.d2 && !isEnd('end', 'mid', 'both')(p) && w(p), h]),
      ['#', 'Thin feature', null, p => full(p.thin)], ['thin', 'Wall', 'e', null, null, 'Blank = solid. Walls follow the outline'], ['thinSide', 'Wall goes', 's', [['in', 'Inside'], ['out', 'Outside'], ['mid', 'Both sides']], p => full(p.thin)],
      ['#', 'Scale, twist and shape', isEnd('end', 'blind'), p => full(p.taper) || full(p.prof) || (full(p.twist) && +p.twist)], ['taper', 'Top size %', 'e', null, isEnd('end', 'blind'), 'Blank = 100'], ['twist', 'Twist °', 'e', null, isEnd('end', 'blind')], ['prof', 'Sizes on the way up', 't', null, isEnd('end', 'blind'), 'height %, size %; … Such as 40, 130; 80, 85 for a vase. Blank = straight'], ['hw', 'Hollow wall', 'e', null, p => isEnd('end', 'blind')(p) && (full(p.prof) || full(p.taper) || full(p.twist) && +p.twist !== 0), 'Blank = solid. Open at the top. Measured where the outline is widest'], ['hf', 'Floor', 'e', null, p => isEnd('end', 'blind')(p) && full(p.hw), 'Blank = as thick as the wall']] },
  revolve: { label: 'Revolve', g: 'Sketch', solid: true, sketch: true, revolve: true, def: { angle: '360', about: 'y' },
    defSk: { shape: 'sketch', w: '10', h: '20', d: '10', n: '6', fillet: '0', cutouts: '', ents: [{ t: 'poly', pts: [[0, 0, 0], [12, 0, 0], [12, 4, 0], [6, 8, 0], [6, 20, 0], [0, 20, 0]] }] },
    fields: [['#', 'Axis', null, () => true], ['about', 'Turn about', 's', [['y', 'The upright axis of the sketch'], ['cl', 'The centre line in the sketch'], ['x', 'The level axis of the sketch'], ['pick', 'An edge or round face I pick']], null, null, 'axes'], ['axp', 'Axis', 'p', 'dir', p => p.about === 'pick'], ['#', 'Direction 1', null, () => true], ['angle', 'Angle °'], ['mid', 'Mid plane', 'c'], ['flip', 'Reverse direction', 'c', null, p => !p.mid], ['#', 'Direction 2', p => !p.mid, p => full(p.angle2)], ['angle2', 'Angle °', 'e', null, p => !p.mid, 'Blank = one direction'], ['#', 'Thin feature', null, p => full(p.thin)], ['thin', 'Wall', 'e', null, null, 'Blank = solid. Walls follow the outline'], ['thinSide', 'Wall goes', 's', [['in', 'Inside'], ['out', 'Outside'], ['mid', 'Both sides']], p => full(p.thin)]] },
  layout: { label: 'Sketch', g: 'Sketch', sketch: true, place: 'full', def: {}, defSk: { shape: 'sketch', ents: [] }, fields: [], note: 'A sketch by itself. It makes nothing, but other steps can use it: choose “The sketch of another step” as their shape, and pick which areas each one takes.' },
  plane: { label: 'Plane', g: 'Sketch', def: { how: 'off', base: 'XY', off: '20', ax: '0', ay: '0' }, fields: [['how', 'Made from', 's', [['off', 'A plane or face, moved and tilted'], ['mid', 'Half way between two faces'], ['axis', 'Through the axis of a round face'], ['three', 'Through three corners'], ['edge', 'Through an edge, at an angle to a face'], ['square', 'Square to an edge'], ['tan', 'Touching a round face']]], ['fa', 'First face', 'p', 'face', p => p.how === 'mid'], ['fb', 'Second face', 'p', 'face', p => p.how === 'mid'], ['axp', 'Round face', 'p', 'round', p => ['axis', 'tan'].includes(p.how)], ['c1', 'First corner', 'p', 'vertex', p => p.how === 'three'], ['c2', 'Second corner', 'p', 'vertex', p => p.how === 'three'], ['c3', 'Third corner', 'p', 'vertex', p => p.how === 'three'], ['ed', 'Edge', 'p', 'edge', p => ['edge', 'square'].includes(p.how)], ['fa', 'Flat face beside it', 'p', 'face', p => p.how === 'edge'], ['c1', 'At this corner', 'p', 'vertex', p => p.how === 'square'], ['pang', 'Angle °', 'e', null, p => ['axis', 'edge', 'tan'].includes(p.how)], ['base', 'Start from', 's', [['XY', 'Top'], ['XZ', 'Front'], ['YZ', 'Right']], p => !p.on && (p.how || 'off') === 'off'], ['off', 'Offset', 'e', null, p => (p.how || 'off') === 'off'], ['moff', 'Moved by', 'e', null, p => (p.how || 'off') !== 'off', 'Blank = not moved'], ['ax', 'Tilt about X °', 'e', null, p => (p.how || 'off') === 'off'], ['ay', 'Tilt about Y °', 'e', null, p => (p.how || 'off') === 'off']], place: 'face', note: 'A flat working plane to sketch on, extrude from or mirror about. Offset first, then tilt.' },
  axis: { label: 'Axis', g: 'Sketch', def: { how: 'round' }, fields: [['how', 'Made from', 's', [['round', 'A round face or edge'], ['edge', 'A straight edge'], ['two', 'Two corners'], ['faces', 'Where two flat faces meet'], ['norm', 'Square to a face, through a corner'], ['typed', 'A point and a direction']]], ['axp', 'Round face', 'p', 'round', p => (p.how || 'round') === 'round'], ['ed', 'Edge', 'p', 'edge', p => p.how === 'edge'], ['c1', 'First corner', 'p', 'vertex', p => p.how === 'two'], ['c2', 'Second corner', 'p', 'vertex', p => p.how === 'two'], ['fa', 'First face', 'p', 'face', p => p.how === 'faces'], ['fb', 'Second face', 'p', 'face', p => p.how === 'faces'], ['fa', 'Flat face', 'p', 'face', p => p.how === 'norm'], ['c1', 'Through this corner', 'p', 'vertex', p => p.how === 'norm'], ['ad', 'Along', 's', [['Z', 'Z'], ['X', 'X'], ['Y', 'Y']], p => p.how === 'typed'], ['x1', 'X', 'e', null, p => p.how === 'typed'], ['y1', 'Y', 'e', null, p => p.how === 'typed'], ['z1', 'Z', 'e', null, p => p.how === 'typed'], ['flip', 'Turn it round', 'c']], note: 'A line to turn patterns about. It follows the faces it was made from. The eye in the list shows it or hides it.' },
  csys: { label: 'Coordinate system', g: 'Sketch', def: {}, place: 'full', fields: [['c1', 'Origin at a corner', 'p', 'vertex'], ['axp', 'or at the middle of', 'p', 'round'], ['ed', 'X along an edge', 'p', 'edge'], ['flip', 'X the other way', 'c', null, p => !!p.ed]], note: 'An origin and directions of your own, such as the datums a part is measured from. Sit it on a face and Z points out of that face. Mass properties and Export can use it, and you can sketch on it.' },
  sweep: { label: 'Sweep', g: 'Sketch', solid: true, sketch: true, def: { path: 'points', pts: '0,0,0; 0,0,30; 30,0,30', pr: '10', br: '30', ba: '90', cd: '20', pitch: '5', ch: '30', hand: 'right' },
    defSk: { shape: 'circle', w: '6', h: '6', d: '8', n: '6', across: 'flats', fillet: '0', cutouts: '', ents: [{ t: 'circle', c: [0, 0], d: 8 }] },
    fields: [['path', 'Path', 's', [['points', 'Straights with bends'], ['arc', 'Single bend'], ['helix', 'Coil (spring)'], ['edges', 'Along edges of the part'], ['sketch', 'Along a line I draw']]], ['psk', 'The path', 'k', 'line', p => p.path === 'sketch'],
      ['pts', 'Path points', 't', null, p => p.path === 'points', 'x, y, z; x, y, z …'], ['pr', 'Bend radius', 'e', null, p => p.path === 'points', '0 = mitred corners'],
      ['br', 'Bend radius', 'e', null, p => p.path === 'arc'], ['ba', 'Bend angle °', 'e', null, p => p.path === 'arc'],
      ['cd', 'Coil Ø (centre)', 'e', null, p => p.path === 'helix'], ['pitch', 'Pitch', 'e', null, p => p.path === 'helix'], ['ch', 'Height', 'e', null, p => p.path === 'helix'], ['hand', 'Hand', 's', [['right', 'Right-hand'], ['left', 'Left-hand']], p => p.path === 'helix'], ['#', 'Thin feature', null, p => full(p.thin)], ['thin', 'Wall', 'e', null, null, 'Blank = solid. A wall makes a pipe'], ['thinSide', 'Wall goes', 's', [['in', 'Inside'], ['out', 'Outside'], ['mid', 'Both sides']], p => full(p.thin)]],
    note: p => p.path === 'edges' ? 'Tap edges that meet end to end. The profile follows them: a bead, a lip, or as a cut a seal groove.' : p.path === 'sketch' ? 'The profile stands square on the start of the line you draw.' : 'Pushes the profile along a path: pipes, handles, springs, grooves.' },
  frame: { label: 'Welded frame', g: 'Other', solid: true, def: { kind: 'table', fw: '600', fd: '400', fh: '500', pts: '0,0,0; 0,0,300; 400,0,300; 400,0,0', prof: 'square', w: '25', h: '25', t: '2', r: '0', rot: '0' }, place: 'full',
    fields: [['kind', 'Frame', 's', [['rect', 'Rectangle'], ['table', 'Table: top and four legs'], ['box', 'Box: top, bottom and four legs'], ['points', 'Through points']]],
      ['fw', 'Width, outside', 'e', null, p => p.kind !== 'points'], ['fd', 'Depth, outside', 'e', null, p => p.kind !== 'points'], ['fh', 'Height, outside', 'e', null, p => p.kind === 'table' || p.kind === 'box'], ['pts', 'Centre line points', 't', null, p => p.kind === 'points', 'x, y, z; x, y, z …  Start a new run with |'],
      ['prof', 'Section', 's', [['square', 'Square tube'], ['rect', 'Rectangular tube'], ['pipe', 'Round tube'], ['angle', 'Angle'], ['channel', 'Channel'], ['flat', 'Flat or square bar'], ['round', 'Round bar']]],
      ['w', 'Section width or Ø'], ['h', 'Section height', 'e', null, p => ['rect', 'angle', 'channel', 'flat'].includes(p.prof)], ['t', 'Wall thickness', 'e', null, p => !['flat', 'round'].includes(p.prof)], ['r', 'Outside corner radius', 'e', null, p => ['square', 'rect'].includes(p.prof), '0 = sharp'], ['rot', 'Turn the section °'], ['join', 'Square corners', 's', [['', 'Mitred'], ['b1', 'Butt: the first piece runs past'], ['b2', 'Butt: the second piece runs past']]], ['loc', 'The line runs through', 's', [['', 'The middle of the section'], ['lb', 'Corner: left, bottom'], ['mb', 'Side: bottom'], ['rb', 'Corner: right, bottom'], ['lm', 'Side: left'], ['rm', 'Side: right'], ['lt', 'Corner: left, top'], ['mt', 'Side: top'], ['rt', 'Corner: right, top']], p => p.kind === 'points']],
    note: 'Corners are mitred, unless you choose butt joints. An end that lands on the middle of another piece is shaped to fit it. Type the sizes of the tube you can buy: none are built in.' },
  labels: { label: 'Labels around', g: 'Other', solid: true, op: 'cut', def: { list: 'JAN, FEB, MAR, APR, MAY, JUN, JUL, AUG, SEP, OCT, NOV, DEC', kind: 'flats', d: '60', n: '', lay: 'up', th: '6', h: '0.6', a0: '0', dir: 'ccw' }, place: 'full',
    fields: [['list', 'Labels, with commas between', 't', null, null, 'Leave one out with two commas: MON, , WED'], ['kind', 'Around', 's', [['flats', 'A drum with flat sides'], ['round', 'A round drum'], ['dial', 'A dial, on its flat face']]], ['d', 'Drum across flats, Ø, or Ø of the ring of labels'], ['n', 'Number of places', 'e', null, null, 'Blank = one for each label'], ['lay', 'Letters', 's', [['up', 'Upright'], ['side', 'On their side'], ['level', 'All level (dial)']]], ['th', 'Letter height'], ['h', 'Depth'], ['a0', 'First label at °', 'e', null, null, '0 = the X side. On flat sides 0 matches the Regular polygon tool'], ['dir', 'Then going', 's', [['ccw', 'Anticlockwise from above'], ['cw', 'Clockwise from above']]]],
    note: 'One label to each side of a drum, all square to it. The drum turns about Z here: move or turn the labels to match yours. For a clock use a dial, 90° and clockwise.' },
  smooth: { label: 'Smooth body', g: 'Other', solid: true, def: { kind: 'sizes', outs: '0,0,10; 0,24,12; 0,30,22; 0,20,34; 0,0,36 | 60,0,8; 60,34,10; 60,40,26; 60,26,46; 60,0,50 | 140,0,8; 140,34,10; 140,40,28; 140,24,50; 140,0,53 | 200,0,12; 200,26,14; 200,32,26; 200,22,38; 200,0,40', wall: '0', open: 'none', secs: '0, 34, 26; 25, 30, 24; 55, 37, 30; 85, 31, 25; 110, 36, 28', round: 'oval', bot: '0', top: '8' }, place: 'full',
    fields: [['kind', 'Made from', 's', [['sizes', 'Widths and depths'], ['half', 'Half outlines, mirrored'], ['loops', 'Whole outlines']]], ['outs', 'Outlines through points', 't', null, p => p.kind && p.kind !== 'sizes', 'x, y, z; x, y, z …  Next outline after |. A half goes from the middle at y 0 round to the middle again. An s after z makes a sharp line: 0, 30, 20, s'], ['secs', 'Sections, from the bottom up', 't', null, p => (p.kind || 'sizes') === 'sizes', 'height, width, depth; next section …  Two more numbers move one sideways'], ['round', 'Shape of the sections', 's', [['oval', 'Oval'], ['soft', 'Soft rectangle'], ['square', 'Squarer']], p => (p.kind || 'sizes') === 'sizes'], ['bot', 'Rounded first end, height', 'e', null, null, '0 = flat'], ['top', 'Rounded last end, height', 'e', null, null, '0 = flat'], ['wall', 'Wall, for a hollow one', 'e', null, null, '0 = solid'], ['open', 'Open at', 's', [['none', 'Neither end'], ['top', 'Last end'], ['bottom', 'First end'], ['both', 'Both ends']], p => String(p.wall || '0').trim() !== '0']],
    note: 'One solid that flows through every section: grips, knobs, bottles, a mouse, a car body. Start every outline at the same place and go the same way round. For a hollow one use the wall here, not Shell.' },
  surf: { label: 'Curved sheet', g: 'Other', solid: true, def: { rows: '-30,-20,0; 0,-20,8; 30,-20,0 | -30,0,6; 0,0,16; 30,0,6 | -30,20,0; 0,20,8; 30,20,0', t: '2', how: 'smooth' }, place: 'full',
    fields: [['rows', 'Curves through points', 't', null, null, 'x, y, z; x, y, z …  Next curve after |'], ['how', 'Between the curves', 's', [['smooth', 'Smooth'], ['straight', 'Straight']]], ['t', 'Thickness', 'e', null, null, 'Negative puts it on the other side']],
    note: 'A smooth sheet through two or more curves, like a cover or a guard. Give every curve in the same direction.' },
  thicken: { label: 'Thicken face', g: 'Features', def: { t: '2', side: 'out', keep: 'join', picks: [] }, fields: [['t', 'Thickness'], ['side', 'Side', 's', [['out', 'Out of the part'], ['in', 'Into the part']]], ['keep', 'Result', 's', [['join', 'Add or cut'], ['only', 'New sheet only']]]],
    note: 'Gives a flat or curved face a thickness. Choose New sheet only to make a cover that follows the shape exactly.' },
  loft: { label: 'Loft', g: 'Sketch', solid: true, sketch: true, def: { h: '30', s2: 'circle', w2: '20', h2: '20', d2: '20', n2: '6', r2: '0', ox: '0', oy: '0', rot: '0' },
    defSk: { shape: 'rect', w: '30', h: '30', d: '30', n: '6', across: 'flats', fillet: '0', cutouts: '', ents: [{ t: 'poly', pts: [[-15, -15, 0], [15, -15, 0], [15, 15, 0], [-15, 15, 0]] }] },
    fields: [['how', 'Between', 's', LOFTS], ['secs', 'Sections, first to last', 'S', null, p => p.how === 'many'], ['ruled', 'Straight from one to the next', 'c', null, p => p.how === 'many'], ['close', 'Close it into a ring', 'c', null, p => p.how === 'many'], ...[['h', 'Height'], ['s2', 'Top shape', 's', [['rect', 'Rectangle'], ['circle', 'Circle'], ['slot', 'Slot'], ['polygon', 'Regular polygon']]],
      ['w2', 'Top width', 'e', null, p => p.s2 === 'rect' || p.s2 === 'slot'], ['h2', 'Top height', 'e', null, p => p.s2 === 'rect'], ['d2', 'Top size', 'e', null, p => p.s2 !== 'rect'], ['n2', 'Top sides', 'e', null, p => p.s2 === 'polygon'], ['r2', 'Top corner radius', 'e', null, p => p.s2 === 'rect' || p.s2 === 'polygon'],
      ['ox', 'Top shift X'], ['oy', 'Top shift Y'], ['rot', 'Top turn °']].map(q => [q[0], q[1], q[2] || 'e', q[3] || null, p => p.how !== 'many' && (!q[4] || q[4](p)), q[5]])],
    note: p => p.how === 'many' ? 'Each section is a sketch of its own. Draw them on planes at different heights or angles. A sketch with a single point makes a tip.' : 'Blends the bottom profile into the top shape: funnels, adapters, transitions. For a hollow part, cut a second, smaller loft.' },
  insert: { label: 'Insert hole', g: 'Features', solid: true, fixedOp: 'cut', def: { d: '', depth: '', lead: '', z: '0' }, fields: [['d', 'Hole Ø'], ['depth', 'Hole depth'], ['lead', 'Lead-in chamfer', 'e', null, null, 'Blank = none']],
    note: 'Hole for a heat-set threaded insert. Copy the hole Ø and depth from the datasheet of the insert you have: the right size differs between makers, even for the same thread. Starts at the position point and goes down (−Z).' },
  hole: { label: 'Hole', g: 'Features', solid: true, fixedOp: 'cut', def: { std: 'M3', fit: 'none', kind: 'simple', tsize: 'M6', tdep: '', d: '3.4', depth: '', cbd: '6.5', cbh: '', csd: '6.72', sl: '10', z: '0' },
    fields: [['#', 'Hole type', null, () => true], ['kind', 'Type', 'i', HOLES],
      ['#', 'Size', null, () => true], ['std', 'Size', 's', screwOpts, screwed], ['fitc', 'Clearance', 's', [['close', 'Close'], ['normal', 'Normal'], ['loose', 'Loose']], p => screwed(p) && p.std !== 'custom'], ['d', 'Diameter', 'e', null, custom],
      ['fit', 'Printer fit', 's', [['none', 'As drawn'], ['press', 'Press'], ['snug', 'Snug'], ['slide', 'Sliding'], ['loose', 'Loose']], custom, 'Adds your printer’s clearance to each side'],
      ['fam', 'Standard', 's', p => p.kind === 'ttap' ? TAPERED : FAMILIES, p => ['tap', 'ttap'].includes(p.kind)], ['tsize', 'Thread', 's', p => sizesOf(p.fam || famOf(p.tsize) || 'mc').filter(k => p.kind === 'ttap' || drillOf(k)).map(k => [k, threadLabel(k)]), p => ['tap', 'ttap'].includes(p.kind)], ['tcl', 'Class, for the drawing', 's', p => [['', 'Not stated'], ...classesOf(p.fam || famOf(p.tsize) || 'mc').map(c => [c, c])], p => p.kind === 'tap' && classesOf(p.fam || famOf(p.tsize) || 'mc').length > 0], ['dd', 'Drill Ø', 'e', null, p => p.kind === 'tap', p => { const q = drillOf(p.tsize || 'M6'); return q ? `Blank = ${+q.d.toFixed(3)} mm, from the table` : ''; }],
      ['steps', 'Steps, from the face down', 'H', null, p => p.kind === 'stack'],
      ['pstd', 'Standard', 's', [['SAE J1926-1', 'SAE J1926-1 (ORB)'], ['ISO 6149-1', 'ISO 6149-1 (metric)'], ['ISO 1179-1', 'ISO 1179-1 (BSP)']], p => p.kind === 'port'], ['port', 'Size', 's', p => portNames(p.pstd || 'SAE J1926-1').map(k => [k, k]), p => p.kind === 'port'],
      ['cbd', 'Counterbore Ø', 'e', null, p => isCb(p) && custom(p)], ['cbh', 'Counterbore depth', 'e', null, isCb, 'Blank = screw head height'], ['csd', 'Countersink Ø', 'e', null, p => isCs(p) && custom(p)], ['csa', 'Countersink angle °', 'e', null, p => isCs(p) && custom(p), 'Blank = 90'], ['hc', 'Head clearance', 'e', null, p => isCb(p) || isCs(p), 'Extra depth above the head'],
      ['#', 'Sizes of my own', p => screwed(p) && p.std !== 'custom', p => ['od', 'ocd', 'osd', 'osa'].some(k => full(p[k]))], ['od', 'Hole Ø', 'e', null, fromTable, p => blankIs(screwOf(p.std)?.clr[p.fitc || 'normal'])], ['ocd', 'Counterbore Ø', 'e', null, p => fromTable(p) && isCb(p), p => { const v = cbOf(p.std, p.fitc); return v ? `Blank = ${+v.toFixed(3)} mm, a little wider than the head` : 'No head size on file: type it'; }], ['osd', 'Countersink Ø', 'e', null, p => fromTable(p) && isCs(p), p => blankIs(screwOf(p.std)?.csk)], ['osa', 'Countersink angle °', 'e', null, p => fromTable(p) && isCs(p), p => `Blank = ${screwOf(p.std)?.ang ?? 90}°`],
      ['#', 'Slot', p => /slot$/.test(p.kind || ''), () => true],
      ['sl', 'Slot length', 'e', null, p => /slot$/.test(p.kind || ''), 'Centre to centre of the round ends'], ['sa', 'Slot turn °', 'e', null, p => /slot$/.test(p.kind || '')],
      ['#', 'End condition', null, () => true], ['end', 'End', 'i', holeEnds, p => p.kind !== 'port'], ['depth', 'Depth', 'e', null, p => p.kind !== 'port' && (p.end || 'blind') === 'blind', p => p.kind === 'tap' && ['2d', 'typed'].includes(p.tgo) ? 'Blank = goes deeper than the thread by itself' : p.tip && p.dto === 'point' ? 'To the tip of the drill' : 'To the full diameter, not the point'], ['depth', 'Tap drill depth', 'e', null, p => p.kind === 'port', 'Blank = the least the standard allows, which needs a bottoming tap'], ['to', 'Face', 'p', 'face', p => p.kind !== 'port' && isEnd('end', 'to', 'offset')(p)], ['vtx', 'Corner', 'p', 'vertex', p => p.kind !== 'port' && isEnd('end', 'vertex')(p)], ['toff', 'Offset distance', 'e', null, p => p.kind !== 'port' && isEnd('end', 'offset')(p)], ['trev', 'Reverse offset', 'c', null, p => p.kind !== 'port' && isEnd('end', 'offset')(p)],
      ['tgo', 'Thread goes', 's', [['full', 'All the way down'], ['2d', '2 × its Ø deep'], ['typed', 'To a depth I type']], p => p.kind === 'tap'], ['tdep', 'Thread depth', 'e', null, p => p.kind === 'tap' && p.tgo === 'typed'], ['tadd', 'Drill deeper than the thread by', 'e', null, p => p.kind === 'tap' && ['2d', 'typed'].includes(p.tgo) && isEnd('end', 'blind')(p) && !full(p.depth), 'Blank = 3 × the pitch, room for the point of the tap. Check it against yours'], ['tip', 'Drill point', 'c', null, p => p.kind !== 'ttap' && !isEnd('end', 'all', 'next')(p)], ['tipa', 'Point angle °', 'e', null, p => p.tip && !['ttap', 'port', 'stack'].includes(p.kind) && !isEnd('end', 'all', 'next')(p), 'Blank = 118'], ['dto', 'Depth goes to', 's', [['', 'The full diameter'], ['point', 'The tip of the point']], p => p.tip && !['ttap', 'port', 'stack'].includes(p.kind) && !isEnd('end', 'all', 'next')(p)], ['pass', 'Passage beyond', 'e', null, p => p.kind === 'port', 'Blank = none'], ['passd', 'Passage diameter', 'e', null, p => p.kind === 'port', 'Blank = the size the standard gives'], ['sf', 'Spotface', 'c', null, p => p.kind === 'port'], ['sfd', 'Spotface depth', 'e', null, p => p.kind === 'port' && p.sf],
      ['#', 'Options', p => !['ttap', 'port'].includes(p.kind), p => full(p.ns) || full(p.uh) || full(p.fsd)], ['ns', 'Entry chamfer', 'e', null, p => !['ttap', 'port', 'stack'].includes(p.kind), 'Blank = none'], ['uh', 'Countersink under the head, Ø', 'e', null, p => p.kind === 'cbore', 'Makes room for the round under a screw head. Blank = none'], ['fsd', 'Countersink on the far side, Ø', 'e', null, p => !['ttap', 'port'].includes(p.kind) && !/slot$/.test(p.kind || '') && (p.end || 'blind') !== 'blind', 'Blank = none'], ['fsa', 'Its angle °', 'e', null, p => full(p.fsd), 'Blank = 90'],
      ['#', 'Positions', null, p => full(p.more) || !!p.psk], ['psk', 'Points drawn in a sketch', 'k', 'dots'], ['more', 'More holes at', 't', null, null, 'x, y; x, y … on the same face']],
    note: 'Drills down from the position point. Threads and ports come from checked tables; the 3D model shows the drilled hole and the drawing calls out the thread. Counterbores are 1 mm wider than the head.' },
  thread: { label: 'Thread', g: 'Features', solid: true, threadOps: true, def: { size: 'M8', form: 'v', d: '8', pitch: '', len: '12', hand: 'right', clr: '0.15' },
    fields: [['tf', 'Shaft or hole', 'p', 'round'], ['fam', 'Standard', 's', threadFams], ['size', 'Size', 's', p => [...sizesOf(p.fam || famOf(p.size) || 'mc').map(k => [k, threadLabel(k)]), ...(threadOf(p.size)?.own ? [[p.size, threadLabel(p.size)]] : [])], p => p.size !== 'custom'], ['form', 'Shape', 's', [['v', '60° V'], ['trap', 'Trapezoidal 45°, for printed screws']], p => p.size === 'custom'], ['d', 'Major Ø', 'e', null, p => p.size === 'custom'], ['pitch', 'Pitch', 'e', null, null, 'Blank = the standard pitch. In inch parts: 1/20 for 20 TPI'],
      ['len', 'Length', 'e', null, null, p => p.tf ? 'Blank = the whole length' : ''], ['tflip', 'Start from the other end', 'c', null, p => !!p.tf], ['hand', 'Hand', 's', [['right', 'Right-hand'], ['left', 'Left-hand']]], ['clr', 'Radial clearance', 'e', null, (p, f) => p.tf ? !!p.tin : f.op === 'cut', 'Internal threads only']],
    note: 'Real helical thread on the basic profile of its standard. Good for printing and clearance checks, not for gauging. Tap a shaft or a hole and it is threaded from the end you tapped nearest. With nothing picked it makes a threaded rod of its own, from the position point up (+Z). Below about M5 printed threads are weak; print large threads with 0.12–0.16 mm layers.' },
  rib: { label: 'Rib', g: 'Features', def: { t: '3', x1: '-10', y1: '0', x2: '10', y2: '0', walls: false, z: '10' }, place: 'full', fields: [['how', 'Line', 's', [['pts', 'From typed ends'], ['sk', 'Drawn in a sketch']]], ['psk', 'The lines', 'k', 'line', p => p.how === 'sk'], ['t', 'Thickness'], ['tside', 'Thickness goes', 's', [['mid', 'Both sides'], ['in', 'To its right'], ['out', 'To its left']], p => p.how === 'sk'], ['grow', 'Grows', 's', [['down', 'Square to the sketch'], ['along', 'Along the sketch, towards the part']], p => p.how === 'sk'], ['flip', 'Other way', 'c', null, p => p.how === 'sk'], ...['x1|Start X', 'y1|Start Y', 'x2|End X', 'y2|End Y'].map(q => [...q.split('|'), 'e', null, p => p.how !== 'sk']), ['walls', 'Extend to walls', 'c']],
    note: p => p.how === 'sk' ? 'Draw one line or a grid of them. Each becomes a web that grows until it meets the part.' : 'A thin web that starts at its position height and runs down until it meets the part. Set the position Z to the height of its top edge.' },
  draft: { label: 'Draft', g: 'Features', def: { a: '3', open: 'sides', neutral: 'bottom', picks: [] }, fields: [['a', 'Angle °'], ['open', 'Faces', 's', [['sides', 'All flat upright sides'], ['pick', 'Picked on the model']]], ['neutral', 'Size stays the same at', 's', [['bottom', 'Bottom'], ['top', 'Top'], ['mid', 'Half way up'], ['lev', 'A height I type'], ['pick', 'A flat face I pick']]], ['np', 'That face', 'p', 'face', p => p.neutral === 'pick'], ['nz', 'Height (Z)', 'e', null, p => p.neutral === 'lev'], ['two', 'Lean in both ways from there', 'c', null, p => ['mid', 'lev'].includes(p.neutral), 'For a mould that opens in the middle'], ['a2', 'Angle on the lower side °', 'e', null, p => p.two && ['mid', 'lev'].includes(p.neutral), 'Blank = the same']], note: p => p.neutral === 'pick' ? 'The sides lean in, going away from that face. A negative angle leans them outward.' : 'Tilts upright sides so a moulded or cast part releases. A negative angle leans them outward. Add draft before fillets.' },
  fillet: { label: 'Fillet', g: 'Features', def: { r: '2', r2: '', rule: 'pick', curved: true, skip: false, picks: [] },
    fields: [['r', 'Radius'], ['r2', 'End radius', 'e', null, null, 'Blank = same all along'], ['rule', 'Edges', 's', [['pick', 'Picked on the model'], ['top', 'All top edges'], ['bottom', 'All bottom edges'], ['vertical', 'All vertical edges'], ['outside', 'All outside edges'], ['inside', 'All inside edges'], ['all', 'All edges']]], ['curved', 'Include curved edges', 'c', null, p => (p.rule || 'pick') !== 'pick' && p.rule !== 'vertical'], ['skip', 'Leave out the edges that do not fit', 'c']],
    note: 'Rounds straight and curved edges, including hole rims. Tap near an edge in the 3D view to add it; tap it again to remove it. Edges that run smoothly into the picked one are rounded with it.' },
  chamfer: { label: 'Chamfer', g: 'Features', def: { kind: 'eq', r: '1', r3: '2', ca: '45', flip: false, rule: 'pick', curved: true, skip: false, picks: [] },
    fields: [['kind', 'Sized by', 's', [['eq', 'One size, both sides the same'], ['two', 'Two sizes'], ['ang', 'Size and angle']]], ['r', 'Size'], ['r3', 'Second size', 'e', null, p => p.kind === 'two'], ['ca', 'Angle °', 'e', null, p => p.kind === 'ang'], ['flip', 'Measure the first size on the other face', 'c', null, p => ['two', 'ang'].includes(p.kind)], ['rule', 'Edges', 's', [['pick', 'Picked on the model'], ['top', 'All top edges'], ['bottom', 'All bottom edges'], ['vertical', 'All vertical edges'], ['outside', 'All outside edges'], ['inside', 'All inside edges'], ['all', 'All edges']]], ['curved', 'Include curved edges', 'c', null, p => (p.rule || 'pick') !== 'pick' && p.rule !== 'vertical'], ['skip', 'Leave out the edges that do not fit', 'c']],
    note: 'Cuts a slope along straight and curved edges, including hole rims. A bottom-edge chamfer of about 0.4 mm also hides elephant foot.' },
  flange: { label: 'Edge flange', g: 'Features', def: { h: '20', ang: '90', r: '1', meas: 'outer', s0: '0', s1: '0', flip: false, rule: 'pick', picks: [] },
    fields: [['h', 'Length'], ['meas', 'Measured', 's', [['outer', 'From the outside corner'], ['inner', 'From the inside corner'], ['flat', 'Straight part only']], null, p => p.meas === 'flat' ? '' : `Over 90° it counts from the ${p.meas === 'inner' ? 'inside' : 'outermost point'} of the bend${p.meas === 'inner' ? '' : ', as a caliper reads it'}.`], ['ang', 'Angle °'], ['r', 'Inside bend radius'], ['pos', 'The flange stands', 's', [['', 'Outside the sheet: bend added to the edge'], ['in', 'Inside: its outer face flush with the edge'], ['out', 'Outside: its inner face flush with the edge']]], ['flip', 'Bend the other way', 'c'], ['s0', 'Left free at the start'], ['s1', 'Left free at the end'], ['rel', 'Slot beside the bend', 's', [['', 'None'], ['rect', 'Square end'], ['round', 'Round end']], p => FREE(p.s0) || FREE(p.s1), 'Keeps the sheet from tearing where the bend stops short of the edge.'], ['rw', 'Slot width', 'e', null, p => p.rel && (FREE(p.s0) || FREE(p.s1)), 'Empty: as wide as the sheet is thick.'], ['rd', 'Slot depth past the bend', 'e', null, p => p.rel && (FREE(p.s0) || FREE(p.s1)), 'Empty: as deep as the sheet is thick.']],
    note: 'Bends a strip up from a straight edge of a sheet, with the sheet’s own thickness. Start with a flat plate, tap its edges, then use Flat pattern to get the shape to cut.' },
  shell: { label: 'Shell', g: 'Features', def: { t: '2', open: 'top', side: 'in' },
    fields: [['t', 'Wall'], ['side', 'Wall goes', 's', [['in', 'Inside: the outside stays as it is'], ['out', 'Outside: the shape becomes the empty inside']]], ['open', 'Open face', 's', [['none', 'Closed (hollow)'], ['top', 'Top'], ['bottom', 'Bottom'], ['pick', 'Picked on the model']]], ['thick', 'Walls of another thickness', 'L', 't']],
    note: 'Hollows the whole solid built so far. Put Shell before holes and small details.' },
  coat: { label: 'Coating', g: 'Features', def: { t: '0.01', open: 'all', nm: '', picks: [] }, fields: [['t', 'Thickness on each face'], ['open', 'Where', 's', [['all', 'All over'], ['pick', 'Only on the faces I pick'], ['not', 'Everywhere but the faces I pick']]], ['nm', 'What it is', 't', null, null, 'Such as zinc plate, anodise or paint. For your own notes']],
    note: 'Adds the plating or paint to the solid, so every size can be read after coating: a shaft grows by twice the thickness, a hole shrinks by as much. Put it last. Switch the step off, or give it its own configuration, to see the sizes before coating. 0.008 mm is 8 µm.' },
  moveface: { label: 'Move face', g: 'Features', def: { d: '1', how: 'auto', picks: [] }, fields: [['how', 'What moves', 's', [['auto', 'The faces I tap'], ['offset', 'The faces I tap, neighbours stay in line'], ['stretch', 'The faces I tap, corners and rounds stretch along'], ['shift', 'A hole, pocket or boss']]], ['d', 'Move out of the part by', 'e', null, p => p.how !== 'shift', 'Negative moves into the part. On a hole, out of the part makes the hole smaller'], ['dx', 'Move X', 'e', null, p => p.how === 'shift'], ['dy', 'Move Y', 'e', null, p => p.how === 'shift'], ['dz', 'Move Z', 'e', null, p => p.how === 'shift'], ['ta', 'Turn °', 'e', null, p => p.how === 'shift'], ['tax', 'Turn about', 's', [['Z', 'Its middle, Z'], ['X', 'Its middle, X'], ['Y', 'Its middle, Y']], p => p.how === 'shift' && !!String(p.ta ?? '').trim()], ['keep', 'Keep the first one too', 'c', null, p => p.how === 'shift']],
    note: 'Changes a finished shape directly, such as an imported STEP part: tap flat or round faces and say how far they move.' },
  delface: { label: 'Delete face', g: 'Features', def: { picks: [] }, fields: [], note: 'Takes away holes, bosses or rounds from a finished shape: tap all the faces of one, and the faces around it close the gap.' },
  fround: { label: 'Full round', g: 'Features', def: { picks: [] }, fields: [], note: 'Tap the flat end of a wall, a rib or a tab. It becomes half round and touches both sides, and it stays right when the thickness changes.' },
  round: { label: 'Round edges', g: 'Features', def: { r: '1' }, fields: [['r', 'Radius']],
    note: 'Rounds every outside edge of the solid built so far. Inside corners stay sharp.' },
  planecut: { label: 'Plane cut', g: 'Features', def: { axis: 'Z', off: '5', keep: 'below' },
    fields: [['axis', 'Plane normal', 's', [['X', 'X'], ['Y', 'Y'], ['Z', 'Z']]], ['off', 'Offset'], ['keep', 'Keep', 's', [['below', 'Below / behind'], ['above', 'Above / in front'], ['both', 'Both, as separate bodies']]]],
    note: 'Cuts the solid with a flat plane — handy for splitting tall parts or test-printing a section.' },
  lpattern: { label: 'Linear pattern', g: 'Patterns', def: { ref: '', n: '3', dx: '10', dy: '0', dz: '0', n2: '1', ex: '0', ey: '10' },
    fields: [['ref', 'Feature to repeat', 'r'], ['refs', 'Together with', 'R'], ['dir', 'Direction', 's', [['xyz', 'Along X, Y and Z'], ['pick', 'Along an edge or a face I pick']]], ['dp', 'Direction', 'p', 'dir', p => p.dir === 'pick'], ['dv', 'Other way', 'c', null, p => p.dir === 'pick' && !!p.dp], ['by', 'Given by', 's', [['n', 'How many, and the spacing'], ['fit', 'How many, evenly over a length'], ['step', 'The spacing, as many as fit a length']], p => p.dir === 'pick'], ['n', 'How many', 'e', null, p => p.dir === 'pick' && p.by !== 'step'], ['sp', 'Spacing', 'e', null, p => p.dir === 'pick' && p.by !== 'fit'], ['len', 'Length', 'e', null, p => p.dir === 'pick' && ['fit', 'step'].includes(p.by) && !p.upto], ['upto', 'Or up to a face', 'p', 'face', p => p.dir === 'pick' && ['fit', 'step'].includes(p.by)], ['less', 'Stop short by', 'e', null, p => p.dir === 'pick' && ['fit', 'step'].includes(p.by) && !!p.upto, 'Blank = right up to it, by the middle of the copy'], ['dp2', 'Second direction', 'p', 'dir', p => p.dir === 'pick'], ['dv2', 'Other way', 'c', null, p => p.dir === 'pick' && !!p.dp2], ['by2', 'Given by', 's', [['n', 'How many, and the spacing'], ['fit', 'How many, evenly over a length'], ['step', 'The spacing, as many as fit a length']], p => p.dir === 'pick' && !!p.dp2], ['n2', 'How many', 'e', null, p => p.dir === 'pick' && !!p.dp2 && p.by2 !== 'step'], ['sp2', 'Spacing', 'e', null, p => p.dir === 'pick' && !!p.dp2 && p.by2 !== 'fit'], ['len2', 'Length', 'e', null, p => p.dir === 'pick' && !!p.dp2 && ['fit', 'step'].includes(p.by2) && !p.upto2], ['upto2', 'Or up to a face', 'p', 'face', p => p.dir === 'pick' && !!p.dp2 && ['fit', 'step'].includes(p.by2)], ['less2', 'Stop short by', 'e', null, p => p.dir === 'pick' && ['fit', 'step'].includes(p.by2) && !!p.upto2, 'Blank = right up to it, by the middle of the copy'], ['n', 'Count (dir. 1)', 'e', null, p => p.dir !== 'pick'], ['dx', 'Spacing X', 'e', null, p => p.dir !== 'pick'], ['dy', 'Spacing Y', 'e', null, p => p.dir !== 'pick'], ['dz', 'Spacing Z', 'e', null, p => p.dir !== 'pick'], ['n2', 'Count (dir. 2)', 'e', null, p => p.dir !== 'pick'], ['ex', 'Dir. 2 spacing X', 'e', null, p => p.dir !== 'pick'], ['ey', 'Dir. 2 spacing Y', 'e', null, p => p.dir !== 'pick'], ['#', 'More ways', null, p => p.sym || p.sym2 || p.seed], ['sym', 'First direction both ways', 'c', null, null, 'The same number again on the other side'], ['sym2', 'Second direction both ways', 'c', null, p => two2(p)], ['seed', 'Second direction repeats only the original', 'c', null, p => two2(p), 'An L of copies in place of a full grid'], ['skip', 'Skip copies', 't', null, null, 'Tap a dot on the model to leave that copy out. The original is 1']] },
  tpattern: { label: 'Pattern by points', g: 'Patterns', def: { ref: '', by: 'list', pts: '10, 0; 20, 5', n: '5' },
    fields: [['ref', 'Feature to repeat', 'r'], ['refs', 'Together with', 'R'], ['by', 'Copies go', 's', [['list', 'Where a list says'], ['sketch', 'To points I draw'], ['edge', 'Along an edge']]], ['pts', 'List', 't', null, p => p.by === 'list', 'x, y; x, y … A third number turns the copy, a fourth lifts it. Rows from a spreadsheet can be pasted'], ['rel', 'Counted from', 's', [['self', 'The original'], ['part', 'The middle of the part axes']], p => p.by === 'list'], ['psk', 'Points', 'k', 'dots', p => p.by === 'sketch'], ['n', 'How many', 'e', null, p => p.by === 'edge'], ['sp', 'Spacing', 'e', null, p => p.by === 'edge', 'Blank = evenly along the whole edge'], ['turn', 'Turn with the edge', 'c', null, p => p.by === 'edge'], ['skip', 'Skip copies', 't', null, null, 'Tap a dot on the model to leave that copy out. The original is 1']],
    note: p => p.by === 'edge' ? 'Tap one edge, or several that run on from each other.' : p.by === 'sketch' ? 'Each point drawn gets a copy, with its middle on the point.' : '' },
  cpattern: { label: 'Circular pattern', g: 'Patterns', def: { ref: '', n: '6', angle: '360', axis: 'Z', cx: '0', cy: '0' },
    fields: [['ref', 'Feature to repeat', 'r'], ['refs', 'Together with', 'R'], ['n', 'Count', 'e', null, null, p => p.sym ? 'With the original, each way' : 'With the original'], ['by', 'Given by', 's', [['tot', 'Evenly over an angle'], ['step', 'The angle between two']]], ['angle', 'Total angle °', 'e', null, p => p.by !== 'step', 'Blank = all the way round. Negative goes clockwise'], ['sa', 'Angle between two °', 'e', null, p => p.by === 'step', 'Negative goes clockwise'], ['sym', 'Both ways from the original', 'c'], ['axis', 'Around', 's', [['Z', 'Z axis'], ['X', 'X axis'], ['Y', 'Y axis'], ['pick', 'A round face or an edge I pick']], null, null, 'axes'], ['axp', 'Axis', 'p', 'dir', p => p.axis === 'pick'], ['cx', 'Axis position 1', 'e', null, p => p.axis !== 'pick'], ['cy', 'Axis position 2', 'e', null, p => p.axis !== 'pick'], ['skip', 'Skip copies', 't', null, null, 'Tap a dot on the model to leave that copy out. The original is 1']], note: p => p.axis === 'pick' ? '' : 'Axis position is X, Y for the Z axis; Y, Z for the X axis; X, Z for the Y axis.' },
  fpattern: { label: 'Fill a face', g: 'Patterns', def: { ref: '', seed: '', sd: '5', sp: '8', lay: 'hex', edge: '2', picks: [] },
    fields: [['seed', 'Fill it with', 's', [['', 'A step I made'], ['circle', 'Round holes'], ['hex', 'Six-sided holes'], ['square', 'Square holes'], ['slot', 'Slots']]], ['ref', 'Feature to repeat', 'r', null, p => !p.seed], ['refs', 'Together with', 'R', null, p => !p.seed], ['sd', 'Hole size', 'e', null, p => !!p.seed, 'Ø, across the flats, or the width of a slot'], ['sl2', 'Straight length of a slot', 'e', null, p => p.seed === 'slot'], ['sdep', 'Depth', 'e', null, p => !!p.seed, 'Blank = right through'], ['sturn', 'Turn the rows °', 'e', null, p => !!p.seed, 'Blank = not turned'], ['sp', 'Centre to centre'], ['lay', 'Laid out', 's', [['hex', 'Offset rows (closest)'], ['grid', 'Straight rows'], ['ring', 'Rings']]], ['edge', 'Clear of the edges'], ['skip', 'Skip copies', 't', null, null, 'Tap a dot on the model to leave that copy out. The original is 1']], note: p => p.seed ? 'Tap the flat face. As many as fit are cut into it: vents, grilles, sieves, lighter plates.' : 'Repeats a hole, or anything else, over a flat face for as far as it fits. Make one near the middle first, or choose a ready shape above.' },
  mirror: { label: 'Mirror', g: 'Patterns', def: { ref: 'body', plane: 'YZ', off: '0' },
    fields: [['ref', 'Mirror', 'r', 'body'], ['refs', 'Together with', 'R', null, p => p.ref && p.ref !== 'body'], ['plane', 'Mirror plane', 's', [['YZ', 'Right Plane (left to right)'], ['XZ', 'Front Plane (front to back)'], ['XY', 'Top Plane (top to bottom)'], ['pick', 'A flat face I pick']], null, null, 'planes'], ['mp', 'That face', 'p', 'face', p => p.plane === 'pick'], ['off', 'Plane offset'],
      ['#', 'Second mirror', null, p => !!p.plane2], ['plane2', 'Mirror again about', 's', [['', 'No second plane'], ['XZ', 'Front Plane (front to back)'], ['YZ', 'Right Plane (left to right)'], ['XY', 'Top Plane (top to bottom)'], ['pick', 'A flat face I pick']], null, 'Puts a thing in all four corners in one step', 'planes'], ['mp2', 'That face', 'p', 'face', p => p.plane2 === 'pick'], ['off2', 'Plane offset', 'e', null, p => !!p.plane2, 'Blank = none'], ['seed', 'The second mirror takes only the original', 'c', null, p => !!p.plane2]] },
  scale: { label: 'Scale', g: 'Other', def: { sx: '100', sy: '', sz: '' }, fields: [['sx', 'Scale X %'], ['sy', 'Scale Y %', 'e', null, null, 'Blank = same as X'], ['sz', 'Scale Z %', 'e', null, null, 'Blank = same as X']],
    note: 'Scales the whole solid — use it for shrink compensation.' },
  lib: { label: 'Library piece', g: 'Features', solid: true, noAdd: true, fixedOp: true, def: {}, fields: [], note: 'A piece from the library, with its own sizes. It adds and cuts what it was saved with. Leave a size empty to use the one it came with.' },
  combine: { label: 'Combine bodies', g: 'Other', def: { how: 'add', main: '', keep: false }, fields: [['how', 'Do', 's', [['add', 'Join them into one'], ['cut', 'Cut the others out'], ['common', 'Keep what they share']]], ['main', 'Main body', 'B1'], ['who', 'The others', 'B'], ['gap', 'Gap all round', 'e', null, p => p.how === 'cut', 'Blank = an exact fit. A gap makes room for a lid or an insert'], ['keep', 'Keep the others too', 'c']], note: 'Works on the separate bodies of this part. With none ticked it takes all the others.' },
  bodies: { label: 'Delete or keep bodies', g: 'Other', def: { how: 'del' }, fields: [['how', 'Do', 's', [['del', 'Take these away'], ['keep', 'Keep only these']]], ['who', 'Bodies', 'B']] },
  movebody: { label: 'Move or copy a body', g: 'Other', def: { dx: '0', dy: '0', dz: '10', about: 'mid' }, fields: [['who', 'Bodies', 'B'], ['#', 'Move', null, () => true], ['dx', 'X'], ['dy', 'Y'], ['dz', 'Z'], ['#', 'Turn', null, p => full(p.ax) || full(p.ay) || full(p.az)], ['ax', 'About X °'], ['ay', 'About Y °'], ['az', 'About Z °'], ['about', 'Turn about', 's', [['mid', 'Its own middle'], ['org', 'The origin']]], ['#', 'Copies', null, p => full(p.n)], ['n', 'How many copies', 'e', null, null, 'Blank = move it, no copy']] },
  part: { label: 'Part', g: 'Features', solid: true, def: { src: '', mir: '' }, fields: [['src', 'Part', 'P'], ['onlyB', 'Only these bodies of it', 'BP'], ['mir', 'Mirrored', 's', [['', 'As it is'], ['YZ', 'Left to right (opposite hand)'], ['XZ', 'Front to back'], ['XY', 'Top to bottom']]], ['gap', 'Gap all round', 'e', null, (p, f) => f?.op === 'cut', 'Blank = an exact fit. A gap makes a cradle or a nest the part drops into']], note: 'The solid of another part, as a step in this one. It follows when that part changes. Use it for opposite-hand parts, or to cut several parts out of one shape.' },
  step: { label: 'Imported solid', g: 'Other', solid: true, noAdd: true, def: {}, fields: [], note: 'Exact solid from a STEP file. You can cut, round and add to it, but its original sketches are not in the file.' },
  stl: { label: 'Imported mesh', g: 'Other', solid: true, noAdd: true, def: { s: '100' }, fields: [['s', 'Scale %']] }
};
// the pieces to saw for a welded frame: how many, what, how long and how each end is cut
const SECT = { square: 'Square tube', rect: 'Rect. tube', pipe: 'Round tube', angle: 'Angle', channel: 'Channel', flat: 'Bar', round: 'Round bar' };
export function cutRows(c, fmt) {
  const what = `${SECT[c.prof]} ${c.prof === 'pipe' ? `Ø${fmt(c.w)} × ${fmt(c.t)}` : c.prof === 'round' ? `Ø${fmt(c.w)}` : `${fmt(c.w)} × ${fmt(c.h)}${c.t ? ` × ${fmt(c.t)}` : ''}`}`, end = e => e === 0 ? 'square' : e === 'shaped' ? 'shaped' : `${e}°`;
  return c.L.map(q => [String(q.n), what, fmt(q.len), q.ends[0] === q.ends[1] ? `${end(q.ends[0])} both` : `${end(q.ends[0])} / ${end(q.ends[1])}`]);
}
export const GROUPS = ['Sketch', 'Primitives', 'Features', 'Patterns', 'Other'];

export const ICONS = {
  box: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8',
  cylinder: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3v12c0 1.7-3.1 3-7 3s-7-1.3-7-3z M5 6c0 1.7 3.1 3 7 3s7-1.3 7-3',
  sphere: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M3 12c0 2 4 3.5 9 3.5s9-1.5 9-3.5',
  tube: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3v12c0 1.7-3.1 3-7 3s-7-1.3-7-3z M9 6c0-.8 1.3-1.3 3-1.3s3 .5 3 1.3-1.3 1.3-3 1.3-3-.5-3-1.3',
  extrude: 'M4 15h10l6-4H10z M4 15V7l6-4h10v8 M14 15V7 M14 7l6-4 M4 7h10',
  revolve: 'M12 3v18 M8 5c-3 1-4 4-4 7s1 6 4 7 M16 5c3 1 4 4 4 7s-1 6-4 7 M17 3l-1 2 2 1',
  axis: 'M5 21L19 3 M4 16l3 6 M17 2l3 6 M10.5 14.5l.01 0', csys: 'M8 16V4 M8 4l-2 3 M8 4l2 3 M8 16h12 M20 16l-3-2 M20 16l-3 2 M8 16l-5 5 M3 21l.6-3.2 M3 21l3.2-.6',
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
  round: 'M4 20V10a6 6 0 0 1 6-6h10', fround: 'M6 21V11a6 6 0 0 1 12 0v10 M3 21h18',
  fillet: 'M4 20V12a8 8 0 0 1 8-8h8 M4 20h16',
  chamfer: 'M4 20V10l6-6h10 M4 20h16',
  planecut: 'M3 14l18-4 M6 18l4-8h8l-4 8z', fpattern: 'M3 4h18v16H3z M7.5 8.6h.01 M12 8.6h.01 M16.5 8.6h.01 M9.8 12h.01 M14.2 12h.01 M7.5 15.4h.01 M12 15.4h.01 M16.5 15.4h.01', flange: 'M3 18h11a4 4 0 004-4V4 M3 14h9a2 2 0 002-2V4 M14 4h4 M3 14v4', flatV: 'M4 6h16v12H4z M9 6v12 M15 6v12',
  lpattern: 'M3 9h4v4H3z M10 9h4v4h-4z M17 9h4v4h-4z',
  cpattern: 'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2.1 2.1 M16.3 16.3l2.1 2.1 M5.6 18.4l2.1-2.1 M16.3 7.7l2.1-2.1',
  pinV: 'M9 3h6l-1 6 4 4H6l4-4z M12 13v8', mirror: 'M12 3v18 M9 6L4 12l5 6z M15 6l5 6-5 6z', combine: 'M9 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12 M15 8a6 6 0 1 0 0 12a6 6 0 1 0 0-12', bodies: 'M3 8l5-3 5 3v5l-5 3-5-3z M15 15l6 6 M21 15l-6 6', movebody: 'M3 9l5-3 5 3v6l-5 3-5-3z M3 9l5 3 5-3 M8 12v6 M16 12h5 M18.500 9.500L21 12l-2.500 2.500', layout: 'M4 20l1-4L16 5l3 3L8 19z M14 7l3 3 M12 20h8', tpattern: 'M4 5h4v4H4z M13 3h4v4h-4z M17 12h4v4h-4z M8 15h4v4H8z',
  scale: 'M4 20h7v-7H4z M4 4h16v16 M14 10l6-6 M15 4h5v5',
  stl: 'M4 18l8-14 8 14z M8 11h8',
  lib: 'M4 5h5v14H4z M9 5h5v14H9z M15 6.5l4.5-1 2 13-4.5 1z',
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
  coat: 'M5 8h14v11H5z M3 6h18v15H3z', repairV: 'M14 6a4 4 0 0 0-5 5L3 17v4h4l6-6a4 4 0 0 0 5-5l-3 3-3-1-1-3z', compareV: 'M4 7l6-3 6 3v7l-6 3-6-3z M8 10l6-3 6 3v7l-6 3-6-3z', stepsV: 'M3 20h5v-5h5v-5h5V5h3 M3 10l4-4 M7 10V6H3',
  stressV: 'M3 20h18 M5 20V9 M5 9c6 0 11 2 14 6 M19 4v7 M16.5 8.5L19 11l2.5-2.5',
  measureV: 'M3 15.5L15.5 3 21 8.5 8.5 21z M7 11.5l2 2 M10 8.5l3 3 M13 5.5l2 2',
  overV: 'M4 5h16v4H13v11H9V9H4z M16 12v5 M14.5 15.5L16 17l1.5-1.5',
  edgesV: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8',
  planesV: 'M3 9l9-4 9 4-9 4z M3 15l9 4 9-4 M3 12l9 4 9-4',
  bedV: 'M3 14l9-5 9 5-9 5z M3 14v2l9 5 9-5v-2 M12 3v4 M10 5l2 2 2-2',
  moveV: 'M12 3v18 M3 12h18 M9.5 5.5L12 3l2.5 2.5 M9.5 18.5L12 21l2.5-2.5 M5.5 9.5L3 12l2.5 2.5 M18.5 9.5L21 12l-2.5 2.5',
  sketchV: 'M4 20l1-4L16 5l3 3L8 19z M14 7l3 3 M12 20h8',
  origin: 'M12 12V4 M12 12l7 4 M12 12l-7 4 M10.8 5.2L12 4l1.2 1.2',
  subV: 'M4 7l4-2 4 2v4l-4 2-4-2z M12 7l4-2 4 2v4l-4 2-4-2z M8 14l4-2 4 2v4l-4 2-4-2z', finishV: 'M4 13l4 7 8-16h5 M6 16.500h6 M4 13h7.500', wordsV: 'M5 6V4h14v2 M12 4v16 M9 20h6', cloudV: 'M7 18a3 3 0 0 1-2-5a3.500 3.500 0 0 1 3-5a4 4 0 0 1 7-1a3.500 3.500 0 0 1 4 4a3.500 3.500 0 0 1-1 7a3 3 0 0 1-4 0a3.500 3.500 0 0 1-4 0a2.500 2.500 0 0 1-3 0', revV: 'M12 4l9 16H3z M10 17v-5h2.500a1.300 1.300 0 0 1 0 2.600H10 M12 14.600l2 2.400', tidyV: 'M4 4v16 M20 4v16 M4 8h9 M13 6v4 M4 13h13 M17 11v4 M4 18h16', cropV: 'M7 2v15h15 M2 7h15v15', ballV: 'M15 4a5 5 0 1 0 0 10a5 5 0 1 0 0-10 M11.500 12.500L4 20 M15 7v4', lookV: 'M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12 M14.500 14.500L20 20 M7.500 10l2 2 3.500-4', wordsH: 'M7 5a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M11 9h4 M16 6h5 M16 9h5 M16 12h4', weldV: 'M3 20l5-9h13 M12 11v6l6-6 M3 20l1-4 M3 20l3-2', frame: 'M4 20V6h16v14 M7 20V9h10v11 M4 6l3 3 M20 6l-3 3', labels: 'M4 8c0-2 16-2 16 0v8c0 2-16 2-16 0z M8 11v4 M8 11h2 M12 15v-4l3 4v-4', smooth: 'M9 3h6c1 3-2 5-1 8s3 5 2 10H8c-1-5 1-7 2-10s-2-5-1-8z', surf: 'M3 15c4-8 8-8 12-4s5 1 6-1 M3 18c4-8 8-8 12-4s5 1 6-1 M3 15v3 M21 10v3', thicken: 'M4 17c4-7 12-7 16 0 M4 12c4-7 12-7 16 0 M4 12v5 M20 12v5', moveface: 'M4 6h9v12H4z M13 6h1 M13 18h1 M17 12h4 M18.500 9.500L21 12l-2.500 2.500', delface: 'M4 5h16v14H4z M9.500 9.500l5 5 M14.500 9.500l-5 5', dxfV: 'M4 17V7h9l6 6v4z M12 10a1.500 1.500 0 1 0 0 3a1.500 1.500 0 1 0 0-3 M3 21h18', perpM: 'M12 4v16 M4 20h16 M12 15h5v5', tanM: 'M4 19h16 M12 6a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13', distM: 'M4 4v16 M20 4v16 M7 12h10 M9.500 9.500L7 12l2.500 2.500 M14.500 9.500L17 12l-2.500 2.500', symM: 'M12 3v3 M12 8.500v3 M12 14v3 M12 19.500v1.500 M9 7L4 17h5z M15 7l5 10h-5z', hingeM: 'M4 5h6v14H4z M10 8h2.500a2.500 2.500 0 0 1 0 8H10 M12.500 10.500a1.500 1.500 0 1 0 0 3a1.500 1.500 0 1 0 0-3 M15 12h6 M15 8h6v8h-6', slotM: 'M8 7h8a5 5 0 0 1 0 10H8a5 5 0 0 1 0-10z M8 9.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5 M13 12h4', rackM: 'M3 20h18 M3 20v-3h2.500v-2h3v2h3v-2h3v2h3v-2h3v5 M12 3a4.500 4.500 0 1 0 0 9a4.500 4.500 0 1 0 0-9 M12 6.500v2',
  faceM: 'M3 5h7v14H3z M14 5h7v14h-7z M10 12h4', axisM: 'M12 2v20 M12 6a6 3 0 1 0 0 6a6 3 0 1 0 0-6 M12 14a4 2 0 1 0 0 4a4 2 0 1 0 0-4', parM: 'M6 20L12 4 M12 20l6-16', angM: 'M4 19h16 M4 19L16 6 M10 19a8 8 0 0 0-2-5',
  end_blind: 'M4 4v16 M4 8h12v8H4|M19 12h-3', end_all: 'M4 4v16 M4 8h17 M4 16h17 M9 4v4 M9 16v4 M15 4v4 M15 16v4', end_both: 'M12 3v18 M3 8h18 M3 16h18 M6 10l-2.500 2L6 14 M18 10l2.500 2-2.500 2', end_next: 'M4 4v16 M4 8h9v8H4 M13 4v16 M19 4v16', end_vertex: 'M4 4v16 M4 8h11v8H4 M15 7v13 M15 3a2 2 0 1 0 0 4a2 2 0 1 0 0-4', end_to: 'M4 4v16 M4 8h11 M4 16h13 M13 3c4 5 4 11 5 18', end_offset: 'M4 4v16 M4 8h7v8H4 M19 4v16 M11 12h8 M13 10l-2 2 2 2 M17 10l2 2-2 2', end_mid: 'M12 3v18 M6 8h12v8H6z',
  h_stack: 'M3 6h2v4h2v4h2v5H3 M21 6h-2v4h-2v4h-2v5h6', h_simple: 'M3 6h6v13H3 M21 6h-6v13h6', h_cbore: 'M3 6h3v5h3v8H3 M21 6h-3v5h-3v8h6', h_csink: 'M3 6h2l4 5v8H3 M21 6h-2l-4 5v8h6', h_tap: 'M3 6h5v13H3 M21 6h-5v13h5 M8 8.500l2.500 1.250L8 11l2.500 1.250L8 13.500 M16 8.500l-2.500 1.250L16 11l-2.500 1.250L16 13.500', h_ttap: 'M3 6h3l3 13H3 M21 6h-3l-3 13h6 M7 9.500l2.500.700-1.800 2 2.500.700 M17 9.500l-2.500.700 1.800 2-2.500.700', h_slot: 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7z', h_cbslot: 'M8 5h8a7 7 0 0 1 0 14H8A7 7 0 0 1 8 5z M9 9h6a3 3 0 0 1 0 6H9a3 3 0 0 1 0-6z', h_csslot: 'M8 5h8a7 7 0 0 1 0 14H8A7 7 0 0 1 8 5z M9 9h6a3 3 0 0 1 0 6H9a3 3 0 0 1 0-6z M3 7l4 3 M21 7l-4 3 M3 17l4-3 M21 17l-4-3', h_port: 'M3 6h3l2 3h1v7h1v4H3 M21 6h-3l-2 3h-1v7h-1v4h7 M9 11l1.500.800L9 12.600 M15 11l-1.500.800 1.500.800',
  gearV: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.600 5.600l2.100 2.100 M16.300 16.300l2.100 2.100 M5.600 18.400l2.100-2.100 M16.300 7.700l2.100-2.100 M12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12', editV: 'M4 20h4L19 9l-4-4L4 16z M13 7l4 4', varsV: 'M4 7h7 M4 12h5 M4 17h7 M14 8l6 8 M20 8l-6 8', cfgV: 'M4 5h6v5H4z M14 5h6v5h-6z M4 14h6v5H4z M14 14h6v5h-6z', tableV: 'M4 5h16v14H4z M4 10h16 M4 14.500h16 M10 5v14', matV: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M7 8c2.500 2 5 2.500 10 0 M5 15c4 2 9 2 14 0', massV: 'M5 20h14L16.500 9h-9z M12 9V7 M12 3a2 2 0 1 0 0 4a2 2 0 1 0 0-4', checkV: 'M4 20h16 M6 20V9l6-4 6 4v11 M9 14l2.500 2.500L16 12', suppressV: 'M4 8h9 M4 12h7 M4 16h9 M16 6v11 M13 14l3 3 3-3', explodeV: 'M9 9h6v6H9z M5 5L3 3 M3 6V3h3 M19 5l2-2 M21 6V3h-3 M5 19l-2 2 M3 18v3h3 M19 19l2 2 M21 18v3h-3', areaV: 'M4 8V4h4 M4 12v3 M12 4h3 M10 10a4.500 4.500 0 1 0 9 0a4.500 4.500 0 1 0-9 0 M18 13.500l3 4', prevV: 'M9 7L4 12l5 5 M4 12h11a5 5 0 0 1 5 5', normalV: 'M3 16l9 4 9-4-9-4z M12 16V4 M9 7l3-3 3 3', saveV: 'M5 4h11l3 3v13H5z M8 4v5h7V4 M8 20v-6h8v6', openV: 'M3 19V6h6l2 2h8v3 M3 19l3-8h15l-3 8z', rebuildV: 'M19 12a7 7 0 1 1-2-5 M19 4v4h-4', keysV: 'M3 7h18v10H3z M6.500 10.500h.01 M10 10.500h.01 M13.500 10.500h.01 M17 10.500h.01 M8 14h8', styleV: 'M12 12l8-4.500v9L12 21z|M12 3l8 4.500v9L12 21l-8-4.500v-9z M12 12l8-4.500 M12 12v9 M12 12L4 7.500', setV: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0', treeV: 'M5 4v14h4 M5 9h4 M12 7h8v4h-8z M12 16h8v4h-8z', mateV: 'M8 7a4 4 0 0 0 0 10h2 M16 7a4 4 0 0 1 0 10h-2 M9 12h6', twoV: 'M3 5h18v14H3z M12 5v14', delV: 'M5 7h14 M9 7V4h6v3 M7 7l1 13h8l1-13', moreV: 'M5 12h.01 M12 12h.01 M19 12h.01', textV: 'M5 6V4h14v2 M12 4v16',
  eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7z M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6', eyeOff: 'M4 4l16 16 M9 5.6c1-.4 2-.6 3-.6 4 0 7 2 10 7-1 1.700-2 3-3.200 4 M6 7.500c-1.500 1.100-2.800 2.600-4 4.500 3 5 6 7 10 7 1.700 0 3.200-.4 4.600-1.100', glassV: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8 M4 16l8-4 8 4 M12 4v8', soloV: 'M8 10l4-2 4 2v4l-4 2-4-2z M3 7V3h4 M17 3h4v4 M21 17v4h-4 M7 21H3v-4', widthM: 'M4 4v16 M20 4v16 M9 8h6v8H9z M4 12h5 M15 12h5', lockM: 'M6 11h12v9H6z M8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  clash: 'M4 4h10v10H4z M10 10h10v10H10z', filmV: 'M3 7h12v10H3z M15 10.5l6-3.5v10l-6-3.5', insertC: 'M4 8l6-3 6 3v7l-6 3-6-3z M18 14v7 M14.5 17.5h7', autoV: 'M4 4v16 M4 8h9 M4 14h14 M10.5 6L13 8l-2.5 2 M15.5 12L18 14l-2.5 2 M18.5 3l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z', noteV: 'M4 20l6-8 M4 20l1-4 M4 20l3.8-1.6 M10 12h3 M14 6h7 M14 10h7 M14 14h5', pageV: 'M6 3h8l4 4v14H6z M14 3v4h4 M12 11v6 M9 14h6', dimV: 'M4 6v12 M20 6v12 M4 12h16 M7 9.5L4 12l3 2.5 M17 9.5l3 2.5-3 2.5', detailV: 'M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12 M14.5 14.5L20 20 M7.5 10h5', frameV: 'M3 8h18v8H3z M9 8v8 M16 8v8 M6 10v4 M4.5 12h3', datumV: 'M7 4h10v8H7z M12 12v5 M9 20l3-3 3 3z', pdfV: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 13h7 M9 17h5'
};
export const icon = (t, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${(ICONS[t] || ICONS.part).split("|").map((d, i, a) => `<path d="${d}"${a.length > 1 && !i ? ' fill="currentColor" fill-opacity=".45"' : ""}/>`).join("")}</svg>`;

export const SHAPE_OPTS = SHAPES;
export const SKETCH_FIELDS = [
  ['w', 'Width', 'e', null, s => s.shape === 'rect'], ['h', 'Height', 'e', null, s => s.shape === 'rect'],
  ['w', 'Length', 'e', null, s => s.shape === 'slot'], ['d', 'Width', 'e', null, s => s.shape === 'slot'],
  ['d', 'Diameter', 'e', null, s => s.shape === 'circle'],
  ['n', 'Sides', 'e', null, s => s.shape === 'polygon'], ['d', 'Size', 'e', null, s => s.shape === 'polygon'],
  ['across', 'Size is across', 's', [['flats', 'Flats'], ['corners', 'Corners']], s => s.shape === 'polygon'],
  ['gm', 'Module', 'e', null, s => s.shape === 'gear', 'Pitch Ø ÷ teeth. Two gears mesh only with the same module'], ['gz', 'Teeth', 'e', null, s => s.shape === 'gear'], ['ga', 'Pressure angle °', 'e', null, s => s.shape === 'gear', 'Blank = 20'], ['gb', 'Backlash', 'e', null, s => s.shape === 'gear', 'Play of the pair on the pitch circle. Blank = none'],
  ['fillet', 'Corner radius', 'e', null, s => ['rect', 'slot', 'polygon'].includes(s.shape)],
  ['text', 'Text', 't', null, s => s.shape === 'text'], ['th', 'Letter height', 'e', null, s => s.shape === 'text'], ['talign', 'Align', 's', [['center', 'Centre'], ['left', 'Left'], ['right', 'Right']], s => s.shape === 'text'],
  ['fo', 'Offset', 'e', null, s => s.shape === 'face', 'Plus = larger, minus = smaller, blank = same size'], ['fh', 'Holes in that face', 's', [['keep', 'Leave open'], ['fill', 'Fill in']], s => s.shape === 'face'],
  ['join', 'Overlapping outlines', 's', [['cut', 'Cut out where they overlap'], ['join', 'Join into one']], s => s.shape === 'sketch' && (s.ents || []).length > 1],
  ['cutouts', 'Round cut-outs', 't', null, s => ['rect', 'circle', 'slot', 'polygon', 'gear'].includes(s.shape), 'x, y, Ø; x, y, Ø …']
];

let n = 0;
export const uid = () => Date.now().toString(36).slice(-5) + (n++).toString(36) + Math.random().toString(36).slice(2, 5);

export function feat(type, name, op, p = {}, sk) {
  const d = DEFS[type];
  const f = { id: uid(), type, name, op: op || (d.fixedOp || (d.solid ? 'add' : '')), off: false, p: { ...JSON.parse(JSON.stringify(d.def || {})), x: '0', y: '0', z: d.def.z ?? '0', rx: '0', ry: '0', rz: '0', ...p } };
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
