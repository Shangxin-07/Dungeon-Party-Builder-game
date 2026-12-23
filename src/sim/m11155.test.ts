import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { autoStart, newTown, type TownState } from "./town";
import { exportSave, importSave } from "./save";
import { defer, grant, leaveDay, pendingLeave, needWords, type Need } from "./town/leave";
import { openVisit, visits } from "./town/visitHistory";
import { connect, pageant, type Visit } from "./town/people";
import { departureRisks } from "./town/career";
import { words } from "./town/stories";
import { conversations } from "../ui/tutorial/conversations";

const ix = indexLibrary(library);
const copy = (t: TownState) => importSave(ix, exportSave(t, new Date(0)));
function tick(t: TownState, day: number) {
  t.day = day;
  leaveDay(ix, t, () => {
    throw Error("unexpected exit");
  });
}
function setup() {
  const t = autoStart(ix, newTown(ix, heroNames, 4));
  t.personal = {
    away: [],
    requests: {},
    next: 99999,
    serial: 5,
    events: [],
    visits: {},
    bereaved: {},
    care: 0,
  };
  return t;
}
function bells(t: TownState) {
  const id = t.roster[0]!.id;
  t.personal!.requests![id] = [
    {
      kind: "exam",
      scene: 5,
      storyId: "bells",
      day: 20,
      returned: 24,
      letter: "Wedding next month",
      outcome: "granted",
    },
  ];
  return id;
}
it("preserves both applicants, warnings and independent outcomes across reloads", () => {
  let t = setup();
  const id = bells(t),
    b = t.roster[1]!.id;
  tick(t, 51);
  expect(pendingLeave(t)).toHaveLength(0);
  const q: Need = { kind: "friend", id: b, storyId: "cart", scene: 3, due: 55, next: 51, later: 0 };
  t.personal!.need = q;
  openVisit(t, t.personal!, q);
  tick(t, 52);
  t.party = [id, b];
  expect(pendingLeave(t)).toHaveLength(2);
  expect(conversations(ix, t).filter((x) => x.leave)).toHaveLength(2);
  expect(departureRisks(ix, t).filter((x) => x.includes("needs leave"))).toHaveLength(2);
  t = copy(defer(t, id));
  expect(t.personal!.need!.later).toBe(0);
  expect(t.personal!.following!.later).toBe(1);
  t = copy(grant(t, id, "pastime"));
  expect(t.personal!.need!.id).toBe(b);
  tick(t, 53);
  tick(t, 56);
  tick(t, 59);
  const v = visits(t, id).at(-1)!;
  expect(v.follow).toEqual({ day: 20, decision: "granted", event: "bells" });
  expect(v.letter).toContain("cake");
  expect(visits(t, b)[0]!.outcome).toBe("missed");
  tick(t, 80);
  expect(pendingLeave(t)).toHaveLength(0);
});
it("never invents a wedding appointment without a letter or long after the date", () => {
  const t = setup(),
    id = bells(t);
  const v = t.personal!.requests![id]![0]!;
  delete v.letter;
  tick(t, 53);
  expect(pendingLeave(t)).toHaveLength(0);
  v.letter = "next month";
  tick(t, 100);
  expect(pendingLeave(t)).toHaveLength(0);
});
it.each(["granted", "missed"] as const)(
  "follows a %s encore through childhood and graduation",
  (outcome) => {
    let t = setup();
    t.day = 20;
    const id = t.roster[0]!.id;
    const v: Visit = { kind: "pastime", scene: pageant, day: 20, outcome: "granted", returned: 21 };
    connect(t, id, v);
    t.personal!.requests![id] = [v];
    tick(t, 62);
    expect(t.personal!.following?.encore).toBe("attended");
    if (outcome === "granted") t = grant(t, id, "pastime");
    tick(t, 67);
    tick(t, 121);
    expect(pendingLeave(t)).toHaveLength(0);
    tick(t, 122);
    t = copy(t);
    const child = t.people![v.personId!]!;
    const wrist = t.personal!.following!;
    expect(wrist.personId).toBe(child.id);
    expect(wrist.follow?.decision).toBe(outcome);
    expect(needWords(t.roster[0]!, wrist, t)).toContain(
      outcome === "missed" ? "I missed the play" : "speaking part",
    );
    t = grant(t, id, "pastime");
    tick(t, 123);
    tick(t, 129);
    expect(visits(t, id).at(-1)!.letter).toContain(child.name);
    const born = child.life!.born;
    tick(t, born + 15 * 365 - 1);
    expect(pendingLeave(t)).toHaveLength(0);
    tick(t, born + 15 * 365);
    expect(t.personal!.following!.follow?.event).toBe("heart");
    tick(t, t.day + 5);
    tick(t, born + 18 * 365 - 1);
    expect(pendingLeave(t)).toHaveLength(0);
    tick(t, born + 18 * 365);
    expect(t.personal!.following).toMatchObject({
      personId: child.id,
      follow: { event: "graduation", previous: "heart", decision: "missed" },
    });
  },
);
it.each(["wedding", "bakery"] as const)("keeps the original friend for %s", (storyId) => {
  const t = setup(),
    id = t.roster[0]!.id;
  t.day = 20;
  const v: Visit = {
    kind: "friend",
    scene: storyId === "wedding" ? 2 : 1,
    storyId,
    day: 20,
    outcome: "granted",
    returned: 22,
    offered: true,
  };
  connect(t, id, v);
  t.personal!.requests![id] = [v];
  const day = storyId === "wedding" ? 385 : 67;
  tick(t, day - 1);
  expect(pendingLeave(t)).toHaveLength(0);
  tick(t, day);
  expect(t.personal!.following).toMatchObject({
    personId: v.personId,
    follow: { day: 20, decision: "offered" },
  });
  t.roster.shift();
  tick(t, day + 1);
  expect(visits(t, id).at(-1)!.outcome).toBe("cancelled");
});
it("distinguishes recovering a sample from allocating a crop only on the right branch", () => {
  const h = setup().roster[0]!;
  h.backstory = "farmhand";
  h.legacy = { stage: 3, sets: {}, branch: 2 };
  const q = { key: "farm", who: h.id, name: h.name, stage: "offer" } as const;
  expect(words(h, q)).toContain("Second Harvest");
  expect(words(h, { ...q, stage: "found" })).toContain("one plot");
  h.legacy.branch = 3;
  expect(words(h, q)).not.toContain("Second Harvest");
});
