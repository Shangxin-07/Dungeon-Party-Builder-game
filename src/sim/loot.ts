/**
 * Loot and appraisal (DESIGN.md §5, §11). Loot tables are content; this rolls
 * them, rolls each find's real value, and works out what the party *thinks*
 * it's worth. The better the party's best appraiser, the closer the guess.
 */
import type { ItemDef } from "../content/types";
import type { Index } from "./library";
import { pickWeighted, type Rng } from "./rng";

/** Something the party is carrying home. */
export interface HaulItem {
  fieldFind?: boolean;
  item: string;
  /** What it will really sell for. */
  value: number;
  /** What the party's best appraiser thinks it's worth. */
  estimate: number;
  /** Recovered kit or spare supplies: it goes back in the store room instead of being sold. */
  keep?: boolean;
  /** Whose it was, for recovered gear ("Bram's Sword"). */
  owner?: string;
  /** Came out of a hidden cache (M6), for the guild's tally. */
  hidden?: boolean;
}

/** How far off a guess can be with Appraisal 0 (±90%). Shrinks to 0 at Appraisal 100. */
const WORST_GUESS = 0.9;

/** Roll a loot table. Returns item ids (rolls that found nothing are left out). */
export function rollLootTable(ix: Index, tableId: string, rng: Rng): string[] {
  const table = ix.lootTable(tableId);
  const found: string[] = [];
  const rolls = rng.int(table.rolls[0], table.rolls[1]);
  for (let i = 0; i < rolls; i++) {
    const entry = pickWeighted(rng, table.entries);
    if (entry.item) found.push(entry.item);
  }
  return found;
}

/** The real value of one find. */
export function rollValue(def: ItemDef, rng: Rng, depth?: number, opening = false): number {
  if (!def.valueRange) return def.value;
  const [low, high] = def.valueRange;
  if (depth !== 1 ||
      !(def.tags.includes("valuable") || def.tags.includes("unidentified")))
    return rng.int(low, high);

  // The Diggings already have a smaller range. Keep ordinary rolls intact
  // and taper only the premium above the midpoint, once per actual find.
  const top = low + Math.round((high - low) / 3);
  const value = rng.int(low, top);
  if (opening) return value;
  const premium = Math.max(0, value - (top + low) / 2);
  return value - Math.round(premium * 0.35);
}

/** Discount only freshly dug treasure. Coins, gear and recovered property retain face value. */
export function treasureValue(def: ItemDef, value: number, floor: number) {
  if (!def.tags.some(tag => tag === "valuable" || tag === "unidentified")) return value;
  const rate = floor === 3 ? 0.81 : floor === 4 ? 0.93 : floor === 5 ? 0.95 : 1;
  return Math.round(value * rate);
}

/** An appraiser's guess at a value. Always at least 1. */
export function appraise(value: number, appraisal: number, rng: Rng): number {
  const spread = WORST_GUESS * (1 - Math.min(100, Math.max(0, appraisal)) / 100);
  return Math.max(1, Math.round(value * (1 + (rng.next() * 2 - 1) * spread)));
}

export const itemSize = (def: ItemDef): number => def.size ?? 1;

/** Estimated value per carry slot: what the party uses to decide what to keep. */
export const worthPerSlot = (ix: Index, h: HaulItem): number =>
  h.estimate / itemSize(ix.item(h.item));
