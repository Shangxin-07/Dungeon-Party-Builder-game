import {useRef,useState} from "react";
import type {TownState} from "../../sim/town";
import {appealQuote,kindNames,labels,respond,type AppealQuote,type AppealRecord} from "../../sim/town/appeals";
import type {Response} from "../../sim/town/appealStories";
import {askConfirm} from "../Confirm";
import {ix} from "../game";
import {Badge} from "./Alignment";
import type {Act} from "./shared";
import "./villageAppeals.css";

type Props={town:TownState;act:Act};
const choices:Response[]=["fund","share","decline"];
const actions={fund:"Review funding",share:"Review supplies",decline:labels.decline};

function Voices({voices}:{voices:AppealQuote["voices"]}){
  if(!voices.length)return <p>No heroes spoke on this appeal.</p>;
  return <div className="appeal-voices">
    {voices.map(v=><p key={v.hero}>
      <strong>{v.name}</strong> <Badge hero={v} mini/> · {labels[v.backs]}<br/>“{v.line}”
    </p>)}
  </div>;
}

function credit(choice:Response,p:AppealRecord["plan"]){
  const name=choice==="fund"?"Contact trust":"Village reputation";
  const gain=choice==="fund"?p.trust:p.reputation;
  return name+(gain?" +"+gain:" at maximum");
}

function effects(choice:Response,p:AppealRecord["plan"]){
  if(choice==="decline")return "The village will manage without the guild. No penalty.";
  return credit(choice,p)+" now · Village project work +"+p.work+" with the reply.";
}

function Offer({q,act,focus}:{q:AppealQuote;act:Act;focus:()=>void}){
  async function review(choice:Response){
    const p=q.plans[choice];
    if(p.block)return;
    const backers=q.voices.filter(v=>v.backs===choice).map(v=>v.name);
    if(!await askConfirm({
      message:choice==="decline"?"Decline the appeal from "+q.village+"?":"Send "+p.cost+" to "+q.village+" now?",
      notes:[p.remaining,p.warning,effects(choice,p),"Reply due day "+p.due+". This decision is final.",
        backers.length?backers.join(", ")+" · +1 morale, up to 100.":""].filter((s):s is string=>!!s),
      ok:labels[choice]
    }))return;
    act(t=>respond(ix,t,choice,q));
    focus();
  }
  return <section className="appeal-offer">
    <h4>{q.title}</h4>
    <p>{kindNames[q.kind]} · {q.village} · {q.contact}<br/>“{q.request}”</p>
    <p>Answer through day {q.closes-1} or let the appeal lapse without penalty. The next request opens on day {q.closes}.</p>
    <Voices voices={q.voices}/>
    {!!q.voices.length&&<p className="small">Each speaker records your decision. Those who backed it gain 1 morale, up to 100.</p>}
    <p>Gold or supplies leave immediately. Your crew stays here.</p>
    <div className="appeal-options">
      {choices.map(choice=>{
        const p=q.plans[choice];
        return <section key={choice}>
          <strong>{labels[choice]} · {p.cost}</strong>
          {p.remaining&&<div>{p.remaining}</div>}
          <p>{effects(choice,p)}</p>
          <div>Reply due day {p.due}</div>
          {p.warning&&<p className="warn">{p.warning}</p>}
          {p.block&&<p className="warn">{p.block}</p>}
          <button type="button" className="btn" data-choice={choice} disabled={!!p.block} onClick={()=>review(choice)}>
            {actions[choice]}
          </button>
        </section>;
      })}
    </div>
  </section>;
}

function Receipt({entry:e}:{entry:AppealRecord}){
  return <>
    <strong>{e.title}</strong>
    <p>{kindNames[e.kind]} · {e.village} · {e.contact}</p>
    <p>Day {e.day} · {labels[e.choice]} · {e.plan.cost}</p>
    {e.choice!=="decline"&&<div>
      {credit(e.choice,e.plan)} · Village project work +{e.plan.work}{!e.outcome&&" with the reply"}
    </div>}
    {e.outcome?<p className="appeal-outcome">Day {e.plan.due} · {e.outcome}</p>:
      <p className="appeal-pending">Reply due day {e.plan.due}</p>}
    <details>
      <summary>Who spoke</summary>
      <p>{e.contact} · “{e.request}”</p>
      <Voices voices={e.voices}/>
    </details>
  </>;
}

export function VillageAppeals({town,act}:Props){
  const [open,expand]=useState(false);
  const summary=useRef<HTMLElement>(null);
  const replies=town.appeals??[];
  const current=replies[0]&&replies[0].closes>town.day?replies[0]:undefined;
  const past=current?replies.slice(1):replies;
  const pending=past.filter(e=>!e.outcome).length;
  const q=open&&!current?appealQuote(ix,town):undefined;
  return <details className="guild-plan village-appeals" onToggle={e=>expand(e.currentTarget.open)}>
    <summary ref={summary}>Village appeals · {current?current.village+" · "+(current.outcome?"Reply received":"Reply due day "+current.plan.due):"Open request"}
      {pending>0&&" · Earlier reply pending"}</summary>
    {open&&<>
      {q&&<Offer act={act} q={q} focus={()=>requestAnimationFrame(()=>summary.current?.focus())}/>}
      {current&&<section className="appeal-current" key={current.period}>
        <Receipt entry={current}/>
        <p className="small">Next appeal on day {current.closes}.</p>
      </section>}
      {past.length>0&&<section className="appeal-history">
        <h4>Earlier appeals</h4>
        {past.map(e=><details key={e.period}>
          <summary>{e.village} · {e.title} · {e.outcome?"Reply day ":"Reply due day "}{e.plan.due}</summary>
          <Receipt entry={e}/>
        </details>)}
      </section>}
    </>}
  </details>;
}
