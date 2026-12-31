import type {Index} from "../library";
import {owedTotal,retainerBill,fullRetainers} from "./read";
import {LEDGER_DAYS,type LedgerKind,type LedgerLine,type TownState} from "./state";

/** Cash actually booked. Sale estimates and unpaid promises are not receipts. */
export function cashFlow(lines:readonly LedgerLine[]){
  const totals=new Map<LedgerKind,number>();
  let net=0;
  for(const {kind,amount} of lines){
    totals.set(kind,(totals.get(kind)??0)+amount);
    net+=amount;
  }
  const sum=(...keys:LedgerKind[])=>keys.reduce((s,k)=>s+(totals.get(k)??0),0);
  const trips=sum("haul","gifts","shares","passage","advances","roadCosts","roadFees");
  const running=sum("wages","gearRepairs","repairs","operations");
  return {totals,net,trips,running,other:net-trips-running};
}

export function accounts(ix:Index,t:TownState,days:7|typeof LEDGER_DAYS){
  const first=Math.max(1,t.day-days+1);
  const flow=cashFlow(t.ledger.filter(l=>l.day>=first&&l.day<=t.day));
  const owed=owedTotal(t), bill=retainerBill(ix,t);
  const full=fullRetainers(ix,t);
  const free=Math.max(0,t.gold-owed);
  return {...flow,first,owed,bill,full,short:Math.max(0,owed+bill-t.gold),
    nights:full?Math.floor(free/full):undefined,weekGap:Math.max(0,owed+7*full-t.gold)};
}
