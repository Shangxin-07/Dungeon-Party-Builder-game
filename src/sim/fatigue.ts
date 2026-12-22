import type { ExpeditionResult } from "./expedition";
import type { Index } from "./library";

export function fatigueCost(ix:Index,r:ExpeditionResult){
  const fights=r.log.filter(e=>e.kind==="fight"&&e.monsters).length;
  const heat=r.log.filter(e=>e.floor===7&&e.combat?.kind==="round"&&e.combat.round===3).length*2;
  const w=ix.lib.wear,h=r.activity;
  // Outings launched before M11.75 have no activity clock.
  const travel=h?Math.ceil(h.travel*w.travelPerHour):0;
  const exploration=h?Math.ceil(h.exploration*w.explorePerHour):w.fatiguePerTripDay*r.days;
  const combat=fights*w.fatiguePerFight+heat;
  return {travel,exploration,combat,fights,total:travel+exploration+combat};
}
