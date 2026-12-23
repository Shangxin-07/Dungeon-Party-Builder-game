import {Watch} from "./Council";
import { GuildDesk } from "./GuildDesk";
import { Briefing } from "./Briefing";
import {addParty,fileDrift,fileGap,filedCrew,freePartyName,saveParty} from "../../sim/town/parties";
import { kitParty } from "../../sim/town/gear";
import { BorrowedHair } from "../art/Portrait";
/**
 * The town game: load or start a save, then lay out the town's panels.
 */
import { departureRisks, insolvency } from "../../sim/town/career";
import { GuildRecord, LastCall } from "./GuildRecord";
import { askConfirm } from "../Confirm";
import { useEffect, useRef, useState } from "react";
import { materials } from "../../content";
import { campaignNames as heroNames } from "../../content/names";
import { ItemIcon } from "../art/Icon";
import {
  awaySet,
  defence,
  launch,
  newTown,
  packSupplies,
  rest,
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
import { describeRaid, PitPanel } from "../Pit";
import {
  activeSlot,
  adoptLegacySave,
  downloadRaw,
  inspectSlot,
  type SlotState,
  setActiveSlot,
  SLOTS,
  writeSlot,
} from "../saves";
import { Results, TripPlayer } from "../Watch";
import { RestockPanel } from "../Restock";
import { FallenPanel, LostPanel, TalkPanel } from "../Lost";
import { Accounts } from "../Accounts";
import { tripKey, type Act } from "./shared";
import { TripTown } from "./Trip";
import { DebriefPanel } from "./Debrief";
import { AwayPanel, awayLine } from "./Away";
import { PartyPanel, SendButton, sameIds } from "./Party";
import { Roster } from "./Roster";
import { Recruits } from "./Recruits";
import { Market } from "./Market";
import { Buildings } from "./Buildings";
import { TownMap } from "./TownMap";
import { Memorial } from "./Memorial";
import { HearthstonePanel } from "./Hearthstone";
import { DigSitesPanel } from "./DigSites";
import { ForemansPagesPanel } from "./ForemansPages";
import { EndingPanel } from "./Ending";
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
import { Tutorial } from "../tutorial/Tutorial";
import { idleWarnOn, setIdleWarn } from "../settings";
import { MenuSaves } from "../Menu";
import { Saves } from "./Saves";

const isTab = (t: string): t is TabId => TABS.some((x) => x.id === t);

export const freshTown = () => newTown(ix, heroNames, Date.now() % 2 ** 31, { camp: true });

export type Game = { slot: number; town: TownState };

export type Start = Game | { slot: number; problem: Extract<SlotState, { state: "unreadable" }> };

export function startingGame(): Start {
  adoptLegacySave();
  const slot = activeSlot();
  const s = inspectSlot(slot);
  if (s.state === "unreadable") return { slot, problem: s };
  return { slot, town: s.state === "ok" ? s.town : freshTown() };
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
  const others = SLOTS.filter((n) => n !== slot).map((n) => ({ n, s: inspectSlot(n) }));
  const newer = /newer version/.test(problem.reason);
  return (
    <section className="town panel" aria-labelledby="save-problem-heading">
      <h2 id="save-problem-heading">The guild in slot {slot} can't be loaded</h2>
      <p className="error" role="alert">
        {problem.reason}
      </p>
      <p>
        {newer
          ? "It was saved by a newer version of the game. Reload the page to get the latest version; your guild is still there."
          : "Your save hasn't been touched. Download it to keep it safe while this gets fixed."}
      </p>
      <p className="small">
        <button type="button" className="btn btn-main" onClick={() => location.reload()}>
          Reload the page
        </button>{" "}
        <button type="button" className="btn" onClick={() => downloadRaw(slot, problem.raw)}>
          Download the save
        </button>
      </p>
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
            onPlay(slot, freshTown());
          }}
        >
          Start over in slot {slot}
        </button>
      </p>
    </section>
  );
}

export function TownPlay({ initial }: { initial: Game }) {
  const [game, setGame] = useState(initial);
  const { slot, town } = game;
  const setTown = (t: TownState) => setGame((g) => ({ ...g, town: t }));
  const [watching, setWatching] = useState<false | { trip: TripReport } | RaidReport>(false);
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
  const [tab, setTab] = useStoredChoice<TabId>(LAYOUT_KEYS.tab, isTab, "town");
  const [centre, setCentre] = useStoredChoice<CentreTab>(
    LAYOUT_KEYS.centre,
    (t) => isTab(t) && isCentre(t),
    "town",
  );
  const centreRef = useRef<HTMLDivElement>(null);
  const pickTab = (t: TabId) => {
    setTab(t);
    if (isCentre(t)) setCentre(t);
  };
  const needs = needsYou(ix, town);
  const [deferred, setDeferred] = useState(false);
  const crisis = insolvency(ix, town);
  useEffect(() => { if (!crisis) setDeferred(false); }, [!!crisis, slot]);
  const help = crisis ? undefined : recovery(ix, town);
  const risk = pressure(ix, town);
  // Opening a panel from elsewhere (the map, the needs-you list) goes to its tab.
  useEffect(
    () =>
      onOpenFold((id) => {
        const t = foldTab(town, id);
        if (t) {
          setWatching(false);
          pickTab(t);
        }
      }),
    [town],
  );
  // A party back from below debriefs in the centre pane (M9.00).
  const heard = town.trips.length ? tripKey(town.trips.at(-1)!) : "";
  const lastHeard = useRef({ slot, heard });
  useEffect(() => {
    const was = lastHeard.current;
    if (heard && was.slot === slot && heard !== was.heard) pickTab("debrief");
    lastHeard.current = { slot, heard };
  }, [slot, heard]);
  const toTop = () => {
    centreRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    writeSlot(slot, town);
    setActiveSlot(slot);
  }, [slot, town]);

  const act: Act = (f) => {
    try {
      setTown(f(town));
      setError(undefined);
    } catch (e) {
      if (e instanceof TownError) setError(e.message);
      else throw e;
    }
  };

  const watchTrip = (trip: TripReport) => (
    <section className="town" aria-labelledby="watch-heading">
      <h2 id="watch-heading">
        Day {trip.day}:{" "}
        {trip.name
          ? `${trip.name} sets off`
          : `${trip.party.map((h) => h.name).join(", ")} go down`}
      </h2>
      <p className="muted">
        {trip.party.map((h) => h.name).join(", ")}. This is how it went, from the day they set off.
      </p>
      <TripPlayer
        departure={trip.day} heroes={trip.party}
        log={trip.result.log}
        results={
          trip.account ? (
            // A deserter's account (M7.05): it ends where they ran.
            <div className="results">
              <h3>{trip.account.by} ran</h3>
              <p>
                That's all {trip.account.by} saw. Nothing more is known of{" "}
                {trip.name ?? "the party"} until someone comes back or finds them.{" "}
                {trip.account.blame}
              </p>
              <button type="button" className="btn btn-main" onClick={() => setWatching(false)}>
                Back to town
              </button>
            </div>
          ) : (
            <Results result={trip.result}>
              <TripTown town={town} trip={trip} />
              <button type="button" className="btn btn-main" onClick={() => setWatching(false)}>
                Back to town
              </button>
            </Results>
          )
        }
      />
    </section>
  );
  const watchRaid = (raid: RaidReport) => (
    <section className="town" aria-labelledby="watch-heading">
      <h2 id="watch-heading">Night of day {raid.day}: raiders at the pit</h2>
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
      const picked = prep ? prep(town) : town;
      const slot = fromSlot ?? town.parties.findIndex((p) => sameIds(p.heroes, picked.party));
      const file = slot >= 0 ? town.parties[slot]! : undefined;
      // The same crew is picked with other orders or porters than its card:
      // a send from file would quietly drop them, a plain send leaves the card behind.
      const selected = sameIds(town.party, picked.party);
      const explicit = !prep || sameIds(town.editedFor ?? [], picked.party);
      const changed = file && selected && explicit && !town.orders.rescue
        ? fileDrift(ix, town, file).filter((d) => d !== "leader") : [];
      let edited = changed.length > 0;
      let keep = false;
      const base = () => edited ? town : picked;
      // A crew that would go with empty or weak slots the store room or the
      // Market can fill (playtest 2026-12-20: a resurrected cleric went back
      // down with no armour) gets Kit out as a ticked box, like the supplies.
      let kit = true;
      const kitted = kitParty(ix, base());
      const kitLines = base().party.flatMap((id) => {
        const before = base().roster.find((h) => h.id === id)!;
        const after = kitted.roster.find((h) => h.id === id)!;
        const items = Object.entries(after.equipment)
          .filter(([slot, item]) => before.equipment[slot as keyof typeof before.equipment] !== item)
          .map(([, item]) => ix.item(item).name);
        return items.length ? [before.name + " · " + items.join(", ")] : [];
      });
      const kitCost = base().gold - kitted.gold;
      const gap = file && !town.orders.rescue ? fileGap(ix, town, slot) : undefined;
      let pack = true;
      const packed = packSupplies(ix, base());
      const added = packed.roster.flatMap((h) => {
        const before = base().roster.find((x) => x.id === h.id)!;
        return h.pack.slice(before.pack.length);
      });
      const cost = base().gold - packed.gold;
      const risks = departureRisks(ix, added.length ? packed : base());
      let save = false;
      const crewKey = [...picked.party].sort().join(",");
      const unsaved = !prep && picked.party.length > 0 && !filedCrew(picked) && !picked.orders.mission;
      const checks = [];
      const canWalk=()=>base().orders.targetFloor===1&&!base().orders.rescue;
      let walk=canWalk();
      if(picked.buildings["mine-cage"]&&(canWalk()||(prep&&changed.length>0&&picked.orders.targetFloor===1&&!picked.orders.rescue))){
        checks.push({label:"Walk on floor 1 · no floors skipped, no fare or winch wear",
          checked:walk,disabled:()=>!canWalk(),onChange:(v:boolean)=>{walk=v;}});
      }
      if (changed.length) {
        if (prep) checks.push({
          label: "Use edited " + changed.join(" and ") + " (floor " + town.orders.targetFloor + ") instead of saved floor " + picked.orders.targetFloor,
          checked: true,
          onChange: (v: boolean) => { edited = v; },
        });
        checks.push({
          label: "Save these edits to " + file!.name + " for future trips",
          disabled: () => !edited,
          onChange: (v: boolean) => { keep = v; },
        });
      }
      if (kitLines.length)
        checks.push({
          label: `Kit out first: ${kitLines.join("; ")} (${kitCost ? kitCost + " gold" : "from the store room"})`,
          checked: true,
          onChange: (v: boolean) => { kit = v; },
        });
      if (added.length) {
        const counts = new Map<string, number>();
        for (const id of added) counts.set(id, (counts.get(id) ?? 0) + 1);
        const what = [...counts].map(([id, n]) => ix.item(id).name + (n > 1 ? " ×" + n : "")).join(", ");
        checks.push({
          label: `Pack the usual supplies first: ${what} (${cost ? cost + " gold" : "from the store room"})`,
          checked: true,
          onChange: (v: boolean) => { pack = v; },
        });
      }
      const offerSave = unsaved && !offeredSave.current.has(crewKey);
      if (offerSave)
        checks.push({
          label: "Save this crew as " + freePartyName(picked) + " before departure",
          onChange: (v: boolean) => { save = v; },
        });
      if (unsaved) offeredSave.current.add(crewKey);
      const prepare = () => {
        let crew = edited && keep ? saveParty(ix, town, slot) : base();
        if (kit && kitLines.length) crew = kitParty(ix, crew);
        return pack && added.length ? packSupplies(ix, crew) : crew;
      };
      if (gap || risks.length || checks.length) {
        const preview = () => {
          const ready = prepare();
          const notes = [...(gap ? [gap] : []), ...departureRisks(ix, ready,walk&&canWalk())];
          const mode = ready.orders.rescue ? " · " + (ready.orders.mission ?? "rescue") : edited ? (keep ? " · update file" : " · this trip only") : "";
          return {
            message: "Send " + (file?.name ?? "this crew") + " to floor " + ready.orders.targetFloor + mode + "?",
            notes, danger: !!notes.length, ok: notes.length ? "Send anyway" : "Send party",
          };
        };
        const yes = await askConfirm({ ...preview(), preview, checks, cancel: "Review party" });
        if (!yes) {
          // "Review party" loads the crew it was about (playtest 2026-12-20:
          // from a party on file it used to leave the builder empty).
          if (prep && !sameIds(town.party, picked.party)) setTown(picked);
          showFold("party", "party-check");
          return;
        }
      }
      let ready = prepare();
      if (save) ready = addParty(ix, ready);
      setTown(launch(ix, ready, heroNames,undefined,walk&&canWalk()));
      setError(undefined);
    } catch (e) {
      if (e instanceof TownError) setError(e.message);
      else throw e;
    }
  };
  const onWatchTrip = (trip: TripReport) => {
    setWatching({ trip });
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
          <span className="tab-count" aria-label={`, ${n} waiting`}>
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

  const centreBody = watching ? (
    "trip" in watching ? (
      watchTrip(watching.trip)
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
        <>
          <PitPanel
            town={town}
            onWatchRaid={(r) => {
              setWatching(r);
              toTop();
            }}
          />
          {town.camp ? null : <PostsPanel town={town} act={act} />}
          {town.camp ? null : <ForemansPagesPanel town={town} />}
          {town.camp ? null : <HearthstonePanel town={town} act={act} />}
          {town.camp ? null : <DigSitesPanel town={town} act={act} />}
          <LostPanel town={town} act={act} />
          <FallenPanel town={town} act={act} />
        </>
      ) : null}
      {centre === "debrief" ? (
        town.trips.length || town.haul.length ? (
          <DebriefPanel town={town} act={act} onWatch={onWatchTrip} />
        ) : (
          <p className="muted pane-empty">
            No party has come back yet. When one does, its debrief opens here.
          </p>
        )
      ) : null}
      {centre === "news" ? (
        <>
          <NeedsYou needs={needs} />
          {town.camp ? null : <OffersPanel town={town} act={act} />}
          <TalkPanel town={town} />
        </>
      ) : null}
      {centre === "books" ? (
        <>
          <GuildRecord town={town} act={act} />
          <Accounts town={town} />
          <Memorial town={town} />
        </>
      ) : null}
    </>
  );

  const switchGame = (n: number, t: TownState) => {
    setGame({ slot: n, town: t });
    setDeferred(false);
    setMorning("");
    setIdle(false);
    setError(undefined);
    setWatching(false);
    toTop();
  };
  const empty = town.closed ? SLOTS.find(n => n !== slot && inspectSlot(n).state === "empty") : undefined;
  const menu = <MenuSaves render={(mode, close) => (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <Saves mode={mode} slot={slot} town={town}
        onSwitch={(n,t) => { switchGame(n,t); close(); }}
        onError={m => setError(m || undefined)} />
    </>
  )} />;
  if (town.closed || (crisis && !deferred)) return (
    <section className="town guild-end" aria-label="Guild record">
      {menu}
      {town.closed ? <GuildRecord town={town} act={act} onNew={empty === undefined ? undefined : () => {
        if (inspectSlot(empty).state === "empty") switchGame(empty, freshTown());
        else setError("This slot is occupied. Choose another under Menu → Load.");
      }} /> : <LastCall town={town} act={act} onContinue={() => setDeferred(true)} />}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
  return (
    <section
      className="town town-panes"
      aria-label="Town"
      onPointerDownCapture={(e) => busy(e.target)}
      onKeyDownCapture={(e) => busy(e.target)}
    >
      <div className="town-top">
        <TownBar
          town={town}
          act={act}
          idle={idle}
          onNextDay={() => {
            act((t) => {
              const tomorrow = rest(ix, t, heroNames);
              setMorning(overnight(ix, t, tomorrow));
              setIdle(true);
              return tomorrow;
            });
          }}
        />
        <div role="status" aria-atomic="true" className="morning-report">
          {morning && <span key={town.day}>{morning}</span>}
        </div>
        <Watch town={town} act={act}/>
        <ServicesLink town={town}/>
        {!town.camp&&!town.closed&&stalledWorkshops(ix,town).map(id=>
          <button key={id} className="link" onClick={()=>showFold("workshops","bench-"+id)}>
            {ix.building(id).name} · queue needs a worker
          </button>)}
        {town.reservation&&<button className="link" onClick={()=>showFold("buildings","town-services")}>
          Reserved gear · collect by day {town.reservation.until} or lose {town.reservation.deposit} gold
        </button>}
        {!town.camp && <GuildDesk town={town} act={act}/>}
        {!town.camp && <Briefing town={town} needs={needs} risk={risk}/>}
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
      <nav className="tabs town-tabs phone-tabs" aria-label="Town">
        {TABS.map((t) => tabButton(t, !watching && tab === t.id))}
      </nav>
      {menu}
      <EndingPanel town={town} />
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <BorrowedHair.Provider value={town.evenings?.wigs?.donors}>
      <div className="town-grid" key={slot}>
        {/* M9.22 (#122): each side pane shows one panel at a time. */}
        <div className="guild-column">
          {!watching && !crisis && <Tutorial key={slot} slot={slot} town={town} act={act} remember={advisor =>
            setGame(g => g.town === town ? { ...g, town: { ...town, advisor } } : g)
          } />}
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
                town.camp ? undefined : <PartyPanel town={town} act={act} onLaunch={launchParty} />
              }
              send={town.camp ? undefined : <SendButton town={town} onLaunch={launchParty} />}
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
            <Buildings town={town} act={act} />
            {town.camp ? null : <ResearchPanel town={town} act={act} />}
            {town.camp ? null : <WorkshopsPanel town={town} act={act} />}
          </FoldGroup>
        </div>
      </div>
      </BorrowedHair.Provider>
    </section>
  );
}

/**
 * The guild's store of materials (DESIGN.md §8) in the town bar (M9.00): an
 * icon and a count each, the name and what it's for on hover. Every material
 * is shown, so players learn what exists; shards only once one is found.
 */
function StoreChips({ town }: { town: TownState }) {
  const shown = materials.filter((m) => (!m.id.startsWith("shard-") && m.value > 0) || town.materials[m.id]);
  return (
    <span className="store-chips" aria-label="The guild's store">
      {shown.map((m) => {
        const n = town.materials[m.id] ?? 0;
        return (
          <span
            key={m.id}
            className={`material-chip${n ? "" : " none"}`}
            title={`${m.name}: ${m.blurb}`}
          >
            <ItemIcon id={m.id} size={20} />
            <strong>{n}</strong>
            <span className="sr-only"> {m.name.toLowerCase()}</span>
          </span>
        );
      })}
    </span>
  );
}

/** The guild's Renown (M8.19) in the town bar: the number, the rank, and what's next on hover. */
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
    <button className="link" title={title} onClick={() => showFold("hearthstone", "hearthstone-heading")}>
      Renown <strong>{town.renown}</strong>{" "}
      <span className="muted">({rank.name.toLowerCase()})</span>
    </button>
  );
}

export function TownBar({
  town,
  idle,
  onNextDay,
}: {
  town: TownState;
  act: Act;
  idle?: boolean;
  onNextDay: () => void;
}) {
  return (
    <div className="townbar">
      <div className="town-resources">
      <span>
        Day <strong>{town.day}</strong>
      </span>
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
      {town.folk.count || foodGrown(ix, town) ? (
        <span title="Townsfolk, and the food in store (M7.15)">
          Townsfolk <strong>{town.folk.count}</strong>/{housing(ix, town)}, food{" "}
          <strong>{town.folk.food}</strong>
        </span>
      ) : null}
      {town.camp ? <span>At the mining camp</span> : <RenownBadge town={town} />}
      <button type="button" className="link" title="See the forecast and defence upgrades"
        onClick={() => showFold("pit", "wall-plan")}>
        Defence <strong>{defence(ix, town, awaySet(town))}</strong>
      </button>
      {town.construction.length ? (
        <span
          title={town.construction
            .map((c) => `${ix.building(c.building).name}: ${c.daysLeft}d`)
            .join(", ")}
        >
          Under construction <strong>{town.construction.length}</strong>
        </span>
      ) : null}
      {town.damaged.length ? (
        <span className="damaged-note">{town.damaged.length} damaged</span>
      ) : null}
      <StoreChips town={town} />
      </div>
      <NextDay idle={!!idle} onNextDay={onNextDay} />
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
function NextDay({ idle, onNextDay }: { idle: boolean; onNextDay: () => void }) {
  return (
    <span className="next-day">
      <button
        type="button"
        className={`btn${idle ? " btn-idle" : ""}`}
        title={
          idle
            ? "Nothing done since the last day passed"
            : "Everyone at home heals, parties below carry on, night falls at the pit, and new recruits turn up"
        }
        onClick={async () => {
          if (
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
