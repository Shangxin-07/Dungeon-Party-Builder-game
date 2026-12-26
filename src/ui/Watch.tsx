import {clockText,ReplayTimeline} from "./ReplayTimeline";
export {clockText} from "./ReplayTimeline";
import {FloorScene} from "./art/FloorScene";
/**
 * Watching a trip: the log player, Party and Opposition panels (one line each,
 * click for the full sheet) and the results card. On a wide screen the log sits
 * beside the fight, so a big fight never pushes it off the page (M8.12). Used by the town's watch screen and by the sandbox expedition demo.
 */
import { HeroIcon, ItemIcon, MonsterIcon } from "./art/Icon";
import { Encounter } from "./Encounter";
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DERIVED, STATS, type Derived } from "../content/types";
import { knownAbilities } from "../sim/abilities";
import type { CombatEvent, FoeSheet } from "../sim/combat";
import {
  timeBelow,
  tripClock,
  type ExpeditionEvent,
  type ExpeditionResult,
} from "../sim/expedition";
import { fatigueTier, heroSheet, heroTitle, type Hero } from "../sim/hero";
import { ix } from "./game";
import { SPEEDS, setWatchSpeed, watchSpeed, type Speed } from "./settings";

export { SPEEDS, type Speed };

export const DERIVED_LABELS: Record<Derived, string> = {
  maxHp: "HP",
  mana: "Mana",
  attack: "Attack",
  accuracy: "Accuracy",
  evasion: "Evasion",
  initiative: "Initiative",
  spellPower: "Spell power",
  resist: "Resist",
  armor: "Armour",
  carrySlots: "Carry",
};

export interface Bar {
  row?: Hero["row"];
  uid: string;
  /** Monsters: how they squared up at the start of the fight (absent in old saves). */
  sheet?: FoeSheet;
  name: string;
  hp: number;
  max: number;
  mana?: number;
  maxMana?: number;
  state: "up" | "downed" | "dead";
}

/** Party and monster bars, and where the party is, after the first `shown` log lines. */
export function stateAt(log: readonly ExpeditionEvent[], shown: number) {
  const party = new Map<string, Bar>();
  let monsters: Map<string, Bar> | null = null;
  let where = "In town";
  let depth=0,rooms=0;
  let hour: number | undefined;
  /**
   * The latest move in the current fight, for the token view's lines: one blow,
   * or every hit of a move that strikes a whole group (one actor, one round).
   */
  let blows: CombatEvent[] = [];
  let latest: CombatEvent | undefined;
  let beforeHp: number | undefined;
  const conditions=new Map<string,Map<string,NonNullable<CombatEvent["condition"]>>>();
  const moved = new Map<string,Hero["row"]>();
  for (let i = 0; i < shown && i < log.length; i++) {
    const e = log[i]!;
    if (e.hour !== undefined) hour = e.hour;
    if (e.party) {
      for (const p of e.party) {
        party.set(p.uid, {
          uid: p.uid,
          name: p.name,
          hp: p.hp,
          max: p.maxHp,
          mana: p.mana,
          maxMana: p.maxMana,
          state: p.condition === "ok" ? "up" : p.condition,
        });
      }
    }
    if (["floor","room","wander","home","raid","retreat"].includes(e.kind)||(e.kind==="fight"&&e.monsters)) {
      conditions.clear();
      beforeHp=undefined;
      latest=undefined;
      moved.clear();
      monsters = null;
      blows = [];
    }
    if(e.kind==="floor"||e.kind==="room"||e.kind==="wander"||e.kind==="camp"){
      if(depth!==e.floor||e.kind==="floor"){
        depth=e.floor;
        rooms=0;
      }
      if(e.kind==="floor")where="At the landing";
      if(e.kind==="room"){
        rooms++;
        where="Room "+e.room+" · "+e.text.split(". ")[0];
      }
    }
    if(e.kind==="home"||e.kind==="raid")depth=0;
    if (e.kind === "wander") where = `Climbing back up through floor ${e.floor}`;
    if (e.kind === "retreat") where="Turning for home";
    if (e.kind === "home") where = "Back in town";
    if (e.kind === "camp") where = `Camped on floor ${e.floor}`;
    if (e.kind === "raid") where = "At the edge of the pit";
    if (e.kind === "fight" && e.monsters) {
      blows = [];
      monsters = new Map(
        e.monsters.map((m) => [
          m.uid,
          { uid: m.uid, name: m.name, hp: m.hp, max: m.max, sheet: m, state: "up" as const },
        ]),
      );
    }
    const c = e.combat;
    if (!c) continue;
    latest=c;
    beforeHp=undefined;
    for(const change of c.countdowns??[]){
      const active=conditions.get(change.uid);
      const status=active?.get(change.id);
      if(!active||!status)continue;
      if(change.turns>0)active.set(change.id,{...status,turns:change.turns});
      else active.delete(change.id);
    }
    if(c.condition&&c.target){
      const active=conditions.get(c.target)??new Map();
      active.set(c.condition.id,c.condition);
      conditions.set(c.target,active);
    }
    if(c.target&&["downed","died","killed"].includes(c.kind))conditions.delete(c.target);
    if(c.kind==="end")conditions.clear();
    if(c.targetRow && c.target)moved.set(c.target,c.targetRow);
    // Old logs sometimes identify only a victim. Never link a new victim to the previous attacker.
    if(["start","round","ground","ambush","end","action","bleeding","died","status-end","exposed"].includes(c.kind)
      || (!c.actor && c.target && !blows.some(b=>b.target===c.target)))blows=[];
    if(c.periodic)blows=[];
    else if(c.actor && c.groupTargets){
      blows=c.groupTargets.map(target=>({...c,target}));
    }else if (c.actor && c.target) {
      const move = blows[0];
      const same = move && move.actor === c.actor && move.round === c.round &&
        !(c.kind==="heal" && c.actor===c.target && c.enchantment);
      if (!same) blows = [c];
      else if (!blows.some((b) => b.target === c.target)) blows = [...blows, c];
      else blows = blows.map((b) => (b.target === c.target ? { ...c } : b));
    }
    if (c.kind === "summon" && c.hp && monsters) {
      const name = c.name ?? "Something";
      monsters.set(c.hp.uid, {
        uid: c.hp.uid,
        name,
        hp: c.hp.hp,
        max: c.hp.max,
        sheet: c.sheet ?? summonedSheet(c.hp, name),
        state: "up",
      });
    }
    const bars = (uid: string) => party.get(uid) ?? monsters?.get(uid);
    if(c.actor&&c.cast){
      const caster=bars(c.actor);
      if(caster)caster.mana=c.cast.mana;
    }
    if (c.hp) {
      const bar = bars(c.hp.uid);
      if (bar) {
        beforeHp=bar.hp;
        bar.hp=c.hp.hp;
      }
    }
    const target = c.target ? bars(c.target) : undefined;
    if (target) {
      if (c.kind === "downed") target.state = "downed";
      if (c.kind === "killed" || c.kind === "died") target.state = "dead";
      if (c.kind === "revived") target.state = "up";
    }
  }
  return {
    latest,beforeHp,
    effects:[...conditions].flatMap(([uid,active])=>[...active.values()].map(effect=>({uid,...effect}))),
    party: [...party.values()].map(b=>moved.has(b.uid)?{...b,row:moved.get(b.uid)}:b),
    monsters: monsters ? [...monsters.values()] : null,
    where,depth,rooms,
    hour,
    blows,
  };
}

/**
 * A summon from a fight recorded before summon events carried a sheet (M9.29):
 * find the monster by its name ("Little Slime A" is a little-slime), so it
 * still gets its own icon.
 */
function summonedSheet(hp: { uid: string; hp: number; max: number }, name: string): FoeSheet {
  const base = name.replace(/ [A-Z]$/, "");
  const def = ix.lib.monsters.find((m) => m.name === base);
  return { uid: hp.uid, name, hp: hp.max, max: hp.max, monsterId: def?.id };
}

/** Just the time of day, for log lines. */
const timeOfDay = (hours: number) => tripClock(ix.lib.time.startHour, hours).time;

function HpBar({ bar, icon }: { bar: Bar; icon?: ReactNode }) {
  const pct = Math.round((bar.hp / bar.max) * 100);
  const manaPct = bar.maxMana ? Math.round(((bar.mana ?? 0) / bar.maxMana) * 100) : 0;
  return (
    <div className={`hp hp-${bar.state}`}>
      <span className="hp-name">
        {icon}
        {bar.name}
      </span>
      <span className="hp-tracks" aria-hidden="true">
        <span className="hp-track">
          <span className="hp-fill" style={{ width: `${pct}%` }} />
        </span>
        {bar.maxMana ? (
          <span className="hp-track mana-track">
            <span className="mana-fill" style={{ width: `${manaPct}%` }} />
          </span>
        ) : null}
      </span>
      <span className="hp-num">
        {bar.state === "dead" ? "dead" : bar.state === "downed" ? "down" : `${bar.hp}/${bar.max}`}
      </span>
    </div>
  );
}

/** Only heroes with spells that cost mana get a mana bar. */
export const usesMana = (hero: Hero) =>
  knownAbilities(ix, hero).some((k) => (k.ability.cost ?? 0) > 0);

/** The 7 stats, then the secondary stats and skills if `full`. */
export function StatSheet({ hero, full = false }: { hero: Hero; full?: boolean }) {
  const sheet = heroSheet(ix, hero);
  const base = hero.stats;
  return (
    <>
      <dl className="stat-grid">
        {STATS.map((s) => {
          const diff = sheet.stats[s] - base[s];
          return (
            <div
              key={s}
              title={
                diff
                  ? `${base[s]} base, ${diff > 0 ? "+" : ""}${diff} from modifiers`
                  : undefined
              }
            >
              <dt>{s}</dt>
              <dd>
                {sheet.stats[s]}
                {diff ? (
                  <sup className={diff > 0 ? "up" : "down"}>{diff > 0 ? "+" : "−"}</sup>
                ) : null}
              </dd>
            </div>
          );
        })}
      </dl>
      {full ? (
        <dl className="derived-grid">
          {DERIVED.filter((d) => d !== "mana" || usesMana(hero)).map((d) => (
            <div key={d}>
              <dt>{DERIVED_LABELS[d]}</dt>
              <dd>{sheet.derived[d]}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <p className="skills">
        {ix.lib.skills.map((s) => (
          <span key={s.id} title={s.description}>
            {s.name} <strong>{sheet.skills[s.id]}</strong>
          </span>
        ))}
      </p>
    </>
  );
}

/** The numbers shown on a monster card: the ones that decide a fight. */
const FOE_DERIVED: readonly Derived[] = [
  "attack",
  "accuracy",
  "evasion",
  "armor",
  "resist",
  "initiative",
];

/** A monster's bar plus its stats, weapon and tags (the sandbox fight view). */
export function FoeCard({ bar }: { bar: Bar }) {
  return (
    <li className="hero foe">
      <HpBar bar={bar} icon={<MonsterIcon id={bar.sheet?.monsterId} name={bar.name} size={20} />} />
      <FoeDetails bar={bar} />
    </li>
  );
}

/** A monster's row, weapon, tags, stats and moves. */
function FoeDetails({ bar }: { bar: Bar }) {
  const s = bar.sheet;
  const def = s?.monsterId ? ix.monster(s.monsterId) : undefined;
  if (!s?.stats || !s.derived) return <p className="hero-class">Nothing more is known.</p>;
  return (
    <>
      <p className="hero-class">
        {s.row === "back" ? "Back row" : "Front row"}
        {s.weapon ? (
          <span className="muted">
            {" "}
            · {s.weapon.name} ({s.weapon.damageType}
            {s.weapon.ranged ? ", ranged" : ""})
          </span>
        ) : null}
        {def?.tags.length ? <span className="muted"> · {def.tags.join(", ")}</span> : null}
      </p>
      <dl className="stat-grid">
        {STATS.map((st) => (
          <div key={st}>
            <dt>{st}</dt>
            <dd>{s.stats![st]}</dd>
          </div>
        ))}
      </dl>
      <dl className="derived-grid">
        {FOE_DERIVED.map((d) => (
          <div key={d}>
            <dt>{DERIVED_LABELS[d]}</dt>
            <dd>{s.derived![d]}</dd>
          </div>
        ))}
      </dl>
      {s.abilities?.length ? (
        <p className="skills">
          {s.abilities.map((a) => (
            <span key={a} title={ix.ability(a).description}>
              {ix.ability(a).name}
            </span>
          ))}
        </p>
      ) : null}
    </>
  );
}

/** A hero's class, row, morale, wounds and stat sheet, as seen while watching. */
function HeroDetails({ hero, bar }: { hero: Hero; bar?: Bar }) {
  return (
    <>
      <p className="hero-class">
        {heroTitle(ix, hero)}, {bar?.row??hero.row} row
        {hero.alignment ? `, ${ix.alignment(hero.alignment).name}` : ""}
        {hero.morale !== undefined ? <span className="muted"> · morale {hero.morale}</span> : null}
        {fatigueTier(ix, hero) ? (
          <span className="warn"> · {fatigueTier(ix, hero)!.name}</span>
        ) : null}
        {hero.injuries.length ? (
          <span className="warn">
            {" "}
            · {hero.injuries.map((i) => ix.injury(i.id).name.toLowerCase()).join(", ")}
          </span>
        ) : null}
        {bar?.maxMana ? (
          <span className="muted">
            {" "}
            · mana {bar.mana}/{bar.maxMana}
          </span>
        ) : null}
      </p>
      <StatSheet hero={hero} full />
    </>
  );
}

/**
 * One line in the Party or Opposition panel: name, HP and mana. Click it for
 * the full sheet underneath.
 */
function Combatant({
  bar,
  icon,
  open,
  onToggle,
  children,
}: {
  bar: Bar;
  icon: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <li className={`combatant${open ? " open" : ""}`}>
      <button
        type="button"
        className="combatant-row"
        aria-expanded={open}
        title={open ? "Hide details" : "Show details"}
        onClick={onToggle}
      >
        <HpBar bar={bar} icon={icon} />
      </button>
      {open ? <div className="combatant-details">{children}</div> : null}
    </li>
  );
}

/** A hero's bar before they've shown up in the log: full health, as they set off. */
function startBar(hero: Hero): Bar {
  const d = heroSheet(ix, hero).derived;
  return {
    uid: hero.id,
    name: hero.name,
    hp: hero.hp,
    max: d.maxHp,
    mana: hero.mana,
    maxMana: d.mana,
    state: hero.condition === "ok" ? "up" : hero.condition,
  };
}

// Keep completed blocks mounted and scrollable while only the last block grows.
const blockSize = 64;
const LogBlock = memo(function LogBlock({log, start, end, departure}: {
  log: readonly ExpeditionEvent[]; start: number; end: number; departure: number;
}) {
  return log.slice(start, end).map((e, i) => <Line key={start+i} departure={departure} e={e} />);
});

function Line({ e, departure }: { e: ExpeditionEvent; departure:number }) {
  if (e.kind === "floor") return <li className="log-floor">{e.text}</li>;
  if (e.kind === "room")
    return (
      <li className="log-room">
        <span className="log-where">
          Room {e.room}
          {e.hour !== undefined ? <span className="log-time"> · {timeOfDay(e.hour)}</span> : null}
        </span>{" "}
        {e.text}
      </li>
    );
  if (e.kind === "camp")
    return (
      <li className="log-x-camp">
        <span className="log-where">
          Camp{e.hour !== undefined ? ` · ${clockText(e.hour,departure)}` : ""}
        </span>{" "}
        {e.text}
      </li>
    );
  if (e.kind === "combat") {
    const k = e.combat?.kind ?? "action";
    if (k === "round") return <li className="log-combat log-round-small">{e.text}</li>;
    const tone = e.combat?.tone ? ` tone-${e.combat.tone}` : "";
    return <li className={`log-combat log-${k}${tone}`}>{e.text}</li>;
  }
  return <li className={`log-x-${e.kind}`}>{e.text}</li>;
}

const OUTCOMES = {
  returned: "Back home, orders carried out",
  retreated: "Turned back early",
  wiped: "The party fell",
  holed: "Holed up below, waiting for help",
} as const;

/** The trip summary: where they got to, who fell, and the haul guessed vs real. */
export function Results({ result, children }: { result: ExpeditionResult; children?: ReactNode }) {
  const r = result;
  const sold = r.haul.filter((h) => !h.keep);
  const kept = r.haul.filter((h) => h.keep);
  const real = sold.reduce((s, h) => s + h.value, 0);
  const guess = sold.reduce((s, h) => s + h.estimate, 0);
  const counts = new Map<string, { n: number; guess: number; real: number }>();
  for (const h of sold) {
    const c = counts.get(h.item) ?? { n: 0, guess: 0, real: 0 };
    counts.set(h.item, { n: c.n + 1, guess: c.guess + h.estimate, real: c.real + h.value });
  }
  const dead = r.party.filter((h) => h.condition === "dead").map((h) => h.name);
  return (
    <div className={`results results-${r.outcome}`}>
      <h3>{OUTCOMES[r.outcome]}</h3>
      <p>
        Reached floor {r.deepestFloor}, {r.roomsVisited} rooms, {r.kills.length} monsters killed.{" "}
        {r.hours !== undefined
          ? `${r.outcome === "wiped" ? "They lasted" : "Time below:"} ${timeBelow(r.hours)}.`
          : `${r.days} ${r.days === 1 ? "day" : "days"} away.`}
        {dead.length ? ` Lost: ${dead.join(", ")}.` : " Nobody died."}
        {r.wipeSite
          ? ` They lie on floor ${r.wipeSite.floor}, ${r.wipeSite.room ? `room ${r.wipeSite.room}` : "on the way back up"}.`
          : ""}
        {r.disobeyed
          ? ` Orders were ignored ${r.disobeyed} ${r.disobeyed === 1 ? "time" : "times"}.`
          : ""}
      </p>
      {r.rescued?.length && r.outcome !== "wiped" && r.outcome !== "holed" ? (
        <p>Brought out alive: {r.rescued.map((h) => h.name).join(", ")}.</p>
      ) : null}
      {kept.length ? (
        <p>
          Heroes' gear recovered:{" "}
          {kept.map((h, i) => (
            <span key={i} className="kept-gear">
              {i ? ", " : ""}
              <ItemIcon id={h.item} size={20} />
              {h.owner ? `${h.owner}'s ` : ""}
              {ix.item(h.item).name.toLowerCase()}
            </span>
          ))}
          .
        </p>
      ) : null}
      {sold.length ? (
        <>
          <p>
            Haul: the party reckons it's worth about <strong>{guess}</strong> coins. It's really
            worth <strong>{real}</strong>.
          </p>
          <table className="haul">
            <thead>
              <tr>
                <th>Item</th>
                <th>Guessed</th>
                <th>Real</th>
              </tr>
            </thead>
            <tbody>
              {[...counts].map(([id, c]) => (
                <tr key={id}>
                  <td>
                    <ItemIcon id={id} size={20} />
                    {ix.item(id).name}
                    {c.n > 1 ? ` ×${c.n}` : ""}
                  </td>
                  <td>{c.guess}</td>
                  <td>{c.real}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : kept.length ? null : r.leftBehind.length ? (
        <p>{r.leftBehind.length} items lie with them, waiting for a rescue party.</p>
      ) : (
        <p>They came back empty-handed.</p>
      )}
      {children}
    </div>
  );
}

/**
 * Plays a trip's (or a raid's) log line by line with live HP bars. `results`
 * is shown once the log has played out (or the player skips to the end).
 */
export function TripPlayer({
  departure=1,
  initialEvent=0,
  witness,
  heroes,
  log,
  controls,
  results,
}: {
  departure?:number;
  initialEvent?:number;
  witness?:string;
  /** The party as it set off. */
  heroes: readonly Hero[];
  log: readonly ExpeditionEvent[];
  /** Extra controls shown before the speed picker. */
  controls?: ReactNode;
  results: ReactNode;
}) {
  // Starts at the speed picked last (here or in the menu), M9.23.
  const [speed, setSpeed] = useState<Speed>(watchSpeed);
  const [shown, setShown] = useState(initialEvent);

  const [paused,pause]=useState(initialEvent>0);
  const stops=useMemo(()=>log.flatMap((e,i)=>e.kind==="room"?[i+1]:[]),[log]);
  const at=stops.findIndex(n=>n>=shown);
  const previous=stops[(at<0?stops.length:at)-1];
  const next=stops.find(n=>n>shown);
  const fights=useMemo(()=>log.flatMap((e,i)=>e.kind==="fight"&&e.monsters?[i+1]:[]),[log]);
  const nextFight=fights.find(n=>n>shown);
  const changes=useMemo(()=>log.flatMap((e,i)=>e.combat?.condition?[i+1]:[]),[log]);
  const nextChange=changes.find(n=>n>shown);
  function seek(n:number){
    pause(true);
    setShown(n);
  }
  useEffect(() => {setShown(initialEvent);pause(initialEvent>0)}, [log,initialEvent]);
  useEffect(() => {
    if (paused || shown >= log.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), SPEEDS[speed]);
    return () => clearTimeout(t);
  }, [shown, log, speed, paused]);

  const logRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [shown]);

  const state = useMemo(() => stateAt(log, shown), [log, shown]);
  const done = shown >= log.length;
  const party=heroes.map(h=>state.party.find(b=>b.uid===h.id)??startBar(h));

  // Which combatants have their details open. Monster ids are new each fight.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (uid: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(uid)) n.delete(uid);
      else n.add(uid);
      return n;
    });

  return (
    <>
      <div className="controls replay-controls">
        {controls}
        <label>
          Speed{" "}
          <select
            value={speed}
            onChange={(e) => {
              const s = e.target.value as Speed;
              setSpeed(s);
              setWatchSpeed(s);
            }}
          >
            {Object.keys(SPEEDS).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <button type="button" disabled={done} onClick={()=>pause(!paused)}>{paused&&!done?"Resume":"Pause"}</button>
        {stops.length>0&&<>
          <button type="button" disabled={previous===undefined} onClick={()=>seek(previous!)}>Previous room</button>
          <button type="button" disabled={next===undefined} onClick={()=>seek(next!)}>Next room</button>
        </>}
        {!!fights.length&&<button type="button" disabled={nextFight===undefined} onClick={()=>seek(nextFight!)}>Next fight</button>}
        {!!changes.length&&<button type="button" disabled={nextChange===undefined} onClick={()=>seek(nextChange!)}>Next condition</button>}
        <button type="button" onClick={() => {pause(false);setShown(done ? 0 : log.length)}}>
          {done ? "Replay" : "Skip to end"}
        </button>
      </div>

      <ReplayTimeline log={log} shown={shown} departure={departure} witness={witness} seek={seek} pause={()=>pause(true)}/>
      {state.depth>0&&<FloorScene depth={state.depth} caption={state.rooms?state.rooms+(state.rooms===1?" room":" rooms")+" visited":"Replay"}/>}
      <p className="where">
        {state.hour !== undefined ? (
          <>
            <span className="clock">{clockText(state.hour,departure)}</span> ·{" "}
          </>
        ) : null}
        {state.where}
      </p>
      <div className="watch">
        <div className="watch-stage">
          {state.monsters?.length ? (
            <Encounter sharedPlayback
              latest={state.latest}
              effects={state.effects}
              beforeHp={state.beforeHp}
              paused={paused}
              done={done}
              step={delta=>seek(shown+delta)}
              toggle={()=>pause(!paused)}
              heroes={heroes}
              party={party}
              monsters={state.monsters}
              blows={state.blows}
            />
          ) : null}
          <div className="sides">
            <section className="side" aria-labelledby="side-party">
              <h3 id="side-party">Party</h3>
              <ul className="combatants">
                {heroes.map((h,i) => {
                  const raw = party[i]!;
                  const bar = usesMana(h) ? raw : { ...raw, mana: undefined, maxMana: undefined };
                  return (
                    <Combatant
                      key={h.id}
                      bar={bar}
                      icon={<HeroIcon hero={h} size={20} />}
                      open={open.has(h.id)}
                      onToggle={() => toggle(h.id)}
                    >
                      <HeroDetails hero={h} bar={bar} />
                    </Combatant>
                  );
                })}
              </ul>
            </section>
            <section className="side foes" aria-labelledby="side-foes">
              <h3 id="side-foes">Opposition</h3>
              {state.monsters?.length ? (
                <ul className="combatants">
                  {state.monsters.map((b) => (
                    <Combatant
                      key={b.uid}
                      bar={b}
                      icon={<MonsterIcon id={b.sheet?.monsterId} name={b.name} size={20} />}
                      open={open.has(b.uid)}
                      onToggle={() => toggle(b.uid)}
                    >
                      <FoeDetails bar={b} />
                    </Combatant>
                  ))}
                </ul>
              ) : (
                <p className="muted quiet small">No monsters in sight.</p>
              )}
            </section>
          </div>
        </div>

        <ol className="log" aria-live="polite" ref={logRef}>
          {Array.from({length: Math.ceil(shown / blockSize)}, (_, i) =>
            <LogBlock key={i} log={log} departure={departure} start={i * blockSize}
              end={Math.min(shown, (i + 1) * blockSize)} />
          )}
        </ol>
      </div>

      {done ? results : null}
    </>
  );
}
