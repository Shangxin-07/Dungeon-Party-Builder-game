/**
 * Small helpers the town screen's panels share.
 */
import type { ItemDef } from "../../content/types";
import type { EquipSlot } from "../../sim/hero";
import type { TownState } from "../../sim/town";
import { DERIVED_LABELS } from "../Watch";

export const SLOT_NAMES: Record<EquipSlot, string> = {
  weapon: "Weapon",
  offhand: "Off hand",
  armor: "Armour",
  accessory: "Accessory",
};

/** "+4 attack, +2 accuracy", "heals 20", "slashing, ranged". */
export function describeItem(item: ItemDef): string {
  const bits: string[] = [];
  if(item.slot==="accessory" && item.blurb)bits.push(item.blurb);
  if (item.gear?.wear) bits.push(item.gear.wear+"/12 wear");
  if (item.gear?.rune==="renewal") bits.push("heal 1 HP each turn after round one");
  if (item.gear?.rune==="thirst") bits.push("heal ⅛ of weapon damage dealt, rounded up");
  if (item.gear?.rune==="embers") bits.push("2 fire damage after a damaging hit");
  if (item.enchantment) bits.push("+" + item.enchantment.percent + "% weapon damage vs " + item.enchantment.tag);
  if (item.tags.includes("reach")) bits.push("reach");
  if (item.damageType) bits.push(item.damageType + (item.ranged ? ", ranged" : ""));
  const stats = new Map<string,number>();
  for (const p of item.passives??[]) if (p.type==="modifyStat")
    stats.set(p.stat,(stats.get(p.stat)??0)+p.amount);
  for (const p of item.passives ?? []) {
    if (p.type === "modifyStat") {
      const label =
        p.stat in DERIVED_LABELS ? DERIVED_LABELS[p.stat as keyof typeof DERIVED_LABELS] : p.stat;
      const amount=stats.get(p.stat);
      if (amount!==undefined) bits.push(`${amount>0?"+":""}${amount} ${label.toLowerCase()}`);
      stats.delete(p.stat);
    } else if (p.type === "modifySkill")
      bits.push(`${p.amount > 0 ? "+" : ""}${p.amount} ${p.skill}`);
    else if (p.type === "resist") bits.push(`${p.percent}% ${p.damageType} resist`);
    else if (p.type === "bonusVsTag") bits.push(`+${p.percent}% vs ${p.tag}`);
  }
  for (const e of item.use ?? []) {
    if (e.type === "heal") bits.push(`heals ${e.amount}`);
    else if (e.type === "dealDamage") bits.push(`${e.amount} ${e.damageType} damage`);
  }
  return bits.join(", ");
}

/** Count item ids: [["sword", 2], ...] in first-seen order. */
export function tally(ids: readonly string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
  return [...m];
}

export type Act = (f: (t: TownState) => TownState) => void;

/** A trip report's key. A deserter's account shares its trip's seed: tell them apart. */
export {reportKey as tripKey} from "../../sim/replayArchive";
