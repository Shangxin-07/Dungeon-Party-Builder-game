import {latest,relationshipsOf,stages} from "../../sim/town/relationships";
import type {TownState} from "../../sim/town/state";

export function RelationshipHistory({town,id}:{town:TownState;id:string}){
  const rows=relationshipsOf(town,id);
  if(!rows.length)return null;
  return <section className="relationship-history">
    <h3>Relationships over time</h3>
    {rows.reverse().map(r=><details key={JSON.stringify(r.ids)}>
      <summary>{r.names[r.ids[0]===id?1:0]} · {stages[latest(r).stage]}</summary>
      {r.events.map(e=><p key={e.stage}>Day {e.day} · {stages[e.stage]} · {e.text}</p>)}
      {r.strained&&<p>They’ve been arguing. Time together on good terms can still help.</p>}
    </details>)}
    <p>They decide together whether to take the next step. Either can choose to leave.</p>
  </section>;
}
