import { defineWearRules } from "./types";

/**
 * Wear and tear (M6). Nobody can go down the pit every day: fatigue builds up
 * trip after trip and only rest in town takes it away, so a guild needs more
 * heroes than fit in one party. Tune freely.
 */
export default defineWearRules({
  // Travel is harder than searching a room. Sleep adds neither cost.
  travelPerHour: 1.4,
  explorePerHour: 0.5,
  fatiguePerTripDay: 8,
  fatiguePerFight: 4,
  restPerDay: 20,
  tiers: [
    {
      at: 35,
      name: "tired",
      passives: [
        { type: "modifyStat", stat: "accuracy", amount: -2 },
        { type: "modifyStat", stat: "evasion", amount: -2 },
        { type: "modifyStat", stat: "initiative", amount: -3 },
      ],
    },
    {
      at: 70,
      name: "exhausted",
      passives: [
        { type: "modifyStat", stat: "accuracy", amount: -5 },
        { type: "modifyStat", stat: "evasion", amount: -5 },
        { type: "modifyStat", stat: "initiative", amount: -6 },
        { type: "modifyStat", stat: "attack", amount: -2 },
        { type: "modifyStat", stat: "spellPower", amount: -2 },
      ],
    },
  ],
  injuryChance: 0.5,
  // Taking a beating (below a third of max HP) without ever going down.
  woundedInjuryChance: 0.3,
  woundedBelow: 0.34,
  injuryPerEnd: 0.03,
});
