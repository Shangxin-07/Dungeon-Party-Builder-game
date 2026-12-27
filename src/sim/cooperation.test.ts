import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { createStarterParty } from "./hero";
import { indexLibrary } from "./library";
import { createRng } from "./rng";
import { BASIC_ATTACK, runCombat, type CombatOptions, type Fighter } from "./combat";
import { Battle } from "./combat/battle";
import { cooperation } from "./combat/cooperation";
import { crewTactics } from "./crewTactics";
import { DEFAULT_ORDERS, runExpedition } from "./expedition";
import { addNewFloors, newDungeon } from "./dungeon";
import { frontierCrew } from "../../scripts/frontierCrew";

const ix=indexLibrary(library);
const crew=()=>createStarterParty(ix,heroNames,createRng(17),["fighter","cleric","mage","scout"]);
class Drill extends Battle {
  get heroes(){ return this.fighters.filter(f=>f.side==="party"); }
  get foes(){ return this.fighters.filter(f=>f.side==="monsters"); }
  get members(){ return this.fighters; }
  reach(self:Fighter, spell?:string){ return this.targetsFor(self,spell ? ix.ability(spell) : BASIC_ATTACK); }
  armour(self:Fighter){ return this.stat(self,"armor"); }
}
function battle(ids:string[],tactics?:CombatOptions["tactics"]) {
  return new Drill(ix,crew(),ids,createRng(5)).deploy({seed:5,expeditionFloor:6,tactics});
}

it("removes the guard as soon as the last Echo falls and never stacks copies",()=>{
  const b=battle(["stair-warden","keepers-echo","keepers-echo"]);
  const w=b.foes[0]!;
  const base=w.derived.armor;
  expect(b.armour(w)).toBe(base+2);
  b.foes[1]!.state="dead";
  expect(b.armour(w)).toBe(base+2);
  b.foes[2]!.state="dead";
  expect(b.armour(w)).toBe(base);
});

it("uses current rows for counters and reports both collapse and recovery",()=>{
  const b=battle(["stair-warden","keepers-echo"]);
  const c=cooperation(b.members,{formation:"line"});
  const w=b.foes[0]!;
  expect(c.cues().join()).toContain("Hold the line blocks");
  expect(c.bonus(w,"attack",1)).toBe(0);
  b.heroes[0]!.state="downed";
  expect(c.bonus(w,"attack",1)).toBe(4);
  expect(c.changes(1)).toEqual(["Warden guard takes effect."]);
  expect(c.changes(1)).toEqual([]);
  b.heroes[0]!.state="up";
  expect(c.changes(1).join()).toContain("restored formation");
  expect(c.bonus(w,"attack",1)).toBe(0);
});

it.each([["stair-warden","keepers-echo","chilled"],["stoker","lamplighter","dazed"]] as const)(
  "%s follows an opening without bypassing the front or hidden heroes",(actor,support,status)=>{
    const b=battle([actor,support]);
    const attacker=b.foes[0]!;
    b.heroes[2]!.statuses.push({id:status,turns:1});
    expect(b.reach(attacker)).toEqual(b.heroes.slice(0,2));
    b.heroes[1]!.statuses.push({id:status,turns:1});
    expect(b.reach(attacker)).toEqual([b.heroes[1]]);
    b.heroes[1]!.hidden=true;
    expect(b.reach(attacker)).toEqual([b.heroes[0]]);
    b.heroes[1]!.hidden=false;
    b.foes[1]!.state="dead";
    expect(b.reach(attacker)).toEqual(b.heroes.slice(0,2));
  });

it.each([["ash-moth","choking-ash"],["keepers-echo","grave-chill"]] as const)(
  "a single %s cannot cooperate with itself",(id,spell)=>{
    const b=battle([id,id]);
    const actor=b.foes[0]!;
    expect(b.reach(actor,spell)).toEqual(b.heroes.slice(2));
    if(id==="ash-moth") expect(b.reach(actor)).toEqual(b.heroes.slice(0,2));
    b.foes[1]!.state="dead";
    expect(b.reach(actor,spell)).toEqual(b.heroes);
    const loose=battle([id,id],{formation:"loose"});
    expect(loose.reach(loose.foes[0]!,spell)).toEqual(loose.heroes);
  });

it("directs familiar crews to support within reach, leaving melee and group attacks alone",()=>{
  const b=battle(["stoker","lamplighter"],{signal:"mark"});
  expect(b.reach(b.heroes[0]!)).toEqual([b.foes[0]]);
  expect(b.reach(b.heroes[3]!)).toEqual([b.foes[1]]);
  expect(b.reach(b.heroes[2]!,"flame-wave")).toEqual(b.foes);
  const untrained=crewTactics(crew(),{...DEFAULT_ORDERS,signal:"mark"},{}).active;
  expect(untrained.signal).toBeUndefined();
  const fresh=battle(["stoker","lamplighter"],untrained);
  expect(fresh.reach(fresh.heroes[3]!)).toEqual(fresh.foes);
});

it("delays the combo through the opening round only and reports lost support",()=>{
  const b=battle(["stoker","lamplighter"]);
  const c=cooperation(b.members,{signal:"quick"});
  expect(c.cues().join()).toContain("through round one");
  const stoker=b.foes[0]!;
  for(const round of [0,1]) expect(c.bonus(stoker,"accuracy",round)).toBe(0);
  expect(c.changes(2)).toEqual(["Fired shovels takes effect."]);
  expect(c.bonus(stoker,"accuracy",2)).toBe(4);
  b.foes[1]!.state="dead";
  expect(c.changes(2).join()).toContain("support is gone");
  expect(c.bonus(stoker,"accuracy",2)).toBe(0);
});

it("shows the warning in battle on the Stair and in the Coal Halls, leaving raids and floor 8 alone",()=>{
  const fight=(expeditionFloor?:number)=>runCombat(ix,crew(),["ash-moth","ash-moth"],{
    seed:13,expeditionFloor,tactics:{formation:"loose"},
  }).log.some(e=>e.kind==="ground" && e.text.includes("Loose ranks blocks"));
  expect([fight(),fight(6),fight(7),fight(8)]).toEqual([false,true,true,false]);
});

it("carries an earned signal through expedition orders to the combat replay",()=>{
  const dungeon=newDungeon(ix);
  for(const heart of library.hearts) if(heart.floor<6) {
    dungeon.hearts[heart.id]={reached:1,shut:{day:1,by:"Test"}};
    addNewFloors(ix,dungeon);
  }
  const party=frontierCrew(ix,createRng(7),5,6,"new");
  const orders={...DEFAULT_ORDERS,targetFloor:6,signal:"quick" as const};
  const familiarity=Object.fromEntries(party.map(h=>[h.id,party.filter(a=>a!==h).map(a=>a.id)]));
  const message=(known:boolean)=>runExpedition(ix,party,orders,7,dungeon.floors,
    {lift:5,familiarity:known?familiarity:{}}).log.some(e=>e.combat?.kind==="ground" &&
      e.text.includes("disrupts this through round one"));
  expect(message(false)).toBe(false);
  expect(message(true)).toBe(true);
});
