import {it,expect} from "vitest";
import {heroNames,library} from "../content";
import {STATS} from "../content/types";
import {runCombat} from "./combat";
import type {ExpeditionResult} from "./expedition";
import {createHero,heroSheet} from "./hero";
import {chooseClass,gainXp,loseLevels,perkPool,spendLevelUp,xpForLevel} from "./levels";
import {indexLibrary} from "./library";
import {createRng} from "./rng";
import {exportSave,importSave} from "./save";
import {newTown,autoStart} from "./town";
import {recogniseReturn} from "./town/distinctions";

const ix=indexLibrary(library);
const fresh=()=>autoStart(ix,newTown(ix,heroNames,4));
const make=(classId:string)=>createHero(ix,{classId,id:"old",name:"Wren"},createRng(7));

it.each(["fighter","mage","cleric","scout"])("%s keeps distinct choices through 50",id=>{
  for(const seed of [1,2,3,4,5]){
    const h=make(id), rng=createRng(seed);
    for(let n=2;n<=50;n++){
      gainXp(ix,h,xpForLevel(ix,n)-h.xp,rng);
      const up=h.levelUps[0]!;
      if(!up.classId)chooseClass(ix,h,id,rng);
      const milestone=ix.cls(id).milestones?.[n];
      expect(new Set(up.offers).size).toBe(milestone?2:3);
      for(const offer of up.offers){
        const p=ix.perk(offer);
        expect(h.perks).not.toContain(offer);
        expect(p.minLevel??2).toBeLessThanOrEqual(n);
        if(p.requiresPerk)expect(h.perks).toContain(p.requiresPerk);
      }
      const stat=up.freeStat?STATS.find(s=>h.stats[s]<30):undefined;
      spendLevelUp(ix,h,up.offers[seed%up.offers.length],stat,rng);
    }
  }
});

it.each(["assassin","frost-mage","paladin","spellblade","guardian","hospitaller","elementalist","dungeon-delver"])("%s gets its own techniques alongside inherited ones",id=>{
  const h=make("fighter"),rng=createRng(6);
  h.classes={...ix.cls(id).requires!.classLevels,[id]:1};
  h.classId=Object.keys(h.classes)[0]!;
  h.level=11;
  h.xp=xpForLevel(ix,11);
  gainXp(ix,h,xpForLevel(ix,12)-h.xp,rng);
  chooseClass(ix,h,id,rng);
  expect(ix.perk(h.levelUps[0]!.offers[0]!).classes).toContain(id);
});

it("stages general and class paths around the level ten milestone",()=>{
  const h=make("fighter");
  h.level=8;
  const pool=()=>perkPool(ix,h).map(p=>p.id);
  expect(pool()).toContain("long-march-1");
  expect(pool()).not.toContain("pit-guard-1");
  h.level=11;
  expect(pool()).toContain("pit-guard-1");
});

it("uses the queued level and requires earlier ranks even for a veteran",()=>{
  const h=make("fighter");
  gainXp(ix,h,xpForLevel(ix,20),createRng(1));
  const pool=()=>perkPool(ix,h).map(p=>p.id);
  expect(pool()).not.toContain("pit-guard-1");
  h.levelUps=[];
  expect(pool()).toContain("pit-guard-1");
  expect(pool()).not.toContain("pit-guard-2");
  h.perks.push("pit-guard-1");
  expect(pool()).toContain("pit-guard-2");
});

it("credits the actual undead killer and surviving rescuers once, including after reload",()=>{
  const t=fresh();
  const fight=runCombat(ix,t.roster,["skeleton"],{seed:5});
  const kill=fight.log.find(e=>e.kind==="killed")!;
  expect(kill.undeadSlain).toBeTruthy();
  const h=t.roster.find(x=>x.id===kill.actor)!;
  const other=t.roster.find(x=>x.id!==h.id)!;
  const prior=heroSheet(ix,h);
  const result={rescued:[{name:"Bram"}],log:[{floor:3,combat:kill},
    {floor:2,combat:{kind:"downed",target:h.id}}]} as unknown as ExpeditionResult;
  recogniseReturn(t,[h,other],result);
  expect(h.distinctions?.map(d=>d.id)).toEqual(["survivor","rescue","undead"]);
  expect(other.distinctions?.map(d=>d.id)).toEqual(["rescue"]);
  expect(heroSheet(ix,h).derived.resist).toBe(prior.derived.resist+1);
  expect(heroSheet(ix,h).skills.medicine).toBe(prior.skills.medicine!+4);
  expect(heroSheet(ix,h).passives).toContainEqual({type:"bonusVsTag",tag:"undead",percent:5});
  const u=importSave(ix,exportSave(t,new Date(0)));
  const back=u.roster.find(x=>x.id===h.id)!;
  u.day++;
  recogniseReturn(u,[back],result);
  expect(back.distinctions).toEqual(h.distinctions);
  expect(u.records[h.id]!.diary).toEqual(t.records[h.id]!.diary);
  const rng=createRng(5);
  gainXp(ix,back,100,rng);
  loseLevels(ix,back,1);
  expect(back.distinctions).toEqual(h.distinctions);
});

it("credits civilian rescues and skips dead crew members",()=>{
  const t=fresh(),[a,b]=t.roster;
  b!.condition="dead";
  recogniseReturn(t,[a!,b!],{log:[],rescued:[]} as unknown as ExpeditionResult,"Kell");
  expect(a!.distinctions?.[0]?.deed).toContain("Kell");
  expect(b!.distinctions).toBeUndefined();
});

it("rejects duplicate distinctions before their bonuses can stack",()=>{
  const t=fresh(),h=t.roster[0]!;
  const d={id:"rescue" as const,day:1,deed:"Helped bring Bram home."};
  h.distinctions=[d,d];
  expect(()=>importSave(ix,exportSave(t,new Date(0)))).toThrow(/invalid distinction/);
});
