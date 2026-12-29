// Offline cache. Change V with every release, or phones keep the old version.
const V = 'part-studio-34';
const SHELL = ['./', 'index.html', 'app.js', 'brep.js', 'curves.js', 'glyphs.js', 'dims3d.js', 'defs.js', 'desk.js', 'holes.js', 'standards.js', 'cylinder.js', 'vise.js', 'reducer.js', 'asmx.js', 'mates.js', 'mateui.js', 'subs.js', 'collide.js', 'measure.js', 'shape.js', 'section.js', 'mesh.js', 'printbox.js', 'flib.js', 'shelf.js', 'anchor.js', 'lint.js', 'apart.js', 'agent.js', 'fullcheck.js', 'sheet.js', 'inspect.js', 'split.js', 'area.js', 'sheetmetal.js', 'flat.js', 'film.js', 'tol.js', 'flex.js', 'bring.js', 'tidy.js', 'hands.js', 'lib.js', 'ai.js', 'recog.js', 'ring.js', 'fea.js', 'stress.js', 'units.js', 'dwg.js', 'io.js', 'kernel.js', 'sketch.js', 'solver.js', 'viewer.js', 'soft.js', 'worker.js', 'step-worker.js', 'manifold.js', 'manifold.wasm', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png',
  'vendor/three/three.module.js', 'vendor/three/three.core.js', 'vendor/three/addons/controls/OrbitControls.js', 'vendor/three/addons/environments/RoomEnvironment.js', 'vendor/three/addons/utils/BufferGeometryUtils.js',
  'vendor/occt/index.js', 'vendor/occt/types.js', 'vendor/occt/xcaf-document.js', 'vendor/occt/png.js', 'vendor/occt/svg.js', 'vendor/occt/views.js', 'vendor/occt/font5x7.js', 'vendor/occt/occt-wasm.js', 'vendor/occt/occt-wasm.wasm.gz',
  'fonts/ibm-plex-sans-latin-400-normal.woff2', 'fonts/ibm-plex-sans-latin-500-normal.woff2', 'fonts/ibm-plex-sans-latin-600-normal.woff2', 'fonts/ibm-plex-mono-latin-400-normal.woff2', 'fonts/ibm-plex-mono-latin-500-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('part-studio-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => { const hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return hit; const r = await fetch(e.request); if (r.ok && /occt-import-js/.test(e.request.url)) c.put(e.request, r.clone()); return r; }));
});
