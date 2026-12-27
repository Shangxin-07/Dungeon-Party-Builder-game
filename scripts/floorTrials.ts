import type { ExpeditionResult } from "../src/sim/expedition";
import type { Index } from "../src/sim/library";
import { tripInjury } from "../src/sim/town/wounds";
import { counts, record } from "./commandTrials";

export const floorCounts=()=>({...counts(),success:0,visited:0,hurtTrips:0,injured:0,unruly:0,
  fights:0,targetFights:0,earlyRetreat:0,immune:0,combat:0,order:0,leader:0,other:0});

// Expedition outcomes partition departures. Other columns count overlapping events.
// A deserter lost on the climb never enters the party's death or injury totals.
export function recordFloor(ix:Index,row:ReturnType<typeof floorCounts>,result:ExpeditionResult,size:number,seed:number) {
  const floor=result.orders.targetFloor;
  record(row,result,size);
  if(result.deepestFloor===floor) row.visited++;
  if(result.outcome==="returned" && result.deepestFloor===floor && !result.deserters?.length &&
    result.party.length===size && result.party.every(h=>h.condition==="ok")) row.success++;
  if(result.outcome==="retreated") {
    if(result.deepestFloor<floor) row.earlyRetreat++;
    const reason=result.log.find(e=>e.turn && e.turn.cause!=="return")?.turn?.cause;
    if(reason && reason!=="return") row[reason]++;
    else row.other++;
  }
  for(const e of result.log) if(e.kind==="fight" && e.monsters) {
    row.fights++;
    if(e.floor===floor) row.targetFights++;
  }
  // A separate stream models the return rolls without advancing the expedition RNG.
  if(result.outcome==="returned" || result.outcome==="retreated") {
    const town={seed:seed^0x5151};
    let injuries=0;
    for(const h of result.party) {
      if(h.condition!=="dead" && tripInjury(ix,town,{...h},result.log)) injuries++;
    }
    row.injured+=injuries;
    if(injuries) row.hurtTrips++;
  }
}
