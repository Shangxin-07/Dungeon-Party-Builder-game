import {pendingRepairs} from "./map/activity";
import {commandIssue} from "../../sim/leadership";
import { cantLaunch, outingOf, partyOnFile, pickParty } from "../../sim/town";
import {healingNights} from "../../sim/town/read";
import {reconstruction,dependency} from "../../sim/town/buildings";
import {rescueArrival} from "../../sim/town/cage";
import {forecastWords,recentBreaches} from "../../sim/town/read";
import { equipmentAdvice } from "../../sim/town/career";
import type { Index } from "../../sim/library";
import { fatigueTier, heroSheet, type Hero } from "../../sim/hero";
import { readyHeroes } from "../../sim/town/career";
import { isLow } from "../../sim/morale";
import { breach, fitDefenders } from "../../sim/raid";
import { type ScoutingReport } from "../../sim/report";
import {
  awaySet, defence, forecast, materialsShort, materialWords, needsRenown, nextCommand,
  haggler, hirePrice, rosterSize, sellPrice, nextLevel, outingStatus, repairCost, underConstruction, type TownState, type TripReport,
} from "../../sim/town";

export type Action = { text: string; label: string; fold: string; target: string };

export function wallOptions(ix: Index, t: TownState) {
  if(t.dungeon.hearts.emberstone?.way?.id==="mended")return [];
  return ix.lib.buildings.flatMap(b => {
    const level = t.buildings[b.id] ?? 0;
    const broken = t.damaged.includes(b.id);
    const next = broken ? b.levels[level - 1] : nextLevel(ix, t, b.id);
    if (!next) return [];
    const points = (i: number) => b.levels[i]?.effects.reduce(
      (sum, e) => sum + (e.type === "defence" ? e.amount : 0), 0) ?? 0;
    const gain = broken ? points(level - 1) : points(level) - points(level - 1);
    if (gain <= 0) return [];
    const cost = broken ? repairCost(ix, t, b.id) : next.cost;
    const work = underConstruction(t, b.id);
    const short = broken ? undefined : materialsShort(ix, t, next.materials);
    const job=reconstruction(t,b.id);
    const supplies=broken&&(t.materials.timber??0)>=job.timber&&(t.materials["iron-ore"]??0)>=job.ore;
    const reason = work ? (work.repair?"being repaired":"under construction") : (!broken && (dependency(t,b.id)??needsRenown(ix, t, next))) ||
      (!supplies&&t.gold < cost ? "short " + (cost - t.gold) + " gold" : short ? "short " + short : "");
    const label = (broken ? "Review repair · " : level ? "Upgrade " : "Build ") + b.name;
    const materials = broken ? "or "+job.timber+" timber and "+job.ore+" iron ore" : materialWords(ix, next.materials);
    return [{ id: b.id, gain, label, cost, reason, materials, days: broken ? job.days : next.days }];
  }).sort((a, b) => Number(!!a.reason) - Number(!!b.reason) || a.days - b.days || a.cost - b.cost);
}

/** Do not infer future nights beyond what the guild can see. */
export function pressure(ix: Index, t: TownState) {
  if(t.dungeon.hearts.emberstone?.way?.id==="mended")return;
  const def = defence(ix, t, awaySet(t));
  const nights = forecast(ix, t);
  const wall=(day:number)=>defence(ix,{...t,dungeon:{...t.dungeon,days:t.dungeon.days+day-t.day}},awaySet(t));
  const risk = nights.find(n => n.strength > wall(n.day)) ?? nights.find(n => n.strength === wall(n.day) && n.strength > 0);
  if (risk) {
    const def=wall(risk.day);
    const when = risk.day === t.day ? "Tonight" : "Night " + risk.day;
    const wave = breach(risk.strength,def,risk.day,risk.day===t.day?recentBreaches(t):0);
    const gap = risk.strength - def;
    return when + " · " + forecastWords(risk) + " vs " + def + " defence · " +
      (gap ? "up to "+gap+" through · "+wave.name+(wave.fatigue?" · defenders +"+wave.fatigue+" fatigue":"") : "no margin");
  }
  const last = t.pit.at(-1);
  if (!nights.length && last && last.strength > 0 && last.strength >= def)
    return "Last night " + last.strength + " · defence now " + def + " · no forecast";
  return undefined;
}

export function recovery(ix: Index, t: TownState): Action | undefined {
  const away = awaySet(t);
  const home = t.roster.filter(h => !h.porter && !away.has(h.id));
  const fit = readyHeroes(ix, t);
  const funds = () => {
    const { bonus } = haggler(ix, t);
    return t.stash.reduce((sum, id) => sum + sellPrice(ix, ix.item(id), bonus,t), 0);
  };
  const stores = (text: string): Action => ({ text, label: "Sell spare gear", fold: "market", target: "store-room" });
  if (!home.length && !t.outings.length && !t.camp) {
    if (t.freeHires && t.recruits.length) return {
      text:"Your first recruits are waiting. Choose their classes and kit them out. Post a hand on salvage for timber.",
      label:"Meet recruits", fold:"recruits", target:"recruits-heading"
    };
    const cost = t.recruits.length ? Math.min(...t.recruits.map(h => hirePrice(ix, t, h)))
      : t.freeHires ? 0 : ix.lib.town.hireCost;
    if (t.gold < cost) {
      if (t.haul.length) return { text: "No adventurers remain. Sell loot to fund a new hire.",
        label: "Settle haul", fold: "back", target: "settle-haul" };
      const value = funds();
      if (t.gold + value >= cost) return stores("No adventurers remain. Raise " + (cost - t.gold) + " gold for a hire.");
      return { text: "No adventurers. Even selling all stores leaves you " + (cost - t.gold - value) +
        " gold short of a hire. Use Menu → Load to play another save or start in an empty slot.",
        label: "", fold: "", target: "" };
    }
    return { text: "No adventurers remain. " + (t.recruits.length ? "Hire before attempting a rescue." : "Pass a day for new recruits."),
      label: "Check recruits", fold: "recruits", target: "recruits-heading" };
  }
  const late = t.outings.find(o => outingStatus(ix, t, o) !== "out");
  if (late && !fit.length) {
    const search = t.outings.find(o => o.result.orders.rescue === late.id);
    if (search) return { text: search.name + " is searching for " + late.name + ". Use Next day to wait for news.",
      label: "Check search", fold: "away", target: "outing-" + search.id };
    if (t.haul.length) return { text: "Nobody is ready to search. Check the haul before paying for a hire.",
      label: "Settle haul", fold: "back", target: "settle-haul" };
  }
  if (late && !fit.length && t.roster.length < rosterSize(ix, t) && t.recruits.length) {
    const cost = Math.min(...t.recruits.map(h => hirePrice(ix, t, h)));
    if (t.gold >= cost) return { text: "No fit heroes at home. Consider hiring before sending a rescue.",
      label: "Check recruits", fold: "recruits", target: "recruits-heading" };
    if (funds() + t.gold >= cost) return stores("No fit heroes at home. A hire needs " + (cost - t.gold) + " more gold. Save enough kit for them.");
  }
  if (late && !fit.length) {
    const deadline = late.expected + ix.lib.rescue.giveUpDays;
    const timing = late.givenUp === undefined && deadline > t.day
      ? " The guild waits until day " + deadline + "." : "";
    return { text: late.name + " is overdue. Nobody is ready to search." + timing + " Use Next day to wait for news.",
      label: "Check party", fold: "away", target: "outing-" + late.id };
  }
  if (late) return { text: late.name + (outingStatus(ix, t, late) === "lost" ? " may be lost. " : " is overdue. ") +
      (fit.length < 2 ? "Avoid a solo rescue. Rest or recruit first." : "Check the search options before sending another party."),
    label: "Check party", fold: "away", target: "outing-" + late.id };
  const stranded = t.sites.filter(s => !s.outing && !s.visitor && s.trapped.length);
  const site = stranded.find(s => s.unknown || s.trapped.some(x => x.until >= rescueArrival(ix,t,s.floor)));
  if (!site && stranded.length) return {
    text: "Even leaving today, a rescue would arrive too late. Review the sites before risking another crew.",
    label: "Review sites", fold: "lost", target: "lost-heading",
  };
  if (site) return { text: "Heroes are trapped below. Prepare a fit rescue party.",
    label: "Plan rescue", fold: "lost", target: "lost-heading" };
  const broken=pendingRepairs(t);
  const damaged = broken.find(id => ix.building(id).levels.some(l => l.effects.some(e => e.type === "defence"))) ?? broken[0];
  if (damaged) {
    const cost = repairCost(ix, t, damaged);
    const name = ix.building(damaged).name;
    if (t.gold < cost && t.haul.length)
      return { text: name + " is down. Sell spare loot to help cover " + cost + " gold for repairs.",
        label: "Settle haul", fold: "back", target: "settle-haul" };
    if (t.gold < cost && funds() >= cost - t.gold)
      return stores(name + " needs " + (cost - t.gold) + " more gold for repairs. You can still sell from stores.");
    if (t.gold < cost && t.camp && fit.length)
      return { text: name + " needs " + (cost - t.gold) + " more gold. Work the seam before the guild opens.",
        label: "Work the seam", fold: "posts", target: "post-seam" };
    return { text: name + " is out of service. Repair costs " + cost + " gold." +
      (cost > t.gold ? " Short " + (cost - t.gold) + " gold." : ""),
      label: "View repair", fold: "buildings", target: "building-" + damaged };
  }
  const hurt = home.filter(h => h.injuries.length).sort((a,b) => Number(t.party.includes(b.id)) - Number(t.party.includes(a.id)));
  const hero = hurt[0];
  if (hero && (!fit.length || t.party.includes(hero.id) || t.raids.at(-1)?.day === t.day - 1)) {
    const days = healingNights(ix,t,Math.max(...hero.injuries.map(i => i.days)));
    return { text: hero.name + " needs " + days + (days === 1 ? " day" : " days") +
      " to heal. Rest with Next day" + (fit.length ? " or rotate in a fit hero." : "."),
      label: "Check roster", fold: "roster", target: "hero-card-" + hero.id };
  }

  if (t.sites.some(s => !s.outing && !s.visitor && (s.trapped.length || s.bodies.length || s.unknown)))
    return { text: "A party fell below. Check what can still be recovered.",
      label: "Review site", fold: "lost", target: "lost-heading" };
  const raid = t.raids.at(-1);
  if (raid?.day === t.day - 1 && raid.outcome !== "repelled" && t.dungeon.hearts.emberstone?.way?.id!=="mended")
    return { text: "Raid cost " + raid.goldStolen + " gold. Keep defenders home and staff the barricade.",
      label: "Staff posts", fold: "posts", target: "post-barricade" };
}

export function preparation(ix: Index, t: TownState, party: Hero[]) {
  const floor = t.orders.targetFloor;
  const away = new Set([...awaySet(t), ...t.party, ...t.porters]);
  const guard = fitDefenders(ix, t.roster.filter(h => !away.has(h.id))).length;
  const walls = defence(ix, t, away);
  const issues: string[] = [];
  const supplies = party.flatMap(h => h.pack).filter(id => ix.item(id).tags.includes("heal")).length;
  for (const h of party) {
    if (h.injuries.length) issues.push(h.name + " injured");
    else {
      const hp = Math.round(100 * h.hp / heroSheet(ix, h).derived.maxHp);
      if (hp < 100) issues.push(h.name + " at " + hp + "% HP");
    }
    if (fatigueTier(ix, h)) issues.push(h.name + " tired");
  }
  if (party.length === 1) issues.push("solo trip · nobody to help if downed");
  const low = party.filter(h => isLow(ix, h));
  if (low.length) issues.push("low morale · " + low.map(h => h.name).join(", "));
  if (!party.some(h => h.row === "front")) issues.push("no front row");
  const command = commandIssue(nextCommand(ix,t));
  if (command) issues.push(command);
  if (!supplies) issues.push("no healing supplies");
  if(t.dungeon.hearts.emberstone?.way?.id!=="mended"){
    issues.push(...equipmentAdvice(ix, floor, party));
    if (!guard) issues.push("no home guard");
    const before = defence(ix, t, awaySet(t));
    if (walls < before) issues.push("Defence if sent · "+before+" → "+walls);
  }
  return { issues, guard, walls, supplies, front: party.filter(h => h.row === "front").length };
}

export function floorAdvice(r: ScoutingReport, scouting: boolean) {
  const intel = r.intel;
  if (!intel) return scouting ? "Scout to learn what lives here. Scouts may still have to fight."
    : "Unscouted. Try a scout mission first if you’re unsure.";
  if (intel.stale) return "Old report from day " + intel.day + ". Scout again before relying on it.";
  const coverage = intel.rooms < intel.of ? "Partial map" : "Scouted";
  const risk = r.warnings.length ? "Check the warnings before pushing deeper."
    : intel.rooms < intel.of ? "Some rooms remain unknown." : "No known matchup issues.";
  return coverage + " · monster level " + intel.level + " · " + risk;
}

export function tripBalance(trip: TripReport) {
  if (trip.account) return;
  const sum = (values?: Record<string, number>) => Object.values(values ?? {}).reduce((a,b) => a+b, 0);
  const coins = trip.coins ?? trip.goldEarned;
  const gifts = trip.result.outcome === "wiped" || trip.result.outcome === "holed" ? 0 :
    trip.result.gifts?.reduce((n, g) => n + g.gold, 0) ?? 0;
  const shares = sum(trip.shares);
  const sales = trip.receipts?.sales ?? 0;
  const unknown = !trip.receipts && !!trip.held;
  return { coins, gifts, shares, sales, pending: trip.receipts?.pending.length ?? 0,
    net: unknown ? undefined : coins + gifts + sales - shares, xp: sum(trip.xp) };
}

/** A floor's last two delves found this few monsters or fewer: it's picked clean. */
const PICKED_CLEAN = 3;

/**
 * Push on deeper (playtest 2026-12-19): once the last two delves to a floor
 * came home with few kills there, suggest scouting the next floor. Kill
 * counts alone can't tell us what a trip earned. Only what the guild saw
 * (kills on its own trips), and only while a crew is still aimed that high.
 */
export function pushDeeper(ix: Index, t: TownState) {
  const delves = t.trips.filter((x) => {
    const o = x.result.orders;
    return !x.account && !o.rescue && !o.lair && (o.mission ?? "delve") === "delve" &&
      (x.result.outcome === "returned" || x.result.outcome === "retreated");
  });
  const last = delves.at(-1);
  if (!last) return;
  const floor = last.result.orders.targetFloor;
  if (floor >= t.dungeon.floors.length) return;
  const recent = delves.filter((x) => x.result.orders.targetFloor === floor).slice(-2);
  if (recent.length < 2) return;
  const kills = recent.map((x) => x.result.floorKills[floor] ?? 0);
  if (kills.some((k) => k > PICKED_CLEAN)) return;
  const aimed = [t.orders, ...t.parties.map((p) => p.orders)].some((o) => o.targetFloor <= floor);
  if (!aimed) return;
  const next = ix.floor(floor + 1);
  return { floor, next: floor + 1, name: next.name, kills, scouted: !!t.intel[floor + 1] };
}

/** Show the same readiness on the town overview and the saved crew itself. */
export function filedReadiness(ix: Index, town: TownState, slot: number) {
  const { heroes, porters } = partyOnFile(town, slot);
  let why: string | undefined;
  let issues: string[] = [];
  const out = [...heroes,...porters].map((h) => outingOf(town, h.id)).find(Boolean);
  if (out) why = `Away below with ${out.name}.`;
  else if (heroes.length) {
    try {
      const picked = pickParty(ix, town, slot);
      why = cantLaunch(ix, picked);
      issues = preparation(ix,picked,heroes).issues;
    } catch (e) {
      why = (e as Error).message;
    }
  }
  return { heroes, porters, out, why, issues };
}
