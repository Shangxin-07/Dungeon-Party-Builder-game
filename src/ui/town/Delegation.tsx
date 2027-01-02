import {useMemo} from "react";
import {Reserves} from "./Reserves";
import {coverWords} from "../../sim/town/benchCover";
import {SpendingForecast} from "./SpendingForecast";
import {stockRecipes,maxStockTarget,type Production} from "../../sim/town/production";
import {freightBatches} from "../../sim/town/freightPlan";
import {benches,costWords,recipeWords,workshopIds} from "../../sim/town/workshops";
import {orderBudget,orderHold,orderPlan,ordersFor,runNow,setOrders,supplies,validOrders,type Orders} from "../../sim/town/delegation";
import type {TownState} from "../../sim/town";
import {Fold,showFold} from "../Fold";
import {ItemIcon} from "../art/Icon";
import {ix} from "../game";
import type {Act} from "./shared";
import "./delegation.css";

// Raw strings keep temporarily empty number fields editable across navigation.
export type DelegationDraft={
  repairBuildings?:boolean;coverQueues?:boolean; production:Production; wear:Orders["wear"]; reserve:string; limit:string; weekly:string;
  protectWeek:boolean; holdDebt:boolean; holdSiege:boolean; counts:Record<string,string>;
};
type Props={town:TownState;act:Act;edits?:DelegationDraft;change:(value?:DelegationDraft)=>void};
export function delegationStatus(t:TownState){
  const o=ordersFor(t);
  if(!o)return "Off";
  if(o.paused)return "Paused";
  if(o.skipDay===t.day)return "Skipped today";
  const hold=orderHold(t,o);
  if(hold)return "On hold · "+hold;
  if(o.skipDay===t.day+1)return "Skipping tomorrow";
  if(o.coverQueues&&!o.repairBuildings&&!o.wear&&!Object.keys(o.production??{}).length&&!Object.values(o.targets).some(Boolean))return "Daily bench cover";
  const funds=orderBudget(ix,t,o);
  if(!funds.available)return funds.constraint+" · no gold available";
  return o.limit===undefined?"Daily":"Up to "+o.limit+" gold/day";
}

export function Delegation({town,act,edits,change}:Props){
  const saved=useMemo(()=>ordersFor(town),[town]);
  return <Fold id="delegation" title="Delegation" summary={edits?"Unsaved changes · "+delegationStatus(town):delegationStatus(town)}>
    <Reserves town={town} act={act}/>
    <Desk edits={edits} change={change} town={town} act={act} saved={saved}/>
  </Fold>;
}

const number=(s:string)=>/^\d+$/.test(s)?Number(s):NaN;
function Desk({town:t,act,saved,edits,change}:Props&{saved?:Orders}){
  const fields:DelegationDraft=edits??{
    repairBuildings:saved?.repairBuildings,coverQueues:saved?.coverQueues,production:saved?.production??{},wear:saved?.wear??0,reserve:String(saved?.reserve??100),
    limit:saved?String(saved.limit??""):"50",weekly:String(saved?.weekLimit??""),
    protectWeek:!!saved?.protectWeek,holdDebt:!!saved?.holdDebt,holdSiege:!!saved?.holdSiege,counts:{}
  };
  const {production,wear,reserve,limit,weekly,protectWeek,holdDebt,holdSiege,counts}=fields;
  const patch=(value:Partial<DelegationDraft>)=>change({...fields,...value});
  const targets=Object.fromEntries(supplies(ix).map(i=>[i.id,number(counts[i.id]??String(saved?.targets[i.id]??0))]));
  const draft=useMemo<Orders>(()=>({...saved,repairBuildings:fields.repairBuildings,coverQueues:fields.coverQueues,production,wear,protectWeek,holdDebt,holdSiege,
    weekLimit:weekly===""?undefined:number(weekly),reserve:number(reserve),targets,limit:limit===""?undefined:number(limit)}),[saved,edits]);
  const valid=validOrders(ix,draft);
  const configured=!!draft.repairBuildings||!!draft.coverQueues||Object.keys(production).length>0||!!wear||Object.values(targets).some(n=>n>0);
  const changed=!saved||!!saved.repairBuildings!==!!draft.repairBuildings||!!saved.coverQueues!==!!draft.coverQueues||saved.wear!==wear||saved.reserve!==draft.reserve||saved.limit!==draft.limit||
    saved.weekLimit!==draft.weekLimit||!!saved.protectWeek!==protectWeek||!!saved.holdDebt!==holdDebt||!!saved.holdSiege!==holdSiege||
    workshopIds(ix).some(id=>production[id]?.recipe!==saved.production?.[id]?.recipe||production[id]?.target!==saved.production?.[id]?.target)||
    Object.keys(targets).some(id=>targets[id]!== (saved.targets[id]??0));
  const hold=orderHold(t,draft);
  const plan=orderPlan(ix,t,draft,!!hold);
  const freight=freightBatches(ix,t,t.foothold?.delivery?.remaining,production);
  const update=(o?:Orders)=>act(town=>{
    const next=setOrders(ix,town,o);
    change();
    return next;
  });
  const paused=saved?.paused;
  const skipped=saved?.skipDay===t.day;
  return <section className="delegation-desk" aria-label="Daily orders">
    <p>Each morning after pay and arrivals, repair equipped gear at home first, then damaged buildings, then start workshop batches, then buy supplies. Packs stay under your control.</p>
    {edits&&<p role="status" className="warn">Unsaved changes · kept in this slot until you reload. Only saved orders run each morning.</p>}
    {saved&&<div className="order-buttons">
      <button className="btn" disabled={changed} onClick={()=>update({...saved,paused:!paused})}>{paused?"Resume orders":"Pause orders"}</button>
      {!paused&&<button className="btn" disabled={changed} onClick={()=>update({...saved,skipDay:saved.skipDay===t.day+1?undefined:t.day+1})}>
        {saved.skipDay===t.day+1?"Undo skip":"Skip tomorrow"}</button>}
      <button className="btn" disabled={changed} onClick={()=>update()}>Turn off</button>
    </div>}
    {hold&&!paused&&!skipped&&<p className="warn">On hold · {hold}. The forecast respects the hold. The order preview below shows a one-time approval.</p>}
    {valid&&<SpendingForecast town={t} orders={draft} draft={changed&&configured}/>}
    <div className="order-grid">
      <section>
        <h3>Blacksmith</h3>
        <label>Repair at
          <select value={wear} onChange={e=>patch({wear:Number(e.target.value) as Orders["wear"]})}>
            <option value={0}>Off</option><option value={1}>Any wear</option>
            <option value={6}>Worn · 6/12</option><option value={12}>Battered · 12/12</option>
          </select>
        </label>
        {!!wear&&<p>{plan.jobs.length} eligible · Worst wear first</p>}
        {!!wear&&!plan.smith&&<button className="link" onClick={()=>showFold("buildings","building-blacksmith")}>Requires a working Blacksmith →</button>}
        <label className="order-rule"><input type="checkbox" checked={!!fields.repairBuildings} onChange={e=>patch({repairBuildings:e.target.checked})}/>
          Start building repairs with gold only</label>
        <h3>Shared budget</h3>
        <label>Daily limit in gold
          <input type="number" min="0" step="1" inputMode="numeric" placeholder="No cap" value={limit} onChange={e=>patch({limit:e.target.value})}/>
        </label>
        <small>Leave blank for no cap. Zero blocks gold costs. Free jobs still use materials.</small>
        <label>Seven-day limit in gold
          <input type="number" min="0" step="1" inputMode="numeric" placeholder="No cap" value={weekly} onChange={e=>patch({weekly:e.target.value})}/>
        </label>
        <small>{plan.weekUsed} gold charged today and over the previous six days. Refunds do not restore this allowance.</small>
        {valid&&draft.weekLimit!==undefined&&<small>{Math.max(0,draft.weekLimit-plan.weekUsed)} gold left under this limit.
          {plan.nextExpiry&&" Oldest charge drops out on day "+plan.nextExpiry+"."}</small>}
        <label>Minimum gold to keep
          <input type="number" min="0" step="1" inputMode="numeric" value={reserve} onChange={e=>patch({reserve:e.target.value})}/>
        </label>
        <p>Always protect {plan.payroll} gold for payroll and arrears, including your kit reserve.</p>
        <label className="order-rule"><input type="checkbox" checked={protectWeek} onChange={e=>patch({protectWeek:e.target.checked})}/>
          Protect a full week of roster wages, arrears and upkeep ({plan.weekReserve} gold)</label>
        <h3>Automatic holds</h3>
        <small>Stop all new orders, including material-only batches. Resume automatically when clear. Paid jobs continue.</small>
        <label className="order-rule"><input type="checkbox" checked={holdDebt} onChange={e=>patch({holdDebt:e.target.checked})}/>While shares are unpaid</label>
        <label className="order-rule"><input type="checkbox" checked={holdSiege} onChange={e=>patch({holdSiege:e.target.checked})}/>While a siege is pending</label>
      </section>
      <section>
        <h3>Store room targets</h3>
        <p>Zero turns an item off. Surplus stays in store.</p>
        {plan.lines.map(l=><label key={l.item.id}>
          <span><ItemIcon id={l.item.id} size={24}/> {l.item.name}
            <small>{l.have} stored · {l.queued>0&&l.queued+" in production · "} {l.price} gold each</small>
            {!l.available&&<small className={l.need?"warn":""}>Unavailable · {l.item.id==="bandages"||l.item.id==="healing-potion"?"Market":"Apothecary"+(l.item.id==="greater-healing-potion"?" level 2":"")}</small>}
            {l.count>0&&<small className="good">Buy {l.count} · {l.price*l.count} gold</small>}
          </span>
          <input aria-label={l.item.name+" target"} type="number" inputMode="numeric" min="0" max="99" step="1"
            value={counts[l.item.id]??String(l.target)} onChange={e=>patch({counts:{...counts,[l.item.id]:e.target.value}})}/>
        </label>)}
      </section>
    </div>
    <button className="btn" onClick={()=>showFold("research","research-heading")}>Research queue · manage separately →</button>
    {t.parties.length>1&&<button className="btn" onClick={()=>showFold("parties-on-file","parties-on-file-heading")}>Review crew rotation →</button>}
    <h3>Workshop standing orders</h3>
    <label><input type="checkbox" checked={!!fields.coverQueues} onChange={e=>patch({coverQueues:e.target.checked})}/> Cover stalled queues with idle settlers</label>
    <p>Each morning, assign one free settler per unstaffed queue with parts ready. Specialists go first. No heroes, apprentices or teachers move. Cover ends when the queue empties or waits for parts. Pausing stops new assignments.</p>
    <p>Choose one recipe per workshop. Each staffed workshop with an empty queue starts one whole batch below target, in the order shown. Queued output counts towards both workshop and shopping targets. Pausing stops new orders. Paid work continues.</p>
    <div className="order-grid">
      {workshopIds(ix).map(id=>{
        const options=stockRecipes(ix,id);
        if(!options.length)return null;
        const name=ix.building(id).name;
        const rule=production[id];
        const line=plan.production.find(p=>p.id===id);
        const load=freight.find(b=>b.shop===id);
        return <section key={id}>
          <h3>{name}</h3>
          <label>Recipe
            <select aria-label={name+" recipe"} value={rule?.recipe??""} onChange={e=>{
              const next={...production};
              const r=options.find(r=>r.id===e.target.value);
              if(r)next[id]={recipe:r.id,target:r.count??1};
              else delete next[id];
              patch({production:next});
            }}>
              <option value="">Off</option>
              {options.map(r=><option key={r.id} value={r.id}>{recipeWords(ix,r)} · {costWords(ix,r)}</option>)}
            </select>
          </label>
          {line&&rule&&<>
            <label>Keep in store
              <input aria-label={name+" stock target"} type="number" inputMode="numeric" min="1" max={maxStockTarget} step="1"
                value={Number.isNaN(rule.target)?"":rule.target} onChange={e=>patch({production:{...production,[id]:{...rule,target:number(e.target.value)}}})}/>
            </label>
            <p><ItemIcon id={line.r.makes} size={24}/> {ix.item(line.r.makes).name} · {line.have} stored · {line.queued} queued</p>
            <small>Batch of {line.r.count??1} · {costWords(ix,line.r)}</small>
            <p className={line.stalled?"warn":line.reason?"":"good"}>{line.reason??"Ready to queue one batch"}</p>
            {load?.conflict&&<p className="warn">Floor 5 delivery needs {load.conflict.target} in town · {load.reserve} protected + {load.cargo} to send.
              {" "}<button className="link" onClick={()=>showFold("station","station-freight")}>Review delivery →</button></p>}
            {!changed&&(benches(ix,t,id)
              ?<button className="link" onClick={()=>showFold("workshops","bench-"+id)}>Manage bench →</button>
              :<button className="link" onClick={()=>showFold("buildings","building-"+id)}>Review building →</button>)}
          </>}
        </section>;
      })}
    </div>
    <section className="order-preview" aria-live="polite">
      <h3>{changed?"Draft":"Saved orders"} · {plan.used} gold spent today</h3>
      {!valid?<p className="warn">Use whole numbers. Workshop targets must be 1–99, shop targets 0–99 and gold at least zero.</p>:
        !configured?<p>Choose bench cover, repairs, a workshop recipe or a supply target to begin.</p>:
        paused||skipped?<p>{paused?"Orders paused.":"Today’s shift was skipped."}</p>:<>
          {hold&&<p className="warn">On hold · {hold}. Approving once keeps the hold and all gold limits in place.</p>}
          <strong>At current prices · {plan.cost} gold → {t.gold-plan.cost} left</strong>
          <p>Repairs {plan.crafting} gold · Workshops {plan.workshopGold} gold · Supplies {plan.cost-plan.crafting-plan.workshopGold} gold · Reserve {plan.reserve} gold</p>
          {draft.coverQueues&&<p>Bench cover · {plan.cover.map(c=>coverWords(ix,c)).join(" · ")||"No eligible assignments"}</p>}
          {plan.batches.map(p=><div key={p.id}>{ix.building(p.id).name} · {recipeWords(ix,p.r)} · {costWords(ix,p.r)}</div>)}
          {plan.buildings.map(p=><div key={p.id}>Repair {ix.building(p.id).name} · {p.price} gold</div>)}
          {plan.repairs.map(p=><div key={p.owner+p.slot}>{t.roster.find(h=>h.id===p.owner)?.name} · {ix.item(p.item).name} · {p.price} gold</div>)}
          {plan.reason&&<p className="warn">{plan.reason} prevents further spending.</p>}
          <small>Rechecked each morning. Run now uses today’s remaining allowance.</small>
        </>}
    </section>
    <div className="order-buttons">
      <button className="btn btn-main" disabled={!changed||!valid||!configured} onClick={()=>update(draft)}>{saved?"Save changes":"Enable daily orders"}</button>
      {edits&&<button className="btn" onClick={()=>change()}>Discard changes</button>}
      {saved&&!changed&&<button className="btn" disabled={!plan.cost&&!plan.batches.length&&!plan.cover.length} onClick={()=>act(town=>runNow(ix,town,!!hold))}>{hold?"Approve once":"Run now"} · {plan.cost} gold</button>}
    </div>
    {!!t.delegationLog?.length&&<details><summary>Order history · last {t.delegationLog.length} active {t.delegationLog.length===1?"day":"days"}</summary>
      <small>Gross charges count towards both limits even if you cancel a job for a refund.</small>
      {t.delegationLog.map(l=><p key={l.day}>Day {l.day} · <strong>{l.crafting+l.bought+(l.workshopGold??0)} gold</strong>
        {!!l.repairs&&" · "+l.repairs+" pieces serviced"}
        {l.buildings?.map(id=>" · Repairs to "+ix.building(id).name)}
        {!!l.crafting&&" ("+l.crafting+" gold)"}
        {l.cover?.map(text=>" · "+text)}
        {l.recipes?.map(id=>" · Queued "+recipeWords(ix,ix.recipe(id))+" ("+(ix.recipe(id).gold??0)+" gold)")}
        {Object.entries(l.items).map(([id,n])=>" · "+n+" × "+ix.item(id).name)}</p>)}
    </details>}
  </section>;
}
