import {useState} from "react";
import {accepts,assignments,dispatchOverland,previewOverland,roadStatus,type Assignment,type Dispatch} from "../../sim/town/overland";
import {regionV1} from "../../sim/town/region";
import type {TownState} from "../../sim/town";
import {datedDay} from "../../sim/town/year";
import {askConfirm} from "../Confirm";
import {ix} from "../game";
import type {Act} from "./shared";

function Itinerary({trip:a}:{trip:Dispatch}){
  return <div className="road-plan">
    <p><b>Out · Day {a.left}</b> → {a.outward}</p>
    <p>Arrive {datedDay(a.arrival)} · {a.returning-a.arrival===1?"1 day":"2 days"} on site</p>
    <p><b>Return · Day {a.returning}</b> → {a.inward}</p>
    <p>Home {datedDay(a.back)} · +{a.fatigue} fatigue each</p>
  </div>;
}

function payment(a:Dispatch,shares:number){
  return a.fee+" fee + "+a.reimbursement+" cargo repayment − "+shares+" crew shares − "+
    a.expenses+" provisions = "+(a.fee+a.reimbursement-shares-a.expenses)+" gold net";
}

export function RoadLog({town}:{town:TownState}){
  const log=town.overland;
  if(!log)return null;
  return <div className="road-log">
    {log.active.map(a=><details key={a.destination}>
      <summary>{assignments[a.job].title} · {a.place} · {roadStatus(a,town.day)}</summary>
      <p>{a.names.join(", ")}{a.cargo&&" · "+a.cargo}</p>
      <Itinerary trip={a}/>
    </details>)}
    {log.reports.length>0&&<details>
      <summary>Overland reports · Latest from {log.reports[0]!.place} on day {log.reports[0]!.back}</summary>
      {log.reports.map(a=><article key={a.destination+"/"+a.left}>
        <strong>Day {a.back} · {assignments[a.job].title} · {a.place}</strong>
        <p>{a.names.join(", ")} · {a.expert} led the work ({assignments[a.job].skill} {a.rating}).</p>
        <p>{a.outcome}{a.cargo&&" Delivered "+a.cargo+"."}</p>
        <p>{payment(a,a.shares)}</p>
        <Itinerary trip={a}/>
      </article>)}
    </details>}
  </div>;
}

export function Overland({town,act}:{town:TownState;act:Act}){
  const [job,choose]=useState<Assignment>("escort");
  const [target,pick]=useState("");
  const [avoidFords,avoid]=useState(false);
  const sites=regionV1(town.regionSeed).sites.filter(s=>accepts(job,s));
  const destination=sites.find(s=>s.id===target)?.id??sites[0]!.id;
  const order={job,destination,avoidFords};
  const {trip:a,shares,block,defence,held,wait}=previewOverland(ix,town,order);
  const spec=assignments[job];
  const margin=a.fee-shares-a.expenses;
  const warning=[
    wait&&"Route closures add "+wait+(wait===1?" day":" days")+" and "+wait*a.crew.length+" gold in provisions.",
    margin<0&&"Provisions and shares exceed the fee by "+(-margin)+" gold before cargo repayment.",
    !defence&&"No defence from buildings, posts or preparations tonight."
  ].filter(Boolean).join(" ");
  const cost=a.expenses+" gold"+(a.cargo?" and "+a.cargo:"");
  return <section className="overland guild-plan" aria-label="Overland orders">
    <h3>Overland orders</h3>
    <p>{a.names.join(", ")||"Choose your party under Crew."}</p>
    <label>Assignment<select value={job} onChange={e=>choose(e.target.value as Assignment)}>
      {Object.entries(assignments).map(([id,s])=><option key={id} value={id}>{s.title}</option>)}
    </select></label>
    <p>{spec.work}.</p>
    <label>Destination<select value={destination} onChange={e=>pick(e.target.value)}>
      {sites.map(s=><option key={s.id} value={s.id}>{s.name} · {s.kind}{town.overland?.visits.some(v=>v.destination===s.id)?" · Visited":""}</option>)}
    </select></label>
    <label><input type="checkbox" checked={avoidFords} onChange={e=>avoid(e.target.checked)}/> Avoid fords both ways</label>
    <p>{a.expert&&a.expert+" · "}{spec.skill} {a.rating}. At 60 or more, finish one day sooner and earn 8 extra gold.</p>
    <Itinerary trip={a}/>
    <p>Due now · {cost}{a.cargo&&" ("+held+" in store)"}. Provisions cost one gold per hero per night.</p>
    <p>{payment(a,shares)}. The fee and cargo repayment arrive on return.</p>
    <p>Defence tonight without this crew · {defence}. Dungeon orders stay separate.</p>
    {warning&&a.crew.length>0&&<p className="warn">{warning}</p>}
    {block&&<p className="warn">{block}</p>}
    <button className="btn" disabled={!!block} onClick={async()=>{
      if(await askConfirm({message:spec.title+" to "+a.place+" with "+a.names.join(", ")+
        "? Spend "+cost+" now. Away until day "+a.back+". Defence tonight "+defence+". "+payment(a,shares)+". "+warning,ok:"Send overland"}))
        act(t=>t===town?dispatchOverland(ix,t,order):t);
    }}>Review overland departure</button>
    <RoadLog town={town}/>
  </section>;
}
