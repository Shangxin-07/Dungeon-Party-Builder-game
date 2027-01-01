import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {gearId,stateFor} from "./equipment";
import {autoStart,newTown,rest} from "./town";
import {orderPlan,ordersFor,runNow,setOrders,type Orders} from "./town/delegation";
import {retainerBill} from "./town/read";
import {exportSave,importSave} from "./save";

const ix=indexLibrary(library);
const orders:Orders={wear:12,reserve:0,limit:29,targets:{bandages:3}};
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  t.gold=500;
  t.buildings.blacksmith=1;
  t.buildings.market=1;
  t.stash=[];
  t.roster[0]!.equipment.weapon=gearId({...stateFor(ix.item("longsword")),wear:12});
  return t;
}

it("shares the daily allowance across repairs and stock, edits, toggles and reloads",()=>{
  const t=guild();
  expect(runNow(ix,t)).toEqual(t);
  const saved=setOrders(ix,t,orders);
  expect(saved.gold).toBe(500);
  expect(orderPlan(ix,saved,orders)).toMatchObject({cost:29,crafting:24,reason:"Daily limit"});
  const paid=runNow(ix,saved);
  expect(paid.gold).toBe(471);
  expect(paid.roster[0]!.equipment.weapon).toBe("longsword");
  expect(paid.stash).toEqual(["bandages"]);
  expect(t.stash).toEqual([]);
  const reloaded=importSave(ix,exportSave(setOrders(ix,paid),new Date(0)));
  const again=runNow(ix,setOrders(ix,reloaded,orders));
  expect(again.gold).toBe(471);
  const next=rest(ix,again,heroNames);
  expect(next.stash).toEqual(Array(3).fill("bandages"));
  expect(next.delegationLog?.map(l=>l.bought)).toEqual([10,5]);
  expect(runNow(ix,next).gold).toBe(next.gold);
});

it("protects outstanding debt, kit payroll days and a higher player reserve",()=>{
  const t=guild();
  t.roster[0]!.owed=80;
  t.reserveDays=2;
  t.gold=80+2*retainerBill(ix,t)+9;
  expect(runNow(ix,setOrders(ix,t,orders)).gold).toBe(t.gold-5);
  expect(orderPlan(ix,t,{...orders,reserve:t.gold-4})).toMatchObject({cost:0,reason:"Gold reserve"});
  expect(orderPlan(ix,t,{...orders,limit:0}).cost).toBe(0);
});

it("skips one shift, pauses indefinitely and respects shop availability",()=>{
  const t=guild();
  const next=rest(ix,setOrders(ix,t,{...orders,skipDay:t.day+1}),heroNames);
  expect(next.delegationLog).toBeUndefined();
  expect(rest(ix,next,heroNames).delegationLog?.length).toBe(1);
  expect(runNow(ix,setOrders(ix,t,{...orders,paused:true})).gold).toBe(t.gold);
  delete t.buildings.market;
  delete t.buildings.blacksmith;
  expect(runNow(ix,setOrders(ix,t,orders)).gold).toBe(t.gold);
});

it("keeps legacy repairs opt-in and refuses invalid purchases",()=>{
  const t=guild();
  t.repairReserve=150;
  expect(ordersFor(t)).toEqual({wear:6,reserve:150,targets:{}});
  expect(ordersFor(setOrders(ix,t))).toBeUndefined();
  const invalid:Orders["targets"][]=[{longsword:1},{bandages:-1},{bandages:100},{bandages:1.5}];
  for(const targets of invalid){
    expect(()=>setOrders(ix,t,{...orders,targets})).toThrow();
  }
});

it("starts building repairs once under the shared limits and never consumes materials",()=>{
  const t=guild();
  t.gold=5000;
  t.damaged=["market"];
  t.damageGrade={market:2};
  const rule={repairBuildings:true,wear:0 as const,reserve:100,targets:{}};
  const price=orderPlan(ix,t,rule).cost;
  expect(price).toBeGreaterThan(0);
  expect(runNow(ix,setOrders(ix,t,{...rule,weekLimit:price-1})).gold).toBe(t.gold);
  const paid=runNow(ix,setOrders(ix,t,{...rule,weekLimit:price}));
  expect(paid.gold).toBe(t.gold-price);
  expect(paid.materials).toEqual(t.materials);
  expect(paid.construction.some(c=>c.building==="market"&&c.repair)).toBe(true);
  const saved=importSave(ix,exportSave(paid,new Date(0)));
  expect(saved.delegationLog?.[0]?.buildings).toEqual(["market"]);
  expect(orderPlan(ix,saved,rule).weekUsed).toBe(price);
  expect(runNow(ix,saved).gold).toBe(paid.gold);
});
