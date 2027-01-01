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
| `material` | `{ name, density }`, or null when none was chosen |
| `mass` | g, or null |
| `bar` | the smallest round bar it comes out of, nothing added: `{ d, length, axis }` |
| `holes` | see below |
| `outside` | threads on the outside: `{ thread, d, at, along, length }`. `at` is where the thread starts, `along` the way it runs |
| `limits` | sizes with limits: `{ step, size, value, min, max }`, with `diameter`, `radius` or `angle` when it is one, `fit` such as H7 when it was given that way. `min` or `max` is null when there is none |

One hole: `{ at, out, d, through, depth, step }` and, where there is one, `thread`, `threadDepth` (null: as deep as the hole), `counterbore: { d, depth }`, `countersink: { d, angle }`, `fit`. `at` is the middle of the mouth, `out` points out of the metal. For a tapped hole `d` is the drill. `depth` is to the end of the full diameter, null for a through hole.

Holes that were drawn as plain cuts are not in the list. The STEP file has them.

## News

Both pages may listen on `new BroadcastChannel('studio-handover')`:

- `{ type: 'part', id, key, sum, name }`: a part was laid down
- `{ type: 'changed', key, sum, was }`: a part that had been sent was changed since. A program made from `was` is out of date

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

It says how the part should be, not how to make it: no speeds, no feeds, no order of work. On an iPhone, a page kept on the Home Screen has a store of its own; there the STEP file is the way across.
