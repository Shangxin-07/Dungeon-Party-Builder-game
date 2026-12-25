import { Badge } from "../town/Alignment";
import {Homes} from "./Homes";
import { Reflection } from "./Outlook";
import {Loadout} from "./Loadout";
import {awayLine} from "./Away";
import {SheetAccess} from "../art/Portrait";
import {pendingLeave} from "../../sim/town/leave";
import {Modal} from "../Controls";
import {mailbox} from "../tutorial/mail";
import "./character.css";
import {Inheritance} from "./Generations";
import {PersonalityPanel, RelationshipsPanel, requestsFor} from "./PersonalPanels";
import {threshold} from "../../sim/town/convictions";
import {opinion} from "../../sim/town/loyalty";
import {qualifications} from "../../sim/town/episodes";
import {bonus, collections, pieces, trail, wearSet} from "../../sim/chronicle";
import {TimeOff} from "./TimeOff";
import {trips} from "../../sim/town/leave";
import { confirmKit } from "./kitPreview";
import {Settlement} from "./Settlement";

/**
 * The roster: each hero's card, gear, pack and porter training.
 */
import { joining } from "./rotation";
import { askConfirm } from "../Confirm";
import { ItemIcon } from "../art/Icon";
import { Portrait } from "../art/Portrait";
import { Fold } from "../Fold";
import { useContext, useRef, useState, type ReactNode } from "react";
import type { Spend } from "../../sim/training";
import { ClassPicker, PointsGrid, useTraining } from "./Training";
import {
  EQUIP_SLOTS,
  fatigueTier,
  heroSheet,
  heroTitle,
  inCampClass,
  type Hero,
} from "../../sim/hero";
import {
  answerRaise,
  dismiss,
  fightsToTrain,
  kitOut,
  nextCommand,
  packItem,
  setLeader,
  setRow,
  toggleParty,
  trainMiner,
  trainPorter,
  awaySet,
  unpackItem,
  retainer,
  raiseWords,
  shareUnits,
  type TownState,
} from "../../sim/town";
import { ix } from "../game";
import { Attributes } from "../Attributes";
import { SlimBars } from "./SlimBars";
import { commandOf, leadershipOf } from "../../sim/leadership";
import { healingNights, outingOf } from "../../sim/town/read";
import { AbilityList, ClassList, LevelUpPicker, MoraleLog, PerkList } from "../Heroes";
import { SLOT_NAMES, describeItem, tally, type Act } from "./shared";
import { ROSTER_SORT_KEY } from "../settings";
import { useStoredChoice } from "../stored";
import { ROSTER_SORTS, sortRoster, type RosterSort } from "./rosterSort";

/** The roster's sort, remembered in this browser (M9.26). */
const useRosterSort = () =>
  useStoredChoice<RosterSort>(ROSTER_SORT_KEY, (s) => s in ROSTER_SORTS, "hired");

export function Roster({
  town,
  act,
  party,
  send,
}: {
  town: TownState;
  act: Act;
  /** The next party, built at the top of the roster (M9.27). */
  party?: ReactNode;
  /** Its send button, on the heading while the roster is closed. */
  send?: ReactNode;
}) {
  const absent=awaySet(town);
  const home = town.roster.filter((h) => !absent.has(h.id));
  const away = town.roster.length - home.length;
  const access=useContext(SheetAccess);
  const [sort, setSort] = useRosterSort();
  const upgrades=home.filter(h=>h.levelUps.length);
  const groups = sortRoster(ix, town, home, sort);
  // A hero listed twice (in two parties) keeps the page id on their first card only.
  const seen = new Set<string>();
  return (
    <Fold
      id="roster"
      title="Roster"
      defaultOpen
      closedActions={send}
      actions={
        <label className="roster-sort small">
          Sort{" "}
          <select value={sort} onChange={(e) => setSort(e.target.value as RosterSort)}>
            {Object.entries(ROSTER_SORTS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      }
      summary={`${town.roster.length} in the guild${away ? `, ${away} away` : ""}`}
    >
      <a className="link portrait-link" href="?playtest=portraits" target="_blank" rel="noopener">Portrait studies ↗</a>
      {upgrades.length>0&&<details id="review-upgrades">
        <summary>Review all level-ups · {upgrades.length} {upgrades.length===1?"hero":"heroes"}</summary>
        <p className="small">Everyone at home with upgrades waiting. Completed heroes drop off this list.</p>
        {upgrades.map(h=><section key={h.id}>
          <strong>{h.name} · {ix.cls(h.classId).name} · {h.levelUps.length} waiting</strong>
          <LevelUpPicker key={h.levelUps[0]!.level} hero={h} town={town} act={act}/>
        </section>)}
      </details>}
      {town.personal?.away.map(r=><p key={r.id} className="small"><strong>{town.roster.find(h=>h.id===r.id)?.name}</strong> · {r.returns===undefined?trips[r.kind].name+" · back day "+r.back:"Left without notice · expect word day "+r.back+" · "+r.chance+"% chance of return"}</p>)}
      {away>0&&<div className="row-buttons">{town.roster.filter(h=>absent.has(h.id)).map(h=>
        <button key={h.id} className="btn" onClick={()=>access?.open(h.id)}>{h.name} · away ↗</button>)}</div>}
      {party}
      <Homes town={town}/>
      {!town.camp && <Settlement town={town} act={act}/>}
      {home.length ? (
        <ul className="hero-cards">
          {groups.map((g) => [
            g.heading ? (
              <li key={`${g.key}-head`} className="roster-group-head">
                <h3>{g.heading}</h3>
                <span className="muted small">{g.heroes.length}</span>
              </li>
            ) : null,
            ...g.heroes.map((h) => {
              const first = !seen.has(h.id);
              seen.add(h.id);
              return (
                <HeroCard key={`${g.key}-${h.id}`} town={town} hero={h} act={act} pageId={first} />
              );
            }),
          ])}
        </ul>
      ) : away ? (
        <p className="muted">Everyone is away.</p>
      ) : (
        <p className="muted">Nobody is left in the guild. Hire someone below.</p>
      )}
      {town.outings.map((o) => (
        <p key={o.id} className="small muted">
          Away with <strong>{o.name}</strong>:{" "}
          {[...o.party, ...o.porterParty]
            .map((h) => `${h.name} (${h.porter ? "porter" : heroTitle(ix, h, true)})`)
            .join(", ")}
          . Nothing can be changed for them until they're back.
        </p>
      ))}
    </Fold>
  );
}

/** A porter's progress towards training, and the class picker once they're ready. */
export function PorterTraining({ hero: h, act }: { hero: Hero; act: Act }) {
  const left = fightsToTrain(ix, h);
  const need = ix.lib.town.porters.trainAfterFights;
  return (
    <div className="small">
      <p className="quiet">
        Watched {h.porter!.watched} {h.porter!.watched === 1 ? "fight" : "fights"}
        {left ? ` (${left} more before they can train)` : ""}; {h.porter!.xp} XP banked for when
        they do.
      </p>
      {left ? (
        <progress max={need} value={need - left} aria-label="Watched fights" />
      ) : (
        <TrainBox
          hero={h}
          onTrain={(classId, spend) => act((t) => trainPorter(ix, t, h.id, classId, spend))}
        />
      )}
    </div>
  );
}

/** A miner's class picker, once the camp is held (DESIGN.md §8). */
export function MinerTraining({ town, hero: h, act }: { town: TownState; hero: Hero; act: Act }) {
  if (town.camp)
    return (
      <p className="small quiet">
        A miner until the camp is held. Then they put down the pick and train in a proper class.
      </p>
    );
  return (
    <div className="small">
      <TrainBox
        hero={h}
        onTrain={(classId, spend) => act((t) => trainMiner(ix, t, h.id, classId, spend))}
      />
    </div>
  );
}

/** Class buttons, training points and a Train button with one "are you sure" (M9.10). */
function TrainBox({
  hero: h,
  onTrain,
}: {
  hero: Hero;
  onTrain: (classId: string, spend: Spend) => void;
}) {
  const tr = useTraining(h.stats);
  const [asking, setAsking] = useState(false);
  const name = ix.cls(tr.classId).name;
  return (
    <div className="train-box">
      <ClassPicker stats={h.stats} training={tr} />
      <PointsGrid stats={h.stats} training={tr} />
      {asking ? (
        <div className="recruit-confirm">
          <p className="small">
            Train <strong>{h.name}</strong> as a <strong>{name.toLowerCase()}</strong>? It's for
            good.
          </p>
          <div className="hero-actions">
            <button
              type="button"
              className="btn btn-on"
              onClick={() => onTrain(tr.classId, tr.spend)}
            >
              Yes, train {h.name}
            </button>
            <button type="button" className="btn" onClick={() => setAsking(false)}>
              Not yet
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn" disabled={!!tr.wrong} onClick={() => setAsking(true)}>
          Train as {name}
        </button>
      )}
    </div>
  );
}

export function HeroCard({
  town,
  hero: h,
  act,
  pageId = true,
}: {
  town: TownState;
  hero: Hero;
  act: Act;
  /** False on a hero's second card (sorted by party), so the page id stays unique. */
  pageId?: boolean;
}) {
  const preview = joining(ix,town,h);
  const inParty = town.party.includes(h.id) || town.porters.includes(h.id);
  const sheet = heroSheet(ix,h);
  const access=useContext(SheetAccess);
  const toggle=()=>access?.open(h.id);
  const miner = inCampClass(ix, h);
  const tier = fatigueTier(ix, h);
  const low = h.morale < ix.lib.morale.low;
  const trainReady = h.porter && !fightsToTrain(ix, h);
  const cmd = nextCommand(ix, town);
  const leads = !h.porter && cmd.leader?.id === h.id;
  return (
    <li
      id={pageId ? `hero-card-${h.id}` : undefined}
      className={`hero-card compact${inParty ? " in-party" : ""}`}
    >
      <button
        type="button"
        className="hero-toggle"
        aria-haspopup="dialog"
        title="Open character sheet"
        onClick={toggle}
      >
        <Portrait hero={h} size={44} />
        <span className="hero-heading">
          <h3>{h.name} <Badge hero={h}/></h3>
          <span className="muted small">
            {h.porter ? "Porter" : heroTitle(ix, h)}
            {town.camp ? "" : `, ${retainer(ix, h)}g/day at home`}
            {h.owed ? `, owed ${h.owed}g` : ""}
          </span>
          {h.levelUps.length ? <span className="badge">Level up!</span> : null}
          {h.raiseAsk ? <span className="badge">Wants a raise</span> : null}
          {leads ? <span className="badge">Leader</span> : null}
        </span>
      </button>
      <SlimBars hero={h} more />
      {low || tier || h.injuries.length ? (
        <p className="small quiet warn">
          {[
            ...(low ? ["low morale"] : []),
            ...(tier ? [tier.name] : []),
            ...h.injuries.map(
              (i) =>
                `${ix.injury(i.id).name.toLowerCase()} (${healingNights(ix,town,i.days)} ${healingNights(ix,town,i.days) === 1 ? "day" : "days"})`,
            ),
          ].join(" · ")}
        </p>
      ) : null}
      <Reflection town={town} h={h} act={act} />
      {!town.camp&&pendingLeave(town).some(q=>q.id===h.id)&&<TimeOff town={town} h={h} act={act}/>}
      <KitStrip hero={h} slots={sheet.derived.carrySlots} />
      {miner && !town.camp ? <MinerTraining town={town} hero={h} act={act} /> : null}
      {trainReady ? <PorterTraining hero={h} act={act} /> : null}
      {h.levelUps.length > 0 ? (
        <div id={pageId ? `level-up-${h.id}` : undefined}>
          <LevelUpPicker key={h.levelUps[0]?.level ?? 0} hero={h} town={town} act={act} />
        </div>
      ) : null}
      {h.raiseAsk ? (
        <div id={pageId ? `raise-${h.id}` : undefined} className="raise">
          <p>
            <strong>
              {h.name} wants {raiseWords(h.raiseAsk)}
            </strong>{" "}
            (now{" "}
            {h.raiseAsk.kind === "share"
              ? `${shareUnits(ix, h)} ${shareUnits(ix, h) === 1 ? "share" : "shares"}`
              : `${retainer(ix, h)} gold a day at home`}
            ). They'll take silence as a no after{" "}
            {Math.max(1, ix.lib.town.raises.patienceDays - (h.raiseAsk.waited ?? 0))} more {ix.lib.town.raises.patienceDays-(h.raiseAsk.waited??0)<=1?"day":"days"} in
            town.
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => act((t) => answerRaise(ix, t, h.id, true))}
          >
            Agree
          </button>{" "}
          <button
            type="button"
            className="btn"
            onClick={() => act((t) => answerRaise(ix, t, h.id, false))}
          >
            Refuse
          </button>
        </div>
      ) : null}
      {preview && !miner && <div className={preview.issue ? "small warn" : "small muted"}>{"removing" in preview?"If removed":"If added"} · {preview.text}</div>}
      <div className="hero-actions">
        <button
          type="button"
          className={`btn${inParty ? " btn-on" : ""}`}
          hidden={!!town.camp || miner}
          aria-pressed={inParty}
          onClick={() => act((t) => toggleParty(ix, t, h.id))}
        >
          {h.porter
            ? inParty
              ? "Carrying for the party"
              : "Take along"
            : inParty
              ? "In the party"
              : "Add to party"}
        </button>
        <div className="seg" role="group" aria-label="Row" hidden={!!h.porter}>
          {(["front", "back"] as const).map((r) => (
            <button
              key={r}
              type="button"
              className={h.row === r ? "on" : ""}
              aria-pressed={h.row === r}
              onClick={() => act((t) => setRow(ix, t, h.id, r))}
            >
              {r === "front" ? "Front" : "Back"}
            </button>
          ))}
        </div>
        {inParty && !h.porter && !leads ? (
          <button
            type="button"
            className="link small"
            title={`Leadership ${leadershipOf(ix, h)}: command ${commandOf(ix, h)}`}
            onClick={() => act((t) => setLeader(ix, t, h.id))}
          >
            Make leader
          </button>
        ) : null}
        <button type="button" className="link small" aria-haspopup="dialog" onClick={toggle}>
          Character sheet
        </button>
      </div>

    </li>
  );
}

function HeroGear({town,hero:h,act}:{town:TownState;hero:Hero;act:Act}){
  const sheet=heroSheet(ix,h);
  const supplies=tally(town.stash.filter(id=>ix.item(id).slot==="consumable"));
  const packFull=h.pack.length>=sheet.derived.carrySlots;
  return <>
      <h4>
        Gear{" "}
        <button
          type="button"
          className="link small"
          title={`Replace makeshift gear and fill gaps in the ${ix.cls(h.classId).name.toLowerCase()}'s usual kit (${ix
            .cls(h.classId)
            .startingKit.map((id) => ix.item(id).name)
            .join(
              ", ",
            )}): from the store room first${town.camp ? " (nothing is for sale at the camp)" : ", then the Market"}.`}
          onClick={() => confirmKit(ix, town, act, (t, buy) => kitOut(ix, t, h.id, buy))}
        >
          Kit out
        </button>
      </h4>
      <Loadout town={town} h={h} act={act}/>
      <h4>
        Pack{" "}
        <span className="muted small">
          ({h.pack.length}/{sheet.derived.carrySlots}; free slots carry loot home)
        </span>
      </h4>
      <ul className="pack-slots pack-compact">
        {Array.from({ length: Math.max(sheet.derived.carrySlots, h.pack.length) }, (_, i) => {
          const id = h.pack[i];
          if (!id)
            return (
              <li key={i} className="pack-slot free" title="Free: carries loot home">
                <ItemSlot size={22} empty="Free" />
              </li>
            );
          return (
            <li key={i} className="pack-slot">
              <button
                type="button"
                title={`${ix.item(id).name}: ${describeItem(ix.item(id))}. Click to put back in the store room.`}
                onClick={() => act((t) => unpackItem(ix, t, h.id, i))}
              >
                <ItemSlot id={id} size={22} />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="pack">
        {supplies.length && !packFull ? (
          <select
            value=""
            aria-label="Pack supplies"
            onChange={(e) => act((t) => packItem(ix, t, h.id, e.target.value))}
          >
            <option value="">Pack…</option>
            {supplies.map(([x, n]) => (
              <option key={x} value={x}>
                {ix.item(x).name} ({n})
              </option>
            ))}
          </select>
        ) : null}
        {h.pack.length ? (
          <span className="muted small">Click a packed item to put it back.</span>
        ) : !supplies.length ? (
          <span className="muted small">Nothing packed, and no supplies in the store room.</span>
        ) : null}
      </div>
    </>
}

/** Their time leading (M7.05): Leadership and command, traits, and grudges they hold. */
function LeaderRecordList({ hero: h, town }: { hero: Hero; town: TownState }) {
  if (h.porter) return null;
  const traits = h.lead?.traits ?? [];
  const grudges = (h.grudges ?? [])
    .map((id) => town.roster.find((x) => x.id === id)?.name)
    .filter((n): n is string => !!n);
  return (
    <div className="leader-record small">
      <p>
        Leading:{" "}
        <span title={`Leadership ${leadershipOf(ix, h)}`}>
          can lead <strong>{commandOf(ix, h)}</strong> well
        </span>
        <span className="muted">
          {" "}
          ·{" "}
          {h.lead?.trips
            ? `led ${h.lead.trips} ${h.lead.trips === 1 ? "trip" : "trips"}`
            : "never led a party"}
        </span>
      </p>
      {traits.length ? (
        <ul>
          {traits.map((t) => {
            const def = ix.lib.traits.find((d) => d.id === t.id);
            if (!def) return null;
            return (
              <li key={t.id} className={def.tone === "bad" ? "warn" : "good"}>
                <strong>{def.name}</strong> ({t.party}, day {t.day}
                {t.left ? `; fades in ${t.left} ${t.left === 1 ? "trip" : "trips"}` : ""}):{" "}
                {def.description}
              </li>
            );
          })}
        </ul>
      ) : null}
      {grudges.length ? (
        <p className="warn">Won't forgive {grudges.join(" or ")} for deserting.</p>
      ) : null}
    </div>
  );
}

/** An inventory slot: a square with the item's icon, or an empty outline. */
function ItemSlot({ id, size, empty }: { id?: string; size: number; empty?: string }) {
  return (
    <span
      className={`item-slot${id ? "" : " empty"}`}
      style={{ width: size + 6, height: size + 6 }}
      title={id ? ix.item(id).name : empty}
    >
      {id ? <ItemIcon id={id} size={size} /> : null}
    </span>
  );
}

/**
 * The compact card's kit at a glance: the three gear slots, then what's
 * packed (repeats counted), then how many slots are left for loot.
 */
export function KitStrip({
  hero: h,
  slots,
  size = 24,
  loot = true,
}: {
  hero: Hero;
  slots: number;
  size?: number;
  /** Say how many slots are left for loot. */
  loot?: boolean;
}) {
  const packed = tally(h.pack);
  const free = Math.max(0, slots - h.pack.length);
  return (
    <div className="kit-strip" aria-label="Gear and pack">
      {EQUIP_SLOTS.map((slot) => {
        const id = h.equipment[slot];
        return (
          <span
            key={slot}
            className="kit-cell"
            title={`${SLOT_NAMES[slot]}: ${id ? ix.item(id).name : "none"}`}
          >
            <ItemSlot id={id} size={size} empty={`${SLOT_NAMES[slot]}: none`} />
          </span>
        );
      })}
      <span className="kit-gap" aria-hidden="true" />
      {packed.map(([id, n]) => (
        <span key={id} className="kit-cell" title={`${ix.item(id).name}${n > 1 ? ` ×${n}` : ""}`}>
          <ItemSlot id={id} size={size} />
          {n > 1 ? <span className="kit-count">{n}</span> : null}
        </span>
      ))}
      {loot ? (
        <span className="muted small kit-free">
          {free} {free === 1 ? "slot" : "slots"} for loot
        </span>
      ) : null}
    </div>
  );
}

function History({town,hero:h,act}:{town:TownState;hero:Hero;act:Act}){

  const record=town.records[h.id],life=h.legacy,r=h.rival;
  const path=trail(h),stage=life?.stage??0;
  const relic=life?.relic;
  if(!record)return null;
  return <section className="hero-tab small">
    {!h.porter&&!h.untrained&&<>
      <Inheritance town={town} h={h} act={act}/>
      {!!record.qualifications?.length&&<div>Qualifications · {record.qualifications.map(i=>qualifications[i]).join(" · ")}</div>}
      {record.paired&&<div><strong>{record.paired.title} · {record.paired.name}</strong> · {record.paired.finished?"Finished on day "+record.paired.finished:record.paired.closed?"Set aside":"Complete a delve together to floor 2 or deeper · +1 trust each"}</div>}
      <strong>{stage?path.title:"Personal trail"} · {stage}/3</strong>
      {record.bequest?.heir ? <div>{record.bequest.heirName} inherited {record.bequest.relic.name} on day {record.bequest.day}.</div> : record.unfinishedTrail?.heir ? <div>{record.unfinishedTrail.heirName} {record.unfinishedTrail.stage===3?"finished":"is following"} this trail.</div> : relic ? <div>
        <strong>{relic.name}</strong> · Personal brooch · +1 {relic.bonus??"attack"}
        <div>{path.clue} {path.proof} {path.ending}</div>
        <div>Found on day {relic.day} in {ix.floor(path.floor).name} · {relic.trips} trips worn · {relic.kills} kills</div>
      </div> : <div>
        {stage===1?path.clue:stage===2?path.proof:""} Visit a room on floor {stage===0?1:path.floor} ({ix.floor(stage===0?1:path.floor).name}){stage===2?" again":""} and come home.
      </div>}
    </>}
    {r&&<div><strong>{r.name}</strong> · Floor {r.floor} · {r.meetings} encounters · {r.defeated?"Defeated":"+1 attack in a rematch"}</div>}
    {life&&Object.keys(life.sets).length>0&&<details>
      <summary>Personal sets · {life.worn?collections[life.worn-1]?.[0]+" equipped":"none equipped"}</summary>
      <p>Bring home one piece per floor explored each trip. Wear one complete set alongside ordinary gear.</p>
      {Object.entries(life.sets).map(([key,n])=>{
        const floor=Number(key);
        return <p key={floor}><strong>{collections[floor-1]?.[0]} · {n}/3</strong> · Floor {floor}
          <br/>{pieces.slice(0,n).join(", ")} · +1 {bonus(floor)} at 3/3{" "}
          {n===3&&(floor===life.worn?" · Equipped":
            <button type="button" disabled={awaySet(town).has(h.id)} onClick={()=>act(t=>wearSet(t,h.id,floor))}>Wear</button>)}
        </p>;
      })}
    </details>}
    <details>
      <summary>Diary · {record.trips} trips · {record.kills} kills · Deepest floor {record.deepest}</summary>
      {(record.diary??[]).map((e,i)=><p key={i}><strong>Day {e.day}</strong> · {e.words}</p>)}
      <p>Day {record.joined} · I joined the guild.</p>
    </details>
  </section>;
}

const sections=["Readiness","Gear","Stats","Growth","Personality","Relationships","History"] as const;

export function CharacterSheet({town,hero:h,act,close,read,error}:{
  town:TownState;hero:Hero;act:Act;close:()=>void;read:(id:string)=>void;error?:string;
}){
  const [tab,setTab]=useState<typeof sections[number]>("Readiness");
  const pick=(name:typeof tab)=>{setTab(name);body.current?.scrollTo(0,0)};
  const body=useRef<HTMLDivElement>(null);
  const out=outingOf(town,h.id);
  const leave=town.personal?.away.find(a=>a.id===h.id);
  const locked=!!(leave||out||town.closed);
  const post=Object.keys(town.posts).find(id=>town.posts[id]?.includes(h.id));
  const bench=Object.keys(town.workshops).find(id=>town.workshops[id]?.workers.includes(h.id));
  const duty=out?out.name+" · "+awayLine(town,out).text:
    leave?(leave.returns===undefined?"On leave · expected day ":"Absent · expect word day ")+leave.back:
    bench?"Assigned · "+ix.building(bench).name:post?"Assigned · "+ix.post(post).name:"At home";
  const rec=town.records[h.id];
  const reconsider=rec?.reflection?.reasons.length===threshold;
  const relationships=requestsFor(town,h.id);
  const trust=opinion(town,h.id).score;
  const tasks=town.camp||locked?[]:mailbox(ix,town).tasks.filter(q=>q.m.hero?.id===h.id&&!q.m.id.startsWith("reflect-")&&!q.m.request);
  const crews=town.parties.filter(p=>p.heroes.includes(h.id)||p.porters.includes(h.id)).map(p=>p.name);
  return <Modal kind="inbox" name={h.name+" · character sheet"} close={close}>
    <article className="character">
      <header>
        <Portrait hero={h} size={76}/>
        <div><h2>{h.name} {h.surname}</h2><Badge hero={h}/> {heroTitle(ix,h)}
          <div className="duty">{duty}</div></div>
        <button onClick={close}>Close</button>
      </header>
      <nav aria-label="Character sections">{sections.map(name=>
        <button key={name} aria-pressed={tab===name} onClick={()=>pick(name)}>{name}</button>)}</nav>
      <div className="character-body" ref={body}>
        {error&&<p role="alert">{error}</p>}
        {locked&&<p className="warn">Read only · {out?"last known condition at departure":duty}</p>}
        {tab==="Readiness"&&<div className="sheet-columns">
          <section><h3>Condition</h3><SlimBars hero={h} more/>
            <p>{fatigueTier(ix,h)?.name??"Rested"} · {h.row} row{crews.length?" · "+crews.join(", "):""}</p>
            {h.injuries.map(i=><p key={i.id} className="warn">{ix.injury(i.id).name} · {healingNights(ix,town,i.days)} {healingNights(ix,town,i.days)===1?"night":"nights"} to heal. {ix.injury(i.id).description}</p>)}
            <MoraleLog hero={h}/>
            <button onClick={()=>pick("Personality")}>{reconsider?"Reconsider alignment":rec?.reflection?"Second thoughts":"Personality & ambitions"} →</button>
            <button onClick={()=>pick("Relationships")}>Trust in you {trust>0?"+":""}{trust}{relationships.length?" · Requests & promises "+relationships.length:""} →</button>
            <p>{retainer(ix,h)} gold per day at home · {shareUnits(ix,h)} {shareUnits(ix,h)===1?"share":"shares"}{h.owed?" · owed "+h.owed+" gold":""}</p>
            <KitStrip hero={h} slots={heroSheet(ix,h).derived.carrySlots}/>
          </section>
          <section><h3>Requests & duties</h3>
            {!!h.levelUps.length&&<button onClick={()=>pick("Growth")}>Growth · {h.levelUps.length} {h.levelUps.length===1?"level-up":"level-ups"} waiting</button>}
            {tasks.map(q=><button key={q.m.id} onClick={()=>read(q.m.id)}>{q.m.title}{q.due?" · day "+q.due:""} →</button>)}
            {locked?<p>Review requests when they return.</p>:!tasks.length&&!reconsider&&!relationships.length&&!h.raiseAsk&&!h.levelUps.length&&!pendingLeave(town).some(q=>q.id===h.id)&&<p>No decisions waiting.</p>}
            {!locked&&<>
              {h.raiseAsk&&<p>{raiseWords(h.raiseAsk)} <button onClick={()=>act(t=>answerRaise(ix,t,h.id,true))}>Agree</button> <button onClick={()=>act(t=>answerRaise(ix,t,h.id,false))}>Refuse</button></p>}
              <TimeOff town={town} h={h} act={act}/>
            </>}
          </section>
        </div>}
        {tab==="Gear"&&(locked?<><Loadout h={h} town={town}/><KitStrip hero={h} slots={heroSheet(ix,h).derived.carrySlots}/></>:<HeroGear town={town} hero={h} act={act}/>)}
        {tab==="Stats"&&<Attributes hero={h}/>}
        {tab==="Growth"&&<>
          {!locked&&h.levelUps.length>0&&<LevelUpPicker key={h.levelUps[0]?.level} hero={h} town={town} act={act}/>}
          {locked&&(h.porter||inCampClass(ix,h))&&<p>Training is available at home.</p>}
          {h.porter?!locked&&<PorterTraining hero={h} act={act}/>:inCampClass(ix,h)?!locked&&<MinerTraining town={town} hero={h} act={act}/>:<div className="sheet-groups">
            <ClassList hero={h} town={town}/><section><h3>Combat abilities</h3><AbilityList hero={h}/><PerkList hero={h}/></section>
            <section><h3>Leadership</h3><LeaderRecordList hero={h} town={town}/></section>
          </div>}
        </>}
        {tab==="Personality"&&<PersonalityPanel town={town} h={h} act={locked?undefined:act}/>}
        {tab==="Relationships"&&<RelationshipsPanel town={town} h={h} act={locked?undefined:act}/>}
        {tab==="History"&&<>
          {rec&&<p>Joined day {rec.joined} · {rec.trips} trips · {rec.kills} kills</p>}
          <fieldset disabled={locked}><History town={town} hero={h} act={act}/></fieldset>
          {!locked&&<button className="danger" onClick={async()=>{
            if(await askConfirm({message:"Dismiss "+h.name+" from the guild? Their gear stays with the guild.",ok:"Dismiss "+h.name,danger:true})){
              act(t=>dismiss(ix,t,h.id));close();
            }
          }}>Dismiss {h.name}</button>}
        </>}
      </div>
    </article>
  </Modal>;
}
