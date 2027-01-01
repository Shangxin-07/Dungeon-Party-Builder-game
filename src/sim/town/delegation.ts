import {purchase} from "./market";
import {incoming,productionPlan,validProduction,type Production} from "./production";
import {upkeep} from "./services";
import {assignCover,coverPlan,coverWords} from "./benchCover";
import {startJob,releaseQueueCover} from "./workshops";
import type {Index} from "../library";
import {TownError,type TownState} from "./state";
import {startRepairs} from "./buildings";
import {book,edit} from "./internal";
import {buyPrice,owedTotal,payReserve,repairCost,shopStock,standing} from "./read";
import {repairPlan,serviceRepairs} from "./forge";

export type Orders={
  repairBuildings?:boolean;
  coverQueues?:boolean;
  production?:Production;
  wear:0|1|6|12;
  targets:Record<string,number>;
  reserve:number;
  limit?:number;
  weekLimit?:number;
  protectWeek?:boolean;
  holdSiege?:boolean;
  holdDebt?:boolean;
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
  return (o.repairBuildings===undefined||typeof o.repairBuildings==="boolean")&&
    (o.coverQueues===undefined||typeof o.coverQueues==="boolean") && [0,1,6,12].includes(o.wear)&&whole(o.reserve)&&
    (o.limit===undefined||whole(o.limit))&&
    (o.weekLimit===undefined||whole(o.weekLimit))&&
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

export function orderHold(t:TownState,o:Orders){
  const reasons=[];
  if(o.holdDebt&&owedTotal(t))reasons.push("Unpaid shares");
  if(o.holdSiege&&t.dungeon.pressure?.pending?.siege)reasons.push("Siege pending");
  return reasons.length?reasons.join(" · "):undefined;
}

export function orderBudget(ix:Index,t:TownState,o:Orders){
  const payroll=payReserve(ix,t,Math.max(1,t.reserveDays??0));
  const weekReserve=payReserve(ix,t,7,true)+7*upkeep(t);
  const reserve=Math.max(payroll,o.reserve,o.protectWeek?weekReserve:0);
  // Seven active days of gross receipts cover every charge inside the window.
  let used=0,weekUsed=0;
  let nextExpiry:number|undefined;
  for(const row of t.delegationLog??[]){
    if(row.day<t.day-6||row.day>t.day)continue;
    const amount=row.crafting+row.bought+(row.workshopGold??0);
    weekUsed+=amount;
    if(amount)nextExpiry=Math.min(nextExpiry??Infinity,row.day+7);
    if(row.day===t.day)used+=amount;
  }
  const cash=Math.max(0,t.gold-reserve);
  const daily=Math.max(0,(o.limit??Infinity)-used);
  const weekly=Math.max(0,(o.weekLimit??Infinity)-weekUsed);
  const available=Math.min(cash,daily,weekly);
  const constraint=available===weekly?"Seven-day limit":available===daily?"Daily limit":"Gold reserve";
  return {payroll,weekReserve,reserve,used,weekUsed,nextExpiry,available,constraint};
}

// A one-off approval bypasses only the event holds. All financial limits still apply.
export function orderPlan(ix:Index,t:TownState,o:Orders,once=false){
  const funds=orderBudget(ix,t,o);
  const hold=once?undefined:orderHold(t,o);
  const stopped=t.closed||t.camp||o.paused||o.skipDay===t.day||!validOrders(ix,o)||!!hold;
  const budget=stopped?0:funds.available;
  let left=budget;
  const jobs=o.wear?repairPlan(ix,t,"all").pieces.filter(p=>p.wear>=o.wear):[];
  const smith=standing(t,"blacksmith");
  const repairs=jobs.filter(p=>{
    if(!smith||p.price>left)return false;
    left-=p.price;
    return true;
  });
  // Use gold only. Never consume the player's materials or restart a job.
  const damage=o.repairBuildings?t.damaged.filter(id=>!t.construction.some(c=>c.repair&&c.building===id)):[];
  const buildings=damage.flatMap(id=>{
    const price=repairCost(ix,t,id);
    if(price>left)return [];
    left-=price;
    return [{id,price}];
  });
  const production=productionPlan(ix,t,o.production??{},left,stopped?hold??"Orders stopped":undefined);
  const batches=production.filter(p=>!p.reason);
  const workshopGold=batches.reduce((sum,p)=>sum+p.price,0);
  left-=workshopGold;
  const stock=shopStock(ix,t);
  const lines=supplies(ix).map(item=>{
    const target=o.targets[item.id]??0;
    const have=t.stash.filter(id=>id===item.id).length;
    const price=buyPrice(item,t);
    const available=stock.includes(item.id);
    const queued=incoming(ix,t,item.id)+batches.reduce((n,p)=>n+(p.r.makes===item.id?p.r.count??1:0),0);
    const need=Math.max(0,target-have-queued);
    const count=available&&!stopped?Math.min(need,Math.floor(left/price)):0;
    left-=count*price;
    return {item,have,queued,target,price,available,need,count};
  });
  const crafting=[...repairs,...buildings].reduce((sum,p)=>sum+p.price,0);
  const cost=budget-left;
  const limited=damage.length>buildings.length||production.some(p=>p.reason==="Outside the remaining budget")||(smith&&jobs.length>repairs.length)||lines.some(l=>l.available&&l.count<l.need);
  const cover=o.coverQueues&&!stopped?coverPlan(ix,t):[];
  return {buildings,cover,production,batches,workshopGold,...funds,hold,budget,jobs,repairs,smith,lines,crafting,cost,
    reason:limited&&!stopped?funds.constraint:undefined};
}

// Run after wages and arrivals. One ledger row per day keeps same-day manual
// runs and settings changes inside the same allowance.
export function maintain(ix:Index,t:TownState,once=false){
  releaseQueueCover(ix,t);
  const o=ordersFor(t);
  if(!o||t.camp||t.closed||o.paused||o.skipDay===t.day||!validOrders(ix,o))return;
  const plan=orderPlan(ix,t,o,once);
  if(!plan.cost&&!plan.batches.length&&!plan.cover.length)return plan;
  const log=t.delegationLog??=[];
  let row=log.find(l=>l.day===t.day);
  if(!row){
    row={day:t.day,repairs:0,crafting:0,bought:0,items:{}};
    log.unshift(row);
    log.length=Math.min(7,log.length);
  }
  if(plan.cover.length){
    assignCover(ix,t,plan.cover);
    (row.cover??=[]).push(...plan.cover.map(c=>coverWords(ix,c)));
  }
  serviceRepairs(t,plan.repairs);
  for(const {id,price} of plan.buildings){
    book(t,"repairs",-price);
    startRepairs(t,id);
    (row.buildings??=[]).push(id);
  }
  row.repairs+=plan.repairs.length;
  row.crafting+=plan.crafting;
  for(const {r,price} of plan.batches){
    startJob(t,r,true);
    (row.recipes??=[]).push(r.id);
    row.workshopGold=(row.workshopGold??0)+price;
  }
  for(const {item,count} of plan.lines){
    if(!count)continue;
    row.bought+=purchase(t,item,count);
    row.items[item.id]=(row.items[item.id]??0)+count;
    for(let i=0;i<count;i++)t.stash.push(item.id);
  }
  return plan;
}

export function runNow(ix:Index,t:TownState,once=false){
  const next=edit(t);
  maintain(ix,next,once);
  return next;
}
