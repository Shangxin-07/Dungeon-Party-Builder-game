import {settleResidents} from "../src/sim/town/residents";
import {placeResident} from "../src/sim/town/folk";
import {leadershipOf} from "../src/sim/leadership";
// Paired late-game campaigns. Only the common starting position is synthetic.
// After the fork, use town actions for every purchase, order and overnight tick.
import assert from "node:assert/strict";
import {library,heroNames} from "../src/content";
import {STATS,sealStoneId} from "../src/content/types";
import {addNewFloors} from "../src/sim/dungeon";
import {fatigueTier} from "../src/sim/hero";
import {indexLibrary} from "../src/sim/library";
import {createRng} from "../src/sim/rng";
import {repair,repairCost,underConstruction,newTown,newRecord,launch,rest,chooseLevelClass,chooseLevelUp,settleByRule,
  cantLaunch,setOrders,owedTotal,mendGateway,cantMendGateway,type TownState} from "../src/sim/town";
import {changeFoothold,footholdStatus} from "../src/sim/town/foothold";
import {journeyPlan,setCage,setLowerCage,serviceInterval,servicePrice} from "../src/sim/town/cage";
import {buildStore,storeStatus,freightQuote,sendFreight,setLamps} from "../src/sim/town/freight";
import {hireRelief,reliefPrice,stationPlan,stationOrder} from "../src/sim/town/stationRaid";
import {placeTrade,tradeOffer,quietWeek} from "../src/sim/town/services";
import {frontierCrew} from "./frontierCrew";
import {negotiateCrew,serviceWornKit} from "./finance";

const ix=indexLibrary(library);
const rotating=process.argv[4]==="rotate";
const routes=rotating?["charter","guard"] as const:["surface","charter","transfer"] as const;
type Route=typeof routes[number];
function start(seed:number){
  const t=newTown(ix,heroNames,seed);
  t.day=301;
  t.dungeon.days=300;
  for(const id of ["hearthstone","coalstone"]){
    t.dungeon.hearts[id]={reached:1,shut:{day:299,by:"Review"}};
    addNewFloors(ix,t.dungeon);
  }
  for(const set of library.shards.filter(s=>s.floor<=7)){
    for(const shard of set.shards)t.shards[shard.id]={found:299};
    t.dungeon.stones[set.floor]={stone:sealStoneId(set,"cleansed"),level:3,setting:"trickle",damaged:false,strain:0,day:300};
    t.dungeon.floors[set.floor-1]!.population=0;
  }
  t.digs[5]={"forward-camp":{level:1}};
  Object.assign(t.buildings,{"guild-hall":5,"mine-cage":5,market:1,blacksmith:3,temple:2,
    cottages:2,farm:2,library:2,watchtower:3,palisade:3,gate:2,tavern:2});
  t.gold=18000;
  t.materials={planks:80,"iron-bands":50,glowcap:40,"deep-silver":20,"iron-ore":50,timber:100};
  t.roster=frontierCrew(ix,createRng(seed),8,15,"new",9);
  if(rotating){
    const second=frontierCrew(ix,createRng(seed+100),8,15,"new",9);
    for(const h of second)h.id="reserve-"+h.id;
    t.roster.push(...second);
  }
  t.party=t.roster.slice(0,8).map(h=>h.id);
  t.folk={count:1,food:20,jobs:{}};
  settleResidents(ix,t);
  t.records={};
  for(const h of t.roster){
    h.alignment="neutral";
    h.morale=75;
    t.records[h.id]=newRecord(100);
  }
  t.leader=t.roster.reduce((a,b)=>leadershipOf(ix,a)>leadershipOf(ix,b)?a:b).id;
  if(rotating){
    // Both routes inherit the same completed site. Only the guard policy changes.
    const town=changeFoothold(ix,t,"found");
    town.ledger=[]; // Opening cash already excludes the charter.
    Object.assign(town.foothold!,{storeLevel:1,stock:{planks:30,glowcap:30},
      facilities:{infirmary:{enabled:true,uses:0}}});
    return town;
  }
  return t;
}

function build(t:TownState,route:Route){
  if(route==="surface")return t;
  if(!t.foothold)return footholdStatus(ix,t).blocked?t:changeFoothold(ix,t,"found");
  const f=t.foothold;
  const resident=t.folk.residents?.find(r=>!r.job&&!r.training);
  if(resident&&footholdStatus(ix,t).active&&!t.folk.jobs["station:watch"])
    t=placeResident(ix,t,resident.hero.id,"station:watch");
  if(f.cut&&!stationPlan(ix,t).blocked.repair)return stationOrder(ix,t,"repair");
  if(f.raid){
    const plan=stationPlan(ix,t);
    if(plan.attack>plan.defence&&!plan.blocked.brace)return stationOrder(ix,t,"brace");
  }
  if(!footholdStatus(ix,t).active||f.shipment||f.construction)return t;
  const freight=(cargo:Record<string,number>)=>freightQuote(ix,t,"down","cage",cargo).blocked?t:sendFreight(ix,t,"down","cage",cargo);
  if(route==="transfer"&&!f.lowerCage){
    const project=!f.storeLevel?undefined:!f.signal?"signal":"lowerCage";
    const {missing,buildBlock}=storeStatus(ix,t,project);
    if(!buildBlock)return buildStore(ix,t,project);
    let space=16;
    const cargo:Record<string,number>={};
    for(const [item,count] of Object.entries(missing)){
      if(!space)break;
      cargo[item]=Math.min(count,space);
      space-=cargo[item]!;
    }
    return freight(cargo);
  }
  if(f.lowerCage&&!f.lowerCage.enabled)return setLowerCage(ix,t,"on");
  if(f.lowerCage?.trips===serviceInterval&&(f.stock?.["iron-bands"]??0)>=2)return setLowerCage(ix,t,"service");
  if(!f.lamps)return setLamps(t,true);
  if((f.stock?.planks??0)<2)return freight({planks:2});
  if(f.lowerCage&&(f.stock?.["iron-bands"]??0)<2)return freight({"iron-bands":2});
  if(!f.stock?.glowcap)return freight({glowcap:4});
  return t;
}

function play(initial:TownState,route:Route,nights:number){
  let t=structuredClone(initial);
  const stats={patrols:0,refusals:0,departures:0,deep:0,orders:0,retreats:0,injuries:0,daysAway:0,relief:0,
    rides:0,links:0,closed:0,attacks:0,cuts:0,freight:0,station:0,shopping:0,unpaid:0,minGold:t.gold};
  const crews=[t.roster.slice(0,8),t.roster.slice(8)].map(group=>group.map(h=>h.id));
  let contracts=0;
  const lines=new Map<string,TownState["ledger"][number]>();
  let target=8;
  for(let i=0;i<nights&&!t.closed;i++){
    for(const id of [...t.damaged]){
      if(!underConstruction(t,id)&&t.gold>=repairCost(ix,t,id)+quietWeek(ix,t).total)t=repair(ix,t,id);
    }
    if(t.cage?.trips===serviceInterval&&t.gold>=quietWeek(ix,t).total+servicePrice(t)&&!t.damaged.includes("mine-cage"))t=setCage(t,"service");
    for(const floor of [5,6,7]){
      if(t.dungeon.stones[floor]!.damaged&&!cantMendGateway(ix,t,floor))t=mendGateway(ix,t,floor);
    }
    if(route==="guard"&&footholdStatus(ix,t).active&&(t.foothold?.reliefUntil??0)<t.day&&
      t.gold>=quietWeek(ix,t).total+reliefPrice){
      t=hireRelief(ix,t);
      contracts++;
    }
    const before=t;
    const proposal=build(t,route);
    if(proposal.gold>=quietWeek(ix,t).total||proposal.gold===t.gold)t=proposal;
    if(!before.foothold?.shipment&&t.foothold?.shipment)stats.freight+=Object.values(t.foothold.shipment.cargo).reduce((a,b)=>a+b,0);
    else stats.station+=before.gold-t.gold;
    if(t.foothold&&!footholdStatus(ix,t).active)stats.closed++;
    if(t.foothold?.lowerCage?.enabled)stats.links++;
    // One fitted commission every fortnight on every route. Hold kit in stores.
    const q=tradeOffer(ix,t,"fitted");
    if(i%14===0&&!q.blocked&&t.gold>=quietWeek(ix,t).total+q.price){
      t=placeTrade(ix,t,"fitted",q.shop.week);
      stats.shopping+=q.price;
    }
    if(!t.outings.length&&t.roster.length>=6){
      t=serviceWornKit(ix,t);
      for(const id of t.roster.map(h=>h.id)){
        let h=t.roster.find(h=>h.id===id)!;
        while(h.levelUps.length){
          if(!h.levelUps[0]!.classId)t=chooseLevelClass(ix,t,id,h.classId);
          h=t.roster.find(h=>h.id===id)!;
          const up=h.levelUps[0]!;
          const stat=up.freeStat?[...ix.cls(h.classId).mainStats,...STATS].find(s=>h.stats[s]<30):undefined;
          t=chooseLevelUp(ix,t,id,up.wants??up.offers[0],stat);
          h=t.roster.find(h=>h.id===id)!;
        }
      }
      if(rotating){
        t.party=crews[stats.departures%2]!.filter(id=>t.roster.some(h=>h.id===id));
        delete t.leader;
      }
      const ready=rotating?t.roster.filter(h=>t.party.includes(h.id)):t.roster;
      if(ready.length>=6&&ready.every(h=>!fatigueTier(ix,h)&&!h.injuries.length)){
        const s=footholdStatus(ix,t);
        const hunt=(s.population??0)>s.limit;
        const floor=hunt?5:target;
        t=setOrders(ix,t,{...t.orders,targetFloor:floor,clearPercent:hunt?100:undefined});
        t=negotiateCrew(ix,t);
        if(cantLaunch(ix,t)?.includes("refuses"))stats.refusals++;
        if(!cantLaunch(ix,t)){
          const ride=journeyPlan(ix,t);
          t=launch(ix,t,heroNames);
          stats.departures++;
          if(hunt)stats.patrols++;
          if(ride.transfer)stats.rides++;
          if(!hunt)target=target===10?8:target+1;
        }
      }
    }
    const previous=t.lastTrip,prior=t.foothold?.raid;
    t=rest(ix,t,heroNames);
    if(!prior&&t.foothold?.raid)stats.attacks++;
    if(prior&&t.foothold?.cut)stats.cuts++;
    if(owedTotal(t))stats.unpaid++;
    stats.minGold=Math.min(stats.minGold,t.gold);
    if(t.haul.length)t=settleByRule(ix,t,"sell");
    if(t.lastTrip&&t.lastTrip!==previous&&!t.lastTrip.account){
      const r=t.lastTrip;
      stats.injuries+=Object.keys(r.injuries??{}).length;
      stats.relief+=r.footholdRelief??0;
      if(r.result.orders.targetFloor>=8){
        stats.deep++;
        stats.daysAway+=(r.back??t.day)-r.day;
        if(r.result.outcome==="returned")stats.orders++;
        if(r.result.outcome==="retreated")stats.retreats++;
      }
    }
    for(const l of t.ledger)lines.set(l.day+"/"+l.kind,l);
  }
  assert.equal(t.day,initial.day+nights,"Incomplete campaign");
  assert(stats.orders+stats.retreats<=stats.deep&&stats.deep<=stats.departures);
  if(route==="surface")assert(!t.foothold&&!stats.rides&&!stats.relief);
  const ledger=[...lines.values()];
  const total=(...keys:string[])=>ledger.filter(l=>keys.includes(l.kind)).reduce((a,l)=>a+l.amount,0);
  assert.equal(initial.gold+total(...new Set(ledger.map(l=>l.kind))),t.gold);
  assert.equal(-total("trade"),stats.shopping);
  return {route,...stats,...(rotating?{contracts,treatments:t.foothold?.facilities?.infirmary?.uses??0}:{}),losses:t.memorial.length,shards:Object.values(t.shards).filter(s=>(s.found??0)>=301).length,
    advances:-total("advances"),proceeds:total("haul","sold","shares"),passage:-total("passage"),gold:t.gold,net:t.gold-initial.gold,
    surplus:t.gold-quietWeek(ix,t).total};
}

const runs=Number(process.argv[2]??5),nights=Number(process.argv[3]??90);
assert(Number.isSafeInteger(runs)&&runs>0&&Number.isSafeInteger(nights)&&nights>0);
for(let seed=1;seed<=runs;seed++){
  const t=start(seed);
  for(const route of routes)console.log(JSON.stringify({seed,...play(t,route,nights)}));
}
