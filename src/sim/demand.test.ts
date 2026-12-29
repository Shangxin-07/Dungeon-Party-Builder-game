import {expect,it} from "vitest";
import {timeFixture} from "../../scripts/timeFixture";
import {ix} from "../ui/game";
import {campaignNames} from "../content/names";
import {exportSave,importSave} from "./save";
import {autoStart,buy,buyPrice,haggler,newTown,rest,restock,sell,sellPrice,shopStock} from "./town";
import {marketMorning,priceChange,retail,sector} from "./town/demand";
import {businesses,localOrder} from "./town/localWork";
import {orderPlan,runNow,setOrders} from "./town/delegation";
import {spendingForecast} from "./town/spending";
import {weeklyEconomy} from "./town/economy";

const save=(t:ReturnType<typeof timeFixture>)=>exportSave(t,new Date(0));
const roll=ix.item("bandages");
const start=()=>autoStart(ix,newTown(ix,campaignNames,4));

it("keeps the old campaign at list price",()=>{
  const t=buy(ix,start(),roll.id);
  expect(t.demand).toBeUndefined();
  expect(buyPrice(roll,t)).toBe(roll.value);
});

it.each(["bound","mended"] as const)("holds prices until dawn and preserves supply and demand after %s",way=>{
  const t=timeFixture(way);
  const worker=t.roster[1]!;
  let u=localOrder(t,businesses(t)[0]!.shop.home,worker.id,3);
  for(let i=0;i<3;i++)u=buy(ix,u,roll.id);
  expect(t.gold-u.gold).toBe(15);
  expect(buyPrice(roll,u)).toBe(5);
  const raw=save(u);
  const next=rest(ix,importSave(ix,raw),campaignNames);
  expect(next.demand?.Supplies).toMatchObject({bought:3,work:2,pressure:5});
  expect(buyPrice(roll,next)).toBe(6);
  expect(weeklyEconomy(next)?.reconciled).toBe(true);
  expect(()=>restock(ix,next,[{heroId:worker.id,item:roll.id,from:"market",cost:5}])).toThrow(/quote/);
  const sale=sell(ix,next,roll.id);
  expect(sale.gold-next.gold).toBe(sellPrice(ix,roll,haggler(ix,next).bonus,next));
  expect(sale.demand?.Supplies?.today.sold).toBe(1);
  expect(next.demand?.Supplies?.today.sold).toBe(0);
  expect(save(u)).toBe(raw);
});

it("limits resale even at maximum haggling across the full range of prices",()=>{
  const low=timeFixture("mended"),high=structuredClone(low);
  for(const item of ix.lib.items){
    retail(low,item,-10);
    retail(high,item,10);
  }
  marketMorning(low);
  marketMorning(high);
  for(const item of ix.lib.items.filter(i=>sector(i)&&i.value>0)){
    expect(priceChange(low,item)).toBe(-10);
    expect(priceChange(high,item)).toBe(25);
    expect(sellPrice(ix,item,1,high)).toBeLessThanOrEqual(buyPrice(item,low));
  }
  let t=low;
  for(const id of shopStock(ix,t)){
    const before=t.gold;
    for(let i=0;i<5;i++)t=sell(ix,buy(ix,t,id),id);
    expect(t.gold).toBeLessThanOrEqual(before);
  }
  for(let i=0;i<5;i++)marketMorning(high);
  expect(buyPrice(roll,high)).toBe(5);
});

it("respects spending limits, advances the forecast on a copy and rejects damaged prices",()=>{
  const orders={wear:0 as const,targets:{bandages:4},reserve:0,limit:10,weekLimit:25};
  const t=setOrders(ix,timeFixture("mended"),orders);
  t.stash=[];
  retail(t,roll,5);
  marketMorning(t);
  expect(orderPlan(ix,t,orders).cost).toBe(6);
  const spent=runNow(ix,t);
  expect(t.gold-spent.gold).toBe(6);
  expect(spent.demand?.Supplies?.today.bought).toBe(1);
  const raw=save(spent);
  const projection=spendingForecast(ix,spent,orders);
  expect(save(spent)).toBe(raw);
  expect(projection[0]!.balance).toBe(rest(ix,spent,campaignNames).gold);
  spent.demand!.Supplies!.pressure=10;
  expect(()=>importSave(ix,save(spent))).toThrow(/Market prices/);
});
