import {coverTerms} from "./rotation";
import {commandIssue} from "../../sim/leadership";
import {Portrait} from "../art/Portrait";
import {Badge} from "./Alignment";
import {useState} from "react";
import {dutyChanges} from "../../sim/town/career";
import {describeParty} from "../../sim/alignment";
import {nextCommand,cantLaunch,rosterSize,type TownState} from "../../sim/town";
import {ix} from "../game";
import {showFold} from "../Fold";
import {crewCapacity,trained} from "./rotation";
import {coverDraft,reserveStatus,reliefPool,rotationAdvice} from "./rotationAdvice";
import type {Act} from "./shared";

export function RotationPanel({town:t,act}:{town:TownState;act:Act}){
  const [expanded,expand]=useState(false);
  if(!t.parties.length)return null;
  if(t.orders.rescue)return <p>Search orders active · Choose a crew manually for this mission.</p>;
  const {rows,next,choices}=rotationAdvice(ix,t);
  const reserves=reliefPool(ix,t);
  const porters=t.roster.filter(h=>h.porter);
  const bench=trained(ix,t).filter(h=>!h.untrained&&!t.parties.some(p=>p.heroes.includes(h.id)));
  const shared=porters.filter(h=>rows.filter(r=>t.parties[r.slot]!.porters.includes(h.id)).length>1);
  return <section className="rotation-panel" aria-label="Rotation advice">
    <h3>{next?"Next up · "+next.name:"Hold the rotation · review crews"}</h3>
    <small>Saved orders only. Prefer fewer disrupted duties, then the crew waiting longest, then lower fatigue. You decide who goes.</small>
    {!!shared.length&&<p className="warn">Shared porters · {shared.map(h=>h.name).join(", ")}. Wait for them to return or use Temporary changes to leave them off one trip.</p>}
    <div className="rotation-rows">{rows.map(row=><div className="rotation-row" key={row.slot}>
      <strong>{row.name} · Floor {t.parties[row.slot]!.orders.targetFloor}</strong>
      {!!t.parties[row.slot]!.porters.length&&<div>Porters · {t.parties[row.slot]!.porters.map(id=>porters.find(p=>p.id===id)?.name??"Missing").join(", ")}</div>}
      {!row.blocks.length&&<div>Highest fatigue {row.fatigue} · {row.last?"Last sent day "+row.last:"No recent trip"}</div>}
      {row.blocks.map((b,i)=><div key={i} className="warn">{b}</div>)}
      {row.details.map(d=><div key={d}>{d}</div>)}
      {row.duties.map((d,i)=><div key={i} className="warn">{d}</div>)}
      <button className="link" onClick={()=>showFold("parties-on-file","filed-"+row.slot)}>Review {row.name} →</button>
    </div>)}</div>
    <details><summary>Choose rotation · {choices.some(c=>c.checked)?"Selected crews":"All saved crews"}</summary>
      <p>Tick up to two crews without shared heroes. Clear both to compare all crews.</p>
      {choices.map((c,i)=><label key={i}><input type="checkbox" disabled={!!c.reason} checked={c.checked}
        onChange={()=>act(town=>({...town,rotationPair:c.toggle}))}/>{t.parties[i]!.name}{c.reason&&" · "+c.reason}</label>)}
    </details>
    <details onToggle={e=>expand(e.currentTarget.open)}><summary>Reserves · {reserves.length}/{bench.length} free · {porters.length} {porters.length===1?"porter":"porters"} on roster</summary>
      <p>{rosterSize(ix,t)-2*crewCapacity(ix,t)} roster places beyond two full crews. Porters share these places. Up to {ix.lib.town.porters.slots} porters can travel with a crew. Trained heroes cannot serve as porters.</p>
      <p>{next?"Recommended as saved · "+next.name:"No saved crew recommended today"}. Compare one trip with the ready members of each crew. Choosing a draft replaces your current draft only.</p>
      <div className="reserve-grid">{expanded&&[...bench,...porters].map(h=>{
        const {status,duty,available}=reserveStatus(ix,t,h);
        return <article key={h.id}>
          <Portrait hero={h} size={48}/><strong>{h.name} · {h.porter?"Porter":ix.cls(h.classId).name}</strong> <Badge hero={h}/>
          <div className={available?"":"warn"}>{status}</div><small>{duty}</small>
          {h.porter&&<div>Saved with {t.parties.filter(p=>p.porters.includes(h.id)).map(p=>p.name).join(", ")||"no crew"} · carries loot</div>}
          {available&&rows.map(r=>{
            const draft=coverDraft(ix,t,r.slot,h);
            if(!draft)return null;
            const members=draft.roster.filter(m=>draft.party.includes(m.id));
            const left=t.parties[r.slot]!.heroes.filter(id=>!draft.party.includes(id));
            const why=cantLaunch(ix,draft);
            const issue=commandIssue(nextCommand(ix,draft));
            return <details key={r.slot}><summary>{r.name} · {h.porter?"Add porter":"Cover"}{!h.porter&&" · "+coverTerms(draft,h)}{next===r&&!why&&!issue?" · recommended crew":""}</summary>
              <div>{members.map(m=>m.name).join(", ")}</div>
              {left.length>0&&<div>Left out · {left.map(id=>t.roster.find(m=>m.id===id)?.name??"former member").join(", ")}</div>}
              <div>{describeParty(ix,members)} · {draft.porters.length}/{ix.lib.town.porters.slots} porters</div>
              {[why,issue,...dutyChanges(ix,draft)].filter(Boolean).map((w,i)=><div key={i} className="warn">{w}</div>)}
              <button className="btn" onClick={()=>{act(current=>current===t?draft:current);showFold("party","party-heading")}}>Draft for one trip</button>
            </details>;
          })}
        </article>;
      })}</div>
      <p>Use Temporary changes to add cover for one trip. Bench work and raids can delay recovery.</p>
      <button className="link" onClick={()=>showFold("recruits","recruits-heading")}>Review recruits →</button>
    </details>
  </section>;
}
