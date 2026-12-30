import { Icon } from "./art/Icon";
import {distinctions} from "../sim/distinctions";
import {levelSteps} from "./levelSteps";
import {trainOne} from "./town/trainingPlans";
import { temperament } from "../sim/temperament";
import { priorityText } from "../sim/priorities";
/**
 * Hero personality and progress in town (M5): morale and why it moved,
 * motivation, likes, favourite building, XP, perks, abilities, and the level-up picker.
 * Rules live in src/sim (morale.ts, levels.ts, town/); this only shows them.
 */
import { useState } from "react";
import { STATS, type PassiveEffect, type Stat } from "../content/types";
import { backstoryText } from "../sim/backstory";
import { epithet } from "../sim/moments";
import { tieBetween, tieText } from "../sim/ties";
import { abilityCost, knownAbilities, upcomingAbilities } from "../sim/abilities";
import { classSkills, growthFor, practiceBonus, supportStat } from "../sim/progression";
import { combatClass } from "../sim/combat/base";
import {lessonSkill} from "../sim/town/succession";
import { expeditionRate } from "../sim/town/homecoming";
import { classDepth, heroSheet, type Hero } from "../sim/hero";
import { classOptions, levelIn, xpProgress, type ClassOption } from "../sim/levels";
import { lossFactor } from "../sim/morale";
import { xpBonus, built, chooseLevelClass, chooseLevelUp, standing, type TownState } from "../sim/town";
import { abilityMath, classPreview, milestoneDelay, newClassAbilities, xpOutlook, growthChanges, perkPreview } from "./progressionPreview";
import { ix } from "./game";
import type { Act } from "./town/shared";

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** Why morale moved lately, and how much WIL softens each knock (M9.16: its own piece). */
export function MoraleLog({ hero }: { hero: Hero }) {
  if (!hero.moraleLog.length) return null;
  const steady = Math.round((1 - lossFactor(ix, hero)) * 100);
  return (
    <details className="morale-log small">
      <summary>
        Why morale moved{" "}
        <span className="muted">
          (WIL {steady >= 0 ? `takes ${steady}% off` : `adds ${-steady}% to`} every knock)
        </span>
      </summary>
      <ul>
        {[...hero.moraleLog].reverse().map((n, i) => (
          <li key={i}>
            <span className={n.amount > 0 ? "up" : "down"}>{signed(n.amount)}</span> {n.reason}{" "}
            <span className="muted">
              day {n.since && n.since !== n.day ? `${n.since}–${n.day}` : n.day}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** A tie's line, and what it does when they go down together. */
export function tieLine(t: NonNullable<ReturnType<typeof tieBetween>>): string {
  const parts = [tieText(t).replace(/\.$/, "")];
  if (t.tie.passives?.length) parts.push(`Together: ${describePassives(t.tie.passives)} each`);
  if (t.tie.morale)
    parts.push(`${t.tie.morale.amount > 0 ? "+" : ""}${t.tie.morale.amount} morale a trip`);
  return parts.join(". ");
}

/** Background, temperament, preferences and personal stories. */
export function Personality({ hero, town }: { hero: Hero; town?: TownState }) {
  const fav = ix.building(hero.favourite).name;
  const has = town ? standing(town, hero.favourite) : undefined;
  const story = ix.backstory(hero.backstory);
  const named = epithet(ix, hero);
  return (
    <>
      <section>
        <h3>{story.name}{named && " · "+named}</h3>
        <p>{backstoryText(ix,hero)}</p>
        <small>{describePassives(story.passives)}</small>
        {!!hero.revival&&<p>Raised {hero.revival.count}× · last on day {hero.revival.day}</p>}
      </section>
      <section>
        <h3>{temperament(hero).name}</h3>
        <p>{temperament(hero).description}</p>
        <p>{priorityText(hero)}</p>
      </section>
      <section>
        <h3>Preferences</h3>
        {hero.likes&&<p>Likes {plural(hero.likes)}.</p>}
        {hero.dislikes&&<p>Hates {plural(hero.dislikes)}.</p>}
        <p>Favourite building · {fav}{has===undefined?"":has?" ✓":" (unavailable)"}</p>
      </section>
      {!!hero.moments.length&&<section>
        <h3>Stories</h3>
        {hero.moments.map(id=><details key={id}>
          <summary>{ix.moment(id).name}</summary>{ix.moment(id).text.replaceAll("{hero}",hero.name)}
        </details>)}
      </section>}
    </>
  );
}

export const plural = (tag: string) =>
  ({ holy: "holy magic", fire: "fire magic", staff: "staves", heavy: "heavy gear", axe: "axes" })[tag] ?? `${tag}s`;

export function PerkList({ hero }: { hero: Hero }) {
  if (!hero.perks.length) return null;
  const superseded=new Set(hero.perks.map(id=>ix.perk(id).requiresPerk));
  const active=hero.perks.filter(id=>!superseded.has(id));
  return (
    <details>
      <summary>Perks · {hero.perks.length>6?hero.perks.length+" learned":hero.perks.map(id=>ix.perk(id).name).join(", ")}</summary>
      {active.map(id=>{
        const perk=ix.perk(id);
        const next=ix.lib.perks.find(p=>p.requiresPerk===id);
        let ranks=1;
        for(let prev=perk.requiresPerk;prev;prev=ix.perk(prev).requiresPerk)ranks++;
        return <p key={id}><strong>{perk.name}</strong> · {ranks>1 && ranks+" ranks, each granting "}{perk.description}
          {next&&<small> Next rank from hero level {next.minLevel}.</small>}</p>;
      })}
    </details>
  );
}

/**
 * What the hero can do in a fight, and where each move comes from: their
 * class, the gear in their hands, or a perk. Plus the next class ability.
 */
export function AbilityList({ hero }: { hero: Hero }) {
  const known = knownAbilities(ix, hero);
  const next = upcomingAbilities(ix, hero)[0];
  const {attack,spellPower} = heroSheet(ix, hero).derived;
  return (
    <>
      {!known.length&&<p>Basic attack only</p>}
      {known.map(({ability:a,from})=><details key={a.id}>
        <summary>{a.name} <small>· {from}</small></summary>
        <p>{a.description}</p>
        {abilityMath(a,attack,spellPower).map(line=><p key={line}>{line}</p>)}
        {abilityCost(a)&&<p className="next-ability">{abilityCost(a)}</p>}
      </details>)}
      {next&&<details>
        <summary className="next-ability">Next · {next.ability.name} at {ix.cls(next.classId).name} {next.level}</summary>
        <p>{next.ability.description} {abilityCost(next.ability)}</p>
      </details>}
    </>
  );
}

const signedNum = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** "+4 attack, +10 max HP", from a list of passives. */
export function describePassives(list: readonly PassiveEffect[]): string {
  const label: Record<string, string> = {
    maxHp: "max HP",
    spellPower: "spell power",
    armor: "armour",
  };
  return list
    .map((p) => {
      if (p.type === "modifyStat") return `${signedNum(p.amount)} ${label[p.stat] ?? p.stat}`;
      if (p.type === "modifySkill") return `${signedNum(p.amount)} ${p.skill}`;
      if (p.type === "bonusVsTag") return `+${p.percent}% vs ${p.tag}`;
      return `${p.percent}% ${p.damageType} resist`;
    })
    .join(", ");
}

const tactics: Record<string,string> = {
  fighter:"Targets the biggest threat in reach and can use supplies to save a downed medic.",
  archer:"Picks off enemies with the least HP and favours weapon techniques over spells.",
  caster:"Heals allies below 45% HP, then favours group spells and saves mana for a heal.",
  healer:"Heals allies below 68% HP and favours holy attacks against undead.",
};

function CombatPlan({hero}: {hero:Hero}) {
  const style=combatClass(ix,hero);
  return <p><strong>{style.name} tactics</strong> · {tactics[style.ai] ?? style.blurb}</p>;
}

function ExperienceExample({town,hero}:{town:TownState;hero:Hero}) {
  const floor=town.orders.targetFloor;
  const {base,rate,mentor,coach}=expeditionRate(town,hero,floor);
  const bonus=xpBonus(ix,town);
  const example=Math.round(100*(1+bonus/100)*rate/100);
  return <details>
    <summary>Floor {floor} · 100 base XP → {example} XP</summary>
    <p>If floor {floor} is the deepest reached, each survivor gets {floor*ix.lib.levels.xpPerFloor} XP plus a share of {ix.lib.levels.xpPerPower} XP per point of monster power defeated.</p>
    <p>Town bonus {signed(bonus)}% · Depth rate {base}%</p>
    {coach&&<p>{coach.teacher.name} adds {coach.points} percentage points if both return with this crew.</p>}
    {mentor&&<p>{mentor.name} adds 10 percentage points · {3-(town.records[hero.id]?.lessons??0)} lessons left</p>}
    <small>Going deeper adds 10 percentage points per floor above hero level, up to 20. Outlevelling a floor by more than two levels costs 5 points per extra level, up to 25.</small>
  </details>;
}

function ClassTradeoff({hero,option}:{hero:Hero;option:ClassOption}) {
  const delay=milestoneDelay(hero,option);
  const next=classPreview(hero,option);
  return <>
    <p>{option.cls.blurb}</p>
    <CombatPlan hero={next}/>
    {option.cls.kind==="advanced" && combatClass(ix,next).id!==option.cls.id &&
      <p>The most experienced specialisation sets tactics. The first learned wins a tie.</p>}
    {option.cls.id!==hero.classId && <p>Main class · {ix.cls(next.classId).name}. Keeps current gear and {next.row} row.</p>}
    {delay&&<p><strong>{delay.name}</strong> · {delay.perks.join(" or ")}.
      {delay.later===undefined
        ? " This choice puts it beyond the level cap."
        : " Earliest hero level "+delay.earliest+" → "+delay.later+
          (delay.remaining ? " ("+delay.remaining+" XP from here)." : " (already earned).")}</p>}
  </>;
}

/** What one class level from here gives: stat gains, per-level bonuses, abilities, milestone. */
function levelGains(o: ClassOption,hero:Hero): string {
  const next = o.level + 1;
  const parts = growthChanges(hero,classPreview(hero,o));
  const learns = newClassAbilities(hero, o.cls.id, next).map((a) => a.name);
  if (learns.length) parts.push(`learns ${learns.join(" and ")}`);
  if (o.cls.milestones?.[next]) parts.push(o.cls.milestones[next]!.map(id=>ix.perk(id).name).join(" or "));
  return parts.join(" · ");
}

/**
 * A hero's classes (DESIGN.md §9): each with its level, what depth has
 * given so far, and the next milestone. Then the advanced and combo classes
 * they could grow into, with what's still missing.
 */
export function ClassList({ hero, town }: { hero: Hero; town?: TownState }) {
  if (hero.untrained || hero.porter) return null;
  const opts = classOptions(ix, hero, town ? built(town) : undefined);
  const outlook = xpOutlook(hero);
  const xp = xpProgress(ix,hero);
  const have = opts.filter((o) => o.level).sort((a, b) => b.level - a.level);
  const paths = opts.filter(
    (o) =>
      !o.level &&
      (o.cls.kind ?? "base") !== "base" &&
      Object.keys(o.cls.requires?.classLevels ?? {}).some((id) => levelIn(hero, id)),
  );
  return (
    <>
      <section>
        <h3>Hero level {hero.level}</h3>
        {xp.max ? <p>Maximum level</p> : <>
          <p>{xp.needed-xp.into} XP to level {hero.level+1}</p>
          <progress aria-label="Experience to next level" value={xp.into} max={xp.needed}/>
          <small>{xp.into} / {xp.needed} XP this level</small>
        </>}
        {!xp.max&&<details>
          <summary>XP ahead</summary>
          <p>All classes share one hero level. Switching classes costs the same XP.</p>
          {outlook.map(row=><p key={row.level}>Level {row.level} · {row.remaining} XP away · {row.total} total</p>)}
        </details>}
        <CombatPlan hero={hero}/>
        {!!hero.levelUps.length&&<p>{hero.levelUps.length} waiting · {levelSteps(hero.levelUps[0]!).pending}</p>}
      </section>
      {!!hero.distinctions?.length&&<section>
        <h3>Earned distinctions</h3>
        {hero.distinctions.map(({id,day,deed})=><div key={id}>
          <strong>{distinctions[id].name} · {distinctions[id].bonus}</strong>
          <p>Day {day} · {deed}</p>
        </div>)}
      </section>}
      {have.map(option=>{
        const {cls,level}=option;
        const bonus=describePassives(classDepth(ix,cls.id,level));
        const milestone=Object.keys(cls.milestones??{}).map(Number).filter(l=>l>level).sort((a,b)=>a-b)[0];
        const skill=classSkills[cls.id];
        return <section key={cls.id}>
          <h3>{cls.name} · Level {level}</h3>
          {bonus&&<p>{bonus}</p>}
          {(!xp.max||hero.levelUps.length>0)&&<details>
            <summary>Next class level · {cls.name} {level+1}</summary>
            <p>{levelGains(option,hero)||"No change to totals"}</p>
          </details>}
          {milestone&&<details>
            <summary>Level {milestone} · {cls.milestones![milestone]!.map(id=>ix.perk(id).name).join(" or ")}</summary>
            {cls.milestones![milestone]!.map(id=><p key={id}><strong>{ix.perk(id).name}</strong> · {ix.perk(id).description}</p>)}
          </details>}
          {skill&&<p>{skill} · {level<5?"first bonus at level 5":"+"+Math.min(8,2*Math.floor(level/5))} · +2 every 5 levels to 20</p>}
          {supportStat[cls.id]&&<p>Train {cls.mainStats.join(" / ")} first, then {supportStat[cls.id]} once both reach 30.</p>}
        </section>;
      })}
      {!!paths.length&&<section className="career-paths">
        <h3>Class paths</h3>
        <small>Compare routes before spending a level. Requirements use base stats. Gear and formation stay with the hero.</small>
        <div className="career-grid">
          {paths.map(o=>{
            const {cls}=o;
            const route=Object.entries(cls.requires?.classLevels??{}).map(([id,n])=>ix.cls(id).name+" "+n).join(" + ");
            const available=hero.levelUps.some(up=>!up.classId)||!xp.max;
            return <article key={cls.id}>
              <h4><Icon icon={cls.icon} name={cls.name} size={24}/> {cls.name}</h4>
              <small>{cls.kind==="combo"?"Hybrid":"Specialist"} · {route}</small>
              <p>{cls.blurb}</p>
              <p className={o.ok&&available?"good":"muted"}>{!available?"Hero level cap reached":o.ok?"Requirements met":"Needs "+o.missing.join(", ")}</p>
              <details>
                <summary>Training and abilities · {cls.name}</summary>
                <p>Class growth · {cls.mainStats.join(" / ")} · {classSkills[cls.id]}</p>
                <p>First level with current stats · {levelGains(o,hero)}</p>
                {Object.entries(cls.abilities).map(([id,l])=><p key={id}>Level {l} · {ix.ability(id).name}
                  {!newClassAbilities(hero,cls.id,l).some(a=>a.id===id) && " (already learned)"} — {ix.ability(id).description}</p>)}
                {cls.milestones?.[5]?.map(id=><p key={id}><strong>Level 5 · {ix.perk(id).name}</strong> — {ix.perk(id).description}</p>)}
              </details>
            </article>;
          })}
        </div>
      </section>}
      {town&&<section>
        <h3>Experience & training</h3>
        {town.settlement?.retired.map(r=>r.pupil?.id===hero.id&&<p key={r.hero.id}>
          {r.hero.name} · {lessonSkill(r.hero)} · {r.pupil.lessons}/3 lessons · {r.pupil.result??"Return safely while the workplace is open."}
        </p>)}
        {!xp.max&&<ExperienceExample town={town} hero={hero}/>}
        {Object.entries(hero.practice??{}).map(([skill,days])=><p key={skill}>{skill} +{practiceBonus(days)} · {days}/30 shifts</p>)}
      </section>}
    </>
  );
}

/** Step one of a level-up: which class gets the level. */
function ClassPicker({ hero, town, act }: { hero: Hero; town: TownState; act: Act }) {
  const up = hero.levelUps[0]!;
  const opts = classOptions(ix, hero, built(town));
  const [preview,setPreview]=useState<string>();
  const open = opts.filter((o) => o.ok).sort((a, b) => b.level - a.level);
  const shut = opts.filter(
    (o) =>
      !o.ok &&
      ((o.cls.kind ?? "base") === "base" ||
        Object.keys(o.cls.requires?.classLevels ?? {}).some((id) => levelIn(hero, id))),
  );
  const more = hero.levelUps.length - 1;
  return (
    <div className="levelup">
      <h4>
        Level {up.level}!{" "}
        <span className="muted small">
          Which class gets it? A new class starts at level 1. The highest class sets tactics.
          Ties favour the first learned. Advanced and combo tactics take priority.
          {more ? ` ${more} more level-up${more > 1 ? "s" : ""} after this.` : ""}
        </span>
      </h4>
      <p className="small">Select a class to preview the changes with current gear. Quick training commits immediately.</p>
      {open.some(o=>o.cls.id===hero.classId)&&<button type="button" className="btn" onClick={()=>act(t=>trainOne(t,hero,"preferred"))}>Quick training · Continue {ix.cls(hero.classId).name} and take preferred choices where possible. Choose milestones manually.</button>}
      <div className="offers" role="group" aria-label="Classes">
        {open.map(o=>{
          const next=o.level+1;
          const active=preview===o.cls.id;
          const gains=Object.entries(growthFor(hero,o.cls)).map(([k,n])=>"+"+n+" "+k);
          const hp=heroSheet(ix,classPreview(hero,o)).derived.maxHp-heroSheet(ix,hero).derived.maxHp;
          if(hp)gains.push(signed(hp)+" max HP");
          if(o.cls.milestones?.[next])gains.push("Milestone");
          return <div className="class-choice" key={o.cls.id}>
            <button type="button" className={active?"offer on":"offer"} aria-expanded={active}
              onClick={()=>setPreview(active?undefined:o.cls.id)}>
              <strong>{o.cls.name} {o.level ? `${o.level} → ${next}` : "(new)"}</strong>
              <span className="small muted">{[...gains,"Preview "+(active?"▾":"▸")].join(" · ")}</span>
            </button>
            {active&&<div className="level-preview">
              <strong>{o.cls.name} {next}</strong>
              <ClassTradeoff hero={hero} option={o}/>
              <p>{growthChanges(hero,classPreview(hero,o)).join(" · ")||"No change to current totals"}</p>
              {newClassAbilities(hero,o.cls.id,next).map(a=><p key={a.id}>{a.name} · {a.description}</p>)}
              {o.cls.milestones?.[next]?.map(id=><p key={id}>{ix.perk(id).name} · {ix.perk(id).description}</p>)}
              <button type="button" className="btn btn-main" onClick={()=>act(t=>chooseLevelClass(ix,t,hero.id,o.cls.id))}>
                Commit level to {o.cls.name}
              </button>
            </div>}
          </div>;
        })}
      </div>
      {shut.length ? (
        <p className="small muted">
          Not yet: {shut.map((o) => `${o.cls.name} (needs ${o.missing.join(", ")})`).join("; ")}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Spend the oldest level-up: first the class it goes into (when there's a
 * choice), then one perk from those on offer, and the free point if there is one.
 */
export function LevelUpPicker({ hero, town, act }: { hero: Hero; town: TownState; act: Act }) {
  const up = hero.levelUps[0];
  const [perk, setPerk] = useState<string>();
  const [stat, setStat] = useState<Stat>();
  if (!up) return null;
  if (!up.classId) return <ClassPicker hero={hero} town={town} act={act} />;
  const chosen = perk && up.offers.includes(perk) ? perk : undefined;
  const changes = growthChanges(hero,perkPreview(hero,chosen,stat));
  if(chosen){
    const conditional=ix.perk(chosen).passives.filter(p=>p.type==="resist"||p.type==="bonusVsTag");
    if(conditional.length)changes.push(describePassives(conditional));
  }
  const steps = levelSteps(up);
  const missing = [steps.perk&&!chosen&&"choose a perk",steps.stat&&!stat&&"assign the free point"].filter(Boolean);
  const more = hero.levelUps.length - 1;
  const cls = ix.cls(up.classId);
  const learned = newClassAbilities(hero, cls.id, levelIn(hero, cls.id));
  const milestone = up.offers.some(id=>cls.milestones?.[levelIn(hero,cls.id)]?.includes(id));
  return (
    <div className="levelup">
      <h4>
        Level {up.level}: {cls.name} {levelIn(hero, cls.id)}!{" "}
        <span className="muted small">
          {cls.name} gains are in
          {learned.length
            ? ` and ${hero.name} learns ${learned.map((a) => a.name).join(" and ")}`
            : ""}
          .{" "}
          {more ? ` ${more} more level-up${more > 1 ? "s" : ""} after this.` : ""}
        </span>
      </h4>
      {steps.perk ? <>
        <strong>{milestone ? "Milestone perk" : "Perk"} · {chosen ? ix.perk(chosen).name : "Choose one"}</strong>
      <div className="offers" role="radiogroup" aria-label="Perks on offer">
        {up.offers.map((id) => {
          const p = ix.perk(id);
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={chosen === id}
              className={`offer${chosen === id ? " on" : ""}`}
              onClick={() => setPerk(id)}
            >
              <strong>{p.name}</strong>
              {up.wants === id ? <span className="wish"> {hero.name} wants this</span> : null}
              <span className="small muted">{p.description}</span>
              {p.requiresPerk&&<small>Stacks with {ix.perk(p.requiresPerk).name}</small>}
            </button>
          );
        })}
      </div>
      </> : <p className="good">Perks complete · No new perk this level.</p>}
      {steps.stat ? (
        <label className="stat-point">
          <strong>Free stat point · +1</strong>
          <select
            value={stat ?? ""}
            onChange={(e) => setStat((e.target.value || undefined) as Stat)}
          >
            <option value="">pick a stat…</option>
            {STATS.map((s) => (
              <option key={s} value={s} disabled={hero.stats[s] >= 30}>
                {s} ({hero.stats[s]}){hero.stats[s]>=30?" · capped":""}
              </option>
            ))}
          </select>
        </label>
      ) : null}{" "}
      {(chosen||stat)&&<div className="level-preview" role="status">
        <strong>Preview · {[chosen&&ix.perk(chosen).name,stat].filter(Boolean).join(" + ")}</strong>
        <p>{changes.join(" · ")||"No change to current totals"}</p>
      </div>}
      <div role="status" className="small">
        {missing.length>0 ? "Still needed · "+missing.join(" and ") :
          !steps.perk&&!steps.stat ? "No choices remaining. Finish to record this level." : "Ready to confirm"}
      </div>
      <button
        type="button"
        className="btn btn-main"
        disabled={missing.length>0}
        onClick={() => {
          act((t) => chooseLevelUp(ix, t, hero.id, chosen, up.freeStat ? stat : undefined));
          setPerk(undefined);
          setStat(undefined);
        }}
      >
        {steps.action}
      </button>
    </div>
  );
}
