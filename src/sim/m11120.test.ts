import { it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { library, heroNames } from "../content";
import { indexLibrary } from "./library";
import { autoStart, newTown, addParty, launch } from "./town";
import { maxHp } from "./town/read";
import { exportSave, importSave } from "./save";
import { buyCare, careOffers, recoveryQuote, restDays } from "./town/recovery";
import {
  componentPlan,
  queueComponents,
  assignBench,
  stalledWorkshops,
  queueJob,
  cancelJob,
} from "./town/workshops";
import { Recovery, ServicesLink } from "../ui/town/Recovery";

const ix = indexLibrary(library);
function guild() {
  const t = autoStart(ix, newTown(ix, heroNames, 4));
  t.gold = 1000;
  Object.assign(t.buildings, { tavern: 1, temple: 1, sawmill: 1, blacksmith: 2 });
  t.materials = { "iron-ore": 14, "beast-fang": 10, "spider-silk": 4, timber: 2 };
  t.party = t.roster.map((h) => h.id);
  return addParty(ix, t);
}

it("shows when only the whole crew can benefit and respects the 35 fatigue boundary", () => {
  const t = guild(),
    h = t.roster[0]!;
  h.fatigue = 54;
  t.roster[1]!.fatigue = 35;
  const single = recoveryQuote(ix, t, "bath", h.id);
  expect(single.changes[0]!.to).toBe(0);
  expect(single.crews[0]).toMatchObject({ from: 1, to: 1 });
  expect(recoveryQuote(ix, t, "inn").crews[0]).toMatchObject({ from: 1, to: 0 });
  const html = renderToStaticMarkup(createElement(Recovery, { town: t, act: () => {} }));
  expect(html).toContain("Rested today");
  expect(renderToStaticMarkup(createElement(ServicesLink, { town: t }))).toContain("1 day less");
  const next = buyCare(ix, t, "bath", h.id);
  expect(next.roster[0]!.fatigue).toBe(34);
  expect(next.roster[1]!.fatigue).toBe(35);
  expect(h.fatigue).toBe(54);
  expect(next.gold).toBe(980);
  expect(() => buyCare(ix, importSave(ix, exportSave(next, new Date())), "inn")).toThrow(/Already used/);
});

it("excludes parties underground and disabled services, and never bills empty treatments", () => {
  const t = guild();
  expect(() => buyCare(ix, t, "inn")).toThrow();
  const out = launch(ix, t, heroNames);
  out.roster[0]!.fatigue = 50;
  expect(careOffers(ix, out)).toHaveLength(0);
  t.roster[0]!.fatigue = 60;
  t.damaged.push("tavern");
  expect(() => buyCare(ix, t, "inn")).toThrow(/working/);
  t.damaged = [];
  t.gold = 19;
  expect(recoveryQuote(ix, t, "bath", t.roster[0]!.id)).toMatchObject({
    eligible: true,
    blocked: "Short of gold",
  });
  expect(() => buyCare(ix, t, "bath", t.roster[0]!.id)).toThrow();
});

it("accounts for natural healing, overlapping injuries and remaining fatigue", () => {
  const t = guild(),
    h = t.roster[0]!;
  h.injuries = [
    { id: "broken-arm", days: 7 },
    { id: "twisted-ankle", days: 2 },
  ];
  t.buildings.apothecary = 1;
  expect(restDays(ix, h, t)).toBe(4);
  expect(() => buyCare(ix, t, "intensive", h.id)).toThrow(/level 2/);
  t.buildings.temple = 2;
  h.fatigue = 55;
  const q = recoveryQuote(ix, t, "intensive", h.id);
  expect(q.changes[0]).toMatchObject({ from: 4, to: 2 });
  const next = buyCare(ix, t, "intensive", h.id);
  expect(next.roster[0]!.injuries).toEqual([{ id: "broken-arm", days: 2 }]);
  expect(next.gold).toBe(790);
  expect(() => buyCare(ix, next, "prayer", h.id)).toThrow();
  t.damaged.push("apothecary");
  expect(restDays(ix, h, t)).toBe(7);
});

it("first aid restores HP without removing injuries or charging a second time", () => {
  const t = guild(),
    h = t.roster[0]!;
  h.hp = 1;
  h.injuries = [{ id: "broken-arm", days: 5 }];
  const next = buyCare(ix, t, "dress", h.id);
  expect(next.roster[0]!.hp).toBe(maxHp(ix, h));
  expect(next.roster[0]!.injuries).toEqual(h.injuries);
  expect(next.gold).toBe(970);
  expect(() => buyCare(ix, next, "prayer", h.id)).toThrow();
  expect(buyCare(ix, t, "prayer", h.id).roster[0]!.injuries[0]!.days).toBe(3);
});

it("queues missing plate materials once across shops and notices lost workers", () => {
  const t = guild();
  expect(componentPlan(ix, t, "forge-plate")).toMatchObject({ total: 167, cost: 102 });
  const q = queueComponents(ix, t, "forge-plate");
  expect(q.gold).toBe(898);
  expect(q.workshops.blacksmith!.queue).toHaveLength(3);
  expect(q.workshops.sawmill!.queue).toHaveLength(1);
  expect(componentPlan(ix, q, "forge-plate").jobs).toHaveLength(0);
  expect(() => queueComponents(ix, q, "forge-plate")).toThrow();
  expect(stalledWorkshops(ix, q)).toContain("blacksmith");
  const staffed = assignBench(ix, q, q.roster[0]!.id, "blacksmith");
  expect(stalledWorkshops(ix, staffed)).not.toContain("blacksmith");
  staffed.roster[0]!.injuries = [{ id: "broken-arm", days: 4 }];
  expect(stalledWorkshops(ix, staffed)).toContain("blacksmith");
  const cancelled = cancelJob(ix, q, "sawmill", q.workshops.sawmill!.queue[0]!.id);
  expect(componentPlan(ix, cancelled, "forge-plate").cost).toBe(12);
});

it("checks combined materials, labour queues and funds before placing any order", () => {
  let t = guild();
  t.materials["iron-ore"] = 13;
  expect(() => queueComponents(ix, t, "forge-plate")).toThrow(/iron ore/);
  expect(t.gold).toBe(1000);
  t.materials["iron-ore"] = 80;
  t.gold = 100;
  expect(() => queueComponents(ix, t, "forge-plate")).toThrow(/gold/);
  t.gold = 1000;
  for (let i = 0; i < 5; i++) t = queueJob(ix, t, "blacksmith", "iron-bands");
  expect(() => queueComponents(ix, t, "forge-plate")).toThrow(/queue/);
  expect(t.workshops.blacksmith!.queue).toHaveLength(5);
});

it("charges one group price, uses the upgraded Tavern and allows Temple care independently", () => {
  const t = guild(),
    h = t.roster[0]!;
  h.fatigue = 64;
  h.hp = 2;
  t.roster[1]!.fatigue = 18;
  t.buildings.tavern = 2;
  const rested = buyCare(ix, t, "inn");
  expect(rested.roster[0]!.fatigue).toBe(34);
  expect(rested.roster[1]!.fatigue).toBe(0);
  const both = buyCare(ix, rested, "dress", h.id);
  expect(both.gold).toBe(905);
  expect(careOffers(ix, both)).toHaveLength(0);
  both.day++;
  expect(careOffers(ix, both).some((q) => q.kind === "bath")).toBe(true);
});
