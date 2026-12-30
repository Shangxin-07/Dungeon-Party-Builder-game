import {familyOptions,pendingPlan,startFamily} from "../../sim/town/births";
import {relationshipsOf,latest} from "../../sim/town/relationships";
import type {TownState} from "../../sim/town/state";
import type {Act} from "./shared";

export function FamilyPlans({town,id,act}:{town:TownState;id:string;act?:Act}){
  return <>{relationshipsOf(town,id).map(r=>{
    const active=town.familyPlans?.find(p=>pendingPlan(p)&&p.ids[0]===r.ids[0]&&p.ids[1]===r.ids[1]);
    if(active)return <p key={active.started}>{active.carrying?
      r.names[r.ids.indexOf(active.carrying)]+" is expecting a baby":"Adoption pending"} · day {active.due}</p>;
    if(!act||latest(r).stage!=="married")return null;
    const options=familyOptions(town,r);
    if(!options)return <p key={r.ids.join("/")}>Family plans are on hold. Both adults must be available, married for 90 days and at least two years past the last arrival.</p>;
    return <div className="guild-plan" key={r.ids.join("/")}>
      <strong>Family plans · {r.names.join(" and ")}</strong>
      <p>Optional. One plan at a time, then two years before another.</p>
      {options.carrying&&<button className="btn small" onClick={()=>act(t=>startFamily(t,r.ids,"birth"))}>
        Support a pregnancy · {r.names[r.ids.indexOf(options.carrying)]} · 280 days</button>}{" "}
      <button className="btn small" onClick={()=>act(t=>startFamily(t,r.ids,"adoption"))}>Apply to adopt · 90 days</button>
    </div>;
  })}</>;
}
