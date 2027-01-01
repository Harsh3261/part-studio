// Everything that lies under one spot of the picture, the nearest first, as a small list beside the pointer: a face that another part covers
// is taken from it, and a part that is in the way is made see-through until the panel is closed.
export function layers(A) {
  const { esc, V } = A; let box = null, L = [], at = null; const thin = new Set();
  const close = () => { if (!box) return; box.remove(); box = null; A.light(null); removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true); };
  const out = e => { if (!e.target.closest?.('#layCard')) close(); }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
  // what stands under it, each face once. skip: parts that were made see-through already stay in the list, named so
  function rows(U) { const S = new Set(); return U.filter(h => { const k = A.face(h); if (S.has(k)) return false; S.add(k); return true; }).slice(0, 12); }
  function open(U, p, now) {
    close(); L = rows(U.L); if (!L.length) { A.toast('There is nothing under that spot'); return false; } at = p; box = document.createElement('div'); box.id = 'layCard'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'What lies under that spot'); const n = L.map(h => A.name(h));
    const seen = new Set(); box.innerHTML = `<b>Under that spot, the nearest first</b>${L.map((h, i) => { const id = A.partId(h), first = A.many() && !seen.has(id); seen.add(id); return `<div class="lr"><button type="button" data-ly="${i}" class="${i === now ? 'on' : ''}"><span>${esc(n[i][0])}</span><small>${esc(n[i][1])}</small></button>${first ? `<button type="button" class="le ${thin.has(id) ? 'on' : ''}" data-le="${esc(id)}" aria-pressed="${thin.has(id)}" title="See through ${esc(n[i][0])} while choosing" aria-label="See through ${esc(n[i][0])}">${A.icon('glassV', '')}</button>` : '<i></i>'}</div>`; }).join('')}`;
    document.body.append(box); const w = box.offsetWidth, h = box.offsetHeight, H = Math.min(innerHeight, visualViewport?.height || 1e9), b = V.host.getBoundingClientRect(), side = p.x + 18 + w < innerWidth - 6 ? p.x + 18 : p.x - 18 - w > 6 ? p.x - 18 - w : Math.max(6, (innerWidth - w) / 2); box.style.left = side + 'px'; box.style.top = Math.max(6, b.top + 4, Math.min(H - h - 8, p.y - 20)) + 'px';
    const lit = e => { const q = e.target.closest?.('[data-ly]'); A.light(q ? L[+q.dataset.ly] : null); }; box.addEventListener('pointerover', lit); box.addEventListener('focusin', lit); box.addEventListener('pointerleave', () => A.light(null));
    box.addEventListener('click', e => { const q = e.target.closest('button'); if (!q) return; if (q.dataset.ly) { const i = +q.dataset.ly, h = L[i]; close(); A.take(h, U); return; } const id = q.dataset.le, on = !thin.has(id); on ? thin.add(id) : thin.delete(id); close(); A.redraw(); A.toast(on ? `${A.partName(id)} is see-through until you are done. Taps go through it` : `${A.partName(id)} is solid again`); });
    setTimeout(() => { addEventListener('pointerdown', out, true); addEventListener('keydown', key, true); }, 0); return true;
  }
  return { open, close, rows, get on() { return !!box; }, faint: id => thin.has(id), clear() { close(); if (!thin.size) return false; thin.clear(); return true; }, get at() { return at; } };
}

// what a face is, told by its triangles: { flat } or { r } for a round one (a shaft or the wall of a hole), or neither
export function kindOfNet(T) {
  const N = [], sub = (i, j) => [T[i] - T[j], T[i + 1] - T[j + 1], T[i + 2] - T[j + 2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; let ax = null;
  for (let i = 0; i < T.length; i += 9) { const n = cross(sub(i + 3, i), sub(i + 6, i)), l = Math.hypot(...n); if (l > 1e-9) N.push(n.map(v => v / l)); } if (!N.length) return {}; for (const n of N) { const c = cross(N[0], n), l = Math.hypot(...c); if (l > 0.02 && (!ax || l > ax.l)) ax = { l, d: c.map(v => v / l) }; }
  if (!ax) return { flat: true }; if (N.some(n => Math.abs(dot(n, ax.d)) > 0.01)) return {}; const u = N[0], v = cross(ax.d, u), P = []; for (let i = 0; i < T.length; i += 3) { const p = [T[i], T[i + 1], T[i + 2]]; P.push([dot(p, u), dot(p, v)]); }
  // the circle through three points that lie far apart, and every point has to be on it
  const far = (A, L) => L.reduce((m, p) => { const d = Math.min(...A.map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))); return d > m[0] ? [d, p] : m; }, [0, L[0]])[1], a = P[0], b = far([a], P), c = far([a, b], P), D = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(D) < 1e-9) return {};
  const q = p => p[0] * p[0] + p[1] * p[1], x = (q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / D, y = (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / D, r = Math.hypot(a[0] - x, a[1] - y);
  return P.every(p => Math.abs(Math.hypot(p[0] - x, p[1] - y) - r) < 1e-3 * r + 2e-3) ? { r } : {};
}
