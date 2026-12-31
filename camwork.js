// works out a milling job beside the page, so that the page stays quick: the way of the tool, the text for the control, and that text read back and driven through the stock
import Module from './manifold.js';
import { plan, post, read, run, overStock } from './cam.js';
let W = null, last = null;
onmessage = async ({ data: q }) => { try {
  if (!W) { W = await Module(); W.setup(); }
  if (q.o) last = plan(W, q.pos, q.tri, q.o); const st = last.stock, corner = { fl: [st.x0, st.y0], fr: [st.x1, st.y0], bl: [st.x0, st.y1], c: [(st.x0 + st.x1) / 2, (st.y0 + st.y1) / 2] }[q.q.zero] || [st.x0, st.y0], zero = [...corner, st.top], own = !!q.paths, up = own ? overStock(q.paths, last.after, q.r) : null, text = post(q.control, { ...q.q, paths: own ? up.paths : last.paths, zero, safe: st.top + q.q.up }), R = read(text), cells = (last.cells = q.o?.cells || last.cells || 320);
  // a drill goes through what the flat tool has left standing, not through a full block and not through thin air
  const S = own ? run(R, st, q.r, { zero, from: last.after.copy() }) : run(R, st, last.R, { zero, part: last.part, cells }); if (!own) last.after = S.heights;
  postMessage({ id: q.id, text, zero, stock: st, R: last.R, levels: last.levels, say: last.say, end: last.end, round: last.round, over: up?.over || 0, read: { bad: R.bad, min: R.min, max: R.max, len: R.len, fast: R.fast, time: R.time, lines: R.lines, longest: R.longest }, sim: S && { hits: S.hits, gouge: S.gouge, deep: S.deep, where: S.where, rest: S.rest, vol: S.vol } });
} catch (e) { postMessage({ id: q.id, error: e.message }); } };
