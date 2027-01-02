import {openings} from "./town/openings";
import {validAppeals} from "./town/appealSave";
import {validCouncil} from "./town/councilSave";
import {validTrade} from "./town/tradeSave";
import {validLocalTies} from "./town/localTies";
import {validRegionLife} from "./town/regionLife";
import {validGuildTies} from "./town/guildTies";
import {signWithRival,validBanners} from "./town/rivalService";
import {recordVisit,validOverland} from "./town/overland";
import {validMasters} from "./town/guildMaster";
import {validRetirement} from "./town/retirement";
import {validWills} from "./town/wills";
import {identity,validIdentity} from "./identity";
import {validPlans} from "./town/births";
import {validFeatures} from "./town/familyTree";
import {validSchool} from "./town/education";
import {validCare} from "./town/childCare";
import {validVariations} from "./town/variation";
import {validRelationships} from "./town/relationships";
import {visits} from "./town/visitHistory";
import {validSocial,seeCivilian} from "./town/social";
import {validAmbitions} from "./town/ambitions";
import {validCivic} from "./town/civic";
import {validSites} from "./town/districts";
import {validMoves} from "./town/neighbourhoods";
import {validLand} from "./town/expansion";
import {validVentures} from "./town/ventures";
import {validDemand} from "./town/demand";
import {validBusinesses} from "./town/localWork";
import {validEconomy} from "./town/economy";
import {clearHunts} from "./town/core";
import {validEndeavour} from "./town/afterStone";
import {legacies} from "./town/heartLegacy";
import {startStationLife} from "./town/stationLife";
import {validateApprenticeships} from "./town/professions";
import { choicesFor } from "./town/specialisations";
import {distinctions} from "./distinctions";
import { ARCHIVE_LIMIT,packTrip,unpackTrip,type PackedTrip } from "./replayArchive";
import {populateHomes} from "./town/civilians";
import {migratePeople} from "./town/migratePeople";
import {recoverLinks} from "./town/people";
import {syncFamilies} from "./town/origins";
import {welcomeBack} from "./town/care";
import { rememberMaster } from "./town/loyalty";
import { emptyCompanions } from "./town/companions";
/**
 * Saves (DESIGN.md §13). A save is the TownState as JSON with a version
 * number. Saves store ids, not copies of content, so they keep working as
 * content changes. When TownState changes shape, bump TOWN_VERSION and add a
 * step to MIGRATIONS that turns the previous version into the new one. Before
 * bumping, add a save from the old version to fixtures/saves/ (see its README).
 *
 * Where saves are kept (browser storage, a file) is the UI's business; this
 * file only reads, upgrades and writes them.
 */
import { rollAlignment } from "./alignment";
import { rollBackstory } from "./backstory";
import {validAdministration} from "./town/administration";
import { addNewFloors, addNewHearts, newDungeon } from "./dungeon";
import { rollPersonality, type Hero } from "./hero";
import type { Index } from "./library";
import { TOWN_VERSION, tidyFreeHires, type TownState, type TripReport } from "./town";
import { storyDue } from "./town/story";

/** What goes in an exported save file. */
export interface SaveFile {
  game: "dungeon-party-builder";
  version: number;
  /** ISO time it was written. */
  savedAt: string;
  town: Omit<TownState,"trips"> & {trips:(PackedTrip|TripReport)[]; lastTripIndex?:number};
}

/** A short description of a save, for the save slots list. */
export interface SaveSummary {
  day: number;
  gold: number;
  heroes: number;
  fallen: number;
}

type Raw = Record<string, unknown> & { version: number };

/** Each step upgrades a save from version `from` to `from + 1`. */
const MIGRATIONS: Record<number, (ix: Index, old: Raw) => Raw> = {
  // M3 → M4: the dungeon starts keeping its population, and raids exist.
  1: (ix, old) => {
    const lastTrip = old.lastTrip as Record<string, unknown> | undefined;
    if (lastTrip) {
      lastTrip.raids = [];
      const result = lastTrip.result as Record<string, unknown>;
      result.floorKills ??= {};
    }
    return {
      ...old,
      version: 2,
      dungeon: newDungeon(ix),
      damaged: [],
      pit: [],
      raids: [],
    };
  },
  // Buildings start taking days to put up.
  2: (_ix, old) => ({ ...old, version: 3, construction: [] }),
  // M5: heroes get personalities, morale and XP; lost parties can be rescued.
  // Personalities are worked out from each hero's id, name and stats, so a
  // hero gets the same one every time the save is loaded.
  3: (ix, old) => {
    const upgrade = (h: Hero): Hero => ({
      ...rollPersonality(ix, h.id, h.name, h.stats, h.classId),
      ...h,
      xp: h.xp ?? 0,
      levelUps: h.levelUps ?? [],
      moraleLog: h.moraleLog ?? [],
    });
    const records = old.records as Record<string, Record<string, unknown>>;
    for (const r of Object.values(records)) {
      r.deepest ??= 0;
      r.seen ??= [];
    }
    return {
      ...old,
      version: 4,
      roster: (old.roster as Hero[]).map(upgrade),
      recruits: (old.recruits as Hero[]).map(upgrade),
      sites: [],
      scavenged: [],
      departed: [],
      nextThingId: 1,
      news: [],
    };
  },
  // M6: the guild keeps accounts (wages are worked out from content, not saved).
  4: (_ix, old) => ({ ...old, version: 5, ledger: [] }),
  // M6: heroes get tired and hurt, and veterans ask for raises. Everyone
  // starts rested and whole, and nobody asks until they've gained more levels.
  5: (_ix, old) => {
    const fresh = (h: Hero): Hero => ({
      ...h,
      fatigue: h.fatigue ?? 0,
      injuries: h.injuries ?? [],
      pay: h.pay ?? 0,
      payLevel: h.payLevel ?? h.level,
    });
    const sites = (old.sites as { trapped: { hero: Hero }[] }[]).map((s) => ({
      ...s,
      trapped: s.trapped.map((x) => ({ ...x, hero: fresh(x.hero) })),
    }));
    return {
      ...old,
      version: 6,
      roster: (old.roster as Hero[]).map(fresh),
      recruits: (old.recruits as Hero[]).map(fresh),
      sites,
    };
  },
  // M6: recruits can arrive untrained; old games have no free hires left.
  6: (_ix, old) => ({
    ...old,
    version: 7,
    freeHires: 0,
    secrets: { found: 0, missed: 0, gold: 0 },
  }),
  7: (_ix, old) => ({ ...old, version: 8, porters: [] }),
  // M6: parties on file.
  8: (_ix, old) => ({ ...old, version: 9, parties: [] }),
  // M6: freeform classes. Every level so far went into the hero's one class,
  // including level-ups waiting to be spent (their stat gains are already in).
  9: (_ix, old) => {
    const upgrade = (h: Hero): Hero => ({
      ...h,
      classes: h.classes ?? (h.untrained || h.porter ? {} : { [h.classId]: h.level }),
      levelUps: (h.levelUps ?? []).map((l) => ({ ...l, classId: l.classId ?? h.classId })),
    });
    const lastTrip = old.lastTrip as { party: Hero[] } | undefined;
    return {
      ...old,
      version: 10,
      roster: (old.roster as Hero[]).map(upgrade),
      recruits: (old.recruits as Hero[]).map(upgrade),
      sites: (old.sites as { trapped: { hero: Hero }[] }[]).map((s) => ({
        ...s,
        trapped: s.trapped.map((x) => ({ ...x, hero: upgrade(x.hero) })),
      })),
      lastTrip: lastTrip && { ...lastTrip, party: lastTrip.party.map(upgrade) },
      raids: (old.raids as { defenders: Hero[] }[]).map((r) => ({
        ...r,
        defenders: r.defenders.map(upgrade),
      })),
    };
  },
  // M6: alignment. Worked out from each hero's id and name, so a hero gets
  // the same one every time the save is loaded.
  10: (ix, old) => {
    const upgrade = (h: Hero): Hero => ({
      ...h,
      alignment: h.alignment ?? rollAlignment(ix, h.id, h.name),
    });
    const lastTrip = old.lastTrip as { party: Hero[] } | undefined;
    return {
      ...old,
      version: 11,
      roster: (old.roster as Hero[]).map(upgrade),
      recruits: (old.recruits as Hero[]).map(upgrade),
      sites: (old.sites as { trapped: { hero: Hero }[] }[]).map((s) => ({
        ...s,
        trapped: s.trapped.map((x) => ({ ...x, hero: upgrade(x.hero) })),
      })),
      lastTrip: lastTrip && { ...lastTrip, party: lastTrip.party.map(upgrade) },
      raids: (old.raids as { defenders: Hero[] }[]).map((r) => ({
        ...r,
        defenders: r.defenders.map(upgrade),
      })),
    };
  },
  // M6: the fallen leave bodies. Sites listed the dead by name only, with no
  // hero to bring back or to rise, so those names stay on the memorial alone.
  11: (_ix, old) => {
    const lastTrip = old.lastTrip as { result: Record<string, unknown> } | undefined;
    if (lastTrip) {
      lastTrip.result.bodies ??= [];
      lastTrip.result.risenMet ??= [];
      lastTrip.result.risenSlain ??= [];
    }
    return {
      ...old,
      version: 12,
      sites: (old.sites as Record<string, unknown>[]).map((s) => ({ ...s, bodies: [] })),
      bodies: [],
      risen: [],
    };
  },
  // Materials (DESIGN.md §8): the guild's store starts empty.
  12: (_ix, old) => ({ ...old, version: 13, materials: {} }),
  // Posts round the pit (DESIGN.md §8). Older games are past the opening.
  13: (_ix, old) => ({ ...old, version: 14, posts: {} }),
  // Background trips (M7.02): nobody is out, and the last trip starts the list.
  14: (_ix, old) => ({
    ...old,
    version: 15,
    outings: [],
    trips: old.lastTrip ? [old.lastTrip] : [],
  }),
  // The debrief (M7.03): hauls already sold, nothing waiting, and the old way as the rule.
  15: (_ix, old) => ({ ...old, version: 16, haul: [], haulRule: "sell" }),
  16: (_ix, old) => ({ ...old, version: 17, research: { monsters: {}, shelf: [], desks: [] } }),
  // M7.19: everything later versions added without a bump is filled in once
  // here, so the game no longer checks for it being missing all over the place.
  17: (_ix, old) => {
    forEachHero(old, (h) => {
      h.classes ??= {};
      h.levelUps ??= [];
      h.injuries ??= [];
      h.fatigue ??= 0;
      h.pay ??= 0;
    });
    return {
      ...old,
      version: 18,
      intel: old.intel ?? {},
      sightings: old.sightings ?? {},
      workshops: old.workshops ?? {},
      folk: old.folk ?? { count: 0, food: 0, jobs: {} },
      offers: old.offers ?? [],
      lairs: old.lairs ?? {},
    };
  },
  // M8.16: the Hearthstone's shards (DESIGN.md §20). Nothing found yet.
  18: (_ix, old) => ({ ...old, version: 19, shards: {} }),
  // M8.17: stairs shut for good with Seal Stones. None yet.
  19: (_ix, old) => ({
    ...old,
    version: 20,
    dungeon: { ...(old.dungeon as Record<string, unknown>), stones: {} },
  }),
  // M8.18: a set stone is a gateway, Shut at level 1 as before.
  20: (_ix, old) => {
    const dungeon = old.dungeon as { stones: Record<string, Record<string, unknown>> };
    const stones = Object.fromEntries(
      Object.entries(dungeon.stones).map(([f, s]) => [
        f,
        { setting: "shut", strain: 0, level: 1, damaged: false, ...s },
      ]),
    );
    return { ...old, version: 21, dungeon: { ...dungeon, stones } };
  },
  // M8.19: Renown, for what the guild has already done: shards found, stones
  // set and lairs' beasts killed (contracts and petitions weren't counted).
  21: (ix, old) => {
    const deeds = ix.lib.renown.deeds;
    const count = (r: unknown, f: (x: Record<string, unknown>) => boolean) =>
      Object.values((r ?? {}) as Record<string, Record<string, unknown>>).filter(f).length;
    const dungeon = old.dungeon as { stones?: unknown };
    const renown =
      count(old.shards, (x) => x.found !== undefined) * deeds.shard +
      count(dungeon.stones, () => true) * deeds.stone +
      count(old.lairs, (x) => x.slain !== undefined) * deeds.lair;
    return { ...old, version: 22, renown: Math.max(0, renown) };
  },
  // M8.20: dig sites on held floors. None yet.
  22: (_ix, old) => ({ ...old, version: 23, digs: {} }),
  // M8.21: story chapters. Those the guild has already earned are open, as
  // of today, without the news.
  23: (ix, old) => {
    const t = { ...old, story: {} } as unknown as TownState;
    const story = Object.fromEntries(
      ix.lib.story
        // Nobody could reach a heart before M8.22 (and the save has no record of it yet).
        .filter((c) => c.when.kind !== "core" && c.when.kind !== "way" && storyDue(ix, t, c.when))
        .map((c) => [c.id, t.day]),
    );
    return { ...old, version: 24, story };
  },
  // M8.22: the Hearthstone's heart, beating.
  24: (_ix, old) => ({
    ...old,
    version: 25,
    dungeon: { ...(old.dungeon as object), core: { reached: 0, shut: null } },
  }),
  // M8.29: backstories and surnames, rolled from each hero's id and name as
  // new heroes' are, so every copy of a hero (roster, trips, bodies) agrees.
  25: (ix, old) => {
    forEachHero(old, (h) => {if(!h.backstory)Object.assign(h, rollBackstory(ix, h.id, h.name, h.alignment));});
    return { ...old, version: 26 };
  },
  // M8.31: backstory moments. Nobody has had one yet.
  26: (_ix, old) => {
    forEachHero(old, (h) => (h.moments ??= []));
    return { ...old, version: 27 };
  },
  // M8.38: more than one heart (DESIGN.md §21). The one there was is the
  // Hearthstone's, and every trip that went to a heart went to that one.
  27: (_ix, old) => {
    const { core, ...dungeon } = old.dungeon as { core: unknown };
    forEachCoreVisit(old, (v) => (v.heart = "hearthstone"));
    return { ...old, version: 28, dungeon: { ...dungeon, hearts: { hearthstone: core } } };
  },
  // Old reports cannot reliably identify who witnessed each rescue.
  // Personal histories start on the first relevant event. No invented past trips.
  41: (_ix, old) => ({...old,version:42}),
  42: (_ix, old) => ({...old,version:43}),
  43: (_ix, old) => ({...old,version:44}),
  53: (_ix, old) => ({...old,version:54}), // The wire format now shares the latest report.
  54: (_ix, old) => ({...old,version:55}),
  55: (_ix, old) => ({...old,version:56}), // Existing towns have no outer grants.
  56: (_ix, old) => ({...old,version:57}), // Existing districts start with basic housing.
  62: (_ix, old) => ({...old,version:63}), // Preserve existing parent and sponsor IDs.
  79: (_ix,old)=>({...old,version:80}), // No retroactive discoveries, goals or changes of master.
  78: (_ix,old)=>{
    // v78 removed cargo before booking provisions. An opening row made
    // after dispatch already excludes it. Only restore an unbooked outflow
    // when the old manifest and that day's stock difference agree.
    const {economy,overland,folk}=old as unknown as TownState;
    if(Array.isArray(economy)&&Array.isArray(overland?.active)&&Array.isArray(overland.reports)){
      const trips=[...overland.active,...overland.reports];
      economy.forEach((r,i)=>{
        if(!r)return;
        const closing=economy[i+1]?.food??folk?.food;
        const missing=r.food+r.grown+r.bought+r.donated-r.eaten-r.overflow-(r.sent??0)-closing;
        if(missing<=0)return;
        const total=trips.reduce((n,a)=>n+(a?.job==="delivery"&&a.left===r.day
          ?Number(/^(\d+) food$/.exec(a.cargo)?.[1]??0):0),0);
        if(total===missing)r.shipped=total;
      });
    }
    return {...old,version:79};
  },
  77: (_ix,old)=>({...old,version:78,appeals:undefined}), // No historical appeals or pledges.
  76: (_ix,old)=>({...old,version:77,council:undefined}), // Adopt no law on behalf of an older guild.
  75: (_ix,old)=>({...old,version:76,trade:undefined}), // No agreement or outstanding charge.
  74: (_ix,old)=>({...old,version:75,localTies:undefined}), // Record new returns only.
  73: (_ix,old)=>({...old,version:74,regionLife:undefined}), // Start regional accounts on the next morning.
  72: (_ix,old)=>({...old,version:73}), // Standing starts with trips completed from now on.
  71: (_ix,old)=>({...old,version:72}), // Older journeys have no commission attached.
  70: (_ix,old)=>{
    // Preserve the original postcard. Only outstanding rival letters start a tour.
    const t=old as unknown as TownState;
    for(const card of t.companions?.exits??[]){
      if(card.letter==="rival")signWithRival(t,card,"legacy");
    }
    return {...old,version:71};
  },
  69: (_ix,old)=>{
    const log=(old as unknown as TownState).overland;
    if(log){
      log.visits=[];
      if(Array.isArray(log.reports))for(const r of log.reports)if(r)recordVisit(log.visits,r);
    }
    return {...old,version:70};
  },
  68: (_ix,old)=>({...old,version:69}),
  67: (_ix,old)=>{
    const t=old as unknown as TownState;
    return {...old,version:68,regionSeed:(t.advisor?.seed??t.seed)>>>0};
  },
  66: (_ix,old)=>{
    const t=old as unknown as TownState;
    // Only reconstruct a handover if the old service record names its heir.
    for(const [id,r] of Object.entries(t.records)){
      const b=r.bequest;
      if(!b?.heir||!b.day||!b.heirName||!t.records[b.heir])continue;
      const owner=t.roster.find(h=>h.id===b.heir)??t.bodies.find(x=>x.hero.id===b.heir)?.hero??
        t.settlement?.retired.find(x=>x.hero.id===b.heir)?.hero;
      const name=owner?.roots?.name??t.memorial.find(m=>m.heroId===id)?.name??
        t.settlement?.retired.find(x=>x.hero.id===id)?.hero.name??"a former bearer";
      t.records[b.heir]!.received??={relic:{...owner?.inherited??b.relic},chain:[
        {day:b.day,from:{id,name},to:{id:b.heir,name:b.heirName}}
      ]};
    }
    return {...old,version:67};
  },
  65: (_ix, old) => {
    const t=old as unknown as TownState;
    // Keep all old layers and name rolls. Only new people use the new art.
    for(const p of Object.values(t.people??{})){
      const sex=["mother","daughter","sister"].includes(p.role)?"female":
        ["father","brother","son"].includes(p.role)?"male":undefined;
      p.identity??={...identity(p.id,p.name,sex),legacy:true};
    }
    forEachHero(t,h=>{h.identity??=t.people?.[h.id]?.identity??{...identity(h.id,h.name),legacy:true};});
    return {...old,version:66};
  },
  64: (_ix, old) => ({...old,version:65}), // Preserve faces on existing applications and signed heroes.
  63: (_ix, old) => ({...old,version:64}), // Existing apprentices keep their trade.
  61: (_ix, old) => ({...old,version:62}), // No inferred relationships.
  60: (_ix, old) => {
    const t=old as unknown as TownState;
    for(const h of t.roster)for(const v of visits(t,h.id)){
      if(v.returned&&v.personId&&(v.plan||v.kind==="friend"))
        seeCivilian(t,h,v.personId,v.plan?"a personal visit":"helping a friend",v.returned);
    }
    return {...old,version:61};
  },
  59: (_ix, old) => {
    if(Array.isArray(old.economy))for(const row of old.economy)if(row&&typeof row==="object")row.housing=0;
    return {...old,version:60};
  },
  58: (_ix, old) => ({...old,version:59}), // Each existing grant has a free civic plot.
  57: (_ix, old) => ({...old,version:58}), // Existing grants start without work sites.
  52: (_ix, old) => ({...old,version:53}), // Additional spending controls are opt-in.
  51: (_ix, old) => ({...old,version:52}), // Desks keep their existing assignments.
  50: (_ix, old) => ({...old,version:51}), // Workshop targets start off.
  49: (_ix, old) => ({...old,version:50}), // Existing repair reserves remain in force until edited.
  48: (_ix, old) => ({...old,version:49}), // Earlier endings remain available without inventing witnesses.
  47: (_ix, old) => ({...old,version:48}), // Existing graves keep their original records.
  46: (_ix, old) => ({...old,version:47}), // watch snapshots begin with the next raid
  45: (_ix, old) => ({...old,version:46}), // optional memory, reports and decision clocks
  44: (_ix, old) => ({...old,version:45}), // tracks and gateway histories start on the next event
  40: (_ix, old) => {
    const t = old as unknown as TownState;
    for (const h of [...t.roster, ...t.bodies.map(b=>b.hero), ...(t.settlement?.retired ?? []).map(r=>r.hero)]) {
      const record=t.records[h.id];
      if(record && h.legacy?.relic) record.bequest={relic:{...h.legacy.relic}};
    }
    return {...old,version:41};
  },
  39: (_ix, old) => {
    const t = old as unknown as TownState;
    for (const l of t.civilianLosses ?? []) if (l.fate === "taken" && !l.rescued)
      l.reactions = Object.fromEntries(l.person.connections.map(id => [id, {heard:l.day}]));
    return {...old,version:40};
  },
  38: (_ix, old) => ({...old,version:39}),
  37: (_ix, old) => ({...old,version:38}),
  36: (_ix, old) => ({...old,version:37}),
  35: (_ix, old) => {
    populateHomes(old as unknown as TownState);
    return {...old,version:36};
  },
  34: (ix,old) => {
    migratePeople(ix,old as unknown as TownState);
    return {...old,version:35};
  },
  33: (ix,old) => {
    syncFamilies(ix,old as unknown as TownState);recoverLinks(old as unknown as TownState);
    return {...old,version:34};
  },
  32: (ix, old) => {
    const t=old as unknown as TownState;
    syncFamilies(ix,t);
    return {...old,version:33};
  },
  31: (_ix, old) => {
    const t=old as unknown as TownState;
    for(const h of t.roster)for(const b of t.companions.bonds[h.id]??[])
      if(b.connection)(h.contacts??={})[b.id]=b.connection;
    const counts:Record<string,number>={};
    for(const h of t.roster){
      if(h.legacy?.stage)counts["trail-"+h.backstory]=1;
      if(h.revival)welcomeBack(t,h);
    }
    const guest=t.evenings?.visitor;
    if(guest)for(const h of [guest.hero,...t.recruits.filter(h=>h.id===guest.hero.id)])
      (h.contacts??={})[guest.from]=guest.relation;
    return {...old,version:32,sceneCounts:counts};
  },
  30: (_ix, old) => {
    const t=old as unknown as TownState;
    const people=[...t.roster,...(t.settlement?.retired??[]).map(r=>r.hero),
      ...t.bodies.map(b=>b.hero),...t.sites.flatMap(s=>s.bodies.map(b=>b.hero))];
    for(const h of people){
      const stage=h.legacy?.stage, record=t.records[h.id];
      if(record&&(stage===1||stage===2))record.unfinishedTrail={name:h.name,backstory:h.backstory,stage};
    }
    return {...old,version:31,investigations:[]};
  },
  29: (_ix, old) => ({ ...old, version: 30 }),
  28: (_ix, old) => ({ ...old, version: 29, companions: emptyCompanions() }),
};

/** Every trip result's visit to a heart (`result.core`), anywhere in a save. */
function forEachCoreVisit(raw: unknown, fn: (v: { heart?: string }) => void): void {
  if (!raw || typeof raw !== "object") return;
  if (Array.isArray(raw)) {
    for (const x of raw) forEachCoreVisit(x, fn);
    return;
  }
  const o = raw as Record<string, unknown>;
  const v = o.core as Record<string, unknown> | undefined;
  if (v && typeof v === "object" && typeof v.day === "number" && typeof v.shut === "boolean")
    fn(v as { heart?: string });
  for (const x of Object.values(o)) forEachCoreVisit(x, fn);
}

/**
 * Every hero anywhere in a save (the roster, trips, sites, bodies, raids,
 * visitors...): anything shaped like one, found by walking the whole save.
 */
function forEachHero(raw: unknown, fn: (h: Hero) => void): void {
  if (!raw || typeof raw !== "object") return;
  if (Array.isArray(raw)) {
    for (const x of raw) forEachHero(x, fn);
    return;
  }
  const o = raw as Record<string, unknown>;
  const isHero =
    typeof o.id === "string" &&
    typeof o.classId === "string" &&
    Array.isArray(o.perks) &&
    !!o.stats &&
    typeof o.stats === "object";
  if (isHero) fn(o as unknown as Hero);
  for (const v of Object.values(o)) forEachHero(v, fn);
}

/**
 * Read a town from parsed JSON, upgrading old versions. Returns undefined if
 * it isn't a town, or is from a newer version of the game than this one.
 */
export function migrateTown(ix: Index, raw: unknown): TownState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  let town = raw as Raw;
  if (typeof town.version !== "number" || !Array.isArray(town.roster)) return undefined;
  // Migrations own one working copy. Recopying every replay at every step
  // made imports proportional to both save size and the number of upgrades.
  if (town.version < TOWN_VERSION) town = structuredClone(town);
  while (town.version < TOWN_VERSION) {
    const step = MIGRATIONS[town.version];
    if (!step) return undefined;
    town = step(ix, town);
  }
  if (town.version !== TOWN_VERSION) return undefined;
  const t = town as unknown as TownState;
  if(town.opening!==undefined&&(typeof town.opening!=="string"||town.opening==="camp"||!Object.hasOwn(openings,town.opening)))
    throw new Error("Unknown campaign opening.");
  if(Object.values(t.records??{}).some(r=>r.owedWhenLost!==undefined&&(!Number.isSafeInteger(r.owedWhenLost)||r.owedWhenLost<0)))
    throw new Error("Damaged outstanding share balance.");
  if(t.administration!==undefined&&!validAdministration(t.administration))throw new Error("Damaged advisor instructions.");
  if(t.delegation?.repairBuildings!==undefined&&typeof t.delegation.repairBuildings!=="boolean")throw new Error("Damaged maintenance instructions.");
  if(!Number.isInteger(t.regionSeed)||t.regionSeed<0||t.regionSeed>0xffffffff)throw new Error("Damaged regional map seed.");
  for(const home of Object.values(t.foothold?.homes??{}))startStationLife(t,home);
  // M14.30 tracked Market flows before households could take commissions.
  if(Array.isArray(t.economy))for(const row of t.economy){
    if(row&&typeof row==="object"&&row.businessFunds===undefined&&!t.businesses){
      Object.assign(row,{businessFunds:0,orders:0,tips:0,fees:0});
    }
  }
  if(!validLand(t))throw new Error("Damaged settlement land. Try an earlier recovery point.");
  if(!validCare(t))throw new Error("Damaged childhood history. Try an earlier recovery point.");
  if(!Object.values(t.people??{}).every(validFeatures))throw new Error("Damaged family resemblance.");
  for(const h of [...t.roster,...t.recruits]){
    const r=h.roots?.resemblance;
    if(r===undefined)continue;
    const source=t.people?.[h.id]?.resemblance;
    if(!r||!source||r.parent!==source.parent||r.name!==source.name||r.trait!==source.trait||
      r.variant!==source.variant||r.variant!==h.portraitVariant)throw new Error("Damaged family resemblance.");
  }
  if(!Object.values(t.people??{}).every(p=>validSchool(t,p)))throw new Error("Damaged school history. Try an earlier recovery point.");
  if(!validVariations(t))throw new Error("Damaged story history. Try an earlier recovery point.");
  if(!validRelationships(t))throw new Error("Damaged relationship history. Try an earlier recovery point.");
  if(!validBanners(t))throw new Error("Damaged rival guild service record.");
  if(!t.shards||Object.values(t.shards).some(s=>!s||s.searches!==undefined&&![1,2].includes(s.searches)))
    throw new Error("Damaged shard survey.");
  if(!validRegionLife(t))throw new Error("Damaged regional guild career or village project.");
  if(!validLocalTies(t))throw new Error("Damaged local village relationships.");
  if(!validGuildTies(t))throw new Error("Damaged regional guild relationships.");
  if(!validOverland(ix,t))throw new Error("Damaged overland assignment or report.");
  if(!validRetirement(t))throw new Error("Damaged retirement or appointment history.");
  if(!validMasters(t))throw new Error("Damaged guild master succession record.");
  if(!validWills(t))throw new Error("Damaged will or heirloom history.");
  if(!validPlans(t)||!Object.values(t.people??{}).every(p=>validIdentity(p.identity))||
    ![...t.roster,...t.recruits,...t.memorial].every(h=>validIdentity(h.identity)))
    throw new Error("Damaged family or identity record.");
  if(!validSocial(t))throw new Error("Damaged social history. Try an earlier recovery point.");
  if(!validAmbitions(t))throw new Error("Damaged hero ambitions. Try an earlier recovery point.");
  if(!validCivic(t))throw new Error("Damaged civic projects. Try an earlier recovery point.");
  if(!validSites(t))throw new Error("Damaged district assignments. Try an earlier recovery point.");
  if(!validMoves(t))throw new Error("Damaged household moves. Try an earlier recovery point.");
  if(!validVentures(t))throw new Error("Damaged investment records. Try an earlier recovery point.");
  if(!validDemand(t.demand))throw new Error("Damaged Market prices. Try an earlier recovery point.");
  if(!validBusinesses(t)||!validEconomy(t))throw new Error("The weekly accounts are damaged. Try an earlier recovery point.");
  if(!validTrade(ix,t))throw new Error("Damaged caravan agreement or delivery record.");
  if(!validCouncil(t))throw new Error("Damaged council minutes or household payments.");
  if(!validAppeals(t))throw new Error("Damaged village appeal, pledge or reply.");
  // Validate the visible index without opening every historical replay.
  const archive=t.replayArchive;
  if(archive!==undefined && (!Array.isArray(archive) || archive.length>ARCHIVE_LIMIT ||
    archive.some(a=>!a || typeof a.key!=="string" || !Number.isInteger(a.day) ||
      (a.name!==undefined && typeof a.name!=="string") ||
      (a.witness!==undefined && typeof a.witness!=="string") ||
      !Array.isArray(a.heroes) || a.heroes.some(name=>typeof name!=="string")))){
    throw new Error("The replay archive index is damaged. Try an earlier recovery point.");
  }
  if(Array.isArray(t.trips)){
    t.trips=t.trips.map(unpackTrip);
    const ref=town.lastTripIndex;
    if(ref!==undefined){
      if(typeof ref!=="number" || !Number.isInteger(ref) || !t.trips[ref] || t.lastTrip)
        throw new Error("The latest expedition reference is invalid.");
      t.lastTrip=t.trips[ref];
      delete town.lastTripIndex;
    }else{
      // Older files duplicated this report. Do not merge a distinct account
      // or receipt merely because the crew, seed or day is the same.
      const latest=t.trips.at(-1);
      if(latest && t.lastTrip && latest!==t.lastTrip &&
         JSON.stringify(latest)===JSON.stringify(t.lastTrip))t.lastTrip=latest;
    }
  }
  // Not a change of shape, so no new version: just un-stick saves where a
  // starting recruit was signed as a porter (see tidyFreeHires).
  tidyFreeHires(t);
  // New floors are content, not a change of shape: older dungeons get them as
  // a new game would start them.
  if (t.dungeon) {
    addNewHearts(ix, t.dungeon);
    addNewFloors(ix, t.dungeon);
    if(t.dungeon.hearts.emberstone?.way?.id==="mended")clearHunts(t);
  }
  return t;
}

export function exportSave(town: TownState, now: Date): string {
  const ref=town.lastTrip?town.trips.indexOf(town.lastTrip):-1;
  const file: SaveFile = {
    game: "dungeon-party-builder",
    version: town.version,
    savedAt: now.toISOString(),
    town:{...town,trips:town.trips.map(packTrip),
      ...(ref>=0?{lastTrip:undefined,lastTripIndex:ref}:{})},
  };
  return JSON.stringify(file);
}

/** Read an exported save file. Throws an Error with a message for the player if it can't. */
export function importSave(ix: Index, text: string): TownState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a save: it isn't valid JSON.");
  }
  const file = parsed as Partial<SaveFile>;
  if (file?.game !== "dungeon-party-builder" || !file.town)
    throw new Error("That file isn't a Dungeon Party Builder save.");
  const town = migrateTown(ix, file.town);
  if (!town) throw new Error("That save is from a newer version of the game.");
  const missing = missingContent(ix, town);
  if (missing.length)
    throw new Error(
      `That save uses things this version of the game doesn't have: ${missing.slice(0, 5).join(", ")}` +
        `${missing.length > 5 ? ` and ${missing.length - 5} more` : ""}.`,
    );
  // Early M10 saves charged missed deadlines to the friend instead of the player.
  for (const [id,bonds] of Object.entries(town.companions?.bonds??{})) {
    for (const b of bonds) if (b.doubts) {
      const m=rememberMaster(town,id,-b.doubts,"Earlier broken promises involving "+b.name);
      m.breaches+=b.doubts;
      delete b.doubts;
    }
  }
  return town;
}

/**
 * Content a save refers to that the game no longer has ('item "sword"', ...),
 * each listed once. Saves keep ids, not copies (see the top of this file), so
 * renaming or removing a class, item, building and so on breaks old saves
 * unless a migration step renames the id in them too. Checking here turns
 * what would be a crash on every load into a message.
 */
export function missingContent(ix: Index, town: TownState): string[] {
  const out = new Set<string>();
  const check = (kind: string, look: (id: string) => unknown, id: string | undefined) => {
    if (id === undefined) return;
    try {
      look(id);
    } catch {
      out.add(`${kind} "${id}"`);
    }
  };
  const item = (id?: string) => check("item", ix.item, id);
  const order = town.specialOrder;
  if (order && (!Number.isSafeInteger(order.week) || order.week < 3 ||
      !["fitted", "materials"].includes(order.kind) ||
      !Number.isSafeInteger(order.paid) || order.paid <= 0 ||
      !Number.isSafeInteger(order.due) || order.due < order.week * 7 + 4 || order.due > order.week * 7 + 10)) {
    out.add("invalid specialist order");
  }
  for (const [key, record] of Object.entries(town.itemHistories ?? {})) {
    if (!record || typeof record.base !== "string" || typeof record.name !== "string" ||
        typeof record.origin !== "string" || !Number.isInteger(record.day) ||
        !Array.isArray(record.bearers) || record.bearers.some(b =>
          !b || typeof b.id !== "string" || typeof b.name !== "string" ||
          ![b.first, b.trips, b.deepest].every(n => Number.isInteger(n) && n >= 0)) ||
        (record.transfers!==undefined&&(!Array.isArray(record.transfers)||record.transfers.some((x,i)=>
          !x||!Number.isSafeInteger(x.day)||x.day<record.day||x.day>town.day||typeof x.inherited!=="boolean"||
          !x.from||!x.to||x.from.id===x.to.id||![x.from,x.to].every(p=>typeof p.name==="string"&&record.bearers.some(b=>b.id===p.id))||
          i>0&&(record.transfers![i-1]!.day>x.day||record.transfers![i-1]!.to.id!==x.from.id))||
          record.transfers.length>0&&record.transfers.at(-1)!.to.id!==record.bearers.at(-1)?.id))||
        new Set(record.bearers.map(b => b.id)).size !== record.bearers.length) {
      out.add("invalid item history " + key);
    } else item(record.base);
  }
  const cls = (id?: string) => check("class", ix.cls, id);
  const building = (id?: string) => check("building", ix.building, id);
  const monster = (id?: string) => check("monster", ix.monster, id);
  for(const [id,rule] of Object.entries(town.delegation?.production??{})){
    building(id);
    check("recipe",ix.recipe,rule.recipe);
  }
  for(const day of town.delegationLog??[]){
    for(const id of day.recipes??[])check("recipe",ix.recipe,id);
    for(const id of day.buildings??[])building(id);
  }
  const hero = (h: Hero) => {
    cls(h.classId);
    Object.keys(h.classes ?? {}).forEach(cls);
    for (const l of h.levelUps ?? []) cls(l.classId);
    for (const id of Object.values(h.equipment)) item(id);
    h.pack.forEach(item);
    for (const id of h.perks) check("perk", ix.perk, id);
    if (h.distinctions!==undefined && (!Array.isArray(h.distinctions) ||
      h.distinctions.some(d=>!d || !Object.hasOwn(distinctions,d.id) ||
        typeof d.deed!=="string" || !Number.isSafeInteger(d.day)) ||
      new Set(h.distinctions.map(d=>d.id)).size!==h.distinctions.length))
      out.add("invalid distinction for "+h.name);
    for (const l of h.levelUps ?? []) for (const id of l.offers) check("perk", ix.perk, id);
    check("motivation", ix.motivation, h.motivation);
    check("alignment", ix.alignment, h.alignment);
    building(h.favourite);
    for (const i of h.injuries ?? []) check("injury", ix.injury, i.id);
  };
  [...town.roster, ...town.recruits].forEach(hero);
  for(const card of town.companions.exits??[]){
    if(card.letter!=="closed"&&card.letter!=="rejoined")hero(card.hero);
  }
  for (const s of town.sites) {
    for (const x of s.trapped) hero(x.hero);
    for (const it of s.items) item(it.item);
    for (const b of s.bodies) hero(b.hero);
  }
  // The haul waiting in the debrief (M7.03).
  for (const it of town.haul ?? []) item(it.item);
  // The fallen (DESIGN.md §10).
  for (const b of town.bodies) {
    hero(b.hero);
    Object.values(b.gear).forEach(item);
  }
  for (const r of town.risen) {
    hero(r.body.hero);
    Object.values(r.equipment).forEach(item);
  }
  town.stash.forEach(item);
  Object.keys(town.materials).forEach(item);
  for (const id of Object.keys(town.posts)) check("post", ix.post, id);
  // Research (M7.07): monsters studied and finds on the Library shelf.
  Object.keys(town.research?.monsters ?? {}).forEach(monster);
  for (const s of town.research?.shelf ?? []) item(s.item);
  for (const g of town.scavenged) item(g.item);
  // Floor intel (M7.08): the monsters and rooms the scouts wrote up.
  for (const i of Object.values(town.intel ?? {})) {
    Object.keys(i.monsters).forEach(monster);
    for (const id of [...i.features, ...i.hazards]) check("room", ix.room, id);
    for (const id of i.lairs ?? []) check("lair", ix.lair, id);
  }
  Object.keys(town.lairs ?? {}).forEach((id) => check("lair", ix.lair, id));
  check("lair", ix.lair, town.orders.lair);
  Object.keys(town.buildings).forEach(building);
  town.damaged.forEach(building);
  // Older campaigns can end without ever beginning the optional chapter.
  const c=town.afterStone;
  if(c!==undefined){
    const ending=town.dungeon.hearts.emberstone?.way?.id;
    if(!c||!["mended","bound"].includes(c.way)||(ending&&ending!==c.way)||
      !Number.isInteger(c.start)||c.start>town.day||
      !Number.isInteger(c.secure)||c.secure<0||c.secure>42||
      !Array.isArray(c.entries)||!c.entries.length||c.entries.some(e=>!e||typeof e.text!=="string"||!Number.isInteger(e.day))||
      !Array.isArray(c.visits)||c.visits.some(v=>!v||typeof v.person!=="string"||typeof v.hero!=="string"||
        (v.memory!==undefined&&typeof v.memory!=="string"))||
      !Array.isArray(c.watches)||!Array.isArray(c.pensions)||
      !validEndeavour(c,town.day)||
      (c.green!==undefined&&(!c.legacy||!c.finish||!Number.isInteger(c.green)||c.green<0||c.green>3))||
      (c.legacy!==undefined&&!legacies(c).some(l=>l.id===c.legacy)))
      throw new Error("The Emberstone chapter is damaged. Try an earlier recovery point.");
  }
  validateApprenticeships(town.folk.residents??[]);
  function validateBranch(id:string, key:unknown) {
    if ((town.buildings[id]??0)<2 || !choicesFor(id).some(k=>k===key))
      throw new Error("Invalid building specialisation for "+id);
  }
  for (const [id,key] of Object.entries(town.specialisations??{})) validateBranch(id,key);
  for (const c of town.construction) {
    building(c.building);
    if (c.specialisation !== undefined) validateBranch(c.building,c.specialisation);
  }
  for (const m of town.memorial) {
    cls(m.classId);
    check("alignment", ix.alignment, m.alignment);
  }
  for (const d of town.departed) {
    cls(d.classId);
    d.took.forEach(item);
  }
  // History the town screen shows: the last trip and recent raids.
  // Trips heard of (M7.02 keeps a few) and parties still out.
  const trips = new Set([...(town.trips ?? []), ...(town.lastTrip ? [town.lastTrip] : [])]);
  for (const trip of [...trips, ...(town.outings ?? [])]) {
    trip.party.forEach(hero);
    trip.result.kills.forEach(monster);
    for (const h of [...trip.result.haul, ...(trip.result.porterHaul ?? [])]) item(h.item);
  }
  for (const o of town.outings ?? []) o.porterParty.forEach(hero);
  for (const r of town.raids) {
    r.raiders.forEach(monster);
    r.defenders.forEach(hero);
  }
  return [...out];
}

export function summarise(town: TownState): SaveSummary {
  return {
    day: town.day,
    gold: town.gold,
    heroes: town.roster.length,
    fallen: town.memorial.length,
  };
}
