// No contract and four responses to the same offer. Start both assignments
// the evening before the disputed delivery so existing demand is not at its cap.
import assert from "node:assert/strict";
import {campaignNames} from "../src/content/names";
import {exportSave,importSave} from "../src/sim/save";
import {buyPrice,rest,type TownState} from "../src/sim/town";
import {weeklyEconomy} from "../src/sim/town/economy";
import {businesses,fee,jobs,localOrder} from "../src/sim/town/localWork";
import {regionV1} from "../src/sim/town/region";
import {spendingForecast} from "../src/sim/town/spending";
import {answerTrade,shortage,signTrade,splitCost} from "../src/sim/town/trade";
import {tradeQuote} from "../src/sim/town/tradeRoute";
import {villages} from "../src/sim/town/villages";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

const save=(t:TownState)=>exportSave(t,new Date(0));
const delays={none:0,wait:3,split:1,insist:2,covered:0};
const teaching=jobs.findIndex(j=>j.name==="Teaching");
const guarding=jobs.findIndex(j=>j.name==="Guarding");
const potion=ix.item("healing-potion");

function run(raw:string,id:string,response:keyof typeof delays){
  const start=importSave(ix,raw);
  const [school,watch]=businesses(start).map(b=>b.shop.home);
  const [guard,teacher]=start.roster;
  assert(school&&watch&&teacher&&guard);
  const tuition=fee(teacher,teaching),security=fee(guard,guarding);
  const q=tradeQuote(ix,start,id,response==="covered");
  const [first,second]=q.wagons;
  assert(first.issue&&!second.issue&&q.sector==="Supplies");
  const due=first.due,release=due+delays[response];
  const signed=response!=="none";
  let t=signed?signTrade(ix,start,q):start;
  assert.equal(start.gold-t.gold,signed?q.cost:0);
  let fees=0,forecast:number[]=[];
  const prices:number[]=[];
  // Five evenings include the last possible restart. Then let prices recover
  // without new shifts and check that the second load still arrives as signed.
  while(t.day<=second.due+2){
    const snapshot=t;
    t=importSave(ix,save(snapshot));
    assert.deepEqual(t.trade,snapshot.trade);
    assert(weeklyEconomy(t)?.reconciled);
    const day=t.day;
    if(day===due-1){
      t=localOrder(t,school,teacher.id,teaching);
      t=localOrder(t,watch,guard.id,guarding);
    }
    if(day===due&&signed&&response!=="covered"){
      assert(shortage(t));
      if(response!=="wait"){
        const gold=t.gold;
        t=answerTrade(t,response);
        assert.equal(gold-t.gold,response==="split"?splitCost:0);
        t=importSave(ix,save(t));
      }
    }
    if(day===due){
      const before=save(t);
      forecast=spendingForecast(ix,t).map(n=>n.income);
      assert.equal(save(t),before);
    }
    const held=day>=due&&day<release;
    assert.equal(!!shortage(t),held);
    if(day>=due-1&&day<=due+4)prices.push(buyPrice(potion,t));
    if(day===due+4){
      t=localOrder(t,school);
      t=localOrder(t,watch);
    }
    const expected=(day>=release?first.amount:0)+(day>=second.due?second.amount:0);
    assert.equal(t.folk.food,signed?expected:0);
    if(day===second.due+2)break;
    const staffed=day>=due-1&&day<due+4;
    t=rest(ix,t,campaignNames,pay=>{
      assert.equal(pay.income,staffed?security+(held?0:tuition):0);
      if(day>=due&&staffed)assert.equal(pay.income,forecast[day-due]);
      fees+=pay.income;
    });
    assert.equal(t.day,day+1);
  }
  assert.equal(buyPrice(potion,t),potion.value);
  assert(!t.trade?.active);
  const record=t.trade?.history[0];
  if(signed)assert.deepEqual(record?.deliveries.map(d=>d.day),[release,second.due]);
  else assert(!t.trade);
  const missed=record?.dispute?.missed??0,lost=record?.dispute?.lost??0;
  assert.equal(missed,delays[response]);
  assert.equal(lost,missed*tuition);
  assert.deepEqual(record?.dispute?.shifts??[],Array.from({length:missed},(_,i)=>({
    day:due+i,home:school,worker:teacher.name,job:"Teaching",fee:tuition
  })));
  const shifts=(home:string)=>t.businesses!.find(b=>b.home===home)!.shifts;
  assert.equal(shifts(school),5-missed);
  assert.equal(shifts(watch),5);
  assert.equal(fees+lost,5*(tuition+security));
  assert.equal(t.afterStone?.way,start.afterStone?.way);
  if(t.afterStone?.way==="mended")assert.equal(t.career?.raids,start.career?.raids);
  assert.equal(prices[0],potion.value);
  console.log(JSON.stringify({way:t.afterStone?.way,seed:t.regionSeed,village:q.village,response,
    paid:signed?q.cost+(response==="split"?splitCost:0):0,due,release:signed?release:undefined,
    second:record?.deliveries[1]?.day,food:t.folk.food,
    pricesFrom:due-1,prices,teaching:shifts(school),guarding:shifts(watch),fees,missed,lost}));
  return prices;
}

for(const way of ["mended","bound"] as const){
  const base=timeFixture(way);
  delete base.regionLife;
  Object.assign(base.buildings,{palisade:5,watchtower:5,tavern:2});
  for(const seed of [4,17,42]){
    const town={...base,regionSeed:seed};
    const raw=save(town);
    const q=villages(regionV1(seed)).map(v=>tradeQuote(ix,town,v.site.id))
      .find(q=>q.sector==="Supplies"&&q.wagons[0].issue);
    assert(q);
    const control=run(raw,q.id,"none");
    const covered=run(raw,q.id,"covered");
    assert(covered[1]!<control[1]!);
    for(const response of ["wait","split","insist"] as const){
      const prices=run(raw,q.id,response);
      assert(prices[1]!>control[1]!);
      assert(prices[1+delays[response]]!<=potion.value);
    }
  }
}
