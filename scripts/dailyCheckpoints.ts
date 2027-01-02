// M15.3 · Run from the repository root. --keep leaves generated saves in a
// fresh temporary directory for the next comparison. Never reads player saves.
import assert from "node:assert/strict";
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {isDeepStrictEqual} from "node:util";
import {campaignNames as names} from "../src/content/names";
import {exportSave, importSave} from "../src/sim/save";
import {
  autoStart, chooseWay, hire, kitParty, launch, newTown, rest, settleByRule, toggleParty,
  TOWN_VERSION, trainMiners, underConstruction, type TownState,
} from "../src/sim/town";
import {beginChapter, chooseLegacy} from "../src/sim/town/afterStone";
import {coreNews} from "../src/sim/town/core";
import {grant, pendingLeave} from "../src/sim/town/leave";
import {openCampaign} from "../src/sim/town/openings";
import {dispatchOverland, previewOverland} from "../src/sim/town/overland";
import {visits} from "../src/sim/town/visitHistory";
import {writeWill} from "../src/sim/town/wills";
import {ix} from "../src/ui/game";
import {GAME_VERSION} from "../src/version";
import {buildCamp} from "./dailyCamp";

const seed = 4;
const encode = (t:TownState) => exportSave(t, new Date(0));
const night = (t:TownState) => rest(ix, t, names);
const dir = mkdtempSync(join(tmpdir(), "daily-checkpoints-"));

function compare(label:string, live:TownState, loaded:TownState) {
  // Compare the entire town including the unpacked reports, all random streams
  // and queued decisions. Ignore key order and undefined properties as in JSON.
  const plain = (t:TownState) => JSON.parse(JSON.stringify(t));
  const a = plain(live), b = plain(loaded);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const changed = [...keys].filter(k => !isDeepStrictEqual(a[k], b[k]));
  assert.deepEqual(changed, [], label + " day " + live.day + " changed fields");
}

// Only one branch is exported and restored. Apply identical orders to both,
// checking the resulting state immediately and after each additional night.
function check(label:string, live:TownState, nights:number,
               orders?:(t:TownState)=>TownState, advance = night) {
  const file = join(dir, label + ".json");
  const raw = encode(live);
  writeFileSync(file, raw, {flag:"wx"});
  let copy = importSave(ix, readFileSync(file, "utf8"));
  compare(label, live, copy);
  const start = live.day, startGold = live.gold, startSeed = live.seed;
  for (let i = 0; i < nights; i++) {
    if (orders) {
      live = orders(live);
      copy = orders(copy);
      compare(label, live, copy);
    }
    live = advance(live);
    copy = advance(copy);
    assert.equal(live.day, start + i + 1);
    assert(!live.closed);
    compare(label, live, copy);
  }
  if (!label.startsWith("v")) console.log(JSON.stringify({
    label, start, startGold, startSeed, bytes:Buffer.byteLength(raw), through:live.day, endGold:live.gold, endSeed:live.seed
  }));
  return live;
}

function oldSaves() {
  for (let v = 1; v < TOWN_VERSION; v++) {
    const raw = readFileSync(join(import.meta.dirname, "../src/sim/fixtures/saves/v" + v + ".json"), "utf8");
    const old = JSON.parse(raw).town;
    const t = importSave(ix, raw);
    assert.equal(old.version, v);
    assert.equal(t.version, TOWN_VERSION);
    assert.equal(t.day, old.day);
    assert.equal(t.seed, old.seed);
    assert.equal(t.gold, old.gold);
    assert.deepEqual(t.roster.map(h => h.id), old.roster.map((h:{id:string}) => h.id));
    // Both branches start after the historic migrations. Only the second
    // takes a further v80 round trip before continuing.
    check("v" + v, t, 1);
  }
  console.log("Migrated and continued formats 1–" + (TOWN_VERSION - 1));
}

function crew(t:TownState) {
  for (const h of t.roster) if (!t.party.includes(h.id)) t = toggleParty(ix, t, h.id);
  return t;
}

function miningCamp() {
  const camp = openCampaign(ix, names, seed, "camp");
  assert(camp.camp && camp.day === 1);
  const work = check("camp", camp, 9, buildCamp);
  const hall = underConstruction(work, "guild-hall");
  assert(hall && hall.started === 9 && hall.daysLeft === 2 && Math.abs(hall.helped! - .78) < 1e-9);
  const town = check("hall", work, 1);
  assert(!town.camp && town.guildOpened === 11 && town.buildings["guild-hall"] === 1);
  return kitParty(ix, crew(trainMiners(ix, town)), true);
}

function tripsAndLeave(t:TownState) {
  const away = launch(ix, t, names);
  const outing = away.outings[0]!;
  assert(outing.result && outing.left === t.day);
  const sell = (s:TownState) => settleByRule(ix, night(s), "sell");
  let back = check("dungeon", away, 1, undefined, sell);
  assert(!back.outings.length && back.trips.length === 1);
  assert.equal(back.lastTrip!.seed, outing.seed);
  assert.equal(back.lastTrip!.back, back.day);

  // Two more returns trigger a real request. Branch on the same unanswered
  // save to check both the letter after granting leave and an elapsed deadline.
  for (let i = 0; i < 2; i++) back = sell(launch(ix, crew(back), names));
  const q = pendingLeave(back)[0];
  assert(q && q.id === "h1" && q.kind === "exam" && q.due === 18 && back.day === 14);
  const answer = (s:TownState) => s.day === back.day ? grant(s, q.id, q.kind) : s;
  const accepted = check("request", back, 10, answer);
  const request = (s:TownState) => visits(s, q.id).find(v => v.day === back.day)!;
  assert.equal(request(accepted).outcome, "granted");
  assert.equal(request(accepted).returned, 18);
  assert.equal(request(accepted).letterDay, 24);
  const missed = check("request-expiry", back, q.due + 1 - back.day, s => {
    assert(pendingLeave(s).some(r => r.id === q.id && r.due === q.due));
    return s;
  });
  assert.equal(request(missed).outcome, "missed");
}

function escort(t:TownState) {
  const order = {job:"escort", destination:"village-1", avoidFords:false} as const;
  const {trip, shares} = previewOverland(ix, t, order);
  const away = dispatchOverland(ix, t, order);
  assert.equal(away.gold, t.gold - trip.expenses);
  assert.deepEqual(away.overland!.active, [trip]);
  const mid = night(away);
  assert(mid.day < trip.back && mid.overland!.active.length === 1);
  const back = check("escort", mid, trip.back - mid.day + 1);
  assert.equal(back.overland!.active.length, 0);
  assert.deepEqual(back.overland!.reports, [{...trip, shares}]);
  assert.deepEqual(back.ledger.filter(l => l.kind === "roadFees").map(l => [l.day, l.amount]),
    [[trip.back, trip.fee]]);
}

function family() {
  const t = openCampaign(ix, names, seed, "family");
  const child = t.recruits[0]!, parent = child.roots!.sponsor;
  assert.equal(t.people![child.id]!.application, t.day);
  assert.equal(t.people![child.id]!.parent, parent);
  const sign = (s:TownState) => writeWill(hire(ix, s, child.id), parent, child.id);
  const next = check("applicant", t, 1, sign);
  const signed = check("signed", next, 1);
  const enrolled = signed.roster.filter(h => h.id === child.id);
  assert.equal(enrolled.length, 1);
  assert.equal(signed.people![child.id]!.joined, t.day);
  assert.equal(enrolled[0]!.civilian!.born, child.civilian!.born);
  assert.deepEqual(enrolled[0]!.identity, child.identity);
  assert.deepEqual(enrolled[0]!.roots, child.roots);
  assert.equal(signed.records[parent]!.will!.primary.id, child.id);
}

// Controlled pre-choice setup, based on timeFixture.ts. Supply the hearts,
// workshops and treasury, then use the game for both choices and all nights.
function endings() {
  const t = autoStart(ix, newTown(ix, names, seed));
  const report = launch(ix, t, names, "Last watch").outings[0]!;
  t.day = 250;
  t.gold = 50000;
  t.buildings.gate = 4;
  for (const heart of ix.lib.hearts) {
    report.result.core = {heart:heart.id, day:1, shut:true};
    coreNews(ix, t, report);
  }
  t.dungeon.stones[9] = {stone:"seal-stone-ember-deeps-cleansed", level:1,
    day:240, damaged:false, strain:10, setting:"shut"};
  const heart = ix.lib.hearts.at(-1)!;
  for (const way of heart.ways!) {
    t.buildings[way.workshop] = 1;
    for (const [id,n] of Object.entries(way.materials))
      t.materials[id] = Math.max(t.materials[id] ?? 0, n);
  }
  for (const way of ["mended", "bound"] as const) {
    const start = (s:TownState) => beginChapter(chooseWay(ix, s, heart, way));
    const chosen = check(way + "-choice", t, 1, start);
    assert.equal(chosen.dungeon.hearts.emberstone?.way?.day, t.day);
    assert.equal(chosen.afterStone!.start, t.day);
    const finish = check(way + "-chapter", chosen, 41, s => {
      assert.equal(s.afterStone!.finish, undefined);
      return s;
    });
    assert.equal(finish.afterStone!.way, way);
    assert.equal(finish.afterStone!.finish, t.day + 42);
    assert.equal(finish.afterStone!.legacy, undefined);
    const legacy = way === "mended" ? "cottages" : "rampart";
    const next = check(way + "-legacy", finish, 1, s => chooseLegacy(s, legacy));
    assert.equal(next.afterStone!.legacy, legacy);
    assert.equal(next.dungeon.hearts.emberstone?.way?.id, way);
    assert.equal(next.dungeon.floors.every(f => f.population === 0), way === "mended");
  }
}

try {
  console.log(GAME_VERSION, "format", TOWN_VERSION, "seed", seed);
  assert.equal(TOWN_VERSION, 80);
  const guild = miningCamp();
  tripsAndLeave(guild);
  escort(guild);
  family();
  endings();
  oldSaves();
} finally {
  if (process.argv.includes("--keep")) console.log("Generated saves in", dir);
  else rmSync(dir, {recursive:true, force:true});
}
