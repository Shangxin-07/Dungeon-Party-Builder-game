import {cagePlan,fare,fortifyPrice,modes,serviceInterval,servicePrice,setCage,shaftRisk,type Mode} from "../../sim/town/cage";
import type {TownState} from "../../sim/town";
import type {Act} from "./shared";

const prices=[1,2,3,4,5].map(n=>fare(n)).join(" / ");
const help:Record<Mode,string>={
  sealed:"The shaft stays locked. New crews walk for free. Existing return bookings stand.",
  operational:"Fares by landing · "+prices+" gold. Overflow gains 1 strength while the shaft is in use.",
  emergency:"Round trip costs 50% more, rounded up. Faster rescue searches and emergency extraction at a landing. Overflow gains 3 strength even when idle.",
  fortified:"Fares by landing · "+prices+" gold. The reinforced gate adds 2 defence and blocks shaft raids."
};
export function Cage({town,act}:{town:TownState;act:Act}){
  const plan=cagePlan(town);
  if(!plan.depth||town.damaged.includes("mine-cage"))return null;
  const service=servicePrice(town);
  return <details className="guild-plan small" id="cage-controls">
    <summary>Mine Cage · floor {plan.depth} · {plan.mode} · {plan.trips}/{serviceInterval} rides since service</summary>
    {modes.map(m=><p key={m}>
      <button disabled={m===plan.mode||m==="fortified"&&!town.cage?.fortified}
        aria-pressed={m===plan.mode} onClick={()=>act(t=>setCage(t,m))}>
        {m==="emergency"?"Emergency readiness":m[0]!.toUpperCase()+m.slice(1)}
      </button>{" "}{help[m]}
    </p>)}
    <p>Tonight · +{shaftRisk(town)} strength if monsters climb. A round trip counts as one ride.
      Riders skip intervening floors in both directions. Monsters there keep breeding.</p>
    <button disabled={!plan.trips||town.gold<service} onClick={()=>act(t=>setCage(t,"service"))}>Service · {service} gold</button>
    {!town.cage?.fortified&&<button disabled={town.gold<fortifyPrice} onClick={()=>act(t=>setCage(t,"fortify"))}>Fortify and switch · {fortifyPrice} gold</button>}
    {plan.blocked&&<p className="warn">{plan.blocked}. New crews will walk.</p>}
  </details>;
}
