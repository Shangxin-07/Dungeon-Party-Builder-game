/**
 * The first-delve tutorial (M9.14): a glowing outline round part of the town
 * screen and a callout beside it, one step at a time (content/tutorial.ts).
 * It never blocks the screen: everything stays clickable, and the callout can
 * be tucked away to a small tab while a long step (like building) plays out.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
const GAP = 12;
const WIDTH = 340;
/** Narrower than this, the callout docks to the bottom of the screen. */
const PHONE = 700;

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

/**
 * Where the callout goes: beside a target in a side pane, else below it if it
 * fits, else above, else pinned to the bottom of the screen.
 */
function placeCallout(box: Box | undefined, height: number): React.CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw < PHONE) return { left: 8, right: 8, bottom: 8 };
  if (!box) return { left: Math.max(8, (vw - WIDTH) / 2), top: Math.max(8, vh / 2 - height / 2) };
  const top = Math.min(Math.max(8, box.top), vh - height - 8);
  if (box.width < vw / 2) {
    if (box.left + box.width + PAD + GAP + WIDTH < vw - 8)
      return { left: box.left + box.width + PAD + GAP, top };
    if (box.left - PAD - GAP - WIDTH > 8) return { left: box.left - PAD - GAP - WIDTH, top };
  }
  const left = Math.min(Math.max(8, box.left), vw - WIDTH - 8);
  const below = box.top + box.height + PAD + GAP;
  if (below + height < vh - 8) return { left, top: below };
  const above = box.top - PAD - GAP - height;
  if (above > 8) return { left, top: above };
  return { left, bottom: 8 };
}

export function Tutorial({ town }: { town: TownState }) {
  const [stored, setStored] = useState(loadProgress);
  useEffect(() => onRestartTutorial(() => setStored(loadProgress())), []);
  const progress = progressFor(stored, town);
  const index = progress && !progress.off ? currentStep(ix, town, progress.step) : undefined;
  const base = index === undefined ? undefined : tutorialSteps[index];
  // Stay quiet between the first debrief and an actual promotion.
  const [moving, setMoving] = useState(false);
  const hint = base && base.id !== "watch-xp" ? guide(ix, town, base) : undefined;
  const worker = hint?.moveSalvager;
  useEffect(() => { if (!worker) setMoving(false); }, [worker]);
  const step = hint && moving && worker ? {
    ...hint, fold: "posts", target: "#post-salvage",
    title: "Move a salvager",
    text: "Under Salvage crew, click stand down beside " + worker + " or another fit miner. This frees them without dismissing them.",
    todo: "Then choose them under Work the seam.",
  } : hint;
  const reveal = () => {
    if (step?.fold) revealFold(step.fold, step.building && "building-" + step.building);
  };

  const save = (p: TutorialProgress) => {
    saveProgress(p);
    setStored(p);
  };
  // Keep what's stored in step with what's shown (new game, steps done, the end).
  useEffect(() => {
    if (!progress) return;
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

  const [tucked, setTucked] = useState(false);
  useEffect(() => setTucked(false), [step?.id]);
  // Each new step: open its panel (switching tab) and bring its target into view.
  useEffect(() => {
    if (!step) return;
    if (tucked) return;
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
  }, [step?.id, step?.fold, step?.target, tucked]);

  // Follow the target as the page scrolls, resizes and redraws.
  const [seen, setSeen] = useState<Seen>({});
  const seenRef = useRef<Seen>(undefined);
  useEffect(() => {
    if (!step) return;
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
  }, [step?.id, step?.fold, step?.target]);

  const calloutRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(180);
  useLayoutEffect(() => {
    const h = calloutRef.current?.offsetHeight;
    if (h && h !== height) setHeight(h);
  });

  if (!progress || !step || index === undefined) return null;
  const { box, away } = seen;
  const bringBack = () => {
    reveal();
    requestAnimationFrame(() => requestAnimationFrame(() =>
      findTarget(step)?.scrollIntoView({ behavior: "smooth", block: "center" })));
  };
  const waiting = step.until && !tutorialChecks[step.until](ix, town);
  const last = index === tutorialSteps.length - 1;
  const next = () => {
    if (step.id === "build" && town.camp) setTucked(true);
    else save({ ...progress, step: index + 1 });
  };
  const off = () => save({ ...progress, off: true });

  if (tucked)
    return (
      <button
        type="button"
        className="tut-tab"
        title="Show the tutorial"
        onClick={() => setTucked(false)}
      >
        Tutorial: <strong>{step.title}</strong>
        {waiting && step.todo ? <span className="muted"> · {step.todo}</span> : null}
      </button>
    );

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
      <div
        ref={calloutRef}
        className="tut-callout"
        role="dialog"
        aria-label={`Tutorial: ${step.title}`}
        style={placeCallout(box ?? away?.edge, height)}
      >
        <div className="tut-head">
          <strong>{step.title}</strong>
          <button
            type="button"
            className="link small"
            title="Tuck the tutorial away for now"
            onClick={() => setTucked(true)}
          >
            Hide
          </button>
        </div>
        <p>{step.text}</p>
        {waiting && step.todo ? <p className="tut-todo">{step.todo}</p> : null}
        {worker && (
          <button type="button" className="btn small tut-back" onClick={() => setMoving(!moving)}>
            {moving ? "Back to saving" : "Show me how"}
          </button>
        )}
        {away || (!box && step.fold) ? (
          <button type="button" className="btn small tut-back" onClick={bringBack}>
            {away ? "Scroll back to it" : "Show me"}
          </button>
        ) : null}
        <div className="tut-buttons">
          {waiting ? (
            <button type="button" className="btn" onClick={next}>
              {step.id === "build" ? "Guide me after camp" : "Skip step"}
            </button>
          ) : (
            <button type="button" className="btn btn-main" onClick={next}>
              {last ? "Finish" : step.id === "again" && !tutorialChecks.promotionReady(ix, town) ? "Guide me at level-up" : "Next"}
            </button>
          )}
          <button type="button" className="link small" onClick={off}>
            Turn off tutorial
          </button>
        </div>
      </div>
    </>
  );
}
