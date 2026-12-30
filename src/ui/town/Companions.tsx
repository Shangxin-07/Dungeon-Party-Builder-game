import {atOdds,makeTime,talkBlock,truceNeeded} from "../../sim/town/bondHistory";
import {coverTerms} from "./rotation";
import {tieBetween,tieText} from "../../sim/ties";
import {describePassives} from "../Heroes";
import {nudgeMorale} from "../../sim/morale";
import {Portrait} from "../art/Portrait";
import {Badge} from "./Alignment";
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

export function Reply({q,act,gold,portrait=false,onPlan=()=>showFold("party","crew-requests")}:{onPlan?:()=>void;q:Request;act:Act;gold:number;portrait?:boolean}) {
  const [confirm,setConfirm]=useState<string>();
  const settlement=quote(q);
  const choose=(choice:"accepted"|"later"|"declined")=>{
    act(t=>answer(t,q.id,choice));
    if (portrait && choice==="accepted") onPlan();
  };
  if (q.state==="apart") return <div className="row-buttons">
    <span className="small">Repair or settlement · 0 trust · {q.joint?"Both will quit":q.mayLeave?"Ignore and lose this hero":"Ignore −1 trust"}</span>
    {q.advocate&&!q.extended&&<button className="link small" disabled={gold<20} onClick={()=>act(t=>negotiateTime(t,q.id))}>Negotiate with {q.advocate} · 20 gold for 2 days</button>}
    {!q.repair ? <button className="btn btn-main small" onClick={()=>choose("accepted")}>{portrait?"Apologise & review party":"Apologise"}</button> : portrait && <button className="btn btn-main small" onClick={onPlan}>Plan repair</button>}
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
  const candidate=t.roster.find(h=>h.id===incoming);
  if(!candidate)return;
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
    return [{out,incoming,terms:coverTerms({...t,party},candidate),score,prep,clerk,alignment:alignment.alignment?.name??"Divided"}];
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
      A substitute restarts this morale count. Shared returns for signals still count when the regulars reunite.</p>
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
        {swap && <div><div>{name(swap.incoming)} · {swap.terms}</div><button className="btn small" onClick={()=>act(t=>toggleParty(ix,toggleParty(ix,t,swap.out),swap.incoming))}>
          Swap {name(swap.out)} for {name(swap.incoming)}</button>
          <div>After swap · {swap.alignment} · {swap.prep.front} front · {swap.clerk?"cleric":"no cleric"} · {swap.prep.supplies} heals · {swap.prep.guard} on guard · {swap.prep.walls} defence</div></div>}
        <div className="row-buttons">{[q.who,q.friend].filter(id=>!ids.includes(id)).map(id=>
          <button key={id} className="link small" onClick={()=>act(t=>toggleParty(ix,t,id))}>
            Add {town.roster.find(h=>h.id===id)?.name}</button>)}</div>
        <Reply gold={town.gold} act={act} q={q}/>
      </>}
    </div>;
  })}</>;
}

type MemoryProps={town:TownState;h:Hero;act?:Act};

export function TrustRecord({town,h,act}:MemoryProps) {
  const m=opinion(town,h.id);
  const latest=m.history[0];
  return <>
    <p className="hero-quote">“{thoughts(town,h)}”</p>
    {latest&&<p>Day {latest.day} · {latest.reason} <b className={latest.amount<0?"down":latest.amount?"up":""}>
      {latest.amount>0?"+":""}{latest.amount}</b></p>}
    {m.heard&&<details><summary>Day {m.heard.day} · {m.heard.title}</summary>{m.heard.words}</details>}
    <p className="small">Safe returns beyond floor 1 · {m.safeReturns??0}/5. Earn +1 trust up to +3, at most once in 20 days. Recent service protects against feeling overlooked for ten days.</p>
    <details><summary>Trust history · peak {peakTrust(m)} · low {m.minimum??Math.min(m.score,0)}</summary>
    <p>Repeating a betrayal can reopen an old wound.</p>
    <strong>Guild master · {m.breaches} broken {m.breaches===1?"promise":"promises"}</strong>
    {h.livingInk && <div>Library · Living ink (+1 INT)</div>}
    {h.technique && <div>Library · Fencing guard (+1 attack)</div>}
    {!m.history.length && <p>No history with you yet.</p>}
    {m.history.map((entry,i)=><div key={i}>Day {entry.day} · {entry.reason} ({entry.amount>0?"+":""}{entry.amount})</div>)}
    </details>
    {act&&!town.camp&&<details><summary>Do something kind for {h.name}</summary>
      <p>One gesture a day · +1 trust, +2 morale. Each gesture takes 15 days to feel special again.</p>
      {gestures.map(g=>{
        const why=gestureBlock(town,h.id,g);
        return <div key={g.key}><button className="link small" disabled={!!why}
          onClick={()=>act(t=>kindness(ix,t,h.id,g.key))}>{g.name} · {g.price} gold</button> {why}</div>;
      })}
    </details>}
    {h.memories&&<details><summary>Expedition memories</summary>
      <strong>Last stands · {h.memories.orders} · Friends lost · {h.memories.losses}</strong>
      {!!h.memories.fear&&<p>Shaken · Allow retreat and bring everyone home safely {h.memories.fear} more {h.memories.fear===1?"time":"times"}.</p>}
      {h.memories.recent.map((r,i)=><div key={i}>Day {r.day} · {r.words}</div>)}
    </details>}
  </>;
}

export function Memories({town,h,act}:MemoryProps) {
  const m=opinion(town,h.id);
  const rows=companionsFor(town,h);
  return <details className="guild-plan small">
    <summary>Trust in you · {m.score>0?"+":""}{m.score} · {rows.length} {rows.length===1?"companion":"companions"}</summary>
    <TrustRecord town={town} h={h} act={act}/>
    <Bonds town={town} h={h} act={act} rows={rows}/>
  </details>;
}

export function companionsFor(town:TownState,h:Hero) {
  const bonds=town.companions.bonds[h.id]??[];
  const peers=new Map(town.roster.filter(p=>p.id!==h.id).map(p=>[p.id,p]));
  const known=new Map(peers);
  for(const r of town.settlement?.retired??[])known.set(r.hero.id,r.hero);
  const ties=new Map([...known].map(([id,p])=>[id,tieBetween(ix,h,p)]));
  const byId=new Map(bonds.map(b=>[b.id,b]));
  const ids=new Set([...byId.keys(),...[...ties.keys()].filter(id=>ties.get(id))]);
  return [...ids].map(id=>({id,peer:peers.get(id),tie:ties.get(id),bond:byId.get(id)}))
    .sort((a,b)=>Number(!!b.tie)-Number(!!a.tie)||(b.bond?.last??0)-(a.bond?.last??0));
}

// Show the pair in isolation. A third crewmate can change who provides cover.
export function together(town:TownState,h:Hero,peer:Hero,tie=tieBetween(ix,h,peer)) {
  const effects:string[]=[];
  const passives=tie?.tie.passives;
  if(passives?.length)effects.push(describePassives(passives)+" each at fight start");
  else {
    const {cover}=crewPlan(ix,town,[h.id,peer.id]);
    if(cover[h.id]===peer.id)effects.push("+1 evasion for "+h.name+" from cover");
  }
  const morale=tie?.tie.morale;
  if(morale){
    const amount=nudgeMorale(ix,{...h,moraleLog:[]},morale.amount,morale.reason,town.day);
    const sign=(n:number)=>n>0?"+"+n:String(n);
    effects.push(sign(amount)+" morale on return"+(amount!==morale.amount?" ("+sign(morale.amount)+" base)":""));
  }
  return effects;
}

export function Bonds({town,h,act,rows=companionsFor(town,h),visit}:MemoryProps & {
  rows?:ReturnType<typeof companionsFor>;visit?:(id:string)=>void
}) {
  if(!rows.length)return <p>No ties or shared expeditions yet.</p>;
  return <>{rows.map(({id,peer,tie,bond:b})=>{
    const memorial=!peer&&town.memorial.find(m=>m.heroId===id);
    const retired=town.settlement?.retired.find(r=>r.hero.id===id);
    const estranged=b?.relationship==="estranged";
    const canTalk=estranged&&peer&&!b.truce&&!!act;
    const reason=canTalk?talkBlock(town,h,peer):undefined;
    const label=[tie?.tie.name,b?.close&&b.relationship==="friends"?"Old friends":b?.relationship].filter(Boolean).join(" · ")||(b?.social&&!b.returns?"Acquaintance":"Crewmate");
    const effects=peer?together(town,h,peer,tie):[];
    return <details className="bond-entry" key={id}>
      <summary>
        <span className="bond-person">
          {(peer||retired)&&<Portrait hero={peer??retired!.hero} size={42}/>}
          <span><strong>{peer?.name??retired?.hero.name??b?.name}</strong> {peer&&<Badge hero={peer} mini/>}
            <small>{label}{b&&trust(b)>=2?" · trusted":""}
              {b?.returns?" · "+b.returns+(b.returns===1?" return":" returns"):""}
              {memorial?" · "+memorial.fate+" day "+memorial.day:retired?" · retired as "+retired.role:!peer?" · absent":""}
            </small>
            {retired?.reunion?.visitor===h.id&&<small>Visited day {retired.reunion.day} · {retired.reunion.text}</small>}
            {b&&peer&&atOdds(b)&&<small className="warn">No companion cover · Reconcile {b.truce??0}/{truceNeeded(b)}</small>}
            {effects.map(line=><small className="pair-effect" key={line}>{line}</small>)}
          </span>
        </span>
      </summary>
      {tie&&<p>{tieText(tie)}</p>}
      {!!effects.length&&<p>Fight bonuses require both heroes standing. Morale applies when both come home.
        {!tie?.tie.passives?.length&&" Another companion or tie can replace cover."}</p>}
      {peer&&visit&&<button onClick={()=>visit(id)}>View {peer.name}’s history →</button>}
      {b&&<>
        {b.relationship==="mentor"&&<p>{b.learned?"Mastered "+b.learned:"Lessons together · "+(b.lessons??0)+"/3 successful delves"}</p>}
        {peer&&atOdds(b)&&<p>{b.abandoned?"After desertion, only four safe delves can restore trust.":
          estranged?"They’ve grown apart. Two safe delves together can bring them back.":"Two safe delves together can settle this rivalry."}
          {" "}The whole crew must return. Surveys and retreats don’t count.</p>}
        {canTalk&&<button className="btn" disabled={!!reason} onClick={()=>act(t=>makeTime(t,h.id,id))}>
          Make time to talk · {reason??"Free · counts as the first step"}</button>}
        {b.social&&<>
          <p>Day {b.social.first} · {b.social.firstEvent}</p>
          {b.social.last!==b.social.first&&<p>Day {b.social.last} · {b.social.latest}</p>}
          <p>{town.day-Math.max(b.last,b.social.last)} days since last together · {b.social.tables} shared suppers</p>
          {b.social.reunion&&!b.history?.some(e=>b.social?.reunion==="Day "+e.day+" · "+e.text)&&<p>{b.social.reunion}</p>}
        </>}
        {b.history?.map((e,i)=><p key={i}>Day {e.day} · {e.text}</p>)}
        {b.support&&<p>Day {b.support.day} · {b.support.reason}</p>}
        {b.connection&&<p>Introduced at the Tavern · {b.connection}</p>}
        {!!b.drinks&&<p>Celebrated together · +{b.drinks} trust</p>}
        {!!b.savedOn&&<p>Day {b.savedOn} · helped bring {h.name} home</p>}
        {b.revived&&<p>Day {b.revived.day} · revived {h.name} on floor {b.revived.floor}</p>}
        {!!b.lost&&<p>Day {b.lost} · lost on the expedition</p>}
        {b.floor>0&&<small>Last trip · floor {b.floor}, day {b.last}</small>}
      </>}
    </details>;
  })}</>;
}
