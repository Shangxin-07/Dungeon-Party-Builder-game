import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {campaignNames} from "../content/names";
import {ix} from "../ui/game";
import {newTown,rest} from "./town";
import {census,grantLand,landNight,landPlan,rankFor} from "./town/expansion";
import {residents} from "./town/civilians";
import {weeklyEconomy} from "./town/economy";
import {exportSave,importSave} from "./save";

function start(way:"mended"|"bound"="mended"){
  const t=timeFixture(way);
  Object.assign(t.buildings,{cottages:1,farm:1});
  return t;
}

it("names each threshold and demotes at one below it",()=>{
  for(const [i,min] of [0,25,75,200,500,1000].entries()){
    expect(rankFor(min).rank.name).toBe(["Camp","Hamlet","Village","Town","Large town","City"][i]);
    if(min)expect(rankFor(min-1).next).toEqual(rankFor(min).rank);
  }
  expect(rankFor(1500).next).toBeUndefined();
});

it("counts locals once and excludes recruits, absences and nonlocal families",()=>{
  const t=start();
  const {id}=residents(t).find(r=>r.status==="alive"&&t.homes![r.life.home]!.local)!;
  const p=t.people![id]!;
  const before=census(t);
  p.absence={day:t.day,state:"missing"};
  expect(census(t).named).toBe(before.named-1);
  delete p.absence;
  p.joined=t.day;
  expect(census(t).named).toBe(before.named-1);
  delete p.joined;
  t.homes![p.life!.home]!.local=false;
  expect(census(t).named).toBeLessThan(before.named);
  for(const h of Object.values(t.homes!))h.local=false;
  expect(census(t).total).toBe(t.folk.count);
});

it.each(["bound","mended"] as const)("opens land after %s, charges once and resumes after reload",way=>{
  const t=start(way);
  const u=grantLand(ix,t,"Mill Lane");
  expect(t.land).toBeUndefined();
  expect(u.gold).toBe(t.gold-100);
  expect(()=>grantLand(ix,u,"Mill Lane")).toThrow(/offer/);
  expect(()=>grantLand(ix,u,"River Bank")).toThrow(/20 more/);
  const v=rest(ix,importSave(ix,exportSave(u,new Date(0))),campaignNames);
  expect(v.land).toEqual({grants:1,population:1});
  expect(weeklyEconomy(v)?.reconciled).toBe(true);
  expect(v.roster.length).toBe(t.roster.length);
});

it("loses a rank on damage, preserves land and returns after repair",()=>{
  const t=grantLand(ix,start(),"Mill Lane");
  t.land!.population=25-census(t).total;
  t.damaged.push("cottages");
  const u=rest(ix,t,campaignNames);
  expect(census(u).rank.name).toBe("Camp");
  expect(u.news.some(n=>n.text.includes("Hamlet → Camp"))).toBe(true);
  expect(u.land!.grants).toBe(1);
  u.damaged=[];
  landNight(ix,u);
  expect(census(u).rank.name).toBe("Hamlet");
});

it("reaches city size with five grants and no synthetic people",()=>{
  let t=start();
  const people=structuredClone(t.people);
  Object.assign(t.buildings,{cottages:3,farm:3});
  for(const name of ["Mill Lane","River Bank","East Fields","High Road","Outer Ward"]){
    t=grantLand(ix,t,name);
    for(let n=0;n<150;n++)landNight(ix,t);
    expect(t.land!.population).toBe(landPlan(ix,t).capacity);
  }
  expect(census(t).rank.name).toBe("City");
  expect(landPlan(ix,t).offer).toBeUndefined();
  expect(t.people).toEqual(people);
  expect(t.gold).toBe(start().gold-4550);
});

it("guards the original campaign, price, safety, food, buildings and save bounds",()=>{
  expect(()=>grantLand(ix,newTown(ix,campaignNames,4),"Mill Lane")).toThrow(/chapter/);
  const t=start();
  t.gold=99;
  expect(()=>grantLand(ix,t,"Mill Lane")).toThrow(/1 more gold/);
  t.gold=5000;
  t.land={grants:2,population:60};
  expect(()=>grantLand(ix,t,"East Fields")).toThrow(/level 2/);
  t.raids.push({day:t.day,outcome:"overrun"} as typeof t.raids[number]);
  expect(landPlan(ix,t).change).toBe(-2);
  t.raids=[];
  t.folk.count=10;t.folk.food=0;
  expect(landPlan(ix,t).trouble).toMatch(/food/);
  t.land.population=76;
  expect(()=>importSave(ix,exportSave(t,new Date(0)))).toThrow(/land/);
});
