import { useState } from "react";
import { DERIVED, STATS, type Derived } from "../content/types";
import { heroSheet, type Hero, type ModifierSource } from "../sim/hero";
import { baseDerived } from "../sim/stats";
import { ix } from "./game";
import { DERIVED_LABELS, usesMana } from "./Watch";

const names = {STR:"Strength", DEX:"Dexterity", END:"Endurance", PER:"Perception",
  INT:"Intelligence", WIL:"Willpower", CHA:"Charisma"};
const signed = (n:number) => n > 0 ? "+"+n : String(n);
type Entry = {
  key:string; label:string; title:string; value:number; base:number; formula:string;
  changes:string[]; note?:string; diff?:number;
};

export function attributeGroups(hero:Hero) {
  const trace:ModifierSource[] = [];
  const {stats:s,derived,skills} = heroSheet(ix,hero,trace);
  const changes = (key:string) => trace.flatMap(({source,effect:e}) =>
    (e.type==="modifyStat" && e.stat===key) || (e.type==="modifySkill" && e.skill===key)
      ? [signed(e.amount)+" · "+source] : []);
  const weapon = hero.equipment.weapon ? ix.item(hero.equipment.weapon) : undefined;
  const finesse = weapon?.tags.includes("finesse");
  const base = baseDerived(s,!!weapon?.ranged,finesse);
  const mana = usesMana(hero);
  const stat = (k:keyof typeof s) => k+" "+s[k];
  const aim = stat("DEX")+" + half of "+stat("PER")+" (rounded down)";
  const formulas:Record<Derived,string> = {
    maxHp:"10 + 3 × "+stat("END")+" + "+stat("STR"),
    mana:"2 × "+stat("INT")+" + "+stat("WIL"),
    attack:weapon?.ranged ? "Rounded average of "+stat("DEX")+" and "+stat("PER")
      : finesse ? "Higher of "+stat("STR")+" and "+stat("DEX") : stat("STR"),
    accuracy:aim, evasion:aim, initiative:stat("DEX")+" + "+stat("PER"),
    spellPower:stat("INT"), resist:stat("WIL"), armor:"Before equipment and bonuses",
    carrySlots:"4 + ("+stat("STR")+" + "+stat("END")+") ÷ 5 (rounded down)",
  };
  return [
    STATS.map(k => ({
      key:k,label:k,title:names[k],value:s[k],base:hero.stats[k],formula:"Base for class requirements",
      changes:changes(k),diff:s[k]-hero.stats[k],
      note:"Effective range 1–30. Used for "+[
        ...DERIVED.filter(d => formulas[d].includes(k) && (d!=="mana" || mana)).map(d=>DERIVED_LABELS[d]),
        ...ix.lib.skills.filter(skill=>skill.basedOn.includes(k)).map(skill=>skill.name),
      ].join(", ")+".",
    })),
    DERIVED.filter(k=>k!=="mana" || mana).map(k=>({
      key:k,label:DERIVED_LABELS[k],title:DERIVED_LABELS[k],value:derived[k],base:base[k],
      formula:formulas[k],changes:changes(k),note:"Minimum "+(k==="maxHp"?1:0)+".",
    })),
    ix.lib.skills.map(skill=>{
      const [a,b]=skill.basedOn;
      return {key:skill.id,label:skill.name,title:skill.name,value:skills[skill.id]!,
        base:(s[a]+s[b])*2.5,formula:"("+stat(a)+" + "+stat(b)+") × 2.5",
        changes:changes(skill.id),note:skill.description+" Rounded to a whole number from 0 to 100."};
    }),
  ];
}

function Group({title,entries}:{title:string;entries:Entry[]}) {
  const [key,select]=useState<string>();
  const active=entries.find(e=>e.key===key);
  return <>
    <h3>{title}</h3>
    <div className={title==="Primary stats"?"attribute-grid":"attribute-grid wide"}>
      {entries.map(e=><button key={e.key} aria-expanded={active===e}
        onClick={()=>select(active===e?undefined:e.key)}>
        {e.label}
        <strong>{e.value}{!!e.diff&&<sup className={e.diff>0?"up":"down"}>{signed(e.diff)}</sup>}</strong>
      </button>)}
    </div>
    {active&&<div className="attribute-detail" role="status">
      <strong>{active.title} · {active.value}</strong>
      <div>{active.formula} = {active.base}</div>
      {active.changes.map((line,i)=><div key={i}>{line}</div>)}
      <small>{active.note}</small>
    </div>}
  </>;
}

export function Attributes({hero}:{hero:Hero}) {
  const groups=attributeGroups(hero);
  return <section className="sheet-stats">
    <small>Select a value to see its calculation. Totals include modifiers.</small>
    {["Primary stats","Derived stats","Skills"].map((title,i)=>
      <Group key={title} title={title} entries={groups[i]!}/>)}
  </section>;
}
