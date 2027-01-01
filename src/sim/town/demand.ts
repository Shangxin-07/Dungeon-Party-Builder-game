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
type PriceDay=Movement&{freight?:number;carry:number;pressure:number;today:Movement};
export type Demand=Partial<Record<Sector,PriceDay>>;

function quote(t:TownState,key:Sector):PriceDay{
  const market=t.demand??={};
  return market[key]??={...empty(),carry:0,pressure:0,today:empty()};
}

function record(t:TownState,key:Sector,kind:keyof Movement,count:number){
  if(t.afterStone?.finish&&count)quote(t,key).today[kind]+=count;
}

const clamp=(units:number)=>Math.max(-2,Math.min(5,units));

// Record the actual movement at the cap, separate from ordinary sales.
export function freightPressure(t:TownState,key:Sector,units:number){
  const row=quote(t,key);
  const change=clamp(row.pressure+units)-row.pressure;
  row.pressure+=change;
  row.freight=change;
  return change;
}

export function retail(t:TownState,item:ItemDef,count=1){
  const key=sector(item);
  if(key)record(t,key,count>0?"bought":"sold",Math.abs(count));
}

export function jobDemand(t:TownState,key:Sector,units=2){
  record(t,key,"work",units);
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
    const pressure=clamp(carry+bought+work-sold);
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
      (r.freight===undefined||Number.isInteger(r.freight)&&Math.abs(r.freight)<=4&&
        r.pressure===clamp(r.carry+r.bought+r.work-r.sold)+r.freight)&&
      Number.isInteger(r.carry)&&r.carry>=-1&&r.carry<=4&&Number.isInteger(r.pressure)&&r.pressure>=-2&&r.pressure<=5);
}
