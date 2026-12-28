import { startFloor } from "../../sim/expedition";
import { forwardCamp, type TownState } from "../../sim/town";
import { journeyPlan } from "../../sim/town/cage";
import { available, canDiscuss, clues, needsHeir, options, type Investigation } from "../../sim/town/investigations";
import { preoccupied } from "../../sim/town/mood";
import { ix } from "../game";
import type { Speech } from "./conversations";

/** Use public schedules only, never a crew's simulated result. */
export function caseReview(t:TownState,q:Investigation) {
  const hero=t.roster.find(h=>h.id===q.owner);
  const heir=needsHeir(t,q);
  const field=q.accepted!==undefined && q.found===undefined && !q.outcome && !heir;
  const trip=t.outings.find(o=>o.heroes.includes(q.owner));
  const leave=t.personal?.away.find(l=>l.id===q.owner);
  let hold:string|undefined;
  if(!q.outcome){
    if(heir){
      if(!t.roster.some(h=>available(t,h)))hold="No trained adventurer is fit and home to take over.";
    }else if(trip)hold=q.name+" is with "+trip.name+(trip.expected<t.day?" · overdue since day ":" · due day ")+trip.expected;
    else if(leave)hold=q.name+(leave.returns===undefined?" is on leave until day ":" left without notice · expect word day ")+leave.back+".";
    else if(!hero)hold="Waiting for news of "+q.name+".";
    else if(!canDiscuss(t,hero))hold=q.name+" is unable to talk right now.";
    else if(field&&!available(t,hero))hold=q.name+" needs to recover before travelling.";
  }
  const stage=q.outcome?"Closed":heir?"Choose a successor":field?"Fieldwork":
    q.found!==undefined?"Evidence ready":"Approval needed";
  return {hero,heir,field,hold,stage,trip,
    quiet:!q.outcome&&!hold&&!field&&hero&&preoccupied(t,hero)};
}

export function caseRow(t:TownState,q:Investigation) {
  const {stage,hero,hold}=caseReview(t,q);
  const m:Speech={id:"case-"+q.floor,title:clues[q.floor-1]![0]+" · Floor "+q.floor,
    priority:"request",hero,investigation:q,text:[q.origin,q.name,ix.floor(q.floor).name,stage,
      hold,q.outcome&&options[q.outcome].label,q.reward,...q.history].filter(Boolean).join(" ")};
  return {m,label:[stage,hold,q.outcome&&options[q.outcome].label].filter(Boolean).join(" · ")};
}

export function fieldPlan(t:TownState,q:Investigation){
  if(!t.party.includes(q.owner))return "Add "+q.name+" to the crew.";
  if(t.orders.rescue)return "Search orders are active. Review them before planning fieldwork.";
  const target=t.orders.targetFloor;
  if(target<q.floor)return "Current orders stop at floor "+target+".";
  const {first}=startFloor(target,journeyPlan(ix,t).lift,forwardCamp(ix,t));
  if(first>q.floor)return "This route skips floor "+q.floor+". Target that floor directly.";
  return "Current orders include this floor. The crew still has to reach a room and return.";
}
