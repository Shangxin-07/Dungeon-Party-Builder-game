/**
 * Upgrading and repairing buildings, and the helpers who speed builds up.
 */
import type { Hero } from "../hero";
import type { Index } from "../library";
import { type TownState, TownError } from "./state";
import { awaySet, materialsShort, repairCost } from "./read";
import { branches, refitDays, type Specialisation } from "./specialisations";
import { book, edit, useMaterials, news } from "./internal";

export function refitBlock(ix:Index, town:TownState, key:Specialisation) {
  const {building, cost, materials} = branches[key];
  if (town.camp || town.closed) return "Requires an active guild.";
  if ((town.buildings[building] ?? 0) < 2) return "Requires level 2.";
  if (town.damaged.includes(building)) return "Repair it first.";
  if (underConstruction(town,building)) return "Wait for construction to finish.";
  if (town.specialisations?.[building] === key) return "Already installed.";
  const short = materialsShort(ix,town,materials);
  if (short) return "Short of " + short + ".";
  if (town.gold < cost) return "Need " + (cost-town.gold) + " more gold.";
}

export function refit(ix:Index, town:TownState, key:Specialisation):TownState {
  const why = refitBlock(ix,town,key);
  if (why) throw new TownError(why);
  const {building,cost,materials} = branches[key];
  const t = edit(town);
  book(t,"built",-cost);
  useMaterials(t,materials);
  t.construction.push({building,level:t.buildings[building]!,specialisation:key,daysLeft:refitDays,started:t.day});
  return t;
}

/** The next level of a building, if there is one. */
export function nextLevel(ix: Index, town: TownState, buildingId: string) {
  const def = ix.building(buildingId);
  const level = town.buildings[buildingId] ?? 0;
  return def.levels[level];
}

/** Why the town's name isn't big enough for this level yet (M8.19), or undefined. */
export function needsRenown(
  ix: Index,
  town: TownState,
  level: { renown?: number } | undefined,
): string | undefined {
  if (!level?.renown || town.renown >= level.renown) return undefined;
  const rank = ix.lib.renown.ranks.find((r) => r.at >= level.renown!);
  return `Needs ${level.renown} Renown${rank ? ` (${rank.name.toLowerCase()})` : ""}: the guild has ${town.renown}.`;
}

export function dependency(t:TownState,id:string){
  const level=(t.buildings[id]??0)+1;
  const need=id==="mine-cage"&&level>=4?["blacksmith",2] as const:
    id==="blacksmith"&&level>=3?["library",1] as const:
    id==="watchtower"&&level>=3?["gate",2] as const:undefined;
  if(need&&((t.buildings[need[0]]??0)<need[1]||t.damaged.includes(need[0])))
    return "Needs working "+need[0]+" level "+need[1]+".";
}

/** The work going on at a building, if any. */
export const underConstruction = (town: TownState, buildingId: string) =>
  town.construction.find((c) => c.building === buildingId);

/**
 * Pay for the next level (gold and any materials) and set the builders to work. It takes the level's
 * `days` to finish; until then the building works at its old level. One job
 * per building at a time, but different buildings can go up together.
 */
export function upgrade(ix: Index, town: TownState, buildingId: string): TownState {
  const next = nextLevel(ix, town, buildingId);
  if (!next) throw new TownError("It can't be built any bigger yet.");
  if (underConstruction(town, buildingId)) throw new TownError("The builders are already at it.");
  if (town.damaged.includes(buildingId)) throw new TownError("Repair it first.");
  const fame = dependency(town,buildingId)??needsRenown(ix, town, next);
  if (fame) throw new TownError(fame);
  if (town.gold < next.cost) throw new TownError("Not enough gold.");
  const short = materialsShort(ix, town, next.materials);
  if (short) throw new TownError(`Not enough materials: short of ${short}.`);
  const t = edit(town);
  book(t, "built", -next.cost);
  useMaterials(t, next.materials);
  const level = (t.buildings[buildingId] ?? 0) + 1;
  if (next.days <= 0) t.buildings[buildingId] = level;
  else t.construction.push({ building: buildingId, level, daysLeft: next.days, started: t.day });
  return t;
}

/**
 * Heroes resting in town who can lend the builders a hand (not away, not
 * injured, not knocked out), and how many days of work they add each day
 * between them (content/town.ts `helpers`).
 */
export function builderHands(
  ix: Index,
  town: TownState,
  away: ReadonlySet<string> = awaySet(town),
): { heroes: Hero[]; work: number } {
  const rules = ix.lib.town.helpers;
  const heroes = town.roster.filter(
    (h) => !away.has(h.id) && h.condition === "ok" && h.hp > 0 && !h.injuries.length,
  );
  const raw = heroes.reduce(
    (s, h) => s + rules.perHero * Math.max(0, 1 + (h.stats.STR - 10) * rules.perStr),
    0,
  );
  return { heroes, work: Math.min(rules.maxPerDay, raw) };
}

/**
 * A day's building work: a day off every job, plus whatever the heroes at
 * home add, oldest job first. Finished jobs take effect straight away.
 */
export function buildersWork(ix: Index, t: TownState, away: ReadonlySet<string>): void {
  if (!t.construction.length) return;
  advanceConstruction(t.construction, builderHands(ix, t, away).work);
  for(const c of t.construction){
    if(c.daysLeft<=0){
      if(c.repair)restoreBuilding(t,c.building);
      else if (c.specialisation) {
        (t.specialisations ??= {})[c.building] = c.specialisation;
        news(t,ix.building(c.building).name+" · "+branches[c.specialisation].name+" installed.","good");
      } else t.buildings[c.building]=c.level;
    }
  }
  t.construction = t.construction.filter((c) => c.daysLeft > 0);
}

export function reconstruction(t:TownState,id:string){
  const grade=t.damageGrade?.[id]??1;
  const level=t.buildings[id]??1;
  return {grade,days:(grade-1)*2,timber:3*grade*grade,ore:2*level*grade,
    label:["","Minor","Major","Severe"][grade]};
}

function restoreBuilding(t:TownState,id:string){
  t.damaged=t.damaged.filter(x=>x!==id);
  if(id==="cottages")delete t.folk.displacedSince;
  if(t.damageGrade)delete t.damageGrade[id];
}

// Repairs can overlap an upgrade. Finishing a repair must never roll back a level.
export function startRepairs(t:TownState,id:string){
  if(t.construction.some(c=>c.repair&&c.building===id))throw new TownError("Repairs already underway.");
  const {days}=reconstruction(t,id);
  if(days)t.construction.unshift({building:id,level:t.buildings[id]!,daysLeft:days,started:t.day,repair:true});
  else restoreBuilding(t,id);
}

export function repair(ix: Index, town: TownState, buildingId: string): TownState {
  if (!town.damaged.includes(buildingId)) throw new TownError("It isn't damaged.");
  const cost = repairCost(ix, town, buildingId);
  if (town.gold < cost) throw new TownError("Not enough gold.");
  const t = edit(town);
  book(t, "repairs", -cost);
  startRepairs(t,buildingId);
  return t;
}

/** Advance work only, shared with the forecast on copied jobs. */
export function advanceConstruction(jobs:{daysLeft:number;helped?:number}[],extra:number){
  for (const c of jobs) {
    c.daysLeft -= 1;
    if (extra > 0 && c.daysLeft > 0) {
      const banked = (c.helped ?? 0) + extra;
      const whole = Math.min(c.daysLeft, Math.floor(banked + 1e-9));
      c.daysLeft -= whole;
      c.helped = c.daysLeft > 0 ? banked - whole : 0;
      extra = 0;
    }
  }
}
