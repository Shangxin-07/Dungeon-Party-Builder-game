import { postSkill,practiceBonus } from "../progression";
import { note } from "../chronicle";
import { releaseCover } from "./folk";
/**
 * Posts round the pit and the opening (DESIGN.md §8). Heroes at home can be
 * put on a post (content/posts/): the barricade holds back what climbs out,
 * a lookout sees it coming, the salvage crew and the seam bring in materials
 * and gold. At the mining camp the posts are all there is, until the camp is
 * held and parties can go down.
 */
import { rollEncounter } from "../encounter";
import { rollLootTable } from "../loot";
import type { Index } from "../library";
import type { RaidReport } from "../raid";
import { createRng, type Rng } from "../rng";
import { type TownState, TownError } from "./state";
import { campNeeds, findHero, haulPrice, openPosts, postFolk, postWorkers } from "./read";
import { addMaterials, book, edit, listWords, news, roll, useMaterials } from "./internal";
import { materialsShort } from "./read";
import { leaveBench } from "./workshops";

/**
 * Put a hero on a post, or take them off (`postId` undefined). A hero holds
 * one post at a time. Heroes away on a trip keep their post for when they're back.
 */
export function assignPost(
  ix: Index,
  town: TownState,
  heroId: string,
  postId: string | undefined,
): TownState {
  const h = findHero(town, heroId);
  if (!h) throw new TownError("They aren't in the guild.");
  const t = edit(town);
  for (const id of Object.keys(t.posts)) {
    t.posts[id] = t.posts[id]!.filter((x) => x !== heroId);
    if (!t.posts[id]!.length) delete t.posts[id];
  }
  // One job at a time: a hero on a post isn't at a research desk (M7.07) or a bench (M7.14).
  if (t.research) t.research.desks = t.research.desks.filter((d) => d.hero !== heroId);
  leaveBench(t, heroId);
  if (!postId) return t;
  if(t.personal?.away.some(r=>r.id===heroId))throw new TownError(h.name+" is on leave.");
  const post = ix.post(postId);
  if (post.campOnly && !t.camp) throw new TownError(`${post.name} closed with the camp.`);
  if (h.porter && !post.porters)
    throw new TownError(`Porters don't stand at ${post.name.toLowerCase()}.`);
  const on = t.posts[postId] ?? [];
  if (on.length >= post.slots) throw new TownError(`${post.name} has no room for anyone else.`);
  t.posts[postId] = [...on, heroId];
  releaseCover(ix,t);
  return t;
}

/** Which post a hero is on, if any. */
export const postOf = (town: TownState, heroId: string): string | undefined =>
  Object.entries(town.posts).find(([, ids]) => ids.includes(heroId))?.[0];

/** Put whatever a loot roll found in town: materials to the store, coins to gold, gear to the store room. */
function bank(
  ix: Index,
  t: TownState,
  found: readonly string[],
  kind: "gathered" | "spoils",
): { materials: Record<string, number>; gold: number } {
  const materials: Record<string, number> = {};
  let gold = 0;
  for (const id of found) {
    const def = ix.item(id);
    if (def.slot === "material") materials[id] = (materials[id] ?? 0) + 1;
    else if (def.tags.includes("coins")) gold += haulPrice(ix, id, def.value);
    else t.stash.push(id);
  }
  addMaterials(t, materials);
  book(t, kind, gold);
  return { materials, gold };
}

/** A day's work on the posts that gather: each hero working one rolls its table. */
export function workPosts(ix: Index, t: TownState, away: ReadonlySet<string>): void {
  const found: string[] = [];
  for (const p of openPosts(ix, t)) {
    const crew = postWorkers(ix, t, p.id, away);
    const skill = postSkill[p.id];
    if(skill) for(const h of crew) {
      const log=h.practice??={};
      const days=log[skill]??0;
      if(days>=30) continue;
      log[skill]=days+1;
      if(practiceBonus(days+1)>practiceBonus(days))
        note(t,h.id,p.name+" · "+(days+1)+" shifts. +1 "+skill+".",false);
    }
    const workers = crew.length + postFolk(ix, t, p.id, away);
    for (const e of p.effects) {
      if (e.type !== "gather") continue;
      for (let i = 0; i < workers * e.rolls; i++)
        found.push(...roll(t, (rng) => rollLootTable(ix, e.loot, rng)));
    }
  }
  const got = bank(ix, t, found, "gathered");
  t.gathered = { day: t.day, ...got };
}

/** Fallen raiders drop materials (DESIGN.md §8): roll the spoils for each one killed. */
export function raidSpoils(ix: Index, t: TownState, raid: RaidReport): void {
  const table = ix.lib.town.raidSpoils;
  if (!raid.kills) return;
  // Which raiders fell isn't kept; the first ones in the list stand in for them.
  const dead = raid.raiders.slice(0, raid.kills);
  const found = roll(t, (rng) => dead.flatMap((id) => bodySpoils(ix, id, table, rng)));
  const got = bank(ix, t, found, "spoils");
  const words = spoilsWords(ix, got, found);
  if (words.length) news(t, `Picked off the dead raiders: ${listWords(words)}.`, "good");
}

/**
 * Monsters the defences held back die at the walls (M9.15). Most fall back
 * into the pit; the ones found at the foot of the wall are picked over like
 * dead raiders. `held` is how many the walls held; their kinds are rolled
 * from the overflow's level, as a raid's are. The rolls use their own stream
 * off the town's seed, so the rest of the night is unchanged.
 */
export function wallSpoils(ix: Index, t: TownState, held: number, level: number): void {
  const rules = ix.lib.town.wallSpoils;
  if (!rules || held <= 0) return;
  const rng = createRng((t.seed ^ Math.imul(t.day + 1, 0x9e3779b1) ^ 0x3a11b0d1) >>> 0);
  let bodies = 0;
  for (let i = 0; i < held; i++) if (rng.int(1, 100) <= rules.percent) bodies++;
  if (!bodies) return;
  const kinds: string[] = [];
  while (kinds.length < bodies) {
    const more = rollEncounter(ix, 1, rng, { level: Math.max(1, level) });
    if (!more.length) break;
    kinds.push(...more);
  }
  const dead = kinds.slice(0, bodies);
  const found = dead.flatMap((id) => bodySpoils(ix, id, ix.lib.town.raidSpoils, rng));
  const got = bank(ix, t, found, "spoils");
  const words = spoilsWords(ix, got, found);
  if (!words.length) return;
  const what =
    dead.length === 1 ? `a ${ix.monster(dead[0]!).name.toLowerCase()}` : `${dead.length} bodies`;
  news(t, `Found at the foot of the walls: ${what}, picked over for ${listWords(words)}.`, "good");
}

/**
 * What a dead monster leaves at the pit: a roll on the pit's spoils table,
 * and a roll on its own loot table keeping only materials and specimens.
 */
function bodySpoils(ix: Index, monsterId: string, table: string | undefined, rng: Rng): string[] {
  const out = table ? rollLootTable(ix, table, rng) : [];
  const own = ix.monster(monsterId).loot;
  if (own)
    for (const id of rollLootTable(ix, own, rng)) {
      const def = ix.item(id);
      if (def.slot === "material" || def.tags.includes("specimen")) out.push(id);
    }
  return out;
}

function spoilsWords(
  ix: Index,
  got: { materials: Record<string, number>; gold: number },
  found: readonly string[],
): string[] {
  const kept = found.filter((id) => {
    const def = ix.item(id);
    return def.slot !== "material" && !def.tags.includes("coins");
  });
  const counts = new Map<string, number>();
  for (const id of kept) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [
    ...Object.entries(got.materials).map(([id, n]) => `${n} ${ix.item(id).name.toLowerCase()}`),
    ...[...counts].map(([id, n]) => {
      const name = ix.item(id).name.toLowerCase();
      return n > 1 ? `${n} × ${name}` : `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`;
    }),
    ...(got.gold ? [`${got.gold} gold`] : []),
  ];
}

/**
 * Swap materials with the miners at the camp (content/opening.ts `trades`),
 * so bad luck in what the posts bring in can't stall the build.
 */
export function trade(ix: Index, town: TownState, index: number): TownState {
  if (!town.camp) throw new TownError("The miners only trade while the camp lasts.");
  const deal = ix.lib.opening.trades[index];
  if (!deal) throw new TownError("The miners don't make that swap.");
  const short = materialsShort(ix, town, deal.give);
  if (short) throw new TownError(`Not enough to swap: short of ${short}.`);
  const t = edit(town);
  useMaterials(t, deal.give);
  addMaterials(t, deal.get);
  return t;
}

/** The opening ends once everything in content/opening.ts `unlock` is built. */
export function checkCamp(ix: Index, t: TownState): void {
  if (!t.camp || campNeeds(ix, t).length) return;
  delete t.camp;
  t.guildOpened = t.day;
  // Camp-only posts close; whoever was on them is free again.
  for (const p of ix.lib.posts) if (p.campOnly) delete t.posts[p.id];
  t.stash.push(...ix.lib.opening.heldStash);
  news(
    t,
    "The camp is held. With a Guild Hall and walls round the pit, the guild can start sending parties down. " +
      "The road is safe again, and the guild's wagons bring proper kit to the store room. " +
      "The miners can put down their picks: choose each one's class on the roster.",
    "good",
  );
}

/** Take anyone who has left the guild off the posts. */
export function tidyPosts(t: TownState): void {
  for (const id of Object.keys(t.posts)) {
    t.posts[id] = t.posts[id]!.filter((x) => findHero(t, x));
    if (!t.posts[id]!.length) delete t.posts[id];
  }
}
