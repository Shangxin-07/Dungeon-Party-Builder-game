import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { DEFAULT_ORDERS } from "./expedition";
import { TripFights } from "./expedition/fights";
import { partyCommand, successor, successionLine } from "./leadership";
import { indexLibrary } from "./library";
import { createRng } from "./rng";
import { exportSave, importSave } from "./save";
import { addParty, autoStart, launchAndWait, newTown, pickParty, setDeputy, setLeader, toggleParty } from "./town";
import { departureRisks } from "./town/career";

const ix=indexLibrary(library);
function crew() {
  const t=autoStart(ix,newTown(ix,heroNames,1),["fighter","scout","mage","fighter"]);
  const party=t.party.map(id=>t.roster.find(h=>h.id===id)!);
  const first=party[0]!, second=party[1]!, third=party[2]!;
  second.lead={trips:25,points:60,courses:2,streak:0,traits:[]};
  const town=setDeputy(ix,setLeader(ix,t,first.id),second.id);
  return {town,party,first,second,third};
}

class Drill extends TripFights {
  battle() { this.depth=1; this.fight(["goblin","goblin"],{cornered:true}); }
  drop(i:number) { this.hurt(this.party[i]!,9999,"crushing"); }
  revive(i:number) { this.heal(this.party[i]!,30); }
  get current() { return this.extras.leader; }
  get changes() { return this.log.filter(e=>e.handover); }
  get steady() { return this.stableHandover; }
}

it("keeps the deputy across a save, crew selection and return, and clears invalid choices",()=>{
  const {town,first,second}=crew();
  const filed=importSave(ix,exportSave(addParty(ix,town),new Date(0)));
  const picked=pickParty(ix,setDeputy(ix,filed),filed.parties.length-1);
  expect(picked.deputy).toBe(second.id);
  expect(launchAndWait(ix,picked,heroNames).deputy).toBe(second.id);
  expect(toggleParty(ix,picked,second.id).deputy).toBeUndefined();
  expect(setLeader(ix,picked,second.id).deputy).toBeUndefined();
  expect(()=>setDeputy(ix,picked,first.id)).toThrow(/leader/);
  expect(()=>setDeputy(ix,picked,"absent")).toThrow(/crew/);
});

it("applies the named deputy's training and Doubted even when every survivor fits",()=>{
  const {town,party,first,second}=crew();
  second.lead!.traits.push({id:"doubted",day:1,party:"A",left:3});
  const preview=successor(ix,party,first.id,second.id)!;
  expect(preview).toMatchObject({command:12,over:0.5});
  expect(departureRisks(ix,town).join(" ")).toContain(successionLine(preview));
  expect(successor(ix,party,first.id)?.leader?.id).not.toBe(second.id);
  const leader={id:first.id,deputy:second.id,desert:{},disobey:{}};
  const trip=new Drill(ix,party,DEFAULT_ORDERS,createRng(1),undefined,{leader});
  trip.drop(0);
  expect(trip.current).toMatchObject({id:second.id,desert:preview.desert,disobey:preview.disobey});
  expect(trip.steady).toBe(false);
  expect(trip.changes[0]!.text).toContain("Doubted");
  expect(leader.id).toBe(first.id);
  trip.revive(0);
  expect(trip.current?.id).toBe(second.id);
  expect(trip.current?.desert).toEqual(partyCommand(ix,party,second.id).desert);
  expect(trip.changes).toHaveLength(1);
  trip.drop(1);
  expect(trip.changes[1]?.handover?.from).toBe(second.id);
  expect(trip.steady).toBe(true);
});

it("falls back if the deputy is already down and never appoints a porter or a casualty",()=>{
  const {party,first,second,third}=crew();
  const trip=new Drill(ix,party,DEFAULT_ORDERS,createRng(1),undefined,
    {leader:{id:first.id,deputy:second.id,desert:{},disobey:{}}});
  trip.drop(1);
  trip.drop(0);
  expect(trip.current?.id).toBe(successor(ix,party.slice(2),first.id)?.leader?.id);
  trip.drop(2);
  trip.drop(3);
  expect(trip.changes.every(e=>e.handover!.to!==second.id)).toBe(true);
  expect(successor(ix,[first,{...third,porter:{watched:0,xp:0}}],first.id)).toBeUndefined();
  expect(successor(ix,[first],first.id)).toBeUndefined();
});

it("changes command at the end of combat and records the surviving crew's limit",()=>{
  const {party,first,second}=crew();
  first.hp=1;
  first.row="front";
  for (const h of party.slice(1)) { h.row="back"; h.mana=0; h.pack=[]; }
  const leader={id:first.id,deputy:second.id,desert:{},disobey:{}};
  const trip=new Drill(ix,party,DEFAULT_ORDERS,createRng(2),undefined,{leader});
  trip.battle();
  expect(trip.changes[0]).toMatchObject({kind:"leader",floor:1,
    handover:{from:first.id,to:second.id,limit:12,unrest:0}});
  expect(trip.current?.id).toBe(second.id);
});
