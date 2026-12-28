import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {frontierCrew} from "../../scripts/frontierCrew";
import {indexLibrary} from "./library";
import {createRng} from "./rng";
import {newDungeon} from "./dungeon";
import {DEFAULT_ORDERS,runExpedition,type StandingOrders} from "./expedition";
import {fieldJob,fieldOutcome,jobs,objectives} from "./expedition/objectives";
import {autoStart,newTown,launchAndWait,addParty,pickParty,setOrders,usualHours} from "./town";
import {returnWindow} from "./town/career";
import {exportSave,importSave} from "./save";

const ix=indexLibrary(library);
function trip(o:Partial<StandingOrders>,seed=7920){
  const crew=frontierCrew(ix,createRng(seed),4,3,"new",1);
  for(const h of crew){h.alignment="neutral";h.morale=50;}
  return runExpedition(ix,crew,{...DEFAULT_ORDERS,...o},seed,newDungeon(ix).floors);
}
it("lets a cartographer map only the destination while a scout surveys the route",()=>{
  const survey=trip({mission:"scout",targetFloor:2});
  expect(survey.intel?.map(n=>n.floor)).toEqual([1,2]);
  const escort=trip({objective:"escort",targetFloor:2});
  expect(escort.intel?.map(n=>n.floor)).toEqual([2]);
  expect(escort.slipped).toBe(0);
  expect(fieldOutcome(escort)?.success).toBe(true);
});
it("checks retreat before fieldwork and never awards a map for turning back",()=>{
  const crew=frontierCrew(ix,createRng(7920),4,3,"new",1);
  for(const hero of crew) { hero.pack=[]; hero.morale=100; }
  const r=runExpedition(ix,crew,{...DEFAULT_ORDERS,objective:"escort",retreat:{kind:"out-of-potions"}},7920,newDungeon(ix).floors);
  expect(r.log.some(e=>e.turn?.cause==="order")).toBe(true);
  expect(r.outcome).toBe("retreated");
  expect(r.intel).toBeUndefined();
  expect(fieldOutcome(r)?.success).toBe(false);
});
it("uses the assigned extra time and a real haul slot even under valuables-only orders",()=>{
  for(const objective of jobs) {
    expect(usualHours(ix,{...DEFAULT_ORDERS,objective})-usualHours(ix,DEFAULT_ORDERS)).toBeCloseTo(objectives[objective].hours);
    if(objective==="escort")continue;
    const r=[7920,15839,23758,31677].map(seed=>trip({objective,loot:"valuable"},seed)).find(r=>fieldOutcome(r)?.success)!;
    const find=r.haul.find(h=>h.fieldFind)!;
    expect(find).toBeDefined();
    if(objective==="artefact"){
      expect(find.item).toBe("trinket");
      expect(r.log.some(e=>e.text.includes("beside the reliquary"))).toBe(true);
    }
    if(objective==="specimen")expect(ix.item(find.item).research?.monsters?.some(m=>r.kills.includes(m))).toBe(true);
  }
});
it("keeps filed jobs through reload but clears them on other orders",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.party=t.roster.slice(0,4).map(h=>h.id);
  t.orders={...DEFAULT_ORDERS,objective:"cache"};
  const saved=importSave(ix,exportSave(addParty(ix,t),new Date(0)));
  expect(pickParty(ix,saved,saved.parties.length-1).orders.objective).toBe("cache");
  expect(setOrders(ix,t,{...t.orders,clearPercent:50}).orders.objective).toBeUndefined();
  for(const conflict of [{core:true},{rescue:"help"},{mission:"scout" as const},{stone:"stone"},{bearer:"bearer"},{lair:"lair"}])
    expect(fieldJob({...t.orders,...conflict})).toBeUndefined();
});
it("keeps the pre-departure date in the report and delivers the cartographer's map",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.party=t.roster.slice(0,4).map(h=>h.id);
  t.orders={...DEFAULT_ORDERS,objective:"escort"};
  const plan=returnWindow(ix,t);
  const back=launchAndWait(ix,t,heroNames);
  expect(back.lastTrip?.expected).toBe(plan.due);
  expect(back.lastTrip?.back).toBe(back.day);
  expect(back.intel[1]?.rooms).toBeGreaterThan(0);
});
it("allows for camp stops on long fighting routes and skips them when riding",()=>{
  const o={...DEFAULT_ORDERS,targetFloor:7};
  expect(usualHours(ix,o)).toBeGreaterThan(usualHours(ix,{...o,mission:"scout"}));
  expect(usualHours(ix,o,5)).toBe(usualHours(ix,{...o,mission:"scout"},5));
  const heart=library.hearts.find(h=>h.floor===7)!;
  expect(usualHours(ix,{...o,core:true},5)-usualHours(ix,o,5)).toBeCloseTo(heart.walkHours+heart.shutHours+library.time.fight.hours);
});
