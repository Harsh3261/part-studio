// More sets that turn, made in one go like the gear train: a sun with planets in a ring, two bevel wheels on shafts at an angle, and a wheel with its rack.
// Each plan gives { bad, say, spec(N, U) }. In spec, N(name) is a free name for a shared size and U the mm in one unit of the project
import { gearOf } from './curves.js';
const r4 = v => +(+v).toFixed(4), S = v => String(+(+v).toFixed(6)), RAD = Math.PI / 180, wrap = a => ((a % 360) + 360) % 360;
// a wheel turned by s about its own axis, then tipped by t about Y: the three angles of a component (about X, then Y, then Z)
const tipped = (s, t) => { const [a, b, c, d] = [Math.cos(t * RAD), Math.sin(t * RAD), Math.cos(s * RAD), Math.sin(s * RAD)], R = [a * c, -a * d, b, d, c, 0, -b * c, b * d, a], y = Math.asin(Math.max(-1, Math.min(1, -R[6]))), k = Math.cos(y) > 1e-6, o = k ? [Math.atan2(R[7], R[8]), y, Math.atan2(R[3], R[0])] : [Math.atan2(-R[5], R[4]), y, 0]; return { rx: o[0] / RAD, ry: o[1] / RAD, rz: o[2] / RAD }; };
const COL = ['#c98f55', '#5f9ea0', '#9a7fb8', '#7d9b5f', '#b86f6f', '#5f7fb0'];
const whole = (v, name, lo, hi, bad) => { const n = Number(v); if (!Number.isInteger(n)) { bad.push(`The ${name} must be a whole number`); return NaN; } if (n < lo || n > hi) bad.push(`The ${name} must be ${lo} to ${hi}`); return n; };
const sizes = o => { const q = { m: +o.m, w: +o.w, bore: +o.bore, play: +o.play, run: +o.run }, bad = []; for (const [v, k] of [[q.m, 'module'], [q.w, 'width'], [q.bore, 'bore']]) if (!(v > 0)) bad.push(`The ${k} must be above 0`); if (!(q.play >= 0 && q.run >= 0)) bad.push('Gaps must be 0 or more'); if (q.play >= q.m) bad.push('The play between the teeth must be less than the module'); return { ...q, bad }; };
const wall = (q, z, who) => { const t = q.m * (z / 2 - 1.25) - q.bore / 2; if (t < Math.max(1.2, 0.8 * q.m)) q.bad.push(`${who}: the bore leaves only ${r4(Math.max(0, t))} mm under the teeth. Take a smaller bore, more teeth or a larger module`); };
const shared = (q, N, U) => { const u = v => S(v / U), n = { M: N('gear_module'), W: N('gear_width'), B: N('gear_bore'), PL: N('gear_play'), RN: N('pin_gap') }; return { u, ...n, list: [[n.M, u(q.m)], [n.W, u(q.w)], [n.B, u(q.bore)], [n.PL, u(q.play)], [n.RN, u(q.run)]] }; };
const cyl = (name, op, d, h, p = {}) => ({ type: 'cylinder', name, op, p: { d, h, ...p } }), teeth = (g, sk, h, z = '0') => ({ type: 'extrude', name: 'Teeth', op: 'add', p: { h, z }, sk: { shape: 'gear', gm: g.M, ga: '20', gb: g.PL, ...sk } });
const pinch = (say, a, b) => { if (Math.min(a, b) < 17 && Math.max(a, b) > 2 * Math.min(a, b)) say.push(`${Math.min(a, b)} teeth against ${Math.max(a, b)}: the tips may dig into the roots of the small one. 17 teeth or more avoids that.`); };

// ---------- a sun, planets on a carrier, a ring that stands still ----------
export function planetPlan(o) {
  const q = sizes(o), { bad, m, w, bore } = q, say = [], zs = whole(o.zs, 'teeth of the sun', 8, 150, bad), zp = whole(o.zp, 'teeth of a planet', 8, 150, bad), n = whole(o.np, 'number of planets', 2, 8, bad); if (bad.length) return { bad, say };
  const zr = zs + 2 * zp, C = m * (zs + zp) / 2, rt = m * (zp / 2 + 1), hub = bore + 5, corner = hub / Math.cos(Math.PI / 6);
  if ((zs + zr) % n) { const fit = []; for (let d = 1; d < 12 && fit.length < 2; d++) for (const z of [zs - d, zs + d]) if (z >= 8 && (2 * z + 2 * zp) % n === 0 && fit.length < 2) fit.push(z); bad.push(`${n} planets do not fit evenly: the teeth of sun and ring together (${zs + zr}) must divide by ${n}.${fit.length ? ` A sun with ${fit.sort((a, b) => a - b).join(' or ')} teeth fits` : ''}`); }
  if (2 * C * Math.sin(Math.PI / n) < 2 * rt + 0.6) bad.push(`${n} planets with ${zp} teeth run into each other. Take fewer of them or a sun with more teeth`);
  wall(q, zs, 'Sun'); wall(q, zp, 'Planet'); if (corner / 2 > m * (zs / 2 - 1.25)) bad.push(`The sun is too small for a grip above it. It needs Ø${r4(corner)} inside its teeth`); if (corner / 2 + 0.5 + 1.2 > C - bore / 2) bad.push('The pins of the carrier come too close to its middle. Take a smaller bore or a larger module');
  if (bad.length) return { bad: [...new Set(bad)], say };
  const ratio = 1 + zr / zs; say.push(`A ring with ${zr} teeth, Ø${r4(m * (zr + 8))} mm outside. Turn the sun and the carrier follows ${r4(ratio)} times slower, the same way round.`); pinch(say, zs, zp);
  say.push('Hold the carrier instead and the ring turns ' + r4(zr / zs) + ' times slower, the other way round: change which part is fixed.');
  return { bad, say, ratio, zr, n, C, spec: (N, U) => {
    const g = shared(q, N, U), { u, M, W, B, RN } = g, T = 3, at = Array.from({ length: n }, (_, i) => 360 * i / n), c = `${S((zs + zp) / 2)}*${M}`, xy = a => ({ x: `${S(Math.cos(a * RAD) * (zs + zp) / 2)}*${M}`, y: `${S(Math.sin(a * RAD) * (zs + zp) / 2)}*${M}` });
    const parts = [
      { name: 'Ring housing', color: '#8d98a5', features: [cyl('Floor', 'add', `${zr + 8}*${M}`, u(T)), teeth(g, { gk: 'in', gz: String(zr), gd: `${zr + 8}*${M}` }, W, u(T)), cyl('Sun pin', 'add', `${B}-2*${RN}`, `${W}+${u(T - 0.5)}`)] },
      { name: `Sun ${zs}`, color: COL[0], features: [teeth(g, { gz: String(zs) }, W), { type: 'extrude', name: 'Grip', op: 'add', p: { h: u(T + 9), z: W }, sk: { shape: 'polygon', n: '6', d: `${B}+${u(5)}`, across: 'flats' } }, cyl('Bore', 'cut', B, `${W}+${u(T + 20)}`, { z: u(-1) })] },
      { name: 'Carrier', color: COL[2], features: [cyl('Plate', 'add', `2*${c}+${B}+${u(3)}`, u(T)), ...at.map((a, i) => cyl(`Pin ${i + 1}`, 'add', `${B}-2*${RN}`, `${W}+${u(0.5)}`, { ...xy(a), z: `${u(0.5)}-${W}` })), cyl('Middle', 'cut', `(${B}+${u(5)})/${S(Math.cos(Math.PI / 6))}+${u(1)}`, u(T + 2), { z: u(-1) })] },
      { name: `Planet ${zp}`, color: COL[1], features: [teeth(g, { gz: String(zp) }, W), cyl('Bore', 'cut', B, `${W}+${u(2)}`, { z: u(-1) })] }];
    const items = [{ k: 0, x: 0, y: 0, z: 0 }, { k: 1, x: 0, y: 0, z: T, rz: wrap(180 * (zp - 1) / zs) }, { k: 2, x: 0, y: 0, z: T + w }, ...at.map(a => ({ k: 3, x: C * Math.cos(a * RAD), y: C * Math.sin(a * RAD), z: T, rz: wrap(a * (1 - zr / zp)) }))];
    const mates = [['concentric', 1, 'z axis', 0, 'z axis'], ['coincident', 1, 'bottom', 0, 'Floor top'], ['concentric', 2, 'z axis', 0, 'z axis'], ...at.flatMap((_, i) => [['concentric', i + 3, 'z axis', 2, `Pin ${i + 1} axis`], ['coincident', i + 3, 'bottom', 0, 'Floor top']]), ['coincident', 2, 'Plate bottom', 3, 'top'], ...at.map((_, i) => ['gear', i + 3, 'z axis', 0, 'z axis', { za: zp, zb: zr, ring: 'b' }]), ['gear', 3, 'z axis', 1, 'z axis', { za: zp, zb: zs }]];
    return { shared: g.list, parts, items, mates };
  } };
}

// ---------- two bevel wheels on shafts that cross ----------
export function bevelPlan(o) {
  const q = sizes(o), { bad, m, w, bore } = q, say = [], Z = String(o.teeth ?? '').split(/[\s,;:/]+/).filter(Boolean), sum = +(o.ang ?? 90); if (Z.length !== 2) bad.push('Type two tooth counts, such as 20, 40'); const [z1, z2] = Z.map((z, i) => whole(z, `teeth of the ${i ? 'second' : 'first'} wheel`, 8, 200, bad)); if (!(sum >= 45 && sum <= 135)) bad.push('The angle between the shafts must be 45 to 135°'); if (bad.length) return { bad, say };
  let G; try { G = [[z1, z2], [z2, z1]].map(([z, y]) => gearOf({ k: 'bevel', m, z, z2: y, sum, a: 20, b: q.play })); } catch (e) { return { bad: [e.message], say }; }
  const A = G.map(g => g.apex), cone = G.map(g => g.cone), h = cone.map(c => w * Math.cos(c * RAD)), R = m * z1 / 2 / Math.sin(cone[0] * RAD), block = bore + 8, inner = i => A[i] - h[i], hubH = 4;
  if (w > R / 2.2) bad.push(`The teeth are too wide for this cone: ${r4(R / 2.2)} mm is the most, a third of ${r4(R)} is usual`); [z1, z2].forEach((z, i) => { const t = (m * (z / 2) - 1.3 * m * Math.cos(cone[i] * RAD)) * (1 - w / R) - bore / 2; if (t < Math.max(1.2, 0.8 * m)) bad.push(`${z} teeth: the bore leaves only ${r4(Math.max(0, t))} mm at the narrow end. Take a smaller bore, narrower teeth or a larger module`); });
  if (!bad.length) [0, 1].forEach(i => { if (inner(i) < block / 2 + 1.5) bad.push('There is no room for the middle block between the wheels. Take a larger module, more teeth, narrower teeth or a smaller bore'); }); if (bad.length) return { bad: [...new Set(bad)], say };
  say.push(`Two wheels that only fit each other, their cones meeting where the shafts cross. The second turns ${z2 >= z1 ? `${r4(z2 / z1)} times slower` : `${r4(z1 / z2)} times faster`}.`); say.push(`The shafts are ${r4(sum)}° apart. The wheels stand ${r4(A[0])} and ${r4(A[1])} mm from the crossing.`); if (w > R / 3 + 1e-9) say.push('The teeth are wider than a third of the cone. They get thin towards the middle.');
  return { bad, say, ratio: z2 / z1, spec: (N, U) => {
    const g = shared(q, N, U), { u, M, W, B, RN } = g, dirB = [Math.sin(sum * RAD), 0, -Math.cos(sum * RAD)], far = i => `${S(A[i] / m)}*${M}`, tall = i => `${S(Math.cos(cone[i] * RAD))}*${W}`, wheel = (z, y, i, name) => ({ name, color: COL[i], features: [teeth(g, { gk: 'bevel', gz: String(z), gz2: String(y), gs: S(sum) }, tall(i)), cyl('Hub', 'add', `${B}+${u(6)}`, u(hubH), { z: u(-hubH) }), cyl('Bore', 'cut', B, `${tall(i)}+${u(hubH + 2)}`, { z: u(-hubH - 1) })] });
    const turn = [{ ry: '180' }, { ry: S(180 - sum) }], parts = [{ name: 'Corner block', color: '#8d98a5', features: [{ type: 'sphere', name: 'Block', op: 'add', p: { d: `${B}+${u(8)}` } }, ...[0, 1].flatMap(i => [cyl(`Shoulder ${i + 1}`, 'add', `${B}+${u(3)}`, `${far(i)}-${tall(i)}-${RN}`, turn[i]), cyl(`Pin ${i + 1}`, 'add', `${B}-2*${RN}`, `${far(i)}+${u(hubH + 0.8)}`, turn[i])])] }, wheel(z1, z2, 0, `Bevel ${z1}`), wheel(z2, z1, 1, z1 === z2 ? `Bevel ${z2} (second)` : `Bevel ${z2}`)];
    const items = [{ k: 0, x: 0, y: 0, z: 0 }, { k: 1, x: 0, y: 0, z: -A[0] }, { k: 2, x: dirB[0] * A[1], y: 0, z: dirB[2] * A[1], ...tipped(180 - 180 / z2, -sum) }];
    const mates = [0, 1].flatMap(i => [['concentric', i + 1, 'z axis', 0, `Pin ${i + 1} axis`], ['distance', i + 1, 'Teeth top', 0, `Shoulder ${i + 1} top`, { off: RN }]]); mates.push(['gear', 2, 'z axis', 1, 'z axis', { za: z2, zb: z1 }]);
    return { shared: g.list, parts, items, mates };
  } };
}

// ---------- a wheel and the rack it drives ----------
export function rackPlan(o) {
  const q = sizes(o), { bad, m, w, bore } = q, say = [], z = whole(o.zw, 'teeth of the wheel', 8, 200, bad), L = +o.rl; if (!(L > 0)) bad.push('The length of the rack must be above 0'); if (bad.length) return { bad, say }; const p = Math.PI * m, n = Math.max(3, Math.round(L / p)); if (n > 400) bad.push('More than 400 teeth. Make the rack shorter or the module larger'); wall(q, z, 'Wheel'); if (bad.length) return { bad, say };
  say.push(`${n} teeth make a rack of ${r4(n * p)} mm. One turn of the wheel moves it ${r4(Math.PI * m * z)} mm.`); if (z < 17) say.push(`${z} teeth against a rack: the tips of the rack dig into the roots. 17 teeth or more avoids that.`);
  return { bad, say, n, spec: (N, U) => {
    const g = shared(q, N, U), { u, M, W, B, RN } = g, T = 4, up = 1, back = `3.25*${M}`, len = `${S(n * Math.PI)}*${M}`, rail = u(5), low = `(${back}+${RN}+${rail})`, axis = `${S(z / 2)}*${M}`, high = `(${axis}+${B}/2+${u(6)})`;
    const parts = [{ name: 'Rack base', color: '#8d98a5', features: [{ type: 'box', name: 'Plate', op: 'add', p: { w: len, d: `${low}+${high}`, h: u(T), y: `(${high}-${low})/2` } }, { type: 'box', name: 'Rail', op: 'add', p: { w: len, d: rail, h: `${W}+${u(up)}`, y: `-${back}-${RN}-${rail}/2`, z: u(T) } }, cyl('Shoulder', 'add', `${B}+${u(4)}`, u(up), { y: axis, z: u(T) }), cyl('Pin', 'add', `${B}-2*${RN}`, `${W}+${u(up + 0.8)}`, { y: axis, z: u(T) })] },
      { name: `Wheel ${z}`, color: COL[0], features: [teeth(g, { gz: String(z) }, W), cyl('Bore', 'cut', B, `${W}+${u(2)}`, { z: u(-1) })] },
      { name: `Rack ${n}`, color: COL[1], features: [teeth(g, { gk: 'rack', gz: String(n), gy: `2*${M}` }, `${W}+${u(up)}`)] }];
    const items = [{ k: 0, x: 0, y: 0, z: 0 }, { k: 1, x: 0, y: m * z / 2, z: T + up, rz: wrap(270 + (n % 2 ? 180 / z : 0)) }, { k: 2, x: 0, y: 0, z: T }];
    const mates = [['concentric', 1, 'z axis', 0, 'Pin axis'], ['coincident', 1, 'bottom', 0, 'Shoulder top'], ['coincident', 2, 'bottom', 0, 'Plate top'], ['coincident', 2, 'xz plane', 0, 'xz plane'], ['rack', 2, 'x axis', 1, 'z axis', {} /* the size comes from the wheel, and follows it */]];
    return { shared: g.list, parts, items, mates };
  } };
}
