import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {campaignNames} from "../content/names";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {rest,type TownState} from "./town";
import {accounts} from "./town/accounts";
import {appealQuote,respond} from "./town/appeals";
import {councilQuote,vote} from "./town/council";
import {orderBudget} from "./town/delegation";
import {weeklyEconomy} from "./town/economy";
import {businesses,localOrder} from "./town/localWork";
import {dispatchOverland} from "./town/overland";
import {regionV1} from "./town/region";
import {spendingForecast} from "./town/spending";
import {signTrade} from "./town/trade";
import {tradeQuote} from "./town/tradeRoute";
import {villages} from "./town/villages";

const base=timeFixture("mended");
const places=villages(regionV1(base.regionSeed));
const destination=places.find(v=>v.kind==="hospice")!.site.id;
const escort={job:"escort",destination,avoidFords:false} as const;
const save=(t:TownState)=>exportSave(t,new Date(0));
const reload=(t:TownState)=>importSave(ix,save(t));

it("reserves full pay and flags a risky relief grant even with everyone on the road",()=>{
  const away=dispatchOverland(ix,{...base,gold:44},escort);
  expect(away.gold).toBe(32);
  expect(accounts(ix,away,7)).toMatchObject({bill:0,full:4,nights:8});
  expect(orderBudget(ix,away,{wear:0,reserve:0,targets:{},protectWeek:true})).toMatchObject({
    payroll:0,weekReserve:28,available:4
  });
  expect(appealQuote(ix,away)!.plans.fund.warning).toMatch(/full pay/);
  expect(appealQuote(ix,{...away,gold:60})!.plans.fund.warning).toBeUndefined();
});

it("restores wages on the escort's return and teaching fees only after the carrier releases the grain",()=>{
  const home=businesses(base)[0]!.shop.home;
  const farm=places.find(v=>v.kind==="farming")!.site.id;
  let t=localOrder(base,home,base.roster[1]!.id,3);
  t=vote(t,"worker",councilQuote(t));
  t=signTrade(ix,t,tradeQuote(ix,t,farm));
  t=reload(dispatchOverland(ix,t,escort));
  const before=save(t);
  const nights=spendingForecast(ix,t);
  expect(save(t)).toBe(before);
  expect(nights.map(r=>r.road)).toEqual([0,0,32,0,0,0,0]);
  expect(nights.map(r=>r.wages)).toEqual([0,0,0,4,4,4,4]);
  expect(nights.map(r=>r.income)).toEqual([0,0,0,0,0,5,5]);
  for(const night of nights){
    t=reload(rest(ix,t,campaignNames,pay=>{
      expect(pay.wages).toBe(night.wages);
      expect(pay.income).toBe(night.income);
    }));
    expect(t.gold).toBe(night.balance);
  }
  expect(t.trade!.active!.dispute!.shifts.map(s=>s.day)).toEqual([295,296]);
  expect(t.overland!.reports).toHaveLength(1);
  expect(t.overland!.reports[0]).toMatchObject({back:295,fee:40,shares:8});
});

it("repays cargo in full, takes shares only on the fee and never deducts provisions twice",()=>{
  const town=structuredClone(base);
  delete town.economy;
  town.folk.food=24;
  const gift=respond(ix,town,"share",appealQuote(ix,town)!);
  let t=reload(dispatchOverland(ix,gift,{...escort,job:"delivery"}));
  expect(t.gold).toBe(gift.gold-12);
  expect(t.folk.food).toBe(6);
  expect(weeklyEconomy(t)).toMatchObject({sent:8,shipped:10,reconciled:true});
  const nights=spendingForecast(ix,t);
  expect(nights.map(r=>r.road)).toEqual([0,0,44,0,0,0,0]);
  for(let i=0;i<3;i++)t=reload(rest(ix,t,campaignNames));
  expect(t.overland!.reports[0]).toMatchObject({back:295,expenses:12,fee:30,reimbursement:20,shares:6});
  expect(t.gold).toBe(gift.gold-12+30+20-6);
  expect(weeklyEconomy(t)?.reconciled).toBe(true);
  expect(spendingForecast(ix,t).every(r=>!r.road)).toBe(true);
});
