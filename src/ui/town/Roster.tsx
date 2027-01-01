import {ageing,coaching,recoveryRate,veteranTrips} from "../../sim/town/ageing";
import {datedDay,nextBirthday} from "../../sim/town/year";
import {useEffect,useMemo} from "react";
import {onShowTarget} from "../Fold";
import {clearRoster,matchingHeroes} from "./management";
import {packFromStores} from "../../sim/town/gear";
import "./management.css";
import {levelSteps} from "../levelSteps";
import {Service} from "./Service";
import {planChoice,applyPlans} from "./trainingPlans";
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
import {History} from "./History";
import {PersonalityPanel, RelationshipsPanel, requestsFor} from "./PersonalPanels";
import {threshold} from "../../sim/town/convictions";
import {opinion} from "../../sim/town/loyalty";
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
import { minerTraining } from "../../sim/town/roster";
import { ClassPicker, TrainingPreview, useTraining } from "./Training";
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
import {rebuildAdvice} from "../../sim/leadership";
import {commandCourse, trainCommand} from "../../sim/town/commandTraining";
import { commandOf, leadershipOf } from "../../sim/leadership";
import { healingNights, outingOf, roadDuty } from "../../sim/town/read";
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
  const [filter,setFilter]=useState(clearRoster);
  const [phone,setPhone]=useState(false);
  const [chosenView,setChosenView]=useState(false);
  useEffect(()=>{
    const query=window.matchMedia?.("(max-width: 640px)");
    if(!query)return;
    const resize=()=>setPhone(query.matches);
    resize();
    query.addEventListener("change",resize);
    return ()=>query.removeEventListener("change",resize);
  },[]);
  // A jump to a particular control must still reveal its full card. Keep
  // retirement, homes and settlement available in the short list too.
  useEffect(()=>onShowTarget(target=>{
    if(/^(hero-card-|level-up-|raise-)/.test(target)){
      setChosenView(true);
      setFilter(clearRoster);
    }else if(/^(review-upgrades|roster-heading|retirement|settlement|homes)/.test(target))
      setFilter(f=>({...clearRoster,compact:f.compact}));
  }),[]);
  const compact=chosenView?filter.compact:phone&&!town.camp&&town.roster.length>10;
  const matches=town.camp?town.roster:matchingHeroes(town,filter);
  const home=matches.filter(h=>!absent.has(h.id));
  const away=matches.length-home.length;
  const scope=new Set(home.map(h=>h.id));
  const filtered=matches.length!==town.roster.length;
  const packable=home.filter(h=>!h.porter&&!h.untrained).map(h=>h.id);
  const notes=useMemo(()=>{
    if(!packable.length||town.closed||town.camp)return [];
    const next=packFromStores(ix,town,packable);
    return next.roster.flatMap((h,i)=>{
      const added=h.pack.slice(town.roster[i]!.pack.length);
      return added.length?[h.name+" · "+added.map(id=>ix.item(id).name).join(", ")]:[];
    });
  },[town,filter]);
  async function pack(){
    if(!notes.length)return;
    if(await askConfirm({message:"Pack usual supplies from stores in hiring order? No purchases or equipment changes.",notes,ok:"Pack supplies"}))
      act(t=>packFromStores(ix,t,packable));
  }
  const access=useContext(SheetAccess);
  const [sort, setSort] = useRosterSort();
  const upgrades=home.filter(h=>h.levelUps.length);
  const planned=upgrades.flatMap(h=>{
    const choice=planChoice(town,h,town.trainingPlans?.[h.id]);
    return choice?[h.name+" · "+choice.text]:[];
  });
  const groups = sortRoster(ix, town, home, sort);
  // A hero listed twice (in two parties) keeps the page id on their first card only.
  const seen = new Set<string>();
  const compactHeroes=compact?Array.from(new Set(groups.flatMap(g=>g.heroes))):[];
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
      summary={`${town.roster.length} in the guild${absent.size?`, ${absent.size} away`:""}`}
    >

      {!town.camp&&<section className="management-tools" aria-label="Roster filters">
        <input type="search" aria-label="Search heroes" placeholder="Name or class" value={filter.query} onChange={e=>setFilter({...filter,query:e.target.value})}/>
        <select aria-label="Hero status" value={filter.status} onChange={e=>setFilter({...filter,status:e.target.value})}>
          <option value="">All statuses</option><option value="home">At home</option><option value="away">Away</option>
          <option value="train">Level-ups at home</option><option value="recover">Tired or injured at home</option><option value="porter">Porters</option>
        </select>
        <select aria-label="Hero alignment" value={filter.alignment} onChange={e=>setFilter({...filter,alignment:e.target.value})}>
          <option value="">All alignments</option>{ix.lib.alignments.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select aria-label="Saved crew" value={filter.crew} onChange={e=>setFilter({...filter,crew:e.target.value})}>
          <option value="">All crews</option><option value="none">No saved crew</option>
          {town.parties.map((p,i)=><option key={i} value={i}>{p.name}</option>)}
        </select>
        <span role="status">{home.length} home · {away} away</span>
        <button className="btn" onClick={()=>{setChosenView(false);setFilter(clearRoster);}}>Reset roster</button>
        {matches.length>10&&!compact&&<small>Try Compact list to scan {matches.length} heroes together.</small>}
        <button className="btn" aria-pressed={compact} onClick={()=>{setChosenView(true);setFilter({...filter,compact:!compact});}}>{compact?"Full cards":"Compact list"}</button>
        <button className="btn" disabled={!notes.length} onClick={pack}>Pack from stores · {notes.length} of {packable.length}</button>
      </section>}
      {!town.camp&&!filtered&&<Service town={town} act={act}/>}
      {upgrades.length>0&&<details id="review-upgrades">
        <summary>{matches.length===town.roster.length?"Review all level-ups":"Review matching level-ups"} · {upgrades.length} {upgrades.length===1?"hero":"heroes"}</summary>
        <p>Choose a plan for each hero at home or train manually below. Plans are saved. {town.administration?.train?"The advisor runs them before each night.":"Apply them here or enable daily training in Advance time."} One level per hero at a time.</p>
        <p className="small">Preferred choices take the wanted perk and first available main stat. Milestone perks, missing preferences and other classes wait for you.</p>
        <button className="btn" disabled={!planned.length} onClick={async()=>{
          if(await askConfirm({message:"Apply these training plans? Class gains and choices are permanent.",notes:planned,ok:"Train heroes"}))act(t=>applyPlans(t,scope));
        }}>Apply plans · {planned.length}</button>
        <div className="development-grid">{upgrades.map(h=>{
          const plan=town.trainingPlans?.[h.id];
          return <section key={h.id}>
            <Portrait hero={h} size={44}/> <strong>{h.name} · {ix.cls(h.classId).name} · {h.levelUps.length} waiting</strong>
            <label>Training plan for {h.name}
              <select value={plan??""} onChange={e=>{
                const value=e.currentTarget.value;
                act(t=>{
                  const trainingPlans={...t.trainingPlans};
                  if(value==="class"||value==="preferred")trainingPlans[h.id]=value;
                  else delete trainingPlans[h.id];
                  return {...t,trainingPlans};
                });
              }}>
                <option value="">Manual</option>
                <option value="class">Continue class only</option>
                <option value="preferred">Class + preferred choices</option>
              </select>
            </label>
            <p>{planChoice(town,h,plan)?.text??levelSteps(h.levelUps[0]!).pending}</p>
            <details open={!planChoice(town,h,plan)||undefined}>
              <summary>Choose manually</summary>
              {plan&&<button className="btn" onClick={()=>act(t=>{
                const trainingPlans={...t.trainingPlans};
                delete trainingPlans[h.id];
                return {...t,trainingPlans};
              })}>Switch to manual and exclude from batch</button>}
              <LevelUpPicker key={h.levelUps[0]!.level} hero={h} town={town} act={act}/>
            </details>
          </section>;
        })}</div>
      </details>}
      {town.overland?.active.filter(a=>matches.some(h=>a.crew.includes(h.id))).map(a=><p key={a.destination}>{a.names.join(", ")} · Overland to {a.place} · back day {a.back}</p>)}
      {town.personal?.away.filter(r=>matches.some(h=>h.id===r.id)).map(r=><p key={r.id} className="small"><strong>{town.roster.find(h=>h.id===r.id)?.name}</strong> · {r.returns===undefined?trips[r.kind].name+" · back day "+r.back:"Left without notice · expect word day "+r.back+" · "+r.chance+"% chance of return"}</p>)}
      {away>0&&<div className="row-buttons">{matches.filter(h=>absent.has(h.id)).map(h=>
        <button key={h.id} className="btn" onClick={()=>access?.open(h.id)}>{h.name} · away ↗</button>)}</div>}
      {party}
      {!filtered&&<Homes town={town}/>}
      {!town.camp&&!filtered && <Settlement town={town} act={act}/>}
      {!compact&&home.length>4&&<label className="roster-jump">Jump to hero{" "}
        <select value="" onChange={e=>{
          const card=document.getElementById("hero-card-"+e.target.value);
          card?.scrollIntoView({block:"center"});
          card?.querySelector("button")?.focus({preventScroll:true});
        }}>
          <option value="">Choose a hero…</option>
          {home.map(h=><option key={h.id} value={h.id}>{h.name} · {heroTitle(ix,h,true)}</option>)}
        </select>
      </label>}
      {!matches.length&&town.roster.length ? <p>No heroes match. Reset the roster to see everyone.</p> :
        compact&&home.length ? <div className="compact-heroes">{compactHeroes.map(h=>
          <button className="btn" key={h.id} onClick={()=>access?.open(h.id)}>
            <Portrait hero={h} size={38}/><span><strong>{h.name}</strong> <Badge hero={h} mini/>
            <small>{heroTitle(ix,h,true)} · {h.hp} HP · {h.morale} morale{h.levelUps.length?" · Level up":""}</small></span>
          </button>)}</div> : home.length ? (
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
        <p className="muted">All matching heroes are away.</p>
      ) : (
        <p className="muted">Nobody is left in the guild. Hire someone below.</p>
      )}
      {town.outings.filter(o=>[...o.party,...o.porterParty].some(h=>matches.some(m=>m.id===h.id))).map((o) => (
        <p key={o.id} className="small muted">
          Away with <strong>{o.name}</strong>:{" "}
          {[...o.party, ...o.porterParty].filter(h=>matches.some(m=>m.id===h.id))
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

function MinerOutcome({hero, classId, spend}: {hero: Hero; classId: string; spend: Spend}) {
  const {trained, before, after} = minerTraining(ix, hero, classId, spend);
  const gear = EQUIP_SLOTS.flatMap(slot => {
    const id = hero.equipment[slot];
    return id ? [ix.item(id).name] : [];
  });
  return <div className="miner-outcome" aria-live="polite">
    <strong>{ix.cls(classId).name} · {trained.row} row</strong>
    <dl>
      <div><dt>HP</dt><dd>{hero.hp}/{before.maxHp} → {trained.hp}/{after.maxHp}</dd></div>
      <div><dt>Mana</dt><dd>{hero.mana}/{before.mana} → {trained.mana}/{after.mana}</dd></div>
      <div><dt>Attack</dt><dd>{before.attack} → {after.attack}</dd></div>
      <div><dt>Spell power</dt><dd>{before.spellPower} → {after.spellPower}</dd></div>
      <div><dt>Accuracy</dt><dd>{before.accuracy} → {after.accuracy}</dd></div>
      <div><dt>Initiative</dt><dd>{before.initiative} → {after.initiative}</dd></div>
    </dl>
    <p>Still equipped · {gear.join(", ") || "Nothing"}</p>
    {classId==="scout" && trained.row==="front" && <p>A ranged weapon moves this Scout to the back row.</p>}
    <p className="muted">Kit out separately · {ix.cls(classId).startingKit.map(id => ix.item(id).name).join(", ")}</p>
  </div>;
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
      <ClassPicker stats={h.stats} training={{...tr,pick:id=>{setAsking(false);tr.pick(id);}}} />
      <p className="small muted quiet">{ix.cls(tr.classId).blurb}</p>
      <TrainingPreview stats={h.stats} classId={tr.classId} training={tr} />
      {inCampClass(ix, h) && !h.porter && !tr.wrong && <MinerOutcome hero={h} classId={tr.classId} spend={tr.spend} />}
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
              disabled={!!tr.wrong}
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
  const life=ageing(town,h);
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
            {h.porter ? "Porter" : heroTitle(ix, h)}{life&&!town.camp?" · age "+life.age:""}
            {town.camp ? "" : `, ${retainer(ix, h)}g/day at home`}
            {h.owed ? `, owed ${h.owed}g` : ""}
          </span>
          {h.levelUps.length ? <span className="badge">Level up!</span> : null}
          {h.raiseAsk ? <span className="badge">Wants a raise</span> : null}
          {leads ? <span className="badge">Leader</span> : null}
        </span>
      </button>
      <SlimBars hero={h} more town={town} />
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
            ). {h.raiseAsk.deferred?"Queued for the inbox. The deadline is paused.":<>They’ll take silence as a no after{" "}
            {Math.max(1, ix.lib.town.raises.patienceDays - (h.raiseAsk.waited ?? 0))} more {ix.lib.town.raises.patienceDays-(h.raiseAsk.waited??0)<=1?"day":"days"} in
            town.</>}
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
function LeaderRecordList({ hero: h, town, act }: { hero: Hero; town: TownState; act: Act }) {
  if (h.porter) return null;
  const {rating:r,course,blocked}=commandCourse(ix,town,h.id);
  const rules=ix.lib.leadership;
  const traits = h.lead?.traits ?? [];
  const grudges = (h.grudges ?? [])
    .map((id) => town.roster.find((x) => x.id === id)?.name)
    .filter((n): n is string => !!n);
  return (
    <div className="leader-record small">
      <p><strong>Command {r.total}</strong> · Led {r.trips} {r.trips===1?"trip":"trips"}</p>
      <div className="command-breakdown">
        <span>Leadership {r.leadership} <b>{r.base}</b></span>
        <span>Practice <b>+{r.practice}</b></span>
        <span>Courses <b>+{r.courses}</b></span>
        <span>Perks <b>+{r.perk}</b></span>
        {!!r.traits&&<span>Traits <b>{r.traits>0?"+":""}{r.traits}</b></span>}
      </div>
      {r.nextPractice&&<p>Next +1 command at {r.nextPractice} trips led · {r.nextPractice-r.trips} to go</p>}
      <details>
        <summary>Command costs and perks</summary>
        <p>The leader and porters are free. Each follower costs {rules.alignCost.join(" / ")} command for the same, neighbouring or opposite alignment. Trusted reduces the last cost to 1.5.</p>
        <p>After {rules.practice[0]} trips led, any of these gives +1 command in total, even with several ranks.</p>
        <ul>{rules.commandPerks.map(id=><li key={id}>{ix.perk(id).name}{h.perks.includes(id)?" · learned":""}</li>)}</ul>
      </details>
      {rules.courses.slice(0,r.courses).map(c=><p className="good" key={c.name}>{c.name} · completed</p>)}
      {course&&<div className="command-course">
        <strong>{course.name} · Command {r.total} → {r.total+1}</strong>
        <div>Training Yard {course.yard} · {course.trips} trips led · permanent</div>
        <button className="btn" disabled={!!blocked} onClick={async()=>{
          if(await askConfirm({message:`Train ${h.name} in ${course.name} for ${course.price} gold?`,
            notes:[`Command ${r.total} → ${r.total+1} permanently`,`${town.gold-course.price} gold left before wages`],
            ok:"Complete course"}))act(t=>trainCommand(ix,t,h.id,course.name));
        }}>Train · {course.price} gold</button>
        {blocked&&<div className="muted">{blocked}</div>}
      </div>}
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
                {t.id==="doubted" && <p>{rebuildAdvice} Taking over within command and bringing everyone back standing without disobedience also counts for one completed trip.</p>}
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

const sections=["Readiness","Gear","Stats","Growth","Personality","Relationships","History"] as const;

export function CareerYears({town,h}:{town:TownState;h:Hero}){
  const life=ageing(town,h);
  if(!life)return null;
  const points=coaching(town,h);
  return <details>
    <summary>Age {life.age} · recover {recoveryRate(ix,h,town)} fatigue per full night{points?" · Field coach":""}</summary>
    {h.identity&&<p>Sex · {h.identity.sex}</p>}
    <p>Next birthday · {datedDay(nextBirthday(life.born,town.day+1))}</p>
    {life.sign&&<blockquote>“{life.sign}”</blockquote>}
    <p>From age {life.paceAt}, full rest removes one less fatigue every six years, up to four less. Combat stats stay intact. Retirement is voluntary.</p>
    {!h.porter&&!h.untrained&&<p>{points?"Can teach in the field · +"+points+" percentage points to the pupil’s XP rate.":"Field coaching starts after "+veteranTrips+" trips."} Travel with a pupil under {veteranTrips} trips and at least ten trips behind. Share their class or be their mentor. Only one XP lesson applies per pupil.</p>}
  </details>;
}

export function CharacterSheet({town,hero:root,act,close,read,error,initialTab="Readiness"}:{
  initialTab?:typeof sections[number];
  town:TownState;hero:Hero;act:Act;close:()=>void;read:(id:string)=>void;error?:string;
}){
  const [tab,setTab]=useState<typeof sections[number]>(initialTab);
  const pick=(name:typeof tab)=>{setTab(name);body.current?.scrollTo(0,0)};
  const body=useRef<HTMLDivElement>(null);
  const [route,navigate]=useState<{id:string;from:typeof tab}[]>([]);
  const h=town.roster.find(x=>x.id===route.at(-1)?.id)??root;
  const parent=route.length>1?town.roster.find(x=>x.id===route.at(-2)?.id):root;
  const visit=(id:string)=>{
    if(id===h.id)return;
    navigate([...route,{id,from:tab}]);
    pick("History");
  };
  const out=outingOf(town,h.id);
  const leave=town.personal?.away.find(a=>a.id===h.id);
  const road=roadDuty(town,h.id);
  const locked=!!(leave||out||road||town.closed);
  const post=Object.keys(town.posts).find(id=>town.posts[id]?.includes(h.id));
  const bench=Object.keys(town.workshops).find(id=>town.workshops[id]?.workers.includes(h.id));
  const duty=road?"Overland · "+road.place+" · back day "+road.back:out?out.name+" · "+awayLine(town,out).text:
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
      <div className="character-body" ref={body} key={h.id}>
        {!!route.length&&<button className="history-back" onClick={()=>{
          pick(route.at(-1)!.from);
          navigate(route.slice(0,-1));
        }}>← Back to {parent?.name??root.name}</button>}
        {error&&<p role="alert">{error}</p>}
        {locked&&<p className="warn">Read only · {out?"last known condition at departure":duty}</p>}
        {tab==="Readiness"&&<div className="sheet-columns">
          <section><h3>Condition</h3><SlimBars hero={h} more town={town}/>
            <CareerYears town={town} h={h}/>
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
              {h.raiseAsk&&<p>{raiseWords(h.raiseAsk)} {h.raiseAsk.deferred&&"· deadline paused "} <button onClick={()=>act(t=>answerRaise(ix,t,h.id,true))}>Agree</button> <button onClick={()=>act(t=>answerRaise(ix,t,h.id,false))}>Refuse</button></p>}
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
            <section><h3>Leadership</h3><LeaderRecordList hero={h} town={town} act={act}/></section>
          </div>}
        </>}
        {tab==="Personality"&&<PersonalityPanel town={town} h={h} act={locked?undefined:act}/>}
        {tab==="Relationships"&&<RelationshipsPanel visit={visit} town={town} h={h} act={locked?undefined:act}/>}
        {tab==="History"&&<>
          <History town={town} hero={h} act={act} locked={locked} visit={visit}/>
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
