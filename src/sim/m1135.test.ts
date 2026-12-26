import { expect, it } from "vitest";
import { library, heroNames } from "../content";
import { conversations } from "../ui/tutorial/conversations";
import { gearId, stateFor } from "./equipment";
import { encounterWeight } from "./encounter";
import { DEFAULT_ORDERS } from "./expedition/orders";
import { indexLibrary } from "./library";
import { breach } from "./raid";
import { autoStart, newTown } from "./town";
import { repairBatch, repairPlan, offers } from "./town/forge";
import { maintain } from "./town/delegation";
import { kitOut } from "./town/gear";
import { floorSample } from "./town/homecoming";
import { respond } from "./town/investigations";
import { retainerBill } from "./town/read";

const ix=indexLibrary(library);
const worn=(id:string,wear:number)=>gearId({...stateFor(ix.item(id)),wear});
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,5));
  t.buildings.blacksmith=2;
  t.gold=500;
  t.roster[0]!.equipment.weapon=worn("longsword",12);
  t.roster[1]!.equipment.armor=worn("leather-armor",6);
  t.parties=[{name:"A",heroes:[t.roster[0]!.id],porters:[],orders:DEFAULT_ORDERS}];
  return t;
}

it("gives all ten floors distinct scenes, native encounters and useful materials",()=>{
  expect(new Set(library.floors.map(f=>f.identity?.scene)).size).toBe(10);
  for (const f of library.floors) {
    const info=f.identity!;
    expect(ix.item(info.part).slot).toBe("material");
    for (const id of info.packs){
      const e=library.encounters.find(e=>e.id===id)!;
      const ratio=encounterWeight(e,f.depth,ix)/encounterWeight(e,f.depth);
      if (f.depth===1) expect(ratio).toBe(1);
      else expect(ratio).toBeGreaterThan(1);
    }
  }
});

it("only samples normal successful delves with three real kills at destination",()=>{
  const r={orders:{...DEFAULT_ORDERS,targetFloor:3},outcome:"returned" as const,floorKills:{2:8,3:3}};
  expect(floorSample(ix,r)).toBe("votive-silver");
  expect(floorSample(ix,{...r,floorKills:{2:8,3:2}})).toBeUndefined();
  expect(floorSample(ix,{...r,outcome:"retreated"})).toBeUndefined();
  for (const mission of ["scout","rescue","recover","sneak"] as const)
    expect(floorSample(ix,{...r,orders:{...r.orders,mission}})).toBeUndefined();
});

it("keeps early raids gentle and lets defence reduce the cost of a breach",()=>{
  expect(breach(20,10,14).rank).toBe(0);
  expect([12,13,16,17].map(d=>breach(20,d,15).fatigue)).toEqual([16,8,8,0]);
});

it("quotes equipped gear at home and repairs only the saved crew selected",()=>{
  const t=guild();
  t.stash=[worn("plate",12)];
  expect(repairPlan(ix,t).cost).toBe(36);
  expect(conversations(ix,t).find(x=>x.id==="smith-maintenance")?.text).toContain("36 gold");
  expect(()=>repairBatch(ix,t,0,36)).toThrow();
  const next=repairBatch(ix,t,0,24);
  expect(next.gold).toBe(476);
  expect(repairPlan(ix,next).cost).toBe(12);
  expect(t.gold).toBe(500);
  expect(next.stash).toEqual(t.stash);
});

it("daily repairs are opt-in, worst first and never spend payroll or the reserve",()=>{
  const t=guild();
  maintain(ix,t);
  expect(t.gold).toBe(500);
  t.repairReserve=476;
  maintain(ix,t);
  expect(t.roster[0]!.equipment.weapon).toBe("longsword");
  expect(t.gold).toBe(476);
  t.gold=retainerBill(ix,t)+11;
  t.repairReserve=0;
  maintain(ix,t);
  expect(repairPlan(ix,t).cost).toBe(12);
});

it("reforging repairs wear and Kit out keeps real leather over camp leathers",()=>{
  const t=guild(), h=t.roster[1]!;
  const ref={heroId:h.id,item:h.equipment.armor!,slot:"armor" as const};
  const fine=offers(ix,t,ref).find(x=>x.action==="Reforge to Fine")!;
  expect(stateFor(ix.item(fine.result)).wear).toBe(0);
  t.stash=["work-leathers","leather-armor"];
  expect(kitOut(ix,t,h.id,false).roster[1]!.equipment.armor).toBe(ref.item);
});

it("an injured investigator can discuss a clue at home without going on a trip",()=>{
  const t=guild(), h=t.roster[0]!;
  h.injuries=[{id:"wound",days:3}];
  h.fatigue=100;
  t.investigations=[{floor:2,origin:h.name,owner:h.id,name:h.name,opened:1,history:[]}];
  const accepted=respond(t,2,h.id,"accept");
  expect(accepted.investigations![0]!.accepted).toBe(t.day);
  accepted.investigations![0]!.found=t.day;
  const next=respond(accepted,2,h.id,"study");
  expect(next.roster[0]!.stats.DEX).toBe(h.stats.DEX+1);
  expect(next.roster[0]!.injuries).toEqual(h.injuries);
});
