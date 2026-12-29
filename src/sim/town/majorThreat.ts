import {bossMoves,moveHint} from "../combat/bossMoves";
import { bruteSpecial } from "../ai";
import { encounterGroups } from "../encounter";
import { heartOn } from "../dungeon";
import { coreOrder, isScouting, isSneaking, lairOf } from "../expedition/orders";
import { heroPassives } from "../hero";
import type { Index } from "../library";
import { damageTypes } from "../report";
import { monsterTier } from "../research";
import { shardPlaces } from "../shards";
import { resistance } from "../stats";
import { lairSlain } from "../stealth";
import type { TownState } from "./state";

// Read only the chosen orders and the guild's knowledge, never a rolled trip.
export function majorThreat(ix:Index,t:TownState) {
  const o=t.orders;
  if(o.rescue || isScouting(o) || isSneaking(o)) return;
  const heart=coreOrder(o) ? heartOn(ix,o.targetFloor) : undefined;
  const source=o.bearer ? shardPlaces(ix).get(o.bearer)?.source : undefined;
  const bearer=source?.kind==="bearer" && source.floor===o.targetFloor ? source : undefined;
  const id=lairOf(o);
  const lair=id && !lairSlain(t,id) ? ix.lair(id) : undefined;
  const foe=heart?.guardian ?? bearer?.monster ?? lair?.monster;
  if(!foe) return;
  const def=ix.monster(foe);
  const crew=t.roster.filter(h=>t.party.includes(h.id) && !h.porter && h.condition==="ok");
  const title=heart ? "Shut off the "+heart.stone+" · "+crew.length+(crew.length===1?" hero":" heroes") :
    (bearer?"Challenge ":"Lair · ")+def.name;
  const notes:string[]=[];
  if(heart) {
    const guide=t.story[heart.revealedBy] ? "follow "+heart.guide+" to " : "";
    notes.push("After walking the floor, "+guide+"face "+def.name+". Clear the whole chamber, including any escort, to shut off the heart.");
    if(crew.length<=6) notes.push("A small crew risks heavy losses. Check command before adding reinforcements.");
  } else if(bearer) {
    const levels=crew.reduce((sum,h)=>sum+h.level,0);
    const margin=levels-bearer.stand;
    const exposed=crew.filter(h=>h.level>margin);
    notes.push(levels+"/"+bearer.stand+" conscious levels · checked again at the den. "+
      (margin<0?"Short by "+(-margin)+".":exposed.length===crew.length?"Losing any one hero stops the challenge.":
      exposed.length?"Keep "+exposed.map(h=>h.name).join(", ")+" standing.":margin+" levels to spare."));
  }
  const move=bossMoves[foe];
  if(move){
    notes.push(moveHint(move));
    const front=crew.filter(h=>h.row==="front"&&h.hp>0).length;
    const ready=move.counter==="line"?front>=2:front>0&&crew.some(h=>h.row==="back"&&h.hp>0);
    notes.push(o.formation!==move.counter?"Counter formation not selected.":ready?"Counter ready if the ranks hold.":"Counter selected but the rows cannot support it.");
  }
  const here=t.dungeon.floors[o.targetFloor-1];
  const level=here?.level ?? o.targetFloor;
  const groups=heart && heart.escort>0 && (here?.population ?? 1)>0 ?
    encounterGroups(ix,o.targetFloor,level) : [];
  const possible=new Set(groups.flatMap(g=>g.groups.map(m=>m.monster)));
  for(const m of ix.lib.monsters) {
    if(!m.ward) continue;
    const variant=m.variant && possible.has(m.variant.of) && level>=(m.variant.minLevel ?? 1);
    if(m.id!==foe && !possible.has(m.id) && !variant) continue;
    const tier=monsterTier(ix,t,m.id);
    if(tier>=m.ward.tier) continue;
    if(heart && t.story[heart.revealedBy] && m.name.toLowerCase()===heart.guide.toLowerCase()) {
      notes.push("Even your guide may fight for the old shift. Study "+m.name+" at the Library or its ward can force a retreat.");
      continue;
    }
    notes.push(heart && !tier ?
      "An unknown escort may force a retreat. Gather field reports and study warded foes at the Library." :
      m.name+(heart?" may join the escort. ":". ")+"The crew must flee until the Library studies this foe.");
  }
  const threat=[def.weapon.damageType+" weapon"];
  const abilities=Object.keys(def.abilities??{}).map(id=>ix.ability(id));
  if(def.ai==="brute") {
    for(const a of abilities.filter(bruteSpecial)) threat.push(a.id==="crush"?"breaks armour":a.name);
    if(abilities.some(a=>a.tags.includes("summon"))) threat.push("calls reinforcements");
  } else if(def.ai==="caster") {
    if(abilities.some(a=>a.target==="all-enemies" && a.tags.includes("spell") && a.tags.includes("damage")))
      threat.push("can hit the whole crew");
    if(def.abilities?.mend) threat.push("can heal");
  }
  if(def.triggers?.some(t=>t.effects.some(e=>e.type==="applyStatus" &&
    ix.status(e.status).perTurn?.some(p=>p.type==="heal")))) threat.push("can regenerate after a heavy hit");
  if(def.abilities?.["war-cry"] && heart) threat.push("rallies its escort");
  if(heart || lair) threat.push("enrages at half health");
  if(def.weapon.damageType==="fire" && crew.length) {
    const covered=crew.filter(h=>resistance(heroPassives(ix,h),"fire")>0);
    threat.push(covered.length+"/"+crew.length+" with fire resistance before terrain");
  }
  notes.push(threat.join(" · ")+".");
  if(monsterTier(ix,t,foe)>=2) {
    const weak=def.passives?.flatMap(p=>p.type==="resist" && p.percent<0?[p.damageType]:[])??[];
    if(weak.length) {
      const counters=crew.filter(h=>weak.some(type=>damageTypes(ix,h).has(type)));
      notes.push("Studied · weak to "+weak.join(" or ")+" · "+(counters.map(h=>h.name).join(", ")||"no matching weapons or spells")+".");
    }
  }
  notes.push("HP retreat orders cannot interrupt this fight.");
  return {title,notes};
}
