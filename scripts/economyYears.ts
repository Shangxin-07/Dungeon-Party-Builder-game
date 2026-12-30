import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {campaignNames} from "../src/content/names";
import {DEFAULT_ORDERS} from "../src/sim/expedition";
import {exportSave,importSave} from "../src/sim/save";
import {cantLaunch,launch,rest,setOrders,settleByRule,type TownState} from "../src/sim/town";
import {accounts} from "../src/sim/town/accounts";
import {chooseLegacy} from "../src/sim/town/afterStone";
import {weeklyEconomy} from "../src/sim/town/economy";
import {buyFood,foodOrder,supplies} from "../src/sim/town/folk";
import {repairBatch,repairPlan} from "../src/sim/town/forge";
import {grant,pendingLeave} from "../src/sim/town/leave";
import {available,businesses,jobs,localOrder} from "../src/sim/town/localWork";
import {standing} from "../src/sim/town/read";
import {fund,offers,type Deal} from "../src/sim/town/ventures";
import {toolBlock,toolCost} from "../src/sim/town/workshops";
import {DAYS_PER_YEAR} from "../src/sim/town/year";
import {ix} from "../src/ui/game";
import {timeFixture} from "./timeFixture";

// Pass a post-chapter export or a small fixture name, policy, optional town seed and target.
const [, ,source,policy,seed]=process.argv;
assert(source&&policy&&["active","idle","peaceful","struggling"].includes(policy));
const targetFloor=Number(process.argv[5]??10);
assert([1,10].includes(targetFloor));
const small=source==="mended"||source==="bound";
let t=small?timeFixture(source):importSave(ix,readFileSync(source,"utf8"));
assert(t.afterStone?.finish&&!t.outings.length);
const way=t.afterStone.way;
if(!t.afterStone.legacy)t=chooseLegacy(t,way==="mended"?"cottages":"rampart");
if(seed){assert(Number.isSafeInteger(Number(seed)));t.seed=Number(seed);}
if(small)t.gold=1000;
if(policy==="struggling")t.gold=25;
// Restart the reporting window after setting the experimental opening balance.
delete t.economy;
// Price an optional capital purchase without changing any arm of the comparison.
const snapshot=(t:TownState)=>({
  ...(!small?{tools:toolBlock(ix,t,"blacksmith")??"Ready",parts:Object.fromEntries(
    Object.keys(toolCost.materials).map(id=>[id,t.materials[id]??0]))}:{}),
  gold:t.gold,heroes:t.roster.length,cover:accounts(ix,t,7).nights??null,
  wallets:Object.values(t.settlement?.wallets??{}).reduce((s,n)=>s+n,0),
  households:(t.businesses??[]).reduce((s,b)=>s+b.till+b.savings,0)
});
const label={way,policy,seed:t.seed,small,...(policy==="active"?{targetFloor}:{})};
console.log(JSON.stringify({...label,year:0,...snapshot(t)}));
const deals:Deal[]=["school","ferry","glass"];
let turn=0;
for(let year=1;year<=5;year++){
  const m={unpaid:0,thin:0,food:0,scarce:0,trips:0,fees:0,stakes:0,returns:0,losses:0,recoveries:0,provisions:0,repairs:0};
  for(let n=0;n<DAYS_PER_YEAR;n++){
    assert(!t.closed,"Guild closed on day "+t.day);
    const day=t.day;
    t=settleByRule(ix,t,"sell");
    for(const q of pendingLeave(t))t=grant(t,q.id,q.kind);
    const a=accounts(ix,t,7);
    if(a.weekGap)m.thin++;
    if(Object.values(t.demand??{}).some(r=>r.pressure>0))m.scarce++;
    if(policy!=="idle"){
      const order=foodOrder(ix,t);
      if(!order.block&&(supplies(ix,t).shortage??Infinity)<=day+1){
        t=buyFood(ix,t);
        m.provisions+=order.price;
      }
    }
    if(policy==="active"&&!t.outings.length){
      const plan=repairPlan(ix,t);
      if(plan.cost&&plan.cost<=t.gold&&standing(t,"blacksmith")){
        t=repairBatch(ix,t,"worn",plan.cost);
        m.repairs+=plan.cost;
      }
      if(!small||t.orders.targetFloor!==targetFloor)t=setOrders(ix,t,{...DEFAULT_ORDERS,targetFloor});
      if(!cantLaunch(ix,t)){t=launch(ix,t,campaignNames);m.trips++;}
    }
    if(policy==="peaceful"||policy==="struggling"){
      if(n%7===0){
        for(const {shop} of businesses(t).filter(r=>r.active).slice(0,6)){
          const h=t.roster.find(h=>jobs.some((_,i)=>available(t,h,shop.home,i)));
          if(h&&h.id!==shop.order?.hero)t=localOrder(t,shop.home,h.id,jobs.findIndex((_,i)=>available(t,h,shop.home,i)));
        }
      }
      if(!t.ventures?.active){
        const id=t.ventures?.last?.failed?"salvage":deals[turn%deals.length]!;
        if(id==="salvage"||t.gold>=offers[id].cost+a.owed+7*a.full){
          t=fund(t,id);
          if(id==="salvage")m.recoveries++;
          else turn++;
        }
      }
    }
    const pending=t.ventures?.active;
    t=rest(ix,t,campaignNames);
    if(pending&&!t.ventures?.active&&t.ventures?.last?.failed)m.losses++;
    if(t.news.some(r=>r.day===day&&r.text.startsWith("The guild couldn't pay")))m.unpaid++;
    m.food+=t.economy!.find(r=>r.day===day)!.short;
    for(const l of t.ledger)if(l.day===day){
      if(l.kind==="localWork")m.fees+=l.amount;
      if(l.kind==="stakes")m.stakes-=l.amount;
      if(l.kind==="receipts")m.returns+=l.amount;
    }
    if(n%7===6||n===DAYS_PER_YEAR-1)assert(weeklyEconomy(t)?.reconciled,"Accounts on day "+t.day);
  }
  const copy=importSave(ix,exportSave(t,new Date(0)));
  assert.deepEqual(snapshot(copy),snapshot(t));
  console.log(JSON.stringify({...label,year,...snapshot(t),...m}));
}
