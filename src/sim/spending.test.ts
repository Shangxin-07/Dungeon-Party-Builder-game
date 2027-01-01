import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,launch,newTown,rest} from "./town";
import {orderBudget,orderPlan,runNow,setOrders,type Orders} from "./town/delegation";
import {chapterBudget} from "./town/chapterBudget";
import {townReserve} from "./town/reserves";
import {supplies} from "./town/folk";
import {retainerBill} from "./town/read";
import {spendingForecast} from "./town/spending";
import {exportSave,importSave} from "./save";

const ix=indexLibrary(library);
const orders:Orders={wear:0,targets:{bandages:8},reserve:0,limit:10,weekLimit:25};
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=500;
  t.buildings.market=1;
  t.buildings.blacksmith=2;
  t.stash=[];
  t.day=6;
  return setOrders(ix,t,orders);
}

it("projects actual quiet mornings without mutating the town or buying the same stock twice",()=>{
  const t=guild();
  t.roster[0]!.owed=11;
  const snapshot=structuredClone(t);
  const rows=spendingForecast(ix,t,orders);
  expect(t).toEqual(snapshot);
  expect(rows).toHaveLength(7);
  expect(rows.map(n=>n.supplies)).toEqual([10,10,5,0,0,0,0]);
  expect(rows[0]!.arrears).toBe(11);
  expect(rows[1]!.fees).toBe(35);
  let next=t;
  for(const row of rows.slice(0,3)){
    next=rest(ix,next,heroNames);
    expect(next.gold).toBe(row.balance);
  }
});

it("expires charges after seven calendar days, even after reloading and toggling orders",()=>{
  const paid=runNow(ix,guild());
  const t=importSave(ix,exportSave(setOrders(ix,paid),new Date(0)));
  t.day+=6;
  const o={...orders,limit:100,weekLimit:10};
  expect(orderPlan(ix,t,o)).toMatchObject({weekUsed:10,nextExpiry:t.day+1,cost:0,reason:"Seven-day limit"});
  t.day++;
  expect(orderPlan(ix,t,o).cost).toBe(10);
  expect(()=>setOrders(ix,t,{...orders,weekLimit:-1})).toThrow();
});

it("honours siege and debt holds even on material-only jobs and never overrides financial limits",()=>{
  const o={...orders,holdDebt:true,holdSiege:true,weekLimit:5,production:{blacksmith:{recipe:"iron-bands",target:2}}};
  const t=setOrders(ix,guild(),o);
  t.workshops.blacksmith={workers:[t.roster[0]!.id],queue:[]};
  t.materials={"iron-ore":2};
  t.roster[0]!.owed=10;
  t.dungeon.pressure={charge:0,waves:1,pending:{floor:1,due:t.dungeon.days+1,siege:true}};
  expect(orderPlan(ix,t,o).hold).toBe("Unpaid shares · Siege pending");
  expect(runNow(ix,t)).toEqual(t);
  const approved=runNow(ix,t,true);
  expect(approved.gold).toBe(t.gold-5);
  expect(approved.workshops.blacksmith!.queue).toHaveLength(1);
  expect(approved.delegation).toEqual(o);
  expect(runNow(ix,setOrders(ix,t,{...o,paused:true}),true)).toMatchObject({gold:500});
  expect(spendingForecast(ix,t,o)[0]?.reason).toBe("Siege pending");
  expect(spendingForecast(ix,t,o)[1]?.supplies).toBe(5);
});

it("protects full roster wages, unpaid shares and upkeep even while a crew is away",()=>{
  const t=guild();
  const full=retainerBill(ix,t);
  const out=launch(ix,t,heroNames);
  out.roster[0]!.owed=7;
  const o={...orders,protectWeek:true};
  const reserve=7*full+35+7;
  expect(orderBudget(ix,out,o).reserve).toBe(reserve);
  expect(orderPlan(ix,{...out,gold:reserve+4},o).cost).toBe(0);
  const rows=spendingForecast(ix,out,o);
  expect(rows[0]?.wages).toBe(0);
  expect(rows[out.outings[0]!.expected-out.day]?.wages).toBe(full);
});

it("reports missed pay and waived upkeep instead of projecting a negative treasury",()=>{
  const t=guild();
  t.day=7;
  t.gold=1;
  const [first]=spendingForecast(ix,t,orders);
  expect(first!.short).toBeGreaterThan(0);
  expect(first!.fees).toBe(0);
  expect(first!.due).toBe(35);
  expect(first!.balance).toBeGreaterThanOrEqual(0);
});

it("projects repeat production until stock is covered, skipping a requested morning",()=>{
  const t=guild();
  t.buildings.sawmill=1;
  t.workshops.sawmill={workers:[t.roster[0]!.id],queue:[]};
  t.materials={timber:4,"spider-silk":8};
  const o:Orders={wear:0,reserve:0,targets:{},skipDay:7,production:{sawmill:{recipe:"braid-cord",target:2}}};
  // Four silk stay available for the Warrens until the guild opts out.
  expect(spendingForecast(ix,t,o).reduce((sum,row)=>sum+row.workshops,0)).toBe(12);
  t.supplyPolicy={mode:"free",town:{},below:{}};
  const rows=spendingForecast(ix,t,o);
  expect(rows[0]?.reason).toBe("Skipped");
  expect(rows[1]?.workshops).toBe(12);
  expect(rows.reduce((s,n)=>s+n.workshops,0)).toBe(24);
  expect(t.workshops.sawmill.queue).toHaveLength(0);
});

it("budgets the full chapter and counts market taxes only after each payroll",()=>{
  const t=guild();
  t.gold=0;
  t.folk.count=3;
  t.folk.food=45;
  const snapshot=structuredClone(t);
  const q=chapterBudget(ix,t,2000);
  const expected=Array.from({length:42},(_,i)=>3*supplies(ix,{...t,day:t.day+i}).tax);
  expect(q.taxes).toBe(expected.reduce((a,b)=>a+b));
  expect(q.balance).toBe(q.taxes-2000-42*retainerBill(ix,t)-q.upkeep);
  expect(q.gap).toBeGreaterThanOrEqual(2000+retainerBill(ix,t));
  const rows=spendingForecast(ix,t);
  expect(rows.map(r=>r.taxes)).toEqual(expected.slice(0,7));
  expect(rows[0]!.short).toBe(retainerBill(ix,t));
  expect(t).toEqual(snapshot);
});

it("reserves the Emberstone materials from charter day, honouring custom and free supply rules",()=>{
  const t=guild();
  const held=townReserve(ix,t);
  t.foothold={founded:t.day,visits:0,paused:false};
  const protectedParts=townReserve(ix,t);
  expect(protectedParts.glowcap).toBe((held.glowcap??0)+12);
  expect(protectedParts["deep-silver"]).toBe((held["deep-silver"]??0)+10);
  t.supplyPolicy={mode:"custom",town:{glowcap:2},below:{}};
  expect(townReserve(ix,t)).toEqual({glowcap:2});
  t.supplyPolicy.mode="free";
  expect(townReserve(ix,t)).toEqual({});
});
