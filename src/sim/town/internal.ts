import {economyDay} from "./economy";
/**
 * Small helpers the town actions share: copy-on-write, news, the ledger, dice.
 * Not part of the town's public API (index.ts doesn't re-export them).
 */
import { EQUIP_SLOTS, type Hero } from "../hero";
import type { Index } from "../library";
import type { HaulItem } from "../loot";
import { createRng, type Rng } from "../rng";
import { type TownState, type LedgerKind, LEDGER_DAYS, type News, TownError } from "./state";
import { findHero, outingOf, roadDuty } from "./read";

/** How many lines of news the town keeps. */
export const NEWS_LENGTH = 32;

export function news(t: TownState, text: string, tone?: News["tone"], routine?:News["routine"]): void {
  // Routine stories are also recorded in diaries. Never coalesce transactions or danger.
  if(tone==="story" && t.news.some(n=>n.tone===tone && n.text===text && t.day-n.day<=1))return;
  t.news = [...t.news, { day: t.day, text, tone, ...(routine?{routine}:{}) }].slice(-NEWS_LENGTH);
}

/** Move gold in or out and write it in the accounts. */
export function book(t: TownState, kind: LedgerKind, amount: number, transfer?:"trade"|"personal"): void {
  if (!amount) return;
  const row=economyDay(t);
  if(kind==="localWork")row.fees+=amount;
  else if(transfer==="personal")row.otherPay-=amount;
  else if(transfer==="trade"||kind==="services"){
    if(amount>0)row.sales+=amount;
    else row.purchases-=amount;
  }else if(kind==="wages")row.wages-=amount;
  else if(kind==="shares")row.shares-=amount;
  else if(kind==="operations")row.upkeep-=amount;
  else if(kind==="gearRepairs"||kind==="repairs")row.repairs-=amount;
  else if(kind==="taxes")row.tax+=amount;
  else row.otherCash+=amount;
  t.gold += amount;
  const line = t.ledger.find((l) => l.day === t.day && l.kind === kind);
  if (line) line.amount += amount;
  else t.ledger.push({ day: t.day, kind, amount });
  t.ledger = t.ledger.filter((l) => l.day > t.day - LEDGER_DAYS);
}

/** Use up materials from the store (check materialsShort first). */
export function useMaterials(
  t: TownState,
  cost: Readonly<Record<string, number>> | undefined,
): void {
  for (const [id, n] of Object.entries(cost ?? {})) {
    const left = (t.materials[id] ?? 0) - n;
    if (left < 0) throw new TownError("Not enough materials.");
    if (left) t.materials[id] = left;
    else delete t.materials[id];
  }
}

/** Put materials in the store. */
export function addMaterials(t: TownState, found: Readonly<Record<string, number>>): void {
  for (const [id, n] of Object.entries(found)) if (n) t.materials[id] = (t.materials[id] ?? 0) + n;
}

/** Take the next random roll from the town's seed. */
export function roll<T>(town: Pick<TownState,"seed">, use: (rng: Rng) => T): T {
  const rng = createRng(town.seed);
  const out = use(rng);
  town.seed = rng.int(0, 2 ** 31 - 1);
  return out;
}

/**
 * Deep enough copy that actions can change the copy freely. Trip reports and
 * the hidden results (and parties as they left) of parties still out are never
 * changed once written, and they're most of the town's size, so the copy
 * shares them instead of cloning them every action. Never change them in place:
 * write a new report or outing field instead.
 */
export function edit(town: TownState): TownState {
  const { trips, lastTrip, outings, visitArchive, replayArchive } = town;
  // Placeholders keep every key where it was, so saves come out the same.
  const out = structuredClone({
    ...town,
    ...(replayArchive ? {replayArchive:undefined}:{}),
    ...(visitArchive ? {visitArchive:undefined}:{}),
    ...(trips ? { trips: [] } : {}),
    ...(lastTrip ? { lastTrip: undefined } : {}),
    ...(outings
      ? { outings: outings.map((o) => ({ ...o, result: null!, party: [], porterParty: [] })) }
      : {}),
  });
  // Closed histories are append-only. Share their arrays until a new batch is archived.
  if(visitArchive)out.visitArchive=visitArchive;
  if(replayArchive)out.replayArchive=replayArchive;
  if (trips) out.trips = [...trips];
  if (lastTrip) out.lastTrip = lastTrip;
  outings.forEach((o, i) => {
    const copy = out.outings[i]!;
    copy.result = o.result;
    copy.party = o.party;
    copy.porterParty = o.porterParty;
  });
  return out;
}

/** A hero at home, for the player's actions: those out in the dungeon can't be touched. */
export function hero(town: TownState, id: string): Hero {
  const h = findHero(town, id);
  if (!h) throw new TownError("No such hero in the guild.");
  if(town.personal?.away.some(r=>r.id===id))throw new TownError(h.name+" is on leave.");
  if(roadDuty(town,id))throw new TownError(h.name+" is away overland.");
  const out = outingOf(town, id);
  if (out) throw new TownError(`${h.name} is away with ${out.name}.`);
  return h;
}

export function takeFromStash(town: TownState, itemId: string): void {
  const i = town.stash.indexOf(itemId);
  if (i < 0) throw new TownError("That isn't in the store room.");
  town.stash.splice(i, 1);
}

export const listWords = (items: string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : (items[0] ?? "");

/** A hero's gear as items lying where they fell: it goes back to the store room, not the Market. */
export function gearOf(ix: Index, h: Hero): HaulItem[] {
  const ids = [
    ...EQUIP_SLOTS.map((s) => h.equipment[s]).filter((id): id is string => !!id),
    ...h.pack,
  ];
  return ids.map((id) => {
    const v = ix.item(id).value;
    return { item: id, value: v, estimate: v, keep: true, owner: h.name };
  });
}
