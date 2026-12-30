// Where nought is: a small mark that keeps its size on the screen, light on dark and dark on light, with a short arm along each axis. The lines of the axes alone do not show it
const NS = 'http://www.w3.org/2000/svg', el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p?.append(e); return e; };
export function originMark({ V, host, on, name }) {
  const svg = el('svg', { id: 'orig', 'aria-hidden': 'true' }); host.append(svg); const G = el('g', {}, svg), arms = ['x', 'y', 'z'].map(k => [el('path', { class: 'halo' }, G), el('path', { class: k }, G)]), ring = el('circle', { r: 5.5 }, G), dot = el('circle', { r: 1.8, class: 'd' }, G); void ring; void dot; let was = '';
  function draw() {
    if (!on()) { if (was !== 'off') { was = 'off'; svg.style.display = 'none'; } return; } const p = V.toScreen([0, 0, 0]), W = host.clientWidth, H = host.clientHeight; if (!p || !(p[2] === undefined || Math.abs(p[2]) < 1) || !(p[0] > -30 && p[1] > -30 && p[0] < W + 30 && p[1] < H + 30)) { if (was !== 'out') { was = 'out'; svg.style.display = 'none'; } return; }
    const k = V.mmPerPx(V.controls.target) * 26 || 1, tips = [[k, 0, 0], [0, k, 0], [0, 0, k]].map(q => V.toScreen(q)), key = [p, ...tips].map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(); if (key === was) return; was = key; svg.style.display = ''; G.setAttribute('transform', `translate(${p[0].toFixed(1)},${p[1].toFixed(1)})`);
    tips.forEach((t, i) => { let x = t[0] - p[0], y = t[1] - p[1]; const l = Math.hypot(x, y), show = l > 9; if (l > 34) { x *= 34 / l; y *= 34 / l; } const m = Math.min(l, 34) || 1, u = [x / m, y / m], d = show ? `M${(u[0] * 6).toFixed(1)} ${(u[1] * 6).toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}M${(x - 6 * u[0] - 3.6 * u[1]).toFixed(1)} ${(y - 6 * u[1] + 3.6 * u[0]).toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}L${(x - 6 * u[0] + 3.6 * u[1]).toFixed(1)} ${(y - 6 * u[1] - 3.6 * u[0]).toFixed(1)}` : 'M0 0'; for (const e of arms[i]) e.setAttribute('d', d); });
  }
  return { draw, again: () => { was = ''; draw(); } };
}
