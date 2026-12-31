// Direct simulation from identical saves. No extra gold or gear for new guilds.
import assert from "node:assert/strict";
import {heroNames} from "../src/content";
import {exportSave,importSave} from "../src/sim/save";
import {autoStart,newTown,cantLaunch,launch,rest,settleByRule,type TownState} from "../src/sim/town";
import {readyForRotation,toggleParty} from "../src/sim/town/parties";
import {grant,pendingLeave} from "../src/sim/town/leave";
import {answerRaise} from "../src/sim/town/days";
import {dispatchOverland,previewOverland,type Order} from "../src/sim/town/overland";
import {commission} from "../src/sim/town/commissionBoard";
import {regionV1} from "../src/sim/town/region";
import {planJourney,roadNetwork} from "../src/sim/town/roads";
import {tradeDates} from "../src/sim/town/weather";
import {DAYS_PER_YEAR} from "../src/sim/town/year";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

const save=(t:TownState)=>exportSave(t,new Date(0));
function pick(t:TownState,ids:string[]){
  for(const id of [...t.party,...ids.filter(id=>!t.party.includes(id))]){
    if(t.party.includes(id)!==ids.includes(id))t=toggleParty(ix,t,id);
  }
  return t;
}

function bestCommission(t:TownState,deadline:number,used:Set<number>){
  const {week,job,destination}=commission(t.regionSeed,t.day);
  if(used.has(week))return;
  let best:Order|undefined,margin=0;
  for(const [mode,discount] of [["bid",0],["bid",10],["bid",20],["share",0]] as const){
    const order={job,destination,avoidFords:false,commission:{week,mode,discount}};
    const {trip,block,decision,shares}=previewOverland(ix,t,order);
    if(block||trip.back>deadline||!decision||decision.result==="lost")continue;
    const net=trip.fee-shares-trip.expenses;
    if(net>margin){
      best=order;
      margin=net;
    }
  }
  return best;
}

function run(raw:string,policy:"local"|"explore"|"escort"|"weeklyEscort"|"commission"|"pitOnly"|"roadOnly",days=DAYS_PER_YEAR){
  let t=importSave(ix,raw);
  const solo=policy==="pitOnly"||policy==="roadOnly";
  const start=t.day,ids=[...t.party];
  const region=regionV1(t.regionSeed),roads=roadNetwork(region);
  const sites=region.sites.slice(1);
  const nearest=sites.filter(s=>s.kind==="Village").sort((a,b)=>
    planJourney(roads,"home",a.id,152)!.arrival-planJourney(roads,"home",b.id,152)!.arrival)[0]!;
  const visits=new Set<string>();
  // Count the capped escort or the accepted commission by departure week.
  // Ordinary escorts between commissions remain unrestricted.
  const departureWeeks=new Set<number>();
  const contracts={won:0,shared:0,margin:0};
  let loot=0,delves=0,overlap=0,returns=0,margin=0,wages=0,missed=0,low=t.gold;
  const jobs={survey:0,medicine:0,delivery:0,escort:0};
  for(let i=0;i<days;i++){
    const day=t.day;
    for(const h of t.roster)if(h.raiseAsk&&!h.raiseAsk.deferred)t=answerRaise(ix,t,h.id,true);
    for(const q of pendingLeave(t))t=grant(t,q.id,q.kind);
    const ready=ids.map(id=>t.roster.find(h=>h.id===id)).map(h=>h&&readyForRotation(ix,t,h));
    const week=Math.ceil(day/7);
    const capped=policy==="weeklyEscort"&&departureWeeks.has(week);
    if(!capped&&policy!=="local"&&policy!=="pitOnly"&&!t.overland?.active.length&&!t.outings.length&&ready[2]&&ready[3]){
      t=pick(t,ids.slice(2));
      const options:Order[]=policy!=="explore"?[{job:"escort",destination:nearest.id,avoidFords:false}]:
        sites.filter(s=>!visits.has(s.id)).flatMap(s=>
          (s.kind==="Village"?[s.id==="village-1"?"delivery":s.id==="village-2"?"medicine":"escort","escort"] as const:["survey"] as const)
            .map(job=>({job,destination:s.id,avoidFords:false})));
      const deadline=Math.min(day+24,start+days);
      const posting=policy==="commission"?bestCommission(t,deadline,departureWeeks):undefined;
      const order=posting??options.find(o=>{
        const {block,trip}=previewOverland(ix,t,o);
        return !block&&trip.back<=deadline;
      });
      if(order){
        t=dispatchOverland(ix,t,order);
        if(policy==="weeklyEscort"||order.commission)departureWeeks.add(week);
        if(order.commission)contracts[order.commission.mode==="share"?"shared":"won"]++;
      }
    }
    const delve=solo?policy==="pitOnly"&&ready[2]&&ready[3]:i%5===0&&ready[0]&&ready[1];
    if(delve&&!t.outings.length){
      t=pick(t,solo?ids.slice(2):ids.slice(0,2));
      if(!cantLaunch(ix,t)){
        t=launch(ix,t,heroNames);
        delves++;
        if(t.overland?.active.length)overlap++;
      }
    }
    if(i%17===0)t=importSave(ix,save(t));
    t=settleByRule(ix,rest(ix,t,heroNames,({missed:m})=>{if(m)missed++;}),"sell");
    assert.equal(t.day,day+1);
    for(const l of t.ledger)if(l.day===t.day&&["haul","sold","gifts","shares"].includes(l.kind))loot+=l.amount;
    wages-=t.ledger.find(l=>l.day===day&&l.kind==="wages")?.amount??0;
    low=Math.min(low,t.gold);
    for(const r of t.overland?.reports??[])if(r.back===t.day){
      loot+=r.shares; // Remove the overland share debit from the dungeon comparison.
      returns++;
      visits.add(r.destination);
      jobs[r.job]++;
      const net=r.fee-r.shares-r.expenses;
      margin+=net;
      if(r.commission)contracts.margin+=net;
    }
  }
  t=importSave(ix,save(t));
  assert.deepEqual(regionV1(t.regionSeed),region);
  assert(!t.overland?.active.length);
  if(policy==="roadOnly")assert(returns>0&&delves===0);
  else assert(delves>0);
  assert.deepEqual(new Set(t.overland?.visits.map(v=>v.destination)),visits);
  if(policy==="weeklyEscort"){
    assert.equal(departureWeeks.size,jobs.escort);
    assert.deepEqual(visits,new Set([nearest.id]));
  }
  if(policy==="commission"){
    assert.equal(departureWeeks.size,contracts.won+contracts.shared);
    assert(contracts.margin>0);
  }
  if(policy==="explore"&&days===DAYS_PER_YEAR){
    assert.equal(visits.size,sites.length);
    assert.equal(t.overland?.reports.length,12);
    assert.equal(jobs.survey,9);
  }
  if(!solo&&policy!=="local")assert(overlap>0);
  console.log(JSON.stringify({seed:t.regionSeed,start,days,policy,village:compareEscorts?nearest.name:undefined,
    contracts:policy==="commission"?contracts:undefined,delves,overlap,returns,jobs,visited:visits.size,
    reports:t.overland?.reports.length??0,margin,loot,wages,missed,low,gold:t.gold,roster:t.roster.length,
    dead:t.memorial.length,quit:t.departed.length,raids:t.career?.raids,held:t.career?.repelled,
    damaged:t.damaged,sites:t.sites.length}));
}

const seeds=[4,17,42];
const compareEscorts=process.argv.includes("--escorts");
for(const seed of seeds){
  const region=regionV1(seed),roads=roadNetwork(region);
  const changes=region.sites.slice(1).filter(site=>{
    const paths=tradeDates(1).map(({day})=>{
      const path=planJourney(roads,"home",site.id,day)!;
      assert.equal(path.legs.at(-1)?.to.id,site.id);
      assert(path.arrival<=planJourney(roads,"home",site.id,day,true)!.arrival);
      return path.legs.map(l=>l.to.id).join("/");
    });
    return new Set(paths).size>1;
  });
  assert(changes.length>0);
  console.log("Seasonal route changes",seed,changes.map(s=>s.name));
}

if(!compareEscorts){
  console.log("Unfortified opening");
  const opening=save(autoStart(ix,newTown(ix,heroNames,4)));
  run(opening,"local",30);
  run(opening,"explore",30);
}

for(const way of ["mended","bound"] as const){
  console.log(way);
  const base=timeFixture(way);
  Object.assign(base.buildings,{palisade:5,watchtower:5,"guild-hall":2,tavern:2});
  for(const h of base.roster)base.buildings[h.favourite] ||= 1;
  Object.assign(base.materials,{planks:20,timber:20});
  base.folk.food+=32;
  for(const seed of seeds){
    const raw=save({...base,regionSeed:seed});
    if(compareEscorts){
      run(raw,"escort");
      run(raw,"weeklyEscort");
      run(raw,"commission");
      continue;
    }
    run(raw,"local");
    run(raw,"explore");
    run(raw,"escort");
    // Same two people, sent whenever fit and available in each branch.
    if(seed===4){
      run(raw,"pitOnly");
      run(raw,"roadOnly");
    }
  }
}
