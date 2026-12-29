import {conditions} from "./weather";
import {townReserve} from "./reserves";
import {linkProjects,links,message,type Link} from "./stationLinks";
import {facilities,projects,type Facility} from "./stationServices";
import type { MaterialCost } from "../../content/types";
import type { Index } from "../library";
import { cagePlan, dispatchCage } from "./cage";
import { footholdRules, footholdStatus } from "./foothold";
import { addMaterials, book, edit, news, useMaterials } from "./internal";
import { materialWords } from "./read";
import { TownError, type TownState } from "./state";

export const freightGoods = ["planks", "iron-bands", "deep-silver", "glowcap"] as const;
export type FreightRoute = "hand" | "cage";
export type Direction = "down" | "up";
export type Shipment = {
  direction: Direction;
  route: FreightRoute;
  cargo: MaterialCost;
  daysLeft: number;
  lift?: { day:number; risk:number };
};

interface Store {
  name: string;
  capacity: number;
  days: number;
  gold: number;
  materials: MaterialCost;
}

export const stores: readonly Store[] = [
  {name:"Supply cache", capacity:8, days:0, gold:0, materials:{}},
  {name:"Dry store", capacity:24, days:4, gold:1500, materials:{planks:5,"iron-bands":2}},
  {name:"Vaulted store", capacity:48, days:7, gold:3200, materials:{planks:12,"iron-bands":5,"deep-silver":2}},
];

const units = (cargo:MaterialCost) => Object.values(cargo).reduce((sum,n)=>sum+n,0);

export type ProjectId=Facility|Link;
export const constructionProject=(id:ProjectId)=>id==="signal"||id==="lowerCage"?linkProjects[id]:projects[id];
export const projectIds=():ProjectId[]=>[...facilities,...links];
export function completed(t:TownState,id:ProjectId){
  return id==="signal"||id==="lowerCage"?!!t.foothold?.[id]:!!t.foothold?.facilities?.[id];
}

export function storeStatus(ix:Index,t:TownState,facility?:ProjectId) {
  const station=t.foothold;
  const level=station?.storeLevel??0;
  const store=stores[level]!;
  const next=facility ? constructionProject(facility) : stores[level+1];
  const stock=station?.stock??{};
  const used=units(stock);
  const shipment=station?.shipment;
  const incoming=shipment?.direction==="down"?units(shipment.cargo):0;
  const free=store.capacity-used-incoming;
  const state=footholdStatus(ix,t);
  const paused=!station?"Open the foothold first.":station.paused?"Reopen the foothold.":
    !state.active?state.blocked:undefined;
  const missing:Record<string,number>={};
  for(const [id,n] of Object.entries(next?.materials??{})){
    const need=n-(stock[id]??0);
    if(need>0)missing[id]=need;
  }
  const buildBlock=paused??(!next?"Storage fully upgraded.":station?.construction?"Already building.":
    facility && !level?"Build the dry store first.":
    facility && completed(t,facility)?"Already built.":
    facility==="lowerCage"&&!station?.signal?"Build the signal line first.":
    facility==="lowerCage"&&(t.buildings["mine-cage"]??0)<5?"Extend the surface cage to floor 5 first.":
    units(missing)?"Needed below · "+materialWords(ix,missing):
    t.gold<next.gold?"Short of "+(next.gold-t.gold)+" gold.":undefined);
  return {store,next,stock,used,incoming,free,paused,missing,buildBlock};
}

export function buildStore(ix:Index,town:TownState,facility?:ProjectId) {
  if(facility!==undefined&&!projectIds().includes(facility))throw new TownError("Unknown construction project.");
  const {next,buildBlock}=storeStatus(ix,town,facility);
  if(buildBlock||!next)throw new TownError(buildBlock??"Storage fully upgraded.");
  const t=edit(town);
  const station=t.foothold!;
  book(t,"built",-next.gold);
  for(const [id,n] of Object.entries(next.materials))station.stock![id]! -= n;
  delete station.projectReserve;
  station.construction={daysLeft:next.days,facility};
  news(t,next.name+" started on floor 5. The builders need "+next.days+" working days.");
  return t;
}

export function freightQuote(ix:Index,t:TownState,direction:Direction,route:FreightRoute,cargo:MaterialCost) {
  const {stock,free,paused}=storeStatus(ix,t);
  const ride=cagePlan(t,footholdRules.floor);
  const cage=route==="cage";
  const limit=cage?6+ride.depth*2:4;
  const weather=conditions(t.day);
  const days=cage?(ride.depth>=5?1:2):weather.handDays;
  const note=cage?ride.cageNote:weather.handNote;
  const gold=cage?ride.cost:0;
  const count=units(cargo);
  const invalid=Object.entries(cargo).some(([id,n])=>!freightGoods.some(g=>g===id)||!Number.isSafeInteger(n)||n<0);
  const blocked=paused??(t.foothold?.shipment?"A load is already on the way.":
    !["down","up"].includes(direction)||!["hand","cage"].includes(route)||invalid?"Invalid shipment.":
    cage&&ride.blocked?ride.blocked:!count?"Choose supplies.":count>limit?"Load limit · "+limit+" units.":
    direction==="down"&&count>free?"Only "+free+" spaces free below.":
    Object.entries(cargo).some(([id,n])=>n>((direction==="down"?t.materials:stock)[id]??0))?
      "Not enough supplies at the departure point.":undefined);
  return {limit,days,gold,count,blocked,note};
}

export function sendFreight(ix:Index,town:TownState,direction:Direction,route:FreightRoute,cargo:MaterialCost) {
  const q=freightQuote(ix,town,direction,route,cargo);
  if(q.blocked)throw new TownError(q.blocked);
  if(town.foothold?.delivery)throw new TownError("Cancel scheduled loads first.");
  const t=edit(town);
  dispatchLoad(ix,t,direction,route,cargo,q);
  return t;
}

function dispatchLoad(ix:Index,t:TownState,direction:Direction,route:FreightRoute,cargo:MaterialCost,{days,note}:ReturnType<typeof freightQuote>){
  const station=t.foothold!;
  const load=Object.fromEntries(Object.entries(cargo).filter(([,n])=>n>0));
  station.route=route;
  const ride=route==="cage"?dispatchCage(t,footholdRules.floor):undefined;
  if(direction==="down")useMaterials(t,load);
  else for(const [id,n] of Object.entries(load))station.stock![id]! -= n;
  station.shipment={direction,route,cargo:load,daysLeft:days,
    lift:ride?{day:t.day,risk:ride.emergency?3:ride.mode==="fortified"?0:1}:undefined};
  news(t,materialWords(ix,load)+" sent "+(direction==="down"?"to floor 5":"to town")+". "+(note?note+". ":"")+"Due day "+(t.day+days)+" if the route stays open.");
}

export function setLamps(town:TownState,on:boolean) {
  if(!town.foothold||town.closed)throw new TownError("Requires a chartered foothold.");
  const t=edit(town);
  t.foothold!.lamps=on;
  return t;
}

// A booked ride has already paid for the lift. Only the station can hold up delivery.
export function freightDay(ix:Index,t:TownState) {
  const station=t.foothold;
  if(station?.delivery&&!station.shipment)station.delivery.waitingSince??=t.day-1;
  if(!station||(!station.delivery&&!station.shipment&&!station.construction)||!footholdStatus(ix,t).active)return;
  if(station.construction&&--station.construction.daysLeft<=0){
    const {facility}=station.construction;
    delete station.construction;
    if(facility==="signal"||facility==="lowerCage"){
      if(facility==="signal")station.signal=true;
      else station.lowerCage={enabled:false,trips:0};
      const text=linkProjects[facility].name+" complete on floor 5. "+(facility==="signal"?"Town bell answering.":"Enable it in Pit → Foothold.");
      message(t,text);
      news(t,text,"good");
    }else if(facility){
      (station.facilities??={})[facility]={enabled:false,uses:0};
      news(t,projects[facility].name+" finished on floor 5. Enable it in Pit → Foothold to serve returning crews.","good");
    }else{
      station.storeLevel=(station.storeLevel??0)+1;
      const store=stores[station.storeLevel]!;
      news(t,store.name+" finished on floor 5 · space for "+store.capacity+" supplies.","good");
    }
  }
  const job=station.shipment;
  if(!job){continueDelivery(ix,t);return;}
  if(--job.daysLeft>0)return;
  if(job.direction==="up")addMaterials(t,job.cargo);
  else {
    const stock=station.stock??={};
    for(const [id,n] of Object.entries(job.cargo))stock[id]=(stock[id]??0)+n;
  }
  delete station.shipment;
  if(station.delivery)station.delivery.waitingSince=t.day;
  continueDelivery(ix,t);
  message(t,(job.direction==="up"?"Town":"Floor 5")+" received "+materialWords(ix,job.cargo)+".");
  news(t,(job.direction==="up"?"Town":"Floor 5")+" received "+materialWords(ix,job.cargo)+".","good");
}


export function nextLoad(ix:Index,t:TownState,route:FreightRoute,remaining:MaterialCost){
  const {free}=storeStatus(ix,t);
  const {limit}=freightQuote(ix,t,"down",route,{});
  let left=Math.min(limit,free);
  const cargo:Record<string,number>={};
  const reserve=townReserve(ix,t);
  for(const id of freightGoods){
    const n=Math.min(left,remaining[id]??0,(t.materials[id]??0)-(reserve[id]??0));
    if(n>0){cargo[id]=n;left-=n}
  }
  return cargo;
}

export function deliveryWait(ix:Index,t:TownState){
  const order=t.foothold?.delivery;
  if(!order||t.foothold?.shipment)return;
  const load=nextLoad(ix,t,order.route,order.remaining);
  const q=freightQuote(ix,t,"down",order.route,load);
  const target=Math.min(q.limit,units(order.remaining));
  if(q.count>=target)return q.blocked;
  if(storeStatus(ix,t).free<target)return "Need "+target+" free spaces below for the next load.";
  const held=townReserve(ix,t);
  const reasons=freightGoods.flatMap(id=>{
    const missing=(order.remaining[id]??0)-(load[id]??0);
    if(missing<=0)return [];
    const reserved=Math.min(held[id]??0,t.materials[id]??0);
    return [ix.item(id).name+" · "+(reserved?reserved+" protected in town":"none spare")];
  });
  return "Waiting for a full load ("+q.count+"/"+target+"). "+reasons.join(" · ");
}

function continueDelivery(ix:Index,t:TownState){
  const order=t.foothold?.delivery;
  if(!order||t.foothold?.shipment)return;
  const load=nextLoad(ix,t,order.route,order.remaining);
  const q=freightQuote(ix,t,"down",order.route,load);
  // Wait for a full batch to avoid paying a separate fare for every new plank.
  if(q.blocked||q.count<Math.min(q.limit,units(order.remaining)))return;
  dispatchLoad(ix,t,"down",order.route,load,q);
  for(const [id,n] of Object.entries(load))order.remaining[id]!-=n;
  if(!units(order.remaining))delete t.foothold!.delivery;
}

export function scheduleParts(ix:Index,town:TownState,route:FreightRoute,project?:ProjectId){
  const {missing,next,free,paused}=storeStatus(ix,town,project);
  if(!next||paused||town.foothold?.delivery||town.foothold?.shipment||town.foothold?.construction||
     !units(missing)||units(missing)>free||!["hand","cage"].includes(route))throw new TownError("Cannot schedule this delivery.");
  const t=edit(town);
  t.foothold!.delivery={route,remaining:missing,waitingSince:t.day};
  t.foothold!.projectReserve={...next.materials};
  continueDelivery(ix,t);
  return t;
}
