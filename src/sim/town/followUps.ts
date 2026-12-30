import {DAYS_PER_YEAR} from "./year";
import type { TownState } from "./state";
import type { Need, Personal } from "./leave";
import { revisit, pageant, type Visit } from "./people";
import { storyKey } from "./leaveStories";
import { details } from "./civilians";
import { visits, openVisit } from "./visitHistory";
import { preoccupied } from "./mood";
import { readyAtHome, type awaySet } from "./read";

export type FollowUp = {
  event: "bells" | "wrist" | "heart" | "graduation" | "frame" | "anniversary" | "loaf";
  previous?: "wrist" | "heart";
  day: number;
  decision: "granted" | "missed" | "offered";
};

// Only resolved, first-hand records can start another episode.
function next(t: TownState, history: readonly Visit[], away: ReadonlySet<string>) {
  const seen = new Set(history.map((v) => v.follow?.event));
  const candidates: { source: Visit; event: FollowUp["event"] | "encore"; due: number }[] = [];
  const show = revisit(history, t.day, t);
  if (show) {
    const source = history.find(
      (v) => v.personId === show.personId && storyKey(v) === "pageant-tree",
    )!;
    if (t.day >= source.day + 42)
      candidates.push({ source, event: "encore", due: source.day + 42 });
  }
  const lastChild = new Map<string, Visit>();
  for (const v of history) {
    if (
      v.personId &&
      storyKey(v) === "pageant-tree" &&
      (v.outcome === "missed" || (v.outcome === "granted" && v.returned !== undefined))
    )
      lastChild.set(v.personId, v);
  }
  for (const v of history) {
    if (v.personId) {
      const person=t.people?.[v.personId];
      if (!person || person.absence) continue;
      // A busy birthday can push graduation past recruitment. A graduate
      // still on the roster can invite their sponsor once they're home.
      if (person.joined && (storyKey(v)!=="pageant-tree" || away.has(person.id) ||
          !t.roster.some(h=>h.id===person.id&&h.condition==="ok"))) continue;
    }
    if (v.follow?.event==="graduation" && v.personId && t.people?.[v.personId]?.life &&
        (v.outcome==="missed" || (v.outcome==="granted" && v.returned!==undefined))) {
      const due=(v.returned??v.day)+30;
      if(t.day>=due && t.day<=due+90 &&
          !history.some(other=>other.personId===v.personId && other.follow?.event==="frame"))
        candidates.push({source:v,event:"frame",due});
      continue;
    }
    if (
      (v.follow && v.follow.event !== "wrist" && v.follow.event !== "heart") ||
      !(v.outcome === "missed" || (v.outcome === "granted" && v.returned !== undefined))
    )
      continue;
    const key = storyKey(v),
      life = v.personId ? t.people?.[v.personId]?.life : undefined;
    function add(event: FollowUp["event"], due: number) {
      if (!seen.has(event) && t.day >= due) candidates.push({ source: v, event, due });
    }
    if (key === "bells" && v.returned && v.letter) {
      const due = (v.letterDay ?? v.returned + 6) + 22;
      if (t.day <= due + 30) add("bells", due);
    }
    if (!life) continue;
    const age = details(t, life).age;
    if (
      key === "pageant-tree" &&
      v.personId &&
      lastChild.get(v.personId) === v &&
      (v.encore || age >= 13)
    ) {
      if (age < 13) add("wrist", v.day + 60);
      if (age >= 15 && age < 18) add("heart", Math.max(v.day + 90, life.born + 15 * DAYS_PER_YEAR));
      if (age === 18) add("graduation", Math.max(v.day + 120, life.born + 18 * DAYS_PER_YEAR));
    }
    if (key === "wedding" && t.day <= v.day + DAYS_PER_YEAR + 30) add("anniversary", v.day + DAYS_PER_YEAR);
    if (key === "bakery" && v.returned) add("loaf", v.returned + 45);
  }
  return candidates.sort((a, b) => a.due - b.due)[0];
}

export function followRequest(t: TownState, p: Personal, away: ReturnType<typeof awaySet>) {
  if (p.following || t.day - (p.lastFollow ?? -10) < 7) return;
  const candidates = t.roster.flatMap((h) => {
    if (
      p.need?.id === h.id ||
      h.porter ||
      h.untrained ||
      !readyAtHome(h, away) ||
      preoccupied(t, h) ||
      t.day - (t.sceneCounts?.["rest/" + h.id] ?? -12) < 12
    )
      return [];
    const history = visits(t, h.id);
    if (!history.length || t.day - history.at(-1)!.day < 12) return [];
    const due = next(t, history, away);
    return due ? [{ h, ...due }] : [];
  });
  const pick = candidates.sort((a, b) => a.due - b.due)[0];
  if (!pick) return;
  const { h, source, event } = pick;
  const q: Need = {
    id: h.id,
    kind: source.kind === "friend" ? "friend" : "pastime",
    storyId: storyKey(source),
    path: source.path??(source.alternate?1:0),
    personId: source.personId,
    scene: event === "encore" ? pageant : undefined,
    follow:
      event === "encore"
        ? undefined
        : {
            event,
            previous:
              source.follow?.event === "wrist" || source.follow?.event === "heart"
                ? source.follow.event
                : undefined,
            day: source.day,
            decision: source.offered
              ? "offered"
              : source.outcome === "missed"
                ? "missed"
                : "granted",
          },
    due: t.day + 4,
    next: t.day,
    later: 0,
    phrasing: p.serial % 5,
  };
  p.following = q;
  p.lastFollow = t.day;
  openVisit(t, p, q);
  return { h, q };
}
