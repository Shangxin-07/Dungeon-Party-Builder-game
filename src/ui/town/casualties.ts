import { fieldJob, fieldOutcome, objectives } from "../../sim/expedition/objectives";
import {desertionLine,reportedCrew} from "../../sim/town/rollCall";
import {shardPlaces,stoneName} from "../../sim/shards";
import { tripBalance } from "./advice";
import { haulSale, haulPlan, type HaulChoice, type TownState, type TripReport } from "../../sim/town";

import { ix } from "../game";

/** Reaching survivors is not enough if the search party also falls. */
export function madeItBack(t: TripReport) {
  return !t.account && (t.result.outcome === "returned" || t.result.outcome === "retreated");
}

/** Only a completed return can announce a recovered shard. The source
 * floor and the gateway it seals can be different. */
export function shardHonours(t:TripReport){
  return madeItBack(t)?recoveryDetails(t.result.shards??[]):[];
}

export function recoveryDetails(ids:string[]){
  return [...new Set(ids)].flatMap(id=>{
    const place=shardPlaces(ix).get(id);
    if(!place)return [];
    const {set,source}=place;
    const title=source.kind==="bearer"?ix.monster(source.monster).name+" defeated":
      source.kind==="library"?"Library trail solved":"Hidden shard uncovered";
    return [{id,title,detail:ix.floor(source.floor).name+" · "+stoneName(set)+" shard for the floor "+set.floor+" seal"}];
  });
}

export function casualties(t: TripReport) {
  if (t.account) return "";
  const dead = t.result.party.filter(h => h.condition === "dead").map(h => h.name);
  const recovered = !madeItBack(t) ? [] : (t.result.bodies ?? []).map(b => b.hero.name);
  return [
    desertionLine(reportedCrew(t)!),
    dead.length ? "Fallen · " + dead.join(", ") : "",
    t.trapped?.length ? "Trapped · " + t.trapped.join(", ") : "",
    recovered.length ? "Bodies brought home · " + recovered.join(", ") : "",
  ].filter(Boolean).join(" · ");
}

/** Reports arrive newest first. Only prioritise losses from the latest return day. */
export function firstDebrief(trips: readonly TripReport[]) {
  return trips.find(t => t.back === trips[0]?.back && casualties(t)) ?? trips[0];
}

/** Never reveal the hidden outcome through a partial account. */
export function heartReport(t:TripReport) {
  const r=t.result;
  if(t.account || !r.orders.core) return "";
  const heart=ix.lib.hearts.find(h=>h.floor===r.orders.targetFloor);
  if(!heart) return "";
  if(r.core?.shut) return heart.stone+" shut off";
  if(!r.core){
    const turn=r.log.find(e=>e.turn&&e.turn.cause!=="return");
    return heart.stone+" still beating · crew did not reach the heart"+(turn?" · "+turn.text:"");
  }
  return heart.stone+" still beating · "+(r.kills.includes(heart.guardian)
    ? "guardian slain but the chamber was not secured" : "guardian held");
}

export function pendingSales(town: TownState, trip: TripReport, choices: Record<string, HaulChoice>) {
  const ids = new Set(trip.receipts?.pending);
  return town.haul.reduce((sum,h) => sum +
    (ids.has(h.id) && (choices[h.id] ?? "sell") === "sell" ? haulSale(ix,town,h) : 0), 0);
}

/** Only report the public result. A search party may itself be lost. */
export function rescueLine(t:TripReport){
  if(!madeItBack(t))return "";
  const r=t.result;
  if(t.missingCivilian)return t.missingCivilian+" still missing · "+(t.result.outcome==="returned"?"No monster defeated on floor 1":"Search ended early");
  const survivors=[...(r.rescued?.map(h=>h.name)??t.rescued??[]),t.rescuedCivilian].filter(Boolean);
  if(!survivors.length){
    if(r.orders.mission!=="rescue"||!r.orders.rescue)return "";
    return r.siteVisited?"Search reached the site · no survivors brought home":"Search returned without reaching the site";
  }
  const crew=r.party.filter(h=>h.condition!=="dead").map(h=>h.name);
  return "Rescued · "+survivors.join(", ")+" · Brought home by "+(crew.join(", ")||t.name||"the search party");
}

export type SaleChoices = Record<string,HaulChoice>;
export function reportLine(t:TripReport,town?:TownState,picked?:SaleChoices){
  if(t.account)return "Partial account · "+t.account.by+" left on floor "+t.account.floor;
  const rescued=rescueLine(t);
  const job=fieldJob(t.result.orders);
  const result=fieldOutcome(t.result);
  const outcome=result && madeItBack(t) ? (job?objectives[job].name+" · ":"")+result.text :
    {returned:"Orders carried out",retreated:"Turned back",wiped:"Party fell",holed:"Holed up below"}[t.result.outcome];
  const major=[casualties(t),heartReport(t),rescued].filter(Boolean).join(" · ");
  if(major)return major;
  const balance=tripBalance(t)!;
  const estimate=balance.pending>0;
  const net=balance.net===undefined || (estimate&&!town) ? undefined :
    balance.net+(estimate?pendingSales(town!,t,{...haulPlan(ix,town!),...picked}):0);
  const money=net===undefined?"Net proceeds unknown":(estimate?"Est. ":"")+(net>0?"+":"")+net+" gold after shares";
  return "Floor "+t.result.deepestFloor+" · "+outcome+" · "+money;
}
