import {expect,it} from "vitest";
import {heroNames,library} from "../../content";
import {indexLibrary} from "../../sim/library";
import {autoStart,newTown} from "../../sim/town";
import {heroSheet} from "../../sim/hero";
import {attackLine,gearChanges,gearOptions,previewGear} from "./gearComparison";

const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,5));
  t.gold=3000;
  t.materials["iron-ore"]=20;
  t.buildings.blacksmith=3;
  const h=t.roster[0]!;
  h.equipment.weapon="sword~1~plain~precision~6";
  h.equipment.armor="chainmail~1~silver~none~0";
  t.stash=["staff","short-bow","leather-armor","ring-focus"];
  return {t,h};
}

it("matches every offered transaction without spending gold or touching inventory during inspection",()=>{
  const {t,h}=guild();
  const original=structuredClone(t);
  for(const slot of ["weapon","offhand","armor","accessory"] as const){
    for(const choice of gearOptions(ix,t,h,slot)){
      const after=previewGear(t,h,slot,choice);
      if(!choice.blocked){
        const applied=choice.apply(t);
        expect(applied.roster[0]).toEqual(after);
        expect(t.gold-applied.gold).toBe(choice.gold);
      }
    }
  }
  expect(t).toEqual(original);
});
it("distinguishes repair, lost bonuses and preferences from increases to spell power",()=>{
  const {t,h}=guild();
  h.likes="staff";h.morale=45;
  const offer=gearOptions(ix,t,h,"weapon").find(o=>o.label==="Equip · Staff")!;
  const after=previewGear(t,h,"weapon",offer);
  const rows=gearChanges(ix,h,after,"weapon");
  expect(rows.find(x=>x.key==="attack")?.repair).toBe(heroSheet(ix,h).derived.attack+1);
  expect(rows.find(x=>x.key==="accuracy")!.delta).toBeLessThan(0);
  expect(rows.find(x=>x.key==="spellPower")!.delta).toBeGreaterThan(0);
  expect(rows.find(x=>x.key.startsWith("Gear morale"))!.delta).toBeGreaterThan(0);
  const armor=gearOptions(ix,t,h,"armor").find(o=>o.label.startsWith("Equip"))!;
  expect(gearChanges(ix,h,previewGear(t,h,"armor",armor),"armor")).toContainEqual(expect.objectContaining({key:"cold resist %",delta:-25}));
});
it("shows the scout moving back and losing a second blow while a shield follows the current rules",()=>{
  const {t,h}=guild();
  h.classId="scout";h.classes={scout:1};h.row="front";h.manualRow=false;
  h.equipment.offhand="dagger";
  const bow=gearOptions(ix,t,h,"weapon").find(o=>o.label==="Equip · Short Bow")!;
  const after=previewGear(t,h,"weapon",bow);
  expect(after.row).toBe("back");
  expect(after.equipment.offhand).toBeUndefined();
  expect(gearChanges(ix,h,after,"weapon").find(x=>x.key==="Second blow max")!.delta).toBeLessThan(0);
  h.equipment.offhand="wooden-shield";
  expect(previewGear(t,h,"weapon",bow).equipment.offhand).toBe("wooden-shield");
});
it("previews unaffordable purchases and offline repairs but blocks committing them",()=>{
  const {t,h}=guild();
  t.gold=0;
  const buy=gearOptions(ix,t,h,"weapon").find(d=>d.label.startsWith("Buy"))!;
  expect(buy.blocked).toMatch(/Short/);
  expect(previewGear(t,h,"weapon",buy).equipment.weapon).not.toEqual(h.equipment.weapon);
  expect(()=>buy.apply(t)).toThrow();
  t.damaged=["blacksmith"];
  expect(gearOptions(ix,t,h,"weapon").find(d=>d.label==="Repair")?.blocked).toMatch(/Blacksmith/);
});

it("explains why Iolo trades a +3 mace for a +2 sling and gains one attack",()=>{
  const {t,h}=guild();
  h.stats={...h.stats,STR:11,DEX:13,PER:12};
  h.equipment={weapon:"mace"};
  t.stash=["sling"];
  const choice=gearOptions(ix,t,h,"weapon").find(o=>o.label==="Equip · Sling")!;
  const after=previewGear(t,h,"weapon",choice);
  expect(attackLine(ix,h)).toBe("STR 11 + 3 (Mace) = 14");
  expect(attackLine(ix,after)).toBe("DEX 13 and PER 12 average to 12.5, rounded to 13 + 2 (Sling) = 15");
  expect(gearChanges(ix,h,after,"weapon")).toContainEqual(expect.objectContaining({key:"attack",delta:1}));
});
