# Part Studio

Browser-based parametric CAD for 3D printing. Runs entirely in the browser; nothing is uploaded.

Open it at https://harsh3261.github.io/part-studio/ — or download `PartStudio-offline.html` and open it in Chrome or Edge on a computer to use it with no internet.

- PC screen: tool tabs, feature tree with nested sketches and a rollback bar you drag, settings, configurations and mass panels, view tools with five display styles, right-click menus, a shortcut box (S) and command search (Ctrl+K). A phone gets its own simpler screen; both open the same project
- Every change shows on the model straight away. OK keeps it as one undo step, Cancel puts everything back. Drag the arrow to set a depth
- Extrude and cut: blind, through all, up to next, up to a vertex, up to a surface, offset from a surface, mid plane, both ways, a second direction, start offset, draft, thin walls
- Holes: plain, counterbore, countersink, straight and tapered tap, slots and hydraulic ports, for metric and inch screws, with close, normal and loose clearance; add more by clicking the face
- Threads: metric coarse and fine, UNC, UNF, UNEF, UN, G, NPT, BSPT, trapezoidal, Acme and custom
- Materials: printing filaments, 40 engineering grades and your own, with mass, centre of mass and finish. A value that two sources did not confirm is left blank
- Configurations with a size table: one row per size, paste from a spreadsheet
- Double-click a feature to open it, in a part or an assembly. Click any size on the model or in a sketch to change it
- Work on the model: tap a face or edge for its tools, sketch on any flat face or plane, tap or drag a dimension to change it
- Mates: tap two faces, edges or corners and the part moves there at once; only the mates that fit are offered, and the panel says what the part can still do. Coincident, concentric, distance, angle, parallel, perpendicular, tangent, lock, width, symmetric, hinge, slot, gear, rack and pinion, screw; limits on distances and angles; the assembly's planes, axes and origin
- Sketch relations: horizontal, vertical, coincident (point, line, circle, arc or axis), midpoint, collinear, parallel, perpendicular, tangent, equal, concentric, coradial, symmetric, fix; centre lines and construction geometry
- Assembly configurations, exploded views with steps and Play, spur gears
- Drawings with many sheets, balloons, automatic dimensions, movable views, tolerances and datums tied to the geometry
- Gear reducer example (File menu): 45 components, 65 mates, 10 drawing sheets. Made-up sizes, no strength or life check
- Text; a face's outline as the profile, with offset (convert and offset entities)
- Sketcher with lines, arcs, splines, slots, polygons, relations, driving dimensions, convert edges, offset, mirror and circular copies
- Reference planes (moved, tilted, half way between two faces, or through an axis), draft from any flat face, ribs, end-to-end varying fillets, patterns about X, Y or Z that can repeat several steps together
- Twisted and shaped extrusions with sizes on the way up, solid or hollow: vases, lamp shades, knobs
- Fillet or chamfer an edge, one outline or all edges of a face with one tap; a hole tapped at a round edge goes to its middle
- Drawings as real PDFs: lines and text, sharp at any size, searchable
- Compare two parts, or a part with a STEP or STL file: a colour map of the difference, with a best fit for scans
- Turn an imported solid into steps with named sizes, and see how much of it came back
- Screw and nut, and gear trains, made in one go with their mates
- Configurations that follow each other: as cast and as machined in one file
- Library: 24 ready-made pieces (screw posts, keyhole hangers, vents, cable clips, snap arms, hinges and more) with sizes to change, and your own: save any steps as a piece and put it on any face of any part
- Full check: size, open edges, loose pieces, thin walls, overhang, overlaps and mates in one report, on the screen or as JSON
- Can it be put together? Takes an assembly apart in straight moves and gives the order, or says what is trapped and by what. The order can become the exploded view
- For AI helpers and scripts: every step as a command, strict file checking with exact places, mates written in words, and a runner without a screen. See AGENTS.md
- Measure: one thing for its own size, two for how they relate (between faces, hole to face, angle; round things from their centre, near side or far side), with X, Y and Z and a list of what you measured before, more to add them up. Keep a measurement on the model and it follows every change
- Smart dimension on the model: type the size you want and the app finds the feature size or variable behind it, or moves the face itself
- Subassemblies, and other projects brought in as one. Let the parts inside move and a gearbox turns the machine around it. Swap a part and its mates move over; parts can stop where they touch while dragged
- Move or delete a face, also on imported parts; save a flat face as DXF with true arcs
- Boxes show their number, with the formula behind it one tap away; decimals for lengths and angles; sizes set by others show in brackets
- The part shows behind the sketch you are drawing
- Drawings with exact visible and hidden lines, hatched sections, detail views, placed dimensions with tolerances that follow the model and turn red when their feature is gone
- Work on the drawing itself: Smart Dimension for lengths, diameters, radii, angles, centre lines and arcs; read any distance without placing it; stacked and ordinate sizes from one point
- Views of any kind on a sheet: sections along a line, slanting or stepped, views square to an edge, details, views from any side or as the model stands in the window. Each view has its own name, size, hidden lines and shading, can be cut open in one place (half, quarter, box or circle) or broken in the middle
- Title block you can change box by box, with your logo, saved on the device for every project; revision table; hole table; weld symbols; a cut list for welded frames; tolerance frames with material conditions, projected zones and a second line; numbered sizes with an inspection sheet and CSV
- Sheet metal: walls bent up along edges, a flat pattern with bend lines and K-factor, saved as DXF
- Fill a face with holes in a honeycomb, grid or rings; split a part in two with pins and holes to join it; letters that follow a round face
- Standard parts for assemblies: screws, nuts, washers, ball bearings, bearing units, taper bushes, retaining rings, O-rings. Sizes that two sources did not confirm are left out
- Stress check for parts and assemblies: strength, vibration, buckling and heat, with ten-node pieces that follow the true curved faces. Supports that hold, slide or turn; forces, pressure, moments, pins, own weight, spinning, temperature. Every question is asked twice, with smaller pieces where the first answer was in doubt, and the panel says whether the numbers had settled
- Record a video of the 3D window: on a turntable, while a mate moves, while the exploded view comes apart, or while you work
- Keys and mouse of the CAD program you are used to; display styles, and a list of what to show: planes, axes, origins, sketches, sizes, relations
- Drag a part and it moves the way its mates allow
- Mate limits with a slider and Play; variables shared by every part; tapped holes with thread callouts; trim; hold a finger on the model for an aiming crosshair
- Hydraulic cylinder example (File menu): 9 parts, 19 mated components, resizes from four numbers. Example proportions only, not a design
- Feature tree with step-by-step build history: back, forward and play
- Phone layout with the model always in view; sketch by dragging or tapping, with a magnifier
- Unit systems at the bottom of the window: MMGS, MM KG, CGS, MKS, IPS, FPS, with mass in grams, kilograms or pounds. Switching keeps real sizes; type `1in`, `3/4"` or `10mm + 1/8in` in any size box
- Tolerances in the model: double-click a size and give it ±, + and −, limits, MIN, MAX, basic, or a fit such as H7 (ISO 286-2, sizes to 500 mm). They follow onto the drawing, the hole callouts and the inspection sheet
- Views in third angle or first angle, with the matching sign in the title block
- Three ways to write sizes on a drawing (ISO, ANSI, DIN), with decimal comma, number above or in the line, arrow style, arrows inside or outside, and a diameter shown with one arrow, two arrows or as a length
- A sheet for every part with one tap; an exploded view on the assembly sheet; gears drawn in the sketcher; OBJ, STL, 3MF, STEP and DXF out
- Transparency with a slider for a part or one component. Choose a step and what it made lights up: the shape it adds or cuts, or the faces of a fillet, draft or shell
- Hide, transparent, isolate, suppress and fix components; linear and circular component patterns; mass and centre of mass
- Convert entities keeps the copied outline linked to the face it came from
- Coloured, hatched section view; see-through view; look straight at a face; balloons and second-unit dimensions on drawings
- Print plates: parts laid flat on the chosen printer, one plate per material
- Mini bench vise example for a 180 mm printer (File menu). Not strength-tested
- Exact geometry (OpenCascade): true arcs, cylinders and curves; volumes and sizes are not limited by a mesh
- Sketch constraints and driving dimensions linked to variables; configurations (variants) per part
- Fillet and chamfer on straight and curved edges, picked edges follow size changes; sweep (pipes, coils) and loft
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

## Where the numbers come from

`standards.js` is generated by `tools/import-standards.mjs`. Threads and ports come from the tables in SPC Tools. Tap drills, clearance holes, screw heads and materials come from `tools/sizes/`, which lists the sources of every value and what was left blank because two sources did not agree. Check a value against the standard before you make a part from it.

Part Studio is an independent project. It is not connected to or endorsed by any CAD company.
