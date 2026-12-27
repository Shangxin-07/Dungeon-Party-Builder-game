import { fieldJob, objectives } from "../../sim/expedition/objectives";
import { formations, signals } from "../../sim/crewTactics";
import { isScouting, isSneaking, type RetreatRule, type StandingOrders } from "../../sim/expedition";
import { ix } from "../game";

export function orderSummary(orders: StandingOrders): string {
  const job=fieldJob(orders);
  const mission = isScouting(orders) ? "Scout to " : isSneaking(orders) ? "Sneak to " : "";
  return [
    mission + "floor " + orders.targetFloor,
    job && objectives[job].name,
    orders.lair && ix.lair(orders.lair).name,
    orders.clearPercent && `thin ${orders.clearPercent}%`,
    retreatShort(orders.retreat),
    orders.formation && formations[orders.formation],
    orders.signal && signals[orders.signal],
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

/** Use the filed departure orders even if the player has since edited the crew. */
export function departureSummary(o: StandingOrders) {
  const task = o.rescue ? (o.mission === "rescue" ? "Rescue" : "Recovery")
    : o.core ? "Shut off the "+(ix.lib.hearts.find(h=>h.floor===o.targetFloor)?.stone??"Hearthstone") : o.stone ? "Set seal stone"
    : o.seal ? "Barricade stairs" : o.bearer ? "Challenge shard-bearer"
    : o.mission === "scout" || o.mission === "sneak" ? "" : "Delve";
  const effective = o.rescue || isScouting(o) ? {...o,lair:undefined,clearPercent:undefined} : o;
  return [task, orderSummary(effective)].filter(Boolean).join(" · ");
}
