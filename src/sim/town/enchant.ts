import {gearId, stateFor} from "../equipment";
import type { EnchantmentDef } from "../../content/types";
import type { Index } from "../library";
import { monsterTier, knownMonsters } from "../research";
import { book, edit, news, useMaterials } from "./internal";
import { awaySet, standing } from "./read";
import { TownError, type TownState } from "./state";

export type WeaponRef = { item: string; heroId?: string; slot?: "weapon" | "offhand" };

export function weaponsAtHome(ix: Index, t: TownState): WeaponRef[] {
  const away = awaySet(t);
  const weapons: WeaponRef[] = [];
  for (const h of t.roster) {
    if (away.has(h.id)) continue;
    for (const slot of ["weapon", "offhand"] as const) {
      const item = h.equipment[slot];
      if (item) weapons.push({ item, heroId: h.id, slot });
    }
  }
  for (const item of new Set(t.stash)) weapons.push({ item });
  return weapons.filter(w => {
    const def = ix.item(w.item);
    return def.slot === "weapon" && !def.tags.includes("makeshift");
  });
}

export function runeOptions(ix: Index, t: TownState) {
  const known = knownMonsters(t);
  const foes = ix.lib.monsters.map(m => ({ m, tier: monsterTier(ix, t, m.id, known) }));
  return ix.lib.enchantments.map(rune => {
    const family = foes.filter(x => x.tier && x.m.tags.includes(rune.tag));
    const studied = family.find(x => x.tier >= (rune.component ? 3 : 2))?.m.name;
    const locked = t.camp || t.closed ? "Requires an active guild"
      : !standing(t, "blacksmith") || (t.buildings.blacksmith ?? 0) < rune.smith
        ? "Requires a working Blacksmith level " + rune.smith
      : !standing(t, "library") ? "Build or repair the Library"
      : !studied ? "Reach "+(rune.component?"Mastered":"Studied")+" with " + (family[0]?.m.name ?? "one " + rune.tag + " enemy")
      : undefined;
    return { rune, studied, locked, known: family.map(x => x.m.name) };
  });
}

export function priceBlock(t: TownState, rune: EnchantmentDef) {
  if (rune.component && !(t.materials[rune.component]??0))
    return "Need 1 "+rune.component.replaceAll("-"," ");
  if (t.gold < rune.gold) return "Need " + (rune.gold - t.gold) + " more gold";
  const ore = t.materials["iron-ore"] ?? 0;
  if (ore < rune.ore) return "Need " + (rune.ore - ore) + " more iron ore";
}

// Revalidate the exact selection on the current town before charging for one copy.
export function enchant(ix: Index, town: TownState, ref: WeaponRef, runeId: string) {
  const selected = weaponsAtHome(ix, town).find(w =>
    w.item === ref.item && w.heroId === ref.heroId && w.slot === ref.slot);
  if (!selected) throw new TownError("That weapon is no longer available at home.");
  const option = runeOptions(ix, town).find(x => x.rune.id === runeId);
  if (!option) throw new TownError("Unknown enchantment.");
  const { rune, locked } = option;
  const why = locked ?? priceBlock(town, rune);
  if (why) throw new TownError(why);
  const old = ix.item(selected.item);
  if (old.enchantment?.id === rune.id) throw new TownError("Already enchanted with this rune.");
  const result = ix.item(gearId({...stateFor(old),rune:rune.id}));
  const t = edit(town);
  const owner = t.roster.find(h => h.id === selected.heroId);
  if (owner && selected.slot) owner.equipment[selected.slot] = result.id;
  else t.stash[t.stash.indexOf(old.id)] = result.id;
  book(t, "crafting", -rune.gold);
  useMaterials(t, { "iron-ore": rune.ore, ...(rune.component ? {[rune.component]:1} : {}) });
  news(t, (owner ? owner.name + " · " : "Store room · ") + result.name +
    " forged. +" + rune.percent + "% weapon damage against " + rune.tag + " foes.", "good");
  return t;
}
