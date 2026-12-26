import {equipParty,packSupplies} from "../sim/town/gear";
import { casualties, firstDebrief } from "./town/casualties";
import { newBody } from "../sim/town/bodies";
import type { TripReport } from "../sim/town";
import { expect, it } from "vitest";
import { heroNames, library } from "../content";
import { indexLibrary } from "../sim/library";
import { assignBench, autoStart, folkRoom, kitParty, newTown, pickParty, saveParty, setOrders } from "../sim/town";
import { releaseCover } from "../sim/town/folk";
import { needsYou } from "./town/needs";

const ix = indexLibrary(library);
const guild = () => autoStart(ix, newTown(ix, heroNames, 4));

it("keeps a temporary floor edit separate from either crew's saved orders", () => {
  let t = guild();
  t.party = [t.roster[0]!.id];
  t = saveParty(ix, setOrders(ix, t, {...t.orders, targetFloor:2}), 0);
  t.party = [t.roster[1]!.id];
  t = saveParty(ix, setOrders(ix, t, {...t.orders, targetFloor:1}), 1);
  t = pickParty(ix, t, 0);
  expect(t.orders.targetFloor).toBe(2);
  t = setOrders(ix,t,{...t.orders,targetFloor:3});
  expect(t.editedFor).toEqual(t.party);
  expect(t.parties[0]!.orders.targetFloor).toBe(2);
  t = pickParty(ix,t,1);
  expect(t.editedFor).toBeUndefined();
  expect(t.orders.targetFloor).toBe(1);
  expect(pickParty(ix,t,0).orders.targetFloor).toBe(2);
});

it("releases cover on recovery and rejects an unfit bench worker", () => {
  const t = guild();
  const h = t.roster[0]!;
  t.buildings.sawmill = 1;
  t.posts.lookout = [h.id];
  h.hp = 0;
  expect(() => assignBench(ix,t,h.id,"sawmill")).toThrow(/fit worker/);
  expect(folkRoom(ix,t,"post:lookout")).toBe(1);
  t.folk.count = 1;
  t.folk.jobs["post:lookout"] = 1;
  h.hp = 10;
  releaseCover(ix,t);
  expect(needsYou(ix,t).some(n=>n.key==="idle")).toBe(true);
});

it("never spends on a stores-only kit", () => {
  const t = guild();
  t.gold = 500;
  t.party = [t.roster[0]!.id];
  t.roster[0]!.equipment = {};
  t.stash = [];
  expect(kitParty(ix,t,false).gold).toBe(500);
});

it("names recovered bodies separately from deaths among the rescuers", () => {
  const t = guild();
  const body = newBody(t, t.roster[0]!, 1, 2);
  const report = {
    result: { outcome: "returned", bodies: [body], party: t.roster.slice(1) },
  } as TripReport;
  expect(casualties(report)).toBe("Bodies brought home · " + body.hero.name);
  report.result.party[0]!.condition = "dead";
  expect(casualties(report)).toContain("Fallen · " + report.result.party[0]!.name);
  report.result.outcome = "wiped";
  expect(casualties(report)).not.toContain("brought home");
});

it("opens a casualty report ahead of a later clean return only on the same day", () => {
  const crew = guild().roster;
  const safe = { back: 20, result: { outcome: "returned", party: crew } } as TripReport;
  const loss = structuredClone(safe);
  loss.result.party[0]!.condition = "dead";
  expect(firstDebrief([safe, loss])).toBe(loss);
  safe.back = 21;
  expect(firstDebrief([safe, loss])).toBe(safe);
});

it("keeps the gear checkbox independent of packs, even on a tight budget",()=>{
  const t=guild();
  t.roster.forEach(h=>{h.equipment={};h.pack=[]});
  t.party=t.roster.map(h=>h.id);
  t.gold=75;
  t.stash=["healing-potion"];
  const equipped=equipParty(ix,t);
  expect(equipped.gold).toBeLessThan(t.gold);
  expect(equipped.stash).toContain("healing-potion");
  expect(equipped.roster.every(h=>h.pack.length===0)).toBe(true);
  const packed=packSupplies(ix,equipped);
  expect(packed.roster.flatMap(h=>h.pack)).toContain("healing-potion");
  expect(packed.gold).toBeGreaterThanOrEqual(0);
  expect(packed.roster.map(h=>h.equipment)).toEqual(equipped.roster.map(h=>h.equipment));
});
