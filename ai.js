// Lets an AI helper write a project: the instructions to hand it, and a forgiving reader for what it sends back.
import { ellipse } from './skx.js';
import { WORDS, wordy } from './anchor.js';
import { DEFS, SKETCH_FIELDS, feat, partDoc, newPart, uid } from './defs.js';

const SKIP = new Set(['step', 'stl', 'fround', 'axis', 'csys', 'thicken', 'dome', 'moveface', 'delface', 'reface', 'insert', 'round']), txt = s => String(s ?? '').replace(/&shy;/g, '');
function fieldsOf(t) {
  const d = DEFS[t], out = []; for (const [k, label, kind, opts] of d.fields || []) {
    const more = { k: opts === 'dots' ? ' {"ents":[{"t":"dot","pts":[[x,y,0]]}, ...]}' : ' {"ents":[{"t":"path","pts":[[x,y,r], ...]}]}', B: ' [list of bodies]', B1: ' [a body]', BP: ' [list of bodies of that part]', S: ' [list of ids of "layout" steps above]' }[kind]; if (more) { out.push(`${k}: ${txt(label)}${more}`); continue; } if (k === '#' || kind === 'p' || kind === 'L' || (kind === 's' && typeof opts === 'function')) continue; const o = Array.isArray(opts) ? ' [' + opts.map(q => q[0] === '' ? '""' : q[0]).join(' | ') + ']' : kind === 'c' ? ' [true | false]' : kind === 'r' ? ' [id of a step above' + (t === 'mirror' ? ', or "body"]' : ']') : kind === 'P' ? ' [id of another part]' : '';
    if (!out.some(q => q.startsWith(k + ':'))) out.push(`${k}: ${txt(label)}${o}`);
  } return out.join('; ');
}
export function aiGuide(units = 'mm') {
  const steps = Object.keys(DEFS).filter(t => !SKIP.has(t)).map(t => { const d = DEFS[t], q = Object.entries(d.def || {}).filter(([, v]) => v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => `${k}=${v}`).join(', '); return `- "${t}" (${d.label})${d.sketch ? ', needs "sk"' : ''}. ${fieldsOf(t) || 'No fields'}${q ? `. If left out: ${q}` : ''}`; }).join('\n');
  const sk = {}; for (const [k, label, , opts, when] of SKETCH_FIELDS) for (const s of ['rect', 'circle', 'slot', 'polygon', 'gear', 'text']) if (when?.({ shape: s, ents: [] })) (sk[s] ||= []).push(`${k} = ${txt(label)}${Array.isArray(opts) ? ' [' + opts.map(q => q[0]).join(' | ') + ']' : ''}`);
  return `You are helping me design a part for Part Studio, a parametric CAD app that runs in the browser. Answer with one project file as JSON. I will paste it into the app (File, then Paste from an AI).

BEFORE YOU WRITE THE FILE
1. Ask me for what you do not know: what it fits onto, the sizes I measured, the material, how it is made (3D printing or machining) and the size of the print bed.
2. Say in words what touches what: which face rests on what, what slides into what, and which way it goes together. Check that nothing you add gets in the way of that. A joint, rib or clip on a face that has to sit flat is the usual mistake.
3. Leave room between parts that fit into each other. Do not guess the strength of anything that carries people or pressure: say that it needs a proper check.

THE FILE
{"v":2,"name":"My project","parts":[PART, ...],"asm":{"items":[{"part":"p1","x":0,"y":0,"z":0,"rx":0,"ry":0,"rz":0,"fixed":true}],"mates":[]}}
PART = {"id":"p1","name":"Bracket","material":"PLA","color":"#8fa7c4","doc":{"units":"${units}","vars":[{"name":"width","expr":"60"}],"features":[STEP, ...]}}
STEP = {"id":"f1","type":"box","name":"Body","op":"add","p":{"w":"width","d":"40","h":"5","x":"0","y":"0","z":"0","rx":"0","ry":"0","rz":"0"}}
- Steps are carried out from top to bottom. "op" is "add", "cut" or "intersect" (keep only what both share). The first step has to add.
- Every value in "p" is a string: a number or a formula, such as "width/2 - 3" or "2*sqrt(wall)". Put the sizes I may want to change into "vars" and use their names. Names are letters, digits and _ and are not mm, in, pi or sin.
- Lengths are in ${units}. Angles are in degrees. X is left to right, Y is front to back, Z is up. Give every step a clear name.
- An exploded view is optional: "asm":{..., "ex":[{"ids":["i3","i4"],"d":[0,0,40]}, ...]}: each step moves these components by d. Give the items an "id" for that.
- Place parts with x, y, z and the three turns (about X, then Y, then Z), in millimetres and degrees, near where they belong. "mates" can stay empty.
- A mate holds two components together by words, so it still holds when a size changes: "mates":[{"type":"concentric","a":"i2: Rod axis","b":"i1: Bore axis"},{"type":"coincident","a":"i2: bottom","b":"i1: top"}]. Before the colon is the id of an item. After it: ${WORDS}. Types: coincident, concentric, distance (with "distance":5), angle (with "angle":30), parallel, perpendicular, tangent, lock, screw (with "pitch"), gear (with "za" and "zb", the teeth of a and b).

WHERE A STEP GOES
- x, y, z move the step. rx, ry, rz turn it first. A box, cylinder and tube stand on z and grow upwards.
- A sketch lies flat with rx 0 and is extruded upwards. With rx "90" the sketch is seen from the front: its x is X, its y is Z, and it is extruded towards minus Y. With rx "90" and rz "90" it is seen from the right: its x is Y, its y is Z, and it is extruded towards plus X.
- In "revolve" the sketch x is the radius and the sketch y is the height, turned around Z.
- A "hole" goes straight down from z. For a hole through everything use "end":"all". Put more holes of the same size in "more": "20, 10; 20, -10".

TOLERANCES
A size can carry one, next to the sizes of its step: "p":{"d":"25",...,"tol":{"d":{"k":"fitv","c":"H7"}}}. The key is the name of the size. "k" is sym (with "up":"0.1" for ±0.1), dev or lim ("up":"0.1","lo":"-0.05"), min, max, fit or fitv ("c":"H7", millimetres, up to 500), basic or ref. They show on the model and on the drawing. The shape itself is built at the plain size. Give a tolerance only where I ask for one or where a fit needs it, and tell me why.

SKETCHES
"sk" is {"shape":"sketch","ents":[...]} with outlines {"t":"poly","pts":[[x,y,r], ...]} (r rounds that corner, 0 for sharp) and {"t":"circle","c":[x,y],"d":10}. Numbers here are plain numbers, not strings. Do not repeat the first point at the end. An outline must not cross itself. An outline inside another one is a hole.
More kinds of line: {"t":"path","pts":[[x,y,r], ...]} is a line left open; {"t":"spline","pts":[[x,y,0], ...]} a closed smooth curve, with "open":true an open one; {"t":"dot","pts":[[x,y,0]]} a point; the same with "txt":{"s":"No 7","h":"5","al":"left"} writes words that start there ("al" can be "center" or "right"); {"t":"cl","pts":[[x,y,0],[x,y,0]]} a centre line. An open line needs "thin" (a wall thickness) in "p" to make a solid. Repeat lines with "pats":[{"k":"cir","src":[1],"n":"6"}] (a ring round 0, 0) or [{"k":"lin","src":[1],"n":"4","d":"12","a":"0"}]; "src" counts the lines of "ents" from 0. "areas":[[x,y], ...] uses only the areas that hold these points.
One sketch for several steps: a "layout" step holds it, and each step after it has "sk":{"shape":"use","use":"id of the layout step","areas":[[x,y]]}.
Ready shapes, with string values that can hold formulas: ${Object.entries(sk).map(([s, L]) => `"${s}": ${L.join(', ')}`).join('. ')}.

ROUNDS AND CHAMFERS
Choose edges with "rule", or use "rule":"pick" with "picks":[[x,y,z], ...]: a point on or very near each edge, in part coordinates. Put them last and keep them small. Shell comes before holes and small details.

An edge can have its own size: in "picks" write {"mid":[x,y,z],...} only as the app gave it; for your own picks make one step per size.

SEPARATE BODIES
A step that adds, with "sep":true in "p", stays a body of its own, such as a lid on a box. Its name is the id of its step. Later steps work on the bodies they touch, or only on those in "only":["id", ...]. "combine" joins them, cuts one out of another ("how":"cut","main":"id","who":["id"],"keep":true,"gap":"0.2" for room to move), "movebody" moves or copies them, "bodies" takes some away. Another part can take one: a "part" step with "src":"id of the part","onlyB":["id"].

LOFTS, PATHS AND RIBS
- "loft" with "how":"many" goes through "layout" steps in "secs", each one closed outline at its own height. "guides":["id", ...] are sketches of lines that its sides pass through (every line touches every section), "mid":"id" a line for its middle, "grow":"all" lets the whole section grow with the guides.
- "sweep" with "path":"sketch" follows an open line in "psk"; the profile in "sk" stands square on its start. "thin" makes it a pipe.
- "rib" with "how":"sk" grows webs from the open lines in "psk" down to the part.
- "tpattern" puts copies where "pts" says ("x, y; x, y"), counted from the original, or from the part axes with "rel":"part".

SHEET METAL, VENTS AND TEXT
- "flange" bends a wall up along straight top edges of a flat sheet: "picks":[[x,y,z], ...], one point in the middle of each edge. The sheet is a box or an extrusion first. Holes in the flat come before it or after it.
- "fpattern" fills a flat face with copies of one small cut: "ref" is the id of that cut, which must lie inside the face, and "picks":[[x,y,z]] is a point on the face.
- For letters use an "extrude" with "sk":{"shape":"text","text":"...","th":"8"}. To bend them round a cylinder give "on":{"face":[x,y,z,nx,ny,nz],"round":true} (a point on the round face and the way it faces there) and "onA" for the angle round it; "y" is then the height along the cylinder.
- "draft" and "shell" with "open":"top" need no picks.

THE STEPS
Choices that need something picked on the screen are not for you: end to, vertex or offset; from vertex or face; open pick; axis pick.
For "hole", "std" is the screw it is for, such as "M4", or "custom" with the diameter in "d".
${steps}

A SMALL EXAMPLE
{"v":2,"name":"Shelf bracket","parts":[{"id":"p1","name":"Bracket","material":"PLA","doc":{"units":"mm","vars":[{"name":"wide","expr":"40"},{"name":"thick","expr":"5"}],"features":[{"id":"f1","type":"extrude","name":"L shape","op":"add","p":{"h":"wide","end":"mid","rx":"90"},"sk":{"shape":"sketch","ents":[{"t":"poly","pts":[[0,0,0],[60,0,2],[60,5,2],[5,5,4],[5,50,2],[0,50,2]]}]}},{"id":"f2","type":"hole","name":"Screw holes","op":"cut","p":{"std":"M4","end":"all","x":"30","y":"-10","z":"thick","more":"30, 10"}}]}}],"asm":{"items":[],"mates":[]}}

Give me only the JSON in one code block, then a short list of what to check on the model before I make it. If the app reports a problem, I will paste it to you: send the whole corrected file back.`;
}

// what an AI wrote, turned into a project; anything it left out gets the usual value, anything it got wrong is listed
export function readAI(text) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'), say = []; if (a < 0) throw new Error('There is no project in this text. It starts with { and ends with }'); if (b < a) throw new Error('The text is cut off, so it cannot be read. Copy all of it, or ask for it again.'); let o;
  const raw = s.slice(a, b + 1); try { o = JSON.parse(raw); } catch (e) { try { o = JSON.parse(raw.replace(/[\u201c\u201d]/g, '"').replace(/^\s*\/\/.*$/gm, '').replace(/,\s*([\]}])/g, '$1')); } catch (e2) { throw new Error('The text is cut off or damaged, so it cannot be read. Copy all of it, or ask for it again. ' + e2.message.slice(0, 90)); } }
  if (o.features && !o.parts) o = { name: o.name, parts: [{ name: o.name, doc: o }] }; if (o.doc && !o.parts) o = { name: o.name, parts: [o] }; if (!Array.isArray(o.parts) || !o.parts.length) throw new Error('There are no parts in this project');
  const ids = new Map(), str = v => typeof v === 'number' ? String(v) : v;
  o.v = 2; o.name = String(o.name || 'From an AI').slice(0, 80); o.parts = o.parts.map((q, i) => {
    const d = q.doc || q, un = d.units === 'in' ? 'in' : 'mm', p = newPart(String(q.name || `Part ${i + 1}`), partDoc([], [], un)); if (q.id) { p.id = String(q.id); } if (ids.has(p.id)) p.id = uid(); ids.set(p.id, p); for (const k of ['material', 'color', 'partNo', 'note']) if (q[k]) p[k] = String(q[k]);
    p.doc.vars = (Array.isArray(d.vars) ? d.vars : Object.entries(d.vars || {}).map(([name, expr]) => ({ name, expr }))).filter(v => v?.name).map(v => ({ name: String(v.name), expr: String(v.expr ?? v.value ?? '0') })); const seen = new Set();
    for (const [j, f] of (Array.isArray(d.features) ? d.features : []).entries()) {
      const at = `${p.name}, step ${j + 1}${f?.name ? ` (${f.name})` : ''}`; if (!f || !DEFS[f.type]) { say.push(`${at}: there is no step called “${f?.type}”`); continue; } if (['step', 'stl'].includes(f.type)) { say.push(`${at}: an imported body cannot be pasted`); continue; }
      const P = {}; for (const [k, v] of Object.entries(f.p || {})) P[k] = str(v); for (const k of ['end', 'end2']) if (/^(thru|through)( ?all)?$/i.test(P[k] || '')) P[k] = 'all'; if (f.type === 'hole' && !P.end) P.end = P.depth ? 'blind' : 'all';
      const n = feat(f.type, String(f.name || `${DEFS[f.type].label} ${j + 1}`), ['add', 'cut', 'intersect'].includes(f.op) ? f.op : f.op === 'common' ? 'intersect' : null, P, f.sk); if (f.id && !seen.has(String(f.id))) n.id = String(f.id); seen.add(n.id); if (f.off) n.off = true;
      if (n.sk) { for (const k in n.sk) if (k !== 'ents' && typeof n.sk[k] === 'number') n.sk[k] = String(n.sk[k]); if (n.sk.shape === 'sketch') { n.sk.ents = (n.sk.ents || []).map(e => e?.t === 'ellipse' && Array.isArray(e.c) ? { ...ellipse(e.c.map(Number), +e.a, +e.b, +e.w || 0), ...(e.con ? { con: true } : {}) } : e?.t === 'point' ? { t: 'dot', pts: [[...(e.at || e.c || [0, 0]).map(Number), 0]] } : e?.t === 'line' || e?.t === 'arc' ? { ...e, t: 'path' } : e).filter(e => { const ok = e?.t === 'circle' ? Array.isArray(e.c) && [...e.c, e.d].every(x => isFinite(+x)) && +e.d > 0 : e?.t === 'poly' ? Array.isArray(e.pts) && e.pts.length > 2 && e.pts.every(q => Array.isArray(q) && q.every(x => isFinite(+x))) : ['cl', 'spline', 'path'].includes(e?.t) ? Array.isArray(e.pts) && e.pts.length > 1 && e.pts.every(q => Array.isArray(q) && q.every(x => isFinite(+x))) : e?.t === 'dot'; if (!ok) say.push(`${at}: an outline in its sketch cannot be read`); return ok; }); for (const e of n.sk.ents) { if (e.t === 'circle') { e.c = e.c.map(Number); e.d = +e.d; } if (e.pts) { e.pts = e.pts.map(q => q.length < 3 ? [+q[0], +q[1], 0] : q.map(Number)); const A = e.pts[0], Z = e.pts[e.pts.length - 1]; if (e.t === 'poly' && e.pts.length > 3 && Math.hypot(A[0] - Z[0], A[1] - Z[1]) < 1e-9) e.pts.pop(); } } if (!n.sk.ents.length) say.push(`${at}: its sketch is empty`); } }
      p.doc.features.push(n);
    } if (!p.doc.features.length) say.push(`${p.name}: it has no steps`); return p;
  });
  const A = o.asm || {}, items = (Array.isArray(A.items) ? A.items : []).map((i, k) => ({ id: String(i.id || uid()), part: String(i.part), x: +i.x || 0, y: +i.y || 0, z: +i.z || 0, rx: +i.rx || 0, ry: +i.ry || 0, rz: +i.rz || 0, ...(i.fixed || !k ? { fixed: true } : {}) })).filter(i => { const ok = ids.has(i.part); if (!ok) say.push(`Assembly: there is no part with the id “${i.part}”`); return ok; });
  return { project: { v: 2, name: o.name, parts: o.parts, active: o.parts[0].id, asm: { items, mates: mates(A.mates, items, o.parts, say), ...(Array.isArray(A.ex) ? { ex: A.ex } : {}) } }, say };
}

// mates written in words; one that cannot be read is named and left out
function mates(L, items, parts, say) { return (Array.isArray(L) ? L : []).map((m, i) => { try { const q = wordy(m, items, it => [parts.find(p => p.id === it.part)?.name].filter(Boolean)); if (!q.mov?.item && !q.fix?.item || q.mov?.a == null && q.type !== 'lock') throw new Error('it does not say where it holds'); return { ...q, id: q.id || uid(), new: 1 }; } catch (e) { say.push(`Assembly, mate ${i + 1}: ${e.message}`); return null; } }).filter(Boolean); }
