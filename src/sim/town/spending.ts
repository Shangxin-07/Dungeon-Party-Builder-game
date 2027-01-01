import {supplies as townSupplies} from "./folk";
import {book} from "./internal";
import {eveningPay} from "./days";
import {tradeMorning} from "./trade";
import {marketMorning} from "./demand";
import {roadMorning} from "./overland";
import type {Index} from "../library";
import type {TownState} from "./state";
import {edit} from "./internal";
import {awaySet} from "./read";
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
    const {income,charter,receipt,wages,arrears,short}=eveningPay(ix,t,true);
    const afterPay=t.gold;
    const due=day%7===0?7*upkeep(t):0;
    operations(ix,t);
    const fees=afterPay-t.gold;
    // Same order as live play. Count present taxpayers only. No roll for
    // arrivals, and never let tonight's tax cover an earlier missed wage.
    const taxes=t.camp?0:t.folk.count*townSupplies(ix,t).tax;
    if(taxes)book(t,"taxes",taxes);
    marketMorning(t);
    t.day++;
    tradeMorning(ix,t);
    workshopDay(ix,t,awaySet(t));
    // Overdue parties have no reliable return date.
    t.outings=t.outings.filter(o=>o.expected!==t.day);
    if(t.personal)t.personal.away=t.personal.away.filter(a=>a.back>t.day);
    // Like live play, scheduled road crews collect fees after the night's
    // payroll and before automatic spending. They work again next evening.
    const beforeRoad=t.gold;
    roadMorning(ix,t);
    const road=t.gold-beforeRoad;
    const pressure=t.dungeon.pressure;
    if(pressure?.pending&&pressure.pending.due<=town.dungeon.days+n)delete pressure.pending;
    const plan=maintain(ix,t);
    const repairs=plan?.crafting??0;
    const workshops=plan?.workshopGold??0;
    const supplies=(plan?.cost??0)-repairs-workshops;
    const reason=orders?.paused?"Paused":orders?.skipDay===t.day?"Skipped":plan?.hold??plan?.reason;
    rows.push({day,start,taxes,income,charter,receipt,road,wages,arrears,short,due,fees,repairs,workshops,supplies,reason,balance:t.gold});
  }
  return rows;
}
