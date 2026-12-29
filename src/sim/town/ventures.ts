import {createRng} from "../rng";
import {book,edit,news} from "./internal";
import {TownError,type TownState} from "./state";

export const offers={
  school:{name:"School book contract",task:"Supply bound primers for the valley schools.",cost:60,nights:3,risk:0,receipt:81,floor:81},
  ferry:{name:"River ferry partnership",task:"Refit a ferry. Flooding could close the crossing.",cost:180,nights:7,risk:25,receipt:270,floor:120},
  glass:{name:"Deep glass investment",task:"Back a new glassworks. A cracked kiln leaves only salvage.",cost:400,nights:14,risk:40,receipt:740,floor:180},
  salvage:{name:"Recovery contract",task:"Inventory the damaged stock for the insurers.",cost:0,nights:1,risk:0,receipt:60,floor:60}
};
export type Deal=keyof typeof offers;
type Position={id:Deal;day:number;seed:number};
export type Ventures={active?:Position;last?:{id:Deal;day:number;failed:boolean}};

export function validVentures(t:TownState){
  const v=t.ventures;
  if(v===undefined)return true;
  if(!v||!t.afterStone?.finish||typeof v!=="object"||Array.isArray(v))return false;
  const {active:a,last:l}=v;
  const valid=(p:{id:Deal;day:number})=>typeof p.id==="string"&&Object.hasOwn(offers,p.id)&&
    Number.isSafeInteger(p.day)&&p.day>=1&&p.day<=t.day;
  return (!!a||!!l)&&(l===undefined||!!l&&valid(l)&&typeof l.failed==="boolean"&&(!l.failed||offers[l.id].risk>0))&&
    (a===undefined||!!a&&valid(a)&&Number.isSafeInteger(a.seed)&&a.day+offers[a.id].nights>t.day&&
      (a.id!=="salvage"||!!l?.failed));
}

export function fund(town:TownState,id:Deal){
  if(!town.afterStone?.finish||town.closed||town.ventures?.active||!Object.hasOwn(offers,id)||
      (id==="salvage"&&!town.ventures?.last?.failed))throw new TownError("This contract is unavailable.");
  if(town.gold<offers[id].cost)throw new TownError("Not enough gold.");
  const t=edit(town);
  book(t,"stakes",-offers[id].cost);
  (t.ventures??={}).active={id,day:t.day,seed:t.seed};
  return t;
}

// Settle before pay on the final night. Keep the forecast independent of the roll.
export function settleVenture(t:TownState,forecast=false){
  const v=t.ventures;
  const a=v?.active;
  if(!v||!a)return 0;
  const o=offers[a.id];
  if(t.day+1<a.day+o.nights)return 0;
  const failed=o.risk>0&&(forecast||createRng(a.seed^a.day).chance(o.risk/100));
  const cash=failed?o.floor:o.receipt;
  book(t,"receipts",cash);
  delete v.active;
  if(!forecast){
    v.last={day:t.day,id:a.id,failed};
    news(t,o.name+" · "+cash+" gold returned. "+(failed?"Loss of "+(o.cost-cash)+" gold. Recovery contract available in Accounts.":"Profit of "+(cash-o.cost)+" gold."));
  }
  return cash;
}
