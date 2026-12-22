import { defineItem } from "../types";

// A stop bar keeps charging animals at a distance. Can fight behind the shield line.
export default defineItem({
  id: "boar-spear",
  name: "Boar Spear",
  icon: { sheet: "forge", cell: 0 },
  slot: "weapon",
  value: 65,
  tags: ["spear", "melee", "reach"],
  damageType: "piercing",
  salvage: { "iron-ore": 2, timber: 1 },
  passives: [
    { type: "modifyStat", stat: "attack", amount: 5 },
    { type: "modifyStat", stat: "accuracy", amount: 2 },
    { type: "modifyStat", stat: "evasion", amount: 1 },
  ],
});
