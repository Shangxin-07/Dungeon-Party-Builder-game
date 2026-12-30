import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { autoStart, newTown, type TownState } from "./town";
import { exportSave, importSave } from "./save";
import { credit, spend } from "./town/settlement";
import { mournFriend, welcomeBack } from "./town/care";
import { grant, leaveDay } from "./town/leave";
import { household } from "./town/origins";
import { archive, visits } from "./town/visitHistory";
import { legacy, stories } from "./town/leaveStories";
import { edit } from "./town/internal";
import { line } from "./town/episodes";
import type { Hero } from "./hero";
const ix = indexLibrary(library);
const guild = () => autoStart(ix, newTown(ix, heroNames, 4));
const copy = (t: TownState) => importSave(ix, exportSave(t, new Date(0)));
const tick = (t: TownState) =>
  leaveDay(ix, t, () => {
    throw Error("Unexpected departure");
  });
const bond = (x: Hero) => ({ id: x.id, name: x.name, returns: 4, rescues: 0, last: 1, floor: 1 });
it("never invents a rescue when multiple Neutral witnesses compete for one line", () => {
  const t = guild(),
    [a, b, c, d] = t.roster as [Hero, Hero, Hero, Hero];
  for (const h of [a, b, d]) {
    h.alignment = "neutral";
    t.companions.bonds[h.id] = [{ ...bond(c), rescues: h === d ? 1 : 0 }];
  }
  mournFriend(t, c.id, c.name);
  for (const h of [a, b]) expect(h.memories?.recent[0]?.words).not.toContain("got me out");
  expect(d.memories?.recent[0]?.words).toContain("got me out");
  t.companions.bonds[b.id]![0]!.mourningLine = 3;
  welcomeBack(t, c);
  expect(b.memories?.recent[0]?.words).not.toContain("square");
  expect(d.memories?.recent[0]?.words).toContain("square");
});
it("records a cancelled emergency without claiming a relative died or received a visit", () => {
  const t = guild(),
    h = t.roster[0]!;
  t.day = 30;
  t.records[h.id]!.trips = 4;
  tick(t);
  const role = t.personal!.need!.relative!;
  t.roster.shift();
  t.day++;
  tick(t);
  const u = copy(t);
  expect(visits(u, h.id)[0]?.outcome).toBe("cancelled");
  expect(household(u, h.id)?.kin[role]?.state).toBe("unconfirmed");
  expect(u.personal?.goodbyes?.[h.id]).toBeUndefined();
});
it("links offered leave, homecoming and delayed letters to the same child exactly twice", () => {
  let t = guild();
  const id = t.roster[0]!.id;
  for (let d = 30; d <= 630; d += 25) {
    t.day = d;
    t = grant(t, id, "pastime");
    t.day++;
    tick(t);
    t.day += 6;
    tick(t);
    t = copy(t);
  }
  const records = visits(t, id),
    shows = records.filter((v) => v.storyId === "pageant-tree");
  expect(records).toHaveLength(25);
  expect(shows).toHaveLength(2);
  expect(shows[0]?.personId).toBe(shows[1]?.personId);
  expect(shows[0]?.letter).toContain("silver crescent");
  expect(shows[1]?.path).toBe(shows[0]?.path);
  expect(shows[1]?.report).toContain("crescent with my hands");
  expect(shows[1]?.encore).toBe("attended");
  expect(records.every((v) => v.offered && v.report && v.letter && v.outcome === "granted")).toBe(true);
});
it("does not charge twice for a gift and rotates through eligible friends", () => {
  const t = guild(),
    [a, b, c] = t.roster as [Hero, Hero, Hero];
  const pairs = (t.companions.bonds[a.id] = [b, c].map((x) => ({
    ...bond(x),
    relationship: "friends" as const,
    gifts: [] as number[],
  })));
  credit(t, a, 500);
  for (let i = 0; i < 20; i++) spend(ix, t, a);
  expect(pairs.map((x) => new Set(x.gifts).size)).toEqual([7, 7]);
  expect(t.settlement!.wallets[a.id]).toBe(444);
});
it("archives complete visits without moving undelivered letters or mutating previous turns", () => {
  const t = guild(),
    id = t.roster[0]!.id;
  tick(t);
  const live = ((t.personal!.requests ??= {})[id] = Array.from({ length: 40 }, (_, day) => ({
    kind: "friend" as const,
    scene: 0,
    day,
    title: "Roof",
    outcome: "granted" as const,
    report: "Dry.",
  })));
  t.records[id]!.letters = [{ requestDay: 10, due: 101, words: "Still dry." }];
  archive(t, id);
  expect(live[0]?.day).toBe(10);
  const u = edit(t);
  expect(u.visitArchive).toBe(t.visitArchive);
  u.records[id]!.letters = [];
  archive(u, id);
  expect(u.visitArchive).not.toBe(t.visitArchive);
  expect(t.visitArchive!.byHero[id]).toHaveLength(10);
  expect(u.visitArchive!.text).toEqual(["Roof", "Dry."]);
  expect(visits(copy(u), id)).toEqual(visits(t, id));
});
it("resolves persistent story IDs before old offsets and leaves no template tokens", () => {
  expect(line({ kind: "friend", scene: 0, storyId: "cart" }, 0)).toContain("cart");
  expect(new Set(Object.values(legacy).flat()).size).toBe(Object.keys(stories).length);
  for (const kind of Object.keys(legacy) as (keyof typeof legacy)[])
    for (const storyId of legacy[kind])
      for (const i of [0, 1, 2, 3] as const)
        expect(line({ kind, storyId }, i)).not.toMatch(/undefined|[{}]/);
});
