import type {TownState} from "../../sim/town";
import {fund,offers,type Deal} from "../../sim/town/ventures";
import {owedTotal,retainerBill} from "../../sim/town/read";
import {ix} from "../game";
import type {Act} from "./shared";

export function Ventures({town,act}:{town:TownState;act:Act}){
  const {active,last}=town.ventures??{};
  const reserve=owedTotal(town)+retainerBill(ix,town);
  const prior=last&&offers[last.id];
  const ids:Deal[]=active?[active.id]:["school","ferry","glass"];
  if(!active&&last?.failed)ids.unshift("salvage");
  return <details className="guild-plan">
    <summary>Local enterprises · {active?offers[active.id].name:last?.failed?"Recovery available":"Open for funding"}</summary>
    {last&&prior&&<p>Night {last.day} · {prior.name} returned {last.failed?prior.floor:prior.receipt} gold · {last.failed?"Lost "+(prior.cost-prior.floor):"Earned "+(prior.receipt-prior.cost)} gold</p>}
    <p>Fund one contract at a time. Funds stay committed until settlement before the final night’s pay. After a loss you can take a recovery job for free or choose another offer.</p>
    {ids.map(id=>{
      const o=offers[id];
      const balance=town.gold-o.cost;
      return <section key={id}>
        <h4>{o.name}</h4>
        <p>{o.task}</p>
        <p>{active?"Committed":"Cost"} {o.cost} gold · {o.nights} {o.nights===1?"night":"nights"} · Pays on night {(active?.day??town.day)+o.nights-1}</p>
        <p>{100-o.risk}% chance of {o.receipt} gold back (+{o.receipt-o.cost} profit)
          {o.risk>0&&<> · {o.risk}% chance of {o.floor} gold back (loss of {o.cost-o.floor})</>}</p>
        {!active&&<>
          {balance<0?<p>Need {-balance} more gold.</p>:<p>{balance} gold left · {reserve} due for pay and arrears.</p>}
          {balance>=0&&balance<reserve&&o.cost>0&&<p className="warn">This leaves too little for tonight’s pay.</p>}
          <button className="btn" disabled={balance<0} onClick={()=>act(t=>fund(t,id))}>{o.cost?"Fund for "+o.cost+" gold":"Take recovery job"}</button>
        </>}
      </section>;
    })}
  </details>;
}
