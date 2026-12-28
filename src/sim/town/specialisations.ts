import type { TownState } from "./state";

/** A refit occupies the builders without consuming a normal building level. */
export const branches = {
  foundry: { building:"blacksmith", name:"Waterwheel forge", effect:"Blacksmith orders progress 50% faster, including with improved tools.",
    cost:750, materials:{timber:8,"iron-ore":6} },
  armoury: { building:"blacksmith", name:"Repair hall", effect:"Equipment repairs cost 1 gold per point of wear instead of 2, including delegated repairs.",
    cost:650, materials:{"iron-ore":8,timber:4} },
  archive: { building:"library", name:"Research archive", effect:"Researchers at desks earn 50% more study points.",
    cost:650, materials:{"spider-silk":6,timber:4} },
  academy: { building:"library", name:"Lecture hall", effect:"Add 10 percentage points to the expedition XP bonus.",
    cost:850, materials:{timber:8,"spider-silk":4} },
  infirmary: { building:"temple", name:"Infirmary", effect:"Each injury heals an extra half day per night at home.",
    cost:750, materials:{"spider-silk":4,"bone-dust":4} },
  sanctuary: { building:"temple", name:"Sanctuary", effect:"Halve resurrection gold, rounded up. Dust, lost levels and vigil costs stay the same.",
    cost:600, materials:{"bone-dust":6,timber:4} },
} as const;

export type Specialisation = keyof typeof branches;
export const refitDays = 4;
export const choicesFor = (building:string) =>
  (Object.keys(branches) as Specialisation[]).filter(key => branches[key].building === building);

export function active(t:TownState, key:Specialisation) {
  const id = branches[key].building;
  return t.specialisations?.[id] === key && (t.buildings[id] ?? 0) >= 2 && !t.damaged.includes(id);
}
