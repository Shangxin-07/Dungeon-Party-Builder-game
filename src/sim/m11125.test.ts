import { it, expect } from "vitest";
import { library, heroNames } from "../content";
import { indexLibrary } from "./library";
import { autoStart, newTown, launch } from "./town";
import { exportSave, importSave } from "./save";
import { storyDay } from "./town/story";
import { commissionSurvey, surveyQuote } from "./town/research";
import { quote } from "./town/services";
import { openShards, studyShard } from "./town/shards";
import { storyStep, floorClues } from "./town/progression";

const ix = indexLibrary(library);
const id = "diggings-library";
function guild() {
  const t = autoStart(ix, newTown(ix, heroNames, 4));
  t.party = t.roster.map((h) => h.id);
  t.buildings.library = 1;
  t.gold = 1000;
  t.records[t.roster[0]!.id]!.seen.push("spider-matriarch");
  t.research.monsters["spider-matriarch"] = 1000;
  return t;
}
it("requires the studied creature, a working Library and funds", () => {
  const t = guild();
  t.research.monsters["spider-matriarch"] = 1;
  expect(storyStep(ix, t).text).toContain("Study Spider Matriarch");
  expect(() => commissionSurvey(ix, t, id)).toThrow(/No open/);
  t.research.monsters["spider-matriarch"] = 1000;
  t.damaged.push("library");
  expect(storyStep(ix, t).text).toContain("Repair");
  expect(() => commissionSurvey(ix, t, id)).toThrow(/working/);
  t.damaged = [];
  t.gold = 59;
  expect(() => commissionSurvey(ix, t, id)).toThrow(/Short/);
  expect(t.gold).toBe(59);
});
it("shares the daily commission, charges only for remaining work and pays once across a reload", () => {
  const t = guild();
  expect(storyStep(ix, t).fold).toBe("research");
  const a = commissionSurvey(ix, t, id);
  expect(t.gold).toBe(1000);
  expect(a.gold).toBe(940);
  expect(quote(ix, a, "lesson", "spider-matriarch").blocked).toBe("Already used");
  expect(() => commissionSurvey(ix, a, id)).toThrow(/today/);
  studyShard(ix, a, id, 17.5);
  a.day++;
  expect(surveyQuote(ix, a, id)).toMatchObject({ gold: 8, points: 2.5 });
  const b = importSave(ix, exportSave(commissionSurvey(ix, a, id), new Date()));
  expect(b.gold).toBe(932);
  expect(b.renown).toBe(t.renown + 1);
  expect(b.shards[id]?.found).toBeUndefined();
  expect(openShards(ix, b)).toContain(id);
  studyShard(ix, b, id, 40);
  expect(b.renown).toBe(t.renown + 1);
  expect(() => commissionSurvey(ix, b, id)).toThrow(/No open/);
});
it("keeps reported clues stable when a party secretly finds a mapped shard", () => {
  const t = guild();
  studyShard(ix, t, id, 40);
  expect(storyStep(ix, t).text).toContain("marked");
  const a = launch(ix, t, heroNames);
  a.outings[0]!.result.shards = [id];
  expect(openShards(ix, a)).not.toContain(id);
  expect(storyStep(ix, a)).toEqual(storyStep(ix, t));
});
it("distinguishes the hunt destination, cache and seal, including their thresholds", () => {
  const t = guild();
  expect(floorClues(ix, t, 1, 14).find((s) => s.id === "diggings-bearer")?.text).toMatch(
    /50%.*14 combined/,
  );
  expect(floorClues(ix, t, 2, 14).find((s) => s.id === "diggings-cache")?.text).toMatch(
    /Floor 2.*floor 1 seal.*above 45/,
  );
  t.materials["shard-diggings"] = 3;
  expect(storyStep(ix, t).text).toMatch(/Forge the Seal/);
});
it("backfills earned pages once, counting reported finds but never a map alone", () => {
  const t = guild();
  studyShard(ix, t, id, 40);
  storyDay(ix, t);
  expect(t.story["first-shard"]).toBeUndefined();
  for (const s of ix.lib.shards.flatMap((f) => f.shards).slice(0, 2)) t.shards[s.id] = { found: 1 };
  storyDay(ix, t);
  const day = t.day;
  expect(t.story["the-sample-bag"]).toBe(day);
  expect(t.story["the-bell-rope"]).toBeUndefined();
  t.day++;
  for (const s of ix.lib.shards.flatMap((f) => f.shards).slice(0, 4)) t.shards[s.id] = { found: 1 };
  storyDay(ix, t);
  expect(t.story["the-sample-bag"]).toBe(day);
  expect(t.story["the-bell-rope"]).toBe(day + 1);
});
