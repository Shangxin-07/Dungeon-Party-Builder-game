import { defineAbility } from "../types";

// Mage, level 4. A little more than a Firebolt, and it slows.
export default defineAbility({
  id: "frost-lance",
  name: "Frost Lance",
  description: "Deals cold damage to one enemy, ignoring armour. Can chill them for 2 turns (−4 initiative, −2 evasion).",
  verb: "drives a Frost Lance into {target}",
  target: "enemy",
  cost: 7,
  tags: ["spell", "cold", "damage"],
  effects: [
    { type: "dealDamage", amount: 3, scale: 0.5, damageType: "cold" },
    { type: "applyStatus", status: "chilled", turns: 2 },
  ],
});
