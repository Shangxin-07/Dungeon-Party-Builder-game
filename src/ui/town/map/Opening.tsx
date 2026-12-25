import { inCampClass } from "../../../sim/hero";
import { materialsShort, retainerBill, underConstruction, type TownState } from "../../../sim/town";
import { shiftBoard } from "../../../sim/town/story";
import { showFold } from "../../Fold";
import { ix } from "../../game";
import { costWords } from "./cost";

export function campSites(t: TownState) {
  if (!t.camp) return [];
  const unlock = ix.lib.opening.unlock;
  return [...new Set(["gate", "palisade", ...Object.keys(unlock)])].map(id => {
    const def = ix.building(id);
    const level = unlock[id] ?? 1;
    const next = def.levels[level - 1]!;
    const standing = (t.buildings[id] ?? 0) >= level;
    const work = underConstruction(t,id);
    const missing = [next.cost > t.gold ? (next.cost - t.gold)+" gold" : "", materialsShort(ix,t,next.materials)]
      .filter(Boolean).join(" and ");
    const status = work
      ? (work.repair ? "Repair" : "Building")+" · "+work.daysLeft+" workday"+(work.daysLeft===1?"":"s")+" left"
      : t.damaged.includes(id) ? "Damaged · Review repairs"
      : standing ? "Built" : costWords(next.cost,next.materials)+" · "+(missing?"Short of "+missing:"Ready to build");
    return {id,name:def.name,required:!!unlock[id],standing,work,status};
  });
}

export function CampPlan({town}:{town:TownState}){
  const sites=campSites(town);
  const required=sites.filter(s=>s.required);
  return <div className="camp-plan">
    <strong>Open the guild · {required.filter(s=>s.standing).length} of {required.length} built</strong>
    {sites.map(s=><button className="btn" key={s.id}
      onClick={()=>showFold("buildings","building-"+s.id)}>
      <strong>{s.name}{s.required?"":" · Optional"}</strong>
      <span>{s.status} →</span>
    </button>)}
  </div>;
}

export function OpeningDay({town}:{town:TownState}){
  if(town.camp||town.guildOpened!==town.day)return null;
  const lines=shiftBoard(town);
  const miners=town.roster.filter(h=>inCampClass(ix,h));
  return <section className="opening-day" aria-label="The guild opens">
    <h3>The guild opens · Day {town.day}</h3>
    {lines.length>1&&<blockquote>{town.firstShift!.map(h=>h.name).join(" · ")}<br/>{lines[1]}</blockquote>}
    <p>The wagons brought weapons, armour and potions. The seam has closed. Retainers now cost {retainerBill(ix,town)} gold a day.</p>
    <button onClick={()=>showFold("roster","roster-heading")}>
      {miners.length?"Choose classes for "+miners.length+" miner"+(miners.length===1?"":"s"):"Review equipment"} →
    </button>
  </section>;
}
