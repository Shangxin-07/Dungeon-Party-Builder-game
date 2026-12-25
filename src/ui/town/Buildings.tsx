import {Council} from "./Council";
import {dependency,reconstruction} from "../../sim/town/buildings";
import {fieldRepair,weeklyIncrease} from "../../sim/town/services";
/**
 * Buildings: upgrades, repairs, works in progress and the helpers on site.
 */
import {Cage} from "./Cage";
import { useEffect } from "react";
import { Fold, showFold, onShowTarget } from "../Fold";
import { library } from "../../content";
import { BUILDING_GROUPS, type BuildingDef, type BuildingGroup } from "../../content/types";
import {
  builderHands,
  materialWords,
  materialsShort,
  nextLevel,
  needsRenown,
  repair,
  repairCost,
  underConstruction,
  upgrade,
  willDeal,
  type Construction,
  type TownState,
} from "../../sim/town";
import { ix } from "../game";
import type { Act } from "./shared";
import { LAYOUT_KEYS, useStoredChoice } from "../stored";
import { costWords } from "./map/cost";
import { BuildingPicture } from "./BuildingPicture";

/** "5 built, 1 going up, 1 damaged". */
function buildingSummary(town: TownState): string {
  const built = Object.values(town.buildings).filter((l) => l > 0).length;
  return [
    `${built} built`,
    town.construction.length ? `${town.construction.length} going up` : "",
    town.damaged.length ? `${town.damaged.length} damaged` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

const GROUP_NAMES: Record<BuildingGroup, string> = {
  defence: "Defences",
  guild: "Guild",
  production: "Production",
};
const groupOf = (b: BuildingDef): BuildingGroup => b.group ?? "production";
/** Something to do there now: an upgrade the guild can pay for, or a repair. */
function canAct(town: TownState, b: BuildingDef): boolean {
  if (underConstruction(town, b.id)) return false;
  if(town.damaged.includes(b.id)){
    const {timber,ore}=reconstruction(town,b.id);
    return !underConstruction(town,b.id)?.repair&&(town.gold>=repairCost(ix,town,b.id)||
      ((town.materials.timber??0)>=timber&&(town.materials["iron-ore"]??0)>=ore));
  }
  const next = nextLevel(ix, town, b.id);
  return (
    !!next &&
    town.gold >= next.cost &&
    !materialsShort(ix, town, next.materials) &&
    !dependency(town,b.id) && !needsRenown(ix, town, next)
  );
}

export function Buildings({ town, act }: { town: TownState; act: Act }) {
  const [group, pick] = useStoredChoice<BuildingGroup>(
    LAYOUT_KEYS.buildTab,
    (g) => BUILDING_GROUPS.some((x) => x === g),
    "defence",
  );
  // A jump to a building (the map, the needs-you list) opens its tab first.
  useEffect(
    () =>
      onShowTarget((target) => {
        if (!target.startsWith("building-")) return;
        const b = library.buildings.find((x) => `building-${x.id}` === target);
        if (b) pick(groupOf(b));
      }),
    [],
  );
  return (
    <Fold id="buildings" title="Buildings" summary={buildingSummary(town)}>
      {town.camp&&<button className="btn" onClick={()=>showFold("townmap","townmap-heading")}>View camp map →</button>}
      <Helpers town={town} />
      <Council town={town} act={act}/>
      <Cage town={town} act={act}/>
      <nav className="seg building-tabs" aria-label="Kinds of building">
        {BUILDING_GROUPS.map((g) => {
          const list = library.buildings.filter((b) => groupOf(b) === g);
          const ready = list.filter((b) => canAct(town, b)).length;
          const hurt = list.filter((b) => town.damaged.includes(b.id)).length;
          return (
            <button
              key={g}
              type="button"
              className={group === g ? "on" : ""}
              aria-pressed={group === g}
              title={[
                ready ? `${ready} you can build, upgrade or repair now` : "",
                hurt ? `${hurt} damaged` : "",
              ]
                .filter(Boolean)
                .join(", ")}
              onClick={() => pick(g)}
            >
              {GROUP_NAMES[g]}
              {ready ? <span className="tab-count">{ready}</span> : null}
              {hurt ? <span className="tab-count warn">!</span> : null}
            </button>
          );
        })}
      </nav>
      <ul className="cards">
        {library.buildings
          .filter((b) => groupOf(b) === group)
          .map((b) => {
            const level = town.buildings[b.id] ?? 0;
            const now = level ? b.levels[level - 1] : undefined;
            const next = nextLevel(ix, town, b.id);
            const damaged = town.damaged.includes(b.id);
            const job=reconstruction(town,b.id);
            const fix = damaged ? repairCost(ix, town, b.id) : 0;
            const work = underConstruction(town, b.id);
            const short = next && materialsShort(ix, town, next.materials);
            const fame = dependency(town,b.id)??needsRenown(ix, town, next);
            return (
              <li key={b.id} id={`building-${b.id}`} className={`card${damaged ? " damaged" : ""}`}>
                <BuildingPicture
                  building={b}
                  level={level}
                  next={next ? level + 1 : undefined}
                  going={work?.level}
                  damaged={damaged}
                />
                <h3>
                  {b.name}{" "}
                  <span className="muted small">{level ? `level ${level}` : "not built"}</span>
                </h3>
                {b.id==="blacksmith"&&level>0&&!damaged&&<button className="btn" onClick={()=>showFold("workshops","reforge")}>Repair, reforge or enchant</button>}
                {b.id==="guild-hall" && town.evenings?.paint && <div className="guild-plan small">
                  <strong style={{display:"inline-block",transform:"rotate(-4deg)",color:"#efbb60"}}>{town.evenings.paint.sign}</strong> · Wet paint through day {town.evenings.paint.until}
                </div>}
                <p className="small">{b.blurb}</p>
                {now ? <p className="small">Now: {now.summary}.</p> : null}
                {b.raidProof ? <p className="small muted">Raids can't damage it.</p> : null}
                {level && !willDeal(ix, town, b.id) ? (
                  <p className="small warn">
                    Shut: only deals with{" "}
                    {(b.dealsWith ?? []).map((a) => ix.alignment(a).name).join(" or ")} heroes, and
                    the guild has none.
                  </p>
                ) : null}
                {work ? (
                  <Works
                    building={b.name}
                    work={work}
                    total={work.repair?job.days:b.levels[work.level - 1]!.days}
                    town={town}
                  />
                ) : null}
                {damaged&&!work?.repair ? (
                  <>
                    <p className="small damaged-note">
                      {job.label} damage · offline until repaired · {job.days?job.days+" builder days":"instant repair"}
                    </p>
                    <button
                      type="button"
                      className="btn"
                      disabled={town.gold < fix}
                      onClick={() => act((t) => repair(ix, t, b.id))}
                    >
                      Repair for {fix} gold
                    </button>{" "}
                    <button className="btn" disabled={(town.materials.timber??0)<job.timber||(town.materials["iron-ore"]??0)<job.ore}
                      onClick={()=>act(t=>fieldRepair(ix,t,b.id))}>
                      Rebuild · {job.timber} timber and {job.ore} iron ore
                    </button>
                  </>
                ) : work ? null : next ? (
                  <>
                    <p className="small muted">
                      Level {level + 1}: {next.summary}.
                    </p>
                    {next.materials ? (
                      <p className={`small${short ? " warn" : ""}`}>
                        Also needs {materialWords(ix, next.materials)}
                        {short ? `: short of ${short}` : ""}.
                      </p>
                    ) : null}
                    {town.gold<next.cost&&<p className="small warn">Short of {next.cost-town.gold} gold.</p>}
                    {fame ? <p className="small warn">{fame}</p> : null}
                    <button
                      type="button"
                      className="btn"
                      disabled={town.gold < next.cost || !!short || !!fame}
                      title={fame ?? (short ? `Short of ${short}.` : undefined)}
                      onClick={() => act((t) => upgrade(ix, t, b.id))}
                    >
                      {level ? "Upgrade" : "Build"} for {costWords(next.cost, next.materials)}
                      {level>0&&weeklyIncrease(b.id)>0?" · +"+weeklyIncrease(b.id)+" gold/week":""}
                      {next.days ? `, ${next.days} ${next.days === 1 ? "day" : "days"}` : ""}
                    </button>
                  </>
                ) : (
                  <p className="small muted">As big as it gets for now.</p>
                )}
              </li>
            );
          })}
      </ul>
    </Fold>
  );
}

/** Heroes resting in town lend the builders a hand. */
export function Helpers({ town }: { town: TownState }) {
  const hands = builderHands(ix, town);
  const rules = ix.lib.town.helpers;
  if (!hands.heroes.length) return null;
  const pct = Math.round(hands.work * 100);
  const names = hands.heroes.map((h) => h.name);
  return (
    <p className="small muted">
      Heroes resting in town lend the builders a hand (stronger ones more), up to{" "}
      {Math.round(rules.maxPerDay * 100)}% faster, on the oldest job first.{" "}
      {town.construction.length
        ? `Right now ${names.join(", ")} ${names.length === 1 ? "adds" : "add"} ${pct}% to the builders' pace while they're home.`
        : `${names.join(", ")} would add ${pct}% to the builders' pace.`}
    </p>
  );
}

/** Days until a job is done, counting the help from heroes at home (oldest job only). */
export function daysToFinish(town: TownState, work: Construction): number {
  const help = town.construction[0] === work ? builderHands(ix, town).work : 0;
  let left = work.daysLeft;
  let banked = work.helped ?? 0;
  let n = 0;
  while (left > 0) {
    n++;
    left -= 1;
    banked += help;
    const whole = Math.min(left, Math.floor(banked + 1e-9));
    left -= whole;
    banked -= whole;
  }
  return n;
}

/** Builders at work: progress and when it'll be done. */
export function Works({
  building,
  work,
  total,
  town,
}: {
  building: string;
  work: Construction;
  total: number;
  town: TownState;
}) {
  const done = total - work.daysLeft;
  const eta = daysToFinish(town, work);
  return (
    <div className="works">
      <p className="small">
        {work.repair?"Repairs underway":"Building level "+work.level} · {work.daysLeft}{" "}
        {work.daysLeft === 1 ? "day" : "days"} of work left, estimated day {town.day + eta}
        {eta < work.daysLeft ? " if these helpers stay home" : ""}.
        {!work.repair && work.level > 1
          ? ` The ${building} keeps working at level ${work.level - 1} until then.`
          : ""}
      </p>
      <span
        className="pop-track works-track"
        role="img"
        aria-label={`${done} of ${total} days of work done`}
      >
        <span className="pop-fill" style={{ width: `${(done / total) * 100}%` }} />
      </span>
    </div>
  );
}
