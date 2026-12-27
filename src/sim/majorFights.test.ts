import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {frontierCrew} from "../../scripts/frontierCrew";
import {DEFAULT_ORDERS, runExpedition} from "./expedition";
import {newDungeon} from "./dungeon";
import {indexLibrary} from "./library";
import {majorEnemies, majorFights} from "./majorFights";
import {monsterNeeds} from "./research";
import {createRng} from "./rng";
import {autoStart,newTown} from "./town";
import {majorThreat} from "./town/majorThreat";

const ix=indexLibrary(library);
function assault(seed:number,studied=false) {
  const crew=frontierCrew(ix,createRng(seed),8,10,"new",5);
  for(const h of crew){h.alignment="neutral";h.morale=50;}
  return runExpedition(ix,crew,{...DEFAULT_ORDERS,targetFloor:5,core:true},seed,newDungeon(ix).floors,
    {lift:4,research:studied?{"foremans-shade":2}:{}});
}

it("distinguishes rare variants, lair foes, bearers and heart guardians",()=>{
  const catalogue=majorEnemies(ix);
  expect(catalogue.get("mire-behemoth")).toBe("lair");
  expect(catalogue.get("foremans-shade")).toBe("variant");
  expect(catalogue.get("skrag-shardcrown")).toBe("bearer");
  expect(catalogue.get("the-tender")).toBe("guardian");
  expect(catalogue.has("slime")).toBe(false);
});

it("reports a killed guardian separately from its surviving escort and the shutdown",()=>{
  const r=assault(118790);
  const fights=majorFights(ix,r.log);
  expect(fights.find(f=>f.kind==="guardian")).toMatchObject({slain:true,won:false,summons:["lost-delver"],escort:expect.arrayContaining(["foremans-shade"])});
  expect(r.core?.shut).toBeFalsy();
  expect(assault(118790,true).core?.shut).toBeTruthy();
});

it("does not count an unfinished fight and can read older end events",()=>{
  const r=assault(7924,true);
  const i=r.log.findIndex(e=>e.monsters?.some(m=>m.monsterId==="hearthborn"));
  const j=r.log.findIndex((e,k)=>k>i && e.combat?.kind==="end");
  expect(j).toBeGreaterThan(i);
  expect(majorFights(ix,r.log.slice(i,j))).toEqual([]);
  delete r.log[j]!.combat!.winner;
  expect(majorFights(ix,r.log.slice(i,j+1)).find(f=>f.kind==="guardian")?.won).toBe(true);
});

it("shows the conscious level margin and records a refusal without counting a fight",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.roster=frontierCrew(ix,createRng(7920),4,4,"new",1);
  t.party=t.roster.map(h=>h.id);
  t.orders={...DEFAULT_ORDERS,targetFloor:1,bearer:"diggings-bearer"};
  expect(majorThreat(ix,t)?.notes.join(" ")).toContain("Disarm");
  expect(majorThreat(ix,t)?.notes[0]).toContain("16/14");
  expect(majorThreat(ix,t)?.notes[0]).toContain("any one hero");
  t.roster.pop();
  expect(majorThreat(ix,t)?.notes[0]).toContain("Short by 2");
  const r=runExpedition(ix,t.roster,t.orders,7920,newDungeon(ix).floors,{shards:["diggings-bearer"]});
  expect(r.log.find(e=>e.declinedChallenge)?.declinedChallenge).toMatchObject({levels:12,required:14});
  expect(majorFights(ix,r.log)).toEqual([]);
});

it("keeps unknown escorts anonymous, honours research and skips scout orders",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.orders={...DEFAULT_ORDERS,targetFloor:5,core:true};
  expect(majorThreat(ix,t)?.notes.join(" ")).toContain("unknown escort");
  expect(majorThreat(ix,t)?.notes.join(" ")).not.toContain("Shade");
  t.story["flooded-shafts-sealed"]=4;
  expect(majorThreat(ix,t)?.notes.join(" ")).toContain("old shift");
  t.research.monsters["foremans-shade"]=1;
  expect(majorThreat(ix,t)?.notes.join(" ")).toContain("Foreman's Shade");
  t.research.monsters["foremans-shade"]=monsterNeeds(ix,ix.monster("foremans-shade"))[0];
  expect(majorThreat(ix,t)?.notes.join(" ")).not.toContain("must flee");
  t.orders.mission="scout";
  expect(majorThreat(ix,t)).toBeUndefined();
});

it("shows the lair ward and switches to the studied report without warning a sneak party of a planned kill",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const l=library.lairs[0]!;
  t.orders={...DEFAULT_ORDERS,targetFloor:l.floor,lair:l.id};
  expect(majorThreat(ix,t)?.notes.join(" ")).toContain("must flee");
  t.research.monsters[l.monster]=monsterNeeds(ix,ix.monster(l.monster))[0];
  expect(majorThreat(ix,t)?.notes.join(" ")).not.toContain("must flee");
  t.orders.mission="sneak";
  expect(majorThreat(ix,t)).toBeUndefined();
});

it("shows actual fire cover and studied counters for the Coalstone",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.roster=frontierCrew(ix,createRng(7920),6,11,"new",7);
  t.party=t.roster.map(h=>h.id);
  t.orders={...DEFAULT_ORDERS,targetFloor:7,core:true};
  const preview=()=>majorThreat(ix,t)?.notes.join(" ");
  expect(preview()).not.toContain("Heat Blast");
  expect(preview()).toContain("/6 with fire resistance");
  expect(preview()).not.toContain("weak to cold");
  t.research.monsters["banked-fire"]=monsterNeeds(ix,ix.monster("banked-fire"))[0];
  expect(preview()).toContain("weak to cold");
  expect(preview()).toContain("regenerate");
});
