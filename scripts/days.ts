import {commandCourse,trainCommand} from "../src/sim/town/commandTraining";
import {withinCommand,negotiateCrew,financeDay,serviceWornKit} from "./finance";
import {counts, record, risk} from "./commandTrials";
import {careers} from "../src/content/classes/careers";
import {checkpoint} from "./campaignCheckpoint";
import {readFileSync,writeFileSync} from "node:fs";
import {setCore,cantReachCore} from "../src/sim/town/core";
import { fieldCases, investigateReports } from "../src/sim/town/research";
import { maintenance, reinforce } from "../src/sim/town/gateways";
import {storyStep} from "../src/sim/town/progression";
import {commissionSurvey,researchTopics,surveyQuote} from "../src/sim/town/research";
import {shardSetOpen} from "../src/sim/shards";
import {careOffers,buyCare} from "../src/sim/town/recovery";
import {monsterTier} from "../src/sim/research";
import {payrollReserve,quote,commission,heldItem,collectItem,reserveItem,reservationOffer,fieldRepair} from "../src/sim/town/services";
import {reconstruction} from "../src/sim/town/buildings";
import {dependency} from "../src/sim/town/buildings";
import {awaySet} from "../src/sim/town/read";
import {sealStoneId} from "../src/content/types";
import {gatewayParts,queueGatewayParts,cantMendGateway,mendGateway,setGateway} from "../src/sim/town/gateways";
import {chooseEvening} from "../src/sim/town/evenings";
import {gatewaysNow} from "../src/sim/town/gateways";
import {bearerTrails,cantChallenge} from "../src/sim/town/shards";
import {setStone} from "../src/sim/town/stones";
import {cantQueue,canWork,chainQuote,queueChain,benchOf} from "../src/sim/town/workshops";
/**
 * Play a town for a few weeks with a simple bot and print what the dungeon
 * does day by day: population and monster level per floor, what climbs out
 * of the pit, and the raids. For tuning content/dungeon.ts and the defences.
 *
 *   npm run days                               # 40 days, sending a party to floor 1
 *   npm run days -- --gate-opening --parties --policy 1 --days 40 --runs 200 --seed 1
 *   npm run days -- --first-levels --policy climb # build facilities, delay upgrades
 *   npm run days -- --policy idle              # never go down: watch it get worse
 *   npm run days -- --campaign --metrics --gate-opening --parties --policy climb --build --investigate --days 60 --runs 20 --seed 1
 *   npm run days -- --policy 2 --build         # floor 2 trips, build defences when affordable
 *   npm run days -- --days 60 --seed 7 --runs 200   # summary over many towns
 *   npm run days -- --policy 2 --build --static     # never rotate the party
 *   npm run days -- --policy 1 --clear 50           # thin floor 1 out by half each trip
 *   npm run days -- --policy 2 --porters 2          # keep two porters (trained when the party is short)
 *   npm run days -- --policy 2 --build --parties    # two fixed parties, sending whichever is fresher
 *   npm run days -- --campaign --gate-opening --policy push --build --specialists # follow single-trade careers
 *   npm run days -- --policy 2 --build --multiclass # each hero picks up a second class (and any combo)
 *   npm run days -- --camp --policy 1 --build       # start at the mining camp (the opening)
 *   npm run days -- --policy climb --build --days 120 # go deeper as the party levels up (floors 4-5)
 *   npm run days -- --camp --unlucky --palisade-first # no timber ever drops: trade ore for it
 *   npm run days -- --policy 2 --build --haul salvage # salvage what breaks down, sell the rest
 *   npm run days -- --camp --policy 1 --build --seal  # seal the stairs below the target floor with planks
 *
 * The bot restocks used supplies, keeps one hero on the bench and sends the
 * freshest heroes (unless --static), and rests until the party is at 90% HP
 * and nobody is tired or injured, then sends it down. It spends
 * level-ups (the wanted perk if there is one, else the first; free points go
 * in the class's first main stat) and sends a rescue party when someone is
 * trapped. It settles each haul the day it comes home by the haul rule
 * (--haul sell|salvage|keep, default sell: the old way). With --parties it fills the roster for two whole parties and
 * alternates them, the way a player with two parties on file would. With --build it also builds and upgrades everything else once
 * the defences are up, cheapest first, keeping a few days' wages in hand.
 */
import { atForge, offers as smithOffers, forge } from "../src/sim/town/forge";
import {available,needsHeir,preferred,respond,openTrails,inheritTrail} from "../src/sim/town/investigations";
import {exportSave,importSave} from "../src/sim/save";
import {grant,pendingLeave} from "../src/sim/town/leave";
import {campaignNames} from "../src/content/names";
import { heroNames as scenarioNames, library } from "../src/content";
import { STATS } from "../src/content/types";
import { bestClass, fatigueTier, heroSheet, heroTitle, type Hero } from "../src/sim/hero";
import { openClasses } from "../src/sim/levels";
import { indexLibrary } from "../src/sim/library";
import {
  answerRaise,
  autoStart,
  trainMiners,
  fightsToTrain,
  hirePorter,
  hirePrice,
  kitOut,
  trainPorter,
  cancelRescue,
  cantLaunch,
  cantSeal,
  chooseLevelUp,
  chooseLevelClass,
  built,
  planRescue,
  resurrect,
  resurrectQuote,
  bury,
  burialCost,
  findHero,
  hire,
  launch,
  newTown,
  nextLevel,
  materialsShort,
  needsRenown,
  partySlots,
  repair,
  repairCost,
  rest,
  outingStatus,
  giveUp,
  restock,
  restockPlan,
  rosterSize,
  setOrders,
  toggleParty,
  underConstruction,
  upgrade,
  assignPost,
  trade,
  buy,
  equip,
  retainerBill,
  assignBench,
  benches,
  queueJob,
  folkIdle,
  folkJobs,
  folkRoom,
  setFolkJob,
  takeContract,
  cantDeliver,
  deliverContract,
  cantGrant,
  grantPetition,
  cantWelcome,
  welcomeVisitor,
  sellToCaravan,
  sealsNow,
  settleByRule,
  nextCommand,
  setLeader,
  type HaulRule,
  type TownState,
  type TripReport,
} from "../src/sim/town";
import { validateLibrary } from "../src/sim/validate";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

const stressDir=arg("stress-dir");
if(flag("stress-dir")&&(!stressDir||Number(arg("runs")??1)!==1))throw new Error("Supply one checkpoint directory for a single run.");
const size=Number(arg("crew-size")??Infinity);
if(arg("crew-size")!==undefined&&(!Number.isInteger(size)||size<2))throw new Error("Use a crew size of at least two.");
if(flag("save-review")&&(!arg("save-review")||Number(arg("runs")??1)!==1))throw new Error("Supply one output path for a single run.");
const crewSize=(t:TownState)=>Math.min(size,partySlots(ix,t));
const way=flag("bound")?"bound":"cleansed";

const errors = validateLibrary(library);
if (errors.length) {
  console.error("Content problems:\n" + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}

// --unlucky: the camp's posts and raid spoils never turn up timber, only ore,
// so the camp can only be held by trading ore for timber with the miners.
const unlucky = process.argv.includes("--unlucky");
// --no-wall-spoils: monsters held at the walls leave nothing (as before M9.15).
const noWallSpoils = process.argv.includes("--no-wall-spoils");
const lib0 = noWallSpoils
  ? { ...library, town: { ...library.town, wallSpoils: undefined } }
  : library;
const ix = indexLibrary(
  unlucky
    ? {
        ...lib0,
        lootTables: lib0.lootTables.map((l) => ({
          ...l,
          entries: l.entries.map((e) => (e.item === "timber" ? { ...e, item: "iron-ore" } : e)),
        })),
      }
    : lib0,
);
const heroNames=flag("campaign")?campaignNames:scenarioNames;
const days = Number(arg("days") ?? 40);
const policy = arg("policy") ?? "1";
const deepestFloor = Math.max(...library.floors.map((f) => f.depth));
/**
 * The floor to aim for. "climb": one floor deeper for every two levels the
 * party averages (level 2-3: floor 2, 4-5: floor 3, 6-7: floor 4, 8+: floor 5).
 */
function targetFloor(t: TownState): number {
  if (policy !== "climb" && policy !== "push") return Number(policy);
  const heroes = t.party.map((id) => findHero(t, id)).filter((h) => !!h);
  const avg = heroes.reduce((s, h) => s + h.level, 0) / Math.max(1, heroes.length);
  return Math.max(1, Math.min(deepestFloor, 1 + Math.floor(avg / (policy === "push" ? 1.5 : 2))));
}
// A player who builds each facility but delays upgrades.
const firstLevels = flag("first-levels");
const build = flag("build") || firstLevels;
const rotate = !flag("static");
const runs = Number(arg("runs") ?? 1);
const seed0 = Number(arg("seed") ?? 1);
const clear = Number(arg("clear") ?? 0);
const porterCount = Number(arg("porters") ?? 0);
const multiclass = flag("multiclass");
const twoParties = flag("parties");
// --gate-opening uses the three salvagers, fifth miner and Day 13 Hall opening.
const gateOpening = flag("gate-opening");
const camp = gateOpening || flag("camp");
/** Seal the stairs below the target floor (M7.16) when the old seal is nearly gone. */
const sealStairs = flag("seal");
const haulRule = (arg("haul") ?? "sell") as HaulRule;

const DEFENCES = ["palisade", "gate", "watchtower"];

/** One bot decision. Returns the next state. */
/** Sign the first recruit in the class they suit best, and kit them out. */
function signUp(t: TownState): TownState {
  const r = t.recruits[0]!;
  t = hire(ix, t, r.id, r.classId);
  return kitOut(ix, t, t.roster.at(-1)!.id);
}

const FALLEN_BUILDINGS = ["temple", "graveyard"];

/**
 * Posts round the pit (DESIGN.md §8). At the camp: two on the salvage crew
 * while timber is short, the rest at the seam for gold, anyone left over on
 * the barricade. Later, whoever isn't in the party salvages, or holds the
 * barricade once the store has timber to spare.
 */
function manPosts(t: TownState): TownState {
  const timber = t.materials.timber ?? 0;
  // Hero i takes order[i] (or the next post along with room).
  const order = t.camp && gateOpening
    ? t.buildings.palisade
      ? ["salvage","salvage","seam","seam","salvage"]
      : ["salvage","salvage",t.day >= 5 ? "lookout" : "salvage","seam","seam"]
    : t.camp
    ? timber < 10
      ? ["salvage", "salvage", "seam", "barricade", "seam", "barricade"]
      : ["seam", "seam", "barricade", "barricade", "barricade", "lookout"]
    : timber < 6
      ? ["salvage", "salvage", "salvage", "barricade"]
      : ["barricade", "barricade", "barricade", "lookout"];
  let posted = { ...t, posts: {} as Record<string, string[]> };
  const free = (id: string) => ix.post(id).slots - (posted.posts[id]?.length ?? 0);
  const heroes = t.roster.filter((h) => !awaySet(t).has(h.id) && (t.camp || !t.party.includes(h.id)));
  heroes.forEach((h, i) => {
    const id = [...order.slice(i), ...order].find(
      (p) => (!h.porter || ix.post(p).porters) && free(p) > 0,
    );
    if (id) posted = assignPost(ix, posted, h.id, id);
  });
  return posted;
}

/**
 * Workshops (M7.14): once there's a Sawmill, one hero off the posts saws
 * timber into planks (for the Watchtower and later stairhead barricades),
 * keeping a few logs back and a dozen planks in hand.
 */
function sawPlanks(t: TownState): TownState {
  if (t.camp || !benches(ix, t, "sawmill")) return t;
  const shop = t.workshops.sawmill ?? { workers: [], queue: [] };
  if (!shop.workers.length) {
    const away = awaySet(t);
    const h = t.roster.find((x) => canWork(x, away) && !x.untrained && !t.party.includes(x.id) && !x.porter);
    if (h) t = assignBench(ix, t, h.id, "sawmill");
  }
  const queued = t.workshops.sawmill?.queue.length ?? 0;
  if (queued < 2 && (t.materials.timber ?? 0) >= 3 && (t.materials.planks ?? 0) < 12)
    t = queueJob(ix, t, "sawmill", "planks");
  return t;
}

/**
 * Town news (M7.17): take on any contract it can deliver at once, grant
 * petitions with gold to spare, welcome any visitor who'll stay, and sell
 * caravans the silk and bone dust over half a dozen.
 */
function answerOffers(t: TownState): TownState {
  for (const o of t.offers) {
    const def = ix.offer(o.def);
    if (def.kind === "contract" && (o.taken || !cantDeliver(ix, t, o.id))) {
      if (!o.taken) t = takeContract(ix, t, o.id);
      if (!cantDeliver(ix, t, o.id)) {
        t = deliverContract(ix, t, o.id);
        tally.contracts++;
      }
    } else if (def.kind === "petition" && t.gold >= 250 && !cantGrant(ix, t, o.id)) {
      t = grantPetition(ix, t, o.id);
      tally.petitions++;
    } else if (def.kind === "visitor" && !cantWelcome(ix, t, o.id)) {
      t = welcomeVisitor(ix, t, o.id);
      tally.visitors++;
    } else if (def.kind === "caravan") {
      for (const id of ["spider-silk", "bone-dust"]) {
        const spare = (t.materials[id] ?? 0) - (arg("ending")?14:6);
        if (spare > 0 && def.buys[id]) t = sellToCaravan(ix, t, o.id, id, spare);
      }
    }
  }
  return t;
}

/**
 * Townsfolk (M7.15): put everyone to work, salvage first (timber and ore),
 * then the Sawmill, then the lookout.
 */
function placeFolk(t: TownState): TownState {
  if (!t.folk.count) return t;
  t = { ...t, folk: { ...t.folk, jobs: {} } };
  for (const job of ["post:salvage", "workshop:sawmill", "post:lookout"]) {
    if (!folkJobs(ix, t).includes(job)) continue;
    const n = Math.min(folkIdle(t), folkRoom(ix, t, job));
    if (n > 0) t = setFolkJob(ix, t, job, n);
  }
  return t;
}

/**
 * After the opening, swap makeshift camp kit for the class's proper kit as
 * the gold allows (keeping a few days' wages in hand), the way a player would.
 */
function properKit(t: TownState): TownState {
  if (t.camp) return t;
  t = trainMiners(ix, t);
  for (const h of t.roster) {
    if (h.porter || awaySet(t).has(h.id)) continue;
    for (const id of ix.cls(h.classId).startingKit) {
      const item = ix.item(id);
      const slot = item.slot as keyof Hero["equipment"];
      if (!(slot in h.equipment) && !["weapon", "offhand", "armor"].includes(item.slot)) continue;
      const now = findHero(t, h.id)!.equipment[slot];
      if (now && !ix.item(now).tags.includes("makeshift")) continue;
      if (now === id) continue;
      if (!t.stash.includes(id)) {
        if (t.gold < item.value + Math.max(protectedPay(t),40 + 3 * retainerBill(ix, t))) continue;
        try {
          t = buy(ix, t, id);
        } catch {
          continue;
        }
      }
      t = equip(ix, t, h.id, id);
    }
  }
  return t;
}

// --investigate grants requests and follows each investigator's preferred outcome.
function answerInvestigations(t:TownState){
  for(const need of pendingLeave(t))t=grant(t,need.id,need.kind);
  for(const q of t.investigations??[]){
    if(q.outcome)continue;
    if(needsHeir(t,q)){
      const next=t.roster.find(h=>available(t,h));
      if(next)t=respond(t,q.floor,next.id,"inherit");
      continue;
    }
    const h=t.roster.find(x=>x.id===q.owner);
    if(h&&available(t,h)){
      if(q.accepted===undefined)t=respond(t,q.floor,h.id,"accept");
      else if(q.found!==undefined)t=respond(t,q.floor,h.id,preferred(h));
    }
  }
  for(const {id,canPass} of openTrails(t)){
    const heir=t.roster.find(h=>h.id!==id&&available(t,h));
    if(canPass&&heir)t=inheritTrail(t,id,heir.id);
  }
  return t;
}

// Opt in to comparing a full week of payroll against the original opening policy.
const protectedPay=(t:TownState)=>flag("reserve-payroll")&&!t.camp?payrollReserve(ix,t):0;

function step(t: TownState): TownState {
  if(flag("maintain-gear"))t=serviceWornKit(ix,t);
  if (gateOpening && t.camp) {
    if (t.day === 1) t = upgrade(ix,t,"gate");
    const wall = t.buildings.palisade || underConstruction(t,"palisade");
    const candidate = t.recruits[0];
    if (wall && candidate && t.roster.length < 5 && t.gold >= hirePrice(ix,t,candidate))
      t = hire(ix,t,candidate.id);
    const id = wall ? "guild-hall" : "palisade";
    if (!wall || (t.day >= 13 && t.roster.length >= 5 && !t.buildings[id] && !underConstruction(t,id))) {
      const level = nextLevel(ix,t,id)!;
      while (materialsShort(ix,t,level.materials) && (t.materials["iron-ore"] ?? 0) >= 2)
        t = trade(ix,t,0);
      if (t.gold >= level.cost && !materialsShort(ix,t,level.materials)) t = upgrade(ix,t,id);
    }
    return rest(ix,manPosts(t),heroNames);
  }
  t = properKit(t);
  // The opening: swap ore for timber when the store is short of it, then
  // build what holds the camp as soon as it can be paid for (--palisade-first
  // builds the walls before the Guild Hall).
  while (t.camp && (t.materials.timber ?? 0) < 10 && (t.materials["iron-ore"] ?? 0) >= 2)
    t = trade(ix, t, 0);
  const unlockOrder = Object.keys(library.opening.unlock);
  if (flag("palisade-first")) unlockOrder.reverse();
  for (const id of unlockOrder) {
    if (!t.camp) break;
    const lvl = nextLevel(ix, t, id);
    if (
      lvl &&
      (t.buildings[id] ?? 0) < library.opening.unlock[id]! &&
      !underConstruction(t, id) &&
      !materialsShort(ix, t, lvl.materials) &&
      t.gold >= lvl.cost
    )
      t = upgrade(ix, t, id);
  }
  // Repair anything raided, then build defences, cheapest first. (At the
  // camp, only what holds it: see above.)
  if (build && !t.camp) {
    for(const id of t.damaged){
      if(underConstruction(t,id)?.repair)continue;
      const job=reconstruction(t,id);
      if(flag("invest")&&(t.materials.timber??0)>=job.timber&&(t.materials["iron-ore"]??0)>=job.ore)
        t=fieldRepair(ix,t,id);
      else if(t.gold>=repairCost(ix,t,id))t=repair(ix,t,id);
    }
    // Optional merchant policy, leaving at least seven full payrolls after each order.
    if(flag("invest")&&t.day>=40){
      const reserve=7*retainerBill(ix,{...t,outings:[]})+t.roster.reduce((n,h)=>n+(h.owed??0),0);
      const deal=heldItem(ix,t), offer=reservationOffer(ix,t);
      if(deal&&!deal.blocked&&t.gold>=reserve+deal.balance)t=collectItem(ix,t);
      else if(!deal&&!offer.blocked&&t.gold>=reserve+offer.shop.price)t=commission(ix,t,"purchase");
      else if(!deal&&!offer.blocked&&t.gold>=reserve+offer.shop.price*.7)t=reserveItem(ix,t);
    }
    // Anything the store has the materials for (DESIGN.md §8).
    const buildable = (x: {
      id: string;
      lvl?: { materials?: Record<string, number>; renown?: number };
    }) =>
      x.lvl && (!firstLevels || !t.buildings[x.id]) &&
      !t.damaged.includes(x.id) &&
      !underConstruction(t, x.id) && !dependency(t,x.id) &&
      !materialsShort(ix, t, x.lvl.materials) &&
      !needsRenown(ix, t, x.lvl);
    const next = DEFENCES.map((id) => ({ id, lvl: nextLevel(ix, t, id) }))
      .filter(buildable)
      .sort((a, b) => a.lvl!.cost - b.lvl!.cost)[0];
    if (next && t.gold >= next.lvl!.cost + Math.max(40,protectedPay(t))) t = upgrade(ix, t, next.id);
    // Once the walls are up, build and upgrade everything else, cheapest
    // first, keeping a few days' wages in hand: a guild that spends it all.
    const defended = DEFENCES.every((id) => (t.buildings[id] ?? 0) > 0);
    const reserve = Math.max(protectedPay(t),60 + 3 * retainerBill(ix, t));
    // The Temple and Graveyard only once there's a body waiting for them.
    const waiting = t.bodies.length > 0;
    const more = library.buildings
      .filter((b) => waiting || ((flag("care") || flag("first-stone")) && b.id==="temple") || !FALLEN_BUILDINGS.includes(b.id))
      .map((b) => ({ id: b.id, lvl: nextLevel(ix, t, b.id) }))
      .filter(buildable)
      .sort((a, b) => a.lvl!.cost - b.lvl!.cost)[0];
    if (defended && more && t.gold >= more.lvl!.cost + reserve) t = upgrade(ix, t, more.id);
  }
  // Spend level-ups: into the main class, or with --multiclass into any
  // advanced or combo class that's open, else one second base class.
  for (const h of t.roster) {
    if (awaySet(t).has(h.id)) continue;
    while (findHero(t, h.id)?.levelUps.length) {
      let up = findHero(t, h.id)!.levelUps[0]!;
      if (!up.classId) {
        const hero = findHero(t, h.id)!;
        const open = openClasses(ix, hero, built(t));
        const pick =
          (flag("specialists") && open.find(o=>careers.some(c=>c.id===o.cls.id))) ||
          (multiclass &&
            (open.find((o) => !o.level && (o.cls.kind ?? "base") !== "base") ??
              (Object.keys(hero.classes).length < 2 ? open.find((o) => !o.level) : undefined))) ||
          open.find((o) => o.cls.id === hero.classId)!;
        if(flag("specialists") && !pick.level)console.log("Career", t.day, hero.name, pick.cls.name);
        t = chooseLevelClass(ix, t, h.id, pick.cls.id);
        up = findHero(t, h.id)!.levelUps[0]!;
      }
      const now = findHero(t, h.id)!;
      const stat = up.freeStat
        ? ([...ix.cls(now.classId).mainStats, ...STATS].find((s) => now.stats[s] < 30) ?? "CHA")
        : undefined;
      t = chooseLevelUp(ix, t, h.id, up.wants ?? up.offers[0], stat);
    }
  }
  // The fallen (DESIGN.md §10): resurrect while the gold holds out (a week of
  // wages in hand), otherwise bury.
  for (const b of [...t.bodies]) {
    const q = resurrectQuote(ix, t, b.id);
    if (!q.why && q.terms && t.gold >= q.terms.gold + 7 * retainerBill(ix, t)) {
      t = resurrect(ix, t, b.id);
      t = kitOut(ix, t, b.hero.id);
      tally.resurrected++;
    } else if (
      (b.risen || (!q.terms && (t.buildings.temple ?? 0) > 0)) &&
      (burialCost(ix, t) ?? Infinity) <= t.gold
    ) {
      t = bury(ix, t, b.id);
      tally.buried++;
    }
  }
  // Go and get anyone known to be trapped, or look for a party that's
  // possibly lost (a fast rescue), or else bring the bodies home before they
  // rise. Sites the town hasn't heard of yet don't count.
  const known = t.sites.filter((s) => !s.outing && !s.visitor);
  const trapped = known.find(
    (s) => !s.unknown && s.trapped.some((x) => x.until >= t.day + s.floor - 1),
  );
  // Only with a full party at home to send. Without one, give them up for
  // lost, to free their places on the roster and stop their wages.
  const atHome = t.roster.filter((h) => !h.porter && !awaySet(t).has(h.id)).length;
  if (atHome < crewSize(t))
    for (const o of t.outings)
      if (outingStatus(ix, t, o) === "lost" && o.givenUp === undefined) t = giveUp(ix, t, o.id);
  const missing =
    atHome >= crewSize(t)
      ? t.outings.find((o) => outingStatus(ix, t, o) === "lost")
      : undefined;
  const bodies = known.find(
    (s) =>
      (s.unknown || s.bodies.some((b) => !b.risen)) && (s.heading ?? s.floor) <= targetFloor(t),
  );
  if (!t.orders.rescue) {
    if (trapped) t = planRescue(ix, t, trapped.id, "rescue");
    else if (missing) t = planRescue(ix, t, missing.id, "rescue");
    else if (bodies) t = planRescue(ix, t, bodies.id, "recover");
  } else if (!trapped && !missing && !bodies) t = cancelRescue(ix, t);
  // Agree to raises while the gold holds out (a month of the new wage bill).
  for (const h of t.roster)
    if (h.raiseAsk && !awaySet(t).has(h.id))
      t = answerRaise(ix, t, h.id, t.gold > 30 * (retainerBill(ix, t) + h.raiseAsk.amount));
  // Put back what the last trip used up, as far as the gold goes.
  const plan = restockPlan(ix, t);
  let budget = t.gold - Math.max(protectedPay(t),2 * retainerBill(ix, t));
  const okd = plan.filter((l) => (budget -= l.cost) >= 0);
  if (okd.length) t = restock(ix, t, okd);
  // Porters (--porters N): keep N, and train one when the party is short.
  // Heroes out below can't be picked, kitted or trained until they're back.
  const fighters = () => t.roster.filter((h) => !h.porter && !awaySet(t).has(h.id));
  const allFighters = () => t.roster.filter((h) => !h.porter);
  for (const p of t.roster.filter((h) => h.porter && !fightsToTrain(ix, h) && !awaySet(t).has(h.id)))
    if (allFighters().length < crewSize(t) + 1) {
      t = trainPorter(ix, t, p.id, bestClass(ix, p.stats));
      t = kitOut(ix, t, p.id);
    }
  const porterOnOffer = t.recruits.find((r) => r.untrained);
  if (
    t.roster.filter((h) => h.porter).length < porterCount &&
    porterOnOffer &&
    t.roster.length < rosterSize(ix, t) &&
    t.gold >= library.town.porters.hireCost + 60
  )
    t = hirePorter(ix, t, porterOnOffer.id);
  t = {
    ...t,
    porters: t.roster
      .filter((h) => h.porter && h.condition === "ok" && !h.injuries.length && !awaySet(t).has(h.id))
      .slice(0, library.town.porters.slots)
      .map((h) => h.id),
  };
  // Keep a hero on the bench so the party can rotate (a whole second party with --parties).
  if (
    rotate &&
    allFighters().length < crewSize(t) * (twoParties ? 2 : 1) + (twoParties ? 0 : 1) &&
    t.roster.length < rosterSize(ix, t) &&
    t.recruits.length &&
    t.gold >= hirePrice(ix, t, t.recruits[0]!) + 60
  ){
    const signed=signUp(t);
    if(signed.gold>=protectedPay(signed))t=signed;
  }
  // Pick the party: with --static, the same heroes every time (topped up if
  // someone's gone); otherwise the freshest heroes, injuries last.
  const fit = (h: Hero) => h.condition === "ok" && h.hp >= heroSheet(ix, h).derived.maxHp * 0.9;
  const tiredness = (h: Hero) => h.fatigue + (h.injuries.length ? 50 : 0) + (fit(h) ? 0 : 100);
  if (twoParties) {
    // Two fixed parties in roster order; send the one at home whose most
    // worn-out hero is freshest. Both can be below at once (M7.02).
    const n = crewSize(t);
    const fs = allFighters();
    const worst = (hs: Hero[]) => Math.max(...hs.map(tiredness));
    // A half still being hired for waits until it's whole, unless it's the only one.
    const halves = [fs.slice(0, n), fs.slice(n, 2 * n)].filter(
      (hs, i) => hs.length && (i === 0 || hs.length === n) && !hs.some((h) => awaySet(t).has(h.id)),
    );
    const pick = halves.sort((a, b) => worst(a) - worst(b))[0] ?? [];
    if (!pick.length && t.outings.length && !missing) return rest(ix, t, heroNames);
    t = { ...t, party: pick.map((h) => h.id) };
  } else if (t.outings.some((o) => o.givenUp === undefined) && !missing) {
    // One party: wait for it to come home, unless it's possibly lost and
    // whoever is at home (hiring if need be) can go and look for it.
    return rest(ix, t, heroNames);
  } else if (rotate) {
    const best = fighters()
      .sort((a, b) => tiredness(a) - tiredness(b))
      .slice(0, crewSize(t));
    if (!best.some((h) => h.row === "front")) {
      const front = fighters()
        .filter((h) => h.row === "front" && !best.includes(h))
        .sort((a, b) => tiredness(a) - tiredness(b))[0];
      if (front) best[best.length - 1] = front;
    }
    t = { ...t, party: best.map((h) => h.id) };
  }
  while (t.party.length < crewSize(t)) {
    const spare = fighters().find((h) => !t.party.includes(h.id));
    if (spare) t = toggleParty(ix, t, spare.id);
    else if (
      t.recruits.length &&
      t.roster.length < rosterSize(ix, t) &&
      t.gold >= hirePrice(ix, t, t.recruits[0]!) + 30
    )
      t = signUp(t);
    else break;
  }
  t = manPosts(t);
  t = sawPlanks(t);
  if(flag("expansion") && !t.camp){
    for(const q of fieldCases(ix,t))if(q.count>=3)t=investigateReports(ix,t,q.id);
    for(const g of gatewaysNow(ix,t)){
      const q=maintenance(ix,t,g.floor);
      if(g.percent>=70 && !q.blocked && t.gold>=q.gold+7*retainerBill(ix,t))t=reinforce(ix,t,g.floor);
    }
  }
  if(flag("maintain") && !t.camp){
    for(const g of gatewaysNow(ix,t)){
      const reserve=7*retainerBill(ix,t);
      if(g.damaged){
        const plan=gatewayParts(ix,t,g.floor);
        if(plan&&t.gold>=reserve+plan.total){
          if(!cantMendGateway(ix,t,g.floor))t=mendGateway(ix,t,g.floor);
          else if(!plan.blocked)t=queueGatewayParts(ix,t,g.floor);
        }
      }else if(g.setting==="shut"&&g.percent>=60)t=setGateway(ix,t,g.floor,"trickle");
    }
  }
  if(arg("ending")==="bound"&&(t.materials["iron-bands"]??0)<16&&!t.workshops.blacksmith?.queue.length&&
    !cantQueue(ix,t,"blacksmith","iron-bands"))t=queueJob(ix,t,"blacksmith","iron-bands");
  if (flag("first-stone") && (flag("maintain")||!Object.keys(t.dungeon.stones).length) && !t.camp) {
    const goal=storyStep(ix,t);
    const set=flag("maintain")?ix.lib.shards.find(s=>s.floor<=(flag("expansion")?t.dungeon.floors.length-1:2)&&!t.dungeon.stones[s.floor]&&(t.materials[s.item]??0)>=s.shards.length):ix.lib.shards.find(s=>s.floor===goal.floor);
    if(set && (t.materials[set.item]??0)>=set.shards.length) {
      const recipe=sealStoneId(set,way);
      const quote=chainQuote(ix,t,recipe);
      if(t.gold>=quote.total+7*retainerBill(ix,t)) {
        const shop=ix.recipe(recipe).workshop;
        if(!quote.jobs.length && !cantQueue(ix,t,shop,recipe)) t=queueJob(ix,t,shop,recipe);
        else if(!quote.blocked) t=queueChain(ix,t,recipe);
      }
    }
    const away=awaySet(t);
    for(const [shop,w] of Object.entries(t.workshops)) {
      if(!w.queue.length || shop==="sawmill" || w.workers.length>=benches(ix,t,shop))continue;
      const worker=t.roster.find(h=>!h.untrained && !t.party.includes(h.id) && !benchOf(t,h.id) && canWork(h,away));
      if(worker)t=assignBench(ix,t,worker.id,shop);
    }
  }
  t = placeFolk(t);
  t = answerOffers(t);
  if (policy === "idle") return rest(ix, t, heroNames);
  // Go when everyone is healed and nobody is tired or hurt.
  const ready = t.party.every((id) => {
    const h = findHero(t, id)!;
    return fit(h) && !fatigueTier(ix, h) && !h.injuries.length;
  });
  if (!ready) return rest(ix, t, heroNames);
  // Nobody goes down alone: wait for recruits (M7.02: with parties out of
  // sight for days, a lone hero sent after them was a common way to lose a guild).
  if (t.party.length < Math.min(2, crewSize(t))) return rest(ix, t, heroNames);
  const site2 = t.sites.find((s) => s.id === t.orders.rescue);
  let destination=Math.min(t.dungeon.floors.length,Math.max(targetFloor(t),site2?.floor??0));
  let hunt=clear;
  // Optional policy using only published discoveries, study and crew levels.
  // No previews of unreported trips or hidden monster populations.
  if(flag("follow-clues")&&!t.orders.rescue){
    const sources=ix.lib.shards.filter(s=>shardSetOpen(t.dungeon.floors.length,s))
      .flatMap(s=>s.shards).filter(s=>s.floor<=destination&&t.shards[s.id]?.found===undefined);
    const lead=sources.find(s=>t.shards[s.id]?.lead!==undefined);
    const levels=t.party.reduce((sum,id)=>sum+(findHero(t,id)?.level??0),0);
    const bearer=sources.find(s=>s.kind==="bearer"&&levels>=s.stand);
    if(lead)destination=lead.floor;
    else if(!flag("no-hunts")&&bearer&&(arg("ending")||(t.career?.launched??0)%3===2)){
      destination=bearer.floor;
      hunt=100;
    }
  }
  if(arg("ending")&&!t.orders.rescue&&(t.career?.launched??0)%4===0){
    const mend=arg("ending")==="mended";
    if((t.materials[mend?"spider-silk":"bone-dust"]??0)<10){
      destination=mend?2:3;
      hunt=100;
    }
  }
  t = setOrders(ix, t, {
    ...t.orders,
    targetFloor: destination,
    clearPercent: hunt || undefined,
  });
  if(flag("follow-clues") && !t.orders.rescue && !t.orders.mission) {
    const trail=bearerTrails(ix,t,destination).find(tr=>tr.tracks>=3 &&
      !cantChallenge(ix,t,{...t.orders,clearPercent:undefined,bearer:tr.id}));
    if(trail)t=setOrders(ix,t,{...t.orders,clearPercent:undefined,bearer:trail.id});
  }
  if(flag("first-stone") && !t.orders.rescue && (!Object.keys(t.dungeon.stones).length || flag("maintain"))) {
    const id=ix.lib.shards.filter(s=>!t.dungeon.stones[s.floor]).map(set=>sealStoneId(set,way)).find(id=>t.materials[id]);
    if(id) t=setStone(ix,t,id);
  }
  if(flag("through")&&!t.orders.rescue&&!t.orders.mission&&!cantReachCore(ix,t)&&!t.outings.some(o=>o.result.orders.core))
    t=setCore(ix,t,true);
  if (sealStairs && !t.orders.rescue && !t.orders.stone) {
    const floor = t.orders.targetFloor;
    const left = sealsNow(ix, t).find((x) => x.floor === floor)?.days ?? 0;
    const out = t.outings.some((o) => o.result.orders.seal);
    const order = { ...t.orders, seal: "plank-barricade" };
    if (left < 3 && !out && !cantSeal(ix, t, order)) {
      t = setOrders(ix, t, order);
      tally.seals++;
    }
  }
  if(flag("command-limit")){
    t=withinCommand(ix,t);
    if(t.party.length<2)return rest(ix,t,heroNames);
  }
  if(flag("pay-advances"))t=negotiateCrew(ix,t);
  // Recheck the actual destination. A crew willing to leave on yesterday's
  // orders can refuse today's deeper trip. Never override a refusal or rescue.
  if (cantLaunch(ix,t)) {
    if (t.orders.rescue || t.orders.mission || t.orders.targetFloor <= 2)
      return rest(ix,t,heroNames);
    t=setOrders(ix,t,{...t.orders,targetFloor:2,bearer:undefined,clearPercent:undefined,
      seal:undefined,stone:undefined,core:undefined,lair:undefined});
    if (cantLaunch(ix,t)) return rest(ix,t,heroNames);
  }
  // Replay only after the policy commits. No trial state or results inform orders.
  if (t.orders.core && flag("leader-trials")) {
    const trials=Number(arg("leader-trials"));
    if(!Number.isSafeInteger(trials)||trials<1)throw new Error("Supply a positive leader trial count.");
    const picked=nextCommand(ix,t).leader?.id;
    for(const id of t.party){
      const variant=setLeader(ix,t,id);
      const c=nextCommand(ix,variant);
      const leader=c.leader!;
      const details={day:t.day,floor:t.orders.targetFloor,name:leader.name,picked:id===picked,
        alignment:leader.alignment,traits:leader.lead?.traits.map(x=>x.id)??[],
        limit:c.command,used:c.used,over:c.over,risk:risk(c)};
      const blocked=cantLaunch(ix,variant);
      if(blocked){
        console.log("Leader trials",JSON.stringify({...details,blocked}));
        continue;
      }
      const results=counts();
      for(let seed=1;seed<=trials;seed++){
        const copy=structuredClone(variant);
        copy.seed=seed;
        const r=launch(ix,copy,heroNames).outings.at(-1)!.result;
        record(results,r,t.party.length);
      }
      console.log("Leader trials",JSON.stringify({...details,...results}));
    }
  }
  if (t.orders.core && flag("heart-trials")) {
    const trials=Number(arg("heart-trials"));
    if(!Number.isSafeInteger(trials)||trials<1)throw new Error("Supply a positive heart trial count.");
    let reached=0,shut=0,intact=0,withDeaths=0,withDeserters=0;
    for(let seed=1;seed<=trials;seed++){
      const copy=structuredClone(t);
      copy.seed=seed;
      const r=launch(ix,copy,heroNames).outings.at(-1)!.result;
      if(r.core)reached++;
      if(r.core?.shut){
        shut++;
        if(r.party.some(h=>h.condition==="dead"))withDeaths++;
        if(r.deserters?.length)withDeserters++;
        if(!r.deserters?.length && r.party.every(h=>h.condition==="ok") && r.party.length===t.party.length)intact++;
      }
    }
    console.log("Heart trials",JSON.stringify({day:t.day,floor:t.orders.targetFloor,trials,reached,shut,intact,withDeaths,withDeserters}));
  }
  if (nextCommand(ix, t).over > 0) tally.overCommand++;
  return launch(ix, t, heroNames);
}

/** Trapped and rescued heroes, counted as trips come back. */
const tally = {
  trapped: 0,
  rescued: 0,
  earned: 0,
  unpaid: 0,
  trips: 0,
  injuries: 0,
  /** Leaders (M7.05): heroes who deserted, orders ignored, traits leaders picked up, launches over command. */
  deserted: 0,
  disobeyed: 0,
  leaderTraits: 0,
  overCommand: 0,
  /** --seal: barricades carried down. */
  seals: 0,
  /** Town news (M7.17): offers seen, contracts delivered, petitions granted, visitors who joined. */
  offers: 0,
  contracts: 0,
  petitions: 0,
  visitors: 0,
  resurrected: 0,
  buried: 0,
  rose: 0,
  /** Nights the walls left something to pick over, and bodies found (M9.15). */
  wallNights: 0,
  wallBodies: 0,
  wallItems: 0,
  putDown: 0,
  /** --camp: the day each town held the camp, and who died before it did. */
  campHeld: [] as number[],
  campDeaths: 0,
  campDeathsTotal: 0,
  campRaids: 0,
  /** Materials brought home, by id (DESIGN.md §8). */
  materials: {} as Record<string, number>,
  /** Materials the Blacksmith got out of the haul (--haul salvage). */
  salvaged: {} as Record<string, number>,
  /** Gold in and out by ledger kind (M7.12: what pay costs against what comes in). */
  ledger: {} as Record<string, number>,
  /** The same for the first EARLY days only (the early squeeze, DESIGN.md §18.2). */
  early: {} as Record<string, number>,
};
/** Days counted as the early game in the pay line. */
const EARLY = 20;
/** Gold in the coffers at these days, for the summary. */
const CHECKPOINTS = [10, 16, 20, 25, 30, 40, 60, 90];
const eightAt: Record<number, number> = {};
const goldAt: Record<number, number[]> = {};

function play(seed: number, print: boolean) {
  let t = newTown(ix, heroNames, seed, { camp });
  let smithGold = 0,courseGold=0;
  const inputs:Record<string,number>={};
  const milestones:Record<string,number>={};
  const investment=flag("investment");
  let lastDay=0,steps=0,lowTrustDays=0,awayMornings=0;
  const launches:Record<number,number>={};
  const fieldXp:Record<string,number>={};
  const initialOver=tally.overCommand,initialDeserted=tally.deserted;
  const audit={midGold:0,idle:0,choices:0,repeats:0,raised:tally.resurrected,rescued:tally.rescued};
  const scenes=new Set<string>();
  const titles=new Set<string>();
  let repeatTitles=0;
  const progress:object[]=[];
  const first:Record<string,object>={};
  let lastFind=0,lastSnapshot=0,lessonGold=0,surveyGold=0;
  const rankDays:Record<number,number>={};
  // --care tracks mornings before any service purchase. --buy-care spends
  // only on shorter rest, with seven full payrolls and arrears protected.
  const care={tavernDays:0,templeDays:0,tavernBuys:0,templeBuys:0,gold:0,heroNights:0};
  const resume=arg("resume");
  if(resume){
    if(runs!==1)throw new Error("Resume one campaign at a time.");
    t=importSave(ix,readFileSync(resume,"utf8"));
  }else if (!gateOpening) t = autoStart(ix,t);
  const trips:object[]=[];
  const checkpoints:object[]=[];
  const nights=new Map<number,TownState["pit"][number]>();
  let printed = 0;
  const seen = new Set<number>();
  const launched = new Set<string>();
  const unpaidDays = new Set<number>();
  const roseNews = new Set<string>();
  const wallNews = new Map<number, string>();
  // Ledger lines by day and kind; a day's line grows until the day is over.
  const books = new Map<string, { day: number; kind: string; amount: number }>();
  if (print) {
    console.log(
      `Policy: ${policy === "idle" ? "never go down" : policy === "climb" ? "go deeper as the party levels up" : `trips to floor ${policy}`}` +
        `${build ? ", building defences" : ""}. ${days} days, seed ${seed}.\n`,
    );
    console.log(
      "night  population (lvl)           out  str  def  outcome     gold  heroes  damaged",
    );
  }
  const mornings:ReturnType<typeof financeDay>[]=[];
  while (t.day <= days) {
    if(investment){
      if(lastDay!==t.day){
        lastDay=t.day;
        steps=0;
        if(t.roster.some(h=>(t.companions.master?.[h.id]?.score??0)<=-3))lowTrustDays++;
        awayMornings+=t.outings.reduce((n,o)=>n+o.party.length,0);
        if(t.day%50===0)console.error("Review",seed,size,policy,t.day);
      }
      if(++steps>100)throw new Error("No day advance at "+t.day);
      if(flag("courses"))for(const h of t.roster){
        if(!h.lead)continue;
        const {course,blocked}=commandCourse(ix,t,h.id);
        if(course&&!blocked&&t.gold>=course.price+7*retainerBill(ix,{...t,outings:[]})){
          t=trainCommand(ix,t,h.id,course.name);
          courseGold+=course.price;
        }
      }
      const trained=t.roster.filter(h=>!h.untrained&&!h.porter);
      for(const level of [11,14])for(const n of [1,6,8,12]){
        if(trained.filter(h=>h.level>=level).length>=n)milestones[n+"x"+level]??=t.day;
      }
    }
    if(flag("finance")&&mornings.at(-1)?.day!==t.day){
      mornings.push(financeDay(ix,t));
    }
    const key = (x: TripReport) => `${x.seed}:${x.account?.by ?? ""}`;
    const heard = new Set(t.trips.map(key));
    if(flag("review")&&t.evenings?.pending){
      const e=t.evenings.pending;
      const next=chooseEvening(ix,t,e.day,e.cost&&e.cost>t.gold?1:0);
      if(next!==t){
        audit.choices++;
        if(scenes.has(e.text))audit.repeats++;
        if(titles.has(e.title))repeatTitles++;
        titles.add(e.title);
        scenes.add(e.text);
        t=next;
      }
    }
    if(t.day===250)audit.midGold=t.gold;
    const wasCamp = t.camp;
    if(flag("investigate")){
      t=answerInvestigations(t);
      if(t.day%30===0)t=importSave(ix,exportSave(t,new Date(0)));
    }
    // Optional player policy. Keep a cash buffer and only improve equipped items.
    if (flag("forge") && !t.camp && t.buildings.blacksmith) {
      for (const ref of atForge(ix,t)) {
        if (!ref.heroId) continue;
        const work = smithOffers(ix,t,ref).find(d => !d.blocked &&
          (d.action==="Repair" ? (ix.item(ref.item).gear?.wear??0)>=6 : (d.action==="Reforge to Fine" || (flag("masterworks")&&d.action==="Commission a masterwork"))));
        if (!work || t.gold-work.gold < Math.max(200,retainerBill(ix,t)*4)) continue;
        t = forge(ix,t,ref,work.action);
        smithGold += work.gold;
        if(investment)for(const [k,n] of Object.entries(work.cost))inputs[k]=(inputs[k]??0)+n;
      }
    }
    if(flag("care")&&!t.camp&&!t.closed){
      for(const slot of ["inn","prayer"] as const){
        const offers=careOffers(ix,t).filter(q=>q.slot===slot);
        if(!offers.length)continue;
        if(slot==="inn")care.tavernDays++;else care.templeDays++;
        const reserve=7*retainerBill(ix,{...t,outings:[]})+t.roster.reduce((n,h)=>n+(h.owed??0),0);
        const options=offers.map(q=>({q,nights:q.changes.reduce((s,c)=>s+c.from-c.to,0)}))
          .filter(({q,nights})=>!q.blocked&&nights>0&&t.gold>=q.price+reserve)
          .sort((a,b)=>b.nights/b.q.price-a.nights/a.q.price);
        const best=options[0];
        if(best&&flag("buy-care")){
          const {q,nights}=best;
          t=buyCare(ix,t,q.kind,q.id);
          if(slot==="inn")care.tavernBuys++;else care.templeBuys++;
          care.gold+=q.price;
          care.heroNights+=nights;
        }
      }
    }
    if(flag("progress")&&!t.camp){
      for(const rank of ix.lib.renown.ranks)if(t.renown>=rank.at)rankDays[rank.at]??=t.day;
      const finds=Object.values(t.shards).flatMap(s=>s.found===undefined?[]:[s.found]);
      lastFind=Math.max(lastFind,...finds);
      const depth=Math.max(0,...Object.values(t.records).map(r=>r.deepest));
      const stage={day:t.day,depth,renown:t.renown,pages:Object.keys(t.story).length,shards:finds.length};
      if(finds.length)first.discovery??=stage;
      if(ix.lib.shards.some(set=>(t.materials[set.item]??0)>=set.shards.length))first.fullSet??=stage;
      // At first placement, fork a copy and let the town run without new
      // orders. Compare this with the active campaign, where hunts can help.
      if(flag("gateway-check") && !first.sealed && Object.keys(t.dungeon.stones).length){
        const g=gatewaysNow(ix,t)[0]!;
        let idle=structuredClone(t);
        while(!idle.closed && !idle.dungeon.stones[g.floor]?.damaged && idle.day<t.day+90)
          idle=rest(ix,idle,heroNames);
        first.gateway={floor:g.floor,estimate:g.days,observed:idle.dungeon.stones[g.floor]?.damaged?idle.day-t.day:null};
      }
      if(Object.values(t.dungeon.stones).some(s=>s.damaged))first.breach??=stage;
      if(Object.keys(t.dungeon.stones).length)first.sealed??=stage;
      if([30,60,90,days].includes(t.day)&&lastSnapshot!==t.day){lastSnapshot=t.day;progress.push({
        ...stage,next:storyStep(ix,t).goal,
        dryDays:t.day-(lastFind||t.story["the-day-book"]||t.day),
        leads:Object.values(t.shards).filter(s=>s.lead!==undefined).length,
      });}
    }
    if(flag("follow-clues")&&!t.camp&&t.buildings.library){
      const topic=researchTopics(ix,t).find(q=>q.kind==="shard");
      if(topic){
        const id=topic.id.slice(6),q=surveyQuote(ix,t,id);
        if(!q.blocked&&t.gold>=q.gold+7*retainerBill(ix,{...t,outings:[]})){
          t=commissionSurvey(ix,t,id);
          surveyGold+=q.gold;
        }
      }else{
        const missing=ix.lib.shards.filter(s=>shardSetOpen(t.dungeon.floors.length,s))
          .flatMap(s=>s.shards).flatMap(s=>s.kind==="library"&&t.shards[s.id]?.lead===undefined&&t.shards[s.id]?.found===undefined?s.monsters:[]);
        const id=missing.find(m=>monsterTier(ix,t,m)<2&&!quote(ix,t,"lesson",m).blocked);
        if(id){
          const cost=quote(ix,t,"lesson",id).price;
          if(t.gold>=cost+7*retainerBill(ix,{...t,outings:[]})){
            t=commission(ix,t,"lesson",id);
            lessonGold+=cost;
          }
        }
      }
    }
    const start=t.day;
    const idle=flag("review")&&!t.camp&&!t.outings.length;
    t = step(t);
    if(investment)for(const o of t.outings)if(!launched.has(o.id)){
      const n=o.party.length;
      launches[n]=(launches[n]??0)+1;
      milestones["sent"+n]??=o.left;
      if(o.party.every(h=>h.level>=11))milestones["veterans"+n]??=o.left;
    }
    if(idle&&t.day>start&&!t.outings.length&&!t.trips.some(r=>r.day===start))audit.idle++;
    if(flag("metrics"))for(const n of t.pit)nights.set(n.day,n);
    const store = { ...t.materials };
    t = settleByRule(ix, t, haulRule);
    for (const [id, n] of Object.entries(t.materials))
      if (n > (store[id] ?? 0))
        tally.salvaged[id] = (tally.salvaged[id] ?? 0) + n - (store[id] ?? 0);
    if(stressDir && t.day!==start && (start%100===0 || start===days || start===480))
      t=checkpoint(ix,t,stressDir);
    if(flag("release")&&t.day!==start){
      if(start%25===0 || t.dungeon.hearts.emberstone?.shut){
        const step=storyStep(ix,t);
        console.error("Morning",t.day,t.gold,Object.values(t.shards).filter(s=>s.found!==undefined).length,step.goal,step.text);
      }
    }
    if (wasCamp && !t.camp) {
      tally.campHeld.push(t.day);
      tally.campRaids += t.pit.filter((n) => n.outcome !== "held").length;
    }
    if (t.camp) tally.campDeaths = t.memorial.length;
    for (const l of t.ledger) books.set(`${l.day}:${l.kind}`, l);
    // Count days the wages went unpaid (from the news, which says so).
    for (const n of t.news) if (n.text.startsWith("The guild couldn't pay")) unpaidDays.add(n.day);
    for (const n of t.news)
      if (/never brought home/.test(n.text)) roseNews.add(`${n.day}${n.text}`);
    for (const n of t.news)
      if (n.text.startsWith("Found at the foot of the walls")) wallNews.set(n.day, n.text);
    for (const trip of t.trips.filter((x) => !heard.has(key(x)))) {
      // A deserter's account (M7.05): the trip itself is counted when it's heard of.
      if (trip.account) continue;
      if(investment)for(const [id,xp] of Object.entries(trip.xp??{}))fieldXp[id]=(fieldXp[id]??0)+xp;
      if(flag("metrics")||flag("finance"))trips.push({
        day:trip.day,back:trip.back,target:trip.result.orders.targetFloor,depth:trip.result.deepestFloor,
        outcome:trip.result.outcome,kills:trip.result.floorKills,coins:trip.coins,sales:trip.receipts?.sales,
        finds:trip.result.haul.filter(h=>!h.keep).map(h=>[h.item,h.value]),
        value:trip.goldEarned,injuries:Object.keys(trip.injuries??{}).length,
        crew:trip.party.map(h=>({level:h.level,alignment:h.alignment,weapon:h.equipment.weapon,armour:h.equipment.armor}))
      });
      tally.trapped += trip.trapped?.length ?? 0;
      tally.deserted += trip.result.deserters?.length ?? 0;
      tally.disobeyed += trip.result.disobeyed;
      tally.leaderTraits += trip.traits?.length ?? 0;
      tally.rescued += trip.rescued?.length ?? 0;
      tally.earned += trip.goldEarned;
      for (const [id, n] of Object.entries(trip.materials ?? {}))
        tally.materials[id] = (tally.materials[id] ?? 0) + n;
      tally.injuries += Object.keys(trip.injuries ?? {}).length;
      tally.putDown += trip.result.risenSlain.length;
    }
    if(flag("specialists") && !first.hearthstone && t.dungeon.hearts.hearthstone?.shut){
      first.hearthstone={day:t.day,gold:t.gold,roster:t.roster.map(h=>[h.name,h.level,h.classes]),
        overCommand:tally.overCommand-initialOver,deserters:tally.deserted-initialDeserted};
      if(stressDir)t=checkpoint(ix,t,stressDir);
    }
    // Every trip that set off (some are never heard of again).
    tally.trips += t.outings.filter((o) => o.left === t.day && !launched.has(o.id)).length;
    for (const o of t.outings) launched.add(o.id);
    for (const o of t.offers) if (!launched.has(o.id)) (launched.add(o.id), tally.offers++);
    for (const c of CHECKPOINTS)
      if (c <= days && t.day >= c && !seen.has(c)) {
        if(flag("metrics"))checkpoints.push({day:t.day,gold:t.gold,ore:t.materials["iron-ore"]??0,
          pay:retainerBill(ix,t),buildings:{...t.buildings},chapters:Object.keys(t.story).length,
          cases:t.investigations?.length??0,roster:t.roster.length});
        seen.add(c);
        (goldAt[c] ??= []).push(t.gold);
        if (t.roster.filter(h=>!h.porter).length >= 8) eightAt[c] = (eightAt[c] ?? 0) + 1;
      }
    if(flag("release") && t.dungeon.hearts.emberstone?.shut)break;
    if (!print) continue;
    for (const n of t.pit.slice(printed - t.pit.length || t.pit.length)) {
      const floors = t.dungeon.floors
        .map((f) => `${String(f.population).padStart(2)} (${f.level.toFixed(1)})`)
        .join(" ");
      console.log(
        `${String(n.day).padStart(5)}  ${floors.padEnd(25)}  ${String(n.climbed).padStart(3)}  ` +
          `${String(n.strength).padStart(3)}  ${String(n.defence).padStart(3)}  ` +
          `${n.outcome.padEnd(10)}  ${String(t.gold).padStart(4)}  ${String(t.roster.length).padStart(6)}  ` +
          `${t.damaged.join(",")}`,
      );
    }
    printed = t.pit.length;
  }
  if(flag("investigate")){
    const leads=t.investigations??[];
    console.log("Field report",JSON.stringify({seed,day:t.day,heroes:t.roster.length,
      gold:t.gold,wall:t.wallRecord,losses:t.memorial.length,leads:leads.length,closed:leads.filter(q=>q.outcome).length,
      outcomes:leads.map(q=>q.outcome??"open"),chapters:Object.keys(t.story).length}));
  }
  if(investment)console.log("Investment",JSON.stringify({seed,size,policy,day:t.day,milestones,smithGold,courseGold,inputs,launches,lowTrustDays,awayMornings,
    veterans:t.roster.filter(h=>h.level>=11).map(h=>({xp:h.xp,field:fieldXp[h.id]??0})),
    maxLevel:Math.max(0,...t.roster.map(h=>h.level)),roster:t.roster.length,
    gold:t.gold,losses:t.memorial.length,unpaid:unpaidDays.size,choices:audit.choices,
    hall:t.buildings["guild-hall"],hearts:t.dungeon.hearts,over:tally.overCommand-initialOver,
    spent:[...books.values()].reduce((n,l)=>n+Math.max(0,-l.amount),0)}));
  if(flag("finance"))console.log("Finance",JSON.stringify({seed,size,limited:flag("command-limit"),advances:flag("pay-advances"),gear:flag("maintain-gear"),
    mornings,final:financeDay(ix,t),ledger:[...books.values()],unpaid:[...unpaidDays],trips}));
  if(flag("review"))console.log("Review",JSON.stringify({seed,policy,unpaid:unpaidDays.size,...audit,repeatTitles,raised:tally.resurrected-audit.raised,
    rescued:tally.rescued-audit.rescued,memorial:t.memorial.length,gold:t.gold,
    spent:[...books.values()].reduce((n,l)=>n+Math.max(0,-l.amount),0),
    seals:Object.entries(t.dungeon.stones).map(([floor,s])=>({floor,day:s.day,mends:s.mended?.length??0,damaged:s.damaged}))}));
  if(flag("through"))console.log("Route",JSON.stringify({
    seed,day:t.day,hearts:t.dungeon.hearts,
    deepest:Math.max(0,...Object.values(t.records).map(r=>r.deepest)),
    crewCap:size,way,overCommand:tally.overCommand-initialOver,deserters:tally.deserted-initialDeserted,
  }));
  const file=arg("save-review");
  if(file)writeFileSync(file,exportSave(t,new Date(0)));
  if(flag("progress"))console.log("Progress",JSON.stringify({seed,policy,rankDays,lessonGold,surveyGold,progress,first,losses:t.memorial.length}));
  if(flag("care"))console.log("Recovery",JSON.stringify({seed,day:t.day,...care,finalGold:t.gold}));
  if(flag("metrics"))console.log("Campaign",JSON.stringify({seed,policy,days,smithGold,checkpoints,trips,
    fallen:t.memorial.map(m=>[m.day,m.floor,m.fate]),firstLevels,unpaidDays:[...unpaidDays],ledger:[...books.values()],losses:t.memorial.length,raids:[...nights.values()].filter(n=>n.outcome!=="held")
      .map(({day,strength,defence,outcome})=>({day,strength,defence,outcome}))}));
  tally.unpaid += unpaidDays.size;
  tally.rose += roseNews.size;
  for (const text of wallNews.values()) {
    tally.wallNights++;
    tally.wallBodies += Number(/: (\d+) bodies/.exec(text)?.[1] ?? 1);
    const got = text.slice(text.indexOf("picked over for ") + 16);
    for (const m of got.matchAll(/(?:^|, | and )(\d+|an?) ([^,]+?)(?=, | and |\.$)/g))
      tally.wallItems += /^\d+$/.test(m[1]!) ? Number(m[1]) : 1;
  }
  for (const l of books.values()) {
    tally.ledger[l.kind] = (tally.ledger[l.kind] ?? 0) + l.amount;
    if (l.day <= EARLY) tally.early[l.kind] = (tally.early[l.kind] ?? 0) + l.amount;
  }
  return t;
}

if (runs === 1) {
  const t = play(seed0, true);
  const raids = t.pit.filter((n) => n.outcome !== "held");
  console.log(
    `\nBy day ${t.day}: ${raids.length} raids got past the defences ` +
      `(${raids.filter((r) => r.outcome === "repelled").length} beaten off), ` +
      `${t.memorial.length} heroes lost, ${t.gold} gold.`,
  );
  for (const h of t.roster)
    console.log(
      `  ${h.name.padEnd(8)} ${heroTitle(ix, h, true).padEnd(20)}, ` +
        `morale ${h.morale} (${h.motivation}, loves the ${h.favourite}), perks: ${h.perks.join(", ") || "none"}\n` +
        h.moraleLog
          .map(
            (n) =>
              `      day ${n.since ? `${n.since}-` : ""}${n.day}: ${n.amount > 0 ? "+" : ""}${n.amount} ${n.reason}`,
          )
          .join("\n"),
    );
  for (const n of t.news) console.log(`  day ${n.day}: ${n.text}`);
  for (const m of t.memorial)
    console.log(
      `  memorial: ${m.name}, ${m.fate}${m.cause ? ` (${m.cause})` : ""}, day ${m.day}, floor ${m.floor}`,
    );
} else {
  const firstRaid: number[] = [];
  let raids = 0;
  let beaten = 0;
  let lost = 0;
  let strength = 0;
  let quit = 0;
  let levelSum = 0;
  let heroes = 0;
  let moraleSum = 0;
  let unhappy = 0;
  let rescued = 0;
  let trapped = 0;
  let built = 0;
  let unpaid = 0;
  let settlers = 0;
  const secrets = { found: 0, missed: 0, gold: 0 };
  // The Hearthstone's shards (DESIGN.md §20), found by kind, and floors with all of theirs.
  const shards = { bearer: 0, cache: 0, library: 0, sets: 0 };
  const deepest: number[] = [];
  const levels = library.buildings.reduce((s, b) => s + b.levels.length - b.startLevel, 0);
  for (let i = 0; i < runs; i++) {
    const t = play(seed0 + i, false);
    tally.campDeathsTotal += tally.campDeaths;
    tally.campDeaths = 0;
    built += library.buildings.reduce((s, b) => s + (t.buildings[b.id] ?? 0) - b.startLevel, 0);
    unpaid += tally.unpaid;
    tally.unpaid = 0;
    settlers += t.folk.count;
    const r = t.pit.filter((n) => n.outcome !== "held");
    raids += r.length;
    beaten += r.filter((n) => n.outcome === "repelled").length;
    lost += t.memorial.length;
    strength += t.pit.at(-1)?.strength ?? 0;
    firstRaid.push(r[0]?.day ?? Infinity);
    quit += t.departed.length;
    deepest.push(Math.max(0, ...Object.values(t.records).map((r) => r.deepest)));
    for (const h of t.roster) {
      heroes++;
      levelSum += h.level;
      moraleSum += h.morale;
      if (h.morale < library.morale.low) unhappy++;
    }
    secrets.found += t.secrets.found;
    secrets.missed += t.secrets.missed;
    secrets.gold += t.secrets.gold;
    for (const set of library.shards) {
      for (const x of set.shards) if (t.shards[x.id]?.found !== undefined) shards[x.kind]++;
      if ((t.materials[set.item] ?? 0) >= set.shards.length) shards.sets++;
    }
    rescued += tally.rescued;
    trapped += tally.trapped;
    tally.rescued = tally.trapped = 0;
  }
  const earned = tally.earned / runs;
  const trips = tally.trips / runs;
  const injuries = tally.injuries / runs;
  firstRaid.sort((a, b) => a - b);
  const median = firstRaid[Math.floor(runs / 2)]!;
  if (gateOpening) for (const [day, gold] of Object.entries(goldAt)) {
    const sorted = [...gold].sort((a, b) => a - b);
    const pct = (p: number) => sorted[Math.floor(sorted.length * p)];
    console.log(`Day ${day} gold p10/50/90: ${pct(.1)}/${pct(.5)}/${pct(.9)}, 8+ heroes: ${eightAt[Number(day)] ?? 0}/${runs}`);
  }
  const held = [...tally.campHeld].sort((a, b) => a - b);
  console.log(
    `${runs} towns, ${days} days, policy ${policy}${build ? " + defences" : ""}${camp ? ", starting at the camp" : ""}:\n` +
      (camp
        ? `  camp held (median): ${held.length < runs / 2 ? "not by the end" : `day ${held[Math.floor(runs / 2)]}`}` +
          ` (${held.length} of ${runs} towns); ${(tally.campRaids / runs).toFixed(1)} raids and ` +
          `${(tally.campDeathsTotal / runs).toFixed(1)} deaths before then\n`
        : "") +
      `  first raid (median): day ${median === Infinity ? "never" : median}\n` +
      `  raids per town: ${(raids / runs).toFixed(1)} (${((beaten / Math.max(1, raids)) * 100).toFixed(0)}% beaten off)\n` +
      `  heroes lost per town: ${(lost / runs).toFixed(1)} (${(trapped / runs).toFixed(1)} trapped, ${(rescued / runs).toFixed(1)} rescued)\n` +
      `  heroes who quit per town: ${(quit / runs).toFixed(1)}\n` +
      `  on the roster at the end: level ${(levelSum / Math.max(1, heroes)).toFixed(1)} on average, ` +
      `morale ${(moraleSum / Math.max(1, heroes)).toFixed(0)}, ${((unhappy / Math.max(1, heroes)) * 100).toFixed(0)}% unhappy\n` +
      `  overflow strength on the last night: ${(strength / runs).toFixed(1)}\n` +
      `  trips per town: ${trips.toFixed(1)}, injuries on trips: ${injuries.toFixed(1)}; ` +
      `over command: ${(tally.overCommand / runs).toFixed(1)}, orders ignored ${(tally.disobeyed / runs).toFixed(1)}, ` +
      `deserters ${(tally.deserted / runs).toFixed(1)}, leader traits ${(tally.leaderTraits / runs).toFixed(1)}; ` +
      `deepest floor reached: ${library.floors
        .map((f) => f.depth)
        .map((f) => `${f}: ${deepest.filter((d) => d === f).length}`)
        .join(", ")} towns\n` +
      `  buildings: ${(built / runs).toFixed(1)} of ${levels} levels built; ` +
      `${(unpaid / runs).toFixed(1)} days with unpaid pay\n` +
      `  hidden caches per town: ${(secrets.found / runs).toFixed(1)} found, ` +
      `${(secrets.missed / runs).toFixed(1)} walked past, worth ${(secrets.gold / runs).toFixed(0)} gold\n` +
      `  shards per town: ${(shards.bearer / runs).toFixed(2)} from bearers, ` +
      `${(shards.cache / runs).toFixed(2)} hidden, ${(shards.library / runs).toFixed(2)} from the Library; ` +
      `${(shards.sets / runs).toFixed(2)} floors with every shard home\n` +
      `  the fallen per town: ${(tally.resurrected / runs).toFixed(1)} resurrected, ` +
      `${(tally.buried / runs).toFixed(1)} buried, ${(tally.rose / runs).toFixed(1)} rose, ` +
      `${(tally.putDown / runs).toFixed(1)} risen put down\n` +
      `  materials brought home per town: ${
        Object.entries(tally.materials)
          .map(([id, n]) => `${(n / runs).toFixed(1)} ${ix.item(id).name.toLowerCase()}`)
          .join(", ") || "none"
      }\n` +
      `  picked over at the walls per town: ${(tally.wallBodies / runs).toFixed(1)} bodies on ` +
      `${(tally.wallNights / runs).toFixed(1)} nights, ${(tally.wallItems / runs).toFixed(1)} things\n` +
      `  salvaged per town: ${
        Object.entries(tally.salvaged)
          .map(([id, n]) => `${(n / runs).toFixed(1)} ${ix.item(id).name.toLowerCase()}`)
          .join(", ") || "none"
      }\n` +
      `  gold from trips per town: ${earned.toFixed(0)}; gold in hand (median) ` +
      Object.entries(goldAt)
        .map(([d, g]) => `day ${d}: ${[...g].sort((a, b) => a - b)[Math.floor(g.length / 2)]}`)
        .join(", ") +
      `\n  townsfolk at the end: ${(settlers / runs).toFixed(1)}, taxes per town ${((tally.ledger.taxes ?? 0) / runs).toFixed(0)}` +
      `\n  town news per town: ${(tally.offers / runs).toFixed(1)} offers, ${(tally.contracts / runs).toFixed(1)} contracts delivered (${((tally.ledger.contracts ?? 0) / runs).toFixed(0)} gold), ` +
      `${(tally.petitions / runs).toFixed(1)} petitions granted, ${(tally.visitors / runs).toFixed(1)} visitors joined, caravans ${((tally.ledger.trade ?? 0) / runs).toFixed(0)} gold net` +
      (sealStairs ? `\n  stairs sealed per town: ${(tally.seals / runs).toFixed(1)}` : "") +
      `\n  pay per town: ${payLine(tally.ledger)}` +
      `\n  pay per town, first ${EARLY} days: ${payLine(tally.early)}`,
  );
}

/** Retainers and shares against everything that came in (M7.12). */
function payLine(l: Record<string, number>): string {
  const income = Object.values(l)
    .filter((n) => n > 0)
    .reduce((s, n) => s + n, 0);
  const wages = -(l.wages ?? 0);
  const shares = -(l.shares ?? 0);
  const pct = (n: number) => (income ? `${Math.round((n / income) * 100)}%` : "all");
  return (
    `retainers/wages ${(wages / runs).toFixed(0)}, shares ${(shares / runs).toFixed(0)}, ` +
    `together ${pct(wages + shares)} of the ${(income / runs).toFixed(0)} gold that came in`
  );
}
