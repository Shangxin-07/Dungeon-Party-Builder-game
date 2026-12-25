import {it,expect} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {library,heroNames} from "../content";
import {ClassList,LevelUpPicker} from "../ui/Heroes";
import {indexLibrary} from "./library";
import {createHero,heroSheet} from "./hero";
import {createRng} from "./rng";
import {experienceRate,practiceBonus} from "./progression";
import {chooseClass,gainXp,loseLevels,perkPool,spendLevelUp,xpForLevel} from "./levels";
import {combatStyle} from "./combat/base";
import {type Fighter} from "./combat";
import {getAi,type BattleView} from "./ai";
import {autoStart,newTown} from "./town";
import {assignPost,workPosts} from "./town/posts";
import {expeditionMentor,tripXp} from "./town/homecoming";
import {exportSave,importSave} from "./save";

const ix=indexLibrary(library);
const fresh=()=>autoStart(ix,newTown(ix,heroNames,4));
const hero=(classId="fighter")=>createHero(ix,{id:"t",name:"Tester",classId},createRng(1));

it("keeps floor-level XP stable, limits catch-up and retains veteran rewards",()=>{
  expect([experienceRate(1,5),experienceRate(2,3),experienceRate(5,5),
    experienceRate(7,5),experienceRate(8,5),experienceRate(50,1)]).toEqual([120,110,100,100,95,75]);
});
it("uses actual capped gains and restores the supporting stat exactly once",()=>{
  const h=hero(),rng=createRng(3);
  h.stats={...h.stats,STR:30,END:30};
  const dex=h.stats.DEX;
  gainXp(ix,h,100,rng);
  const up=h.levelUps[0]!;
  if(!up.classId)chooseClass(ix,h,"fighter",rng);
  expect(up.gains).toEqual({DEX:1});
  spendLevelUp(ix,h,up.offers[0],undefined,rng);
  loseLevels(ix,h,1);
  expect(h.stats.DEX).toBe(dex);
  gainXp(ix,h,100,rng);
  expect(h.stats.DEX).toBe(dex+1);
});
it("reserves a class choice without leaking milestone perks into ordinary offers",()=>{
  for(let i=0;i<20;i++){
    const h=hero(),rng=createRng(i);
    h.classes.fighter=2;h.level=2;
    gainXp(ix,h,xpForLevel(ix,3),rng);
    const up=h.levelUps[0]!;
    if(!up.classId)chooseClass(ix,h,"fighter",rng);
    expect(new Set(up.offers).size).toBe(3);
    expect(ix.perk(up.offers[0]!).classes).toContain("fighter");
  }
});
it.each(["paladin","spellblade","frost-mage","assassin"])("opens meaningful choices for %s",id=>{
  const cls=ix.cls(id),h=hero(),rng=createRng(5);
  h.classes={...cls.requires!.classLevels,[id]:4};
  h.level=Object.values(h.classes).reduce((a,b)=>a+b,0);
  h.classId=Object.keys(h.classes)[0]!;
  expect(combatStyle(ix,h)).toBe(cls.ai);
  const pool=perkPool(ix,h,id);
  expect(pool.some(p=>ix.perk(p.id).classes.length>0)).toBe(true);
  gainXp(ix,h,xpForLevel(ix,h.level+1),rng);
  chooseClass(ix,h,id,rng);
  const choices=h.levelUps[0]!.offers;
  expect(choices).toHaveLength(2);
  expect(pool.some(p=>choices.includes(p.id))).toBe(false);
});
it("spends a fighter's own healing item only when no other healer is standing",()=>{
  const self={uid:"a",heroId:"a",side:"party",state:"up",pack:["healing-potion"],hp:30,derived:{maxHp:30},abilities:[]};
  const medic={uid:"b",state:"downed",abilities:["prayer"]};
  const view={ix,self,allies:[self,medic],abilities:()=>[{id:"attack",tags:[]}],targets:()=>[]} as unknown as BattleView;
  expect(getAi("fighter")(view)).toEqual({kind:"item",item:"healing-potion",target:"b"});
  const backup={...self,uid:"c",heroId:"c",abilities:["mend"]} as Fighter;
  expect(getAi("fighter")({...view,allies:[...view.allies,backup]})).toEqual({kind:"wait"});
});
it("counts only worked shifts, caps practice and keeps it on reload",()=>{
  const t=fresh(),id=t.roster[0]!.id;
  const u=assignPost(ix,t,id,"lookout");
  const h=u.roster[0]!,before=heroSheet(ix,h).skills.scouting!;
  workPosts(ix,u,new Set([id]));
  expect(h.practice).toBeUndefined();
  for(let i=0;i<35;i++){u.day++;workPosts(ix,u,new Set());}
  const v=importSave(ix,exportSave(u,new Date(0)));
  expect(v.roster[0]!.practice?.scouting).toBe(30);
  expect(heroSheet(ix,v.roster[0]!).skills.scouting).toBe(before+practiceBonus(30));
});
it("limits coaching to three returns and pauses it when the workplace is damaged",()=>{
  const t=fresh(),h=t.roster[0]!,veteran=hero(h.classId);
  veteran.level=8;
  t.buildings["guild-hall"]=1;
  t.settlement={retired:[{hero:veteran,role:"Advisor",day:1}],called:[],wallets:{},visits:0};
  t.damaged.push("guild-hall");
  expect(expeditionMentor(t,h)).toBeUndefined();
  t.damaged=[];
  const trip={party:[h],deepestFloor:1,kills:[]} as unknown as Parameters<typeof tripXp>[2];
  expect(Array.from({length:4},()=>tripXp(ix,t,trip).xp[h.id])).toEqual([11,11,11,10]);
  expect(t.records[h.id]!.lessons).toBe(3);
});
it("shows the upcoming specialisation and real class-level gains",()=>{
  const town=fresh(),h=hero();
  h.stats={...h.stats,INT:13};
  gainXp(ix,h,100,createRng(5));
  expect(renderToStaticMarkup(createElement(ClassList,{hero:h,town}))).toContain("Iron Hide");
  const html=renderToStaticMarkup(createElement(LevelUpPicker,{town,hero:h,act:()=>{}}));
  expect(html).toContain("+5 max HP");
  expect(html).toContain("Spellblade");
});
