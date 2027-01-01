import type {Index} from "../library";
import type {TownState} from "./state";
import {chapterDays} from "./afterStone";
import {supplies} from "./folk";
import {upkeep as dailyUpkeep} from "./services";
import {owedTotal,fullRetainers} from "./read";

export function chapterBudget(ix:Index,t:TownState,cost:number,nights=chapterDays){
  const rate=fullRetainers(ix,t),owed=owedTotal(t);
  const wages=rate*nights;
  const weekly=7*dailyUpkeep(t);
  let balance=t.gold-cost-owed,low=balance,upkeep=0,taxes=0;
  for(let day=t.day;day<t.day+nights;day++){
    const bill=day%7===0?weekly:0;
    upkeep+=bill;
    balance-=rate+bill;
    low=Math.min(low,balance);
    const income=t.folk.count*supplies(ix,{...t,day}).tax;
    taxes+=income;
    balance+=income;
  }
  return {nights,owed,wages,upkeep,taxes,balance,gap:Math.max(0,-low)};
}
