import type { ExpeditionResult } from "../expedition";
import type { TripReport } from "./state";

/** The expedition removes deserters from party. Rescues and recovered bodies
 * belong to other crews. Some older reports carry only the public summary. */
export type RollCall = {
  home: number;
  total: number;
  returned: boolean;
  departures: NonNullable<TripReport["deserters"]>;
};

export function rollCall(r: ExpeditionResult, departures = r.deserters?.map(({name,home,floor}) => ({name,home,floor})) ?? []): RollCall {
  const returned = r.outcome === "returned" || r.outcome === "retreated";
  const fighters = returned ? r.party.filter(h => h.condition !== "dead").length : 0;
  const porters = r.porters ?? [];
  const home = fighters + departures.filter(d => d.home).length + porters.filter(p => p.home).length;
  return {departures, returned, home, total:r.party.length + departures.length + porters.length};
}

export function reportedCrew(t: TripReport) {
  return t.account ? undefined : rollCall(t.result, t.deserters);
}

export function returnCount(r: RollCall) {
  if (!r.returned) return r.total + " set out · " + r.home + " confirmed home at report";
  return r.home + " of " + r.total + " home";
}

export function desertionLine(r: RollCall) {
  if (!r.departures.length) return "";
  const names = (home:boolean) => r.departures.filter(d => d.home === home)
    .map(d => d.name + " (floor " + d.floor + ")").join(", ");
  const lost = names(false), alone = names(true);
  return [lost && "Lost after deserting · " + lost, alone && "Deserted and returned alone · " + alone,
    returnCount(r)].filter(Boolean).join(" · ");
}
