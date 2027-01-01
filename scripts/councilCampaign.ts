// Branch the same two jobs on the evening before a disputed food delivery.
// Let the carrier settle, then keep both assignments through expiry.
import assert from "node:assert/strict";
import {campaignNames} from "../src/content/names";
import {exportSave,importSave} from "../src/sim/save";
import {buyPrice,rest,type TownState} from "../src/sim/town";
import {currentTerm,type Choice} from "../src/sim/town/bylaws";
import {councilQuote,vote} from "../src/sim/town/council";
import {weeklyEconomy} from "../src/sim/town/economy";
import {businesses,fee,jobs,localOrder} from "../src/sim/town/localWork";
import {regionV1} from "../src/sim/town/region";
import {spendingForecast} from "../src/sim/town/spending";
import {shortage,signTrade} from "../src/sim/town/trade";
import {tradeQuote} from "../src/sim/town/tradeRoute";
import {villages} from "../src/sim/town/villages";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

const teaching=jobs.findIndex(j=>j.name==="Teaching");
const guarding=jobs.findIndex(j=>j.name==="Guarding");
const potion=ix.item("healing-potion"),armour=ix.item("leather-armor");
const save=(t:TownState)=>exportSave(t,new Date(0));

function reload(t:TownState){
  const restored=importSave(ix,save(t));
  assert.deepEqual(restored.council,t.council);
  assert.deepEqual(restored.trade,t.trade);
  assert(weeklyEconomy(restored)?.reconciled);
  return restored;
}

function opening(town:TownState){
  const q=villages(regionV1(town.regionSeed)).map(v=>tradeQuote(ix,town,v.site.id))
    .find(q=>q.sector==="Supplies"&&q.wagons[0].issue);
  assert(q);
  let t=reload(signTrade(ix,town,q));
  while(t.day<q.wagons[0].due-1)t=reload(rest(ix,t,campaignNames));
  const [school,watch]=businesses(t);
  t=localOrder(t,school.shop.home,t.roster[1].id,teaching);
  t=localOrder(t,watch.shop.home,t.roster[0].id,guarding);
  return save(t);
}

function run(raw:string,choice:Choice|"ignore"){
  const start=importSave(ix,raw);
  const {day,roster:[guard,teacher]}=start;
  const [school,watch]=businesses(start,true);
  const tuition=fee(teacher,teaching),security=fee(guard,guarding);
  const cut=Number(choice==="home"||choice==="worker");
  const law=choice!=="ignore"&&choice!=="decline";
  let t=choice==="ignore"?start:reload(vote(start,choice,councilQuote(start)));
  assert.equal(t.gold,start.gold);
  const prices={potion:[] as number[],armour:[] as number[]};
  let forecast:number[]=[],atExpiry:TownState|undefined;
  for(let n=0;n<9;n++){
    const term=n<7,held=n>=1&&n<=3;
    assert.equal(currentTerm(t)?.choice,term&&choice!=="ignore"?choice:undefined);
    assert.equal(!!shortage(t),held);
    // Check the whole first week and a forecast crossing the last night.
    if(n===0||n===6){
      if(n===6)assert.equal(forecast[0],security+tuition-2*cut);
      const before=save(t);
      forecast=spendingForecast(ix,t).map(r=>r.income);
      assert.equal(save(t),before);
    }
    const shifts=held?1:2;
    const income=security+(held?0:tuition)-(term?cut*shifts:0);
    assert.equal(forecast.shift(),income);
    t=reload(rest(ix,t,campaignNames,pay=>assert.equal(pay.income,income)));
    assert.equal(t.day,day+n+1);
    const row=t.economy!.find(r=>r.day===day+n)!;
    const pooled=Number(term&&choice==="market");
    assert.equal(row.fees,income);
    assert.equal(row.tips,shifts*(term&&choice==="worker"?2:1));
    assert.equal(row.supplies??0,pooled*shifts);
    assert.equal(t.demand?.Armour?.work,2-pooled);
    assert.equal(t.demand?.Supplies?.work,held?0:2-pooled);
    const shiftsToday=t.council?.minutes[0].shifts.filter(s=>s.day===day+n)??[];
    assert.equal(shiftsToday.length,term&&law?shifts:0);
    if(term&&law){
      assert(shiftsToday.some(s=>s.worker===guard.name&&s.owner===watch.owner?.name&&s.fee===security));
      assert.equal(shiftsToday.some(s=>s.worker===teacher.name&&s.owner===school.owner?.name&&s.fee===tuition),!held);
    }
    if(term){
      prices.potion.push(buyPrice(potion,t));
      prices.armour.push(buyPrice(armour,t));
    }
    if(n===6)atExpiry=t;
  }
  assert(atExpiry);
  const claim=atExpiry.trade!.active!.dispute!;
  assert.equal(claim.missed,3);
  assert.equal(claim.lost,3*(tuition-cut));
  const [lessons,patrols]=atExpiry.businesses!;
  const saved=lessons.savings+patrols.savings;
  assert.equal(saved,11*(choice==="home"?3:choice==="market"?1:2));
  assert.equal(lessons.shifts,4);
  assert.equal(patrols.shifts,7);
  assert.equal(lessons.till+patrols.till,11);
  assert.equal(t.businesses![0].savings,lessons.savings+4);
  assert.equal(t.businesses![1].savings,patrols.savings+4);
  const {fees,tips,supplies,orders}=weeklyEconomy(atExpiry)!;
  assert.equal(orders,fees+tips+saved+supplies+11);
  assert.equal(t.afterStone?.way,start.afterStone?.way);
  if(t.afterStone?.way==="mended")assert.equal(t.career?.raids,start.career?.raids);
  const result={gold:atExpiry.gold,saved,fees,tips,supplies,prices};
  console.log(JSON.stringify({way:t.afterStone?.way,seed:t.regionSeed,village:atExpiry.trade!.active!.quote.village,
    day,choice,missed:claim.missed,lost:claim.lost,orders,...result}));
  return result;
}

for(const way of ["mended","bound"] as const){
  const t=timeFixture(way);
  delete t.regionLife;
  Object.assign(t.buildings,{palisade:5,watchtower:5,tavern:2});
  for(const regionSeed of [4,17,42]){
    const raw=opening({...t,regionSeed});
    const control=run(raw,"ignore");
    assert.deepEqual(run(raw,"decline"),control);
    for(const choice of ["worker","home"] as const){
      const result=run(raw,choice);
      assert.equal(result.gold,control.gold-11);
      assert.deepEqual(result.prices,control.prices);
    }
    const market=run(raw,"market");
    assert.equal(market.gold,control.gold);
    assert(market.prices.armour[0]<control.prices.armour[0]);
    assert(market.prices.potion[6]<control.prices.potion[6]);
  }
}
