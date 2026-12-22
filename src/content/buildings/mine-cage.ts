import { defineBuilding } from "../types";

/**
 * The old miners' winch and cage, rigged again over the pit (M6.21). Parties
 * ride past the top floors to save the walk, but the floors they skip don't
 * get thinned out, and their monsters still climb towards the town.
 */
export default defineBuilding({
  id: "mine-cage",
  name: "Mine Cage",
  group: "defence",
  blurb: "A winch and cage over the pit. Parties ride past the top floors, down and back up.",
  startLevel: 0,
  levels: [
    {
      cost: 250,
      materials: { "iron-ore": 8, "spider-silk": 4 },
      days: 4,
      summary: "Reach floor 1 and bypass it on deeper trips",
      effects: [{ type: "lift", floors: 1 }],
    },
    {
      cost: 500,
      materials: { "iron-ore": 10, "deep-silver": 4 },
      days: 6,
      summary: "Reach floor 2 and bypass it on deeper trips",
      effects: [{ type: "lift", floors: 2 }],
    },
    {
      cost: 900, days: 8,
      materials: { "iron-ore": 12, "deep-silver": 5, timber: 10 },
      summary: "Reach floor 3 and bypass it on deeper trips",
      effects: [{ type: "lift", floors: 3 }],
    },
    {
      cost: 1500, days: 10,
      materials: { "iron-ore": 15, "deep-silver": 6, "eel-hide": 4 },
      summary: "Reach floor 4 and bypass it on deeper trips",
      effects: [{ type: "lift", floors: 4 }],
    },
    {
      cost: 2500, days: 12,
      materials: { "iron-ore": 18, "deep-silver": 8, "ward-cog": 4 },
      summary: "Reach floor 5, the end of the original shaft",
      effects: [{ type: "lift", floors: 5 }],
    },
  ],
  // Its look on the town map (M8, DESIGN.md §19).
  art: { shape: "headframe", sprite: { sheet: "mine-cage", frames: [0, 1] } },
});
