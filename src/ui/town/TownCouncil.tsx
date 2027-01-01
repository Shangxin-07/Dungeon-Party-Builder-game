import {useRef,useState} from "react";
import type {TownState} from "../../sim/town";
import {currentTerm,rates,titles,type Choice,type CouncilMinute} from "../../sim/town/bylaws";
import {councilQuote,vote} from "../../sim/town/council";
import {councilAssignments} from "../../sim/town/localWork";
import {askConfirm} from "../Confirm";
import type {Act} from "./shared";
import "./council.css";

type Props={town:TownState;act:Act};
type Assignments=ReturnType<typeof councilAssignments>;
type Hearing=CouncilMinute["voices"];
const laws=["worker","home","market"] as const;
const choices:Choice[]=[...laws,"decline"];
const provisions:Record<Choice,string>={
  worker:"Give 1 gold of each guild fee to the worker. The tip rises from 1 to 2 gold.",
  home:"Give 1 gold of each guild fee to the household. Its savings rise from 2 to 3 gold per shift.",
  market:"Spend 1 gold from each shift’s household savings on shared supplies. Each shift adds 1 unit of demand instead of 2 in its sector. The guild keeps its full fee.",
  decline:"Keep the usual guild fee, 1 gold tip, 2 gold in household savings and 2 units of demand per shift."
};
const decision=(choice:Choice)=>choice==="decline"?"All proposals declined":titles[choice];
const nights=({day,until}:Pick<CouncilMinute,"day"|"until">)=>"Nights "+day+"–"+(until-1);

function totals(choice:Choice,shifts:{fee:number}[]){
  const count=shifts.length;
  const {cut}=rates(choice);
  const fees=shifts.reduce((sum,s)=>sum+s.fee-cut,0);
  const guild="Guild fees "+fees+" gold";
  if(!count||choice==="decline")return guild;
  if(choice==="market")return guild+" · Households spend "+count+" gold on supplies · Demand reduced by "+count+" "+(count===1?"unit":"units");
  return guild+" · "+count+" gold diverted to "+(choice==="worker"?"hero tips":"household savings");
}

function Tonight({rows,choice}:{rows:Assignments;choice?:Choice}){
  if(!rows.length)return <p>No assignments tonight. Choose workers under Household businesses.</p>;
  const ready=rows.filter(row=>row.status==="Ready");
  const {cut}=rates(choice);
  return <>
    <details open={rows.length<=3}>
      <summary>Tonight · {ready.length} ready · {rows.length-ready.length} on hold</summary>
      {rows.map(a=><p key={a.home}>{a.worker} · {a.job} for {a.owner} · {a.sector}<br/>
        {a.status==="Ready"?(choice?"Guild fee ":"Usual guild fee ")+(a.fee-cut)+" gold":
          <span className="warn">{a.status} · No pay</span>}</p>)}
    </details>
    <p className="small">Estimates assume all ready workers finish their shifts. {choice&&totals(choice,ready)}</p>
  </>;
}

function Speaker({voice}:{voice:Hearing["worker"]}){
  return <p><strong>{voice.name}</strong> · {voice.role}<br/>“{voice.line}”</p>;
}

function Ballot({town,act,returnFocus}:Props&{returnFocus:()=>void}){
  const q=councilQuote(town);
  const ready=q.assignments.filter(row=>row.status==="Ready");
  async function review(choice:Choice){
    const decline=choice==="decline";
    if(!await askConfirm({
      message:(decline?"Decline all proposals?":"Pass "+titles[choice]+"?")+" "+nights(q)+".",
      notes:[provisions[choice],"Tonight’s estimate · "+totals(choice,ready),
        "No upfront payment. The decision covers all completed household shifts, including new assignments. Next vote on day "+q.until+"."],
      ok:decline?"Decline all":"Pass law"
    }))return;
    act(t=>vote(t,choice,q));
    returnFocus();
  }
  return <>
    <strong>{q.voices.topic}</strong>
    <p>{nights(q)} · Pass one law or decline all. You can also leave the vote open without penalty.</p>
    <p>No upfront cost. Only completed household shifts count, including new assignments. The next vote opens on day {q.until} if you decide today.</p>
    <Tonight rows={q.assignments}/>
    <div className="council-options">
      {choices.map(choice=><section key={choice}>
        <h4>{titles[choice]}</h4>
        {choice!=="decline"&&<Speaker voice={q.voices[choice]}/>}
        <p>{provisions[choice]}</p>
        <p className="small">Tonight · {totals(choice,ready)}</p>
        <button className="btn" type="button" data-choice={choice} onClick={()=>review(choice)}>
          {choice==="decline"?titles.decline:"Review "+titles[choice]}
        </button>
      </section>)}
    </div>
  </>;
}

function Minutes({minute:m}:{minute:CouncilMinute}){
  const [details,expand]=useState(false);
  return <>
    <p>{provisions[m.choice]}</p>
    {m.choice!=="decline"&&<>
      <p>{m.shifts.length} completed {m.shifts.length===1?"shift":"shifts"} · {totals(m.choice,m.shifts)}</p>
      {m.shifts.length>0&&<details onToggle={e=>expand(e.currentTarget.open)}>
        <summary>Who worked and who paid</summary>
        {details&&m.shifts.map(s=><p key={s.day+"/"+s.home}>Night {s.day} · {s.worker} · {s.job} for {s.owner} · {s.sector}<br/>
          {totals(m.choice,[s])}</p>)}
      </details>}
    </>}
    <details>
      <summary>Hearing · {m.voices.topic}</summary>
      {laws.map(law=><Speaker key={law} voice={m.voices[law]}/>)}
    </details>
  </>;
}

function Past({minute:m}:{minute:CouncilMinute}){
  const [open,expand]=useState(false);
  return <details onToggle={e=>expand(e.currentTarget.open)}>
    <summary>{nights(m)} · {decision(m.choice)}</summary>
    {open&&<Minutes minute={m}/>}
  </details>;
}

export function TownCouncil({town,act}:Props){
  const [open,expand]=useState(false);
  const summary=useRef<HTMLElement>(null);
  const current=currentTerm(town);
  const past=town.council?.minutes.filter(m=>m.day!==current?.day)??[];
  return <details className="guild-plan council" onToggle={e=>expand(e.currentTarget.open)}>
    <summary ref={summary}>Town council · {current?decision(current.choice)+" through night "+(current.until-1):"Open hearing"}</summary>
    {open&&<>
      {current?<section className="council-current">
        <strong>{decision(current.choice)} · {nights(current)}</strong>
        <p>Next vote on day {current.until}. No automatic renewal.</p>
        <Minutes minute={current}/>
        <Tonight rows={councilAssignments(town)} choice={current.choice}/>
      </section>:<Ballot town={town} act={act} returnFocus={()=>requestAnimationFrame(()=>summary.current?.focus())}/>}
      {past.length>0&&<section className="council-minutes">
        <h4>Recent minutes</h4>
        {past.map(m=><Past key={m.day} minute={m}/>)}
      </section>}
    </>}
  </details>;
}
