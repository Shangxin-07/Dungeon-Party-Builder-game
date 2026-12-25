import { defineAbility } from "../types";

export default defineAbility({
  id: "smite",
  name: "Smite",
  description: "Deals holy damage to one enemy, ignoring armour. Clerics favour undead targets.",
  verb: "calls down a Smite",
  target: "enemy",
  cost: 5,
  tags: ["spell", "holy", "damage"],
  effects: [{ type: "dealDamage", amount: 4, scale: 0.5, damageType: "holy" }],
});
