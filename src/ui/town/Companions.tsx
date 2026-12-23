import {thoughts} from "../../sim/town/leave";
import {gestures,gestureBlock,kindness} from "../../sim/town/kindness";
import { useState } from "react";
import { partyAlignment } from "../../sim/alignment";
import { preparation } from "./advice";
import { opinion,peakTrust } from "../../sim/town/loyalty";
import { negotiateTime, crewPlan, deadlineText, settlePromise, quote, answer, pending, trust, waitingFor, type Request } from "../../sim/town/companions";
import { toggleParty, type TownState } from "../../sim/town";
import type { Hero } from "../../sim/hero";
import { showFold } from "../Fold";
import { ix } from "../game";
import type { Act } from "./shared";

export function Reply({q,act,gold,portrait=false}:{q:Request;act:Act;gold:number;portrait?:boolean}) {
  const [confirm,setConfirm]=useState<string>();
  const settlement=quote(q);
  const choose=(choice:"accepted"|"later"|"declined")=>{
    act(t=>answer(t,q.id,choice));
    if (portrait && choice==="accepted") showFold("party","crew-requests");
  };
  if (q.state==="apart") return <div className="row-buttons">
    <span className="small">Repair or settlement · 0 trust · {q.joint?"Both will quit":q.mayLeave?"Ignore and lose this hero":"Ignore −1 trust"}</span>
    {q.advocate&&!q.extended&&<button className="link small" disabled={gold<20} onClick={()=>act(t=>negotiateTime(t,q.id))}>Negotiate with {q.advocate} · 20 gold for 2 days</button>}
    {!q.repair ? <button className="btn btn-main small" onClick={()=>choose("accepted")}>Apologise & review party</button> : portrait && <button className="btn btn-main small" onClick={()=>showFold("party","crew-requests")}>Plan repair</button>}
    {settlement!==null && (confirm===q.id ? <>
      <button className="btn small" disabled={gold<settlement} onClick={()=>act(t=>settlePromise(t,q.id))}>Pay {settlement} · {gold-settlement} gold left</button>
      <button className="link small" onClick={()=>setConfirm(undefined)}>Back</button></>:
      <button className="link small" disabled={gold<settlement} onClick={()=>setConfirm(q.id)}>Settle for {settlement} gold</button>)}
  </div>;
  return <div className="row-buttons">
    <span className="small">{q.proof?"Show good faith +1 trust · Decline 0":q.state==="accepted"?"Keep +1 trust · Break −5 or worse":"Keep +1 trust · Break −5 or worse · Decline 0"}</span>
    {q.proof && <span>Show me you mean it. Send us together.</span>}
    {!q.proof && q.state!=="accepted" && <button className="btn btn-main small" onClick={()=>choose("accepted")}>
      {portrait?"Accept & plan":"Accept"}</button>}
    {q.state==="open" && <button className="link small" onClick={()=>choose("later")}>Later</button>}
    <button className="link small" onClick={()=>choose("declined")}>{q.state==="accepted"?"Cancel promise (−1 trust)":"Decline"}</button>
  </div>;
}

export function suggestSwap(t:TownState,q:Request) {
  const missing=[q.who,q.friend].filter(id=>!t.party.includes(id));
  if(missing.length!==1 || t.party.length<2 || waitingFor(t,q)) return;
  const incoming=missing[0]!;
  const candidates=t.party.flatMap(out=>{
    if(out===q.who || out===q.friend || t.companions.requests.some(r=>!r.answered &&
        (r.state==="accepted"||r.state==="apart") && (out===r.who||out===r.friend))) return [];
    const party=t.party.map(id=>id===out?incoming:id);
    const team=t.roster.filter(h=>party.includes(h.id));
    const prep=preparation(ix,{...t,party},team);
    const alignment=partyAlignment(ix,team);
    const clerk=team.some(h=>h.classId==="cleric");
    const score=(prep.guard?30:0)+prep.walls*3+(prep.front?18:0)+(clerk?12:0)+
      (prep.front<party.length?4:0)+(alignment.divided?0:6)-alignment.clashing.length*2+
      Math.min(3,prep.supplies)-(t.leader===out?3:0);
    return [{out,incoming,score,prep,clerk,alignment:alignment.alignment?.name??"Divided"}];
  });
  return candidates.sort((a,b)=>b.score-a.score)[0];
}

export function CrewRequests({town,act,crew,all=false}:{town:TownState;act:Act;crew?:string[];all?:boolean}) {
  const ids=crew??town.party;
  const plan=crewPlan(ix,town,ids);
  const name=(id:string)=>town.roster.find(h=>h.id===id)?.name;
  const pairs=Object.entries(plan.cover);
  return <>{!crew && (plan.count>0 || pairs.length>0) && <details className="guild-plan small">
    <summary>{plan.count} completed {plan.count===1?"delve":"delves"} together{plan.boost.length>0?" · +1 morale":""}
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
    const swap=crew?undefined:suggestSwap(town,q);
    const together=ids.includes(q.who)&&ids.includes(q.friend);
    if (!all && !ids.includes(q.who)) return null;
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
        {q.repair && together && town.orders.targetFloor>=(q.target??1) && <strong>This trip can repair the promise on return.</strong>}
        {swap && <div><button className="btn small" onClick={()=>act(t=>toggleParty(ix,toggleParty(ix,t,swap.out),swap.incoming))}>
          Swap {name(swap.out)} for {name(swap.incoming)}</button>
          <div>Suggested · {swap.alignment} · {swap.prep.front} front · {swap.clerk?"cleric":"no cleric"} · {swap.prep.supplies} heals · {swap.prep.guard} on guard · {swap.prep.walls} defence</div></div>}
        <div className="row-buttons">{[q.who,q.friend].filter(id=>!ids.includes(id)).map(id=>
          <button key={id} className="link small" onClick={()=>act(t=>toggleParty(ix,t,id))}>
            Add {town.roster.find(h=>h.id===id)?.name}</button>)}</div>
        <Reply gold={town.gold} act={act} q={q}/>
      </>}
    </div>;
  })}</>;
}

export function Memories({town,h,act}:{town:TownState;h:Hero;act?:Act}) {
  const m=opinion(town,h.id);
  const bonds=town.companions.bonds[h.id]??[];
  const sorted=[...bonds].sort((a,b)=>b.last-a.last||trust(b)-trust(a));
  return <details className="guild-plan small">
    <summary>Trust in you · {m.score>0?"+":""}{m.score} · {bonds.length} companions</summary>
    <p>“{thoughts(town,h)}”</p>
    <div>Peak trust · {peakTrust(m)} · Lowest trust · {m.minimum??Math.min(m.score,0)}. Repeating a betrayal reopens the old wound.</div>
    {act&&!town.camp&&<details><summary>Do something kind for {h.name}</summary>
      <p>One gesture a day · +1 trust, +2 morale. Each gesture takes 15 days to feel special again.</p>
      {gestures.map(g=>{
        const why=gestureBlock(town,h.id,g);
        return <div key={g.key}><button className="link small" disabled={!!why}
          onClick={()=>act(t=>kindness(ix,t,h.id,g.key))}>{g.name} · {g.price} gold</button> {why}</div>;
      })}
    </details>}
    {h.memories&&<>
      <strong>Last stands · {h.memories.orders} · Friends lost · {h.memories.losses}</strong>
      {!!h.memories.fear&&<p>Shaken · Allow retreat and bring everyone home safely {h.memories.fear} more {h.memories.fear===1?"time":"times"}.</p>}
      {h.memories.recent.map((r,i)=><div key={i}>Day {r.day} · {r.words}</div>)}
    </>}
    <strong>Guild master · {m.breaches} broken {m.breaches===1?"promise":"promises"}</strong>
    {h.livingInk && <div>Library · Living ink (+1 INT)</div>}
    {h.technique && <div>Library · Fencing guard (+1 attack)</div>}
    {!m.history.length && <p>No history with you yet.</p>}
    {m.history.map((entry,i)=><div key={i}>Day {entry.day} · {entry.reason} ({entry.amount>0?"+":""}{entry.amount})</div>)}
    {sorted.map(b=><p key={b.id}><strong>{b.name}</strong>
      {trust(b)>=2 ? " · trusted" : ""}
      {b.relationship && " · "+b.relationship}
              {b.relationship==="mentor"&&<span> · {b.learned?"Mastered "+b.learned:"Lessons together · "+(b.lessons??0)+"/3 successful delves"}</span>}
        {b.relationship==="rivals"&&<span> · Reconcile · {b.truce??0}/{b.abandoned?4:2} successful delves together</span>}
      {b.support && <><br/>Day {b.support.day} · {b.support.reason}</>}
{b.connection && <><br/>Introduced at the Tavern · {b.connection}</>}
      {b.drinks && <><br/>Celebrated together · +1 trust</>}
      {b.returns>0 && <><br/>{b.returns} shared {b.returns===1?"return":"returns"}</>}
      {b.savedOn && <><br/>Day {b.savedOn} · helped bring {h.name} home</>}
      {b.revived && <><br/>Day {b.revived.day} · revived {h.name} on floor {b.revived.floor}</>}

      {b.lost && <><br/>Day {b.lost} · lost on the expedition</>}
      {b.floor>0 && <><br/><span className="muted">Last trip · floor {b.floor}, day {b.last}</span></>}
    </p>)}
  </details>;
}
