import {conditions} from "./weather";
import type {Index} from "../library";
import {stationRoute,availableSupply} from "./stationDuties";
import {floorHeld} from "./digging";
import {message} from "./stationLinks";
import { book, edit, news } from "./internal";
import { TownError, type TownState } from "./state";

export const modes = ["sealed","operational","emergency","fortified"] as const;
export type Mode = typeof modes[number];
export type Cage = {mode:Mode; trips:number; fortified?:boolean};
export const serviceInterval=10;
export const fortifyPrice=450;
export const servicePrice=(t:TownState)=>[0,40,90,130,160,200][t.buildings["mine-cage"]??0]??0;
export const fare=(landing:number,emergency=false)=>Math.ceil(([0,5,12,20,25,32][landing]??0)*(emergency?1.5:1));

export function cagePlan(t:TownState,floor=t.orders.targetFloor,walk=false){
  const depth=t.buildings["mine-cage"]??0;
  const mode=t.cage?.mode??"operational";
  const trips=t.cage?.trips??0;
  const emergency=mode==="emergency";
  const {cageDiscount,cageNote}=conditions(t.day);
  const cost=Math.max(0,fare(Math.min(depth,floor),emergency)-cageDiscount);
  const blocked=walk&&floor===1?"Walking this trip · no fare or winch wear":!depth?"Build the Mine Cage":t.damaged.includes("mine-cage")?"Repair the Mine Cage":
    mode==="sealed"?"Shaft sealed":trips>=serviceInterval?"Winch needs service":
    t.gold<cost?"Short of operating gold":undefined;
  return {depth,mode,trips,cost,cageNote,blocked,lift:blocked?0:depth,emergency:emergency&&!blocked};
}

// Riding crews have already booked the return. Sealing cannot cancel a rescue
// or erase the exposure of a shaft that is still in use.
export function shaftRisk(t:TownState){
  if(!t.buildings["mine-cage"]||t.damaged.includes("mine-cage"))return 0;
  const mode=t.cage?.mode??"operational";
  if(mode==="fortified")return 0;
  // Freight uses the shaft on dispatch night only. The rest of the route is on foot.
  const lift=t.foothold?.shipment?.lift;
  return Math.max(mode==="emergency"?3:0,lift?.day===t.day?lift.risk:0,...t.outings.map(o=>o.givenUp===undefined ? o.shaftRisk??0 : 0));
}

export function setCage(town:TownState,action:Mode|"service"|"fortify"){
  const t=edit(town);
  const c=t.cage??={mode:"operational",trips:0};
  if(t.closed||t.camp||!t.buildings["mine-cage"]||t.damaged.includes("mine-cage"))
    throw new TownError("Requires a working Mine Cage.");
  if(action==="service"||action==="fortify"){
    const service=action==="service";
    if(service?!c.trips:c.fortified)throw new TownError("No work needed.");
    const cost=service?servicePrice(t):fortifyPrice;
    if(t.gold<cost)throw new TownError("Not enough gold.");
    book(t,service?"repairs":"built",-cost);
    if(service)c.trips=0;
    else {c.fortified=true;c.mode="fortified";}
  }else{
    if(!modes.includes(action)||(action==="fortified"&&!c.fortified))throw new TownError("Fortify the shaft first.");
    c.mode=action;
  }
  return t;
}

export function dispatchCage(t:TownState,floor=t.orders.targetFloor,walk=false){
  const ride=cagePlan(t,floor,walk);
  if(ride.lift){
    book(t,"passage",-ride.cost);
    const c=t.cage??={mode:ride.mode,trips:0};
    c.trips++;
    if(c.trips===serviceInterval)news(t,"The winch needs servicing before the next ride. Return passage is covered.","bad");
  }
  return ride;
}

export const transferFare=40;
export function lowerRoute(ix:Index,t:TownState){
  const cage=t.foothold?.lowerCage;
  let reach=5;
  while(reach<7 && floorHeld(t,reach+1) && t.dungeon.stones[reach+1]?.setting!=="open")reach++;
  const blocked=!cage?"Build the second Mine Cage.":
    !stationRoute(ix,t).active||!t.foothold?.signal?"Floor 5 link closed.":
    cage.trips>=serviceInterval?"Service the second winch.":
    reach===5?"Hold gateway 6 at Shut or Trickle.":undefined;
  return {reach,blocked};
}

export function setLowerCage(ix:Index,town:TownState,action:"on"|"off"|"service"){
  const t=edit(town);
  const cage=t.foothold?.lowerCage;
  if(!cage||t.closed)throw new TownError("Build the second Mine Cage first.");
  if(action==="service"){
    if(!stationRoute(ix,t).active||!cage.trips||availableSupply(t,"iron-bands")<2)
      throw new TownError("Needs an open foothold, a used winch and two spare sets of iron bands.");
    t.foothold!.stock!["iron-bands"]! -= 2;
    cage.trips=0;
  }else cage.enabled=action==="on";
  return t;
}

// Freight stops at the transfer platform. Only crews heading beyond floor 6
// can save a floor on the second leg. Always retain a usable surface ride.
export function journeyPlan(ix:Index,t:TownState,floor=t.orders.targetFloor,walk=false){
  const base=cagePlan(t,floor,walk);
  const lower=t.foothold?.lowerCage;
  const regular={...base,transfer:false,reason:undefined as string|undefined};
  if(!lower?.enabled||floor<=6)return regular;
  const {reach,blocked}=lowerRoute(ix,t);
  const reason=base.lift<5?"Requires a working surface cage to floor 5.":blocked??
    (t.gold<base.cost+transferFare?"Short of gold for the second cage.":undefined);
  if(reason)return {...regular,reason};
  return {...base,transfer:true,reason,lift:Math.min(reach,floor-1),cost:base.cost+transferFare};
}

export function dispatchJourney(ix:Index,t:TownState,floor:number,walk=false){
  const ride=journeyPlan(ix,t,floor,walk);
  dispatchCage(t,floor,walk);
  if(ride.transfer){
    book(t,"passage",-transferFare);
    const lower=t.foothold!.lowerCage!;
    lower.trips++;
    message(t,"Second cage booked past floor "+ride.lift+" · return fare paid.");
    if(lower.trips===serviceInterval)news(t,"The second winch needs service at the foothold. Return passage is covered.","bad");
  }
  return ride;
}

// Approximate day only. The rescue itself uses the actual expedition clock.
export function rescueArrival(ix:Index,t:TownState,floor:number){
  const plan=journeyPlan(ix,t,floor);
  const walking=Math.max(0,floor-1-plan.lift);
  return t.day+(plan.emergency?Math.ceil(walking/2):walking);
}
