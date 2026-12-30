import {settleVenture} from "./ventures";
import {marketMorning} from "./demand";
import {workDay} from "./localWork";
import type {Index} from "../library";
import type {TownState} from "./state";
import {edit} from "./internal";
import {awaySet,owedTotal,retainerBill} from "./read";
import {payDay} from "./pay";
import {operations,upkeep} from "./services";
import {workshopDay} from "./workshops";
import {maintain,validOrders,type Orders} from "./delegation";

/** Project seven nights on a private copy. Use public return dates only.
 * Tonight's pay precedes the day change, work, returns and morning orders. */
export function spendingForecast(ix:Index,town:TownState,orders?:Orders){
  const t=edit(town);
  delete t.repairReserve;
  t.delegation=orders&&validOrders(ix,orders)?orders:undefined;
  const rows=[];
  for(let n=0;n<7;n++){
    const day=t.day;
    const start=t.gold;
    workDay(t);
    const income=t.gold-start;
    const receipt=settleVenture(t,true);
    const wages=retainerBill(ix,t);
    const owed=owedTotal(t);
    payDay(ix,t);
    const paid=start+income+receipt-t.gold;
    const arrears=owed-owedTotal(t);
    const short=owed+wages-paid;
    const due=day%7===0?7*upkeep(t):0;
    operations(ix,t);
    const fees=start+income+receipt-paid-t.gold;
    marketMorning(t);
    t.day++;
    workshopDay(ix,t,awaySet(t));
    // Overdue parties have no reliable return date.
    t.outings=t.outings.filter(o=>o.expected!==t.day);
    if(t.personal)t.personal.away=t.personal.away.filter(a=>a.back>t.day);
    const pressure=t.dungeon.pressure;
    if(pressure?.pending&&pressure.pending.due<=town.dungeon.days+n)delete pressure.pending;
    const plan=maintain(ix,t);
    const repairs=plan?.crafting??0;
    const workshops=plan?.workshopGold??0;
    const supplies=(plan?.cost??0)-repairs-workshops;
    const reason=orders?.paused?"Paused":orders?.skipDay===t.day?"Skipped":plan?.hold??plan?.reason;
    rows.push({day,start,income,receipt,wages,arrears,short,due,fees,repairs,workshops,supplies,reason,balance:t.gold});
  }
  return rows;
}
