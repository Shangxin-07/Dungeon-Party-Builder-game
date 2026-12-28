import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {newDungeon} from "./dungeon";
import {guildNight,projectedBand} from "./pressure";
import {autoStart,newTown,launchAndWait,launch} from "./town";
import {DEFAULT_ORDERS} from "./expedition";
import {negotiate,opinionOfMaster,opportunity,passedOver,recordService,refuses} from "./town/loyalty";
import {routeDays,usualDays} from "./town/read";

const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.party=t.roster.slice(0,4).map(h=>h.id);
  t.orders={...DEFAULT_ORDERS};
  return t;
}
it("keeps a veteran returning every sixth day willing through 90 days of other launches",()=>{
  const t=guild(), h=t.roster[0]!, m=opinionOfMaster(t,h.id);
  t.orders.targetFloor=6;
  for(t.day=90;t.day<180;t.day++){
    if(t.day%6===0)recordService(t,h.id,true,6);
    else if(opportunity(t,h))passedOver(t,h);
    expect(refuses(t,h.id)).toBe(false);
  }
  expect(m.score).toBe(3);
  expect(m.history).toHaveLength(3);
});
it("counts distinct opportunities after rest and excludes jobs and refusals",()=>{
  const t=guild(), h=t.roster[0]!, m=opinionOfMaster(t,h.id);
  t.day=50;
  recordService(t,h.id,false,4);
  expect(m.safeReturns).toBeUndefined();
  t.day=59;
  expect(opportunity(t,h)).toBe(false);
  t.day++;
  t.orders.objective="cache";
  expect(opportunity(t,h)).toBe(false);
  delete t.orders.objective;
  for(let i=0;i<5;i++,t.day++){
    expect(opportunity(t,h)).toBe(true);
    passedOver(t,h);
    m.lastMiss=t.day;
    expect(opportunity(t,h)).toBe(false);
  }
  expect(m.score).toBe(-1);
  m.score=-3;
  t.orders.targetFloor=4;
  expect(opportunity(t,h)).toBe(false);
});
it("respects the depth negotiated for a deep survey and keeps rescue available",()=>{
  const t=guild(), id=t.party[0]!;
  opinionOfMaster(t,id).score=-3;
  t.gold=500;
  t.orders.mission="scout";
  t.orders.targetFloor=3;
  expect(refuses(t,id)).toBe(true);
  const paid=negotiate(t,id);
  expect(paid.gold).toBe(475);
  expect(refuses(paid,id)).toBe(false);
  paid.orders.targetFloor++;
  expect(refuses(paid,id)).toBe(true);
  expect(negotiate(paid,id).gold).toBe(450);
  paid.orders.mission="rescue";
  expect(refuses(paid,id)).toBe(false);
});
it("forecasts the muster night without advancing the real dungeon",()=>{
  const d=newDungeon(ix);
  d.days=120;
  d.floors[0]!.population=18;
  d.floors[0]!.lastCull=119;
  const pending={floor:1,due:122,siege:true,allies:2};
  d.pressure={pending,charge:0,waves:4};
  const before=structuredClone(d);
  const estimate=projectedBand(ix,d,pending);
  expect(d).toEqual(before);
  let work=d;
  while(work.days<pending.due)work=guildNight(ix,work,true).dungeon;
  expect(estimate).toBeGreaterThan(0);
  expect(estimate).toBe(guildNight(ix,work,true).day.strength);
});
it("requires two comparable shallow hunts before shortening the forecast",()=>{
  const t=guild();
  t.orders.clearPercent=75;
  const base=usualDays(ix,t.orders);
  const report=launchAndWait(ix,t,heroNames).trips.at(-1)!;
  report.result.outcome="returned";
  report.back=report.day+1;
  t.trips=[report];
  expect(routeDays(ix,t,t.orders)).toBe(base);
  t.trips.push(structuredClone(report));
  expect(routeDays(ix,t,t.orders)).toBe(Math.max(1,base-2));
  t.party.pop();
  expect(routeDays(ix,t,t.orders)).toBe(base);
});
it("keeps repeated quick trips from farming trust during the cooldown",()=>{
  const t=guild(), id=t.party[0]!, m=opinionOfMaster(t,id);
  m.score=-4;
  for(t.day=40;t.day<45;t.day++)recordService(t,id,true,1);
  expect(m.score).toBe(-4);
  for(;t.day<60;t.day++)recordService(t,id,true,2);
  expect(m.score).toBe(-3);
  t.day=69;
  recordService(t,id,true,2);
  expect(m.score).toBe(-2);
});
it("counts one day of real departures once and gives a cache runner time off",()=>{
  const t=guild();
  t.day=61;
  const [a,b,other]=t.roster;
  t.party=[a!.id];
  const first=launch(ix,t,heroNames);
  first.party=[b!.id];
  const second=launch(ix,first,heroNames);
  expect(opinionOfMaster(second,other!.id).overlooked).toBe(1);
  t.orders.objective="cache";
  const returned=launchAndWait(ix,t,heroNames);
  expect(opinionOfMaster(returned,other!.id).overlooked).toBe(0);
  expect(opinionOfMaster(returned,a!.id).homeOn).toBe(returned.day);
});
