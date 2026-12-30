import {nextPlan} from "./lifePlans";
import { legacy, storyKey } from "./leaveStories";
import type { Hero } from "../hero";
import type { TownState } from "./state";
import type { Purpose, Personal } from "./leave";
import { pageant, revisit } from "./people";
import { openVisit, sawPageant, visits } from "./visitHistory";
import { household, markKin } from "./origins";
import { episodes, origins, draw } from "./episodes";
import { preoccupied } from "./mood";
import { readyAtHome, awaySet } from "./read";
function relatives(t: TownState, h: Hero) {
  const f = household(t, h.id)!;
  return Object.keys(f.kin).filter(
    (role) =>
      f.kin[role]!.state === "alive" &&
      (f.members.length === 1 || !["brother", "sister"].includes(role)),
  );
}

export const fullyQualified = (t: TownState, h: Hero) =>
  (t.records[h.id]?.qualifications?.length ?? 0) >= episodes.exam.length;
export function nextScene(t: TownState, h: Hero, kind: Purpose) {
  const size = episodes[kind].length;
  const done = t.records[h.id]?.qualifications ?? [];
  const counts = (t.sceneCounts ??= {});
  if (kind === "pastime") {
    if (revisit(visits(t, h.id), t.day, t)) return pageant;
    const at = origins.indexOf(h.backstory);
    if (at >= 0 && !counts["origin-day/" + at]) {
      counts["origin-day/" + at] = 1;
      return at;
    }
    // Preserve the original four-card draw for the pageant. Already seen
    // pageants now draw from the common pool instead of always sending
    // somebody skating. Extra pastimes cannot crowd out the child's debut.
    if (origins.length + draw(t, "leave-pastime", 4) === pageant && !sawPageant(t, h.id))
      return pageant;
    const shared = origins.length + draw(t, "shared-pastime", size - origins.length - 1);
    return shared < pageant ? shared : shared + 1;
  }
  const index = draw(t, "leave-" + kind, size);
  if (kind === "friend") {
    // A friend's first wedding and bakery opening are not repeatable errands.
    const previous = visits(t, h.id);
    for (let i = 0; i < size; i++) {
      const slot = (index + i) % size;
      const key = legacy.friend[slot]!;
      if ((key !== "wedding" && key !== "bakery") || !previous.some((v) => storyKey(v) === key))
        return slot;
    }
    return index;
  }
  for (let i = 0; i < size; i++) if (!done.includes((index + i) % size)) return (index + i) % size;
  return index;
}

export function schedule(t: TownState, p: Personal, away: ReturnType<typeof awaySet>) {
  if (!p.need && t.day >= p.next) {
    // Store the opening choice across mornings with no eligible speaker.
    const opening = ["family", "friend", "exam", "friend", "pastime"] as const;
    // Store a future opportunity, so waiting a day or reloading cannot reroll it.
    if (p.serial > 0) p.nextFamilySlot ??= Math.max(5, p.serial) + draw(t, "family-window", 9);
    const ordinary = ["friend", "exam", "pastime"] as const;
    const lastEmergency = Math.max(
      p.lastEmergency ?? -100,
      ...(t.families ?? []).flatMap((f) =>
        Object.values(f.kin).map((k) =>
          k.state === "alive" || k.state === "missing" || k.state === "unconfirmed"
            ? -100
            : (k.day ?? -100),
        ),
      ),
    );
    const recent = (id: string) => p.requests?.[id]?.at(-1)?.day ?? -100;
    const debut =
      p.serial === 0 && t.day < 25
        ? ordinary[((t.sceneCounts ??= {})["opening-kind"] ??= draw(t, "opening", ordinary.length))]
        : undefined;
    const first =
      debut ?? opening[p.serial] ?? (p.serial >= p.nextFamilySlot! ? "family" : "friend");
    const start = p.serial > 4 && first !== "family" ? (t.sceneCounts?.["ordinary-next"] ?? 0) : -1;
    const order: Purpose[] =
      start < 0
        ? [first, ...ordinary.filter((k) => k !== first)]
        : ordinary.map((_, i) => ordinary[(start + i) % ordinary.length]!);
    // Use an ordinary opening. Leave emergencies and existing follow-ups alone.
    if(first!=="family" && t.day>=60 && !p.following && t.day-(t.sceneCounts?.planDay??0)>=24){
      const choices=t.roster.flatMap(h=>{
        if(!readyAtHome(h,away)||h.untrained||preoccupied(t,h)||(t.records[h.id]?.trips??0)<6||
          t.day-recent(h.id)<12||t.day-(t.sceneCounts?.["rest/"+h.id]??0)<12||
          t.day-(p.visits[h.id]?.pastime??0)<24)return [];
        const pick=nextPlan(t,h,visits(t,h.id));
        return pick?[{h,...pick}]:[];
      });
      const pick=choices.sort((a,b)=>a.due-b.due||recent(a.h.id)-recent(b.h.id))[0];
      if(pick){
        const {h,personId,plan}=pick;
        p.need={id:h.id,kind:"pastime",plan,personId,due:t.day+4,next:t.day,later:0,
          phrasing:draw(t,"leave-words/"+h.alignment,5)};
        openVisit(t,p,p.need);
        (t.sceneCounts??={}).planDay=t.day;
        t.sceneCounts["plan/"+plan.key]=t.day;
        p.serial++;
        return {h,q:p.need};
      }
    }
    for (const kind of order) {
      if (kind === "family" && (t.day < 25 || t.day - lastEmergency < 45)) continue;
      const eligible = t.roster.filter(
        (h) =>
          h.id !== p.following?.id &&
          readyAtHome(h, away) &&
          !h.untrained &&
          !h.porter &&
          !preoccupied(t, h) &&
          t.day - (t.sceneCounts?.["rest/" + h.id] ?? -12) >= 12 &&
          t.day - (p.visits[h.id]?.[kind] ?? -100) >= (kind === "family" ? 60 : 24) &&
          (t.records[h.id]?.trips ?? 0) >= 3 &&
          (kind !== "exam" || !fullyQualified(t, h)) &&
          (kind !== "family" ||
            (relatives(t, h).length > 0 &&
              household(t, h.id)!.members.every(
                (id) =>
                  t.day - (p.visits[id]?.family ?? -100) >= 90 &&
                  t.day - (t.sceneCounts?.["quiet/" + id] ?? -100) >= 90,
              ))),
      );
      const oldest = Math.min(...eligible.map((h) => recent(h.id)));
      const waiting = eligible.filter((h) => recent(h.id) === oldest);
      const h = waiting.length ? waiting[p.serial % waiting.length] : undefined;
      if (h) {
        const kin = relatives(t, h);
        const relative = kind === "family" ? kin[p.serial % kin.length] : undefined;
        if (relative) {
          p.lastEmergency = t.day;
          markKin(t, h.id, relative, "dying");
        }
        p.need = {
          id: h.id,
          kind,
          scene: nextScene(t, h, kind),
          phrasing: kind === "family" ? undefined : draw(t, "leave-words/" + h.alignment, 5),
          relative,
          due: t.day + 4,
          next: t.day,
          later: 0,
        };
        openVisit(t, p, p.need);
        if (kind !== "family")
          (t.sceneCounts ??= {})["ordinary-next"] =
            (ordinary.indexOf(kind) + 1 + (draw(t, "ordinary-order", 6) % 2)) % ordinary.length;
        if (first === "family" || p.serial === 0)
          p.nextFamilySlot = p.serial + 5 + draw(t, "family-window", 9);
        p.serial = p.serial === 0 && kind !== "family" ? 5 : p.serial + 1;
        return { h, q: p.need };
      }
    }
  }
}
