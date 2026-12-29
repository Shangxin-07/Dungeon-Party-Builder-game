import type {TownState} from "../../sim/town";
import {address,details} from "../../sim/town/civilians";
import {letterGain,contactPlan,reachHome,visitCost} from "../../sim/town/stationLife";
import {dutyMorale,shift,stairWatch,type Duty} from "../../sim/town/stationDuties";
import {askConfirm} from "../Confirm";
import {ix} from "../game";
import type {Act} from "./shared";

export function StationFamily({town,act,id}:{town:TownState;act:Act;id:Duty}){
  const home=town.foothold!.homes![id]!;
  const {life,resident:{hero}}=home;
  if(!life)return null;
  const plan=contactPlan(ix,town,home);
  const p=plan.person;
  const place=p?.life&&details(town,p.life);
  const {off}=shift(town,id);
  const watch=id==="watch"?stairWatch(ix,town):0;
  const cost=watch?"Stair watch off tonight · −"+watch+" defence.":id==="watch"?"No stair watch tonight.":"No extra crew slot today. Normal service continues.";
  async function visit(){
    if(await askConfirm({message:"Give "+hero.name+" a day in town?",
      notes:[visitCost+" gold · "+(town.gold-visitCost)+" left. Up to +18 morale.",cost,
        "Home and job stay below. Next contact in seven days."],ok:"Grant day in town"}))
      act(t=>t===town?reachHome(ix,t,id,"visit"):t);
  }
  return <div className="small">
    <h4>{hero.name} · {hero.alignment}</h4>
    <p>Joined town on day {home.resident.joined} · {life.letters} replies · {life.visits??0} visits</p>
    <p>Permanent home since day {home.day} · <strong className={off?"warn":""}>Morale {hero.morale}</strong></p>
    {p&&<p><b>{p.name}</b> · {p.role} · {plan.status}
      {place?.home&&<><br/>{place.work} · {address(place.home)}</>}</p>}
    {town.foothold?.evacuated?<p>Safe in town</p>:<p>{plan.apart===0?"In touch today":plan.apart+" days since contact"}
      {!!life.isolated&&" · "+life.isolated+" nights cut off"}</p>}
    {life.memories[0]&&<p>{life.memories[0].text}</p>}
    <details><summary>Morale and recent memories</summary>
      <p>After 14 days apart, morale falls weekly. A closed route costs morale every third night instead. Neighbours soften both losses. After 28 nights without a visit, letters help less and homesickness costs morale every fortnight. A day in town restores the full letter bonus. Below {dutyMorale}, residents rest until morale recovers.</p>
      {life.memories.map((m,i)=><p key={i}>Day {m.day} · {m.change>0?"+":""}{m.change} morale · {m.text}</p>)}
    </details>
    <button className="btn" disabled={!!plan.letter} onClick={()=>act(t=>reachHome(ix,t,id,"letter"))}>
      Write to {p?.name??"home"} · free · +{letterGain(town,home)} morale if received today
    </button>
    {life.replyIn?<p>{plan.open?"Reply in ":"Letter paused · "}{life.replyIn} open {life.replyIn===1?"night":"nights"}{!plan.open&&" left"}</p>:
      plan.letter&&<p>{plan.letter}</p>}
    <button className="btn" disabled={!!plan.visit} onClick={visit}>
      {plan.available?"Visit "+p?.name:"Day with the guild"} · {visitCost} gold · +18 morale
    </button>
    {plan.visit&&plan.visit!==plan.letter&&<p>{plan.visit}</p>}
    {!plan.visit&&<p>{cost}</p>}
  </div>;
}
