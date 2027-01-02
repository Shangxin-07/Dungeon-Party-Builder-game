import {chapterBudget} from "../../sim/town/chapterBudget";
import {AfterStone} from "./AfterStone";
import {queuedStone,orderForecast} from "../../sim/town/workshops";
import { shardSummary } from "../../sim/town/shards";
import { changePriority, fieldCases, studyPlan, type StudyPlan } from "../../sim/town/research";
import { useEffect, useMemo, useState } from "react";
import { ninthGateReserve, compareSettings, maintenance, reinforce, gatewayParts, queueGatewayParts } from "../../sim/town/gateways";
import { huntHint } from "../../sim/town/shards";
/**
 * The Hearthstone's shards (DESIGN.md §20): for each floor that can be sealed,
 * how many of its shards are in the store room, how many its Seal Stone
 * takes, and what the guild knows of where the rest are. Worked out in
 * src/sim/town/shards.ts; where the shards are is content (content/shards/).
 */
import { askConfirm } from "../Confirm";
import { beyondStone, storyStep } from "../../sim/town/progression";
import { renownRank } from "../../sim/town/renown";
import { Fold, showFold, onShowTarget } from "../Fold";
import {
  cantChooseWay,
  cantMendGateway,
  chooseWay,
  coreBlockers,
  cantRaiseGateway,
  gatewayCostWords,
  gatewaysNow,
  mendCost,
  mendGateway,
  nextGatewayLevel,
  raiseGateway,
  setGateway,
  floorReveals,
  heartWay,
  shardProgress,
  type ShardStatus,
  type TownState,
} from "../../sim/town";
import type { CoreRules, GatewaySetting } from "../../content/types";
import { heartState } from "../../sim/dungeon";
import { ix } from "../game";
import { stoneOf } from "../../sim/shards";
import type { Act } from "./shared";

const KIND = { bearer: "Carried", cache: "Hidden", library: "Library" } as const;

export function HearthstonePanel({ town, act }: { town: TownState; act: Act }) {
  const floors = shardProgress(ix, town).slice().sort((a,b)=>a.set.floor-b.set.floor);
  const gates=gatewaysNow(ix,town);
  const [focus,choose]=useState(0);
  useEffect(()=>onShowTarget(id=>{
    if(id.startsWith("seal-"))choose(Number(id.slice(5)));
    if(id==="hearthstone-heading"||id==="final-way")choose(0);
  }),[]);
  if (!floors.length) return null;
  const progress=shardSummary(floors);
  const studies=floors.some(f=>f.shards.some(s=>s.kind==="library"&&s.state==="open"))?studyPlan(ix,town):undefined;
  const step = storyStep(ix, town,studies);
  const latest=ix.lib.hearts.filter(h=>heartState(town.dungeon,h.id).shut).at(-1);
  const route=latest&&!heartWay(town,latest)&&beyondStone(ix,latest.id);
  const { rank, next } = renownRank(ix, town.renown);
  const d = ix.lib.renown.deeds;
  const sealed = Object.keys(town.dungeon.stones).length;

  return (
    <Fold
      id="hearthstone"
      title="The Hearthstone"
      summary={`${progress}${sealed ? `, ${sealed} ${sealed === 1 ? "floor" : "floors"} sealed` : ""}`}
    >
      <AfterStone town={town} act={act}/>
      <div className="guild-plan small">
        <strong>{step.goal || (sealed < floors.length ? "Set a Seal Stone for another page" : "The next lead")}</strong>
        <p>{step.text}</p>
        {route&&town.dungeon.hearts.emberstone?.way?.id!=="mended"&&<details><summary>Beyond the {latest!.stone} · Why raids continue</summary><p>{route}</p></details>}
        {fieldCases(ix,town).map(q=><button key={q.id} className="link field-lead" onClick={()=>showFold("research","field-"+q.id)}>
          Missing shard · {ix.monster(q.id).name} · floor {q.floor} · {q.count>=3?"Investigate field reports":q.count+"/3 successful trips"} → Library
        </button>)}
        {step.missing && step.missing.length>1 && <details>
          <summary>Other missing shards for floor {step.floor} ({step.missing.length-1})</summary>
          {step.missing.slice(1).map((s,i)=><p key={i}>{s.text}</p>)}
        </details>}
        {!(town.afterStone?.finish&&!town.afterStone.legacy)&&<button onClick={() => showFold(step.fold, step.fold==="hearthstone"
          ? town.afterStone ? "after-stone" : step.floor ? "seal-"+step.floor : "final-way" : step.fold==="party" ? "party-orders" : step.fold + "-heading")}>
          {town.afterStone&&step.fold==="hearthstone"?"Review your undertaking":town.afterStone?"Open the day-book":step.fold==="hearthstone" ? step.floor?"See damaged gateway":"Compare endings" : "Open "+step.fold.replaceAll("-", " ")}
        </button>}
      </div>
      <details className="small">
        <summary>{rank.name} · {next ? (next.at - town.renown) + " Renown to " + next.name : "Highest rank"}</summary>
        <p>{rank.summary} {next && "At " + next.at + " Renown · " + next.summary}</p>
        Map a shard +{d.survey} · Bring one home +{d.shard} · Set a Seal Stone +{d.stone} ·
        Lair +{d.lair} · Contract +{d.contract} · Petition +{d.petition} · Core +{d.core} ·
        Gateway breach {d.breach}
      </details>
      <p className="small muted">
        The miners cracked the warding stone under the Old Delve, and its shards blew up through the
        floors. Gather all of a floor's shards to forge its Seal Stone (cleansed at the Temple, or
        bound at the Black Market), then send a party to set it on the stairs below that floor: the
        floor below fights back, but once it's set, the stone is a gateway: you choose what comes up
        those stairs. Every gateway that holds blesses the town, and every seal spreads the guild's
        name. Scout or hunt at least 50% to map a bearer’s lair in three trips.
        A 75% hunt gives more chances to meet it early. Once mapped, choose Challenge under Hunt.
        A crew short on conscious levels will back away.
      </p>
      <nav className="draft-nav" aria-label="Seals by floor">
        <button aria-pressed={!focus} onClick={()=>choose(0)}>All seals</button>
        {floors.map(({set})=><button key={set.id} aria-pressed={focus===set.floor} onClick={()=>choose(set.floor)}>
          Floor {set.floor}{town.dungeon.stones[set.floor]?" · "+gateWord(town,set.floor):""}
        </button>)}
      </nav>
      {!focus && gates.length>0 && <nav className="gate-summary" aria-label="Gate maintenance">
        {gates.slice().sort((a,b)=>a.floor-b.floor).map(g=><button className="btn" key={g.floor} onClick={()=>choose(g.floor)}>
          Gate {g.floor} · {g.percent}% · {g.alert}{!g.damaged && Number.isFinite(g.days) && g.days<=90?" · ~"+g.days+" nights":""} →
        </button>)}
      </nav>}
      {floors.filter(({set})=>!focus||set.floor===focus).map(({ set, held: have, need: n, shards }) => (
        <div key={set.id} id={"seal-"+set.floor} className="shard-floor">
          <h4>
            Floor {set.floor}: {ix.floor(set.floor).name}
            {set.stone ? ` (shards of the ${set.stone})` : ""}{" "}
            <span className={have >= n || shut(town, set.floor) ? "good small" : "muted small"}>
              {town.dungeon.stones[set.floor]
                ? gateWord(town, set.floor)
                : stored(town, set.floor).length
                  ? "Seal Stone forged"
                  : queuedStone(ix,town,set.floor) ? "Parts reserved" : `${have} of ${n} in the store room`}
            </span>
          </h4>
          {(!focus && town.dungeon.stones[set.floor]) ? null : <>
          {floorReveals(ix, town, set.floor).map((text, i) => (
            <p key={i} className="small reveal">
              From the Foreman's pages: {text}
            </p>
          ))}
          <StoneLine town={town} floor={set.floor} ready={have >= n} act={act} />
          <ul className="small shard-list">
            {shards.map((s) => (
              <ShardLine key={s.id} s={s} town={town} studies={studies} act={act}/>
            ))}
          </ul>
          </>}
        </div>
      ))}
      {ix.lib.hearts
        .filter((h, i) => i === 0 || town.story[h.revealedBy] !== undefined || town.dungeon.hearts[h.id]?.shut)
        .map((h) => (
          <CoreLine key={h.id} town={town} heart={h} act={act} />
        ))}
    </Fold>
  );
}

/** A heart (M8.22, M8.38): beating or shut, and what stands in the way. */
function CoreLine({ town, heart, act }: { town: TownState; heart: CoreRules; act: Act }) {
  const floor = heart.floor;
  const { shut, reached } = heartState(town.dungeon, heart.id);
  const blockers = coreBlockers(ix, town, heart);
  const below = town.dungeon.floors.length > floor;
  return (
    <div id={heart.ways?"final-way":undefined} className="shard-floor">
      <h4>
        The heart of the {heart.stone}, floor {floor}: {ix.floor(floor).name}{" "}
        <span className={shut ? "good small" : "warn small"}>
          {shut ? `shut off on day ${shut.day}` : "beating"}
        </span>
      </h4>
      {floorReveals(ix, town, floor).map((text, i) => (
        <p key={i} className="small reveal">
          From the Foreman's pages: {text}
        </p>
      ))}
      {!shut && heart.ways && <details className="small">
        <summary>What to set aside for the final choice</summary>
        {heart.ways.map(w=><p key={w.id}>{w.name} · {ix.building(w.workshop).name} · {gatewayCostWords(ix,w)}</p>)}
        <p>Only one payment is needed. These supplies stay available for other work.</p>
      </details>}
      {shut && heart.ways ? (
        <WayLine town={town} heart={heart} act={act} />
      ) : shut ? (
        <p className="small">
          {shut.by} shut it off. Its floor breeds no more
          {below && town.dungeon.hearts.emberstone?.way?.id!=="mended" ? ", but the stairs go on down, and the new bottom floor breeds in its place" : ""}
          .
        </p>
      ) : blockers.length ? (
        <p className="small muted">
          {heart.text.panel} Every floor above it has to be held before a party can reach it:{" "}
          {blockers.map((b) => b.why).join("; ")}.
        </p>
      ) : (
        <p className="small">
          Every floor above it is held. Send the best party the guild has to floor {floor} to shut
          it off for good (the party's orders, "The heart").{" "}
          {reached
            ? `${reached} ${reached === 1 ? "party has" : "parties have"} reached it so far.`
            : "Whatever guards it will fight with nowhere to run."}{" "}
          {heart.ways?"You can decide the stone’s fate after the crew reports back.":"Once shut, this floor breeds no more."}
        </p>
      )}
    </div>
  );
}

/** The last stone, still (M8.41): mend it or bind it, once, or what the guild chose. */
function ChapterBudget({town,cost}:{town:TownState;cost:number}){
  const q=chapterBudget(ix,town,cost);
  return <p className={q.gap?"warn":"small"}>At current rates, {q.nights} nights cost {q.wages} in wages and {q.upkeep} in upkeep, plus {q.owed} owed.
    {" "}Estimated taxes bring in {q.taxes}. {q.gap?"Allow another "+q.gap+" gold or keep crews earning.":"Estimated cushion "+q.balance+" gold."}
    {" "}Excludes optional spending, new arrivals and expeditions. Household businesses open after the chapter.</p>;
}
function WayLine({ town, heart, act }: { town: TownState; heart: CoreRules; act: Act }) {
  const { shut } = heartState(town.dungeon, heart.id);
  const chosen = heartWay(town, heart);
  if (chosen)
    return (
      <p className="small">
        {shut?.by} stilled it, and on day {heartState(town.dungeon, heart.id).way?.day} the guild
        chose: <strong>{chosen.blessing.name}</strong>. {chosen.blessing.text}
      </p>
    );
  return (
    <>
      <p className="small">
        {shut?.by} stilled it. The guild must decide what becomes of
        the stone. Whichever it chooses is for good.
      </p>
      <div className="way-options">{heart.ways!.map(way=>{
        const reserve=way.id==="bound"?ninthGateReserve(ix,town,way):undefined;
        const why=cantChooseWay(ix,town,heart,way.id);
        const cost=gatewayCostWords(ix,way);
        const workshop=ix.building(way.workshop).name;
        const feelings=ix.lib.alignments.flatMap(a=>a.rules.filter(r=>r.fact===way.fact)
          .map(r=>a.name+" "+(r.amount>0?"+":"")+r.amount)).join(" · ");
        return <section key={way.id} data-stone={way.id}>
          <h3>{way.name} · {workshop}</h3>
          <p>{way.blurb}</p>
          <p>{way.safe?"All gate strain clears. Optional Long Peace · 42 nights of home visits and pensions.":"Gate strain remains. Optional Kiln watch · keep gate 9 intact, Shut or on Trickle and below 70% for 35 of 42 nights."}</p>
          {reserve&&<p><strong>{reserve}</strong></p>}
          <strong>{way.blessing.name}</strong>
          <p>{way.blessing.text}</p>
          <p>Base daily morale at home · {feelings}</p>
          <p>{cost}</p>
          <p>{town.gold>=way.gold?(town.gold-way.gold)+" gold left":(way.gold-town.gold)+" gold short"}</p>
          <ChapterBudget town={town} cost={way.gold}/>
          {why&&<p className="warn">{why}</p>}
          {Object.entries(way.materials??{}).map(([id,n])=>{
            const floor=id==="spider-silk"?2:id==="bone-dust"?3:0;
            if(!floor||(town.materials[id]??0)>=n)return null;
            return <p className="small" key={id}>For {ix.item(id).name}, try Recover an artefact on floor {floor} even if it’s quiet. Bring a hero with high Lore and leave pack space.</p>;
          })}
          {(!(town.buildings[way.workshop]??0)||town.damaged.includes(way.workshop))&&
            <button className="btn" onClick={()=>showFold("buildings","building-"+way.workshop)}>Review {workshop} →</button>}
          <button className="btn btn-main" disabled={!!why} onClick={async()=>{
            if(await askConfirm({
              message:way.name+"? This decision is permanent.",
              detail:<><p>{way.blessing.text}</p><p>{cost}</p>{reserve&&<p>{reserve}</p>}
                <p>{town.gold-way.gold} gold left. You can keep playing after the ending.</p></>,
              ok:way.name,cancel:"Keep deciding",danger:true,
            }))act(t=>chooseWay(ix,t,heart,way.id));
          }}>{way.name}</button>
        </section>;
      })}</div>
    </>
  );
}

/** "sealed, Trickle", "sealed, breached". */
function gateWord(town: TownState, floor: number): string {
  const s = town.dungeon.stones[floor]!;
  return `sealed, ${s.damaged ? "breached" : ix.lib.sealing.gateway.settings[s.setting].name}`;
}

const shut = (town: TownState, floor: number) =>
  !!town.dungeon.stones[floor] || stored(town, floor).length > 0;

/** Seal Stones in the store for this floor (M8.17). */
const stored = (town: TownState, floor: number) =>
  Object.keys(town.materials).filter(
    (id) => (town.materials[id] ?? 0) > 0 && stoneOf(ix, id)?.set.floor === floor,
  );

/** Where the floor's Seal Stone is (M8.17): set, waiting in the store, or ready to forge. */
function StoneLine({
  town,
  floor,
  ready,
  act,
}: {
  town: TownState;
  floor: number;
  ready: boolean;
  act: Act;
}) {
  const set = town.dungeon.stones[floor];
  if (set) return <Gateway town={town} floor={floor} act={act} />;
  const stones = stored(town, floor);
  if (stones.length)
    return (
      <p className="small">
        The {ix.item(stones[0]!).name} is in the store. Send a party to floor {floor} to set it on
        the stairs below (the party's orders, "Stairs").
      </p>
    );
  const order=queuedStone(ix,town,floor);
  if(order){
    const r=ix.recipe(order.recipe);
    return <p>{ix.item(r.makes).name} · {orderForecast(ix,town,order)}{" "}
      <button className="btn" onClick={()=>showFold("workshops","order-"+order.id)}>Review order · {ix.building(r.workshop).name}</button>
    </p>;
  }
  if (ready)
    return (
      <p className="small">
        Every shard is home. Forge the Seal Stone:{" "}
        {ix.lib.sealing.ways
          .map((w) => `${w.name.toLowerCase()} at the ${ix.building(w.workshop).name}`)
          .join(", or ")}
        .
      </p>
    );
  return null;
}

function ShardLine({ s, town,studies,act }: { s: ShardStatus; town: TownState;studies?:StudyPlan;act:Act }) {
  const where = s.floor ? `floor ${s.floor}` : "";
  const id="shard:"+s.id;
  const search=studies?.options.find(o=>o.topic.id===id);
  const queued=studies?.queue.some(q=>q.entry.id===id);
  const missing=studies?.missing(id)??[];
  return (
    <li className={s.state === "found" ? "muted" : undefined}>
      <strong>{s.state === "found" ? "✓" : KIND[s.kind]}</strong>{" "}
      {s.state === "found" ? `${s.text} Day ${s.day}.` : (bearerName(s, town) ?? s.text)}
      {s.points !== undefined && s.need !== undefined ? (
        <>
          {" "}
          <progress max={s.need} value={Math.min(s.points, s.need)} /> {Math.floor(s.points)}/
          {s.need}
        </>
      ) : null}
      {search&&studies&&<div>
        Search · {studies.status(id)}.{" "}
        {!town.camp&&!town.closed&&(!queued||missing.length>0)&&
          <button className="btn" onClick={()=>act(t=>changePriority(ix,t,id,"withStudies"))}>
            {queued?"Queue missing studies":missing.length?"Queue search and studies":"Queue search"}
            {missing.length>0&&" · "+missing.map(o=>o.topic.name).join(", ")}
          </button>}
        {" "}<button className="link" onClick={()=>showFold("research","research-heading")}>Review research →</button>
      </div>}
      {s.state !== "found" && s.kind !== "library" ? (
        <span className="muted"> ({where})</span>
      ) : null}
    </li>
  );
}

/** Once someone has met a shard-bearer, the panel names it. */
function bearerName(s: ShardStatus, town: TownState): string | undefined {
  if (s.kind !== "bearer" || s.state !== "open") return undefined;
  const source = ix.lib.shards.flatMap((x) => x.shards).find((x) => x.id === s.id);
  if (source?.kind !== "bearer") return undefined;
  const met =
    Object.values(town.records).some((r) => r.seen.includes(source.monster)) ||
    town.memorial.some((m) => m.record.seen.includes(source.monster));
  const tracks=town.shards[s.id]?.tracks??0;
  if (!met && !tracks) return s.text+" "+huntHint(tracks,source.stand,"");
  const name=ix.monster(source.monster).name;
  return (met || tracks===3 ? name+" carries it. " : "") + huntHint(tracks,source.stand,name);
}

const SETTINGS: GatewaySetting[] = ["shut", "trickle", "open"];

function PressurePreview({town,floor}:{town:TownState;floor:number}){
  const [open,setOpen]=useState(false);
  const preview=useMemo(()=>open?compareSettings(ix,town,floor):[],[open,town,floor]);
  return <details onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>Compare strain in five nights</summary>
    <p>Assumes no new hunts, repairs or other changes to orders.</p>
    {preview.map(row=><div key={row.setting}>
      <strong>{ix.lib.sealing.gateway.settings[row.setting].name}</strong>{" · "}
      {row.stairs.map(s=>"Gate "+s.floor+" "+(s.damaged?"breached":s.percent+"%")).join(" · ")}
    </div>)}
  </details>;
}

/** A set stone's gateway (M8.18): its setting, strain, level and mending. */
export function Gateway({ town, floor, act }: { town: TownState; floor: number; act: Act }) {
  const g = gatewaysNow(ix, town).find((x) => x.floor === floor);
  if (!g) return null;
  const rules = ix.lib.sealing.gateway;
  const next = nextGatewayLevel(ix, town, floor);
  const cantRaise = cantRaiseGateway(ix, town, floor);
  const cantMend = cantMendGateway(ix, town, floor);
  const upkeep=maintenance(ix,town,floor);
  const plan=gatewayParts(ix,town,floor);
  const stone = town.dungeon.stones[floor]!;
  return (
    <div className="gateway small">
      <p className="good">
        The {ix.item(g.stone).name}, set on day {g.day}
        {g.by ? ` by ${g.by}` : ""}, is the gateway on the stairs below. Level {g.level}.
      </p>
      {g.way ? (
        <p className={g.damaged ? "muted" : undefined}>
          Blessing, <strong>{g.way.blessing.name}</strong>
          {g.damaged ? " (lost while it's breached)" : ""}: {g.way.blessing.text}

        </p>
      ) : null}
      {g.way && floor>1 && <details><summary>Forging benefits · {stoneOf(ix,g.stone)?.way?.blessing.name}</summary>
        {stoneOf(ix,g.stone)?.way?.blessing.text}
      </details>}
      {g.damaged ? (
        <p className="bad">
          Breached: it stands open, whatever it's set to, until it's mended (
          {gatewayCostWords(ix, mendCost(ix, stone))}).{" "}
          <button
            type="button"
            disabled={!!cantMend}
            title={cantMend}
            onClick={() => act((t) => mendGateway(ix, t, floor))}
          >
            Mend it
          </button>
        </p>
      ) : null}
      {g.damaged && cantMend && <p className="warn">{cantMend}</p>}
      {floor===5&&town.foothold&&!town.foothold.paused&&<p className="small">
        {g.setting==="open"?"The open gateway suspends the foothold. Choose Shut or Trickle to restore access.":"Opening this gateway suspends rest at the floor 5 foothold."}
      </p>}
      {town.dungeon.hearts.emberstone?.way?.id==="mended"&&<p>Peace holds. No breeding or new strain. Keep a passage for transport.</p>}
      <div className="seg" role="group" aria-label={`Gateway below floor ${floor}`}>
        {SETTINGS.map((k) => (
          <button
            key={k}
            type="button"
            className={g.setting === k ? "on" : ""}
            aria-pressed={g.setting === k}
            title={rules.settings[k].blurb}
            onClick={() => act((t) => setGateway(ix, t, floor, k))}
          >
            {rules.settings[k].name}
          </button>
        ))}
      </div>
      <p className="muted">{g.damaged ? "After mending: "+rules.settings[g.setting].name : rules.settings[g.setting].blurb}</p>
      {g.damaged ? null : (
        <p>
          Strain <progress aria-label={"Gate "+floor+" strain"} max={g.limit} value={Math.min(g.strain, g.limit)} />{" "}
          <span className={g.percent >= rules.warnAt * 100 ? "warn" : undefined}>{g.percent}%</span>
          <span className="muted">
            {g.setting==="open" ? " · Open relieves strain" : !Number.isFinite(g.days)
              ? " · No breach projected within 90 nights"
              : " · "+g.alert+" · About "+g.days+" night"+(g.days===1?"":"s")+" to breach without intervention"}
            {town.dungeon.hearts.emberstone?.way?.id!=="mended"&&g.setting!=="open" && " · Includes breeding and migration. Hunts and changed orders can shift this."}
          </span>
        </p>
      )}
      {!g.damaged && <>
        {town.dungeon.hearts.emberstone?.way?.id!=="mended"&&<>
        <p>Hunt floor {floor+1} and return safely with at least three kills there to reduce strain by up to {Math.round(600/g.limit)} percentage points. Pressure can still grow during the trip.</p>
        <p className="warn">Opening relieves strain but lets monsters climb to floor {floor}.
          {floor>1 && town.dungeon.stones[floor-1] ? " Gate "+(floor-1)+" may strain faster." : " They may reach the town."}</p>
        <PressurePreview town={town} floor={floor}/>
        <p><button disabled={!!upkeep.blocked} onClick={()=>act(t=>reinforce(ix,t,floor))}>
          Reinforce · {gatewayCostWords(ix,upkeep)}
        </button> −35 percentage points · once a day. {upkeep.blocked}</p></>}
      </>}
      {next && !g.damaged ? (
        <p>
          Level {g.level + 1}: {next.summary} ({gatewayCostWords(ix, next)}){" "}
          <button
            type="button"
            disabled={!!cantRaise}
            title={cantRaise}
            onClick={() => act((t) => raiseGateway(ix, t, floor))}
          >
            Raise it
          </button> {cantRaise && <span className="warn">{cantRaise}</span>}
        </p>
      ) : null}
      {plan && plan.rows.some(r=>r.have<r.need) && <div className="guild-plan">
        <strong>{g.damaged?"Repair":"Upgrade"} supplies</strong>
        {plan.rows.map(({id,need,have,queued,source})=><div key={id}>
          {ix.item(id).name} · {have}/{need} in store · {queued} queued{" "}
          {source && <button className="btn small" onClick={()=>showFold("workshops","bench-"+source.workshop)}>
            {ix.building(source.workshop).name} staffing
          </button>}
        </div>)}
        {plan.jobs.length>0 && <>
          <button className="btn small" disabled={!!plan.blocked} onClick={()=>act(t=>queueGatewayParts(ix,t,floor))}>
            Queue missing parts · {gatewayCostWords(ix,{gold:plan.cost,materials:plan.inputs})}
          </button>
          <div>{plan.blocked} Return here to {g.damaged?"mend":"raise"} it once the parts are ready.</div>
        </>}
      </div>}
    </div>
  );
}
