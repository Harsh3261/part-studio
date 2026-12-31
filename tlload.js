// The motion study and the motion timeline as one: only one of them is open, whoever closes “the motion” closes both, and the timeline is loaded when it is used for the first time
export function withTimeline(MO, A) {
  let TL = null; const get = async () => TL ||= (await import('./timeline.js')).timelineui(A);
  return {
    sheet: null, open: () => { if (TL?.on) TL.stop(); return MO.open(); }, stop() { if (TL?.on) TL.stop(); if (MO.on) MO.stop(); }, home() { TL?.home(); MO.home(); }, tapped: h => TL?.wants ? TL.tapped(h) : MO.tapped(h), refresh() { TL?.on ? TL.refresh() : MO.refresh(); },
    get on() { return MO.on || !!TL?.on; }, get away() { return MO.away || !!TL?.away; }, get wants() { return MO.wants || !!TL?.wants; }, keep: () => !!TL?.on && !MO.on && TL.keep(),
    study: MO.study, frames: MO.frames, pull: MO.pull, gap: MO.gap, drives: MO.drives, get tl() { return TL; },
    async timeline(o) { if (MO.on) MO.stop(); const t = await get(); if (t.on && !o) { t.stop(); return t; } if (!t.on) await t.open(o); return t; }
  };
}
