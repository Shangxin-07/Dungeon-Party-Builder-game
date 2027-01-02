/** Continue a fresh campaign's pending legacy export without grants, rewinding or altering the clock. */
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {campaignNames} from "../src/content/names";
import {ix} from "../src/ui/game";
import {exportSave,importSave} from "../src/sim/save";
import {rest,settleByRule,toggleParty,type TownState} from "../src/sim/town";
import {beginEndeavour,chooseLegacy} from "../src/sim/town/afterStone";
import {setCharter} from "../src/sim/town/charter";
import {answerRaise} from "../src/sim/town/days";
import {grant,pendingLeave} from "../src/sim/town/leave";
import {retire,retireBlock} from "../src/sim/town/settlement";
import {handoverBlock,passSeal,successors} from "../src/sim/town/guildMaster";
import {candidates,inviteAdult} from "../src/sim/town/generations";
import {hire,hirePrice} from "../src/sim/town/roster";
import {rosterSize,repairCost} from "../src/sim/town/read";
import {repair} from "../src/sim/town/buildings";
import {cantMendGateway,maintenance,mendGateway,reinforce} from "../src/sim/town/gateways";
import {businesses,jobs,localOrder,workerIndex} from "../src/sim/town/localWork";
import {readyForRotation} from "../src/sim/town/parties";
import {dispatchOverland,previewOverland,type Order} from "../src/sim/town/overland";
import {adventures,expeditionLead,missingFinds} from "../src/sim/town/adventures";
import {DAYS_PER_YEAR} from "../src/sim/town/year";

const [, , file, yearCount="20",output]=process.argv;
const years=Number(yearCount);
assert(file&&Number.isInteger(years)&&years>0,"Provide a pending legacy save and years to play");
const encode=(t:TownState)=>exportSave(t,new Date(0));
function reload(t:TownState){
  const raw=encode(t);
  const restored=importSave(ix,raw);
  assert.deepEqual(JSON.parse(encode(restored)),JSON.parse(raw));
  return restored;
}
function staff(t:TownState){
  const {eligible}=workerIndex(t);
  for(const {active,shop} of businesses(t)){
    if(!active||shop.order)continue;
    for(const h of t.roster){
      const job=jobs.findIndex((_,i)=>eligible(h,shop.home,i));
      if(job!==-1)return localOrder(t,shop.home,h.id,job);
    }
  }
  return t;
}
function explore(t:TownState){
  if(t.overland?.active.length||t.outings.length)return t;
  const finds=t.overland?.discoveries;
  const ready=t.roster.filter(h=>!h.porter&&readyForRotation(ix,t,h));
  for(const a of adventures){
    if(finds?.some(d=>d.id===a.id)||missingFinds(a,finds).length)continue;
    const crew=ready.map(h=>({id:h.id,...expeditionLead(ix,h,a)})).sort((a,b)=>b.value-a.value).slice(0,5);
    if(!crew.length)continue;
    const order:Order={job:"survey",destination:a.destination,avoidFords:false,adventure:{id:a.id,careful:true}};
    let draft=t;
    for(const id of t.party)draft=toggleParty(ix,draft,id);
    for(const h of crew)draft=toggleParty(ix,draft,h.id);
    if(!previewOverland(ix,draft,order).block)return dispatchOverland(ix,draft,order);
  }
  return t;
}

let town=importSave(ix,readFileSync(file,"utf8"));
assert(town.afterStone?.finish&&!town.afterStone.legacy);
const start=town.day,way=town.afterStone.way;
town=setCharter(beginEndeavour(chooseLegacy(town,way==="mended"?"school":"rampart")),true);
const initial=town.gold;
let missed=0,low=initial;
const joined:{id:string;name:string;day:number;sponsor:string}[]=[];
const children=new Set(Object.values(town.people??{}).map(p=>p.owner));
for(let i=0;i<years*DAYS_PER_YEAR;i++){
  let t=settleByRule(ix,town,"sell");
  for(const q of pendingLeave(t))t=grant(t,q.id,q.kind);
  for(const h of t.roster)if(h.raiseAsk&&!h.raiseAsk.deferred)t=answerRaise(ix,t,h.id,true);
  for(const id of t.damaged)if(!t.construction.some(c=>c.repair&&c.building===id)&&t.gold>=repairCost(ix,t,id))t=repair(ix,t,id);
  if(way==="bound"){
    if(t.dungeon.stones[9]?.damaged&&!cantMendGateway(ix,t,9))t=mendGateway(ix,t,9);
    if(!maintenance(ix,t,9).blocked)t=reinforce(ix,t,9);
  }
  if(i<60&&(t.settlement?.retired.length??0)<5){
    const h=t.roster.find(h=>!children.has(h.id)&&!retireBlock(t,h));
    if(h)t=retire(t,h.id);
  }
  if(!t.masters?.length&&!handoverBlock(ix,t)){
    const r=successors(t)[0]!;
    t=passSeal(ix,t,r.hero.id,r.role,undefined,false);
  }
  if(i<30||i%30===0)t=staff(t);
  if(i<2*DAYS_PER_YEAR&&i%10===0)t=explore(t);
  if(t.roster.length<rosterSize(ix,t)&&i%10===0){
    const p=candidates(t)[0];
    if(p){
      const invited=inviteAdult(ix,t,p.id);
      const recruit=invited.recruits.find(h=>h.id===p.id);
      if(recruit&&t.gold>=hirePrice(ix,invited,recruit)){
        t=hire(ix,invited,p.id);
        const h=t.roster.find(h=>h.id===p.id)!;
        assert.equal(h.roots?.sponsor,p.owner);
        joined.push({id:p.id,name:h.name,day:t.day,sponsor:h.roots!.name});
      }
    }
  }
  town=rest(ix,t,campaignNames,b=>{if(b.missed)missed++});
  assert.equal(town.day,start+i+1);
  assert(!town.closed);
  low=Math.min(low,town.gold);
  if(i===30||(i+1)%DAYS_PER_YEAR===0){
    town=reload(town);
    console.log(JSON.stringify({way,start,initial,day:town.day,gold:town.gold,low,missed,roster:town.roster.length,
      retired:town.settlement?.retired.length,master:town.masters?.[0]?.name,goal:town.afterStone?.endeavour,
      finds:town.overland?.discoveries?.length,legendary:adventures.filter(a=>a.legendary&&town.overland?.discoveries?.some(d=>d.id===a.id)).length,
      memorial:town.memorial.length,departures:town.departed.length,joined,bytes:Buffer.byteLength(encode(town))}));
  }
}
assert(town.masters?.length);
assert(town.afterStone?.endeavour?.finish);
if(years>=12)assert(joined.length,"No second generation signed");
if(output)writeFileSync(output,encode(town),{flag:"wx"});
