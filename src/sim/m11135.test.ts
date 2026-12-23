import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { library, heroNames } from "../content";
import { indexLibrary } from "./library";
import { autoStart, newTown, launchAndWait, addParty, type TownState } from "./town";
import { alignmentFacts, partyAlignment } from "./alignment";
import { exportSave, importSave } from "./save";
import { canReflect, consequences, resolveReflection, tripOutlook } from "./town/convictions";
import { choiceEffect, respond, recollection } from "./town/investigations";
import { episodes, origins, line, qualifications } from "./town/episodes";
import { grant, leaveDay, needWords } from "./town/leave";
import { Reflection, OutlookPreview } from "../ui/town/Outlook";

const ix = indexLibrary(library);
function guild(seed = 4) {
  const t = autoStart(ix, newTown(ix, heroNames, seed));
  t.gold = 1000;
  t.party = t.roster.map((h) => h.id);
  return t;
}
const copy = (t: TownState) => importSave(ix, exportSave(t, new Date(0)));
const tick = (t: TownState) =>
  leaveDay(ix, t, () => {
    throw Error("Unexpected departure");
  });

it("only eases divided crews without a Good/Evil split", () => {
  const t = guild(),
    p = t.roster;
  p.forEach((h, i) => (h.alignment = i < 2 ? "good" : "neutral"));
  const cost = () => alignmentFacts(ix, partyAlignment(ix, p), p[0]!, 3);
  expect(cost().partyDivided).toBe(2);
  expect(renderToStaticMarkup(createElement(OutlookPreview, { party: p }))).toContain("crew -2");
  p[2]!.alignment = "evil";
  expect(cost()).toEqual({ partyDivided: 3, alignmentClash: 0, goodEvilFriction: 3 });
  p[3]!.alignment = "good";
  expect(cost().alignmentClash).toBe(3);
});

it.each(["good", "neutral", "evil"])(
  "follows a %s majority through three actual expeditions",
  (alignment) => {
    const testIx = indexLibrary({
      ...library,
      rooms: library.rooms.filter((r) => r.behaviour === "event" || r.behaviour === "rest"),
      events: library.events.filter((e) => e.id === "wounded-stranger"),
    });
    let t = guild();
    const id = t.roster[0]!.id;
    for (const h of t.roster)
      h.alignment = h.id === id ? (alignment === "neutral" ? "good" : "neutral") : alignment;
    for (let i = 1; i <= 3; i++) {
      t = launchAndWait(testIx, t, heroNames);
      t = copy(t);
      expect(t.records[id]!.trips).toBe(i);
      expect(t.records[id]!.reflection?.reasons.length ?? 0).toBe(alignment === "neutral" ? 0 : i);
      expect(t.roster.find((h) => h.id === id)?.alignment).toBe(
        alignment === "neutral" ? "good" : "neutral",
      );
    }
    if (alignment !== "neutral") expect(t.records[id]!.reflection?.toward).toBe(alignment);
  },
);

it("keeps a choice voluntary, one step at a time, and warns about lost trade", () => {
  const t = addParty(ix, guild()),
    h = t.roster[0]!;
  for (const x of t.roster) x.alignment = x === h ? "evil" : "neutral";
  const deed = (goodDeeds: number, evilDeeds: number) => tripOutlook(t, h, { goodDeeds, evilDeeds });
  deed(3, 0);
  deed(1, 1);
  deed(0, 2);
  expect(t.records[h.id]!.reflection).toBeUndefined();
  for (let i = 0; i < 3; i++) deed(5, 0);
  expect(canReflect(t, h)).toBe(true);
  expect(consequences(ix, t, h, "neutral").join(" ")).toMatch(/Black Market.*Command/);
  expect(renderToStaticMarkup(createElement(Reflection, { town: t, h, act: () => {} }))).toContain(
    "Stay Evil",
  );
  const onLeave = grant(t, h.id, "friend");
  expect(resolveReflection(onLeave, h.id, true)).toBe(onLeave);
  const stay = resolveReflection(t, h.id, false);
  expect(stay.roster[0]!.alignment).toBe("evil");
  const change = copy(resolveReflection(t, h.id, true));
  expect(change.roster[0]!.alignment).toBe("neutral");
  expect(change.records[h.id]!.reflection).toBeUndefined();
  expect(resolveReflection(change, h.id, true)).toBe(change);
  expect(h.alignment).toBe("evil");
});

it.each(["share", "study", "sell"] as const)(
  "records %s once and remembers the original preference",
  (action) => {
    let t = guild();
    const h = t.roster[0]!;
    h.alignment = action === "study" ? "evil" : "neutral";
    t.investigations = [];
    for (let floor = 1; floor <= 3; floor++) {
      const q = {
        owner: h.id,
        origin: h.name,
        name: h.name,
        floor,
        opened: t.day,
        found: t.day,
        history: [],
      };
      t.investigations!.push(q);
      expect(choiceEffect(t, h, action)).toContain(floor===1?"1/3":"no further change");
      t = respond(t, floor, h.id, action);
      expect(respond(t, floor, h.id, action)).toBe(t);
    }
    expect(t.records[h.id]!.reflection?.reasons).toHaveLength(1);
    expect(resolveReflection(t,h.id,true)).toBe(t);
    for(let n=0;n<2;n++)tripOutlook(t,h,action==="sell"?{evilDeeds:1,goodDeeds:0}:{evilDeeds:0,goodDeeds:1});
    t = resolveReflection(copy(t), h.id, true);
    expect(t.roster[0]!.alignment).toBe({ share: "good", study: "neutral", sell: "evil" }[action]);
    expect(recollection(t, t.roster[0]!, t.investigations![2]!)).toContain("disagreed");
  },
);

it.each(origins)("ties the personal day and letter to %s across saves", (origin) => {
  let t = guild();
  const h = t.roster[0]!;
  h.backstory = origin;
  delete t.families;
  tick(t);
  t.personal!.serial = 4;
  t.records[h.id]!.trips = 4;
  tick(t);
  const q = t.personal!.need!;
  expect(q.scene).toBe(origins.indexOf(origin));
  expect(needWords(h, q)).toContain("Away 1 day.");
  t = copy(grant(t, h.id, "pastime"));
  t.day++;
  tick(t);
  expect(t.personal!.events[0]!.words).toBe(line(q, 1,t));
  t.day += 6;
  tick(t);
  expect(t.personal!.events[0]!.words).toBe(line(q, 3,t));
  expect(t.personal!.requests?.[h.id]?.[0]?.outcome).toBe("granted");
});

it("retains missed requests and their actual scene", () => {
  const t = guild(),
    h = t.roster[0]!;
  tick(t);
  t.personal!.serial = 4;
  t.records[h.id]!.trips = 4;
  tick(t);
  const q = t.personal!.need!;
  t.day = q.due + 1;
  tick(t);
  expect(t.personal!.events[0]!.words).toContain(line(q, 2));
  expect(t.personal!.requests?.[h.id]?.[0]?.outcome).toBe("missed");
  expect(t.records[h.id]!.letters?.length ?? 0).toBe(0);
});

it("spaces guild emergencies over 180 days and gives each hero a turn", () => {
  expect(qualifications.length).toBe(episodes.exam.length);
  for (let seed = 1; seed <= 12; seed++) {
    let t = guild(seed);
    for (const h of t.roster) t.records[h.id]!.trips = 3;
    let last = -100;
    const who = new Set<string>(),
      details = new Set<string>();
    for (t.day = 12; t.day <= 180; t.day++) {
      tick(t);
      const q = t.personal!.need;
      if (!q) continue;
      who.add(q.id);
      if (q.kind === "family") {
        expect(t.day).toBeGreaterThanOrEqual(25);
        expect(t.day - last).toBeGreaterThanOrEqual(45);
        last = t.day;
      }
      if (q.kind === "friend") {
        expect(details.has(line(q, 0))).toBe(false);
        details.add(line(q, 0));
      }
      t = grant(t, q.id, q.kind);
    }
    expect(who.size).toBe(t.roster.length);
    expect(last).toBeGreaterThan(0);
  }
});
