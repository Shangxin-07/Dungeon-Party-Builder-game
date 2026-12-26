import {useState} from "react";
import {orderPlan,ordersFor,runNow,setOrders,supplies,validOrders,type Orders} from "../../sim/town/delegation";
import type {TownState} from "../../sim/town";
import {Fold,showFold} from "../Fold";
import {ItemIcon} from "../art/Icon";
import {ix} from "../game";
import type {Act} from "./shared";
import "./delegation.css";

type Props={town:TownState;act:Act};
export function delegationStatus(t:TownState){
  const o=ordersFor(t);
  if(!o)return "Off";
  if(o.paused)return "Paused";
  if(o.skipDay===t.day+1)return "Skipping tomorrow";
  if(o.skipDay===t.day)return "Skipped today";
  return o.limit===undefined?"Daily":"Up to "+o.limit+" gold/day";
}

export function Delegation({town,act}:Props){
  const saved=ordersFor(town);
  return <Fold id="delegation" title="Delegation" summary={delegationStatus(town)}>
    <Desk key={JSON.stringify(saved)} town={town} act={act} saved={saved}/>
  </Fold>;
}

const number=(s:string)=>/^\d+$/.test(s)?Number(s):NaN;
function Desk({town:t,act,saved}:Props&{saved?:Orders}){
  const [wear,setWear]=useState(saved?.wear??0);
  const [reserve,setReserve]=useState(String(saved?.reserve??100));
  const [limit,setLimit]=useState(saved?String(saved.limit??""):"50");
  const [counts,setCounts]=useState<Record<string,string>>({});
  const targets=Object.fromEntries(supplies(ix).map(i=>[i.id,number(counts[i.id]??String(saved?.targets[i.id]??0))]));
  const draft:Orders={...saved,wear,reserve:number(reserve),targets,limit:limit===""?undefined:number(limit)};
  const valid=validOrders(ix,draft);
  const configured=!!wear||Object.values(targets).some(n=>n>0);
  const changed=!saved||saved.wear!==wear||saved.reserve!==draft.reserve||saved.limit!==draft.limit||
    Object.keys(targets).some(id=>targets[id]!== (saved.targets[id]??0));
  const plan=orderPlan(ix,t,draft);
  const update=(o?:Orders)=>act(town=>setOrders(ix,town,o));
  const paused=saved?.paused;
  const skipped=saved?.skipDay===t.day;
  return <section className="delegation-desk" aria-label="Daily orders">
    <p>Each morning after pay and arrivals, repair equipped gear at home first, then buy supplies in the order below. Packs stay under your control.</p>
    {saved&&<div className="order-buttons">
      <button className="btn" disabled={changed} onClick={()=>update({...saved,paused:!paused})}>{paused?"Resume orders":"Pause orders"}</button>
      {!paused&&<button className="btn" disabled={changed} onClick={()=>update({...saved,skipDay:saved.skipDay===t.day+1?undefined:t.day+1})}>
        {saved.skipDay===t.day+1?"Undo skip":"Skip tomorrow"}</button>}
      <button className="btn" onClick={()=>update()}>Turn off</button>
    </div>}
    <div className="order-grid">
      <section>
        <h3>Blacksmith</h3>
        <label>Repair at
          <select value={wear} onChange={e=>setWear(Number(e.target.value) as Orders["wear"])}>
            <option value={0}>Off</option><option value={1}>Any wear</option>
            <option value={6}>Worn · 6/12</option><option value={12}>Battered · 12/12</option>
          </select>
        </label>
        {!!wear&&<p>{plan.jobs.length} eligible · Worst wear first</p>}
        {!!wear&&!plan.smith&&<button className="link" onClick={()=>showFold("buildings","building-blacksmith")}>Requires a working Blacksmith →</button>}
        <h3>Shared budget</h3>
        <label>Daily limit in gold
          <input type="number" min="0" step="1" inputMode="numeric" placeholder="No cap" value={limit} onChange={e=>setLimit(e.target.value)}/>
        </label>
        <small>Leave blank for no cap. Zero prevents spending.</small>
        <label>Minimum gold to keep
          <input type="number" min="0" step="1" inputMode="numeric" value={reserve} onChange={e=>setReserve(e.target.value)}/>
        </label>
        <p>Always protect {plan.payroll} gold for payroll and arrears, including your kit reserve.</p>
      </section>
      <section>
        <h3>Store room targets</h3>
        <p>Zero turns an item off. Surplus stays in store.</p>
        {plan.lines.map(l=><label key={l.item.id}>
          <span><ItemIcon id={l.item.id} size={24}/> {l.item.name}
            <small>{l.have} stored · {l.price} gold each</small>
            {!l.available&&<small className={l.need?"warn":""}>Unavailable · {l.item.id==="bandages"||l.item.id==="healing-potion"?"Market":"Apothecary"+(l.item.id==="greater-healing-potion"?" level 2":"")}</small>}
            {l.count>0&&<small className="good">Buy {l.count} · {l.price*l.count} gold</small>}
          </span>
          <input aria-label={l.item.name+" target"} type="number" inputMode="numeric" min="0" max="99" step="1"
            value={counts[l.item.id]??String(l.target)} onChange={e=>setCounts({...counts,[l.item.id]:e.target.value})}/>
        </label>)}
      </section>
    </div>
    <section className="order-preview" aria-live="polite">
      <h3>{changed?"Draft":"Saved orders"} · {plan.used} gold spent today</h3>
      {!valid?<p className="warn">Use whole numbers of zero or more. Stock targets go up to 99.</p>:
        !configured?<p>Choose a repair threshold or set a stock target to begin.</p>:
        paused||skipped?<p>{paused?"Orders paused.":"Today’s shift was skipped."}</p>:<>
          <strong>At current prices · {plan.cost} gold → {t.gold-plan.cost} left</strong>
          <p>Repairs {plan.crafting} gold · Supplies {plan.cost-plan.crafting} gold · Reserve {plan.reserve} gold</p>
          {plan.repairs.map(p=><div key={p.owner+p.slot}>{t.roster.find(h=>h.id===p.owner)?.name} · {ix.item(p.item).name} · {p.price} gold</div>)}
          {plan.reason&&<p className="warn">{plan.reason} prevents further spending.</p>}
          <small>Rechecked each morning. Run now uses today’s remaining allowance.</small>
        </>}
    </section>
    <div className="order-buttons">
      <button className="btn btn-main" disabled={!changed||!valid||!configured} onClick={()=>update(draft)}>{saved?"Save changes":"Enable daily orders"}</button>
      {saved&&changed&&<button className="btn" onClick={()=>{
        setWear(saved.wear);setCounts({});setReserve(String(saved.reserve));setLimit(String(saved.limit??""));
      }}>Discard changes</button>}
      {saved&&!changed&&<button className="btn" disabled={!plan.cost} onClick={()=>act(town=>runNow(ix,town))}>Run now · {plan.cost} gold</button>}
    </div>
    {!!t.delegationLog?.length&&<details><summary>Spending history · last {t.delegationLog.length} active days</summary>
      {t.delegationLog.map(l=><p key={l.day}>Day {l.day} · <strong>{l.crafting+l.bought} gold</strong>
        {!!l.repairs&&" · "+l.repairs+" repaired ("+l.crafting+" gold)"}
        {Object.entries(l.items).map(([id,n])=>" · "+n+" × "+ix.item(id).name)}</p>)}
    </details>}
  </section>;
}
