import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {ix} from "../ui/game";
import {campaignNames} from "../content/names";
import {exportSave,importSave} from "./save";
import {spendingForecast} from "./town/spending";
import {rest} from "./town";
import {weeklyEconomy} from "./town/economy";
import {available,businesses,fee,jobs,localOrder,workDay} from "./town/localWork";

const save=(t:ReturnType<typeof timeFixture>)=>exportSave(t,new Date(0));
const week=(start:ReturnType<typeof timeFixture>)=>{
  let t=start;
  for(let i=0;i<7;i++){
    t=rest(ix,t,campaignNames);
    if(i===3)t=importSave(ix,save(t));
  }
  return t;
};

it.each(["mended","bound"] as const)("covers a week's ordinary payroll with two shops after %s",way=>{
  const t=timeFixture(way);
  t.buildings.tavern=2;
  const homes=businesses(t).map(b=>b.shop.home);
  const [a,b]=t.roster;
  const first=localOrder(t,homes[0]!,a!.id,0);
  expect(()=>localOrder(first,homes[1]!,a!.id,1)).toThrow();
  const staffed=localOrder(first,homes[1]!,b!.id,3);
  const before=save(staffed);
  const projection=spendingForecast(ix,staffed);
  expect(save(staffed)).toBe(before);
  const active=week(staffed);
  const idle=week(t);
  const w=weeklyEconomy(active)!;
  expect(w.reconciled).toBe(true);
  expect(w.upkeep).toBe(21);
  expect(projection.at(-1)!.balance).toBe(active.gold);
  expect(w.fees).toBe(7*(fee(a!,0)+fee(b!,3)));
  expect(w.orders).toBe(w.fees+56);
  expect(w.tips).toBe(14);
  expect(w.businesses).toBe(42);
  expect(active.gold-idle.gold).toBe(w.fees);
  expect(active.gold).toBeGreaterThanOrEqual(t.gold);
  expect(active.businesses?.[0]).toMatchObject({shifts:7,savings:14,till:7});
  expect(t.businesses).toBeUndefined();
});

it("checks every profession, availability, cancellation and duplicate settlement",()=>{
  const t=timeFixture("mended");
  const home=businesses(t)[0]!.shop.home;
  for(const [job] of jobs.entries()){
    const h=t.roster.find(x=>available(t,x,home,job))!;
    const u=localOrder(t,home,h.id,job);
    u.posts.lookout=[h.id];
    workDay(u);
    expect(u.gold).toBe(t.gold);
    u.posts.lookout=[];
    workDay(u);
    workDay(u);
    expect(u.gold).toBe(t.gold+fee(h,job));
    expect(localOrder(u,home).businesses![0]!.order).toBeUndefined();
  }
  delete t.afterStone;
  expect(businesses(t)).toEqual([]);
});

it("pauses a missing proprietor and rejects corrupted orders",()=>{
  const t=timeFixture("mended");
  const {home,owner}=businesses(t)[0]!.shop;
  const u=localOrder(t,home,t.roster[0]!.id);
  u.homes![home]!.local=false;
  workDay(u);
  expect(u.businesses![0]!.owner).toBe(owner);
  expect(u.gold).toBe(t.gold);
  u.businesses![0]!.order!.job=999;
  expect(()=>importSave(ix,save(u))).toThrow(/weekly accounts/);
});
