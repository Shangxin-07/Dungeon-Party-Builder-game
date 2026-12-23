import type { Hero } from "../hero";
import type { Index } from "../library";
import { describeParty } from "../alignment";
import { partyCommand } from "../leadership";
import { note } from "../chronicle";
import { awaySet, readyAtHome, willDeal } from "./read";
import { edit, news } from "./internal";
import type { TownState } from "./state";

export type Outlook = "good" | "neutral" | "evil";
export const threshold = 3;
export type Reflection = {
  toward: Outlook;
  reasons: { day: number; why: string; disputed?: boolean }[];
};

// Count decisions, not kills or gold. A contrary experience removes one
// reason. A settled question stays on the card until the player answers.
export function lean(
  h: Hero,
  current: Reflection | undefined,
  toward: Outlook,
  day: number,
  why: string,
): Reflection | undefined {
  if (current && current.reasons.length >= threshold) return current;
  const next: Outlook = h.alignment === "neutral" ? toward : "neutral";
  if (toward === h.alignment || (current && current.toward !== next))
    return current && current.reasons.length > 1
      ? { ...current, reasons: current.reasons.slice(0, -1) }
      : undefined;
  return { toward: next, reasons: [...(current?.reasons ?? []), { day, why }] };
}
// A decision imposed by the guild can raise one question. It cannot
// repeatedly supply evidence or settle the question for the hero.
export function previewReason(t: TownState, h: Hero, toward: Outlook, why: string, disputed = false) {
  const rec = t.records[h.id];
  const old = rec?.reflection;
  if ((rec?.reflectAfter ?? 0) > t.day) return old;
  if (disputed && (old?.reasons.length ?? 0) > 0) return old;
  const change = lean(h, old, toward, t.day, why);
  if (disputed && change && change !== old) change.reasons[0]!.disputed = true;
  return change;
}
export function consider(t: TownState, h: Hero, toward: Outlook, why: string, disputed = false) {
  const rec = t.records[h.id];
  if (!rec || h.untrained || h.porter) return;
  const change = previewReason(t, h, toward, why, disputed);
  if (change === rec.reflection) return;
  if (!change) {
    delete rec.reflection;
    return;
  }
  rec.reflection = change;
  if (change.reasons.length === threshold) {
    news(t, h.name + " is reconsidering their alignment. Review their reasons in Roster.", "story");
    note(t, h.id, "I’m having second thoughts. " + why, false);
  }
}
export function tripOutlook(
  t: TownState,
  h: Hero,
  deeds?: import("../expedition").ExpeditionResult["deeds"],
) {
  if (!deeds || deeds.goodDeeds === deeds.evilDeeds) return;
  const good = deeds.goodDeeds > deeds.evilDeeds;
  consider(
    t,
    h,
    good ? "good" : "evil",
    "Trip " +
      t.records[h.id]!.trips +
      " · " +
      (deeds.memories?.[good ? "goodDeeds" : "evilDeeds"] ??
        (good ? "We chose to help." : "We put ourselves first.")),
  );
}
export function canReflect(t: TownState, h: Hero) {
  return (
    !t.closed &&
    !t.camp &&
    readyAtHome(h, awaySet(t)) &&
    t.records[h.id]?.reflection?.reasons.length === threshold
  );
}
export function resolveReflection(town: TownState, id: string, accept: boolean) {
  const hero = town.roster.find((x) => x.id === id);
  if (!hero || !canReflect(town, hero)) return town;
  const t = edit(town),
    h = t.roster.find((x) => x.id === id)!,
    rec = t.records[id]!;
  const was = h.alignment;
  if (accept) h.alignment = rec.reflection!.toward;
  const label = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  const words = accept
    ? "My alignment changed from " + label(was) + " to " + label(h.alignment) + "."
    : "I’ve thought it over. I’m still " + label(was) + ".";
  const decision = accept
    ? h.alignment === "good"
      ? "Next time someone needs help, I want to be the first to stop."
      : h.alignment === "evil"
        ? "I’m done paying for other people’s good intentions. I’ll take my cut."
        : was === "evil"
          ? "I don’t have to bloody like them to give them a fair deal."
          : "I can’t save everyone. Sometimes I have to get my own crew home."
    : was === "good"
      ? "I’d still stop to help. I know that much."
      : was === "evil"
        ? "I know what I’m worth. That hasn’t bloody changed."
        : "I’ll keep judging each job on its merits.";
  rec.reflectAfter = t.day + (accept ? 35 : 45);
  note(
    t,
    id,
    decision + " " + rec.reflection!.reasons.map((x) => "Day " + x.day + " · " + x.why).join(" "),
    true,
  );
  news(t, h.name + " · " + words, "story");
  delete rec.reflection;
  return t;
}
export function consequences(ix: Index, t: TownState, h: Hero, to: Outlook) {
  const after = { ...t, roster: t.roster.map((x) => (x.id === h.id ? { ...x, alignment: to } : x)) };
  const lines: string[] = [];
  for (const b of ix.lib.buildings)
    if (b.dealsWith && willDeal(ix, t, b.id) !== willDeal(ix, after, b.id))
      lines.push(
        b.name + (willDeal(ix, after, b.id) ? " will trade with us." : " will stop trading with us."),
      );
  const crews = [...t.parties.map(({ name, heroes, leader }) => ({ name, heroes, leader }))];
  const leaderFor = (ids: string[], leader?: string) =>
    partyCommand(
      ix,
      ids.flatMap((id) => t.roster.find((x) => x.id === id) ?? []),
      leader,
    ).leader?.id;
  const selected = leaderFor(t.party, t.leader);
  if (
    t.party.includes(h.id) &&
    !crews.some(
      (p) =>
        p.heroes.length === t.party.length &&
        p.heroes.every((id) => t.party.includes(id)) &&
        leaderFor(p.heroes, p.leader) === selected,
    )
  ) {
    crews.push({ name: "Selected party", heroes: t.party, leader: t.leader });
  }
  for (const crew of crews) {
    if (!crew.heroes.includes(h.id)) continue;
    const describe = (s: TownState) => {
      const members = crew.heroes.flatMap((id) => s.roster.find((x) => x.id === id) ?? []);
      const c = partyCommand(ix, members, crew.leader);
      return describeParty(ix, members) + " Command " + c.used + "/" + c.command;
    };
    const now = describe(t),
      next = describe(after);
    if (now !== next) lines.push(crew.name + " · " + now + " → " + next);
  }
  return lines;
}
