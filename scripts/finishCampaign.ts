// Continue a real export through a permanent decision, the optional chapter and a further night.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {isDeepStrictEqual} from "node:util";
import {library} from "../src/content";
import {campaignNames} from "../src/content/names";
import {indexLibrary} from "../src/sim/library";
import {importSave,exportSave} from "../src/sim/save";
import {commandCost,commandOf} from "../src/sim/leadership";
import {awaySet,toggleParty,setLeader,nextCommand,cantLaunch,launchAndWait,setOrders,settleByRule,rest,chooseWay} from "../src/sim/town";
import {beginChapter,chapterAction,chapterDays,chooseLegacy,homeCalls,period,watchCost} from "../src/sim/town/afterStone";
import {gatewayLimit} from "../src/sim/dungeon";
import {mendCost,cantMendGateway,cantRaiseGateway,maintenance,mendGateway,raiseGateway,reinforce,setGateway} from "../src/sim/town/gateways";
import {assignBench,canWork,queueJob} from "../src/sim/town/workshops";
import {DEFAULT_ORDERS} from "../src/sim/expedition";

const [, , file, way]=process.argv;
assert(file && (way==="mended"||way==="bound"),"Supply a campaign export and mended or bound");
const ix=indexLibrary(library);
let t=importSave(ix,readFileSync(file,"utf8"));
assert(t.dungeon.hearts.emberstone?.shut && !t.dungeon.hearts.emberstone.way);
// Try an ordinary draft on a copy. Never launch it or alter the campaign.
function twelve(){
 const away=awaySet(t);
 const pool=t.roster.filter(h=>!h.porter&&!away.has(h.id)&&h.condition==='ok'&&h.hp>0&&!h.injuries.length).sort((a,b)=>commandOf(ix,b)-commandOf(ix,a));
 let a=t;
 for(const id of t.party)a=toggleParty(ix,a,id);
 for(const h of pool){
  const others=pool.filter(p=>p!==h).sort((b,c)=>commandCost(ix,h,b)-commandCost(ix,h,c)||c.level-b.level);
  if(others.length<11)break;
  let x=a;
  for(const hero of [h,...others.slice(0,11)])x=toggleParty(ix,x,hero.id);
  x=setOrders(ix,setLeader(ix,x,h.id),{...DEFAULT_ORDERS,targetFloor:10});
  const c=nextCommand(ix,x);

  if(!c.over&&!cantLaunch(ix,x))return {captain:h.name,used:c.used,limit:c.command};
 }
}
console.log("Twelve for floor 10",twelve()??"No fit found");
function reload(){
  const save=exportSave(t,new Date(0));
  t=importSave(ix,save);
  assert(isDeepStrictEqual(JSON.parse(save),JSON.parse(exportSave(t,new Date(0)))),"Campaign changed on reload");
}
function wait(){
  t=settleByRule(ix,rest(ix,t,campaignNames),"sell");
  assert(!t.closed,"Guild closed");
}
const mend=way==="mended";
const item=mend?"spider-silk":"bone-dust";
const start=t.day;
const before=t.career?.launched??0;
// Recover spent early materials even on quiet floors. Use the existing draft.
while((t.materials[item]??0)<10){
  assert(t.day-start<100,"Could not recover "+item);
  t=setOrders(ix,t,{...DEFAULT_ORDERS,targetFloor:mend?2:3,objective:"artefact"});
  if(cantLaunch(ix,t)){wait();continue;}
  t=settleByRule(ix,launchAndWait(ix,t,campaignNames),"sell");
  console.log(t.day,item,t.materials[item]);
}
const heart=ix.lib.hearts.at(-1)!;
if(!mend && process.argv.includes("--forge-bands")){
  const required=heart.ways!.find(w=>w.id===way)!.materials!["iron-bands"]!;
  const gate=t.dungeon.stones[9];
  const reserve=gate && process.argv.includes("--maintain") ? mendCost(ix,gate).materials?.["iron-bands"]??0 : 0;
  while((t.materials["iron-bands"]??0)<required+reserve){
    assert(t.day-start<150,"Could not forge enough bands");
    if(!t.workshops.blacksmith?.queue.length)t=queueJob(ix,t,"blacksmith","iron-bands");
    if(!t.workshops.blacksmith?.workers.length){
      const away=awaySet(t);
      const worker=t.roster.find(h=>!t.party.includes(h.id)&&canWork(h,away));
      assert(worker,"No spare smith");
      t=assignBench(ix,t,worker.id,"blacksmith");
    }
    wait();
  }
}
t=chooseWay(ix,t,heart,way);
reload();
t=beginChapter(t);
const maintain=process.argv.includes("--maintain");
if(!mend && maintain){
  while(!cantRaiseGateway(ix,t,9)) t=raiseGateway(ix,t,9);
  if(t.dungeon.stones[9]?.setting!=="trickle")t=setGateway(ix,t,9,"trickle");
}
for(let i=0;i<chapterDays;i++){
  const call=homeCalls(t)[0], gate=t.dungeon.stones[9];
  if(call)t=chapterAction(ix,t,{kind:"visit",id:call.person.id});
  if(!mend && gate && !gate.damaged && gate.strain>(maintain ? 0.4*gatewayLimit(ix,gate):0) && t.gold>=watchCost &&
      !t.afterStone!.watches.includes(period(t)))t=chapterAction(ix,t,{kind:"watch"});
  if(!mend && maintain && gate){
    if(gate.damaged && !cantMendGateway(ix,t,9))t=mendGateway(ix,t,9);
    if(!maintenance(ix,t,9).blocked)t=reinforce(ix,t,9);
  }
  wait();
  if(i%14===13)reload();
}
assert.equal(t.afterStone?.finish,t.day);
const pending=process.argv.indexOf("--save-pending");
if(pending>=0)writeFileSync(process.argv[pending+1]!,exportSave(t,new Date(0)),{flag:"wx"});
const legacy=mend?"cottages":"rampart";
t=chooseLegacy(t,legacy);
wait();
reload();
assert.equal(t.afterStone?.legacy,legacy);
assert.equal(t.dungeon.hearts.emberstone?.way?.id,way);
assert.equal(t.day,t.afterStone!.start+chapterDays+1);
console.log({way,extraTrips:(t.career?.launched??0)-before,choice:t.afterStone!.start,day:t.day,
  gold:t.gold,legacy,visits:t.afterStone!.visits.length,secure:t.afterStone!.secure,watches:t.afterStone!.watches});
