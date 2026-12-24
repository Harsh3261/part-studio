# Part Studio

Browser-based parametric CAD for 3D printing. Runs entirely in the browser; nothing is uploaded.

Open it at https://harsh3261.github.io/part-studio/ — or download `PartStudio-offline.html` and open it in Chrome or Edge on a computer to use it with no internet.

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
