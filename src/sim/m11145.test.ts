import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { createRng } from "./rng";
import { autoStart, newTown, type TownState } from "./town";
import { exportSave, importSave } from "./save";
import { connect, pageant, type Visit } from "./town/people";
import { pickName } from "./town/start";
import { household, syncFamilies } from "./town/origins";
import { mournFriend, welcomeBack } from "./town/care";
import { leaveDay, grant, defer, needWords } from "./town/leave";
import { credit, spend } from "./town/settlement";
import { line } from "./town/episodes";
const ix = indexLibrary(library);
function guild(seed = 4) {
  const t = autoStart(ix, newTown(ix, heroNames, seed));
  t.day = 30;
  return t;
}
const load = (t: TownState) => importSave(ix, exportSave(t, new Date(0)));
function tick(t: TownState, day: number) {
  t.day = day;
  leaveDay(ix, t, () => {
    throw Error("unexpected exit");
  });
}
function firstShow(seed = 4) {
  const t = guild(seed),
    id = t.roster[0]!.id;
  tick(t, 30);
  const entry: Visit = { day: 30, kind: "pastime", scene: pageant };
  connect(t, id, entry);
  t.personal!.requests = { [id]: [entry] };
  t.personal!.need = { ...entry, id, next: 30, due: 34, later: 0 };
  return t;
}
it.each(["granted", "missed"])(
  "revisits the same pageant child after a %s request",
  (answer) => {
    let t = firstShow();
    const id = t.roster[0]!.id,
      first = t.personal!.need!;
    t = load(defer(t, id));
    expect(t.personal!.need!.person).toEqual(first.person);
    if (answer === "granted") {
      t = load(grant(t, id, "pastime"));
      tick(t, 31);
      expect(t.personal!.requests![id]![0]!.letter).toBeUndefined();
      tick(t, 37);
      expect(t.personal!.requests![id]![0]!.letter).toContain(
        first.person!.name,
      );
    } else tick(t, 35);
    t = load(t);
    t.personal!.serial = 4;
    t.personal!.next = 60;
    t.records[id]!.trips = 4;
    tick(t, 60);
    const next = t.personal!.need!;
    expect(next.person?.id).toBe(first.person!.id);
    expect(needWords(t.roster[0]!, next)).toContain(
      answer === "granted" ? "same seat" : "I missed",
    );
    t = load(grant(t, id, "pastime"));
    tick(t, 61);
    tick(t, 67);
    const record = t.personal!.requests![id]!;
    expect(record[0]!.outcome).toBe(answer);
    expect(record[0]!.deferred).toBe(1);
    expect(record[1]!.report).toContain("rustled");
    expect(record[1]!.letter).toContain("programme");
  },
);
it("records both kinds of pageant parent links", () => {
  const roles = new Set<string>();
  for (let i = 1; i <= 15; i++) {
    const t = firstShow(i),
      q = t.personal!.need!,
      person = q.person!;
    roles.add(person.role);
    if (person.role === "daughter") expect(person.parent).toBe(q.id);
    else
      expect(household(t, q.id)!.people![person.parent!]!.name).toBe(
        q.parentName,
      );
  }
  expect(roles.size).toBe(2);
});
it.each([
  ["temple-orphan", "temple guardian"],
  ["goblin-raised", "foster parent"],
])("keeps a named %s guardian through a farewell", (origin, role) => {
  const t = guild(),
    h = t.roster[0]!;
  h.backstory = origin!;
  delete t.families;
  t.records[h.id]!.trips = 3;
  tick(t, 30);
  const need = t.personal!.need!,
    person = need.person!;
  expect(person.role).toBe(role);
  expect(needWords(h, need)).toContain(person.name);
  const u = load(grant(t, h.id, "family"));
  tick(u, 33);
  const f = household(u, h.id)!;
  expect(Object.keys(f.kin)).toEqual([role]);
  expect(f.kin[role!]!.state).toBe("farewell");
  expect(f.kin[role!]!.person).toEqual(person);
  expect(pickName(u, [person.name], createRng(5))).not.toBe(person.name);
});
it("preserves sibling identity and a missing father when a sibling leaves", () => {
  const t = guild(),
    [a, b] = t.roster;
  a!.backstory = b!.backstory = "miners-child";
  a!.surname = b!.surname = "Hill";
  delete t.families;
  syncFamilies(ix, t);
  const f = household(t, a!.id)!;
  expect(household(t, b!.id)).toBe(f);
  expect(f.kin.father!.state).toBe("missing");
  const id = f.kin.father!.person!.id;
  t.roster = t.roster.filter((h) => h.id !== a!.id);
  const u = load(t);
  syncFamilies(ix, u);
  expect(household(u, b!.id)!.kin.father!.person!.id).toBe(id);
  expect(household(u, b!.id)!.names![a!.id]).toBe(a!.name);
});
it("gives an old pending pageant a stable friend and child without rewriting unknown friends", () => {
  const t = firstShow();
  const id = t.personal!.need!.id;
  t.version = 33;
  for (const f of t.families!) {
    delete f.people;
    delete f.names;
    for (const k of Object.values(f.kin)) delete k.person;
  }
  delete t.personal!.need!.person;
  delete t.personal!.need!.parentName;
  t.personal!.requests![id] = [
    { day: 10, kind: "friend", scene: 1, outcome: "granted" },
    { day: 30, kind: "pastime", scene: pageant },
  ];
  const u = load(t),
    v = load(u),
    q = v.personal!.need!;
  expect(q.person!.role).toBe("friend’s child");
  expect(q.person!.id).toBe(u.personal!.requests![id]![1]!.person!.id);
  expect(v.personal!.requests![id]![0]!.person).toBeUndefined();
  expect(line(q, 0)).toContain(q.parentName!);
});
it("remembers gifts per pair after a reload and stops charging once all seven were given", () => {
  let t = guild();
  const [a, b] = t.roster;
  t.companions.bonds[a!.id] = [
    {
      id: b!.id,
      name: b!.name,
      returns: 3,
      rescues: 0,
      last: 30,
      floor: 1,
      relationship: "friends",
    },
  ];
  credit(t, a!, 500);
  for (let i = 0; i < 12; i++) {
    spend(ix, t, t.roster[0]!);
    if (i === 4) t = load(t);
  }
  const gifts = t.companions.bonds[a!.id]![0]!.gifts!;
  expect(gifts).toHaveLength(7);
  expect(new Set(gifts).size).toBe(7);
  const before = t.settlement!.wallets[a!.id];
  spend(ix, t, t.roster[0]!);
  expect(t.settlement!.wallets[a!.id]).toBe(before);
});
it("gives three friends distinct memories when their companion dies and returns", () => {
  const t = guild(),
    [a, ...rest] = t.roster;
  for (const h of rest)
    t.companions.bonds[h.id] = [
      {
        id: a!.id,
        name: a!.name,
        returns: 4,
        rescues: 0,
        last: 30,
        floor: 1,
        relationship: "friends",
      },
    ];
  mournFriend(t, a!.id, a!.name);
  expect(new Set(rest.map((h) => h.memories!.recent[0]!.words)).size).toBe(
    rest.length,
  );
  const u = load(t);
  welcomeBack(u, u.roster[0]!);
  expect(
    new Set(u.roster.slice(1).map((h) => h.memories!.recent[0]!.words)).size,
  ).toBe(rest.length);
});

it("keeps named friends distinct from relatives and carries a friend across visits", () => {
  const t = guild(),
    id = t.roster[0]!.id;
  const first: Visit = { kind: "friend", scene: 0, day: 30 },
    next: Visit = { kind: "friend", scene: 3, day: 99 };
  connect(t, id, first);
  const u = load(t);
  connect(u, id, next);
  expect(next.person?.id).toBe(first.person!.id);
  expect(line(next, 0)).toContain(first.person!.name);
  expect(
    Object.values(household(u, id)!.kin).some(
      (k) => k.person?.id === next.person!.id,
    ),
  ).toBe(false);
});

it("keeps appointment history beyond twelve visits and retains a pending request while another hero takes a day", () => {
  const t = guild(),
    [a, b] = t.roster;
  tick(t, 30);
  t.personal!.requests = {
    [a!.id]: Array.from({ length: 12 }, (_, day) => ({
      kind: "friend",
      scene: day % 3,
      day,
      outcome: "granted",
    })),
  };
  t.personal!.serial = 4;
  t.records[a!.id]!.trips = 4;
  tick(t, 70);
  const u = load(grant(t, b!.id, "pastime"));
  expect(u.personal!.need!.id).toBe(a!.id);
  expect(u.personal!.requests![a!.id]).toHaveLength(13);
  expect(u.personal!.requests![a!.id]![0]!.day).toBe(0);
});
