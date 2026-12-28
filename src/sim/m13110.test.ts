import {expect,it} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {heroNames,library} from "../content";
import {gearOptions,previewGear} from "../ui/town/gearComparison";
import {MaterialPreview} from "../ui/town/MaterialPreview";
import {indexLibrary} from "./library";
import {forgeable,gearId,qualities,stateFor} from "./equipment";
import {fits,fittings,spellWeapon} from "./fittings";
import {cantOffhand,heroSheet} from "./hero";
import {autoStart,newTown} from "./town";
import {forge,offers,wearGear} from "./town/forge";
import {exportSave,importSave} from "./save";

const ix=indexLibrary(library);
function guild(){
  const t=autoStart(ix,newTown(ix,heroNames,5));
  t.gold=4000;
  t.buildings.blacksmith=3;
  for(const f of fittings)for(const id of Object.keys(f.cost))t.materials[id]=10;
  return t;
}

it.each(fittings)("previews and applies $id once, including drawbacks and costs",f=>{
  const t=guild(),h=t.roster[0]!;
  const base=f.slot==="accessory"?"quickstep":f.slot==="armor"?"plate":f.magic?"staff":"sword";
  h.equipment[f.slot]=base;
  const option=gearOptions(ix,t,h,f.slot).find(o=>o.label==="Fit · "+f.name)!;
  const preview=previewGear(t,h,f.slot,option);
  expect(option.blocked).toBeUndefined();
  const result=option.apply(t);
  expect(result.roster[0]).toEqual(preview);
  expect(result.gold).toBe(t.gold-f.gold);
  for(const [id,n] of Object.entries(f.cost))expect(result.materials[id]).toBe(10-n);
  const before=heroSheet(ix,h),after=heroSheet(ix,preview);
  for(const p of f.effects){
    if(p.type==="modifySkill")expect(after.skills[p.skill]!-before.skills[p.skill]!).toBe(p.amount);
    if(p.type==="modifyStat"&&p.stat in after.derived){
      const key=p.stat as keyof typeof after.derived;
      expect(after.derived[key]-before.derived[key]).toBe(p.amount);
    }
    if(p.type==="resist")expect(after.passives).toContainEqual(p);
  }
  expect(()=>option.apply(result)).toThrow(/no longer available/);
  expect(importSave(ix,exportSave(result,new Date(0))).roster[0]!.equipment).toEqual(preview.equipment);
});

it("keeps every primary quality increase under every compatible fitting",()=>{
  for(const raw of library.items.filter(i=>forgeable(i)&&!i.baseWeapon)){
    for(const f of fittings.filter(f=>fits(raw,f))){
      const stats=raw.slot==="armor"?["armor"]:spellWeapon(raw)?["attack","spellPower"]:["attack"];
      for(const key of stats){
        const scores=qualities.map((_,quality)=>{
          const item=ix.item(gearId({...stateFor(raw),material:f.id,quality}));
          return item.passives!.reduce((total,p)=>total+(p.type==="modifyStat"&&p.stat===key?p.amount:0),0);
        });
        scores.slice(1).forEach((v,i)=>expect(v-scores[i]!).toBe(1));
      }
    }
  }
});

it("allows only one fitting, preserves runes, resets wear and keeps accessories out of maintenance",()=>{
  const t=guild(),hero=t.roster[0]!;
  hero.equipment.accessory="ring-focus~1~assayer~none~0";
  hero.equipment.weapon="staff~2~swift~precision~6";
  const ref={heroId:hero.id,item:hero.equipment.weapon,slot:"weapon"} as const;
  const deal=offers(ix,t,ref).find(o=>o.action==="Fit · Channelled")!;
  expect(deal.replaces).toBe("Swift");
  const after=forge(ix,t,ref,deal.action).roster[0]!;
  expect(after.equipment.weapon).toBe("staff~2~channelled~precision~0");
  wearGear(ix,after);
  expect(after.equipment.accessory).toBe(hero.equipment.accessory);
  expect(after.equipment.weapon).toBe("staff~2~channelled~precision~1");
  for(const id of ["ring-focus~2~assayer~none~0","sword~1~channelled~none~0","staff~1~weighted~none~0",
    "quickstep~1~iron~none~0","plate~1~swift~none~0","quickstep~1~medic~none~1"])
    expect(()=>ix.item(id)).toThrow();
});

it("warns before spending a gate's repair or upgrade stock, without reserving it",()=>{
  const town=guild();
  town.dungeon.stones[2]={level:2,day:1,setting:"shut",strain:0,damaged:false,stone:"test"};
  const cost={"iron-bands":2,"deep-silver":1};
  const view=()=>renderToStaticMarkup(createElement(MaterialPreview,{town,cost}));
  expect(view()).not.toContain("Gate 2");
  town.materials={"iron-bands":4,"deep-silver":2};
  expect(view()).toContain("Gate 2 needs 3 for a future repair");
  expect(view()).toContain("Gate 2 needs 2 to reach level 3");
  town.stash=["plate"];
  expect(forge(ix,{...town,materials:{...town.materials,"iron-ore":3}},{item:"plate"},"Fit · Riveted").materials["iron-bands"]).toBe(2);
});

it("cannot bypass handling costs by fitting a stored dagger and moving it off hand",()=>{
  const hero=guild().roster[0]!;
  hero.classes={scout:1};
  hero.equipment.weapon="sword";
  expect(cantOffhand(ix,hero,"dagger")).toBeUndefined();
  expect(cantOffhand(ix,hero,"dagger~1~weighted~none~0")).toMatch(/main hand/);
});
