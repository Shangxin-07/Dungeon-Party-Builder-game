import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { library, heroNames } from "../content";
import { Cage } from "../ui/town/Cage";
import { rotation } from "../ui/town/rotation";
import { indexLibrary } from "./library";
import { frontier, monsterRank } from "./frontier";
import { DEFAULT_ORDERS, runExpedition } from "./expedition";
import { fatigueCost } from "./fatigue";
import { exportSave, importSave } from "./save";
import { autoStart, newTown, launch, defence, rosterSize, partySlots } from "./town";
import { cagePlan, setCage, shaftRisk, servicePrice, fortifyPrice } from "./town/cage";

const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=2000;
  t.buildings["mine-cage"]=1;
  return t;
}

it("grades regulars by floor and roll, reserving champion for named encounters",()=>{
  expect(frontier(10)).toEqual({level:10,size:8,quality:4});
  expect([1,12,94].map(n=>monsterRank(ix,"skeleton",3,n))).toEqual(["elite","veteran","normal"]);
  expect(monsterRank(ix,library.lairs[0]!.monster,3,99)).toBe("champion");
});

it("keeps a return booking and its exposure across service, sealing and reloading",()=>{
  const t=guild();
  t.cage={mode:"operational",trips:9};
  const out=launch(ix,t,heroNames);
  expect(t.cage.trips).toBe(9);
  expect(out.gold).toBe(t.gold-5);
  expect(cagePlan(out).lift).toBe(0);
  const saved=importSave(ix,exportSave(setCage(out,"sealed"),new Date()));
  expect(shaftRisk(saved)).toBe(1);
  const serviced=setCage(saved,"service");
  expect(serviced.gold).toBe(saved.gold-servicePrice(saved));
  expect(cagePlan(serviced).lift).toBe(0);
  expect(cagePlan(setCage(serviced,"operational")).lift).toBe(1);
});

it("charges once for reinforcement and keeps all modes visible",()=>{
  const t=setCage(guild(),"emergency");
  expect(shaftRisk(t)).toBe(3);
  expect(cagePlan(t).cost).toBe(8);
  const f=setCage(t,"fortify");
  expect(f.gold).toBe(t.gold-fortifyPrice);
  expect(shaftRisk(f)).toBe(0);
  expect(defence(ix,f)).toBe(defence(ix,t)+2);
  expect(()=>setCage(f,"fortify")).toThrow();
  expect(renderToStaticMarkup(createElement(Cage,{town:f,act:()=>{}}))).toContain("Emergency readiness");
  f.damaged.push("mine-cage");
  expect(cagePlan(f).lift).toBe(0);
  expect(defence(ix,f)).toBe(defence(ix,t));
});

it("caps passage at the fifth landing and falls back to walking without funds",()=>{
  const t=guild();
  t.buildings["mine-cage"]=5;
  expect(cagePlan(t,9).cost).toBe(32);
  expect(cagePlan(t,2).cost).toBe(12);
  t.gold=31;
  expect(cagePlan(t,9).lift).toBe(0);
  expect(cagePlan(t,2).lift).toBe(5);
});

it("uses the winch for rescue searches and accounts for every hour",()=>{
  const t=guild();
  const ride=(lift:number,emergencyLift=false)=>runExpedition(ix,t.roster.slice(0,4),
    {...DEFAULT_ORDERS,targetFloor:1,rescue:"s",mission:"rescue"},1,undefined,
    {lift,emergencyLift,site:{id:"s",room:1,floor:1,trapped:[],bodies:[],items:[]}});
  const urgent=ride(1,true);
  expect(urgent.log.some(e=>e.text.includes("Three bells"))).toBe(true);
  expect(urgent.hours!).toBeLessThan(ride(1).hours!);
  expect(fatigueCost(ix,urgent).travel).toBeLessThan(fatigueCost(ix,ride(0)).travel);
  expect(Object.values(urgent.activity!).reduce((a,b)=>a+b,0)).toBeCloseTo(urgent.hours!,1);
});

it("fits two disjoint crews and reserves at every hall level",()=>{
  const t=guild();
  for(let level=1;level<=6;level++){
    t.buildings["guild-hall"]=level;
    const size=partySlots(ix,t);
    expect(rosterSize(ix,t)).toBe(2*size+Math.floor(size/2));
    const heroes=t.roster;
    t.roster=Array.from({length:rosterSize(ix,t)},(_,i)=>({...heroes[i%4]!,id:"hero"+i}));
    const teams=rotation(ix,t)!;
    expect(teams.map(team=>team.length)).toEqual([size,size]);
    expect(new Set(teams.flat().map(h=>h.id)).size).toBe(2*size);
  }
});
