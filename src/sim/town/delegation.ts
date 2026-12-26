import {incoming,productionPlan,validProduction,type Production} from "./production";
import {startJob} from "./workshops";
import type {Index} from "../library";
import {TownError,type TownState} from "./state";
import {book,edit} from "./internal";
import {buyPrice,owedTotal,retainerBill,shopStock,standing} from "./read";
import {repairPlan,serviceRepairs} from "./forge";

export type Orders={
  production?:Production;
  wear:0|1|6|12;
  targets:Record<string,number>;
  reserve:number;
  limit?:number;
  paused?:boolean;
  skipDay?:number;
};

// Keep the old opt-in and uncapped spending until the player changes it.
export function ordersFor(t:TownState):Orders|undefined {
  if(t.delegation)return t.delegation;
  if(t.repairReserve!==undefined)return {wear:6,reserve:t.repairReserve,targets:{}};
}

export const supplies=(ix:Index)=>ix.lib.items.filter(i=>i.slot==="consumable"&&i.value>0);
const whole=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function validOrders(ix:Index,o:Orders){
  return [0,1,6,12].includes(o.wear)&&whole(o.reserve)&&
    (o.limit===undefined||whole(o.limit))&&
    validProduction(ix,o.production??{})&&!!o.targets&&Object.entries(o.targets).every(([id,n])=>
      whole(n)&&n<=99&&supplies(ix).some(i=>i.id===id));
}

export function setOrders(ix:Index,t:TownState,o?:Orders):TownState {
  if(t.closed||t.camp)throw new TownError("Requires an active guild.");
  if(o&&!validOrders(ix,o))throw new TownError("Check the stock targets and gold limits.");
  const next={...t};
  delete next.repairReserve;
  if(o)next.delegation=structuredClone(o);
  else delete next.delegation;
  return next;
}

// The preview and the morning shift use exactly the same availability and prices.
export function orderPlan(ix:Index,t:TownState,o:Orders){
  const payroll=retainerBill(ix,t)*Math.max(1,t.reserveDays??0)+owedTotal(t);
  const reserve=Math.max(payroll,o.reserve);
  const spent=t.delegationLog?.find(l=>l.day===t.day);
  const used=spent?spent.crafting+spent.bought+(spent.workshopGold??0):0;
  const cash=Math.max(0,t.gold-reserve);
  const allowance=o.limit===undefined?Infinity:Math.max(0,o.limit-used);
  const stopped=t.closed||t.camp||o.paused||o.skipDay===t.day||!validOrders(ix,o);
  const budget=stopped?0:Math.min(cash,allowance);
  let left=budget;
  const jobs=o.wear?repairPlan(ix,t,"all").pieces.filter(p=>p.wear>=o.wear):[];
  const smith=standing(t,"blacksmith");
  const repairs=jobs.filter(p=>{
    if(!smith||p.price>left)return false;
    left-=p.price;
    return true;
  });
  const production=productionPlan(ix,t,o.production??{},left,stopped?"Orders stopped":undefined);
  const batches=production.filter(p=>!p.reason);
  const workshopGold=batches.reduce((sum,p)=>sum+p.price,0);
  left-=workshopGold;
  const stock=shopStock(ix,t);
  const lines=supplies(ix).map(item=>{
    const target=o.targets[item.id]??0;
    const have=t.stash.filter(id=>id===item.id).length;
    const price=buyPrice(item);
    const available=stock.includes(item.id);
    const queued=incoming(ix,t,item.id)+batches.reduce((n,p)=>n+(p.r.makes===item.id?p.r.count??1:0),0);
    const need=Math.max(0,target-have-queued);
    const count=available&&!stopped?Math.min(need,Math.floor(left/price)):0;
    left-=count*price;
    return {item,have,queued,target,price,available,need,count};
  });
  const crafting=repairs.reduce((sum,p)=>sum+p.price,0);
  const cost=budget-left;
  const limited=(smith&&jobs.length>repairs.length)||lines.some(l=>l.available&&l.count<l.need);
  return {production,batches,workshopGold,payroll,reserve,used,budget,jobs,repairs,smith,lines,crafting,cost,
    reason:limited&&!stopped?(cash<allowance?"Gold reserve":"Daily limit"):undefined};
}

// Run after wages and arrivals. One ledger row per day keeps same-day manual
// runs and settings changes inside the same allowance.
export function maintain(ix:Index,t:TownState){
  const o=ordersFor(t);
  if(!o||t.camp||t.closed||o.paused||o.skipDay===t.day||!validOrders(ix,o))return;
  const plan=orderPlan(ix,t,o);
  if(!plan.cost&&!plan.batches.length)return;
  const log=t.delegationLog??=[];
  let row=log.find(l=>l.day===t.day);
  if(!row){
    row={day:t.day,repairs:0,crafting:0,bought:0,items:{}};
    log.unshift(row);
    log.length=Math.min(7,log.length);
  }
  serviceRepairs(t,plan.repairs);
  row.repairs+=plan.repairs.length;
  row.crafting+=plan.crafting;
  for(const {r,price} of plan.batches){
    startJob(t,r,true);
    (row.recipes??=[]).push(r.id);
    row.workshopGold=(row.workshopGold??0)+price;
  }
  for(const {item,count,price} of plan.lines){
    if(!count)continue;
    book(t,"bought",-count*price);
    row.bought+=count*price;
    row.items[item.id]=(row.items[item.id]??0)+count;
    for(let i=0;i<count;i++)t.stash.push(item.id);
  }
}

export function runNow(ix:Index,t:TownState){
  const next=edit(t);
  maintain(ix,next);
  return next;
}
