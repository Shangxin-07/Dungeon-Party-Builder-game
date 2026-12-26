import { defineOffer } from "../types";

export default defineOffer({
  id: "bridge-contract",
  kind: "contract",
  name: "A footbridge for Low Fell",
  text: "The schoolchildren are crossing the ford on a fallen tree. The carpenter needs planks and iron ore before the next rain.",
  weight: 1,
  minDay: 22,
  needs: "sawmill",
  days: 4,
  wants: {"planks": 3, "iron-ore": 2},
  reward: 115,
  deadline: 10,
});
