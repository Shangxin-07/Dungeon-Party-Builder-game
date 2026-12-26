import {rosterSize,type TownState} from "../../sim/town";
import {ix} from "../game";
import {showFold} from "../Fold";
import {crewCapacity} from "./rotation";
import {reliefPool,rotationAdvice} from "./rotationAdvice";
import type {Act} from "./shared";

export function RotationPanel({town:t,act}:{town:TownState;act:Act}){
  if(t.parties.length<2)return null;
  if(t.orders.rescue)return <p>Search orders active · Choose a crew manually for this mission.</p>;
  const {rows,next,choices}=rotationAdvice(ix,t);
  const reserves=reliefPool(ix,t);
  const porters=t.roster.filter(h=>h.porter);
  const shared=porters.filter(h=>rows.filter(r=>t.parties[r.slot]!.porters.includes(h.id)).length>1);
  return <section className="rotation-panel" aria-label="Rotation advice">
    <h3>{next?"Next up · "+next.name:"Hold the rotation · review crews"}</h3>
    <small>Saved orders only. Prefer fewer disrupted duties, then the crew waiting longest, then lower fatigue. You decide who goes.</small>
    {!!shared.length&&<p className="warn">Shared porters · {shared.map(h=>h.name).join(", ")}. Wait for them to return or use Temporary changes to leave them off one trip.</p>}
    {rows.map(row=><div className="rotation-row" key={row.slot}>
      <strong>{row.name} · Floor {t.parties[row.slot]!.orders.targetFloor}</strong>
      {!!t.parties[row.slot]!.porters.length&&<div>Porters · {t.parties[row.slot]!.porters.map(id=>porters.find(p=>p.id===id)?.name??"Missing").join(", ")}</div>}
      {!row.blocks.length&&<div>Highest fatigue {row.fatigue} · {row.last?"Last sent day "+row.last:"No recent trip"}</div>}
      {row.blocks.map((b,i)=><div key={i} className="warn">{b}</div>)}
      {row.details.map(d=><div key={d}>{d}</div>)}
      {row.duties.map((d,i)=><div key={i} className="warn">{d}</div>)}
      <button className="link" onClick={()=>showFold("parties-on-file","filed-"+row.slot)}>Review {row.name} →</button>
    </div>)}
    <details><summary>Choose rotation · {choices.some(c=>c.checked)?"Selected crews":"All saved crews"}</summary>
      <p>Tick up to two crews without shared heroes. Clear both to compare all crews.</p>
      {choices.map((c,i)=><label key={i}><input type="checkbox" disabled={!!c.reason} checked={c.checked}
        onChange={()=>act(town=>({...town,rotationPair:c.toggle}))}/>{t.parties[i]!.name}{c.reason&&" · "+c.reason}</label>)}
    </details>
    <details><summary>Reserves · {reserves.length} free heroes · {porters.length} {porters.length===1?"porter":"porters"} on roster</summary>
      <p>{rosterSize(ix,t)-2*crewCapacity(ix,t)} roster places beyond two full crews. Porters share these places. Up to {ix.lib.town.porters.slots} porters can travel with a crew. Trained heroes cannot serve as porters.</p>
      {reserves.map(h=><div key={h.id}>{h.name} · {ix.cls(h.classId).name} · {ix.alignment(h.alignment).name}</div>)}
      <p>Use Temporary changes to add cover for one trip. Bench work and raids can delay recovery.</p>
      <button className="link" onClick={()=>showFold("recruits","recruits-heading")}>Review recruits →</button>
    </details>
  </section>;
}
