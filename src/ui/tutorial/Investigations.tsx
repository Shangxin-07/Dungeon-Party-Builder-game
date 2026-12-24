import { investigationDates, choiceEffect, available, canDiscuss, clues, hearthPages, inheritTrail, needsHeir, openTrails, options, pitch, caseTrust, rewardFor, respond, type Choice } from "../../sim/town/investigations";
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
    {cases.filter(q=>!trailId&&(!floor||q.floor===floor)).sort((a,b)=>Number(!!a.outcome)-Number(!!b.outcome)).map(q=>{
      const h=town.roster.find(x=>x.id===q.owner);
      const clue=clues[q.floor-1]!;
      const ready=h&&canDiscuss(town,h);
      return <section key={q.floor}>
        <strong>{clue[0]} · {ix.floor(q.floor).name}</strong>
        <div>{q.origin} · {investigationDates(q)}{q.origin!==q.name?" · Now with "+q.name:""}</div>
        {q.outcome?<p>{options[q.outcome].label} · {q.reward??options[q.outcome].reward}</p>:
        needsHeir(town,q)?<>
          <p>Choose a successor. The evidence stays with the investigation.</p>
          <div className="speaker-nav">{candidates.map(x=><button key={x.id}
            onClick={()=>act(t=>respond(t,q.floor,x.id,"inherit"))}>Pass to {x.name}</button>)}</div>
          {!candidates.length&&<p>No trained adventurer is fit and home.</p>}
        </>:!h?<p>Waiting for news of {q.name}.</p>:
        q.accepted===undefined?<>
          <p>{q.history[0]}</p>
          <button disabled={!ready} onClick={()=>act(t=>respond(t,q.floor,h.id,"accept"))}>Approve investigation · floor {q.floor}</button>
          <p>Send {h.name} with your next crew when ready. No deadline.</p>
        </>:q.found===undefined?<p>Have {h.name} visit a room on floor {q.floor} and return.</p>:<>
          <p>{clue[1]}</p>
          <p>{h.name} · {pitch(h,town,q)}</p>
          <div className="speaker-nav">{(Object.keys(options) as Choice[]).map(c=>
            <button disabled={!ready} key={c} onClick={()=>act(t=>respond(t,q.floor,h.id,c))}>
              {options[c].label} · {rewardFor(q.floor,c)} · {caseTrust(town,h,c).label}{choiceEffect(town,h,c)}
            </button>)}</div>
        </>}
        {!q.outcome&&h&&!ready&&<p>Decisions wait until {h.name} is back home and able to talk.</p>}
        <details><summary>Field notes</summary>{q.history.map((v,i)=><p key={i}>{v}</p>)}</details>
      </section>;
    })}
  </>;
}
