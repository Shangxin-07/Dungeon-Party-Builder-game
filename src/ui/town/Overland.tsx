import {adventureFor,type AdventureOrder} from "../../sim/town/adventures";
import {AdventurePlan,adventureReward,nextAdventure} from "./Adventures";
import {localTie,type LocalPlan} from "../../sim/town/localTies";
import {BidReference,extraLabel,localForecast,LocalRequests} from "./LocalRequests";
import {useMemo,useState} from "react";
import {currentDecision,type Proposal} from "../../sim/town/commission";
import {commission} from "../../sim/town/commissionBoard";
import {fieldPosting} from "../../sim/town/fieldBoard";
import {relationship,tie} from "../../sim/town/guildTies";
import {accepts,assignments,dispatchOverland,jobTitle,previewOverland,roadStatus,type Assignment,type Dispatch} from "../../sim/town/overland";
import {regionV1} from "../../sim/town/region";
import type {TownState} from "../../sim/town";
import {datedDay} from "../../sim/town/year";
import {askConfirm} from "../Confirm";
import {ix} from "../game";
import type {Act} from "./shared";

function Itinerary({trip:a}:{trip:Dispatch}){
  const team=a.team;
  const wait=team?Math.max(0,team.partnerArrival-a.arrival):0;
  const days=a.returning-a.arrival-wait;
  return <div className="road-plan">
    <p><b>Out · Day {a.left}</b> → {a.outward}</p>
    <p>Arrive {datedDay(a.arrival)} · {wait>0&&"wait "+wait+"d · "}{days===1?"1 day":days+" days"} on site</p>
    {team?.kind==="joint"&&<p>{team.scout} arrives day {team.partnerArrival}. Work together on day {a.returning-1}. Scout home day {team.partnerBack}.</p>}
    {team?.kind==="rescue"&&<p>Bring {team.scout} back with your crew.</p>}
    <p><b>Return · Day {a.returning}</b> → {a.inward}</p>
    <p>Home {datedDay(a.back)} · +{a.fatigue} fatigue each</p>
  </div>;
}

function payment(a:Dispatch,shares:number){
  return a.fee+" fee"+(a.allowance?" + "+a.allowance+" travel grant":"")+" + "+a.reimbursement+" cargo repayment − "+shares+" crew shares − "+
    a.expenses+" provisions = "+(a.fee+(a.allowance??0)+a.reimbursement-shares-a.expenses)+" gold net";
}

export function RoadLog({town,morning=false}:{town:TownState;morning?:boolean}){
  const log=town.overland;
  if(!log)return null;
  // Show today's arrivals and decisions on the desk. The regional map keeps
  // the full log, including earlier reports after a long advance.
  const decisions=(log.decisions??[]).filter(d=>!morning||d.day===town.day);
  const reports=log.reports.filter(a=>!morning||a.back===town.day);
  if(!log.active.length&&!decisions.length&&!reports.length)return null;
  return <div className="road-log">
    {log.active.map(a=><details key={a.destination}>
      <summary>{jobTitle(a)} · {a.place} · {roadStatus(a,town.day)}</summary>
      <p>{a.names.join(", ")}{a.cargo&&" · "+a.cargo}</p>
      <Itinerary trip={a}/>
    </details>)}
    {decisions.length>0&&<details>
      <summary>Commission decisions · Latest on day {decisions[0]!.day}</summary>
      {decisions.map(d=><article key={d.week+"/"+d.mode}>
        <strong>Day {d.day} · {d.result==="lost"?"Bid lost":d.result==="won"?"Bid accepted":"Shared job"}</strong>
        <p>{d.message}</p>
      </article>)}
    </details>}
    {reports.length>0&&<details>
      <summary>Overland reports · Latest from {reports[0]!.place} on day {reports[0]!.back}</summary>
      {reports.map(a=><article key={a.destination+"/"+a.left}>
        <strong>Day {a.back} · {jobTitle(a)} · {a.place}</strong>
        <p>{a.names.join(", ")} · {a.expert} led the work ({a.adventure?adventureFor(a.adventure.id)!.skill+" with experience":assignments[a.job].skill} {a.rating}).</p>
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
  const [extra,addExtra]=useState<LocalPlan>();
  const [choice,select]=useState<Proposal|{mode:"field";week:number}|({mode:"adventure"}&AdventureOrder)>();
  function setChoice(value:typeof choice){
    addExtra(undefined);
    select(value);
  }
  const f=useMemo(()=>fieldPosting(town.regionSeed,town.day,avoidFords),[town.regionSeed,town.day,avoidFords]);
  const link=tie(town,f.guild.id);
  const assigned=link.field?.week===f.week;
  const field=!assigned&&choice?.mode==="field"&&choice.week===f.week;
  const rescue=f.kind==="rescue";
  const fieldTitle=rescue?"Scout rescue":"Joint expedition";
  const p=commission(town.regionSeed,town.day);
  const rival=tie(town,p.rival.id);
  const last=currentDecision(town);
  const open=!last||last.result==="lost";
  const challenge=choice?.mode==="adventure"?adventureFor(choice.id):undefined;
  const completed=challenge&&town.overland?.discoveries?.some(d=>d.id===challenge.id);
  const proposal=open&&choice?.mode!=="adventure"&&choice?.week===p.week&&choice.mode!=="field"&&(!last||choice.mode==="share")?choice:undefined;
  const sites=regionV1(town.regionSeed).sites.filter(s=>accepts(challenge?"survey":job,s));
  const destination=sites.find(s=>s.id===target)?.id??sites[0]!.id;
  const requests=!proposal&&!field&&!challenge&&job!=="survey";
  const plan=requests&&extra?.index===localTie(town,destination).count?extra:undefined;
  const order=challenge&&choice?.mode==="adventure"?{job:"survey" as const,destination:challenge.destination,avoidFords,
    adventure:{id:choice.id,careful:choice.careful}}:field?{job:f.job,destination:f.destination,avoidFords,field:{week:f.week,guild:f.guild.id}}:
    proposal?{job:p.job,destination:p.destination,avoidFords,commission:proposal}:{job,destination,avoidFords,local:plan};
  const preview=previewOverland(ix,town,order);
  const {trip:a,decision,support,local,guild,shares,block,defence,held,wait}=preview;
  const spec=assignments[a.job];
  const losing=decision?.result==="lost";
  const sharing=proposal?.mode==="share";
  const loss="No one leaves and nothing is charged. You can still share the job through day "+p.until+".";
  const partnership=p.job==="escort"?"One hero can lead this escort.":p.job==="medicine"?
    "They provide the bandages. No cargo repayment.":"Your survey takes one day on site.";
  const rescued=field&&!rescue&&link.history.find(h=>h.kind==="rescue");
  const after=guild?.after;
  const effect=field?(rescue?"Bring the scout home for +2 standing and one rescue favour. Only one favour can be held per guild.":
    "Finish together for +1 standing. Each guild feeds its own crew."):
    sharing?"Sharing earns +1 standing on return.":proposal&&!losing?"Winning costs 1 standing on return.":"";
  const result=after?"On return · "+relationship(after.score)+" ("+after.score+")"+
    (after.aid?(after.score>=2?" · Favour ready":" · Favour held until +2"):"")+
    (guild?.pending?" · Includes earlier returns for this guild.":""):"";
  const margin=a.fee+(a.allowance??0)-shares-a.expenses;
  const warning=[
    wait&&"Route closures add "+wait+(wait===1?" day":" days")+" and "+wait*a.crew.length+" gold in provisions.",
    margin<0&&"Provisions and shares exceed pay and grants by "+(-margin)+" gold before cargo repayment.",
    !defence&&"No defence from buildings, posts or preparations tonight."
  ].filter(Boolean).join(" ");
  const help=support.village+" gains "+support.work+" work on return."+
    (support.relief?" Village projects save "+support.relief+" fatigue per hero, already included.":"");
  const cost=a.expenses+" gold"+(a.cargo?" and "+a.cargo:"");
  return <section className="overland guild-plan" aria-label="Overland orders">
    <h3>Overland orders</h3>
    <div className="commission">
      <strong>Week {p.week} · Depart by day {p.until}</strong>
      <p>{assignments[p.job].title} · {p.title} · {p.place} · {open?p.fee+" gold + travel":"Assigned"}</p>
      {last&&<div role="status"><p>{last.message}</p>{last.result==="lost"&&<p>{loss}</p>}</div>}
      <p>{fieldTitle} · {f.guild.name} · {assigned?"Assigned":f.fee+" gold + travel"}</p>
      <div className="commission-actions" role="group" aria-label="Choose work">
        <button className="btn" aria-pressed={!proposal&&!field&&!challenge} onClick={()=>setChoice(undefined)}>Ordinary orders</button>
        <button className="btn" aria-pressed={!!challenge} onClick={()=>{
          setChoice({mode:"adventure",id:nextAdventure(town.overland).id,careful:false});
        }}>Regional adventures</button>
        {!last&&<button className="btn" aria-pressed={proposal?.mode==="bid"} onClick={()=>setChoice({week:p.week,mode:"bid",discount:0})}>Bid</button>}
        {open&&<button className="btn" aria-pressed={sharing} onClick={()=>setChoice({week:p.week,mode:"share",discount:0})}>Share · {p.fee/2} gold</button>}
        {!assigned&&<button className="btn" aria-pressed={field} onClick={()=>setChoice({week:f.week,mode:"field"})}>{fieldTitle}</button>}
      </div>
      {(proposal||field)&&<p>Travel grant · 4 gold per hero for each travel day and one work day. Covers up to five heroes and twelve travel days. Waiting and extra errands are at your expense.</p>}
      {proposal&&<>
        <p><strong>{assignments[p.job].title} to {p.place}</strong> · {p.brief}</p>
        <p>{p.rival.name} · {relationship(rival.score)} ({rival.score}) · Hall rank bonus +{10*(town.regionLife?.halls[p.rival.id].ranks.length??0)}</p>
        {sharing&&<p>Local help for half the fee. {p.partnerWork} {partnership}</p>}
      </>}
      {field&&<>
        <p><strong>{f.title} · {f.place}</strong> · {relationship(link.score)} ({link.score})</p>
        {rescued&&<p>Day {rescued.day} · {rescued.text}</p>}
        <p>{f.brief}</p>
        {rescue&&<p>At +2 standing, call in a favour under Lost in the dungeon. A visiting medic can bring one trapped survivor home within the day.</p>}
      </>}
      {effect&&<><p>{effect}</p><strong>{result}</strong></>}
    </div>
    <p>{a.names.join(", ")||"Choose your party under Crew."}</p>
    {challenge&&<AdventurePlan sites={sites} log={town.overland} spec={challenge} preview={preview} choose={value=>setChoice({mode:"adventure",...value})}/>}
    {!proposal&&!field&&!challenge&&<>
      <label>Assignment<select value={job} onChange={e=>{addExtra(undefined);choose(e.target.value as Assignment);}}>
        {Object.entries(assignments).map(([id,s])=><option key={id} value={id}>{s.title}</option>)}
      </select></label>
      <p>{spec.work}.</p>
      <label>Destination<select value={destination} onChange={e=>{addExtra(undefined);pick(e.target.value);}}>
        {sites.map(s=><option key={s.id} value={s.id}>{s.name} · {s.kind}{town.overland?.visits.some(v=>v.destination===s.id)?" · Visited":""}</option>)}
      </select></label>
    </>}
    {requests&&<LocalRequests local={local} plan={plan} choose={choice=>addExtra(choice?{choice,index:local.before.count}:undefined)}/>}
    {proposal?.mode==="bid"&&<>
      <label>Bid fee<select value={proposal.discount} onChange={e=>setChoice({...proposal,discount:Number(e.target.value) as Proposal["discount"]})}>
        {[0,10,20].map(d=><option value={d} key={d}>{p.fee-d} gold · {d?d+" off":"Full fee"}</option>)}
      </select></label>
      <p>One bid this week. {p.rival.name} can arrive on day {p.rivalArrival}. Ties go to them.</p>
      <p>Best skill + twice your guild master’s reputation ({decision!.reputation}) + local influence + one point per gold waived. Both sides lose two points per travel day.</p>
      <BidReference local={local}/>
    </>}
    {!completed&&<>
    <label><input type="checkbox" checked={avoidFords} onChange={e=>avoid(e.target.checked)}/> Avoid fords both ways</label>
    {!challenge&&<p>{a.expert&&a.expert+" · "}{spec.skill} {a.rating}.{!field&&!(sharing&&p.job==="survey")&&
      (" At 60 or more, finish one day sooner"+(proposal?".":" and earn 8 extra gold."))}</p>}
    {decision&&!sharing&&!block&&<p role="status"><strong>Bid forecast</strong> · {decision.message}</p>}
    <Itinerary trip={a}/>
    {losing?(!block&&<p>{loss}</p>):<>
      <p>{help}</p>
      <p className="local-forecast" aria-live="polite">On return · {localForecast(local)}</p>
      <p>Due now · {cost}{a.cargo&&" ("+held+" in store)"}. Provisions cost one gold per hero per night.</p>
      <p>{payment(a,shares)}. The fee and cargo repayment arrive on return.</p>
      <p>Defence tonight without this crew · {defence}. Dungeon orders stay separate.</p>
      {warning&&a.crew.length>0&&<p className="warn">{warning}</p>}
    </>}
    {block&&<p className="warn">{block}</p>}
    <button className="btn" disabled={!!block} onClick={async()=>{
      const departure=jobTitle(a)+" to "+a.place+" with "+a.names.join(", ")+
        "? Spend "+cost+" now. Away until day "+a.back+". Defence tonight "+defence+". "+payment(a,shares)+". "+help+" "+warning;
      if(await askConfirm({message:losing?"Submit this losing bid? "+loss:departure,
        notes:losing?undefined:[...(challenge?[adventureReward(challenge)]:plan?[extraLabel(local,plan)]:[]),"On return · "+localForecast(local)],
        detail:field?<p>{f.guild.name} · {f.brief} {result}</p>:decision&&<p>{decision.message} {result}</p>,
        ok:challenge?"Send expedition":field?(rescue?"Send rescuers":"Join expedition"):losing?"Submit bid":sharing?"Share and send":proposal?"Bid and send":"Send overland"}))
      {
        act(t=>t===town?dispatchOverland(ix,t,order):t);
        addExtra(undefined);
      }
    }}>{challenge?"Review adventure":field?(rescue?"Review scout rescue":"Review joint expedition"):sharing?"Review shared departure":proposal?"Review bid":"Review overland departure"}</button>
    </>}
    <RoadLog town={town}/>
  </section>;
}
