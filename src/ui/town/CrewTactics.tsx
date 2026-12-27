import { terrainRoute } from "../../sim/town/terrain";
import type { Hero } from "../../sim/hero";
import { crewTactics, familiarLinks, familiarReturns, formations, signals } from "../../sim/crewTactics";
import { setOrders, type TownState } from "../../sim/town";
import { ix } from "../game";
import type { Act } from "./shared";

export function CrewTactics({town,party,act}:{town:TownState;party:Hero[];act:Act}) {
  const {orders}=town;
  const route=terrainRoute(ix,town);
  const plan=crewTactics(party,orders,familiarLinks(town,town.party));
  const remaining=!plan.ready && Array.from({length:familiarReturns},(_,i)=>i+1)
    .find(n=>crewTactics(party,orders,familiarLinks(town,town.party,n)).ready);
  const choose=(field:"formation"|"signal",value:string)=>act(t=>{
    const next={...t.orders};
    if(!value) delete next[field];
    else if(field==="formation") next.formation=value as keyof typeof formations;
    else next.signal=value as keyof typeof signals;
    return setOrders(ix,t,next);
  });
  return <div className="guild-plan small tactics">
    <details>
      <summary>Formation &amp; shared orders · {plan.regulars.length}/{party.length} regulars</summary>
      <div className="tactics-options">
        <label>Formation
          <select aria-label="Formation" value={orders.formation??""} onChange={e=>choose("formation",e.target.value)}>
            <option value="">Standard</option>
            {Object.entries(formations).map(([key,name])=><option key={key} value={key}>{name}</option>)}
          </select>
          Hold the line gives two or more front heroes +1 armour each. Loose ranks gives the back row +1 evasion while both rows stand.
        </label>
        <label>Shared order
          <select aria-label="Shared order" value={orders.signal??""} onChange={e=>choose("signal",e.target.value)}>
            <option value="">No signal</option>
            {Object.entries(signals).map(([key,name])=><option key={key} value={key}>{name}</option>)}
          </select>
          Call targets gives +1 accuracy. Move on signal gives +1 initiative. Everyone benefits, including substitutes.
        </label>
      </div>
      {route.first<=7 && route.target>=6 && <p>On floors 6–7, Call targets prioritises reachable support enemies. Move on signal disrupts enemy cooperation through round one. Formation counters last only while the required rows stand.</p>}
      <p>At the start of each fight, {plan.required} regulars must be standing to give the signal.
        Each needs {familiarReturns} returns with at least {plan.required-1} other {plan.required===2?"hero":"heroes"} still standing.</p>
      <p>Regulars · {plan.regulars.map(h=>h.name).join(", ") || "None yet"}</p>
      {remaining && <p>Bring this crew home together {remaining===1?"once":remaining+" times"} more to unlock signals.</p>}
    </details>
    <div aria-live="polite">
      {plan.notes.map(note=><div className="good" key={note}>{note}</div>)}
      {plan.blocked.map(note=><div className="warn" key={note}>{note}</div>)}
    </div>
  </div>;
}
