import { answer, pending, trust, waitingFor, type Request } from "../../sim/town/companions";
import { toggleParty, type TownState } from "../../sim/town";
import type { Hero } from "../../sim/hero";
import { showFold } from "../Fold";
import { ix } from "../game";
import type { Act } from "./shared";

export function Reply({q,act,portrait=false}:{q:Request;act:Act;portrait?:boolean}) {
  const choose=(choice:"accepted"|"later"|"declined")=>{
    act(t=>answer(t,q.id,choice));
    if (portrait && choice==="accepted") showFold("party","crew-requests");
  };
  return <div className="row-buttons">
    {q.state!=="accepted" && <button className="btn btn-main small" onClick={()=>choose("accepted")}>
      {portrait?"Accept & plan":"Accept"}</button>}
    {q.state==="open" && <button className="link small" onClick={()=>choose("later")}>Later</button>}
    <button className="link small" onClick={()=>choose("declined")}>{q.state==="accepted"?"Cancel promise":"Decline"}</button>
  </div>;
}

export function CrewRequests({town,act,crew}:{town:TownState;act:Act;crew?:string[]}) {
  const ids=crew??town.party;
  return <>{town.companions.requests.filter(pending).map(q=>{
    const who=town.roster.find(h=>h.id===q.who)?.name ?? town.memorial.find(m=>m.heroId===q.who)?.name;
    const pause=waitingFor(town,q);
    const together=ids.includes(q.who)&&ids.includes(q.friend);
    if (crew && !ids.includes(q.who) && !ids.includes(q.friend)) return null;
    const status=q.state==="accepted"?"Promised":q.state==="later"?"Deferred":"Request";
    const split=ids.includes(q.who) && !together;
    const separate=crew && !together;
    return <div className="guild-plan small" key={q.id}>
      <strong>{status} · {who??"Missing hero"} + {q.name}</strong>
      <div className={split&&!pause?"warn":""}>{pause ? "On hold · "+pause : separate ? (split?q.name:who)+" is missing from this crew." : together ?
        "Together in this crew" : split ? q.state==="accepted" ? "Sending now breaks the promise." :
        q.name+" is not in this party." : "For "+who+"’s next trip"}</div>
      {!crew && !pause && <>
        {q.state!=="accepted" && <div>“{q.reason}”</div>}
        <div className="row-buttons">{[q.who,q.friend].filter(id=>!ids.includes(id)).map(id=>
          <button key={id} className="link small" onClick={()=>act(t=>toggleParty(ix,t,id))}>
            Add {town.roster.find(h=>h.id===id)?.name}</button>)}</div>
        <Reply act={act} q={q}/>
      </>}
    </div>;
  })}</>;
}

export function Memories({town,h}:{town:TownState;h:Hero}) {
  const bonds=town.companions.bonds[h.id];
  if (!bonds?.length) return null;
  const sorted=[...bonds].sort((a,b)=>b.last-a.last||trust(b)-trust(a));
  return <details className="guild-plan small">
    <summary>{h.name}’s companions · {bonds.length}</summary>
    {sorted.map(b=><p key={b.id}><strong>{b.name}</strong>
      {trust(b)>=2 ? " · trusted" : ""}
      {b.returns>0 && <><br/>{b.returns} shared {b.returns===1?"return":"returns"}</>}
      {b.savedOn && <><br/>Day {b.savedOn} · helped bring {h.name} home</>}
      {b.lost && <><br/>Day {b.lost} · lost on the expedition</>}
      <br/><span className="muted">Last trip · floor {b.floor}, day {b.last}</span>
    </p>)}
  </details>;
}
