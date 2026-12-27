import {expect,it} from "vitest";
import {heroNames} from "../content";
import {combatClass,combatStyle} from "../sim/combat/base";
import {createHero,heroSheet} from "../sim/hero";
import {classOptions,chooseClass,xpForLevel} from "../sim/levels";
import {createRng} from "../sim/rng";
import {autoStart,newTown,xpBonus} from "../sim/town";
import {expeditionRate,tripXp} from "../sim/town/homecoming";
import {ix} from "./game";
import {classPreview,milestoneDelay,newClassAbilities,xpOutlook} from "./progressionPreview";

function fighter(depth=4) {
  const h=createHero(ix,{id:"career",name:"Pell",classId:"fighter"},createRng(7));
  h.classes={fighter:depth};
  h.stats={...h.stats,INT:15};
  h.level=depth+1;
  h.xp=xpForLevel(ix,h.level);
  h.levelUps=[{level:h.level,offers:[],freeStat:false}];
  return h;
}
const option=(h:ReturnType<typeof fighter>,id:string)=>classOptions(ix,h,()=>true).find(o=>o.cls.id===id)!;

it("shows only remaining XP thresholds through the cap",()=>{
  const h=fighter();
  for(let level=1;level<=ix.lib.levels.maxLevel;level++){
    h.level=level;
    h.xp=xpForLevel(ix,level)+1;
    const rows=xpOutlook(h);
    expect(rows.length).toBe(Math.min(3,ix.lib.levels.maxLevel-level));
    for(const row of rows){
      expect(row.remaining).toBeGreaterThan(0);
      expect(h.xp+row.remaining).toBe(xpForLevel(ix,row.level));
    }
  }
});

it("a detour defers the primary milestone and credits already earned levels",()=>{
  const h=fighter();
  const mage=option(h,"mage");
  expect(milestoneDelay(h,option(h,"fighter"))).toBeUndefined();
  expect(milestoneDelay(h,mage)).toMatchObject({earliest:5,later:6,remaining:599});
  h.level=6;
  h.xp=xpForLevel(ix,6);
  h.levelUps.push({level:6,offers:[],freeStat:true});
  expect(milestoneDelay(h,mage)?.remaining).toBe(0);
  const last=fighter(49);
  expect(milestoneDelay(last,option(last,"mage"))).toMatchObject({earliest:50,later:undefined});
});

it.each([0,1,2])("previews the actual class and combat style with %i prior mage levels",depth=>{
  const h=fighter(2);
  if(depth)h.classes={fighter:2,mage:depth};
  h.level+=depth;
  h.levelUps[0]!.level=h.level;
  const next=classPreview(h,option(h,"mage"));
  expect(next.classId).toBe(depth===2?"mage":"fighter");
  chooseClass(ix,h,"mage",createRng(5));
  expect(combatStyle(ix,next)).toBe(combatStyle(ix,h));
  expect(heroSheet(ix,next)).toEqual(heroSheet(ix,h));
});

it("a Paladin takes over tactics while the main class stays Fighter",()=>{
  const h=fighter(5);
  h.classes={fighter:5,cleric:5};
  h.alignment="good";
  h.stats={...h.stats,STR:15,WIL:15};
  const next=classPreview(h,option(h,"paladin"));
  expect(next.classId).toBe("fighter");
  expect(combatClass(ix,next).id).toBe("paladin");
  expect(combatStyle(ix,next)).toBe("healer");
});

it("only Blizzard is new when a veteran Mage takes Frost Mage",()=>{
  const h=fighter();
  h.classes={mage:10};
  h.classId="mage";
  expect(newClassAbilities(h,"frost-mage",1).map(a=>a.id)).toEqual(["blizzard"]);
});

it("applies the Library before depth and coaching, using actual depth",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,4));
  const h=t.roster[0]!;
  const teacher=structuredClone(h);
  teacher.level=8;
  t.buildings["guild-hall"]=1;
  t.buildings.library=1;
  t.settlement={retired:[{hero:teacher,role:"Advisor",day:1}],called:[],wallets:{},visits:0};
  expect(xpBonus(ix,t)).toBe(10);
  expect(expeditionRate(t,h,1).rate).toBe(110);
  expect(expeditionRate(t,h,3).rate).toBe(130);
  expect(t.records[h.id]!.lessons??0).toBe(0);
  const trip={party:[h],deepestFloor:3,kills:[]} as unknown as Parameters<typeof tripXp>[2];
  expect(tripXp(ix,t,trip).xp[h.id]).toBe(43);
});
