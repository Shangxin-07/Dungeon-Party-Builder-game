import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroNames, library } from "../content";
import { Enchant } from "../ui/town/Enchant";
import { runCombat } from "./combat";
import { createHero } from "./hero";
import { indexLibrary } from "./library";
import { monsterNeeds } from "./research";
import { createRng } from "./rng";
import { exportSave, importSave } from "./save";
import { autoStart, buy, equip, kitOut, newTown, shopStock, TownError, unequip } from "./town";
import { enchant, runeOptions, weaponsAtHome } from "./town/enchant";
import { grant } from "./town/leave";

const ix = indexLibrary(library);
function guild() {
  const t = autoStart(ix, newTown(ix, heroNames, 5));
  t.gold = 600;
  t.materials["iron-ore"] = 10;
  t.buildings.blacksmith = t.buildings.library = 1;
  t.stash = ["sword", "sword", "sling", "bandages"];
  t.research.monsters.goblin = monsterNeeds(ix, ix.monster("goblin"))[0];
  return t;
}

it("inscribes one copy, books the fee, and retains it through equipment and reload", () => {
  const t = guild();
  const u = enchant(ix, t, {item:"sword"}, "warren");
  expect(t.stash.slice(0,2)).toEqual(["sword","sword"]);
  expect(u.stash.slice(0,2)).toEqual(["sword-rune-warren","sword"]);
  expect(u.gold).toBe(490);
  expect(u.materials["iron-ore"]).toBe(8);
  expect(u.ledger).toContainEqual({day:u.day,kind:"crafting",amount:-110});
  const id = t.roster[0]!.id;
  const loaded = importSave(ix, exportSave(equip(ix,u,id,"sword-rune-warren"),new Date()));
  loaded.stash.push("iron-sword");
  const dressed = kitOut(ix,loaded,id,false);
  expect(dressed.roster[0]!.equipment.weapon).toBe("sword-rune-warren");
  expect(unequip(ix,dressed,id,"weapon").stash).toContain("sword-rune-warren");
  expect(ix.item("sword-rune-warren").abilities).toEqual(ix.item("sword").abilities);
  expect(() => buy(ix,t,"sword-rune-warren")).toThrow(TownError);
});

it("blocks unknown research, damaged facilities, poor funds and unsuitable items", () => {
  const t = guild();
  const apply = () => enchant(ix,t,{item:"sword"},"warren");
  expect(() => enchant(ix,t,{item:"sword"},"dawn")).toThrow(/Studied/);
  expect(() => enchant(ix,t,{item:"sword"},"fault")).toThrow(/level 2/);
  for (const item of ["sling","bandages","iron-sword"])
    expect(() => enchant(ix,t,{item},"warren")).toThrow(TownError);
  for (const id of ["blacksmith","library"]) {
    t.damaged = [id];
    expect(apply).toThrow(TownError);
  }
  t.damaged = [];
  t.gold = 109;
  expect(apply).toThrow(/more gold/);
  t.gold = 110;
  t.materials["iron-ore"] = 1;
  expect(apply).toThrow(/ore/);
  expect(t.gold).toBe(110);
  expect(t.stash[0]).toBe("sword");
});

it("replaces the old rune on a held weapon and rejects stale selections or absent owners", () => {
  const t = guild(), h = t.roster[0]!;
  h.equipment.weapon = "sword";
  const ref = {heroId:h.id,slot:"weapon" as const,item:"sword"};
  const absent = grant(t,h.id,"friend");
  expect(weaponsAtHome(ix,absent)).not.toContainEqual(ref);
  expect(() => enchant(ix,absent,ref,"warren")).toThrow(TownError);
  const u = enchant(ix,t,ref,"warren");
  expect(() => enchant(ix,u,ref,"warren")).toThrow(TownError);
  const held = {...ref,item:"sword-rune-warren"};
  expect(() => enchant(ix,u,held,"warren")).toThrow(/Already/);
  u.research.monsters["giant-rat"] = 500;
  const v = enchant(ix,u,held,"hunt");
  expect(v.roster[0]!.equipment.weapon).toBe("sword-rune-hunt");
  expect(v.gold).toBe(350);
  expect(v.stash).toEqual(t.stash);
});

it("unlocks the two base weapons at successive smith levels and shows research choices", () => {
  const t = guild();
  expect(shopStock(ix,t)).toContain("boar-spear");
  expect(shopStock(ix,t)).not.toContain("war-pick");
  t.buildings.blacksmith = 2;
  expect(shopStock(ix,t)).toContain("war-pick");
  expect(runeOptions(ix,t).find(x=>x.rune.id==="warren")?.locked).toBeUndefined();
  const html = renderToStaticMarkup(createElement(Enchant,{town:t,act:()=>{}}));
  expect(html).toContain("Warren’s Bane");
  expect(html).toContain("Store room");
});

it("increases damage only against the matching family, including on the off hand", () => {
  const s = createHero(ix,{id:"scout",name:"Test",classId:"scout"},createRng(1));
  s.row = "front";
  function hits(weapon:string, offhand:string, foe:string, seed:number) {
    const hero = {...s,equipment:{weapon,offhand}};
    return runCombat(ix,[hero],[foe,foe],{seed}).log.filter(e=>e.kind==="damage" && e.target!==s.id);
  }
  const marked = "dagger-rune-dawn";
  let improved = false, second = false;
  for (let seed=1;seed<=20;seed++) {
    const plain = hits("dagger","dagger","skeleton",seed);
    const main = hits(marked,"dagger","skeleton",seed);
    const off = hits("dagger",marked,"skeleton",seed);
    if (main[0]?.text.includes("Dawnfire") && main[0].amount! > plain[0]!.amount!) improved = true;
    if (off.some(e=>e.text.includes("Dawnfire"))) second = true;
    const wrongFamily=hits(marked,marked,"goblin",seed);
    expect(wrongFamily.every(e=>!e.runeStrike?.matched)).toBe(true);
    expect(wrongFamily.map(({runeStrike:_,...event})=>event)).toEqual(hits("dagger","dagger","goblin",seed));
  }
  expect(improved && second).toBe(true);
});
