import {Relief} from "./town/StationLinks";
import {useState} from "react";
import {Funeral,lossPlace} from "./town/Funeral";
import {RollEntry} from "./town/Morning";
import {rescueArrival} from "../sim/town/cage";
/**
 * Lost parties and rescue runs (M5, DESIGN.md §10), the guild's news, and the
 * talk around town. Rules live in src/sim/town/.
 */
import { Fold, showFold } from "./Fold";
import { library } from "../content";
import {
  burialCost,
  cancelRescue,
  grumbles,
  resurrect,
  resurrectQuote,
  materialWords,

  type TownState,
} from "../sim/town";
import {risingNight} from "../sim/town/read";
import { risenName } from "../sim/fallen";
import { heroTitle } from "../sim/hero";
import { ix } from "./game";
import { SearchButtons } from "./town/Away";
import type { Act } from "./town/shared";

/** Where parties fell, who's waiting, and what the monsters walked off with. */
export function LostPanel({ town, act }: { town: TownState; act: Act }) {
  const risen = town.risen;
  // Sites of parties the town hasn't heard from yet stay hidden (M7.02).
  const sites = town.sites.filter((s) => !s.outing);
  if (!sites.length && !town.scavenged.length && !risen.length) return null;
  const byFloor = new Map<number, typeof town.scavenged>();
  for (const g of town.scavenged) byFloor.set(g.floor, [...(byFloor.get(g.floor) ?? []), g]);
  return (
    <Fold id="lost" title="Lost in the dungeon" className="lost" defaultOpen>
      <ul className="sites">
        {sites.map((s) => {
          const planned = town.orders.rescue === s.id;
          if (s.unknown)
            return (
              <li key={s.id} id={"site-"+s.id} className={`site${planned ? " planned" : ""}`}>
                <h3>
                  {s.party ?? "A party"}, lost on the way to floor {s.heading ?? s.floor}{" "}
                  <span className="muted small">(given up for lost)</span>
                </h3>
                <p className="small">
                  They were heading for floor {s.heading ?? s.floor} and never came back. Nobody
                  knows where they are, or whether anyone is still alive. A party sent to look
                  searches the way down.
                </p>
                {planned ? (
                  <PlannedNote town={town} act={act} />
                ) : (
                  <SearchButtons town={town} act={act} id={s.id} planned={false} />
                )}
              </li>
            );
          const arrive = rescueArrival(ix,town,s.floor);
          const gear = s.items.filter((i) => i.keep).length;
          const loot = s.items.length - gear;
          return (
            <li key={s.id} id={"site-"+s.id} className={`site${planned ? " planned" : ""}`}>
              <h3>
                Floor {s.floor}, {s.room ? `room ${s.room}` : "on the way back up"}{" "}
                <span className="muted small">(fell on day {s.day})</span>
              </h3>
              <Relief town={town} act={act} site={s}/>
              {s.trapped.map((x) => {
                const left = x.until - town.day + 1;
                const late = x.until < arrive;
                return (
                  <p key={x.hero.id} className={late ? "small warn" : "small"}>
                    <strong>{x.hero.name}</strong> ({heroTitle(ix, x.hero)}) is trapped, alive.{" "}
                    {s.visitor ? "Search underway. The clock is paused until the party returns." : late
                      ? `A party leaving today would get there too late.`
                      : `${left} ${left === 1 ? "day" : "days"} left: estimated arrival from today is day ${arrive}.`}
                  </p>
                );
              })}
              {s.bodies.map((b) => {
                const rises = risingNight(ix,town,b.died,s.heard);
                return (
                  <p key={b.id} className={b.risen ? "small muted" : "small warn"}>
                    <strong>{b.hero.name}</strong>
                    {s.visitor ? " · Site secured during the search. Rising is paused until the party returns." : b.risen
                      ? "'s remains lie here, put down for good."
                      : rises===Infinity?"’s remains lie still."
                      : `'s body lies here. Unless it's brought home, it rises on day ${rises}.`}
                  </p>
                );
              })}
              <p className="small">
                {gear ? `${gear} ${gear===1?"piece":"pieces"} of their gear` : "None of their gear"}
                {loot ? ` and ${loot} things they'd found` : ""} still lie there.
                {gear || loot ? " Monsters pick it over every night." : ""}
              </p>
              {s.visitor ? (
                <p className="small muted">{town.outings.find(o=>o.id===s.visitor)?.name??"Search party"} dispatched. Recovery confirmed on return.</p>
              ) : planned ? (
                <PlannedNote town={town} act={act} />
              ) : (
                <SearchButtons town={town} act={act} id={s.id} planned={false} />
              )}
            </li>
          );
        })}
      </ul>
      {risen.length ? (
        <>
          <h3>The risen</h3>
          <ul className="small">
            {risen.map((r) => {
              const kit = Object.values(r.equipment).filter((id): id is string => !!id);
              return (
                <li key={r.id}>
                  <strong>{risenName(ix, r)}</strong> walks floor {r.floor}, risen on day {r.rose}
                  {kit.length
                    ? `, still wearing their ${kit.map((id) => ix.item(id).name.toLowerCase()).join(", ")}`
                    : ""}
                  .{" "}
                  <span className="muted">
                    Put them down to bring their body home. Anyone who knew them will hate it.
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {byFloor.size ? (
        <>
          <h3>Carried off by monsters</h3>
          <ul className="small">
            {[...byFloor].map(([floor, list]) => (
              <li key={floor}>
                Floor {floor}:{" "}
                {list
                  .map(
                    (g) => `${g.owner ? `${g.owner}'s ` : ""}${ix.item(g.item).name.toLowerCase()}`,
                  )
                  .join(", ")}
                . <span className="muted">Kill whoever has it to get it back.</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Fold>
  );
}

function PlannedNote({ town, act }: { town: TownState; act: Act }) {
  return (
    <p className="small">
      <strong>The next party to go down will search here.</strong>{" "}
      {town.party.length ?
        <button type="button" className="btn" onClick={()=>showFold("party","party-check")}>Review departure</button> :
        <button type="button" className="btn" onClick={()=>showFold("roster","roster-heading")}>Choose heroes</button>}{" "}
      <button type="button" className="link" onClick={() => act((t) => cancelRescue(ix, t))}>
        Cancel
      </button>
    </p>
  );
}

/** Bodies brought home (DESIGN.md §10): bring them back at the Temple, or bury them. */
export function FallenDecisions({town}:{town:TownState}){
  const burial=burialCost(ix,town);
  const old=town.bodies.filter(b=>town.day-b.died>7);
  return <>{!!old.length&&<button className="btn" onClick={()=>showFold("fallen","fallen-heading")}>{old.length} fallen awaiting your decision · Review</button>}
  {town.bodies.filter(b=>!old.includes(b)).map(b=>{
    const {terms,why}=resurrectQuote(ix,town,b.id);
    return <details className="fallen-decision" key={b.id}>
      <summary><strong>{b.hero.name} · Day {b.died} · {b.risen?"Awaiting burial":"Raise or bury"}</strong></summary>
      <RollEntry town={town} hero={b.hero} day={b.died} status={lossPlace(town.memorial.find(m=>m.heroId===b.hero.id),b)}/>
      {!b.risen&&terms&&<div>Resurrection · {terms.gold} gold
        {Object.keys(terms.materials).length?" plus "+materialWords(ix,terms.materials):""} · {terms.levels} level{terms.levels===1?"":"s"} lost</div>}
      {!b.risen&&why&&<div className="warn">{why}</div>}
      <div>{burial===undefined?"Build or repair the Graveyard for burial":"Burial · "+burial+" gold"}</div>
      <button className="btn" onClick={()=>showFold("fallen","body-"+b.id)}>Review {b.hero.name}’s options</button>
      <button className="btn" onClick={e=>{
        const card=e.currentTarget.closest("details")!;
        card.open=false;
        card.querySelector("summary")?.focus();
      }}>Decide later</button>
    </details>;
  })}</>;
}

export function FallenPanel({ town, act }: { town: TownState; act: Act }) {
  const bodies = town.bodies;
  const [selected,select]=useState<{body:string;hero:string}>();
  const service=selected&&<Funeral key={selected.body} town={town} act={act} heroId={selected.hero}
    body={bodies.find(b=>b.id===selected.body)} close={()=>select(undefined)}/>;
  if (!bodies.length) return service??null;
  const burial = burialCost(ix, town);
  return (
    <>{service}<Fold id="fallen" title="The fallen" defaultOpen>
      <p className="small muted">
        Bodies brought home wait here. The Temple can bring a hero back, at the cost of their most
        recent levels (each comes back as it was once they earn the XP again). The Graveyard lays
        them to rest, and the guild takes heart.
      </p>
      <ul className="sites">
        {bodies.map((b) => {
          const q = resurrectQuote(ix, town, b.id);
          return (
            <li key={b.id} className="site" id={"body-"+b.id}>
              <RollEntry hero={b.hero} town={town} day={b.died} status={"Fell on day "+b.died+" · "+lossPlace(town.memorial.find(m=>m.heroId===b.hero.id),b)}/>
              {b.risen ? (
                <p className="small muted">Rose once already. They can only be buried.</p>
              ) : q.terms ? (
                <p className="small">
                  {!!b.hero.revival && <strong>Return #{b.hero.revival.count + 1} · Allow a night above ground or lose at least 5 trust. </strong>}
                  <strong>Returns without equipment or supplies. Check the hero’s kit in Roster before sending them back below. </strong>
                  The priests ask {q.terms.gold} gold
                  {Object.keys(q.terms.materials).length
                    ? ` and ${materialWords(ix, q.terms.materials)}`
                    : ""}
                  .{" "}
                  {q.terms.levels
                    ? `${b.hero.name} would lose ${q.terms.levels} ${q.terms.levels === 1 ? "level" : "levels"} (back to level ${b.hero.level - q.terms.levels}).`
                    : `${b.hero.name} is only level 1, so has no levels to lose.`}
                </p>
              ) : null}
              {q.rosterFull&&<div>
                <p>Make room before raising {b.hero.name}. Dismissal is permanent and lives under History on a hero’s sheet.</p>
                <button className="btn" onClick={()=>showFold("buildings","building-guild-hall")}>Review Guild Hall capacity</button>
                <button className="btn" onClick={()=>showFold("roster","retirement")}>Review retirement and roster</button>
              </div>}
              {q.why && !b.risen ? <p className="small warn">{q.why}</p> : null}
              <div className="row-buttons">
                {!!q.terms?.levels && (town.buildings.temple??0)>=2 &&
                  <button className="btn" disabled={!!q.why||town.gold<q.terms.gold+500}
                    onClick={()=>act(t=>resurrect(ix,t,b.id,true))}>
                    Resurrect with vigil · keep one extra level · {q.terms.gold+500} gold plus materials
                  </button>}
                {!b.risen ? (
                  <button
                    type="button"
                    className="btn"
                    disabled={!!q.why}
                    title={q.why}
                    onClick={() => act((t) => resurrect(ix, t, b.id))}
                  >
                    Resurrect
                  </button>
                ) : null}{" "}
                <button
                  type="button"
                  className="btn"
                  disabled={burial === undefined || town.gold < burial}
                  title={
                    burial === undefined
                      ? "You need a Graveyard."
                      : town.gold < burial
                        ? `A burial costs ${burial} gold.`
                        : undefined
                  }
                  onClick={() => select({body:b.id,hero:b.hero.id})}
                >
                  Bury {b.hero.name}…{burial!=null?` (${burial} gold)`:""}
                </button>
              </div>
              {burial===undefined ? <button className="link" onClick={()=>showFold("buildings","building-graveyard")}>
                {town.buildings.graveyard?"Repair":"Build"} the Graveyard for burial →</button> :
                town.gold<burial&&<p className="small warn">Short of {burial-town.gold} gold for burial.</p>}
            </li>
          );
        })}
      </ul>
    </Fold></>
  );
}

/** Recent news and what heroes are saying. */
export function TalkPanel({ town }: { town: TownState }) {
  const talk = grumbles(ix, town);
  if (!town.news.length && !talk.length) return null;
  return (
    <Fold id="talk" title="Around the guild" summary={town.news.at(-1)?.text}>
      {town.news.length ? (
        <ul className="news small">
          {[...town.news]
            .reverse()
            .slice(0, 6)
            .map((n, i) => (
              <li id={`news-line-${i}`} key={i} className={n.tone ? `news-${n.tone}` : undefined}>
                <span className="muted">Day {n.day}.</span> {n.text}
              </li>
            ))}
        </ul>
      ) : null}
      {talk.length ? (
        <ul className="talk small">
          {talk.map((g, i) => (
            <li key={i}>{g.text}</li>
          ))}
        </ul>
      ) : null}
    </Fold>
  );
}

/** Heroes who quit, for the memorial panel. */
export function Departed({ town }: { town: TownState }) {
  if (!town.departed.length) return null;
  return (
    <>
      <h3>Moved on</h3>
      <ul className="memorial small">
        {[...town.departed].reverse().map((d, i) => (
          <li key={i}>
            <strong>{d.name}</strong>, {library.classes.find((c) => c.id === d.classId)?.name}. Quit
            on day {d.day}
            {d.took.length
              ? `, taking their ${d.took.map((id) => ix.item(id).name.toLowerCase()).join(", ")}`
              : ""}
            .
          </li>
        ))}
      </ul>
    </>
  );
}
