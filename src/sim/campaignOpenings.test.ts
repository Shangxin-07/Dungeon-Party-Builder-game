import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {spawnRate} from "./dungeon";
import {indexLibrary} from "./library";
import {exportSave,importSave} from "./save";
import {launch,newTown,payDay,payShares,rest,type TownState} from "./town";
import {chooseLegacy} from "./town/afterStone";
import {ageing} from "./town/ageing";
import {resurrect} from "./town/bodies";
import {repair} from "./town/buildings";
import {deserterHome} from "./town/deserters";
import {familyTree} from "./town/familyTree";
import {homecoming,returnHero} from "./town/homecoming";
import {businesses} from "./town/localWork";
import {giveUp} from "./town/lost";
import {openCampaign,openings,type Opening} from "./town/openings";
import {trade} from "./town/posts";
import {cantLaunch,owedTotal} from "./town/read";
import {hire} from "./town/roster";
import {openShards} from "./town/shards";
import {writeWill} from "./town/wills";

const ix=indexLibrary(library);
const open=(id:Opening,seed=4)=>openCampaign(ix,heroNames,seed,id);
const serialise=(t:TownState)=>exportSave(t,new Date(0));
const reload=(t:TownState)=>importSave(ix,serialise(t));
const advance=(t:TownState)=>rest(ix,t,heroNames);

it("leaves the original tutorial camp and random sequence alone",()=>{
  expect(open("camp")).toEqual(newTown(ix,heroNames,4,{camp:true}));
});

it.each(Object.keys(openings) as Opening[])("saves and advances the %s opening deterministically",id=>{
  const t=open(id);
  expect(t.opening).toBe(id==="camp"?undefined:id);
  expect(serialise(reload(t))).toBe(serialise(open(id)));
  expect(serialise(advance(t))).toBe(serialise(advance(reload(t))));
});

it("rejects an unrecognised menu choice in a file",()=>{
  expect(()=>reload({...open("camp"),opening:"constructor" as "debt"})).toThrow(/campaign opening/);
});

it("uses ordinary back pay, repairs, free hiring and camp bartering",()=>{
  const t=open("debt");
  expect(owedTotal(t)).toBe(100);
  expect(cantLaunch(ix,t)).toBeUndefined();
  const next=advance(t);
  expect(next.gold).toBe(0);
  expect(owedTotal(next)).toBe(30);
  let exiles=open("exiles");
  expect(exiles.camp).toBe(true);
  for(let i=0;i<4;i++)exiles=trade(ix,exiles,0);
  expect(exiles.materials.timber).toBe(4);
  expect(exiles.gold).toBe(80);
  const wealth=open("wealth");
  expect(wealth.roster).toHaveLength(0);
  expect(hire(ix,wealth,wealth.recruits[0]!.id).gold).toBe(2000);
  const ruined=open("ruin");
  expect(ruined.damaged).toEqual(["gate","palisade","blacksmith"]);
  expect(advance(repair(ix,ruined,"gate")).damaged).not.toContain("gate");
});

it("honours payroll on the road without changing the departure report",()=>{
  const t=open("debt");
  t.gold=500;
  const away=launch(ix,t,heroNames);
  const home=advance(reload(away));
  expect(home.outings).toHaveLength(0);
  expect(owedTotal(home)).toBe(0);
  expect(owedTotal(away)).toBe(100);
  expect(home.lastTrip!.result.party.map(h=>h.owed)).toEqual([25,25,25,25]);
});

it("keeps partial and unpaid shares when missing crew return and adds new shares once",()=>{
  const t=launch(ix,open("debt"),heroNames);
  const o=t.outings[0]!;
  t.gold=70;
  payDay(ix,t);
  const balances=t.roster.map(h=>h.owed);
  expect(balances).toEqual([undefined,undefined,5,25]);
  t.day=o.expected+ix.lib.rescue.lostDays;
  const lost=reload(giveUp(ix,t,o.id));
  expect(lost.roster).toHaveLength(0);
  const missing=lost.outings[0]!.result.party;
  for(const h of missing)returnHero(lost,h);
  expect(lost.roster.map(h=>h.owed)).toEqual(balances);
  const shares=payShares(ix,lost,lost.roster,100);
  expect(owedTotal(lost)).toBe(30+Object.values(shares).reduce((a,b)=>a+b,0));
  expect(missing.every(h=>h.owed===25)).toBe(true);
});

it("keeps a deserter's settled balance and a fallen hero's partial balance through revival",()=>{
  const t=launch(ix,open("debt"),heroNames);
  const o=t.outings[0]!;
  t.gold=70;
  payDay(ix,t);
  const h=o.result.party.shift()!;
  deserterHome(ix,t,o,{id:h.id,name:h.name,hero:h,home:true,left:1,back:2,floor:1,room:1,saw:1,from:"goblins"});
  expect(t.roster.find(x=>x.id===h.id)!.owed).toBeUndefined();
  const fallen=o.result.party[1]!;
  fallen.condition="dead";
  fallen.hp=0;
  homecoming(ix,t,o);
  const body=t.bodies.find(b=>b.hero.id===fallen.id)!;
  expect(body.hero.owed).toBe(25);
  t.buildings.temple=1;
  t.gold=1000;
  t.materials["bone-dust"]=50;
  const revived=resurrect(ix,reload(t),body.id);
  expect(revived.roster.find(x=>x.id===fallen.id)!.owed).toBe(5);
  expect(revived.records[fallen.id]!.owedWhenLost).toBeUndefined();
  t.records[fallen.id]!.owedWhenLost=-1;
  expect(()=>reload(t)).toThrow(/share balance/);
});

it.each(["peace","watch"] as const)("passes the %s legacy to a new crew without assigning them past victories",id=>{
  // On this seed all four incoming adventurers have families out of town.
  const t=open(id,60);
  expect(businesses(t).some(b=>b.active)).toBe(true);
  expect(t.day).toBe(43);
  expect(t.afterStone?.finish).toBe(t.day);
  expect(t.afterStone?.legacy).toBeUndefined();
  expect(t.endings).toBeUndefined();
  expect(t.career!.launched).toBe(0);
  expect(t.trips).toEqual([]);
  expect(t.dungeon.hearts.emberstone?.shut?.by).toBe("The previous watch");
  expect(t.roster.every(h=>t.records[h.id]!.joined===t.day)).toBe(true);
  expect(openShards(ix,t)).toEqual([]);
  expect(Object.keys(t.dungeon.stones)).toHaveLength(9);
  if(id==="peace"){
    expect(t.dungeon.floors.every(f=>!f.population)).toBe(true);
    expect(spawnRate(ix,t.dungeon)).toBe(0);
  }else{
    expect(t.dungeon.stones[9]!.damaged).toBe(false);
    expect(spawnRate(ix,t.dungeon)).toBeGreaterThan(0);
  }
  const legacy=id==="peace"?"school":"rampart";
  expect(reload(advance(chooseLegacy(t,legacy))).afterStone?.legacy).toBe(legacy);
});

it("keeps family, portrait, crew and will links when the next generation signs",()=>{
  const family=reload(open("family"));
  const child=family.recruits[0]!, parent=family.roster[0]!;
  expect(child.roots?.sponsor).toBe(parent.id);
  const hired=hire(ix,family,child.id);
  expect(ageing(hired,parent)?.age).toBe(40);
  expect(ageing(hired,child)?.age).toBe(18);
  expect(hired.party).toContain(child.id);
  const t=reload(advance(writeWill(hired,parent.id,child.id)));
  expect(t.records[parent.id]!.will?.primary.id).toBe(child.id);
  expect(t.people![child.id]!.resemblance?.parent).toBe(parent.id);
  expect(familyTree(t,child.id).links).toContainEqual(expect.objectContaining({id:parent.id,name:parent.name,branch:"Parents"}));
});
