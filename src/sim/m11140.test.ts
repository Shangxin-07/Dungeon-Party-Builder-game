import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { autoStart, newTown, launch, addParty, type TownState } from "./town";
import { exportSave, importSave } from "./save";
import { decisions, conversations } from "../ui/tutorial/conversations";
import { eveningDay, deferEvening } from "./town/evenings";
import { grant, leaveDay } from "./town/leave";
import { pickAvailable, toggleParty } from "./town/parties";
import { resolveReflection, tripOutlook } from "./town/convictions";
import { chainQuote, queueChain, cancelJob, workshopDay, assignBench } from "./town/workshops";
import { investigationDates } from "./town/investigations";
import { guildNight } from "./pressure";
import { newDungeon } from "./dungeon";

const ix = indexLibrary(library);
function guild(seed = 4) {
  const t = autoStart(ix, newTown(ix, heroNames, seed));
  t.gold = 1000;
  t.day = 15;
  t.party = t.roster.map((x) => x.id);
  return t;
}
const copy = (t: TownState) => importSave(ix, exportSave(t, new Date(0)));
it("puts deadlines before open-ended tasks and leaves reports out", () => {
  const t = guild();
  const queue = decisions(ix, t, [
    { id: "news", priority: "story", title: "", text: "" },
    { id: "perks-a", priority: "guide", title: "", text: "" },
    {
      id: "later",
      priority: "request",
      title: "",
      text: "",
      leave: { id: "a", kind: "friend", due: 18, later: 0, next: 15 },
    },
    { id: "pay", priority: "urgent", title: "Short of wages", text: "", action: { label: "Settle haul", fold: "back", target: "settle-haul" } },
  ]);
  expect(queue.map((x) => x.m.id)).toEqual(["pay", "later", "perks-a"]);
});
it("persists Later for a day without resetting the original deadline", () => {
  const t = guild();
  t.buildings.library = 1;
  t.records[t.party[0]!]!.trips = 3;
  eveningDay(ix, t, heroNames);
  const active = (s: TownState) => conversations(ix, s).some((m) => m.evening);
  expect(active(t)).toBe(true);
  const u = copy(deferEvening(t, t.day));
  expect(active(u)).toBe(false);
  u.day++;
  expect(active(u)).toBe(true);
  u.day++;
  expect(deferEvening(u, t.day)).toBe(u);
  expect(active(u)).toBe(true);
});
it("separates the opening, recovery and decision dates", () => {
  expect(
    investigationDates({
      floor: 1,
      origin: "A",
      owner: "a",
      name: "A",
      opened: 25,
      found: 33,
      closed: 34,
      history: [],
    }),
  ).toBe("Opened day 25 · Evidence recovered day 33 · Decision made day 34");
});
it("covers a leader on leave without changing the original lineup", () => {
  const t = guild(),
    extra = t.party.pop()!;
  t.leader = t.party[0];
  const saved = addParty(ix, t),
    id = t.leader!;
  const draft = toggleParty(ix, pickAvailable(ix, grant(saved, id, "friend"), 0), extra);
  expect(draft.party).not.toContain(id);
  expect(draft.leader).not.toBe(id);
  expect(draft.party).toContain(extra);
  expect(copy(draft).parties).toEqual(saved.parties);
  expect(launch(ix, draft, heroNames).parties).toEqual(saved.parties);
});
it("walks only the zero-skip trip and keeps future bookings available", () => {
  const t = guild();
  t.buildings["mine-cage"] = 1;
  t.cage = { mode: "operational", trips: 2 };
  const walking = launch(ix, t, heroNames, undefined, true),
    riding = launch(ix, t, heroNames);
  expect(walking.cage?.trips).toBe(2);
  expect(riding.cage?.trips).toBe(3);
  expect(walking.gold - riding.gold).toBe(5);
  expect(walking.outings[0]!.shaftRisk).toBe(0);
  t.orders.targetFloor = 2;
  expect(launch(ix, t, heroNames, undefined, true).cage?.trips).toBe(3);
});
it.each([true, false])("requires fresh evidence after the cooling period (change %s)", (accept) => {
  const t = guild(),
    h = t.roster[0]!;
  h.alignment = "evil";
  const trip = (s: TownState) =>
    tripOutlook(s, s.roster[0]!, {
      goodDeeds: 1,
      evilDeeds: 0,
      memories: { goodDeeds: "Helped the stranger." },
    });
  for (let i = 0; i < 3; i++) trip(t);
  expect(t.records[h.id]!.reflection?.reasons[0]?.why).toContain("Helped the stranger");
  const u = copy(resolveReflection(t, h.id, accept));
  u.day += accept ? 34 : 44;
  trip(u);
  expect(u.records[h.id]!.reflection).toBeUndefined();
  u.day++;
  trip(u);
  expect(u.records[h.id]!.reflection?.reasons).toHaveLength(1);
});
it("varies ordinary requests and intervals without moving the campaign RNG", () => {
  const kinds = new Set(),
    gaps = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    let t = guild(seed);
    const start = t.seed;
    for (const h of t.roster) t.records[h.id]!.trips = 3;
    let last = 0;
    for (t.day = 12; t.day <= 120; t.day++) {
      leaveDay(ix, t, () => {});
      const q = t.personal?.need;
      if (!q) continue;
      if (!last) kinds.add(q.kind);
      else gaps.add(t.day - last);
      last = t.day;
      t = grant(t, q.id, q.kind);
    }
    expect(t.seed).toBe(start);
  }
  expect(kinds.size).toBe(3);
  expect(gaps.size).toBeGreaterThan(6);
});
function workshop() {
  const t = guild();
  Object.assign(t.buildings, { blacksmith: 2, sawmill: 1 });
  t.materials = { "iron-ore": 14, "spider-silk": 4, "beast-fang": 10, timber: 2 };
  return t;
}
it("reserves paid materials once, waits for the second shop and finishes automatically", () => {
  const t = workshop();
  let u = copy(queueChain(ix, t, "forge-plate"));
  expect(u.gold).toBe(833);
  expect(() => queueChain(ix, u, "forge-plate")).toThrow();
  u = assignBench(ix, u, t.party[0]!, "blacksmith");
  for (let i = 0; i < 20; i++) workshopDay(ix, u, new Set());
  expect(u.workshops.blacksmith!.queue).toHaveLength(1);
  expect(u.materials["fang-steel"] ?? 0).toBe(0);
  u = assignBench(ix, copy(u), t.party[1]!, "sawmill");
  for (let i = 0; i < 20; i++) workshopDay(ix, u, new Set());
  expect(u.stash.filter((x) => x === "plate")).toHaveLength(1);
  expect(u.gold).toBe(833);
});
it("refunds only unfinished jobs and releases finished parts", () => {
  const t = workshop(),
    u = queueChain(ix, t, "forge-plate");
  const target = u.workshops.blacksmith!.queue.at(-1)!;
  const cancelled = cancelJob(ix, u, "blacksmith", target.id);
  expect(cancelled.gold).toBe(t.gold);
  for (const [k, n] of Object.entries(t.materials)) expect(cancelled.materials[k]).toBe(n);
  const v = assignBench(ix, u, t.party[1]!, "sawmill");
  for (let i = 0; i < 5; i++) workshopDay(ix, v, new Set());
  const back = cancelJob(ix, copy(v), "blacksmith", v.workshops.blacksmith!.queue[0]!.id);
  expect(back.materials["silk-cord"]).toBe(1);
  expect(back.gold).toBe(988);
  expect(() => cancelJob(ix, back, "blacksmith", target.id)).toThrow();
  t.gold = 166;
  expect(chainQuote(ix, t, "forge-plate").blocked).toMatch(/gold/);
});
it("varies muster intervals and keeps forecasts deterministic", () => {
  let d = newDungeon(ix);
  const gaps = new Set<number>();
  let last = 0;
  for (let n = 0; n < 150; n++) {
    const next = guildNight(ix, d, true);
    expect(guildNight(ix, d, true).dungeon.pressure).toEqual(next.dungeon.pressure);
    if (next.attack) {
      if (last) gaps.add(n - last);
      last = n;
    }
    d = next.dungeon;
  }
  expect(gaps.size).toBeGreaterThan(2);
});
