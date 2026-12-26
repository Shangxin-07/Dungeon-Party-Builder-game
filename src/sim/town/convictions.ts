import { verdictWords } from "./voice";
import type { Hero } from "../hero";
import type { Index } from "../library";
import { doubt } from "../priorities";
import { describeParty, alignmentFacts, type PartyAlignment } from "../alignment";
import { partyCommand } from "../leadership";
import { note } from "../chronicle";
import { awaySet, readyAtHome, willDeal } from "./read";
import { edit, news } from "./internal";
import type { TownState } from "./state";

export type Outlook = "good" | "neutral" | "evil";
export const threshold = 3;
export const settleDays = { change:35, stay:45 };
export type Verdict = { revisited?:number; day:number; from:string; considered:Outlook; accepted:boolean; reasons:Reflection["reasons"]; words:string };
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
  const last=rec.verdict;
  // One personal callback after settling in, even for someone who chose to stay.
  if(last && !disputed && last.revisited===undefined && t.day>=(rec.reflectAfter??0)) {
    last.revisited=t.day;
    const earlier=last.reasons.at(-1)?.why;
    const words=last.accepted ? "I changed my mind on day "+last.day+"." : "I stood by my answer on day "+last.day+".";
    note(t,h.id,words+(earlier?" I remember why. "+earlier:"")+" Today · "+why+
      (toward===h.alignment?" I’d give the same answer.":" I’m thinking it over again."),false);
  }
  const change = previewReason(t, h, toward, why, disputed);
  if (change === rec.reflection) return;
  if (!change) {
    delete rec.reflection;
    return;
  }
  if (!rec.reflection && last?.revisited!==t.day) note(t,h.id,doubt(h)+" "+why,false);
  rec.reflection = change;
  if (change.reasons.length === threshold) {
    news(t, h.name + " is reconsidering their alignment. Review their reasons in Roster.", "story");
    note(t, h.id, "I’m having second thoughts. " + why, false);
  }
}
// Only an established friend who comes back can soften an opposed split.
// Preserve the divided-party cost, command requirements and reactions to deeds.
export function crewOutlook(ix:Index, t:TownState|undefined, party:readonly Hero[], p:PartyAlignment, h:Hero, days:number) {
  const facts=alignmentFacts(ix,p,h,days);
  const bonds=t?.companions.bonds[h.id];
  const friend=(facts.alignmentClash || facts.goodEvilFriction) && bonds
    ? party.find(x=>x.id!==h.id && x.alignment!=="neutral" && x.alignment!==h.alignment &&
      bonds.some(b=>b.id===x.id && b.relationship==="friends"))
    : undefined;
  if(friend) {
    if(facts.alignmentClash) facts.alignmentClash--;
    else facts.goodEvilFriction--;
  }
  return {facts,friend};
}

type Trip = import("../expedition").ExpeditionResult;
export function tripOutlook(
  t:TownState, h:Hero, deeds?:Trip["deeds"],
  recovery?:Pick<Trip,"rescued"|"bodies">, civilian?:string,
) {
  const evidence=(kind:"goodDeeds"|"evilDeeds"|"compromise",words:string)=>{
    const actor=deeds?.actors?.[kind];
    if(!actor)return words; // Older outings did not record a leader for each event.
    if(actor.id===h.id)return "I led the party. "+words;
    const response=kind==="goodDeeds"?"It made me think about who we help.":
      kind==="evilDeeds"?"I went along with it. What does that make me?":"I can see why we took the middle road.";
    return "I followed "+actor.name+"’s lead. "+words+" "+response;
  };
  const helped:string[]=[];
  if(civilian) helped.push("We brought "+civilian+" back from the Diggings.");
  if(recovery?.rescued.length) helped.push("We rescued "+recovery.rescued.map(x=>x.name).join(", ")+".");
  if(recovery?.bodies.length) helped.push("We carried home the dead · "+recovery.bodies.map(x=>x.hero.name).join(", ")+".");
  // One recovery effort regardless of headcount. A selfish deed can offset it.
  const balance=(deeds?.goodDeeds??0)-(deeds?.evilDeeds??0)+(helped.length?1:0);
  if(!balance) {
    if(deeds?.compromise && !deeds.goodDeeds && !deeds.evilDeeds && !helped.length)
      consider(t,h,"neutral","Trip "+t.records[h.id]!.trips+" · "+evidence("compromise",deeds.compromise));
    return;
  }
  const good=balance>0;
  const kind=good?"goodDeeds":"evilDeeds";
  const event=deeds?.memories?.[kind];
  const memory=event&&evidence(kind,event);
  const why=good && helped.length ? helped.join(" ") : memory ?? (good?"We chose to help.":"We put ourselves first.");
  consider(t,h,good?"good":"evil","Trip "+t.records[h.id]!.trips+" · "+why);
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
  const decision = verdictWords(h,accept);
  rec.reflectAfter = t.day + (accept ? settleDays.change : settleDays.stay);
  rec.verdict = { day:t.day, from:was, considered:rec.reflection!.toward,
    accepted:accept, reasons:rec.reflection!.reasons, words:decision };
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
