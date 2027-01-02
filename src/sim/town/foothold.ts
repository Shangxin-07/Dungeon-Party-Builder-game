import {message} from "./stationLinks";
import type { Index } from "../library";
import { book, edit, news, useMaterials } from "./internal";
import { materialsShort } from "./read";
import { TownError, type TownState } from "./state";

import {stationRoute,footholdRules,availableSupply} from "./stationDuties";
export {footholdRules};

export function footholdStatus(ix: Index, t: TownState) {
  const {gold,materials}=footholdRules;
  const route=stationRoute(ix,t);
  const {obstruction}=route;
  const short = !t.foothold && materialsShort(ix, t, materials);
  const blocked = obstruction ?? (!t.foothold && t.gold < gold ? `Short of ${gold-t.gold} gold.` :
    short ? "Short of "+short+"." : undefined);
  // Give the guild time to send a patrol while the landing is still open.
  const {population,limit}=route;
  const warning=route.active && t.dungeon.hearts.emberstone?.way?.id!=="mended" &&
    population!==undefined && population>=Math.ceil(limit*5/6)
      ? "Floor 5 has "+population+" monsters. Hunt now. The foothold closes above "+limit+"."
      : undefined;
  return {...route,blocked,warning};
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
  const lamps=t.foothold?.lamps && availableSupply(t,"glowcap")>(t.foothold.facilities?.infirmary?.enabled?1:0);
  return footholdRules.relief+(lamps?footholdRules.lampBonus:0);
}

// Evaluate on arrival. A breach during the expedition matters, as does a timely repair.
export function welcomeCrew(ix: Index, t: TownState, crew: string, depth: number, nonCombat: number) {
  const station = t.foothold;
  if (!station || depth <= footholdRules.floor || nonCombat <= 0 || !footholdStatus(ix,t).active) return 0;
  const relief = Math.min(restLimit(t), nonCombat);
  if (relief > footholdRules.relief) {
    station.lampsUsed=(station.lampsUsed??0)+1;
    const stock=station.stock!;
    stock.glowcap = stock.glowcap! - 1;
    if (!stock.glowcap) news(t,"Floor 5 used its last glowcap. The foothold still offers normal rest.");
  }
  station.visits++;
  message(t,crew+" checked in from floor "+depth+" · "+relief+" fatigue relieved.");
  station.last = { day: t.day, crew, depth, relief };
  if (station.visits === 1)
    news(t, crew+" hung the first lamp beside ours. The chalk mark beneath it reads “Home from floor "+depth+"”.", "story");
  return relief;
}
