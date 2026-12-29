import {retail} from "./demand";
import {carryItem,historyKey} from "./itemHistory";
/**
 * Kitting heroes out: equipping, packing and formation rows.
 */
import type { Row } from "../../content/types";
import { cantOffhand, EQUIP_SLOTS, heroSheet, type EquipSlot, type Hero } from "../hero";
import type { Index } from "../library";
import { type TownState, TownError } from "./state";
import { awaySet, retainerBill, owedTotal, shopStock, buyPrice } from "./read";
import { book, edit, hero, takeFromStash } from "./internal";

/** Supply eligible heroes once each, without buying or changing equipment. */
export function packFromStores(ix:Index,town:TownState,ids:readonly string[]){
  if(town.camp||town.closed)throw new TownError("Requires an active guild.");
  const t=edit(town);
  const away=awaySet(t);
  for(const id of new Set(ids)){
    const h=t.roster.find(x=>x.id===id);
    if(!h||h.porter||h.untrained||away.has(id))throw new TownError("Review who is available to pack.");
    fillKit(ix,t,id,false,"supplies");
  }
  return t;
}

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
  return town.party.reduce((t, id) => fillKit(ix, t, id, true, "supplies"), edit(town));
}

// Calculate this against the same party state for previews and purchases.
export const kitReserve = (ix: Index, t: TownState) =>
  t.reserveDays ? t.reserveDays*retainerBill(ix,t)+owedTotal(t) : 0;

/** The send dialog offers equipment and supplies independently. */
export function equipParty(ix: Index, town: TownState): TownState {
  return town.party.reduce((t,id)=>fillKit(ix,t,id,true,"equipment"),edit(town));
}

function fillKit(ix: Index, t: TownState, heroId: string, buy: boolean, only?: "supplies"|"equipment"): TownState {
  const h = hero(t, heroId);
  const stock = shopStock(ix, t);
  const pack = [...h.pack];
  for (const id of ix.cls(h.classId).startingKit) {
    const item = ix.item(id);
    const slot = item.slot as EquipSlot;
    const wearable = (EQUIP_SLOTS as readonly string[]).includes(item.slot);
    if ((only==="supplies" && wearable) || (only==="equipment" && !wearable)) continue;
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
      if (!buy || t.camp || !stock.includes(id) || t.gold - kitReserve(ix,t) < buyPrice(item,t)) continue;
      book(t, "bought", -buyPrice(item,t),"trade");
      retail(t,item);
      t.stash.push(id);
    }
    if (wearable) equipFromStash(ix, t, h, id, slot);
    else packFromStash(ix, t, h, id);
  }
  if (only==="supplies") return t;
  if (!t.camp) upgradeFromStash(ix, t, h);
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

// Tags that say how a weapon is held or what it does, not what kind it is.
const NOT_A_KIND = new Set(["melee", "ranged", "reach", "holy", "unholy", "bane", "blade", "focus", "finesse", "makeshift", "legendary", "heavy", "noisy", "light"]);
const SWAP_SLOTS = ["weapon", "offhand", "armor"] as const;

/**
 * How much an item does for this hero in its slot, or undefined if Kit out
 * shouldn't put it on them (playtest 2026-12-20): heavy armour and shields
 * stay off the back row, a weapon has to be the kind their class kit or
 * their current weapon is (a staff for a staff, a sword for a sword), and
 * holy or unholy gear only replaces gear that already was.
 */
export function gearScore(ix: Index, h: Hero, itemId: string, slot: EquipSlot): number | undefined {
  const item = ix.item(itemId);
  if (item.slot !== slot) return undefined;
  const worn = h.equipment[slot] ? ix.item(h.equipment[slot]!) : undefined;
  for (const tag of ["holy", "unholy"])
    if (item.tags.includes(tag) && !worn?.tags.includes(tag)) return undefined;
  const stat = (name: string) =>
    (item.passives ?? []).reduce((n, p) => n + (p.type === "modifyStat" && p.stat === name ? p.amount : 0), 0);
  const penalty = item.tags.includes("makeshift") ? 0.5 : 0;
  // Compare to a repaired item so wear alone never prompts a sideways swap.
  if (worn && worn.id!==itemId && item.tags.includes("makeshift")) return undefined;
  const restored = itemId===worn?.id ? Math.floor((item.gear?.wear??0)/6) : 0;
  // A tank should not be advised to lose protection to gain a little evasion.
  if (slot==="armor" && worn && h.row==="front" && worn.id!==itemId) {
    const protection = (worn.passives??[]).reduce((n,p)=>n+(p.type==="modifyStat"&&p.stat==="armor"?p.amount:0),0);
    if (stat("armor")<protection+Math.floor((worn.gear?.wear??0)/6)) return undefined;
  }
  if (slot === "weapon") {
    const kinds = new Set(
      [ix.cls(h.classId).startingKit.find((id) => ix.item(id).slot === "weapon"), h.equipment.weapon]
        .filter((id): id is string => !!id)
        .flatMap((id) => ix.item(id).tags.filter((tg) => !NOT_A_KIND.has(tg))),
    );
    if (!item.tags.some((tg) => kinds.has(tg))) return undefined;
    return restored + stat("attack") + stat("spellPower") - penalty;
  }
  if (slot === "accessory") return stat("armor")+stat("accuracy")/4+stat("initiative")/3+stat("spellPower");
  if (h.row === "back" && item.tags.includes("heavy")) return undefined;
  return restored + stat("armor") + stat("evasion") / 2 - penalty;
}

/**
 * Swap in better gear from the store room (playtest 2026-12-20): Kit out used
 * to fill empty slots only, so leather armour stayed on while chainmail sat in
 * store. Only what's already in store is used; nothing is bought for this.
 * An empty off hand stays empty: a bow or a second blade may want it.
 */
function upgradeFromStash(ix: Index, t: TownState, h: Hero) {
  for (const slot of SWAP_SLOTS) {
    const worn = h.equipment[slot];
    if (slot !== "armor" && !worn) continue;
    if (worn) {
      const item = ix.item(worn);
      const g = item.gear;
      if (item.enchantment || historyKey(item) ||
          (g && (g.quality>1 || g.rune!=="none" || g.material!=="plain"))) continue;
    }
    if (slot === "offhand" && worn && ix.item(worn).slot !== "offhand") continue;
    if (slot === "offhand" && h.equipment.weapon && ix.item(h.equipment.weapon).ranged) continue;
    const now = worn ? (gearScore(ix, h, worn, slot) ?? 0) : -Infinity;
    let best: string | undefined;
    let score = now;
    for (const id of new Set(t.stash)) {
      if(historyKey(ix.item(id)))continue;
      const s = gearScore(ix, h, id, slot);
      if (s !== undefined && s > score) [best, score] = [id, s];
    }
    if (best) equipFromStash(ix, t, h, best, slot);
  }
}

/**
 * The best thing the Market sells for one of a hero's gear slots, if it beats
 * what they wear and what's in store (playtest 2026-12-20: "Compare gear at
 * Market" didn't say who needed what). Gold isn't checked: the panel says
 * what it costs.
 */
export function shopUpgrade(ix: Index, town: TownState, heroId: string, slot: EquipSlot = "armor"): string | undefined {
  const h = hero(town, heroId);
  const worn = h.equipment[slot];
  let score = worn ? (gearScore(ix, h, worn, slot) ?? 0) : -Infinity;
  for (const id of town.stash) score = Math.max(score, gearScore(ix, h, id, slot) ?? -Infinity);
  let best: string | undefined;
  for (const id of shopStock(ix, town)) {
    const s = gearScore(ix, h, id, slot);
    if (s !== undefined && s > score) [best, score] = [id, s];
  }
  return best;
}

/** Buy an item at the Market and put it straight on a hero. */
export function buyAndEquip(ix: Index, town: TownState, heroId: string, itemId: string): TownState {
  const item = ix.item(itemId);
  if (!shopStock(ix, town).includes(itemId)) throw new TownError("The Market doesn't sell that.");
  if (town.gold < buyPrice(item,town)) throw new TownError("Not enough gold.");
  const t = edit(town);
  book(t, "bought", -buyPrice(item,t),"trade");
  retail(t,item);
  t.stash.push(itemId);
  return equipFromStash(ix, t, hero(t, heroId), itemId, item.slot as EquipSlot);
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
  takeFromStash(t, itemId);
  const old = h.equipment[slot];
  if (old) {
    carryItem(ix,t,h,ix.item(old));
    t.stash.push(old);
  }
  const displaced = putOn(ix,h,itemId,slot);
  carryItem(ix,t,h,ix.item(itemId));
  if (displaced) t.stash.push(displaced);
  return keepHpInBounds(ix, t, h);
}

// Previews need the same row and hand rules without copying the entire campaign.
function putOn(ix:Index,h:Hero,itemId:string,slot:EquipSlot) {
  h.equipment[slot] = itemId;
  if(slot==="weapon")positionScout(ix,h);
  // A bow or crossbow takes both hands: the off-hand blade goes back.
  const off = h.equipment.offhand;
  if (slot === "weapon" && ix.item(itemId).ranged && off && ix.item(off).slot === "weapon") {
    delete h.equipment.offhand;
    return off;
  }
}

export function withWeapon(ix:Index,h:Hero,id:string):Hero {
  const after={...h,equipment:{...h.equipment}};
  putOn(ix,after,id,"weapon");
  return after;
}

/** Weapons in the store room this hero could carry in the off hand (M9.04). */
export const offhandChoices = (ix: Index, town: TownState, h: Hero): string[] =>
  town.stash.filter((id) => ix.item(id).slot === "weapon" && !cantOffhand(ix, h, id));

export function unequip(ix: Index, town: TownState, heroId: string, slot: EquipSlot): TownState {
  const t = edit(town);
  const h = hero(t, heroId);
  const old = h.equipment[slot];
  if (!old) return town;
  carryItem(ix,t,h,ix.item(old));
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
