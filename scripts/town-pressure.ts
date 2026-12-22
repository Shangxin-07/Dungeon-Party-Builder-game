// node --import tsx scripts/town-pressure.ts
// Isolate pressure from campaign economics. Refresh the same four novice
// defenders for each fight, vary patrols, and record warnings even on holds.
import {library,heroNames} from "../src/content";
import {indexLibrary} from "../src/sim/library";
import {newDungeon,applyKills} from "../src/sim/dungeon";
import {guildNight} from "../src/sim/pressure";
import {resolveRaid} from "../src/sim/raid";
import {createRng} from "../src/sim/rng";
import {createStarterParty} from "../src/sim/hero";

const ix=indexLibrary(library);
for(const policy of ["idle","shallow","deep","intercept","rotate"]){
  const gaps:number[]=[];
  let warnings=0,waves=0,breaches=0,overruns=0,pressure=0,damage=0;
  for(let seed=1;seed<=40;seed++){
    let d=newDungeon(ix),last=0;
    const rng=createRng(seed);
    const home=createStarterParty(ix,heroNames,rng,["fighter","fighter","mage","cleric"]);
    for(let day=1;day<=100;day++){
      const m=d.pressure?.pending;
      if(day>12&&day%2===0&&policy!=="idle"){
        const floor=policy==="shallow"?1:policy==="deep"?5:
          policy==="intercept"&&m?m.floor:1+(day/2)%5;
        d=applyKills(d,{[floor]:rng.int(9,18)});
      }
      const next=guildNight(ix,d,true);
      d=next.dungeon;
      if(!m&&d.pressure?.pending){
        warnings++;
        if(last)gaps.push(day-last);
        last=day;
      }
      if(day<=12)continue;
      if(next.attack)waves++;
      const {strength,overflow}=next.day;
      pressure+=strength;
      const defence=13+(policy==="intercept"&&next.attack?5:0);
      if(strength<=defence)continue;
      breaches++;
      const raid=resolveRaid(ix,{day,defence,home,level:overflow.level,attack:next.attack,
        strength,climbed:overflow.count,gold:500,targets:["tavern","market"]},rng);
      overruns+=Number(raid.outcome!=="repelled");
      damage+=raid.damaged.length;
    }
  }
  console.log(policy,{warnings:warnings/40,meanGap:gaps.reduce((a,b)=>a+b,0)/gaps.length,
    waves:waves/40,pressure:pressure/40,breaches:breaches/40,overruns:overruns/40,damage:damage/40});
}
