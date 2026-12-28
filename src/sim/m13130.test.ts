import {it,expect} from "vitest";
import {library,heroNames} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,type TownState} from "./town";
import {freshRecruits} from "./town/start";
import {backstoryText} from "./backstory";
import {answerRaise,raiseTalk,resumeRaises} from "./town/days";
import {conversations,decisions} from "../ui/tutorial/conversations";
import {eveningDay,chooseEvening} from "./town/evenings";
import {offersDay} from "./town/offers";
import {exportSave,importSave} from "./save";

const ix=indexLibrary(library);
const guild=()=>autoStart(ix,newTown(ix,heroNames,4));
const reload=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));

it("remembers applicants across unsigned slates and rotates compatible introductions",()=>{
  let t=guild();
  t.freeHires=0;
  const seen=new Map<string,Set<number>>();
  for(let day=0;day<45;day++){
    freshRecruits(ix,t,heroNames);
    for(const h of t.recruits){
      const lines=seen.get(h.backstory)??new Set<number>();
      if(lines.size<3)expect(lines.has(h.originLine!)).toBe(false);
      lines.add(h.originLine!);
      seen.set(h.backstory,lines);
      expect(backstoryText(ix,h)).toContain(h.name);
    }
    if(day===3)t=reload(t);
  }
  expect([...seen.values()].filter(s=>s.size===3).length).toBeGreaterThan(4);
});

it("queues a crew’s old letters by date, keeps time left and allows early answers",()=>{
  let t=guild();
  t.day=24;
  for(const [i,h] of t.roster.entries())h.raiseAsk={day:12-i,amount:1,waited:2};
  const ids=t.roster.map(h=>h.id);
  resumeRaises(t,new Set(ids));
  t=reload(t);
  const live=()=>decisions(ix,t,conversations(ix,t)).filter(d=>d.m.payroll);
  expect(live().map(d=>d.m.hero?.id)).toEqual([ids[3]]);
  expect(live()[0]!.due).toBe(24);
  t=answerRaise(ix,t,ids[0]!,true);
  raiseTalk(ix,t);
  expect(t.roster[3]!.raiseAsk).toBeUndefined();
  t.day++;
  resumeRaises(t,new Set());
  expect(live().map(d=>d.m.hero?.id)).toEqual([ids[2]]);
  expect(t.roster[1]!.raiseAsk?.waited).toBe(2);
  expect(t.roster[0]!.raiseAsk).toBeUndefined();
});

it("gives a new letter its own morning before resuming a returning one",()=>{
  const t=guild(),h=t.roster[0]!;
  h.raiseAsk={day:3,amount:1,waited:1};
  t.day=10;
  (t.sceneCounts??={}).raiseDay=9;
  resumeRaises(t,new Set([h.id]));
  expect(h.raiseAsk.deferred).toBe(true);
  raiseTalk(ix,t);
  t.day++;
  resumeRaises(t,new Set());
  expect(h.raiseAsk).toEqual({day:3,amount:1,waited:1});
});

it("names the weak slot, separates kit headings and keeps previews read-only",()=>{
  const t=guild();
  t.party=t.roster.map(h=>h.id);
  t.orders.targetFloor=9;
  for(const h of t.roster){h.row="front";delete h.equipment.armor;}
  const before=structuredClone(t);
  const kit=conversations(ix,t).filter(m=>m.id.startsWith("gear-"));
  expect(kit.length).toBeGreaterThan(1);
  expect(new Set(kit.map(m=>m.title.split(" · ")[0])).size).toBe(kit.length);
  expect(kit.every(m=>m.title.includes("no armour")&&m.text.includes("floor 9"))).toBe(true);
  expect(t).toEqual(before);
});

it("keeps a full menu cycle distinct, honours prices and skips crowded mornings",()=>{
  let t=guild();
  t.buildings.tavern=1;
  t.gold=500;
  const menus=new Set<string>();
  const table=()=>{
    const [a,b]=t.roster;
    for(const [x,y] of [[a!,b!],[b!,a!]] as const){
      t.records[x.id]!.trips=1;
      t.companions.bonds[x.id]=[{id:y.id,name:y.name,last:t.day,floor:1,returns:1,rescues:0}];
    }
    eveningDay(ix,t,[]);
    return t.evenings?.pending;
  };
  (t.sceneCounts??={}).townJobDay=t.day;
  expect(table()).toBeUndefined();
  t.day++;
  for(let i=0;i<8;i++){
    const e=table()!;
    expect(e.kind).toBe("tavern");
    menus.add(e.choices.join("/"));
    const gold=t.gold;
    t=chooseEvening(ix,reload(t),e.day,0);
    expect(t.gold).toBe(gold-e.cost!);
    t.day+=20;
    expect(table()).toBeUndefined();
    t.day++;
  }
  expect(menus.size).toBe(8);
});

it("does not bypass the job cooldown even with no alternatives",()=>{
  const only=indexLibrary({...library,offers:[ix.offer("ore-contract")],offerRules:{...library.offerRules,chancePerDay:1}});
  const t=guild();
  const days:number[]=[];
  for(t.day=1;t.day<=90;t.day++){
    offersDay(only,t,heroNames);
    if(t.offers.length)days.push(t.day);
    t.offers=[];
  }
  expect(days).toEqual([1,29,57,85]);
});
