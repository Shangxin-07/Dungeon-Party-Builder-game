import type { TownState } from "../../sim/town";
import { cagePlan, serviceInterval, servicePrice, shaftRisk, type Mode } from "../../sim/town/cage";

export const modeNames: Record<Mode,string> = {
  operational:"Operational", emergency:"Emergency readiness", fortified:"Fortified", sealed:"Sealed",
};

// The shaft belongs to the town. An unaffordable draft trip doesn't close a cheaper landing.
export function cageStatus(t:TownState) {
  const {depth,mode,trips,cageNote}=cagePlan(t);
  if (!depth || t.camp) return;
  const damaged=t.damaged.includes("mine-cage");
  const repairing=t.construction.some(c=>c.building==="mine-cage" && c.repair);
  const left=Math.max(0,serviceInterval-trips);
  const service=servicePrice(t);
  const risk=shaftRisk(t);
  const offline=damaged || repairing;
  const state=repairing?"Under repair":damaged?"Damaged":modeNames[mode];
  const wear=!left?"Service due":left===1?"1 ride left":left+" rides left";
  const fares=Array.from({length:depth},(_,i)=>cagePlan(t,i+1).cost);
  const reason=offline?"Offline":mode==="sealed"?"Shaft sealed":!left?"Winch needs service":
    t.gold<fares[0]!?"Short of operating gold":undefined;
  const target=offline?"building-mine-cage":"cage-controls";
  const action=repairing?"View repairs":damaged?"Review repairs":!left?"Service winch":"Manage cage";
  return {depth,mode,trips,left,service,risk,offline,state,wear,fares,cageNote,reason,target,action};
}
export type CageStatus=NonNullable<ReturnType<typeof cageStatus>>;
