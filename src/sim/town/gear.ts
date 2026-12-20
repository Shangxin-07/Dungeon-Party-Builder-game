/**
 * Kitting heroes out: equipping, packing and formation rows.
 */
import type { Row } from "../../content/types";
import { cantOffhand, EQUIP_SLOTS, heroSheet, type EquipSlot, type Hero } from "../hero";
import type { Index } from "../library";
import { type TownState, TownError } from "./state";
import { shopStock, buyPrice } from "./read";
import { book, edit, hero, takeFromStash } from "./internal";

/**
 * Give a hero their class's usual kit (content/classes/*.ts startingKit):
 * from the store room first, then, if `buy`, from the Market while the gold
 * lasts. Replace makeshift camp gear only when the real kit is available.
 * Keep other equipment, including custom loadouts and loot.
 */
export function kitOut(ix: Index, town: TownState, heroId: string, buy = true): TownState {
  return fillKit(ix, edit(town), heroId, buy);
}

/**
 * Pack the next party's usual supplies (playtest 2026-12-19): only the
 * potions and bandages in each class's kit that a hero isn't carrying, from
 * the store room first, then bought while the gold lasts. Gear stays as it is.
 * The send dialog offers this, so a crew sent from file doesn't go down empty.
 */
export function packSupplies(ix: Index, town: TownState): TownState {
  return town.party.reduce((t, id) => fillKit(ix, t, id, true, true), edit(town));
}

// Work on a single private copy for the whole party, even for a large save.
function fillKit(ix: Index, t: TownState, heroId: string, buy: boolean, packOnly = false): TownState {
  const h = hero(t, heroId);
  const stock = shopStock(ix, t);
  const pack = [...h.pack];
  for (const id of ix.cls(h.classId).startingKit) {
    const item = ix.item(id);
    const slot = item.slot as EquipSlot;
    const wearable = (EQUIP_SLOTS as readonly string[]).includes(item.slot);
    if (packOnly && wearable) continue;
    if (wearable) {
      const old = h.equipment[slot];
      if (old && (t.camp || old === id || !ix.item(old).tags.includes("makeshift"))) continue;
    } else if (pack.includes(id)) {
      pack.splice(pack.indexOf(id), 1);
      continue;
    }
    if (!wearable && h.pack.length >= heroSheet(ix, h).derived.carrySlots) continue;
    if (!t.stash.includes(id)) {
      // Nothing is bought at the mining camp: its gold is for the build.
      if (!buy || t.camp || !stock.includes(id) || t.gold < buyPrice(item)) continue;
      book(t, "bought", -buyPrice(item));
      t.stash.push(id);
    }
    if (wearable) equipFromStash(ix, t, h, id, slot);
    else packFromStash(ix, t, h, id);
  }
  if (packOnly) return t;
  // At the mining camp (DESIGN.md §8) there's no proper kit: whoever is left
  // with empty hands takes something makeshift from the store room, a ranged
  // one for the back row.
  for (const slot of EQUIP_SLOTS) {
    if (h.equipment[slot]) continue;
    const spare = t.stash
      .map((id) => ix.item(id))
      .filter((i) => i.slot === slot && i.tags.includes("makeshift"))
      .sort(
        (a, b) =>
          Number(!!b.ranged === (h.row === "back")) - Number(!!a.ranged === (h.row === "back")),
      )[0];
    if (spare) equipFromStash(ix, t, h, spare.id, slot);
  }
  return t;
}

/** Use the same stock and purse in formation order for the preview and the action. */
export function kitParty(ix: Index, town: TownState, buy = true): TownState {
  return town.party.reduce((t, id) => fillKit(ix, t, id, buy), edit(town));
}

/**
 * Put an item from the store room on a hero. Whatever they had goes back.
 * `to: "offhand"` puts a weapon in the off hand (M9.04), for heroes whose
 * class can dual-wield it; a two-handed (ranged) weapon sends it back.
 */
export function equip(
  ix: Index,
  town: TownState,
  heroId: string,
  itemId: string,
  to?: EquipSlot,
): TownState {
  const item = ix.item(itemId);
  const slot = (to ?? item.slot) as EquipSlot;
  if (!(EQUIP_SLOTS as readonly string[]).includes(item.slot))
    throw new TownError("That can't be worn or wielded.");
  if (slot !== item.slot) {
    const why =
      slot === "offhand" ? cantOffhand(ix, hero(town, heroId), itemId) : "It doesn't go there.";
    if (why) throw new TownError(why);
  }
  const t = edit(town);
  return equipFromStash(ix, t, hero(t, heroId), itemId, slot);
}

/** Follow a scout's main hand until the player chooses a formation. */
export function positionScout(ix:Index,h:Hero){
  if(h.classId!=="scout"||h.manualRow)return;
  const id=h.equipment.weapon;
  h.row=!id||ix.item(id).ranged?"back":"front";
}

function equipFromStash(ix: Index, t: TownState, h: Hero, itemId: string, slot: EquipSlot) {
  const item = ix.item(itemId);
  takeFromStash(t, itemId);
  const old = h.equipment[slot];
  if (old) t.stash.push(old);
  h.equipment[slot] = itemId;
  if(slot==="weapon")positionScout(ix,h);
  // A bow or crossbow takes both hands: the off-hand blade goes back.
  const off = h.equipment.offhand;
  if (slot === "weapon" && item.ranged && off && ix.item(off).slot === "weapon") {
    t.stash.push(off);
    delete h.equipment.offhand;
  }
  return keepHpInBounds(ix, t, h);
}

/** Weapons in the store room this hero could carry in the off hand (M9.04). */
export const offhandChoices = (ix: Index, town: TownState, h: Hero): string[] =>
  town.stash.filter((id) => ix.item(id).slot === "weapon" && !cantOffhand(ix, h, id));

export function unequip(ix: Index, town: TownState, heroId: string, slot: EquipSlot): TownState {
  const t = edit(town);
  const h = hero(t, heroId);
  const old = h.equipment[slot];
  if (!old) return town;
  t.stash.push(old);
  delete h.equipment[slot];
  if(slot==="weapon")positionScout(ix,h);
  return keepHpInBounds(ix, t, h);
}

/** Gear can change max HP and mana; don't leave a hero above their new max. */
export function keepHpInBounds(ix: Index, t: TownState, h: Hero): TownState {
  const d = heroSheet(ix, h).derived;
  h.hp = Math.min(h.hp, d.maxHp);
  h.mana = Math.min(h.mana, d.mana);
  return t;
}

/** Hand a consumable from the store room to a hero to carry. */
export function packItem(ix: Index, town: TownState, heroId: string, itemId: string): TownState {
  if (ix.item(itemId).slot !== "consumable") throw new TownError("Only supplies go in packs.");
  const t = edit(town);
  return packFromStash(ix, t, hero(t, heroId), itemId);
}

function packFromStash(ix: Index, t: TownState, h: Hero, itemId: string) {
  if (h.pack.length >= heroSheet(ix, h).derived.carrySlots)
    throw new TownError(`${h.name}'s pack is full.`);
  takeFromStash(t, itemId);
  h.pack.push(itemId);
  return t;
}

export function unpackItem(_ix: Index, town: TownState, heroId: string, index: number): TownState {
  const t = edit(town);
  const h = hero(t, heroId);
  const [item] = h.pack.splice(index, 1);
  if (item) t.stash.push(item);
  return t;
}

export function setRow(_ix: Index, town: TownState, heroId: string, row: Row): TownState {
  const t = edit(town);
  const h=hero(t,heroId);
  h.row=row;
  h.manualRow=true;
  return t;
}
