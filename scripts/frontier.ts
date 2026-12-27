import {frontierCrew} from "./frontierCrew";
import {fatigueCost} from "../src/sim/fatigue";
// node --import tsx scripts/frontier.ts 100 new,familiar,light,melee,heir,healer 1,2,3,4,5
import {frontier} from "../src/sim/frontier";
import {library} from "../src/content";
import {indexLibrary} from "../src/sim/library";
import {createRng} from "../src/sim/rng";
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
    const crew=frontierCrew(ix,rng,frontier(floor).size,level,mode);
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
