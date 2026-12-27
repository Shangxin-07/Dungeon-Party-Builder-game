import { defineTrait } from "../types";

export default defineTrait({
  id: "doubted",
  name: "Doubted",
  description:
    "A follower deserted. The crew has +0.5 unrest even within command. Another desertion under this leader resets the count to three.",
  from: "deserted",
  weight: 1,
  tone: "bad",
  trips: 3,
  unruly: 0.5,
});
