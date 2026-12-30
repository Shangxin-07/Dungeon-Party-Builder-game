import {Moment} from "../art/Moment";
import { ExpeditionReview } from "./ExpeditionReview";
import {TurnNote} from "../ReplayTimeline";
import {FloorScene} from "../art/FloorScene";
import {Badge} from "./Alignment";
import { floorWay } from "../../sim/town/renown";
import { sealCelebration } from "../../sim/town/stones";
import {footholdRules} from "../../sim/town/foothold";
import {fatigueCost} from "../../sim/fatigue";
import { runeHits, runeTotals } from "../../sim/equipment";
/**
 * The debrief (M7.03, DESIGN.md §17.4): when a party is back, what the trip
 * amounted to (the tally, each line opening to the detail), and the haul
 * waiting for the player to sell, salvage or keep. Other trips stay listed,
 * each with its own debrief and a replay.
 */
import { onShowTarget } from "../Fold";
import { unpackTrip, type ArchivedTrip } from "../../sim/replayArchive";
import { missingContent } from "../../sim/save";
import { useLayoutEffect, useMemo, useState } from "react";
import { stoneOrder, timeBelow } from "../../sim/expedition";
import {
  HAUL_RULES,
  haulPlan,
  haulSale,
  materialWords,
  salvageOf,
  researchDesks,
  researchPlan,
  researchable,
  salvageYield,
  setHaulRule,
  settleHaul,
  tripTally,
  type HaulChoice,
  type HaulRule,
  type HeldItem,
  type TownState,
  type TripReport,
} from "../../sim/town";
import { ItemIcon, MonsterIcon } from "../art/Icon";
import { Portrait, SheetAccess } from "../art/Portrait";
import { FindCard } from "./Archaeology";
import { ix } from "../game";
export { pendingSales } from "./casualties";
import {reportedCrew, returnCount} from "../../sim/town/rollCall";
import { shardHonours, pendingSales, reportLine, rescueLine, madeItBack, casualties, firstDebrief, heartReport } from "./casualties";
import { tripKey, type Act } from "./shared";
import { tripBalance } from "./advice";
import { TripTown } from "./Trip";

const WHAT = {
  returned: "came home with orders carried out",
  retreated: "turned back early",
  wiped: "fell in the dungeon",
  holed: "holed up below",
} as const;

const RULE_WORDS: Record<HaulRule, string> = {
  sell: "Sell everything",
  salvage: "Salvage what breaks down, sell the rest",
  keep: "Keep everything",
};

/** How a lair went (M7.08), in words. */
function lairLine(id: string, outcome: string): string {
  const lair = ix.lair(id);
  const beast = ix.monster(lair.monster).name;
  const where = lair.name.replace(/^The /, "the ");
  return (
    {
      fetched: `They crept into ${where} and out again without waking the ${beast}.`,
      slain: `They killed the ${beast} and emptied ${where}.`,
      fled: `They ran from the ${beast}: nothing they had could hurt it. The Library needs to study it first.`,
      fought: `They fought the ${beast} and couldn't finish it.`,
      empty: `${where[0]!.toUpperCase()}${where.slice(1)} was empty: the ${beast} is dead.`,
    }[outcome as "fetched"] ?? ""
  );
}

const hoursWord = (h: number, departure: number) => {
  const day = Math.floor((ix.lib.time.startHour + h) / 24) + departure;
  const hour = Math.floor((ix.lib.time.startHour + h) % 24);
  return `day ${day}, ${String(hour).padStart(2, "0")}:00`;
};

// Keep these drafts while a replay or a rescue plan replaces the report pane.
export function useReportDraft() {
  const [pick, setPick] = useState<string>();
  const [picked, setPicked] = useState<Record<string, HaulChoice>>({});
  return {pick, setPick, picked, setPicked};
}

export function DebriefPanel({
  review,
  town,
  act,
  onWatch,
}: {
  review: ReturnType<typeof useReportDraft>;
  town: TownState;
  act: Act;
  onWatch: (trip: TripReport, initialEvent?:number) => void;
}) {
  const trips = [...town.trips].reverse();
  const {pick, setPick, picked, setPicked} = review;
  useLayoutEffect(() => onShowTarget(target => {
    if (target.startsWith("trip-") && town.trips.length)
      setPick(tripKey(town.trips.at(-1)!) + "/" + target.slice(5));
  }), [town.trips, setPick]);
  const waiting = town.haul;

  const choices = { ...haulPlan(ix, town), ...picked };
  if (!trips.length && !waiting.length) return null;
  const key = (t: TripReport) => tripKey(trips[0]!) + "/" + tripKey(t);
  const prefix=trips.length?tripKey(trips[0]!)+"/":"";
  const selectReport=(k?:string)=>{
    setPick(k?prefix+k:undefined);
    requestAnimationFrame(()=>document.getElementById("debrief-heading")?.focus());
  };
  const entry=town.replayArchive?.find(a=>prefix+a.key===pick);
  if(entry)return <ArchiveReport entry={entry} town={town} onWatch={onWatch} select={selectReport}/>;
  const trip = trips.find(t => key(t) === pick) ??
    firstDebrief(trips);
  const latest = trips.filter(t=>t.back===trip?.back);
  const grouped = latest.length>1;
  const others = trips.filter(t=>t!==trip&&(!grouped||!latest.includes(t)));
  const body = (
    <>
      {trip ? <Debrief act={act} town={town} choices={choices} trip={trip} onWatch={onWatch} /> : null}
      {waiting.length ? <HaulChoices town={town} act={act} choices={choices} setPicked={setPicked} /> : null}
    </>
  );
  const watch = trip ? (
    <button type="button" className="btn" onClick={() => onWatch(trip)}>
      Watch the trip
    </button>
  ) : null;
  // The debrief has the centre pane's tab to itself (M8.42), so it is never folded away.
  return (
    <section id={trip ? "trip-"+tripKey(trip) : undefined} className="panel debrief" aria-labelledby="debrief-heading">
      {!!others.length&&<details className="report-index">
        <summary>Other trips · {others.length} {others.length===1?"report":"reports"}</summary>
        {others.map(t=><div key={tripKey(t)}>
          <button className="btn" onClick={e=>{
            e.currentTarget.closest("details")!.open=false;
            setPick(key(t));
            requestAnimationFrame(()=>document.getElementById("debrief-heading")?.focus());
          }}>Day {t.back??t.day} · {t.name??"Expedition"} · {t.account?"Partial account":"Debrief"}<small>{t.party.map(h=>h.name).join(", ")}</small></button>
          <button className="link" onClick={()=>onWatch(t)}>Watch it</button>
        </div>)}
      </details>}
      {!!town.replayArchive?.length&&<details className="report-index replay-archive">
        <summary>Replay archive · {town.replayArchive.length} older {town.replayArchive.length===1?"report":"reports"}</summary>
        {[...town.replayArchive].reverse().map(a=><div key={a.key}>
          <button type="button" className="btn" onClick={()=>selectReport(a.key)}>
            Day {a.day} · {a.name??"Expedition"}{a.witness?" · Witness · "+a.witness:""}
            <small>{a.heroes.join(", ")}</small>
          </button>
        </div>)}
      </details>}
      {grouped&&<section className="report-picker" aria-label="Reports from the same day">
        <h3>Day {latest[0]!.back} · {latest.length} expedition reports</h3>
        <div className="return-list">{latest.map(t=>{
          const pending=t.receipts?.pending.length??0;
          return <button className="btn" key={tripKey(t)} aria-pressed={trip===t} onClick={()=>setPick(key(t))}>
            <strong>{t.name??"Expedition"} · {trip===t?"Viewing":"Read report"}</strong>
            <SheetAccess.Provider value={null}><span className="report-faces">{t.party.map(h=><Portrait key={h.id} hero={h} size={32}/>)}</span></SheetAccess.Provider>
            <small>{t.party.map(h=>h.name).join(", ")}</small>
            <small>{reportLine(t,town,choices)}</small>
            {!t.account&&t.receipts&&<small>{pending?pending+" to settle · "+pendingSales(town,t,choices)+" gold in proposed sales":"No haul waiting"}</small>}
          </button>;
        })}</div>
        {waiting.length>0&&<p>One shared haul below. Switching reports keeps your choices. Done settles all crews together.</p>}
      </section>}
      <div className="fold-head">
        <h2 id="debrief-heading" tabIndex={-1}>
          {trip?.account ? "Witness report" : "Debrief"}
          {trip?.name ? `: ${trip.name}` : ""}
        </h2>
        <span className="fold-summary">
          {waiting.length
            ? `${waiting.length} ${waiting.length === 1 ? "piece" : "pieces"} of haul waiting`
            : summary(trip!)}
        </span>
        <span className="fold-actions">{watch}</span>
      </div>
      {body}
    </section>
  );
}

// Archive entries cannot reopen orders or include the current haul.
function ArchiveReport({entry,town,onWatch,select}:{
  entry:ArchivedTrip;town:TownState;onWatch:(trip:TripReport)=>void;select:(key?:string)=>void;
}){
  const trip=useMemo(()=>{
    try{
      const report=unpackTrip(entry.report);
      if(tripKey(report)!==entry.key || entry.day!==report.day ||
        missingContent(ix,{...town,trips:[report],lastTrip:undefined}).length)return;
      return report;
    }catch{return;}
  },[entry,town]);
  const final=trip?.account && (town.trips.find(t=>!t.account&&t.seed===trip.seed&&t.day===trip.day)
    ?? town.replayArchive?.find(a=>!a.witness&&a.day===trip.day&&a.key===trip.seed+":"));
  return <section id={"trip-"+entry.key} className="panel debrief archived-report" aria-labelledby="debrief-heading">
    <h2 id="debrief-heading" tabIndex={-1}>Replay archive · Day {entry.day}</h2>
    <button type="button" className="btn" onClick={()=>select()}>Recent reports</button>
    {trip?<><p>{summary(trip)}</p>
      <p>{entry.heroes.join(", ")}</p>
      <button type="button" className="btn btn-main" onClick={()=>onWatch(trip)}>Watch the trip</button>
      {final&&<button type="button" className="btn" onClick={()=>select("key" in final?final.key:tripKey(final))}>Read full report</button>}
      {!trip.account&&<TripTown trip={trip}/>}
    </>:<p role="alert">This replay cannot be opened. Try an earlier recovery point. The other reports are still available.</p>}
  </section>;
}

/** One trip's tally: each line opens to the detail. */
function Debrief({
  town, choices, act,
  trip,
  onWatch,
}: {
  town: TownState;
  trip: TripReport;
  choices: Record<string, HaulChoice>;
  act: Act;
  onWatch: (trip: TripReport, initialEvent?:number) => void;
}) {
  const r = trip.result;
  const t = tripTally(ix, trip);
  const turn=r.log.findIndex(e=>e.kind==="retreat"&&e.turn?.cause!=="return"&&
    (e.turn||(!trip.account&&r.outcome==="retreated")));
  const dead = r.party.filter((h) => h.condition === "dead");
  const todo = waitingOn(town, trip);
  const exertion=fatigueCost(ix,r);
  const balance = tripBalance(trip);
  const expected = pendingSales(town,trip,choices);
  const net = balance?.net === undefined ? undefined : balance.net + expected;
  return (
    <div className="tally">
      {casualties(trip) && <p className="warn"><strong>{casualties(trip)}</strong></p>}
      {shardHonours(trip).map(s=><section key={s.id} className="shard-honour">
        <strong><Moment kind="honour"/>{s.title}</strong>
        <div>{s.detail}</div>
        <small>{trip.name??"The crew"} · {trip.party.map(h=>h.name).join(", ")}</small>
      </section>)}
      <ExpeditionReview town={town} trip={trip}/>
      {trip.fieldFind&&town.excavations?.[trip.fieldFind.floor]&&
        <div><strong>{trip.fieldFind.followup?"Trail completed":"Archaeological find"} · Current record</strong>
          <FindCard town={town} act={act} find={town.excavations[trip.fieldFind.floor]!}/></div>}
      {heartReport(trip) && <p className="guild-plan">{heartReport(trip)}</p>}
      {!trip.account&&r.orders.bearer && <p className="guild-plan">
        {r.shards?.includes(r.orders.bearer) ? (madeItBack(trip)?"Challenge won · Shard brought home.":"The shard was found but the crew did not return.") :
          "Challenge unfinished · The lair stays mapped for another attempt."}
      </p>}
      {!trip.account&&(r.stoneSet ? <section className="guild-plan good">
        <strong>{ix.floor(r.stoneSet.floor).name} sealed · {ix.item(r.stoneSet.stone).name}</strong>
        <p>{sealCelebration(r.stoneSet.floor)} {floorWay(ix,r.stoneSet.stone,r.stoneSet.floor)?.blessing.name} applies while the gateway holds. Check strain in the Hearthstone panel.</p>
      </section> : stoneOrder(r.orders) && <p className="warn">Seal not set · The stairs remain unguarded by this stone. Check the returning packs or the lost party site.</p>)}
      {!trip.account&&trip.discoveries?.map((d,i)=>{
        const h=r.party.find(x=>x.id===d.who);
        return h&&<article key={i} className="roll-entry">
          <Portrait hero={h} size={64}/>
          <div><strong>{h.name} · {d.title}</strong> <Badge hero={h}/><p>{d.words}</p></div>
        </article>;
      })}
      {balance && <div className="guild-plan small">
        <strong>{net === undefined ? "Sale history unavailable" :
          (balance.pending ? "Estimated " : "") + (net > 0 ? "+" : "") + net + " gold after shares"}</strong>
        {balance.pending > 0 && <div>Current trip balance {balance.net} gold · selected sales +{expected} pending</div>}
        {" · "}{balance.xp} party XP · {dead.length} dead from this crew{madeItBack(trip)&&r.bodies?.length?" · brought home "+r.bodies.map(b=>b.hero.name).join(", "):""} · {trip.trapped?.length ?? 0} trapped
        <div>{balance.coins} coin + {balance.net === undefined ? "unknown" : balance.sales} sales{balance.gifts ? " + " + balance.gifts + " gifts" : ""}
          {" − "}{balance.shares} shares due{balance.pending ? " · " + balance.pending + (balance.pending === 1 ? " item unsettled" : " items unsettled") : ""}
        </div>
        {trip.stationCare?.map(line=><div className={line.includes(" unavailable · ")?"warn":"good"} key={line}>{line}</div>)}
        {r.activity&&<div>Trip fatigue +{exertion.total-(trip.footholdRelief??0)} · travel {exertion.travel} · exploration {exertion.exploration} · combat {exertion.combat}{trip.footholdRelief && <strong className="good"> · Floor 5 foothold −{trip.footholdRelief}{trip.footholdRelief>footholdRules.relief?" · used 1 glowcap":""}</strong>} · base recovery {ix.lib.wear.restPerDay}/night before age adjustments</div>}
        {runeHits(r.log).map(([label,s])=><div key={label}>{label} · {s.matches}/{s.hits} hits against matching foes · {s.extra} extra HP damage · {s.finishes} decisive blows</div>)}
        {runeTotals(r.log).map(([label,value])=><div key={label}>{label} · {value} HP</div>)}
        <div className="muted">Excludes town pay, equipment and restocking.</div>
        {trip.injuries && Object.keys(trip.injuries).length > 0 &&
          <div className="warn">Injured · {r.party.filter(h => trip.injuries?.[h.id]?.length).map(h => h.name).join(", ")}</div>}
        {r.intel?.length && (r.outcome === "returned" || r.outcome === "retreated") ?
          <div>Mapped {r.intel.length === 1 ? "floor" : "floors"} {r.intel.map(i => i.floor).join(", ")} · {r.slipped ?? 0} {r.slipped === 1 ? "group" : "groups"} avoided</div> : null}
        {r.outcome === "retreated" && turn<0 && <div className="warn">Early retreat. Check supplies, rest tired heroes and try a shorter trip.</div>}
      </div>}
      <ul className="debrief-faces" aria-label="Who went">
        {r.party.map((h) => (
          <li key={h.id} className={h.condition === "dead" ? "fallen" : ""}>
            <Portrait hero={h} size={44} />
            <span className="small">
              {h.name}
              {h.condition === "dead" ? " ✕" : h.injuries.length ? " (hurt)" : ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="small">
        {summary(trip)}{" "}
        <button type="button" className="link" onClick={() => onWatch(trip)}>
          Watch it
        </button>
      </p>
      {turn>=0&&<section className="guild-plan">
        <TurnNote event={r.log[turn]!}/>
        <button type="button" className="btn" onClick={()=>onWatch(trip,turn+1)}>Replay the decision</button>
      </section>}
      {trip.leader ? (
        <p className="small">
          Led by {trip.leader}.
          {trip.traits?.length
            ? ` ${trip.leader} came back ${trip.traits.join(" and ").toLowerCase()}.`
            : ""}
        </p>
      ) : null}
      {!trip.account && r.log.some(e=>e.handover) && <section className="guild-plan">
        <strong>Change of command</strong>
        {r.log.map((e,i)=>e.handover && <p key={i}>Floor {e.floor} · {e.text}{" "}
          <button type="button" className="btn" onClick={()=>onWatch(trip,i+1)}>Replay handover</button>
        </p>)}
      </section>}
      {r.intel?.length &&
      (r.outcome === "returned" || r.outcome === "retreated") &&
      !trip.account ? (
        <p className="small good">
          Scouted floor{r.intel.length === 1 ? "" : "s"}{" "}
          {r.intel
            .map((i) => i.floor)
            .join(", ")
            .replace(/, (\d+)$/, " and $1")}
          {r.slipped
            ? `, slipping past ${r.slipped} ${r.slipped === 1 ? "group" : "groups"} of monsters`
            : ""}
          . What they saw is in the scouting report.
        </p>
      ) : null}
      {r.lair && !trip.account ? (
        <p
          className={`small ${r.lair.outcome === "fetched" || r.lair.outcome === "slain" ? "good" : "warn"}`}
        >
          {lairLine(r.lair.id, r.lair.outcome)}
          {r.sneaked
            ? ` On the way they got past ${r.sneaked.past} ${r.sneaked.past === 1 ? "group" : "groups"} unheard and were heard by ${r.sneaked.heard}.`
            : ""}
        </p>
      ) : null}
      <details>
        <summary>
          <strong>Time below:</strong>{" "}
          {t.hours !== undefined ? timeBelow(t.hours) : `${t.days} days`}; deepest floor {t.deepest}
          {t.camps ? `; camped ${t.camps === 1 ? "once" : `${t.camps} times`} in the tunnels` : ""}
        </summary>
        <ul className="small">
          {t.floors.map((f) => (
            <li key={f.floor}>
              <strong>Floor {f.floor}</strong>
              {f.from !== undefined
                ? ` (${hoursWord(f.from, trip.day)} to ${hoursWord(f.to ?? f.from, trip.day)})`
                : ""}
              : {f.rooms.length} {f.rooms.length === 1 ? "room" : "rooms"}, {f.fights}{" "}
              {f.fights === 1 ? "fight" : "fights"}
              {f.rests ? `, rested ${f.rests === 1 ? "once" : `${f.rests} times`}` : ""}
              {f.camps ? `, camped ${f.camps === 1 ? "once" : `${f.camps} times`}` : ""}.
            </li>
          ))}
        </ul>
      </details>
      <details>
        <summary>
          <strong>Rooms visited:</strong> {t.rooms}
          {t.caches ? ` (${t.caches} hidden ${t.caches === 1 ? "cache" : "caches"} found)` : ""}
        </summary>
        <div className="route-list">
          {t.floors.map(f=><section key={f.floor}>
            <FloorScene depth={f.floor}/>
            {f.rooms.length?<ol>{f.rooms.map((room,i)=><li key={i}>
              {room.name}{room.what.length>0&&<small>{room.what.join(" · ")}</small>}
            </li>)}</ol>:<p>No rooms recorded.</p>}
          </section>)}
        </div>
      </details>
      <details>
        <summary>
          <strong>Monsters slain:</strong> {t.slainTotal}
          {t.biggest ? `; the biggest, ${t.biggest.name}, by ${t.biggest.by}` : ""}
          {t.slain.length ? (
            <span className="icon-strip" aria-hidden="true">
              {t.slain.map((l) => (
                <span key={l.id} className="icon-count" title={`${l.name} ×${l.count}`}>
                  <MonsterIcon id={l.id} name={l.name} size={28} />
                  {l.count > 1 ? <span className="kit-count">{l.count}</span> : null}
                </span>
              ))}
            </span>
          ) : null}
        </summary>
        {t.slain.length ? (
          <table className="haul">
            <thead>
              <tr>
                <th>Monster</th>
                <th>Slain</th>
                <th>By</th>
              </tr>
            </thead>
            <tbody>
              {t.slain.map((l) => (
                <tr key={l.id}>
                  <td>
                    <MonsterIcon id={l.id} name={l.name} size={20} />
                    {l.name}
                  </td>
                  <td>{l.count}</td>
                  <td>
                    {Object.entries(l.by)
                      .sort((a, b) => b[1] - a[1])
                      .map(([who, n]) => `${who || "no one in particular"}${n > 1 ? ` ×${n}` : ""}`)
                      .join(", ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="small muted">Nothing died at their hands.</p>
        )}
      </details>
      {!trip.account&&<>
      <details>
        <summary>
          <strong>Haul:</strong> {t.pieces} {t.pieces === 1 ? "piece" : "pieces"}
          {t.coins ? `, ${t.coins} gold in coin` : ""}
          {trip.materials && Object.keys(trip.materials).length
            ? `, ${materialWords(ix, trip.materials)}`
            : ""}
          <HaulIcons trip={trip} />
        </summary>
        <p className="small">
          {trip.coins !== undefined
            ? `The coins went straight into the purse and the materials into the store. ` +
              (trip.held
                ? `The rest was worth about ${trip.goldEarned - trip.coins} gold at the Market the day it came home${
                    town.haul.some((h) => h.day === trip.back && h.from === trip.name)
                      ? ": what's still waiting is below."
                      : ", and it's been dealt with."
                  }`
                : "")
            : `The Market paid ${trip.goldEarned} gold for it on the way in.`}
        </p>
        <SharesLine town={town} trip={trip} />
      </details>
      <details>
        <summary>
          <strong>The party:</strong> {trip.account ? "Partial account" : returnCount(reportedCrew(trip)!)}
          {dead.length ? `; the fallen: ${dead.map((h) => h.name).join(", ")}` : ""}
        </summary>
        <TripTown trip={trip} brief />
      </details>
      </>}
      {todo.length ? (
        <p className="small warn">
          <strong>Waiting on you:</strong> {todo.join("; ")}.
        </p>
      ) : null}
    </div>
  );
}

/** Choices a return brings: level-ups to spend, the hurt, raises asked for. */
function waitingOn(town: TownState, trip: TripReport): string[] {
  const back = trip.party
    .map((h) => town.roster.find((x) => x.id === h.id))
    .filter((h) => !!h)
    .filter((h) => !town.outings.some((o) => o.heroes.includes(h.id))&&!town.personal?.away.some(r=>r.id===h.id));
  const ups = back.filter((h) => h.levelUps.length).map((h) => h.name);
  const hurt = back.filter((h) => h.injuries.length).map((h) => h.name);
  const raise = back.filter((h) => h.raiseAsk).map((h) => h.name);
  const out: string[] = [];
  if (ups.length) out.push(`level-ups for ${ups.join(", ")} (Roster)`);
  if (hurt.length) out.push(`${hurt.join(", ")} hurt and benched until healed`);
  if (raise.length) out.push(`${raise.join(", ")} asking for a raise`);
  return out;
}

/** The haul waiting in town: each piece sold, salvaged or kept. */
function HaulChoices({ town, act, choices, setPicked }: {
  town: TownState; act: Act; choices: Record<string,HaulChoice>;
  setPicked: React.Dispatch<React.SetStateAction<Record<string,HaulChoice>>>;
}) {
  const held = town.haul;
  const choice = (h: HeldItem) => choices[h.id] ?? "sell";
  const smith = salvageYield(ix, town);
  const all = (c: HaulChoice) =>
    setPicked(
      Object.fromEntries(
        held.map((h) => [h.id, c === "salvage" && !salvageOf(ix, town, h.item) ? "sell" : c]),
      ),
    );

  const gold = held
    .filter((h) => choice(h) === "sell")
    .reduce((s, h) => s + haulSale(ix, town, h), 0);
  const got: Record<string, number> = {};
  for (const h of held)
    if (choice(h) === "salvage")
      for (const [m, n] of Object.entries(salvageOf(ix, town, h.item) ?? {}))
        got[m] = (got[m] ?? 0) + n;
  const kept = held.filter((h) => choice(h) === "keep").length;
  const studied = held.filter((h) => choice(h) === "research").length;
  const library = researchDesks(ix, town) > 0;
  const canStudy = held.some((h) => researchable(ix, town, h.item));
  const outcome = [
    gold ? `${gold} gold` : "",
    Object.keys(got).length ? materialWords(ix, got) : "",
    kept ? `${kept} kept` : "",
    studied ? `${studied} to the Library` : "",
  ].filter(Boolean);
  return (
    <div id="settle-haul" className="haul-choices">
      <h3>The haul · all crews</h3>
      <p>{Array.from(new Set(town.haul.map(h=>h.from))).map(name=>name+" · "+town.haul.filter(h=>h.from===name).length).join(" / ")}</p>
      <p className="small muted">
        Sell at the Market (coins already went in the purse), salvage at the Blacksmith into
        materials for building
        {smith ? ` (${smith}% yield)` : ", once there is one"}, keep it in the store room, or send
        it to the Library to be researched{library ? "" : ", once there is one"}: specimens teach
        the guild about the monsters they came from, and strange finds turn out to be something.
      </p>
      <div className="row-buttons">
        <button type="button" className="btn" onClick={() => all("sell")}>
          Sell all
        </button>
        <button
          type="button"
          className="btn"
          disabled={!smith}
          title={smith ? undefined : "Salvage needs a working Blacksmith"}
          onClick={() => all("salvage")}
        >
          Salvage all
        </button>
        <button type="button" className="btn" onClick={() => all("keep")}>
          Keep all
        </button>
        <button
          type="button"
          className="btn"
          disabled={!canStudy}
          title={
            canStudy
              ? "Everything the Library can learn from goes there; the rest as the haul rule says"
              : library
                ? "Nothing here for the Library"
                : "Research needs a Library"
          }
          onClick={() => setPicked(researchPlan(ix, town))}
        >
          Research what's new
        </button>
      </div>
      <table className="haul">
        <thead>
          <tr>
            <th>Item</th>
            <th>From</th>
            <th>Sell</th>
            <th>Salvage</th>
            <th>Keep</th>
            <th>Research</th>
          </tr>
        </thead>
        <tbody>
          {held.map((h) => {
            const salvage = salvageOf(ix, town, h.item);
            const radio = (c: HaulChoice, label: string, disabled = false) => (
              <label className={disabled ? "muted" : undefined}>
                <input
                  type="radio"
                  name={`haul-${h.id}`}
                  aria-label={ix.item(h.item).name+" · "+c+" · "+label}
                  checked={choice(h) === c}
                  disabled={disabled}
                  onChange={() => setPicked((p) => ({ ...p, [h.id]: c }))}
                />{" "}
                <strong className="choice-name">{c} · </strong>{label}
              </label>
            );
            return (
              <tr key={h.id}>
                <td>
                  <ItemIcon id={h.item} size={20} />
                  {ix.item(h.item).name}
                  {h.hidden ? <span className="muted small"> (hidden cache)</span> : null}
                </td>
                <td className="small muted">
                  {h.from}, day {h.day}
                </td>
                <td>{radio("sell", `${haulSale(ix, town, h)} gold`)}</td>
                <td>
                  {radio(
                    "salvage",
                    salvage ? materialWords(ix, salvage) : smith ? "nothing in it" : "no smith",
                    !salvage,
                  )}
                </td>
                <td>{radio("keep", "store room")}</td>
                <td>
                  {ix.item(h.item).research
                    ? radio("research", library ? researchWords(h.item) : "no Library", !library)
                    : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="row-buttons">
        <button
          type="button"
          className="btn btn-main"
          onClick={() => {
            act((t) => settleHaul(ix, t, choices));
            setPicked({});
          }}
        >
          Done{new Set(town.haul.map(h=>h.from)).size>1?" · settle all crews":""}{outcome.length ? `: ${outcome.join(", ")}` : ""}
        </button>
        <label className="small">
          New hauls start as{" "}
          <select
            value={town.haulRule}
            onChange={(e) => {
              act((t) => setHaulRule(ix, t, e.target.value as HaulRule));
              setPicked({});
            }}
          >
            {HAUL_RULES.map((r) => (
              <option key={r} value={r}>
                {RULE_WORDS[r]}
              </option>
            ))}
          </select>
        </label>
      </p>
    </div>
  );
}

/** What sending a piece to the Library does, in a few words. */
function researchWords(itemId: string): string {
  const r = ix.item(itemId).research!;
  if (r.monsters?.length)
    return `+${r.points} on ${r.monsters.map((m) => ix.monster(m).name).join(", ")}`;
  return `identify (${r.points} pts)`;
}

function summary(trip: TripReport): string {
  const r = trip.result;
  const name = trip.name ?? "The party";
  const when = trip.back ? `day ${trip.day} to ${trip.back}` : `day ${trip.day}`;
  // A deserter's account (M7.05): all anyone knows is where they left the party.
  if (trip.account)
    return `${name} (${when}): ${trip.account.by} came home alone and says they left the party on floor ${trip.account.floor}.`;
  const time = r.hours !== undefined ? `, ${timeBelow(r.hours)} below` : "";
  const result=[casualties(trip),heartReport(trip)].filter(Boolean).join(" · ");
  if(result) return name+" ("+when+") · "+result+" · deepest floor "+r.deepestFloor+".";
  const coin = trip.coins ?? trip.goldEarned;
  return (
    `${name} (${when}${time}) reached floor ${r.deepestFloor} and ${WHAT[r.outcome]}.` +
    // A search says what it found (playtest 2026-12-20).
    (rescueLine(trip) ? " "+rescueLine(trip)+"." : "") +
    `${madeItBack(trip) && r.bodies?.length ? ` Carried home ${listNames(r.bodies.map((b) => b.hero.name))}.` : ""}` +
    `${coin ? ` +${coin} gold${trip.coins !== undefined ? " in coin" : ""}.` : ""}` +
    `${trip.held ? ` ${trip.held} ${trip.held === 1 ? "piece" : "pieces"} of haul.` : ""}` +
    `${trip.materials && Object.keys(trip.materials).length ? ` +${materialWords(ix, trip.materials)}.` : ""}`
  );
}

const listNames = (names: string[]) =>
  names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names.at(-1);

/** Who took what share of the haul (M7.12). */
function SharesLine({ town, trip }: { town: TownState; trip: TripReport }) {
  const shares = Object.entries(trip.shares ?? {});
  if (!shares.length) return null;
  const total = shares.reduce((s, [, n]) => s + n, 0);
  const name = (id: string) =>
    trip.party.find((h) => h.id === id)?.name ?? town.roster.find((h) => h.id === id)?.name ?? "?";
  return (
    <p className="small">
      {total ? (
        <>
          The party took its {ix.lib.town.shares.percent}% share, <strong>{total}</strong> gold:{" "}
          {shares.map(([id, n]) => `${name(id)} ${n}`).join(", ")}.
        </>
      ) : (
        <>Nothing to share out, so the trip cost the guild no pay.</>
      )}
    </p>
  );
}

/** Everything the party carried home, as icons with counts: coins, materials, then the rest. */
function HaulIcons({ trip }: { trip: TripReport }) {
  const counts = new Map<string, number>();
  for (const h of trip.result.haul) if (!h.keep) counts.set(h.item, (counts.get(h.item) ?? 0) + 1);
  if (!counts.size) return null;
  const rank = (id: string) => {
    const item = ix.item(id);
    return item.tags.includes("coins") ? 0 : item.slot === "material" ? 1 : 2;
  };
  const lines = [...counts].sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1]);
  return (
    <span className="icon-strip" aria-hidden="true">
      {lines.map(([id, n]) => (
        <span key={id} className="icon-count" title={`${ix.item(id).name}${n > 1 ? ` ×${n}` : ""}`}>
          <ItemIcon id={id} size={28} />
          {n > 1 ? <span className="kit-count">{n}</span> : null}
        </span>
      ))}
    </span>
  );
}
