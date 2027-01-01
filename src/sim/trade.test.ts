import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {campaignNames} from "../content/names";
import {ix} from "../ui/game";
import {exportSave,importSave} from "./save";
import {buyPrice,rest,type TownState} from "./town";
import {foodCapacity} from "./town/districts";
import {weeklyEconomy} from "./town/economy";
import {businesses,localOrder} from "./town/localWork";
import {spendingForecast} from "./town/spending";
import {answerDay,answerTrade,shortage,signTrade,tradeMorning} from "./town/trade";
import {tradeQuote} from "./town/tradeRoute";

const base=timeFixture("mended");
const highwick="village-4";
const save=(t:TownState)=>exportSave(t,new Date(0));
const reload=(t:TownState)=>importSave(ix,save(t));
const next=(t:TownState)=>reload(rest(ix,t,campaignNames));
function until(t:TownState,day:number){
  while(t.day<day)t=next(t);
  return t;
}
function delayed(){
  let t=signTrade(ix,base,tradeQuote(ix,base,highwick));
  t=next(t);
  const [school,watch]=businesses(t);
  t=localOrder(t,school!.shop.home,t.roster[1]!.id,3);
  t=localOrder(t,watch!.shop.home,t.roster[0]!.id,0);
  return next(t);
}

it("locks the advertised terms, charges once and refuses stale or overlapping agreements",()=>{
  const q=tradeQuote(ix,base,highwick);
  const before=save(base);
  const early={...base,afterStone:undefined};
  expect(()=>signTrade(ix,early,q)).toThrow(/chapter/);
  expect(()=>signTrade(ix,{...base,gold:q.cost-1},q)).toThrow(/1 more gold/);
  expect(()=>signTrade(ix,base,{...q,cost:1})).toThrow(/changed/);
  expect(()=>signTrade(ix,next(base),q)).toThrow(/changed/);
  expect(()=>signTrade(ix,base,tradeQuote(ix,base,"village-2",true))).toThrow(/no cover/);
  const t=signTrade(ix,base,q);
  expect(()=>signTrade(ix,t,q)).toThrow(/current agreement/);
  q.wagons[0].amount++;
  expect(reload(t).trade?.active?.quote.wagons[0].amount).toBe(8);
  expect(t.gold).toBe(base.gold-35);
  expect(weeklyEconomy(t)).toMatchObject({purchases:35,reconciled:true});
  expect(save(base)).toBe(before);
});

it("charges insured food to purchases and accounts for overflow without a delay",()=>{
  const t=structuredClone(base);
  const capacity=foodCapacity(ix,t);
  t.folk.food=capacity-2;
  delete t.economy;
  const q=tradeQuote(ix,t,highwick,true);
  const arrived=until(signTrade(ix,t,q),q.wagons[0].due);
  expect(arrived.folk.food).toBe(capacity);
  expect(arrived.trade?.active?.dispute).toBeUndefined();
  expect(arrived.trade?.active?.deliveries).toEqual([{day:294,stored:2,overflow:6,change:-2}]);
  expect(weeklyEconomy(arrived)).toMatchObject({purchases:39,bought:8,overflow:6,reconciled:true});
  tradeMorning(ix,arrived);
  expect(weeklyEconomy(arrived)?.bought).toBe(8);
});

it("limits a shortage to ready shifts in the affected sector and projects the restart",()=>{
  const t=delayed();
  expect(t.demand?.Supplies).toMatchObject({work:2,freight:3,pressure:5});
  expect(buyPrice(ix.item("healing-potion"),t)).toBe(31);
  expect(shortage(t)?.dispute).toMatchObject({due:294,release:297,missed:0});
  const before=save(t);
  expect(spendingForecast(ix,t).slice(0,4).map(n=>n.income)).toEqual([6,6,6,12]);
  expect(save(t)).toBe(before);
  const agreed=answerTrade(t,"insist");
  expect(agreed.gold).toBe(t.gold);
  expect(()=>answerTrade(agreed,"split")).toThrow(/No open/);
  const released=until(agreed,296);
  expect(shortage(released)).toBeUndefined();
  expect(released.trade?.active?.dispute).toMatchObject({missed:2,lost:12});
  expect(released.businesses?.map(b=>b.shifts)).toEqual([1,3]);
  expect(next(released).businesses?.map(b=>b.shifts)).toEqual([2,4]);
  const idle=localOrder(t,t.businesses![0]!.home);
  expect(until(idle,297).trade?.active?.dispute?.missed).toBe(0);
});

it("only offers an answer while it saves time and takes the carrier fee once",()=>{
  const t=delayed();
  expect(()=>answerTrade({...t,gold:5},"split")).toThrow(/gold/);
  const later=next(t);
  expect(answerDay(later,"insist")).toBeUndefined();
  expect(answerDay(later,"split")).toBe(296);
  const paid=reload(answerTrade(later,"split"));
  expect(paid.gold).toBe(later.gold-6);
  expect(()=>answerTrade(paid,"split")).toThrow(/No open/);
  expect(next(paid).folk.food).toBe(8);
  expect(()=>answerTrade(next(later),"split")).toThrow(/No open/);
  expect(weeklyEconomy(paid)?.reconciled).toBe(true);
});

it("can hold the second wagon, then stores its ore exactly once and frees the next booking",()=>{
  const q=tradeQuote(ix,base,"village-1");
  const ore=(t:TownState)=>t.materials["iron-ore"]??0;
  const held=until(signTrade(ix,base,q),q.wagons[1].due);
  expect(shortage(held)?.agreement.quote.sector).toBe("Armour");
  expect(ore(held)-ore(base)).toBe(q.wagons[0].amount);
  const delivered=next(answerTrade(held,"split"));
  tradeMorning(ix,delivered);
  expect(delivered.trade?.active).toBeUndefined();
  expect(delivered.trade?.history[0]?.deliveries.map(d=>d.day)).toEqual([293,302]);
  expect(ore(delivered)-ore(base)).toBe(14);
  const again=reload(signTrade(ix,delivered,tradeQuote(ix,delivered,highwick)));
  expect(again.trade?.history).toEqual(delivered.trade?.history);
  expect(again.trade?.active?.deliveries).toEqual([]);
});

it("rejects altered routes, premature receipts, duplicate missed shifts and inconsistent prices",()=>{
  const t=next(delayed());
  function invalid(change:(state:TownState)=>void){
    const bad=structuredClone(t);
    change(bad);
    expect(()=>reload(bad)).toThrow(/Damaged/);
  }
  invalid(s=>s.trade!.active!.quote.wagons[1].due++);
  invalid(s=>s.trade!.active!.quote.wagons[0].amount++);
  invalid(s=>delete s.trade!.active!.quote.wagons[0].issue);
  invalid(s=>s.trade!.active!.deliveries.push({day:294,stored:8,overflow:0,change:0}));
  invalid(s=>s.trade!.active!.dispute!.release++);
  invalid(s=>s.trade!.active!.dispute!.lost++);
  invalid(s=>{
    const d=s.trade!.active!.dispute!;
    d.shifts.push(d.shifts[0]!);
    d.missed++;
    d.lost*=2;
  });
  invalid(s=>s.trade!.active!.dispute!.shifts[0]!.day=s.day);
  invalid(s=>s.trade!.active!.dispute!.shifts[0]!.home="unknown");
  invalid(s=>s.demand!.Supplies!.freight=1);
  const due=delayed();
  due.trade!.active!.dispute!.change--;
  expect(()=>reload(due)).toThrow(/Damaged caravan/);
  delete due.demand;
  expect(()=>reload(due)).toThrow(/Damaged caravan/);
});
