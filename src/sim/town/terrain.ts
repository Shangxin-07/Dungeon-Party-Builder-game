import type { Index } from "../library";
import { isSneaking, lairOf } from "../expedition/orders";
import { startFloor } from "../expedition/clock";
import { monsterTier, TIER_NAMES } from "../research";
import { journeyPlan } from "./cage";
import { forwardCamp } from "./digging";
import { rescueTarget } from "./read";
import type { TownState } from "./state";

export function terrainRoute(ix: Index, town: TownState, walk=false) {
  const site = rescueTarget(town)?.site;
  const stop = site && !site.visitor ? site.floor : undefined;
  const target = Math.max(town.orders.targetFloor, stop ?? 0);
  const { first } = startFloor(target, journeyPlan(ix,town,target,walk).lift, forwardCamp(ix,town), stop);
  const wards: string[] = [];
  const check = (id: string, floor: number) => {
    const monster = ix.monster(id);
    const tier = monsterTier(ix,town,id);
    if (!monster.ward || tier >= monster.ward.tier) return;
    const name = tier || id !== "foremans-shade" ? monster.name : "An unknown spirit";
    const advice = tier ? "Library · "+TIER_NAMES[tier]+" → "+TIER_NAMES[monster.ward.tier] :
      "Bring back a sighting, then study it in the Library.";
    wards.push("Floor "+floor+" · "+name+" may force a retreat. Weapons cannot break this ward. "+advice);
  };
  if (first <= 5 && target >= 5) check("foremans-shade",5);
  const lair = lairOf(town.orders);
  if (lair && !isSneaking(town.orders)) {
    const def = ix.lair(lair);
    check(def.monster,def.floor);
  }
  return { first, target, wards };
}
