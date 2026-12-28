import type { EnchantmentDef, ItemDef } from "./types";

// Common families get a smaller bonus than narrower targets. Costs are per weapon.
export const enchantments: readonly EnchantmentDef[] = [
  { id: "hunt", name: "Hunter’s Mark", tag: "beast", percent: 15, smith: 1, gold: 140, ore: 2 },
  { id: "warren", name: "Warren’s Bane", tag: "goblinoid", percent: 25, smith: 1, gold: 110, ore: 2 },
  { id: "salt", name: "Saltbite", tag: "ooze", percent: 25, smith: 1, gold: 90, ore: 1 },
  { id: "dawn", name: "Dawnfire", tag: "undead", percent: 20, smith: 1, gold: 160, ore: 3 },
  { id: "breaker", name: "Giantfall", tag: "giant", percent: 25, smith: 2, gold: 210, ore: 4 },
  { id: "bell", name: "Passing Bell", tag: "spirit", percent: 25, smith: 2, gold: 220, ore: 4 },
  { id: "fault", name: "Faultline", tag: "construct", percent: 25, smith: 2, gold: 240, ore: 4 },
  { id: "frost", name: "Winter’s Teeth", tag: "ember-touched", percent: 20, smith: 3, gold: 310, ore: 5 },
  { id: "shatter", name: "Shatterglass", tag: "crystal-grown", percent: 20, smith: 3, gold: 340, ore: 5 },
  { id:"unmake", name:"Unmaking", tag:"keeper-work", percent:40, smith:3, gold:490, ore:4, component:"ward-key" },
  { id:"fracture", name:"Fracture", tag:"crystal-grown", percent:35, smith:3, gold:560, ore:4, component:"split-prism" },
  { id:"quench", name:"Quench", tag:"ember-touched", percent:35, smith:3, gold:620, ore:4, component:"rime-paste" },
];

// Stable item IDs travel through inventory, graves, recovery and saves. Neither the
// smith's fee nor the ore increases the item's resale price or salvage yield.
export function inscribedWeapons(items: readonly ItemDef[]): ItemDef[] {
  return items.filter(i => i.slot === "weapon" && !i.tags.includes("makeshift")).flatMap(base =>
    enchantments.map(enchantment => ({
      ...base,
      icon: undefined, // The inventory draws the original icon under a rune.
      id: base.id + "-rune-" + enchantment.id,
      name: base.name + " · " + enchantment.name,
      baseWeapon: base.id,
      enchantment,
    })),
  );
}
