/**
 * Real saves made by earlier versions of the game (src/sim/fixtures/saves/vN.json,
 * one per TOWN_VERSION, each from the last commit on main before the next bump).
 * Every one must still load, upgrade and play on. When you bump TOWN_VERSION,
 * add the current version's save here first: see fixtures/saves/README.md.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { exportSave, importSave, missingContent } from "./save";
import { cantLaunch, launchAndWait, rest, TOWN_VERSION } from "./town";

const ix = indexLibrary(library);
const dir = join(import.meta.dirname, "fixtures", "saves");
const files = readdirSync(dir).filter((f) => /^v\d+\.json$/.test(f));
const versions = files.map((f) => Number(f.slice(1, -5))).sort((a, b) => a - b);

describe("saves from earlier versions", () => {
  it("has one for every version before this one", () => {
    expect(versions).toEqual(Array.from({ length: TOWN_VERSION - 1 }, (_, i) => i + 1));
  });

  it.each(versions)("version %i loads, upgrades and plays on", (v) => {
    const text = readFileSync(join(dir, `v${v}.json`), "utf8");
    const old = JSON.parse(text).town;
    expect(old.version).toBe(v);
    const t = importSave(ix, text);
    expect(t.version).toBe(TOWN_VERSION);
    expect(missingContent(ix, t)).toEqual([]);
    expect(t.roster.map((h) => h.id)).toEqual(old.roster.map((h: { id: string }) => h.id));
    expect(t.day).toBe(old.day);
    expect(t.gold).toBe(old.gold);
    // Add the starting floors to early saves. Keep later campaigns’ unlocked floors.
    expect(t.dungeon.floors).toHaveLength(Math.max(library.hearts[0]!.floor, old.dungeon?.floors?.length ?? 0));
    // Every hero has the fields today's game expects.
    for (const h of t.roster) {
      expect(Array.isArray(h.injuries)).toBe(true);
      expect(typeof h.fatigue).toBe("number");
      expect(typeof h.morale).toBe("number");
      expect(Array.isArray(h.levelUps)).toBe(true);
      // Freeform classes: class levels add up to the hero's level, less
      // level-ups not yet put into a class (only possible from version 10).
      if (!h.untrained && !h.porter) {
        const placed = Object.values(h.classes).reduce((a, b) => a + b, 0);
        expect(placed + h.levelUps.filter((u) => !u.classId).length).toBe(h.level);
        if (v < 10) for (const up of h.levelUps) expect(up.classId).toBe(h.classId);
      }
      expect(ix.alignment(h.alignment)).toBeTruthy();
    }
    // Filled in once on load (M7.19), so the game never checks for them missing.
    for (const k of [
      "intel",
      "sightings",
      "workshops",
      "folk",
      "offers",
      "lairs",
      "shards",
    ] as const)
      expect(t[k]).toBeDefined();
    // M8.17: stairs shut with Seal Stones.
    expect(t.dungeon.stones).toEqual(old.dungeon?.stones ?? {});
    const elsewhere = [...t.trips.flatMap((x) => x.party), ...t.raids.flatMap((r) => r.defenders)];
    for (const h of elsewhere) {
      expect(Array.isArray(h.injuries)).toBe(true);
      expect(typeof h.fatigue).toBe("number");
      expect(typeof h.classes).toBe("object");
    }
    // And it plays on: a few days' rest, then a trip.
    let next = t;
    for (let d = 0; d < 3; d++) next = rest(ix, next, heroNames);
    expect(next.day).toBe(t.day + 3);
    if (!cantLaunch(ix, next)) {
      const after = launchAndWait(ix, next, heroNames);
      expect(after.day).toBeGreaterThan(next.day);
    }
  });
});

describe("saves that refer to content the game no longer has", () => {
  const text = readFileSync(join(dir, `v${versions.at(-1)}.json`), "utf8");

  it("are refused with a message naming what's missing, instead of crashing later", () => {
    const file = JSON.parse(text);
    file.town.stash.push("vorpal-sword");
    file.town.roster[0].classId = "bard";
    expect(() => importSave(ix, JSON.stringify(file))).toThrow(/doesn't have: .*class "bard"/);
    expect(() => importSave(ix, JSON.stringify(file))).toThrow(/item "vorpal-sword"/);
  });

  it("list each missing thing once", () => {
    const t = importSave(ix, text);
    t.stash.push("vorpal-sword", "vorpal-sword");
    t.roster[0]!.pack.push("vorpal-sword");
    expect(missingContent(ix, t)).toEqual(['item "vorpal-sword"']);
  });
});

it("keeps delegated limits, a chosen leader, retreat orders and memories across a v52 upgrade and reload", () => {
  const file = JSON.parse(readFileSync(join(dir, "v52.json"), "utf8"));
  const old = file.town;
  const leader = old.party[1];
  old.parties = [{ name: "Night watch", heroes: old.party, leader, porters: [],
    orders: { ...old.orders, retreat: { kind: "hero-hp-below", percent: 50 } } }];
  old.records[leader].diary = [{ day: old.day, words: "We brought everyone home.", milestone: true }];
  const upgraded = importSave(ix, JSON.stringify(file));
  const restored = importSave(ix, exportSave(upgraded, new Date(0)));
  expect(restored.delegation).toEqual(old.delegation);
  expect(restored.parties).toEqual(old.parties);
  expect(restored.records[leader]!.diary).toEqual(old.records[leader].diary);
});

it("keeps the v75 post-chapter jobs and local references without creating a trade debt", () => {
  const text = readFileSync(join(dir, "v75.json"), "utf8");
  const old = JSON.parse(text).town;
  const upgraded = importSave(ix, text);
  const t = importSave(ix, exportSave(upgraded, new Date(0)));
  expect(t.dungeon.floors).toEqual(old.dungeon.floors);
  expect(t.localTies).toEqual(old.localTies);
  expect(t.businesses).toEqual(old.businesses);
  expect(t.economy).toEqual(old.economy);
  expect(t.trade).toBeUndefined();
  expect(rest(ix, t, heroNames).businesses?.[0]?.shifts).toBe(old.businesses[0].shifts + 1);
});
