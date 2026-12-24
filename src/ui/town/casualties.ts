import { ix } from "../game";
import type { TripReport } from "../../sim/town";
export function casualties(t: TripReport) {
  if (t.account) return "";
  const dead = t.result.party.filter(h => h.condition === "dead").map(h => h.name);
  const recovered = t.result.outcome === "wiped" ? [] : (t.result.bodies ?? []).map(b => b.hero.name);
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
