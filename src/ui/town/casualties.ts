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
