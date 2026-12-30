import type { Hero } from "../../sim/hero";
import type { TownState } from "../../sim/town/state";
import { available, inheritTrail, openTrails } from "../../sim/town/investigations";
import { bequest, inheritBrooch } from "../../sim/town/generations";
import type { Act } from "./shared";

export function Inheritance({town,h,act}:{town:TownState;h:Hero;act:Act}) {
  const roots = h.roots;
  if (!roots) return null;
  const gift = bequest(town,h);
  const trail = openTrails(town).find(x=>x.id===roots.sponsor);
  const retired = town.settlement?.retired.find(x=>x.hero.id===roots.sponsor);
  const parent = town.roster.find(x=>x.id===roots.sponsor);
  const memorial = town.memorial.find(x=>x.heroId===roots.sponsor);
  return <section className="guild-plan small">
    <strong>{roots.relation === "daughter" ? "Daughter" : roots.relation === "adopted child" ? "Adopted child" : "Godchild"} of {roots.name}</strong>
    {parent ? " · in the guild" : retired ? " · retired as "+retired.role :
      memorial ? " · "+(memorial.fate==="lost"?"missing":"deceased") : ""}
    <p>“{roots.memory}”</p>
    {h.inherited && <p>{h.inherited.name} · inherited from {roots.name} · +1 {h.inherited.bonus??"attack"}
      {" · "}{h.inherited.trips} trips worn across generations · {h.inherited.kills} kills</p>}
    {gift && <>
      <p>This transfers the original brooch permanently, even if {roots.name} returns from the Temple. Your own trail stays open.</p>
      <button className="btn small" onClick={()=>act(t=>inheritBrooch(t,h.id))}>
        Inherit {gift.name} · +1 {gift.bonus??"attack"}
      </button>
    </>}
    {trail?.canPass && <button className="btn small" disabled={!available(town,h)}
      onClick={()=>act(t=>inheritTrail(t,roots.sponsor,h.id))}>
      Continue {roots.name}’s trail{!available(town,h)?" · must be fit and home":""}
    </button>}
    {trail?.q.heir===h.id && <p>{roots.name}’s trail · {trail.q.stage===3?"completed":"stage "+trail.q.stage+" of 3"}</p>}
  </section>;
}
