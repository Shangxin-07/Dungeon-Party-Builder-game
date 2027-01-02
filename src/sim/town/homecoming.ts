import {ageing as portraitLife} from "./ageing";
import {draw} from "./episodes";
import {fieldCoach} from "./ageing";
import {fieldReturn} from "./archaeology";
import {stationCare} from "./stationServices";
import {escortHome} from "./stationRaid";
import { welcomeCrew } from "./foothold";
import {recordKitTrip,recordItem} from "./itemHistory";
import {recogniseReturn} from "./distinctions";
import {ARCHIVE_LIMIT, archiveTrip} from "../replayArchive";
import { rememberLineup } from "./lineup";
import { huntRelief } from "./gateways";
import { experienceRate } from "../progression";
import { teacher,workplace } from "./retirement";
import { recordService } from "./loyalty";
import { captive,recoverCivilian } from "./breach";
import {fatigueCost} from "../fatigue";
import {trophies,wearGear} from "./forge";
import { investigateReturn } from "./investigations";
import {chronicle,note} from "../chronicle";
import {recover} from "./care";
import { rememberCrew } from "./companions";
/**
 * Home again (M7.02): a party climbs out of the pit, and the haul, XP,
 * records, wear and morale of the trip land in town. See launch.ts.
 */
import { noteShards } from "./shards";
import { type ExpeditionResult } from "../expedition";
import { afterLeading, reliefDesertion, steadyRelief, doubtLeft, commandOf, partyCommand } from "../leadership";
import { fieldHistory, learnFromKills } from "./research";
import { tripOutlook, crewOutlook } from "./convictions";
import { partyAlignment } from "../alignment";
import { fatigueTier, heroSheet, type Hero } from "../hero";
import { risenName } from "../fallen";
import { gainXp } from "../levels";
import type { Index } from "../library";
import { applyMorale, gearTags, moraleChanges, nudgeMorale, type Facts } from "../morale";
import { epithet, knownAs } from "../moments";
import { tiesAmong } from "../ties";
import {
  type Memorial,
  type Outing,
  type TownState,
  type TripReport,
  TRIP_HISTORY,
  newRecord,
} from "./state";
import { xpBonus, built, haggler, marketRate, haulPrice, fence, findHero, maxHp } from "./read";
import { gainRenown } from "./renown";
import { news, book, roll, listWords, gearOf, addMaterials } from "./internal";
import type { HaulItem } from "../loot";
import { cancelRescue } from "./parties";
import { bringHome } from "./haul";
import { payShares, removeLostHero, restoreShares } from "./pay";
import { recordSightings } from "./fog";
import { restHero, tripInjury } from "./wounds";
import { dayInTown, quitters, guildFeels } from "./days";
import { newBody } from "./bodies";
import { sealHome } from "./seals";
import { stoneNews } from "./stones";
import { coreNews } from "./core";
import { landAllKills } from "./launch";
import { recordLoss, resolveLoss } from "./lossReport";
import { note as lossNote } from "../chronicle";
import { hearOfLoss } from "./lost";
import {coachReturn} from "./succession";
import { deserterReturns, grudgeHolders, holdGrudges } from "./deserters";

/** Kills per hero in a trip. */
export function heroKills(
  party: readonly Hero[],
  result: ExpeditionResult,
): Record<string, number> {
  const kills: Record<string, number> = {};
  for (const e of result.log) {
    const c = e.combat;
    if (c?.kind === "killed" && c.actor && party.some((h) => h.id === c.actor))
      kills[c.actor] = (kills[c.actor] ?? 0) + 1;
  }
  return kills;
}

/** Back on the roster (a rescued hero, maybe given up for lost): off the memorial too. */
export function returnHero(t: TownState, h: Hero): void {
  resolveLoss(t,h.id,"Returned");
  const i = t.roster.findIndex((x) => x.id === h.id);
  const returned = structuredClone(h);
  restoreShares(t, returned, t.roster[i]);
  if (i >= 0) {
    // The expedition snapshot predates any news of friends lost or raised in town.
    const {memories,roots}=t.roster[i]!;
    if(memories)returned.memories=memories;
    if(roots)returned.roots=roots;
    t.roster[i] = returned;
  }
  else t.roster.push(returned);
  t.memorial = t.memorial.filter((m) => !(m.heroId === h.id && m.fate === "lost"));
  t.records[h.id] ??= newRecord(t.day);
}

/** Write someone on the memorial, or update what it says about them. */
export function remember(t: TownState, m: Memorial): void {
  const old = m.heroId ? t.memorial.find((x) => x.heroId === m.heroId) : undefined;
  if (old) Object.assign(old, m);
  else t.memorial.push(m);
}

/** Keep a finished trip for the debrief and the replay. */
export function keepTrip(t: TownState, report: TripReport): void {
  const reports=[...t.trips,report];
  if(reports.length>TRIP_HISTORY){
    // Keep recent heart attempts visible through routine same-day returns.
    const index=reports.slice(0,-1).findIndex(r=>!r.result.orders.core || (r.back??r.day)<t.day-7);
    const retired=reports.splice(Math.max(0,index),1).map(archiveTrip);
    t.replayArchive=[...(t.replayArchive??[]),...retired].slice(-ARCHIVE_LIMIT);
  }
  t.trips=reports.slice(-TRIP_HISTORY);
  t.lastTrip = report;
}

/** A search order for something that's gone (found, home, or given up) is dropped. */
export function tidySearch(ix: Index, t: TownState): void {
  const id = t.orders.rescue;
  if (!id) return;
  if (t.sites.some((s) => s.id === id)) return;
  if (t.outings.some((o) => o.id === id)) {
    return;
  }
  // The party it was for has been given up or found: follow it to its site.
  const site = t.sites.find((s) => s.outingWas === id);
  if (site) t.orders = { ...t.orders, objective:undefined, rescue: site.id };
  else t.orders = cancelRescue(ix, t).orders;
}

// A smith's sample is cut from the spoils in town, outside the pack budget.
export function floorSample(ix:Index, result:Pick<ExpeditionResult,"orders"|"outcome"|"floorKills">) {
  const o=result.orders, floor=o.targetFloor;
  if (result.outcome!=="returned" || floor<3 || o.mission || o.rescue || o.lair ||
      o.seal || o.stone || o.core || (result.floorKills[floor]??0)<3) return;
  return ix.floor(floor).identity?.part;
}

/** Apply the trip results once the party returns to town. */
export function homecoming(ix: Index, t: TownState, o: Outing): void {
  deserterReturns(ix, t, o);
  const result = ownResult(o);
  // Deserters (M7.05) aren't with the party: they came home on their own, or never did.
  const party = o.party.filter((h) => !(result.deserters ?? []).some((d) => d.id === h.id));
  const startDay = o.left;
  const before = structuredClone(t.records);
  const risenBefore = new Map(t.risen.map((r) => [r.id, r]));
  t.outings = t.outings.filter((x) => x !== o);
  landAllKills(t, o);
  if(result.outcome==="returned" && !result.orders.rescue){
    t.fieldwork=fieldHistory(t);
    const visits=t.fieldwork.returns;
    const depth=result.deepestFloor;
    visits[depth]=(visits[depth]??0)+1;
  }
  if(result.outcome==="returned" && result.orders.clearPercent && !result.orders.mission && !result.orders.rescue){
    const floor=result.orders.targetFloor;
    huntRelief(ix,t,floor,result.floorKills[floor]??0);
  }
  sealHome(ix, t, o);
  stoneNews(ix, t, o);
  coreNews(ix, t, o);
  recordKitTrip(ix,t,party,result.deepestFloor,{kills:result.kills,crew:o.name});
  const kills = heroKills(party, result);
  // Every kill teaches the Library a little (M7.07).
  learnFromKills(ix, t, result.kills);
  if (result.party.some(h=>h.condition!=="dead")) {
    result.haul.push(...trophies(ix,t,result.kills));
    const part=floorSample(ix,result);
    if (part) result.haul.push({item:part,value:0,estimate:0});
  }

  // Searchers who found a lost party bring the news (and anyone alive) home.
  const visited = result.siteVisited ? t.sites.find((s) => s.id === result.siteVisited) : undefined;
  const lost = visited?.outing ? t.outings.find((x) => x.id === visited.outing) : undefined;
  if (lost) hearOfLoss(ix, t, lost, "found");
  if(visited?.unknown){
    visited.unknown=undefined;
    visited.heard=t.day;
    for(const b of visited.bodies){
      resolveLoss(t,b.hero.id,"Found dead");
      const m=t.memorial.find(x=>x.heroId===b.hero.id);
      if(m)Object.assign(m,{day:b.died,floor:visited.floor,fate:"dead"});
      lossNote(t,b.hero.id,o.name+" found my remains on floor "+visited.floor+".");
    }
    if(visited.bodies.length)(t.lossReports??=[]).unshift({
      id:"found-"+visited.id,party:visited.party??"Missing party",day:t.day,
      account:o.name+" confirmed the loss on floor "+visited.floor+".",
      people:visited.bodies.map(({hero:{id,name,classId,alignment}})=>({id,name,classId,alignment,state:"dead"}))
    });
  }

  // The Market pays the real value for the haul, whatever the party guessed,
  // less its cut, which the guild's best haggler talks down (anyone in town,
  // or back with this party).
  const back = (h: Hero) =>
    !o.heroes.includes(h.id) || result.party.some((p) => p.id === h.id && p.condition !== "dead");
  const haggle = haggler(ix, { ...t, roster: t.roster.filter(back) });
  const fenced = fence(ix, t);
  const isMaterial = (h: HaulItem) => ix.item(h.item).slot === "material";
  // Materials go to the store, kept or not: a shard of the Hearthstone is kept
  // (DESIGN.md §20) and is still a material.
  const recovered = result.haul.filter((h) => h.keep && !isMaterial(h));
  const materials: Record<string, number> = {};
  for (const h of result.haul) if (isMaterial(h)) materials[h.item] = (materials[h.item] ?? 0) + 1;
  addMaterials(t, materials);
  noteShards(ix, t, result, true, o.name);
  // Coins into the purse; the rest waits in the debrief (M7.03). Morale and
  // the news go by what it's all worth at the Market, as before.
  const brought = bringHome(
    ix,
    t,
    result.haul.filter((h) => !h.keep && !isMaterial(h)),
    o.name,
    haggle.bonus,
    fenced,
  );
  const goldEarned = brought.worth;
  for (const g of result.gifts ?? []) {
    book(t, "gifts", g.gold);
    news(t, g.news, "good");
  }
  const hiddenGold = result.haul
    .filter((h) => h.hidden && !h.keep && !isMaterial(h))
    .reduce((s, h) => s + haulPrice(ix, h.item, h.value, haggle.bonus, fenced), 0);
  const tally = t.secrets;
  t.secrets = {
    found: tally.found + result.secrets.found,
    missed: tally.missed + result.secrets.missed,
    gold: tally.gold + hiddenGold,
  };
  t.stash.push(...recovered.map((h) => h.item));
  for(const find of recovered){
    const history=recordItem(ix,t,ix.item(find.item),"Recovered by "+o.name);
    if(history)history.recovered=t.day;
  }
  t.scavenged = t.scavenged.filter((g) => !result.gearTaken.includes(g.id));
  bringIntel(ix, t, o);
  recordSightings(ix, t, o);
  lairNews(ix, t, o);

  const { xp, levels, xpEach, discoveries } = tripXp(ix, t, result);

  // Records, and anyone who died on the way: the party brings them home.
  let fallen = 0;
  for (const after of result.party) {
    const rec = t.records[after.id] ?? newRecord(startDay);
    rec.trips += 1;
    rec.kills += kills[after.id] ?? 0;
    rec.deepest = Math.max(rec.deepest, result.deepestFloor);
    for (const m of result.seen) if (!rec.seen.includes(m)) rec.seen.push(m);
    t.records[after.id] = rec;
    if (after.condition !== "dead") continue;
    fallen++;
    removeLostHero(t, after.id);
    remember(t, {
      surname: after.surname, alignment: after.alignment, party: o.name,
      heroId: after.id, portraitAge:portraitLife(t,after)?.age,identity:after.identity,portraitVariant:after.portraitVariant,
      name: after.name,
      classId: after.classId,
      day: t.day,
      floor: result.deepestFloor,
      fate: "dead",
      record: rec,
    });
    t.stash.push(...gearOf(ix, after).map((g) => g.item));
    t.bodies.push(newBody(t, after, t.day, 0));
  }
  if(fallen) recordLoss(t,o,result.party.filter(h=>h.condition==="dead").map(({id,name,classId,alignment})=>
    ({id,name,classId,alignment,state:"dead"})),result.deepestFloor);
  for(const b of result.bodies) lossNote(t,b.hero.id,o.name+" carried my body home on day "+t.day+".");
  for (const b of result.bodies) t.bodies.push({ ...b, floor: 0 });
  if (result.bodies.length)
    news(t, `The party carried home ${listWords(result.bodies.map((b) => b.hero.name))}.`, "good");
  for (const id of result.risenSlain) {
    const r = risenBefore.get(id);
    if (r) news(t, `${risenName(ix, r)} was put down on floor ${r.floor}.`, "good");
  }
  t.risen = t.risen.filter((r) => !result.risenSlain.includes(r.id));

  // A search: take the freed heroes (and, for a recovery, the dead and the gear) off the site.
  if (visited) {
    const freed = new Set(result.rescued.map((h) => h.id));
    visited.trapped = visited.trapped.filter((x) => !freed.has(x.hero.id));
    visited.items = result.siteLeft;
    if (!result.siteBodiesLeft) visited.bodies = [];
    visited.visitor = undefined;
  }
  for (const s of t.sites) if (s.visitor === o.id) s.visitor = undefined;
  t.sites = t.sites.filter((s) => s.trapped.length || s.items.length || s.bodies.length);
  const rescued = result.rescued;
  for (const h of rescued) {
    resolveLoss(t,h.id,"Rescued");
    returnHero(t, h);
    note(t,h.id,o.name+" came looking for me. I made it out.");
  }

  // Back home: the party's heroes, as they came out of the pit.
  for (const after of result.party) {
    if (after.condition === "dead") continue;
    returnHero(t, after);
    // Older campaigns could collect more supplies than the pack could hold.
    // Repair the roster copy only. Keep the expedition report intact.
    const home=findHero(t,after.id)!;
    const slots=heroSheet(ix,home).derived.carrySlots;
    if(home.pack.length>slots){
      const spare=home.pack.splice(Math.floor(slots/2));
      t.stash.push(...spare);
      news(t,home.name+" unpacked "+spare.length+" surplus supplies into the store room.","story");
    }
  }

  const { injuries, fatigue, fights, tiredBy, relief } = wear(ix, t, party, result, o.name);
  if(result.outcome==="returned"&&result.party.some(h=>h.condition!=="dead"))
    escortHome(t,o.name,result.deepestFloor);
  if (fights) for (const h of t.roster) if (result.party.some(p=>p.id===h.id)) wearGear(ix,h);

  // Porters: they watched the fights and bank some XP for when they train.
  for (const run of result.porters) {
    const p = findHero(t, run.id);
    if (!p?.porter) continue;
    const rec = t.records[p.id] ?? newRecord(startDay);
    rec.trips += 1;
    rec.deepest = Math.max(rec.deepest, result.deepestFloor);
    t.records[p.id] = rec;
    p.porter.watched += fights;
    p.porter.xp += Math.round(xpEach * ix.lib.town.porters.xpShare);
    p.fatigue = Math.min(100, p.fatigue + tiredBy);
    fatigue[p.id] = p.fatigue;
  }

  // Pay (M7.12): everyone who went and came back takes a share of the haul.
  const takers = [
    ...party.filter((h) => result.party.some((p) => p.id === h.id && p.condition !== "dead")),
    ...result.porters,
  ]
    .map((h) => findHero(t, h.id))
    .filter((h): h is Hero => !!h);
  const services=stationCare(ix,t,o.name,result.deepestFloor,takers);
  if(services.length)for(const h of takers)fatigue[h.id]=h.fatigue;
  const shares = payShares(ix, t, takers, goldEarned);

  // Deserters who never made it home are lost (M7.05).
  const strays = (result.deserters ?? []).filter((d) => !d.home);
  for (const d of strays) {
    removeLostHero(t, d.id);
    remember(t, {
      surname: d.hero.surname, alignment: d.hero.alignment, party: o.name,
      heroId: d.id, portraitAge:portraitLife(t,d.hero)?.age,identity:d.hero.identity,portraitVariant:d.hero.portraitVariant,
      name: d.name,
      classId: d.hero.classId,
      day: o.left,
      floor: d.floor,
      fate: "lost",
      record: t.records[d.id] ?? newRecord(startDay),
    });
    news(
      t,
      `${d.name} slipped away from ${o.name} on floor ${d.floor} and never made it home.`,
      "bad",
    );
  }

  // How everyone feels about it (DESIGN.md §6). The leader's CHA keeps spirits
  // up (M7.05: the party's leader, not just its most charming hero).
  const morale: Record<string, { amount: number; reason: string }[]> = {};
  const cmd = partyCommand(ix, o.party, o.leader);
  const leaderCha = cmd.leader
    ? Math.max(10, heroSheet(ix, cmd.leader).stats.CHA)
    : Math.max(10, ...party.map((h) => heroSheet(ix, h).stats.CHA));
  const leaderLoss = cmd.moraleLoss;
  const tripDays = Math.max(1, result.days);
  const aligned = partyAlignment(ix, party);
  const cameHome = party
    .map((left) => findHero(t, left.id))
    .filter((h): h is Hero => !!h && result.party.some((p) => p.id === h.id && p.condition !== "dead"));
  const knewRisen = (h: Hero) =>
    result.risenMet.filter((id) => {
      const r = risenBefore.get(id);
      return !!r && (before[h.id]?.joined ?? Infinity) <= r.body.died;
    }).length;
  const visitedRooms = new Set(result.log.filter(e=>e.kind==="room").map(e=>e.floor));
  for (const h of cameHome) {
    const left = party.find(x=>x.id===h.id)!;
    chronicle(ix,t,h,result,kills[h.id]??0);

    investigateReturn(t,h,visitedRooms);
    const prevDeepest = before[h.id]?.deepest ?? 0;
    const prevSeen = before[h.id]?.seen ?? [];
    const tags = gearTags(ix, left);
    const facts: Facts = {
      goldShare: shares[h.id] ?? 0,
      // Scouts (M7.08) went to look, not to loot.
      emptyHanded:
        !result.intel && goldEarned + recovered.length + Object.keys(materials).length === 0
          ? 1
          : 0,
      kills: kills[h.id] ?? 0,
      newFloors: Math.max(0, result.deepestFloor - prevDeepest),
      sameOldFloor: result.deepestFloor <= prevDeepest ? 1 : 0,
      newMonsters: result.seen.filter((m) => !prevSeen.includes(m)).length,
      retreated: result.outcome === "retreated" ? 1 : 0,
      fallenComrades: fallen,
      allHome: fallen === 0 ? 1 : 0,
      rescuedComrades: rescued.length,
      wounded: h.condition !== "ok" || h.hp < maxHp(ix, h) / 3 ? 1 : 0,
      sentHurt: left.hp < maxHp(ix, left) * 0.75 ? 1 : 0,
      likedGear: left.likes && tags.has(left.likes) ? 1 : 0,
      dislikedGear: left.dislikes && tags.has(left.dislikes) ? 1 : 0,
      levelUp: levels[h.id] ?? 0,
      sentTired: fatigueTier(ix, left) ? 1 : 0,
      injured: injuries[h.id]?.length ? 1 : 0,
      ...crewOutlook(ix,t,cameHome,aligned,h,tripDays).facts,
      foughtRisen: knewRisen(left),
      goodDeeds: result.deeds?.goodDeeds ?? 0,
      evilDeeds: result.deeds?.evilDeeds ?? 0,
      unholyGear: tags.has("unholy") ? 1 : 0,
      ledParty: h.id === o.leader ? 1 : 0,
      withDeserter: (h.grudges ?? []).filter((id) => o.party.some((x) => x.id === id)).length,
    };
    morale[h.id] = moraleChanges(ix, h, facts, { leaderCha, leaderLoss });
    applyMorale(ix, h, facts, t.day, { leaderCha, leaderLoss });
    // Backstory moments (M8.31): remembered, felt, and maybe a name to go with them.
    for (const m of (result.moments ?? []).filter((x) => x.hero === h.id)) {
      const named = epithet(ix, h);
      if (!h.moments.includes(m.moment)) h.moments.push(m.moment);
      if (m.morale) {
        const got = nudgeMorale(ix, h, m.morale.amount, m.morale.reason, t.day);
        if (got) morale[h.id]!.push({ amount: got, reason: m.morale.reason });
      }
      const now = epithet(ix, h);
      if (now && now !== named) news(t, `${h.name} came home with a new name: ${knownAs(ix, h)}.`);
    }
  }
  // Ties between heroes (M8.32): how it felt to go down with each other.
  if (!result.orders.mission && !result.orders.rescue && result.orders.retreat.kind !== "never" &&
      cameHome.length===o.heroes.length && result.party.every(h=>h.condition!=="dead"))
    recover(t,cameHome,startDay);
  for (const { tie, a, b } of tiesAmong(ix, cameHome)) {
    if (!tie.morale) continue;
    for (const [h, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const reason = tie.morale.reason.replaceAll("{other}", other.name);
      const got = nudgeMorale(ix, h, tie.morale.amount, reason, t.day);
      if (got) (morale[h.id] ??= []).push({ amount: got, reason });
    }
  }

  // The leader (M7.05): better for having led, and maybe changed by what happened.
  const leader = o.leader ? findHero(t, o.leader) : undefined;
  const deserted = result.deserters ?? [];
  const responsible=new Set(deserted.map(d=>d.commander??o.leader));
  const steady=result.outcome==="returned" && result.roomsVisited>0 && o.heroes.length>=2 &&
    !deserted.length && !result.disobeyed &&
    o.heroes.every(id=>result.party.some(h=>h.id===id && h.condition==="ok"));
  const changes=result.log.flatMap(e=>e.handover??[]);
  function reportTrust(h:Hero,before:number) {
    const left=doubtLeft(h);
    if(before>left) news(t,left
      ? `${h.name} is earning back the crew’s trust · Doubted for ${left} more ${left===1?"trip":"trips"}.`
      : `${h.name} has won back the crew’s trust. Doubted has cleared.`,"good");
  }
  let traits: string[] = [];
  if (leader && result.party.some((h) => h.id === leader.id && h.condition !== "dead")) {
    const before=doubtLeft(leader);
    const gained = roll(t, (rng) =>
      afterLeading(
        ix,
        leader,
        {
          lostSomeone: fallen + strays.length > 0,
          bigWin: (result.bigWins ?? 0) > 0,
          deserted: responsible.has(leader.id),
          desertedUnderRelief: deserted.length>0 && !responsible.has(leader.id),
          steadyReturn: steady && !result.leaderFell && cmd.used<=cmd.command,
        },
        t.day,
        o.name,
        rng,
      ),
    );
    if (ix.lib.leadership.practice.includes(leader.lead!.trips)) {
      news(t, `${leader.name} has led ${leader.lead!.trips} trips. Practice adds 1 command, now ${commandOf(ix,leader)}. Review courses under Growth.`, "good");
    }
    traits = gained.map((d) => d.name);
    reportTrust(leader,before);
    for (const d of gained)
      news(
        t,
        `${leader.name} has come back ${d.name.toLowerCase()} from leading ${o.name}.`,
        d.tone,
      );
  }
  const last=changes.at(-1);
  for(const id of new Set(changes.map(change=>change.to))) {
    if(id===o.leader || !result.party.some(h=>h.id===id && h.condition!=="dead")) continue;
    const acting=findHero(t,id);
    if(!acting) continue;
    const before=doubtLeft(acting);
    const restored=steady && last?.to===id && last.used<=last.limit;
    if (responsible.has(id)) {
      const gained=roll(t,rng=>reliefDesertion(ix,acting,t.day,o.name,rng));
      for(const trait of gained) news(t,`${acting.name} became ${trait.name} while commanding ${o.name} after the handover.`,trait.tone);
    } else if (restored) steadyRelief(acting);
    reportTrust(acting,before);
  }
  // Deserters: the party made it home without them, and resents it; the dead's friends too.
  if (deserted.length) {
    const holders = new Set(result.party.filter((h) => h.condition !== "dead").map((h) => h.id));
    if (fallen) for (const h of grudgeHolders(ix, t)) holders.add(h.id);
    holdGrudges(ix, t, deserted, holders);
  }
  for (const h of rescued) {
    const r = findHero(t, h.id)!;
    morale[h.id] = moraleChanges(ix, r, { wasTrapped: 1 });
    applyMorale(ix, r, { wasTrapped: 1 }, t.day);
  }
  const home = new Set([...o.heroes, ...o.porters, ...rescued.map((h) => h.id)]);
  guildFeels(ix, t, { fallenComrades: fallen, rescuedComrades: rescued.length }, home);
  if (rescued.length)
    news(
      t,
      `${listWords(rescued.map((h) => h.name))} ${rescued.length > 1 ? "are" : "is"} home, rescued.`,
      "good",
    );

  // A night's sleep in their own beds.
  for (const h of t.roster) {
    if (!home.has(h.id)) continue;
    restHero(ix, h, 1, t);
    dayInTown(ix, t, h);
  }
  const quit = quitters(ix, t);
  rememberCrew(ix,t,o,discoveries);
  // With nobody picked for the next trip, the party that just came home is.
  if (!t.party.length) {
    const ready = (id: string) => !!findHero(t, id);
    delete t.editedFor;
    const filed = t.parties.find(p => p.heroes.length === o.heroes.length && p.heroes.every(id => o.heroes.includes(id)));
    if (filed && !t.orders.rescue) t.orders = structuredClone(filed.orders);
    t.party = o.heroes.filter(ready);
    delete t.restoreCrew;
    if(filed && t.party.length<o.heroes.length){
      rememberLineup(t,o.heroes,o.leader,o.deputy);
    }
    t.porters = o.porters.filter(ready);
    if (o.leader && t.party.includes(o.leader)) t.leader = o.leader;
    if (o.deputy && t.party.includes(o.deputy)) t.deputy = o.deputy;
  }
  tidySearch(ix, t);

  const safe=result.outcome==="returned" && !result.deserters?.length &&
    o.heroes.every(id=>cameHome.some(h=>h.id===id));
  for(const h of cameHome) recordService(t,h.id,safe,result.deepestFloor);
  if(safe)for(const h of cameHome)coachReturn(ix,t,h);
  const missing=captive(t);
  const saved = recoverCivilian(t, o, cameHome.map(h => h.id));
  recogniseReturn(t,cameHome,result,saved?.name);
  for (const h of cameHome) tripOutlook(t,h,result.deeds,result,saved?.name);
  const what = {
    returned: "is back",
    retreated: "turned back early and is home",
    wiped: "",
    holed: "",
  }[result.outcome];
  news(
    t,
    `${o.name} ${what} after ${t.day - startDay} ${t.day - startDay === 1 ? "day" : "days"}, from floor ${result.deepestFloor}` +
      `${goldEarned ? `, with loot worth about ${goldEarned} gold` : ""}.`,
    fallen ? "bad" : "good",
  );
  const fieldFind=safe?fieldReturn(t,result,o.name,o.left,cameHome):undefined;
  keepTrip(t, {
    ...(fieldFind?{fieldFind}:{}),
    ...(discoveries.length?{discoveries}:{}),
    day: startDay,
    name: o.name,
    back: t.day,
    expected:o.expected,
    seed: o.seed,
    party,
    result,
    ...(cmd.leader ? { leader: cmd.leader.name } : {}),
    ...(traits.length ? { traits } : {}),
    ...(deserted.length
      ? { deserters: deserted.map((d) => ({ name: d.name, home: d.home, floor: d.floor })) }
      : {}),
    goldEarned,
    coins: brought.coins,
    held: brought.held,
    receipts: { pending: t.haul.slice(t.haul.length - brought.held).map(it => it.id), sales: 0 },
    shares,
    kills,
    raids: t.raids.filter((r) => r.day >= startDay && r.day < t.day),
    xp,
    levels,
    morale,
    trapped: [],
    rescued: rescued.map((h) => h.name),
    ...(saved?{rescuedCivilian:saved.name}:missing&&o.left>missing.day&&result.orders.targetFloor===1?{missingCivilian:missing.person.name}:{}),
    recovered,
    quit,
    injuries,
    fatigue,
    ...(relief ? { footholdRelief: relief } : {}),
    ...(services.length ? {stationCare:services} : {}),
    haggledBy: haggle.hero?.name,
    lootRate: marketRate(ix, ix.lib.town.haulRate + fenced / 100, haggle.bonus),
    hiddenGold,
    materials,
  });
}

/**
 * Scouts home (M7.08, DESIGN.md §17.8): what they saw on each floor becomes
 * the guild's floor intel, dated the day they were last there. Newer intel
 * replaces older.
 */
function bringIntel(ix: Index, t: TownState, o: Outing): void {
  const intel = o.result.intel;
  if (!intel?.length) return;
  const start = ix.lib.time.startHour;
  for (const i of intel) {
    const day = o.left + Math.floor((start + i.hour) / 24);
    const old = t.intel[i.floor];
    if (old && old.day > day) continue;
    t.intel[i.floor] = { ...i, day, by: o.name };
  }
  const floors = intel.map((i) => i.floor).sort((a, b) => a - b);
  const slipped = o.result.slipped ?? 0;
  news(
    t,
    `${o.name} mapped ${floors.length === 1 ? `floor ${floors[0]}` : `floors ${listWords(floors.map(String))}`}` +
      `${slipped ? `, slipping past ${slipped} ${slipped === 1 ? "group" : "groups"} of monsters` : ""}. The scouting report has what they saw.`,
    "good",
  );
}

/**
 * Back from a lair (M7.08): what the party fetched, or the beast dead. A dead
 * beast's floor is that much safer: `calms` of its monsters move off.
 */
function lairNews(ix: Index, t: TownState, o: Outing): void {
  const visit = o.result.lair;
  if (!visit) return;
  const lair = ix.lair(visit.id);
  const beast = ix.monster(lair.monster).name;
  switch (visit.outcome) {
    case "fetched":
      news(
        t,
        `${o.name} crept into ${lair.name.replace(/^The /, "the ")} and out again, unheard.`,
        "good",
      );
      break;
    case "slain": {
      t.lairs = { ...t.lairs, [lair.id]: { slain: t.day } };
      const f = t.dungeon.floors[lair.floor - 1];
      if (f) f.population = Math.max(0, f.population - lair.calms);
      news(t, `${o.name} killed the ${beast}! Floor ${lair.floor} is quieter without it.`, "good");
      gainRenown(ix, t, "lair");
      break;
    }
    case "fled":
      news(t, `${o.name} ran from the ${beast}: nothing they had could hurt it.`, "bad");
      break;
    case "fought":
      news(t, `${o.name} fought the ${beast} and couldn't finish it.`, "bad");
      break;
  }
}

/**
 * The outing's result, safe to change: edit() shares it with the town before
 * the action (it's big), so the first change takes a copy of its own.
 */
export function ownResult(o: Outing): ExpeditionResult {
  return (o.result = structuredClone(o.result));
}

export function expeditionMentor(t: TownState,h: Hero) {
  if(h.untrained || h.porter || (t.records[h.id]?.lessons??0)>=3)return;
  return t.settlement?.retired.find(r=>teacher(r.role)&&r.hero.level>h.level &&
    (r.role==="School instructor"||r.hero.classes[h.classId]) &&
    built(t)(workplace(r.role)))?.hero;
}

/** At departure the target is an example. On return use the actual depth. */
export function expeditionRate(t: TownState, h: Hero, floor: number, crew?:readonly Hero[]) {
  const mentor = expeditionMentor(t,h);
  const base = experienceRate(h.level,floor);
  const party=crew??(t.party.includes(h.id)?t.roster.filter(x=>t.party.includes(x.id)):[]);
  const coach=mentor?undefined:fieldCoach(t,h,party);
  return { mentor, coach, base, rate: base + (mentor ? 10 : coach?.points??0) };
}

// A single draw picks both sides of a pupil’s first lesson.
const fieldLessons=[
  ["showed me how to read a passage by the way the lamp bends. I called the next turning.",
    "called the bend before I could point to the flame."],
  ["made me stop and look back at every fork. The way home looks different.",
    "kept turning round to check the forks. I let them bring us home."],
  ["taught me the hand signs one at a time. I got the last one right in the dark.",
    "gave me the all-clear without a word. I had to smile."],
  ["shifted one strap on my pack. I could draw a whole breath again.",
    "was carrying half the pack on one shoulder. One buckle made all the difference."],
  ["showed me where to put my heel on loose stone. I stopped sounding like a cart.",
    "got so quiet on the scree I had to look back."],
  ["drew a map in the dust, wiped it away and asked me to draw it back. I even got the steps.",
    "drew the whole route from memory. I’d forgotten the steps myself."]
] as const;

/** Experience: kills shared by everyone still alive, plus a little per floor. */
export function tripXp(ix: Index, t: TownState, result: ExpeditionResult) {
  const killPower = result.kills.reduce((s, id) => s + ix.monster(id).power, 0);
  const living = result.party.filter((h) => h.condition !== "dead");
  const bonus = 1 + xpBonus(ix, t) / 100;
  const xpEach = living.length
    ? ((killPower * ix.lib.levels.xpPerPower) / living.length +
        ix.lib.levels.xpPerFloor * result.deepestFloor) *
      bonus
    : 0;
  const xp: Record<string, number> = {};
  const levels: Record<string, number> = {};
  const discoveries:NonNullable<TripReport["discoveries"]>=[];
  const home=result.outcome==="returned"||result.outcome==="retreated"?living:[];
  const rates=living.map(h=>expeditionRate(t,h,result.deepestFloor,home));
  for (const [i,h] of living.entries()) {
    const {mentor, coach, rate} = rates[i]!;
    const earned = Math.round(xpEach*rate/100);
    xp[h.id] = earned;
    if(coach&&earned>0){
      const seen=t.sceneCounts??={},key="first-field-lesson/"+h.id;
      if(!seen[key]){
        seen[key]=t.day;
        const [student,teacher]=fieldLessons[draw(t,"field-lessons",fieldLessons.length)]!;
        const words=coach.teacher.name+" "+student;
        note(t,h.id,words);
        note(t,coach.teacher.id,h.name+" "+teacher);
        discoveries.push({who:h.id,title:"First field lesson · +"+coach.points+" points to XP rate",words});
      }
    }
    if(mentor && earned>0 && t.records[h.id]){
      const record=t.records[h.id]!;
      record.lessons=(record.lessons??0)+1;
      note(t,h.id,mentor.name+" coached me after the trip. +10% base XP · lesson "+record.lessons+"/3.",false);
    }
    levels[h.id] = roll(t, (rng) => gainXp(ix, h, earned, rng, built(t)));
  }
  return { xp, levels, xpEach, discoveries };
}

/** Wear and tear: the trip tires everyone out, and a hero knocked down may bring home an injury. */
function wear(ix: Index, t: TownState, party: readonly Hero[], result: ExpeditionResult, crew: string) {
  const {fights,total,travel,exploration}=fatigueCost(ix,result);
  const relief = result.party.some(h => h.condition !== "dead") &&
    (result.outcome === "returned" || result.outcome === "retreated")
    ? welcomeCrew(ix,t,crew,result.deepestFloor,travel+exploration) : 0;
  const tiredBy = total - relief;
  const injuries: Record<string, string[]> = {};
  const fatigue: Record<string, number> = {};
  for (const left of party) {
    const h = findHero(t, left.id);
    if (!h) continue;
    h.fatigue = Math.min(100, h.fatigue + tiredBy);
    fatigue[h.id] = h.fatigue;
    const inj = tripInjury(ix,t,h,result.log);
    if (inj) injuries[h.id] = [inj];
  }
  return { injuries, fatigue, fights, tiredBy, relief };
}
