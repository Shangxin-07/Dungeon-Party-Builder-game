import {expect,it} from "vitest";
import {heroNames,library} from "../content";
import {forgeable,gearId,qualities} from "./equipment";
import {heroSheet} from "./hero";
import {indexLibrary} from "./library";
import {autoStart,newTown} from "./town";
import {forge,offers} from "./town/forge";

const ix=indexLibrary(library);
const weapons=library.items.filter(i=>i.slot==="weapon" && !i.baseWeapon && forgeable(i));

it.each(weapons)("reforges $id through every grade with the advertised combat gains",weapon=>{
  let town=autoStart(ix,newTown(ix,heroNames,5));
  town.gold=10000;
  town.buildings.blacksmith=3;
  Object.assign(town.materials,{"iron-ore":20,"deep-silver":10,"mithril-ore":5});
  const hero=town.roster[0]!;
  hero.equipment={weapon:gearId({base:weapon.id,quality:0,material:"plain",rune:"none",wear:0})};
  const caster=["staff","iron-staff","wand","mace"].includes(weapon.id);
  for(let q=1;q<qualities.length;q++){
    const h=town.roster[0]!;
    const ref={item:h.equipment.weapon!,heroId:h.id,slot:"weapon"} as const;
    const action="Reforge to "+qualities[q];
    const preview=offers(ix,town,ref).find(o=>o.action===action)!;
    const before=heroSheet(ix,h).derived;
    town=forge(ix,town,ref,action);
    const next=town.roster[0]!;
    expect(next.equipment.weapon).toBe(preview.result);
    if(q===1) expect(preview.result).toBe(weapon.id);
    const after=heroSheet(ix,next).derived;
    expect(after.attack-before.attack).toBe(1);
    expect(after.spellPower-before.spellPower).toBe(caster?1:0);
    expect(after.accuracy-before.accuracy).toBe(q===3 && weapon.tags.some(t=>t==="bow"||t==="crossbow")?1:0);
    expect(after.initiative-before.initiative).toBe(q===3 && weapon.tags.includes("dagger")?1:0);
  }
});

it("keeps spell gains independent of wear, treatment and runes on a commissioned staff",()=>{
  const t=autoStart(ix,newTown(ix,heroNames,5));
  t.buildings.blacksmith=2;
  t.gold=1000;
  Object.assign(t.materials,{"iron-ore":6,"deep-silver":1,"mithril-ore":1});
  const h=t.roster[0]!;
  const item="staff~1~steel~precision~12";
  h.equipment={weapon:item};
  const before=heroSheet(ix,h).derived;
  const result=forge(ix,t,{item,heroId:h.id,slot:"weapon"},"Commission a masterwork");
  const next=result.roster[0]!;
  expect(next.equipment.weapon).toBe("staff~4~steel~precision~0");
  const after=heroSheet(ix,next).derived;
  expect(after.spellPower-before.spellPower).toBe(3);
  expect(after.attack-before.attack).toBe(5);
  expect(after.accuracy).toBe(before.accuracy);
});
