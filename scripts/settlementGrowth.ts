import assert from "node:assert/strict";
import {timeFixture} from "./timeFixture";
import {ix} from "../src/ui/game";
import {campaignNames} from "../src/content/names";
import {rest,settleByRule} from "../src/sim/town";
import {accounts} from "../src/sim/town/accounts";
import {businesses,localOrder} from "../src/sim/town/localWork";
import {census,grantLand,landPlan} from "../src/sim/town/expansion";
import {weeklyEconomy} from "../src/sim/town/economy";
import {exportSave,importSave} from "../src/sim/save";

const start=timeFixture("mended");
Object.assign(start.buildings,{farm:3,cottages:3});
const homes=businesses(start);
for(const workers of [0,2]){
  let t=structuredClone(start);
  delete t.economy;
  if(workers){
    t=localOrder(t,homes[0]!.shop.home,t.roster[0]!.id,0);
    t=localOrder(t,homes[1]!.shop.home,t.roster[1]!.id,3);
  }
  const seen=new Set<string>();
  for(let night=0;night<=500;night++){
    const {rank,total}=census(t);
    if(!seen.has(rank.name)){
      seen.add(rank.name);
      const {nights}=accounts(ix,t,7);
      console.log(workers,night,rank.name,total,t.gold,nights);
      t=importSave(ix,exportSave(t,new Date(0)));
    }
    if(!night||night%7===0||rank.name==="City"){
      if(night)assert(weeklyEconomy(t)?.reconciled);
      if(rank.name==="City")break;
    }
    const {offer,needs}=landPlan(ix,t);
    if(offer&&!needs.length)t=grantLand(ix,t,offer.name);
    t=settleByRule(ix,rest(ix,t,campaignNames),"sell");
  }
  assert.equal(seen.size,6);
}
