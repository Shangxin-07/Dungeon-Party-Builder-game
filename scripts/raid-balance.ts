// node --import tsx scripts/raid-balance.ts
// Compare the same late dungeon under different patrol policies. Measure the
// wall before combat, so a breach does not erase next night's defences.
import {heroNames,library} from "../src/content";
import {indexLibrary} from "../src/sim/library";
import {applyKills,newDungeon} from "../src/sim/dungeon";
import {guildNight,projectedBand} from "../src/sim/pressure";
import {autoStart,newTown,defence} from "../src/sim/town";

const ix=indexLibrary(library);
const town=autoStart(ix,newTown(ix,heroNames,4));
town.posts={};
for(const id of ["palisade","gate","watchtower"])town.buildings[id]=ix.building(id).levels.length;
const wall=defence(ix,town);
town.precautions={due:town.dungeon.days,kind:"both"};
const prepared=defence(ix,town);
town.posts={barricade:town.roster.slice(0,3).map(h=>h.id),lookout:[town.roster[3]!.id]};
const staffed=defence(ix,town);
console.log({wall,prepared,staffed});
for(const policy of ["neglect","rotate","source","support","both"]){
  let d=newDungeon(ix);
  d.days=100;
  let solo=0,paired=0,sieges=0,through=0,after=0,damageRisk=0,pastPosts=0,kills=0,estimate=0,misses=0;
  for(let night=0;night<180;night++){
    const m=d.pressure?.pending;
    const targets:number[]=[];
    if(policy==="rotate" && night%2===0)targets.push(1+Math.floor(night/2)%d.floors.length);
    if(m && m.due-d.days===2){
      if(policy==="source"||policy==="both")targets.push(m.floor);
      if(m.allies&&(policy==="support"||policy==="both"))targets.push(m.allies);
    }
    for(const floor of targets){
      d=applyKills(d,{[floor]:3});
      kills+=3;
    }
    if(m && targets.length)estimate=projectedBand(ix,d,m);
    const {dungeon,day,attack}=guildNight(ix,d,true);
    d=dungeon;
    if(!m && d.pressure?.pending)estimate=projectedBand(ix,d,d.pressure.pending);
    if(!attack)continue;
    if(attack.siege)sieges++;
    else if(attack.allies)paired++;
    else solo++;
    through+=Number(day.strength>wall);
    after+=Number(day.strength>prepared);
    pastPosts+=Number(day.strength>staffed);
    damageRisk+=Number(attack.siege&&day.strength>=prepared+6);
    misses+=Number(estimate!==day.strength);
  }
  console.log({policy,kills,solo,paired,sieges,through,after,pastPosts,damageRisk,misses});
}
