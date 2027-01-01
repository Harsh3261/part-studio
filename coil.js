// A coil whose pitch changes on the way: rows of [turn, pitch there], straight from one row to the next, so the height is a parabola between two rows.
const blank = x => String(x ?? '').trim() === '';
export const CLOSE = 1.02; // closed turns lie this much of the wire apart: turns that touch would melt into one
// v(text, name): a number; wide: how high the section stands along the axis
export function coilRows(p, v, wide) {
  const no = m => { throw new Error(m); }, rows = []; let dead = 0;
  if (p.cby === 'tab') {
    for (const r of String(p.ptab ?? '').split(/[;\n]/).filter(r => r.trim())) { const q = parted(r); if (q.length !== 2) no(`“${r.trim()}” has to be a turn and the pitch there, such as 2, 8`); rows.push([v(q[0], 'Turn'), v(q[1], 'Pitch')]); }
    if (rows.length < 2) no('The table needs two rows or more: a turn and the pitch there, such as 0, 3.2; 2, 8; 6, 8; 8, 3.2'); if (Math.abs(rows[0][0]) > 1e-9) no('The table has to begin at turn 0'); rows.forEach((r, i) => { if (i && !(r[0] > rows[i - 1][0] + 1e-9)) no('The turns in the table have to grow from row to row'); });
  } else {
    const n = v(p.cn, 'Turns'), c = blank(p.ce) ? 0 : v(p.ce, 'Closed turns'); if (!(n > 0)) no('The number of turns has to be above 0'); if (!(c >= 0)) no('Closed turns cannot be below 0');
    const a = v(p.pitch, 'Pitch at the start'), e = blank(p.pe) ? a : v(p.pe, 'Pitch at the end'), m = blank(p.pm) ? (a + e) / 2 : v(p.pm, 'Pitch in the middle'); dead = 2 * c;
    if (c) { const k = CLOSE * wide, o = n - 2 * c - 2; if (!(o > 1e-9)) no(`With ${+c.toFixed(3)} closed turns at each end and one turn to open and to close again, it takes more than ${+(2 * c + 2).toFixed(3)} turns`); rows.push([0, k], [c, k], [c + 1, a], [n / 2, m], [n - c - 1, e], [n - c, k], [n, k]); } else rows.push([0, a], [n / 2, m], [n, e]);
  }
  if (rows.some(r => !(r[1] > 0 && isFinite(r[1])))) no('Every pitch has to be above 0'); return { rows, turns: rows[rows.length - 1][0], dead };
}
const parted = s => { const o = ['']; let d = 0; for (const c of s) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) o.push(''); else o[o.length - 1] += c; } return o; };
// the height after t turns
export function heightAt(rows, t) { let z = 0; for (let i = 1; i < rows.length; i++) { const [a, p] = rows[i - 1], [b, q] = rows[i]; if (t <= a) break; const w = Math.min(t, b) - a; z += w * p + (q - p) * w * w / (2 * (b - a)); } return z; }
// the least way between a turn and the next one, along the axis
export function closest(rows) { const n = rows[rows.length - 1][0]; if (n <= 1) return Infinity; let m = Infinity; const at = t => { if (t >= 0 && t <= n - 1) m = Math.min(m, heightAt(rows, t + 1) - heightAt(rows, t)); }; for (const [t] of rows) { at(t); at(t - 1); } at(n - 1); for (let i = 0; i <= 200; i++) at((n - 1) * i / 200); return m; }
// the turns that give way: all but the closed ones
export function freeTurns(R, wide) { if (R.dead) return R.turns - R.dead; let s = 0; for (let i = 1; i < R.rows.length; i++) { const [a, p] = R.rows[i - 1], [b, q] = R.rows[i], k = 1.1 * wide; if (p <= k && q <= k) continue; s += p >= k && q >= k ? b - a : (b - a) * (Math.max(p, q) - k) / Math.abs(q - p); } return s; }
