import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { exportSave, importSave } from "./save";
import { autoStart, newTown, rest, type TownState } from "./town";
import {
  afterSafety,
  assess,
  freePlaces,
  households,
  protect,
  resolveSafety,
  warning,
} from "./town/safety";
import { departureRisks } from "./town/career";
import { Safety } from "../ui/town/Safety";
import { LeaveChoice } from "../ui/town/TimeOff";
const ix = indexLibrary(library);
function siege() {
  const t = autoStart(ix, newTown(ix, heroNames, 4));
  t.gold = 300;
  t.day = 42;
  t.dungeon.days = 41;
  t.dungeon.floors[1]!.population = 35;
  t.dungeon.pressure = {
    charge: 9,
    waves: 2,
    pending: { floor: 2, allies: 3, siege: true, due: 41 },
  };
  t.buildings.watchtower = 1;
  return t;
}
const reload = (t: TownState) => importSave(ix, exportSave(t, new Date(0)));
const panel = (town: TownState) =>
  renderToStaticMarkup(createElement(Safety, { town, act: () => {} }));
it("distinguishes a near miss, one home and a second street without displacing a protected home", () => {
  const t = siege();
  const [one, two] = households(t);
  expect(assess(t, 1).reached).toEqual([]);
  expect(assess(t, 5).reached).toEqual([]);
  expect(assess(t, 6).reached).toEqual([one]);
  expect(assess(t, 12).reached).toEqual([one, two]);
  const safe = protect(t, one!.home, "shelter");
  expect(assess(safe, 8)).toMatchObject({ exposed: 0, protectedCount: 3 });
  expect(assess(safe, 12)).toMatchObject({ exposed: 4, protectedCount: 3 });
});
it("keeps the hall within capacity and refunds a cancelled wagon exactly once", () => {
  const t = siege(),
    [a, b] = households(t);
  const u = protect(t, a!.home, "shelter");
  expect(freePlaces(u)).toBe(1);
  expect(protect(u, b!.home, "shelter")).toBe(u);
  expect(protect({ ...u, gold: 59 }, b!.home, "wagon").gold).toBe(59);
  const v = reload(protect(u, b!.home, "wagon"));
  expect(v.gold).toBe(240);
  expect(protect(v, b!.home, "wagon")).toBe(v);
  const w = protect(v, b!.home, "cancel");
  expect(w.gold).toBe(300);
  expect(protect(w, b!.home, "cancel")).toBe(w);
  expect(t.safety).toBeUndefined();
});
it("records the actual night after reload, expires orders and freezes names", () => {
  const t = siege(),
    [a, b] = households(t);
  const booked = protect(protect(t, a!.home, "shelter"), b!.home, "wagon");
  expect(warning(ix, booked).gap).toBe(24);
  const u = rest(ix, reload(booked), heroNames);
  expect(u.safety).toBeUndefined();
  const report = u.pit.at(-1)!.safety!;
  expect(report).toMatchObject({ day: 42, protectedCount: 7, exposed: 0, gap: 24 });
  const p = report.reached[0]!.people[0]!;
  u.people![p.id]!.name = "Renamed";
  expect(p.name).not.toBe("Renamed");
  expect(assess(u, 24).protectedCount).toBe(0);
  expect(reload(u).pit.at(-1)!.safety).toEqual(report);
});
it("excludes missing and departed people and labels the last address on a leave card", () => {
  const t = siege(),
    f = t.families!.find((f) => f.kin.father?.state === "missing")!;
  const personId = f.kin.father!.personId!;
  const h = t.roster.find((h) => h.id === f.members[0])!;
  const html = renderToStaticMarkup(
    createElement(LeaveChoice, {
      town: t,
      h,
      act: () => {},
      q: { id: h.id, personId, kind: "pastime", next: 42, later: 0, due: 46 },
    }),
  );
  expect(html).toContain("Last known");
  expect(html).not.toContain("In town");
  for (const k of Object.values(f.kin)) k.state = "deceased";
  expect(
    households(t)
      .flatMap((g) => g.people)
      .some((x) => x.connections.includes(h.id)),
  ).toBe(false);
});
it("counts a visitor once until departure, refunds an unused seat and never changes the address", () => {
  const t = siege(),
    h = t.roster[0]!;
  const guest = { ...h, id: "guest", name: "Linn" };
  t.evenings = {
    last: 1,
    recent: [],
    speakers: [],
    log: [],
    visitor: { hero: guest, until: 42, from: h.id, name: h.name, relation: "cousin" },
  };
  const group = households(t)[0]!;
  expect(group.people.map((p) => p.id)).toEqual(["guest"]);
  const u = protect(t, group.home, "wagon");
  delete u.evenings!.visitor;
  expect(resolveSafety(u, 30).reached.some((g) => g.home === group.home)).toBe(false);
  expect(u.gold).toBe(t.gold);
});
it("warns without a lookout about ordinary overflow without leaking numbers", () => {
  const t = siege();
  delete t.dungeon.pressure;
  delete t.buildings.watchtower;
  t.dungeon.floors[0]!.population = 100;
  expect(warning(ix, t).blind).toBe(true);
  expect(panel(t)).toContain("Trouble at the pit");
  expect(panel(t)).not.toContain("At most");
  t.buildings.watchtower = 1;
  t.party = [t.roster[0]!.id];
  expect(panel(t)).toContain("At most");
  expect(departureRisks(ix, t).join(" ")).toContain("Exposed after departure");
});
it("gives a single relief bonus and excludes heroes on leave", () => {
  const t = siege(),
    g = households(t)[0]!;
  const h = t.roster.find((h) => g.people[0]!.connections.includes(h.id))!;
  h.morale = 50;
  const report = assess(protect(t, g.home, "shelter"), 6);
  afterSafety(ix, t, report, new Set([h.id]));
  expect(h.morale).toBe(50);
  afterSafety(ix, t, report);
  expect(h.morale).toBe(52);
});
