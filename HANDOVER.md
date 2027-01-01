# How Part Studio hands a part over

Part Studio designs. Machining Studio makes programs for lathes and mills. Both are plain web pages at the same address (`harsh3261.github.io`), so in one browser they share one store. A part goes across without a file and without the net.

1. In Part Studio: Evaluate, Send to Machining Studio (or `await PartStudio.toMachining('Name of the part')`).
2. The part is laid down in the browser's own store (IndexedDB): database `studio-handover`, version 1, table `parts`, key `id`.
3. `../machining-studio/#part=<id>` opens in a new tab and picks it up there.

If Machining Studio cannot be reached, Part Studio saves a STEP file instead.

## What a parcel holds

All lengths are in mm, whatever the part was drawn in. Angles are in degrees, weights in g, densities in g/cm³.

| Name | What |
|---|---|
| `id` | the key |
| `form` | 1. A later form adds things; a reader that knows a lower number says so |
| `at` | when, as an ISO time |
| `app`, `version`, `kind` | `part-studio`, its version, `part` |
| `key` | which part it is. It stays the same each time this part is sent |
| `sum` | a short sum over how the part is built. Another sum: the part was changed |
| `name`, `partNo`, `project`, `drawnIn` | words; `drawnIn` is `mm`, `cm` or `in` |
| `step` | the exact shape, a Blob with STEP text, lengths in mm. Threads are plain cylinders in it; `holes` and `outside` say where they are |
| `box` | `{ min, max, size }`, three numbers each |
| `volume`, `area` | mm³ and mm² |
| `material` | `{ name, density }`, or null when none was chosen. Where they are known also `family` (Steel, Stainless, Cast iron, Aluminium, Copper alloy, Titanium, Plastic, Rubber, Printing filament), `yield` and `strength` in MPa, and `state` they hold for, such as Cold drawn |
| `mass` | g, or null |
| `bar` | the smallest round bar it comes out of, nothing added: `{ d, length, axis }` |
| `holes` | see below |
| `patterns` | holes that belong together, see below |
| `outside` | threads on the outside: `{ thread, d, at, along, length, step }`, and where the thread is in the tables `pitch`, `major`, `series`, `hand: 'left'`. `at` is where the thread starts, `along` the way it runs |
| `limits` | sizes with limits: `{ step, size, value, min, max }`, with `diameter`, `radius` or `angle` when it is one, `fit` such as H7 when it was given that way. `min` or `max` is null when there is none. Since version 58 also `where`, and sizes that got their limits on the drawing and not in the model: they have an empty `step`, `from: 'drawing'`, `sheet`, and in `words` what the sheet reads |
| `drawing`, `finish`, `geometry`, `datums`, `general`, `edges`, `notes`, `treated`, `props`, `loose`, `drawn` | what the drawing says, since version 58. See For Machining Studio |
| `chamfers`, `rounds`, `keyways`, `flats`, `warnings` | read off the solid, since version 58. See For Machining Studio |

One hole: `{ at, out, d, through, depth, step }` and, where there is one, `thread`, `threadDepth` (null: as deep as the hole), `counterbore: { d, depth }`, `countersink: { d, angle }`, `fit`. `at` is the middle of the mouth, `out` points out of the metal. For a tapped hole `d` is the drill. `depth` is to the end of the full diameter, null for a through hole.

Since version 58 also, where there is one: `min`, `max` (limits of `d`, in mm), `pitch`, `major`, `series` and `class` of the thread, `hand: 'left'`, `tapered`, `port`, `drill` (a drill by its name, such as #7), for a blind hole `bottom`: `flat`, `point` with `point` its full angle, or `round` (flat is also what a hole gets when nobody chose, so ask before planning a flat bottom), `steps: [{ d, to, depth }]` from the mouth down for a stepped hole (`to`: a cone ends at this Ø; the last `depth` is null when it goes through), `farSteps` the same from the far side, such as a counterbore there, and `farCountersink: { d, angle }`.

One entry of `patterns`: `{ step, pattern, holes }`. `holes` are numbers in the list `holes`, from 0. `pattern` is the name of the step that made the copies. `circle: { d, middle, axis }` is there when they stand evenly on a circle, `row: { step, along }` when they stand evenly on a line.

Holes that were drawn as plain cuts are not in the list. The STEP file has them.

## News

Both pages may listen on `new BroadcastChannel('studio-handover')`:

- `{ type: 'part', id, key, sum, name }`: a part was laid down
- `{ type: 'changed', key, sum, was }`: a part that had been sent was changed since. A program made from `was` is out of date
- `{ type: 'drawing', key, sum, drawn, was }`: the part is the same, but its drawing says something else now, such as another finish. `was` is the `drawn` that was sent. Moving a sign about on the paper is no news

## For Machining Studio

What each new name is good for. All of them may be missing (a parcel of an older version) or null (nothing was said), and nothing that was there before has changed its meaning: `form` is still 1.

**Where: how a face is named.** Whatever belongs to a face has `where`: a list of faces, mostly one, or null. Null means that the sign could not be tied to a face with certainty. Then `why` says the reason, and the words are all there is: show them to the person, do not pick a face. One face is

```js
{ face: 3, kind: 'cylinder', at: [-7.63, 9.901, 60], out: [-0.61, 0.792, 0], axis: [0, 0, 1], middle: [0, 0, 60], length: 20, radius: 12.5, hollow: false, area: 1570.8 }
```

- `at` is a spot inside the face, on the exact surface, `out` the way the face looks there, out of the metal. To find the face in a STEP file that was read into triangles, take the face with a triangle nearest to `at` whose normal agrees with `out`.
- `kind`: `plane`, `cylinder`, `cone`, `sphere`, `torus` (a rounded edge that runs round) or `free`. `radius` in mm; for a torus the radius of the rounding, and `ring` that of the circle it runs along; for a cone `angle`, the full angle in degrees. `axis` and `middle`: its axis, and the spot on it half way along the face. `hollow: true`: a bore, `false`: the outside of a shaft.
- `face` is a number for comparing: two entries with the same number speak about the same face, so Ra 0.8 and k6 on one seat are found together. In the files tried, it was also the place of the face in the STEP file, counted from 0. Rely on `at` and `out`.
- Several faces in `where`: a slot in the middle of a level face leaves two; a width goes between two sides; a bore is cut in two by a pocket.
- `of` says what is meant: `face` the surface itself, `axis` the axis of this round (the sign stands under a diameter), `middle` the middle between the two faces.

**`drawing`**: `{ sheets, names, revision, say, leftOut }`. `sheets: 0`: there is no drawing of the part, then nothing below says anything. With several sheets everything is put together, and each entry carries the number of its `sheet`. `say` is a sentence to show. `leftOut`: sheets that show another configuration.

**`finish`**: `{ general, marks, treatment }`.
- `general` holds for every face without a sign of its own, null when none was given. `others` in it: another sheet says something else, so ask.
- `marks` are the signs on faces: `{ param: 'Ra', value: 0.8, unit: 'µm', um: 0.8, cut, words, sheet, of, where }`. Use `um`, the value in µm whatever the sheet is in. It is null where the unit is not certain, such as 3.2 on a sheet in inches, or where the sign holds only words. `param` is null when only a number was written; most shops mean Ra. `limit: 'max'`, `second` (a second value under the first) and `grade` (N7) are there when written.
- `cut: true` metal has to be cut away there, `null` any way will do, `false` no metal may be cut away. Leave such a face as it is.
- `method` such as ground, in the words of the drawing: the face gets a last pass of that kind. `leave`: mm to be left on for it. `lay`: the way the marks run, as the sign has it (`=` along the view, `⊥`, `X`, `M`, `C` round the middle, `R`, `P`). `allRound`: for the whole outline seen in that view, of which `where` names only the face pointed at.
- `treatment`: words of the title block that are no roughness, such as Black anodise. A coating makes the part thicker.
- For a finishing tool: take the mark whose `where` holds the face, else `general`. From `um` and the nose radius the feed can be worked out, from `min` and `max` of the same face in `limits` the size to aim at.

**`geometry`**: tolerance frames, `{ kind, sign, value, datums, zone, modifier, words, sheet, of, where }`. `kind` is position, flatness, straightness, circularity, cylindricity, profile of a line, profile of a surface, perpendicularity, parallelism, angularity, concentricity, symmetry, circular runout or total runout. `value` in mm. `zone`: `round` (Ø) or `ball`. `modifier` and the one in `datums: [{ letter, modifier }]`: M, L, S, P, F, T or U, the letter in the ring. `refines: true`: the second line of the frame before it. `all: 'round'` or `'over'`. Runout, concentricity and a datum on another round face say which faces have to run about one axis.

**`datums`**: `{ letter, of, where, sheet }`. These are the faces to hold or to touch off from.

**`general`**: the general tolerance, `{ words, from, standard: 'ISO 2768', sizes: 'm', shape: 'K' }`, or `plusMinus` (mm) and `plusMinusAngle` (degrees) where the words give one number. `sizes` is the class f, m, c or v, `shape` H, K or L. It holds for every size that is not in `limits`. When only `words` is there, they could not be read further. `from` is the title block or the notes; `others` as above.

**`edges`**: what is said about breaking edges, `{ words, size }` or `min`, `max`, in mm. Only words, such as Deburr: no number was given.

**`notes`**: every line of notes, `{ words, sheet }`. A note with an arrow has `where`, such as Knurl or Keep clean.

**`treated`**: a length marked on the drawing, `{ words, from, to, where }`, such as Hardened 55 HRC. It lies on the face between the two spots.

**`props`**: the part's own properties as written by the person, name and words, such as Heat treatment.

**`chamfers`**, **`rounds`**, **`keyways`**, **`flats`**: things a shop calls by name. They are read off the finished solid, so it does not matter how they were drawn, and they are there without a drawing too. What is not clear beyond doubt is left out, so an empty list does not promise that there are none. `step` is the name of the step that made it.
- `chamfers`, one entry an edge: `{ step, size, angle, legs: [a, b], where }`. `size` is how far it goes along the first face, `angle` in degrees what it makes with that face, so 1 and 45 is 1 × 45°. On a round the first face is the round itself: `d` its diameter, `outside: false` the mouth of a bore. Along a straight edge: `from` and `to`, the ends of the sharp edge that was there, and `between`, the two faces. `inside: true`: it fills an inner corner. The countersink of a hole is told with its hole.
- `rounds`, one entry for each radius of a step: `{ step, radius, inside, count, where }`. The smallest one with `inside: true` limits the tool.
- `keyways`: `{ step, on: 'shaft' | 'bore', d, width, depth, length, ends, middle, along, out, where, walls }`. `d` is the round it is cut into, `depth` is measured from that round on the middle line, `middle` is the spot on the round over the middle of the floor, `out` the way the floor looks. `ends`, in the order of `along`: `square`, `round` (an end mill), `cutter` (a disc cutter ran out) or `open`. `beside`: mm beside the axis, when it is not in the middle. `spline: 12`: one of 12 alike round the same axis, so the whole is a spline and no key goes in.
- `flats` on a shaft: `{ step, d, depth, height, width, length, middle, along, out, where }`. `height` is from the axis, `across` the size over two flats that face away from each other.

**`warnings`**: what the part itself warns of today, `{ step, words }`, such as a corner radius that had to be made smaller or a wall as thin as paper.

**`loose`**: signs that could not be tied to a face, `{ words, sheet, why }`, all in one list to show.

**`drawn`**: a sum over what the drawing says, as `sum` is over the shape.

All words come from a person's drawing: show them as text, never as HTML.

## Picking it up

```js
const store = () => new Promise((ok, no) => { const r = indexedDB.open('studio-handover', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('parts', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const id = new URLSearchParams(location.hash.slice(1)).get('part'), db = await store();
const part = await new Promise((ok, no) => { const q = db.transaction('parts').objectStore('parts').get(id);
  q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
db.close();
const step = await part.step.text();   // the same as a STEP file opened by hand
```

Create the table with exactly this name and key: whichever page opens the store first makes it. Close the database after use, so that the other page is never kept waiting. The eight newest parcels stay, and only the newest of each part.

## What it does not do

It says how the part should be, not how to make it: no speeds, no feeds, no order of work. A sign on a corner between two faces, on the rim of a chamfer, on a picture or on a flat pattern is not tied to a face. Limits of straight sizes in the model know their two faces only when the size stands on the drawing. On an iPhone, a page kept on the Home Screen has a store of its own; there the STEP file is the way across.
