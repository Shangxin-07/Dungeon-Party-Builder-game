import assert from "node:assert/strict";
import {campaignNames} from "../src/content/names";
import {exportSave,importSave} from "../src/sim/save";
import {cantLaunch,launch,rest,settleByRule} from "../src/sim/town";
import {answerRaise} from "../src/sim/town/days";
import {repair} from "../src/sim/town/buildings";
import {buyFood,foodOrder,supplies} from "../src/sim/town/folk";
import {grant,pendingLeave} from "../src/sim/town/leave";
import {ix} from "../src/ui/game";
import {readFileSync} from 'node:fs';
import {chooseLegacy} from '../src/sim/town/afterStone';
import {toggleParty,setOrders,awaySet} from '../src/sim/town';
import {DEFAULT_ORDERS} from '../src/sim/expedition';
import {setCharter} from "../src/sim/town/charter";

// Compare the same pending-legacy export, without advancing the source file.
const file=process.argv[2];
assert(file,"Supply a pending legacy export");
const source=importSave(ix,readFileSync(file,"utf8"));
const way=source.afterStone?.way;
assert(way);
const startState=chooseLegacy(source,way==="bound"?"rampart":"cottages");
for(const policy of ["quiet","active","deep"])for(const enabled of [false,true]){
let t=setCharter(startState,enabled);
const start=t.day,initial=t.gold;
let unpaid=0,trips=0,low=t.gold,grants=0;
const costs:Record<string,number>={};
for(let i=0;i<100&&!t.closed;i++){
 t=settleByRule(ix,t,"sell");
 for(const h of t.roster)if(h.raiseAsk&&!h.raiseAsk.deferred)t=answerRaise(ix,t,h.id,true);
 for(const key of t.damaged)if(!t.construction.some(c=>c.repair&&c.building===key))t=repair(ix,t,key);
 for(const q of pendingLeave(t)){t=grant(t,q.id,q.kind);grants++}
 if(!foodOrder(ix,t).block&&(supplies(ix,t).shortage??Infinity)<=t.day+1)t=buyFood(ix,t);
 if(policy!=="quiet" && !t.outings.length){
  for(const id of t.party)t=toggleParty(ix,t,id);
  const away=awaySet(t);
  for(const h of t.roster.filter(h=>!h.porter&&!away.has(h.id)&&h.condition==="ok"&&h.hp>0&&!h.injuries.length).sort((a,b)=>b.level-a.level).slice(0,6))t=toggleParty(ix,t,h.id);
  t=setOrders(ix,t,{...DEFAULT_ORDERS,targetFloor:policy==="deep"?10:5});
  if(t.party.length>=4&&!cantLaunch(ix,t)){t=launch(ix,t,campaignNames);trips++}
 }
 const day=t.day;
 t=rest(ix,t,campaignNames,({missed})=>{if(missed)unpaid++});
 for(const l of t.ledger)if(l.day===day)costs[l.kind]=(costs[l.kind]||0)+l.amount;
 low=Math.min(low,t.gold);
 if(i%25===24){const s=exportSave(t,new Date(0)); t=importSave(ix,s);assert(exportSave(t,new Date(0))===s); }
}
assert.equal(t.day,start+100);
console.log(JSON.stringify({way,policy,enabled,start,initial,final:t.gold,low,unpaid,trips,grants,costs}));
}
