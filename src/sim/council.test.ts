import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {campaignNames} from "../content/names";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {rest,type TownState} from "./town";
import {currentTerm,minuteLimit,type Choice} from "./town/bylaws";
import {vote,councilQuote} from "./town/council";
import {weeklyEconomy} from "./town/economy";
import {businesses,councilAssignments,localOrder,workDay} from "./town/localWork";
import {savings} from "./town/settlement";
import {spendingForecast} from "./town/spending";

const base=timeFixture("mended");
const home=businesses(base)[0]!.shop.home;
const staffed=localOrder(base,home,base.roster[1]!.id,3);
const save=(t:TownState)=>exportSave(t,new Date(0));
const reload=(t:TownState)=>importSave(ix,save(t));
const decide=(t:TownState,choice:Choice)=>vote(t,choice,councilQuote(t));
const next=(t:TownState)=>reload(rest(ix,t,campaignNames));

it("rejects a stale or altered vote before changing any payments",()=>{
  const q=councilQuote(staffed);
  const before=save(staffed);
  expect(q.assignments[0]).toMatchObject({worker:"Wren",owner:"Della",job:"Teaching",fee:6,status:"Ready"});
  expect(()=>vote({...staffed,afterStone:undefined},"home",q)).toThrow(/chapter/);
  expect(()=>vote({...staffed,camp:true},"worker",q)).toThrow(/chapter/);
  expect(()=>vote(staffed,"toString" as Choice,q)).toThrow(/proposal/);
  expect(()=>vote(next(staffed),"worker",q)).toThrow(/changed/);
  expect(()=>vote(localOrder(staffed,home),"worker",q)).toThrow(/changed/);
  const active=vote(staffed,"worker",q);
  q.assignments[0]!.fee=1;
  q.voices.worker.name="Changed";
  expect(()=>vote(staffed,"worker",q)).toThrow(/changed/);
  expect(currentTerm(active)?.voices.worker.name).toBe("Wren");
  expect(active.gold).toBe(staffed.gold);
  expect(()=>decide(active,"decline")).toThrow(/closed/);
  expect(save(staffed)).toBe(before);
});

it("leaves a declined week financially and narratively identical to ignoring it",()=>{
  let a=staffed,b=decide(a,"decline");
  for(let i=0;i<7;i++){
    expect(()=>decide(b,"home")).toThrow(/closed/);
    a=next(a);
    b=next(b);
    const copy=structuredClone(b);
    delete copy.council;
    expect(copy).toEqual(a);
  }
  expect(currentTerm(b)).toBeUndefined();
  expect(b.council!.minutes[0]!.shifts).toEqual([]);
  expect(councilQuote(b).voices.topic).not.toBe(councilQuote(a).voices.topic);
});

it.each([
  ["worker",5,2,2,0,2],
  ["home",5,1,3,0,2],
  ["market",6,1,1,1,1]
] as const)("pays each part of the same ten-gold order once under %s",(choice,fees,tips,saved,supplies,demand)=>{
  const t=decide(staffed,choice);
  const h=t.roster[1]!;
  const start=savings(t,h);
  workDay(t);
  workDay(t);
  expect(savings(t,h)).toBe(start+tips);
  expect(t.businesses![0]).toMatchObject({savings:saved,till:1,shifts:1,last:{fee:fees}});
  expect(t.demand?.Supplies?.today.work).toBe(demand);
  expect(currentTerm(t)!.shifts).toHaveLength(1);
  const after=next(decide(staffed,choice));
  expect(weeklyEconomy(after)).toMatchObject({fees,tips,supplies,businesses:1+saved,orders:10,reconciled:true});
  expect(currentTerm(after)!.shifts[0]).toMatchObject({worker:"Wren",owner:"Della",job:"Teaching",fee:6});
});

it("charges no idle nights and records changes of worker and assignment under one law",()=>{
  let t=next(decide(base,"home"));
  t=localOrder(t,home,t.roster[1]!.id,3);
  t=next(t);
  t=localOrder(t,home,t.roster[0]!.id,0);
  t=next(t);
  t=localOrder(t,home);
  t=next(t);
  expect(currentTerm(t)!.shifts.map(s=>[s.day,s.worker,s.job])).toEqual([[293,"Wren","Teaching"],[294,"Tavish","Guarding"]]);
  expect(weeklyEconomy(t)).toMatchObject({fees:10,businesses:8,reconciled:true});
  expect(currentTerm(t)!.voices).toEqual(councilQuote(base).voices);
});

it("restores ordinary fees on the eighth night and bounds the minutes across repeated terms",()=>{
  let t=decide(staffed,"worker");
  for(let n=0;n<6;n++)t=next(t);
  const before=save(t);
  expect(spendingForecast(ix,t).map(r=>r.income)).toEqual([5,6,6,6,6,6,6]);
  expect(save(t)).toBe(before);
  t=next(t);
  expect(currentTerm(t)).toBeUndefined();
  expect(t.news.some(n=>n.text.includes("7 gold went to extra tips"))).toBe(true);
  expect(t.council!.minutes[0]!.shifts).toHaveLength(7);
  t=next(t);
  expect(t.businesses![0]!.last!.fee).toBe(6);
  for(let i=1;i<=minuteLimit;i++){
    t=reload(decide(t,i%2?"market":"home"));
    for(let d=0;d<7;d++)t=next(t);
  }
  expect(t.council!.minutes.map(m=>m.index)).toEqual([6,5,4,3,2,1]);
  expect(t.council!.minutes[0]!.voices.topic).not.toEqual(councilQuote(staffed).voices.topic);
  expect(weeklyEconomy(t)?.reconciled).toBe(true);
});

it("preserves the v76 carrier dispute, jobs and past losses without imposing a law",()=>{
  const raw=readFileSync(new URL("./fixtures/saves/v76.json",import.meta.url),"utf8");
  const old=JSON.parse(raw).town;
  const t=reload(importSave(ix,raw));
  expect(t.council).toBeUndefined();
  expect(t.trade).toEqual(old.trade);
  expect(t.businesses).toEqual(old.businesses);
  expect(t.economy).toEqual(old.economy);
  expect(councilAssignments(t).map(a=>a.status)).toEqual(["Waiting for Highwick until day 297","Ready"]);
  const released=next(next(decide(t,"worker")));
  expect(released.trade?.active?.dispute?.shifts.map(s=>s.fee)).toEqual([6,5,5]);
  expect(currentTerm(released)?.shifts.map(s=>s.worker)).toEqual(["Tavish","Tavish"]);
  expect(currentTerm(next(released))?.shifts).toHaveLength(4);
});

it("rejects impossible minutes, replayed shifts and conflicts with the weekly ledger",()=>{
  const after=next(decide(staffed,"market"));
  const bad=(change:(t:TownState)=>void)=>{
    const t=structuredClone(after);
    change(t);
    expect(()=>reload(t)).toThrow(/Damaged council/);
  };
  bad(t=>currentTerm(t)!.choice="other" as Choice);
  bad(t=>currentTerm(t)!.choice="decline");
  bad(t=>currentTerm(t)!.voices.home.line="");
  bad(t=>currentTerm(t)!.until++);
  bad(t=>t.council!.count++);
  bad(t=>currentTerm(t)!.shifts[0]!.day=t.day);
  bad(t=>currentTerm(t)!.shifts[0]!.sector="Armour");
  bad(t=>currentTerm(t)!.shifts.push(currentTerm(t)!.shifts[0]!));
  bad(t=>currentTerm(t)!.shifts[0]!.fee++);
  bad(t=>delete t.economy!.at(-2)!.supplies);
  bad(t=>delete t.council);
});
