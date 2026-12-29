import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {ix} from "../ui/game";
import {campaignNames} from "../content/names";
import {exportSave,importSave} from "./save";
import {newTown,rest,type TownState} from "./town";
import {fund,settleVenture} from "./town/ventures";
import {spendingForecast} from "./town/spending";
import {weeklyEconomy} from "./town/economy";

const save=(t:TownState)=>exportSave(t,new Date(0));
function nights(t:TownState,n:number){
  for(let i=0;i<n;i++)t=rest(ix,t,campaignNames);
  return t;
}

it.each(["bound","mended"] as const)("pays a school contract once after %s",way=>{
  const t=timeFixture(way);
  const u=fund(t,"school");
  expect(u.gold).toBe(t.gold-60);
  expect(t.ventures).toBeUndefined();
  expect(()=>fund(u,"school")).toThrow();
  expect(spendingForecast(ix,u).map(r=>r.receipt)).toEqual([0,0,81,0,0,0,0]);
  const v=nights(u,2);
  expect(v.ventures?.active).toBeDefined();
  const end=nights(importSave(ix,save(v)),2);
  expect(end.ledger.filter(l=>l.kind==="receipts")).toEqual([{day:t.day+2,amount:81,kind:"receipts"}]);
  expect(weeklyEconomy(end)?.reconciled).toBe(true);
});

it("preserves both ferry outcomes and offers one free recovery after loss",()=>{
  const t=timeFixture("mended");
  for(const [seed,failed] of [[1,false],[7,true]] as const){
    t.seed=seed^t.day;
    const u=fund(t,"ferry");
    const raw=save(u);
    expect(spendingForecast(ix,u).at(-1)?.receipt).toBe(120);
    expect(save(u)).toBe(raw);
    const v=nights(importSave(ix,raw),7);
    expect(v.ventures?.last?.failed).toBe(failed);
    expect(v.ledger.find(l=>l.kind==="receipts")?.amount).toBe(failed?120:270);
    expect(weeklyEconomy(v)?.reconciled).toBe(true);
    if(!failed){expect(()=>fund(v,"salvage")).toThrow();continue;}
    v.gold=0;
    expect(()=>fund(v,"school")).toThrow();
    const recovered=nights(fund(v,"salvage"),1);
    expect(recovered.ledger.some(l=>l.kind==="receipts"&&l.amount===60)).toBe(true);
    expect(()=>fund(recovered,"salvage")).toThrow();
  }
});

it("guards the campaign and rejects damaged positions",()=>{
  expect(()=>fund(newTown(ix,campaignNames,4),"glass")).toThrow();
  const t=fund(timeFixture("bound"),"glass");
  expect(settleVenture(t)).toBe(0);
  expect(spendingForecast(ix,t).every(n=>!n.receipt)).toBe(true);
  const mature=nights(t,14);
  expect([180,740]).toContain(mature.ledger.find(l=>l.kind==="receipts")?.amount);
  expect(weeklyEconomy(mature)?.reconciled).toBe(true);
  t.ventures!.active!.day++;
  expect(()=>importSave(ix,save(t))).toThrow();
});
