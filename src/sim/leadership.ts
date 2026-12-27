/**
 * Leaders and command (M7.05, DESIGN.md §17.5). Each party has a leader, the
 * player's pick or else its best Leadership. The leader's Leadership sets
 * their command, and every other hero costs command by their alignment step
 * from the leader. Over command is allowed, but the party gets unruly: heroes
 * may ignore orders, or desert before a bad fight. Rules in
 * content/leadership.ts, traits in content/traits/.
 */
import type { LeaderEvent, TraitDef } from "../content/types";
import { steps } from "./alignment";
import { heroSheet, type Hero, type LeaderRecord } from "./hero";
import type { Index } from "./library";
import type { Rng } from "./rng";

/** A hero's Leadership skill, 0-100. */
export const leadershipOf = (ix: Index, h: Hero): number => heroSheet(ix, h).skills.leadership ?? 0;

/** The traits a hero carries as a leader (any no longer in the content are skipped). */
export function traitsOf(ix: Index, h: Hero): TraitDef[] {
  const out: TraitDef[] = [];
  for (const t of h.lead?.traits ?? []) {
    const def = ix.lib.traits.find((d) => d.id === t.id);
    if (def) out.push(def);
  }
  return out;
}

/** Trip history also credits leaders from saves made before M13.60. */
export function commandBreakdown(ix: Index, h: Hero) {
  const rules = ix.lib.leadership;
  const leadership = leadershipOf(ix, h);
  let base = 0;
  for (const row of rules.command) if (leadership >= row.from) base = row.command;
  const trips = h.lead?.trips ?? 0;
  const practice = rules.practice.filter(n => trips >= n).length;
  const nextPractice = rules.practice.find(n => trips < n);
  const courses = Math.max(0, Math.min(rules.courses.length, Math.trunc(h.lead?.courses ?? 0)));
  const perk = trips >= rules.practice[0]! && rules.commandPerks.some(id => h.perks.includes(id)) ? 1 : 0;
  const traits = traitsOf(ix,h).reduce((sum,t) => sum + (t.command ?? 0), 0);
  const total = Math.max(1, base + practice + courses + perk + traits);
  return { leadership, base, trips, practice, nextPractice, courses, perk, traits, total };
}

export function commandOf(ix: Index, h: Hero): number {
  return commandBreakdown(ix,h).total;
}

/** Command a hero costs under this leader: by alignment step (the leader costs nothing). */
export function commandCost(ix: Index, leader: Hero, h: Hero): number {
  if (h.id === leader.id) return 0;
  const rules = ix.lib.leadership;
  const step = Math.min(rules.alignCost.length - 1, steps(ix, leader.alignment, h.alignment));
  let cost = rules.alignCost[step]!;
  if (step >= 2)
    for (const t of traitsOf(ix, leader))
      if (t.farCost !== undefined) cost = Math.min(cost, t.farCost);
  return cost;
}

/** The party's natural leader: the best Leadership (the first listed on a tie). */
export function bestLeader(ix: Index, party: readonly Hero[]): Hero | undefined {
  let best: Hero | undefined;
  let value = -1;
  for (const h of party) {
    const v = leadershipOf(ix, h);
    if (v > value) [best, value] = [h, v];
  }
  return best;
}

/** The leader: the one picked, if they're in the party, else the natural leader. */
export function pickLeader(ix: Index, party: readonly Hero[], chosen?: string): Hero | undefined {
  return party.find((h) => h.id === chosen) ?? bestLeader(ix, party);
}

/** A party's command: who leads, how far it stretches, and how unruly everyone is. */
export interface Command {
  leader?: Hero;
  leadership: number;
  command: number;
  /** Command the party uses (porters cost nothing). */
  used: number;
  /** Command over, plus any unruliness from the leader's traits: 0 when all is well. */
  over: number;
  /** Each hero's command cost, by id. */
  costs: Record<string, number>;
  /** Each hero's chance to ignore an order at each order check, by id. */
  disobey: Record<string, number>;
  /** Each hero's chance to slip away before a fight that looks bad, by id. */
  desert: Record<string, number>;
  /** From the leader's traits: retreat this many HP percent sooner; extra morale loss percent. */
  retreatEarly: number;
  moraleLoss: number;
}

/** Work out a party's command (DESIGN.md §17.5). */
export function partyCommand(ix: Index, party: readonly Hero[], chosen?: string): Command {
  const rules = ix.lib.leadership;
  const leader = pickLeader(ix, party, chosen);
  const rating = leader && commandBreakdown(ix,leader);
  const out: Command = {
    leader,
    leadership: rating?.leadership ?? 0,
    command: rating?.total ?? 0,
    used: 0,
    over: 0,
    costs: {},
    disobey: {},
    desert: {},
    retreatEarly: 0,
    moraleLoss: 0,
  };
  if (!leader) return out;
  const traits = traitsOf(ix, leader);
  let unruly = 0;
  let desertBy = 1;
  for (const t of traits) {
    unruly += t.unruly ?? 0;
    desertBy *= t.desert ?? 1;
    out.retreatEarly += t.retreatEarly ?? 0;
    out.moraleLoss += t.moraleLoss ?? 0;
  }
  for (const h of party) {
    out.costs[h.id] = commandCost(ix, leader, h);
    out.used += out.costs[h.id]!;
  }
  out.over = Math.max(0, out.used - out.command) + unruly;
  for (const h of party) {
    if (h.id === leader.id || out.over <= 0) continue;
    const step = Math.min(2, steps(ix, leader.alignment, h.alignment));
    const base = out.over * (rules.disobey.stepFactor[step] ?? 1) * moraleFactor(ix, h);
    out.disobey[h.id] = Math.min(rules.disobey.maxChance, rules.disobey.perOver * base);
    const align = rules.desert.align[h.alignment] ?? 1;
    out.desert[h.id] = Math.min(
      rules.desert.maxChance,
      rules.desert.perOver * base * align * desertBy,
    );
  }
  return out;
}

/** Low morale makes a hero likelier to go their own way. */
function moraleFactor(ix: Index, h: Hero): number {
  const m = ix.lib.leadership.morale;
  return Math.max(m.min, Math.min(m.max, 1 + (m.at - h.morale) / m.at));
}

/** What a trip meant for its leader: events that may give a trait. */
export interface LeaderTrip {
  lostSomeone: boolean;
  bigWin: boolean;
  deserted: boolean;
  steadyReturn?: boolean;
  desertedUnderRelief?: boolean;
}

/**
 * After a trip the leader came home from (changes the hero): Leadership
 * from the trip, traits fading and new ones from what happened. Returns the
 * traits gained.
 */
export function afterLeading(
  ix: Index,
  leader: Hero,
  trip: LeaderTrip,
  day: number,
  party: string,
  rng: Rng,
): TraitDef[] {
  const rules = ix.lib.leadership;
  const lead: LeaderRecord = (leader.lead ??= { trips: 0, points: 0, streak: 0, traits: [] });
  const before = leadershipOf(ix, leader);
  lead.trips++;
  lead.points += rules.perTrip * (before >= rules.slowAbove ? rules.slowShare : 1);
  // Traits that fade count this trip off.
  for (const t of lead.traits) if (t.left !== undefined)
    t.left -= t.id==="doubted" && trip.steadyReturn ? 2 : 1;
  lead.traits = lead.traits.filter((t) => t.left === undefined || t.left > 0);

  const events: LeaderEvent[] = [];
  if (trip.lostSomeone) {
    lead.streak = 0;
    events.push("lostSomeone");
  } else if (!trip.deserted && !trip.desertedUnderRelief) {
    lead.streak++;
    if (lead.streak >= rules.streak) {
      lead.streak = 0;
      events.push("longStreak");
    }
  }
  if (trip.bigWin) events.push("bigWin");
  if (trip.deserted) events.push("deserted");

  return awardTraits(ix,lead,leader,events,day,party,rng);
}

export function doubtLeft(h:Hero) {
  return h.lead?.traits.find(t=>t.id==="doubted")?.left ?? 0;
}

/** An acting leader can earn back trust or lose it without a second trip of practice. */
export function reliefDesertion(ix:Index, hero:Hero, day:number, party:string, rng:Rng) {
  const record = hero.lead ??= {trips:0,points:0,streak:0,traits:[]};
  return awardTraits(ix,record,hero,["deserted"],day,party,rng);
}

export function steadyRelief(hero:Hero) {
  const doubt=hero.lead?.traits.find(t=>t.id==="doubted");
  if (!hero.lead || !doubt?.left) return;
  doubt.left--;
  if (!doubt.left) hero.lead.traits=hero.lead.traits.filter(t=>t!==doubt);
}

function awardTraits(ix:Index, lead:LeaderRecord, leader:Hero, events:LeaderEvent[], day:number, party:string, rng:Rng) {
  const rules=ix.lib.leadership;
  const gained: TraitDef[] = [];
  for (const ev of events) {
    if (!rng.chance(rules.traitChance[ev])) continue;
    const def = rollTrait(ix, leader, ev, rng);
    if (!def) continue;
    lead.traits = lead.traits.filter((t) => t.id !== def.id);
    lead.traits.push({ id: def.id, day, party, ...(def.trips ? { left: def.trips } : {}) });
    while (lead.traits.length > rules.maxTraits) lead.traits.shift();
    gained.push(def);
  }
  return gained;
}

/** A trait from this event, with odds shaped by the leader's alignment and motivation. */
function rollTrait(ix: Index, leader: Hero, ev: LeaderEvent, rng: Rng): TraitDef | undefined {
  const odds = ix.lib.traits
    .filter((t) => t.from === ev)
    .map((t) => ({
      t,
      w:
        t.weight *
        (t.alignments?.[leader.alignment] ?? 1) *
        (t.motivations?.[leader.motivation] ?? 1),
    }))
    .filter((x) => x.w > 0);
  const total = odds.reduce((s, x) => s + x.w, 0);
  if (!total) return undefined;
  let roll = rng.next() * total;
  return (odds.find((x) => (roll -= x.w) < 0) ?? odds.at(-1)!).t;
}

/** Capacity is independent of temporary unrest. Never describe Doubted as a smaller cap. */
export function commandIssue(c: Command, projected = false): string {
  const left = c.leader?.lead?.traits.find(t => t.id === "doubted")?.left;
  const excess = Math.max(0, c.used - c.command);
  return [
    excess ? (projected ? "would need " + excess + " more command" : excess + " over command") : "",
    c.over > excess ? "Doubted" + (left == null ? "" : " for " + left + (left === 1 ? " more trip" : " more trips")) +
      " (+" + (c.over - excess) + " unrest)" : "",
  ].filter(Boolean).join(" · ");
}

function percent(n: number) {
  return n > 0 && n < 0.001 ? "<0.1%" : Math.round(n * 1000) / 10 + "%";
}

export const rebuildAdvice = "To clear Doubted faster, lead at least one companion within command. Visit a room and complete the trip with everyone standing, no handover and no disobedience. This counts as two trips.";

export function groupRisk(c:Command) {
  const chance=1-Object.values(c.desert).reduce((stay,risk)=>stay*(1-risk),1);
  return "Chance someone deserts if all followers face a check together · " + percent(chance) + ".";
}

/** Checks run in marching order and stop after one desertion. These are per-check odds. */
export function commandWarnings(ix: Index, party: Hero[], chosen?: string): string[] {
  const c = partyCommand(ix, party, chosen);
  if (!c.leader || !c.over || party.length < 2) return [];
  const groups = new Map<string, string[]>();
  for (const h of party) {
    const chance = c.desert[h.id];
    if (!chance) continue;
    const key = percent(chance);
    groups.set(key, [...groups.get(key) ?? [], h.name]);
  }
  const alternative = party.map(h => partyCommand(ix, party, h.id))
    .filter(a => !a.over).sort((a,b) => b.command - b.used - (a.command - a.used))[0];
  const advice = alternative
    ? "Try " + alternative.leader!.name + " as leader (" + alternative.used + "/" + alternative.command + ") to remove this risk."
    : c.used > c.command ? "Try a smaller crew or another leader." : "Choose another leader. Reducing crew size alone won’t clear Doubted.";
  return [
    c.leader.name + " · Command " + c.used + "/" + c.command + " · " + commandIssue(c) +
      ". This crew is unruly. Heroes may ignore orders or desert and never return.",
    "Desertion per check · " + [...groups].map(([chance,names]) => names.join(", ") + " " + chance).join(" · "),
    groupRisk(c),
    "Before a variant, shard-bearer or fight at least " + percent(ix.lib.leadership.desert.badFight) +
      " of usual strength, each at-risk follower is checked once per trip. At most one leaves per fight. " +
      "Command refusal is checked once per follower per floor. " + advice,
    ...(doubtLeft(c.leader) ? [rebuildAdvice] : []),
  ];
}

/** Choose from those still on their feet. A named deputy takes precedence.
 * Otherwise minimise unrest, then favour spare command and Leadership.
 * An exact tie keeps marching order. */
export function successor(ix: Index, party: readonly Hero[], fallen: string, deputy?: string) {
  const standing = party.filter(h => h.id !== fallen && !h.porter && h.condition === "ok" && h.hp > 0);
  const appointed = standing.find(h => h.id === deputy);
  if (appointed) return partyCommand(ix, standing, appointed.id);
  return standing.map(h => partyCommand(ix, standing, h.id))
    .sort((a,b) => a.over - b.over ||
      (b.command - b.used) - (a.command - a.used) || b.leadership - a.leadership).at(0);
}

export function successionLine(c: Command) {
  return `${c.leader!.name} · Command ${c.used}/${c.command} · ${commandIssue(c,true) || "within command"}`;
}
