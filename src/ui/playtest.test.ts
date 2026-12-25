// Fixes from the day-60 playtest (2026-12-19): pushing deeper, packing
// supplies on the way out, and a recruit checked against the whole guild.
import { describe, expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "../sim/library";
import { autoStart, launchAndWait, newTown, packSupplies, type TownState, type TripReport } from "../sim/town";
import { addParty } from "../sim/town/parties";
import { pushDeeper } from "./town/advice";
import { conversations } from "./tutorial/conversations";
import { guildFit } from "./town/rotation";

const ix = indexLibrary(library);
const guild = () => autoStart(ix, newTown(ix, heroNames, 5));

/** A delve that came home from `floor` having slain `kills` there. */
const trip = (t: TownState, floor: number, kills: number) => ({
  day: t.day, seed: 1, party: [], goldEarned: 0,
  result: {
    outcome: "returned", orders: { ...t.orders, targetFloor: floor }, deepestFloor: floor,
    floorKills: { [floor]: kills },
  },
}) as unknown as TripReport;

describe("push on deeper", () => {
  it("says so once the last two delves found a floor nearly empty", () => {
    const t = guild();
    t.trips = [trip(t, 1, 12), trip(t, 1, 2)];
    expect(pushDeeper(ix, t)).toBeUndefined();
    t.trips.push(trip(t, 1, 0));
    expect(pushDeeper(ix, t)).toMatchObject({ floor: 1, next: 2, kills: [2, 0] });
  });

  it("stays quiet once every crew is aimed deeper, and on the last floor", () => {
    const t = guild();
    t.trips = [trip(t, 1, 1), trip(t, 1, 0)];
    t.orders = { ...t.orders, targetFloor: 2 };
    expect(pushDeeper(ix, t)).toBeUndefined();
    const last = t.dungeon.floors.length;
    t.orders = { ...t.orders, targetFloor: last };
    t.trips = [trip(t, last, 0), trip(t, last, 0)];
    expect(pushDeeper(ix, t)).toBeUndefined();
  });

  it("counts crews on file still aimed at the empty floor", () => {
    let t = guild();
    t.party = [t.roster[0]!.id];
    t = addParty(ix, t);
    t.orders = { ...t.orders, targetFloor: 2 };
    t.trips = [trip(t, 1, 1), trip(t, 1, 0)];
    expect(pushDeeper(ix, t)?.next).toBe(2);
  });
});

describe("packing supplies on the way out", () => {
  it("only refills packs, from stores then the Market, and leaves gear alone", () => {
    const t = guild();
    const h = t.roster.find((x) => ix.cls(x.classId).startingKit.some((id) => ix.item(id).slot === "consumable"))!;
    t.party = [h.id];
    const gear = { ...h.equipment };
    h.pack = [];
    const packed = packSupplies(ix, t);
    const after = packed.roster.find((x) => x.id === h.id)!;
    expect(after.pack.length).toBeGreaterThan(0);
    expect(after.equipment).toEqual(gear);
    expect(packSupplies(ix, packed).gold).toBe(packed.gold);
  });
});

describe("a recruit against the whole guild", () => {
  it("names the parties on file they'd fit and the guild's alignments", () => {
    let t = guild();
    const crew = t.roster.slice(0, 3);
    for (const h of crew) h.alignment = "good";
    t.party = crew.map((h) => h.id);
    t = addParty(ix, t);
    const recruit = { ...t.roster[3]!, id: "new", name: "Newcomer", alignment: "good" };
    expect(guildFit(ix, t, recruit)?.text).toMatch(/Fits Party A/);
    expect(guildFit(ix, t, { ...recruit, alignment: "evil" })?.text).toMatch(/Would clash with Party A\./);
    expect(guildFit(ix, t, recruit)?.text).toMatch(/^Guild with Newcomer: \d+ Good/);
    // One Good and one Neutral is divided; a second Good settles it.
    t.parties[0]!.heroes = [t.roster[0]!.id, t.roster[3]!.id];
    t.roster[3]!.alignment = "neutral";
    expect(guildFit(ix, t, recruit)?.text).toMatch(/Would settle Party A\./);
  });
});

it("weighs a cleric against the saved vacancy, including the hero on leave", () => {
  let t = launchAndWait(ix,guild(),heroNames);
  const [fighter,cleric,scout] = t.roster;
  t.roster = [fighter!,scout!,fighter!,cleric!,fighter!,scout!,fighter!].map((h,i)=>({
    ...h,id:"seat"+i,alignment:["good","good","neutral","evil","evil","evil","neutral"][i]!,
  }));
  t.parties=[];
  t.party=t.roster.slice(0,3).map(h=>h.id);
  t=addParty(ix,t);
  t.party=t.roster.slice(3).map(h=>h.id);
  t=addParty(ix,t);
  t.party=["seat1","seat2"];
  t.personal!.away.push({id:"seat0",kind:"pastime",back:t.day+3,asked:true});
  t.gold=500;
  const candidate={...cleric!,name:"Svanhild",id:"new",alignment:"neutral"};
  t.recruits=[candidate];
  const advice=()=>conversations(ix,t).find(s=>s.id==="rotation")?.text;
  expect(advice()).toMatch(/Svanhild.*Party A would have 2 Good, 2 Neutral.*1 base morale/);
  expect(guildFit(ix,t,candidate)?.text).not.toContain("Party B");
  t.recruits.push({...candidate,id:"other",name:"Una",alignment:"good"});
  expect(advice()).toMatch(/Una.*Party A would have 3 Good, 1 Neutral/);
});
