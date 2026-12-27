import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { runCombat } from "./combat";
import { gearId, stateFor } from "./equipment";
import { createStarterParty } from "./hero";
import { indexLibrary } from "./library";
import { createRng } from "./rng";
import { trapSpotChance } from "./rooms";
import { preparedGround, terrainPlan } from "./terrain";
import { autoStart, newTown } from "./town";
import { terrainRoute } from "./town/terrain";
import { monsterNeeds } from "./research";

const ix = indexLibrary(library);
const crew = () => createStarterParty(ix, heroNames, createRng(10), ["fighter","cleric","mage","scout"]);
const town = () => autoStart(ix,newTown(ix,heroNames,7));

it("uses trap scouting odds including both caps", () => {
  expect(trapSpotChance(50,40)).toBe(0.6);
  expect(trapSpotChance(0,90)).toBe(0.05);
  expect(trapSpotChance(150,10)).toBe(0.95);
});

it.each([
  [2,"miners-lamp","evasion",2],
  [3,"holy-symbol","resist",5],
  [4,"oilskins","initiative",2],
  [6,"war-pick","armor",-2],
  [7,"miners-lamp","accuracy",3],
  [8,"prism-lens","spellPower",2],
] as const)("counters floor %i once, without modifying floor definitions", (floor,item,stat,amount) => {
  const party = crew();
  const ground = ix.floor(floor).ground!;
  const original = structuredClone(ground);
  expect(preparedGround(ix,ground,party)).toBe(ground);
  const slot = ix.item(item).slot;
  if (slot!=="offhand" && slot!=="weapon" && slot!=="armor") throw Error("Expected gear");
  party[0]!.equipment[slot] = item;
  party[1]!.equipment[slot] = item;
  const modified = preparedGround(ix,ground,party)!;
  const side = floor===6 ? "monsters" : "heroes";
  expect(modified[side]?.filter(p=>p.type==="modifyStat" && p.stat===stat && p.amount===amount)).toHaveLength(1);
  expect(ground).toEqual(original);
});

it("needs two standing frontliners to lay the guide rope",()=>{
  const party = crew();
  party[0]!.equipment.armor = "oilskins";
  expect(terrainPlan(ix,4,party)?.ready).toBe(true);
  party[1]!.row = "back";
  expect(terrainPlan(ix,4,party)?.ready).toBe(false);
});

it("checks the wearer and specialist anew for every fight and logs the crew benefit",()=>{
  const party = crew();
  const ground = ix.floor(8).ground!;
  party[0]!.equipment.offhand = "prism-lens";
  const fight = runCombat(ix,party,["giant-rat"],{seed:9,ground});
  const text = fight.log.find(e=>e.kind==="ground")!.text;
  expect(text).toContain("Separate the reflections");
  expect(text).toContain(party[2]!.name);
  expect(text).toContain(party[0]!.name);
  party[2]!.condition = "downed";
  expect(preparedGround(ix,ground,party)).toBe(ground);
  party[2]!.condition = "ok";
  party[0]!.condition = "dead";
  expect(preparedGround(ix,ground,party)).toBe(ground);
});

it("distinguishes a forged Winter rune from other treatments and a Kiln shield",()=>{
  const party=crew();
  const gear={...stateFor(ix.item("chainmail")),material:"prism",quality:3};
  party[0]!.equipment.armor=gearId(gear);
  expect(terrainPlan(ix,9,party)?.ready).toBe(false);
  party[0]!.equipment.armor=gearId({...gear,rune:"winter"});
  expect(preparedGround(ix,ix.floor(9).ground,party)?.heroes).toContainEqual({type:"resist",damageType:"fire",percent:15});
  expect(terrainPlan(ix,10,party)?.ready).toBe(false);
  party[0]!.equipment.offhand="kiln-fired-shield";
  expect(preparedGround(ix,ix.floor(10).ground,party)?.heroes).toContainEqual({type:"resist",damageType:"fire",percent:30});
});

it("warns only on a traversed ward, respects research and hides unknown names",()=>{
  const t=town();
  t.gold=1000;
  t.orders.targetFloor=6;
  t.buildings["mine-cage"]=5;
  expect(terrainRoute(ix,t)).toMatchObject({first:6,wards:[]});
  t.cage={trips:0,mode:"sealed"};
  expect(terrainRoute(ix,t).wards[0]).toContain("unknown spirit");
  t.research.monsters["foremans-shade"]=1;
  expect(terrainRoute(ix,t).wards[0]).toContain("Foreman's Shade");
  t.research.monsters["foremans-shade"]=monsterNeeds(ix,ix.monster("foremans-shade"))[0];
  expect(terrainRoute(ix,t).wards).toEqual([]);
});

it("only flags the Mire Behemoth when attacking its lair",()=>{
  const t=town();
  t.orders.targetFloor=4;
  expect(terrainRoute(ix,t).wards).toEqual([]);
  t.orders.lair="mire-wallow";
  expect(terrainRoute(ix,t).wards[0]).toContain("Behemoth");
  t.orders.mission="sneak";
  expect(terrainRoute(ix,t).wards).toEqual([]);
});
