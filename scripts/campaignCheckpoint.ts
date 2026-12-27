import {writeFileSync} from "node:fs";
import {join} from "node:path";
import {isDeepStrictEqual} from "node:util";
import type {Index} from "../src/sim/library";
import {exportSave,importSave} from "../src/sim/save";
import {reportKey,unpackTrip} from "../src/sim/replayArchive";
import type {TownState} from "../src/sim/town";

/** Compare the live state with what a player would get after reloading.
 * JSON omits undefined properties, so compare the JSON forms of both. */
export function checkpoint(ix:Index,t:TownState,dir:string){
  const saved=exportSave(t,new Date(0));
  const loaded=importSave(ix,saved);
  const plain=(v:unknown)=>JSON.parse(JSON.stringify(v));
  if(!isDeepStrictEqual(plain(t),plain(loaded))){
    const keys=Object.keys(t) as (keyof TownState)[];
    const changed=keys.filter(k=>!isDeepStrictEqual(plain([t[k]]),plain([loaded[k]])));
    throw new Error("Reload changed day "+t.day+" fields "+changed.join(", "));
  }
  for(const a of loaded.replayArchive??[]){
    const r=unpackTrip(a.report);
    if(reportKey(r)!==a.key||r.day!==a.day||!isDeepStrictEqual(r.party.map(h=>h.name),a.heroes))
      throw new Error("Lost the link to archived trip "+a.key);
  }
  writeFileSync(join(dir,"day-"+t.day+".json"),saved);
  console.log("Checkpoint",JSON.stringify({day:t.day,bytes:Buffer.byteLength(saved),heroes:t.roster.length,
    gold:t.gold,diary:Object.values(t.records).reduce((sum,h)=>sum+(h.diary?.length??0),0),
    trips:t.trips.length,archive:t.replayArchive?.length??0}));
  return loaded;
}
