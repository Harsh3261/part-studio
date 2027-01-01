# Part Studio for AI helpers and scripts

Everything a person can build here can also be built with commands. In the page they are on `window.PartStudio`. `PartStudio.help()` gives every command with a line about it; `PartStudio.features()` gives every kind of step with its keys and usual values, `PartStudio.shapes()` every shape a sketch can have (rectangle, polygon, gear, ring, rack, bevel wheel, text …) with its keys and where it lies.

- Every command waits until the model is rebuilt and gives back plain data.
- A mistake throws an `Error` that names the exact place, such as `$.parts[0].doc.features[2].p.w: “widht” …. Did you mean “width”?`. Nothing is changed when a command fails.
- Lengths are in the unit of the part (mm unless you say otherwise), places of components in mm, angles in degrees. X is left to right, Y front to back, Z up.
- Give parts, steps, components and mates an `id` of your own: the same call made twice then replaces, it does not add.

## From a real part

- `fromPhoto(picture, { thick: 4, step: 0.5, name })` makes a part from a photo of something flat on a sheet of white paper (`paper: 'a4' | 'letter' | 'a3'`, or `w` and `h`; left out, the photo tells). `picture` is a data address, an image or a canvas; `'sample'` takes a made-up one. It gives the size, the shapes and `slant`: over 1 the side walls show and the outline is less sure.
- `whichThread({ d: 7.9, pitch: 1.25 })`, `{ d: 6.7, inside: true, tpi: 20 }` and `whichGear({ teeth: 24, tips: 41.3 })` name the standard thread or gear, the best first.

## To the machines

- `toMachining(part)` hands a part over to Machining Studio: exact shape, holes with their threads, sizes with limits, material, and what its drawing says: `finish`, `geometry`, `datums`, `general`, `edges`, each with the faces it belongs to. It gives back the address that opens it there. `loose` lists the signs that could not be tied to one face, with the reason: point them at the middle of a line of their face. What goes along is written down in HANDOVER.md.

## Thin walls and thin overlaps

- `thinWalls` of a part in `state()` and `qa()` lists walls under 0.02 mm that two steps left, most often two cuts that should have met: `{ thick, between: ['Seat', 'Room below'], at: [x, y, z], area }` (mm). The later step carries it as a warning as well. Let one of the cuts go a little further. Is the wall meant, type its thickness as a size (`'H - 0.015'`, or a variable), or put `thinOk: true` beside `p` of the later step.
- `interference()` gives `unsure`: pairs that touch or share a film too thin to tell. `exactOverlap('Valve', 'Cylinder')` works with the true shapes of two components: `{ overlap, volume, thick }`. With threads it can take a minute.

## A whole project in one go

```js
const A = window.PartStudio;
await A.newProject('Pin in a plate');
await A.createPart({ id: 'plate', name: 'Plate', vars: { bx: 20 }, features: [
  { type: 'box', name: 'Slab', p: { w: 80, d: 50, h: 10 } },
  { type: 'hole', name: 'Bore', op: 'cut', p: { std: 'custom', d: 10.2, x: 'bx', y: 5, z: 10, end: 'all' } }] });
await A.createPart({ id: 'pin', name: 'Pin', features: [
  { type: 'cylinder', name: 'Rod', p: { d: 10, h: 30 } },
  { type: 'cylinder', name: 'Head', p: { d: 16, h: 4, z: 30 } }] });
await A.place('plate', { id: 'i1' });
await A.place('pin', { id: 'i2', x: 60 });
await A.addMate('concentric', 'i2: z axis', 'i1: Bore axis');
await A.addMate('coincident', 'i2: Head bottom', 'i1: top');
await A.setVar('plate', 'bx', -10);        // the pin follows
const report = await A.qa();               // size, volume, open edges, loose pieces, thin walls, overhang, overlaps, can it be put together
const stl = await A.exportFile('stl', { part: 'pin' });   // { name, type, bytes }
const pdf = await A.exportFile('pdf');   // also remarks: [{ sheet, mistake, text }], what a checker would point out
const png = await A.view({ from: 'iso', cut: { axis: 'y', at: 5 } });
```

## Shapes in a sketch, and steps that go together

- `sk.ents` holds outlines: `poly` (closed, `[x, y, r]` with r the corner radius), `path` (open), `circle`, `spline` (`open: true` for an open one), `dot` (a point, `pts: [[x, y]]`), `cl` (centre line). Open lines need `p.thin` (closed outlines beside them become walls too, or stay solid with `thinFor: 'open'`), or serve as a path (`p.psk`), or as ribs.
- `sk.pats` repeats them: `{ k: 'cir', src: [1], n: '6' }` or `{ k: 'lin', src: [1], n: '4', d: '12', a: '0' }`. `{ k: 'div', src: [0], n: '5' }` sets points at equal distances along a line (`ends: 'no'`: only between its ends). `sk.areas: [[x, y]]` uses only the areas that hold these points; there an open line right across an outline parts it.
- `sk.cons` holds relations and sizes: `{ t: 'len', a: { k: 'seg', e: 0, i: 1 }, v: 'L/2' }`. `e` is the number of the shape, `i` of its side or point. `k`: `pt` a point, `seg` a side, `ctr` a centre, `circ` a circle, `actr` the centre of an arc, `ell` an ellipse, `cur` a curve, `end` the way a curve leaves (`i` 0 its start, 1 its end), `all` a whole shape, `org` the origin, `ax` an axis (`i` 0 X, 1 Y). Relations: `h v coin on mid col par perp tan eq conc sym` (with `m`), `curv` (smooth, same bend, from an `end`), `elen` (as long all along). Sizes: `len dia rad ang ang2 dx dy dist pl` (`ang2` between two sides is their smaller angle, up to 90°; for a larger one `q: [1, -1]` says which way each side is followed, `g: -1` counts round the other way), `cd` to a curve (`cb: 'far'` its far side), `plen` all along a shape, `wall` between two circles or arcs round one middle (`a` the inner, `b` the outer), `hs` strength of an `end`. A wrong word is answered with the whole list.
- `au: 1` on a relation or a construction outline is written by the sketch window: it keeps a shape on the corner, centre or edge of the face it was drawn on. A size that is added by hand later may take such a relation away. Leave it out in files of your own.
- Sizes that share a `row` stand in one line: `rk: 'c'` a chain, `'b'` one above the other, `'o'` numbers from zero. `nm` names a size, `ro: true` locks it, `ref: true` makes it follow.
- An open curve takes `t0` and `t1`, the direction at its ends and how strongly: `[0, 1, 1.5]`. `ctl: 3` makes the points pull it instead of lying on it. `eq` also takes `{ by: 'ell', x, y, d, e, w, a, b }` a part of an ellipse, `{ by: 'par', x, y, f, w, a, b }` a parabola, `{ by: 'con', x1, y1, x2, y2, x3, y3, r }` a conic.
- A curve from a formula: `{ t: 'spline', pts: [[0, 0, 0]], eq: { by: 'x', y: 'x^2/20', a: '-10', b: '10' } }`, or `eq: { by: 't', x: '10*cos(t)', y: '6*sin(t)', a: '0', b: '360' }`. The points are worked out from it: 48, or up to 200 where the formula bends quickly, such as the outline of a cam; `n: '120'` in `eq` sets the number. `if(t<120, a, b)` puts pieces together.
- Words in a sketch are a point that carries them: `{ t: 'dot', pts: [[0, 0, 0]], txt: { s: 'No 7', h: '5', al: 'left' } }`. Also `a` (turned by °), `w`, `gap`, `line` (letter width, spacing and line to line in percent), `fx`, `fy` (turned over), and `on` (the `id` of a line, arc or circle in the same sketch they stand on) with `up` and `under`. `{L}` in the words is the value of L; `{number}`, `{rev}`, `{name}`, `{material}` and the part's own properties are filled in too. `wt: 'thin'` thinner letters, `sl: true` slanted, `lt` each letter turned by °, `al: 'full'` spread from end to end of the line they stand on. `one: true` are letters of one line each for engraving: they need `p.thin`, the width of the groove.
- What a sketch copies from the part or from another sketch is best made with `copyInto('part', 'step', { what: 'outline' })` (`edges`, `outline`, `cut`, or `sketch` with `from`): it follows the original.
- An offset is `{ k: 'off', src: ['id'], d: '2' }` in `sk.pats`; `one: 3` takes only side 3 of the shape (from 0), `chain: true` joins the lines in `src` first. A ring turns about the origin, or about `c: { k: 'ctr', id: 'id' }`.
- Blocks: `sk.blocks: [{ id: 'b1', n: 'Lug', ents, cons }]` holds shapes drawn round their own zero, `{ t: 'dot', pts: [[x, y, 0]], blk: { b: 'b1', a: '90', s: '1.5', fl: true } }` puts them in, turned, as many times as large, turned over.
- `{ type: 'layout', sk }` is a sketch by itself. Other steps take it with `sk: { shape: 'use', use: 'its id', areas }` (the id of an extrude or a turn with a sketch of its own works too: one sketch, several steps). Such a step lies in the plane of that sketch: its own `x`, `y`, `z` and turns are not used, `from: 'offset', fo: '-3'` starts it beside the plane, and a loft goes through several: `{ type: 'loft', p: { how: 'many', secs: ['s1', 's2', 's3'] } }`.
- Every step can carry `dir: 'Pins'`, the folder it stands in in the tree (neighbours with the same name share one row), and `say: 'Turned after welding'`, a remark that shows on the row. Neither changes the solid. `sk.st` ('u' or 'o') is written by the sketch window for the sign (–) or (+); leave it out.
- `p.sep: true` keeps what a step adds as a separate body. Its name is the id of the step. `p.only: ['id']` limits a later step to some bodies. Steps `combine`, `movebody` and `bodies` work on bodies. A `part` step takes one body of another part with `onlyB`.
- Sheet metal: a sheet from drawn lines is `{ type: 'extrude', p: { sm: true, thin: '1.5', tr: '2', h: '60', thinSide: 'in' | 'out' | 'mid', mid: true }, sk }` with an open `path` (every corner becomes a bend of inside radius `tr`; `d2`, `h2` the other way too; a closed outline becomes a plate `thin` thick). `flange` bends a strip up from straight edges, `bend` bends the sheet itself along a line beside an edge (`off`: distance from the edge, `kind: 'jog'` with `jog`: a step up and level again). Both take `picks: [[x, y, z]]`, a spot on each edge.
- `tsb: true` on a flange trims the bends of the sheet beside it back to where the new bend begins.
- Distances between faces in a file: `off` counts from the face of `fix` to the face of `mov`, along the normal of `fix` (out of its solid); `flip: true` counts the other way; `al` is 1 when the two normals point the same way, -1 when they face each other. A wrong sign is no error, the part just stands on the other side: check with `leaves()` or a picture.
- A mate that holds a part inside a subassembly has `path`: its place `p` and direction `n` are in the axes of the subassembly (the item of the assembly), not in those of the part. `s`, where it stands, is the line square to `n` that angles are counted from; the app writes it, leave it out in files of your own. The far end of a spring that follows, `str.to`, can be `group/part` too.
- Patterns of components, in `asm.pats`: `{ id, kind: 'lin', src, srcs, n, d1: 'X' | 'Y' | 'Z', sp, n2, d2, sp2, tw }` (tw: each copy so many degrees further, about d1 through the origin of the first) and `{ kind: 'cir', n, axis, cx, cy, by: 'step', step, angle, rise }` (rise: each copy so much higher along the axis). The copies are made by themselves when the file is opened.
- `PartStudio.slow()` lists every wait of more than two seconds and every moment the page stood still: what, part, steps, milliseconds, what was pressed before. Hand it in with your report, so that slow places can be mended.
- A step may lie on `on: { plane: 'front' | 'top' | 'right' }`; x and y then go along that plane and z goes out of it. On opening a file this is written as turned and moved in the part's own X, Y and Z: the same place.
- A `revolve` turns about its own z, and its sketch stands upright beside it: x is the radius, y runs along the axis. Without `on` it lies in the front plane and turns about Z. With `on` the axis points out of that plane or face; add `rx: '-90'` and the sketch lies in the plane, and the axis with it.
- Where two flanges of one step meet: `corner: 'open'` (each stops, mitred with the gap `cg` if they would run into each other), `'square'` (closed, edge to edge), `'over'`, `'under'` (the first picked laps over the next, or the other way), `'mitre'` (cut slanting, for a print), `''` (joined where they touch: such a part cannot be laid flat). `crel: 'square' | 'round'` with `crs` cuts a relief out of the corner. `rel: 'rect' | 'round'` with `rw`, `rd` cuts a slot beside a bend that ends where the sheet goes on.
- `{ type: 'hem', p: { kind: 'closed' | 'open' | 'tear' | 'rolled', h, gap, r, ang, pos: 'in', picks } }` folds an edge back: `h` from the fold to the tip, `gap` for open, `r` for tear and rolled, `ang` for rolled.
- `{ type: 'lbend', p: { kind: 'bent' | 'roll', as: 'rect' | 'round', aw, ad, ar, adi, bs, bw, bd, br, bdi, h, ox, oy, part: 'half' | 'both' | 'one', gp, thin, thinSide: 'in' | 'out' | 'mid', tr, cr } }` is a sheet from one shape to another: `a…` the bottom (width, depth, corner radius, or Ø `adi`), `b…` the top. With `how: 'many', secs: ['id of sketch 1', 'id of sketch 2']` it goes between two open lines drawn on parallel planes. Bends at each corner: `by: 'n'` with `bn`, `'ang'` with `bang`, `'w'` with `bwid` or `'gap'` with `bgap`. `flatPattern` gives its bends, or `rolls` for a rolled one.
- `{ type: 'form', p: { kind: 'dimple' | 'emboss' | 'rib' | 'louvre' | 'bridge' | 'lance' | 'collar', on: { face: [x, y, z] }, x, y, rot, dir: 'up' | 'down', d, l, w, h, a, la, cr, g, t, r, more: 'x, y; x, y' } }` presses a shape into a flat face of a sheet: `d` for dimple and collar (the hole), `a` the slope of the wall, `la` the angle of a lance, `g` the width of its cut. Patterns and mirrors repeat it. `flatPattern` lists them under `forms`, with centre and note.
- `{ type: 'tabslot', p: { by: 'n' | 'sp', n, sp, l, h, over, end: 'sharp' | 'cham' | 'round', c, s0, s1, g, deep: 'all' | 'tab', rel, who: ['id of a body'], picks: [[x, y, z]] } }` puts tabs on the picked straight edges of one body and slots with the gap `g` into the other bodies they reach (`h: ''` goes to the far side of it, `over` stands out beyond). The part needs two bodies: `p.sep: true` on the step that makes the second sheet.
- `{ type: 'unfold' }` lays the bends flat inside the part (`which: 'pick'` with spots on bends: only those; `ff`: a spot on the face that stays), cuts after it can go across a bend, and `{ type: 'fold' }` bends it up again. Spots of later steps are then those of the flat sheet. `flatPattern({ part, k })` gives size, area, bends and DXF; the bends are numbered by their place on the flat sheet, from left to right. Rolled sheet (arcs only, a pipe with a slit) is laid flat too.
- `when: 'L > 50'` beside `op` and `p` of any step is a rule: the step is on only while it holds.
- A sketch in space is a step of its own: `{ type: 'space', id: 's1', p: { pts: '0,0,0; 0,0,50; 40,0,50, 5; 40,30,50', pr: '8' } }`. A fourth number is the radius of that corner, `|` begins a new line, `~` in front makes a smooth curve through the points, and a line that ends where it began is closed. `{ type: 'sweep', p: { path: 'space', sp: 's1' } }` and `{ type: 'frame', p: { kind: 'space', sp: 's1' } }` go along it.
- A sweep follows `p.psk` with `path: 'sketch'`; `p.thin` makes it a pipe. A rib with `how: 'sk'` grows from the lines in `p.psk`. A hole sits on the points in `p.psk`. `tpattern` puts copies where a list says.
- A rib with `draft: '3'` leans its sides out towards the part. `plane` with `n: '4'` gives a row of planes one offset apart: `on: { plane: 'ID/3' }` sits on the third, `pl:ID/3` names it in a list, `Shelf plane 3` in a mate.
- `{ type: 'point', p: { how: 'typed', x1, y1, z1 } }` is a point of its own (`corner`, `along` an edge with `pct` or `pd`, `centre`, `face`, `two`, `meet`). Any key that takes a corner takes it as `{ pt: 'ID' }`, such as `end: 'vertex', vtx: { pt: 'ID' }`.
- A hole takes its Ø from a drill by name (`std: 'custom', drl: '#7' | 'F' | '27/64'`) or from a dowel pin (`std: 'pin 6', pcl: 'H7'`: the class it is reamed to, written on the drawing). `faces: [{ at: [x, y, z], x: '5', y: '10' }]` puts more holes of the same step on other flat faces (`at`: a spot on that face, `x`, `y` from the origin of the part, seen square on it), `skip: '2, 5'` leaves some out.
- A thread is as long as `len`, or `tby: 'n', tn: '8'` turns; on a shaft (`tf: [x, y, z]`) it can start and end level with flat faces (`sf`, `ef`: a spot on each, `so`: that much further). `sang` turns it about its axis. `size: 'NPT 1/4-18'` or `'Rc 1/4'` (outside: R 1/4) makes the tapered thread of a pipe; inside, take a hole with `kind: 'ttap'`.
- A pattern or mirror repeats a step (`ref`), or `what: 'faces'` with `picks: [[x, y, z]]` (a spot on a pocket, hole or boss, also of an imported solid), or `what: 'bodies'` with `who: ['id']` (`fuse: true` joins the copies). `vk: 'p.d', vv: '8, 10, 12'` gives each copy a size of its own, `vv: '5 + copy/10'` by a formula (`vk2`, `vv2`: a second one; `sk.w` is a size of the shape of its sketch).
- `moveface` with `tan: 'stay'` (what a new step has) moves only the picked faces: a round between them and their neighbours is made again, and where a neighbour cannot stay, or a round cannot be made again as it was, the step says so. `tan: ''` takes every face along that runs on smoothly.
- `reface` puts another surface in the place of the faces in `picks`: `by: 'face'` with `to` (a spot on any face, also of another body), `by: 'X' | 'Y' | 'Z'` with `off`, `by: 'pl:<plane step>'`, or `by: 'sf:<curved sheet step>'` for a `surf` step with `use: 'cut'`.
- `fillet` with `kind: 'faces'` rounds between faces that need not touch: `picks` are spots on the faces of one side, `bf` those of the other side, `r` the radius. What lies between is filled in, or taken away on an outer corner.
- A fillet is sized by `r`, or by its width straight across with `rby: 'w'` (then `r` is the width). `s0`, `s1` of a fillet or chamfer leave that much of each picked edge free at its start and its end.
- `planecut` also cuts along a line that is drawn (`axis: 'line', psk: { ents: [...] }`, laid down like any sketch with `on`) or along a curved sheet (`axis: 'sf:ID'`, with `use: 'cut'` on that `surf` step, which then makes nothing by itself). `{ type: 'surf', p: { src: 'edges', picks: [[x, y, z]], t: '2' } }` closes the gap those edges go round.
- Sheet settings of a part: `doc.sheet: { r: '1.5', rel: 'rect', rw, rd }` and `doc.kf`. A `flange` or `bend` with `r: ''` takes that radius, a flange with `rel: 'part'` that slot. A flange goes up to a corner with `meas: 'to', vtx: [x, y, z]`, and runs along or square to a face with `angby: 'par' | 'perp', ta: [x, y, z]`.
- A loft takes `thin: '2'` for a wall (`thinSide: 'in' | 'out' | 'mid'`, open at both ends), and `sq1: 'sq'`, `sq2: 'sq'` so that its sides leave the first and reach the last section square to it (`sq1k`, `sq2k`: how strongly, 1 is usual). With `how: 'many'` also `'face'`: they run on smoothly from the faces of the part next to that section, whose outline then has to run along the edges of a face.
- With `how: 'many'` a loft follows lines: `guides: ['g1', 'g2']` are sketches (`layout` with open or closed lines, or `space`) that its sides pass through. Every line in them is a guide of its own and touches every section within 0.05 mm. A closed line, or an arch over a point at the end, counts on both sides. `grow: 'all'` lets the whole section grow with them; left out, the sides away from the guides stay where they would be. `mid: 'm1'` is a line for the middle: the sections stand square to it. A sharp corner in a guide makes an edge there, one in `mid` is refused. `starts: { s2: 1 }` begins the section `s2` one corner further round.
- `size_x`, `size_y`, `size_z`, `volume` and `area` in a formula of a step are those of the solid just before that step, in the unit of the part. They do not work in a variable.
- `{ type: 'dome', p: { h: '5', picks: [[x, y, z]] } }` puts a dome on every flat face that has a spot in `picks` (`in: true`: a dish, `kind: 'ball'`: part of a ball, round faces only).
- An extrude that sits on a round face, `on: { face: [x, y, z], round: true }` (`in: true` in a bore), stands at `onA` degrees round it and `y` along it. With `wrap: true` its sketch is laid round the face at its true length: x goes round, y along. `op: 'cut'` sinks it by `h`.
- A pattern or mirror also repeats rounds, chamfers and drafts: `p.refs: ['id of the fillet']`. `ref` itself can be any step that puts something on or takes something off: a rib, an edge flange, a thickened face.
- What a step lies on goes into its `p`: `p: { on: { plane: 'front' } }` (`top`, `right`, or the id of a plane step above it) or `p: { on: { face: [x, y, z] } }`, a spot on a flat face. Anything else is refused. An extrude on a face grows out of it; to cut into the part from there it needs `flip: true` as well.
- A picked edge that is gone after a change is in `lost` of the build with its place; put a new spot in its place in `picks`.

## Places a mate can hold

`"component: place"`, where the component is its id or name, and the place is one of:

| Place | What it is |
|---|---|
| `origin`, `x axis`, `y axis`, `z axis`, `xy plane`, `xz plane`, `yz plane` | The part’s own axes and planes |
| `top`, `bottom`, `left`, `right`, `front`, `back` | The outermost flat side |
| `Mid plane plane`, `My axis axis` | A plane, axis or coordinate system of the part’s own: its name and then `plane`, `axis` or `origin` |
| `Bore axis`, `Bore axis 2`, `Slab top`, `Slab bottom` | From a step, by its name. A number picks one of several holes |
| `face at x, y, z`, `edge at x, y, z`, `corner at x, y, z` | What lies at that point of the part |

They are kept as words in the file, so a mate holds after a size changes and after the project is opened again. The same words work in a file: `"mates": [{ "type": "concentric", "a": "i2: z axis", "b": "i1: Bore axis" }]`.

`await A.setMate('m2', { ang: 30 })` gives a mate that is there another size, by its id, its name or its number (`off`, `ang`, `lim`, `alim`, `hold`, `pitch`, `flip`, `name`). An angle goes on counting from the same side. With `flip: true` in `addMate` the mate counts the other angle, 180° less what was typed; the answer of both commands says what it holds. Several mates change at once when they carry a formula, `{ ang: 'C' }`, and `setVars('shared', { C: 30 })` follows.

`await A.addMate('law', 'Valve: top', 'Guide: top', { a2: 'Cam: z axis', b2: 'Housing: z axis', table: [[0, 0], [60, 0], [150, 11], [210, 11], [300, 0]] })` makes a part follow a table, as a cam would: so many mm for every angle of the wheel (`turns: true`: so many degrees). In a file: `{ type: 'law', mov, fix, mov2, fix2, tab: [[angle, way], …], start, turns, back, flip }`; the part stands now where the table has `start` (0). Only this way is settled by it, so the part needs its slide or hinge as well. A camshaft at half speed: mate it with a gear 2 : 1 and let the table follow the camshaft, not the crank.

`await A.subassembly(['Barrel', 'Rod'], { name: 'Cylinder', flex: true })` makes one component of several; `flex: true` lets the parts inside move on. In a mate or in `turn` they are then `'Cylinder/Rod: z axis'`. `await A.swap('Bolt', 'Long bolt')` puts another part in the place of a component, its mates move over. `await A.belt(['Motor: Rim', 'Fan: Rim', { on: 'Idler: Rim', out: true }], { t: 3, w: 20 })` runs a belt round wheels in this order.

When the components already stand where they belong, `await A.mateByPlace()` finds the mates by itself: shafts in holes, faces that touch, holes in one line, the place along a shaft. Nothing moves, and nothing is said twice. `{ dry: true }` only lists them, `{ of: ["i2"] }` looks round one component, `{ turn: ["gear", "flywheel"] }` names what turns together with its shaft. `left` holds what it found and was not sure of, `alone` the components that line up with nothing, which often means that they stand in the wrong place.

`await A.standardParts('lock nut')` lists standard parts by a word or a size, `await A.addStandard('button', 'M6', 20, { x: 10 })` puts one in: screws, nuts, washers, pins, keys, rings, bearings, bearing units (`'ucp', 'UCP205'`), taper bushes (`'taper', '1610', 25`: here the last number is the bore) and lengths of standard sections (`'sec_ipe', 'IPE 100', 500`). A welded frame takes its section by name: `{ type: 'frame', p: { kind: 'table', sec: 'square tube 40x40x3' } }`; its sizes then stand in `p` like any others. A counterbored hole takes `hd: 'low' | 'button' | 'pan'` for another screw head. Where each size comes from: `tools/sizes/parts.json`.

## Welded frames, plates and welds

`await A.frames('stand')` says what a frame is made of: `corners`, `pieces`, `places` (where a corner plate can go), `ends` (open ends), `offcuts`, the `cutList`, and all `welds`. Its keys go into these steps, written `'step:key'`, or only the key for the frame just above:

- `rin` in `p` of a `frame`: the inside corner radius of a square or rectangular tube. Left out it is `r` less the wall; a hot finished tube (EN 10210) has `r` 1.5 walls and `rin` 1 wall. `ri` is for angles, channels and beams.
- `jn: { '0:1': 'b1' }` in `p` of a `frame` sets one corner by itself: `m` mitred, `b1` the first piece runs past, `b2` the second, `o` open. `join` is for all square corners, `gap` keeps the pieces that far apart.
- `{ type: 'ftrim', p: { who: ['brace:0.0'], by: ['posts:0.0', 'XY'], how: 'cope' | 'flat', gap: '2', ext: true, keep: '' | 'all' | 'a' | 'b' } }` cuts pieces at another piece, a plane (`XY`, `XZ`, `YZ`, `pl:ID`) or a flat face made above the frame (`{ at: [x, y, z] }`), or makes them longer up to it. `{ pc: 'posts:0.0', n: [1, 0] }` takes one side of a piece only, in the axes of its section. `sw: ['0.0#1']` turns one part round: kept or gone (the keys are in `offcuts`). A frame that trims has to stand above the one that is trimmed. Two pieces that lie in each other, because neither is cut where they meet, are named in the warning of the step.
- `{ type: 'gusset', p: { at: ['fr:0:1'], shape: 'tri' | 'five', a, b, t, tip, cut, gap, pos: 'mid' | 'near' | 'far', off } }`, or `all: true`.
- `{ type: 'fcap', p: { at: ['fr:0.0b'], t, how: 'out' | 'in' | 'set', o, w, h, r, gap, deep } }`, or `all: true`.
- `{ type: 'weld', p: { where: 'edges' | 'faces' | 'all', picks: [[x, y, z]], s: '4', by: 'z' | 'a', form: '' | 'hollow' | 'raised', sag, wrap: true, st: true, l: '30', p: '80', stag: true } }` is a fillet weld as a solid: along inner edges, between faces, or in every joint of the frames above. `s` is the leg (`z`) or the throat (`a`). It works on any solid, not only on frames.

On a drawing `cutn: true` puts the numbers of the pieces on the views, `weldl: false` leaves the weld table out.

`await A.fillScrews()` puts a screw into every hole that goes through parts in one line, with nuts where nothing is threaded; `{ dry: true }` only says which size and length it would take, `{ washers: "both" }` adds washers, `{ kind: "csk" }` takes countersunk ones. Each group is one pattern that follows its holes.

## Components: patterns, mirror, settings

In a file, `asm.pats` repeats components: `{ "id": "p1", "kind": "lin", "src": "i2", "srcs": ["i2", "i3"], "n": 4, "d1": "X", "sp": 15, "n2": 2, "d2": "Y", "sp2": 20, "skip": "3" }` (`d1`, `d2` and a circular `axis` are `X`, `Y`, `Z` or `{ "item": "i1", "v": [direction], "p": [point] }` in the axes of that component; `f1`, `f2` turn them round; `"b1": true` goes both ways from the first, `"one2": true` makes an L and not a grid; `"e1": "len", "L1": 100` fills 100 mm from first to last, and `"e1": "to", "to1": { "item": "i1", "v": [1, 0, 0], "p": [90, 0, 0] }` goes up to that face, with `"by1": "sp"` keeping the spacing and not the count), `{ "kind": "cir", "src": "i2", "n": 6, "axis": "Z", "cx": 0, "cy": 0, "angle": 360 }` (or `"by": "step", "step": 20` for the angle from one to the next), and `{ "kind": "mir", "src": "i2", "n": 2, "pl": "YZ", "off": 0, "how": {} }`. The copies are made when the project opens.

The steps of an exploded view are `asm.ex`, in the order they come apart: `{ "ids": ["i2"], "d": [0, 0, 40], "n": "Cover off", "w": 1 }` (`d` in mm, `n` a name, `w` together with the step before). `"a": 90` also turns them by that many degrees, round `"v": [1, 0, 0]` through their middle (`each: 1`: each round its own), or round an axis of a component, `"on": { "item": "i1", "v": [direction], "p": [point] }`. Without `ex` it is worked out. `asm.exl: false` leaves the thin lines out.

A component can carry `name` (its own name), `nobom: true` (not in the parts list) and `ref: true` (for reference only: no mass, no list, no overlap check). A part can carry `wt`, a known weight in grams.

## Drawings in a file

The open sheet is `dwg`, the others are in `dwg.pages`. Everything on it can be written there.

- `more` holds views added to front, top and right: `{ "id": "v1", "kind": "std", "look": "back", "src": "bush" }` (`src`: another model on the same sheet, a part’s id, `id|configuration` or `asm`), `{ "id": "v2", "kind": "proj", "from": "front", "side": "r" }` (seen from the right; `l`, `t`, `b`, or `tr` for a corner), with `x`, `y` for its middle on the sheet in mm.
- `vw` holds the settings of one view: `{ "front": { "rot": 30, "brk": { "ax": "h", "f": [0.2, 0.4], "and": [[0.6, 0.8]] }, "crop": { "k": "free", "P": [[0, 0], [20, 0], [10, 15]], "edge": "torn" }, "exp": 1, "hideB": ["body"] } }`: turned by °, broken in two places (parts of its length), shown only inside an outline (with a torn edge), pulled apart by itself, a body left out.
- `details`: `{ "v": "top", "c": [20, 0], "r": 8, "s": 2, "sh": "free", "P": [[-8, -8], [8, -8], [0, 8]], "edge": "torn" }` (`P` counts from the middle `c`).
- `dims`: `un: "in"` writes one size in another unit, `gp: "1"` leaves gaps where its lines cross others (`"all"`: its own line too, `"0"`: none), `an` turns a note, `dr` measures a straight size along that direction (°), `t: "ang", run: 1` is an angle counted on round one arc, `{ "v": "top", "t": "area", "a": { "p": [10, 10], "free": 1 }, "p": "hatch" }` fills the closed area round a point (`cross`, `tone`), and `dp` on a `zone` hatches it that deep.
- `balW`: `l`, `r`, `t`, `b`, `sq` or `ring`, where the balloons stand.
- `gdt`: `{ "id": "g1", "sym": "⌖", "dia": true, "tol": "0.023", "mod": "Ⓜ", "mod2": "Ⓕ", "mx": "Ø0.045", "dat": "A|BⓂ|C", "t2": {…}, "t3": {…}, "pre", "post", "at", "off" }`. `mod2` is a second sign, `mx` the most the zone may grow to (MAX), `⟨ST⟩` as `mod`, `mod2` or in `post` of a size the sign for statistical tolerances, `sp` with `dia` a ball, `ph` the height behind Ⓟ. `t2` without `sym` is the second line of a composite frame, with `sym` a frame of its own below.
- `at` of a frame is a place, `{ "v": "top", "a": {…}, "d": [dx, dy] }`, or a size, `{ "dm": "id of the size" }`. `at` of a datum can also be a frame, `{ "gd": "g1" }`. A datum with `"tg": "1"` is a datum target (`ts` the size of its spot, `far` for the far side).

- `issue({ text: 'First issue' })` sends the drawing out as a revision, `changes()` tells what is different since. Export, “Copy a link that holds the model”, makes a link that holds the model.
- `part_left`, `part_right`, `part_front`, `part_back`, `part_bottom`, `part_top` in a step are the ends of the part brought in by a `part` step.

## Sets, comparing, and solids from elsewhere

- `makePair({ kind: 'print', d: 20, p: 5, len: 40, nutH: 16, gap: 0.25 })` makes a screw and its nut with a screw mate. `makeTrain({ how: 'stack', teeth: '16, 48, 16, 48', m: 1.5 })` makes gears on a plate with pins, already mated; `how: 'planet', zs: 18, zp: 18, np: 3` a planet set, `how: 'bevel', teeth: '20, 40', ang: 90` a bevel pair, `how: 'rack', zw: 20, rl: 100` a wheel with its rack. Both give what they worked out in `say`, and throw when the numbers cannot work.
- `holesThrough([{ on: 'Cover', at: [20, 0, 6] }], { std: 'M5', last: 'tap' })` drills through every part under that spot: a clearance hole, and a thread in the last one. `cutWith('Knob', { gap: 0.25 })` cuts the shape of one component out of its neighbours. Both live in the assembly (`asm.acuts`), not in the parts; `cutsIntoParts(id)` makes them real steps.
- Steps for reference: `axis` (used as `axis: 'ax:ID'` in a circular pattern) and `csys` (used as `on: { plane: 'ID' }`). `fround` makes the picked end of a wall half round.
- Own properties: `props` of the project is the list of names, `props` of a part holds the words. `{mass}`, `{size}`, `{bar}` (the smallest round bar it comes out of), `{material}` or `{variable}` in the words are filled in.
- `compare('part', 'other', { how: 'as' | 'mid' | 'best', tol: 0.1 })` measures how far two skins are apart, both ways round.
- `toSteps('part')` reads an imported solid and gives the steps it would make, with `same` in %. Nothing changes until `{ replace: true }` or `{ replace: 'new' }`.

## Configurations in a file

`doc.configs` is a list of `{ "name": "As cast", "vars": { "L": "40" }, "off": ["ids of steps that are off"] }`, and `doc.cfg` is the one that is open, by its name or its number from 0. `"from": "As cast"` makes one follow another; `"own": { "vars": [], "off": [] }` names what is its own. `doc.newOff: true` keeps new steps out of the others. `pr` holds material, colour and part number when the part has `perCfg: true`.

## Holes

`kind` is `simple`, `cbore`, `csink`, `tap`, `ttap`, `slot`, `cbslot`, `csslot`, `port` or `stack`. A stepped hole (`stack`) takes `steps: [{ d, d2, h }]` from the face down; `d2` makes a cone, and the last step needs no `h`. For a tap: `tsize`, `dd` (own drill), `tgo` (`full`, `2d`, `typed` with `tdep`), `tcl` (class, for the drawing). `ns`, `uh` and `fsd` are countersinks at the entry, under the head and on the far side (`fsd` and `fsteps` count only for a hole that is not blind). A port takes `pass` and `passd` for a passage below it and `sf`, `sfd` for a spotface. The bottom of a blind hole: `tip: false` flat, `true` a drill point (`tipa` its angle, blank = 118), `'ball'` round. `dto: 'point'` measures `depth` to the tip, left out to the full diameter.

## Tests

`node tests/run.mjs` runs the cases in `tests/cases.mjs`, each with a result worked out by hand. Add one there with every new command or step.

## Checking a file first

`PartStudio.validate(json)` changes nothing and gives `[{ level, path, problem, fix }]`. `load(json)` refuses a file with mistakes unless you pass `{ force: true }`. Opening a file by hand is more forgiving: it repairs what is clear and says what it could not use.

## Without a screen

```
npm i playwright && npx playwright install chromium
node tools/ps-run.mjs project.partstudio.json out/ --set Plate.bx=15 --kinds stl.zip,step,3mf.zip,svg,pdf,json --views iso,front
```

It opens the project, builds it, writes `check.json`, the files and pictures, and ends with 0 (all good), 1 (something to fix) or 2 (not opened).

## What the check cannot tell

Shape only. Strength, vibration, buckling and heat are a question of their own: `stress({ hold: [{ at: [[x, y, z]] }], load: [{ kind: 'force', v: 500, dir: '-Z', at: [[x, y, z]] }] })`, where every `at` is a spot on a face. Read its `checks`: they say whether the numbers have settled. `read: [[x, y, z]]` gives at spots on the outside the stress (von Mises), the largest pull, push and shear, the stress along `x`, `y` and `z` (minus is squeeze), the shear `xy`, `yz`, `zx`, and the movement; `most` has the lowest and highest of each. A support may sit on an edge, `{ edge: [[x, y, z]] }`, or on a line across a face, `{ line: [{ on: [x, y, z], z: 300 }] }`; `how: 'slide'` lets an edge move only along itself, `stop: 'Z'` or `'XY'` stops only these directions. So a beam on two supports is `hold: [{ edge: [[0, 0, 0]] }, { edge: [[200, 0, 0]], stop: 'Z' }]`. A spot takes all faces that go on smoothly into each other; `one: true` takes only that one. “Can it be put together” moves parts in straight lines: snaps, bayonets and things that are bent or glued in are reported as stuck.

A large assembly is drawn with fewer triangles by itself: from 60 different parts or 150 components on a phone, 180 or 450 on a computer. `largeAssembly()` says how heavy it is, `largeAssembly(true)`, `(false)` or `('auto')` chooses; in a file it is `settings.light: 'on' | 'off'`. Only the picture changes. Everything that is measured, weighed, drawn or saved uses the exact solid, and components with `hide: true` are not even built.

Several sizes at once: `setVars('shared', { wall: 2.4, gap: 0.3 })` builds one time. Only parts that use a changed size are built again. `open('Housing', { config: 'Short' })` opens a part, `configuration('Gear 2')` switches the assembly. `drawing({ every: true, auto: true })` gives every part a sheet with sizes. To look for clashes along a movement, use `interference({ moving: true })`, see below.

What runs into what while a machine moves: `interference({ moving: true })`. `drive` is the component that is turned, or the `id` or name of a mate with a way of its own; `from` and `to` are in degrees from where it stands, or in mm of the mate; `steps` is the number of places at first (`step`: how far apart). Left out, the app takes the motor of the last motion study or what takes most parts along, and one full cycle or the whole way of a slide. Where parts come near each other it looks closer by itself: `every` and `finest` in the answer say how close. `pairs` has `from`, `to` and `worst` with `deep` (mm) and `volume` (mm³) there, and `times` when it happens more than once; `alsoWhereItStands` is what overlaps before anything moves, `onlyTouch` how many pairs came so close that the exact solids had to say. Less than about 0.05 mm deep may not turn up. Nothing is moved by it.

What a machine does while it runs: `motionStudy({ turn: 'Crank', rpm: 600, follow: 'Piston', load: { on: 'Piston', force: 50 }, hits: true })` gives the torque and power of the motor, the speed and acceleration of what is followed, the force in every joint and what runs into what. With `mate: 'Boom cylinder', time: 3` a mate is moved from end to end instead. Several loads go into `loads: [ … ]`, a spring among them as `{ spring: 2, free: 40, from: { on: 'Lever', at: [70, 0, 5] }, to: { on: 'Base', at: [120, 0, 10] } }` (N/mm and mm, places in the axes of each component, `damper` in N·s/mm); a force acts at the centre of mass, or where `at: [x, y, z]` says (in the axes of its component); `friction: 0.1` is the coefficient in all joints, threads too: the mean radius of a thread comes from the round face that the screw mate holds, or from `rub` in the mate. `mu` and `rub` in any mate (`addMate`, `setMate`) are a coefficient and a mean radius of its own, such as `{ mu: 0.1, rub: 30 }` for a collar that turns on a face. Parts need a material, or they count as without mass. With `table: true` every row also has `joints`, the force in each mate of the list `joints` at that place. Speeds and forces come from the places before and after: for a linkage that turns all the way they are within about 1 in 10 000, but close to a dead centre, where everything changes within one step, they can be off by 1 % and more. Take a shorter way there. The motor can follow a law instead of a steady speed: `law: { table: [[0, 0], [2, 90], [5, 0]], stops: true }` (seconds, then degrees or mm; `stops` rests at every row, without it the movement is smooth) or `law: { formula: '90*sin(180*t)', time: 2 }`.

Several motors, one after the other or at once: `timeline({ motors: [{ mate: 'Clamp way', to: 45, seconds: 2 }, { mate: 'Slide way', to: 50, seconds: 1.5, steady: true }, { id: 'feed', mate: 'Feed', to: 12, seconds: 3 }, { mate: 'Spindle', rpm: 600, seconds: 4, after: 'Slide way' }], at: [0, 2, 5], follow: 'Slide', hits: true })`. `after` takes the `id` or the number of another motor in the list (left out: the one before it), `start` a time. Every moment is solved with all mates and all motors together; `stopped` says from which second and because of which mate that does not work any more. Parts with an `addContact` go along when they are pushed, and `stopped` also names two parts that block each other. The timeline stays in the project (`asm.timeline`), and the film recorder can record it.

A point that runs along a path: `addMate('path', 'Car: origin', 'Track: edge at 30, 0, 11', { off: 50, turn: true })` takes the run of edges that goes on smoothly from that place, `'Track: sketch Way'` a line in a sketch. `off` is the length from its start in mm, `pct` a percentage, neither lets it run freely; `turn: true` turns the part with the path, `turn: 'keep'` keeps its direction. It can be a motor on the timeline.

A spring that gets shorter and longer with the machine: `followSpring('Spring', 'Valve: bottom')`. Mate its near end as usual; the far end stays on that face. What is drawn changes its length, while weight, drawings and exported files keep the drawn one. The answer has the length now and, for a coil of round wire, its rate in N/mm and its force. `followSpring('Spring')` ends it. In a motion study these springs push by themselves (`followingSprings` in the answer, `springs: false` leaves them out).

Parts that push each other: `addContact(['Cam', 'Follower'])`. The first one pushes, the others are pushed and need exactly one way left to move by their mates, one slide or one turn; if they have more, the answer says so and which mate would help. `back: { Follower: 'weight' }` says what brings a pushed part back: `weight` (down is −Z), `{ how: 'spring', dir: [0, 0, -1], f: 5, k: 2 }` (the way it pulls in the axes of that part, for a turning part the axis it turns about; f in N and k in N/mm, or N·mm and N·mm/°, only for the motion study) or `none`, such as a slotted wheel that stays where it was pushed. Left out, the likely one is found. For a slide and its stop name both in `pushes`. From then on `turn()`, dragging, Play and `motionStudy()` take the pushed parts along: the lift is right within a few thousandths of a millimetre, `turn()` says `stopped: … Stuck: Wheel and Pawl block each other` where there is no way on, and the study tells how strong a spring has to be (`contact[].springNeeds`) or whether the part lifts off (`contact[].leaves`). It is quasi-static and without friction. In a file it is `asm.contacts: [{ id, parts: ['c', 'f'], back: { f: { how: 'weight' } } }]`. `removeContact(id)` takes it away.

Which sizes are best: `trySizes({ sizes: { rib: [3, 4, 5], 'Plate: height (Z)': [6, 8] }, stress: true, safety: 2 })` builds every mix, runs the stress check that the part has (make it first with `stress({ …, keep: true })`) and names the lightest one that is strong enough. `use: true` takes it over.
