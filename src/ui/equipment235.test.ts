import {createElement as el} from "react";
import {renderToStaticMarkup as render} from "react-dom/server";
import {expect,it} from "vitest";
import {heroNames} from "../content";
import {autoStart,chooseLevelClass,chooseLevelUp,newTown} from "../sim/town";
import {heroSheet} from "../sim/hero";
import {xpForLevel} from "../sim/levels";
import {ix} from "./game";
import {LevelUpPicker} from "./Heroes";
import {weaponChoices} from "./town/gearComparison";
import {WeaponReview} from "./town/WeaponReview";

function guild(level=11,role="fighter"){
  const t=autoStart(ix,newTown(ix,heroNames,5));
  t.gold=500;
  t.buildings.blacksmith=3;
  t.stash=[];
  const h=t.roster[0]!;
  t.party=[h.id];
  h.level=level;
  h.xp=xpForLevel(ix,level);
  h.classId=role;
  h.classes={[role]:level};
  h.equipment={weapon:role==="mage"?"staff~2~plain~none~0":"sword"};
  return {t,h};
}

it("compares a veteran's starter sword without needing a floor warning or spending gold",()=>{
  const {t,h}=guild();
  const before=structuredClone(t);
  const [best]=weaponChoices(ix,t,h);
  expect(best).toMatchObject({id:"greatsword",gold:175,trade:true,lost:["Disarm"],gained:["Cleave"]});
  const card=render(el(WeaponReview,{town:t,act:()=>{}}));
  expect(card).toContain("Lose · Disarm");
  expect(card).toContain("Attack +6");
  expect(card).toContain("325 gold left");
  expect(t).toEqual(before);
  const changed=best!.apply(t);
  expect(changed.gold).toBe(325);
  expect(changed.stash).toContain("sword");
  expect(changed.roster[0]!.equipment.weapon).toBe("greatsword");
});

it("uses a cheaper affordable alternative and shows the actual shortfall when none fit",()=>{
  const {t,h}=guild(10);
  t.gold=70;
  expect(weaponChoices(ix,t,h)[0]).toMatchObject({id:"iron-sword",gold:70});
  t.gold=12;
  const card=render(el(WeaponReview,{town:t,act:()=>{}}));
  expect(card).toContain("Short 58 gold");
  expect(card).toContain("disabled");
  t.damaged=["blacksmith"];
  expect(weaponChoices(ix,t,h)).toEqual([]);
});

it("prioritises actual spell power for a Fine Staff and preserves it in stores",()=>{
  const {t,h}=guild(12,"mage");
  t.stash=["staff","staff","iron-sword","leather-armor","wand~2~plain~none~0","wand~2~plain~none~0"];
  const choices=weaponChoices(ix,t,h);
  expect(choices.map(c=>c.id)).toEqual(["wand~2~plain~none~0","iron-staff"]);
  const staff=choices[1]!;
  expect(staff.changes.find(c=>c.key==="spellPower")?.delta).toBe(2);
  expect(staff.changes.find(c=>c.key==="attack")).toBeUndefined();
  const next=staff.apply(t);
  expect(next.stash).toContain("staff~2~plain~none~0");
  expect(heroSheet(ix,next.roster[0]!).derived.spellPower).toBe(heroSheet(ix,h).derived.spellPower+2);
});

it("rechecks scarce stores and does not recommend replacing a worn weapon with its repaired twin",()=>{
  const {t,h}=guild();
  h.equipment.weapon="iron-sword~1~plain~none~12";
  t.stash=["iron-sword"];
  t.buildings.blacksmith=0;
  expect(weaponChoices(ix,t,h)).toEqual([]);
  t.stash.push("silver-sword");
  const [choice]=weaponChoices(ix,t,h);
  expect(choice).toMatchObject({id:"silver-sword",gold:0});
  const next=choice!.apply(t);
  expect(next.gold).toBe(t.gold);
  expect(next.stash).not.toContain("silver-sword");
  expect(weaponChoices(ix,next,next.roster[0]!)).toEqual([]);
});

it.each([11,12])("finishes a real exhausted perk pool at level %i and records only the outstanding choice",level=>{
  const {t,h}=guild(level);
  h.classes={fighter:level-1};
  h.perks=ix.lib.perks.map(p=>p.id);
  const freeStat=level===12;
  h.levelUps=[{level,offers:[],freeStat}];
  const allocated=chooseLevelClass(ix,t,h.id,"fighter");
  const current=allocated.roster[0]!;
  expect(current.levelUps[0]?.offers).toEqual([]);
  const card=render(el(LevelUpPicker,{hero:current,town:allocated,act:()=>{}}));
  expect(card).not.toMatch(/Learn it|Pick a perk|radiogroup/);
  expect(card).toContain(freeStat?"Apply point":"Finish level");
  if(freeStat)expect(()=>chooseLevelUp(ix,allocated,h.id,undefined)).toThrow(/free point/);
  const result=chooseLevelUp(ix,allocated,h.id,undefined,freeStat?"END":undefined).roster[0]!;
  expect(result.levelUps).toEqual([]);
  expect(result.past?.at(-1)?.level).toBe(level);
  expect(result.stats.END).toBe(current.stats.END+Number(freeStat));
  expect(result.perks).toEqual(h.perks);
});

it("finds the best stored weapon in full stores and leaves unique equipment alone until approved",()=>{
  const {t,h}=guild(10);
  t.stash=ix.lib.items.filter(i=>i.slot==="weapon").map(i=>i.id);
  h.equipment.weapon="sword~2~plain~precision~0";
  const before=structuredClone(t);
  const options=weaponChoices(ix,t,h);
  expect(options).toHaveLength(1);
  expect(options[0]).toMatchObject({gold:0,trade:true});
  expect(options[0]!.changes.some(c=>c.key==="accuracy"&&c.delta<0)).toBe(true);
  expect(t).toEqual(before);
  expect(options[0]!.apply(t).stash).toContain(h.equipment.weapon);
});

it("keeps a milestone perk separate from a queued free point",()=>{
  const {t,h}=guild(10);
  h.classes={fighter:9};
  h.levelUps=[{level:10,offers:[],freeStat:false},{level:11,offers:[],freeStat:false},
    {level:12,offers:[],freeStat:true}];
  const allocated=chooseLevelClass(ix,t,h.id,"fighter");
  const card=render(el(LevelUpPicker,{hero:allocated.roster[0]!,town:allocated,act:()=>{}}));
  expect(card).toContain("Milestone perk");
  expect(card).toContain("Learn it");
  expect(card).not.toContain("stat-point");
});
