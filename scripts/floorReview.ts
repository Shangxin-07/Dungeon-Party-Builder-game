import assert from "node:assert/strict";
import {library} from "../src/content";
import {indexLibrary} from "../src/sim/library";
import {frontier} from "../src/sim/frontier";
import {createRng} from "../src/sim/rng";
import {partyCommand} from "../src/sim/leadership";
import {DEFAULT_ORDERS,runExpedition} from "../src/sim/expedition";
import {addNewFloors,newDungeon} from "../src/sim/dungeon";
import forwardCamp from "../src/content/digsites/forward-camp";
import {gearId,stateFor} from "../src/sim/equipment";
import {terrainPlan} from "../src/sim/terrain";
import {frontierCrew} from "./frontierCrew";
import {floorCounts,recordFloor} from "./floorTrials";

const ix=indexLibrary(library);
const runs=Number(process.argv[2]??100);
assert(Number.isSafeInteger(runs)&&runs>0,"Supply a positive seed count");
const offset=Number(process.argv[5]??0);
assert(Number.isSafeInteger(offset)&&offset>=0,"Supply a non-negative seed offset");
// Optional formation and signal for matched comparisons. Signals assume a familiar crew.
const formation=process.argv[6] || undefined, signal=process.argv[7] || undefined;
assert(formation===undefined || formation==="line" || formation==="loose");
assert(signal===undefined || signal==="mark" || signal==="quick");
const profiles=["entry","familiar","stairs","camp","walk","common","eight","sixVeterans","veteran","mixed","prepared"];
const modes=process.argv[3]?.split(",")??profiles;
const floors=process.argv[4]?.split(",").map(Number)??Array.from({length:10},(_,i)=>i+1);
// The three core encounter counters belong to heart runs, outside this review.
const {reached,shut,intact,...columns}=floorCounts();
const fields=Object.keys(columns) as (keyof typeof columns)[];
console.log(["profile","floor","size","level","lift",...fields].join(","));
for(const floor of floors) {
  assert(Number.isInteger(floor)&&floor>=1&&floor<=10,"Choose floors 1–10");
  const dungeon=newDungeon(ix);
  for(const heart of library.hearts) if(heart.floor<floor) {
    dungeon.hearts[heart.id]={reached:1,shut:{day:1,by:"Review"}};
    addNewFloors(ix,dungeon);
  }
  assert(dungeon.floors[floor-1]);
  for(const mode of modes) {
    assert(profiles.includes(mode),"Unknown profile "+mode);
    const deep=["walk","common","eight","sixVeterans","veteran","mixed"].includes(mode);
    if(deep && (floor<5 || floor>10)) continue;
    if(mode==="stairs" && (floor<2 || floor>5)) continue;
    if(mode==="camp" && floor<7) continue;
    const guide=frontier(floor);
    const size=mode==="sixVeterans"?6:deep?8:guide.size;
    const level=mode==="familiar"?floor+2:deep&&mode!=="eight"?floor+4:guide.level;
    const lift=mode==="walk"||mode==="stairs"?0:Math.min(floor-1,5);
    const row=floorCounts();
    for(let i=1;i<=runs;i++) {
      const seed=(i+offset)*7919+floor;
      const party=frontierCrew(ix,createRng(seed),size,level,"new",mode==="common"?1:floor);
      for(const h of party) {
        assert.equal(h.level,level);
        if(mode!=="mixed") h.alignment="neutral";
        h.morale=50;
      }
      // Compare realistic equipment substitutions, including the displaced item.
      const prepared=mode==="prepared";
      if(prepared) {
        const [fighter,,scout,mage]=party;
        const plan=terrainPlan(ix,floor,party);
        if(floor===1 || floor===2 || floor===7) scout!.equipment.offhand="miners-lamp";
        if(floor===3) mage!.equipment.offhand="holy-symbol";
        if(floor===4) scout!.equipment.armor=gearId({...stateFor(ix.item(scout!.equipment.armor!)),base:"oilskins"});
        if(floor===6) fighter!.equipment.weapon=gearId({...stateFor(ix.item(fighter!.equipment.weapon!)),base:"war-pick"});
        if(floor===8) mage!.equipment.offhand="prism-lens";
        if(floor===9) mage!.equipment.armor=gearId({...stateFor(ix.item(mage!.equipment.armor!)),rune:"winter"});
        if(floor===10) fighter!.equipment.offhand="kiln-fired-shield";
        if(plan) assert(terrainPlan(ix,floor,party)?.ready);
      }
      const captain=party[0]!;
      captain.lead={points:80,trips:0,traits:[],streak:0};
      const c=partyCommand(ix,party,captain.id);
      if(c.over) row.unruly++;
      const result=runExpedition(ix,party,{...DEFAULT_ORDERS,targetFloor:floor,formation,signal},seed,dungeon.floors,{
        familiarity:signal ? Object.fromEntries(party.map(h=>[h.id,party.filter(a=>a!==h).map(a=>a.id)])) : undefined,
        camp:mode==="camp"?{...forwardCamp.levels[0]!.camp!,floor:floor-1}:undefined,
        ...(prepared && floor===5 ? {research:{"foremans-shade":2}} : {}),
        lift,leader:{id:captain.id,desert:c.desert,disobey:c.disobey},
      });
      recordFloor(ix,row,result,size,seed);
    }
    assert.equal(row.returned+row.retreated+row.wiped+row.holed,runs);
    assert(mode==="mixed" || !row.unruly);
    console.log([[mode,formation,signal].filter(Boolean).join("+"),floor,size,level,lift,...fields.map(field=>row[field])].join(","));
  }
}
