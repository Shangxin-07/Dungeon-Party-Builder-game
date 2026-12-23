import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { exportSave, importSave } from "./save";
import { autoStart, hire, newTown, type TownState } from "./town";
import { details, populateHomes, residents } from "./town/civilians";
import { markKin } from "./town/origins";
import { callFriend, recallGuest } from "./town/settlement";
import { eveningDay } from "./town/evenings";
import { connect, pageant, type Visit } from "./town/people";

const ix = indexLibrary(library);
const reload = (t: TownState) => importSave(ix, exportSave(t, new Date(0)));
const start = (seed = 1) => autoStart(ix, newTown(ix, heroNames, seed));

it("gives a migrated child the parent's home without changing the invitation", () => {
  const raw = readFileSync(new URL("./fixtures/saves/v35.json", import.meta.url), "utf8");
  const t = importSave(ix, raw);
  const q = t.personal!.need!;
  expect(q).toEqual(JSON.parse(raw).town.personal.need);
  const child = t.people![q.personId!]!;
  expect(child.name).toBe("Nell");
  expect(child.life!.home).toBe(t.people![child.parent!]!.life!.home);
  expect(details(t, child.life!).work).toBe("schoolchild");
  expect(reload(t).homes).toEqual(t.homes);
  expect(importSave(ix, raw).people).toEqual(t.people);
});
it("keeps both kinds of pageant child with their family across a birthday", () => {
  const roles = new Set<string>();
  for (let seed = 1; seed < 15; seed++) {
    const t = start(seed);
    const id = t.roster[0]!.id;
    const q: Visit = { kind: "pastime", scene: pageant, day: t.day };
    connect(t, id, q);
    const p = t.people![q.personId!]!;
    roles.add(p.role);
    const life = p.life!;
    const family = t.families!.find((f) => f.members.includes(id))!;
    expect(life.home).toBe(
      p.parent === id ? "family/" + family.members[0] : t.people![p.parent!]!.life!.home,
    );
    const age = details(t, life).age;
    t.day += 365;
    expect(details(reload(t), life).age).toBe(age + 1);
    expect(details(t, life, life.born + 13 * 365).work).toBe("apprentice " + life.trade);
    expect(details(t, life, life.born + 18 * 365).work).toBe(life.trade);
  }
  expect(roles.size).toBe(2);
});
it("keeps household members searchable when the sponsor leaves and separates losses", () => {
  const t = start();
  const f = t.families![0]!,
    id = f.members[0]!;
  const role = Object.keys(f.kin)[0]!,
    relative = f.kin[role]!.personId!;
  const before = structuredClone(t.homes);
  markKin(t, id, role, "deceased");
  t.roster = t.roster.filter((h) => h.id !== id);
  populateHomes(t);
  const rows = residents(t);
  expect(rows.filter((p) => p.id === relative)).toHaveLength(1);
  expect(rows.find((p) => p.id === relative)).toMatchObject({ status: "deceased", day: t.day });
  expect(t.homes).toEqual(before);
  const addresses = Object.values(t.homes!).map((h) => h.address);
  expect(new Set(addresses).size).toBe(addresses.length);
});
it("preserves the guest's independent address across departure, recall and signing", () => {
  let t = start();
  t.gold = 500;
  t.camp = false;
  t.buildings["guild-hall"] = 1;
  const h = t.roster[0]!;
  t.records[h.id]!.trips = 25;
  t = reload(callFriend(ix, t, h.id, heroNames));
  const v = t.evenings!.visitor!,
    life = v.hero.civilian!;
  expect(details(t, life).home?.local).toBe(false);
  t.day = v.until + 1;
  eveningDay(ix, t, []);
  expect(t.evenings!.contacts![0]!.hero.civilian).toEqual(life);
  t = reload(recallGuest(ix, t, v.hero.id));
  expect(t.evenings!.visitor!.hero.civilian).toEqual(life);
  t = hire(ix, t, v.hero.id);
  expect(t.roster.find((x) => x.id === v.hero.id)?.civilian).toEqual(life);
  expect(t.evenings!.visitor).toBeUndefined();
});
