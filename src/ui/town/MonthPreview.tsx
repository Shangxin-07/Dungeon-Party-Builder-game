import {useState} from "react";
import {monthClock,shiftMonth} from "../../sim/town/monthClock";
import {monthEvents} from "../../sim/town/monthEvents";
import type {TownState} from "../../sim/town/state";

// This is a view onto the guild's known dates. Browsing never dispatches a
// town action or moves the daily clock. Start again at today on a new morning.
export function MonthPreview({town}:{town:TownState}){
  const [offset,browse]=useState(0);
  const clock=shiftMonth(monthClock(town.day),offset);
  const events=monthEvents(town,clock);
  const dates=new Map<number,typeof events>();
  for(const e of events){
    const lines=dates.get(e.day)??[];
    lines.push(e);
    dates.set(e.day,lines);
  }
  const remaining=clock.through-clock.from+1;
  return <section className="month-preview" aria-label="Month preview">
    <div className="month-head">
      <div aria-live="polite" aria-atomic="true">
        <h3>{clock.name} · Year {clock.year}</h3>
        <div>{clock.season} · {clock.length} days · Month {clock.monthIndex+1}</div>
      </div>
      <div className="month-controls">
        <button type="button" className="btn" aria-label="Previous month" title="Previous month" disabled={!offset}
          onClick={()=>browse(offset-1)}>←</button>
        <button type="button" className="btn" disabled={!offset}
          onClick={()=>browse(0)}>This month</button>
        <button type="button" className="btn" aria-label="Next month" title="Next month"
          onClick={()=>browse(offset+1)}>→</button>
      </div>
    </div>
    <p className="small">{offset?"Browsing leaves the campaign on day "+town.day+".":
      remaining===1?"Today is the last day of the month.":remaining+" days left, including today."}
      {" "}Dates reflect the people and orders known today.</p>
    {dates.size?<ol className="month-dates">
      {Array.from(dates,([day,lines])=><li key={day}>
        <div><strong>{day===town.day?"Today":(day-clock.firstDay+1)+" "+clock.name.slice(0,3)}</strong>
          <div className="small">Day {day}</div></div>
        <div className="month-entries">{lines.map((e,i)=><div key={i}>
          {e.kind==="deadline"&&<strong>Deadline · </strong>}{e.text}
        </div>)}</div>
      </li>)}
    </ol>:<div className="muted">{offset?"No dates marked for this month.":"No more dates marked this month."}</div>}
  </section>;
}
