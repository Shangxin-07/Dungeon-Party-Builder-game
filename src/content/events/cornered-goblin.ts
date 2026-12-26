import { defineEvent } from "../types";

// A monster that's had enough (DESIGN.md §7): Evil heroes like finishing off
// the ones that run.
export default defineEvent({
  id: "cornered-goblin",
  name: "A cornered goblin",
  floors: [1, 3],
  weight: 2,
  intro: "A goblin, alone and hurt, backs into a corner and drops its blade.",
  outcomes: {
    good: {
      text: "{hero} kicks the blade away and lets it run.",
      effects: [{ type: "deed", fact: "goodDeeds" }],
    },
    neutral: {
      compromise: true,
      variants: [
        "“The purse is yours. The knife stays here.” {hero} waits for the goblin to limp away.",
        "{hero} slides the purse back with one boot and snaps the blade under the other.",
        "“Keep your coins and start walking.” {hero} drops the goblin’s knife down a shaft.",
        "The goblin offers its purse. {hero} takes the blade instead and waves it past.",
        "{hero} wedges the blade between two stones. The goblin bolts, purse still in hand."
      ],
      text: "“You keep your purse. Leave the blade.” {hero} lets the goblin go and kicks the weapon down a crack.",
      effects: [],
    },
    evil: {
      text: "{hero} finishes it off, slowly, and goes through its pockets.",
      effects: [
        { type: "loot", table: "goblin-loot", from: "on the goblin" },
        { type: "deed", fact: "evilDeeds" },
      ],
    },
  },
});
