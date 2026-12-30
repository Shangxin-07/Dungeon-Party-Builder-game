import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {campaignNames} from "../content/names";
import {ix} from "../ui/game";
import {rest} from "./town";
import {exportSave,importSave} from "./save";
import {weeklyEconomy} from "./town/economy";
import {grantLand} from "./town/expansion";
import {settleResidents} from "./town/residents";
import {setFolkJob,supplies,foodOrder} from "./town/folk";
import {buildSite} from "./town/districtBuild";
import {receiveFood,foodCapacity} from "./town/districts";
import {offersDay} from "./town/offers";
import {hands} from "./town/workshops";

function start(way:"bound"|"mended"="mended"){
  const t=timeFixture(way);
  Object.assign(t.buildings,{cottages:3,farm:3,market:1,blacksmith:1,sawmill:1});
  Object.assign(t.materials,{timber:30,planks:30,"iron-bands":10});
  t.folk={count:6,food:38,jobs:{}};
  settleResidents(ix,t);
  delete t.economy;
  t.damaged=[];
  return grantLand(ix,t,"Mill Lane");
}

it.each(["bound","mended"] as const)("stores food through a vacancy after %s and balances the ledger",way=>{
  const t=start(way);
  const u=buildSite(ix,t,"district:grain",0);
  expect(u.gold).toBe(t.gold-180);
  expect(u.materials).toMatchObject({planks:26,timber:26});
  expect(u.folk.residents!.filter(r=>r.job==="district:grain")).toHaveLength(1);
  expect(supplies(ix,u).grown).toBe(supplies(ix,t).grown+2);
  expect(foodOrder(ix,t).amount).toBe(2);
  expect(foodOrder(ix,u).amount).toBeGreaterThan(2);
  receiveFood(ix,u,50);
  const v=setFolkJob(ix,importSave(ix,exportSave(u,new Date(0))),"district:grain",0);
  expect(v.folk.food).toBe(80);
  expect(foodCapacity(ix,v)).toBe(80);
  expect(supplies(ix,v).grown).toBe(supplies(ix,t).grown);
  expect(weeklyEconomy(rest(ix,v,campaignNames))?.reconciled).toBe(true);
});

it("requires an idle worker, supplies, funds, a working prerequisite and the quoted site",()=>{
  const t=start();
  const build=(u:typeof t)=>buildSite(ix,u,"district:grain",0);
  expect(()=>build({...t,folk:{count:0,jobs:{},food:0}})).toThrow(/settler/);
  expect(()=>build({...t,materials:{}})).toThrow(/plank/i);
  expect(()=>build({...t,gold:179})).toThrow(/1 more gold/);
  expect(()=>build({...t,damaged:["farm"]})).toThrow(/Farm/);
  const u=build(t);
  expect(()=>build(u)).toThrow(/location/);
  expect(()=>buildSite(ix,u,"district:road",1)).toThrow(/land grant/);
  u.land!.population=20;
  const v=grantLand(ix,u,"River Bank");
  expect(()=>buildSite(ix,v,"district:grain",1)).toThrow(/Already built/);
  const worker=v.folk.residents!.find(r=>r.job==="district:grain")!;
  delete worker.job;
  expect(()=>importSave(ix,exportSave(v,new Date(0)))).toThrow(/district/);
  worker.job="district:grain";
  v.land!.sites!.push("district:grain");
  expect(()=>importSave(ix,exportSave(v,new Date(0)))).toThrow(/district/);
});

it("pays commercial taxes on market days only",()=>{
  const t=start();
  const u=buildSite(ix,t,"district:market",0);
  u.day=t.day=350;
  expect(supplies(ix,u).tax).toBe(supplies(ix,t).tax+1);
  u.day=t.day=351;
  expect(supplies(ix,u).tax).toBe(supplies(ix,t).tax);
});

it("speeds staffed benches until the smithy is damaged",()=>{
  const t=setFolkJob(ix,start(),"workshop:sawmill",1);
  const rate=(u:typeof t)=>hands(ix,u,"sawmill",new Set())[0]!.rate(ix.recipe("planks"));
  const u=buildSite(ix,t,"district:industry",0);
  expect(rate(u)).toBeCloseTo(rate(t)*1.25);
  u.damaged.push("blacksmith");
  expect(rate(u)).toBe(rate(t));
});

it("sets the caravan deadline once on arrival",()=>{
  const t=buildSite(ix,start(),"district:road",0);
  const trade={...ix,lib:{...ix.lib,offers:ix.lib.offers.filter(o=>o.kind==="caravan"),
    offerRules:{...ix.lib.offerRules,chancePerDay:1}}};
  offersDay(trade,t,campaignNames);
  const o=t.offers[0]!;
  expect(o.until).toBe(t.day+ix.offer(o.def).days);
  const u=setFolkJob(ix,t,"district:road",0);
  u.day=o.until;
  offersDay(trade,u,campaignNames);
  expect(u.offers).toContainEqual(o);
  u.day++;
  offersDay(trade,u,campaignNames);
  expect(u.offers).not.toContainEqual(o);
});
