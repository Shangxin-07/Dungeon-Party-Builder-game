import {expect,it} from "vitest";
import {createHero,heroSheet,type ModifierSource} from "../sim/hero";
import {chooseClass,classOptions,spendLevelUp} from "../sim/levels";
import {createRng} from "../sim/rng";
import {ix} from "./game";
import {attributeGroups} from "./Attributes";
import {abilityMath,classPreview,perkPreview,growthChanges} from "./progressionPreview";

const fighter=()=>createHero(ix,{id:"hero",name:"Test",classId:"fighter"},createRng(7));

it("attributes name each source without changing the calculation",()=>{
  const h=fighter();
  h.equipment={weapon:"mace"};
  h.fatigue=40;
  h.practice={medicine:10};
  h.lessons=["initiative"];
  h.backstory="grave-digger";
  h.stats={...h.stats,END:30};
  const trace:ModifierSource[]=[];
  const sheet=heroSheet(ix,h,trace);
  expect(trace.map(m=>m.effect)).toEqual(sheet.passives);
  const entries=attributeGroups(h).flat();
  const entry=(k:string)=>entries.find(e=>e.key===k)!;
  expect(entry("END").value).toBe(30);
  expect(entry("initiative").changes).toContain("+1 · Lesson");
  expect(entry("attack").changes).toContain("+3 · Mace");
  expect(entry("accuracy").changes).toContain("-2 · tired");
  expect(entry("medicine").changes).toContain("+2 · Practice");
  for(const e of entries) {
    const total=e.changes.reduce((n,s)=>n+parseFloat(s),e.base);
    expect(e.value).toBe(Math.min(e.key==="END"?30:e.key in sheet.skills?100:Infinity,Math.round(total)));
  }
});

it("previews a capped class, milestone and free point without spending them",()=>{
  const h=fighter();
  h.classes={fighter:4};
  h.level=5;
  h.levelUps=[{level:5,freeStat:true,offers:[]}];
  h.stats={...h.stats,STR:30,END:30,DEX:12};
  const before=structuredClone(h);
  const preview=classPreview(h,classOptions(ix,h).find(o=>o.cls.id==="fighter")!);
  expect(h).toEqual(before);
  expect(preview.stats.DEX).toBe(13);
  expect(growthChanges(h,preview)).toContain("DEX base 12 → 13");
  chooseClass(ix,h,"fighter",createRng(5));
  expect(heroSheet(ix,preview)).toEqual(heroSheet(ix,h));
  const perk=h.levelUps[0]!.offers[0]!;
  const learned=perkPreview(h,perk,"DEX");
  expect(h.perks).not.toContain(perk);
  spendLevelUp(ix,h,perk,"DEX",createRng(5));
  expect(heroSheet(ix,learned)).toEqual(heroSheet(ix,h));
});

it("distinguishes weapon rolls, mixed hits and scaled healing",()=>{
  expect(abilityMath(ix.ability("power-strike"),14,14)[0]).toContain("11–21 per hit");
  expect(abilityMath(ix.ability("holy-strike"),14,14)).toHaveLength(2);
  expect(abilityMath(ix.ability("prayer"),14,14)[0]).toContain("up to 14 HP");
  expect(abilityMath(ix.ability("flame-wave"),14,14)[0]).toContain("6 base fire damage per target");
});
