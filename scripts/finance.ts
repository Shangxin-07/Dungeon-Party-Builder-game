import {repairPlan,repairBatch} from "../src/sim/town/forge";
import {standing} from "../src/sim/town/read";
import type {Index} from "../src/sim/library";
import {awaySet,nextCommand,setLeader,retainerBill,owedTotal,cantLaunch,type TownState} from "../src/sim/town";
import {negotiate,refuses} from "../src/sim/town/loyalty";
import {workingHands,waitingOnParts} from "../src/sim/town/workshops";

// Keep the original roster order. Try another captain before shrinking the crew.
export function withinCommand(ix:Index,t:TownState){
  while(t.party.length>=2 && nextCommand(ix,t).over>0){
    const best=t.party.map(id=>setLeader(ix,t,id)).sort((a,b)=>nextCommand(ix,a).over-nextCommand(ix,b).over)[0]!;
    if(!nextCommand(ix,best).over)return best;
    t={...t,party:t.party.slice(0,-1)};
  }
  return t;
}

// Trial a complete agreement on a copy. Never pay for an unlaunchable crew.
export function negotiateCrew(ix:Index,t:TownState){
  const ids=t.party.filter(id=>refuses(t,id));
  if(!ids.length)return t;
  const reserve=7*retainerBill(ix,{...t,outings:[]})+owedTotal(t);
  const paid=ids.reduce((state,id)=>negotiate(state,id),t);
  return paid.gold>=reserve&&!cantLaunch(ix,paid)?paid:t;
}

export function financeDay(ix:Index,t:TownState){
  const away=awaySet(t);
  const paused=Object.entries(t.workshops).filter(([id,w])=>w.queue[0]&&
    !waitingOnParts(ix,w.queue[0])&&!workingHands(ix,t,id,away).length).map(([id])=>id);
  return {day:t.day,gold:t.gold,roster:t.roster.length,pay:retainerBill(ix,t),owed:owedTotal(t),
    ore:t.materials["iron-ore"]??0,bands:t.materials["iron-bands"]??0,paused,
    active:t.outings.length,fit:t.roster.filter(h=>!away.has(h.id)&&h.condition==="ok"&&!h.injuries.length&&!h.untrained).length};
}

export function serviceWornKit(ix:Index,t:TownState){
  if(t.camp||t.closed||!standing(t,"blacksmith"))return t;
  const {cost}=repairPlan(ix,t);
  const reserve=7*retainerBill(ix,{...t,outings:[]})+owedTotal(t);
  return cost && t.gold-cost>=reserve ? repairBatch(ix,t,"worn",cost) : t;
}
