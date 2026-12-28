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
  const cost=fare(Math.min(depth,floor),emergency);
  const blocked=walk&&floor===1?"Walking this trip · no fare or winch wear":!depth?"Build the Mine Cage":t.damaged.includes("mine-cage")?"Repair the Mine Cage":
    mode==="sealed"?"Shaft sealed":trips>=serviceInterval?"Winch needs service":
    t.gold<cost?"Short of operating gold":undefined;
  return {depth,mode,trips,cost,blocked,lift:blocked?0:depth,emergency:emergency&&!blocked};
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

// Approximate day only. The rescue itself uses the actual expedition clock.
export function rescueArrival(t:TownState,floor:number){
  const plan=cagePlan(t,floor);
  const walking=Math.max(0,floor-1-plan.lift);
  return t.day+(plan.emergency?Math.ceil(walking/2):walking);
}
