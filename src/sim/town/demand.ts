import type {ItemDef} from "../../content/types";
import type {TownState} from "./state";

export const sectors=["Supplies","Arms","Armour","Charms"] as const;
export type Sector=typeof sectors[number];
export function sector(item:ItemDef):Sector|undefined{
  switch(item.slot){
    case "consumable":return "Supplies";
    case "weapon":return "Arms";
    case "armor":case "offhand":return "Armour";
    case "accessory":return "Charms";
  }
}

const empty=()=>({bought:0,sold:0,work:0});
type Movement=ReturnType<typeof empty>;
type PriceDay=Movement&{carry:number;pressure:number;today:Movement};
export type Demand=Partial<Record<Sector,PriceDay>>;

function record(t:TownState,key:Sector,kind:keyof Movement,count:number){
  if(!t.afterStone?.finish||!count)return;
  const market=t.demand??={};
  const row=market[key]??={...empty(),carry:0,pressure:0,today:empty()};
  row.today[kind]+=count;
}

export function retail(t:TownState,item:ItemDef,count=1){
  const key=sector(item);
  if(key)record(t,key,count>0?"bought":"sold",Math.abs(count));
}

export function jobDemand(t:TownState,key:Sector){
  record(t,key,"work",2);
}

// Reprice once, between the day's work and the next morning's orders.
// Ordinary deliveries or outside buyers clear one unit of imbalance.
export function marketMorning(t:TownState){
  if(!t.demand)return;
  for(const key of sectors){
    const row=t.demand[key];
    if(!row)continue;
    const carry=row.pressure-Math.sign(row.pressure);
    const {bought,sold,work}=row.today;
    const pressure=Math.max(-2,Math.min(5,carry+bought+work-sold));
    t.demand[key]={carry,bought,sold,work,pressure,today:empty()};
  }
}

export function priceChange(t:TownState|undefined,item:ItemDef){
  const key=sector(item);
  return key&&t?.afterStone?.finish?(t.demand?.[key]?.pressure??0)*5:0;
}

export function validDemand(rows:Demand|undefined){
  const valid=(m:Movement)=>m&&[m.bought,m.sold,m.work].every(n=>Number.isSafeInteger(n)&&n>=0);
  return rows===undefined||!!rows&&!Array.isArray(rows)&&typeof rows==="object"&&
    Object.entries(rows).every(([key,r])=>sectors.some(s=>s===key)&&valid(r)&&valid(r.today)&&
      Number.isInteger(r.carry)&&r.carry>=-1&&r.carry<=4&&Number.isInteger(r.pressure)&&r.pressure>=-2&&r.pressure<=5);
}
