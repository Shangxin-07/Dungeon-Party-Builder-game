import { opinion } from "../../sim/town/loyalty";
import { crewPlan, deadlineText, settlePromise, quote, answer, pending, trust, waitingFor, type Request } from "../../sim/town/companions";
import { toggleParty, type TownState } from "../../sim/town";
import type { Hero } from "../../sim/hero";
import { showFold } from "../Fold";
import { ix } from "../game";
import type { Act } from "./shared";

export function Reply({q,act,gold,portrait=false}:{q:Request;act:Act;gold:number;portrait?:boolean}) {
  const settlement=quote(q);
  const choose=(choice:"accepted"|"later"|"declined")=>{
    act(t=>answer(t,q.id,choice));
    if (portrait && choice==="accepted") showFold("party","crew-requests");
  };
  if (q.state==="apart") return <div className="row-buttons">
    {!q.repair ? <button className="btn btn-main small" onClick={()=>choose("accepted")}>Apologise & plan</button> : portrait && <button className="btn btn-main small" onClick={()=>showFold("party","crew-requests")}>Plan repair</button>}
    {settlement!==null && <button className="link small" disabled={gold<settlement} onClick={()=>act(t=>settlePromise(t,q.id))}>Settle for {settlement} gold</button>}
  </div>;
  return <div className="row-buttons">
    {q.proof && <span>Show me you mean it. Send us together.</span>}
    {!q.proof && q.state!=="accepted" && <button className="btn btn-main small" onClick={()=>choose("accepted")}>
      {portrait?"Accept & plan":"Accept"}</button>}
    {q.state==="open" && <button className="link small" onClick={()=>choose("later")}>Later</button>}
    <button className="link small" onClick={()=>choose("declined")}>{q.state==="accepted"?"Cancel promise (−1 trust)":"Decline"}</button>
  </div>;
}

export function CrewRequests({town,act,crew}:{town:TownState;act:Act;crew?:string[]}) {
  const ids=crew??town.party;
  const plan=crewPlan(ix,town,ids);
  const name=(id:string)=>town.roster.find(h=>h.id===id)?.name;
  const pairs=Object.entries(plan.cover);
  return <>{!crew && (plan.count>0 || pairs.length>0) && <details className="guild-plan small">
    <summary>{plan.count} completed delves together{plan.boost.length>0?" · +1 morale":""}
      {pairs.length>0?" · Trusted cover (+1 evasion)":""}</summary>
    <p>Every three completed delves, a healthy crew gains 1 morale on its next delve, up to 70.
      A substitute starts a new count. Resting the whole crew keeps it.</p>
    {!!plan.boost.length && <p>Morale boost for {plan.boost.map(name).join(", ")}.</p>}
    {!!pairs.length && <p>{pairs.map(([id,other])=>name(other)+" covers "+name(id)).join(". ")}.
      Both must be standing when the fight begins. Does not stack with other tie effects.</p>}
  </details>}{town.companions.requests.filter(pending).map(q=>{
    const who=town.roster.find(h=>h.id===q.who)?.name ?? town.memorial.find(m=>m.heroId===q.who)?.name;
    const settlement=quote(q);
    const others=town.companions.requests.filter(x=>x!==q && !x.answered && x.friend===q.friend);
    const loyalty=opinion(town,q.who);
    const pause=waitingFor(town,q);
    const together=ids.includes(q.who)&&ids.includes(q.friend);
    if (crew && !ids.includes(q.who) && !ids.includes(q.friend)) return null;
    const status=q.state==="apart"?"Broken promise":q.state==="accepted"?"Promised":q.state==="later"?"Deferred":"Request";
    const split=ids.includes(q.who) && !together;
    const separate=crew && !together;
    return <div className="guild-plan small" key={q.id}>
      <strong>{status} · {who??"Missing hero"} + {q.name}{q.target?" · Aim for floor "+q.target+"+":""}</strong>
      {!crew && <div className="muted">Trust in you {loyalty.score>0?"+":""}{loyalty.score}
        {loyalty.breaches>0 && " · Previous breaches "+loyalty.breaches}</div>}
      {!!others.length && <div className="warn">{others.map(x=>name(x.who)).join(", ")} also asked for {q.name}.</div>}
      {q.state==="apart" && !pause && <p className="warn">{deadlineText(q,town.day)}</p>}
      {!crew && together && q.target && town.orders.targetFloor<q.target && <p className="warn">Raise the target floor to honour this request.</p>}
      <div className={split&&!pause?"warn":""}>{pause ? "On hold · "+pause : separate ? (split?q.name:who)+" is missing from this crew." : together ?
        "Together in this crew" : split ? q.state==="accepted" ? "Sending now breaks the promise." :
        q.name+" is not in this party." : "For "+who+"’s next trip"}</div>
      {!crew && !pause && <>
        {q.state==="apart" && settlement!==null && town.gold<settlement && <p>Need {settlement-town.gold} more gold to settle.</p>}
        {q.state!=="accepted" && q.state!=="apart" && <div>“{q.reason}”</div>}
        <div className="row-buttons">{[q.who,q.friend].filter(id=>!ids.includes(id)).map(id=>
          <button key={id} className="link small" onClick={()=>act(t=>toggleParty(ix,t,id))}>
            Add {town.roster.find(h=>h.id===id)?.name}</button>)}</div>
        <Reply gold={town.gold} act={act} q={q}/>
      </>}
    </div>;
  })}</>;
}

export function Memories({town,h}:{town:TownState;h:Hero}) {
  const m=opinion(town,h.id);
  const bonds=town.companions.bonds[h.id]??[];
  const sorted=[...bonds].sort((a,b)=>b.last-a.last||trust(b)-trust(a));
  return <details className="guild-plan small">
    <summary>Trust in you · {m.score>0?"+":""}{m.score} · {bonds.length} companions</summary>
    <strong>Guild master · {m.breaches} broken {m.breaches===1?"promise":"promises"}</strong>
    {!m.history.length && <p>No history with you yet.</p>}
    {m.history.map((entry,i)=><div key={i}>Day {entry.day} · {entry.reason} ({entry.amount>0?"+":""}{entry.amount})</div>)}
    {sorted.map(b=><p key={b.id}><strong>{b.name}</strong>
      {trust(b)>=2 ? " · trusted" : ""}
      {b.returns>0 && <><br/>{b.returns} shared {b.returns===1?"return":"returns"}</>}
      {b.savedOn && <><br/>Day {b.savedOn} · helped bring {h.name} home</>}
      {b.revived && <><br/>Day {b.revived.day} · revived {h.name} on floor {b.revived.floor}</>}

      {b.lost && <><br/>Day {b.lost} · lost on the expedition</>}
      <br/><span className="muted">Last trip · floor {b.floor}, day {b.last}</span>
    </p>)}
  </details>;
}
