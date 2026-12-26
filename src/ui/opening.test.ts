import { describe, expect, it } from "vitest";
import { heroNames, library } from "../content";
import { tutorialSteps } from "../content/tutorial";
import { indexLibrary } from "../sim/library";
import { autoStart, launch, kitParty, cantLaunch, newTown, rest, upgrade, type TownState } from "../sim/town";
import { guide } from "./tutorial/guide";
import { currentStep, tutorialChecks } from "./tutorial/checks";
import { overnight } from "./town/overnight";
import { needsYou } from "./town/needs";

const ix = indexLibrary(library);
const camp = () => newTown(ix, heroNames, 4, {camp: true});
const tip = (t: TownState, id = "build") => guide(ix, t, tutorialSteps.find(s => s.id === id)!);
const guild = () => autoStart(ix, newTown(ix, heroNames, 4));

describe("the opening guide", () => {
  it("trades mining tools for class kit without displacing real gear or buying twice", () => {
    const t = guild();
    const [a, b, c] = t.roster;
    t.party = [a!.id, b!.id, c!.id];
    a!.classId = "scout";
    b!.classId = "fighter";
    c!.classId = "cleric";
    a!.equipment = { weapon: "pick-axe", armor: "work-leathers" };
    b!.equipment = { weapon: "sling" };
    c!.equipment = { weapon: "dagger" };
    t.stash = ["short-bow", "sword", "mace", "leather-armor"];
    t.gold = 0;
    const next = kitParty(ix, t);
    expect(next.roster[0]!.equipment).toMatchObject({ weapon: "short-bow", armor: "leather-armor" });
    expect(next.roster[1]!.equipment.weapon).toBe("sword");
    expect(next.roster[2]!.equipment.weapon).toBe("dagger");
    expect(next.stash).toEqual(expect.arrayContaining(["mace", "pick-axe", "sling"]));
    expect(next.roster[1]!.equipment.armor).toBe("work-leathers");
    expect(a!.equipment.weapon).toBe("pick-axe");
    expect(kitParty(ix, { ...t, stash: [] }).roster[0]!.equipment.weapon).toBe("pick-axe");
    const bought = kitParty(ix, { ...t, gold: 500 });
    expect(bought.gold).toBeLessThan(500);
    expect(kitParty(ix, bought)).toEqual(bought);
  });

  it("waits for real XP, walks through class and perk, and finishes", () => {
    const t = guild();
    const index = (id: string) => tutorialSteps.findIndex(s => s.id === id);
    const at = (id: string) => tutorialSteps[currentStep(ix, t, index(id))]?.id;
    expect(at("haul")).toBe("again");
    expect(at("watch-xp")).toBe("watch-xp");
    const h = t.roster[0]!;
    h.levelUps = [{ level: 2, offers: [], freeStat: false }];
    expect(at("watch-xp")).toBe("promotion");
    expect(tip(t, "promotion").target).toBe("#level-up-" + h.id);
    h.levelUps[0]!.classId = h.classId;
    h.levelUps[0]!.offers = ["devout"];
    expect(tip(t, "promotion").text).toContain("perk");
    h.levelUps[0]!.offers=[];
    expect(tip(t, "promotion").todo).toContain("Finish level");
    h.levelUps[0]!.freeStat=true;
    expect(tip(t, "promotion").todo).toContain("Apply point");
    h.levelUps = [];
    expect(at("promotion")).toBe("future");
  });
  it("takes the gate, ore swap, wall, and Hall paths as the game changes", () => {
    let t = camp();
    expect(tip(t, "camp").building).toBe("gate");
    t = upgrade(ix,t,"gate");
    expect(tutorialChecks.gateStarted(ix,t)).toBe(true);
    t.materials = {timber:3,"iron-ore":2};
    t.gold = 80;
    expect(tip(t).target).toBe("#camp-trade-0");
    t.materials.timber = 4;
    expect(tip(t).building).toBe("palisade");
    t = upgrade(ix,t,"palisade");
    expect(tip(t).target).toBe(".next-day");
    while (!t.buildings.palisade) t = rest(ix,t,heroNames);
    expect(tip(t).todo).toContain("free miner");
    t.materials.timber = 6;
    t.posts = {salvage:t.roster.slice(0,3).map(h=>h.id),seam:[t.roster[3]!.id]};
    t.gold = 30;
    expect(tip(t).moveSalvager).toBe(t.roster[0]!.name);
    t.posts.salvage!.shift();
    expect(tip(t).target).toBe("#post-seam");
    t.posts.seam!.push(t.roster[0]!.id);
    expect(tip(t).moveSalvager).toBeUndefined();
    t.gold = 65;
    expect(tip(t).fold).toBe("recruits");
    t.recruits = [];
    expect(tip(t).building).toBe("guild-hall");
    t = upgrade(ix,t,"guild-hall");
    expect(tip(t).title).toMatch(/Hall underway/);
  });
  it("guides the emergency party to orders instead of an empty pit", () => {
    const t = guild();
    t.volunteersDay = t.day;
    expect(tip(t,"away").target).toBe(".party-orders");
  });
  it("never directs an injured roster to a disabled launch", () => {
    const t = guild();
    for (const h of t.roster) h.injuries = [{id:library.injuries[0]!.id,days:3}];
    expect(tutorialChecks.partyPicked(ix,t)).toBe(false);
    expect(tip(t,"gear").target).toBe(".next-day");
    expect(tip(t,"party").target).toBe(".next-day");
    expect(tip(t,"send").text).toContain("3 days");
    t.roster[0]!.injuries = [];
    t.party = t.roster.slice(0,2).map(h=>h.id);
    expect(tip(t,"send").text).toBe(cantLaunch(ix,t));
    expect(tip(t,"send").target).toContain(t.roster[1]!.id);
    t.party = [];
    expect(tip(t,"send").text).toBe(cantLaunch(ix,t));
  });
  it("reports actual overnight changes including finished buildings", () => {
    const t = upgrade(ix,camp(),"gate");
    const next = rest(ix,t,heroNames);
    next.gold += 10;
    next.materials.timber = 2;
    const line = overnight(ix,t,next);
    expect(line).toContain("Day 2");
    expect(line).toContain("Pit Gate ready");
    expect(line).toContain("+10 gold");
    expect(line).toContain("+2 timber");
  });
  it("links directly to the repair card and the haul choices", () => {
    const t = guild();
    t.damaged = ["market"];
    t.haul = [{} as TownState["haul"][number]];
    expect(needsYou(ix,t).map(n=>n.target)).toEqual(["settle-haul","building-market"]);
  });
});

it("keeps the second departure in view when the draft clears",()=>{
  const t=launch(ix,guild(),heroNames,"Party A");
  t.party=[];
  const hint=tip(t,"again");
  expect(hint.text).toContain("Party A · expected day");
  expect(hint.target).toBe(".next-day");
});
