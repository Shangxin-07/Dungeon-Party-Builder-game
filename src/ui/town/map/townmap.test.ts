import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { heroNames, library } from "../../../content";
import { indexLibrary } from "../../../sim/library";
import { assignPost, autoStart, newTown, rest, repair, upgrade, type TownState } from "../../../sim/town";
import { TownMap } from "../TownMap";
import { campSites, OpeningDay } from "./Opening";
import { assignBench, queueJob, stalledWorkshops } from "../../../sim/town/workshops";
import { exportSave, importSave } from "../../../sim/save";
import { townScene, sceneSummary } from "./scene";
import { SPRITES, spriteFrame } from "./sprites";

const ix = indexLibrary(library);

/** Every building at its top level, with some work going on and a raid's damage. */
function grown(): TownState {
  const t = newTown(ix, heroNames, 11);
  return {
    ...t,
    buildings: Object.fromEntries(library.buildings.map((b) => [b.id, b.levels.length])),
    construction: [{ building: "tavern", level: 2, daysLeft: 3, started: t.day }],
    damaged: ["farm"],
  };
}

/** Width and height of a PNG, from its header. */
function pngSize(file: string): [number, number] {
  const buf = readFileSync(fileURLToPath(new URL(`./sprites/${file}.png`, import.meta.url)));
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

describe("town map (M8.01)", () => {
  it("every sprite a building names is registered, and its PNG is the size it says", () => {
    for (const b of library.buildings) {
      const s = b.art?.sprite;
      if (!s) continue;
      const sheet = SPRITES[s.sheet];
      expect(sheet, `${b.id}: sprite sheet "${s.sheet}"`).toBeDefined();
      for (const f of s.frames) expect(f, `${b.id}: frame ${f}`).toBeLessThan(sheet!.count);
    }
    for (const [id, sheet] of Object.entries(SPRITES))
      expect(pngSize(id), id).toEqual([sheet.frameWidth * sheet.count, sheet.frameHeight]);
  });

  it("picks a sprite frame per level, the last listed past the end", () => {
    expect(spriteFrame([0, 1], 1)).toBe(0);
    expect(spriteFrame([0, 1], 2)).toBe(1);
    expect(spriteFrame([0, 1], 5)).toBe(1);
  });

  it("the camp shows the pit, before the hall and the wall", () => {
    const camp = newTown(ix, heroNames, 3, { camp: true });
    const scene = townScene(ix, camp);
    expect(scene.camp).toBe(true);
    const built = new Set(scene.buildings.filter((b) => b.level).map((b) => b.def.id));
    expect(built.has("guild-hall") || built.has("palisade")).toBe(false);
    const html = renderToStaticMarkup(createElement(TownMap, { town: camp }));
    expect(html).toContain("THE PIT");
  });

  it("a grown town puts every building on the map, with work and damage", () => {
    const t = grown();
    const scene = townScene(ix, t);
    expect(scene.buildings.map((b) => b.def.id).sort()).toEqual(
      library.buildings.map((b) => b.id).sort(),
    );
    const tavern = scene.buildings.find((b) => b.def.id === "tavern")!;
    expect(tavern.work?.daysLeft).toBe(3);
    expect(tavern.caption).toContain("level 2 going up, 3 days left");
    expect(scene.buildings.find((b) => b.def.id === "farm")!.damaged).toBe(true);
    expect(sceneSummary(scene)).toBe(`${library.buildings.length} built, 1 going up, 1 damaged`);
    const html = renderToStaticMarkup(createElement(TownMap, { town: t }));
    for (const b of library.buildings) expect(html).toContain(b.name);
    expect(html).toContain(SPRITES.tavern!.url);
  });

  it("a building with no art still finds a free plot", () => {
    const plain = { ...library.buildings[0]!, id: "plain-shed", name: "Shed", art: undefined };
    const ix2 = indexLibrary({ ...library, buildings: [...library.buildings, plain] });
    const t = { ...grown(), buildings: { ...grown().buildings, "plain-shed": 1 } };
    const shed = townScene(ix2, t).buildings.find((b) => b.def.id === "plain-shed")!;
    expect(shed.at).toBeDefined();
    expect(shed.art.shape).toBe("house");
  });

  it("the wall rings the pit, and every plot stands outside it (M8.14)", () => {
    const { pit, wall, town, plots } = library.townMap;
    expect(wall.rx).toBeGreaterThan(pit.rx * 1.6);
    expect(wall.rx).toBeLessThan(town.rx);
    expect(wall.ry).toBeLessThan(town.ry);
    for (const [id, p] of Object.entries(plots)) {
      const d = ((p.x - pit.x) / wall.rx) ** 2 + ((p.y - pit.y) / wall.ry) ** 2;
      expect(d, `plot ${id}`).toBeGreaterThan(1);
    }
  });

  it("is display only: drawing never changes the town", () => {
    const t = grown();
    const before = JSON.stringify(t);
    renderToStaticMarkup(createElement(TownMap, { town: t }));
    expect(JSON.stringify(t)).toBe(before);
  });
});

describe("M12.51–55 · From camp to guild",()=>{
  it("matches the signs, costs, shortages and work with the opening plan",()=>{
    let t=newTown(ix,heroNames,4,{camp:true});
    const gate=()=>campSites(t).find(b=>b.id==="gate")!;
    expect(gate().required).toBe(false);
    expect(gate().status).toContain("Ready to build");
    expect(campSites(t).filter(s=>s.required).map(s=>s.id).sort()).toEqual(["guild-hall","palisade"]);
    expect(campSites(t).find(s=>s.id==="palisade")?.status).toContain("Short of 4 timber");
    t=upgrade(ix,t,"gate");
    expect(gate().work?.daysLeft).toBe(1);
    expect(renderToStaticMarkup(createElement(TownMap,{town:t}))).not.toContain("Pit Gate site");
    t=rest(ix,t,heroNames);
    expect(gate().standing).toBe(true);
    expect(t.camp).toBe(true);
  });

  it("keeps opening day through a reload, closes the seam and retires the wagon next day",()=>{
    let t=newTown(ix,heroNames,4,{camp:true});
    t=assignPost(ix,t,t.roster[0]!.id,"seam");
    t.materials.timber=10;
    t=upgrade(ix,upgrade(ix,t,"palisade"),"guild-hall");
    for(let i=0;i<3;i++)t=rest(ix,t,heroNames);
    t=importSave(ix,exportSave(t,new Date(0)));
    expect(t.guildOpened).toBe(t.day);
    expect(townScene(ix,t).posts.some(p=>p.id==="seam")).toBe(false);
    expect(campSites(t)).toEqual([]);
    expect(renderToStaticMarkup(createElement(OpeningDay,{town:t}))).toContain(t.firstShift![0]!.name);
    expect(townScene(ix,t).openingDay).toBe(true);
    for(const next of [rest(ix,t,heroNames),newTown(ix,heroNames,7,{skipOpening:true})]){
      expect(townScene(ix,next).openingDay).toBe(false);
      expect(renderToStaticMarkup(createElement(OpeningDay,{town:next}))).toBe("");
    }
  });

  it("only draws active shifts, including staffed orders and excluding idle benches",()=>{
    let t=autoStart(ix,newTown(ix,heroNames,4));
    t.buildings.blacksmith=1;
    t.materials["iron-ore"]=2;
    t=assignPost(ix,t,t.roster[0]!.id,"lookout");
    t=assignBench(ix,t,t.roster[1]!.id,"blacksmith");
    expect(townScene(ix,t).working).toBe(1);
    t=queueJob(ix,t,"blacksmith","iron-bands");
    expect(townScene(ix,t).working).toBe(2);
    t.roster[0]!.injuries=[{id:library.injuries[0]!.id,days:2}];
    t.damaged.push("blacksmith");
    expect(townScene(ix,t).working).toBe(0);
  });
});

describe("living services",()=>{
  function forge(){
    const t=autoStart(ix,newTown(ix,heroNames,4));
    t.buildings.blacksmith=1;
    t.gold=2000;
    t.materials["iron-ore"]=20;
    t.materials.timber=20;
    return t;
  }
  const smith=(t:TownState)=>townScene(ix,t).buildings.find(b=>b.def.id==="blacksmith")!;
  it("distinguishes idle, unstaffed, active and component-blocked work",()=>{
    let t=forge();
    expect(smith(t).bench?.state).toBe("Idle");
    t=queueJob(ix,t,"blacksmith","iron-bands");
    expect(smith(t).bench?.needsWorker).toBe(true);
    expect(smith(t).bench?.output).toBe("iron-bands");
    t.folk.jobs["workshop:blacksmith"]=1;
    expect(smith(t).bench?.count).toBe(1);
    expect(smith(t).bench?.day).toBeGreaterThan(t.day);
    t.workshops.blacksmith!.queue[0]!.held={};
    expect(smith(t).bench).toMatchObject({state:"Awaiting parts",count:0,needsWorker:false,day:undefined});
    expect(townScene(ix,t).benches).toEqual([]);
    t.folk.jobs["workshop:blacksmith"]=0;
    expect(stalledWorkshops(ix,t)).not.toContain("blacksmith");
  });
  it("keeps the current bench through an upgrade and hides it while repairing",()=>{
    let t=forge();
    expect(smith(t).plan.canAct).toBe(true);
    t=upgrade(ix,t,"blacksmith");
    expect(smith(t).plan.status).toBe("Upgrading to level 2");
    expect(smith(t).bench?.state).toBe("Idle");
    t.damaged.push("blacksmith");
    t.damageGrade={blacksmith:2};
    expect(smith(t).bench).toBeUndefined();
    expect(smith(t).plan.detail).toContain("12 timber + 4 iron ore");
    t=repair(ix,t,"blacksmith");
    expect(smith(t).caption).toContain("repairs underway");
    expect(smith(t).caption).not.toContain("going up");
    expect(smith(t).plan.canAct).toBe(false);
    expect(sceneSummary(townScene(ix,t))).toContain("under repair");
    for(let i=0;i<2;i++)t=rest(ix,t,heroNames);
    expect(smith(t).damaged).toBe(false);
    expect(smith(t).bench?.state).toBe("Idle");
  });
});
