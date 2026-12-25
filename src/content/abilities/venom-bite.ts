import { defineAbility } from "../types";

export default defineAbility({
  id: "venom-bite",
  name: "Venom Bite",
  description: "On a hit, the bite has a 70% chance before resistance to poison the target for 3 turns. Poison deals 2 base damage per turn.",
  verb: "sinks its fangs into {target}",
  target: "enemy",
  tags: ["damage", "poison"],
  effects: [
    { type: "weaponAttack" },
    { type: "applyStatus", status: "poisoned", turns: 3, chance: 0.7 },
  ],
});
