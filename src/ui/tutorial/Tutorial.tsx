import { createPortal } from "react-dom";
import { Badge } from "../town/Alignment";
import { Investigations } from "./Investigations";
import {pendingInvestigations} from "../../sim/town/investigations";
import {LeaveChoice,LetterChoice} from "../town/TimeOff";
import {useAdvancedTraining,setAdvancedTraining} from "../town/Training";
import {trainMiners} from "../../sim/town";
import {openInbox} from "./Inbox";
import {category,inboxSummary,mailbox,mailLine,speakerName} from "./mail";
import type { Act } from "../town/shared";
import { deadline } from "./conversations";
import { eveningDue, deferEvening, chooseEvening, pauseReason } from "../../sim/town/evenings";
import { GuildBook, Farewell } from "./GuildBook";
import { Reply } from "../town/Companions";
import { useEffect, useMemo, useRef, useState } from "react";
import { AdvisorPortrait, Portrait } from "../art/Portrait";
import { morningMessages, ledgerFor, note, type Ledger, type Speech } from "./conversations";
import { readStored, writeStored } from "../stored";
import { showFold } from "../Fold";
import { tutorialSteps, type TutorialStep } from "../../content/tutorial";
import type { TownState } from "../../sim/town";
import { guide } from "./guide";
import { revealFold } from "../Fold";
import { ix } from "../game";
import { currentStep, tutorialChecks } from "./checks";
import {
  loadProgress,
  onRestartTutorial,
  progressFor,
  saveProgress,
  type TutorialProgress,
} from "./progress";

type Box = { top: number; left: number; width: number; height: number };

const PAD = 6;


/** The element a step outlines: the first match that's actually on screen. */
function findTarget(step: TutorialStep): HTMLElement | undefined {
  const sel = step.target ?? (step.fold ? `[aria-labelledby='${step.fold}-heading']` : undefined);
  if (!sel) return undefined;
  for (const el of document.querySelectorAll<HTMLElement>(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return undefined;
}

/**
 * Where a step's target is on screen. `box` is the part of it that can be
 * seen: cut to any scrolling pane it sits in and to the window, so a tall
 * panel's outline doesn't spill over its neighbours. When it's been scrolled
 * out of sight (M9.20, issue #114) there's no box; `away` then says which way
 * it went and gives a thin strip along that edge of the pane or window, so the
 * callout can wait there and offer to bring it back.
 */
type Seen = { box?: Box; away?: { dir: "up" | "down"; edge: Box } };

function seenBox(el: HTMLElement): Seen {
  const r = el.getBoundingClientRect();
  let top = Math.max(r.top, 0);
  let left = Math.max(r.left, 0);
  let bottom = Math.min(r.bottom, window.innerHeight);
  let right = Math.min(r.right, window.innerWidth);
  // The clip that hides the target: its innermost scrolling pane, or the window.
  let clip: Box = { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight };
  let found = false;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o !== "auto" && o !== "scroll" && o !== "hidden") continue;
    const c = p.getBoundingClientRect();
    if (!found) {
      clip = { top: c.top, left: c.left, width: c.width, height: c.height };
      found = true;
    }
    top = Math.max(top, c.top);
    left = Math.max(left, c.left);
    bottom = Math.min(bottom, c.bottom);
    right = Math.min(right, c.right);
  }
  if (bottom - top >= 4 && right - left >= 4)
    return { box: { top, left, width: right - left, height: bottom - top } };
  const ctop = Math.max(clip.top, 0);
  const cbottom = Math.min(clip.top + clip.height, window.innerHeight);
  const cleft = Math.max(clip.left, 0);
  const cwidth = Math.min(clip.left + clip.width, window.innerWidth) - cleft;
  if (cwidth < 4 || cbottom - ctop < 4) return {};
  const dir = r.top >= cbottom - 4 ? "down" : "up";
  const edgeTop = dir === "down" ? cbottom - 40 : ctop;
  return { away: { dir, edge: { top: edgeTop, left: cleft, width: cwidth, height: 40 } } };
}

const sameBox = (a?: Box, b?: Box): boolean =>
  a === b ||
  (!!a &&
    !!b &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height);

const sameSeen = (a?: Seen, b?: Seen) =>
  a === b ||
  (!!a &&
    !!b &&
    sameBox(a.box, b.box) &&
    a.away?.dir === b.away?.dir &&
    sameBox(a.away?.edge, b.away?.edge));

type Mode = "Guided" | "Advisory" | "Silent";
const MODE = "dpb-ui-advisor";
const CHAT = "dpb-ui-chatter";

export function Tutorial({ town, act, remember,slot,inactive,host }: { host?:HTMLElement|null; inactive?:boolean; slot:number; town: TownState; act: Act; remember: (book: Ledger) => void }) {
  const [stored, setStored] = useState(()=>loadProgress(slot));
  const [mode, setMode] = useState<Mode>(() => {
    const pref = readStored(MODE+"-"+slot) ?? readStored(MODE);
    return pref === "Silent" || pref === "Advisory" ? pref :
      stored?.off || (!stored && town.day > 1) ? "Advisory" : "Guided";
  });
  const advanced=useAdvancedTraining();
  const [chatter,setChatter] = useState(readStored(CHAT) !== "off");
  const speakerBox=useRef<HTMLElement>(null);
  const evening=town.evenings?.pending;
  const unavailable=evening && pauseReason(town,evening);
  const outstanding=town.companions.requests.filter(q=>!q.answered).length;
  const [panel,setPanel] = useState<"investigations"|"journal"|"requests"|"options">();
  const [selected,select] = useState<string>();
  const [pinned,pin] = useState<string>();
  const [hidden,hide] = useState(false);
  const [open,expand] = useState(false);
  const book = ledgerFor(town);
  const progress = progressFor(stored, {day:town.day,seed:book.seed});
  const changeMode = (m: Mode, restart=false) => {
    setMode(m);
    writeStored(MODE+"-"+slot,m);
    setPanel(undefined);
    select(undefined);
    pin(undefined);
    expand(false);
    hide(false);
    if (m === "Guided") save({seed:book.seed,step:restart ? 0 : progress?.step ?? 0,off:false});
  };
  useEffect(() => onRestartTutorial(() => changeMode("Guided",true)), [book.seed]);
  const index = mode === "Guided" && progress && !progress.off ? currentStep(ix, town, progress.step) : undefined;
  const base = index === undefined ? undefined : tutorialSteps[index];
  // Stay quiet between the first debrief and an actual promotion.
  const [moving, setMoving] = useState(false);
  const hint = base && base.id !== "watch-xp" ? guide(ix, town, base) : undefined;
  const worker = hint?.moveSalvager;
  useEffect(() => { if (!worker) setMoving(false); }, [worker]);
  const tour = hint && moving && worker ? {
    ...hint, fold: "posts", target: "#post-salvage",
    title: "Move a salvager",
    text: "Under Salvage crew, click stand down beside " + worker + " or another fit miner. This frees them without dismissing them.",
    todo: "Then choose them under Work the seam.",
  } : hint;
  const messages = useMemo(()=>morningMessages(ix,town).filter(m=>chatter||m.priority!=="chatter"),[town,chatter]);
  const mail=mailbox(ix,town);
  const {tasks,paused,unread}=mail;
  const queue: Speech[] = tour ? [
    ...messages.filter(m=>m.priority==="urgent"),
    {id:"tour",priority:"guide",title:tour.title,text:tour.text},
    ...messages.filter(m=>m.priority!=="urgent")
  ] : [...messages];
  if (!queue.some(m=>!m.hero)) queue.push({id:"quiet",priority:"guide",title:"The ledger is clear",
    text:"Nothing pressing just now. Check your orders and the lookout before nightfall."});
  const first = queue[0]!;
  const urgent = first.priority==="urgent";
  const chosen = queue.find(m=>m.id===selected);
  const fixed = queue.find(m=>(m.hero?.id ?? "advisor")===pinned);
  const current = chosen ?? (urgent || first.id.startsWith("crew-exit-") ? first : fixed ?? first);
  const task=[...tasks,...paused].find(d=>d.m.id===current.id);
  const lane = queue.filter(m => category(m) === category(current) && (m.id !== "quiet" || m === current));
  const pos = lane.indexOf(current);
  const hero = current.hero;
  const exit=town.companions.exits?.find(x=>current.id==="crew-exit-"+x.hero.id+"-"+x.day);
  const retiredAdvisor=town.settlement?.retired.find(r=>r.role==="Advisor")?.hero;
  const name = speakerName(town,current);
  const line = { ...mailLine(town,current),id:current.id==="tour" ? "tour-"+tour?.id : current.id };
  const pending=pendingInvestigations(town);
  const tucked = hidden || (mode==="Silent" && !open && !urgent);
  // Outside the Guild the speaker is hidden. Keep the current objective
  // reachable without automatically switching destinations under the player.
  const compact = inactive && host && !tucked && tour;
  const step = compact || (current.id==="tour" && !tucked && !panel ? tour : undefined);
  const browse = (id?: string) => {
    select(id);
    expand(true);
    hide(false);
    setPanel(undefined);
  };
  useEffect(()=>{
    if (first.priority==="urgent" || first.id.startsWith("crew-exit-")) setPanel(undefined);
    if (first.priority==="urgent" || (first.id.startsWith("crew-exit-") && mode!=="Silent") || (!pinned && (first.priority==="story"||first.investigation) && mode!=="Silent")) {
      select(undefined);
      hide(false);
    }
  },[first.id]);
  useEffect(()=>{ if (!pinned) { select(undefined); expand(false); } },[town.day]);
  useEffect(()=>{
    if (!inactive && !tucked && !panel && current.id!=="quiet") remember(note(book,line));
  },[line.id,line.title,tucked,panel,inactive]);
  useEffect(()=>{
    if(panel==="requests" && !outstanding) setPanel(undefined);
  },[outstanding,panel]);
  useEffect(()=>{if(speakerBox.current) speakerBox.current.scrollTop=0;},[current.id,panel]);
  useEffect(()=>{
    const review=()=>{if(evening)browse("evening-"+evening.day);};
    window.addEventListener("dpb-review-evening",review);
    return ()=>window.removeEventListener("dpb-review-evening",review);
  },[evening]);
  useEffect(()=>{
    const read=(e:Event)=>{
      const id=(e as CustomEvent<string>).detail;
      pin(undefined);
      browse(id||advisor?.id);
      requestAnimationFrame(()=>{
        speakerBox.current?.focus({preventScroll:true});
        speakerBox.current?.scrollIntoView({block:"nearest"});
      });
    };
    window.addEventListener("dpb-letter",read);
    return ()=>window.removeEventListener("dpb-letter",read);
  });
  const reveal = () => {
    if (step?.fold && step.target!==".next-day") revealFold(step.fold, step.building && "building-" + step.building);
  };

  const save = (p: TutorialProgress) => {
    saveProgress(p,slot);
    setStored(p);
  };
  // Keep what's stored in step with what's shown (new game, steps done, the end).
  useEffect(() => {
    if (!progress || mode!=="Guided") return;
    if (index !== undefined && index>=tutorialSteps.length) changeMode("Advisory");
    const want: TutorialProgress =
      index === undefined
        ? progress
        : index >= tutorialSteps.length
          ? { ...progress, step: 0, off: true }
          : { ...progress, step: index };
    if (
      !stored ||
      want.step !== stored.step ||
      want.off !== stored.off ||
      want.seed !== stored.seed
    )
      save(want);
  });

  useEffect(()=>{ if (tour) hide(false); },[tour?.id]);
  // Returning from Town to a particular landmark should not redirect to the guide.
  const wasInactive=useRef(inactive);
  // Each new step: open its panel (switching tab) and bring its target into view.
  useEffect(() => {
    const resuming=wasInactive.current;
    wasInactive.current=inactive;
    if (!step || inactive || resuming || tucked) return;
    reveal();
    let tries = 0;
    let frame = requestAnimationFrame(function look() {
      const el = findTarget(step);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
      else if (tries++ < 20) {
        if (tries === 2) reveal();
        frame = requestAnimationFrame(look);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [step?.id, step?.fold, step?.target, tucked, inactive]);

  // Follow the target as the page scrolls, resizes and redraws.
  const [seen, setSeen] = useState<Seen>({});
  const seenRef = useRef<Seen>(undefined);
  useEffect(() => {
    if (!step || inactive) return;
    let frame = 0;
    const tick = () => {
      const el = findTarget(step);
      const next = el ? seenBox(el) : {};
      if (!sameSeen(next, seenRef.current)) {
        seenRef.current = next;
        setSeen(next);
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [step?.id, step?.fold, step?.target, inactive]);

  const { box, away } = step && !inactive ? seen : {};
  const bringBack = () => {
    if (!step) return;
    if (inactive) {setPanel(undefined); browse("tour");}
    reveal();
    requestAnimationFrame(() => requestAnimationFrame(() =>
      findTarget(step)?.scrollIntoView({ behavior: "smooth", block: "center" })));
  };
  const waiting = step?.until && !tutorialChecks[step.until](ix, town);
  const last = index === tutorialSteps.length - 1;
  const next = () => {
    if (step?.id === "build" && town.camp) hide(true);
    else if (progress && index!==undefined) save({ ...progress, step: index + 1 });
  };
  const cycle = (delta:number) => {
    pin(undefined);
    browse(lane[(pos+delta+lane.length)%lane.length]!.id);
  };
  const toggle = (p:typeof panel) => {setPanel(panel===p?undefined:p); hide(false); expand(true);};
  const advisor = queue.find(m=>!m.hero && m.priority==="guide") ?? queue.find(m=>!m.hero);
  const controls = step && <div className="row-buttons">
    {worker && <button className="btn small" onClick={()=>setMoving(!moving)}>{moving?"Back to saving":"Show me how"}</button>}
    {(step.fold || step.target) && <button className={"btn small"+(waiting?" btn-main":"")} onClick={bringBack}>
      {guideAction(step)}
    </button>}
    {step.offerHall && <button className="btn small"
      onClick={()=>showFold("buildings","building-guild-hall")}>Check Guild Hall</button>}
    <button className={waiting?"link small":"btn small btn-main"} onClick={next}>
      {waiting ? step.id==="build" ? "Guide me after camp" : "Skip step" :
       last ? "Finish" : step.id==="again" && !tutorialChecks.promotionReady(ix,town) ? "Guide me at level-up" : "Next"}
    </button>
    <button className="link small" onClick={()=>changeMode("Advisory")}>End tour</button>
  </div>;
  if (compact && host) return createPortal(<section className="first-delve" aria-label="First expedition guide">
    <div aria-live="polite"><strong>{compact.title}</strong><p>{compact.text}</p></div>
    {controls}
  </section>,host);
  const speaker = hero?.id ?? "advisor";
  return (
    <>
      {box ? (
        <div
          className="tut-ring"
          aria-hidden="true"
          style={{
            top: box.top - PAD,
            left: box.left - PAD,
            width: box.width + PAD * 2,
            height: box.height + PAD * 2,
          }}
        />
      ) : away ? (
        <div
          className={`tut-away tut-away-${away.dir}`}
          aria-hidden="true"
          style={{ top: away.edge.top, left: away.edge.left, width: away.edge.width }}
        >
          {away.dir === "down" ? "↓" : "↑"}
        </div>
      ) : null}
      <section tabIndex={-1} ref={speakerBox} className={"speaker" + (current.major?" moment":"") + (tucked ? " compact" : "")} aria-label="Guild conversations">
        <div className="speaker-head">
          <button className="speaker-face" title={tucked ? "Listen" : "Next conversation"}
            aria-label={tucked ? "Listen to "+name : "Next conversation"}
            onClick={()=>tucked ? browse(current.id) : cycle(1)}>
            {hero ? <Portrait hero={hero} size={96}/> : retiredAdvisor ? <Portrait hero={retiredAdvisor} size={96}/> : <AdvisorPortrait seed={book.seed} name={name}/>}
          </button>
          <div className="speaker-name">
            <strong>{name}</strong> {hero&&<Badge hero={hero}/>}
            <span className="muted">{hero ? ix.cls(hero.classId).name + " · L" + hero.level + " · " + hero.morale + " morale" :
              town.camp ? "Camp clerk" : "Guild Advisor"}</span>
            {!panel&&task&&<strong className="mail-deadline">{deadline(town.day,task)}</strong>}
            {" "}<button className="link small" onClick={()=>openInbox(tasks.length?"Decisions":unread.length?"Stories":paused.length?"Paused":"Advice")}>
              Inbox · {inboxSummary(mail)}
            </button>
          </div>
          <button className="link small" onClick={()=>tucked ? browse(current.id) : hide(true)}>
            {tucked ? "Listen ("+queue.length+")" : "Hide"}</button>
        </div>
        {!tucked && <>
          <div className="speaker-bubble">
            {panel==="investigations"?<>
              <button className="link" onClick={()=>setPanel(undefined)}>Back to advisor</button>
              <Investigations town={town} act={act}/>
            </>:panel==="journal" || panel==="requests" ?
              <GuildBook act={act} key={panel} town={town} requests={panel==="requests"} close={()=>setPanel(undefined)}/> : panel==="options" ? <>
              <strong>How can I help?</strong>
              <p>Guided walks you through the first delve. Advisory offers suggestions. Silent waits for you, except in danger.</p>
              <div className="speaker-nav">{(["Guided","Advisory","Silent"] as const).map(m=>
                <button key={m} aria-pressed={mode===m} onClick={()=>changeMode(m)}>{m}</button>)}</div>
              <div><label><input type="checkbox" checked={advanced} onChange={e=>setAdvancedTraining(e.target.checked)}/> Advanced training · assign stat points manually</label></div>
              <label><input type="checkbox" checked={chatter} onChange={()=>{writeStored(CHAT,chatter?"off":"on");setChatter(!chatter);}}/> Incidental chatter</label>
            </> : <>
              {!current.investigation&&<><strong className={current.priority==="urgent"?"warn":""}>{current.title}</strong>
              <p className={current.letter||current.leave?"ledger-page":undefined}>{current.text}</p></>}
              {(!panel && !hero && tutorialChecks.minersLeft(ix,town) && (step?.target?.includes(".train-box") || current.id==="first" || step?.id==="party")) &&
                <button className="btn small" onClick={()=>act(t=>trainMiners(ix,t))}>Pick for me · train remaining miners</button>}
              {exit && <Farewell card={exit}/>}
              {step ? <>
                {waiting && step.todo && <p className="tut-todo">{step.todo}</p>}
                {controls}
              </> : current.trailId?<Investigations town={town} act={act} trailId={current.trailId}/> :
              current.investigation?<>
                <Investigations town={town} act={act} floor={current.investigation.floor}/>
                <button className="btn small" onClick={()=>toggle("investigations")}>Review investigations</button>
                <button className="link small" onClick={()=>{remember(note(book,line,true));select(undefined);pin(undefined);}}>Remind me later</button>
              </> : current.leave&&hero?<LeaveChoice town={town} h={hero} act={act} q={current.leave}/> :
              current.letter?<LetterChoice town={town} act={act} card={current.letter}/> :
              current.evening && evening ? <>
                <div className="muted small">No penalty for passing</div>
                {evening.choices.map((label,i)=>
                  <button className="btn small" style={{display:"block",whiteSpace:"normal",textAlign:"left",marginTop:5}}
                    key={i} disabled={!!unavailable || (i===0 && town.gold<(evening.cost??0))}
                    onClick={()=>{act(t=>chooseEvening(ix,t,evening.day,i));select(undefined);pin(undefined);}}>
                    {label}{i===2 && evening.kind==="tavern" && hero?.alignment==="neutral" && town.outings.length>0 &&
                      " · Falling barrels risk +10 fatigue for a returning hero"}</button>)}
                {!unavailable&&town.day<eveningDue(evening)&&<button className="link small" onClick={()=>{
                  act(t=>deferEvening(t,evening.day));select(undefined);pin(undefined);
                }}>Later · tomorrow</button>}
              </> : current.request ? <Reply gold={town.gold} q={current.request} act={act} portrait/> : <div className="row-buttons">
                {current.action && <button className="btn btn-main small" onClick={()=>{
                  const a=current.action!;
                  showFold(a.fold,a.target);
                }}>{current.action.label}</button>}
                {current.id!=="quiet" && !task && <button className="link small" onClick={()=>{
                  remember(note(book,line,true)); select(undefined);pin(undefined);
                }}>{current.priority==="story"?"Got it":"Dismiss"}</button>}
              </div>}
            </>}
          </div>
            {!panel && <div className="speaker-nav">
              <button aria-label="Previous message" disabled={lane.length<2} onClick={()=>cycle(-1)}>‹</button>
              <span>{category(current)} {pos+1}/{lane.length}</span>
              <button aria-label="Next message" disabled={lane.length<2} onClick={()=>cycle(1)}>›</button>
              <button aria-pressed={pinned===speaker} onClick={()=>pin(pinned===speaker ? undefined : speaker)}>
                {pinned===speaker ? "Unpin" : "Pin"}</button>
            </div>}
          <div className="speaker-tools">
            <button className="link" onClick={()=>{pin(undefined);browse(advisor?.id);}}>Advisor</button>
            {evening && queue.some(m=>m.evening) && (!current.evening||panel) && <button className="link" onClick={()=>browse("evening-"+evening.day)}>Town event</button>}
            {(outstanding>0 || panel==="requests") && <button className="link" onClick={()=>toggle("requests")}>{panel==="requests"?"Back":"Promises"}</button>}
            {(pending>0||panel==="investigations")&&<button className="link" onClick={()=>toggle("investigations")}>{panel==="investigations"?"Back":"Investigations"}</button>}
            <button className="link" onClick={()=>toggle("journal")}>{panel==="journal"?"Back":"Journal"}</button>
            <button className="link" onClick={()=>toggle("options")}>{panel==="options"?"Back":mode+" ⚙"}</button>
          </div>
        </>}
      </section>
    </>
  );
}


function guideAction(step:TutorialStep) {
  if(step.target===".next-day")return "Find Next day";
  switch(step.fold){
    case "recruits":return "Meet recruits";
    case "posts":return "View posts";
    case "roster":return "View roster";
    case "party":return step.target==="#party-kit"?"Review kit":step.target===".party-orders"?"View orders":"Review departure";
    case "back":return step.target==="#settle-haul"?"Review haul":"Read report";
    default:return "Show me";
  }
}
