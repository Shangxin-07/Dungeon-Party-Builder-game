import { defineOffer } from "../types";

export default defineOffer({
  id: "lantern-contract",
  kind: "contract",
  name: "Lights for the night ferry",
  text: "The ferryman wants glowcaps in silk nets to mark the shallows. Bring both before the moon turns.",
  weight: 1,
  minDay: 35,
  minFloor: 2,
  days: 4,
  wants: {"glowcap": 2, "spider-silk": 2},
  reward: 125,
  deadline: 10,
});
