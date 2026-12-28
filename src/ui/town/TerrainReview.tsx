import { formationHints } from "../../sim/combat/cooperation";
import { heroSheet, type Hero } from "../../sim/hero";
import { trapSpotChance } from "../../sim/rooms";
import { terrainPlan } from "../../sim/terrain";
import { terrainRoute } from "../../sim/town/terrain";
import type { TownState } from "../../sim/town/state";
import { ix } from "../game";

function drill(town: TownState, crew: Hero[], depth: number) {
  const plan = terrainPlan(ix,depth,crew);
  if (!plan) return null;
  const { rule, role, tool, required, specialists, bearer, matches, names, ready } = plan;
  const stocked = town.stash.find(matches);
  const choices = stocked ? ix.item(stocked).name+" (in store)" : [tool,plan.alternative].filter(Boolean).join(" or ");
  return <div>
    <strong className={ready ? "good" : undefined}>{ready ? "✓ " : ""}{rule.action}</strong>
    {" · "}{rule.benefit}
    <div>{ready ? role+" + "+tool+" · "+names.join(" and ") :
      [specialists.length >= required ? role+" ✓" : "Need "+role,
       bearer ? tool+" ✓" : "Equip "+choices].join(" · ")}</div>
  </div>;
}

export function TerrainReview({town,party}:{town:TownState;party:Hero[]}) {
  const { first, target, wards } = terrainRoute(ix,town);
  const approach = Array.from({length:target-first},(_,i)=>i+first)
    .map(depth=>({depth,content:drill(town,party,depth)})).filter(row=>row.content);
  const destination = drill(town,party,target);
  const scout = party.filter(h=>h.condition==="ok").map(h=>({
    name:h.name, skill:heroSheet(ix,h).skills.scouting ?? 0,
  })).sort((a,b)=>b.skill-a.skill)[0];
  const traps = ix.lib.rooms.filter(r=>r.trap && r.floors[0]<=target && r.floors[1]>=target);
  return <div className="guild-plan small">
    <strong>Floor {target} · {ix.floor(target).name}</strong>
    {destination}
    {formationHints[target] && <div>{formationHints[target]}</div>}
    {target===1 && <div>Scouting spots traps. A Miner’s Lamp adds 8 Scouting to its bearer.</div>}
    {target===5 && !wards.length && <div className="good">✓ Library research breaks the Foreman’s ward.</div>}
    {wards.map(line=><div key={line} className="warn">{line}</div>)}
    <details>
      <summary>Terrain &amp; traps{scout ? " · "+scout.name+" · "+scout.skill+" Scouting" : ""}</summary>
      {ix.floor(target).ground?.description}
      {scout && traps.length>0 && <p>Chance to spot each trap with {scout.name} on watch
        {traps.map(room=><span key={room.id}> · {room.name} {Math.round(100*trapSpotChance(scout.skill,room.trap!.hidden))}%</span>)}
      </p>}
      {approach.map(({depth,content})=><div key={depth}><strong>On the way · Floor {depth}</strong>{content}{formationHints[depth]}</div>)}
      {(approach.length>0 || destination) && <p>Any crew member can wear the kit. Everyone needed must be standing at the start of the fight. Duplicate items give no extra crew bonus.</p>}
    </details>
  </div>;
}
