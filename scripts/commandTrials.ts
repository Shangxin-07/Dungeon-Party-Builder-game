import type { ExpeditionResult } from "../src/sim/expedition";
import type { Command } from "../src/sim/leadership";

/** Conditional on facing a qualifying fight with everyone still conscious.
 * The engine stops after the first departure, so summing chances is wrong. */
export function risk(command: Command) {
  return 1 - Object.values(command.desert).reduce((keep, p) => keep * (1 - p), 1);
}

export function counts() {
  return {
    sent: 0, reached: 0, shut: 0, intact: 0, returned: 0, retreated: 0, holed: 0, wiped: 0,
    disobedientTrips: 0, ignored: 0, deathTrips: 0, dead: 0, desertionTrips: 0, deserted: 0, lostAlone: 0,
  };
}

export function record(row: ReturnType<typeof counts>, r: ExpeditionResult, size: number) {
  const deserters = r.deserters ?? [];
  const dead = r.party.filter(h => h.condition === "dead").length;
  row.sent++;
  row[r.outcome]++;
  if (r.core) row.reached++;
  if (r.core?.shut) {
    row.shut++;
    if (r.outcome === "returned" && !deserters.length && r.party.length === size &&
        r.party.every(h => h.condition === "ok")) row.intact++;
  }
  if (r.disobeyed) row.disobedientTrips++;
  row.ignored += r.disobeyed;
  if (dead) row.deathTrips++;
  row.dead += dead;
  if (deserters.length) row.desertionTrips++;
  row.deserted += deserters.length;
  row.lostAlone += deserters.filter(d => !d.home).length;
}
