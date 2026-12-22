import { defineItem } from "../types";

export default defineItem({
  id: "war-pick",
  name: "War Pick",
  icon: { sheet: "forge", cell: 1 },
  slot: "weapon",
  value: 105,
  tags: ["axe", "heavy", "melee"],
  damageType: "piercing",
  salvage: { "iron-ore": 3, timber: 1 },
  abilities: ["crush"],
  passives: [
    { type: "modifyStat", stat: "attack", amount: 7 },
    { type: "modifyStat", stat: "initiative", amount: -2 },
  ],
});
