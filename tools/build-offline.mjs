// Makes PartStudio-offline.html, one file that works with no internet. Run: npx esbuild must be available (npm i esbuild), then node tools/build-offline.mjs
import { build } from 'esbuild'; import fs from 'fs';
const b64 = f => fs.readFileSync(f).toString('base64'), js = s => JSON.stringify(s).replace(/<\//g, '<\\/');
const alias = { three: './vendor/three/three.module.js', 'three/addons/controls/OrbitControls.js': './vendor/three/addons/controls/OrbitControls.js', 'three/addons/environments/RoomEnvironment.js': './vendor/three/addons/environments/RoomEnvironment.js', 'three/addons/utils/BufferGeometryUtils.js': './vendor/three/addons/utils/BufferGeometryUtils.js' };
const path = await import('path'); const plug = { name: 'three', setup(b) { b.onResolve({ filter: /^three/ }, a => ({ path: path.resolve(alias[a.path]) })); b.onResolve({ filter: /^(module|fs|path|url|node:.*|worker_threads)$/ }, a => ({ path: a.path, external: true })); } };
const run = async (entry, format) => (await build({ entryPoints: [entry], bundle: true, minify: true, write: false, format, target: 'es2022', plugins: [plug], define: format === 'iife' ? { 'import.meta.url': '"https://offline.invalid/app.js"' } : {}, logLevel: 'error' })).outputFiles[0].text;
const worker = `self.__WASM_B64="${b64('manifold.wasm')}";self.__OCCT_KERNEL_B64="${b64('vendor/occt/occt-wasm.wasm.gz')}";` + await run('worker.js', 'iife');
const step = `self.__OCCT_B64="${b64('occt-import-js.wasm')}";` + fs.readFileSync('occt-import-js.js', 'utf8') + '\n' + fs.readFileSync('step-worker.js', 'utf8');
let h = fs.readFileSync('index.html', 'utf8').replace(/<script type="importmap">.*?<\/script>/s, '').replace(/<script id="early">.*?<\/script>\s*/s, '').replace(/<!--pre-->.*?<!--\/pre-->\s*/s, '').replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>/g, '').replace(/url\((fonts\/[^)]+)\)/g, (m, f) => `url(data:font/woff2;base64,${b64(f)})`);
const app = (await run('app.js', 'esm')).replace(/<\/script/g, '<\\/script');
h = h.replace('<script type="module" src="./app.js"></script>', () => `<script>window.__PS_WORKER=${js(worker)};window.__PS_STEP=${js(step)};</script>\n<script type="module">${app}</script>`);
fs.writeFileSync('PartStudio-offline.html', h); console.log((h.length / 1e6).toFixed(1) + ' MB');
