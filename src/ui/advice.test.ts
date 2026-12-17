import { describe, expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "../sim/library";
import { scoutingReport } from "../sim/report";
import { autoStart, defence, newTown, type TripReport } from "../sim/town";
import { floorAdvice, preparation, pressure, recovery, tripBalance, wallOptions } from "./town/advice";

const ix = indexLibrary(library);
const guild = () => autoStart(ix, newTown(ix, heroNames, 5));

describe("guild decisions", () => {
  it("distinguishes yesterday's pressure from a forecast and prices a repair", () => {
    const t = newTown(ix, heroNames, 1, { camp: true });
    expect(pressure(ix, t)).toBeUndefined();
    t.pit.push({ day: 1, climbed: 1, strength: 5, defence: 0, level: 5, outcome: "repelled" });
    t.day++;
    expect(pressure(ix, t)).toMatch(/Last night 5.*no forecast/);
    expect(wallOptions(ix,t).find(o => o.id === "gate")?.gain).toBe(3);
    t.buildings.gate = 1;
    t.damaged = ["gate"];
    expect(recovery(ix,t)?.target).toBe("building-gate");
    expect(wallOptions(ix,t).find(o => o.id === "gate")?.label).toMatch(/Repair/);
  });

  it("subtracts the departing guard and flags an exhausted back row without supplies", () => {
    const t = guild();
    const h = t.roster[0]!;
    t.party = [h.id];
    t.posts = { barricade: [h.id] };
    h.pack = [];
    h.row = "back";
    h.fatigue = 100;
    h.morale = 1;
    const prep = preparation(ix, t, [h]);
    expect(prep.issues.join(" ")).toMatch(/solo trip.*low morale/);
    expect(prep.walls).toBe(defence(ix,t) - 2);
    expect(prep.issues).toEqual(expect.arrayContaining(["no front row", "no healing supplies", h.name + " tired"]));
    h.injuries = [{ id: library.injuries[0]!.id, days: 2 }];
    expect(recovery(ix,t)?.text).toContain("2 days");
  });

  it("offers stores for affordable repairs and avoids dead-end hires", () => {
    const t = guild();
    t.gold = 0;
    t.freeHires = 0;
    t.stash = ["chainmail"];
    t.damaged = ["market"];
    expect(recovery(ix,t)?.target).toBe("store-room");
    t.roster = [];
    t.stash = [];
    expect(recovery(ix,t)?.text).toContain("Menu → Load");
  });

  it("does not present an unscouted floor as safe", () => {
    const t = guild();
    const report = scoutingReport(ix, t, 2, t.roster);
    expect(floorAdvice(report,false)).toMatch(/Unscouted/);
    expect(floorAdvice(report,true)).toMatch(/fight/);
  });

  it("counts sales and shares, not the appraisal, and marks historical gaps", () => {
    const trip: TripReport = { day: 1, seed: 42, party: [], kills: {}, raids: [], result: {} as TripReport["result"], goldEarned: 200, coins: 10, held: 2, shares: { h: 18 },
      xp: { h: 9, g: 3 }, receipts: { sales: 5, pending: ["l2"] } };
    expect(tripBalance(trip)).toMatchObject({ net: -3, xp: 12, pending: 1 });
    delete trip.receipts;
    expect(tripBalance(trip)?.net).toBeUndefined();
  });
});
