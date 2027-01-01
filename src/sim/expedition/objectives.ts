import type { StandingOrders } from "./orders";
import type { ExpeditionResult } from "./report";

export const objectives = {
  escort: { name:"Escort a cartographer", hours:4,
    detail:"Fight through the floor while the cartographer maps it. Bring the finished map home for a scouting report." },
  cache: { name:"Search for a cache", hours:3,
    detail:"Search the last gallery for a hidden strongbox. Your best Scouting sets the chance of finding it." },
  specimen: { name:"Collect a specimen", hours:2,
    detail:"Preserve a Library sample from a suitable monster killed on the target floor. A quiet floor can leave you empty-handed." },
  artefact: { name:"Recover an artefact", hours:5,
    detail:"Read the marks on an old reliquary. Your best Lore sets the chance of recovering a Strange Trinket for the Library and local materials if space permits. Floor 3 also yields deep silver." },
} as const;
export type Objective = keyof typeof objectives;
export const jobs=Object.keys(objectives) as Objective[];

export function fieldJob(o: StandingOrders) {
  return o.objective && jobs.includes(o.objective) && !o.rescue && !o.mission && !o.lair &&
    !o.bearer && !o.clearPercent && !o.core && !o.stone && !o.seal ? o.objective : undefined;
}

export function fieldOutcome(r:ExpeditionResult) {
  const job=fieldJob(r.orders);
  const home=r.outcome==="returned" || r.outcome==="retreated";
  if(!job) {
    if(r.orders.mission!=="scout" || r.orders.rescue) return;
    const n=r.intel?.find(i=>i.floor===r.orders.targetFloor);
    return {success:!!(home && n && n.rooms===n.of), text:!home?"Survey lost":
      n?"Survey · "+n.rooms+"/"+n.of+" rooms mapped on floor "+n.floor:"Survey · target floor not reached"};
  }
  const success=job==="escort" ? home && !!r.intel?.some(n=>n.floor===r.orders.targetFloor && n.rooms===n.of)
    : [...r.haul,...(r.porterHaul??[])].some(h=>h.fieldFind);
  const text=success ? (job==="escort"?"Cartographer home with the map":"Find brought home") :
    !home?"Crew did not return":!r.fieldNote?"Turned back before the job":r.fieldNote;
  return {success,text};
}
