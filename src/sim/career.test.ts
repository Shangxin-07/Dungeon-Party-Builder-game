import { describe, expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "./library";
import { exportSave, importSave } from "./save";
import { autoStart, launch, newTown, rest, type TownState } from "./town";
import { acceptVolunteers, closeGuild, departureRisks, insolvency } from "./town/career";

const ix = indexLibrary(library);
const fresh = () => autoStart(ix, newTown(ix,heroNames,7));
const broke = (): TownState => ({ ...fresh(), roster: [], party: [], stash: [], gold: 0, freeHires: 0 });
const reload = (t: TownState) => importSave(ix,exportSave(t,new Date()));

describe("guild recovery and records", () => {
  it("keeps the guild open for injuries, cash, stock, loot and outstanding parties", () => {
    const t = broke();
    expect(insolvency(ix,{...t,gold:60})).toBeUndefined();
    expect(insolvency(ix,{...t,stash:["chainmail","chainmail","chainmail"]})).toBeUndefined();
    expect(insolvency(ix,{...t,haul:[{} as TownState["haul"][number]]})).toBeUndefined();
    const h = fresh().roster[0]!;
    h.injuries = [{id:"broken-arm",days:5}];
    expect(insolvency(ix,{...t,roster:[h]})).toBeUndefined();
    const out = launch(ix,fresh(),heroNames);
    expect(out.career?.launched).toBe(1);
    expect(insolvency(ix,{...t,outings:out.outings})).toBeUndefined();
    expect(() => closeGuild(ix,out)).toThrow();
  });
  it("offers a single equipped pair and resets dangerous orders across saves", () => {
    const t = broke();
    t.orders.targetFloor = 5;
    const next = reload(acceptVolunteers(ix,t,heroNames));
    expect(next.volunteersDay).toBe(t.day);
    expect(next.roster.map(h=>h.classId)).toEqual(["fighter","cleric"]);
    expect(next.roster.every(h=>h.equipment.weapon)).toBe(true);
    expect(next.party).toHaveLength(2);
    expect(next.orders.targetFloor).toBe(1);
    expect(t.roster).toHaveLength(0);
    const again = {...next, party:[], roster:[]};
    expect(insolvency(ix,again)?.available).toBe(false);
    expect(() => acceptVolunteers(ix,again,heroNames)).toThrow();
    expect(reload(closeGuild(ix,again)).closed).toBe("defeat");
  });
  it("flags solo and last-hero departures and freezes a retired record", () => {
    const t = fresh();
    t.party = [t.roster[0]!.id];
    expect(departureRisks(ix,t).join(" ")).toContain("Solo");
    t.orders.retreat = { kind: "never" };
    expect(departureRisks(ix,t).join(" ")).toContain("forbid retreat");
    t.roster = t.roster.slice(0,1);
    expect(departureRisks(ix,t).join(" ")).toContain("last fit");
    const end = reload(closeGuild(ix,t));
    expect(end.closed).toBe("retired");
    expect(() => rest(ix,end,heroNames)).toThrow();
    expect(() => launch(ix,end,heroNames)).toThrow();
  });
});
