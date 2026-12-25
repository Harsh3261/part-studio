// The tool ring: hold the right button, move towards a tool, let go. Eight places, always the same, so that the hand learns them.
export function ring({ el, on, skip, items, run, click }) {
  let g = null, box = null; const close = () => { box?.remove(); box = null; g = null; };
  const at = e => { const x = e.clientX - g.x, y = e.clientY - g.y; return Math.hypot(x, y) < 26 ? -1 : (Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 10) % 8; }; // 0 is up, then clockwise
  function open() {
    const L = items(); if (!L.some(Boolean)) return; box = document.createElement('div'); box.className = 'gring'; const w = innerWidth, h = innerHeight, x = Math.max(215, Math.min(w - 215, g.x)), y = Math.max(115, Math.min(h - 115, g.y)); box.style.left = x + 'px'; box.style.top = y + 'px';
    box.innerHTML = L.map((q, i) => { if (!q) return ''; const [dx, dy] = [[0, -88], [120, -45], [126, 0], [120, 45], [0, 88], [-120, 45], [-126, 0], [-120, -45]][i]; return `<span data-i="${i}" style="transform:translate(${dx}px,${dy}px) translate(-50%,-50%)">${q.svg}<b>${q.l}</b></span>`; }).join('') + '<i></i>'; document.body.append(box); g.L = L;
  }
  el.addEventListener('pointerdown', e => { if (e.button !== 2 || e.pointerType === 'touch' || !on() || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || skip?.(e)) return; e.stopPropagation(); e.preventDefault(); close(); g = { x: e.clientX, y: e.clientY, id: e.pointerId, e }; }, true);
  addEventListener('pointermove', e => { if (!g || e.pointerId !== g.id) return; e.stopPropagation(); if (!box && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 7) { open(); if (!box) { g = null; return; } } if (box) { const i = at(e); box.querySelectorAll('span').forEach(s => s.classList.toggle('on', +s.dataset.i === i)); g.i = i; } }, true);
  addEventListener('pointerup', e => { if (!g || e.button !== 2) return; e.stopPropagation(); const { L, i } = g, was = !!box; close(); if (!was) { click?.(e); return; } if (i >= 0 && L[i]) run(L[i].id, e); }, true);
  addEventListener('contextmenu', e => { if (el.contains(e.target)) e.preventDefault(); }, true); addEventListener('blur', close); addEventListener('keydown', e => { if (e.key === 'Escape' && box) { e.stopPropagation(); close(); } }, true);
}
