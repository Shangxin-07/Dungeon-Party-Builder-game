import {birthdays,guildDates,serviceDate} from "./calendar";
import {pending,waitingFor} from "./companions";
import {blocked,pendingLeave} from "./leave";
import {type MonthClock,turnMinute} from "./monthClock";
import type {TownState} from "./state";
import {tradeDates} from "./weather";

export type MonthEvent={
  day:number;
  text:string;
  kind:"birthday"|"service"|"founding"|"festival"|"trade"|"deadline"|"return";
};

// Project known dates from the planning morning. A named anniversary is a
// calendar date, even if the guild has to postpone the celebration.
export function monthEvents(t:TownState,clock:MonthClock):MonthEvent[]{
  const events:MonthEvent[]=[];
  const from=Math.max(t.day,clock.from);
  if(t.closed||from>clock.through)return events;
  function add(day:number,kind:MonthEvent["kind"],text:string){
    if(day>=from&&turnMinute(clock,day)!==undefined)events.push({day,kind,text});
  }

  // Morning observances already ran. Today's orders, deadlines and discounts
  // remain available until nightfall.
  const first=t.calendar?.checked===from?from+1:from;
  if(!t.camp){
    for(const e of guildDates(t,first))add(e.day,e.kind,e.text);
    for(const b of birthdays(t,first,clock.through))add(b.day,"birthday",b.name+" turns "+b.age);
    for(const h of t.roster){
      if(h.condition==="dead")continue;
      const e=serviceDate(t,h,first);
      if(e)add(e.day,"service",e.text);
    }
  }
  for(const f of tradeDates(from))add(f.day,"trade",f.title+" · "+f.benefit);

  for(const q of pendingLeave(t)){
    const h=t.roster.find(hero=>hero.id===q.id);
    if(h&&!blocked(t,h,q.kind))add(q.due,"deadline",h.name+(q.kind==="family"?" · Family emergency":" · Leave request"));
  }
  for(const q of t.companions.requests){
    if(q.state!=="apart"||!q.deadline||!pending(q)||waitingFor(t,q))continue;
    const hero=t.roster.find(h=>h.id===q.who)!;
    add(q.deadline,"deadline","Keep the promise to "+hero.name+" about "+q.name);
  }
  for(const o of t.offers)if(o.taken)add(o.until,"deadline","Deliver the contract goods");
  if(t.reservation)add(t.reservation.until,"deadline","Collect reserved gear");
  const raid=t.dungeon.pressure?.pending;
  if(raid)add(t.day+raid.due-t.dungeon.days,"deadline","Prepare for the "+(raid.siege?"siege":"raid")+" from floor "+raid.floor);

  // The trip report and a runaway's decision stay private until word arrives.
  for(const o of t.outings)if(o.givenUp===undefined)add(o.expected,"return",o.name+" · Estimated return from the dungeon");
  for(const trip of t.overland?.active??[])add(trip.back,"return","Crew back from "+trip.place);
  for(const leave of t.personal?.away??[]){
    const h=t.roster.find(hero=>hero.id===leave.id);
    if(h)add(leave.back,"return",h.name+(leave.returns===undefined?" · Back from leave":" · Expect word"));
  }
  return events.sort((a,b)=>a.day-b.day);
}
