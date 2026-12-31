import {warning} from "../../sim/town/safety";
import {campaignNames} from "../../content/names";
import {outingStatus,rest,type TownState} from "../../sim/town";
import {eveningPay} from "../../sim/town/days";
import {edit} from "../../sim/town/internal";
import {payReserve} from "../../sim/town/read";
import {period} from "../../sim/town/afterStone";
import {supplies} from "../../sim/town/folk";
import {opinion} from "../../sim/town/loyalty";
import {tradeDates} from "../../sim/town/weather";
import {DAYS_PER_YEAR} from "../../sim/town/year";
import {ix} from "../game";
import {mailbox,preserveMail} from "../tutorial/mail";
import {overnight} from "./overnight";

export function options(t:TownState){
  const chapter=t.afterStone;
  const peace=chapter?.way==="mended"&&chapter.finish&&chapter.legacy;
  return [
    {label:"One week",days:7},
    {label:"Next return",days:(t.outings.length||t.overland?.active.length)?DAYS_PER_YEAR:0},
    {label:"Next decision",days:DAYS_PER_YEAR},
    ...(peace?[
      {label:"Next season",days:tradeDates(t.day+1)[0]!.day-t.day},
      {label:"One year",days:DAYS_PER_YEAR}
    ]:[])
  ];
}

// Run both before the first night and on arrival, even on the target day.
// Never consult a crew's hidden outcome to decide when to pause.
export function pause(t:TownState,previous?:TownState):string|undefined{
  if(t.closed||t.camp)return "Time controls require an open guild.";
  if(t.dungeon.pressure?.pending)return "Raid warning · review the town defences.";
  if(warning(ix,t).gap>0)return "Review household safety before nightfall.";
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
  const due=tasks.find(d=>d.due!==undefined&&d.due<=t.day);
  if(due)return "Due today · "+due.m.title;
  if(t.reservation&&t.reservation.until<=t.day)return "Collect reserved gear today.";
  if(t.offers.some(o=>o.taken&&o.until<=t.day))return "Contract delivery due today.";
  if(t.gold<payReserve(ix,t)&&eveningPay(ix,edit(t),true).short)return "Short of gold for pay.";
  const food=supplies(ix,t);
  if(Math.min(food.shortage??Infinity,food.leave??Infinity)<=t.day)return "Check food and shelter before nightfall.";
  const leaving=t.roster.find(h=>opinion(t,h.id).leavingOn);
  if(leaving)return leaving.name+" has given notice.";
  if(previous){
    const road=t.overland?.reports.find(a=>a.back===t.day);
    if(road)return "Overland return · "+road.place;
    const back=previous.outings.filter(o=>!t.outings.some(a=>a.id===o.id));
    if(back.length)return "Expedition news · "+back.map(o=>o.name).join(", ");
    const old=new Set(mailbox(ix,previous).tasks.map(d=>d.key));
    const fresh=tasks.find(d=>!old.has(d.key));
    if(fresh)return "Decisions · "+fresh.m.title;
    const major=t.personal?.events.find(e=>e.day===t.day&&e.major);
    if(major)return major.title;
    const anniversary=t.calendar?.entries.find(e=>e.day===t.day&&e.title.startsWith("Founding Day"));
    if(anniversary)return anniversary.title;
    const applicant=Object.values(t.people??{}).find(p=>p.application===t.day);
    if(applicant)return applicant.name+" has applied to join.";
    const danger=t.news.find(n=>n.tone==="bad"&&n.day>=previous.day&&!previous.news.some(old=>old.day===n.day&&old.text===n.text));
    if(danger)return danger.text;
  }
}

export function step(before:TownState){
  const town=preserveMail(ix,before,rest(ix,before,campaignNames));
  return {town,reason:pause(town,before)};
}

export function summary(start:TownState,t:TownState){
  const change=(n:number)=>(n>0?"+":"")+n;
  return "Food "+change(t.folk.food-start.folk.food)+
    " · Townsfolk "+change(t.folk.count-start.folk.count)+" · "+overnight(ix,start,t);
}
