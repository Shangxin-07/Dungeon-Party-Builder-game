import {createRng} from "./rng";
import {gainXp,xpForLevel} from "./levels";
import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {indexLibrary} from "./library";
import {autoStart,newTown,repair,upgrade,type TownState} from "./town";
import {buildersWork,refit} from "./town/buildings";
import {branches,choicesFor,refitDays,type Specialisation} from "./town/specialisations";
import {toolRate} from "./town/workshops";
import {gearId,stateFor} from "./equipment";
import {offers,repairBatch,repairPlan} from "./town/forge";
import {studyRate} from "./town/research";
import {healingBonus,xpBonus} from "./town/read";
import {newBody,resurrect,resurrectQuote} from "./town/bodies";
import {exportSave,importSave} from "./save";
import {buildingPlan} from "../ui/town/map/activity";

const ix=indexLibrary(library);
const load=(t:TownState)=>importSave(ix,exportSave(t,new Date(0)));
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,4));
  Object.assign(t.buildings,{blacksmith:2,temple:2,library:2});
  Object.assign(t.materials,{timber:40,"iron-ore":40,"deep-silver":10,"bone-dust":40,"spider-silk":40});
  t.gold=5000;
  return t;
}
function finish(t:TownState){
  for(let i=0;i<10 && t.construction.length;i++) buildersWork(ix,t,new Set());
  expect(t.construction).toHaveLength(0);
  return t;
}
const install=(key:Specialisation,t=guild())=>finish(refit(ix,t,key));

it("uses the shared builders and saves both work and the installed branch",()=>{
  const old=load(guild());
  expect(old.specialisations).toBeUndefined();
  for(const id of ["library","temple","blacksmith"]){
    const choices=choicesFor(id);
    expect(choices).toHaveLength(2);
    for(const key of choices){
      const t=load(refit(ix,old,key));
      expect(t.gold).toBe(old.gold-branches[key].cost);
      for(const [m,n] of Object.entries(branches[key].materials))
        expect(t.materials[m]).toBe(old.materials[m]!-n);
      expect(t.construction[0]?.daysLeft).toBe(refitDays);
      expect(t.specialisations).toBeUndefined();
      expect(buildingPlan(ix,t,id).status).toContain(branches[key].name);
      expect(()=>refit(ix,t,key)).toThrow(/construction/);
      const done=load(finish(t));
      expect(done.specialisations?.[id]).toBe(key);
      expect(done.buildings[id]).toBe(2);
      expect(()=>refit(ix,done,key)).toThrow(/installed/);
    }
  }
});

it("rejects unavailable orders and mismatched saves",()=>{
  const t=guild();
  t.buildings.library=1;
  expect(()=>refit(ix,t,"archive")).toThrow(/level 2/);
  t.buildings.library=2;
  t.damaged.push("library");
  expect(()=>refit(ix,t,"archive")).toThrow(/Repair/);
  t.damaged=[];
  expect(()=>refit(ix,{...t,gold:0},"archive")).toThrow(/gold/);
  expect(()=>refit(ix,{...t,materials:{}},"archive")).toThrow(/Short/);
  expect(()=>load({...t,specialisations:{library:"foundry"}})).toThrow(/specialisation/);
});

it("keeps ordinary smith upgrades and tools, then changes benefits only at handover",()=>{
  const t=install("foundry");
  t.improvedShops=["blacksmith"];
  expect(toolRate(t,"blacksmith")).toBe(2.25);
  expect(toolRate(t,"temple")).toBe(1);
  const higher=finish(upgrade(ix,t,"blacksmith"));
  const next=refit(ix,higher,"armoury");
  expect(toolRate(next,"blacksmith")).toBe(2.25);
  const done=finish(next);
  expect(done.buildings.blacksmith).toBe(3);
  expect(toolRate(done,"blacksmith")).toBe(1.5);
  const item=gearId({...stateFor(ix.item("longsword")),wear:12});
  done.roster[0]!.equipment.weapon=item;
  expect(offers(ix,done,{item}).find(o=>o.action==="Repair")?.gold).toBe(12);
  expect(repairPlan(ix,done).cost).toBe(12);
  expect(repairBatch(ix,done,"worn",12).gold).toBe(done.gold-12);
});

it("switches desk research to expedition XP and suspends benefits during damage",()=>{
  const t=install("archive");
  const h=t.roster[0]!;
  expect(studyRate(ix,h,t)).toBeGreaterThan(0);
  expect(studyRate(ix,h,t)).toBe(studyRate(ix,h)*1.5);
  const next=install("academy",t);
  expect(studyRate(ix,h,next)).toBe(studyRate(ix,h));
  expect(xpBonus(ix,next)).toBe(xpBonus(ix,t)+10);
  next.damaged.push("library");
  expect(xpBonus(ix,next)).toBe(0);
  expect(xpBonus(ix,repair(ix,next,"library"))).toBe(xpBonus(ix,t)+10);
});

it("offers recovery or cheaper resurrection, preserving the cost of a vigil",()=>{
  const t=install("infirmary");
  const hero=t.roster.pop()!;
  gainXp(ix,hero,xpForLevel(ix,6),createRng(5));
  const body=newBody(t,hero,1,1);
  t.bodies.push(body);
  const u=install("sanctuary",t);
  expect(healingBonus(ix,t)).toBe(healingBonus(ix,u)+0.5);
  const terms=resurrectQuote(ix,t,body.id).terms!;
  const price=Math.ceil(terms.gold/2);
  expect(resurrectQuote(ix,u,body.id).terms).toEqual({...terms,gold:price});
  expect(resurrect(ix,u,body.id).gold).toBe(u.gold-price);
  expect(resurrect(ix,u,body.id,true).gold).toBe(u.gold-price-500);
});
