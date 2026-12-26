import {Moment} from "../art/Moment";
import {Portrait} from "../art/Portrait";
import {Badge} from "../town/Alignment";
import {showFold} from "../Fold";
import {caseReview,fieldPlan} from "./caseReview";
import "./cases.css";
import { investigationDates, choiceEffect, available, clues, hearthPages, inheritTrail, openTrails, options, preferred, type Investigation, caseTrust, rewardFor, respond, type Choice } from "../../sim/town/investigations";
import { trail } from "../../sim/chronicle";
import type { TownState } from "../../sim/town";
import type { Act } from "../town/shared";
import { ix } from "../game";

export function Investigations({town,act,floor,trailId}:{town:TownState; act:Act;floor?:number;trailId?:string}){
  const pages=hearthPages(town);
  const candidates=town.roster.filter(h=>available(town,h));
  const cases=town.investigations??[];
  return <>
    {!floor&&!trailId&&<><strong>The town above the Hearthstone</strong>
    {pages.length?<details open={cases.every(q=>q.outcome)}>
      <summary>From the town ledger · {pages.length} {pages.length===1?"entry":"entries"}</summary>
      {pages.map(page=><p key={page}>{page}</p>)}
    </details>:<p>Explore the pit and bring the crew home to hear what they discovered.</p>}</>}
    {openTrails(town).filter(x=>!floor&&(!trailId||x.id===trailId)).map(({id,q,canPass})=><section key={id}>
      <strong>{trail(q).title} · {q.name}’s trail</strong>
      {q.stage===3?<p>{q.heirName} brought “{trail(q).name}” back to the guild hall.</p>:<>
        <p>{q.heirName??q.name} · {3-q.stage} more {q.stage===2?"visit":"visits"} to floor {trail(q).floor} · +1 trust on completion</p>
        {canPass&&<div className="speaker-nav">{candidates.filter(h=>h.id!==id).map(h=>
          <button key={h.id} onClick={()=>act(t=>inheritTrail(t,id,h.id))}>Pass to {h.name}</button>)}</div>}
      </>}
    </section>)}
    {cases.filter(q=>!trailId&&(!floor||q.floor===floor))
      .sort((a,b)=>Number(!!a.outcome)-Number(!!b.outcome))
      .map(q=><CaseFile key={q.floor} town={town} act={act} q={q}/>)}
  </>;
}

export function CaseFile({town,act,q,close}:{town:TownState;act:Act;q:Investigation;close?:()=>void}){
  const {hero,heir,field,stage,hold,trip,quiet}=caseReview(town,q);
  const clue=clues[q.floor-1]!;
  const go=(fold:string,target:string)=>{close?.();showFold(fold,target);};
  const prior=town.investigations?.filter(x=>x.owner===q.owner&&x.floor!==q.floor&&x.outcome&&
    (!q.outcome || (x.closed??0)<(q.closed??0) ||
      (x.closed===q.closed&&(x.decisionOrder??0)<(q.decisionOrder??0))))
    .sort((a,b)=>(b.closed??0)-(a.closed??0)||(b.decisionOrder??0)-(a.decisionOrder??0))[0];
  const ready=hero&&!hold&&!q.outcome&&!heir;
  const decision=!q.outcome&&(heir||(ready&&!field));
  return <article className="case-file" aria-label={clue[0]}>
    <div className="case-heading">
      {hero&&<Portrait hero={hero} size={52}/>}
      <div><strong>{clue[0]}</strong>
        <div>Floor {q.floor} · {ix.floor(q.floor).name}</div>
        {q.name} {hero&&<Badge hero={hero}/>}
        {q.origin!==q.name&&<small> · Started by {q.origin}</small>}
      </div>
    </div>
    <div className={decision?"case-stage decision-status":"case-stage"} role="status">{decision&&<Moment kind="decision"/>}{stage}{!q.outcome&&" · No deadline"}</div>
    <small>{investigationDates(q)}</small>
    {hold&&<p className="warn">{hold}</p>}
    {quiet&&<p>{q.name} has personal matters on their mind. You can still discuss the case here.</p>}
    {trip&&!q.outcome&&<button className="btn" onClick={()=>go("away","outing-"+trip.id)}>Follow crew</button>}
    {q.history[0]&&(q.accepted===undefined?<p className="case-note">{q.history[0]}</p>:
      <details><summary>Original clue · {q.origin}</summary><p className="case-note">{q.history[0]}</p></details>)}
    {prior?.outcome&&<p className="case-prior">Earlier decision · {clues[prior.floor-1]![0]} · {options[prior.outcome].label}
      {prior.agreed!==undefined&&(prior.agreed?" · You agreed":" · You disagreed")}</p>}
    {q.found!==undefined&&<p className="case-note">{q.history.find(x=>x.includes(clue[1]))??clue[1]}</p>}
    {q.outcome?<div className="case-finding">
      <strong>{options[q.outcome].label} · {q.reward??rewardFor(q.floor,q.outcome)}</strong>
      <p>{q.history.at(-1)}</p>
    </div>:heir?<div>
      <p>Pass the notes to a successor. They keep the evidence and progress.</p>
      {town.roster.filter(h=>available(town,h)).map(x=><button key={x.id} className="btn"
        onClick={()=>act(t=>respond(t,q.floor,x.id,"inherit"))}>Pass to {x.name} <Badge hero={x}/></button>)}
    </div>:field?<>
      <p>Have {q.name} visit a room on floor {q.floor} and return.</p>
      {!hold&&<>
        <p>{fieldPlan(town,q)}</p>
        {town.party.includes(q.owner)?
          <button className="btn" onClick={()=>go("party","investigate-floor-"+q.floor)}>Review expedition</button>:
          <button className="btn" onClick={()=>go("roster","hero-card-"+q.owner)}>Find {q.name} in roster</button>}
      </>}
    </>:ready&&q.accepted===undefined?<>
      <p>Approval lets {q.name} investigate on a future trip. Nobody leaves yet.</p>
      <p>Visit a room on floor {q.floor} with {q.name} and return. Then choose who gets the evidence. Following {q.name}’s preference can build trust.</p>
      <details><summary>Compare possible rewards</summary>
        {(Object.keys(options) as Choice[]).map(c=><p key={c}>{options[c].label} · {rewardFor(q.floor,c)}{hero&&preferred(hero)===c?" · "+hero.name+"’s preference":""}</p>)}
      </details>
      <button className="btn btn-main" onClick={()=>act(t=>respond(t,q.floor,hero.id,"accept"))}>Approve investigation · floor {q.floor}</button>
    </>:ready&&q.found!==undefined?<div className="case-choices">
      {(Object.keys(options) as Choice[]).map(c=>
        <button className="btn" key={c} onClick={()=>act(t=>respond(t,q.floor,hero.id,c))}>
          <strong>{options[c].label}</strong>
          {preferred(hero)===c&&<span>{hero.name}’s choice</span>}
          <span>{rewardFor(q.floor,c)}</span>
          <small>{caseTrust(town,hero,c).label}{choiceEffect(town,hero,c)}</small>
        </button>)}
    </div>:null}
    <details><summary>Field notes · {q.history.length}</summary>
      <ol>{q.history.map((v,i)=><li key={i}>{v}</li>)}</ol>
    </details>
  </article>;
}
