import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { autoStart, newTown, resurrect, launch, saveParty, setFolkJob } from "./town";
import { newBody } from "./town/bodies";
import { departureRisks } from "./town/career";
import { opinion } from "./town/loyalty";
import { rescueCrew, fillLoss } from "./town/relief";
import { settleResidents, enlist, residents } from "./town/residents";
import { conversations } from "../ui/tutorial/conversations";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,4));

it("remembers repeat returns and charges trust only when rushed",()=>{
  let t=guild();
  t.buildings.temple=1;
  t.gold=1000;
  t.materials["bone-dust"]=6;
  const id=t.roster[0]!.id;
  for (let count=1;count<=2;count++) {
    const h=t.roster.find(h=>h.id===id)!;
    const b=newBody(t,h,t.day,0);
    t.roster=t.roster.filter(h=>h.id!==id);
    t.bodies.push(b);
    t=resurrect(ix,t,b.id);
    expect(t.roster.at(-1)!.revival?.count).toBe(count);
  }
  t.party=t.roster.slice(-3).map(h=>h.id);
  expect(conversations(ix,t).some(m=>m.hero?.id===id&&m.priority==="urgent")).toBe(true);
  expect(departureRisks(ix,t).join(" ")).toContain("trust to -5");
  const before=opinion(t,id).score;
  expect(opinion(launch(ix,t,heroNames),id).score).toBe(before-5);
  t.day++;
  expect(departureRisks(ix,t).join(" ")).not.toContain("trust to -5");
  expect(opinion(launch(ix,t,heroNames),id).score).toBe(before);
});

it("keeps residents stable and frees their post on enlistment",()=>{
  let t=guild();
  t.roster=t.roster.slice(0,2);
  t.party=[];
  t.gold=1000;
  t.folk.count=2;
  settleResidents(ix,t);
  t=setFolkJob(ix,t,"post:lookout",1);
  const first=residents(ix,t).find(r=>r.job)!;
  const next=enlist(ix,t,first.hero.id);
  expect(next.folk.count).toBe(1);
  expect(next.folk.jobs["post:lookout"]).toBeUndefined();
  expect(next.roster.at(-1)!.name).toBe(first.hero.name);
  expect(next.gold).toBeLessThan(t.gold);
  expect(()=>enlist(ix,next,first.hero.id)).toThrow();
});

it("replaces a casualty on file and takes inherited items from stores once",()=>{
  let t=guild();
  const [a,b,c]=t.roster;
  t.party=[a!.id,b!.id];
  t=saveParty(ix,t,0);
  a!.equipment.weapon="sword";
  t.bodies.push(newBody(t,a!,1,0));
  t.stash=["sword"];
  t.roster=t.roster.slice(1);
  t.roster.find(h=>h.id===c!.id)!.equipment={};
  t.memorial.push({heroId:a!.id,name:a!.name,classId:a!.classId,day:1,floor:2,fate:"dead",record:t.records[a!.id]!});
  const next=fillLoss(ix,t,0,a!.id,c!.id,true);
  expect(next.parties[0]!.heroes).toEqual([c!.id,b!.id]);
  expect(next.stash).toEqual([]);
  expect(next.roster.find(h=>h.id===c!.id)!.equipment.weapon).toBe("sword");
  expect(()=>fillLoss(ix,next,0,a!.id,c!.id,true)).toThrow();
  next.roster[0]!.hp=0;
  expect(rescueCrew(ix,next).map(h=>h.id)).not.toContain(next.roster[0]!.id);
});
