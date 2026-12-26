import { defineBuilding } from "../types";

/** Two planned crews plus half a crew (rounded down) for relief and town duty.
 * Command governs larger expeditions. Porters still take a roster place. */
export default defineBuilding({
  id: "guild-hall",
  name: "Guild Hall",
  group: "guild",
  blurb: "Room for two crews and reserves for leave, injuries and town duty.",
  startLevel: 1,
  raidProof: true,
  levels: [
    {
      // Only paid for at the mining camp (content/opening.ts); other games start
      // with it. Timber only: the camp's gold goes on the palisade, so no build
      // order can leave the guild without a hall.
      cost: 0,
      materials: { timber: 6 },
      days: 3,
      summary: "10 on the roster · two crews of 4 plus 2 reserves",
      effects: [
        { type: "partySlots", amount: 4 },
        { type: "rosterSize", amount: 10 },
      ],
    },
    {
      cost: 300,
      materials: { timber: 6 },
      days: 3,
      summary: "12 on the roster · two crews of 5 plus 2 reserves",
      effects: [
        { type: "partySlots", amount: 5 },
        { type: "rosterSize", amount: 12 },
      ],
    },
    {
      cost: 600,
      materials: { "iron-ore": 6, "spider-silk": 3 },
      days: 5,
      summary: "15 on the roster · two crews of 6 plus 3 reserves",
      effects: [
        { type: "partySlots", amount: 6 },
        { type: "rosterSize", amount: 15 },
      ],
    },
    {
      cost: 1000,
      materials: { "iron-ore": 10, "spider-silk": 6 },
      days: 7,
      summary: "20 on the roster · two crews of 8 plus 4 reserves",
      effects: [
        { type: "partySlots", amount: 8 },
        { type: "rosterSize", amount: 20 },
      ],
    },
    {
      // M7.05: the biggest parties want what only the deep floors give.
      cost: 2000,
      materials: { "iron-ore": 12, "deep-silver": 4, glowcap: 6 },
      days: 9,
      summary: "25 on the roster · two crews of 10 plus 5 reserves",
      effects: [
        { type: "partySlots", amount: 10 },
        { type: "rosterSize", amount: 25 },
      ],
    },
    {
      // M8.19: only a guild people have heard of can fill a hall this size.
      cost: 3000,
      materials: { "iron-ore": 12, "deep-silver": 6, planks: 12 },
      days: 10,
      renown: 45,
      summary: "30 on the roster · two crews of 12 plus 6 reserves",
      effects: [
        { type: "partySlots", amount: 12 },
        { type: "rosterSize", amount: 30 },
      ],
    },
  ],
  // Its look on the town map (M8, DESIGN.md §19).
  art: {
    plot: "north",
    shape: "hall",
    roof: "#8c3b2c",
    sign: "shield",
    sprite: { sheet: "guild-hall", frames: [0, 1, 2, 3, 4] },
  },
});
