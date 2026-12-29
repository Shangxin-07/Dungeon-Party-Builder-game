import { defineBuilding } from "../types";

/** Lets parties in and out of the pit; a stronger gate stops raiders breaking through. */
export default defineBuilding({
  id: "gate",
  name: "Pit Gate",
  group: "defence",
  blurb: "The way down for your parties, and a door that can be barred at night.",
  startLevel: 0,
  levels: [
    {
      cost: 60,
      days: 1,
      summary: "Timber gate: holds back 3 strength a night",
      effects: [{ type: "defence", amount: 3 }],
    },
    {
      cost: 160,
      materials: { "iron-ore": 2 },
      days: 3,
      summary: "Iron-bound gate: holds back 6 strength a night",
      effects: [{ type: "defence", amount: 6 }],
    },
    {
      cost: 3000,
      materials: { planks: 8, "iron-bands": 4, "deep-silver": 2 },
      days: 6,
      summary: "Reinforced gatehouse · holds back 9 strength a night",
      effects: [{ type: "defence", amount: 9 }],
    },
    {
      cost: 6000,
      materials: { planks: 12, "iron-bands": 6, "deep-silver": 4 },
      days: 8,
      summary: "Twin portcullis · holds back 13 strength a night",
      effects: [{ type: "defence", amount: 13 }],
    },
  ],
  // Its look on the town map (M8, DESIGN.md §19).
  art: { shape: "gate", sprite: { sheet: "gate", frames: [0, 1, 1, 1] } },
});
