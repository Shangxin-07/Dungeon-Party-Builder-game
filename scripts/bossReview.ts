import {bossMoves} from "../src/sim/combat/bossMoves";
import assert from "node:assert/strict";
import { library } from "../src/content";
import { addNewFloors, newDungeon } from "../src/sim/dungeon";
import { DEFAULT_ORDERS, runExpedition, type StandingOrders } from "../src/sim/expedition";
import { frontier } from "../src/sim/frontier";
import { indexLibrary } from "../src/sim/library";
import { majorFights, type EncounterKind } from "../src/sim/majorFights";
import { createRng } from "../src/sim/rng";
import { shardPlaces } from "../src/sim/shards";
import { frontierCrew } from "./frontierCrew";

const ix=indexLibrary(library);
const samples=Number(process.argv[2] ?? 100);
assert(Number.isSafeInteger(samples) && samples>0);
const floors=process.argv[3]?.split(",").map(Number) ?? library.floors.map(f=>f.depth);
interface Trial {
  kind:EncounterKind;
  floor:number;
  monster:string;
  profile:string;
  size:number;
  level:number;
  orders?:Partial<StandingOrders>;
  studied?:boolean;
}
function trial({kind,floor,monster,profile,size,level,orders,studied}:Trial) {
  if (!floors.includes(floor)) return;
  const dungeon=newDungeon(ix);
  for (const h of library.hearts) if (h.floor<floor) {
    dungeon.hearts[h.id]={reached:1,shut:{day:1,by:"Review"}};
    addNewFloors(ix,dungeon);
  }
  assert(dungeon.floors[floor-1]);
  const row={declined:0,fought:0,slain:0,won:0,secured:0,intact:0,deathTrips:0,fightDeathTrips:0,wiped:0,wardRetreats:0,rounds:0};
  let strikes=0,counters=0,exposure=0;
  const escorts=new Map<string,number>(), summons=new Map<string,number>();
  const count=(map:Map<string,number>,ids:string[])=>{
    for(const id of ids) map.set(id,(map.get(id)??0)+1);
  };
  for(let i=1;i<=samples;i++) {
    const seed=i*7919+floor;
    const crew=frontierCrew(ix,createRng(seed),size,level,"new",profile.startsWith("common")?1:profile.startsWith("fine")?3:floor);
    assert.equal(crew.length,size);
    for(const h of crew){h.alignment="neutral";h.morale=50;}
    const r=runExpedition(ix,crew,{...DEFAULT_ORDERS,targetFloor:floor,...orders},seed,dungeon.floors,{
      lift:Math.min(5,floor-1),
      shards:orders?.bearer?[orders.bearer]:[],
      research:studied?{[kind==="guardian"?"foremans-shade":monster]:2}:{},
    });
    if(r.log.some(e=>e.declinedChallenge)) row.declined++;
    if(r.party.some(h=>h.condition==="dead")) row.deathTrips++;
    if(r.log.some(e=>e.turn?.cause==="immune")) row.wardRetreats++;
    if(r.outcome==="wiped") row.wiped++;
    const fight=majorFights(ix,r.log).find(f=>f.monster===monster && f.floor===floor);
    if(!fight) continue;
    row.fought++;
    for(const m of fight.moves){
      if(!m.targets)continue;
      strikes++;
      if(m.countered)counters++;
      exposure+=m.targets*m.perTarget;
    }
    if(fight.deaths) row.fightDeathTrips++;
    count(escorts,fight.escort);
    count(summons,fight.summons);
    row.rounds+=fight.rounds;
    if(fight.slain) row.slain++;
    if(!fight.won) continue;
    row.won++;
    const secured=kind==="guardian"?r.core?.shut:kind==="lair"?r.lair?.outcome==="slain":
      orders?.bearer?r.shards?.includes(orders.bearer):fight.slain;
    if(!secured) continue;
    row.secured++;
    if(r.outcome==="returned" && r.party.length===size && r.party.every(h=>h.condition==="ok")) row.intact++;
  }
  const list=(map:Map<string,number>)=>[...map].sort().map(([id,n])=>id+"="+n).join("|");
  console.log([kind,floor,monster,profile,size,level,samples,...Object.values(row),list(escorts),list(summons),...(process.argv[4]==="counter"?[strikes,counters,exposure]:[])].join(","));
}
console.log("kind,floor,monster,profile,size,level,sent,declined,fought,slain,won,secured,intact,deathTrips,fightDeathTrips,wiped,wardRetreats,rounds,escorts,summons"+(process.argv[4]==="counter"?",strikes,counters,exposure":""));
if(process.argv[4]==="tender"){
  for(const [size,level] of [[6,10],[8,12],[7,16],[8,16],[8,21],[10,18],[12,18]] as const)
    for(const kit of ["common","fine","masterwork"]) for(const formation of [undefined,"loose"] as const)
      trial({kind:"guardian",floor:10,monster:"the-tender",size,level,
        profile:kit+"-"+(formation??"open"),orders:{core:true,formation}});
}else if(process.argv[4]==="counter"){
  const compare=(floor:number,monster:string,kind:EncounterKind,orders:Partial<StandingOrders>)=>{
    const move=bossMoves[monster];
    if(!move)return;
    for(const level of (kind==="guardian"?[12,14]:[floor+5]))for(const size of [6,11])for(const formation of [undefined,move.counter]){
      trial({kind,floor,monster,size,level,profile:formation??"open",orders:{...orders,formation}});
    }
  };
  for(const {source:s} of shardPlaces(ix).values())if(s.kind==="bearer")compare(s.floor,s.monster,"bearer",{bearer:s.id});
  for(const h of library.hearts)compare(h.floor,h.guardian,"guardian",{core:true});
}else{
for(const {source} of shardPlaces(ix).values()) if(source.kind==="bearer") {
  const {floor,monster}=source, {size}=frontier(floor);
  const level=Math.max(floor,Math.ceil(source.stand/size));
  for(const extra of [0,2]) trial({kind:"bearer",floor,monster,profile:extra?"trained":"entry",
    size,level:level+extra,orders:{bearer:source.id}});
}
for(const l of library.lairs) for(const studied of [false,true])
  trial({kind:"lair",monster:l.monster,floor:l.floor,level:l.floor+2,size:4,
    orders:{lair:l.id},profile:studied?"studied":"unknown",studied});
for(const h of library.hearts) for(const size of [6,8,11])
  for(const studied of h.floor===5 ? [false,true] : [false])
    trial({kind:"guardian",floor:h.floor,monster:h.guardian,size,level:Math.max(10,h.floor+4),
      profile:studied?"shade-studied":"assault",orders:{core:true},studied});
for(const m of library.monsters) if(m.variant) {
  const floor=Math.ceil(m.variant.minLevel ?? 1);
  trial({kind:"variant",floor,monster:m.id,size:4,level:floor+1,profile:"natural"});
  if(m.ward) trial({kind:"variant",floor,monster:m.id,size:4,level:floor+1,profile:"studied",studied:true});
}
}
