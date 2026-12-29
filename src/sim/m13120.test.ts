import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,launch,equip,unequip,kitOut,addParty,sell,type TownState} from "./town";
import {importSave,exportSave} from "./save";
import {historyOf,nameWeapon,inheritance,recordKitTrip} from "./town/itemHistory";
import {forge,trophies,wearGear} from "./town/forge";
import {enchant} from "./town/enchant";
import {homecoming} from "./town/homecoming";
import {resurrect} from "./town/bodies";
import {retire,retireAt} from "./town/settlement";
import {fillLoss} from "./town/relief";

const ix=indexLibrary(library);
const load=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,1),["fighter","scout","mage","fighter"]);
  t.roster[0]!.equipment.weapon="sword";
  t.stash=["sword"];
  t.gold=5000;
  t.materials={"bone-dust":10,"iron-ore":10};
  t.buildings.blacksmith=2;
  t.buildings.library=t.buildings.temple=1;
  return t;
}
function named(){
  const t=guild();
  return nameWeapon(ix,t,t.roster[0]!.id,"weapon","sword","Last Light");
}

it("separates identical copies, keeps the name through workshop changes and guards the store",()=>{
  let t=named();
  const id=t.roster[0]!.id;
  const ref=()=>({heroId:id,slot:"weapon" as const,item:t.roster[0]!.equipment.weapon!});
  expect(t.stash).toEqual(["sword"]);
  expect(historyOf(t,ix.item("sword"))).toBeUndefined();
  wearGear(ix,t.roster[0]!);
  t=forge(ix,t,ref(),"Repair");
  t=forge(ix,t,ref(),"Reforge to Fine");
  t.research.monsters.goblin=500;
  t=load(enchant(ix,t,ref(),"warren"));
  expect(ix.item(ref().item).name).toMatch(/Last Light.*Fine.*Warren/);
  expect(historyOf(t,ix.item(ref().item))?.bearers).toHaveLength(1);
  const stored=ref().item;
  t=unequip(ix,t,id,"weapon");
  t=kitOut(ix,t,t.roster[3]!.id,false);
  expect(t.stash).toContain(stored);
  t=load(sell(ix,t,stored));
  expect(historyOf(t,ix.item(stored))?.end?.action).toBe("Sold");
  expect(t.stash).not.toContain(stored);
});

it("rejects unowned, invalid, repeated, stale and away naming attempts",()=>{
  const t=guild(),id=t.roster[0]!.id;
  for(const words of ["  ","~fake","Test\nMe","x".repeat(25)])
    expect(()=>nameWeapon(ix,t,id,"weapon","sword",words)).toThrow();
  const u=named();
  expect(()=>nameWeapon(ix,u,id,"weapon","sword","Old")).toThrow();
  const v=equip(ix,u,id,"sword");
  expect(()=>nameWeapon(ix,v,id,"weapon","sword"," last   light ")).toThrow();
  expect(()=>nameWeapon(ix,launch(ix,t,heroNames),id,"weapon","sword","Away")).toThrow();
  expect(()=>ix.item("plate~1~plain~none~0~Bad")).toThrow();
});

it("starts at naming, counts settled trips and records a crew victory only once",()=>{
  const t=launch(ix,named(),heroNames);
  const o=t.outings[0]!;
  const item=ix.item(t.roster[0]!.equipment.weapon!);
  expect(historyOf(t,item)?.bearers[0]!.trips).toBe(0);
  homecoming(ix,t,o);
  expect(historyOf(t,item)?.bearers[0]!.trips).toBe(1);
  recordKitTrip(ix,t,[t.roster[0]!],2,{crew:"Party B",kills:["skrag-shardcrown"]});
  recordKitTrip(ix,t,[t.roster[0]!],1,{crew:"Party C",kills:["facet-king"]});
  const history=historyOf(load(t),item)!;
  expect(history.bearers[0]).toMatchObject({trips:3,deepest:2});
  expect(history.victory?.crew).toBe("Party B");
});

it("passes a fallen hero's weapon to a replacement once and leaves it there after resurrection",()=>{
  const start=named();
  const first=start.roster[0]!,next=start.roster[3]!;
  delete next.equipment.weapon;
  start.party=start.roster.slice(0,3).map(h=>h.id);
  const t=launch(ix,addParty(ix,start),heroNames);
  const o=t.outings[0]!;
  const casualty=o.result.party.find(h=>h.id===first.id)!;
  casualty.condition="dead";casualty.hp=0;
  homecoming(ix,t,o);
  const item=first.equipment.weapon!;
  expect(t.stash).toContain(item);
  const u=load(fillLoss(ix,t,0,first.id,next.id,true));
  expect(u.roster.find(h=>h.id===next.id)!.equipment.weapon).toBe(item);
  expect(historyOf(u,ix.item(item))!.bearers.at(-1)?.inheritedFrom).toBe(first.name);
  const v=load(resurrect(ix,u,u.bodies.find(b=>b.hero.id===first.id)!.id));
  expect(v.roster.filter(h=>h.equipment.weapon===item).map(h=>h.id)).toEqual([next.id]);
  expect(v.stash).not.toContain(item);
});

it("keeps a relic’s origin through retirement, inheritance and repeated equipping",()=>{
  let t=guild();
  trophies(ix,t,["foremans-shade"]);
  const first=t.roster[0]!,next=t.roster[1]!;
  t=equip(ix,t,first.id,"shift-bell");
  t.records[first.id]!.trips=retireAt(t,first);
  t=load(retire(t,first.id,"Blacksmith"));
  expect(inheritance(t,ix.item("shift-bell"),next.id)?.id).toBe(first.id);
  t=equip(ix,t,next.id,"shift-bell");
  t=equip(ix,unequip(ix,t,next.id,"accessory"),next.id,"shift-bell");
  const history=historyOf(t,ix.item("shift-bell"))!;
  expect(history.origin).toContain("Foreman");
  expect(history.bearers).toHaveLength(2);
  expect(t.records[next.id]!.diary?.filter(e=>e.words.includes("Last Shift Bell"))).toHaveLength(1);
});

it("accepts old saves without histories and rejects duplicate bearer records",()=>{
  expect(load(guild()).itemHistories).toBeUndefined();
  const t=named();
  const record=t.itemHistories!["named:last light"]!;
  record.bearers.push({...record.bearers[0]!});
  expect(()=>load(t)).toThrow(/invalid item history/);
});
