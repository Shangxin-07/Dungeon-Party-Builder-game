import { defineBuilding } from "../types";

/** The wall around the pit (DESIGN.md §8). Each level holds back more of the overflow. */
export default defineBuilding({
  id: "palisade",
  name: "Palisade",
  group: "defence",
  blurb: "A ring of sharpened stakes around the pit. Holds back monsters climbing out.",
  startLevel: 0,
  levels: [
    {
      cost: 80,
      materials: { timber: 4 },
      days: 2,
      summary: "Wooden palisade: holds back 6 strength a night",
      effects: [{ type: "defence", amount: 6 }],
    },
    {
      cost: 280,
      materials: { "iron-ore": 3 },
      days: 4,
      summary: "Stone wall: holds back 12 strength a night",
      effects: [{ type: "defence", amount: 12 }],
    },
    {
      cost: 600,
      materials: { "iron-ore": 8 },
      days: 5,
      summary: "High stone wall: holds back 20 strength a night",
      effects: [{ type: "defence", amount: 20 }],
    },
    {
      cost: 3500,
      materials: { planks: 8, "iron-bands": 4, "deep-silver": 2 },
      days: 6,
      summary: "Curtain wall · holds back 25 strength a night",
      effects: [{ type: "defence", amount: 25 }],
    },
    {
      cost: 7500,
      materials: { planks: 12, "iron-bands": 6, "deep-silver": 4 },
      days: 8,
      summary: "Fortified curtain wall · holds back 30 strength a night",
      effects: [{ type: "defence", amount: 30 }],
    },
  ],
  // Its look on the town map (M8, DESIGN.md §19); the card gets a picture of
  // one stretch of wall per level (sheet DPBG-0041).
  art: { shape: "wall", card: { sheet: "palisade", frames: [0, 1, 2, 2, 2] } },
});
