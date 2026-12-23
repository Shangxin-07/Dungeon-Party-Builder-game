import {fatigueCost} from "../src/sim/fatigue";
import {STATS} from "../src/content/types";
// node --import tsx scripts/frontier.ts 100 new,familiar,light,melee,heir,healer 1,2,3,4,5
import {frontier} from "../src/sim/frontier";
import {library,heroNames} from "../src/content";
import {indexLibrary} from "../src/sim/library";
import {createStarterParty,heroSheet} from "../src/sim/hero";
import {createRng} from "../src/sim/rng";
import {chooseClass,gainXp,spendLevelUp,xpForLevel} from "../src/sim/levels";
import {gearId,stateFor} from "../src/sim/equipment";
import {DEFAULT_ORDERS,runExpedition} from "../src/sim/expedition";

const ix=indexLibrary(library),runs=Number(process.argv[2]??100);
const modes=(process.argv[3]??"new,familiar,light,melee").split(",");
const floors=(process.argv[4]??"1,2,3,4,5").split(",").map(Number);
console.log("scenario floor level runs returned retreat death wipe holed avgDays avgFatigue idleDaysPerTrip meanNonKeptHaul");
for(const mode of modes)for(const floor of floors){
  const veteran=mode==="familiar";
  const level=Math.max(1,floor)+(veteran?2:0);
  const count={returned:0,retreated:0,wiped:0,holed:0,death:0};
  let haul=0, days=0, fatigue=0, idle=0, day=0;
  const teams=[{load:0,home:0},{load:0,home:0}];
  const {restPerDay,tiers}=library.wear;
  const lift=mode==="walk"?0:mode==="cage"?Math.min(5,floor):floor>=6?Math.min(5,floor-3):0;
  for(let i=1;i<=runs;i++){
    const seed=i*7919+floor,rng=createRng(seed);
    const crew=createStarterParty(ix,heroNames,rng,["fighter","cleric","scout",mode==="melee"?"fighter":mode==="healer"?"cleric":"mage","fighter","cleric","mage","scout"].slice(0,frontier(floor).size));
    for(const h of crew){
      gainXp(ix,h,xpForLevel(ix,level),rng);
      while(h.levelUps.length){
        const u=h.levelUps[0]!;
        if(!u.classId)chooseClass(ix,h,h.classId,rng);
        spendLevelUp(ix,h,u.wants??u.offers[0],u.freeStat?[...ix.cls(h.classId).mainStats,...STATS].find(s=>h.stats[s]<30):undefined,rng);
      }
      if(mode!=="light"){
        if(level>=5)h.equipment.armor??="padded";
        for(const slot of ["weapon","armor"] as const){
          const id=h.equipment[slot];
          if(id&&level>=3)h.equipment[slot]=gearId({...stateFor(ix.item(id)),quality:frontier(level).quality,...(level>=7?{material:slot==="armor"?"prism":"steel"}:{})});
        }
        h.pack.push("healing-potion");
      }
      // Keep the seed, class, stats and equipment fixed for the brooch comparison.
      if(mode==="heir" && h===crew[0])
        h.inherited={name:"Family brooch",bonus:"attack",day:1,trips:0,kills:0};
      const d=heroSheet(ix,h).derived;
      h.hp=d.maxHp;h.mana=d.mana;
    }
    const research=veteran?Object.fromEntries(library.monsters.map(m=>[m.id,2])):undefined;
    const r=runExpedition(ix,crew,{...DEFAULT_ORDERS,targetFloor:floor},seed,undefined,{research,lift});
    count[r.outcome]++;
    haul+=r.haul.reduce((sum,item)=>sum+(item.keep?0:item.value),0);
    if(r.party.some(h=>h.condition==="dead"))count.death++;
    days+=r.days;
    // Isolate fatigue. Replace casualties and ignore injuries and town jobs.
    const team=teams[i%2]!,cost=fatigueCost(ix,r).total;
    fatigue+=cost;
    const nights=Math.ceil((team.load-tiers[0]!.at+1)/restPerDay);
    const start=Math.max(day,team.home+nights-1);
    idle+=start-day;
    const rested=Math.max(0,team.load-(start-team.home+1)*restPerDay);
    team.load=Math.min(100,rested+cost);
    day=team.home=start+r.days;
  }
  console.log(mode,floor,level,runs,count.returned,count.retreated,count.death,count.wiped,count.holed,...[days,fatigue,idle,haul].map(n=>(n/runs).toFixed(2)));
}
