import {Overland} from "./Overland";
import {blockedByWill} from "../../sim/town/itemHistory";
import {expeditionRate} from "../../sim/town/homecoming";
import { FootholdPreview } from "./Foothold";
import { fieldJob, jobs, objectives, type Objective } from "../../sim/expedition/objectives";
import { majorThreat } from "../../sim/town/majorThreat";
import { TerrainReview } from "./TerrainReview";
import {WeaponReview} from "./WeaponReview";
import {coverTerms} from "./rotation";
import {RotationPanel} from "./RotationPanel";
import {fieldPlan} from "../tutorial/caseReview";
import {FloorScene} from "../art/FloorScene";
import {useContext} from "react";
import {SheetAccess} from "../art/Portrait";
import { departureSummary, orderSummary } from "./orderSummary";
import { crewComparison } from "./CrewComparison";
import { formationRisk, rescueTiming } from "./overviewStatus";
import { Badge, Mix } from "../town/Alignment";
import { bearerTrails } from "../../sim/town/shards";
import { chosen } from "../../sim/town/routes";
import { lossesOnFile, replacements, fillLoss } from "../../sim/town/relief";
import { confirmKit } from "./kitPreview";
import {succession,successors} from "../../sim/town/settlement";
import {readyForRotation,pickAvailable,filedAway,filedCrew,freePartyName} from "../../sim/town/parties";
import {toggleParty} from "../../sim/town";
import {bargain,objection} from "../../sim/town/leadership";
import {StoryChoices,TributeChoices} from "./StoryChoices";
import {heirlooms} from "../../content/heirlooms";
import {chapterText} from "../../sim/town/stories";
import {goalText} from "../../sim/town/legacy";
import {underConstruction} from "../../sim/town/buildings";
import {words,tales,needWords} from "../../sim/town/stories";
import {voice} from "../../sim/town/voice";
import {grievance,refuses,negotiate,opinion,advancePrice} from "../../sim/town/loyalty";
import { CrewRequests } from "./Companions";
import { CrewTactics } from "./CrewTactics";
/**
 * Party, formation and orders, and the saved parties A and B.
 */
import { crewCapacity, crewLine, rotation, fileRotation, restDays, payrollAfter, coverage } from "./rotation";
import { gearCheck } from "../../sim/report";
import { useEffect,useId, useMemo, useState } from "react";
import { askConfirm } from "../Confirm";
import { onShowTarget,Fold, nestFold, showFold } from "../Fold";
import type { Row } from "../../content/types";
import { OutlookPreview } from "./Outlook";
import { describeParty, partyAlignment } from "../../sim/alignment";
import { tiesAmong, tieText } from "../../sim/ties";
import {
  describeRetreat,
  isScouting,
  isSneaking,
  type LootRule,
} from "../../sim/expedition";
import { knownLairs, lairSlain, partyStealth, sneakChance } from "../../sim/stealth";
import { heroSheet, heroTitle } from "../../sim/hero";
import { commandCourse } from "../../sim/town/commandTraining";
import { commandIssue, doubtLeft, rebuildAdvice, successor, successionLine, traitsOf } from "../../sim/leadership";
import {
  cantLaunch, buyPrice, shopStock, retainerBill, owedTotal,
  kitParty,
  shopUpgrade,
  buyAndEquip,
  awaySet,
  fmtCommand,
  nextCommand,
  setLeader,
  setDeputy,
  setRow,
  launchWarnings,
  partyOnFile,
  pickParty,
  renameParty,
  addParty,
  removeParty,
  sameOrders,
  fileDrift,
  saveParty,
  savedParty,
  cancelRescue,
  rescueTarget,
  setOrders,
  barricadeChoices,
  materialWords,
  sealsNow,
  sealWord,
  setSeal,
  setStone,
  setCore,
  cantReachCore,
  type TownState,
} from "../../sim/town";
import { RETREATS } from "../Expedition";
import { Portrait } from "../art/Portrait";
import { KitStrip } from "./Roster";
import { SlimBars } from "./SlimBars";
import { ix } from "../game";
import type { Hero } from "../../sim/hero";
import { floorClues } from "../../sim/town/progression";
import { preparation, filedReadiness } from "./advice";
import { ScoutingReport } from "../Report";
import { stoneOf } from "../../sim/shards";
import { heartOn, heartState } from "../../sim/dungeon";
import { kitReserve } from "../../sim/town/gear";
import {journeyPlan} from "../../sim/town/cage";
import {cageStatus} from "./cageStatus";
import {frontier} from "../../sim/frontier";
import {qualities as kitGrades} from "../../sim/equipment";
import { endurance, returnWindow } from "../../sim/town/career";
import type { Act } from "./shared";

// M9.27: the party is a panel inside the Roster, and parties on file inside the party.
nestFold("party", "roster");
nestFold("scouting", "party");
nestFold("parties-on-file", "party");

export function partyOutline(heroes: readonly Hero[]): string | undefined {
  if (!heroes.length) return undefined;
  return partyAlignment(ix, [...heroes]).alignment?.frame ?? "#9a6fd0";
}

function PartyKit({ town, act }: { town: TownState; act: Act }) {
  const plan = useMemo(() => {
    const away = awaySet(town);
    if (town.camp || !town.party.length || town.party.some(id => away.has(id))) return;
    const next = kitParty(ix, town);
    const changes: string[] = [];
    const missing: string[] = [];
    for (const id of town.party) {
      const before = town.roster.find(h => h.id === id)!;
      const after = next.roster.find(h => h.id === id)!;
      const items = Object.entries(after.equipment)
        .filter(([slot, item]) => before.equipment[slot as keyof Hero["equipment"]] !== item)
        .map(([, item]) => ix.item(item).name);
      if (after.pack.length > before.pack.length)
        items.push(...after.pack.slice(before.pack.length).map(item => ix.item(item).name));
      if (items.length) changes.push(before.name + " · " + items.join(", "));
      const weapon = after.equipment.weapon;
      if (!weapon || ix.item(weapon).tags.includes("makeshift")) missing.push(after.name);
    }
    const gaps = next.roster.filter(h=>town.party.includes(h.id)).flatMap(h =>
      ix.cls(h.classId).startingKit.flatMap(id=>{
        const item = ix.item(id);
        if (item.slot !== "armor" && item.slot !== "weapon") return [];
        const worn = h.equipment[item.slot];
        if (worn && !ix.item(worn).tags.includes("makeshift")) return [];
        const reason = shopStock(ix,next).includes(id) ? buyPrice(item,next) + " gold · short " +
          Math.max(0, buyPrice(item,next)-next.gold+kitReserve(ix,next)) : "not stocked";
        return [h.name + " needs " + item.name + " · " + reason];
      }));
    return { changes, missing, gaps, cost: town.gold - next.gold };
  }, [town]);
  if (!plan) return null;
  const { changes, missing, gaps, cost } = plan;
  if (!changes.length && !missing.length && !gaps.length)
    return <div id="party-kit" className="muted">No further automatic kit changes.</div>;
  const debt = owedTotal(town);
  const left = town.gold - cost - debt;
  const wages = payrollAfter(ix,town);
  return (
    <div className="party-kit small" id="party-kit">
      {changes.length ? <>
        <button className="btn" type="button" onClick={() => confirmKit(ix, town, act, (t, buy) => kitParty(ix, t, buy))}>
          Kit out party · {cost ? cost + " gold" : "from stores"}
        </button>
        {cost > 0 && <div className={left < retainerBill(ix,town) ? "warn" : "muted"}>
          Leaves {left + debt} gold{debt ? " · " + debt + " already owed in shares" : ""} · pay {retainerBill(ix,town)}/day now, {wages}/day after departure.
          {left < wages ? " Even after departure, you may miss payroll." : left < retainerBill(ix,town) ? " Short if everyone stays home." : ""}
        </div>}
        <details><summary>Kit changes · {changes.length} {changes.length===1?"hero":"heroes"}</summary>
          {changes.map((line, i) => <div key={i}>{line}</div>)}
        </details>
      </> : null}
      {gaps.map(g=><div className="warn" key={g}>{cost ? "After purchase · " : ""}{g}</div>)}
      {gaps.length>0 && <button className="link" onClick={()=>showFold("market","market-heading")}>Check Market</button>}
      {!gaps.length && missing.length > 0 && <div className="warn">
        Class weapon unavailable for {missing.join(", ")}. Check stores or the Market.
      </div>}
    </div>
  );
}

/**
 * Who a gear warning is about, and what the Market sells that would help
 * (playtest 2026-12-20): one button buys it and puts it on them.
 */
function GearUpgrades({ town, act, warnings }: { town: TownState; act: Act; warnings: ReturnType<typeof gearCheck> }) {
  if (!warnings.length || town.camp) return null;
  const away=awaySet(town);
  const offers = [...new Set(warnings.map((w) => w.hero))].flatMap((id) => {
    const h = town.roster.find((x) => x.id === id);
    if (!h || away.has(id) || !warnings.some(w=>w.hero===id && w.slot==="armor")) return [];
    const item = shopUpgrade(ix, town, id, "armor");
    return item ? [{ h, item }] : [];
  });
  if (!offers.length)
    return <button className="link" onClick={()=>showFold("market","market-heading")}>Compare gear at Market</button>;
  return <div className="small">
    {offers.map(({ h, item }) => {
      const price = buyPrice(ix.item(item),town);
      const short = price - town.gold;
      return <div key={h.id + item}>
        {h.name} · {ix.item(item).name} · {price} gold{" "}
        <button className="btn small" type="button" disabled={short > 0}
          title={short > 0 ? "Short of " + short + " gold." : undefined}
          onClick={() => act((t) => buyAndEquip(ix, t, h.id, item))}>
          Buy and equip
        </button>
        {short > 0 && <span className="muted"> short {short}</span>}
      </div>;
    })}
  </div>;
}

const draftSteps=["Crew","Orders","Equipment","Readiness","Depart","Overland","Saved"] as const;
type DraftStep=typeof draftSteps[number];

function oneTrip(t:TownState){
  const o=t.orders;
  return o.bearer?"Challenge "+(bearerTrails(ix,t,o.targetFloor).find(row=>row.id===o.bearer)?.name??"the shard-bearer"):o.stone||o.seal?"Seal the stairs":"";
}
async function saveNew(town:TownState,act:Act){
  const order=oneTrip(town);
  if(order&&!await askConfirm({message:order+" applies to this trip only. Saved crews leave without this order. Select it again under Orders before sending.",ok:"Save without order"}))return;
  act(t=>t===town?addParty(ix,t):t);
}

async function reviewUpdate(town:TownState,slot:number,act:Act){
  const p=town.parties[slot]!;
  const sameCrew=sameIds(p.heroes,town.party);
  const drift=fileDrift(ix,town,p);
  if(await askConfirm({
    message:sameCrew ? "Update "+p.name+"’s "+drift.join(", ")+"?" : "Replace "+p.name+" with this crew and its orders?",
    detail:crewComparison(town,p,saveParty(ix,town,slot).parties[slot]!),
    notes:[...(sameCrew ? [] : ["To keep both crews, cancel and choose Add party."]),
      ...(oneTrip(town)?[oneTrip(town)+" applies once and will not be saved. Select it again under Orders before sending."]:[])],
    ok:(sameCrew ? "Update " : "Replace ")+p.name, danger:true
  }))act(t=>t===town?saveParty(ix,t,slot):t);
}

export function PartyPanel({
  openGear,
  editing,
  town,
  act,
  onLaunch,
}: {
  town: TownState;
  act: Act;
  openGear:(id:string)=>void;
  editing?:TownState["parties"][number];
  /** Send the party, after `prep` (e.g. picking a party on file) if given. */
  onLaunch: (prep?: (t: TownState) => TownState, fromSlot?: number) => void;
}) {
  const party = town.party.map((id) => town.roster.find((h) => h.id === id)!).filter(Boolean);
  const showHeroCard=useContext(SheetAccess)?.open;
  const [step,setStep]=useState<DraftStep>("Crew");
  const exact=filedCrew(town);
  const selected=exact??editing;
  const slot=selected?town.parties.indexOf(selected):-1;
  const changed=selected&&(!exact||fileDrift(ix,town,selected).length>0);
  const [all,setAll]=useState(false);
  useEffect(()=>onShowTarget(id=>{
    if(id==="party-heading")setStep("Crew");
    if(id==="party-kit")setStep("Equipment");
    if(id==="party-orders"||id==="scouting-heading")setStep("Orders");
    if(id==="parties-on-file-heading"||id.startsWith("filed-"))setStep("Saved");
    if(["party-check","personal-goals","crew-requests"].includes(id)||id.startsWith("investigate-floor-"))setStep("Readiness");
    if(id==="personal-goals"||id==="crew-requests")setAll(true);
  }),[]);
  const relevant=(id:string)=>all||town.party.includes(id);
  const warnings = launchWarnings(ix, town);
  const prep = party.length ? preparation(ix, town, party) : undefined;
  const retreatId =
    RETREATS.find((r) => JSON.stringify(r.rule) === JSON.stringify(town.orders.retreat))?.id ??
    "hp-30";
  const row = (r: Row) => party.filter((h) => h.row === r);
  const target = rescueTarget(town);
  const cmd = nextCommand(ix, town);
  const scouting = isScouting(town.orders);
  const sneaking = isSneaking(town.orders);
  const lairChoices = knownLairs(ix, town).filter((l) => !sneaking || !lairSlain(town, l.id));
  const openLairs = knownLairs(ix, town).filter((l) => !lairSlain(town, l.id));
  const lairDef = town.orders.lair && !target ? ix.lair(town.orders.lair) : undefined;
  const lairName = lairDef?.name.replace(/^The /, "the ");
  // Sealing the stairs below the target floor (M7.16): an ordinary delve only.
  const floor = town.orders.targetFloor;
  const peaceful=town.dungeon.hearts.emberstone?.way?.id==="mended";
  const threat = peaceful?undefined:majorThreat(ix,town);
  const job=fieldJob(town.orders);
  const special=town.orders.core || town.orders.bearer || town.orders.seal || town.orders.stone || town.orders.clearPercent;
  const skill=job==="cache"?"scouting":job==="artefact"?"lore":undefined;
  const expert=skill && party.map(h=>({name:h.name,value:heroSheet(ix,h).skills[skill]??0}))
    .sort((a,b)=>b.value-a.value)[0];
  const ride=journeyPlan(ix,town);
  const cage=cageStatus(town);
  const returnRisk=endurance(ix,town);
  const timing=returnWindow(ix,town);
  const forecast=<p>{timing.text} <strong>Search from day {timing.due+1} if overdue.</strong>
    {timing.late>timing.due&&" A longer route can still be on schedule when a search opens."}</p>;
  const gearWarnings = gearCheck(ix,floor,party);
  const canSeal = !scouting && !sneaking && !target && floor < town.dungeon.floors.length;
  const sealHere = sealsNow(ix, town).find((x) => x.floor === floor);
  // Seal Stones (M8.17): shut for good already, or stones in the store for this floor.
  const shut = town.dungeon.stones[floor];
  const stones = Object.keys(town.materials).filter(
    (id) => (town.materials[id] ?? 0) > 0 && stoneOf(ix, id)?.set.floor === floor,
  );
  if (town.orders.stone && !stones.includes(town.orders.stone)) stones.push(town.orders.stone);
  // A heart (M8.22): on its floor, an ordinary delve only, once the guild knows of it.
  const heart = heartOn(ix, floor);
  const coreHere =
    !scouting &&
    !sneaking &&
    !target &&
    !!heart &&
    !heartState(town.dungeon, heart.id).shut &&
    !!town.story[heart.revealedBy];
  const coreWhy = heart ? cantReachCore(ix, town, heart) : undefined;
  const lairBeast = lairDef ? ix.monster(lairDef.monster) : undefined;
  const quiet = partyStealth(ix, party);
  const bestScout = party
    .map((h) => ({ name: h.name, value: heroSheet(ix, h).skills.scouting ?? 0 }))
    .sort((a, b) => b.value - a.value)[0];
  const challenges=town.orders.lair || town.orders.stone || town.orders.core || town.orders.seal ? [] : bearerTrails(ix,town,floor).filter(row=>row.tracks>=3);
  const levels = party.reduce((n, h) => n + h.level, 0);
  const leads = floorClues(ix, town, floor, levels);
  const sr = ix.lib.scouting;
  const slipChance = Math.min(
    sr.slipMax,
    Math.max(0, ((bestScout?.value ?? 0) + sr.slipBase) / 100),
  );

  // The party's outline (M9.07): its alignment's colour, purple when divided.
  const protest=objection(ix,town);
  const refusing=party.filter(h=>refuses(town,h.id));
  const align = party.length ? partyAlignment(ix, party) : undefined;
  const outline = partyOutline(party);
  const lessons=party.flatMap(h=>{
    const {coach}=expeditionRate(town,h,floor,party);
    return coach?[coach.teacher.name+" → "+h.name+" (+"+coach.points+" points)"]:[];
  });
  const daysOff = Math.max(0,...party.map(h=>restDays(ix,h,town)));
  const visited = !!town.sightings[floor] || town.trips.some(t=>!t.account && t.result.deepestFloor===floor) ||
    Object.values(town.records).some(r=>r.deepest===floor);
  const unscouted = !visited && !town.intel?.[floor] && floor > 1 && !scouting;
  // The alignment line above already says what's wrong with the mix.
  const alignText = align ? describeParty(ix, party) : "";
  const promotions = party.filter(h=>h.levelUps.length);
  const otherWarnings = warnings.filter(w =>
    !alignText.includes(w) && !w.endsWith(" has a level-up to spend.") &&
    !(gearWarnings.length && w.startsWith("Gear check:")));

  return (
    <Fold
      id="party"
      defaultOpen
      level={3}
      className={`party-box${outline ? " party-outlined" : ""}`}
      style={outline ? { borderColor: outline } : undefined}
      actions={step!=="Overland"&&step!=="Depart"&&<SendButton town={town} onLaunch={onLaunch} />}
      title={
        <>
          <span>Expedition draft · {party.length} {party.length === 1 ? "hero" : "heroes"}</span>
          <Mix heroes={party}/>
        </>
      }
    >
      <div className="draft-summary">
        <strong>{town.restoreCrew?"Temporary crew":selected?.name??"Unsaved crew"}</strong>
        <span>{step==="Overland"?"Overland assignment":departureSummary(town.orders)}</span>
      </div>
      {oneTrip(town)&&<p className="warn">{oneTrip(town)} · One trip only. Saving the crew omits this order.</p>}
      {step!=="Readiness"&&(refusing.length>0||protest&&!protest.agreed)&&<div className="warn">
        {refusing.length?refusing.map(h=>h.name).join(", ")+" · refusing this depth":protest?.h.name+" · "+protest?.quote}{" "}
        <button className="btn" onClick={()=>setStep("Readiness")}>Review terms in Readiness</button>
      </div>}
      <nav className="draft-nav" aria-label="Expedition preparation">
        {draftSteps.map(label=><button key={label} type="button" aria-pressed={step===label}
          onClick={()=>setStep(label)}>{label}</button>)}
      </nav>
      {step==="Overland"&&<Overland town={town} act={act}/>}
      {step!=="Overland"&&target ? (
        <p className="mission">
          {town.orders.mission === "rescue" ? "Rescue party" : "Recovery party"}: down to floor{" "}
          {town.orders.targetFloor} to {missionGoal(town)}.{" "}
          <button type="button" className="link" onClick={() => act((t) => cancelRescue(ix, t))}>
            Make it an ordinary trip
          </button>
        </p>
      ) : null}
      <div className="draft-save">
        {changed && selected && !town.restoreCrew && !filedAway(town,slot) &&
          <button className="btn" onClick={()=>reviewUpdate(town,slot,act)}>Update {selected.name}</button>}
        {!!party.length && !exact && <button className="link" onClick={()=>saveNew(town,act)}>Save as {freePartyName(town)}</button>}
      </div>
      {["Crew","Equipment","Readiness"].includes(step) && <TerrainReview town={town} party={party} />}
      <div hidden={step!=="Crew"}>
      <details className="draft-tools">
        <summary>Formation &amp; substitutions</summary>
        <p>Row changes follow the hero. The saved lineup stays the same until you update it.</p>
        {town.roster.filter(h=>!h.untrained&&!awaySet(town).has(h.id)).map(h=>{
          const picked=(h.porter?town.porters:town.party).includes(h.id);
          return <div key={h.id} className="crew-actions">
            <button className="btn" aria-pressed={picked} onClick={()=>act(t=>toggleParty(ix,t,h.id))}>
              {picked?"Remove":"Add"} {h.name} · {h.porter?"Porter":ix.cls(h.classId).name} <Badge hero={h}/>
            </button>
            {picked&&!h.porter&&<button className="btn" onClick={()=>act(t=>setRow(ix,t,h.id,h.row==="front"?"back":"front"))}>
              {h.row==="front"?"Move to back":"Move to front"}</button>}
          </div>;
        })}
        <button className="link" onClick={()=>showFold("parties-on-file","parties-on-file-heading")}>Review saved orders &amp; updates</button>
      </details>
      {/* M9.06: each row a band, its heroes side by side as small tiles. */}
      <div className="formation formation-bands">
        {(["front", "back"] as const).map((r) => (
          <div key={r} className="formation-row">
            <h3>{r === "front" ? "Front" : "Back"}</h3>
            {row(r).length ? (
              <div className="formation-heroes">
                {row(r).map((h) => (
                  // M9.21 (#123): a tile opens that hero's character sheet.
                  <div
                    key={h.id}
                    className="formation-hero hero-tile tile-link"
                    role="button"
                    tabIndex={0}
                    title={`Show ${h.name}'s character sheet`}
                    onClick={() => showHeroCard?.(h.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        showHeroCard?.(h.id);
                      }
                    }}
                  >
                    <span
                      className="tile-face"
                      title={`${h.name}: ${ix.alignment(h.alignment).name}`}
                    >
                      <Portrait hero={h} size={40} />
                    </span>
                    <div className="tile-top">
                      <div className="tile-labels">
                        <Badge hero={h}/>
                        {cmd.leader?.id === h.id ? <span className="lead-badge">Leader</span> : null}
                      </div>
                      <div className="fh-head">
                        <strong>{h.name}</strong>
                        <span className="muted small">{heroTitle(ix, h, true)}</span>
                      </div>
                      <SlimBars hero={h} />
                    </div>
                    <div className="tile-kit">
                      <KitStrip
                        hero={h}
                        slots={heroSheet(ix, h).derived.carrySlots}
                        size={16}
                        loot={false}
                      />
                      {cmd.leader?.id === h.id ? (
                        <strong
                          className={`small fh-cost cmd-${cmd.used < cmd.command ? "under" : cmd.used === cmd.command ? "full" : "over"}`}
                          title="Leader: command used by the party / this leader's command"
                        >
                          ({fmtCommand(cmd.used)}/{cmd.command})
                        </strong>
                      ) : cmd.leader ? (
                        <span
                          className="muted small fh-cost"
                          title="Command this hero costs the leader (by alignment step)"
                        >
                          {fmtCommand(cmd.costs[h.id] ?? 1)} cmd
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted small quiet">Nobody.</p>
            )}
          </div>
        ))}
      </div>
      {party.length ? <LeaderLine town={town} act={act} /> : null}
      {(party.length>1 || town.orders.signal || town.orders.formation) && <CrewTactics town={town} act={act} party={party}/>}
      {tiesAmong(ix, party).length ? (
        <p className="small muted party-ties">
          Ties:{" "}
          {tiesAmong(ix, party).map((t, i) => (
            <span key={`${t.a.id}-${t.b.id}`} title={`${t.tie.name}: ${tieText(t)}`}>
              {i ? ", " : ""}
              {t.a.name} &amp; {t.b.name}
            </span>
          ))}
        </p>
      ) : null}
      {party.length ? null : (
        <p className="muted small">
          Pick heroes under Formation & substitutions or open the Roster. There's no limit: the leader's command says how many go
          well together.
        </p>
      )}

      <p
        className="small muted party-porters"
        title="Porters carry loot, don't fight, and run for home if the party falls. Add them under Formation & substitutions."
      >
        Porters {town.porters.length}/{ix.lib.town.porters.slots}
        {town.porters.length
          ? `: ${town.porters.map((id) => town.roster.find((x) => x.id === id)?.name).join(", ")}, +${town.porters.reduce(
              (s, id) => {
                const p = town.roster.find((x) => x.id === id);
                return s + (p ? heroSheet(ix, p).derived.carrySlots : 0);
              },
              0,
            )} loot slots`
          : ""}
      </p>
        <button className="btn" onClick={()=>showFold("roster","roster-heading")}>Open roster</button>
      </div>
      <div hidden={step!=="Orders"}>
      {party.filter(h=>h.revival&&(!h.equipment.weapon||!h.equipment.armor)).map(h=>
        <p key={h.id} className="warn">{h.name} returned from the Temple and still needs {[
          !h.equipment.weapon&&"a weapon",!h.equipment.armor&&"armour"].filter(Boolean).join(" and ")}.{" "}
          <button className="btn" onClick={()=>setStep("Equipment")}>Review kit</button></p>)}
      <div className="controls party-orders" id="party-orders">
        {target ? null : (
          <label title="Scouts slip past fights where their best scout can and bring home what they saw. A sneak party creeps to a lair the scouts found and back, as quiet as its loudest member, to fetch what it can without waking the beast.">
            Mission{" "}
            <select
              className="mission-pick"
              value={sneaking ? "sneak" : scouting ? "scout" : job ?? "delve"}
              onChange={(e) =>
                act((t) => {
                  const { mission: _, lair: __, objective: ___, ...rest } = t.orders;
                  const m = e.target.value;
                  if(jobs.includes(m as Objective)) return setOrders(ix,t,{
                    ...rest, objective:m as Objective, bearer:undefined, clearPercent:undefined,
                    seal:undefined, stone:undefined, core:undefined,
                  });
                  if (m === "scout") return setOrders(ix, t, { ...rest, mission: "scout" });
                  if (m === "sneak") {
                    const l = openLairs[0]!;
                    return setOrders(ix, t, {
                      ...rest,
                      mission: "sneak",
                      lair: l.id,
                      targetFloor: l.floor,
                    });
                  }
                  return setOrders(ix, t, rest);
                })
              }
            >
              <option value="delve">delve</option>
              <option value="scout">scout · survey route</option>
              {jobs.map(id=><option key={id} value={id} disabled={!!special}>{objectives[id].name}</option>)}
              <option value="sneak" disabled={!openLairs.length}>
                sneak{openLairs.length ? "" : " (no lair yet)"}
              </option>
            </select>
          </label>
        )}
      {!!special && !target && <p className="small muted">Clear the hunt, challenge, stairs or heart order to choose a field assignment.</p>}
      {job && <section className="guild-plan small">
        <strong>{objectives[job].name} · +{objectives[job].hours} hours</strong>
        <div>{objectives[job].detail}</div>
        {expert && <div>{expert.name} · {skill} · {Math.min(100,expert.value)}% if still standing</div>}
        <div>Retreat orders come first. {job!=="escort" && "Finds take pack space and have priority over ordinary loot."}</div>
      </section>}
        {target || scouting || !lairChoices.length ? null : (
          <label title="A huge beast's lair the scouts found, off the main tunnels. Ordinary trips never go in.">
            Lair{" "}
            <select
              value={town.orders.lair ?? ""}
              onChange={(e) =>
                act((t) => {
                  const { lair: _, ...rest } = t.orders;
                  const l = lairChoices.find((x) => x.id === e.target.value);
                  return setOrders(ix, t, l ? { ...rest, lair: l.id, targetFloor: l.floor } : rest);
                })
              }
            >
              {sneaking ? null : <option value="">stay out of lairs</option>}
              {lairChoices.map((l) => (
                <option key={l.id} value={l.id}>
                  {sneaking ? "sneak into" : "kill what lives in"} {l.name.replace(/^The /, "the ")}{" "}
                  (floor {l.floor})
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {scouting ? "Scout to" : "Floor"}{" "}
          <select
            value={town.orders.targetFloor}
            onChange={(e) =>
              act((t) => setOrders(ix, t, { ...t.orders, targetFloor: Number(e.target.value) }))
            }
          >
            {town.dungeon.floors.map((_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}: {ix.floor(i + 1).name}
              </option>
            ))}
          </select>
        </label>
        <label className="wide" title="When the party turns back">
          Retreat{" "}
          <select
            value={retreatId}
            onChange={(e) => {
              const rule = RETREATS.find((r) => r.id === e.target.value)!.rule;
              act((t) => setOrders(ix, t, { ...t.orders, retreat: rule }));
            }}
          >
            {RETREATS.map((r) => (
              <option key={r.id} value={r.id}>
                {describeRetreat(r.rule)}
              </option>
            ))}
          </select>
        </label>
        {coreHere ? (
          <label
            title={
              coreWhy ??
              `Walk the floor, follow ${heart.guide} down to the heart, fight what guards it, and shut it off for good.`
            }
          >
            The heart · {heart.stone}{" "}
            <select
              value={town.orders.core ? "shut" : ""}
              onChange={(e) => {
                const on = e.target.value === "shut";
                act((t) => setCore(ix, t, on));
              }}
            >
              <option value="">leave it beating</option>
              <option value="shut" disabled={!!coreWhy && !town.orders.core}>
                shut it off for good{coreWhy ? ": not yet" : ""}
              </option>
            </select>
          </label>
        ) : null}
      </div>
      <section className="extra-orders">
        <h3>Loot, hunting and stairs</h3>
        <div className="controls party-orders">
        <label>
          Loot{" "}
          <select
            value={town.orders.loot}
            onChange={(e) =>
              act((t) => setOrders(ix, t, { ...t.orders, loot: e.target.value as LootRule }))
            }
          >
            <option value="everything">carry everything</option>
            <option value="valuable">leave the junk</option>
          </select>
        </label>
        {peaceful?<p>Peaceful exploration · recover salvage and learn from the ruins. Allow for travel and rest.</p>:scouting || sneaking ? null : (
          <label
            title={`After walking floor ${town.orders.targetFloor}, stay and hunt until this share of its monsters are dead. Each extra room takes about ${ix.lib.time.hunt} hours plus any fight; retreat orders still apply.`}
          >
            Hunt{" "}
            <select
              value={town.orders.bearer ?? town.orders.clearPercent ?? 0}
              onChange={(e) =>
                act((t) =>
                  setOrders(ix, t, {
                    ...t.orders,
                    bearer: challenges.find(row=>row.id===e.target.value)?.id,
                    clearPercent: Number(e.target.value) || undefined,
                  }),
                )
              }
            >
              {challenges.map(challenge=><option key={challenge.id} value={challenge.id}>Challenge {challenge.name} · {challenge.source.stand} levels · one trip</option>)}
              <option value={0}>just walk it</option>
              {[25, 50, 75, 100].map((p) => (
                <option key={p} value={p}>
                  thin it out {p}%
                </option>
              ))}
            </select>
          </label>
        )}
        {!!town.orders.clearPercent && town.dungeon.stones[floor-1] && !town.dungeon.stones[floor-1]!.damaged &&
          !scouting && !sneaking && !target && <p className="small">Gate {floor-1} · finish the hunt with at least three kills on floor {floor} to relieve strain. The gate can still breach while you’re away.</p>}
        {canSeal && !shut ? (
          <label
            className="wide"
            title={`Carry a barricade down and seal the stairs below floor ${floor}: nothing comes up them until the floor below wears it down. Built after the floor is walked, before any hunting. A party that turns back first brings the materials home.`}
          >
            Stairs{" "}
            <select
              value={town.orders.stone ? `stone:${town.orders.stone}` : (town.orders.seal ?? "")}
              onChange={(e) => {
                const v = e.target.value;
                act((t) =>
                  v.startsWith("stone:")
                    ? setStone(ix, t, v.slice("stone:".length))
                    : setSeal(ix, setStone(ix, t, undefined), v || undefined),
                );
              }}
            >
              <option value="">leave them open</option>
              {stones.map((id) => (
                <option
                  key={id}
                  value={`stone:${id}`}
                  title="Set a gateway that can breach under pressure. Be ready for a surge from below."
                >
                  set a gateway: the {ix.item(id).name}
                </option>
              ))}
              {barricadeChoices(ix, town).map(({ barricade: b, why }) => (
                <option
                  key={b.id}
                  value={b.id}
                  disabled={!!why && town.orders.seal !== b.id}
                  title={b.description}
                >
                  seal them: {b.name.toLowerCase()} (
                  {[materialWords(ix, b.materials), b.gold ? `${b.gold} gold` : ""]
                    .filter(Boolean)
                    .join(", ")}
                  ){why ? `: ${why.toLowerCase().replace(/\.$/, "")}` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        </div>
      </section>
      {threat ? (
        <section className="guild-plan small">
          <strong>{threat.title}</strong>
          {threat.notes.map(note=><div key={note}>{note}</div>)}
        </section>
      ) : coreHere && coreWhy ? (
        <p className="small muted">{coreWhy}</p>
      ) : null}
      {canSeal && shut ? (
        <p className="small muted">
          The stairs below floor {floor} are held by the {ix.item(shut.stone).name}, set on day{" "}
          {shut.day}
          {shut.by ? ` by ${shut.by}` : ""}. Its gateway is{" "}
          {shut.damaged
            ? "breached"
            : `set to ${ix.lib.sealing.gateway.settings[shut.setting].name}`}{" "}
          (the Hearthstone panel, on the Pit tab).
        </p>
      ) : null}
      {canSeal && !shut && town.orders.stone ? (
        <p className="mission small">
          Setting the {ix.item(town.orders.stone).name}: after floor {floor} is walked, the party
          sets it on the stairs below. The floor below will send everything it can up the stairs at
          once, and there's no slipping away. Win to control the gateway. Pressure can breach it. Lose or
          run, and the stone stays in the packs.
        </p>
      ) : null}
      {canSeal && !shut && sealHere ? (
        <p className="small muted">
          The stairs below floor {floor} are already sealed ({sealHere.name.toLowerCase()},{" "}
          {sealWord(sealHere.percent)}, {sealHere.percent}% left). A new barricade replaces it if
          it's stronger than what's left.
        </p>
      ) : null}
      {scouting ? (
        <p className="mission small">
          Scout party: down to floor {town.orders.targetFloor}, slipping past fights where{" "}
          {bestScout ? `${bestScout.name} (Scouting ${bestScout.value})` : "the best scout"} can
          (about {Math.round(slipChance * 100)}% of them), and back with what they saw. It won't
          hunt, and it won't bring home much loot.
        </p>
      ) : null}
      {sneaking ? (
        <p className="mission small">
          Sneak party: down to floor {town.orders.targetFloor} and{" "}
          {lairName ? `into ${lairName}` : "back"}, as quiet as its loudest member
          {quiet.hero ? ` (${quiet.hero.name}, Stealth ${quiet.value + quiet.crowd}` : " ("}
          {quiet.crowd ? `, less ${quiet.crowd} for a party of ${party.length}` : ""}). Unheard
          about {Math.round(sneakChance(ix, quiet.value, ["goblin"]) * 100)}% of the time by a
          goblin band
          {lairBeast
            ? `, ${Math.round(sneakChance(ix, quiet.value, [lairBeast.id]) * 100)}% by the ${lairBeast.name}`
            : ""}
          . Heard means a fight. Heavy armour and some weapons are noisy; small parties sneak best.
        </p>
      ) : null}
      {!threat && !sneaking && lairBeast && !target ? (
        <p className="mission small warn">
          This party will go into {lairName} to kill the {lairBeast.name}
          {town.lairs[town.orders.lair!]?.slain ? " (it's already dead)" : ""}.
        </p>
      ) : null}

      <ScoutingReport town={town} party={party} />
      </div>
      <div hidden={step!=="Equipment"}>
        {!party.length && <p>Pick a crew first.</p>}
        <div className="crew-actions">{party.map(h=><button className="btn" key={h.id}
          onClick={()=>openGear(h.id)}>{h.name} · Gear ↗</button>)}</div>
        <PartyKit town={town} act={act} />
        {step==="Equipment"&&<WeaponReview town={town} act={act}/>}
        <GearUpgrades town={town} act={act} warnings={gearWarnings} />
      </div>
      <div hidden={step!=="Readiness"} id="party-check">
        {!party.length && <p>Pick a crew to review readiness.</p>}
      {prep && <div className="guild-plan small">
        <FloorScene depth={floor} caption="Destination"/>
        {!peaceful&&ix.floor(floor).identity&&<p>{ix.floor(floor).identity!.advice}</p>}
        <strong>{prep.front} front / {party.length - prep.front} back</strong>
        {" · "}{prep.supplies} healing {prep.supplies === 1 ? "item" : "items"}
        {!peaceful && !visited && <div>First visit guide · {frontier(floor).size} adventurers · level {floor} · {kitGrades[frontier(floor).quality]} gear · bring healing and a front line</div>}
        <div>After departure · {prep.walls} defence · {prep.guard} on guard</div>
        {prep.issues.length > 0 && <div className="warn">{prep.issues.join(" · ")}</div>}
        {!!lessons.length&&<div>Field coaching · XP rate if both return · {lessons.join(" · ")}</div>}
        {daysOff > 0 && <div>Fatigue and injuries · rest {daysOff}d or{" "}
          <button className="link" onClick={()=>showFold("parties-on-file","parties-on-file-heading")}>Rotate crew</button></div>}
        {ride.lift>0&&ride.cageNote&&<div className="good">{ride.cageNote} · included in the fare</div>}
        {ride.transfer&&<div>Transfer at floor 5 · second cage included</div>}
        {ride.reason&&<div className="warn">No transfer · {ride.reason}</div>}
        {cage&&<div className={ride.blocked?"warn":""}>
          {ride.blocked?ride.blocked+" · walking":floor===1&&!town.orders.rescue?"Walk free by default · cage skips no floors · optional ride "+ride.cost+" gold":ride.mode+" cage · "+ride.cost+" gold return · "+
            Math.min(ride.lift,floor-1)+(Math.min(ride.lift,floor-1)===1?" floor":" floors")+" skipped each way"}
          {!cage.offline && cage.left===1 && <span className="warn"> · Last ride before service</span>}
          {" "}<button className="link" onClick={()=>showFold("buildings",cage.target)}>{cage.action}</button>
        </div>}
        {forecast}<FootholdPreview town={town}/>
        {returnRisk&&<div className="warn">{returnRisk}</div>}
        {unscouted && <div className="warn">No scout report. Consider a scout mission first.</div>}
        {promotions.length > 0 && <div>Level up · {promotions.map(h=>
          <button key={h.id} className="link" style={{marginRight:6}}
            onClick={()=>showFold("roster","level-up-"+h.id)}>{h.name}</button>)}</div>}
        {(gearWarnings.length>0 || otherWarnings.length>0) && <details>
          <summary>Readiness details</summary>
          {gearWarnings.map((g,i)=><p key={i}>{g.text}</p>)}
          {otherWarnings.map(w=><p key={w}>{w}</p>)}
        </details>}
        <button type="button" className="link" onClick={() => showFold("scouting", "scouting-heading")}>Check floor {floor}</button>
        {" · "}<button type="button" className="link" onClick={() => showFold("posts", "post-barricade")}>Review posts</button>
      </div>}
      <div id="personal-goals">
        <label className="small"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> Show goals and promises for the whole guild</label>
        {town.investigations?.filter(q=>relevant(q.owner)&&q.accepted!==undefined&&q.found===undefined&&!q.outcome).map(q=>
          <p key={q.floor} id={"investigate-floor-"+q.floor}>{q.name} · Investigate a room on floor {q.floor} and return. {fieldPlan(town,q)}</p>)}
        {protest&&<section className="small">
          <strong>{protest.h.name} · {protest.hard?"Refusing orders":"Danger pay"}</strong>
          <p>{protest.quote} {protest.support}</p>
          {protest.ally&&<button className="btn small" onClick={()=>act(t=>toggleParty(ix,t,protest.ally!.id))}>Take {protest.ally.name} along</button>}
          {!protest.hard&&(protest.agreed?<span>Agreed · {protest.price} gold on departure today</span>:
            <button className="btn small" disabled={town.gold<protest.price} onClick={()=>act(t=>bargain(ix,t))}>Agree to {protest.price} gold on departure</button>)}
        </section>}
        {!protest?.hard&&town.roster.filter(h=>relevant(h.id)&&refuses(town,h.id)).map(h=><p key={h.id} className="bad">
          {h.name} · {grievance(town,h.id) ? <>Bring {grievance(town,h.id)?.person.name} home from floor 1 before we talk about money.</> : <>{voice(h,"Please don’t ask that of me.","Floor 2 is my limit.","Pay first. Then we talk.")} Trust {opinion(town,h.id).score}. Choose floor 1–2 or{" "}
          <button className="btn small" disabled={town.gold<advancePrice(town,h.id)} onClick={()=>act(t=>negotiate(t,h.id))}>Pay {advancePrice(town,h.id)} gold for this trip</button></>}<br/>{opinion(town,h.id).history.find(e=>e.amount<0)?.reason}
        </p>)}
        {floor>=3&&!town.orders.mission&&party.filter(h=>opinion(town,h.id).score>=3).map(h=>
          <div key={h.id} className="good">{h.name} trusts you · +2 morale on departure</div>)}
        {town.stories?.tributes?.filter(v=>v.who&&relevant(v.who)).map(v=>{
          const h=town.roster.find(x=>x.id===v.who);
          if(v.ending||!h)return null;
          const away=awaySet(town).has(h.id);
          return <section className="small" key={v.id}>
            <strong>{h.name} · Remembering {v.name}</strong> {goalText(town,v)}{" "}
            {away?"Away":!v.path?<TributeChoices town={town} v={v} act={act}/>:!town.party.includes(h.id)?"Add "+h.name+" to party":"Normal delve required"}
          </section>;
        })}
        {town.stories?.threads.filter(q=>relevant(q.heir??q.who)).map(q=>{
          const h=town.roster.find(x=>x.id===(q.heir??q.who)),a=tales[q.key];
          if(!h||q.stage==="left")return null;
          if(q.stage==="done"){
            const [name]=heirlooms[q.key];
            return <div key={q.who} className="small">{q.heir&&<div className="good">Inherited from {q.name}</div>}
              <details><summary>✓ {h.name} · {a.title}</summary>{a.find} {q.ending} {q.reply?.text} {q.finale}</details>
              {q.chapter&&!q.finale&&<section>
                <strong>{h.name} · {name}</strong> {chapterText(q)}{" "}
                <StoryChoices town={town} hero={h} thread={q} act={act}/>
              </section>}
            </div>;
          }
          const away=awaySet(town).has(h.id);
          return <div key={q.who} className="small">{q.heir&&<div className="good">Inherited from {q.name}</div>}
            <strong>{h.name} · {a.title}</strong> {q.stage==="found"&&chosen(town,q)?.discovery}{" "}{words(h,q)}{" "}
            {q.stage==="offer"&&<details><summary>Follow lead · floor {a.floor} · choose an approach</summary>
                <StoryChoices town={town} hero={h} thread={q} act={act}/>
            </details>}
            {q.stage==="search"&&chosen(town,q)?.action}
            {q.stage==="search"&&<span className="muted">{away?"Away":!town.party.includes(h.id)?"Add to party":(town.orders.mission||town.orders.rescue||town.orders.lair||town.orders.core||town.orders.seal||town.orders.stone)?"Check orders":a.floor>town.dungeon.floors.length?"Reach floor "+a.floor:floor<a.floor?
              <button className="link" onClick={()=>act(t=>setOrders(ix,t,{...t.orders,targetFloor:a.floor}))}>Set floor {a.floor}</button>:"Ready to search"}</span>}
            {q.stage==="found"&&<StoryChoices town={town} hero={h} thread={q} act={act}/>}
          </div>;
        })}
        {town.stories?.need&&relevant(town.stories.need.who)&&<div className="small">{town.roster.find(h=>h.id===town.stories!.need!.who)?.name} wants {needWords(town.stories.need)}{underConstruction(town,town.stories.need.kind)?" (under construction)":""} · +3 morale, +1 trust</div>}
      </div>
      <div id="crew-requests"><CrewRequests town={town} act={act} all={all}/></div>
      {party.length > 0 && <OutlookPreview town={town} party={party} leader={town.leader} />}
      {prep && leads.length > 0 && !scouting && !sneaking && !target && (
        <details className="small">
          <summary>Shard leads on floor {floor} · {leads.length}</summary>
          Selected crew · {levels} combined levels · best Scouting {bestScout?.value ?? 0}
          {leads.map(s => <p key={s.id}>{s.text}</p>)}
          <button className="link" onClick={() => showFold("hearthstone", "hearthstone-heading")}>
            All shard clues and Renown
          </button>
        </details>
      )}
      </div>
      {step==="Depart"&&<section className="guild-plan">
        <h3>Departure · {ix.floor(floor).name}</h3>
        <p>{party.map(h=>h.name).join(", ")||"Pick a crew first."}</p>
        {prep&&<>
          {forecast}<FootholdPreview town={town}/>
          <p>{prep.walls} defence at home · {prep.supplies} healing supplies</p>
          {prep.issues.map(issue=><p key={issue} className="warn">{issue}</p>)}
        </>}
        <SendButton town={town} onLaunch={onLaunch}/>
      </section>}
      <div hidden={step!=="Saved"}>
      <PartiesOnFile town={town} act={act} onLaunch={onLaunch} />
      </div>
      <button type="button" className="link draft-back" onClick={()=>{
        const nav=document.querySelector<HTMLElement>(".draft-nav");
        nav?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
        nav?.scrollIntoView({block:"start"});
      }}>↑ Back to preparation</button>
    </Fold>
  );
}

/** Send the next party down, or say why it can't go (M9.27: also on the Roster's heading). */
export function SendButton({
  town,
  onLaunch,
}: {
  town: TownState;
  onLaunch: (prep?: (t: TownState) => TownState, fromSlot?: number) => void;
}) {
  const why = cantLaunch(ix, town);
  const hint = useId();
  const heroes=town.roster.filter(h=>town.party.includes(h.id));
  const risk=formationRisk(heroes,town.orders.mission==="rescue");
  const timing=town.orders.mission==="rescue"?rescueTiming(town):undefined;
  const note=[risk,timing?.text,why].filter(Boolean).join(" · ");
  return (
    <span className="launch-control">
      <button
        type="button"
        className="btn btn-main"
        disabled={!!why}
        aria-describedby={note ? hint : undefined}
        onClick={() => onLaunch()}
      >
        Send them down
      </button>
      {note && <span id={hint} className="small launch-reason">{note}</span>}
      {!why&&
        <button type="button" className="link small" onClick={() => showFold("party", "party-check")}>
          Review readiness
        </button>}
    </span>
  );
}

/** What a search is for, in words, without giving away what the town doesn't know. */
function missionGoal(town: TownState): string {
  const target = rescueTarget(town);
  if (!target) return "";
  if (target.outing || target.site?.outing)
    return `look for ${target.outing?.name ?? "the missing party"}`;
  const site = target.site!;
  if (site.unknown) return `look for ${site.party ?? "the lost party"}`;
  if (site.trapped.length) return `find ${site.trapped.map((x) => x.hero.name).join(" and ")}`;
  return `bring home what's left of ${site.bodies.map((b) => b.hero.name).join(" and ") || "the lost party"}`;
}

/** Same heroes, any order. */
export const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

/**
 * Parties on file (M6; any number since M9.03): keep a few crews and swap a
 * rested one in when another comes home hurt. One row each: name, faces,
 * orders, how they are, and Pick / Send / Save / Remove. "Add party" keeps
 * the current party as a new one.
 */
export function PartiesOnFile({
  town,
  act,
  onLaunch,
}: {
  town: TownState;
  act: Act;
  onLaunch: (prep?: (t: TownState) => TownState, fromSlot?: number) => void;
}) {
  const [suggest,setSuggest] = useState(false);
  const teams = useMemo(()=>suggest ? rotation(ix,town) : undefined,[suggest,town]);
  const { count, clerics, scouts } = coverage(ix,town);
  const slots = town.parties.map((_, i) => i);
  // One-click sends, usable with the list folded away.
  const quick = slots.flatMap((slot) => {
    const p = savedParty(town, slot)!;
    const lineup=partyOnFile(town,slot).heroes;
    if (!lineup.length) return [];
    const risk=formationRisk(lineup,town.orders.mission==="rescue");
    let why: string | undefined;
    try {
      why = cantLaunch(ix, pickParty(ix, town, slot));
    } catch (e) {
      why = (e as Error).message;
    }
    const leave=town.personal?.away.filter(r=>[...p.heroes,...p.porters].includes(r.id))??[];
    const cover=leave.length>0&&partyOnFile(town,slot).heroes.some(h=>readyForRotation(ix,town,h));
    return [
      ...(cover?[<button key={"cover-"+slot} type="button" className="btn small"
        onClick={()=>{act(t=>pickAvailable(ix,t,slot));showFold("party","party-check");}}>
        {p.name} · pick available for one trip</button>]:[]),
      <button
        key={slot}
        type="button"
        className="btn"
        disabled={!!why}
        title={why}
        onClick={() => onLaunch((t) => pickParty(ix, t, slot), slot)}
      >
        Send {p.name}{town.orders.rescue&&(town.orders.mission==="rescue"?" · Rescue":" · Recovery")}{why&&<span className="blocked"> · {why}</span>}
        {risk&&!why&&<span className="warn crew-check">{risk}</span>}
        <Mix heroes={lineup} compact/>
      </button>,
    ];
  });
  // The party being picked is already on file: adding it again would just copy it.
  const onFileAlready = town.parties.some(
    (p) => sameIds(p.heroes, town.party) && sameOrders(p.orders, town.orders),
  );
  return (
    <Fold
      id="parties-on-file"
      level={3}
      className="parties-on-file"
      title="Parties on file"
      summary={town.parties.length ? `${town.parties.length} kept` : "none kept yet"}
      actions={quick.length ? quick : undefined}
    >
      {town.settlement?.archives?.map((p,i)=><details key={i}><summary>Archived · {p.name}</summary>{[...p.former?.map(f=>f.name+" retired")??[],...p.heroes.map(id=>town.roster.find(h=>h.id===id)?.name??id)].join(", ")}</details>)}
      <div className="guild-plan small">
        <strong>Two parties of up to {crewCapacity(ix,town)}</strong> · {Math.min(crewCapacity(ix,town),Math.floor(count/2))} trained per crew
        <div>Clerics {clerics} · Scouts {scouts} · {count} trained</div>
        <RotationPanel town={town} act={act}/>
        <div>Send the rested crew first. The other can defend while recovering. Check individual rest rates on the character sheet. {clerics<2 ? "Pack extra healing for a crew without a cleric." : "Try one cleric per crew."}</div>
        {count<8 ? <button className="link" onClick={()=>showFold("recruits","recruits-heading")}>
          {count}/8 trained · Check recruits</button> :
          <button className="link" onClick={()=>setSuggest(!suggest)}>{suggest?"Close suggestions":"Suggest two parties"}</button>}
        {suggest && !teams && count>=8 && <p>Wait for eight trained heroes at home.</p>}
        {teams && <>
          {teams.map((team,i)=><div key={i}><p><strong>{team.map(h=>h.name).join(", ")}</strong><br/>
            {team.map(h=>ix.cls(h.classId).name).join(" · ")}<br/>{crewLine(ix,town,team)}</p>
            <CrewRequests town={town} act={act} crew={team.map(h=>h.id)}/>
          </div>)}
          <p>Balanced for formation, command, morale and rest. New files start on floor 1. Check kit before sending.</p>
          {teams.every(team=>town.parties.some(p=>sameIds(p.heroes,team.map(h=>h.id)))) ?
            <strong>Both crews are on file.</strong> :
            <button className="btn small" onClick={()=>{act(t=>fileRotation(ix,t,teams)); setSuggest(false);}}>Save suggested crews</button>}
        </>}
      </div>
      <ul className="party-rows">
        {slots.map((slot) => {
          const p = savedParty(town, slot)!;
          const {heroes,porters,out,why,issues}=filedReadiness(ix,town,slot);
          const locked=filedAway(town,slot);
          const available=heroes.filter(h=>readyForRotation(ix,town,h));
          const partial=available.length>0&&(available.length<heroes.length||porters.some(h=>!readyForRotation(ix,town,h)));
          const roads=town.overland?.active.filter(a=>a.crew.some(id=>p.heroes.includes(id)))??[];
          const absent=town.personal?.away.filter(r=>[...p.heroes,...p.porters].includes(r.id))??[];
          const gap=p.former?.find(f=>!f.replacement);
          const filedCrewTerms = {...town, party:heroes.map(h=>h.id), orders:p.orders};
          const will=gap&&town.records[gap.id]?.will;
          const candidates=successors(town,gap?.id??"").filter(h=>!p.heroes.includes(h.id))
            .sort((a,b)=>Number(b.classId===gap?.classId)-Number(a.classId===gap?.classId));
          const sameCrew =
            heroes.length > 0 &&
            sameIds(
              town.party,
              heroes.map((h) => h.id),
            );
          // Same heroes but other orders, porters or leader (M9.21, #120):
          // launching now would not follow the card.
          const drift = sameCrew ? fileDrift(ix, town, p) : [];
          const drifted = drift.length > 0;
          const current = sameCrew && !drifted;
          const status = why ? (
            <span className="warn">{why}</span>
          ) : issues.length ? (
            <span className="warn" title={issues.join(" · ")}>
              {issues[0]}{issues.length>1 ? " · +" + (issues.length-1) + " more" : ""} · Pick to review
            </span>
          ) : heroes.length ? (
            <span className="good">{gap?"Vacancy · review before sending":town.orders.rescue?"Review search orders":"Ready for floor "+p.orders.targetFloor+"."}</span>
          ) : (
            <span className="muted">Nobody from it is left in the guild.</span>
          );
          return (
            <li
              key={slot}
              id={"filed-"+slot}
              className={`party-row${current ? " in-party" : ""}${heroes.length ? " party-outlined" : ""}`}
              style={heroes.length ? { borderColor: partyOutline(heroes) } : undefined}
            >
              {lossesOnFile(town,slot).map(m=><details key={m.heroId} className="small">
                <summary className="warn">{m.name} {m.fate} · replace {ix.cls(m.classId).name}</summary>
                {locked ? "Wait for the party to return." : <>
                <p>Leave the place open for a return, or replace them on file. ★ favours the same class and alignment.</p>
                {replacements(ix,town,slot,m.classId).map((x,i)=><button key={x.id} className="btn small" onClick={async()=>{
                  const gear=town.bodies.find(b=>b.hero.id===m.heroId)?.gear;
                  const items=Object.entries(gear??{}).flatMap(([k,id])=>id&&town.stash.includes(id)&&!blockedByWill(town,ix.item(id),x.id)&&ix.item(id).slot===k&&!x.equipment[k as keyof typeof x.equipment]?[ix.item(id).name]:[]);
                  let inherit=false;
                  if(await askConfirm({message:"Replace "+m.name+" with "+x.name+" on "+p.name+"? A return won’t undo this.",
                    check:items.length?{label:"Inherit from stores · "+items.join(", "),onChange:v=>{inherit=v;}}:undefined,ok:"Replace"}))
                    act(t=>fillLoss(ix,t,slot,m.heroId!,x.id,inherit));
                }}>{i===0?"★ ":""}{x.name} · {ix.cls(x.classId).name} · {x.alignment} · {coverTerms(filedCrewTerms,x)}{town.parties.some(a=>a.heroes.includes(x.id))?" · on file":""}</button>)}
                <button className="link" onClick={()=>showFold("recruits","recruits-heading")}>Check recruits</button></>}
              </details>)}
              {p.former?.map(f=><div key={f.id} className="small">{f.name} retired day {f.day} · {f.replacement?"succeeded by "+f.replacement:"vacant "+ix.cls(f.classId).name+" place"}</div>)}
              {gap&&!locked&&<div className="small"><div>Rebuild {p.name} · {p.heroes.length} remaining</div>
                {candidates.map((x,i)=><button className="btn small" key={x.id} onClick={()=>act(t=>succession(t,slot,x.id))}>Add {x.name} · {ix.cls(x.classId).name}{!i?" ★":""}{will?.primary.id===x.id?" · Named heir":will?.alternate?.id===x.id?" · Alternate":""} · {coverTerms(filedCrewTerms,x)}</button>)}
                {!candidates.length&&<button onClick={()=>showFold("recruits","recruits-heading")}>Check recruits</button>}
                <button className="link" onClick={async()=>{if(await askConfirm({message:"Archive "+p.name+" and remove its quick send button? The crew history stays on file.",ok:"Archive"}))act(t=>succession(t,slot));}}>Archive {p.name}</button></div>}
              <CrewRequests town={town} act={act} crew={p.heroes}/>
              <div className="party-row-head">
                <input
                  disabled={locked}
                  key={p.name}
                  className="party-name"
                  aria-label={`Name of party ${slot + 1}`}
                  defaultValue={p.name}
                  maxLength={24}
                  onBlur={(e) => {
                    if (e.target.value.trim() !== p.name)
                      act((t) => renameParty(ix, t, slot, e.target.value));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  }}
                />
                {current ? <span className="muted small">picked</span> : null}
                {!locked && drifted ? (
                  <span className="muted small">picked, other {drift.join(", ")}</span>
                ) : null}
                <span className="row-buttons">
                  <button
                    type="button"
                    className="btn small"
                    disabled={locked || !heroes.length || current}
                    onClick={() => act((t) => pickParty(ix, t, slot))}
                  >
                    Pick
                  </button>
                  {out ? <span className="filed-away small">Away</span> : (
                    <button
                      type="button"
                      className="btn btn-main small"
                      disabled={locked || !!why || !heroes.length}
                      title={why}
                      onClick={() => onLaunch((t) => pickParty(ix, t, slot), slot)}
                    >
                      Send
                    </button>
                  )}
                </span>
              </div>
              {!out&&<div className="warn">{formationRisk(heroes,town.orders.mission==="rescue")}</div>}
              <Mix heroes={heroes}/>
              <div className="party-row-faces">
                {heroes.map((h) => (
                  <span key={h.id} className="filed-hero" title={heroTitle(ix,h,true)}>
                    <Portrait hero={h} size={30} />{h.name}<Badge hero={h} mini/>
                  </span>
                ))}
                {porters.map((h) => (
                  <span key={h.id} className="porter-face" title={`${h.name}, porter`}>
                    <Portrait hero={h} size={24} />
                  </span>
                ))}
                <span className="small muted party-row-orders">
                  {orderSummary(p.orders)}
                </span>
              </div>
              {!out && heroes.length>0 && <div className="small">{crewLine(ix,town,heroes,"filed",p.leader)}</div>}
              <div className="party-row-foot small" title={`${describeRetreat(p.orders.retreat)}`}>
                {partial&&<div className="small">
                  <button className="btn small" onClick={()=>{act(t=>pickAvailable(ix,t,slot));showFold("party","party-check");}}>Pick available · {available.length}/{heroes.length}</button>{" "}
                  Add substitutes or send this crew. {p.name} stays on file.
                  {absent.length>0&&<div>One-trip replacements{" "}
                    {town.roster.filter(h=>!p.heroes.includes(h.id)&&!h.porter&&!h.untrained&&readyForRotation(ix,town,h)).map(h=>
                      <button key={h.id} className="btn small" onClick={()=>{
                        act(t=>toggleParty(ix,pickAvailable(ix,t,slot),h.id));showFold("party","party-check");
                      }}>Use {h.name} · {ix.cls(h.classId).name} · {coverTerms({...town,party:available.map(m=>m.id),orders:town.orders.rescue?town.orders:p.orders},h)}</button>)}
                  </div>}
                </div>}
                {locked ? <span className="warn">{[...roads.map(a=>"Overland to "+a.place+" until day "+a.back),...(out?["Away below with "+out.name]:[]),...absent.map(r=>town.roster.find(h=>h.id===r.id)?.name+" on leave until day "+r.back)].join(" · ")} · saved lineup protected</span> : drifted ? (
                  <span className="warn">
                    These heroes are picked with other {drift.join(", ")}. Pick restores the saved version. Update changes it.
                  </span>
                ) : (
                  status
                )}
                <span className="row-links">
                  {locked ? null : current ? (
                    <span
                      className="muted small"
                      title="The party being picked matches this one. Sealing the stairs is a one-off and is never kept on file."
                    >
                      saved
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="link small"
                      disabled={!town.party.length}
                      title="Keep the party being picked, its porters, leader and orders, here instead. Sealing the stairs is a one-off and isn't kept on file."
                      onClick={()=>reviewUpdate(town,slot,act)}
                    >
                      {sameCrew ? "Update "+p.name : "Replace "+p.name+" with current"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="link danger small"
                    disabled={locked}
                    onClick={async () => {
                      if (
                        await askConfirm({
                          message: `Take ${p.name} off file? Its heroes stay in the guild.`,
                          ok: "Remove",
                          danger: true,
                        })
                      )
                        act((t) => removeParty(ix, t, slot));
                    }}
                  >
                    remove
                  </button>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="small party-add">
        <button
          type="button"
          className="btn"
          disabled={!town.party.length || onFileAlready}
          title={
            !town.party.length
              ? "Pick some heroes first"
              : onFileAlready
                ? "This party is already on file"
                : "Keep the party being picked, its porters and orders, as a new party on file"
          }
          onClick={()=>saveNew(town,act)}
        >
          + Add party
        </button>{" "}
        <span className="muted">
          {town.parties.length
            ? "Keep a few crews, so a rested one can go while another heals."
            : "Pick heroes and orders, then keep them here to send again with one click."}
        </span>
      </p>
    </Fold>
  );
}

/**
 * Who leads the party, and how far their command stretches (M7.05, DESIGN.md
 * §17.5). Over command, the party is unruly.
 */
function LeaderLine({ town, act }: { town: TownState; act: Act }) {
  const cmd = nextCommand(ix, town);
  const party = town.party.map((id) => town.roster.find((h) => h.id === id)!).filter(Boolean);
  if (!cmd.leader) return null;
  const training = cmd.used > cmd.command ? commandCourse(ix,town,cmd.leader.id) : undefined;
  const traits = traitsOf(ix, cmd.leader).filter(t => !t.unruly);
  const captain = cmd.leader;
  const backup = successor(ix, party, captain.id, town.deputy);
  return (<>
    <div className={`command small${cmd.over > 0 ? " warn" : ""}`}>
      <label title="Leadership, trips led, courses, perks and traits set command. Cunning monsters go for the leader first.">
        Led by{" "}
        <select
          value={cmd.leader.id}
          onChange={(e) => act((t) => setLeader(ix, t, e.target.value))}
        >
          {party.map(h => {
            const option = nextCommand(ix,{...town,leader:h.id});
            const issue = commandIssue(option);
            return <option key={h.id} value={h.id}>
              {h.name} (Leadership {option.leadership}, command {option.used}/{option.command}){issue && " · "+issue}
            </option>;
          })}
        </select>
      </label>{" "}
      <span
        className="command-meter"
        title="Each hero costs command by alignment step from the leader: same 1, one step 1.5, two steps 2. Porters are free."
      >
        Command used{" "}
        <strong>
          {fmtCommand(cmd.used)} / {cmd.command}
        </strong>
      </span>
      {traits.length ? (
        <span className="muted"> · {traits.map((t) => t.name).join(", ")}</span>
      ) : null}
      {cmd.over > 0 ? (
        <span>
          {" "}
          ·{" "}
          {commandIssue(cmd)}{party.length > 1 && ". Followers may ignore orders or desert before a bad fight."}
        </span>
      ) : (
        <span className="muted"> · within command.</span>
      )}
      {!!doubtLeft(captain) && <div>{rebuildAdvice}</div>}
      {training?.course && !training.blocked && <div>
        {cmd.leader.name} → Growth → {training.course.name} · {training.course.price} gold.
        {" "}After training {cmd.used}/{cmd.command+1} command.
        {cmd.over>1 && " Crew still unruly."}
      </div>}
    </div>
    {backup && <div className="deputy small">
      <label>Deputy{" "}
        <select value={town.deputy === backup.leader?.id ? town.deputy : ""}
          onChange={e => {
            const id = e.target.value;
            act(t => setDeputy(ix,t,id || undefined));
          }}>
          <option value="">Automatic</option>
          {party.filter(h => h.id !== captain.id && !h.porter).map(h =>
            <option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
      </label>
      <div className={backup.over ? "warn" : "muted"}>If {captain.name} falls · {successionLine(backup)}</div>
      <details><summary>How succession works</summary>
        The deputy takes charge after the fight or hazard and keeps command until home.
        If nobody is named or the deputy is down, the crew chooses the best fit among those still standing.
        Command depends on who survives. A steady handover halves the chance of turning back in panic.
      </details>
    </div>}
  </>
  );
}
