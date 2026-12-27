import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {careers} from "../content/classes/careers";
import {STATS} from "../content/types";
import {knownAbilityIds} from "./abilities";
import {runCombat} from "./combat";
import {combatClass} from "./combat/base";
import {baseClasses,createHero,heroSheet} from "./hero";
import {chooseClass,classOptions,gainXp,loseLevels,spendLevelUp,xpForLevel} from "./levels";
import {indexLibrary} from "./library";
import {createRng} from "./rng";
import {exportSave,importSave} from "./save";
import {newTown,autoStart} from "./town";

const ix=indexLibrary(library);
function candidate(id:string){
  const cls=ix.cls(id);
  const parent=Object.keys(cls.requires!.classLevels!)[0]!;
  const hero=createHero(ix,{classId:parent,id:"h",name:"Test"},createRng(1));
  hero.classes={...cls.requires!.classLevels};
  hero.stats={...hero.stats,...cls.requires!.stats};
  hero.alignment="good";
  hero.level=10;
  hero.xp=xpForLevel(ix,10);
  return hero;
}

it.each(careers.map(c=>c.id))("%s requires its trade, base stat and working building",id=>{
  const h=candidate(id), cls=ix.cls(id);
  const option=(built=false)=>classOptions(ix,h,()=>built).find(o=>o.cls.id===id)!;
  expect(baseClasses(ix).some(c=>c.id===id)).toBe(false);
  expect(option().missing).toEqual(["a "+ix.building(cls.requires!.building!).name]);
  expect(option(true).ok).toBe(true);
  h.classes[h.classId]=9;
  const stat=cls.mainStats[0]!;
  h.stats={...h.stats,[stat]:15};
  expect(option(true).missing).toHaveLength(2);
});

it.each([...careers.map(c=>c.id),"paladin","spellblade"])("%s opens at 11 and preserves its milestone through resurrection",id=>{
  const h=candidate(id),rng=createRng(8);
  const row=h.row,gear={...h.equipment};
  const parent=knownAbilityIds(ix,h);
  for(let level=11;level<=15;level++){
    gainXp(ix,h,xpForLevel(ix,level)-h.xp,rng,()=>true);
    chooseClass(ix,h,id,rng,()=>level===11);
    expect(combatClass(ix,h).id).toBe(id);
    const up=h.levelUps[0]!;
    if(level===15)expect(up.offers).toEqual(ix.cls(id).milestones![5]);
    spendLevelUp(ix,h,up.offers[0],up.freeStat?STATS.find(s=>h.stats[s]<30):undefined,rng);
  }
  expect(h.row).toBe(row);
  expect(h.equipment).toEqual(gear);
  expect(knownAbilityIds(ix,h)).toEqual(expect.arrayContaining([...parent,...Object.keys(ix.cls(id).abilities)]));
  const before=heroSheet(ix,h);
  loseLevels(ix,h,2);
  gainXp(ix,h,xpForLevel(ix,15)-h.xp,rng);
  expect(heroSheet(ix,h)).toEqual(before);
});

function fight(id:string,count=1,wounded=false,seed=5){
  const h=candidate(id);
  h.classes[id]=3;
  h.level=13;
  h.hp=heroSheet(ix,h).derived.maxHp;
  h.mana=heroSheet(ix,h).derived.mana;
  const ally=createHero(ix,{classId:"fighter",id:"a",name:"Pell"},createRng(2));
  if(wounded)ally.hp=5;
  return runCombat(ix,[h,ally],Array(count).fill("cinder-hound"),{seed,research:{"cinder-hound":2}}).log;
}
it("a Guardian braces both allies and can weaken a caster",()=>{
  const log=fight("guardian");
  expect(log.filter(e=>e.condition?.id==="braced-line").map(e=>e.target).sort()).toEqual(["a","h"]);
  // Hits can miss and enemies can resist the status.
  expect([1,2,3,4,5].some(seed=>fight("guardian",2,false,seed)
    .some(e=>e.condition?.id==="drained"&&e.cast?.id==="check-the-blade"))).toBe(true);
});
it("a Hospitaller stitches a critical ally before using group healing",()=>{
  const log=fight("hospitaller",1,true);
  expect(log.find(e=>e.actor==="h"&&e.kind==="action")?.cast?.id).toBe("field-stitches");
  expect(log.some(e=>e.target==="a"&&e.condition?.id==="regenerating")).toBe(true);
  expect(log.some(e=>e.cast?.id==="ward-round")).toBe(true);
});
it("an Elementalist exploits studied cold weakness against individuals and groups",()=>{
  for(const n of [1,2]){
    const first=fight("elementalist",n).find(e=>e.actor==="h"&&e.kind==="action");
    expect(first?.cast?.id).toBe(n===1?"ice-shards":"sleet-storm");
  }
});
it("a Dungeon Delver weakens a single foe and dazes groups",()=>{
  expect(fight("dungeon-delver").map(e=>e.condition?.id)).toEqual(expect.arrayContaining(["marked","sundered"]));
  expect(fight("dungeon-delver",2).filter(e=>e.condition?.id==="dazed"&&e.cast?.id==="dust-cloud")).toHaveLength(2);
});
it("the previous Mage perk and new class coexist in a save",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const h=candidate("elementalist");
  h.classes.elementalist=1;
  h.level=11;
  h.perks=["elementalist"];
  t.roster.push(h);
  const saved=importSave(ix,exportSave(t,new Date(0))).roster.at(-1)!;
  expect(ix.perk(saved.perks[0]!).name).toBe("Elemental Affinity");
  expect(combatClass(ix,saved).name).toBe("Elementalist");
  expect(heroSheet(ix,saved).derived.spellPower).toBe(heroSheet(ix,{...saved,perks:[]}).derived.spellPower+4);
});
