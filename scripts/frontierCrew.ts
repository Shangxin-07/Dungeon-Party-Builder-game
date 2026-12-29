import {STATS} from "../src/content/types";
import {frontier} from "../src/sim/frontier";
import type {Index} from "../src/sim/library";
import {heroNames} from "../src/content";
import {createStarterParty,heroSheet} from "../src/sim/hero";
import type {Rng} from "../src/sim/rng";
import {chooseClass,gainXp,spendLevelUp,xpForLevel} from "../src/sim/levels";
import {gearId,stateFor} from "../src/sim/equipment";

// Shared with the M11 frontier benchmark. A fixed kit level isolates training.
export function frontierCrew(ix:Index, rng:Rng, size:number, level:number, mode:string, kitLevel=level) {
  const quality=frontier(kitLevel).quality;
  const crew=createStarterParty(ix,heroNames,rng,["fighter","cleric","scout",mode==="melee"?"fighter":mode==="healer"?"cleric":"mage","fighter","cleric","mage","scout","fighter","mage","cleric","scout"].slice(0,size));
  for(const h of crew){
    gainXp(ix,h,xpForLevel(ix,level),rng);
    while(h.levelUps.length){
      const u=h.levelUps[0]!;
      if(!u.classId)chooseClass(ix,h,h.classId,rng);
      spendLevelUp(ix,h,u.wants??u.offers[0],u.freeStat?[...ix.cls(h.classId).mainStats,...STATS].find(s=>h.stats[s]<30):undefined,rng);
    }
    if(mode!=="light"){
      if(kitLevel>=5)h.equipment.armor??="padded";
      for(const slot of ["weapon","armor"] as const){
        const id=h.equipment[slot];
        if(id&&quality>1)h.equipment[slot]=gearId({...stateFor(ix.item(id)),quality,...(kitLevel>=7?{material:slot==="armor"?"prism":"steel"}:{})});
      }
      h.pack.push("healing-potion");
    }
    // Keep the seed, class, stats and equipment fixed for the brooch comparison.
    if(mode==="heir" && h===crew[0])
      h.inherited={name:"Family brooch",bonus:"attack",day:1,trips:0,kills:0};
    const d=heroSheet(ix,h).derived;
    h.hp=d.maxHp;h.mana=d.mana;
  }
  return crew;
}
