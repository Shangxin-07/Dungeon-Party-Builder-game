import type { Index } from "../library";
import { heartState } from "../dungeon";
import { floorHeld, floorQuiet, quietBelow } from "./digging";
import { book, edit, news, useMaterials } from "./internal";
import { materialsShort } from "./read";
import { TownError, type TownState } from "./state";

// The charter extends an existing camp. It never occupies a second dig slot.
export const footholdRules = {
  floor: 5, gold: 1200, materials: { planks: 12, "iron-bands": 3 }, relief: 8, lampBonus: 4,
};

export function footholdStatus(ix: Index, t: TownState) {
  const { floor, gold, materials } = footholdRules;
  const visible = !!heartState(t.dungeon, "hearthstone").shut;
  const camp = t.digs[floor]?.["forward-camp"];
  const gate = t.dungeon.stones[floor];
  const limit = quietBelow(ix, floor);
  const population = t.dungeon.floors[floor - 1]?.population;
  const obstruction = t.closed || t.camp ? "Needs an active surface guild." :
    !visible ? "Shut off the Hearthstone first." :
    !gate ? "Seal the stairs below floor 5 first." :
    !floorHeld(t, floor) ? "Mend the gateway below floor 5." :
    gate.setting === "open" ? "Set gateway 5 to Shut or Trickle." :
    !floorQuiet(ix, t, floor) ? `Hunt floor 5 down to ${limit} monsters.` :
    !camp?.level ? camp?.work ? `Forward camp under construction · ${camp.work.daysLeft} days left.`
      : "Build a forward camp on floor 5." : undefined;
  const short = !t.foothold && materialsShort(ix, t, materials);
  const blocked = obstruction ?? (!t.foothold && t.gold < gold ? `Short of ${gold-t.gold} gold.` :
    short ? "Short of "+short+"." : undefined);
  const active = !!t.foothold && !t.foothold.paused && !obstruction;
  return { visible, active, blocked, limit, population, camp, gate };
}

export function changeFoothold(ix: Index, town: TownState, action: "found"|"pause"|"resume") {
  const state = footholdStatus(ix, town);
  if (town.closed || town.camp || action !== (!town.foothold ? "found" : town.foothold.paused ? "resume" : "pause"))
    throw new TownError("Review the current foothold status.");
  if (action !== "pause" && state.blocked) throw new TownError(state.blocked);
  const t = edit(town);
  if (action === "found") {
    book(t, "built", -footholdRules.gold);
    useMaterials(t, footholdRules.materials);
    t.foothold = { founded: t.day, visits: 0, paused: false };
    news(t, "The Old Delve · A lamp hangs above the new foothold. The hook beside it is for the first crew home.", "story");
  } else {
    t.foothold!.paused = action === "pause";
    news(t, action === "pause" ? "The guild closed the floor 5 foothold. Its fittings stay in place." :
      "The lamp is lit again at the floor 5 foothold.", "story");
  }
  return t;
}

export function restLimit(t:TownState) {
  const lamps=t.foothold?.lamps && (t.foothold.stock?.glowcap??0)>0;
  return footholdRules.relief+(lamps?footholdRules.lampBonus:0);
}

// Evaluate on arrival. A breach during the expedition matters, as does a timely repair.
export function welcomeCrew(ix: Index, t: TownState, crew: string, depth: number, nonCombat: number) {
  const station = t.foothold;
  if (!station || depth <= footholdRules.floor || nonCombat <= 0 || !footholdStatus(ix,t).active) return 0;
  const relief = Math.min(restLimit(t), nonCombat);
  if (relief > footholdRules.relief) {
    const stock=station.stock!;
    stock.glowcap = stock.glowcap! - 1;
    if (!stock.glowcap) news(t,"Floor 5 used its last glowcap. The foothold still offers normal rest.");
  }
  station.visits++;
  station.last = { day: t.day, crew, depth, relief };
  if (station.visits === 1)
    news(t, crew+" hung the first lamp beside ours. The chalk mark beneath it reads “Home from floor "+depth+"”.", "story");
  return relief;
}
