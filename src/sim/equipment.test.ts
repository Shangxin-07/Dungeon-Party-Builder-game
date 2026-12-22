import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroNames,library } from "../content";
import { Compare, Forge } from "../ui/town/Forge";
import { indexLibrary } from "./library";
import { gearId,stateFor,runeTotals } from "./equipment";
import { createHero,heroSheet,weaponAttackBonus } from "./hero";
import { runCombat } from "./combat";
import { createRng } from "./rng";
import { exportSave,importSave } from "./save";
import { autoStart,equip,newTown,shopStock,TownError } from "./town";
import { atForge,forge,offers,trophies,wearGear } from "./town/forge";
import { enchant } from "./town/enchant";
import { gearOf } from "./town/internal";

const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,5));
  t.gold=2500;
  t.buildings.blacksmith=3;
  t.buildings.library=1;
  t.stash=["longsword","longsword","plate","ring-focus"];
  t.materials={"iron-ore":14,"deep-silver":6,"mithril-ore":2,"grave-ash":1};
  t.research.monsters.skeleton=500;
  return t;
}

it("builds a named combination on just one item and keeps its properties across saves and rune changes",()=>{
  let t=guild();
  for(const action of ["Reforge to Fine","Reforge to Exceptional","Temper · silver","Inscribe · thirst"])
    t=forge(ix,t,{item:t.stash[0]!},action);
  expect(t.stash[1]).toBe("longsword");
  expect(t.materials["grave-ash"]??0).toBe(0);
  t=enchant(ix,t,{item:t.stash[0]!},"dawn");
  const id=t.stash[0]!;
  expect(ix.item(id).name).toBe("Exceptional Silver Longsword of Dawnfire");
  expect(ix.item(id).value).toBe(ix.item("longsword").value);
  t=importSave(ix,exportSave(equip(ix,t,t.roster[0]!.id,id),new Date()));
  const ref=atForge(ix,t).find(r=>r.item===id)!;
  expect(ref.heroId).toBe(t.roster[0]!.id);
  t=forge(ix,t,ref,"Reforge to Masterwork");
  expect(ix.item(t.roster[0]!.equipment.weapon!).enchantment?.id).toBe("dawn");
  expect(()=>forge(ix,t,ref,"Repair")).toThrow(TownError);
});

it("rejects invalid combinations, stale orders, broken smithies and unaffordable costs",()=>{
  const t=guild();
  for (const id of ["sword~1~plain~ward~1","plate~1~steel~dawn~1","sword~5~steel~none~1",
    "sword~1~steel~none~13","sword-rune-hunt~1~steel~none~0","bandages~1~steel~none~0"])
    expect(()=>ix.item(id)).toThrow();
  const apply=()=>forge(ix,t,{item:"longsword"},"Reforge to Fine");
  t.damaged=["blacksmith"];
  expect(apply).toThrow(/Blacksmith/);
  t.damaged=[];
  t.gold=1;
  expect(apply).toThrow(/gold/);
  t.gold=300;
  t.materials={};
  expect(apply).toThrow(/iron ore/i);
  t.stash=[];
  expect(apply).toThrow(/available/);
  expect(t.gold).toBe(300);
});

it("wear is bounded and repairs keep the fitted rune and material",()=>{
  let t=guild();
  const h=t.roster[0]!;
  const id=gearId({...stateFor(ix.item("longsword")),material:"steel",rune:"thirst"});
  h.equipment.weapon=id;
  for(let i=0;i<15;i++) wearGear(ix,h);
  expect(weaponAttackBonus(ix.item(h.equipment.weapon))).toBe(weaponAttackBonus(ix.item(id))-2);
  t=forge(ix,t,{item:h.equipment.weapon,heroId:h.id,slot:"weapon"},"Repair");
  expect(t.roster[0]!.equipment.weapon).toBe(id);
  expect(t.gold).toBe(2476);
});

it("awards parts once per family per trip and each named item once per guild",()=>{
  const t=guild();
  const kills=["giant-rat","giant-rat","foremans-shade","skrag-shardcrown","facet-king"];
  const parts=trophies(ix,t,kills).map(x=>x.item);
  expect(parts.filter(x=>x==="beast-fang")).toHaveLength(1);
  expect(parts).toContain("mithril-ore");
  const u=importSave(ix,exportSave(t,new Date()));
  trophies(ix,u,kills);
  for(const id of ["shift-bell","ratcatcher","mirror-mail"])
    expect(u.stash.filter(x=>x===id)).toHaveLength(1);
});

it("accessories contribute stats, stay recoverable, and appear in recommendations",()=>{
  const town=guild(),h=town.roster[0]!;
  expect(shopStock(ix,town)).toContain("plate");
  expect(renderToStaticMarkup(createElement(Compare,{town,h,act:()=>{}}))).toContain("Ring of Focus");
  expect(renderToStaticMarkup(createElement(Forge,{town,act:()=>{}}))).toContain("Longsword");
  const dressed=equip(ix,town,h.id,"ring-focus").roster[0]!;
  expect(heroSheet(ix,dressed).derived.accuracy).toBe(heroSheet(ix,h).derived.accuracy+4);
  expect(gearOf(ix,dressed).map(x=>x.item)).toContain("ring-focus");
});

it("resolves all offers and applies on-hit and regeneration effects in actual combat",()=>{
  const t=guild();
  for(const ref of atForge(ix,t)) for(const deal of offers(ix,t,ref))
    expect(ix.item(deal.result).slot).toBe(ix.item(ref.item).slot);
  function log(weapon:string,armor:string) {
    const h=createHero(ix,{name:"Bram",classId:"fighter",id:"h"},createRng(1));
    h.hp=12;
    h.pack=[];
    h.equipment.weapon=gearId({...stateFor(ix.item("longsword")),rune:weapon});
    h.equipment.armor=gearId({...stateFor(ix.item("plate")),rune:armor});
    return runCombat(ix,[h],["goblin","goblin"],{seed:2}).log;
  }
  for(const [weapon,armor] of [["embers","none"],["thirst","none"],["none","renewal"],["warren","none"]] as const){
    const totals=runeTotals(log(weapon,armor).map(combat=>({combat})));
    expect(totals[0]?.[1]).toBeGreaterThan(0);
  }
  expect(log("embers","none").some(e=>e.text.includes("Embers"))).toBe(true);
  expect(log("thirst","none").some(e=>e.kind==="heal")).toBe(true);
  expect(log("none","renewal").some(e=>e.kind==="heal" && e.round>1)).toBe(true);
});
