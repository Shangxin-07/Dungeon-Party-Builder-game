import type { ClassDef, Stat } from "../content/types";
import type { Hero } from "./hero";

// When both regular gains are capped, keep one point in a supporting stat.
export const supportStat: Record<string,Stat> = {
  fighter:"DEX", scout:"END", cleric:"INT", mage:"PER",
  guardian:"STR", hospitaller:"CHA", elementalist:"WIL", "dungeon-delver":"DEX",
  paladin:"END", spellblade:"WIL", assassin:"STR", "frost-mage":"DEX"
};

export function growthFor(h: Hero, cls: ClassDef) {
  const gains: Partial<Record<Stat,number>> = {};
  for (const [key,n] of Object.entries(cls.growth)) {
    const stat = key as Stat;
    const gain = Math.min(n,30-h.stats[stat]);
    if (gain>0) gains[stat]=gain;
  }
  const spare=supportStat[cls.id];
  if (spare && !Object.keys(gains).length && h.stats[spare]<30) gains[spare]=1;
  return gains;
}

// A veteran escort can still earn XP in the Diggings. Never alter the enemies.
export function experienceRate(level:number, floor:number) {
  const gap = floor-level;
  return gap>0 ? 100+Math.min(20,gap*10) : 100-Math.min(25,Math.max(0,-gap-2)*5);
}

export const postSkill:Record<string,string> = {
  barricade:"leadership", lookout:"scouting", salvage:"appraisal", seam:"lore"
};
export const practiceBonus=(days:number)=>Math.min(6,Math.floor(days/5));

export const classSkills:Record<string,string> = {
  fighter:"leadership", cleric:"medicine", mage:"lore", scout:"scouting",
  guardian:"leadership", hospitaller:"medicine", elementalist:"lore", "dungeon-delver":"scouting",
  assassin:"stealth", paladin:"leadership", spellblade:"appraisal", "frost-mage":"lore"
};
