import { defineClass } from "../types";

export default defineClass({
  id: "fighter",
  name: "Fighter",
  icon: { sheet: "classes", cell: 1 },
  hats: [1, 2],
  blurb: "Front row. Soaks up hits so the others don't have to.",
  mainStats: ["STR", "END"],
  baseStats: { STR: 14, DEX: 10, END: 13, PER: 9, INT: 7, WIL: 9, CHA: 9 },
  gates: { STR: 14, END: 12 },
  likes: ["sword", "axe", "shield"],
  row: "front",
  ai: "fighter",
  abilities: { "power-strike": 1, "second-wind": 4, whirlwind: 7 },
  startingKit: ["sword", "chainmail", "wooden-shield", "healing-potion"],
  growth: { STR: 1, END: 1 },
  requires: { stats: { STR: 12 } },
  perLevel: [
    { type: "modifyStat", stat: "attack", amount: 0.4 },
    { type: "modifyStat", stat: "maxHp", amount: 1 },
  ],
  milestones: {
    5: ["weapon-master", "iron-hide"],
    10: ["veteran", "slayer"],
    20: ["juggernaut", "hold-fast"],
    30: ["unbreakable", "breach-leader"],
    40: ["warlord", "last-rampart"],
    50: ["legend-of-the-pit", "living-fortress"],
  },
});
