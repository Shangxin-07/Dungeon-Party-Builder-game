// Let a second wagon run into a dispute on the last night of the workers’
// share. A village replies to a famine grant during the disruption.
import assert from "node:assert/strict";
import {campaignNames} from "../src/content/names";
import {exportSave,importSave} from "../src/sim/save";
import {buyPrice,rest,type TownState} from "../src/sim/town";
import {appealQuote,respond} from "../src/sim/town/appeals";
import {councilQuote,vote} from "../src/sim/town/council";
import {economyDay,weeklyEconomy} from "../src/sim/town/economy";
import {businesses,fee,jobs,localOrder} from "../src/sim/town/localWork";
import {regionV1} from "../src/sim/town/region";
import {spendingForecast} from "../src/sim/town/spending";
import {answerDay,answerTrade,shortage,signTrade,splitCost} from "../src/sim/town/trade";
import {tradeQuote} from "../src/sim/town/tradeRoute";
import {villages} from "../src/sim/town/villages";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

const save=(t:TownState)=>exportSave(t,new Date(0));
const delays={covered:0,insist:2,lateSplit:2,wait:3,empty:3};
const samples={Armour:"leather-armor",Arms:"axe",Charms:"ring-focus"};

function reload(t:TownState){
  const restored=importSave(ix,save(t));
  assert.deepEqual(restored.trade,t.trade);
  assert.deepEqual(restored.appeals,t.appeals);
  assert.deepEqual(restored.council,t.council);
  assert(weeklyEconomy(restored)?.reconciled);
  return restored;
}

function run(raw:string,response:keyof typeof delays){
  const start=importSave(ix,raw);
  const ids=villages(regionV1(start.regionSeed)).map(v=>v.site.id);
  const q=ids.map(id=>tradeQuote(ix,start,id,response==="covered")).find(q=>q.wagons[1].issue);
  assert(q&&q.sector!=="Supplies");
  const sample=ix.item(samples[q.sector]);
  const [first,second]=q.wagons;
  const {due}=second,delay=delays[response],release=due+delay;
  const job=jobs.findIndex(j=>j.demand===q.sector);
  const worker=start.roster[q.sector==="Charms"?2:0];
  const base=fee(worker,job);
  const [shop,school]=businesses(start).map(b=>b.shop.home);
  const teacher=start.roster[1],lesson=jobs.findIndex(j=>j.name==="Teaching");
  const tuition=fee(teacher,lesson);
  let t=reload(signTrade(ix,start,q));
  assert.equal(start.gold-t.gold,q.cost);
  while(t.day<due){
    if(t.day===due-6)t=vote(t,"worker",councilQuote(t));
    if(t.day===due-1){
      t=localOrder(t,shop,worker.id,job);
      t=localOrder(t,school,teacher.id,lesson);
    }
    t=reload(rest(ix,t,campaignNames));
  }
  assert.equal(t.council?.minutes[0].until,due+1);
  assert.equal(buyPrice(sample,t),delay?Math.round(sample.value*1.25):sample.value);
  assert.equal(!!shortage(t),delay>0);
  // Isolate insolvency at the point of decision. Start the weekly accounts
  // afresh with exactly enough left for relief, then let normal payroll run.
  if(response==="empty"){
    t.gold=32;
    delete t.economy;
    economyDay(t);
  }
  const appeal=appealQuote(ix,t)!;
  assert.equal(appeal.kind,"famine");
  const gold=t.gold;
  t=reload(respond(ix,t,"fund",appeal));
  assert.equal(gold-t.gold,32);
  assert.deepEqual((t.trade!.active??t.trade!.history[0]).quote,q);
  if(response==="empty"){
    assert.equal(t.gold,0);
    assert.throws(()=>answerTrade(t,"split"),/Not enough gold/);
  }
  if(response==="insist")t=reload(answerTrade(t,"insist"));
  let forecast=spendingForecast(ix,t);
  const prices:number[]=[];
  let fees=0;
  for(let night=0;night<5;night++){
    const day=t.day;
    if(night===1&&response==="lateSplit"){
      assert.equal(answerDay(t,"insist"),undefined);
      assert.equal(answerDay(t,"split"),release);
      const before=t.gold;
      t=reload(answerTrade(t,"split"));
      assert.equal(before-t.gold,splitCost);
      forecast=spendingForecast(ix,t);
    }
    if(night===2)assert.equal(answerDay(t,"split"),undefined);
    assert.equal(!!t.appeals![0].outcome,night>=2);
    const held=night<delay;
    assert.equal(!!shortage(t),held);
    const [affected,other]=councilQuote(t).assignments;
    const restart=response==="lateSplit"&&!night?due+3:release;
    assert.equal(affected.status,held?"Waiting for "+q.village+" until day "+restart:"Ready");
    assert.equal(other.status,"Ready");
    prices.push(buyPrice(sample,t));
    const cut=Number(night===0);
    const expected=tuition-cut+(held?0:base-cut);
    assert.equal(forecast.shift()!.income,expected);
    t=reload(rest(ix,t,campaignNames,pay=>{
      assert.equal(pay.income,expected);
      fees+=pay.income;
    }));
    if(day===release)assert.equal(t.businesses![0].last?.day,release);
  }
  const record=t.trade!.history[0];
  assert.deepEqual(record.deliveries.map(d=>[d.day,d.stored]),[[first.due,first.amount],[release,second.amount]]);
  const lost=record.dispute?.lost??0;
  assert.deepEqual(record.dispute?.shifts.map(s=>[s.day,s.fee])??[],
    Array.from({length:delay},(_,i)=>[due+i,base-Number(i===0)]));
  assert.equal(fees+lost,5*(tuition+base)-2);
  assert.equal(t.businesses![0].shifts,6-delay);
  assert.equal(t.businesses![1].shifts,6);
  assert.equal(t.regionLife!.villages[appeal.id].player,2);
  assert.equal(t.afterStone!.way,start.afterStone!.way);
  t=localOrder(localOrder(t,shop),school);
  const paid=q.cost+(response==="lateSplit"?splitCost:0);
  assert.equal(-t.ledger.filter(l=>l.kind==="trade").reduce((n,l)=>n+l.amount,0),paid);
  const result={way:t.afterStone!.way,seed:t.regionSeed,village:q.village,goods:q.goods,response,
    due,release,paid,worker:worker.name,job:jobs[job].name,missed:delay,lost,fees,prices};
  if(response!=="empty"){
    const next=ids.map(id=>tradeQuote(ix,t,id)).find(o=>o.goods==="food"&&!o.wagons[0].issue);
    assert(next);
    t=reload(signTrade(ix,t,next));
    // Once the households stop taking orders, watch the old sector cool
    // independently while the next two food wagons change another price.
    let normal:number|undefined;
    while(t.day<next.wagons[1].due+2){
      t=reload(rest(ix,t,campaignNames));
      if(!normal&&buyPrice(sample,t)===sample.value)normal=t.day;
      if(normal)assert.equal(buyPrice(sample,t),sample.value);
    }
    assert(normal&&normal<=due+10);
    assert.deepEqual(t.trade!.history[1],record);
    assert.deepEqual(t.trade!.history[0].deliveries.map(d=>d.day),next.wagons.map(w=>w.due));
    assert.equal(t.folk.food,next.wagons[0].amount+next.wagons[1].amount);
    assert.equal(buyPrice(ix.item("healing-potion"),t),ix.item("healing-potion").value);
    console.log(JSON.stringify({...result,normal,next:next.village,nextCost:next.cost,food:t.folk.food,end:t.day}));
  }else console.log(JSON.stringify({...result,end:t.day,gold:t.gold}));
  if(start.afterStone!.way==="mended")assert.equal(t.career?.raids,start.career?.raids);
  return result;
}

for(const way of ["mended","bound"] as const){
  const t=timeFixture(way);
  delete t.regionLife;
  Object.assign(t.buildings,{palisade:5,watchtower:5,tavern:2});
  for(const regionSeed of [4,17,42]){
    const raw=save({...t,regionSeed});
    const covered=run(raw,"covered"),wait=run(raw,"wait"),empty=run(raw,"empty");
    const insist=run(raw,"insist"),split=run(raw,"lateSplit");
    assert(wait.prices[0]>covered.prices[0]);
    assert.equal(wait.fees+wait.lost,covered.fees);
    assert.equal(wait.fees,empty.fees);
    assert.deepEqual(wait.prices,empty.prices);
    assert.equal(split.fees,insist.fees);
    assert.equal(split.paid-insist.paid,splitCost);
    assert.deepEqual(split.prices,insist.prices);
  }
}
