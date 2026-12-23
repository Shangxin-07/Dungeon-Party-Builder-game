// Run with node --import tsx scripts/visit-benchmark.ts. Independent of the dungeon RNG.
import { heroNames, library } from "../src/content";
import { indexLibrary } from "../src/sim/library";
import { autoStart, newTown, type TownState } from "../src/sim/town";
import { exportSave, importSave } from "../src/sim/save";
import { grant, leaveDay } from "../src/sim/town/leave";
import { edit } from "../src/sim/town/internal";
const ix = indexLibrary(library);
let town = autoStart(ix, newTown(ix, heroNames, 3));
for (const h of town.roster) town.records[h.id]!.trips = 4;
function profile(t: TownState) {
  const samples: number[] = [];
  for (let i = 0; i < 8; i++) {
    const start = performance.now();
    for (let j = 0; j < 100; j++) edit(t);
    if (i) samples.push(performance.now() - start);
  }
  console.log({
    day: t.day,
    bytes: Buffer.byteLength(exportSave(t, new Date(0))),
    medianMsPer100Edits: samples.sort((a, b) => a - b)[3],
  });
}
for (let day = 12; day <= 3650; day++) {
  town.day = day;
  leaveDay(ix, town, () => {
    throw Error("Unexpected exit");
  });
  const q = town.personal?.need;
  if (q) town = grant(town, q.id, q.kind);
  if ([120, 365, 3650].includes(day)) {
    town = importSave(ix, exportSave(town, new Date(0)));
    profile(town);
  }
}
