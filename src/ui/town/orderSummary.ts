import { isScouting, isSneaking, type RetreatRule, type StandingOrders } from "../../sim/expedition";
import { ix } from "../game";

export function orderSummary(orders: StandingOrders): string {
  const mission = isScouting(orders) ? "Scout to " : isSneaking(orders) ? "Sneak to " : "";
  return [
    mission + "floor " + orders.targetFloor,
    orders.lair && ix.lair(orders.lair).name,
    orders.clearPercent && `thin ${orders.clearPercent}%`,
    retreatShort(orders.retreat),
    orders.loot === "valuable" && "valuables only",
  ].filter(Boolean).join(", ");
}

/** A retreat order in a few words, for a party on file's row. */
function retreatShort(r: RetreatRule): string {
  switch (r.kind) {
    case "never":
      return "never turns back";
    case "hero-hp-below":
      return `back below ${r.percent}% HP`;
    case "hero-downed":
      return "back if anyone's down";
    case "out-of-potions":
      return "back when out of potions";
  }
}
