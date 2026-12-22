// Run with node --import tsx scripts/equipment.ts. Match heroes and seeds across loadouts.
import { library } from "../src/content";
import { indexLibrary } from "../src/sim/library";
import { createHero } from "../src/sim/hero";
import { createRng } from "../src/sim/rng";
import { runCombat } from "../src/sim/combat";
import { gearId, stateFor } from "../src/sim/equipment";

const ix=indexLibrary(library);
const sword=stateFor(ix.item("longsword"));
const plate=stateFor(ix.item("plate"));
const sample=200;
const parties=[["skeleton","skeleton"],["cave-troll"],["clinker-golem"]];
const peak=gearId({...sword,quality:4,material:"mithril",rune:"embers"});
const weapons = ["sword","longsword","rapier","halberd","greatsword",
  gearId({...sword,wear:12}), gearId({...sword,quality:2}),
  gearId({...sword,quality:3,material:"silver",rune:"dawn"}),peak];
const armour = ["padded","studded-leather","brigandine","plate",
  gearId({...plate,quality:4,material:"mithril",rune:"renewal"})];
function compare(weapon:string,armor:string) {
  const rates=parties.map(foes=>{
    let wins=0;
    for (let seed=1;seed<=sample;seed++) {
      const h=createHero(ix,{id:"fighter",classId:"fighter",name:"Bram"},createRng(seed));
      h.equipment.weapon=weapon;
      h.equipment.armor=armor;
      if (runCombat(ix,[h],foes,{seed}).winner==="party") wins++;
    }
    return (wins*100/sample).toFixed(1)+"%";
  });
  console.log([ix.item(weapon).name,ix.item(armor).name,...rates].join(" | "));
}
console.log("Weapon | Armour | Two skeletons | Cave troll | Clinker golem");
console.log("--- | --- | ---: | ---: | ---:");
for (const weapon of weapons) compare(weapon,"chainmail");
for (const armor of armour) compare("longsword",armor);
compare(peak,armour[armour.length-1]!);
