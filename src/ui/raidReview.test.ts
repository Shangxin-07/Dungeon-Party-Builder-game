import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "./game";
import {autoStart,newTown,TOWN_VERSION} from "../sim/town";
import {nightfall} from "../sim/town/days";
import {exportSave,importSave,migrateTown} from "../sim/save";
import {nightTitle,reportNights} from "./town/RaidReview";

function siege(){
  const town=autoStart(ix,newTown(ix,heroNames,4));
  town.day=71;
  town.dungeon.days=70;
  town.dungeon.floors[1]!.population=35;
  town.dungeon.pressure={charge:0,waves:2,pending:{floor:2,siege:true,due:70}};
  return town;
}

it("keeps defence and the guard intact when the replay expires",()=>{
  const t=siege();
  t.precautions={due:70,kind:"both"};
  const raid=nightfall(ix,t,new Set())!;
  expect(raid.log.length).toBeGreaterThan(0);
  t.raids=[];
  delete t.buildings.palisade;
  const n=reportNights(importSave(ix,exportSave(t,new Date(0))))[0]!;
  expect(n.watch!.parts).toMatchObject({brace:5,muster:6});
  expect(Object.values(n.watch!.parts).reduce((a,b)=>a+b)).toBe(n.defence);
  expect(n.watch!.guard.map(h=>h.id)).toEqual(raid.defenders.map(h=>h.id));
  expect(n.watch!.raiders).toEqual(raid.raiders);
  expect(n.strength-n.defence).toBe(raid.leftover);
});

it("preserves the first warning across nights with no battle",()=>{
  const t=siege();
  t.dungeon.pressure={charge:20,waves:2};
  nightfall(ix,t,new Set());
  const first=t.dungeon.pressure.pending!.firstEstimate!;
  expect(first.day).toBe(72);
  for(let i=0;i<3;i++){
    t.day++;
    nightfall(ix,t,new Set());
  }
  expect(t.pit.at(-1)!.watch!.source!.firstEstimate).toEqual(first);
});

it("retains an interception even if there was no battle",()=>{
  const t=siege();
  for(const floor of t.dungeon.floors)floor.population=0;
  nightfall(ix,t,new Set());
  expect(nightTitle(reportNights(t)[0]!)).toContain("Intercepted");
});

it("reads earlier saves without inventing warnings or duplicating fights",()=>{
  const t=siege();
  nightfall(ix,t,new Set());
  delete t.pit.at(-1)!.watch;
  const old=migrateTown(ix,{...t,version:46})!;
  expect(old.version).toBe(TOWN_VERSION);
  expect(reportNights(old)).toHaveLength(1);
  expect(reportNights(old)[0]!.watch).toBeUndefined();
  old.pit=[];
  expect(reportNights(old)[0]?.day).toBe(71);
});
