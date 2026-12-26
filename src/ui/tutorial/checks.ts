/**
 * The tutorial's checks (content/tutorial.ts names them) and which step to
 * show. Pure: reads the town, never changes it.
 */
import { tutorialSteps, type TutorialCheck, type TutorialStep } from "../../content/tutorial";
import type { Index } from "../../sim/library";
import { inCampClass } from "../../sim/hero";
import { fitForPost, awaySet, type TownState } from "../../sim/town";

export const tutorialChecks: Record<TutorialCheck, (ix: Index, t: TownState) => boolean> = {
  gateStarted: (ix, t) => !!t.buildings.gate || t.construction.some(c => c.building === "gate") || t.gold < ix.building("gate").levels[0]!.cost || !!t.buildings.palisade,
  camp: (_, t) => !!t.camp,
  posted: (_, t) => {
    const away = awaySet(t);
    const home = t.roster.filter((h) => fitForPost(h, away)).length;
    const posted = new Set(Object.values(t.posts).flat()).size;
    return posted >= Math.min(t.buildings.gate || t.construction.some(c => c.building === "gate") ? 4 : 3, home);
  },
  dayPassed: (_, t) => t.day >= 2,
  campHeld: (_, t) => !t.camp,
  minersLeft: (ix, t) => !t.camp && t.roster.some((h) => !h.porter && inCampClass(ix, h)),
  trained: (ix, t) => {
    const heroes = t.roster.filter(h => !h.porter);
    return heroes.length > 0 && heroes.filter(h => !inCampClass(ix, h)).length >= Math.min(2, heroes.length);
  },
  freeHires: (_, t) => t.freeHires > 0,
  hasHeroes: (_, t) => t.roster.filter((h) => !h.porter).length >= 3,
  // Two or more heroes, or everyone who can go if fewer can (M9.21, #117):
  // miners still need a class, porters go with a party but don't count.
  partyPicked: (ix, t) => {
    const away = awaySet(t);
    const able = t.roster.filter(h => !h.porter && fitForPost(h, away) && !inCampClass(ix, h));
    return able.length > 0 && able.filter(h => t.party.includes(h.id)).length >= Math.min(2, able.length);
  },
  sent: (_, t) => t.outings.length > 0 || t.trips.length > 0,
  back: (_, t) => t.trips.length > 0,
  settled: (_, t) => !t.haul.length,
  promotionReady: (_, t) => !!pendingPromotion(t),
  promotionsDone: (_, t) => !pendingPromotion(t),
};

export function pendingPromotion(t: TownState) {
  const away = awaySet(t);
  return t.roster.find(h => !away.has(h.id) && h.levelUps.length);
}

/** Whether `step` still has something to show for this town. */
export function stepWanted(ix: Index, t: TownState, step: TutorialStep): boolean {
  const holds = (c: TutorialCheck) => tutorialChecks[c](ix, t);
  if (step.only && !holds(step.only)) return false;
  if (step.unless && holds(step.unless)) return false;
  if (step.until && holds(step.until)) return false;
  return true;
}

/**
 * The step to show, starting from `from` (an index into the steps): the first
 * one there or after that still applies. Steps.length when the tour is over.
 */
export function currentStep(
  ix: Index,
  t: TownState,
  from: number,
  steps: readonly TutorialStep[] = tutorialSteps,
): number {
  let i = Math.max(0, from);
  // Carry the guide across an early Hall opening or a skipped camp.
  if (steps === tutorialSteps && !t.camp)
    i = Math.max(i, steps.findIndex(s=>s.id==="camp-held"));
  // Returning successfully twice demonstrates the expedition loop.
  if(steps===tutorialSteps && i>0 && t.trips.length>=2){
    if(!pendingPromotion(t) && t.roster.some(h=>h.level>1))return steps.length;
    i=Math.max(i,steps.findIndex(s=>s.id==="watch-xp"));
  }
  // The player may have launched early or used a different route through camp.
  if (steps === tutorialSteps && i > 0 && i < steps.length) {
    if (t.outings.length || t.trips.length) i = Math.max(i, steps.findIndex(s => s.id === "away"));
    else if (t.camp) i = Math.min(i, steps.findIndex(s => s.id === "build"));
  }
  while (i < steps.length && !stepWanted(ix, t, steps[i]!)) i++;
  return i;
}
