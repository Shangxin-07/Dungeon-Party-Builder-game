import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,launchAndWait} from "./town";
import {accounts} from "./town/accounts";
import {createRng} from "./rng";
import {DEFAULT_ORDERS} from "./expedition";
import {TripCare} from "./expedition/care";
import {heroSheet} from "./hero";
import {guildNight} from "./pressure";
import type {HaulItem} from "./loot";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,4));

class Packs extends TripCare {
  protected override capacity(){return 1;}
  check(items:HaulItem[],...ids:string[]){
    this.depth=1;
    this.haul=items;
    this.collectLoot(ids,"in a chest",false);
    this.repack();
    return {party:this.party,haul:this.haul,drop:this.log.find(e=>e.kind==="drop")?.text};
  }
}
const cheap={item:"bandages",estimate:1,value:100};
const prized={item:"healing-potion",estimate:90,value:5};

it("uses the best conscious appraisal and the estimate rather than the actual price",()=>{
  const heroes=guild().roster.sort((a,b)=>heroSheet(ix,b).skills.appraisal!-heroSheet(ix,a).skills.appraisal!);
  for(const hero of heroes.slice(0,2)){
    const result=new Packs(ix,[...heroes].reverse(),DEFAULT_ORDERS,createRng(7)).check([cheap,prized]);
    expect(result.haul).toEqual([prized]);
    expect(result.drop).toContain(hero.name+" (Appraisal ");
    hero.condition="downed";
  }
});

it("compares spare supplies with the haul while protecting packed supplies and mission finds",()=>{
  const h=guild().roster[0]!;
  const packed=Array<string>(Math.floor(heroSheet(ix,h).derived.carrySlots/2)).fill("bandages");
  h.pack=[...packed];
  const run=(item:HaulItem)=>new Packs(ix,[h],DEFAULT_ORDERS,createRng(7)).check([item],"greater-healing-potion");
  const result=run(cheap);
  expect(result.party[0]!.pack).toEqual(packed);
  expect(result.haul).toMatchObject([{item:"greater-healing-potion",keep:true}]);
  expect(run(prized).haul).toEqual([prized]);
  expect(run({...cheap,fieldFind:true}).haul[0]?.item).toBe("bandages");
});

it("unpacks old overflows at home without rewriting the trip",()=>{
  const t=guild();
  t.party=t.roster.slice(0,4).map(h=>h.id);
  const hero=t.roster[0]!;
  hero.pack=Array<string>(30).fill("bandages");
  const home=launchAndWait(ix,t,heroNames);
  const report=home.lastTrip!.result.party.find(h=>h.id===hero.id)!;
  const returned=home.roster.find(h=>h.id===hero.id)!;
  expect(report.pack.length).toBeGreaterThan(20);
  expect(returned.pack.length).toBe(Math.floor(heroSheet(ix,returned).derived.carrySlots/2));
  expect(home.stash.filter(id=>id==="bandages").length).toBeGreaterThanOrEqual(report.pack.length-returned.pack.length);
});

it("counts actual receipts once and reserves unpaid shares before wages",()=>{
  const t=guild();
  t.day=31;
  t.gold=10;
  t.roster[0]!.owed=12;
  t.ledger=[
    {day:1,kind:"haul",amount:500},{day:2,kind:"gifts",amount:15},
    {day:24,kind:"wages",amount:-5},{day:25,kind:"haul",amount:110},
    {day:26,kind:"shares",amount:-30},{day:27,kind:"advances",amount:-20},
    {day:28,kind:"gearRepairs",amount:-7},{day:31,kind:"built",amount:-15},
  ];
  const week=accounts(ix,t,7);
  expect(week).toMatchObject({first:25,trips:60,running:-7,other:-15,net:38,nights:0});
  expect(week.short).toBe(week.bill+2);
  expect(week.weekGap).toBe(week.full*7+2);
  expect(accounts(ix,t,30).net).toBe(48);
});

it("never sends more raiders than the source population",()=>{
  const d=guild().dungeon;
  d.days=120;
  Object.assign(d.floors[0]!,{population:4,lastCull:119});
  d.pressure={charge:9,waves:2,pending:{floor:1,siege:true,due:120}};
  const result=guildNight(ix,d,true);
  expect(result.attack).toBeDefined();
  expect(result.dungeon.floors[0]!.population).toBeGreaterThanOrEqual(0);
});
