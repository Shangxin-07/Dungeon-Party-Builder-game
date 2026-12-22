// node --import tsx scripts/siege.ts
// Replay identical late attacks, varying only preparation and staffing.
import {heroNames,library} from "../src/content";
import {STATS} from "../src/content/types";
import {indexLibrary} from "../src/sim/library";
import {createStarterParty,heroSheet} from "../src/sim/hero";
import {chooseClass,gainXp,spendLevelUp,xpForLevel} from "../src/sim/levels";
import {createRng} from "../src/sim/rng";
import {resolveRaid,verdict} from "../src/sim/raid";
import {bandPower} from "../src/sim/pressure";
import {applyKills,newDungeon} from "../src/sim/dungeon";

const ix=indexLibrary(library);
for(const siege of [false,true]){
  const counts:Record<string,Record<string,number>>={};
  for(let seed=1;seed<=100;seed++){
    const rng=createRng(seed);
    const heroes=createStarterParty(ix,heroNames,rng,["fighter","fighter","mage","cleric"]);
    for(const h of heroes){
      gainXp(ix,h,xpForLevel(ix,5),rng);
      while(h.levelUps.length){
        const u=h.levelUps[0]!;
        if(!u.classId)chooseClass(ix,h,h.classId,rng);
        spendLevelUp(ix,h,u.wants??u.offers[0],u.freeStat?[...ix.cls(h.classId).mainStats,...STATS].find(s=>h.stats[s]<30):undefined,rng);
      }
      const sheet=heroSheet(ix,h);
      h.hp=sheet.derived.maxHp;
      h.mana=sheet.derived.mana;
    }
    const d=newDungeon(ix),floor=seed%5+1;
    d.days=100;
    for(const f of d.floors)f.population=30;
    const attack={floor,due:100,siege,allies:siege?1+floor%5:undefined};
    for(const policy of ["empty","home","brace","both","patrol","patrol+both"]){
      const strength=bandPower(policy.startsWith("patrol")?applyKills(d,{[floor]:3}):d,attack);
      const defence=19+(policy.endsWith("both")?11:policy==="brace"?5:0);
      const r=resolveRaid(ix,{day:101,strength,attack,defence,climbed:8,level:Math.min(floor,3),
        home:policy==="empty"?[]:heroes,targets:["market","gate"],gold:500},createRng(seed+101));
      const tally=counts[policy]??={};
      const result=verdict(r);
      tally[result]=(tally[result]??0)+1;
    }
  }
  console.log(siege?"Siege":"Ordinary",counts);
}
