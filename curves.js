// 2D curve helpers shared by the sketcher and both geometry engines.
// Arc from a to b with bulge = tan(sweep / 4); positive turns left. Returns middle point, centre, radius and points along it.
export function bulgeArc(a, b, k, step = Math.PI / 36) {
  const dx = b[0] - a[0], dy = b[1] - a[1], c = Math.hypot(dx, dy), sw = 4 * Math.atan(k), r = c / 2 / Math.sin(Math.abs(sw) / 2), h = c / 2 / Math.tan(sw / 2);
  const cx = (a[0] + b[0]) / 2 - dy / c * h, cy = (a[1] + b[1]) / 2 + dx / c * h, a0 = Math.atan2(a[1] - cy, a[0] - cx), n = Math.max(2, Math.ceil(Math.abs(sw) / step)), at = t => [cx + r * Math.cos(a0 + sw * t), cy + r * Math.sin(a0 + sw * t)];
  return { m: at(0.5), c: [cx, cy], r, sweep: sw, pts: Array.from({ length: n + 1 }, (_, i) => i === 0 ? [a[0], a[1]] : i === n ? [b[0], b[1]] : at(i / n)) };
}
// bulge of the arc from a to b that passes through m
export function bulgeThrough(a, m, b) { const u = [a[0] - m[0], a[1] - m[1]], v = [b[0] - m[0], b[1] - m[1]], cr = u[0] * v[1] - u[1] * v[0], dt = u[0] * v[0] + u[1] * v[1], ang = Math.atan2(Math.abs(cr), dt), sw = 2 * (Math.PI - ang); if (sw < 1e-4) return 0; return -Math.sign(cr) * Math.tan(sw / 4); }
// Closed smooth curve through the points (periodic cubic, spaced by chord length) as Bezier pieces, so the sketcher and the engine draw exactly the same curve.
export function splineBez(pts) {
  const P = pts.map(p => [p[0], p[1]]), n = P.length, h = P.map((p, i) => Math.hypot(P[(i + 1) % n][0] - p[0], P[(i + 1) % n][1] - p[1]) || 1e-9);
  const M = [0, 1].map(k => { const A = Array.from({ length: n }, () => new Float64Array(n + 1)); for (let i = 0; i < n; i++) { const a = (i - 1 + n) % n, b = (i + 1) % n; A[i][a] += h[a]; A[i][i] += 2 * (h[a] + h[i]); A[i][b] += h[i]; A[i][n] = 6 * ((P[b][k] - P[i][k]) / h[i] - (P[i][k] - P[a][k]) / h[a]); }
    for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; if (f) for (let j = c; j <= n; j++) A[r][j] -= f * A[c][j]; } } return A.map((r, i) => r[n] / r[i]); });
  return P.map((a, i) => { const j = (i + 1) % n, b = P[j], H = h[i], d0 = [0, 1].map(k => (b[k] - a[k]) / H - H * (2 * M[k][i] + M[k][j]) / 6), d1 = [0, 1].map(k => (b[k] - a[k]) / H + H * (M[k][i] + 2 * M[k][j]) / 6); return [a, [a[0] + d0[0] * H / 3, a[1] + d0[1] * H / 3], [b[0] - d1[0] * H / 3, b[1] - d1[1] * H / 3], b]; });
}
export function splineSample(pts, per = 12) { if (pts.length < 3) return pts.map(p => [p[0], p[1]]); return splineBez(pts).flatMap(([a, b, c, d]) => Array.from({ length: per }, (_, s) => { const t = s / per, u = 1 - t; return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); })); }
export const polyFlat = pts => pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.abs(p[3] || 0) > 1e-6 ? bulgeArc(p, q, p[3]).pts.slice(0, -1) : [[p[0], p[1]]]; });
