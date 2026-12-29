import {expect,it} from "vitest";
import {heroNames} from "../content";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {assignBench,autoStart,buy,launch,settleByRule,newTown,queueJob,rest,sell} from "./town";
import {weeklyEconomy} from "./town/economy";
import {buyFood,folkDay} from "./town/folk";
import {kindness} from "./town/kindness";
import {payShares} from "./town/pay";
import {book} from "./town/internal";

const guild=()=>autoStart(ix,newTown(ix,heroNames,4));

it("balances a week of production, consumption, pay, local trade and upkeep across reload",()=>{
  let t=guild();
  Object.assign(t.buildings,{gate:4,market:1,sawmill:1,farm:1,cottages:1,tavern:2});
  t.materials.timber=2;
  t.folk.count=1;
  t.folk.food=0;
  const start=t.gold;
  t=buyFood(ix,t);
  t=sell(ix,buy(ix,t,"bandages"),"bandages");
  t=kindness(ix,t,t.roster[0]!.id,"purse");
  t=assignBench(ix,queueJob(ix,t,"sawmill","planks"),t.roster[0]!.id,"sawmill");
  for(let d=1;d<=7;d++){
    t=rest(ix,t,heroNames);
    if(d===4)t=importSave(ix,exportSave(t,new Date(0)));
    expect(weeklyEconomy(t)?.reconciled).toBe(true);
  }
  const w=weeklyEconomy(t)!;
  expect(w.opening.gold).toBe(start);
  expect(w).toMatchObject({upkeep:21,otherPay:20,used:1,made:ix.recipe("planks").count??1});
  for(const n of [w.wages,w.eaten,w.bought,w.grown,w.tax,w.sales,w.purchases])expect(n).toBeGreaterThan(0);
  expect(w.combined).toBe(w.tax-w.upkeep-w.repairs+w.otherCash);
  t=rest(ix,t,heroNames);
  expect(t.economy).toHaveLength(8);
  expect(weeklyEconomy(t)).toMatchObject({reconciled:true,otherPay:0,bought:0,opening:{day:2}});
});

it("counts only paid shares and starts after existing same-day entries",()=>{
  const t=guild();
  book(t,"bought",-t.gold+3);
  delete t.economy;
  expect(weeklyEconomy(t)).toBeUndefined();
  payShares(ix,t,[t.roster[0]!],200);
  expect(t.roster[0]!.owed).toBeGreaterThan(0);
  expect(weeklyEconomy(t)).toMatchObject({shares:3,savings:3,treasury:-3,combined:0,reconciled:true});
  t.gold++;
  expect(weeklyEconomy(t)?.reconciled).toBe(false);
});

it("distinguishes missed meals from food that was eaten and clips excess production",()=>{
  const t=guild();
  t.folk.food=0;
  t.folk.count=1;
  folkDay(ix,t);
  expect(weeklyEconomy(t)).toMatchObject({short:ix.lib.townsfolk.eats,eaten:0,reconciled:true});
  const u=guild();
  u.buildings.farm=1;
  u.folk.food=ix.lib.townsfolk.foodStore;
  folkDay(ix,u);
  const w=weeklyEconomy(u)!;
  expect(w.overflow).toBeGreaterThan(0);
  expect(w.reconciled).toBe(true);
});

it("keeps a crew's recovered coins separate from the trader buying its loot",()=>{
  let t=launch(ix,guild(),heroNames);
  for(let i=0;i<7;i++)t=settleByRule(ix,rest(ix,t,heroNames),"sell");
  const w=weeklyEconomy(t)!;
  expect(w.sales).toBeGreaterThan(0);
  expect(w.shares).toBeGreaterThan(0);
  expect(w.combined).toBe(w.otherCash);
  expect(w.reconciled).toBe(true);
});

it("checks the saved history and keeps local service payments inside the accounts",()=>{
  const t=guild();
  book(t,"services",-10);
  expect(weeklyEconomy(t)).toMatchObject({trade:10,combined:0,reconciled:true});
  t.economy![0]!.day=t.day+1;
  expect(()=>importSave(ix,exportSave(t,new Date(0)))).toThrow(/weekly accounts/);
});
