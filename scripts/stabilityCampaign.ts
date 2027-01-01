// Pair identical post-chapter towns. Stop signing new commitments for
// the final year to catch stranded debts. The longer comparison starts
// with the same large reserve as the twenty-year family trials.
import assert from "node:assert/strict";
import {campaignNames} from "../src/content/names";
import {exportSave,importSave} from "../src/sim/save";
import {rest,type TownState} from "../src/sim/town";
import {appealInterval,appealLimit,appealQuote,respond} from "../src/sim/town/appeals";
import {repair} from "../src/sim/town/buildings";
import {setCharter} from "../src/sim/town/charter";
import {currentTerm,minuteLimit,termNights} from "../src/sim/town/bylaws";
import {commission} from "../src/sim/town/commissionBoard";
import {councilQuote,vote} from "../src/sim/town/council";
import {answerRaise} from "../src/sim/town/days";
import {economyDay,weeklyEconomy} from "../src/sim/town/economy";
import {fieldPosting} from "../src/sim/town/fieldBoard";
import {tie} from "../src/sim/town/guildTies";
import {grant,pendingLeave} from "../src/sim/town/leave";
import {localTie} from "../src/sim/town/localTies";
import {businesses,jobs,localOrder} from "../src/sim/town/localWork";
import {dispatchOverland,previewOverland,type Order} from "../src/sim/town/overland";
import {readyForRotation,toggleParty} from "../src/sim/town/parties";
import {repairCost} from "../src/sim/town/read";
import {regionV1} from "../src/sim/town/region";
import {playerWork} from "../src/sim/town/regionLife";
import {answerTrade,historyLimit,shortage,signTrade,splitCost,tradeBlock} from "../src/sim/town/trade";
import {tradeQuote} from "../src/sim/town/tradeRoute";
import {localInterval} from "../src/sim/town/villageWorks";
import {villages} from "../src/sim/town/villages";
import {DAYS_PER_YEAR} from "../src/sim/town/year";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

const save=(t:TownState)=>exportSave(t,new Date(0));
const decades=process.argv[2]==="--decades";
const [ending,map,...extra]=process.argv.slice(decades?3:2);
assert((!ending||ending==="mended"||ending==="bound")&&
  (!map||!decades&&["4","17","42"].includes(map))&&!extra.length,
  "Use [mended|bound [4|17|42]] or --decades [mended|bound]");
const activeDays=(decades?19:4)*DAYS_PER_YEAR;
const duration=activeDays+DAYS_PER_YEAR;

function reload(t:TownState){
  const restored=importSave(ix,save(t));
  assert.deepEqual(JSON.parse(save(restored)),JSON.parse(save(t)));
  return restored;
}

// Rotate between the field board, commissions and local requests. An
// unavailable job leaves the crew free to take a different one.
function send(t:TownState,ids:string[],destination:string,n:number){
  const crew=t.roster.filter(h=>ids.includes(h.id)&&readyForRotation(ix,t,h));
  if(!crew.length||t.overland?.active.length)return t;
  let draft=t;
  for(const h of crew)draft=toggleParty(ix,draft,h.id);
  const f=fieldPosting(t.regionSeed,t.day),c=commission(t.regionSeed,t.day);
  const local={choice:"both" as const,index:localTie(t,destination).count};
  const jobs:Order[]=[
    {job:f.job,destination:f.destination,avoidFords:false,field:{week:f.week,guild:f.guild.id}},
    {job:c.job,destination:c.destination,avoidFords:false,commission:{week:c.week,mode:"share",discount:0}},
    {job:"delivery",destination,avoidFords:false,local},
    {job:"escort",destination,avoidFords:false,local}
  ];
  for(let i=0;i<jobs.length;i++){
    const order=jobs[(n+i)%jobs.length]!;
    if(!previewOverland(ix,draft,order).block)return dispatchOverland(ix,draft,order);
  }
  return t;
}

function run(raw:string,active:boolean,maintain=false){
  let t=importSave(ix,raw);
  const {regionSeed:seed,afterStone,career}=t;
  const ids=t.roster.slice(2).map(h=>h.id);
  const sites=villages(regionV1(seed)).map(v=>v.site.id);
  const pending=new Map<number,number>();
  let contracts=0,completed=0,claims=0,lost=0,skipped=0,letters=0,work=0,trips=0,orders=0;
  let missed=0,wages=0,fees=0,trade=0,relief=0,repairs=0,shipped=0,low=t.gold;
  let cleared:number|undefined,shortOfGold:number|undefined,empty:number|undefined;
  let stolen=0,charter=0,upkeep=0,repairsMade=0;
  const yearly:number[]=[];
  for(let i=0;i<duration;i++){
    const day=t.day;
    for(const h of t.roster)if(h.raiseAsk&&!h.raiseAsk.deferred)t=answerRaise(ix,t,h.id,true);
    for(const q of pendingLeave(t))t=grant(t,q.id,q.kind);
    // Same first year. The maintenance branches take the civic
    // contract and pays to restore the outer defences from year two.
    if(maintain&&i>=DAYS_PER_YEAR){
      if(i===DAYS_PER_YEAR)t=setCharter(t,true);
      for(const id of ["gate","palisade","watchtower"]){
        if(!t.damaged.includes(id)||t.construction.some(c=>c.repair&&c.building===id))continue;
        if(t.gold<repairCost(ix,t,id))continue;
        t=repair(ix,t,id);
        repairsMade++;
      }
    }
    if(active&&i<activeDays){
      if(!currentTerm(t)){
        const q=councilQuote(t);
        t=vote(t,(["worker","home","market","decline"] as const)[q.index%4]!,q);
      }
      // Alternate opening-day and last-day answers, including refusals.
      const period=Math.floor(i/appealInterval);
      if(i%appealInterval===(period%2?appealInterval-1:0)){
        const q=appealQuote(ix,t)!;
        const choice=period%3===1?"decline":period%3===2&&!q.plans.share.block?"share":"fund";
        const answer=q.plans[choice].block?"decline":choice;
        t=respond(ix,t,answer,q);
        pending.set(period,q.plans[answer].due);
      }
      const hold=shortage(t);
      if(hold&&!hold.dispute.answer&&hold.dispute.due===day&&contracts%3)
        t=answerTrade(t,contracts%3===1&&t.gold>=splitCost?"split":"insist");
      if(!t.trade?.active){
        const offers=sites.map(id=>tradeQuote(ix,t,id)).filter(q=>q.wagons.some(w=>w.issue));
        assert.equal(offers.length,2);
        const q=offers.find(q=>(q.goods==="food")===(contracts%2===0))!;
        if(tradeBlock(t,q)){
          assert(t.gold<q.cost);
          shortOfGold??=day;
        }else{
          t=signTrade(ix,t,q);
          contracts++;
        }
      }
      const sent=send(t,ids,sites[orders%sites.length]!,orders);
      if(sent!==t)orders++;
      t=sent;
    }
    if(i%17===0)t=reload(t);
    t=rest(ix,t,campaignNames,p=>{if(p.missed)missed++;});
    assert.equal(t.day,day+1);
    assert(!t.closed);
    const row=t.economy!.find(r=>r.day===day)!;
    wages+=row.wages;fees+=row.fees;repairs+=row.repairs;shipped+=row.shipped??0;
    upkeep+=row.upkeep;
    for(const l of t.ledger)if(l.day===day){
      if(l.kind==="stolen")stolen-=l.amount;
      if(l.kind==="charter")charter+=l.amount;
      if(l.kind==="trade")trade-=l.amount;
      if(l.kind==="relief")relief-=l.amount;
    }
    assert(weeklyEconomy(t)?.reconciled,"Unbalanced books on day "+t.day);
    low=Math.min(low,t.gold);
    if(t.gold===0)empty??=t.day;
    assert.deepEqual(t.afterStone,maintain&&i>=DAYS_PER_YEAR?{...afterStone,charter:true}:afterStone);
    if(afterStone!.way==="mended"){
      assert.equal(t.career?.raids,career?.raids);
      assert(!t.dungeon.pressure?.pending);
    }
    for(const [period,due] of pending){
      const reply=t.appeals!.find(e=>e.period===period)!;
      assert.equal(!!reply.outcome,due===t.day);
      if(reply.outcome){
        letters++;
        work+=reply.plan.work;
        pending.delete(period);
      }
    }
    for(const trip of t.overland?.reports??[])if(trip.back===t.day){
      trips++;work+=playerWork(trip);
    }
    const last=t.trade?.history[0];
    if(last?.deliveries[1]?.day===t.day){
      completed++;
      const d=last.dispute!;
      assert(d);
      claims++;
      lost+=d.lost;skipped+=d.missed;
      last.quote.wagons.forEach((w,j)=>{
        const receipt=last.deliveries[j]!;
        assert.equal(receipt.day,w.issue?d.release:w.due);
        assert.equal(receipt.stored+receipt.overflow,w.amount);
      });
    }
    if(i>=activeDays&&!cleared&&!t.trade?.active&&!currentTerm(t)&&!pending.size&&!t.overland?.active.length)cleared=t.day;
    if((i+1)%DAYS_PER_YEAR===0)yearly.push(t.gold);
  }
  t=reload(t);
  assert(cleared);
  assert(!t.trade?.active&&!shortage(t)&&!currentTerm(t)&&!pending.size&&!t.overland?.active.length);
  assert.equal(contracts,completed);
  assert.equal(trips,orders);
  // A pair of requests gets answers on the first and last day of 28.
  const cycle=2*appealInterval;
  const answers=2*Math.floor(activeDays/cycle)+Number(activeDays%cycle!==0);
  assert.equal(letters,active?answers:0);
  assert.equal(t.council?.count??0,active?Math.ceil(activeDays/termNights):0);
  assert.equal(t.appeals?.length??0,active?appealLimit:0);
  assert.equal(t.trade?.history.length??0,active?historyLimit:0);
  assert.equal(t.council?.minutes.length??0,active?minuteLimit:0);
  if(active)assert(contracts>0&&trips>0);
  else assert(!t.trade&&!t.overland&&!t.localTies&&!t.guildTies&&!t.appeals&&!t.council);
  const life=t.regionLife!,works=Object.values(life.villages);
  assert.equal(life.through-life.since+1,duration);
  assert.equal(works.length,5);
  assert.equal(works.reduce((n,w)=>n+w.player,0),work);
  assert(works.every(w=>w.local===Math.floor(duration/localInterval)&&w.built.length===3));
  const raids=t.career!.raids-career!.raids;
  if(afterStone!.way==="bound")assert(raids>0);
  console.log(JSON.stringify({way:afterStone!.way,seed,active,day:t.day,yearly,low,wages,missed,fees,repairs,
    maintain,upkeep,stolen,repairsMade,charter,shortOfGold,empty,damage:t.damaged.length,
    dead:t.memorial.length,quit:t.departed.length,roster:t.roster.length,raids,repelled:t.career!.repelled-career!.repelled,
    contracts,claims,lost,skipped,letters,trade,relief,trips,shipped,work,cleared,
    standings:(["profit","research","rescue"] as const).map(id=>tie(t,id).score)}));
  return life;
}

for(const way of ["mended","bound"] as const){
  if(ending&&way!==ending)continue;
  let town=timeFixture(way);
  delete town.regionLife;
  delete town.economy;
  if(decades)town.gold=2_000_000;
  Object.assign(town.buildings,{palisade:5,watchtower:5,tavern:2});
  for(const h of town.roster)town.buildings[h.favourite] ||= 1;
  Object.assign(town.materials,{timber:40,planks:40,glowcap:20});
  town.folk.food=32;
  economyDay(town);
  const [school,watch]=businesses(town);
  town=localOrder(town,school.shop.home,town.roster[1].id,jobs.findIndex(j=>j.name==="Teaching"));
  town=localOrder(town,watch.shop.home,town.roster[0].id,jobs.findIndex(j=>j.name==="Guarding"));
  for(const id of town.party)town=toggleParty(ix,town,id);
  if(decades){
    run(save(town),true,true);
    continue;
  }
  for(const seed of [4,17,42]){
    if(map&&seed!==Number(map))continue;
    const raw=save({...town,regionSeed:seed});
    const quiet=run(raw,false),busy=run(raw,true);
    assert.deepEqual(busy.halls,quiet.halls);
    if(way==="bound")assert.deepEqual(run(raw,true,true).halls,quiet.halls);
    let earlier=0;
    for(const [id,v] of Object.entries(quiet.villages)){
      const other=busy.villages[id]!;
      assert.deepEqual(other.guilds,v.guilds);
      v.built.forEach((stage,i)=>{
        assert(other.built[i]!.day<=stage.day);
        if(other.built[i]!.day<stage.day)earlier++;
      });
    }
    console.log(JSON.stringify({seed,way,earlier,jobs:Object.values(quiet.halls).map(h=>h.jobs)}));
  }
}
