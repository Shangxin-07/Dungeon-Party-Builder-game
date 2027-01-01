import {warning} from "../../sim/town/safety";
import {captive} from "../../sim/town/breach";
import {threshold} from "../../sim/town/convictions";
import {currentTerm} from "../../sim/town/bylaws";
import {stopDefaults} from "../../sim/town/administration";
import {outingStatus,type TownState} from "../../sim/town";
import {eveningPay} from "../../sim/town/days";
import {edit} from "../../sim/town/internal";
import {awaySet,payReserve} from "../../sim/town/read";
import {period} from "../../sim/town/afterStone";
import {supplies} from "../../sim/town/folk";
import {opinion} from "../../sim/town/loyalty";
import {tradeDates} from "../../sim/town/weather";
import {DAYS_PER_YEAR,daysToNextMonth} from "../../sim/town/year";
import {ix} from "../game";
import {mailbox} from "../tutorial/mail";
import type {Decision} from "../tutorial/conversations";
import {casualties} from "./casualties";
import {nextMorning,reviewRequests} from "./administration";
import {planChoice} from "./trainingPlans";
import {overnight} from "./overnight";

export function options(t:TownState){
  const chapter=t.afterStone;
  const peace=chapter?.way==="mended"&&chapter.finish&&chapter.legacy;
  return [
    {label:"One week",days:7},
    {label:"Next return",days:(t.outings.length||t.overland?.active.length)?DAYS_PER_YEAR:0},
    {label:"Next decision",days:DAYS_PER_YEAR},
    {label:"One month",days:daysToNextMonth(t.day)},
    ...(peace?[
      {label:"Next season",days:tradeDates(t.day+1)[0]!.day-t.day},
      {label:"One year",days:DAYS_PER_YEAR}
    ]:[])
  ];
}

// Compare stable request identities, not reminders, changing text or urgency.
// The evening queue can replace one question with another on the same morning.
const requestId=({m,key}:Decision)=>m.evening?m.id:key;
function notify(t:TownState,previous:TownState,{m}:Decision,stops:typeof stopDefaults){
  // Alignment conversations disappear from the inbox while the hero is away.
  // The third reason stays on record until answered, so a return isn't a new ask.
  if(m.reflection&&m.hero){
    const before=previous.records[m.hero.id]?.reflection;
    const now=t.records[m.hero.id]?.reflection;
    return before?.reasons.length!==threshold||before.reasons.at(-1)?.day!==now?.reasons.at(-1)?.day;
  }
  if(m.id.startsWith("offers-soon-"))return false; // hard stop at delivery below
  if(m.id.startsWith("offers-"))return stops.offers&&t.offers.some(o=>!o.taken&&!o.bought?.length&&o.until===t.day);
  if(m.payroll)return stops.pay;
  if(m.leave)return stops.leave;
  if(m.evening||m.letter||m.request&&m.request.state!=="apart")return stops.personal;
  if(m.id.startsWith("perks-"))return false; // compare individual choices below
  return true;
}

// One grouped message changes as people come and go. Only a newly actionable
// manual choice should stop time, including a perk left by a class-only plan.
function manualLevels(t:TownState,includeAbsent=false){
  const away=awaySet(t);
  return t.roster.flatMap(h=>{
    const up=h.levelUps[0];
    if(!up||h.porter||(!includeAbsent&&away.has(h.id))||
      (t.administration?.train&&planChoice(t,h,t.trainingPlans?.[h.id])))return [];
    return [h.id+"/"+up.level+"/"+(up.classId??"")];
  });
}

function jobsDone(before:TownState,t:TownState){
  return Object.entries(before.workshops).reduce((total,[id,shop])=>total+
    shop.queue.filter(job=>!t.workshops[id]?.queue.some(q=>q.id===job.id)).length,0);
}

function newNews(t:TownState,previous:TownState){
  return t.news.filter(n=>n.day>=previous.day&&!previous.news.some(old=>old.day===n.day&&old.text===n.text));
}

// Run before the first night and on arrival, even on the target day. Only
// these safety checks may block an explicit attempt to resume the clock.
export function pause(t:TownState,previous?:TownState,untilReturn=false):string|undefined{
  if(t.closed||t.camp)return "Time controls require an open guild.";
  if(t.dungeon.pressure?.pending)return "Raid warning · review the town defences.";
  if(warning(ix,t).gap>0)return "Review household safety before nightfall.";
  if(captive(t))return "Someone has been taken · review the rescue.";
  if(t.foothold?.raid||t.foothold?.cut)return "Check the Old Delve defences and supply line.";
  if(t.sites.some(s=>(s.signalled||!s.outing)&&(s.trapped.length||s.unknown))||
    t.outings.some(o=>!o.givenUp&&outingStatus(ix,t,o)!=="out"))return "Check missing crews and rescue orders.";
  if(t.lossReports?.some(r=>!r.read))return "Review the loss report.";
  const chapter=t.afterStone;
  if(chapter?.finish&&!chapter.legacy)return "Choose a legacy when ready.";
  if(chapter&&!chapter.finish&&(t.day-chapter.start)%14===13){
    const phase=period(t);
    if(chapter.way==="bound"?!chapter.watches.includes(phase):!chapter.visits.some(v=>v.period===phase))
      return "Last day for this "+(chapter.way==="bound"?"watch.":"household visit.");
  }
  const {tasks}=mailbox(ix,t);
  const family=tasks.find(d=>d.m.leave?.kind==="family");
  if(family)return "Family emergency · "+family.m.title;
  if(tasks.some(d=>d.m.request?.state==="apart"&&d.due!==undefined&&d.due<=t.day))
    return "Last day to keep a promise.";
  if(t.reservation&&t.reservation.until<=t.day)return "Collect reserved gear today.";
  if(t.offers.some(o=>o.taken&&o.until<=t.day))return "Contract delivery due today.";
  if(t.gold<payReserve(ix,t)&&eveningPay(ix,edit(t),true).short)return "Short of gold for pay.";
  const food=supplies(ix,t);
  if(Math.min(food.shortage??Infinity,food.leave??Infinity)<=t.day)return "Check food and shelter before nightfall.";
  const leaving=t.roster.find(h=>opinion(t,h.id).leavingOn);
  if(leaving)return leaving.name+" has given notice.";
  const review=reviewRequests(t);
  if(review.hold)return review.hold;
  if(previous){
    const stops={...stopDefaults,...t.administration};
    const danger=newNews(t,previous).find(n=>n.tone==="bad"&&!n.routine);
    if(danger)return danger.text;
    if(t.trips.some(trip=>trip.back===t.day&&casualties(trip)))return "Expedition losses · review the report.";
    if(stops.returns||untilReturn){
      const road=t.overland?.reports.find(a=>a.back===t.day);
      if(road)return "Overland return · "+road.place;
      const back=previous.outings.filter(o=>!t.outings.some(a=>a.id===o.id));
      if(back.length)return "Expedition news · "+back.map(o=>o.name).join(", ");
    }
    const old=new Set(mailbox(ix,previous).tasks.map(requestId));
    const fresh=tasks.find(d=>!old.has(requestId(d))&&!review.handled.has(d.key)&&notify(t,previous,d,stops));
    if(fresh)return (fresh.due===t.day?"Due today · ":"Decisions · ")+fresh.m.title;
    if(stops.training&&tasks.some(d=>d.m.id.startsWith("perks-"))){
      // A pending choice stays the same while its hero is on leave. Compare
      // public roster choices only, never an expedition's unrevealed result.
      const choices=new Set(manualLevels(previous,true));
      if(manualLevels(t).some(choice=>!choices.has(choice)))return "Choose level upgrades.";
    }
    const anniversary=t.calendar?.entries.find(e=>e.day===t.day&&
      (e.title.startsWith("Founding Day")||stops.birthdays&&e.title==="Birthdays"));
    if(anniversary)return anniversary.title;
    if(stops.council&&currentTerm(previous)&&!currentTerm(t))return "The council is ready to meet.";
    if(stops.workshops&&jobsDone(previous,t))return "Workshop order completed.";
    const applicant=Object.values(t.people??{}).find(p=>p.application===t.day);
    if(applicant)return applicant.name+" has applied to join.";
  }
}

export function step(before:TownState,untilReturn=false){
  const {town,notes}=nextMorning(before);
  return {town,notes,reason:pause(town,before,untilReturn)};
}

export function summary(start:TownState,t:TownState){
  const change=(n:number)=>(n>0?"+":"")+n;
  return "Food "+change(t.folk.food-start.folk.food)+
    " · Townsfolk "+change(t.folk.count-start.folk.count)+" · "+overnight(ix,start,t);
}

export type Week={from:number;through:number;gold:number;food:number;people:number;work:number;
  repairs:number;returns:number;missed:number;notes:string[]};

// Roll up each completed night as it happens. A year's report stays correct
// even after the daily news, job queues and seven-day receipts rotate out.
export function recordDay(weeks:Week[],before:TownState,t:TownState,notes:string[]){
  const last=weeks.at(-1);
  const extend=last&&last.through-last.from<7;
  const w=extend?{...last}:{from:before.day,through:t.day,gold:0,food:0,people:0,
    work:0,repairs:0,returns:0,missed:0,notes:[]};
  w.through=t.day;
  w.gold+=t.gold-before.gold;
  w.food+=t.folk.food-before.folk.food;
  w.people+=t.folk.count-before.folk.count;
  w.work+=jobsDone(before,t);
  const row=t.delegationLog?.find(r=>r.day===t.day);
  w.repairs+=(row?.repairs??0)+(row?.buildings?.length??0);
  w.returns+=before.outings.filter(o=>!t.outings.some(a=>a.id===o.id)).length+
    (t.overland?.reports.filter(r=>r.back===t.day).length??0);
  w.missed+=newNews(t,before).filter(n=>n.routine==="leave"||n.routine==="pay").length;
  w.notes=w.notes.concat(notes);
  return [...(extend?weeks.slice(0,-1):weeks),w];
}
