import {useState} from "react";
import {currentDecision,type Proposal} from "../../sim/town/commission";
import {commission} from "../../sim/town/commissionBoard";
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
    {!!log.decisions?.length&&<details>
      <summary>Commission decisions · Latest on day {log.decisions[0]!.day}</summary>
      {log.decisions.map(d=><article key={d.week+"/"+d.mode}>
        <strong>Day {d.day} · {d.result==="lost"?"Bid lost":d.result==="won"?"Bid accepted":"Shared job"}</strong>
        <p>{d.message}</p>
      </article>)}
    </details>}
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
  const [choice,setChoice]=useState<Proposal>();
  const p=commission(town.regionSeed,town.day);
  const last=currentDecision(town);
  const open=!last||last.result==="lost";
  const proposal=open&&choice?.week===p.week&&(!last||choice.mode==="share")?choice:undefined;
  const sites=regionV1(town.regionSeed).sites.filter(s=>accepts(job,s));
  const destination=sites.find(s=>s.id===target)?.id??sites[0]!.id;
  const order=proposal?{job:p.job,destination:p.destination,avoidFords,commission:proposal}:{job,destination,avoidFords};
  const {trip:a,decision,shares,block,defence,held,wait}=previewOverland(ix,town,order);
  const spec=assignments[a.job];
  const losing=decision?.result==="lost";
  const sharing=proposal?.mode==="share";
  const loss="No one leaves and nothing is charged. You can still share the job through day "+p.until+".";
  const partnership=p.job==="escort"?"One hero can lead this escort.":p.job==="medicine"?
    "They provide the bandages. No cargo repayment.":"Your survey takes one day on site.";
  const margin=a.fee-shares-a.expenses;
  const warning=[
    wait&&"Route closures add "+wait+(wait===1?" day":" days")+" and "+wait*a.crew.length+" gold in provisions.",
    margin<0&&"Provisions and shares exceed the fee by "+(-margin)+" gold before cargo repayment.",
    !defence&&"No defence from buildings, posts or preparations tonight."
  ].filter(Boolean).join(" ");
  const cost=a.expenses+" gold"+(a.cargo?" and "+a.cargo:"");
  return <section className="overland guild-plan" aria-label="Overland orders">
    <h3>Overland orders</h3>
    <div className="commission">
      <strong>Week {p.week} · {p.title}</strong>
      <p>{assignments[p.job].title} to {p.place} · {p.fee} gold · {open?"Open through day "+p.until:"Assigned"}</p>
      {last&&<div role="status"><p>{last.message}</p>{last.result==="lost"&&<p>{loss}</p>}</div>}
      {open&&<>
        <p>{p.brief}</p>
        <p>{p.rival.name} can {last?"still ":""}send local help for half the fee. {p.partnerWork} {partnership}</p>
        <div className="commission-actions" role="group" aria-label="Choose work">
          <button className="btn" aria-pressed={!proposal} onClick={()=>setChoice(undefined)}>Ordinary orders</button>
          {!last&&<button className="btn" aria-pressed={proposal?.mode==="bid"} onClick={()=>setChoice({week:p.week,mode:"bid",discount:0})}>Bid</button>}
          <button className="btn" aria-pressed={sharing} onClick={()=>setChoice({week:p.week,mode:"share",discount:0})}>Share · {p.fee/2} gold</button>
        </div>
      </>}
    </div>
    <p>{a.names.join(", ")||"Choose your party under Crew."}</p>
    {!proposal&&<>
      <label>Assignment<select value={job} onChange={e=>choose(e.target.value as Assignment)}>
        {Object.entries(assignments).map(([id,s])=><option key={id} value={id}>{s.title}</option>)}
      </select></label>
      <p>{spec.work}.</p>
      <label>Destination<select value={destination} onChange={e=>pick(e.target.value)}>
        {sites.map(s=><option key={s.id} value={s.id}>{s.name} · {s.kind}{town.overland?.visits.some(v=>v.destination===s.id)?" · Visited":""}</option>)}
      </select></label>
    </>}
    {proposal?.mode==="bid"&&<>
      <label>Bid fee<select value={proposal.discount} onChange={e=>setChoice({...proposal,discount:Number(e.target.value) as Proposal["discount"]})}>
        {[0,10,20].map(d=><option value={d} key={d}>{p.fee-d} gold · {d?d+" off":"Full fee"}</option>)}
      </select></label>
      <p>One bid this week. {p.rival.name} can arrive on day {p.rivalArrival}. Ties go to them.</p>
      <p>Best skill + twice your reputation ({decision!.reputation}) + one point per gold waived. Both sides lose two points per travel day.</p>
    </>}
    <label><input type="checkbox" checked={avoidFords} onChange={e=>avoid(e.target.checked)}/> Avoid fords both ways</label>
    <p>{a.expert&&a.expert+" · "}{spec.skill} {a.rating}.{!(sharing&&p.job==="survey")&&
      (" At 60 or more, finish one day sooner"+(proposal?".":" and earn 8 extra gold."))}</p>
    {decision&&!sharing&&!block&&<p role="status"><strong>Bid forecast</strong> · {decision.message}</p>}
    <Itinerary trip={a}/>
    {losing?(!block&&<p>{loss}</p>):<>
      <p>Due now · {cost}{a.cargo&&" ("+held+" in store)"}. Provisions cost one gold per hero per night.</p>
      <p>{payment(a,shares)}. The fee and cargo repayment arrive on return.</p>
      <p>Defence tonight without this crew · {defence}. Dungeon orders stay separate.</p>
      {warning&&a.crew.length>0&&<p className="warn">{warning}</p>}
    </>}
    {block&&<p className="warn">{block}</p>}
    <button className="btn" disabled={!!block} onClick={async()=>{
      const departure=spec.title+" to "+a.place+" with "+a.names.join(", ")+
        "? Spend "+cost+" now. Away until day "+a.back+". Defence tonight "+defence+". "+payment(a,shares)+". "+warning;
      if(await askConfirm({message:losing?"Submit this losing bid? "+loss:departure,
        detail:decision&&<p>{decision.message}</p>,ok:losing?"Submit bid":sharing?"Share and send":proposal?"Bid and send":"Send overland"}))
        act(t=>t===town?dispatchOverland(ix,t,order):t);
    }}>{sharing?"Review shared departure":proposal?"Review bid":"Review overland departure"}</button>
    <RoadLog town={town}/>
  </section>;
}
