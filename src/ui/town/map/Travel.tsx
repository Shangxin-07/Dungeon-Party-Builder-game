import {useMemo,useState} from "react";
import {passage,planJourney,type Road,type Journey} from "../../../sim/town/roads";
import {seasonAt,tradeDates} from "../../../sim/town/weather";
import {datedDay} from "../../../sim/town/year";

const duration=(n:number)=>n+(n===1?" day":" days");

export function useTravel(roads:Road[],destination:string,day:number){
  const [offset,change]=useState(0);
  const [avoid,setAvoid]=useState(false);
  const departure=day+offset;
  const [fast,safe]=useMemo(()=>[false,true].map(bridges=>
    planJourney(roads,"home",destination,departure,bridges)),[roads,destination,departure]);
  return {departure,offset,change,avoid,setAvoid,fast,safe,journey:avoid?safe:fast};
}

export function Roads({roads,departure,journey}:{roads:Road[];departure:number;journey?:Journey}){
  const chosen=new Set(journey?.legs.map(l=>l.road.id));
  return <g pointerEvents="none" fill="none" strokeLinecap="round">
    {roads.map(r=>{
      const {a,b,crossing}=r;
      const active=chosen.has(r.id);
      const closed=passage(r,departure).wait>0;
      const colour=active?"#952917":"#74512e";
      const x=crossing?.at.x??(a.x+b.x)/2,y=crossing?.at.y??(a.y+b.y)/2;
      const line=`M${a.x} ${a.y}L${b.x} ${b.y}`;
      return <g key={r.id} data-road={r.id} data-route={active||undefined}>
        <path d={line} stroke={active?"#fff0bb":"#e4cb95"} strokeWidth={active?9:5}/>
        <path d={line} stroke={colour} strokeWidth={active?5:2.5}
          strokeDasharray={r.kind==="Road"?undefined:r.kind==="Pass"?"2 5":"7 5"}/>
        {crossing&&<g transform={`translate(${x} ${y}) rotate(${Math.abs(a.y-b.y)>60?90:0})`}>
          {crossing.kind==="Bridge"?<>
            <rect x="-11" y="-5" width="22" height="10" fill="#f7d18a" stroke="#503728" strokeWidth="2"/>
            <path d="M-6-4v8M0-4v8M6-4v8" stroke={colour} strokeWidth="2"/>
          </>:<path d="M-8 0h16" stroke="#235065" strokeWidth="6" strokeDasharray="1 7"/>}
        </g>}
        {closed&&<g transform={`translate(${x} ${y})`}>
          <circle r="9" fill="#792a21" stroke="#ffedc1"/>
          <path d="M-4-4L4 4M4-4L-4 4" stroke="#fff1ce" strokeWidth="2.5"/>
        </g>}
      </g>;
    })}
  </g>;
}

export function Travel({plan,day}:{plan:ReturnType<typeof useTravel>;day:number}){
  const {departure,offset,change,avoid,setAvoid,journey,fast,safe}=plan;
  const wait=journey?.legs.reduce((n,l)=>n+l.wait,0)??0;
  return <section className="travel" aria-label="Journey preview">
    <strong>From Guild town · One way</strong>
    <label>Leave in {duration(offset)}
      <input type="range" min="0" max="365" value={offset} onChange={e=>change(Number(e.target.value))}/>
    </label>
    <div className="travel-dates">
      <button className="btn small" onClick={()=>change(0)}>Today</button>
      {tradeDates(day+1).map(f=><button key={f.season} className="btn small" onClick={()=>change(f.day-day)}>
        {f.season}
      </button>)}
    </div>
    <div>{seasonAt(departure)} departure · {datedDay(departure)}</div>
    <div className="travel-choices">
      <button className="btn" aria-pressed={!avoid} onClick={()=>setAvoid(false)}>Earliest arrival · {fast?duration(fast.arrival-departure):"No route"}</button>
      <button className="btn" aria-pressed={avoid} onClick={()=>setAvoid(true)}>Avoid fords · {safe?duration(safe.arrival-departure):"No route"}</button>
    </div>
    <div aria-live="polite">{journey?<>
      <strong>Expected arrival · {datedDay(journey.arrival)}</strong>
      <div>{duration(journey.arrival-departure-wait)} travelling{wait>0&&" + "+duration(wait)+" waiting"}</div>
    </>:"No connected route. Try allowing fords."}</div>
    <ol>{journey?.legs.map(l=><li key={l.road.id}>
      <b>{l.from.name} → {l.to.name}</b>
      {l.wait>0&&<div className="warn">{l.reasons.join(". ")}. Wait {duration(l.wait)} at {l.from.name} until {datedDay(l.start)}.</div>}
      <div>{l.road.kind} · {duration(l.days)} · Arrive day {l.arrival}</div>
      {l.road.crossing&&<div>{l.road.crossing.river.name} · {l.road.crossing.kind==="Ford"?"Ford · High water risk, adds one day":"Bridge"}</div>}
      {l.road.kind==="Pass"&&<div>Exposed climb · Closed in winter</div>}
      {l.slow&&<div>{l.slow} adds one day.</div>}
    </li>)}</ol>
    <small>Preview only. To leave today, open Guild → Prepare expedition → Overland and select the destination.</small>
  </section>;
}
