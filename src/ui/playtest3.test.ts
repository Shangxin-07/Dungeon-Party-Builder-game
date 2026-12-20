// Fixes from the third day-60 playtest (2026-12-20): a crew on file that's
// short a hero, Kit out using the best gear in store, gear left below after
// a rescue, and idle settlers with nowhere to go.
import { describe, expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "../sim/library";
import {
  autoStart,
  gearScore,
  kitParty,
  newTown,
  shopUpgrade,
  buyAndEquip,
  type TownState,
} from "../sim/town";
import { addParty, fileGap } from "../sim/town/parties";
import { folkOpenings } from "../sim/town/folk";
import { newBody } from "../sim/town/bodies";
import { needsYou } from "./town/needs";

const ix = indexLibrary(library);
const guild = () => autoStart(ix, newTown(ix, heroNames, 5));
const of = (t: TownState, cls: string) => {
  const h = t.roster.find((x) => x.classId === cls);
  if (h) return h;
  // No such class in the starter guild: retrain someone who isn't needed here.
  const spare = t.roster.find((x) => x.classId !== "cleric" && x.classId !== "fighter")!;
  spare.classId = cls;
  spare.classes = { [cls]: 1 };
  return spare;
};

describe("a crew on file that's short a hero", () => {
  it("names who won't go and says when the healer is gone", () => {
    let t = guild();
    const cleric = of(t, "cleric");
    const fighter = of(t, "fighter");
    t.party = [cleric.id, fighter.id];
    t = addParty(ix, t);
    expect(fileGap(ix, t, 0)).toBeUndefined();
    t.roster = t.roster.filter((h) => h.id !== cleric.id);
    t.bodies = [newBody(t, { ...cleric, condition: "dead" }, t.day, 0)];
    expect(fileGap(ix, t, 0)).toBe(
      `${cleric.name} (fallen, body at the Temple) won't go: Party A is 1 of 2, with no healer.`,
    );
  });
});

describe("Kit out uses the best gear in store", () => {
  it("swaps leather for chainmail up front, never onto the back row", () => {
    const t = guild();
    const cleric = of(t, "cleric");
    const mage = of(t, "mage");
    cleric.row = "front";
    cleric.equipment.armor = "leather-armor";
    mage.row = "back";
    mage.equipment.armor = "work-leathers";
    t.stash = ["chainmail", "leather-armor"];
    t.party = [cleric.id, mage.id];
    const after = kitParty(ix, t, false);
    expect(after.roster.find((h) => h.id === cleric.id)!.equipment.armor).toBe("chainmail");
    // The mage takes the spare leather armour, not the heavy chainmail.
    expect(after.roster.find((h) => h.id === mage.id)!.equipment.armor).toBe("leather-armor");
    expect(after.stash).toContain("leather-armor");
    expect(gearScore(ix, mage, "chainmail", "armor")).toBeUndefined();
  });

  it("keeps a weapon to its kind: a staff for a staff", () => {
    const t = guild();
    const mage = of(t, "mage");
    mage.equipment.weapon = "staff";
    t.stash = ["iron-sword", "iron-staff"];
    t.party = [mage.id];
    const after = kitParty(ix, t, false);
    expect(after.roster.find((h) => h.id === mage.id)!.equipment.weapon).toBe("iron-staff");
    expect(after.stash).toContain("iron-sword");
  });

  it("offers the Market's better armour and puts it on in one go", () => {
    const t = guild();
    const fighter = of(t, "fighter");
    fighter.row = "front";
    fighter.equipment.armor = "leather-armor";
    t.gold = 500;
    t.stash = [];
    const item = shopUpgrade(ix, t, fighter.id);
    expect(item).toBe("chainmail");
    const after = buyAndEquip(ix, t, fighter.id, item!);
    expect(after.roster.find((h) => h.id === fighter.id)!.equipment.armor).toBe("chainmail");
    expect(after.stash).toContain("leather-armor");
  });
});

describe("Needs you after a search", () => {
  const site = (t: TownState, extra: object) =>
    ({
      id: "s1",
      floor: 2,
      room: 3,
      day: t.day,
      trapped: [],
      bodies: [],
      items: [],
      ...extra,
    }) as unknown as TownState["sites"][number];

  it("calls gear left below gear, not a lost party", () => {
    const t = guild();
    t.sites = [site(t, { items: [{ item: "sword", value: 10, estimate: 10 }] })];
    const keys = needsYou(ix, t).map((n) => n.key);
    expect(keys).toContain("gear-below");
    expect(keys).not.toContain("lost");
  });
});

describe("idle settlers", () => {
  it("only nag when there's a post slot or bench free for them", () => {
    const t = guild();
    t.folk = { ...t.folk, count: 1, jobs: {} };
    const open = folkOpenings(ix, t);
    const idle = needsYou(ix, t).some((n) => n.key === "idle");
    expect(idle).toBe(open > 0);
  });
});
