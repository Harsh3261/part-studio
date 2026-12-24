# Part Studio

Browser-based parametric CAD for 3D printing. Runs entirely in the browser; nothing is uploaded.

Open it at https://harsh3261.github.io/part-studio/ — or download `PartStudio-offline.html` and open it in Chrome or Edge on a computer to use it with no internet.

- Work on the model: tap a face or edge for its tools, sketch on any flat face or plane, tap or drag a dimension to change it
- Extrude to a depth, through all or up to a face; thin walls; text; a face's outline as the profile, with offset (convert and offset entities)
- Sketcher with lines, arcs, splines, slots, polygons, relations, driving dimensions, convert edges, offset, mirror and circular copies
- Reference planes, draft, ribs, end-to-end varying fillets, patterns about X, Y or Z
- Measure faces, edges and corners: length, diameter, angle, area, axis and centre distances
- Drawings with exact visible and hidden lines, hatched sections, detail views, placed dimensions with tolerances that follow the model and turn red when their feature is gone
- Assembly mates: coincident, concentric, parallel, angle; move parts by dragging
- Mate limits with a slider and Play; variables shared by every part; tapped holes with thread callouts; trim; hold a finger on the model for an aiming crosshair
- Hydraulic cylinder example (File menu): 9 parts, 19 mated components, resizes from four numbers. Example proportions only, not a design
- Feature tree with step-by-step build history: back, forward and play
- Phone layout with the model always in view; sketch by dragging or tapping, with a magnifier
- Millimetres and inches: switch the whole project without changing real sizes, or type `1in`, `3/4"` or `10mm + 1/8in` in any size box
- Hide, transparent, isolate, suppress and fix components; linear and circular component patterns; width, lock and screw mates; mass and centre of mass
- Convert entities keeps the copied outline linked to the face it came from
- Coloured, hatched section view; see-through view; look straight at a face; balloons and second-unit dimensions on drawings
- Print plates: parts laid flat on the chosen printer, one plate per material
- Mini bench vise example for a 180 mm printer (File menu). Not strength-tested
- Exact geometry (OpenCascade): true arcs, cylinders and curves; volumes and sizes are not limited by a mesh
- Sketch constraints and driving dimensions linked to variables; configurations (variants) per part
- Fillet and chamfer on straight and curved edges, picked edges follow size changes; sweep (pipes, coils) and loft; assembly mates (face to face, concentric)
- Feature tree with history: extrude, revolve, box, cylinder, sphere, tube, hole (ISO clearance / counterbore / countersink), printable threads (ISO metric, UNC), shell, round edges, plane cut, linear / circular pattern, mirror, scale, imported meshes
- Sketcher: lines, rectangles, circles, per-corner fillets, typed dimensions, grid and point snapping, image tracing
- Global variables and expressions in every field; mm or inch
- Assemblies with placement, explode and interference check
- Drawings: third-angle views, section A–A, shaded isometric, overall dimensions, centre marks and hole callouts, GD&T frames and datums, title block, BOM table; PDF, PNG or SVG
- BOM with quantities, material, estimated mass, filament and cost; CSV export
- Import STEP as exact editable solids, IGES and STL as meshes, DXF as sketches; export STEP (parts and assemblies), 3MF and STL
- Print fits: a fit-test part and per-printer press / snug / sliding / loose clearances; insert holes
- Print check against a chosen printer's build volume, overhang map, section view, measure

Geometry: [OpenCascade](https://github.com/Open-Cascade-SAS/OCCT) (LGPL-2.1 with exception) through [occt-wasm](https://github.com/andymai/occt-wasm) 5.28.0, unmodified; licences and source links are in `vendor/occt/`. Parts with an imported mesh, and browsers that cannot run it, use [Manifold](https://github.com/elalish/manifold) (Apache-2.0). IGES reader: [occt-import-js](https://github.com/kovacsv/occt-import-js) (LGPL-2.1). Viewer: three.js (MIT). Fonts: IBM Plex (OFL).

Change `V` in `sw.js` with every release. `node tools/build-offline.mjs` remakes `PartStudio-offline.html` (needs `npm i esbuild`).
