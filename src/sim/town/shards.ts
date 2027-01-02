/**
 * The Hearthstone's shards in town (DESIGN.md §20): which have been found,
 * which a trip can still find, the Library's work on the ones it finds, and
 * how far each floor is towards its Seal Stone. Where the shards are is
 * content (content/shards/); how a party finds them is in the expedition.
 */
import type { ShardSetDef, ShardSource } from "../../content/types";
import type { ExpeditionResult } from "../expedition";
import type { Index } from "../library";
import { knownMonsters, monsterTier } from "../research";
import { shardPlace, shardPlaces, shardSetOpen, stoneName } from "../shards";
import type { TownState } from "./state";
import { gainRenown } from "./renown";
import { news } from "./internal";

/** Shard sources a party still out has found: the town doesn't know yet, but they're gone. */
function takenBelow(town: TownState): Set<string> {
  return new Set(town.outings.flatMap((o) => o.result.shards ?? []));
}

/** Has this shard been found (by a party home, lost, or still out)? */
export const shardTaken = (town: TownState, id: string, below = takenBelow(town)) =>
  town.shards[id]?.found !== undefined || below.has(id);

/**
 * Shards a party setting off now could find: every bearer and cache not found
 * yet, and the Library's finds once it has worked out where they are.
 */
export function openShards(ix: Index, town: TownState): string[] {
  const below = takenBelow(town);
  const out: string[] = [];
  for (const [id, { set, source }] of shardPlaces(ix)) {
    if (!shardSetOpen(town.dungeon.floors.length, set)) continue;
    if (shardTaken(town, id, below)) continue;
    if (source.kind === "library" && town.shards[id]?.lead === undefined) continue;
    out.push(id);
  }
  return out;
}

export function cacheHint(n:number){
  return n>=2?"Cache mapped. A qualified scout can trace one mapped shard on the next targeted trip.":
    "Cache survey "+n+"/2. Return safely from this floor with a qualified scout to narrow the search.";
}

export const trailStages = ["No tracks", "Tracks found", "Territory narrowed", "Lair mapped"] as const;

export function bearerTrails(ix:Index, t:TownState, floor:number) {
  const trails=[];
  for(const [id,{set,source}] of shardPlaces(ix)) {
    if(source.kind!=="bearer" || source.floor!==floor || !shardSetOpen(t.dungeon.floors.length,set)
      || t.shards[id]?.found!==undefined) continue;
    const tracks=t.shards[id]?.tracks??0;
    trails.push({id,source,tracks,name:ix.monster(source.monster).name});
  }
  return trails;
}

export function huntHint(tracks:number,stand:number,name:string) {
  const intro=trailStages[tracks]+" ("+tracks+"/3). ";
  return intro+(tracks>=3 ? "Orders → Hunt → Challenge "+name+". " :
    "Scout or thin it out by at least 50% to advance one step on return. Try 75% for an earlier encounter. ")+
    "It takes "+stand+" combined levels of conscious heroes to face the bearer. Longer hunts risk exhaustion.";
}

export function cantChallenge(ix:Index,t:TownState,o=t.orders) {
  if(!o.bearer)return;
  const trail=bearerTrails(ix,t,o.targetFloor).find(row=>row.id===o.bearer);
  if(!trail || trail.id!==o.bearer || trail.tracks<3 || o.mission || o.rescue || o.lair || o.stone || o.seal || o.core || o.clearPercent)
    return "Choose a mapped bearer on a normal delve without other special orders.";
  const crew=t.outings.find(a=>a.result.orders.bearer===o.bearer || a.result.shards?.includes(o.bearer!));
  if(crew) return (crew.name || "A crew")+" is on this trail · "+
    (crew.expected<t.day?"overdue since day ":"expected home day ")+crew.expected+".";
  if(shardTaken(t,o.bearer))return "This shard has already been found.";
  const levels=t.roster.reduce((n,h)=>n+(t.party.includes(h.id)?h.level:0),0);
  if(levels<trail.source.stand)return "Bring at least "+trail.source.stand+" combined levels to challenge "+trail.name+".";
}

function trackHunt(ix:Index,t:TownState,r:ExpeditionResult) {
  const o=r.orders;
  if(!o || o.rescue || o.lair || o.stone || o.seal || o.core || o.bearer || r.deepestFloor<o.targetFloor) return;
  const scout=o.mission==="scout" && r.outcome==="returned";
  const hunt=!o.mission && (o.clearPercent??0)>=50 && (r.huntRooms>0 || r.outcome==="returned");
  if(!scout && !hunt)return;
  for(const trail of bearerTrails(ix,t,o.targetFloor)){
    if(trail.tracks>=3)continue;
    const tracks=trail.tracks+1;
    t.shards[trail.id]={...t.shards[trail.id],tracks};
    news(t,"Floor "+o.targetFloor+" · "+trailStages[tracks]+" ("+tracks+"/3). "+
      (tracks===3?"Challenge "+trail.name+" under Orders → Hunt.":"Scout again or hunt 50% or more to follow the trail."),"story");
  }
}

/** How many of this floor's shards are in the store room. */
export const shardsHeld = (town: TownState, set: ShardSetDef) => town.materials[set.item] ?? 0;

/**
 * A trip's shards are found (DESIGN.md §20): on the day the town hears of the
 * trip, whether they came home or lie below with a lost party. `home`: news.
 */
export function noteShards(ix: Index, t: TownState, result: ExpeditionResult, home: boolean, crew?: string): void {
  for (const id of result.shards ?? []) {
    if (!shardPlaces(ix).has(id)) continue;
    t.shards[id] = { ...t.shards[id], found: t.day, ...(home && crew ? {recoveredBy:crew} : {}) };
  }
  if (!home) return;
  trackHunt(ix,t,result);
  if(result.outcome==="returned")for(const id of new Set(result.cacheSearches??[])){
    const source=shardPlaces(ix).get(id)?.source;
    if(source?.kind!=="cache"||source.floor!==result.orders.targetFloor||shardTaken(t,id))continue;
    const searches=Math.min(2,(t.shards[id]?.searches??0)+1);
    t.shards[id]={...t.shards[id],searches};
    news(t,"Floor "+source.floor+" · "+cacheHint(searches),"story");
  }
  for(const id of new Set(result.shards??[])){
    const place=shardPlaces(ix).get(id);
    if(place?.source.kind==="bearer")news(t,ix.monster(place.source.monster).name+" defeated in "+ix.floor(place.source.floor).name+". The crew brought the shard home.","story");
  }
  // The valley hears of every shard the guild brings home (M8.19).
  gainRenown(ix, t, "shard", (result.shards ?? []).filter((id) => shardPlaces(ix).has(id)).length);
  const sets = new Set((result.shards ?? []).flatMap((id) => shardPlaces(ix).get(id)?.set ?? []));
  for (const set of sets) {
    const held = shardsHeld(t, set);
    const need = set.shards.length;
    news(
      t,
      held >= need
        ? `A shard of the ${stoneName(set)} came home from below. The guild has all ${need} of floor ${set.floor}'s shards: enough to forge its Seal Stone.`
        : `A shard of the ${stoneName(set)} came home from below: ${held} of the ${need} that would seal floor ${set.floor}.`,
      "good",
    );
  }
}

/** A Library shard is open to study: not found, not worked out, and every monster it needs Studied. */
export function shardStudyOpen(ix: Index, town: TownState, id: string, known=knownMonsters(town)): boolean {
  const { set, source } = shardPlace(ix, id);
  if (source.kind !== "library" || shardTaken(town, id)) return false;
  if (!shardSetOpen(town.dungeon.floors.length, set)) return false;
  if (town.shards[id]?.lead !== undefined) return false;
  return source.monsters.every((m) => monsterTier(ix, town, m,known) >= 2);
}

/** Research points into finding a shard; news when the Library works out where it is. */
export function studyShard(ix: Index, t: TownState, id: string, points: number): void {
  const { source } = shardPlace(ix, id);
  if (source.kind !== "library" || points <= 0 || !shardStudyOpen(ix, t, id)) return;
  const now = Math.round(((t.shards[id]?.points ?? 0) + points) * 10) / 10;
  t.shards[id] = { ...t.shards[id], points: now };
  if (now >= source.points) {
    t.shards[id] = { ...t.shards[id], lead: t.day };
    gainRenown(ix, t, "survey");
    news(t, source.lead + " · +" + ix.lib.renown.deeds.survey + " Renown for mapping the shard.", "good");
  }
}

/** Where one shard stands, for the Hearthstone panel. */
export interface ShardStatus {
  id: string;
  kind: ShardSource["kind"];
  /** The floor a party has to go to for it. */
  floor: number;
  /** "found" (the day is in `day`), "lead" (the Library knows where), "open". */
  state: "found" | "lead" | "open";
  day?: number;
  /** What the guild knows, in words. */
  text: string;
  /** Library shards: points so far and needed, once it can be studied. */
  points?: number;
  need?: number;
}

/** Every floor's shards: how many are in the store, how many it takes, and where the rest are. */
export function shardProgress(
  ix: Index,
  town: TownState,
): { set: ShardSetDef; held: number; need: number; shards: ShardStatus[] }[] {
  const open = ix.lib.shards.filter((set) => shardSetOpen(town.dungeon.floors.length, set));
  const known=knownMonsters(town);
  return open.map((set) => ({
    set,
    held: shardsHeld(town, set),
    need: set.shards.length,
    shards: set.shards.map((source): ShardStatus => {
      const s = town.shards[source.id];
      const base = { id: source.id, kind: source.kind, floor: source.floor };
      if (s?.found !== undefined)
        return { ...base, state: "found", day: s.found, text: foundWords(ix, source) };
      // Even a lead being carried home stays public until the report arrives.
      if (source.kind === "library") {
        if (s?.lead !== undefined)
          return {
            ...base,
            state: "lead",
            day: s.lead,
            text: `The Library has marked where it lies on floor ${source.floor}. The next party through can dig it out.`,
          };
        const ready = shardStudyOpen(ix, town, source.id,known);
        const names = source.monsters.filter((m) => monsterTier(ix, town, m,known) < 2).map((m) => ix.monster(m).name);
        return {
          ...base,
          state: "open",
          text: ready
            ? `${source.hint} It can be studied at the Library now.`
            : `${source.hint} (Needs ${names.join(" and ")} Studied.)`,
          ...(ready ? { points: s?.points ?? 0, need: source.points } : {}),
        };
      }
      return { ...base, state: "open", text: source.hint+(source.kind==="cache"?" "+cacheHint(s?.searches??0):"") };
    }),
  }));
}

function foundWords(ix: Index, source: ShardSource): string {
  if (source.kind === "bearer") return `Taken from ${ix.monster(source.monster).name}.`;
  if (source.kind === "cache") return `Found hidden on floor ${source.floor}.`;
  return `Dug out on floor ${source.floor}, where the Library said.`;
}

/** Keep later discoveries from moving the goalposts for the first stone. */
export function shardSummary(floors:ReturnType<typeof shardProgress>) {
  const totals = new Map<string,{found:number;need:number}>();
  for (const f of floors) {
    const stone=stoneName(f.set);
    const row=totals.get(stone) ?? {found:0,need:0};
    row.need+=f.need;
    row.found+=f.shards.filter(x=>x.state==="found").length;
    totals.set(stone,row);
  }
  return [...totals].map(([stone,x])=>stone+" · "+x.found+" of "+x.need+" shards found").join(" · ");
}
