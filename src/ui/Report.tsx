/**
 * The scouting report (M6): what the guild knows about the target floor, and
 * where this party looks weak against it. Worked out in src/sim/report.ts.
 */
import type { Hero } from "../sim/hero";
import { floorAdvice } from "./town/advice";
import { scoutingReport } from "../sim/report";
import { TIER_NAMES } from "../sim/research";
import type { TownState } from "../sim/town";
import { ix } from "./game";
import { Fold } from "./Fold";

export function ScoutingReport({ town, party }: { town: TownState; party: readonly Hero[] }) {
  const floor = town.orders.targetFloor;
  const visited=town.trips.some(t=>!t.account&&t.result.deepestFloor>=floor);
  const r = scoutingReport(ix, town, floor, party);
  return (
    <Fold
      id="scouting"
      level={3}
      className="report"
      title={`Scouting report: floor ${floor}, ${ix.floor(floor).name}`}
      summary={party.length ? (
        <span className={r.warnings.length || r.intel?.stale ? "warn" : "muted"}>
          {visited&&!r.intel?"Visited · send a scout for a current map":floorAdvice(r, town.orders.mission === "scout")}
        </span>
      ) : undefined}
    >
      {r.intel ? (
        <p className={`small report-intel${r.intel.stale ? " warn" : ""}`}>
          <strong>Scouted</strong> by {r.intel.by} on day {r.intel.day}
          {r.intel.daysAgo
            ? ` (${r.intel.daysAgo} ${r.intel.daysAgo === 1 ? "day" : "days"} ago)`
            : " (today)"}
          {r.intel.stale ? ", may be out of date" : ""}: monster level {r.intel.level}, about{" "}
          {r.intel.population} monsters living there. They met {r.intel.groups}{" "}
          {r.intel.groups === 1 ? "group" : "groups"}
          {r.intel.slipped ? ` and slipped past ${r.intel.slipped}` : ""} in {r.intel.rooms}
          {r.intel.of > r.intel.rooms ? ` of ${r.intel.of}` : ""} rooms.
          {r.intel.features.length ? ` Found: ${r.intel.features.join(", ").toLowerCase()}.` : ""}
          {r.intel.hazards.length ? ` Traps: ${r.intel.hazards.join(", ").toLowerCase()}.` : ""}
          {r.intel.lairs.length ? (
            <span className="warn"> Lair: {r.intel.lairs.join(", ")}.</span>
          ) : null}
        </p>
      ) : (
        <p className="small muted">
          A delve can reach this floor without mapping it. Send a scout mission to gather current intelligence.
        </p>
      )}
      {ix.floor(floor).identity && <div className="guild-plan small">
        <strong>{ix.floor(floor).name}</strong> · {ix.floor(floor).identity!.advice}
        <div>{floor<3 ? "Look for " : "Finish a normal delve here with at least three kills on this floor for "}
          {ix.item(ix.floor(floor).identity!.part).name}.</div>
        {(["monsters","heroes"] as const).map(side=>{
          const stats=ix.floor(floor).ground?.[side]?.flatMap(p=>p.type==="modifyStat" ?
            [(p.amount>0?"+":"")+p.amount+" "+(p.stat==="spellPower"?"spell power":p.stat==="armor"?"armour":p.stat)] : []);
          return stats?.length ? <div key={side}>{side==="heroes"?"Crew":"Foes"} · {stats.join(" · ")}</div> : null;
        })}
      </div>}
      {ix.floor(floor).ground ? (
        <p className="small report-ground">
          <strong>{ix.floor(floor).ground!.name}:</strong> {ix.floor(floor).ground!.description}
        </p>
      ) : null}
      <ul className="report-monsters small">
        {r.monsters.map((m) => (
          <li key={m.monster}>
            <strong>{m.known ? ix.monster(m.monster).name : "???"}</strong>{" "}
            <span className="muted">
              {m.share ? `${Math.round(m.share * 100)}% of groups` : "rare"}
              {m.counted !== undefined ? ` · scouts counted ${m.counted}` : ""}
            </span>
            {m.known ? (
              <span className="muted">
                {m.tier >= 2 ? ` · ${TIER_NAMES[m.tier]!.toLowerCase()}` : ""}
                {ix.monster(m.monster).variant && " · miniboss"}
                {m.ambusher ? " · ambusher" : ""}
                {m.weakTo.length ? ` · weak to ${m.weakTo.join(", ")}` : ""}
                {m.shrugsOff.length ? ` · shrugs off ${m.shrugsOff.join(", ")}` : ""}
                {m.ward ? <span className="warn">{` · can't be hurt yet (${m.ward})`}</span> : ""}
                {m.tricks ? <span className="report-tricks">{` · ${m.tricks}`}</span> : ""}
              </span>
            ) : (
              <span className="muted"> · nobody here has met one</span>
            )}
          </li>
        ))}
      </ul>
      {r.warnings.length ? (
        <ul className="warnings">
          {r.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : party.length ? (
        <p className="small good">No known matchup issues. Unseen threats are still possible.</p>
      ) : null}
    </Fold>
  );
}
