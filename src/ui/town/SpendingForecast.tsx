import {useMemo} from "react";
import {spendingForecast} from "../../sim/town/spending";
import type {Orders} from "../../sim/town/delegation";
import type {TownState} from "../../sim/town";
import {ix} from "../game";
import "./delegation.css";

export function SpendingForecast({town,orders,draft=false}:{town:TownState;orders?:Orders;draft?:boolean}){
  const nights=useMemo(()=>spendingForecast(ix,town,orders),[town,orders]);
  const sum=(key:"taxes"|"receipt"|"income"|"charter"|"road"|"wages"|"arrears"|"fees"|"repairs"|"workshops"|"supplies")=>nights.reduce((s,n)=>s+n[key],0);
  const missed=nights.find(n=>n.short);
  return <section className="spending-forecast" aria-label="Seven-night forecast">
    <h3>Next seven nights{draft?" · Draft":""}</h3>
    <strong>{town.gold} gold now → {nights.at(-1)!.balance} on day {town.day+7}</strong>
    {sum("taxes")>0&&<p>Taxes and market days +{sum("taxes")} gold at today’s population.</p>}
    {sum("income")>0&&<p>Expected household fees +{sum("income")} gold if workers remain available.</p>}
    {sum("road")>0&&<p>Overland returns +{sum("road")} gold including cargo reimbursement, after crew shares.</p>}
    {sum("charter")>0&&<p>Town contract +{sum("charter")} gold at projected staffing.</p>}
    {sum("receipt")>0&&<p>Guaranteed contract receipts +{sum("receipt")} gold. Any upside is excluded.</p>}
    <p>Wages due {sum("wages")} · Arrears paid {sum("arrears")} · Upkeep paid {sum("fees")}</p>
    <p>Repairs {sum("repairs")} · Workshop orders {sum("workshops")} · Supplies {sum("supplies")}</p>
    {missed&&<p className="warn">First pay shortfall · Day {missed.day} · {missed.short} gold short</p>}
    <details><summary>Nightly breakdown</summary>
      <small>Each night includes pay and upkeep, then the following morning’s orders. Assumes current buildings and staffing, scheduled returns and no other income, haul shares, raids or gear wear. Overdue crews stay away in this estimate.</small>
      {nights.map(n=><div key={n.day}>
        <strong>Night {n.day} → Day {n.day+1} · {n.balance} gold left</strong>
        {n.taxes>0&&<div>Taxes +{n.taxes}</div>}
        {n.income>0&&<div>Household fees +{n.income}</div>}
        {n.road>0&&<div>Overland returns after shares +{n.road}</div>}
        {n.charter>0&&<div>Town contract +{n.charter}</div>}
        {n.receipt>0&&<div>Minimum contract payment +{n.receipt}</div>}
        <div>Wages due {n.wages} · Arrears paid {n.arrears} · Upkeep {n.fees}{n.due>n.fees&&" ("+(n.due-n.fees)+" waived)"}</div>
        <div>Repairs {n.repairs} · Workshop orders {n.workshops} · Supplies {n.supplies}</div>
        {!!n.short&&<div className="warn">Pay short by {n.short} gold</div>}
        {n.reason&&<div className="warn">{n.reason}</div>}
      </div>)}
    </details>
  </section>;
}
