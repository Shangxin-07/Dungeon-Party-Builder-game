import { departureSummary } from "./orderSummary";
import {FloorScene} from "../art/FloorScene";
import {journeyPlan,rescueArrival} from "../../sim/town/cage";
import {callMedic,guildRescuePlan} from "../../sim/town/guildRescue";
import { rescueCrew, prepareSearch } from "../../sim/town/relief";
import { fatigueTier } from "../../sim/hero";
/**
 * Parties out in the dungeon (M7.02, DESIGN.md §17.1-17.3). The town only
 * has the clock and the day they're expected back: what happens below stays
 * below until someone comes home or finds them.
 */
import { Fold, showFold } from "../Fold";
import { askConfirm } from "../Confirm";
import { readyHeroes } from "../../sim/town/career";
import { heroTitle } from "../../sim/hero";
import {
  giveUp,
  outingStatus,
  planRescue,
  rescueTarget,
  type Outing,
  type TownState,
} from "../../sim/town";
import { ix } from "../game";
import { Portrait } from "../art/Portrait";
import { partyOutline } from "./Party";
import type { Act } from "./shared";

/** "away 2 days · expected back day 14", and how worried to be. */
export function awayLine(town: TownState, o: Outing): { text: string; tone?: "warn" } {
  const days = town.day - o.left;
  const away = days ? `away ${days} ${days === 1 ? "day" : "days"}` : "set off today";
  const status = outingStatus(ix, town, o);
  if (status === "lost")
    return { text: `${away} · due back day ${o.expected} · possibly lost`, tone: "warn" };
  if (status === "overdue")
    return { text: `${away} · due back day ${o.expected} · overdue`, tone: "warn" };
  return { text: `${away} · expected back day ${o.expected}` };
}

/** The parties below, the clock, and searches for any that are overdue. */
export function AwayPanel({ town, act }: { town: TownState; act: Act }) {
  const outings = town.outings;
  if (!outings.length) return null;
  const searching = rescueTarget(town)?.outing?.id;
  return (
    <Fold
      id="away"
      title="Down below"
      defaultOpen
      summary={outings.map((o) => `${o.name}: ${awayLine(town, o).text}`).join("; ")}
    >
      <ul className="sites">
        {outings.map((o) => {
          const line = awayLine(town, o);
          const late = town.day > o.expected;
          const days = o.expected + ix.lib.rescue.giveUpDays - town.day;
          const searchingNow = outings.find(team => team.result.orders.rescue === o.id);
          return (
            <li
              key={o.id}
              id={`outing-${o.id}`}
              className={`site away-party party-outlined${searching === o.id ? " planned" : ""}`}
              style={{ borderColor: partyOutline(o.party) }}
            >
              <h3>
                {o.name} <span className={`small ${line.tone ?? "muted"}`}>({line.text})</span>
              </h3>
              <FloorScene depth={o.result.orders.targetFloor} caption={o.result.orders.rescue?"Search":"Destination"}/>
              <div className="small">{departureSummary(o.result.orders)}</div>
              <div className="route-clock">
                <span>Left day {o.left}</span><span>{late?"Late by "+(town.day-o.expected)+"d":"Due day "+o.expected}</span>
                <progress aria-label="Time elapsed to expected return" max={Math.max(1,o.expected-o.left)}
                  value={Math.min(town.day,o.expected)-o.left}/>
              </div>
              <small className="muted">Estimated schedule · Actual progress unknown</small>
              <div className="party-row-faces">
                {o.party.map((h) => (
                  <span key={h.id} title={`${h.name}, ${heroTitle(ix, h, true)}`}>
                    <Portrait hero={h} size={30} />
                  </span>
                ))}
                {o.porterParty.map((h) => (
                  <span key={h.id} className="porter-face" title={`${h.name}, porter`}>
                    <Portrait hero={h} size={24} />
                  </span>
                ))}
              </div>
              {late ? (
                <>
                  {o.givenUp === undefined && <p className="small warn">
                    {days > 0 ? days + (days === 1 ? " day" : " days") + " until the guild stops waiting" : "The search is urgent"}.
                    {" "}They may still return. Delaying a rescue risks losing survivors.
                  </p>}
                  {searchingNow ? <p>{searchingNow.name} is searching.</p> :
                    <SearchButtons town={town} act={act} id={o.id} planned={searching === o.id} />}
                  {o.givenUp !== undefined ? (
                    <p className="small muted">
                      Given up for lost on day {o.givenUp}. If they ever come home, they'll be
                      welcome.
                    </p>
                  ) : outingStatus(ix, town, o) === "lost" ? (
                    <p className="small">
                      <button
                        type="button"
                        className="link danger"
                        title="Take them off the roster and the payroll, to make room for new hires. If they turn up, they're back."
                        onClick={async () => {
                          if (await askConfirm({ message: "Move " + o.name + " to the memorial and free their roster places? You may still search for them.",
                            ok: "Give up for lost", cancel: "Keep waiting", danger: true }))
                            act(t => giveUp(ix, t, o.id));
                        }}
                      >
                        Give them up for lost
                      </button>
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="small muted">
                  If they aren't back by day{" "}
                  {o.expected + ix.lib.rescue.overdueDays}, they're overdue.
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </Fold>
  );
}

/** Order the next trip to be a search: a fast rescue for the living, or a recovery. */
export function SearchButtons({
  town,
  act,
  id,
  planned,
}: {
  town: TownState;
  act: Act;
  id: string;
  planned: boolean;
}) {
  const mission = town.orders.mission ?? "recover";
  const fit = readyHeroes(ix,town);
  const crew = rescueCrew(ix,town);
  const selected = fit.filter(h => town.party.includes(h.id));
  const site = town.sites.find(s => !s.outing && s.id === id);
  const floor = site ? (site.unknown ? site.heading ?? site.floor : site.floor)
    : town.outings.find(o => o.id === id)?.result.orders.targetFloor;
  const arrival=floor?rescueArrival(ix,town,floor):town.day;
  const ride=floor?journeyPlan(ix,town,floor):undefined;
  const aid=guildRescuePlan(ix,town,id);
  const fare=aid?.lift?aid.cost+" gold for "+(aid.transfer?"both cages":"the cage"):"on foot at no cost";
  const button = (m: "rescue" | "recover", label: string, title: string) => (
    <button
      type="button"
      className={`btn${planned && mission === m ? " btn-on" : ""}`}
      aria-pressed={planned && mission === m}
      title={title}
      onClick={() => act((t) => planRescue(ix, t, id, m))}
    >
      {label}
    </button>
  );
  return (
    <div className="guild-plan small">
      <div>Search to floor {floor} · {fit.length} fit at home · {selected.length} selected</div>
      {floor && fit.length>0 && <div>Leaving today · estimated arrival day {arrival}
        {ride?.emergency?" · emergency extraction":ride?.transfer?" · by both cages":ride?.lift?" · by cage":" · on foot"}.
        {site&&!site.unknown&&site.trapped.map(x=><div key={x.hero.id} className={x.until<arrival?"warn":""}>
          {x.hero.name} · supplies through day {x.until}{x.until<arrival?" · likely too late":""}
        </div>)}
      </div>}
      {!fit.length && <div className="warn">No fit rescuers at home.{(!aid||aid.block)&&" Use Next day to wait for news."}</div>}
      {aid&&<details>
        <summary>Call in a rescue favour</summary>
        {aid.block?<p className="warn">{aid.block}</p>:<>
          <p>A friendly medic at the Pit can bring one survivor home today · {fare}. Bodies and loose gear stay below.</p>
          {aid.providers.map(({guild,medic})=><div key={guild.id}>
            <strong>{guild.name}</strong>
            <div className="row-buttons">{aid.targets.map(h=><button key={h.id} type="button" className="btn small"
              onClick={async()=>{
                if(await askConfirm({message:"Spend your favour with "+guild.name+"? "+medic+" will bring "+
                  h.name+" home from floor "+floor+" today · "+fare+". Bodies and loose gear stay below.",ok:"Call in favour"}))
                  act(t=>t===town?callMedic(ix,t,id,h.id,guild.id):t);
              }}>Ask {medic} to rescue {h.name}</button>)}</div>
          </div>)}
        </>}
      </details>}
      {fit.length === 1 && <div className="warn">A lone rescuer can also go missing.</div>}
      {crew.length > 0 && <details>
        <summary>Suggested search party · {crew.map(h=>h.name).join(", ")}</summary>
        <p>Prioritises a front line, healer and scout. Replaces the current selection only. Review before sending.</p>
        {crew.map(h=><div key={h.id}>{h.name} · {ix.cls(h.classId).name} {h.level}{fatigueTier(ix,h)?" · tired":""}{!h.equipment.weapon?" · unarmed":""}</div>)}
        {site && !site.unknown && site.trapped.length>0 && site.trapped.every(x=>x.until<arrival) &&
          <div className="warn">Too late to reach the survivors. Recovery may still retrieve gear and bodies.</div>}
        <div className="warn">{!crew.some(h=>h.row==="front")?"No front line. ":""}
          {!crew.some(h=>h.classId==="cleric")?"No cleric. ":""}
          {crew.length===fit.length?"Nobody fit left to rescue this crew. ":""}
          {crew.length<3?"A small crew may be overwhelmed. ":""}
          {crew.some(h=>h.level<(floor??1))?"Some rescuers are below the target floor’s level.":""}</div>
        {(["rescue","recover"] as const).map(m=><button className="btn small" key={m}
          onClick={()=>{act(t=>prepareSearch(ix,t,id,m));showFold("party","party-check");}}>
          Prepare {m==="rescue"?"rescue":"recovery"}</button>)}
      </details>}
      <p>Rescue travels fast for survivors. Recovery brings back bodies and gear. Both risk fights on the way.</p>
      <div className="row-buttons">
      {button(
        "rescue",
        "Plan rescue",
        "For the living: travels light and fast, slips past fights where its scout can, and leaves the dead and the gear",
      )}
      {button(
        "recover",
        "Plan recovery",
        "For the dead and everything they had: walks at the usual pace and carries what it can",
      )}
      </div>
      {planned && <p>Orders set for floor {town.orders.targetFloor}. Nobody has left yet.{" "}
        <button className="link" onClick={() => showFold("roster", "roster-heading")}>Choose heroes</button>
        {selected.length > 0 && <> · <button className="link" onClick={() => showFold("party", "party-check")}>Review departure</button></>}
      </p>}
    </div>
  );
}
