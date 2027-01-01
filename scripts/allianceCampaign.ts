// Two real escort decisions create the rivalry or friendship. Replay the
// same close bid, scout rescue and joint expedition from each history.
import assert from "node:assert/strict";
import {campaignNames} from "../src/content/names";
import {exportSave,importSave} from "../src/sim/save";
import {rest,type TownState} from "../src/sim/town";
import {commission} from "../src/sim/town/commissionBoard";
import {weeklyEconomy} from "../src/sim/town/economy";
import {fieldPosting} from "../src/sim/town/fieldBoard";
import {callMedic,guildRescuePlan} from "../src/sim/town/guildRescue";
import {partners,relationship,tie} from "../src/sim/town/guildTies";
import {dispatchOverland,previewOverland,type Order} from "../src/sim/town/overland";
import {toggleParty} from "../src/sim/town/parties";
import {spendingForecast} from "../src/sim/town/spending";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

const save=(t:TownState)=>exportSave(t,new Date(0));
const reload=(t:TownState)=>importSave(ix,save(t));
const hall=(t:TownState)=>tie(t,"profit");

function advance(t:TownState,day:number){
  while(t.day<day){
    const next=t.day+1;
    t=reload(rest(ix,t,campaignNames));
    assert.equal(t.day,next);
    assert(weeklyEconomy(t)?.reconciled);
  }
  return t;
}

function escort(t:TownState,mode:"share"|"bid",discount:0|10|20=0):Order{
  const {week,job,destination,rival}=commission(t.regionSeed,t.day);
  assert.equal(rival.id,"profit");
  return {job,destination,avoidFords:false,commission:{week,mode,discount}};
}

function field(t:TownState,kind:"rescue"|"joint"):Order{
  const p=fieldPosting(t.regionSeed,t.day);
  assert.equal(p.kind,kind);
  assert.equal(p.guild.id,"profit");
  return {job:p.job,destination:p.destination,avoidFords:false,field:{week:p.week,guild:p.guild.id}};
}

function complete(t:TownState,order:Order,score:number){
  const {trip,block,shares,decision}=previewOverland(ix,t,order);
  assert.equal(block,undefined);
  const sent=reload(dispatchOverland(ix,t,order));
  if(decision)assert.deepEqual(sent.overland!.decisions![0],decision);
  assert.equal(sent.gold,t.gold-trip.expenses);
  const upcoming=advance(sent,trip.back-7);
  const before=save(upcoming);
  const forecast=spendingForecast(ix,upcoming);
  assert.equal(save(upcoming),before);
  const eve=advance(upcoming,trip.back-1);
  assert.deepEqual(hall(eve).history,hall(t).history);
  const back=advance(eve,trip.back);
  assert.deepEqual(back.overland!.reports[0],{...trip,shares});
  const net=back.ledger.filter(l=>l.day===trip.back&&(l.kind==="roadFees"||l.kind==="shares"))
    .reduce((n,l)=>n+l.amount,0);
  assert.equal(net,trip.fee+(trip.allowance??0)-shares);
  assert.deepEqual(forecast.map(r=>r.road),forecast.map(r=>r.day+1===trip.back?net:0));
  assert.equal(hall(back).score,score);
  assert.deepEqual(hall(back).history[0].crew,trip.crew);
  return back;
}

// Stage one known casualty on a disposable copy. Use the real earned favour
// or verify that holding one below Friend standing is insufficient.
function tryMedic(town:TownState,available:boolean){
  let t=structuredClone(town);
  const hero=t.roster.shift()!;
  hero.condition="downed";
  hero.hp=0;
  const id="s1";
  t.sites.push({id,day:t.day,heard:t.day,floor:1,room:3,trapped:[{hero,until:t.day}],bodies:[],items:[]});
  t=reload(t);
  assert(hall(t).aid);
  assert.equal(!!guildRescuePlan(ix,t,id),available);
  const call=()=>callMedic(ix,t,id,hero.id,"profit");
  if(!available)return assert.throws(call,/favour/);
  const back=reload(call());
  assert.deepEqual(back.roster.find(h=>h.id===hero.id)?.equipment,hero.equipment);
  assert.equal(back.sites.length,0);
  assert.equal(hall(back).aid,false);
  assert.equal(hall(back).score,hall(t).score);
  assert(hall(back).history[0].text.includes(partners(t.regionSeed,"profit").medic));
  assert.deepEqual(back.trips,t.trips);
  assert.throws(()=>callMedic(ix,back,id,hero.id,"profit"),/favour/);
}

function run(raw:string,opening:"bid"|"share"){
  let t=importSave(ix,raw);
  const start=t,crew=t.party.slice(0,2),reserve=t.party.slice(2);
  const rival=opening==="bid";
  const draft=(day:number,ids=crew)=>{
    t=advance(t,day);
    for(const id of [...t.party,...ids.filter(id=>!t.party.includes(id))]){
      if(t.party.includes(id)!==ids.includes(id))t=toggleParty(ix,t,id);
    }
  };
  for(const [i,day] of [295,316].entries()){
    draft(day);
    const discount=rival&&t.regionSeed===17&&i===0?10:0;
    t=complete(t,escort(t,opening,discount),(rival?-1:1)*(i+1));
  }
  assert.equal(relationship(hall(t).score),rival?"Rival":"Friend");
  const day=t.regionSeed===17?400:358;
  draft(day);
  // Match the hall's promotion bonus with a discount. The pre-existing
  // five-point rivalry penalty should still decide this close bid.
  const rank=t.regionLife!.halls.profit.ranks.length;
  assert(rank<=2);
  const discount=rank===2?20:rank===1?10:0;
  const order=escort(t,"bid",discount);
  const {decision,block,trip}=previewOverland(ix,t,order);
  assert(!block&&decision);
  assert.equal(!!decision.rivalry,rival);
  assert.equal(decision.result,rival?"lost":"won");
  if(rival){
    const lost=reload(dispatchOverland(ix,t,order));
    assert.equal(lost.gold,t.gold);
    assert.deepEqual(lost.party,t.party);
    assert.deepEqual(lost.localTies,t.localTies);
    assert.deepEqual(hall(lost),hall(t));
    assert.throws(()=>dispatchOverland(ix,lost,order),/already bid/);
    t=complete(lost,escort(lost,"share"),-1);
  }else t=complete(t,order,1);
  const fee=t.overland!.reports[0].fee;
  assert.equal(fee,rival?32:64-discount);

  draft(day+21);
  t=complete(t,field(t,"rescue"),rival?1:3);
  const rescued=t.day;
  tryMedic(t,!rival);
  draft(day+28,reserve);
  t=complete(t,field(t,"joint"),rival?2:3);
  tryMedic(t,true);
  assert.deepEqual(t.overland!.decisions![rival?1:0],decision);
  assert.equal(tie(t,"rescue").score,0);
  assert.equal(tie(t,"research").score,0);
  if(start.afterStone!.way==="mended")assert.equal(t.career?.raids,start.career?.raids);
  const net=t.overland!.reports.reduce((n,r)=>n+r.fee+(r.allowance??0)-r.expenses-r.shares,0);
  const work=Object.values(t.regionLife!.villages).reduce((n,v)=>n+v.player,0);
  assert.equal(work,rival?8:9);
  console.log(JSON.stringify({way:t.afterStone!.way,map:t.regionSeed,opening,day,bid:decision.message,fee,
    rescued,joint:t.day,score:hall(t).score,work,net,raids:(t.career?.raids??0)-(start.career?.raids??0)}));
  return {trip,master:decision.reputation,influence:decision.influence,halls:t.regionLife!.halls,local:t.localTies};
}

for(const way of ["mended","bound"] as const){
  const t=timeFixture(way);
  delete t.regionLife;
  Object.assign(t.buildings,{palisade:5,watchtower:5,tavern:2});
  for(const regionSeed of [4,17,42]){
    const raw=save({...t,regionSeed});
    // Despite different fees and project work, the two groups make the same
    // journey and leave the same local references and independent careers.
    assert.deepEqual(run(raw,"bid"),run(raw,"share"));
  }
}
