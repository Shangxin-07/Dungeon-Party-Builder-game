import { ix } from "../game";
import type { TripReport } from "../../sim/town";
/** Reaching survivors is not enough if the search party also falls. */
export function madeItBack(t: TripReport) {
  return !t.account && (t.result.outcome === "returned" || t.result.outcome === "retreated");
}

export function casualties(t: TripReport) {
  if (t.account) return "";
  const dead = t.result.party.filter(h => h.condition === "dead").map(h => h.name);
  const recovered = !madeItBack(t) ? [] : (t.result.bodies ?? []).map(b => b.hero.name);
  return [
    dead.length ? "Fallen · " + dead.join(", ") : "",
    t.trapped?.length ? "Trapped · " + t.trapped.join(", ") : "",
    recovered.length ? "Bodies brought home · " + recovered.join(", ") : "",
  ].filter(Boolean).join(" · ");
}

/** Reports arrive newest first. Only prioritise losses from the latest return day. */
export function firstDebrief(trips: readonly TripReport[]) {
  return trips.find(t => t.back === trips[0]?.back && casualties(t)) ?? trips[0];
}

/** Never reveal the hidden outcome through a partial account. */
export function heartReport(t:TripReport) {
  const r=t.result;
  if(t.account || !r.orders.core) return "";
  const heart=ix.lib.hearts.find(h=>h.floor===r.orders.targetFloor);
  if(!heart) return "";
  if(r.core?.shut) return heart.stone+" shut off";
  if(!r.core) return heart.stone+" still beating · crew did not reach the heart";
  return heart.stone+" still beating · "+(r.kills.includes(heart.guardian)
    ? "guardian slain but the chamber was not secured" : "guardian held");
}

export function reportLine(t:TripReport){
  if(t.account)return "Partial account · "+t.account.by+" left on floor "+t.account.floor;
  const rescued=madeItBack(t)&&t.result.rescued?.map(h=>h.name).join(", ");
  const outcome={returned:"Orders carried out",retreated:"Turned back",wiped:"Party fell",holed:"Holed up below"}[t.result.outcome];
  return [heartReport(t),casualties(t),rescued&&"Rescued · "+rescued].filter(Boolean).join(" · ")||
    "Floor "+t.result.deepestFloor+" · "+outcome+" · "+(t.coins??t.goldEarned)+" gold";
}
