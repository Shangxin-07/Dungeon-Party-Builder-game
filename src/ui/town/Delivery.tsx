import { materialWords,type TownState } from "../../sim/town";
import { conditions } from "../../sim/town/weather";
import { deliveryWait } from "../../sim/town/freight";
import { freightBatches,nextDeparture,raiseFreightTarget,stalledDays,waitingDays } from "../../sim/town/freightPlan";
import { maxStockTarget } from "../../sim/town/production";
import { orderHold } from "../../sim/town/delegation";
import { serviceInterval,servicePrice,setCage } from "../../sim/town/cage";
import { queueBatch } from "../../sim/town/workshops";
import { showFold } from "../Fold";
import { ix } from "../game";
import type { Act } from "./shared";

export function Delivery({town,act}:{town:TownState;act:Act}){
  const station=town.foothold, plan=station?.delivery;
  if(!plan)return null;
  const days=waitingDays(town);
  const winch=plan.route==="cage"&&town.cage?.trips===serviceInterval;
  const price=servicePrice(town);
  const departure=nextDeparture(ix,town);
  const orders=town.delegation;
  const hold=orders&&(orders.paused?"Orders paused":orderHold(town,orders));
  return <section className="scheduled-load" id="station-freight" aria-label="Scheduled delivery">
    <strong>Scheduled · {materialWords(ix,plan.remaining)} · {plan.route==="hand"?"on foot":"by cage"}</strong>
    {!station.shipment&&<>
      <div role="status">
        {days>=stalledDays&&<strong className="warn">No dispatch for {days} days. </strong>}
        {deliveryWait(ix,town)}
        {departure&&<div>Next departure around day {departure} with current staff and supplies.
          {plan.route==="hand"&&<> {conditions(departure).handNote} · due around day {departure+conditions(departure).handDays} if open.</>}
        </div>}
      </div>
      {winch&&(town.damaged.includes("mine-cage")?
        <button className="btn" onClick={()=>showFold("buildings","building-mine-cage")}>Review Mine Cage repairs</button>:
        <div>
          <button className="btn" disabled={town.gold<price||!!town.closed}
            onClick={()=>act(t=>t===town?setCage(t,"service"):t)}>Service winch · {price} gold</button>
          {town.gold<price?" Short of "+(price-town.gold)+" gold.":" "+(town.gold-price)+" gold left after service."}
        </div>)}
      {freightBatches(ix,town).map(b=><div key={b.id}>
        <strong>{ix.item(b.id).name}</strong>
        <div>{b.stock} in town · {b.reserve} to keep · {b.cargo} to send</div>
        <div>{b.gap} more needed · {b.queued} queued</div>
        {b.conflict&&<>
          <div className="warn">Standing target {b.conflict.current} counts protected stock. This delivery needs {b.conflict.target} in town.</div>
          {b.conflict.adjustable?<button className="btn" disabled={!!town.closed}
            onClick={()=>act(t=>t===town?raiseFreightTarget(ix,t,b.id):t)}>
            Raise {ix.building(b.shop).name} target to {b.conflict.target} · keep after delivery
          </button>:<div>Targets stop at {maxStockTarget}. Queue extra batches or review reserves.</div>}
        </>}
        {b.standing!==undefined&&b.queued<b.gap&&
          <button className="link" onClick={()=>showFold("delegation","delegation-heading")}>
            {hold?hold+" · ":""}Review standing order · keep {b.standing} →
          </button>}
        {b.count>0&&<button className="btn" onClick={()=>act(t=>t===town?queueBatch(ix,t,b.shop,b.id,b.count):t)}>
          Queue {materialWords(ix,{[b.id]:b.output})} · costs {materialWords(ix,b.cost)}
        </button>}
        {b.blocked&&<div>{b.blocked}</div>}
        {b.open&&!b.staffed&&<div className="warn">No worker at this bench. Queued jobs will wait.</div>}
        <button className="link" onClick={()=>b.open?showFold("workshops","bench-"+b.shop):showFold("buildings","building-"+b.shop)}>
          {!b.open||b.staffed?"Review":"Check staffing at"} {ix.building(b.shop).name} →
        </button>
      </div>)}
      <button className="link" onClick={()=>{
        const panel=document.querySelector<HTMLDetailsElement>("#foothold .parts-policy");
        if(panel){panel.open=true;panel.querySelector("summary")?.focus();panel.scrollIntoView({block:"center"});}
      }}>Review supply reserves</button>
    </>}
    <button className="btn" onClick={()=>act(t=>({...t,foothold:{...t.foothold!,delivery:undefined,projectReserve:undefined}}))}>Cancel future loads</button>
  </section>;
}
