import {pendingRepairs} from "./map/activity";
import {ageing} from "../../sim/town/ageing";
import {nextMorning,reviewRequests} from "./administration";
import {AdvanceTime} from "./AdvanceTime";
import {conditions} from "../../sim/town/weather";
import {dateLabel} from "../../sim/town/year";
import {opinion} from "../../sim/town/loyalty";
import {LegacyNotice} from "./AfterStone";
import {Foothold} from "./Foothold";
import { branches } from "../../sim/town/specialisations";
import {captive} from "../../sim/town/breach";
import {warning} from "../../sim/town/safety";
import {Morning} from "./Morning";
import { CrewDesk } from "./CrewDesk";
import { filedCrew, pickParty } from "../../sim/town/parties";
import { GuildBook } from "../tutorial/GuildBook";
import { Inbox, openInbox, type Shelf } from "../tutorial/Inbox";
import { deadlineRisk, inboxSummary, mailbox, personalLetter, preserveMail } from "../tutorial/mail";
import { gateWatch } from "./overviewStatus";
import {Safety} from "./Safety";
import {confirmDeparture} from "./departure";
import {Watch} from "./Council";
import { GuildDesk } from "./GuildDesk";
import { Briefing } from "./Briefing";
import { BorrowedHair, PortraitYears, SheetAccess } from "../art/Portrait";
/**
 * The town game: load or start a save, then lay out the town's panels.
 */
import { insolvency } from "../../sim/town/career";
import { GuildRecord, LastCall } from "./GuildRecord";
import { askConfirm } from "../Confirm";
import { useEffect, useRef, useState } from "react";
import { materials } from "../../content";
import { campaignNames as heroNames } from "../../content/names";
import {openCampaign,type Opening} from "../../sim/town/openings";
import { ItemIcon } from "../art/Icon";
import {
  awaySet,
  defence,
  rosterSize,
  TownError,
  renownRank,
  retainerBill,
  foodGrown,
  housing,
  type TownState,
  type TripReport,
} from "../../sim/town";
import type { RaidReport } from "../../sim/raid";
import { ix } from "../game";
import { SaveRecovery } from "./SaveRecovery";
import { missingPrimary, skipped, type Replacement } from "../campaignDB";
import { describeRaid, PitPanel, PressureMap } from "../Pit";
import {
  activeSlot,
  adoptLegacySave,
  downloadRaw,
  downloadSave,
  inspectSlot,
  type SlotState,
  setActiveSlot,
  SLOTS,
  saveSlot, storageMessage,
} from "../saves";
import { Results, TripPlayer } from "../Watch";
import { RestockPanel } from "../Restock";
import { FallenDecisions, FallenPanel, LostPanel, TalkPanel } from "../Lost";
import { Accounts } from "../Accounts";
import { tripKey, type Act } from "./shared";
import { TripTown } from "./Trip";
import { DebriefPanel, useReportDraft } from "./Debrief";
import { AwayPanel, awayLine } from "./Away";
import { PartyPanel, SendButton } from "./Party";
import { Roster, CharacterSheet } from "./Roster";
import { Recruits } from "./Recruits";
import {Delegation,type DelegationDraft} from "./Delegation";
import { Market } from "./Market";
import { Buildings } from "./Buildings";
import { TownMap } from "./TownMap";
import { Memorial } from "./Memorial";
import { HearthstonePanel } from "./Hearthstone";
import { DigSitesPanel } from "./DigSites";
import { ForemansPagesPanel } from "./ForemansPages";
import { EndingPanel, earnedEndings } from "./Ending";
import { CampPanel, PostsPanel } from "./Posts";
import { ResearchPanel } from "./Research";
import {stalledWorkshops} from "../../sim/town/workshops";
import {ServicesLink} from "./Recovery";
import { WorkshopsPanel } from "./Workshops";
import { FolkPanel } from "./Folk";
import { pressure, recovery } from "./advice";
import { overnight } from "./overnight";
import { NewsStrip } from "./NewsStrip";
import { NeedsYou } from "./NeedsYou";
import { OffersPanel } from "./Offers";
import { LAYOUT_KEYS, useStoredChoice } from "../stored";
import { foldTab, isCentre, needsByTab, needsYou, TABS, type CentreTab, type TabId } from "./needs";
import { FoldGroup, onOpenFold, showFold } from "../Fold";
import { Overview } from "./Overview";
import { Tutorial } from "../tutorial/Tutorial";
import { idleWarnOn, setIdleWarn } from "../settings";
import { MenuSaves } from "../Menu";
import { Saves } from "./Saves";

const isTab = (t: string): t is TabId => TABS.some((x) => x.id === t);

export const freshTown = (opening:Opening="camp") => openCampaign(ix, heroNames, Date.now() % 2 ** 31, opening);

export type Game = { slot: number; town: TownState; restored?:boolean };

export type Start = Game | { slot: number; problem: Extract<SlotState, { state: "unreadable" }> };

export function startingGame(): Start {
  const legacy=adoptLegacySave();
  const slot = activeSlot();
  if(legacy&&slot===1)return {slot,town:legacy};
  const s = inspectSlot(slot);
  if (s.state === "unreadable") return { slot, problem: s };
  return { slot, town: s.state === "ok" ? s.town : freshTown(), restored:s.state==="ok" };
}

/**
 * The town game. If the save it would carry on with can't be read, nothing is
 * played (or autosaved) until the player says what to do with it.
 */
export function TownGame() {
  const [start, setStart] = useState(startingGame);
  if ("problem" in start)
    return (
      <SaveProblem
        slot={start.slot}
        problem={start.problem}
        onPlay={(slot, town) => setStart({ slot, town })}
      />
    );
  return <TownPlay initial={start} />;
}

export function SaveProblem({
  slot,
  problem,
  onPlay,
}: {
  slot: number;
  problem: Extract<SlotState, { state: "unreadable" }>;
  onPlay: (slot: number, town: TownState) => void;
}) {
  const [error,setError]=useState("");
  const replace=async(town:TownState,reason:Replacement)=>{
    const issue=await saveSlot(slot,town,reason);
    if(issue){setError(storageMessage(issue)+" The previous save was kept.");return;}
    onPlay(slot,town);
  };
  const others = SLOTS.filter((n) => n !== slot).map((n) => ({ n, s: inspectSlot(n) }));
  const newer = /newer version/.test(problem.reason);
  const missing=missingPrimary.has(slot);
  return (
    <section className="town panel" aria-labelledby="save-problem-heading">
      <h2 id="save-problem-heading">The guild in slot {slot} can't be loaded</h2>
      <p className="error" role="alert">
        {problem.reason}
      </p>
      {!missing&&<p>
        {newer
          ? "It was saved by a newer version of the game. Reload the page to get the latest version; your guild is still there."
          : "Your save hasn't been touched. Download it to keep it safe while this gets fixed."}
      </p>}
      <p className="small">
        <button type="button" className="btn btn-main" onClick={() => location.reload()}>
          Reload the page
        </button>{" "}
        {!missing&&<button type="button" className="btn" onClick={() => downloadRaw(slot, problem.raw)}>
          Download the save
        </button>}
      </p>
      {error&&<p role="alert">{error}</p>}
      <SaveRecovery slot={slot} restore={town=>replace(town,"Before restore")}/>
      <p className="small">
        Or play another slot:{" "}
        {others.map(({ n, s }) =>
          s.state === "unreadable" ? null : (
            <button
              key={n}
              type="button"
              className="btn"
              onClick={() => onPlay(n, s.state === "ok" ? s.town : freshTown())}
            >
              {s.state === "ok" ? `Slot ${n} (day ${s.town.day})` : `Start a guild in slot ${n}`}
            </button>
          ),
        )}{" "}
        <button
          type="button"
          className="link danger"
          onClick={async () => {
            if (
              !(await askConfirm({
                message: `Start over in slot ${slot}? The save there will be gone for good.`,
                ok: "Start over",
                danger: true,
              }))
            )
              return;
            await replace(freshTown(),"Before restart");
          }}
        >
          Start over in slot {slot}
        </button>
      </p>
    </section>
  );
}

function focusReport(){
  const report=document.querySelector<HTMLElement>(".debrief");
  if(!report)return;
  report.tabIndex=-1;
  report.focus({preventScroll:true});
  report.scrollIntoView({block:"start"});
}

export function TownPlay({ initial }: { initial: Game }) {
  const [game, setGame] = useState(initial);
  const { slot, town } = game;
  const [drafts,setDrafts]=useState<Record<number,DelegationDraft|undefined>>({});
  const setDraft=(n:number,value?:DelegationDraft)=>setDrafts(old=>({...old,[n]:value}));
  // Remember the source across Roster edits, never across a trip or save slot.
  const [source,setSource]=useState<{slot:number;day:number;party:TownState["parties"][number]}>();
  const match=filedCrew(town);
  useEffect(()=>{
    if(town.restoreCrew||!town.party.length||town.orders.rescue)setSource(undefined);
    else if(match)setSource({slot,day:town.day,party:match});
  },[slot,town.day,match,town.restoreCrew,town.party.length,town.orders.rescue]);
  const editing=source&&source.slot===slot&&source.day===town.day&&!town.restoreCrew&&!town.orders.rescue
    ?town.parties.find(p=>p.name===source.party.name&&p.heroes.length===source.party.heroes.length&&
      p.heroes.every(id=>source.party.heroes.includes(id))&&p.heroes.some(id=>town.party.includes(id)))
    :undefined;
  const setTown = (t: TownState) => setGame((g) => ({ ...g, town: preserveMail(ix,g.town,t) }));
  const [sheet,openSheet]=useState<{id:string;gear?:boolean}>();
  const selected=town.roster.find(h=>h.id===sheet?.id);
  const [shelf,setShelf]=useState<{section:Shelf;letter?:string;floor?:number}>();
  useEffect(()=>{
    const show=(e:Event)=>{setWatching(false);setShelf({section:(e as CustomEvent<Shelf>).detail});};
    window.addEventListener("dpb-inbox",show);
    return ()=>window.removeEventListener("dpb-inbox",show);
  },[]);
  const [watching, setWatching] = useState<false | { trip: TripReport; initialEvent?:number } | RaidReport>(false);
  useEffect(()=>{
    if(!watching)return;
    const target="trip" in watching&&watching.initialEvent?".replay-line":"#watch-heading";
    document.getElementById("watch-heading")?.focus({preventScroll:true});
    document.querySelector(target)?.scrollIntoView({block:"start"});
    const exit=(e:KeyboardEvent)=>{
      if(e.key==="Escape"&&!e.defaultPrevented&&!document.querySelector('[role="dialog"],[role="alertdialog"],dialog[open]'))
        document.getElementById("leave-replay")?.click();
    };
    window.addEventListener("keydown",exit);
    return ()=>window.removeEventListener("keydown",exit);
  },[watching]);
  const [error, setError] = useState<string>();
  // Nothing clicked since the last Next day (M9.13): the button goes red.
  const [morning, setMorning] = useState("");
  const [idle, setIdle] = useState(false);
  // Anything clicked or typed but Next day (or its warning) counts as doing something.
  const busy = (target: EventTarget) => {
    if (idle && !(target as HTMLElement).closest?.(".next-day")) setIdle(false);
  };
  // The tab picked on a phone, and the centre pane's tab on a wide screen.
  // Both remembered in this browser only.
  const [tab, setTab] = useStoredChoice<TabId>(LAYOUT_KEYS.tab, isTab, town.camp ? "guild" : "town");
  const [centre, setCentre] = useStoredChoice<CentreTab>(
    LAYOUT_KEYS.centre,
    (t) => isTab(t) && isCentre(t),
    "town",
  );
  const centreRef = useRef<HTMLDivElement>(null);
  const [guideHost,setGuideHost]=useState<HTMLDivElement|null>(null);
  const [overview,setOverview]=useState(true);
  const origin=useRef<HTMLButtonElement|null>(null);
  const [desk,setDesk]=useState<"crews"|"roster"|"journal"|"details"|"draft">("details");
  const pickTab = (t: TabId) => {
    setDesk("details");
    if (!town.camp) setOverview(false);
    setTab(t);
    if (isCentre(t)) setCentre(t);
  };
  const [visit,setVisit]=useState(0);
  // A quick keyboard user can move to another control before the new
  // destination paints. Only transfer focus if that move is still pending.
  function afterNavigation(move:()=>void){
    const from=document.activeElement;
    requestAnimationFrame(()=>{
      if(document.activeElement===from || document.activeElement===document.body)move();
    });
  }
  function destination(next:"crews"|"journal"){
    setVisit(n=>n+1);
    setWatching(false);
    pickTab(next==="crews"?"guild":"news");
    setDesk(next);
    afterNavigation(()=>{
      const tools=document.getElementById("destination-tools");
      tools?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({preventScroll:true});
      tools?.scrollIntoView({block:"start"});
    });
  }
  const needs = needsYou(ix, town);
  const mail = !town.closed && !town.camp ? mailbox(ix,town) : undefined;
  const [deferred, setDeferred] = useState(false);
  const crisis = insolvency(ix, town);
  useEffect(() => { if (!crisis) setDeferred(false); }, [!!crisis, slot]);
  const home=overview&&!town.camp&&!watching&&!crisis;
  function returnHome() {
    setWatching(false);
    setOverview(true);
    afterNavigation(()=>{
      const target=origin.current?.getClientRects().length?origin.current:document.querySelector<HTMLElement>(".destinations button");
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:"nearest"});
    });
  }
  function read(id?:string) {
    setWatching(false);
    if(id){
      const box=mailbox(ix,town);
      const investigation=box.tasks.find(d=>d.m.id===id)?.m.investigation;
      if(investigation){setShelf({section:"Decisions",letter:id,floor:investigation.floor});return;}
      const section=box.tasks.some(d=>d.m.id===id && (d.m.trailId||personalLetter(d.m)))?"Decisions":
        box.paused.some(d=>d.m.id===id && personalLetter(d.m))?"Paused":
        box.stories.some(m=>m.id===id && personalLetter(m))?"Stories":undefined;
      if(section){ setShelf({section,letter:id}); return; }
    }
    pickTab("guild");
    setShelf(undefined);
    window.dispatchEvent(new CustomEvent("dpb-letter",{detail:id}));
    requestAnimationFrame(()=>document.querySelector(".speaker")?.scrollIntoView({block:"start"}));
  }
  const help = crisis ? undefined : recovery(ix, town);
  const risk = pressure(ix, town);
  const compact=!home&&!town.camp&&!crisis;
  const paused=compact&&!town.closed?stalledWorkshops(ix,town):[];
  const safetyWarning=compact?warning(ix,town):undefined;
  const urgentSafety=safetyWarning && (!!town.dungeon.pressure?.pending || !!town.safety?.orders.length ||
    !!captive(town) || !!town.pit.at(-1)?.safety?.loss || safetyWarning.gap>0);
  // Opening a panel from elsewhere (the map, the needs-you list) goes to its tab.
  useEffect(
    () =>
      onOpenFold((id) => {
        const t = foldTab(town, id);
        if (t) {
          setWatching(false);
          pickTab(t);
          if(id==="roster")setDesk("roster");
          if(["party","parties-on-file","scouting"].includes(id))setDesk("draft");
        }
      }),
    [town],
  );
  // A party back from below debriefs in the centre pane (M9.00).
  const review = useReportDraft();
  const heard = town.trips.length ? tripKey(town.trips.at(-1)!) : "";
  const lastHeard = useRef({ slot, heard });
  useEffect(() => {
    const was = lastHeard.current;
    if (!home && heard && was.slot === slot && heard !== was.heard) {
      pickTab("debrief");
      requestAnimationFrame(focusReport);
    }
    lastHeard.current = { slot, heard };
  }, [slot, heard]);
  const toTop = () => {
    centreRef.current?.closest(".town-panes")?.scrollTo({top:0});
    centreRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  };

  const [savingAdvance,setSavingAdvance]=useState(false);
  const [saveIssue,setSaveIssue]=useState<string>();
  const [missedPoint,setMissedPoint]=useState(skipped.has(slot));
  const [resumeFailed,setResumeFailed]=useState(false);
  const latestSave=useRef<Promise<string|undefined>|null>(null);
  const saveCurrent=()=>{
    const task=Promise.resolve(saveSlot(slot,town)).then(issue=>{
      const message=issue && storageMessage(issue);
      if(latestSave.current===task){
        setSavingAdvance(false);
        setSaveIssue(message);
        setMissedPoint(skipped.has(slot));
        setResumeFailed(!issue && !setActiveSlot(slot));
        latestSave.current=null;
      }
      return message;
    });
    latestSave.current=task;
  };
  useEffect(()=>{
    // Opening an existing campaign is a read, including in a second tab.
    if(initial.restored && game===initial)return;
    saveCurrent();
  },[slot,town]);
  useEffect(()=>{
    const warn=(e:BeforeUnloadEvent)=>{if(!saveIssue&&!latestSave.current)return;e.preventDefault();e.returnValue=true;};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[saveIssue]);

  const act: Act = (f) => {
    try {
      setTown(f(town));
      setError(undefined);
    } catch (e) {
      if (e instanceof TownError) setError(e.message);
      else throw e;
    }
  };

  const watchTrip = (trip: TripReport, initialEvent?:number) => (
    <section className="town" aria-labelledby="watch-heading">
      <h2 tabIndex={-1} id="watch-heading">
        Day {trip.day}:{" "}
        {trip.name
          ? `${trip.name} sets off`
          : `${trip.party.map((h) => h.name).join(", ")} go down`}
      </h2>
      <button id="leave-replay" className="btn" onClick={()=>{
        setWatching(false);
        pickTab("debrief");
        requestAnimationFrame(focusReport);
      }}>Back to report</button>
      <p className="muted">
        {trip.party.map((h) => h.name).join(", ")} · {trip.account?"Partial account by "+trip.account.by:"Expedition replay"}
      </p>
      <TripPlayer
        departure={trip.day} heroes={trip.party} initialEvent={initialEvent} witness={trip.account?.by}
        log={trip.result.log}
        results={
          trip.account ? (
            // A deserter's account (M7.05): it ends where they ran.
            <div className="results">
              <h3>{trip.account.by} ran</h3>
              <p>
                That's all {trip.account.by} saw. Later events are outside this account.{" "}
                {trip.account.blame}
              </p>
              <button type="button" className="btn btn-main" onClick={() => setWatching(false)}>
                Back to town
              </button>
            </div>
          ) : (
            <Results result={trip.result}>
              <TripTown trip={trip} />
              <button type="button" className="btn btn-main" onClick={() => setWatching(false)}>
                Back to town
              </button>
            </Results>
          )
        }
      />
    </section>
  );
  const onWatchRaid = (raid:RaidReport) => {setWatching(raid);toTop()};
  const watchRaid = (raid: RaidReport) => (
    <section className="town" aria-labelledby="watch-heading">
      <h2 tabIndex={-1} id="watch-heading">Night of day {raid.day}: raiders at the pit</h2>
      <button id="leave-replay" className="btn" onClick={returnHome}>Close replay</button>
      <p className="muted">
        {raid.wave && raid.wave.name+" · "}
        {raid.wave && raid.defenders.length>0 && raid.wave.fatigue>0 &&
          "defenders +"+raid.wave.fatigue+" fatigue · "}{raid.climbed} monsters climbed out (strength {raid.strength}). The defences held back{" "}
        {raid.defence}, so {raid.raiders.length} {raid.raiders.length===1?"raider":"raiders"} reached the town.
      </p>
      <TripPlayer
        heroes={raid.defenders}
        log={raid.log}
        results={
          <div className={`results results-${raid.outcome === "repelled" ? "returned" : "wiped"}`}>
            <p>{describeRaid(raid)}</p>
            <button type="button" className="btn btn-main" onClick={() => setWatching(false)}>
              Back to town
            </button>
          </div>
        }
      />
    </section>
  );

  // Crews already offered "save this crew?" this session: it's asked once,
  // not on every trip (playtest 2026-12-19).
  const offeredSave = useRef(new Set<string>());
  /**
   * Send the next party, or a party on file (`prep` picks it). One dialog
   * (playtest 2026-12-19) carries everything worth a second look: the risks,
   * packing the usual supplies, keeping changed orders on file, and saving a
   * new crew. With nothing to say, they just go.
   */
  const launchParty = async (prep?: (t: TownState) => TownState, fromSlot?: number) => {
    try {
      if(!await confirmDeparture(town,setTown,offeredSave.current,prep,fromSlot))return;
      setError(undefined);
    } catch (e) {
      if (e instanceof TownError) setError(e.message);
      else throw e;
    }
  };
  const onWatchTrip = (trip: TripReport, initialEvent?:number) => {
    review.setPick(heard+"/"+tripKey(trip));
    setWatching({ trip, initialEvent });
    toTop();
  };
  const counts = needsByTab(town, needs);
  const count = (id: TabId) => counts[id] ?? 0;
  const tabButton = (t: (typeof TABS)[number], on: boolean, className = "") => {
    // The count is things still to do there, so the tab you're on doesn't
    // repeat it (M9.21, #118): the news strip still lists them.
    const n = on ? 0 : count(t.id);
    return (
      <button
        key={t.id}
        type="button"
        className={`${on ? "on" : ""} ${className}`.trim() || undefined}
        aria-current={on ? "page" : undefined}
        title={t.holds}
        onClick={() => {
          if (watching) setWatching(false);
          pickTab(t.id);
        }}
      >
        {t.name}
        {n ? (
          <span className="tab-count" aria-label={`, ${n} town notices`}>
            {n}
          </span>
        ) : null}
      </button>
    );
  };
  // On a phone only the picked tab's pane shows (or the centre, while watching).
  const shown = (pane: "left" | "centre" | "right") =>
    watching ? pane === "centre" : TABS.find((t) => t.id === tab)?.pane === pane;
  const paneClass = (pane: "left" | "centre" | "right") =>
    `town-pane town-${pane}${shown(pane) ? " pane-shown" : ""}`;

  const planning=!town.camp&&!crisis&&!watching&&desk==="crews"&&tab==="guild";
  const journal=!town.camp&&!crisis&&!watching&&desk==="journal"&&tab==="news";
  const centreBody = watching ? (
    "trip" in watching ? (
      watchTrip(watching.trip,watching.initialEvent)
    ) : (
      watchRaid(watching)
    )
  ) : (
    <>
      {centre === "town" ? (
        <>
          <TownMap town={town} />
        </>
      ) : null}
      {centre === "pit" ? (
        <FoldGroup name="pit">
          <PitPanel
            town={town}
            onWatchRaid={onWatchRaid}
          />
          <PressureMap town={town}/>
          {town.camp ? null : <PostsPanel town={town} act={act} />}
          {town.camp ? null : <ForemansPagesPanel town={town} />}
          {town.camp ? null : <HearthstonePanel town={town} act={act} />}
          {!town.camp&&town.dungeon.hearts.hearthstone?.shut&&<Foothold town={town} act={act}/>}
          {town.camp ? null : <DigSitesPanel town={town} act={act} />}
          <LostPanel town={town} act={act} />
          <FallenPanel town={town} act={act} />
        </FoldGroup>
      ) : null}
      {centre === "debrief" ? (
        town.trips.length || town.haul.length ? (
          <DebriefPanel review={review} town={town} act={act} onWatch={onWatchTrip} />
        ) : (
          <p className="muted pane-empty">
            No party has come back yet. When one does, its debrief opens here.
          </p>
        )
      ) : null}
      {centre === "news" ? (
        <>
          {mail&&<button id="inbox-link" className="btn" onClick={()=>openInbox()}>
            Guild inbox · {inboxSummary(mail)}
          </button>}
          {journal?<section className="journal-page"><GuildBook town={town} act={act} requests={false} close={returnHome}/></section>:<>
          <NeedsYou needs={needs} />
          {town.camp ? null : <OffersPanel town={town} act={act} />}
          <TalkPanel town={town} /></>}
        </>
      ) : null}
      {centre === "books" ? (
        <>
          <GuildRecord town={town} act={act} />
          <Accounts town={town} act={act} />
          <Memorial town={town} />
        </>
      ) : null}
    </>
  );

  const switchGame = async (n: number, t: TownState, reason?:Replacement) => {
    const failure=latestSave.current?await latestSave.current:saveIssue;
    if(failure && !await askConfirm({
      message:"Autosave failed. Leaving this guild will discard unsaved progress. Cancel to download the current guild first.",
      ok:"Discard unsaved progress",danger:true,
    }))return false;
    // A file import or restart must actually fit before discarding the live guild.
    if(n===slot){
      const issue=await saveSlot(n,t,reason);
      if(issue){
        setError(storageMessage(issue)+" The current guild was kept. Free space and try again.");
        return false;
      }
    }
    review.setPick(undefined);
    review.setPicked({});
    if(n===slot)setDraft(n); // Import or restart replaces the guild.
    setGame({ slot: n, town: t });
    setOverview(true);
    setShelf(undefined);
    origin.current=null;
    setDeferred(false);
    setMorning("");
    setIdle(false);
    setError(undefined);
    setWatching(false);
    toTop();
    return true;
  };
  const empty = town.closed ? SLOTS.find(n => n !== slot && inspectSlot(n).state === "empty") : undefined;
  const saveWarning=saveIssue?<div className="error" role="alert">
    Autosave failed for slot {slot}. {saveIssue}
    Download this guild before reloading or switching slots.{" "}
    <button className="btn" onClick={()=>downloadSave(town)}>Download current guild</button>{" "}
    <button className="btn" onClick={saveCurrent}>Retry autosave</button>
  </div>:resumeFailed?<div className="error" role="alert">
    Saved in slot {slot}, but the browser could not remember which guild to reopen. Choose slot {slot} under Load.
    <button className="btn" onClick={saveCurrent}>Retry</button>
  </div>:missedPoint&&<div className="warn" role="status">Guild saved. Low storage prevented a daily recovery point.{" "}
    <button className="btn" onClick={()=>downloadSave(town)}>Download current guild</button>
  </div>;
  const menu = <MenuSaves render={(mode, close) => (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <Saves onReplace={n=>setDraft(n)} mode={mode} slot={slot} town={town}
        unsaved={!!saveIssue} onSwitch={async(n,t,reason) => { if(await switchGame(n,t,reason))close(); }}
        onError={m => setError(m || undefined)} />
    </>
  )} />;
  if (town.closed || (crisis && !deferred)) return (
    <section className="town guild-end" aria-label="Guild record">
      {menu}
      {saveWarning}
      {town.closed ? <GuildRecord town={town} act={act} onNew={empty === undefined ? undefined : () => {
        if (inspectSlot(empty).state === "empty") switchGame(empty, freshTown());
        else setError("This slot is occupied. Choose another under Menu → Load.");
      }} /> : <LastCall town={town} act={act} onContinue={() => setDeferred(true)} />}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
  return (
    <section
      className={"town town-panes"+(home?" is-home":town.camp||crisis?"":" destination-page view-"+tab+(desk==="draft"?" drafting":"")+(planning?" planning":"")+(journal?" journal":"")+(watching?" replaying":""))}
      aria-label="Town"
      onClickCapture={e=>{
        const button=(e.target as Element).closest("button");
        if(home&&button&&!button.closest("dialog"))origin.current=button;
      }}
      onPointerDownCapture={(e) => busy(e.target)}
      onKeyDownCapture={(e) => busy(e.target)}
    >
      {!watching&&!town.camp&&!crisis&&<nav className="destinations" aria-label="Destinations">
        <button aria-current={home||tab==="town"||tab==="works"?"page":undefined} onClick={returnHome}>Town</button>
        <button aria-current={!home&&tab==="guild"?"page":undefined} onClick={()=>town.orders.rescue?showFold("party","party-heading"):destination("crews")}>Guild</button>
        <button aria-current={!home&&(tab==="pit"||tab==="debrief")?"page":undefined} onClick={()=>showFold("pit","pit-heading")}>Pit</button>
        <button aria-current={!home&&(tab==="books"||tab==="news")?"page":undefined} onClick={()=>destination("journal")}>Journal</button>
      </nav>}
      <PortraitYears.Provider value={new Map([...town.roster,...(town.settlement?.retired??[]).map(r=>r.hero)]
        .map(h=>[h,ageing(town,h)] as const))}>
      <BorrowedHair.Provider value={town.evenings?.wigs?.donors}>
      {selected&&<CharacterSheet initialTab={sheet?.gear?"Gear":"Readiness"} key={selected.id} town={town} hero={selected} act={act}
        close={()=>openSheet(undefined)} error={error} read={id=>{openSheet(undefined);read(id)}}/>}
      <SheetAccess.Provider value={{ids:new Set(town.roster.map(h=>h.id)),open:id=>openSheet({id})}}>
      {saveWarning}
      <div className="town-top" hidden={!!watching}>
        {home&&<LegacyNotice town={town}/>}
        <TownBar
          town={town}
          act={act}
          idle={idle}
          advance={!town.camp&&!crisis&&<AdvanceTime town={town} act={act}
            saveStatus={savingAdvance?"Saving…":saveIssue?"Autosave failed. Close this report to download your guild or retry.":
              missedPoint?"Saved without a new recovery point.":"Saved in slot "+slot+"."}
            finish={(end,report)=>{
            setSavingAdvance(true);
            setGame(g=>({...g,town:end}));
            setMorning(report);
            setError(undefined);
            setIdle(true);
          }}/>}
          onNextDay={() => {
            act((t) => {
              const {town:tomorrow,notes} = nextMorning(t);
              setMorning(overnight(ix, t, tomorrow)+(notes.length?" · Advisor · "+notes.join(" · "):""));
              setIdle(true);
              return tomorrow;
            });
          }}
        />
        {!town.camp&&!crisis&&<Morning onWatch={onWatchRaid} key={slot} town={town} act={act}/>}
        <Watch town={town} act={act}/>
        {town.roster.map(h=>{
          const notice=opinion(town,h.id).leavingOn;
          return notice?<button key={h.id} className="btn warn" onClick={()=>showFold("roster","roster-heading")}>{h.name} will leave on day {notice} if home with trust −15 or lower. Safe returns from floor 2 or deeper earn +3.</button>:null;
        })}
        {!home&&(town.foothold?.raid||town.foothold?.cut)&&<button className="btn warn" onClick={()=>showFold("station","foothold")}>Old Delve · {town.foothold.raid?"Raid on night "+town.foothold.raid.due:town.foothold.stranded?.length?"Rescue needed":"Supply line cut"} · Review foothold</button>}
        {(!compact||urgentSafety)&&<Safety town={town} act={act} forecast={safetyWarning}/>}
        {compact&&needs.filter(n=>n.key==="lost").map(n=>
          <button key={n.key} className="btn warn" onClick={()=>showFold(n.fold,n.target)}>{n.text} · Review rescue</button>)}
        {!!town.bodies.length&&<FallenDecisions town={town}/>}
        {!town.camp && <GuildDesk town={town} act={act} reportsOnly/>}
        {town.reservation&&<button className="link" onClick={()=>showFold("buildings","town-services")}>
          Reserved gear · collect by day {town.reservation.until} or lose {town.reservation.deposit} gold
        </button>}
        <DailyDetails compact={compact} paused={paused.length}>
          <div role="status" aria-atomic="true" className="morning-report">
            {morning && <details key={town.day}><summary>Day {town.day} · Overnight accounts and work</summary>{morning}</details>}
          </div>
          {compact&&!urgentSafety&&<Safety town={town} act={act} forecast={safetyWarning}/>}
          <div className="header-actions">
            {!home&&<ServicesLink town={town}/>}
            {paused.map(id=>
              <button key={id} className="link" onClick={()=>showFold("workshops","bench-"+id)}>
                <strong className="warn">{ix.building(id).name} · {ix.recipe(town.workshops[id]!.queue[0]!.recipe).name} paused · Assign worker</strong>
              </button>)}
          </div>
          {!home&&!town.camp && <GuildDesk town={town} act={act} adminOnly/>}
          {!home && !town.camp && <Briefing embedded picked={review.picked} town={town} needs={needs} risk={risk}/>}
        </DailyDetails>
        {crisis && <button className="btn small" onClick={() => setDeferred(false)}>
          {crisis.available ? "Review volunteers or close guild" : "Review insolvency"}
        </button>}
        {!crisis && (help || risk) && (
          <div className="guild-alert small">
            {risk && help?.label !== "" && (
              <button type="button" className="link" onClick={() => showFold("pit", "wall-plan")}>
                {risk} · Improve defences
              </button>
            )}
            {help && (
              <div>
                {help.text}{" "}
                {help.label && (
                  <button type="button" className="link" onClick={() => showFold(help.fold, help.target)}>
                    {help.label}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {town.camp||crisis?<nav className="tabs town-tabs phone-tabs" aria-label="Town">
        {TABS.map((t) => tabButton(t, !watching && tab === t.id))}
      </nav>:!home&&!watching&&<nav id="destination-tools" className="tabs phone-tabs desk-tools" aria-label="Current destination">
        {tab==="guild"?<>
          <button aria-pressed={planning} onClick={()=>destination("crews")}>Crews</button>
          <button aria-pressed={desk==="roster"} onClick={()=>showFold("roster","roster-heading")}>Roster</button>
          <button onClick={()=>showFold("recruits","recruits-heading")}>Recruits</button>
          <button onClick={()=>showFold("party","party-heading")}>Prepare expedition</button>
          <button onClick={()=>showFold("parties-on-file","parties-on-file-heading")}>Saved orders</button>
        </>:tab==="news"||tab==="books"?<>
          <button aria-pressed={journal} onClick={()=>destination("journal")}>Journal entries</button>
          <button onClick={()=>openInbox()}>Inbox</button>
          <button onClick={()=>showFold("needs","needs-heading")}>News &amp; offers</button>
          <button onClick={()=>showFold("accounts","accounts-heading")}>Accounts</button>
          <button onClick={()=>showFold("memorial","guild-calendar")}>Calendar</button>
          <button onClick={()=>showFold("memorial","guild-records")}>Records</button>
          <button onClick={()=>showFold("memorial","memorial-heading")}>Memorial</button>
          {(!!town.settlement?.retired.length||Object.values(town.records).some(r=>r.dismissedHero))&&<button onClick={()=>showFold("memorial","guild-service")}>Service</button>}
          {!!earnedEndings(town).length&&<button onClick={()=>showFold("memorial","ending-archive")}>Endings</button>}
        </>:tab==="pit"||tab==="debrief"?<>
          <button onClick={()=>showFold("pit","pit-heading")}>Defence</button>
          <button onClick={()=>showFold("pit-floors","pit-floors-heading")}>Floor pressure</button>
          <button onClick={()=>showFold("posts","posts-heading")}>Posts</button>
          <button onClick={()=>showFold("research","research-heading")}>Research</button>
          <button onClick={()=>showFold("hearthstone","hearthstone-heading")}>Hearthstone &amp; seals</button>
          {town.dungeon.hearts.hearthstone?.shut&&<button onClick={()=>showFold("station","foothold")}>Foothold</button>}
          <button onClick={()=>pickTab("debrief")}>Expedition reports</button>
        </>:<>
          <button onClick={()=>showFold("townmap","townmap-heading")}>Map</button>
          <button onClick={()=>showFold("folk","folk-heading")}>Townsfolk</button>
          <button onClick={()=>showFold("market","market-heading")}>Market</button>
          <button onClick={()=>showFold("delegation","delegation-heading")}>Delegation</button>
          <button onClick={()=>showFold("buildings","buildings-heading")}>Buildings</button>
          <button onClick={()=>showFold("research","research-heading")}>Research</button>
          <button onClick={()=>showFold("workshops","workshops-heading")}>Workshops</button>
        </>}
      </nav>}
      {menu}
      {!watching&&!town.camp&&!crisis&&<div ref={setGuideHost} className="guide-host"/>}
      {(town.camp||crisis)&&<EndingPanel town={town} act={act} />}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {shelf&&<Inbox initial={shelf.section} letter={shelf.letter} floor={shelf.floor} act={act} town={town} read={read} close={()=>setShelf(undefined)}/>}
      {!town.camp&&!crisis&&<div hidden={!home} key={slot}>
        <Overview picked={review.picked} onCrews={()=>destination("crews")} town={town} needs={needs.filter(n=>n.key!=="damaged"||pendingRepairs(town).length!==1||n.target!==help?.target)} read={read}/>
      </div>}
      <div className="town-grid" key={"details-"+slot}>
        {/* M9.22 (#122): each side pane shows one panel at a time. */}
        <div className="guild-column">
          {!watching && !crisis && <Tutorial host={guideHost} inactive={home||planning||(!town.camp&&tab!=="guild")} key={slot+"-"+(town.advisor?.seed??"")} slot={slot} town={town} act={act} remember={advisor =>
            setGame(g => g.town === town ? { ...g, town: preserveMail(ix,town,{ ...town, advisor }) } : g)
          } />}
        {planning&&<CrewDesk key={town.day+"-"+visit} town={town} act={act} send={i=>launchParty(t=>pickParty(ix,t,i),i)}/>}
        <div className={paneClass("left")} aria-label="The guild">
          <FoldGroup name="left">
            <CampPanel town={town} act={act} />
            {town.camp ? <PostsPanel town={town} act={act} /> : null}
            <RestockPanel town={town} act={act} />
            <AwayPanel town={town} act={act} />
            {/* M9.27: the party is built at the top of the Roster. */}
            <Roster
              town={town}
              act={act}
              party={
                town.camp || desk==="roster" ? undefined : <PartyPanel openGear={id=>openSheet({id,gear:true})} editing={editing} town={town} act={act} onLaunch={launchParty} />
              }
              send={town.camp || desk==="roster" ? undefined : <SendButton town={town} onLaunch={launchParty} />}
            />
            <Recruits town={town} act={act} />
          </FoldGroup>
        </div>
        </div>
        <div className="town-middle">
          <NewsStrip
            town={town}
            needs={needs}
            onAll={() => {
              if (watching) setWatching(false);
              showFold("needs", "needs-heading");
            }}
          />
          <div className={paneClass("centre")} ref={centreRef}>
            <nav className="tabs town-tabs centre-tabs" aria-label="Centre">
              {TABS.filter((t) => t.pane === "centre").map((t) =>
                tabButton(t, !watching && centre === t.id),
              )}
            </nav>
            {centreBody}
          </div>
          {town.camp ? null : (
            <div className={`town-folk${!watching && tab === "town" ? " pane-shown" : ""}`}>
              <FolkPanel town={town} act={act} />
            </div>
          )}
        </div>
        <div className={paneClass("right")} aria-label="The town's works">
          <FoldGroup name="right">
            <Market town={town} act={act} />
            {!town.camp&&<Delegation town={town} act={act} edits={drafts[slot]} change={value=>setDraft(slot,value)}/>}
            <Buildings town={town} act={act} />
            {town.camp ? null : <ResearchPanel town={town} act={act} />}
            {town.camp ? null : <WorkshopsPanel town={town} act={act} />}
          </FoldGroup>
        </div>
      </div>
      </SheetAccess.Provider>
      </BorrowedHair.Provider>
      </PortraitYears.Provider>
    </section>
  );
}

/**
 * The guild's store of materials (DESIGN.md §8) in the town bar (M9.00): an
 * icon, count and name with a disclosure for the material’s use. Every material
 * is shown, so players learn what exists; shards only once one is found.
 */
function DailyDetails({compact,paused,children}:{compact:boolean;paused:number;children:React.ReactNode}){
  if(!compact)return <>{children}</>;
  return <details className="daily-details">
    <summary>Briefing &amp; payroll{paused>0&&<strong className="warn"> · {paused} workshop{paused===1?"":"s"} paused</strong>}</summary>
    {children}
  </details>;
}

function StoreChips({ town }: { town: TownState }) {
  const shown = materials.filter((m) => (!m.id.startsWith("shard-") && m.value > 0) || town.materials[m.id]);
  return (
    <div className="store-chips" aria-label="The guild's store">
      {shown.map((m) => {
        const n = town.materials[m.id] ?? 0;
        return (
          <details key={m.id} className={n ? undefined : "none"}>
            <summary title={m.blurb}>
              <span className="material-chip">
                <ItemIcon id={m.id} size={20} />
                <strong>{n}</strong>
                <span>{m.name}</span>
              </span>
            </summary>
            {m.blurb}
          </details>
        );
      })}
    </div>
  );
}

/** The guild's Renown (M8.19) in the town bar: expand the rank for the next milestone. */
function RenownBadge({ town }: { town: TownState }) {
  const { rank, next } = renownRank(ix, town.renown);
  const title = [
    `${rank.name}: ${rank.summary}`,
    next ? `At ${next.at}, ${next.name.toLowerCase()}: ${next.summary}` : "",
    "Sealing floors spreads the guild's name most; shards, lairs, contracts and petitions add a little.",
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <details className="renown-info"><summary>
      Renown <strong>{town.renown}</strong>{" "}
      <span className="muted">({rank.name.toLowerCase()})</span>
    </summary>{title}
      <button className="link" onClick={()=>showFold("hearthstone","hearthstone-heading")}>Hearthstone</button>
    </details>
  );
}

export function TownBar({
  town,
  idle,
  advance,
  onNextDay,
}: {
  town: TownState;
  act: Act;
  idle?: boolean;
  advance?: React.ReactNode;
  onNextDay: () => void;
}) {
  const [stores,setStores]=useStoredChoice<"open"|"closed">(LAYOUT_KEYS.stores,s=>s==="open"||s==="closed","closed");
  const expanded=stores==="open";
  const gates=gateWatch(ix,town);
  const damaged=pendingRepairs(town);
  const sky=conditions(town.day);
  return (
    <div className="townbar">
      <div className="town-resources">
      <span>
        Day <strong>{town.day}</strong> · <span className="campaign-date">{dateLabel(town.day)}</span>
      </span>
      {!town.camp&&!town.closed&&<button type="button" className="link" title="Open the guild calendar and weather forecast"
        onClick={()=>showFold("memorial","guild-calendar")}>
        {sky.season} · {sky.weather}{sky.fair&&" · "+sky.fair.title}
      </button>}
      <span>
        <strong>{town.gold}</strong> gold
      </span>
      {town.camp ? (
        <span title="Pay starts once the camp is held">No pay at the camp</span>
      ) : (
        <span title="Retainers for the heroes at home each day. Parties are paid by their share of the haul.">
          Retainers <strong>{retainerBill(ix, town)}</strong>/day
        </span>
      )}
      <span>
        Roster <strong>{town.roster.length}</strong>/{rosterSize(ix, town)}
      </span>
      <button type="button" className="link" title="See the forecast and defence upgrades"
        onClick={() => showFold("pit", "wall-plan")}>
        Defence tonight <strong>{defence(ix, town, awaySet(town))}</strong>
      </button>
      {town.construction.length>0&&<button className="link" onClick={()=>showFold("buildings","buildings-heading")}>
        Building · {town.construction.length}
      </button>}
      {damaged.length ? (
        <button className="link damaged-note" onClick={()=>showFold("buildings","building-"+damaged[0])}>{damaged.length} damaged</button>
      ) : null}
      {gates.slice(0,expanded?gates.length:1).map(g => (
        <button key={g.floor} type="button" className={"link "+(g.damaged || g.alert==="Urgent" ? "bad" : g.alert==="At risk" || g.alert==="Watch" ? "warn" : "")}
          onClick={()=>showFold("hearthstone","seal-"+g.floor)}>
          Gate {g.floor} · {g.damaged ? "Breached · Mend" :
            g.setting+" · "+g.percent+"%"+(g.setting==="open"?"":" · "+g.alert+(Number.isFinite(g.days)?" · ~"+g.days+"d":""))}
        </button>
      ))}
      </div>
      <button className="btn small store-toggle" aria-expanded={expanded} aria-controls="guild-store"
        onClick={()=>setStores(expanded?"closed":"open")}>Stores{gates.length>1?" & gates ("+gates.length+")":""} {expanded?"−":"+"}</button>
      <NextDay town={town} idle={!!idle} onNextDay={onNextDay} />
      {advance}
      <section id="guild-store" aria-label="Guild stores" hidden={!expanded}>
      {town.folk.count || foodGrown(ix, town) ? (
        <span title="Townsfolk, and the food in store (M7.15)">
          Townsfolk <strong>{town.folk.count}</strong>/{housing(ix, town)}, food{" "}
          <strong>{town.folk.food}</strong>
        </span>
      ) : null}
      {town.camp ? <span>At the mining camp</span> : <RenownBadge town={town} />}
      {town.construction.map(c=><span key={c.building+(c.repair?"-repair":"")}>{ix.building(c.building).name}{c.specialisation && " · "+branches[c.specialisation].name} · {c.daysLeft}d left</span>)}
      <StoreChips town={town} />
      </section>
      {town.overland?.active.map(a=><span key={a.destination}>Overland · {a.place} · back day {a.back}</span>)}
      {town.outings.map((o) => {
        const line = awayLine(town, o);
        return (
          <span key={o.id} className={line.tone ?? undefined}>
            <strong>{o.name}</strong> · {line.text}
          </span>
        );
      })}
    </div>
  );
}

/**
 * The Next day button (M9.13). Red when nothing has been clicked since the
 * last one; pressing it then asks first, unless the player switched that off.
 */
function NextDay({ town, idle, onNextDay }: { town: TownState; idle: boolean; onNextDay: () => void }) {
  const tasks=town.camp||town.closed?[]:mailbox(ix,town).tasks;
  const family=tasks.find(d=>d.m.leave?.kind==="family"&&d.due!==undefined&&d.due<=town.day+1);
  const handled=tasks.some(d=>d.due===town.day)?reviewRequests(town).handled:undefined;
  const warnings=tasks.flatMap(({m,due,key})=>{
    if(due===undefined||due>town.day||handled?.has(key))return [];
    const risk=deadlineRisk(town,m);
    return risk?[m.hero!.name+(m.leave?.kind==="family"?" · Family emergency":"")+" · "+risk]:[];
  });
  return (
    <span className="next-day">
      {family?<button className="btn warn" onClick={()=>openInbox("Decisions")}>{family.m.hero?.name} · Family emergency · {family.due===town.day?"today":"tomorrow"}{warnings.length>(family.due===town.day?1:0)?" · "+warnings.length+(warnings.length===1?" deadline today":" deadlines today"):""}</button>:
        !!warnings.length&&<button className="link warn" onClick={()=>openInbox("Decisions")}>Personal deadlines today · {warnings.length}</button>}
      <button
        type="button"
        className={`btn${idle ? " btn-idle" : ""}`}
        title={
          idle
            ? "Nothing done since the last day passed"
            : "Everyone at home heals, parties below carry on, night falls at the pit, and new recruits turn up"
        }
        onClick={async () => {
          if(warnings.length){
            if(!await askConfirm({message:"These decisions are due today. Advance without answering?",
              notes:warnings,ok:"Next day",cancel:"Stay here",danger:true}))return;
          } else if (
            idle &&
            idleWarnOn() &&
            !(await askConfirm({
              message: "Another day will pass. Work, recovery and expeditions will continue. Advance again?",
              ok: "Next day",
              check: { label: "Don't warn me again", onChange: (c) => setIdleWarn(!c) },
            }))
          )
            return;
          onNextDay();
        }}
      >
        Next day
      </button>
    </span>
  );
}
