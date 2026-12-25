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
import { abilitiesAtLevel, abilityCost, knownAbilities, upcomingAbilities } from "../sim/abilities";
import { classSkills, experienceRate, growthFor, practiceBonus, supportStat } from "../sim/progression";
import { expeditionMentor } from "../sim/town/homecoming";
import { classDepth, heroSheet, type Hero } from "../sim/hero";
import { classOptions, levelIn, xpProgress, type ClassOption } from "../sim/levels";
import { lossFactor } from "../sim/morale";
import { built, chooseLevelClass, chooseLevelUp, standing, type TownState } from "../sim/town";
import { abilityMath, classPreview, growthChanges, perkPreview } from "./progressionPreview";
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
  const parts = [tieText(t)];
  if (t.tie.passives?.length) parts.push(`Together: ${describePassives(t.tie.passives)} each`);
  if (t.tie.morale)
    parts.push(`${t.tie.morale.amount > 0 ? "+" : ""}${t.tie.morale.amount} morale a trip`);
  return parts.join(". ");
}

/** Motivation, likes and dislikes, and the favourite building. */
export function Personality({ hero, town }: { hero: Hero; town?: TownState }) {
  const m = ix.motivation(hero.motivation);
  const al = ix.alignment(hero.alignment);
  const fav = ix.building(hero.favourite).name;
  const has = town ? standing(town, hero.favourite) : undefined;
  const story = ix.backstory(hero.backstory);
  const named = epithet(ix, hero);
  const ties = town
    ? town.roster
        .filter((h) => h.id !== hero.id)
        .map((h) => tieBetween(ix, hero, h))
        .filter((t) => !!t)
    : [];
  return (
    <>
      <section>
        <h3>{story.name}{named && " · "+named}</h3>
        <p>{backstoryText(ix,hero)}</p>
        <small>{describePassives(story.passives)}</small>
        {!!hero.revival&&<p>Raised {hero.revival.count}× · last on day {hero.revival.day}</p>}
      </section>
      <section>
        <h3>Motivation & alignment</h3>
        <p><strong>{m.name}</strong> · {m.blurb}</p>
        <p><strong>{al.name}</strong> · {al.blurb}</p>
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
      {!!(hero.moments.length||ties.length)&&<section>
        <h3>Stories & ties</h3>
        {hero.moments.map(id=><details key={id}>
          <summary>{ix.moment(id).name}</summary>{ix.moment(id).text.replaceAll("{hero}",hero.name)}
        </details>)}
        {ties.map(t=><p key={t.a.id===hero.id?t.b.id:t.a.id}>{tieLine(t)}</p>)}
      </section>}
    </>
  );
}

export const plural = (tag: string) =>
  ({ holy: "holy magic", fire: "fire magic", staff: "staves", heavy: "heavy gear", axe: "axes" })[tag] ?? `${tag}s`;

export function PerkList({ hero }: { hero: Hero }) {
  if (!hero.perks.length) return null;
  return (
    <details>
      <summary>Perks · {hero.perks.map(id=>ix.perk(id).name).join(", ")}</summary>
      {hero.perks.map(id=><p key={id}><strong>{ix.perk(id).name}</strong> · {ix.perk(id).description}</p>)}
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

/** What one class level from here gives: stat gains, per-level bonuses, abilities, milestone. */
function levelGains(o: ClassOption,hero:Hero): string {
  const next = o.level + 1;
  const parts = growthChanges(hero,classPreview(hero,o));
  const learns = abilitiesAtLevel(ix, o.cls.id, next).map((a) => a.name);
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
  const mentor = town && expeditionMentor(town,hero);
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
        {!!hero.levelUps.length&&<p>{hero.levelUps.length} waiting · {hero.levelUps[0]!.classId?"Choose a perk or stat":"Choose a class"}</p>}
      </section>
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
      {!!paths.length&&<section>
        <h3>Class paths</h3>
        <small>Requirements use base stats before equipment and other modifiers.</small>
        {paths.map(o=><details key={o.cls.id}>
          <summary>{o.cls.name} · {o.ok?<span className="good">Ready</span>:"Needs "+o.missing.join(", ")}</summary>
          <p>{o.cls.blurb}</p>
          <p>First level · {levelGains(o,hero)}</p>
          {Object.entries(o.cls.abilities).map(([id,l])=><p key={id}>Level {l} · {ix.ability(id).name} — {ix.ability(id).description}</p>)}
        </details>)}
      </section>}
      {town&&<section>
        <h3>Experience & training</h3>
        <p>Floor {town.orders.targetFloor} · {experienceRate(hero.level,town.orders.targetFloor)}% base expedition XP</p>
        {mentor&&<p>+10% from {mentor.name} ({3-(town.records[hero.id]?.lessons??0)} lessons left)</p>}
        <small>Up to +20% on deeper floors. Up to −25% when more than two levels above a floor.</small>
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
          Which class gets it? Classes are for keeps: a new one starts at level 1, and depth pays
          off later.
          {more ? ` ${more} more level-up${more > 1 ? "s" : ""} after this.` : ""}
        </span>
      </h4>
      <p className="small">Select a class to preview the changes with current gear. Quick training commits immediately.</p>
      {open.some(o=>o.cls.id===hero.classId)&&<button type="button" className="btn" onClick={()=>act(t=>{
        const next=chooseLevelClass(ix,t,hero.id,hero.classId);
        const h=next.roster.find(x=>x.id===hero.id)!;
        const level=h.levelUps[0];
        if(!level||level.level!==up.level||(!level.wants&&level.offers.length))return next;
        if(ix.cls(hero.classId).milestones?.[levelIn(h,hero.classId)])return next;
        const stat=ix.cls(hero.classId).mainStats.find(s=>h.stats[s]<30);
        if(level.freeStat&&!stat)return next;
        return chooseLevelUp(ix,next,h.id,level.wants,level.freeStat?stat:undefined);
      })}>Quick training · Continue {ix.cls(hero.classId).name} and take preferred choices where possible. Choose milestones manually.</button>}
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
              <p>{o.cls.blurb}</p>
              <p>{growthChanges(hero,classPreview(hero,o)).join(" · ")||"No change to current totals"}</p>
              {abilitiesAtLevel(ix,o.cls.id,next).map(a=><p key={a.id}>{a.name} · {a.description}</p>)}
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
  const ready = (!up.offers.length || chosen) && (!up.freeStat || stat);
  const more = hero.levelUps.length - 1;
  const cls = ix.cls(up.classId);
  const learned = abilitiesAtLevel(ix, cls.id, levelIn(hero, cls.id));
  const milestone = !!cls.milestones?.[levelIn(hero, cls.id)];
  return (
    <div className="levelup">
      <h4>
        Level {up.level}: {cls.name} {levelIn(hero, cls.id)}!{" "}
        <span className="muted small">
          {cls.name} gains are in
          {learned.length
            ? ` and ${hero.name} learns ${learned.map((a) => a.name).join(" and ")}`
            : ""}
          . Pick {milestone ? "a milestone perk" : "a perk"}
          {up.freeStat ? " and a stat for the free point" : ""}.
          {more ? ` ${more} more level-up${more > 1 ? "s" : ""} after this.` : ""}
        </span>
      </h4>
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
            </button>
          );
        })}
        {!up.offers.length ? <p className="small muted">No perks left to learn.</p> : null}
      </div>
      {up.freeStat ? (
        <label className="small">
          Free point:{" "}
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
      <button
        type="button"
        className="btn btn-main"
        disabled={!ready}
        onClick={() => {
          act((t) => chooseLevelUp(ix, t, hero.id, chosen, up.freeStat ? stat : undefined));
          setPerk(undefined);
          setStat(undefined);
        }}
      >
        Learn it
      </button>
    </div>
  );
}
