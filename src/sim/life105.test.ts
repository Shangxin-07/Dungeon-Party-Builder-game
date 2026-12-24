import { expect,it } from "vitest";
import { library,heroNames } from "../content";
import { indexLibrary } from "./library";
import { autoStart,newTown,launchAndWait } from "./town";
import { leaveDay,grant } from "./town/leave";
import { chronicle,note,trail,wearSet } from "./chronicle";
import { heroSheet,createStarterParty } from "./hero";
import { exportSave,importSave } from "./save";
import { DEFAULT_ORDERS,type ExpeditionResult } from "./expedition";
import { TripFights } from "./expedition/fights";
import { createRng } from "./rng";

const ix=indexLibrary(library);
function guild(day=25){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.day=day;
  t.party=t.roster.slice(0,3).map(h=>h.id);
  t.records[t.party[0]!]!.trips=3;
  return t;
}
const tick=(t:ReturnType<typeof guild>)=>leaveDay(ix,t,()=>{throw Error("Unexpected departure")});
const load=(t:ReturnType<typeof guild>)=>importSave(ix,exportSave(t,new Date()));

it("starts with lighter requests and never repeats a granted final visit",()=>{
  const early=guild(12);
  tick(early);
  expect(["friend","exam","pastime"]).toContain(early.personal!.need?.kind);
  const t=guild(),h=t.roster[0]!;
  h.backstory="temple-orphan";
  delete t.families; // Rebuild the household for this forced origin.
  tick(t);
  expect(t.personal!.need?.relative).toBe("temple guardian");
  const back=load(grant(t,h.id,"family"));
  back.day+=3;
  tick(back);
  expect(back.personal!.bereaved[h.id]).toBeUndefined();
  back.day+=30;
  back.personal!.serial=3;
  tick(back);
  expect(back.personal!.need?.kind).toBe("friend");
});

it("records a real homecoming and preserves firsts across diary rollover",()=>{
  const t=guild(1),id=t.party[0]!;
  t.records[id]!.trips=0;
  const home=launchAndWait(ix,t,heroNames);
  expect(home.roster.find(h=>h.id===id)?.legacy?.stage).toBe(1);
  expect(t.roster[0]!.legacy).toBeUndefined();
  for(let i=0;i<40;i++)note(home,id,"Later",false);
  const entries=load(home).records[id]!.diary!;
  expect(entries.filter(e=>!e.milestone)).toHaveLength(24);
  expect(entries.some(e=>e.words.startsWith("Trip 1 "))).toBe(true);
});

it.each(library.backstories.map(b=>b.id))("follows %s through distinct expeditions and retains gear",story=>{
  const t=guild(),h=t.roster[0]!;
  h.backstory=story;
  // This test exercises the original attack relic. Other tests cover both campaign orders.
  h.legacy={stage:0,sets:{},branch:0};
  const path=trail(h);
  const visit=(...floors:number[])=>chronicle(ix,t,h,{
    outcome:"returned",deepestFloor:Math.max(...floors),
    log:floors.map(floor=>({kind:"room",floor,room:1,text:""}))
  } as ExpeditionResult,2);
  const before=heroSheet(ix,h).derived;
  visit(1,1,path.floor);
  expect(h.legacy!.stage).toBe(1);
  expect(h.legacy!.sets[1]).toBe(1);
  visit(1);
  expect(h.legacy!.stage).toBe(1);
  visit(1,path.floor);
  visit(path.floor);
  expect(h.legacy!.relic?.name).toContain(path.name);
  expect(heroSheet(ix,h).derived.attack).toBe(before.attack+1);
  expect(heroSheet(ix,h).derived.evasion).toBe(before.evasion+1);
  visit(path.floor);
  const other=load(wearSet(t,h.id,path.floor));
  expect(h.legacy!.worn).toBe(1);
  expect(other.roster[0]!.legacy?.worn).toBe(path.floor);
  expect(other.roster[0]!.legacy?.relic).toMatchObject({trips:1,kills:2});
});

class Encounter extends TripFights{
  play(){
    this.depth=5;
    this.fight(["foremans-shade"],{cornered:true});
    return {party:this.party,log:this.log};
  }
}
it("names a surviving foe and recognises it in the next combat log",()=>{
  const party=createStarterParty(ix,heroNames,createRng(1));
  const first=new Encounter(ix,party,DEFAULT_ORDERS,createRng(2)).play();
  const hero=first.party.find(h=>h.rival)!;
  expect(hero.rival?.meetings).toBe(1);
  const second=new Encounter(ix,first.party,DEFAULT_ORDERS,createRng(3),undefined,
    {research:{"foremans-shade":3}}).play();
  expect(second.log.some(e=>e.monsters?.some(m=>m.name===hero.rival?.name))).toBe(true);
  expect(second.party.find(h=>h.id===hero.id)?.rival?.meetings).toBe(2);
  expect(hero.rival?.meetings).toBe(1);
});
