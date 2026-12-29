# Part Studio for AI helpers and scripts

Everything a person can build here can also be built with commands. In the page they are on `window.PartStudio`. `PartStudio.help()` gives every command with a line about it; `PartStudio.features()` gives every kind of step with its keys and usual values.

- Every command waits until the model is rebuilt and gives back plain data.
- A mistake throws an `Error` that names the exact place, such as `$.parts[0].doc.features[2].p.w: “widht” …. Did you mean “width”?`. Nothing is changed when a command fails.
- Lengths are in the unit of the part (mm unless you say otherwise), places of components in mm, angles in degrees. X is left to right, Y front to back, Z up.
- Give parts, steps, components and mates an `id` of your own: the same call made twice then replaces, it does not add.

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
const png = await A.view({ from: 'iso', cut: { axis: 'y', at: 5 } });
```

## Places a mate can hold

`"component: place"`, where the component is its id or name, and the place is one of:

| Place | What it is |
|---|---|
| `origin`, `x axis`, `y axis`, `z axis`, `xy plane`, `xz plane`, `yz plane` | The part’s own axes and planes |
| `top`, `bottom`, `left`, `right`, `front`, `back` | The outermost flat side |
| `Bore axis`, `Bore axis 2`, `Slab top`, `Slab bottom` | From a step, by its name. A number picks one of several holes |
| `face at x, y, z`, `edge at x, y, z`, `corner at x, y, z` | What lies at that point of the part |

They are kept as words in the file, so a mate holds after a size changes and after the project is opened again. The same words work in a file: `"mates": [{ "type": "concentric", "a": "i2: z axis", "b": "i1: Bore axis" }]`.

## Checking a file first

`PartStudio.validate(json)` changes nothing and gives `[{ level, path, problem, fix }]`. `load(json)` refuses a file with mistakes unless you pass `{ force: true }`. Opening a file by hand is more forgiving: it repairs what is clear and says what it could not use.

## Without a screen

```
npm i playwright && npx playwright install chromium
node tools/ps-run.mjs project.partstudio.json out/ --set Plate.bx=15 --kinds stl.zip,step,3mf.zip,svg,pdf,json --views iso,front
```

It opens the project, builds it, writes `check.json`, the files and pictures, and ends with 0 (all good), 1 (something to fix) or 2 (not opened).

## What the check cannot tell

Shape only. No strength, no wear, no heat. “Can it be put together” moves parts in straight lines: snaps, bayonets and things that are bent or glued in are reported as stuck.
