import { eveningDue, deferEvening, chooseEvening, pauseReason } from "../../sim/town/evenings";
import type { TownState } from "../../sim/town";
import type { Act } from "../town/shared";
import { ix } from "../game";

export function EveningChoices({town,act,answered}:{town:TownState;act:Act;answered?:()=>void}){
  const evening=town.evenings?.pending;
  if(!evening)return null;
  const hero=town.roster.find(h=>h.id===evening.who);
  const unavailable=pauseReason(town,evening);
  return <>
    <div className="muted small">No penalty for passing</div>
    {evening.choices.map((label,i)=>
      <button className="btn small" style={{display:"block",whiteSpace:"normal",textAlign:"left",marginTop:5}}
        key={i} disabled={!!unavailable || (i===0 && town.gold<(evening.cost??0))}
        onClick={()=>{act(t=>chooseEvening(ix,t,evening.day,i));answered?.();}}>
        {label}{i===2 && evening.kind==="tavern" && hero?.alignment==="neutral" && town.outings.length>0 &&
          " · Falling barrels risk +10 fatigue for a returning hero"}</button>)}
    {!unavailable&&town.day<eveningDue(evening)&&<button className="link small" onClick={()=>{
      act(t=>deferEvening(t,evening.day));answered?.();
    }}>Later · tomorrow</button>}
  </>;
}
